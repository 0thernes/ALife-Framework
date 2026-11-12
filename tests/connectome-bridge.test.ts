import test from 'node:test';
import assert from 'node:assert/strict';
import { TypedBridge, MAX_BRIDGE_VALUES } from '../src/connectome/bridge.ts';
import type { BridgeConfig, BridgeInput, BridgeKey } from '../src/connectome/bridge.ts';
import { PackedSynapses } from '../src/connectome/packed.ts';
import { encodeFloat16 } from '../src/connectome/float16.ts';
import { randomUint32, ENTITY_INT } from '../src/core/philox.ts';
import { Simulation } from '../src/simulation.ts';
import { POOL, EnergyLedger } from '../src/biology/ledger.ts';
import { readFile } from 'node:fs/promises';
import { WasmRuntime } from '../src/core/wasm-runtime.ts';

const key: BridgeKey = Object.freeze({ seed: 442, entity: 7, organ: 3, tick: 1200, streamId: 41 });
function config(overrides: Partial<BridgeConfig> = {}): BridgeConfig {
  return { rows: 1, columns: 4, inputUnit: 'V', outputUnit: '1', axis: 'row-active', epsilon: 0.25,
    format: 'int4', scale: 0.5, clip: 3.5, baseAtpKj: 1e-5, perActiveValueAtpKj: 1e-6, targetRing: 1, ...overrides };
}
function input(values: number[], format: 'fp16' | 'fp32' = 'fp16'): BridgeInput {
  const masks = { structural: new Uint8Array(values.length).fill(1), lesion: new Uint8Array(values.length).fill(1), unit: 'V' as const };
  return format === 'fp16' ? { ...masks, format, values: Uint16Array.from(values, encodeFloat16) } : { ...masks, format, values: Float32Array.from(values) };
}
function bytes(p: PackedSynapses): Uint8Array[] {
  return [new Uint8Array(p.buffer), new Uint8Array(p.metadataBuffer), ...(p.delayBuffer ? [new Uint8Array(p.delayBuffer)] : [])];
}

test('Dequant -> active-row population LayerNorm -> addressed stochastic quantization matches an independent fixture', () => {
  const sim = new Simulation(), source = input([0, 1, 2, 3]);
  const before = sim.ledger.total(), atp = sim.ledger.value(POOL.ATP), heat = sim.ledger.value(POOL.HEAT);
  const bridge = new TypedBridge(config()), frame = bridge.transmit(source, key, sim.ledger);
  for (let i = 0; i < 4; i++) {
    const normalized = (i - 1.5) / Math.sqrt(1.25 + 0.25), scaled = normalized / 0.5;
    const low = Math.floor(scaled), threshold = Math.floor((scaled - low) * 2 ** 32);
    const draw = randomUint32(key.seed, ENTITY_INT, key.entity, key.organ, key.tick, key.streamId * 2, i);
    assert.equal(frame.packed.weightAt(i), (low + (draw < threshold ? 1 : 0)) * 0.5);
    assert.equal(frame.packed.isEnabled(i), true);
  }
  assert.equal(frame.chargedAtpKj, 1e-5 + 4 * 1e-6);
  assert.ok(Math.abs((atp - sim.ledger.value(POOL.ATP)) - frame.chargedAtpKj) < 1e-17);
  assert.equal(sim.ledger.value(POOL.HEAT) - heat, frame.chargedAtpKj);
  assert.equal(sim.ledger.total(), before);
  assert.equal(bridge.current, frame); assert.equal(frame.unit, '1');
  assert.deepEqual((source.values as Uint16Array), Uint16Array.from([0, 1, 2, 3], encodeFloat16));
  frame.packed.validate(); sim.validate();
});

test('constant, single-active and zero-active rows are defined; disabled lanes cannot contaminate normalization', () => {
  const source = input([9, 9, 9, 9, 1, 100, 300, 500, 4, 5, 6, 7], 'fp32');
  assert.notEqual(source.format, 'packed');
  if (source.format === 'packed') return;
  source.structural[5] = 0; source.lesion[6] = 0; source.structural[7] = 0;
  source.structural.fill(0, 8);
  const sim = new Simulation(), frame = new TypedBridge(config({ rows: 3 })).transmit(source, key, sim.ledger);
  assert.equal(frame.eligibleInputValues, 5);
  for (let i = 0; i < 12; i++) assert.equal(frame.packed.weightAt(i), 0);
  assert.equal(frame.packed.isEnabled(5), false);
  frame.packed.setLesion(5, false); frame.packed.setLesion(5, true);
  assert.equal(frame.packed.isEnabled(5), false, 'bridge preserves structural pruning separately');
  source.structural.fill(0);
  const before = sim.snapshot(), inactive = new TypedBridge(config({ rows: 3 })).transmit(source, key, sim.ledger);
  assert.equal(inactive.chargedAtpKj, 0); assert.equal(inactive.eligibleInputValues, 0);
  assert.deepEqual(sim.snapshot(), before);
});

