import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createArena } from '../src/core/arena.ts';
import { EnergyLedger, DEFAULT_POOLS } from '../src/biology/ledger.ts';
import { CHEM } from '../src/biology/chemistry.ts';
import { MidpointChemistry } from '../scripts/experiments/midpoint-chemistry.ts';

function chemicalTrajectory(dt: number, lesion = 0) {
  const arena = createArena();
  const ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  ledger.initialize(DEFAULT_POOLS);
  const chemistry = new MidpointChemistry(ledger, arena.bio); chemistry.initialize();
  arena.bio[8] = 1; arena.bio[24] = lesion;
  for (let i = 0; i < Math.round(1 / dt); i++) chemistry.step(dt, true);
  chemistry.assertValid(); ledger.assertValid();
  return { bio: arena.bio, energyResidual: ledger.residual(), massResidual: chemistry.massResidual() };
}

test('isolated midpoint composition exhibits second-order inventory convergence in a smooth funded case', () => {
  const reference = chemicalTrajectory(0.0005), coarse = chemicalTrajectory(0.05), half = chemicalTrajectory(0.025);
  function inventoryError(candidate: typeof reference) {
    let maximum = 0;
    for (let index = CHEM.EXTERNAL; index <= CHEM.WASTE; index++) maximum = Math.max(maximum, Math.abs(candidate.bio[index] - reference.bio[index]));
    return maximum;
  }
  const ratio = inventoryError(coarse) / inventoryError(half);
  assert.ok(ratio > 3.7 && ratio < 4.3, `Expected approximate factor4 reduction, obtained${ratio}`);
});

test('experimental midpoint retains positivity and both conserved accounts across chemical lesions', () => {
  for (const lesion of [0, 2, 4, 8, 2 | 4 | 8]) {
    const result = chemicalTrajectory(0.05, lesion);
    assert.ok(result.energyResidual < 1e-12); assert.ok(result.massResidual < 1e-12);
    for (let slot = CHEM.EXTERNAL; slot <= CHEM.MODEL_VERSION; slot++) assert.ok(Number.isFinite(result.bio[slot]) && result.bio[slot] >= 0);
  }
});
