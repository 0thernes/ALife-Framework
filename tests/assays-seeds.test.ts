import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SeedRegistry, RegistryLockedError, RegistryIntegrityError } from '../src/assays/seed-registry.ts';
import type { AttemptDeclaration } from '../src/assays/seed-registry.ts';
import { validateSeed } from '../src/core/seeds.ts';

const declaration: AttemptDeclaration = {
  preregistrationHash: '1'.repeat(64), sourceHash: '2'.repeat(64), configHash: '3'.repeat(64),
  contrast: { id: 'test-only:uptake', metric: 'paired synthetic difference', units: 'test-units', alternative: 'greater' },
};
const moduleURL = pathToFileURL(fileURLToPath(new URL('../src/assays/seed-registry.ts', import.meta.url))).href;
function directory(t: TestContext): string {
  const root = fs.mkdtempSync(path.join(tmpdir(), 'alife-assays-'));
  t.after(() => {
    // Assert the absolute deletion target is the exact generated test directory.
    if (path.dirname(path.resolve(root)) !== path.resolve(tmpdir()) || !path.basename(root).startsWith('alife-assays-')) throw new Error('Unsafe test cleanup path');
    fs.rmSync(root, { recursive: true, force: true });
  });
  return path.join(root, 'registry');
}
function child(code: string) {
  return spawnSync(process.execPath, ['--input-type=module', '--eval', `import { SeedRegistry } from ${JSON.stringify(moduleURL)};\n${code}`], { encoding: 'utf8', timeout: 15000 });
}

test('seed partitions reject gaps, coercion, wrong purpose and out-of-range integers', () => {
  assert.equal(validateSeed(100, 'practice'), 100); assert.equal(validateSeed(999, 'practice'), 999);
  assert.equal(validateSeed(2000, 'tuning'), 2000); assert.equal(validateSeed(2999, 'tuning'), 2999);
  assert.equal(validateSeed(5000, 'test'), 5000); assert.equal(validateSeed(0xffffffff, 'test'), 0xffffffff);
  for (const value of [99, 1000, 1999, 3000, 4999, -1, NaN, Infinity, 1.5, 0x100000000]) assert.throws(() => validateSeed(value, 'practice'));
  assert.throws(() => validateSeed(5000, 'practice'));
  assert.throws(() => validateSeed(442, 'test'));
  assert.throws(() => validateSeed('5000' as never, 'test'));
});

test('reservations never overlap and summaries do not expose runner seed values', t => {
  const registry = new SeedRegistry(directory(t)); t.after(() => registry.close());
  const first = registry.reserveBlock(24, 'synthetic test A');
  const second = registry.reserveBlock(24, 'synthetic test B');
  assert.deepEqual(Object.keys(first).sort(), ['count', 'id', 'label', 'status']);
  assert.equal(JSON.stringify(registry.inspect()).includes('5000'), false);
  const a = registry.beginAttempt(first.id, declaration);
  const b = registry.beginAttempt(second.id, declaration);
  assert.equal(a.seeds[0], 5000); assert.equal(b.seeds[0], 5024);
  assert.equal(new Set([...a.seeds, ...b.seeds]).size, 48);
  assert.ok(Object.isFrozen(a.seeds));
  assert.throws(() => registry.beginAttempt(first.id, declaration), /consumed/);
  assert.equal(registry.inspect().attempts[0].declaration.contrast.id, declaration.contrast.id);
});

test('fail/inconclusive burn seeds permanently and even passed blocks cannot be reused', t => {
  const dir = directory(t);
  let registry = new SeedRegistry(dir);
  const ids: string[] = [];
  for (const outcome of ['fail', 'inconclusive', 'pass'] as const) {
    const block = registry.reserveBlock(24, outcome); ids.push(block.id);
    const begun = registry.beginAttempt(block.id, declaration);
    const finished = registry.finalizeAttempt(begun.attemptId, outcome, '4'.repeat(64), `Synthetic ${outcome} evidence`);
    assert.equal(finished.outcome, outcome);
    assert.throws(() => registry.finalizeAttempt(begun.attemptId, 'pass', '4'.repeat(64), 'Retry'), /not in progress/);
    assert.throws(() => registry.beginAttempt(block.id, declaration), /consumed/);
  }
  const receipt = registry.receipt(); registry.close();
  registry = new SeedRegistry(dir, { expectedAnchor: receipt }); t.after(() => registry.close());
  assert.deepEqual(registry.inspect().blocks.map(b => b.status), ['retired', 'retired', 'accepted']);
  for (const id of ids) assert.throws(() => registry.beginAttempt(id, declaration), /consumed/);
  const next = registry.beginAttempt(registry.reserveBlock(1, 'next').id, declaration);
  assert.equal(next.seeds[0], 5072);
});

test('exclusive writer fails closed for both same-process and separate-process contenders', t => {
  const dir = directory(t); const registry = new SeedRegistry(dir); t.after(() => registry.close());
  assert.throws(() => new SeedRegistry(dir), RegistryLockedError);
  assert.throws(() => new SeedRegistry(dir, { recoverDeadWriter: true }), RegistryLockedError);
  const contender = child(`try { new SeedRegistry(${JSON.stringify(dir)}, {recoverDeadWriter: true}); process.exit(9); } catch(error) { if (error.name !== 'RegistryLockedError') throw error; process.exit(0); }`);
  assert.equal(contender.status, 0, contender.stderr);
  registry.verifyIntegrity();
});

