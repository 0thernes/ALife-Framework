import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Simulation } from '../src/simulation.ts';
import { WasmRuntime } from '../src/core/wasm-runtime.ts';
import { createFoundationOrgans, RuntimeOrganAdapter } from '../src/biology/runtime-organs.ts';
import type { MetabolicRuntime } from '../src/biology/runtime-organs.ts';
import { BIO, LESION_NAMES } from '../src/biology/metabolism.ts';
import { POOL } from '../src/biology/ledger.ts';
import type { Unit } from '../src/biology/adapter.ts';
import { CHEM, MOIETY_WEIGHTS } from '../src/biology/chemistry.ts';

const compiled = await WebAssembly.compile(await readFile(new URL('../public/wasm/alife-core.wasm', import.meta.url)));

for (const backend of ['js', 'wasm'] as const) {
  test(`${backend}: rejected nutrient stimulus after normal mortality leaves a valid bit-identical corpse`, () => {
    const runtime = backend === 'js' ? new Simulation() : new WasmRuntime(compiled);
    runtime.setFood(false); runtime.advance(2_000_000); runtime.validate();
    assert.equal(runtime.metabolism.alive, false);
    assert.ok(runtime.ledger.value(POOL.PATCH) > 0);
    const gut = createFoundationOrgans(runtime).get('digestion')!, before = runtime.snapshot();
    assert.equal(gut.readState('gut').value, 0);
    assert.throws(() => gut.stimulate('gut', 0.02, 'kJ'));
    assert.deepEqual(runtime.snapshot(), before, 'failed lab command cannot introduce postmortem organism energy');
    runtime.validate();
    runtime.advance(1000); runtime.validate();
    assert.equal(runtime.metabolism.alive, false);
  });
}

test('live nutrient command restores exact pool and compensation bytes on post-validation rejection', () => {
  const sim = new Simulation();
  sim.ledger.transfer(POOL.PATCH, POOL.GUT, 1e-18);
  const oldGut = sim.ledger.value(POOL.GUT);
  const callbackRuntime: MetabolicRuntime = {
    ledger: sim.ledger, metabolism: sim.metabolism,
    get lesion() { return sim.lesion; },
    setLesion(name) { sim.setLesion(name); },
    validate() { sim.validate(); if (sim.ledger.value(POOL.GUT) > oldGut) throw new Error('Injected post-validation rejection'); },
  };
  const gut = new RuntimeOrganAdapter(callbackRuntime, 'digestion'), before = sim.snapshot();
  assert.throws(() => gut.stimulate('gut', 0.02, 'kJ'), /Injected/);
  assert.deepEqual(sim.snapshot(), before, 'inverse transfer is insufficient; preserve exact compensated state');
  sim.validate();
});

test('controller write restores its old authoritative slot when post-validation rejects', () => {
  const sim = new Simulation();
  const callbackRuntime: MetabolicRuntime = {
    ledger: sim.ledger, metabolism: sim.metabolism,
    get lesion() { return sim.lesion; },
    setLesion(name) { sim.setLesion(name); },
    validate() { sim.validate(); if (sim.arena.bio[BIO.BASAL_MULTIPLIER] !== 1) throw new Error('Injected controller rejection'); },
  };
  const controller = new RuntimeOrganAdapter(callbackRuntime, 'controller'), before = sim.snapshot();
  assert.throws(() => controller.writeState('basalMultiplier', 1.5, '1'), /Injected/);
  assert.deepEqual(sim.snapshot(), before);
  assert.throws(() => controller.stimulate('basalMultiplier', 0.5, '1'), /Injected/);
  assert.deepEqual(sim.snapshot(), before);
  sim.validate();
});

