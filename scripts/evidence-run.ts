import { readFile, readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { storeEvidence } from './evidence-store.ts';

export async function fingerprintRuntime(root: string) {
  async function walk(directory: string): Promise<string[]> {
    const result: string[] = [];
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (['target', 'node_modules', '.git'].includes(entry.name)) continue;
      const full = join(directory, entry.name);
      if (entry.isDirectory()) result.push(...await walk(full)); else result.push(full);
    }
    return result;
  }
  const files = [...await walk(join(root, 'src')), ...await walk(join(root, 'scripts')), ...await walk(join(root, 'kernels')),
    ...await walk(join(root, 'public')), join(root, 'package.json'), join(root, 'package-lock.json')].sort();
  const sources = await Promise.all(files.map(async file => ({ path: relative(root, file).replaceAll('\\', '/'), sha256: createHash('sha256').update(await readFile(file)).digest('hex') })));
  return { sources, sourceDigest: createHash('sha256').update(JSON.stringify(sources)).digest('hex') };
}

/** Bracket a measurement with source fingerprints and preserve exceptions too. */
export async function evidenceRun<T>(root: string, kind: string, execute: () => T | Promise<T>) {
  const before = await fingerprintRuntime(root);
  let result: T | null = null, error: { name: string; message: string; stack?: string } | null = null;
  try { result = await execute(); }
  catch (failure) { error = failure instanceof Error ? { name: failure.name, message: failure.message, stack: failure.stack } : { name: 'UnknownError', message: String(failure) }; }
  const after = await fingerprintRuntime(root);
  const sourceStable = before.sourceDigest === after.sourceDigest;
  const report = { schema: 'alife-evidence-run/v1', generatedAt: new Date().toISOString(),
    outcome: error ? 'error' : sourceStable ? 'measured' : 'invalidated-source-change', before, after, sourceStable, error, result,
    durability: 'File contents are fsynced before atomic publication. Directory sync is best effort where supported; this is not a trusted external archive.' };
  await storeEvidence(join(root, 'artifacts'), kind, report);
  if (error || !sourceStable) process.exitCode = 1;
  return report;
}
