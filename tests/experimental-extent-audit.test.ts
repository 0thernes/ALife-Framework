import test from 'node:test';
import assert from 'node:assert/strict';
import { createArena } from '../src/core/arena.ts';
import { EnergyLedger, DEFAULT_POOLS, POOL } from '../src/biology/ledger.ts';
import { BIO } from '../src/biology/metabolism.ts';
import { CHEM, REACTIONS, MOIETY_WEIGHTS } from '../src/biology/chemistry.ts';
import { ExtentAuditedFluxMetabolism } from '../scripts/experiments/extent-audited-flux.ts';

function system(depleted = false) {
  const arena = createArena(), ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  const initial = [...DEFAULT_POOLS];
  if (depleted) for (const p of [POOL.BLOOD, POOL.ATP, POOL.STORES, POOL.GUT]) initial[p] = 0;
  ledger.initialize(initial);
  const model = new ExtentAuditedFluxMetabolism(ledger, arena.bio); model.initialize();
  return { arena, ledger, model };
}
function checkedStep(s: ReturnType<typeof system>, dt: number, food: boolean, drain: number) {
  const oldPools = Array.from({ length: 11 }, (_, i) => s.ledger.value(i));
  const oldSpecies = Array.from(s.arena.bio.slice(CHEM.EXTERNAL, CHEM.WASTE + 1));
  const oldElapsed = s.arena.bio[BIO.ELAPSED];
  const living = s.model.stepWithFlux(dt, food, drain);
  const transfers = s.model.lastAcceptedTransfers, extents = s.model.lastAcceptedReactionExtents;
  assert.ok(transfers.every(x => x >= 0 && Number.isFinite(x)), 'no reversed directed energy transfer');
  assert.ok(extents.every(x => x >= 0 && Number.isFinite(x)), 'no reversed irreversible reaction');
  for (let i = 0; i < 11; i++) {
    let delta = 0;
    for (let j = 0; j < 11; j++) delta += transfers[j * 11 + i] - transfers[i * 11 + j];
    assert.ok(Math.abs(s.ledger.value(i) - oldPools[i] - delta) < 3e-14, `pool${i} reconciles accepted transfers including death`);
  }
  for (let i = 0; i < 20; i++) {
    let delta = -s.model.lastDeactivatedSpecies[i];
    for (let r = 0; r < REACTIONS.length; r++) delta += REACTIONS[r].stoichiometry[i] * extents[r];
    if (i === CHEM.WASTE - CHEM.EXTERNAL) for (let j = 0; j < 20; j++) delta += MOIETY_WEIGHTS[j] * s.model.lastDeactivatedSpecies[j];
    assert.ok(Math.abs(s.arena.bio[CHEM.EXTERNAL + i] - oldSpecies[i] - delta) < 3e-13, `species${i} reconciles stoichiometry and explicit death conversion`);
  }
  let activationEnergy = 0, assemblyHeat = 0;
  for (let r = 0; r < REACTIONS.length; r++) {
    activationEnergy += Math.max(0, REACTIONS[r].tissueEnergy) * extents[r];
    assemblyHeat += REACTIONS[r].heatCost * extents[r];
  }
  assert.ok(Math.abs(transfers[POOL.ATP * 11 + POOL.TISSUE] - activationEnergy) < 1e-15, 'chemical extent funds its declared tissue energy');
  assert.ok(Math.abs(transfers[POOL.ATP * 11 + POOL.HEAT] - assemblyHeat - s.model.lastAcceptedFluxes[2]) < 1e-15, 'ATP heat decomposes into chemistry plus basal spending');
  assert.ok(Math.abs(s.arena.bio[BIO.ELAPSED] - oldElapsed - living) < 1e-11);
  assert.ok(s.model.lastMapAttempts <= 63 && s.model.lastAdaptiveSubsteps <= 32);
  assert.ok(s.model.lastEventIterations <= 24);
  s.model.assertValid(); s.ledger.assertValid();
  assert.ok(s.model.chemistry.massResidual() < 1e-12);
  return living;
}

test('accepted irreversible extents reconstruct every species and energy pool under changing input', () => {
  const s = system();
  for (let i = 0; i < 800; i++) checkedStep(s, 0.01, i % 100 < 65, i >= 400 ? 0.003 : 0);
  assert.equal(s.model.alive, true);
});

test('depleted donors and localized death retain only accepted reaction and transfer quantities', () => {
  const s = system(true);
  s.arena.bio[BIO.ELAPSED] = 20; s.arena.bio[BIO.DAMAGE] = 14.995;
  const living = checkedStep(s, 0.01, false, 0.003);
  assert.ok(Math.abs(living - .005) < 1e-8);
  assert.equal(s.model.alive, false);
  assert.ok(s.model.lastDeactivatedSpecies.some(x => x > 0));
  assert.ok(s.model.lastAcceptedTransfers[POOL.TISSUE * 11 + POOL.DETRITUS] > 0);
  checkedStep(s, .01, true, 0);
  assert.ok(s.model.lastAcceptedReactionExtents.every(x => x === 0));
  assert.ok(s.model.lastAcceptedTransfers.every(x => x === 0));
});

test('extent audit scratch and adaptive replay leave no hidden future state', () => {
  const a = system(), b = system();
  for (let i = 0; i < 100; i++) checkedStep(a, .01, true, 0);
  new Uint8Array(b.arena.buffer).set(new Uint8Array(a.arena.buffer));
  const restored = new ExtentAuditedFluxMetabolism(b.ledger, b.arena.bio);
  for (let i = 0; i < 200; i++) {
    a.model.stepWithFlux(.01, i % 20 < 5, .003); restored.stepWithFlux(.01, i % 20 < 5, .003);
    assert.deepEqual(restored.lastAcceptedReactionExtents, a.model.lastAcceptedReactionExtents);
    assert.deepEqual(restored.lastAcceptedTransfers, a.model.lastAcceptedTransfers);
  }
  assert.deepEqual(new Uint8Array(a.arena.buffer), new Uint8Array(b.arena.buffer));
});

test('each experimental step rejects invalid forcing before touching authoritative bytes', () => {
  const s = system(), before = new Uint8Array(s.arena.buffer).slice();
  for (const args of [[.011, true, 0], [.01, true, .101], [NaN, false, 0], [.01, 1, 0]] as const) {
    assert.throws(() => s.model.stepWithFlux(args[0], args[1] as boolean, args[2]));
  }
  assert.deepEqual(new Uint8Array(s.arena.buffer), before);
});