test('existing packed formats dequantize identically to their FP32 decoded values and retain separate masks', () => {
  for (const format of ['int8', 'int4', 'ternary'] as const) {
    const packed = new PackedSynapses({ format, weights: [-1, 0, 1, 1], tiles: [0], delays: [0], structural: [1, 0, 1, 1], lesion: [1, 1, 0, 1] });
    const a = new TypedBridge(config()), b = new TypedBridge(config());
    const dense = input(Array.from({ length: 4 }, (_, i) => packed.weightAt(i)), 'fp32');
    if (dense.format === 'packed') throw new Error('fixture');
    dense.structural.set([1, 0, 1, 1]); dense.lesion.set([1, 1, 0, 1]);
    const left = a.transmit({ format: 'packed', values: packed, unit: 'V' }, key, new Simulation().ledger);
    const right = b.transmit(dense, key, new Simulation().ledger);
    assert.deepEqual(bytes(left.packed), bytes(right.packed));
    left.packed.setLesion(1, true); assert.equal(left.packed.isEnabled(1), false);
    left.packed.setLesion(2, true); assert.equal(left.packed.isEnabled(2), true);
  }
});

test('sham is bit-identical; coupling lesion retains transformed values and charges matched ATP', () => {
  const source = input([0, 1, 2, 3]);
  const a = new Simulation(), b = new Simulation(), c = new Simulation();
  const intact = new TypedBridge(config()).transmit(source, key, a.ledger);
  const sham = new TypedBridge(config()).shamLesion(source, key, b.ledger);
  const lesion = new TypedBridge(config()).lesion(source, key, c.ledger);
  assert.deepEqual(bytes(intact.packed), bytes(sham.packed));
  assert.deepEqual(a.snapshot(), b.snapshot()); assert.deepEqual(a.snapshot(), c.snapshot());
  assert.equal(intact.chargedAtpKj, lesion.chargedAtpKj);
  for (let i = 0; i < 4; i++) { assert.equal(lesion.packed.weightAt(i), intact.packed.weightAt(i)); assert.equal(lesion.packed.isEnabled(i), false); }
});

test('shuffle is reproducible, stays within row active channels, and cannot shift the intact rounding stream', () => {
  const source = input([0, 1, 2, 3, 20, 21, 22, 23]);
  const cfg = config({ rows: 2, epsilon: 0.75, scale: 0.5 }); // denominator sqrt(1.25+.75), not an integer grid
  const first = new TypedBridge(cfg), other = new TypedBridge(cfg);
  const expected = first.transmit(source, key, new Simulation().ledger);
  const shuffled = first.shuffle(source, key, new Simulation().ledger);
  const replay = other.shuffle(source, key, new Simulation().ledger);
  assert.deepEqual(bytes(shuffled.packed), bytes(replay.packed));
  assert.deepEqual(bytes(first.transmit(source, key, new Simulation().ledger).packed), bytes(expected.packed));
  assert.notDeepEqual(bytes(shuffled.packed), bytes(expected.packed));
  assert.equal(shuffled.chargedAtpKj, expected.chargedAtpKj);
  const exact = config({ rows: 2, epsilon: 2.75, scale: 0.25, clip: 1.75 }); // sqrt(1.25+2.75)=2, so all values lie on grid
  const baseline = new TypedBridge(exact).transmit(source, key, new Simulation().ledger);
  const permutation = new TypedBridge(exact).shuffle(source, key, new Simulation().ledger);
  for (let row = 0; row < 2; row++) {
    const get = (p: PackedSynapses) => Array.from({ length: 4 }, (_, i) => p.weightAt(row * 4 + i)).sort((a, b) => a - b);
    assert.deepEqual(get(permutation.packed), get(baseline.packed));
  }
});

