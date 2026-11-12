import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createArena } from '../src/core/arena.ts';
import { EnergyLedger, DEFAULT_POOLS } from '../src/biology/ledger.ts';
import { Metabolism } from '../src/biology/metabolism.ts';
import { PhysiologyIntegrator, MAX_PHYSIOLOGY_SUBSTEPS } from '../src/biology/integrator.ts';

function system() {
  const arena = createArena(), ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  ledger.initialize(DEFAULT_POOLS); const metabolism = new Metabolism(ledger, arena.bio); metabolism.initialize();
  return { arena, ledger, metabolism, integrator: new PhysiologyIntegrator(metabolism) };
}

test('bounded subcycling covers the full interval and step-halving changes its microgrid', () => {
  let times: number[] = [], inputs: boolean[] = [];
  const instrumented = { step: (dt: number, food: boolean) => { times.push(dt); inputs.push(food); } } as unknown as Metabolism;
  const integrator = new PhysiologyIntegrator(instrumented);
  assert.equal(integrator.step(0.05, false), 5);
  assert.deepEqual(times, [0.01, 0.01, 0.01, 0.01, 0.01]); assert.deepEqual(inputs, Array(5).fill(false));
  times = []; inputs = [];
  assert.equal(integrator.step(0.025, true), 3);
  assert.ok(times.every(dt => dt <= 0.01 && dt !== 0.01));
  assert.ok(Math.abs(times.reduce((a, b) => a + b, 0) - 0.025) < 1e-16);
  times = []; assert.equal(integrator.stepTicks(2000, true), MAX_PHYSIOLOGY_SUBSTEPS);
  assert.equal(times.length, 100); assert.ok(times.every(dt => dt <= 0.01));
});

test('invalid intervals and inputs reject before any state-changing microstep', () => {
  let calls = 0;
  const integrator = new PhysiologyIntegrator({ step: () => { calls++; } } as unknown as Metabolism);
  for (const bad of [0, -1, 0.1, 2001, NaN, Infinity]) assert.throws(() => integrator.stepTicks(bad, true));
  for (const bad of [0, -0.05, 0.0007, 1.0005, NaN, Infinity]) assert.throws(() => integrator.step(bad, true));
  assert.throws(() => integrator.stepTicks(100, 1 as never));
  assert.equal(calls, 0);
});

test('bounded physiology substeps retain energy and moiety closure', () => {
  const s = system();
  for (let i = 0; i < 1200; i++) s.integrator.stepTicks(100, i % 20 !== 0);
  s.metabolism.assertValid(); s.ledger.assertValid();
  assert.ok(s.ledger.residual() < 1e-12);
  assert.ok(s.metabolism.chemistry.massResidual() < 1e-12);
});

test('reconstructing an integrator from arena bytes reproduces all subsequent bytes', () => {
  const a = system();
  for (let i = 0; i < 500; i++) a.integrator.stepTicks(100, i % 20 !== 0);
  const b = system();
  new Uint8Array(b.arena.buffer).set(new Uint8Array(a.arena.buffer));
  // A fresh wrapper sees only the already restored model/arena, not hidden clocks.
  const restored = new PhysiologyIntegrator(b.metabolism);
  for (let i = 500; i < 1000; i++) {
    const input = i % 20 !== 0; a.integrator.stepTicks(100, input); restored.stepTicks(100, input);
  }
  assert.deepEqual(new Uint8Array(a.arena.buffer), new Uint8Array(b.arena.buffer));
});
