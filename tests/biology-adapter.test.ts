import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OrganAdapter } from '../src/biology/adapter.ts';

test('typed organ ports reject dimensional mismatch, NaN and read-only writes', () => {
  const values = new Float64Array([0.1, 1]);
  const adapter = new OrganAdapter('gut', [
    { name: 'energy', unit: 'kJ', values, index: 0, min: 0 },
    { name: 'protected', unit: '1', values, index: 1, readonly: true },
  ], new Uint8Array([1, 1]), new Uint8Array([1, 1]));
  assert.throws(() => adapter.writeState('energy', 1, 'mM'), /unit/);
  assert.throws(() => adapter.writeState('energy', NaN, 'kJ'), /nonfinite/);
  assert.throws(() => adapter.stimulate('energy', -1, 'kJ'), /bounds/);
  assert.throws(() => adapter.writeState('protected', 0, '1'), /Read-only/);
  adapter.stimulate('energy', 0.1, 'kJ');
  assert.equal(adapter.readState('energy').value, 0.2);
  assert.deepEqual(adapter.parts(), ['energy', 'protected']);
});

test('lesion restoration cannot resurrect structural pruning; sham is handling-only', () => {
  const structural = new Uint8Array([1, 1]);
  const lesion = new Uint8Array([1, 1]);
  const adapter = new OrganAdapter('ganglion', [], structural, lesion);
  adapter.lesion(0);
  structural[0] = 0;
  adapter.lesion(0, false);
  assert.equal(adapter.effectiveMask(0), 0);
  adapter.shamLesion(1);
  assert.equal(adapter.effectiveMask(1), 1);
  assert.equal(adapter.metrics().activeConnections, 1);
});
