import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EnergyLedger, DEFAULT_POOLS, POOL } from '../src/biology/ledger.ts';

function ledger(): EnergyLedger {
  const result = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  result.initialize(DEFAULT_POOLS);
  return result;
}

test('compensated ledger closes after 10000 bounded transfers and external accounting', () => {
  const energy = ledger();
  energy.input(POOL.PATCH, 0.125);
  energy.output(POOL.PATCH, 0.025);
  for (let i = 0; i < 10000; i++) {
    energy.transfer(POOL.PATCH, POOL.GUT, 1e-6);
    energy.transfer(POOL.GUT, POOL.BLOOD, 9e-7);
    energy.transfer(POOL.BLOOD, POOL.HEAT, 8e-7);
    energy.assertValid();
  }
  assert.ok(energy.residual() < 1e-12);
  assert.ok(Math.abs(energy.total() - 1.1) < 1e-14);
});

test('transfers clamp to donor and reject bad units of arithmetic', () => {
  const energy = ledger();
  assert.equal(energy.transfer(POOL.ATP, POOL.HEAT, 1), 0.02);
  assert.equal(energy.value(POOL.ATP), 0);
  assert.throws(() => energy.transfer(POOL.PATCH, POOL.GUT, NaN));
  assert.throws(() => energy.transfer(POOL.PATCH, POOL.GUT, -1));
  assert.throws(() => energy.input(100, 1));
  assert.throws(() => energy.output(POOL.PATCH, Infinity));
  energy.assertValid();
});

test('one-way heat and numerical-damping sinks cannot finance ATP', () => {
  const energy = ledger();
  energy.transfer(POOL.PATCH, POOL.HEAT, 0.02);
  energy.transfer(POOL.PATCH, POOL.DISS, 0.01);
  energy.assertValid();
  assert.throws(() => energy.transfer(POOL.HEAT, POOL.ATP, 0.01), /sink/);
  assert.throws(() => energy.output(POOL.DISS, 0.005), /sink/);
  // A balanced sink-to-ATP mutation still fails the second law even with zero net drift.
  energy.pools[POOL.HEAT] -= 0.001;
  energy.pools[POOL.ATP] += 0.001;
  assert.throws(() => energy.assertValid(), /sink decreased/);
});

test('gross and near-threshold energy leak mutants are rejected', () => {
  for (const leak of [1e-5, 2e-11]) {
    const energy = ledger();
    energy.pools[POOL.PATCH] -= leak;
    assert.ok(energy.residual() > 1e-12);
    assert.throws(() => energy.assertValid(), /closure/);
  }
});

test('sub-ULP heat increments are retained by compensation', () => {
  const energy = ledger();
  energy.input(POOL.HEAT, 1e5);
  for (let i = 0; i < 10000; i++) energy.transfer(POOL.PATCH, POOL.HEAT, 1e-12);
  assert.ok(Math.abs(energy.value(POOL.HEAT) - (1e5 + 1e-8)) < 2e-11);
  energy.assertValid();
});

test('forged negative metadata cannot yield a passing negative residual', () => {
  for (const [slot, value] of [[0, -1], [1, -1], [2, -1], [3, -1], [4, -1], [5, -1], [6, -1]]) {
    const energy = ledger();
    energy.state[slot] = value;
    assert.throws(() => energy.assertValid(), /nonnegative/);
    if (slot < 5) assert.equal(energy.residual(), Infinity);
  }
  const compensatedImport = ledger();
  compensatedImport.state[1] = 1;
  compensatedImport.state[2] = -2;
  assert.equal(compensatedImport.residual(), Infinity);
  assert.throws(() => compensatedImport.assertValid(), /nonnegative/);
});

test('zero and overflowing denominators are handled explicitly; validation is read-only', () => {
  const empty = ledger();
  empty.initialize(Array(11).fill(0));
  assert.equal(empty.residual(), 0);
  empty.assertValid();
  empty.pools[POOL.PATCH] = 1e-20;
  assert.equal(empty.residual(), Infinity);
  assert.throws(() => empty.assertValid(), /closure/);
  const overflowing = ledger();
  overflowing.state[0] = 1e308;
  overflowing.state[1] = 1e308;
  assert.equal(overflowing.residual(), Infinity);
  assert.throws(() => overflowing.assertValid(), /finite/);
  const energy = ledger();
  energy.transfer(POOL.PATCH, POOL.HEAT, 0.01);
  const before = energy.state.slice();
  energy.assertValid();
  energy.assertValid();
  assert.deepEqual(energy.state, before);
});