test('an abrupt process crash consumes its block before seed exposure and restart retires it', t => {
  const dir = directory(t);
  const crashed = child(`const r = new SeedRegistry(${JSON.stringify(dir)}); const block = r.reserveBlock(24, 'crash-test'); const started = r.beginAttempt(block.id, ${JSON.stringify(declaration)}); process.stdout.write(JSON.stringify({blockId:block.id,first:started.seeds[0]})); process.exit(73);`);
  assert.equal(crashed.status, 73, crashed.stderr);
  const crashedRecord = JSON.parse(crashed.stdout);
  assert.equal(crashedRecord.first, 5000);
  assert.throws(() => new SeedRegistry(dir), RegistryLockedError);
  const restored = new SeedRegistry(dir, { recoverDeadWriter: true }); t.after(() => restored.close());
  assert.equal(restored.inspect().blocks[0].status, 'retired');
  assert.equal(restored.inspect().attempts[0].outcome, 'inconclusive');
  assert.match(restored.inspect().attempts[0].reason!, /restart/);
  assert.throws(() => restored.beginAttempt(crashedRecord.blockId, declaration));
  assert.equal(restored.beginAttempt(restored.reserveBlock(1, 'fresh').id, declaration).seeds[0], 5024);
  assert.ok(fs.readdirSync(dir).some(name => name.startsWith('dead-writer-')));
});

test('normal restart also retires an unfinished attempt while an unused reservation remains available', t => {
  const dir = directory(t); let registry = new SeedRegistry(dir);
  const used = registry.reserveBlock(24, 'used'); const unused = registry.reserveBlock(24, 'unused');
  registry.beginAttempt(used.id, declaration); registry.close();
  registry = new SeedRegistry(dir); t.after(() => registry.close());
  assert.equal(registry.inspect().blocks[0].status, 'retired');
  assert.equal(registry.inspect().blocks[1].status, 'reserved');
  assert.equal(registry.beginAttempt(unused.id, declaration).seeds[0], 5024);
});

test('valid journal suffix surviving interrupted head replacement is conservatively adopted', t => {
  const dir = directory(t); let registry = new SeedRegistry(dir);
  const block = registry.reserveBlock(24, 'suffix');
  const oldHead = fs.readFileSync(path.join(dir, 'head.json'));
  registry.beginAttempt(block.id, declaration); registry.close();
  // Emulates power loss after event rename but before the head was replaced.
  fs.writeFileSync(path.join(dir, 'head.json'), oldHead);
  registry = new SeedRegistry(dir); t.after(() => registry.close());
  assert.equal(registry.inspect().blocks[0].status, 'retired');
  assert.equal(registry.receipt().sequence, 3); // reserve, begin, recovered interrupt
});

test('event modification, deletion and manifest edits are detected without executing an assay', t => {
  for (const damage of ['payload', 'delete', 'manifest'] as const) {
    const dir = path.join(directory(t), damage); const registry = new SeedRegistry(dir);
    registry.reserveBlock(24, 'tamper fixture');
    const event = path.join(dir, 'events', '000000000001.json');
    if (damage === 'payload') {
      const record = JSON.parse(fs.readFileSync(event, 'utf8')); record.payload.count = 1;
      fs.writeFileSync(event, JSON.stringify(record));
    } else if (damage === 'delete') fs.unlinkSync(event);
    else {
      const file = path.join(dir, 'manifest.json'); const manifest = JSON.parse(fs.readFileSync(file, 'utf8'));
      manifest.createdAt = 'altered'; fs.writeFileSync(file, JSON.stringify(manifest));
    }
    assert.throws(() => registry.verifyIntegrity(), RegistryIntegrityError);
    assert.throws(() => registry.reserveBlock(1, 'must not append'));
    registry.close();
    assert.throws(() => new SeedRegistry(dir), RegistryIntegrityError);
  }
});

test('an independently retained receipt detects rollback of both the journal tail and local head', t => {
  const dir = directory(t); const registry = new SeedRegistry(dir);
  registry.reserveBlock(24, 'retained'); const oldHead = fs.readFileSync(path.join(dir, 'head.json'));
  registry.reserveBlock(24, 'would be concealed'); const trusted = registry.receipt(); registry.close();
  fs.unlinkSync(path.join(dir, 'events', '000000000002.json'));
  fs.writeFileSync(path.join(dir, 'head.json'), oldHead);
  assert.throws(() => new SeedRegistry(dir, { expectedAnchor: trusted }), /Trusted receipt/);
});

test('malformed or uncertain locks and invalid preregistration fail closed', t => {
  const dir = directory(t); const registry = new SeedRegistry(dir); const block = registry.reserveBlock(24, 'validation');
  const before = registry.receipt();
  assert.throws(() => registry.beginAttempt(block.id, { ...declaration, sourceHash: 'unhashed' }));
  assert.throws(() => registry.beginAttempt(block.id, { ...declaration, contrast: { ...declaration.contrast, alternative: 'either' as never } }));
  assert.throws(() => registry.reserveBlock(0, 'none'));
  assert.throws(() => registry.reserveBlock(121, 'too many'));
  assert.deepEqual(registry.receipt(), before);
  registry.close();
  fs.writeFileSync(path.join(dir, '.writer.lock'), '{"pid":0}');
  assert.throws(() => new SeedRegistry(dir, { recoverDeadWriter: true }), /Malformed writer lock/);
});
