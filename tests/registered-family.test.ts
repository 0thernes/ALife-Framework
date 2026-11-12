import test from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { SeedRegistry } from '../src/assays/seed-registry.ts';
import { CONTROL_ROLES } from '../src/assays/family-evaluation.ts';
import type { FamilyPlan } from '../src/assays/family-evaluation.ts';
import { byteDigest, captureRegisteredFamily } from '../scripts/registered-family-capture.ts';
import { runRegisteredFamily } from '../scripts/registered-family-runner.ts';
import type { PowerArtifact } from '../scripts/registered-family-runner.ts';

const project = resolve(import.meta.dirname, '..');
const script = `export async function runRegisteredItem(request) {
  return {id:request.item.id,pairs:request.assignments.map(({pairId,seed})=>({pairId,arms:{intact:{fitness:1},lesion:{fitness:0}}}))};
}`;
async function fixture(t: TestContext, body = script, docsJson?: string) {
  const root = await mkdtemp(join(tmpdir(), 'alife-family-test-'));
  t.after(async () => {
    if (dirname(resolve(root)) !== resolve(tmpdir()) || !basename(root).startsWith('alife-family-test-')) throw new Error('Unsafe fixture cleanup');
    await rm(root, { recursive: true, force: true });
  });
  for (const directory of ['src/assays', 'scripts', 'kernels', 'public', 'spec']) await mkdir(join(root, directory), { recursive: true });
  for (const file of ['package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts']) await writeFile(join(root, file), file === 'package.json' ? '{"type":"module"}' : '{}');
  for (const file of ['scripts/registered-family-child.ts', 'src/assays/family-evaluation.ts', 'src/assays/statistics.ts']) await writeFile(join(root, file), await readFile(join(project, file)));
  await writeFile(join(root, 'scripts/fixture.ts'), body);
  if (docsJson !== undefined) {
    await mkdir(join(root, 'docs'));
    await writeFile(join(root, 'docs/SOURCE-SUPPLEMENTAL-SCOPE.json'), docsJson);
    await writeFile(join(root, 'index.html'), '<!doctype html><title>Synthetic captured entrypoint</title>');
  }
  await writeFile(join(root, 'src/value.txt'), 'original captured bytes');
  const source = Buffer.from(JSON.stringify({ executable_checks_825: ['A', 'B'].map(id => ({ id, suite_id: 'synthetic', min_paired_seeds: 24, fwer_family_size: 2, control_arms: 'Intact|Targeted-Lesion' })) }));
  await writeFile(join(root, 'spec/ALife-Framework-v3.0-Master-Spec.json'), source);
  await writeFile(join(root, 'spec/source-manifest.json'), JSON.stringify({ files: [{ name: 'ALife-Framework-v3.0-Master-Spec.json', sha256: byteDigest(source) }] }));
  const capture = await captureRegisteredFamily({ root, entrypoint: 'scripts/fixture.ts' });
  const configurationBytes = Buffer.from('{"synthetic":true}'), preregistrationBytes = Buffer.from('Synthetic prospective protocol; no creature qualification.');
  const powerArtifacts: Buffer[] = [];
  const plan: FamilyPlan = { schema: 1, id: 'synthetic', sourceSha256: byteDigest(source), executableSourceSha256: capture.sourceDigest,
    configurationSha256: byteDigest(configurationBytes), preregistrationSha256: byteDigest(preregistrationBytes), alpha: .05,
    items: ['A', 'B'].map(id => {
      const power: PowerArtifact = { schema: 'alife-power-declaration/v1', itemId: id, pairs: 24, familySize: 2, perContrastAlpha: .025,
        method: 'Synthetic externally supplied power declaration', assumptions: 'Fixture only', powerLowerBound: .9, targetPower: .85, evidence: { fixture: true } };
      const bytes = Buffer.from(JSON.stringify(power)); powerArtifacts.push(bytes);
      return { id, pairs: 24, pairIds: Array.from({ length: 24 }, (_, i) => `p${i}`),
        primary: { metric: 'fitness', units: 'fixture-unit', control: 'lesion', benefitSign: 1, alternative: 'greater', minDominance: .33 },
        controls: CONTROL_ROLES.map(role => role === 'targeted-lesion' ? { role, arm: 'lesion', guardrailIds: [] } : { role, notApplicable: 'Synthetic source fixture does not require this role' }),
        guardrails: [], anchors: [], measurementRule: 'Exact fixture integers',
        power: { receiptSha256: byteDigest(bytes), method: power.method, assumptions: power.assumptions, pairs: 24, familySize: 2, perContrastAlpha: .025, powerLowerBound: .9, targetPower: .85 } };
    }) };
  const registry = new SeedRegistry(join(root, 'disposable-registry')); t.after(() => registry.close());
  return { root, capture, registry, plan, configurationBytes, preregistrationBytes, powerArtifacts,
    options: () => ({ registry, planBytes: Buffer.from(JSON.stringify(plan)), configurationBytes, preregistrationBytes, powerArtifacts, timeoutMs: 5000 }) };
}
async function waitFor(file: string): Promise<void> {
  for (let i = 0; i < 500; i++) {
    if (await access(file).then(() => true, () => false)) return;
    await new Promise(done => setTimeout(done, 10));
  }
  throw new Error('Fixture did not reach expected child boundary');
}

