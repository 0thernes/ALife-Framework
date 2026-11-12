import test from 'node:test';
import assert from 'node:assert/strict';
import { foragingBudget, assertForagingChallenge, REACHABLE_FORAGING_CHALLENGE as C } from '../src/assays/foraging-budget.ts';
import { createForagingCase, runForagingCase } from '../src/assays/foraging.ts';
import { LocalForagingWorld, FORAGE } from '../src/assays/foraging-world.ts';
import { createArena } from '../src/core/arena.ts';
import { EnergyLedger } from '../src/biology/ledger.ts';
import { Metabolism } from '../src/biology/metabolism.ts';

test('prospective resource envelope retains tissue, critical blood, chemistry and ATP reserve', () => {
  const b = assertForagingChallenge(C);
  assert.ok(Math.abs(b.availableAtpRetainingTissue - 0.6193) < 1e-12);
  assert.ok(Math.abs(b.chemicalAtpUpper - 0.123995) < 1e-12);
  assert.ok(b.retainedAtpMargin >= 0.05);
  assert.ok(b.reactionAndTravelSeconds < b.ttcHorizon);
});

test('preflight rejects an energy-infeasible old load challenge without deleting old diagnostic mode', () => {
  const impossible = { ...C, seconds: 1200, circumference: 32, patches: 2, patchEnergyKj: 0.5 };
  assert.equal(foragingBudget(impossible).energyFeasible, false);
  assert.throws(() => assertForagingChallenge(impossible), /ATP budget/);
  // Its legacy practice lifetime/difference experiment remains representable.
  assert.doesNotThrow(() => createForagingCase(100, 'intact', 'scarcity-load'));
});

test('preflight independently rejects unreachable timescales and malformed numbers', () => {
  assert.throws(() => assertForagingChallenge({ ...C, seconds: 30, circumference: 64, patches: 2 }), /TTC horizon/);
  assert.throws(() => foragingBudget({ ...C, pulseFactor: Number.NaN }), /finite/);
  assert.throws(() => foragingBudget({ ...C, pulsePeriod: 0 }), /bounded/);
  assert.throws(() => foragingBudget({ ...C, patches: 9 }), /bounded/);
});

test('Tuning is explicit and protected seeds cannot enter the world or prospective challenge', () => {
  const options = { partition: 'tuning', challenge: C } as const;
  const c = createForagingCase(2000, 'intact', 'scarcity-load', options);
  assert.equal(c.world.state[FORAGE.PARTITION], 1);
  assert.equal(c.world.state[FORAGE.CIRCUMFERENCE], 16);
  assert.throws(() => createForagingCase(2000, 'intact', 'scarcity-load'), /practice/);
  assert.throws(() => createForagingCase(100, 'intact', 'scarcity-load', options), /tuning/);
  assert.throws(() => createForagingCase(5000, 'intact', 'scarcity-load', options), /tuning/);
  assert.throws(() => runForagingCase(2000, 'intact', 'scarcity-load', 481, options), /horizon/);
  c.world.state[FORAGE.PARTITION] = 2;
  assert.throws(() => c.world.assertValid(), /mode/);
});

test('declared challenge configuration and Tuning continuation are fully retained in views', () => {
  const c = createForagingCase(2001, 'simple', 'scarcity-load', { partition: 'tuning', challenge: C });
  for (let i = 0; i < 200; i++) c.world.step();
  const arena = createArena(); new Uint8Array(arena.buffer).set(new Uint8Array(c.arena.buffer));
  const ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState), metabolism = new Metabolism(ledger, arena.bio);
  const restored = new LocalForagingWorld(ledger, metabolism, c.world.state.slice());
  restored.assertValid();
  for (let i = 0; i < 200; i++) { c.world.step(); restored.step(); }
  assert.deepEqual(restored.state, c.world.state);
  assert.deepEqual(new Uint8Array(arena.buffer), new Uint8Array(c.arena.buffer));
  restored.state[FORAGE.CIRCUMFERENCE] = 64;
  assert.throws(() => restored.assertValid(), /TTC horizon/);
});
