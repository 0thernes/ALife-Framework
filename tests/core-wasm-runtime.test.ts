import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Simulation, LESIONS } from '../src/simulation.ts';
import { WasmRuntime } from '../src/core/wasm-runtime.ts';
import { randomUint32 } from '../src/core/philox.ts';
import { decodeSnapshot, encodeSnapshot } from '../src/core/snapshot.ts';
import { BIO } from '../src/biology/metabolism.ts';
import { atan2Det, cosDet, expDet, expm1Det, logDet, pow2Det, sigmoidDet, sinDet, tanhDet } from '../src/core/math.ts';

const bytes = await readFile(new URL('../public/wasm/alife-core.wasm', import.meta.url));
const module = new WebAssembly.Module(bytes);

test('compiled WASM deterministic math matches JS src/core/math.ts bit-for-bit across sweeps and edges', () => {
  const k = new WebAssembly.Instance(module).exports as Record<string, (...args: number[]) => number>;
  for (let i = -200; i <= 200; i++) {
    const x = i * 0.137;
    assert.ok(Object.is(k.alife_exp!(x), expDet(x)), `exp(${x})`);
    assert.ok(Object.is(k.alife_expm1!(x), expm1Det(x)), `expm1(${x})`);
    assert.ok(Object.is(k.alife_tanh!(x), tanhDet(x)), `tanh(${x})`);
    assert.ok(Object.is(k.alife_sigmoid!(x), sigmoidDet(x)), `sigmoid(${x})`);
    assert.ok(Object.is(k.alife_sin!(x), sinDet(x)), `sin(${x})`);
    assert.ok(Object.is(k.alife_cos!(x), cosDet(x)), `cos(${x})`);
    const pos = expDet(x * 0.25);
    assert.ok(Object.is(k.alife_log!(pos), logDet(pos)), `log(${pos})`);
  }
  for (const tiny of [-0, 0, -1e-12, 1e-12, -1e-5, 1e-5, 1e8, -1e8, Infinity, -Infinity, NaN]) {
    assert.ok(Object.is(k.alife_expm1!(tiny), expm1Det(tiny)), `expm1 edge ${tiny}`);
    assert.ok(Object.is(k.alife_sin!(tiny), sinDet(tiny)), `sin edge ${tiny}`);
    assert.ok(Object.is(k.alife_cos!(tiny), cosDet(tiny)), `cos edge ${tiny}`);
  }
  for (let e = -1075; e <= 1025; e += 21) assert.ok(Object.is(k.alife_pow2!(e), pow2Det(e)), `pow2(${e})`);
  for (const y of [-Infinity, -3.5, -0, 0, 2.25, Infinity, NaN]) {
    for (const x of [-Infinity, -1.75, -0, 0, 4.1, Infinity, NaN]) {
      assert.ok(Object.is(k.alife_atan2!(y, x), atan2Det(y, x)), `atan2(${y},${x})`);
    }
  }
});

test('integer-significand square root exactly matches JS across edges and 20000 finite bit patterns', () => {
  const kernel = new WebAssembly.Instance(module).exports;
  const sqrt = kernel.alife_sqrt as (x: number) => number;
  for (const x of [0, -0, Number.MIN_VALUE, 1e-310, 0.25, 0.5, 1, 2, 4, Number.MAX_VALUE, Infinity]) {
    assert.ok(Object.is(sqrt(x), Math.sqrt(x)), `sqrt(${x})`);
  }
  assert.ok(Number.isNaN(sqrt(-1)));
  assert.ok(Number.isNaN(sqrt(NaN)));
  const view = new DataView(new ArrayBuffer(8));
  for (let i = 0; i < 20_000; i++) {
    view.setUint32(0, randomUint32(442, 1, 1, 0, i, 0, 0), true);
    view.setUint32(4, randomUint32(442, 1, 1, 0, i, 0, 1) & 0x7fefffff, true);
    const x = view.getFloat64(0, true);
    assert.ok(Object.is(sqrt(x), Math.sqrt(x)), `sqrt bits ${view.getUint32(4, true).toString(16)}:${view.getUint32(0, true).toString(16)}`);
  }
});

