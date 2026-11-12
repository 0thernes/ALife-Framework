import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createArena } from '../src/core/arena.ts';
import { EnergyLedger, DEFAULT_POOLS, POOL } from '../src/biology/ledger.ts';
import { BIO } from '../src/biology/metabolism.ts';
import { ExtrapolatedFluxMetabolism } from '../scripts/experiments/extrapolated-flux.ts';
import { EXPERIMENTAL_MAX_EVENT_ITERATIONS } from '../scripts/experiments/flux-metabolism.ts';

function system(blood = DEFAULT_POOLS[POOL.BLOOD]) {
  const arena = createArena(), ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  const pools = [...DEFAULT_POOLS]; pools[POOL.BLOOD] = blood; ledger.initialize(pools);
  const metabolism = new ExtrapolatedFluxMetabolism(ledger, arena.bio); metabolism.initialize();
  return { arena, ledger, metabolism };
}

test('continuous candidate localizes death and books only actual living time', () => {
  const s = system(0); s.arena.bio[BIO.DAMAGE] = 14.995; s.arena.bio[BIO.ELAPSED] = 20;
  const actual = s.metabolism.stepWithFlux(0.01, false, 0.003);
  assert.ok(Math.abs(actual - 0.005) <= 1e-9);
  assert.equal(s.metabolism.alive, false);
  assert.ok(Math.abs(s.arena.bio[BIO.ELAPSED] - 20.005) <= 1e-9);
  assert.ok(Math.abs(s.arena.bio[BIO.HYPOGLYCEMIA_TIME] - 0.005) <= 1e-9);
  assert.equal(s.arena.bio[BIO.DAMAGE], 15);
  assert.ok(s.metabolism.lastEventIterations <= EXPERIMENTAL_MAX_EVENT_ITERATIONS);
  s.ledger.assertValid(); s.metabolism.assertValid();
  assert.ok(s.metabolism.lastAcceptedFluxes[1] > 0, 'last living uptake remains observable despite death cleanup');
  assert.ok(s.metabolism.lastAcceptedFluxes[1] < 1e-5, 'root-search trials are not counted as physical uptake');
  assert.equal(s.metabolism.stepWithFlux(0.01, true, 0.003), 0);
  assert.equal(s.arena.bio[BIO.ELAPSED], 20 + actual);
  assert.ok(s.metabolism.lastAcceptedFluxes.every(value => value === 0));
});

test('accepted interval fluxes reconcile the actual gut account and preserve closure', () => {
  const s = system();
  for (let i = 0; i < 500; i++) {
    const oldGut = s.ledger.value(POOL.GUT);
    s.metabolism.stepWithFlux(0.01, i % 20 !== 0, 0);
    const flows = s.metabolism.lastAcceptedFluxes;
    assert.ok(Math.abs(s.ledger.value(POOL.GUT) - oldGut - flows[0] + flows[1]) < 1e-14);
    assert.ok(flows.every(value => Number.isFinite(value) && value >= 0));
  }
  s.metabolism.assertValid(); s.ledger.assertValid();
  assert.ok(s.metabolism.chemistry.massResidual() < 1e-12);
});

test('reconstructed scratch does not change future authoritative bytes', () => {
  const a = system(), b = system();
  for (let i = 0; i < 100; i++) a.metabolism.stepWithFlux(0.01, true, 0);
  new Uint8Array(b.arena.buffer).set(new Uint8Array(a.arena.buffer));
  const restored = new ExtrapolatedFluxMetabolism(b.ledger, b.arena.bio);
  for (let i = 0; i < 200; i++) {
    const food = i % 10 !== 0;
    a.metabolism.stepWithFlux(0.01, food, 0.003);
    restored.stepWithFlux(0.01, food, 0.003);
  }
  assert.deepEqual(new Uint8Array(a.arena.buffer), new Uint8Array(b.arena.buffer));
});

test('invalid experimental interval or forcing rejects before numerical writes', () => {
  const s = system(), before = new Uint8Array(s.arena.buffer).slice();
  for (const dt of [0, -1, 0.05, NaN, Infinity]) assert.throws(() => s.metabolism.stepWithFlux(dt, true, 0));
  for (const drain of [-1, 0.1001, NaN, Infinity]) assert.throws(() => s.metabolism.stepWithFlux(0.01, true, drain));
  assert.deepEqual(new Uint8Array(s.arena.buffer), before);
});
