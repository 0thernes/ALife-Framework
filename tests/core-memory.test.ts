import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { createArena, arenaViews } from '../src/core/arena.ts';
import { createFixedWasmMemory, WASM_PAGE_BYTES } from '../src/core/wasm-memory.ts';
import { decodeSnapshot, encodeSnapshot, crc32, SNAPSHOT_VERSION } from '../src/core/snapshot.ts';
import { Simulation } from '../src/simulation.ts';

test('fixed WASM arena is page-rounded while logical layout and snapshot bytes equal JS', () => {
  const js = createArena({ units: 19, synapses: 27, vertices: 7 });
  const wasm = createArena({ units: 19, synapses: 27, vertices: 7 }, 'wasm');
  assert.equal(js.memoryBackend, 'js');
  assert.equal(wasm.memoryBackend, 'wasm');
  assert.equal(wasm.byteLength, js.byteLength);
  assert.equal(wasm.allocatedByteLength, Math.ceil(wasm.byteLength / WASM_PAGE_BYTES) * WASM_PAGE_BYTES);
  assert.ok(wasm.allocatedByteLength >= wasm.byteLength);
  for (const view of arenaViews(wasm)) assert.equal(view.buffer, wasm.buffer);
  wasm.pools[1] = js.pools[1] = 3.125;
  wasm.bio[9] = js.bio[9] = 1.5;
  const metadata = { seed: 442, tick: 0 };
  assert.deepEqual(encodeSnapshot(wasm, metadata), encodeSnapshot(js, metadata));
  const physicalSlack = new Uint8Array(wasm.buffer, wasm.byteLength);
  physicalSlack.fill(42);
  assert.deepEqual(encodeSnapshot(wasm, metadata), encodeSnapshot(js, metadata), 'page slack is not authoritative state');
});

test('fixed memory rejects positive and zero-page growth without detaching any live view', () => {
  const fixed = createFixedWasmMemory(1000);
  const view = new Float64Array(fixed.buffer, 0, 1);
  view[0] = 7;
  assert.throws(() => fixed.memory.grow(1), /forbids/);
  assert.throws(() => fixed.memory.grow(0), /forbids/);
  assert.equal(fixed.growthAttempts, 2);
  assert.equal(view[0], 7);
  assert.equal(fixed.memory.buffer, fixed.buffer);
  fixed.assertStable();
  // Native maximum is independently enforced even if the JS own-method guard is bypassed.
  assert.throws(() => WebAssembly.Memory.prototype.grow.call(fixed.memory, 1), RangeError);
  fixed.assertStable();
  assert.equal(view[0], 7);
});

test('guard can detect hostile native grow(0) bypass; it is not a same-realm sandbox', () => {
  const fixed = createFixedWasmMemory(8);
  WebAssembly.Memory.prototype.grow.call(fixed.memory, 0);
  assert.throws(() => fixed.assertStable(), /detached|replaced/);
});

test('fixed memory validates sizes and obsolete physiology snapshots fail closed', () => {
  for (const size of [0, -1, 1.5, Infinity, NaN, 128 * 1024 * 1024 + 1]) assert.throws(() => createFixedWasmMemory(size));
  assert.equal(SNAPSHOT_VERSION, 3);
  for (const version of [1, 2]) {
    const old = encodeSnapshot(createArena(), { seed: 442, tick: 0 });
    const data = new DataView(old.buffer);
    data.setUint16(8, version, true);
    data.setUint32(40, crc32(old, 40, 44), true);
    assert.throws(() => decodeSnapshot(old), /Unsupported/);
  }
});

test('WASM-backed resume and CPU-backed resume produce identical 10,000-tick continuation', () => {
  const original = new Simulation();
  original.advance(10_000);
  const checkpoint = original.snapshot();
  const decoded = decodeSnapshot(checkpoint, { memoryBackend: 'wasm' });
  const wasm = new Simulation(decoded.seed, decoded);
  const js = Simulation.restore(checkpoint);
  assert.equal(wasm.arena.memoryBackend, 'wasm');
  const buffer = wasm.arena.buffer;
  wasm.advance(10_000); js.advance(10_000);
  assert.deepEqual(wasm.snapshot(), js.snapshot());
  assert.equal(wasm.arena.buffer, buffer);
  assert.equal(wasm.arena.wasmMemory!.growthAttempts, 0);
  wasm.arena.wasmMemory!.assertStable();
  const defaultRestored = decodeSnapshot(wasm.snapshot());
  assert.equal(defaultRestored.arena.memoryBackend, 'js', 'backend is an execution choice, not scientific state');
});

test('Chrome CPU/WASM-backed continuation matches Node canonical snapshot', {
  skip: process.env.ALIFE_BROWSER_MEMORY_TEST !== '1', timeout: 60_000,
}, async () => {
  const { chromium } = await import('@playwright/test');
  const { createServer } = await import('vite');
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const server = await createServer({ configFile: false, root, server: { host: '127.0.0.1', port: 0, strictPort: false } });
  await server.listen();
  const address = server.httpServer!.address();
  if (!address || typeof address === 'string') throw new Error('No local browser test address');
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const node = new Simulation(); node.advance(10_000);
    const input = Array.from(node.snapshot()); node.advance(10_000);
    const expectedHash = createHash('sha256').update(node.snapshot()).digest('hex');
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${address.port}`);
    const result = await page.evaluate(async bytes => {
      const simulationPath = '/src/simulation.ts';
      const snapshotPath = '/src/core/snapshot.ts';
      const runtimePath = '/src/core/wasm-runtime.ts';
      const { Simulation } = await import(simulationPath);
      const { decodeSnapshot } = await import(snapshotPath);
      const { WasmRuntime } = await import(runtimePath);
      const kernel = await WebAssembly.compile(await (await fetch('/wasm/alife-core.wasm')).arrayBuffer());
      const initial = new Uint8Array(bytes);
      const js = Simulation.restore(initial);
      const decoded = decodeSnapshot(initial, { memoryBackend: 'wasm' });
      const wasm = new Simulation(decoded.seed, decoded);
      const compiled = WasmRuntime.restore(kernel, initial);
      js.advance(10_000); wasm.advance(10_000); compiled.advance(10_000);
      const hash = async (state: Uint8Array): Promise<string> => {
        const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(state));
        return Array.from(new Uint8Array(digest), value => value.toString(16).padStart(2, '0')).join('');
      };
      return { js: await hash(js.snapshot()), wasm: await hash(wasm.snapshot()), compiled: await hash(compiled.snapshot()),
        backend: wasm.arena.memoryBackend, growthAttempts: wasm.arena.wasmMemory.growthAttempts };
    }, input);
    assert.equal(result.js, expectedHash);
    assert.equal(result.wasm, expectedHash);
    assert.equal(result.compiled, expectedHash);
    assert.equal(result.backend, 'wasm');
    assert.equal(result.growthAttempts, 0);
  } finally {
    await browser.close();
    await server.close();
  }
});
