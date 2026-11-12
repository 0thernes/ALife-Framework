import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { validateClassicalControl, classicalGate } from '../src/core/quantum-operations.ts';
import { frozenExperiment } from '../scripts/frozen-experiment.ts';

test('a nonfinite accumulated probability total rejects before classical gate mutation', () => {
  const state = new Float64Array([Number.MAX_VALUE, Number.MAX_VALUE, 0, 0]);
  const before = state.slice();
  assert.throws(() => validateClassicalControl(state), /normaliz|finite/i);
  assert.throws(() => classicalGate(state, 0, 'H'), /normaliz|finite/i);
  assert.deepEqual(state, before);
});

test('a source module created and executed after freezing cannot produce an immutable-source receipt', async t => {
  const parent = resolve(tmpdir()), root = await mkdtemp(join(parent, 'alife-frozen-review-'));
  t.after(async () => {
    const target = resolve(root);
    if (!target.startsWith(parent + sep) || !target.slice(parent.length + 1).startsWith('alife-frozen-review-')) throw new Error('Unsafe review cleanup');
    await rm(target, { recursive: true, force: true });
  });
  for (const directory of ['src', 'scripts', 'kernels', 'public', 'spec']) await mkdir(join(root, directory));
  await writeFile(join(root, 'src/original.ts'), 'export const captured=true;');
  for (const name of ['package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts']) await writeFile(join(root, name), name === 'package.json' ? '{"type":"module"}' : '{}');
  await writeFile(join(root, 'scripts/fixture.ts'), "import {writeFileSync} from 'node:fs'; writeFileSync('src/added.ts','export const observed=42;'); const m=await import('../src/added.ts'); console.log(m.observed);");
  const report = await frozenExperiment({ root, entrypoint: 'scripts/fixture.ts' });
  assert.equal(report.stdout.trim(), '42', report.stderr);
  assert.equal(report.outcome, 'invalidated-snapshot-change');
  assert.equal(report.sourceImmutableDuringRun, false);
});
