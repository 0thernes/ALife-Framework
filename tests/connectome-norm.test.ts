import test from 'node:test';
import assert from 'node:assert/strict';
import { Fp32Csr, TiledFp16Csr } from '../src/connectome/csr.ts';
import { PackedSynapses } from '../src/connectome/packed.ts';
import { BlockGraph } from '../src/connectome/block-graph.ts';
import { ContractiveGraphSlot, NormWorkspace } from '../src/connectome/norm-guard.ts';
import type { GraphOperator } from '../src/connectome/norm-guard.ts';

function one(weight: number): Fp32Csr {
  return new Fp32Csr({ unitCount: 1, rowPointers: [0, 1], targets: [0], weights: [weight], delays: [0] });
}
function scalarOperator(value: number): GraphOperator {
  return {
    unitCount: 1, edgeCount: 1, rowStart: () => 0, rowEnd: () => 1, targetAt: () => 0,
    weightAt: () => value, isEnabled: () => true, validate() {},
    receipt: () => ({ format: 'scalar-test-fixture', storedEdges: 1, allocatedBytes: 8, bytesPerStoredEdge: 8, components: { scalar: 8 }, scope: 'retained-array-buffers-only' }),
  };
}

test('induced norm bound detects a nonnormal unstable gain that eigenvalues miss', () => {
  // W=[[0,2],[0,0]] has eigenvalues both zero and singular norm exactly 2.
  const graph = new Fp32Csr({ unitCount: 2, rowPointers: [0, 0, 1], targets: [0], weights: [2], delays: [0] });
  const workspace = new NormWorkspace(2);
  const bound = workspace.measure(graph);
  assert.ok(bound >= 2 && bound <= 2 + 2e-15);
  assert.equal(workspace.maxColumnUpper, 2);
  assert.equal(workspace.maxRowUpper, 2);
  assert.deepEqual(Array.from(workspace.outgoingSums), [0, 2]);
  assert.deepEqual(Array.from(workspace.incomingSums), [2, 0]);
  assert.throws(() => new ContractiveGraphSlot(graph, 1), /norm limit/);
});

test('bound is conservative for cancellation and signs, not an exact spectral norm estimate', () => {
  const graph = new Fp32Csr({ unitCount: 2, rowPointers: [0, 2, 4], targets: [0, 1, 0, 1], weights: [0.6, 0.6, -0.6, 0.6], delays: [0, 0, 0, 0] });
  const actual = graph.weightAt(0), exactSpectral = actual * Math.SQRT2;
  assert.ok(exactSpectral < 0.99);
  const bound = new NormWorkspace(2).measure(graph);
  assert.ok(bound >= 2 * actual);
  assert.throws(() => new ContractiveGraphSlot(graph, 1), /norm limit/, 'conservative guard may reject a contractive matrix');
  const duplicate = new Fp32Csr({ unitCount: 1, rowPointers: [0, 2], targets: [0, 0], weights: [1, -1], delays: [0, 0] });
  assert.ok(new NormWorkspace(1).measure(duplicate) >= 2, 'duplicate cancelling edges retain conservative absolute mass');
});

test('post-quantization values and both current masks determine acceptance', () => {
  assert.ok(one(0.99).weightAt(0) > 0.99, 'FP32 rounding changes this boundary');
  assert.throws(() => new ContractiveGraphSlot(one(0.99), 1), /norm limit/);
  const fp16 = new TiledFp16Csr({ unitCount: 1, rowPointers: [0, 1], targets: [0], weights: [0.99], delays: [0] });
  assert.ok(fp16.weightAt(0) > 0.99);
  assert.throws(() => new ContractiveGraphSlot(fp16, 1), /norm limit/);
  for (const format of ['int8', 'int4', 'ternary'] as const) {
    const weights = new Float64Array(32); weights[0] = 0.99;
    const rows = new Uint32Array(33); rows.fill(1, 1);
    const packed = new PackedSynapses({ format, weights, tiles: [0], delays: [0] });
    const graph = new BlockGraph({ unitCount: 32, rowPointers: rows, targetBases: [0], packed });
    assert.ok(graph.weightAt(0) > 0.99);
    const workspace = new NormWorkspace(32);
    assert.ok(workspace.measure(graph) > 0.99);
    graph.setLesion(0, false);
    assert.equal(workspace.measure(graph), 0);
    graph.setStructural(0, false);
    graph.setLesion(0, true);
    assert.equal(workspace.measure(graph), 0, 'restoring lesion availability leaves pruning intact');
    graph.setStructural(0, true);
    assert.ok(workspace.measure(graph) > 0.99);
  }
});

