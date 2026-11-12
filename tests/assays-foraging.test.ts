import test from 'node:test';
import assert from 'node:assert/strict';
import { createArena } from '../src/core/arena.ts';
import { EnergyLedger, POOL } from '../src/biology/ledger.ts';
import { Metabolism, BIO } from '../src/biology/metabolism.ts';
import { LocalForagingWorld, FORAGE, FORAGING_WORLD_PARAMETERS } from '../src/assays/foraging-world.ts';
import { createForagingCase, runForagingCase } from '../src/assays/foraging.ts';

test('finite spatial patch inventories and paid action conserve energy and chemical moieties over 10k steps', () => {
  const c = createForagingCase(100, 'simple', 'distributed');
  for (let i = 0; i < 10_000; i++) { c.world.step(); if (i % 100 === 0) c.world.assertValid(); }
  c.world.assertValid();
  assert.ok(c.world.state[FORAGE.DISTANCE] > 0);
  assert.ok(c.world.state[FORAGE.CONSUMED] > 0);
  assert.ok(c.ledger.residual() < 1e-12);
  assert.ok(c.metabolism.chemistry.massResidual() < 1e-12);
  assert.ok(Math.abs(c.world.state[FORAGE.TRAVEL_ENERGY] - c.world.state[FORAGE.DISTANCE] * 0.00015 / 0.25) < 1e-12);
});

test('TTC can initiate paid search before local contact and hypoglycemia; selective lesion removes only anticipation', () => {
  const intact = createForagingCase(100, 'intact', 'scarcity');
  const lesion = createForagingCase(100, 'ttc-lesion', 'scarcity');
  for (const c of [intact, lesion]) c.metabolism.bio[BIO.TTC] = 10;
  intact.world.step(); lesion.world.step();
  assert.equal(intact.world.state[FORAGE.TTC_STARTS], 1);
  assert.ok(intact.world.state[FORAGE.FIRST_TTC_BLOOD] > 0.008);
  assert.ok(intact.world.state[FORAGE.DISTANCE] > 0);
  assert.equal(intact.world.state[FORAGE.FIRST_CONTACT], -1);
  assert.equal(lesion.world.state[FORAGE.DISTANCE], 0);
  assert.equal(lesion.world.state[FORAGE.TTC_STARTS], 0);
  // The lesion retains reactive action through the same sensors and motors.
  lesion.ledger.transfer(POOL.BLOOD, POOL.STORES, lesion.ledger.value(POOL.BLOOD) - 0.012);
  lesion.world.step(); lesion.world.assertValid();
  assert.equal(lesion.world.state[FORAGE.REACTIVE_STARTS], 1);
  assert.ok(lesion.world.state[FORAGE.DISTANCE] > 0);
});

test('distant patch positions cannot steer the controller before entering local sensor range', () => {
  const a = createForagingCase(101, 'simple', 'scarcity'), b = createForagingCase(101, 'simple', 'scarcity');
  b.world.positions[0] = 12; b.world.positions[1] = 22;
  a.world.state[FORAGE.SEARCHING] = b.world.state[FORAGE.SEARCHING] = 1;
  for (let i = 0; i < 80; i++) { a.world.step(); b.world.step(); }
  assert.equal(a.world.state[FORAGE.POSITION], b.world.state[FORAGE.POSITION]);
  assert.equal(a.world.state[FORAGE.HEADING], b.world.state[FORAGE.HEADING]);
  assert.deepEqual(a.arena.pools, b.arena.pools);
  assert.equal(a.world.state[FORAGE.SENSOR_LEFT], 0);
  assert.equal(a.world.state[FORAGE.SENSOR_RIGHT], 0);
});

test('copying the explicit physiology and world views resumes bit-identically', () => {
  const a = createForagingCase(102, 'intact', 'scarcity-load');
  for (let i = 0; i < 1000; i++) a.world.step();
  const arena = createArena(); new Uint8Array(arena.buffer).set(new Uint8Array(a.arena.buffer));
  const ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  const metabolism = new Metabolism(ledger, arena.bio);
  const resumed = new LocalForagingWorld(ledger, metabolism, a.world.state.slice());
  resumed.assertValid();
  for (let i = 0; i < 2000; i++) { a.world.step(); resumed.step(); }
  assert.deepEqual(new Uint8Array(arena.buffer), new Uint8Array(a.arena.buffer));
  assert.deepEqual(resumed.state, a.world.state);
});

test('an unfunded motor command cannot move before later metabolic replenishment', () => {
  const c = createForagingCase(103, 'intact', 'scarcity');
  c.ledger.transfer(POOL.ATP, POOL.HEAT, c.ledger.value(POOL.ATP)); c.metabolism.bio[BIO.TTC] = 10;
  c.world.step();
  assert.equal(c.world.state[FORAGE.DISTANCE], 0);
  assert.equal(c.world.state[FORAGE.TRAVEL_ENERGY], 0);
  assert.ok(c.ledger.value(POOL.ATP) > 0);
  c.world.step(); assert.ok(c.world.state[FORAGE.DISTANCE] > 0);
});

test('sham preserves trajectory and competent simple baseline receives the same initial resources', () => {
  const a = runForagingCase(104, 'intact', 'scarcity-load', 120);
  const b = runForagingCase(104, 'sham', 'scarcity-load', 120);
  assert.deepEqual(a.finalPools, b.finalPools);
  const wa = [...a.finalWorld], wb = [...b.finalWorld]; wa[FORAGE.ARM] = wb[FORAGE.ARM];
  assert.deepEqual(wa, wb);
  const simple = createForagingCase(104, 'simple', 'scarcity-load');
  const intact = createForagingCase(104, 'intact', 'scarcity-load');
  assert.deepEqual(simple.arena.pools, intact.arena.pools);
  assert.deepEqual(simple.world.positions, intact.world.positions);
  assert.equal(simple.metabolism.bio[BIO.LESION_BITS] & 64, 64, 'simple must also disable the TTC intake term');
  assert.equal(intact.metabolism.bio[BIO.LESION_BITS] & 64, 0);
  simple.metabolism.bio[BIO.TTC] = 1;
  simple.world.step();
  assert.equal(simple.world.state[FORAGE.TTC_STARTS], 0);
  assert.equal(simple.world.state[FORAGE.DISTANCE], 0, 'normal blood/gut must not trigger simple search from TTC alone');
  simple.world.assertValid();
  assert.equal(FORAGING_WORLD_PARAMETERS.speed, 0.25);
});

test('forged world inventory, event state and overlapping views are rejected', () => {
  const c = createForagingCase(105, 'intact', 'distributed');
  c.world.energy[0] += 1e-8;
  assert.throws(() => c.world.assertValid(), /inventory/);
  c.world.energy[0] -= 1e-8;
  c.world.state[FORAGE.TTC_STARTS] = -1;
  assert.throws(() => c.world.assertValid(), /Negative/);
  assert.throws(() => new LocalForagingWorld(c.ledger, c.metabolism, c.metabolism.bio), /overlaps/);
  assert.throws(() => createForagingCase(0, 'intact', 'scarcity'), /practice|partition|seed/i);
});
