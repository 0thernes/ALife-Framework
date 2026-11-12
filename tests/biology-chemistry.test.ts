import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EnergyLedger, DEFAULT_POOLS, POOL } from '../src/biology/ledger.ts';
import { BIO, Metabolism } from '../src/biology/metabolism.ts';
import { Chemistry, CHEM, REACTIONS, MOIETY_WEIGHTS } from '../src/biology/chemistry.ts';

function create() {
  const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  ledger.initialize(DEFAULT_POOLS);
  const bio = new Float64Array(64);
  const metabolism = new Metabolism(ledger, bio);
  metabolism.initialize();
  return { ledger, bio, chemistry: metabolism.chemistry, metabolism };
}

test('every explicit reaction conserves its integer moiety-weighted stoichiometry', () => {
  assert.equal(REACTIONS.length, 32);
  for (const reaction of REACTIONS) {
    const massDelta = reaction.stoichiometry.reduce((sum, coefficient, i) => sum + coefficient * MOIETY_WEIGHTS[i], 0);
    assert.equal(massDelta, 0, reaction.id);
    assert.ok(reaction.heatCost >= 0);
    assert.ok(reaction.stoichiometry.every(Number.isInteger));
  }
});

test('10000 varied-duration steps preserve mass, nonnegative species and energy', () => {
  const { ledger, bio, chemistry } = create();
  for (let i = 0; i < 10000; i++) {
    const dt = i % 3 === 0 ? 0.0005 : i % 3 === 1 ? 0.05 : 1;
    // Explicit chemostat fuel supply is accounted as energy import, never a hidden refill.
    ledger.input(POOL.ATP, 0.0004 * dt);
    chemistry.step(dt, true);
    chemistry.assertValid();
    ledger.assertValid();
    for (let slot = CHEM.EXTERNAL; slot <= CHEM.WASTE; slot++) assert.ok(bio[slot] >= 0);
  }
  assert.ok(chemistry.massResidual() < 1e-12);
  assert.ok(ledger.residual() < 1e-12);
  assert.ok(bio[CHEM.COMPLETED_COPIES] > 0);
  assert.ok(bio[CHEM.WASTE] > 0);
});

test('polymer progression completes templates and all three synthesis knockouts prevent reproductive readiness', () => {
  const intact = create();
  const aKnockout = create();
  const tKnockout = create();
  const vKnockout = create();
  aKnockout.metabolism.setLesion('chemotonA', true);
  tKnockout.metabolism.setLesion('chemotonT', true);
  vKnockout.metabolism.setLesion('chemotonV', true);
  let intactReady = false;
  let observedIntermediate = false;
  for (let tick = 0; tick < 40000; tick++) {
    for (const specimen of [intact, aKnockout, tKnockout, vKnockout]) {
      specimen.ledger.input(POOL.ATP, 0.0004 * 0.05);
      specimen.chemistry.step(0.05, true);
    }
    observedIntermediate ||= intact.bio[CHEM.P4] > 0;
    intactReady ||= intact.chemistry.ready;
    assert.equal(aKnockout.chemistry.ready, false);
    assert.equal(tKnockout.chemistry.ready, false);
    assert.equal(vKnockout.chemistry.ready, false);
  }
  assert.ok(observedIntermediate);
  assert.ok(intactReady);
  assert.ok(intact.bio[CHEM.COMPLETED_COPIES] > 0.125);
  assert.equal(vKnockout.bio[CHEM.COMPLETED_COPIES], 0);
  assert.ok(aKnockout.bio[CHEM.A] < intact.bio[CHEM.A]);
  assert.ok(tKnockout.bio[CHEM.T] < intact.bio[CHEM.T]);
  for (const specimen of [intact, aKnockout, tKnockout, vKnockout]) {
    specimen.chemistry.assertValid();
    specimen.ledger.assertValid();
  }
});

test('zero ATP prevents synthetic production and assembly while turnover remains conservative', () => {
  const { ledger, bio, chemistry } = create();
  ledger.transfer(POOL.ATP, POOL.HEAT, ledger.value(POOL.ATP));
  const initialA = bio[CHEM.A];
  for (let i = 0; i < 1000; i++) chemistry.step(0.05, true);
  assert.equal(bio[CHEM.AUTOCATALYSIS_RATE], 0);
  assert.equal(bio[CHEM.LIPID_RATE], 0);
  assert.equal(bio[CHEM.POLYMER_RATE], 0);
  assert.ok(bio[CHEM.A] < initialA);
  chemistry.assertValid();
  ledger.assertValid();
});

test('chemical state resumes bit-exactly from arena views and integrated mortality preserves moieties', () => {
  const original = create();
  for (let i = 0; i < 1000; i++) original.metabolism.step(0.05, true);
  const restoredLedger = new EnergyLedger(original.ledger.pools.slice(), original.ledger.compensation.slice(), original.ledger.state.slice());
  const restoredBio = original.bio.slice();
  const restored = new Metabolism(restoredLedger, restoredBio);
  for (let i = 0; i < 1000; i++) {
    original.metabolism.step(0.05, i % 5 !== 0);
    restored.step(0.05, i % 5 !== 0);
  }
  assert.deepEqual(restoredBio, original.bio);
  assert.deepEqual(restoredLedger.pools, original.ledger.pools);
  const noFood = create();
  for (let i = 0; i < 100000 && noFood.metabolism.alive; i++) noFood.metabolism.step(0.05, false);
  assert.equal(noFood.bio[BIO.ALIVE], 0);
  assert.ok(noFood.bio[CHEM.WASTE] > 0);
  assert.equal(noFood.bio[CHEM.READY], 0);
  noFood.metabolism.assertValid();
  noFood.ledger.assertValid();
});

test('independent mass validation detects leaks and inconsistent derived caches', () => {
  const leaked = create();
  leaked.bio[CHEM.EXTERNAL] -= 1e-7;
  assert.throws(() => leaked.chemistry.assertValid(), /mass closure/);
  const forged = create();
  forged.bio[BIO.A] *= 0.5;
  assert.throws(() => forged.chemistry.assertValid(), /cache mismatch/);
  const wrongVersion = create();
  wrongVersion.bio[CHEM.MODEL_VERSION] = 1;
  assert.throws(() => wrongVersion.chemistry.assertValid(), /version/);
});