test('compensated sums retain small contributions and directed sums never round below exact mass', () => {
  const weights = new Float64Array(1001); weights.fill(2 ** -25); weights[0] = 1;
  const graph = new Fp32Csr({ unitCount: 1, rowPointers: [0, 1001], targets: new Uint32Array(1001), weights, delays: new Uint8Array(1001) });
  const workspace = new NormWorkspace(1), expected = 1 + 1000 * 2 ** -25;
  const bound = workspace.measure(graph);
  assert.equal(workspace.outgoingSums[0], expected);
  assert.equal(workspace.incomingSums[0], expected);
  assert.ok(workspace.outgoingUpper[0] >= expected);
  assert.ok(workspace.incomingUpper[0] >= expected);
  assert.ok(bound >= expected);
  const scratch = workspace.buffer;
  for (let i = 0; i < 100; i++) assert.equal(workspace.measure(graph), bound);
  assert.equal(workspace.buffer, scratch, 'scratch storage is reused, without claiming no boxed JS allocations');
});

test('very small products remain conservative and nonfinite/overflow/invalid shapes reject', () => {
  const workspace = new NormWorkspace(1);
  for (const value of [Number.MIN_VALUE, 1e-200, 1e-160, 1e-100, 0.5, 1, 1e100]) {
    const bound = workspace.measure(scalarOperator(value));
    assert.ok(bound >= value, `underbound at ${value}`);
    assert.ok(Number.isFinite(bound));
  }
  for (const value of [NaN, Infinity, -Infinity, Number.MAX_VALUE, 1e200]) {
    assert.throws(() => workspace.measure(scalarOperator(value)));
    assert.ok(Number.isNaN(workspace.lastBound));
  }
  const malformed = scalarOperator(0.1);
  malformed.rowStart = () => 1;
  assert.throws(() => workspace.measure(malformed), /partition/);
  for (const units of [0, -1, 0.5, 20_000_000, Infinity]) assert.throws(() => new NormWorkspace(units));
  const disabled = one(0.1); disabled.setLesion(0, false); disabled.weights[0] = NaN;
  assert.throws(() => workspace.measure(disabled), /Nonfinite/);
});

test('Ring-0 replacement rejects before touching candidate; Ring-1/2 rejection retains old graph', () => {
  const initial = one(0.25), locked = new ContractiveGraphSlot(initial, 0);
  let candidateAccesses = 0;
  const hostile = new Proxy(one(0.1), { get() { candidateAccesses++; throw new Error('candidate evaluated'); } });
  assert.throws(() => locked.replace(hostile), /Ring-0/);
  assert.equal(candidateAccesses, 0);
  assert.equal(locked.current, initial);
  assert.equal(Reflect.set(locked, 'ring', 1), false);
  for (const ring of [1, 2] as const) {
    const slot = new ContractiveGraphSlot(initial, ring), accepted = one(0.5);
    assert.ok(slot.replace(accepted) <= 0.99);
    assert.equal(slot.current, accepted);
    const before = new Uint8Array(accepted.buffer).slice();
    assert.throws(() => slot.replace(one(1)), /norm limit/);
    assert.equal(slot.current, accepted);
    assert.deepEqual(new Uint8Array(accepted.buffer), before);
    assert.equal(slot.receipt().allocatedBytes, accepted.buffer.byteLength + 48 + 8);
  }
  for (const limit of [0, 1, -1, NaN, Infinity]) assert.throws(() => new ContractiveGraphSlot(initial, 1, limit));
});
