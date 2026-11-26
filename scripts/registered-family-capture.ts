/** Node-only source capture for registered family runs. No seed registry access. */
import { lstat, mkdir, open, readFile, readdir, realpath } from 'node:fs/promises';
import { createHash, randomUUID } from 'node:crypto';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { storeEvidence } from './evidence-store.ts';

export interface CapturedInput { path: string; bytes: number; sha256: string }
export interface FamilyCapture {
  schema: 'alife-registered-source/v1'; id: string; directory: string; snapshot: string;
  entrypoint: string; sourceDigest: string; inputs: readonly CapturedInput[]; directories: readonly string[];
}
const trees = ['src', 'scripts', 'kernels', 'public', 'spec'];
const rootFiles = ['package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts'];
export const byteDigest = (bytes: Uint8Array | string): string => createHash('sha256').update(bytes).digest('hex');
export const normalized = (name: string): string => name.replaceAll('\\', '/');

/** Exclusive file creation plus file fsync; directory fsync is host-dependent. */
export async function retainedFile(file: string, bytes: Uint8Array | string): Promise<void> {
  await mkdir(dirname(file), { recursive: true });
  const handle = await open(file, 'wx', 0o600);
  try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); }
}

export async function captureRegisteredFamily(options: { root: string; entrypoint: string }): Promise<FamilyCapture> {
  const rawRoot = resolve(options.root), entrypoint = normalized(options.entrypoint);
  if ((await lstat(rawRoot)).isSymbolicLink()) throw new Error('Source root must be a real directory');
  const root = await realpath(rawRoot);
  if (!/^scripts\/[a-z][a-z0-9-]*\.ts$/.test(entrypoint) || entrypoint.startsWith('scripts/registered-family-')) {
    throw new Error('A direct captured assay entrypoint is required');
  }
  const id = randomUUID(), directory = join(root, 'artifacts', 'registered-families', id), snapshot = join(directory, 'source');
  await mkdir(snapshot, { recursive: true });
  const inputs: CapturedInput[] = [], directories: string[] = [], blobs = new Set<string>();
  async function capture(file: string): Promise<void> {
    const rel = relative(root, file), stat = await lstat(file);
    if (rel === '..' || rel.startsWith(`..${sep}`) || stat.isSymbolicLink()) throw new Error('Captured paths must be regular project files');
    if (stat.isDirectory()) {
      directories.push(normalized(rel)); await mkdir(join(snapshot, rel), { recursive: true });
      for (const entry of await readdir(file)) {
        if (!['node_modules', 'target', '.git'].includes(entry)) await capture(join(file, entry));
      }
    } else if (stat.isFile()) {
      const bytes = await readFile(file);
      const sha256 = byteDigest(bytes);
      if (!blobs.has(sha256)) { await retainedFile(join(directory, 'blobs', sha256), bytes); blobs.add(sha256); }
      await retainedFile(join(snapshot, rel), bytes);
      inputs.push({ path: normalized(rel), bytes: bytes.length, sha256 });
    } else throw new Error('Unsupported captured filesystem entry');
  }
  try {
    if ((await lstat(root)).isSymbolicLink()) throw new Error('Source root must be a real directory');
    for (const name of [...trees, ...rootFiles]) await capture(join(root, name));
    // Current UI modules import source-scope JSON from docs. Older synthetic
    // fixtures may omit this tree, but an existing tree must be captured.
    const docs = join(root, 'docs');
    const docsStat = await lstat(docs).catch(error => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    });
    if (docsStat) {
      if (!docsStat.isDirectory() || docsStat.isSymbolicLink()) throw new Error('Documentation sources must be a real directory');
      await capture(docs);
    }
    const html = join(root, 'index.html');
    const htmlStat = await lstat(html).catch(error => {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    });
    if (htmlStat) {
      if (!htmlStat.isFile() || htmlStat.isSymbolicLink()) throw new Error('HTML entrypoint must be a regular file');
      await capture(html);
    }
    inputs.sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0); directories.sort();
    for (const required of [entrypoint, 'scripts/registered-family-child.ts', 'src/assays/family-evaluation.ts', 'src/assays/statistics.ts']) {
      if (!inputs.some(input => input.path === required)) throw new Error(`Required captured input missing: ${required}`);
    }
    const result: FamilyCapture = { schema: 'alife-registered-source/v1', id, directory, snapshot, entrypoint,
      sourceDigest: byteDigest(JSON.stringify({ inputs, directories })), inputs, directories };
    await retainedFile(join(directory, 'capture.json'), JSON.stringify(result, null, 2) + '\n');
    await storeEvidence(directory, 'registered-capture', { ...result, capturedAt: new Date().toISOString(),
      limits: 'Files are captured sequentially; this proves captured-byte identity, not a globally atomic development-tree snapshot. No OS sandbox.' });
    return Object.freeze({ ...result, inputs: Object.freeze(inputs.map(i => Object.freeze(i))), directories: Object.freeze(directories) });
  } catch (error) {
    await storeEvidence(directory, 'registered-capture-failure', { id, error: String(error), inputs, directories });
    throw error;
  }
}

/** Detects persistent changes/additions/deletions; does not detect edit-and-restore. */
export async function changedCapturedInputs(capture: FamilyCapture): Promise<string[]> {
  const changed = new Set<string>(), expected = new Map(capture.inputs.map(i => [i.path, i]));
  const expectedDirectories = new Set(capture.directories), seen = new Set<string>(), seenDirectories = new Set<string>();
  const snapshot = resolve(capture.snapshot);
  async function visit(directory: string): Promise<void> {
    let entries;
    try { entries = await readdir(directory, { withFileTypes: true }); }
    catch { changed.add(normalized(relative(snapshot, directory)) || '.'); return; }
    for (const entry of entries) {
      const file = join(directory, entry.name), rel = normalized(relative(snapshot, file));
      if (rel === 'artifacts' && entry.isDirectory() && !entry.isSymbolicLink()) continue;
      if (entry.isSymbolicLink()) { changed.add(rel); continue; }
      if (entry.isDirectory()) {
        seenDirectories.add(rel); if (!expectedDirectories.has(rel)) changed.add(rel); await visit(file);
      } else if (entry.isFile()) {
        seen.add(rel); const expectedFile = expected.get(rel);
        try { if (!expectedFile || byteDigest(await readFile(file)) !== expectedFile.sha256) changed.add(rel); }
        catch { changed.add(rel); }
      } else changed.add(rel);
    }
  }
  try {
    const resolvedSnapshot = resolve(await realpath(snapshot));
    const samePath = process.platform === 'win32' ? resolvedSnapshot.toLowerCase() === snapshot.toLowerCase() : resolvedSnapshot === snapshot;
    if ((await lstat(snapshot)).isSymbolicLink() || !samePath) changed.add('.');
    else await visit(snapshot);
  } catch { changed.add('.'); }
  for (const file of expected.keys()) if (!seen.has(file)) changed.add(file);
  for (const directory of expectedDirectories) if (!seenDirectories.has(directory)) changed.add(directory);
  return [...changed].sort();
}
