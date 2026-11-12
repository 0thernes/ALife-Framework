import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { philox4x32, randomUint32 } from '../src/core/philox.ts';
import { dueGear } from '../src/core/scheduler.ts';

interface HelperExports {
  alife_kernel_abi_version(): number;
  alife_rng_address_version(): number;
  alife_philox_word(c0: number, c1: number, c2: number, c3: number, k0: number, k1: number, lane: number): number;
  alife_random_uint32(seed: number, domain: number, entity: number, organ: number, tick: number, purpose: number, draw: number): number;
  alife_gear_due(tick: number, gear: number): number;
  memory: WebAssembly.Memory;
}

test('compiled no_std WASM helpers match official Philox vectors and 10000 addressed JS draws', async () => {
  const bytes = await readFile(new URL('../public/wasm/alife-core.wasm', import.meta.url));
  const receipt = JSON.parse(await readFile(new URL('../public/wasm/alife-core.build.json', import.meta.url), 'utf8'));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), receipt.wasmSha256);
  for (const [source, expectedHash] of Object.entries(receipt.sourceHashes)) {
    const content = await readFile(new URL(`../kernels/wasm-core/${source}`, import.meta.url));
    assert.equal(createHash('sha256').update(content).digest('hex'), expectedHash, `Rebuild required after changing ${source}`);
  }
  const { module, instance } = await WebAssembly.instantiate(bytes);
  assert.deepEqual(WebAssembly.Module.imports(module), []);
  const kernel = instance.exports as unknown as HelperExports;
  assert.equal(kernel.alife_kernel_abi_version(), 1);
  assert.equal(kernel.alife_rng_address_version(), 1);
  const cases = [
    [0, 0, 0, 0, 0, 0],
    [0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff, 0xffffffff],
    [0x243f6a88, 0x85a308d3, 0x13198a2e, 0x03707344, 0xa4093822, 0x299f31d0],
  ];
  const expected = new Uint32Array(4);
  for (const c of cases) {
    philox4x32(c[0], c[1], c[2], c[3], c[4], c[5], expected);
    for (let lane = 0; lane < 4; lane++) assert.equal(kernel.alife_philox_word(c[0], c[1], c[2], c[3], c[4], c[5], lane) >>> 0, expected[lane]);
  }
  for (let tick = 0; tick < 10_000; tick++) {
    assert.equal(kernel.alife_random_uint32(442, 0, 0, 0, tick, 7, 8) >>> 0, randomUint32(442, 0, 0, 0, tick, 7, 8));
    assert.equal(kernel.alife_random_uint32(442, 1, 3, 12, tick, 7, 8) >>> 0, randomUint32(442, 1, 3, 12, tick, 7, 8));
    for (let gear = 0; gear < 5; gear++) assert.equal(kernel.alife_gear_due(tick, gear), Number(dueGear(tick, gear)));
  }
  assert.throws(() => kernel.alife_philox_word(0, 0, 0, 0, 0, 0, 4), WebAssembly.RuntimeError);
  assert.throws(() => kernel.alife_random_uint32(442, 0, 1, 0, 0, 0, 0), WebAssembly.RuntimeError);
  assert.throws(() => kernel.alife_gear_due(1, 5), WebAssembly.RuntimeError);
  assert.equal(kernel.memory.buffer.byteLength, 65536);
  assert.throws(() => kernel.memory.grow(1), RangeError);
});
