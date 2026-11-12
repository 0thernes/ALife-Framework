import test from 'node:test';
import assert from 'node:assert/strict';
import { arenaViews, createArena } from '../src/core/arena.ts';
import { applyXorDiff, crc32, decodeSnapshot, encodeSnapshot, encodeXorDiff, SNAPSHOT_HEADER_BYTES } from '../src/core/snapshot.ts';

test('canonical snapshot preserves all views, negative zero, metadata and little-endian numbers', () => {
  const arena = createArena({ units: 17, synapses: 25, vertices: 7 });
  let value = 1;
  for (const view of arenaViews(arena)) for (let i = 0; i < view.length; i++) view[i] = value++;
  arena.bio[5] = -0;
  arena.pools[0] = 1;
  arena.pre[0] = 0x12345678;
  const bytes = encodeSnapshot(arena, { tick: 5000, seed: 442 });
  assert.deepEqual(Array.from(bytes.slice(SNAPSHOT_HEADER_BYTES, SNAPSHOT_HEADER_BYTES + 8)), [0, 0, 0, 0, 0, 0, 240, 63]);
  assert.deepEqual(Array.from(bytes.slice(SNAPSHOT_HEADER_BYTES + arena.pre.byteOffset, SNAPSHOT_HEADER_BYTES + arena.pre.byteOffset + 4)), [0x78, 0x56, 0x34, 0x12]);
  const restored = decodeSnapshot(bytes);
  assert.equal(restored.tick, 5000);
  assert.equal(restored.seed, 442);
  assert.deepEqual(new Uint8Array(restored.arena.buffer), new Uint8Array(arena.buffer));
  assert.equal(Object.is(restored.arena.bio[5], -0), true);
  assert.deepEqual(encodeSnapshot(restored.arena, restored), bytes);
  const offsetContainer = new Uint8Array(bytes.length + 7);
  offsetContainer.set(bytes, 3);
  assert.deepEqual(encodeSnapshot(decodeSnapshot(offsetContainer.subarray(3, 3 + bytes.length)).arena, restored), bytes);
});

test('snapshot rejects truncation, corrupt state, unsupported versions and corrupt metadata', () => {
  const arena = createArena();
  const bytes = encodeSnapshot(arena, { tick: 0, seed: 442 });
  assert.throws(() => decodeSnapshot(bytes.subarray(0, bytes.length - 1)));
  for (const offset of [0, 8, 12, 14, 16, 20, 24, 36, 40, 44, 50]) {
    const bad = bytes.slice(); bad[offset] ^= 1;
    assert.throws(() => decodeSnapshot(bad), `corruption at ${offset}`);
  }
  arena.bio[0] = NaN;
  assert.throws(() => encodeSnapshot(arena, { tick: 0, seed: 442 }));
  arena.bio[0] = Infinity;
  assert.throws(() => encodeSnapshot(arena, { tick: 0, seed: 442 }));
  assert.throws(() => encodeSnapshot(createArena(), { tick: 2 ** 32, seed: 442 }));
});

test('sparse XOR reconstructs snapshots and binds both base and target', () => {
  const arena = createArena();
  const base = encodeSnapshot(arena, { tick: 0, seed: 442 });
  arena.bio[0] = 3.14159;
  arena.world[1] = 10;
  const target = encodeSnapshot(arena, { tick: 5000, seed: 442 });
  const patch = encodeXorDiff(base, target);
  assert.ok(patch.length < target.length);
  assert.ok(patch.length < 64 * 1024, 'this sparse bootstrap fixture fits, not a universal promise');
  assert.deepEqual(applyXorDiff(base, patch), target);
  const wrongBase = base.slice(); wrongBase[99] ^= 1;
  assert.throws(() => applyXorDiff(wrongBase, patch));
  const damaged = patch.slice(); damaged[damaged.length - 1] ^= 1;
  assert.throws(() => applyXorDiff(base, damaged));
  assert.throws(() => applyXorDiff(base, patch.subarray(0, patch.length - 1)));
});

test('dense XOR falls back to full payload; target size changes are supported', () => {
  const base = new Uint8Array(1000);
  const target = new Uint8Array(1000).fill(255);
  const patch = encodeXorDiff(base, target);
  assert.equal(new DataView(patch.buffer).getUint16(10, true), 1);
  assert.deepEqual(applyXorDiff(base, patch), target);
  assert.deepEqual(applyXorDiff(base, encodeXorDiff(base, new Uint8Array(17))), new Uint8Array(17));
  assert.deepEqual(applyXorDiff(base, encodeXorDiff(base, base)), base);
});

test('CRC32 matches independent standard check value', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926);
});