test('captured children use separate item blocks, retain exact artifacts, and accept only after the complete family receipt', async t => {
  const f = await fixture(t);
  // A live development edit after capture cannot change the executed fixture.
  await writeFile(join(f.root, 'scripts/fixture.ts'), 'throw new Error("live development must not execute");');
  const result = await runRegisteredFamily(f.capture, f.options());
  assert.equal(result.familyStatus, 'criteria-met'); assert.equal(result.qualificationGranted, false);
  assert.deepEqual(result.finalized.map(a => a.outcome), ['pass', 'pass']);
  assert.deepEqual(f.registry.inspect().blocks.map(b => b.status), ['accepted', 'accepted']);
  const eventNames = await readdir(join(f.registry.directory, 'events'));
  const events = await Promise.all(eventNames.map(name => readFile(join(f.registry.directory, 'events', name), 'utf8').then(JSON.parse)));
  assert.deepEqual(events.map(e => e.type), ['reserve', 'reserve', 'begin', 'begin', 'finalize', 'finalize']);
  for (const event of events.filter(e => e.type === 'begin')) assert.equal(event.payload.declaration.preregistrationHash, result.registration.sha256);
  for (const event of events.filter(e => e.type === 'finalize')) assert.equal(event.payload.evidenceHash, result.familyReceipt.sha256);
  const beginNames = await readdir(join(f.capture.directory, 'history/registered-begin'));
  const begins = await Promise.all(beginNames.map(name => readFile(join(f.capture.directory, 'history/registered-begin', name), 'utf8').then(JSON.parse)));
  assert.equal(new Set(begins.flatMap(b => b.assignments.map((a: { seed: number }) => a.seed))).size, 48);
  assert.deepEqual(await readFile(join(f.capture.directory, 'registration/plan.json')), f.options().planBytes);
  assert.deepEqual(await readFile(join(f.capture.directory, 'registration/preregistration.bin')), f.preregistrationBytes);
  assert.equal(result.finalized[0].declaration.sourceHash, f.capture.sourceDigest);
  await assert.rejects(runRegisteredFamily(f.capture, f.options()), /EEXIST/);
  assert.equal(f.registry.inspect().attempts.length, 2);
});

test('one failed family item retires every consumed block while individual results remain visible', async t => {
  const f = await fixture(t, script.replace('fitness:1', "fitness:request.item.id==='A'?1:-1"));
  const result = await runRegisteredFamily(f.capture, f.options());
  assert.equal(result.familyStatus, 'criteria-not-met');
  assert.deepEqual(result.evaluation?.items.map(i => i.status), ['criteria-met', 'criteria-not-met']);
  assert.deepEqual(result.finalized.map(a => a.outcome), ['fail', 'fail']);
  assert.deepEqual(f.registry.inspect().blocks.map(b => b.status), ['retired', 'retired']);
});

test('duplicate observations invalidate the whole item, are archived, and cannot be selected down to passing pairs', async t => {
  const f = await fixture(t, script.replace('pairId,arms', "pairId:request.item.id==='B'?'duplicate':pairId,arms"));
  const result = await runRegisteredFamily(f.capture, f.options());
  assert.equal(result.familyStatus, 'inconclusive');
  assert.deepEqual(result.finalized.map(a => a.outcome), ['inconclusive', 'inconclusive']);
  const receipt = JSON.parse(await readFile(result.familyReceipt.historyPath, 'utf8'));
  assert.equal(receipt.observations.length, 1); assert.equal(receipt.records[1].observation, null);
  assert.match(receipt.records[1].execution.stderr, /Duplicate observed pair/);
  assert.equal(receipt.evaluation.familySize, 2); assert.equal(receipt.evaluation.items[1].rawPForFamily, 1);
});

