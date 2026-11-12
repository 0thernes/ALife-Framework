import test from 'node:test';
import assert from 'node:assert/strict';
import { arenaViews, createArena } from '../src/core/arena.ts';
import { BASE_DT, dueGear, GEAR_DIVISORS } from '../src/core/scheduler.ts';
import { createQuantumRegister } from '../src/core/quantum.ts';

test('all arena views are disjoint, aligned, bounded and backed by one fixed allocation', () => {
  const arena = createArena({ units: 17, synapses: 25, vertices: 7 });
  let end = 0;
  for (const view of arenaViews(arena)) {
    assert.equal(view.buffer, arena.buffer);
    assert.ok(view.byteOffset >= end);
    assert.equal(view.byteOffset % view.BYTES_PER_ELEMENT, 0);
    end = view.byteOffset + view.byteLength;
    assert.ok(end <= arena.byteLength);
  }
  assert.equal(arena.pools.length, 11);
  assert.equal(arena.bio.length, 64);
  assert.equal(arena.vertices.length, 21);
  assert.equal((arena.buffer as ArrayBuffer & { resizable: boolean }).resizable, false);
  arena.structuralMask[3] = 0;
  arena.lesionMask[3] = 0;
  arena.lesionMask[3] = 1;
  assert.equal(arena.structuralMask[3]! & arena.lesionMask[3]!, 0, 'repairing a lesion cannot resurrect a structural deletion');
});

test('invalid arena shapes reject before allocation', () => {
  assert.throws(() => createArena({ units: 0 }));
  assert.throws(() => createArena({ synapses: -1 }));
  assert.throws(() => createArena({ vertices: 2.5 }));
  assert.throws(() => createArena({ units: 1_000_000, synapses: 8_000_000 }));
});

test('five gears fire at their exact integer boundaries without accumulated float clock drift', () => {
  const counts = new Uint32Array(5);
  assert.equal(BASE_DT, 0.0005);
  for (let tick = 1; tick <= 120_000; tick++) for (let gear = 0; gear < 5; gear++) {
    if (dueGear(tick, gear)) counts[gear]++;
  }
  assert.deepEqual(Array.from(counts), [120_000, 12_000, 1_200, 60, 1]);
  assert.deepEqual(GEAR_DIVISORS, [1, 10, 100, 2000, 120000]);
  assert.equal(dueGear(0, 4), false);
  assert.throws(() => dueGear(1.5, 0));
  assert.throws(() => dueGear(2 ** 32, 0));
  assert.throws(() => dueGear(1, 5));
});

test('optional quantum state cannot exceed 16KiB or wrap a shift count', () => {
  for (const q of [-1, 3.5, 11, 32, NaN, Infinity]) assert.throws(() => createQuantumRegister(q));
  for (let q = 0; q <= 10; q++) {
    const register = createQuantumRegister(q);
    assert.equal(register.length, 2 * (2 ** q));
    assert.ok(register.byteLength <= 16384);
    assert.equal(register[0], 1);
    assert.equal(register.slice(1).every(x => x === 0), true);
  }
});
