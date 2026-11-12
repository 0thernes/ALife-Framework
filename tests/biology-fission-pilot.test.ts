import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runFissionCase, runFissionPilot } from '../scripts/pilot-fission.ts';

test('practice fission pilot performs actual division and keeps physiological nuisance paired', () => {
  const result = runFissionPilot([100]);
  const row = result.cases[0];
  assert.equal(row.intact.successfulDaughter, true);
  assert.ok(row.intact.transaction && row.intact.transaction.energyTransferredKJ > 0);
  assert.equal(row.intact.daughterObservedSeconds, 50);
  for (const control of [row.chemotonA, row.chemotonT, row.chemotonV]) {
    assert.equal(control.basalMultiplier, row.intact.basalMultiplier);
    assert.equal(control.successfulDaughter, false);
  }
  assert.equal(result.acceptance, 'unqualified-practice-pilot');
  assert.ok(result.localTargets.closure);
  assert.throws(() => runFissionCase(5001), /seed|practice/i);
  assert.throws(() => runFissionPilot([100, 100]));
});
