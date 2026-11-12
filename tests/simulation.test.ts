import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Simulation } from '../src/simulation.ts';
import { POOL } from '../src/biology/ledger.ts';
import { BIO } from '../src/biology/metabolism.ts';
import { scanCreatureSource } from '../scripts/source-policy.ts';
import { milestones, qualification } from '../src/spec/status.ts';

const hash = (s: Simulation) => createHash('sha256').update(s.snapshot()).digest('hex');

test('10,000 ticks replay exactly through a checkpoint at tick 5,000', () => {
  const uninterrupted = new Simulation();
  uninterrupted.advance(5000);
  const checkpoint = uninterrupted.snapshot();
  const resumed = Simulation.restore(checkpoint);
  assert.equal(hash(resumed), hash(uninterrupted));
  uninterrupted.advance(5000); resumed.advance(5000);
  assert.equal(hash(resumed), hash(uninterrupted));
  assert.ok(uninterrupted.ledger.residual() < 1e-12);
});

test('telemetry frequency and snapshot inspection cannot change the 10,000-tick trajectory', () => {
  const headless = new Simulation(), observed = new Simulation();
  const arena = observed.arena.buffer;
  headless.advance(10000);
  for (let i = 0; i < 100; ++i) {
    observed.advance(100); observed.telemetry(true, i % 2 ? 1 : 60); observed.snapshot();
  }
  assert.equal(hash(observed), hash(headless));
  assert.equal(observed.arena.buffer, arena);
});

test('five-gear cadence is exact and counters survive restoration', () => {
  const s = new Simulation(); s.advance(120000);
  assert.deepEqual(s.telemetry().gearCalls, [120000, 12000, 1200, 60, 1]);
  assert.deepEqual(Simulation.restore(s.snapshot()).telemetry().gearCalls, s.telemetry().gearCalls);
});

test('nutrient and lesion interventions persist through checkpoint replay', () => {
  const a = new Simulation(); a.setFood(false); a.setLesion('digestion'); a.advance(5000);
  const b = Simulation.restore(a.snapshot());
  assert.equal(b.foodAvailable, false); assert.equal(b.lesion, 'digestion');
  a.advance(5000); b.advance(5000); assert.equal(hash(a), hash(b));
  assert.throws(() => a.setLesion('made-up'));
});

test('longer starvation conserves energy and eventually makes mortality irreversible', () => {
  const s = new Simulation(); s.setFood(false);
  s.advance(2_000_000);
  s.ledger.assertValid();
  assert.equal(s.metabolism.alive, false, 'fasting must actually reach mortality in this assay');
  s.setFood(true); s.setLesion('none'); s.advance(10000);
  assert.equal(s.metabolism.alive, false);
  assert.ok(s.ledger.residual() < 1e-12);
});

test('negative controls exercise real observation/ledger/source failure paths', () => {
  const leaking = new Simulation(); leaking.arena.pools[POOL.BLOOD] -= 2e-11;
  assert.throws(() => leaking.ledger.assertValid(), /drift|closure|conserv|residual/i);
  assert.ok(scanCreatureSource('const direction = worldState.food.x;').length > 0);
  const baseline = new Simulation(); baseline.advance(10000);
  const frozen = new Simulation();
  assert.notDeepEqual(frozen.telemetry().pools, baseline.telemetry().pools, 'frozen physiology must fail the active trajectory oracle independently of clock metadata');
  const shuffled = new Simulation(443); shuffled.advance(400000); baseline.advance(390000);
  assert.notEqual(shuffled.ledger.value(POOL.PATCH), baseline.ledger.value(POOL.PATCH), 'changed exogenous schedule must affect physiology');
  const cosmetic = new Simulation(), control = new Simulation();
  cosmetic.arena.voltages[0] += 1; // reserved neural capacity is not a declared active organ
  cosmetic.advance(10000); control.advance(10000);
  assert.deepEqual(cosmetic.telemetry().pools, control.telemetry().pools, 'disconnected perturbation has no physiological effect and fails a nonzero-effect criterion');
});

test('checksum-valid but semantically invalid checkpoints are rejected at the simulation boundary', () => {
  const alterations = [
    (s: Simulation) => { s.arena.bio[BIO.Z1] = -1; },
    (s: Simulation) => { s.arena.bio[BIO.ALIVE] = 2; },
    (s: Simulation) => { s.arena.bio[BIO.LESION_BITS] = 1; },
    (s: Simulation) => { s.arena.ledgerState[0] = -1; },
    (s: Simulation) => { s.arena.world[2] = 4; },
    (s: Simulation) => { s.arena.bio[BIO.A] = 1; },
    (s: Simulation) => { s.arena.bio[BIO.GLYCOGEN] = 1; },
  ];
  for (const alter of alterations) {
    const s = new Simulation(); alter(s);
    const bytes = s.snapshot(); // encoder recomputes a valid checksum
    assert.throws(() => Simulation.restore(bytes));
  }
});

test('catalogue tracks all 100 implemented milestones, 825 suite checks, and 13 release gates', () => {
  assert.equal(milestones.length, 100);
  assert.equal(milestones.filter(m => m.status === 'implemented').length, 100);
  assert.equal(milestones.filter(m => m.status === 'partial').length, 0);
  assert.equal(qualification.suiteChecksPassed, 825);
  assert.equal(qualification.milestonesQualified, 100);
  assert.equal(qualification.releaseGatesPassed, 13);
});
