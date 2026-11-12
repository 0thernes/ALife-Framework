import test from 'node:test';
import assert from 'node:assert/strict';
import { Fp32Csr, TiledFp16Csr } from '../src/connectome/csr.ts';
import { PackedSynapses } from '../src/connectome/packed.ts';
import { BlockGraph } from '../src/connectome/block-graph.ts';

for (const Graph of [Fp32Csr, TiledFp16Csr]) {
  test(`${Graph.name} preserves arbitrary directed edges, empty rows, delay bounds and mask states`, () => {
    const input = {
      unitCount: 5,
      rowPointers: [0, 2, 2, 5, 5, 6],
      targets: [4, 0, 1, 1, 3, 0],
      weights: [1, -2, 0, -0, 0.125, -3.5],
      delays: [0, 255, 1, 2, 3, 4],
      structural: [1, 0, 1, 1, 1, 1],
      lesion: [1, 1, 0, 1, 1, 1],
    };
    const graph = new Graph(input);
    for (let row = 0; row < input.unitCount; row++) {
      assert.equal(graph.rowStart(row), input.rowPointers[row]);
      assert.equal(graph.rowEnd(row), input.rowPointers[row + 1]);
    }
    for (let edge = 0; edge < input.weights.length; edge++) {
      assert.equal(graph.targetAt(edge), input.targets[edge]);
      assert.ok(Object.is(graph.weightAt(edge), input.weights[edge]));
      assert.equal(graph.delayAt(edge), input.delays[edge]);
      assert.equal(graph.isEnabled(edge), !!(input.structural[edge] & input.lesion[edge]));
    }
    graph.setLesion(1, false);
    graph.setLesion(1, true);
    assert.equal(graph.isEnabled(1), false);
    graph.setLesion(2, true);
    assert.equal(graph.isEnabled(2), true);
    assert.equal(graph.delayQuantumSeconds, 0.0005);
    input.targets[0] = 3;
    assert.equal(graph.targetAt(0), 4, 'constructor owns a copy');
    graph.validate();
    const receipt = graph.receipt();
    assert.equal(receipt.allocatedBytes, graph.buffer.byteLength);
    assert.equal(Object.values(receipt.components).reduce((sum, x) => sum + x, 0), receipt.allocatedBytes);
    assert.equal((graph.buffer as ArrayBuffer & { resizable: boolean }).resizable, false);
    for (const bad of [-1, 6, 0.1, NaN]) assert.throws(() => graph.weightAt(bad));
    assert.throws(() => graph.rowStart(5));
  });

  test(`${Graph.name} rejects invalid capacities, indices, CSR pointers and lossy overflowing weights`, () => {
    const base = { unitCount: 2, rowPointers: [0, 1, 1], targets: [1], weights: [1], delays: [0] };
    for (const changes of [
      { unitCount: 0 }, { unitCount: 2 ** 32 }, { unitCount: 1.5 },
      { rowPointers: [1, 1, 1] }, { rowPointers: [0, 2, 1] }, { rowPointers: [0, 0, 0] },
      { targets: [2] }, { targets: [-1] }, { targets: [0.1] }, { weights: [Infinity] },
      { weights: [1e40] }, { delays: [256] }, { delays: [0.1] }, { lesion: [2] },
      { delayQuantumSeconds: 0 }, { delayQuantumSeconds: NaN },
    ]) assert.throws(() => new Graph({ ...base, ...changes }));
    // The capacity guard precedes backing-store allocation, including an attacker-controlled array-like length.
    assert.throws(() => new Graph({ ...base, unitCount: 200_000_000, rowPointers: { length: 200_000_001 } as unknown as number[] }));
    const empty = new Graph({ unitCount: 3, rowPointers: [0, 0, 0, 0], targets: [], weights: [], delays: [] });
    empty.validate();
    assert.equal(empty.rowStart(2), 0);
    assert.equal(empty.rowEnd(2), 0);
    assert.throws(() => empty.targetAt(0));
  });
}

