import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { frozenExperiment } from '../scripts/frozen-experiment.ts';

async function fixture(t: import('node:test').TestContext, script: string): Promise<string> {
  const parent = resolve(tmpdir()), root = await mkdtemp(join(parent, 'alife-frozen-test-'));
  t.after(async () => {
    const target = resolve(root);
    if (!target.startsWith(parent + sep) || !target.slice(parent.length + 1).startsWith('alife-frozen-test-')) throw new Error('Invalid test cleanup path');
    await rm(target, { recursive: true, force: true });
  });
  for (const directory of ['src', 'scripts', 'kernels', 'public', 'spec']) await mkdir(join(root, directory));
  for (const file of ['package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts']) await writeFile(join(root, file), file === 'package.json' ? '{"type":"module"}' : '{}');
  await writeFile(join(root, 'src/value.txt'), 'captured');
  await writeFile(join(root, 'scripts/fixture.ts'), script);
  return root;
}

test('frozen execution preserves captured inputs while the original source changes', async t => {
  const root = await fixture(t, "import {readFileSync} from 'node:fs'; setTimeout(()=>console.log(readFileSync('src/value.txt','utf8')),150);");
  const pending = frozenExperiment({ root, entrypoint: 'scripts/fixture.ts' });
  for (let i = 0; i < 200; i++) {
    const runs = await readdir(join(root, 'artifacts/frozen-runs')).catch(() => []);
    if (runs.length && await readFile(join(root, 'artifacts/frozen-runs', runs[0], 'frozen-inputs.json')).then(() => true, () => false)) break;
    await new Promise(done => setTimeout(done, 5));
  }
  await writeFile(join(root, 'src/value.txt'), 'new development');
  const result = await pending;
  assert.equal(result.outcome, 'completed');
  assert.equal(result.stdout.trim(), 'captured');
  assert.equal(result.sourceImmutableDuringRun, true);
  assert.equal(await readFile(join(root, 'src/value.txt'), 'utf8'), 'new development');
});

test('mutation of a captured input invalidates an otherwise successful child', async t => {
  const root = await fixture(t, "import {writeFileSync} from 'node:fs'; writeFileSync('src/value.txt','changed');");
  const result = await frozenExperiment({ root, entrypoint: 'scripts/fixture.ts' });
  assert.equal(result.execution.exitCode, 0);
  assert.equal(result.outcome, 'invalidated-snapshot-change');
  assert.deepEqual(result.alteredInputs, ['src/value.txt']);
});

test('adding an executable source file invalidates the captured inventory', async t => {
  const root = await fixture(t, "import {writeFileSync} from 'node:fs'; writeFileSync('src/new-module.ts','export const changed=true;');");
  const result = await frozenExperiment({ root, entrypoint: 'scripts/fixture.ts' });
  assert.equal(result.execution.exitCode, 0);
  assert.equal(result.outcome, 'invalidated-snapshot-change');
  assert.deepEqual(result.alteredInputs, ['src/new-module.ts']);
});

test('empty captured directories remain available to the executed experiment', async t => {
  const root = await fixture(t, "import {readdirSync} from 'node:fs'; console.log(readdirSync('src/empty').length);");
  await mkdir(join(root, 'src/empty'));
  const result = await frozenExperiment({ root, entrypoint: 'scripts/fixture.ts' });
  assert.equal(result.outcome, 'completed'); assert.equal(result.stdout.trim(), '0');
});

test('frozen runner bounds hung experiments and rejects path traversal', async t => {
  const root = await fixture(t, 'setInterval(()=>{},1000);');
  await assert.rejects(frozenExperiment({ root, entrypoint: '../outside.ts' }), /direct experiment/);
  const result = await frozenExperiment({ root, entrypoint: 'scripts/fixture.ts', timeoutMs: 150 });
  assert.equal(result.outcome, 'execution-error');
  assert.equal(result.execution.timedOut, true);
});
