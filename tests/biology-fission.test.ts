import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EnergyLedger, DEFAULT_POOLS, POOL } from '../src/biology/ledger.ts';
import { Metabolism, BIO } from '../src/biology/metabolism.ts';
import { CHEM, FISSION_COST } from '../src/biology/chemistry.ts';
import { FissionTransaction, FISSION, EMPTY_DAUGHTER_POOLS } from '../src/biology/fission.ts';

function create(empty = false): Metabolism {
  const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  ledger.initialize(empty ? EMPTY_DAUGHTER_POOLS : DEFAULT_POOLS);
  const body = new Metabolism(ledger, new Float64Array(64));
  if (!empty) body.initialize();
  return body;
}
function readyMother(): Metabolism {
  const mother = create();
  for (let i = 0; i < 40000 && mother.alive && !mother.chemistry.ready; i++) mother.step(0.05, true);
  assert.ok(mother.alive && mother.chemistry.ready, 'finite-resource physiology must actually reach the gate');
  return mother;
}
function state(body: Metabolism) {
  return { bio: body.bio.slice(), pools: body.ledger.pools.slice(), compensation: body.ledger.compensation.slice(), ledger: body.ledger.state.slice() };
}

test('actual fission pays ATP, partitions both ledgers, and creates two living continuing cells', () => {
  const mother = readyMother();
  const daughter = create(true);
  const transaction = new FissionTransaction();
  const external = mother.bio[CHEM.EXTERNAL];
  const patch = mother.ledger.value(POOL.PATCH);
  const previousHeat = mother.ledger.value(POOL.HEAT);
  const previousP8 = mother.bio[CHEM.P8];
  const result = transaction.divide(mother, daughter);
  assert.ok(result.energyTransferredKJ > 0);
  assert.ok(result.moietiesTransferred > 0);
  assert.ok(Math.abs(result.energyAfterKJ - result.energyBeforeKJ) < 1e-12);
  assert.ok(Math.abs(result.moietiesAfter - result.moietiesBefore) < 1e-12);
  assert.equal(mother.bio[CHEM.EXTERNAL], external);
  assert.equal(daughter.bio[CHEM.EXTERNAL], 0);
  assert.equal(mother.ledger.value(POOL.PATCH), patch);
  assert.equal(daughter.ledger.value(POOL.PATCH), 0);
  assert.ok(Math.abs(mother.ledger.value(POOL.HEAT) - previousHeat - FISSION_COST) < 1e-14);
  assert.equal(mother.bio[CHEM.P8] + daughter.bio[CHEM.P8], previousP8);
  assert.equal(mother.bio[FISSION.DIVISIONS], 1);
  assert.equal(daughter.bio[FISSION.DIVISIONS], 0);
  assert.equal(mother.bio[FISSION.GENERATION], 1);
  assert.equal(daughter.bio[FISSION.GENERATION], 1);
  assert.equal(mother.chemistry.ready, false);
  assert.equal(daughter.chemistry.ready, false);
  assert.equal(daughter.bio[BIO.ALIVE], 1);
  for (let i = 0; i < 1000; i++) {
    mother.step(0.05, true);
    daughter.step(0.05, false);
  }
  assert.ok(mother.alive && daughter.alive);
  mother.assertValid(); mother.ledger.assertValid();
  daughter.assertValid(); daughter.ledger.assertValid();
});

test('unready and nonempty-destination requests leave both states unchanged', () => {
  const transaction = new FissionTransaction();
  const young = create(), empty = create(true);
  const youngBefore = state(young), emptyBefore = state(empty);
  assert.throws(() => transaction.divide(young, empty), /fission gate/);
  assert.deepEqual(state(young), youngBefore); assert.deepEqual(state(empty), emptyBefore);
  const ready = readyMother(), occupied = create();
  const readyBefore = state(ready), occupiedBefore = state(occupied);
  assert.throws(() => transaction.divide(ready, occupied), /empty/);
  assert.deepEqual(state(ready), readyBefore); assert.deepEqual(state(occupied), occupiedBefore);
});

test('a staged failure after cost calculation rolls back automatically', () => {
  const mother = readyMother(), daughter = create(true);
  mother.ledger.transfer(POOL.ATP, POOL.HEAT, mother.ledger.value(POOL.ATP) - FISSION_COST);
  // Exactly the fission cost meets readiness but cannot leave live newborn ATP reserves.
  assert.equal(mother.chemistry.ready, true);
  const beforeMother = state(mother), beforeDaughter = state(daughter);
  assert.throws(() => new FissionTransaction().divide(mother, daughter), /newborn/);
  assert.deepEqual(state(mother), beforeMother); assert.deepEqual(state(daughter), beforeDaughter);
});

test('a fission result resumes deterministically without hidden transaction state', () => {
  const mother = readyMother(), daughter = create(true);
  new FissionTransaction().divide(mother, daughter);
  const replayLedger = new EnergyLedger(daughter.ledger.pools.slice(), daughter.ledger.compensation.slice(), daughter.ledger.state.slice());
  const replay = new Metabolism(replayLedger, daughter.bio.slice());
  replay.assertValid(); replayLedger.assertValid();
  for (let i = 0; i < 2000; i++) { daughter.step(0.05, false); replay.step(0.05, false); }
  assert.deepEqual(state(daughter), state(replay));
});