test('missing runtime unit tags reject writes and stimuli without changing authoritative bytes', () => {
  const sim = new Simulation(), organs = createFoundationOrgans(sim), before = sim.snapshot();
  for (const invalid of [undefined, null, '', 'mM']) {
    const unit = invalid as Unit;
    assert.throws(() => organs.get('controller')!.writeState('bloodSetpoint', 0.05, unit), /unit/i);
    assert.deepEqual(sim.snapshot(), before);
    assert.throws(() => organs.get('digestion')!.stimulate('gut', 0.02, unit), /unit/i);
    assert.deepEqual(sim.snapshot(), before);
    assert.throws(() => organs.get('controller')!.stimulate('bloodSetpoint', 0.01, unit), /unit/i);
    assert.deepEqual(sim.snapshot(), before);
  }
});

test('synthetic chemistry ports label raw species amounts without pretending they are conserved moiety totals', () => {
  const sim = new Simulation(), organs = createFoundationOrgans(sim);
  for (const [id, name, oldName, slot] of [
    ['chemotonA', 'substrateAmount', 'substrateMoieties', CHEM.S],
    ['chemotonT', 'membraneAmount', 'membraneMoieties', CHEM.T],
    ['chemotonV', 'monomerAmount', 'monomerMoieties', CHEM.V],
  ] as const) {
    const organ = organs.get(id)!;
    assert.deepEqual(organ.readState(name), { value: sim.arena.bio[slot], unit: '1' });
    assert.notEqual(organ.readState(name).value, sim.arena.bio[slot] * MOIETY_WEIGHTS[slot - CHEM.EXTERNAL]);
    assert.throws(() => organ.readState(oldName), /Unknown/);
  }
});

test('lesion command rejects an already invalid runtime before changing its authoritative selector', () => {
  const sim = new Simulation(), adapter = createFoundationOrgans(sim).get('controller')!;
  sim.arena.bio[BIO.BLOOD_SETPOINT] = -1;
  const before = new Uint8Array(sim.arena.buffer).slice();
  assert.throws(() => adapter.lesion(0));
  assert.deepEqual(new Uint8Array(sim.arena.buffer), before);
});

test('all eight mechanism adapters expose finite matching units and preserve JS/WASM parity through selector replacement', () => {
  const js = new Simulation(), wasm = new WasmRuntime(compiled);
  const jsOrgans = createFoundationOrgans(js), wasmOrgans = createFoundationOrgans(wasm);
  assert.deepEqual([...jsOrgans.keys()], [...LESION_NAMES]);
  for (const id of LESION_NAMES) {
    const a = jsOrgans.get(id)!, b = wasmOrgans.get(id)!;
    assert.deepEqual(a.parts(), b.parts());
    assert.deepEqual(a.couplings(), b.couplings());
    for (const part of a.parts()) {
      assert.ok(Number.isFinite(a.readState(part).value));
      assert.deepEqual(a.readState(part), b.readState(part));
    }
    for (const coupling of a.couplings()) {
      assert.equal(a.readState(coupling.from).unit, coupling.unit);
      assert.equal(a.readState(coupling.to).unit, coupling.unit);
    }
    const before = js.snapshot(); a.shamLesion(0); assert.deepEqual(js.snapshot(), before);
    a.lesion(0, true); b.lesion(0, true);
    assert.equal(js.lesion, id); assert.equal(wasm.lesion, id);
    for (const other of LESION_NAMES) assert.equal(jsOrgans.get(other)!.metrics().lesionApplied, other === id);
    js.advance(2000); wasm.advance(2000); js.validate(); wasm.validate();
    assert.deepEqual(wasm.snapshot(), js.snapshot(), `${id} intervention continuation`);
    a.lesion(0, false); b.lesion(0, false);
    assert.equal(js.lesion, 'none'); assert.equal(wasm.lesion, 'none');
  }
  const restoredJs = Simulation.restore(js.snapshot()), restoredWasm = WasmRuntime.restore(compiled, wasm.snapshot());
  const restored = createFoundationOrgans(restoredWasm);
  for (const id of LESION_NAMES) assert.deepEqual(restored.get(id)!.metrics(), createFoundationOrgans(restoredJs).get(id)!.metrics());
  restoredJs.advance(10000); restoredWasm.advance(10000);
  assert.deepEqual(restoredWasm.snapshot(), restoredJs.snapshot());
});