test('source mutation stops future exposure, preserves original blobs, and retires the begun block', async t => {
  const f = await fixture(t, "import {writeFileSync} from 'node:fs';\n" + script.replace('return {id:', "writeFileSync('src/value.txt','changed'); return {id:"));
  const result = await runRegisteredFamily(f.capture, f.options());
  assert.equal(result.familyStatus, 'inconclusive'); assert.equal(result.finalized.length, 1);
  assert.deepEqual(f.registry.inspect().blocks.map(b => b.status), ['retired', 'reserved']);
  const receipt = JSON.parse(await readFile(result.familyReceipt.historyPath, 'utf8'));
  assert.equal(receipt.invalidated, true); assert.equal(receipt.evaluation, null);
  const original = f.capture.inputs.find(i => i.path === 'src/value.txt')!;
  assert.equal(await readFile(join(f.capture.directory, 'blobs', original.sha256), 'utf8'), 'original captured bytes');
});

test('capture manifest mutation or deletion after exposure invalidates the family and stops the next item', async t => {
  for (const alteration of ["appendFileSync('../capture.json','\\n')", "unlinkSync('../capture.json')"]) {
    const f = await fixture(t, "import {appendFileSync,unlinkSync} from 'node:fs';\n" + script.replace('return {id:', `${alteration}; return {id:`));
    const originalManifest = await readFile(join(f.capture.directory, 'capture.json'));
    const result = await runRegisteredFamily(f.capture, f.options());
    assert.equal(result.familyStatus, 'inconclusive'); assert.equal(result.finalized.length, 1);
    assert.deepEqual(f.registry.inspect().blocks.map(b => b.status), ['retired', 'reserved']);
    const receipt = JSON.parse(await readFile(result.familyReceipt.historyPath, 'utf8'));
    assert.equal(receipt.invalidated, true); assert.equal(receipt.evaluation, null);
    assert.ok(receipt.finalChanges.includes('capture.json'));
    assert.deepEqual(await readFile(join(f.capture.directory, 'registration/capture.json')), originalManifest);
  }
});

test('runtime-imported documentation JSON is captured, hashed, and loaded from the frozen copy', async t => {
  const body = "import scope from '../docs/SOURCE-SUPPLEMENTAL-SCOPE.json' with {type:'json'};\n" + script.replace('fitness:1', 'fitness:scope.fixtureValue');
  const f = await fixture(t, body, '{"fixtureValue":1}');
  const input = f.capture.inputs.find(i => i.path === 'docs/SOURCE-SUPPLEMENTAL-SCOPE.json');
  assert.ok(input); assert.equal(input.sha256, byteDigest('{"fixtureValue":1}'));
  assert.ok(f.capture.inputs.some(i => i.path === 'index.html'));
  assert.equal(await readFile(join(f.capture.snapshot, 'index.html'), 'utf8'), '<!doctype html><title>Synthetic captured entrypoint</title>');
  await writeFile(join(f.root, 'docs/SOURCE-SUPPLEMENTAL-SCOPE.json'), '{"fixtureValue":-1}');
  const result = await runRegisteredFamily(f.capture, f.options());
  assert.equal(result.familyStatus, 'criteria-met');
  assert.equal(await readFile(join(f.capture.snapshot, 'docs/SOURCE-SUPPLEMENTAL-SCOPE.json'), 'utf8'), '{"fixtureValue":1}');
});

test('configuration, power design and declared underpower failures expose no protected seed', async t => {
  for (const failure of ['config', 'power', 'underpower'] as const) {
    const f = await fixture(t), options = f.options();
    if (failure === 'config') options.configurationBytes = Buffer.from('{"changed":true}');
    if (failure === 'power') options.powerArtifacts = [];
    if (failure === 'underpower') { f.plan.items[0].power.powerLowerBound = .1; options.planBytes = Buffer.from(JSON.stringify(f.plan)); }
    await assert.rejects(runRegisteredFamily(f.capture, options), /digest|power/i);
    assert.equal(f.registry.inspect().blocks.length, 0); assert.equal(f.registry.inspect().attempts.length, 0);
    const failed = JSON.parse(await readFile(join(f.capture.directory, 'registered-family-failure.json'), 'utf8'));
    assert.equal(failed.stage, 'preparation');
  }
});

test('uncaptured imports are rejected by the child resolver and cannot use shared installed packages', async t => {
  const f = await fixture(t, "import '../../outside.ts';\n" + script);
  await writeFile(join(f.capture.directory, 'outside.ts'), 'export const unexpected=true;');
  const result = await runRegisteredFamily(f.capture, f.options());
  assert.equal(result.familyStatus, 'inconclusive');
  const receipt = JSON.parse(await readFile(result.familyReceipt.historyPath, 'utf8'));
  assert.ok(receipt.records.every((r: { observation: unknown }) => r.observation === null));
  assert.ok(receipt.records.every((r: { execution: { stderr: string } }) => /Uncaptured module import/.test(r.execution.stderr)));
});

