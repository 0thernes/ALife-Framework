import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Simulation } from '../src/simulation.ts';
import { WasmRuntime } from '../src/core/wasm-runtime.ts';
import { createFoundationOrgans } from '../src/biology/runtime-organs.ts';
import { BIO } from '../src/biology/metabolism.ts';
import { POOL } from '../src/biology/ledger.ts';

test('runtime adapters read actual compensated ledger state and reject untyped or direct energy writes', () => {
  const sim = new Simulation(), organs = createFoundationOrgans(sim), gut = organs.get('digestion')!;
  assert.equal(organs.size, 8);
  sim.ledger.transfer(POOL.PATCH, POOL.GUT, 1e-18);
  assert.equal(gut.readState('gut').value, sim.ledger.value(POOL.GUT));
  const before = sim.snapshot();
  assert.throws(() => gut.writeState('gut', 0.5, 'kJ'), /Read-only/);
  assert.throws(() => gut.stimulate('gut', 1, 'mM'), /unit/);
  assert.throws(() => gut.stimulate('gut', NaN, 'kJ'), /Nonfinite/);
  assert.throws(() => sim.setFood(1 as unknown as boolean), /boolean/);
  assert.deepEqual(sim.snapshot(), before);
  const total = sim.ledger.total(), actual = gut.stimulate('gut', 100, 'kJ');
  assert.ok(actual <= 0.5); assert.equal(sim.ledger.value(POOL.PATCH), 0);
  assert.equal(sim.ledger.total(), total); sim.validate();
});

test('adapter lesions, sham and controller commands use authoritative snapshot state without hidden masks', () => {
  const sim = new Simulation(), organs = createFoundationOrgans(sim);
  const before = sim.snapshot(); organs.get('controller')!.shamLesion(0);
  assert.deepEqual(sim.snapshot(), before);
  organs.get('controller')!.lesion(0); assert.equal(sim.lesion, 'controller');
  sim.setLesion('digestion'); assert.equal(organs.get('controller')!.metrics().lesionApplied, false);
  organs.get('controller')!.lesion(0, false); assert.equal(sim.lesion, 'digestion');
  organs.get('digestion')!.lesion(0, false); assert.equal(sim.lesion, 'none');
  organs.get('controller')!.writeState('basalMultiplier', 1.25, '1');
  assert.equal(sim.arena.bio[BIO.BASAL_MULTIPLIER], 1.25);
  assert.throws(() => organs.get('controller')!.writeState('bloodSetpoint', Infinity, 'kJ'), /bounds/);
  assert.throws(() => organs.get('controller')!.lesion(1));
  const restored = Simulation.restore(sim.snapshot());
  assert.deepEqual(createFoundationOrgans(restored).get('controller')!.readState('basalMultiplier'), { value: 1.25, unit: '1' });
});

test('identical typed interventions preserve JS/WASM continuation parity', async () => {
  const compiled = await WebAssembly.compile(await readFile(new URL('../public/wasm/alife-core.wasm', import.meta.url)));
  const js = new Simulation(), wasm = new WasmRuntime(compiled);
  for (const runtime of [js, wasm]) {
    const organs = createFoundationOrgans(runtime);
    organs.get('digestion')!.stimulate('gut', 0.02, 'kJ');
    organs.get('controller')!.writeState('basalMultiplier', 1.25, '1');
    organs.get('controller')!.writeState('bloodSetpoint', 0.045, 'kJ');
    organs.get('satiation')!.lesion(0); runtime.advance(120000); runtime.validate();
  }
  assert.deepEqual(wasm.snapshot(), js.snapshot());
});
