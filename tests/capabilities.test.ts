import test from 'node:test';
import assert from 'node:assert/strict';
import { probeCapabilities } from '../src/core/capabilities.ts';

test('SAB eligibility requires both isolation and actual availability, without claiming transport is implemented', async () => {
  for (const isolated of [false, true]) for (const available of [false, true]) {
    const result = await probeCapabilities({ webAssembly: true, crossOriginIsolated: isolated, sharedArrayBufferAvailable: available });
    assert.equal(result.sharedTransportEligible, isolated && available);
    assert.equal(result.selectedTransport, 'unselected');
    assert.equal(result.shaderF16, false);
  }
});

test('f16 is probed, absent adapters are allowed, and rejected/hung probes finish boundedly', async () => {
  const base = { webAssembly: true, crossOriginIsolated: false, sharedArrayBufferAvailable: false };
  const supported = await probeCapabilities({ ...base, gpu: { requestAdapter: async () => ({ features: new Set(['shader-f16']) }) } });
  assert.equal(supported.webGpu, 'supported'); assert.equal(supported.shaderF16, true);
  assert.equal((await probeCapabilities({ ...base, gpu: { requestAdapter: async () => null } })).webGpu, 'unavailable');
  assert.equal((await probeCapabilities({ ...base, gpu: { requestAdapter: async () => { throw new Error('unavailable'); } } })).webGpu, 'probe-failed');
  assert.equal((await probeCapabilities({ ...base, gpu: { requestAdapter: () => new Promise(() => {}) } }, 5)).webGpu, 'probe-failed');
});