test('every implemented output codec retains valid padding, declared fixed scales and actual byte accounting', () => {
  for (const format of ['int8', 'int4', 'ternary'] as const) {
    const frame = new TypedBridge(config({ format, scale: .5, clip: .5 })).transmit(input([0, 1, 2, 3]), key, new Simulation().ledger);
    frame.packed.validate();
    assert.equal(frame.packed.scaleAt(0), .5);
    assert.equal(frame.retainedOutputBytes, bytes(frame.packed).reduce((sum, b) => sum + b.byteLength, 0));
    assert.equal(frame.temporaryArrayBytes, 8 * 4 + 2 * 4 + 2 * 4 + 4 * 4 + 4);
    for (let lane = 0; lane < 4; lane++) assert.ok(Math.abs(frame.packed.weightAt(lane)) <= .5);
  }
});

test('stochastic codes bracket clipped values, clip is explicit, and quantization has no implicit ambient RNG', () => {
  const rows = 4096, values = Array.from({ length: rows * 4 }, (_, i) => i % 4);
  const source = input(values, 'fp32'), cfg = config({ rows, baseAtpKj: 0, perActiveValueAtpKj: 1e-8 });
  const frame = new TypedBridge(cfg).transmit(source, key, new Simulation().ledger), sums = [0, 0, 0, 0];
  for (let i = 0; i < values.length; i++) {
    const expected = (i % 4 - 1.5) / Math.sqrt(1.5), actual = frame.packed.weightAt(i);
    assert.ok(actual === Math.floor(expected / .5) * .5 || actual === Math.ceil(expected / .5) * .5);
    sums[i % 4] += actual;
  }
  for (let lane = 0; lane < 4; lane++) assert.ok(Math.abs(sums[lane] / rows - (lane - 1.5) / Math.sqrt(1.5)) < 0.02);
  const clipped = new TypedBridge(config({ clip: 0.5 })).transmit(input([0, 1, 2, 3]), key, new Simulation().ledger);
  assert.equal(clipped.clippedValues, 2);
  for (let i = 0; i < 4; i++) assert.ok(Math.abs(clipped.packed.weightAt(i)) <= 0.5);
});

test('strict configuration, key, units, masks, aliases and funding preflight preserve prior output and ledger', () => {
  for (const bad of [ { epsilon: 0 }, { epsilon: NaN }, { scale: .1 }, { scale: 0 }, { clip: 4 }, { clip: .6 }, { targetRing: 0 },
    { outputUnit: 'V' }, { inputUnit: undefined }, { axis: 'column' }, { perActiveValueAtpKj: 0 }, { baseAtpKj: -1 }, { columns: MAX_BRIDGE_VALUES + 1 } ]) {
    assert.throws(() => new TypedBridge(config(bad as Partial<BridgeConfig>)));
  }
  const bridge = new TypedBridge(config()), sim = new Simulation();
  const original = bridge.transmit(input([0, 1, 2, 3]), key, sim.ledger), before = sim.snapshot();
  const expectUnchanged = (run: () => unknown) => { assert.throws(run); assert.equal(bridge.current, original); assert.deepEqual(sim.snapshot(), before); };
  expectUnchanged(() => bridge.transmit({ ...input([0, 1, 2, 3]), unit: undefined } as unknown as BridgeInput, key, sim.ledger));
  expectUnchanged(() => bridge.transmit(input([0, 1, 2]), key, sim.ledger));
  for (const changed of [{ tick: -1 }, { organ: 65536 }, { streamId: 2 ** 31 }, { seed: NaN }]) expectUnchanged(() => bridge.transmit(input([0, 1, 2, 3]), { ...key, ...changed }, sim.ledger));
  const bad = input([0, NaN, 2, 3], 'fp32'); if (bad.format !== 'packed') bad.structural[1] = 0;
  expectUnchanged(() => bridge.transmit(bad, key, sim.ledger));
  const masks = input([0, 1, 2, 3]); if (masks.format !== 'packed') masks.lesion[1] = 2;
  expectUnchanged(() => bridge.transmit(masks, key, sim.ledger));
  const alias = input([0, 1, 2, 3]);
  if (alias.format !== 'packed') expectUnchanged(() => bridge.transmit({ ...alias, lesion: alias.structural }, key, sim.ledger));
  const ledgerAlias = { format: 'fp32' as const, unit: 'V' as const, values: new Float32Array(sim.ledger.pools.buffer, sim.ledger.pools.byteOffset, 4), structural: new Uint8Array(4).fill(1), lesion: new Uint8Array(4).fill(1) };
  expectUnchanged(() => bridge.transmit(ledgerAlias, key, sim.ledger));
  const expensive = new TypedBridge(config({ perActiveValueAtpKj: 1 }));
  assert.throws(() => expensive.transmit(input([0, 1, 2, 3]), key, sim.ledger), /Insufficient ATP/);
  assert.equal(expensive.current, null); assert.deepEqual(sim.snapshot(), before);
});

