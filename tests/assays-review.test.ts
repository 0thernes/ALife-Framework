import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname, resolve, basename } from 'node:path';
import { runPhysiologyCase } from '../src/assays/physiology.ts';
import { runSchedule, compareSchedule } from '../src/assays/multirate.ts';
import { buildScopeIndex } from '../src/spec/scope.ts';
import { storeEvidence } from '../scripts/evidence-store.ts';

test('a clamp assay cannot report perfect error without reaching its registered observation window', () => {
  assert.throws(() => runPhysiologyCase({ seed: 100, seconds: 10, clamp: true }));
});

test('schedule comparisons reject empty observable sets and nonfinite reference values', () => {
  const valid = runSchedule(442, 2000, 100);
  assert.throws(() => compareSchedule({ ...valid, observables: {} }, { ...valid, observables: {} }));
  assert.throws(() => compareSchedule({ ...valid, observables: { ...valid.observables, E_blood: NaN } }, valid));
});

test('a zero or negative wall-time sample cannot create an infinite speedup receipt', () => {
  const valid = runSchedule(442, 2000, 100);
  assert.throws(() => compareSchedule(valid, { ...valid, wallMs: 0 }));
  assert.throws(() => compareSchedule({ ...valid, wallMs: -1 }, valid));
});

test('scope records preserve literal prototype-like JSON keys as data', () => {
  const source = { catalog: JSON.parse('{"__proto__":"literal source requirement","threshold":1}') };
  const records = buildScopeIndex(source);
  const row = records.find(record => record.key === '/catalog')!;
  assert.ok(Object.hasOwn(row.source as object, '__proto__'));
  assert.equal((row.source as Record<string, unknown>).__proto__, 'literal source requirement');
  assert.ok(row.leafPointers.includes('/catalog/__proto__'));
});

test('retained failed evidence survives later success and evidence must be valid JSON', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'alife-review-'));
  t.after(async () => {
    if (dirname(resolve(dir)) !== resolve(tmpdir()) || !basename(dir).startsWith('alife-review-')) throw new Error('Unsafe review cleanup path');
    await rm(dir, { recursive: true, force: true });
  });
  const failed = await storeEvidence(dir, 'review-fixture', { outcome: 'fail', detail: 'synthetic fixture' });
  const passed = await storeEvidence(dir, 'review-fixture', { outcome: 'pass', detail: 'synthetic fixture' });
  assert.notEqual(failed.historyPath, passed.historyPath);
  assert.equal(JSON.parse(await readFile(failed.historyPath, 'utf8')).outcome, 'fail');
  assert.equal(JSON.parse(await readFile(passed.latestPath, 'utf8')).outcome, 'pass');
  await assert.rejects(() => storeEvidence(dir, 'invalid-fixture', undefined));
});
