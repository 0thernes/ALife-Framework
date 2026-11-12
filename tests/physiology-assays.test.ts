import test from 'node:test';
import assert from 'node:assert/strict';
import { runPhysiologyCase, runPhysiologyPilot } from '../src/assays/physiology.ts';

test('pilot arms share seed-derived nuisance conditions without observing heldout seeds', () => {
  const intact = runPhysiologyCase({ seed: 100, seconds: 10 });
  const lesion = runPhysiologyCase({ seed: 100, seconds: 10, lesion: 'digestion' });
  assert.equal(intact.basalMultiplier, lesion.basalMultiplier);
  assert.notDeepEqual(intact.finalPools, lesion.finalPools);
  assert.notEqual(runPhysiologyCase({ seed: 101, seconds: 10 }).basalMultiplier, intact.basalMultiplier);
  assert.throws(() => runPhysiologyCase({ seed: 5000, seconds: 10 }));
  assert.equal(intact.proteinSparedSeconds, null);
  assert.equal(intact.censored, true);
});

test('pilot cannot silently repeat seeds or relabel practice output as qualification', () => {
  assert.throws(() => runPhysiologyPilot([100, 100]));
  const result = runPhysiologyPilot([100]);
  assert.equal(result.acceptance, 'unqualified-practice-pilot');
  assert.equal(result.diagnosticStatistics.length, 3);
  assert.equal(result.cases[0].clamp.intact.maxEnergyResidual < 1e-12, true);
});