test('fixed disjoint arena views are supported while overlapping or concurrently shared sources reject', () => {
  const arena = new ArrayBuffer(24);
  const source: BridgeInput = { format: 'fp32', unit: 'V', values: new Float32Array(arena, 0, 4),
    structural: new Uint8Array(arena, 16, 4), lesion: new Uint8Array(arena, 20, 4) };
  source.values.set([0, 1, 2, 3]); source.structural.fill(1); source.lesion.fill(1);
  const bridge = new TypedBridge(config()), sim = new Simulation();
  const frame = bridge.transmit(source, key, sim.ledger), before = sim.snapshot();
  assert.ok(!bytes(frame.packed).some(view => view.buffer === arena));
  const shared = { ...source, values: new Float32Array(new SharedArrayBuffer(16)) };
  assert.throws(() => bridge.transmit(shared, key, sim.ledger), /nonshared/);
  assert.equal(bridge.current, frame); assert.deepEqual(sim.snapshot(), before);
  const overlapping = { ...source, lesion: new Uint8Array(arena, 15, 4) };
  assert.throws(() => bridge.transmit(overlapping, key, sim.ledger), /overlap/);
  assert.deepEqual(sim.snapshot(), before);
});

test('failed ATP commit rolls back exact compensated energy, heat history, and output reference', () => {
  const sim = new Simulation(), bridge = new TypedBridge(config()), source = input([0, 1, 2, 3]);
  const original = bridge.transmit(source, key, sim.ledger);
  sim.ledger.transfer(POOL.PATCH, POOL.ATP, 1e-18);
  const before = sim.snapshot(), oldHeat = sim.ledger.value(POOL.HEAT), validate = sim.ledger.assertValid.bind(sim.ledger);
  sim.ledger.assertValid = () => { validate(); if (sim.ledger.value(POOL.HEAT) > oldHeat) throw new Error('Injected commit rejection'); };
  assert.throws(() => bridge.transmit(source, { ...key, tick: key.tick + 1 }, sim.ledger), /Injected/);
  assert.deepEqual(sim.snapshot(), before); assert.equal(bridge.current, original);
  validate();
});

test('aliased ledger views reject without touching previous output or ledger bytes', () => {
  const bridge = new TypedBridge(config()), source = input([0, 1, 2, 3]);
  const original = bridge.transmit(source, key, new Simulation().ledger);
  const buffer = new ArrayBuffer(240), pools = new Float64Array(buffer, 0, 11);
  const aliased = new EnergyLedger(pools, new Float64Array(buffer, 8, 11), new Float64Array(buffer, 176, 8));
  new Uint8Array(buffer).fill(0x37);
  const before = new Uint8Array(buffer).slice();
  assert.throws(() => bridge.transmit(source, key, aliased), /ledger ranges/);
  assert.deepEqual(new Uint8Array(buffer), before);
  assert.equal(bridge.current, original);
});

test('actual JS and WASM arena ledgers accept the same bridge transaction and retain continuation parity', async () => {
  const module = await WebAssembly.compile(await readFile(new URL('../public/wasm/alife-core.wasm', import.meta.url)));
  const js = new Simulation(), wasm = new WasmRuntime(module), source = input([0, 1, 2, 3]);
  const first = new TypedBridge(config()).transmit(source, key, js.ledger);
  const second = new TypedBridge(config()).transmit(source, key, wasm.ledger);
  assert.deepEqual(bytes(first.packed), bytes(second.packed));
  js.validate(); wasm.validate(); assert.deepEqual(js.snapshot(), wasm.snapshot());
  js.advance(10000); wasm.advance(10000);
  assert.deepEqual(js.snapshot(), wasm.snapshot());
});
