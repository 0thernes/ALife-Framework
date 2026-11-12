import test from 'node:test';
import assert from 'node:assert/strict';
import { runSchedule, compareSchedule, scheduleTrace } from '../src/assays/multirate.ts';
import { foundationNumericalContract } from '../src/assays/integration-contract.ts';
import { evaluateConvergence } from '../src/assays/convergence.ts';
import { Simulation } from '../src/simulation.ts';

test('multirate assay executes the actual chemistry and matches the production schedule', () => {
  const result = runSchedule(442, 10000, 100);
  const production = new Simulation(442); production.advance(10000);
  production.telemetry().poolNames.forEach((name, index) => assert.equal(result.observables[name], production.ledger.value(index)));
  assert.equal(result.chemistrySteps, 100);
  assert.equal(result.physiologyMicrosteps, 500);
  assert.equal(runSchedule(442, 10000, 1).chemistrySteps, 10000);
});

test('fine and bounded schedules preserve death under a conservative blood-drain challenge', () => {
  const options = { scenario: 'blood-drain' as const, captureTransitions: true };
  const single = runSchedule(442, 180000, 1, options);
  const coarse = runSchedule(442, 180000, 100, options);
  assert.equal(single.alive, false); assert.equal(coarse.alive, false);
  const death = (run: typeof single) => run.transitions!.find(event => event.key === 'bio.ALIVE')!.timeSeconds;
  assert.ok(death(single) > 65 && death(single) < 67);
  assert.ok(Math.abs(death(coarse) - death(single)) < 0.05);
  assert.equal(single.timingEligible, false); assert.equal(coarse.timingEligible, false);
  const comparison = evaluateConvergence(scheduleTrace(single), scheduleTrace(coarse), foundationNumericalContract());
  assert.equal(comparison.comparisons.find(row => row.name === 'bio.ALIVE')!.eventSequenceMatches, true);
  assert.equal(comparison.withinRegisteredNumericalBudget, false); // Remaining numeric error must remain visible.
  assert.ok(single.maxDrift < 1e-12 && coarse.maxDrift < 1e-12);
});

test('diagnostic event logging does not alter numerical state and missing logs reject', () => {
  const plain = runSchedule(442, 10000, 100);
  const traced = runSchedule(442, 10000, 100, { captureTransitions: true });
  assert.deepEqual(traced.observables, plain.observables);
  assert.equal(plain.timingEligible, true); assert.equal(traced.timingEligible, false);
  assert.throws(() => scheduleTrace(plain), /transition logging/);
  assert.throws(() => compareSchedule(plain, { ...plain, scenario: 'blood-drain' }), /challenge/);
});

test('schedule error cannot be hidden by an unrelated scale or mismatched seed', () => {
  const reference = runSchedule(442, 2000, 100);
  const altered = { ...reference, observables: { ...reference.observables, E_blood: reference.observables.E_blood * 1.02 } };
  const result = compareSchedule(reference, altered);
  assert.ok(result.maxRelativeError > 0.019);
  assert.throws(() => compareSchedule(reference, { ...altered, seed: 443 }));
});