test('compiled initialization and long continuation match JS for all practice boundary/reference seeds and lesions', () => {
  for (const seed of [100, 442, 999]) {
    for (const lesion of LESIONS) {
      const js = new Simulation(seed), wasm = new WasmRuntime(module, seed);
      assert.deepEqual(wasm.snapshot(), js.snapshot(), `initial seed ${seed}`);
      js.setLesion(lesion); wasm.setLesion(lesion);
      for (const ticks of [1, 99, 1900, 8000, 190_000]) {
        js.advance(ticks); wasm.advance(ticks);
        assert.deepEqual(wasm.snapshot(), js.snapshot(), `${seed} ${lesion} tick ${js.tick}`);
      }
      const resumedWasm = WasmRuntime.restore(module, js.snapshot());
      const resumedJs = Simulation.restore(wasm.snapshot());
      resumedWasm.advance(10_000); resumedJs.advance(10_000);
      assert.deepEqual(resumedWasm.snapshot(), resumedJs.snapshot(), `cross-backend restore ${seed} ${lesion}`);
      resumedWasm.validate();
    }
  }
});

test('compiled fasting, mortality and intervention switches preserve reference trajectory', () => {
  const js = new Simulation(443), wasm = new WasmRuntime(module, 443);
  js.setFood(false); wasm.setFood(false);
  js.setLesion('ketogenesis'); wasm.setLesion('ketogenesis');
  js.advance(100_000); wasm.advance(100_000);
  js.setLesion('none'); wasm.setLesion('none');
  js.advance(2_000_000); wasm.advance(2_000_000);
  assert.equal(js.metabolism.alive, false);
  assert.equal(wasm.metabolism.alive, false);
  assert.deepEqual(wasm.snapshot(), js.snapshot());
  js.setFood(true); wasm.setFood(true);
  js.advance(10_000); wasm.advance(10_000);
  assert.deepEqual(wasm.snapshot(), js.snapshot());
  assert.equal(wasm.metabolism.alive, false);
});

test('compiled restore rejects invalid chemistry and clock metadata instead of running it', () => {
  const original = new Simulation(); original.advance(10_000);
  for (const [index, bad] of [[BIO.Z1, -1], [BIO.ALIVE, 2], [BIO.LESION_BITS, 8], [57, 1]]) {
    const decoded = decodeSnapshot(original.snapshot());
    decoded.arena.bio[index] = bad;
    assert.throws(() => WasmRuntime.restore(module, encodeSnapshot(decoded.arena, decoded)), /semantic|invariant|physiology|chemistry/);
  }
  const decoded = decodeSnapshot(original.snapshot());
  assert.throws(() => WasmRuntime.restore(module, encodeSnapshot(decoded.arena, { seed: 442, tick: 3 })), /semantic/);
  assert.throws(() => new WasmRuntime(module, 5001));
  const wasm = new WasmRuntime(module);
  assert.throws(() => wasm.advance(-1));
  assert.throws(() => wasm.advance(1.5));
  assert.throws(() => wasm.advance(10_000_001));
  assert.throws(() => wasm.setLesion('unknown'));
  assert.throws(() => wasm.setFood(1 as unknown as boolean));
});

test('compiled arena uses an exported aligned base; compiler scratch does not enter canonical state', () => {
  const wasm = new WasmRuntime(module);
  assert.ok(wasm.arena.byteOffset > 0);
  assert.equal(wasm.arena.byteOffset % 8, 0);
  assert.equal(wasm.arena.allocatedByteLength, 65536);
  assert.ok(wasm.arena.byteOffset + wasm.arena.byteLength <= 65536);
  const before = wasm.snapshot();
  assert.throws(() => wasm.arena.wasmMemory!.memory.grow(1));
  assert.throws(() => wasm.arena.wasmMemory!.memory.grow(0));
  assert.deepEqual(wasm.snapshot(), before);
});

test('tuning requires explicit caller mode during both construction and restoration', () => {
  assert.throws(() => new WasmRuntime(module, 2000));
  const wasm = new WasmRuntime(module, 2000, { seedMode: 'tuning' });
  const js = new Simulation(2000, undefined, { seedMode: 'tuning' });
  wasm.advance(10_000); js.advance(10_000);
  assert.deepEqual(wasm.snapshot(), js.snapshot());
  assert.throws(() => WasmRuntime.restore(module, wasm.snapshot()));
  assert.deepEqual(WasmRuntime.restore(module, wasm.snapshot(), { seedMode: 'tuning' }).snapshot(), js.snapshot());
  assert.throws(() => new WasmRuntime(module, 2000, { seedMode: 'test' }));
  // Held-out execution belongs to a persistent runner attempt; this unit test does not consume it.
});
