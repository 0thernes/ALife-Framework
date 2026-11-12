import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EnergyLedger, DEFAULT_POOLS, POOL } from '../src/biology/ledger.ts';
import { BIO, Metabolism, michaelisRemaining, DIGESTION_KM, DIGESTION_VMAX } from '../src/biology/metabolism.ts';
import { CHEM } from '../src/biology/chemistry.ts';

function create(): { energy: EnergyLedger; body: Metabolism } {
  const energy = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  energy.initialize(DEFAULT_POOLS);
  const body = new Metabolism(energy, new Float64Array(64));
  body.initialize();
  return { energy, body };
}

test('10000 chemistry steps stay finite, positive and energetically closed', () => {
  const { energy, body } = create();
  for (let i = 0; i < 10000; i++) {
    body.step(0.05, i % 200 < 150);
    energy.assertValid();
    assert.ok(body.bio[BIO.Z1] >= 0 && body.bio[BIO.Z2] >= 0);
    assert.ok(body.bio.every(Number.isFinite));
  }
  assert.ok(energy.residual() < 1e-12);
  assert.ok(energy.value(POOL.HEAT) > 0.1);
  assert.ok(energy.value(POOL.PATCH) < DEFAULT_POOLS[POOL.PATCH]);
});

test('implicit digestion handles a 100 Km shock without exceeding Vmax', () => {
  const old = DIGESTION_KM * 100;
  for (const dt of [0.0005, 0.05, 1, 1000]) {
    const next = michaelisRemaining(old, dt, DIGESTION_VMAX, DIGESTION_KM);
    assert.ok(next >= 0 && next <= old);
    assert.ok((old - next) / dt <= DIGESTION_VMAX * (1 + 1e-10));
    assert.ok(Math.abs(next + dt * DIGESTION_VMAX * next / (DIGESTION_KM + next) - old) < 1e-13);
  }
  assert.throws(() => michaelisRemaining(-1, 1, 1, 1));
  const { energy, body } = create();
  energy.input(POOL.GUT, old);
  for (let i = 0; i < 100; i++) {
    body.step(0.05, false);
    assert.ok(body.bio[BIO.UPTAKE_RATE] <= DIGESTION_VMAX);
    energy.assertValid();
  }
});

test('digestion and each chemical-cycle lesion alter active physiology', () => {
  const intact = create();
  const digestion = create();
  digestion.body.setLesion('digestion', true);
  for (let i = 0; i < 1000; i++) {
    intact.body.step(0.05, true);
    digestion.body.step(0.05, true);
  }
  assert.equal(digestion.body.bio[BIO.UPTAKE_RATE], 0);
  assert.notEqual(intact.energy.value(POOL.GUT), digestion.energy.value(POOL.GUT));
  for (const [lesion, index] of [['chemotonA', CHEM.A], ['chemotonT', CHEM.T], ['chemotonV', CHEM.P8]] as const) {
    const mutant = create();
    mutant.body.setLesion(lesion, true);
    for (let i = 0; i < 1000; i++) mutant.body.step(0.05, true);
    assert.ok(mutant.body.bio[index] < intact.body.bio[index]);
    mutant.energy.assertValid();
  }
});

test('fasting progresses across reserve regimes and mortality is irreversible', () => {
  const { energy, body } = create();
  let seenGlycogen = false;
  let seenLipid = false;
  let seenProteolysis = false;
  for (let i = 0; i < 100000 && body.alive; i++) {
    body.step(0.05, false);
    seenGlycogen ||= body.bio[BIO.PHASE] === 1;
    seenLipid ||= body.bio[BIO.PHASE] === 2;
    seenProteolysis ||= body.bio[BIO.PHASE] === 3;
    if (i % 100 === 0) energy.assertValid();
  }
  assert.ok(seenGlycogen && seenLipid && seenProteolysis);
  assert.equal(body.alive, false);
  assert.equal(energy.value(POOL.TISSUE), 0);
  assert.ok(energy.value(POOL.DETRITUS) > 0);
  const deadState = body.bio.slice();
  const deadPools = energy.pools.slice();
  body.step(1, true);
  assert.deepEqual(body.bio, deadState);
  assert.deepEqual(energy.pools, deadPools);
  energy.assertValid();
});

test('serializable arrays contain every physiology state needed to resume', () => {
  const uninterrupted = create();
  for (let i = 0; i < 500; i++) uninterrupted.body.step(0.05, true);
  const restoredLedger = new EnergyLedger(uninterrupted.energy.pools.slice(), uninterrupted.energy.compensation.slice(), uninterrupted.energy.state.slice());
  const restored = new Metabolism(restoredLedger, uninterrupted.body.bio.slice());
  for (let i = 0; i < 500; i++) {
    uninterrupted.body.step(0.05, i % 30 !== 0);
    restored.step(0.05, i % 30 !== 0);
  }
  assert.deepEqual(restored.bio, uninterrupted.body.bio);
  assert.deepEqual(restoredLedger.pools, uninterrupted.energy.pools);
  assert.deepEqual(restoredLedger.compensation, uninterrupted.energy.compensation);
});

test('semantic restore validation rejects finite but impossible physiology', () => {
  for (const [index, value] of [
    [BIO.Z1, -1], [BIO.Z2, -1], [BIO.A, -0.01], [BIO.T, 1], [BIO.V, 1],
    [BIO.GLYCOGEN, 1], [BIO.ALIVE, 2], [BIO.PHASE, 1.5], [BIO.PHASE, 4],
    [BIO.LESION_BITS, 0.5], [BIO.LESION_BITS, 256], [BIO.BASAL_MULTIPLIER, -1],
    [BIO.CCK, 1.1], [BIO.TTC, 1e6 + 1], [BIO.HYPOGLYCEMIA_TIME, 1],
    [BIO.BLOOD_SETPOINT, 0],
  ]) {
    const { body } = create();
    body.bio[index] = value;
    assert.throws(() => body.assertValid(), Error, `slot ${index}: ${value}`);
  }
  const forgedDead = create();
  forgedDead.body.bio[BIO.ALIVE] = 0;
  assert.throws(() => forgedDead.body.assertValid(), /Dead physiology retains/);
});

test('physiology validation is read-only and accepts real live/dead trajectories', () => {
  const { energy, body } = create();
  body.bio[BIO.BLOOD_SLOPE] = -0.01;
  body.assertValid();
  for (let i = 0; i < 100000 && body.alive; i++) {
    body.step(0.05, false);
    if (i % 100 === 0) body.assertValid();
  }
  assert.equal(body.alive, false);
  const beforeBio = body.bio.slice();
  const beforeMetadata = energy.state.slice();
  body.assertValid();
  assert.deepEqual(body.bio, beforeBio);
  assert.deepEqual(energy.state, beforeMetadata);
});
