import test from 'node:test';
import assert from 'node:assert/strict';
import { ENTITY_INT, WORLD_EXOG, multiplyHigh, philox4x32, randomUint32, randomUnit } from '../src/core/philox.ts';

// Numerical KAT data, verified against the original Random123 tests/kat_vectors (2026-11-11).
// https://raw.githubusercontent.com/DEShawResearch/random123/main/tests/kat_vectors
test('Philox4x32-10 matches all three official known-answer vectors', () => {
  const cases = [
    { input: [0, 0, 0, 0, 0, 0], expected: [0x6627e8d5, 0xe169c58d, 0xbc57ac4c, 0x9b00dbd8] },
    { input: [0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff], expected: [0x408f276d, 0x41c83b0e, 0xa20bc7c6, 0x6d5451fd] },
    { input: [0x243f6a88, 0x85a308d3, 0x13198a2e, 0x03707344, 0xa4093822, 0x299f31d0], expected: [0xd16cfe09, 0x94fdcceb, 0x5001e420, 0x24126ea1] },
  ];
  for (const c of cases) {
    const output = new Uint32Array(4);
    philox4x32(c.input[0]!, c.input[1]!, c.input[2]!, c.input[3]!, c.input[4]!, c.input[5]!, output);
    assert.deepEqual(Array.from(output), c.expected);
  }
});

test('16-bit limb high product agrees with independent BigInt oracle', () => {
  const values = [0, 1, 0xffff, 0x10000, 0x7fffffff, 0x80000000, 0xd2511f53, 0xcd9e8d57, 0xffffffff];
  for (const a of values) for (const b of values) {
    assert.equal(multiplyHigh(a, b), Number((BigInt(a) * BigInt(b)) >> 32n));
  }
  for (let i = 0; i < 10_000; i++) {
    const a = Math.imul(i, 0x9e3779b9) >>> 0;
    const b = Math.imul(i + 17, 0xbb67ae85) >>> 0;
    assert.equal(multiplyHigh(a, b), Number((BigInt(a) * BigInt(b)) >> 32n));
  }
});

test('deleting an entity and changing call order leaves WORLD_EXOG and sibling organ draws identical over 10000 ticks', () => {
  const seed = 442;
  const world = new Uint32Array(10_000);
  const sibling = new Uint32Array(10_000);
  for (let tick = 0; tick < world.length; tick++) {
    randomUint32(seed, ENTITY_INT, 1, 1, tick, 0, 0);
    sibling[tick] = randomUint32(seed, ENTITY_INT, 2, 1, tick, 0, 0);
    world[tick] = randomUint32(seed, WORLD_EXOG, 0, 0, tick, 0, 0);
  }
  for (let tick = 0; tick < world.length; tick++) {
    assert.equal(randomUint32(seed, WORLD_EXOG, 0, 0, tick, 0, 0), world[tick]);
    randomUint32(seed, ENTITY_INT, 2, 9, tick, 55, 17);
    assert.equal(randomUint32(seed, ENTITY_INT, 2, 1, tick, 0, 0), sibling[tick]);
  }
});

test('invalid addresses fail instead of silently wrapping or contaminating world addresses', () => {
  assert.throws(() => randomUint32(442, WORLD_EXOG, 1, 0, 0, 0, 0));
  assert.throws(() => randomUint32(442, ENTITY_INT, 1, 65536, 0, 0, 0));
  assert.throws(() => randomUint32(442, 256, 1, 0, 0, 0, 0));
  assert.throws(() => randomUint32(442, ENTITY_INT, 1, 0, 2 ** 32, 0, 0));
  assert.throws(() => randomUint32(442.5, ENTITY_INT, 1, 0, 0, 0, 0));
  assert.throws(() => randomUint32(442, ENTITY_INT, 1, 0, 0, -1, 0));
  assert.throws(() => randomUint32(442, ENTITY_INT, 1, 0, 0, 0, NaN));
  const sample = randomUnit(442, ENTITY_INT, 1, 2, 0xffffffff, 0xffffffff, 0xffffffff);
  assert.ok(sample >= 0 && sample < 1);
});
