import { test } from 'node:test';
import assert from 'node:assert/strict';
import { solveContinuousDonor, durationBelow, advanceThresholdDamage } from '../scripts/experiments/continuous-donor.ts';

test('continuous donor honors every demand before depletion and priorities after exact depletion', () => {
  const amounts = new Float64Array(2), solution = { finalInventory: 0, depletionSeconds: null as number | null, netRateBeforeDepletion: 0 };
  // B0=.001, supply=.002, demands=.001+.003 -> depletion at .5s.
  solveContinuousDonor(0.001, 0.002, [0.001, 0.003], 1, amounts, solution);
  assert.equal(solution.depletionSeconds, 0.5); assert.equal(solution.finalInventory, 0);
  assert.equal(amounts[0], 0.001); assert.equal(amounts[1], 0.002);
  assert.ok(Math.abs(amounts[0] + amounts[1] - (0.001 + 0.002)) < 1e-18);
});

test('zero donor passes continuous inflow directly with no step-size-dependent stored residue', () => {
  for (const seconds of [0.05, 0.01, 0.0005]) {
    const amounts = new Float64Array(2), state = { finalInventory: -1, depletionSeconds: null as number | null, netRateBeforeDepletion: 0 };
    solveContinuousDonor(0, 0.0016, [0.0004, 0.003], seconds, amounts, state);
    assert.equal(state.finalInventory, 0); assert.equal(state.depletionSeconds, 0);
    assert.ok(Math.abs(amounts[0] / seconds - 0.0004) < 1e-18);
    assert.ok(Math.abs(amounts[1] / seconds - 0.0012) < 1e-18);
  }
});

test('splitting a constant-flow interval retains the same bookings and inventory', () => {
  const whole = new Float64Array(3), split = new Float64Array(3), total = new Float64Array(3);
  const full = { finalInventory: 0, depletionSeconds: null as number | null, netRateBeforeDepletion: 0 };
  const part = { ...full };
  solveContinuousDonor(0.001, 0.002, [0.0008, 0.0003, 0.004], 1, whole, full);
  let inventory = 0.001;
  for (let i = 0; i < 100; i++) {
    solveContinuousDonor(inventory, 0.002, [0.0008, 0.0003, 0.004], 0.01, split, part);
    inventory = part.finalInventory;
    for (let j = 0; j < 3; j++) total[j] += split[j];
  }
  assert.equal(inventory, full.finalInventory);
  for (let j = 0; j < 3; j++) assert.ok(Math.abs(total[j] - whole[j]) < 1e-16);
});

test('threshold durations and damage hit times localize within the interval', () => {
  assert.equal(durationBelow(0.01, -0.004, 1, 0.008), 0.5);
  assert.equal(durationBelow(0.006, 0.004, 1, 0.008), 0.5);
  assert.equal(durationBelow(0, -0.004, 1, 0), 0);
  const output = { damage: 0, hitSeconds: null as number | null };
  advanceThresholdDamage(0.01, -0.004, 1, 0.008, 14.8, 15, 0.1, output);
  assert.ok(Math.abs(output.hitSeconds! - 0.75) < 1e-13);
  assert.ok(Math.abs(output.damage - 15.25) < 1e-13);
  advanceThresholdDamage(0, -0.001, 0.01, 0.00005, 15, 15, 0.1, output);
  assert.equal(output.hitSeconds, 0);
  assert.equal(output.damage, 15.01, 'virtual event-search paths cannot freeze at the damage boundary');
});