test('an unavailable family evidence archive cannot accept any attempt and restart retires the unfinished blocks', async t => {
  const f = await fixture(t, "import {writeFileSync} from 'node:fs';\n" + script.replace('return {id:', "writeFileSync('../history/registered-family-result','synthetic archive-storage fault'); return {id:"));
  await assert.rejects(runRegisteredFamily(f.capture, f.options()), /EEXIST|ENOTDIR/);
  assert.deepEqual(f.registry.inspect().attempts.map(a => a.outcome), ['in-progress', 'in-progress']);
  const failure = JSON.parse(await readFile(join(f.capture.directory, 'registered-family-failure.json'), 'utf8'));
  assert.equal(failure.stage, 'family-evaluation'); assert.equal(failure.records.length, 2);
  f.registry.close();
  const reopened = new SeedRegistry(f.registry.directory); t.after(() => reopened.close());
  assert.deepEqual(reopened.inspect().blocks.map(b => b.status), ['retired', 'retired']);
  assert.ok(reopened.inspect().attempts.every(a => a.outcome === 'inconclusive'));
});

test('persistent capture changes before execution cannot reserve or reveal a seed', async t => {
  const f = await fixture(t);
  await writeFile(join(f.capture.snapshot, 'src/value.txt'), 'changed before execution');
  await assert.rejects(runRegisteredFamily(f.capture, f.options()), /inputs changed/);
  assert.equal(f.registry.inspect().blocks.length, 0); assert.equal(f.registry.inspect().attempts.length, 0);
});

test('abort after exposure stops subsequent items and retains the interrupted execution', async t => {
  const f = await fixture(t, "import {mkdirSync,writeFileSync} from 'node:fs';\n" + script.replace('return {id:', "mkdirSync('artifacts',{recursive:true}); writeFileSync('artifacts/started','1'); await new Promise(r=>setTimeout(r,2000)); return {id:"));
  const controller = new AbortController();
  const pending = runRegisteredFamily(f.capture, { ...f.options(), signal: controller.signal });
  await waitFor(join(f.capture.snapshot, 'artifacts/started')); controller.abort();
  const result = await pending;
  assert.equal(result.familyStatus, 'inconclusive');
  assert.deepEqual(f.registry.inspect().blocks.map(b => b.status), ['retired', 'reserved']);
  const receipt = JSON.parse(await readFile(result.familyReceipt.historyPath, 'utf8'));
  assert.equal(receipt.records[0].execution.aborted, true);
});

test('runner process crash leaves attempts consumed and registry recovery retires begun blocks only', async t => {
  const f = await fixture(t, "import {mkdirSync,writeFileSync} from 'node:fs';\n" + script.replace('return {id:', "mkdirSync('artifacts',{recursive:true}); writeFileSync('artifacts/started','1'); await new Promise(r=>setTimeout(r,1000)); return {id:"));
  f.registry.close();
  const bundle = join(f.root, 'fixture-input.json');
  await writeFile(bundle, JSON.stringify({ capture: f.capture, plan: f.plan, configuration: f.configurationBytes.toString(), preregistration: f.preregistrationBytes.toString(), power: f.powerArtifacts.map(b => b.toString()), registry: f.registry.directory }));
  const runnerURL = pathToFileURL(join(project, 'scripts/registered-family-runner.ts')).href;
  const registryURL = pathToFileURL(join(project, 'src/assays/seed-registry.ts')).href;
  const code = `import {readFileSync} from 'node:fs'; import {SeedRegistry} from ${JSON.stringify(registryURL)}; import {runRegisteredFamily} from ${JSON.stringify(runnerURL)}; const f=JSON.parse(readFileSync(process.argv[1],'utf8')); const registry=new SeedRegistry(f.registry); await runRegisteredFamily(f.capture,{registry,planBytes:Buffer.from(JSON.stringify(f.plan)),configurationBytes:Buffer.from(f.configuration),preregistrationBytes:Buffer.from(f.preregistration),powerArtifacts:f.power.map(v=>Buffer.from(v))});`;
  const child = spawn(process.execPath, ['--input-type=module', '--eval', code, bundle], { windowsHide: true, stdio: 'ignore' });
  const exited = new Promise<void>(done => child.on('close', () => done()));
  await waitFor(join(f.capture.snapshot, 'artifacts/started')); child.kill(); await exited;
  // The launched item process is not an OS-isolated process tree; let this bounded fixture finish.
  await new Promise(done => setTimeout(done, 1100));
  const recovered = new SeedRegistry(f.registry.directory, { recoverDeadWriter: true }); t.after(() => recovered.close());
  assert.deepEqual(recovered.inspect().blocks.map(b => b.status), ['retired', 'reserved']);
  assert.equal(recovered.inspect().attempts[0].outcome, 'inconclusive');
  assert.match(recovered.inspect().attempts[0].reason!, /restart/);
});