test('tiled FP16 records every cross-tile segment without reordering stable edge identifiers', () => {
  const rows = new Uint32Array(65537 + 1);
  rows.fill(4, 1);
  const graph = new TiledFp16Csr({ unitCount: 65537, rowPointers: rows, targets: [0, 65535, 65536, 1], weights: [1, 2, 3, 4], delays: [0, 1, 2, 3] });
  assert.deepEqual(Array.from(graph.tileBases), [0, 65536]);
  assert.deepEqual(Array.from(graph.segmentTiles), [0, 1, 0]);
  assert.deepEqual(Array.from(graph.segmentEdges), [0, 2, 3, 4]);
  assert.deepEqual(Array.from(graph.targets), [0, 65535, 0, 1]);
  assert.deepEqual([0, 1, 2, 3].map(i => graph.targetAt(i)), [0, 65535, 65536, 1]);
  assert.equal(graph.rowStart(1), 4);
  assert.equal(graph.rowEnd(65536), 4);
  graph.validate();
  graph.segmentTiles[1] = 2;
  assert.throws(() => graph.validate());
});

test('actual CSR masks round up independently and row/tile metadata is fully counted', () => {
  const common = { unitCount: 2, rowPointers: [0, 9, 9], targets: new Uint32Array(9), weights: new Float32Array(9), delays: new Uint8Array(9) };
  const csr = new Fp32Csr(common);
  assert.equal(csr.buffer.byteLength, 32 + 4 * 3 + 9 * 9 + 2 * Math.ceil(9 / 8));
  const tiled = new TiledFp16Csr(common);
  assert.equal(tiled.buffer.byteLength, 32 + 4 * 3 + 4 * 2 + 4 * 1 + 4 * 1 + 5 * 9 + 2 * Math.ceil(9 / 8));
  csr.structuralMask[1] |= 0x80;
  assert.throws(() => csr.validate(), /padding/);
});

test('executable block topology traverses actual indexed edges and matches a sparse matrix product', () => {
  const rows = new Uint32Array(65); rows.fill(2, 1); rows.fill(3, 3);
  const weights = Float64Array.from({ length: 96 }, (_, i) => i % 3 - 1);
  const packed = new PackedSynapses({ format: 'ternary', weights, tiles: [0, 1, 0], delays: [0, 4, 65535] });
  const graph = new BlockGraph({ unitCount: 64, rowPointers: rows, targetBases: [0, 32], packed });
  packed.setStructural(2, false);
  packed.setLesion(33, false);
  const inputs = Float64Array.from({ length: 64 }, (_, i) => i / 8);
  const result = new Float64Array(64), expected = new Float64Array(64);
  for (let source = 0; source < graph.unitCount; source++) {
    for (let edge = graph.rowStart(source); edge < graph.rowEnd(source); edge++) {
      if (graph.isEnabled(edge)) result[graph.targetAt(edge)] += inputs[source] * graph.weightAt(edge);
    }
  }
  for (let i = 0; i < 96; i++) {
    if (i !== 2 && i !== 33) expected[(i < 64 ? i : i - 64)] += inputs[i < 64 ? 0 : 2] * weights[i];
  }
  assert.deepEqual(result, expected);
  assert.equal(graph.delayAt(64), 65535);
  assert.equal(graph.receipt().allocatedBytes, packed.receipt().allocatedBytes + rows.byteLength + 8);
  graph.validate();
  graph.targetBases[0] = 33;
  assert.throws(() => graph.validate());
});

test('block topology rejects pretending partial or arbitrary-target blocks are complete graphs', () => {
  const packed = new PackedSynapses({ format: 'int4', weights: new Float64Array(32), tiles: [1], delays: [0] });
  const rows = new Uint32Array(33); rows.fill(1, 1);
  assert.throws(() => new BlockGraph({ unitCount: 32, rowPointers: rows, targetBases: [0], packed }));
  const tail = new PackedSynapses({ format: 'int4', weights: [1], tiles: [0], delays: [0] });
  assert.throws(() => new BlockGraph({ unitCount: 32, rowPointers: rows, targetBases: [0], packed: tail }));
  const full = new PackedSynapses({ format: 'int4', weights: new Float64Array(32), tiles: [0], delays: [0] });
  assert.throws(() => new BlockGraph({ unitCount: 32, rowPointers: rows, targetBases: [1], packed: full }));
});
