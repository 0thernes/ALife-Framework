/** Run long experiments against captured source bytes while development continues. */
import { readFile, readdir, mkdir, writeFile, lstat } from 'node:fs/promises';
import { resolve, join, relative, sep } from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { storeEvidence } from './evidence-store.ts';

export interface FrozenRunOptions {
  root: string; entrypoint: string; args?: string[]; timeoutMs?: number;
}
const digest = (data: Uint8Array | string) => createHash('sha256').update(data).digest('hex');
const directories = ['src', 'scripts', 'kernels', 'public', 'spec'];
const rootFiles = ['package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts'];

export async function frozenExperiment(options: FrozenRunOptions) {
  const root = resolve(options.root), entrypoint = options.entrypoint.replaceAll('\\', '/');
  if (!/^scripts\/[a-z][a-z0-9-]*\.ts$/.test(entrypoint) || entrypoint === 'scripts/run-frozen.ts') throw new Error('A direct experiment script is required');
  const timeoutMs = options.timeoutMs ?? 300000;
  if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 3600000 ||
      (options.args ?? []).some(arg => typeof arg !== 'string')) throw new Error('Invalid frozen runner options');
  const id = randomUUID(), directory = join(root, 'artifacts', 'frozen-runs', id), snapshot = join(directory, 'source');
  await mkdir(snapshot, { recursive: true });
  const inputs: { path: string; bytes: number; sha256: string }[] = [];
  const capturedDirectories: string[] = [];
  async function copyFile(file: string): Promise<void> {
    const rel = relative(root, file);
    if (rel.startsWith(`..${sep}`) || rel === '..') throw new Error('Captured input escaped project');
    const bytes = await readFile(file), destination = join(snapshot, rel);
    await mkdir(resolve(destination, '..'), { recursive: true });
    await writeFile(destination, bytes, { flag: 'wx' });
    inputs.push({ path: rel.replaceAll('\\', '/'), bytes: bytes.length, sha256: digest(bytes) });
  }
  async function copyDirectory(directory: string): Promise<void> {
    const directoryName = relative(root, directory).replaceAll('\\', '/');
    await mkdir(join(snapshot, directoryName), { recursive: true });
    capturedDirectories.push(directoryName);
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      if (['target', 'node_modules', '.git'].includes(entry.name)) continue;
      if (entry.isSymbolicLink()) throw new Error('Source symlinks must be resolved explicitly before freezing');
      const file = join(directory, entry.name);
      if (entry.isDirectory()) await copyDirectory(file);
      else if (entry.isFile()) await copyFile(file);
      else throw new Error('Unsupported source filesystem entry');
    }
  }
  for (const name of directories) await copyDirectory(join(root, name));
  // Runtime imports may refer to docs JSON. Keep compatibility with older
  // synthetic roots that have no documentation tree at all.
  const docs = join(root, 'docs');
  const docsStat = await lstat(docs).catch(error => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  });
  if (docsStat) {
    if (!docsStat.isDirectory() || docsStat.isSymbolicLink()) throw new Error('Documentation sources must be a real directory');
    await copyDirectory(docs);
  }
  const html = join(root, 'index.html');
  const htmlStat = await lstat(html).catch(error => {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw error;
  });
  if (htmlStat) {
    if (!htmlStat.isFile() || htmlStat.isSymbolicLink()) throw new Error('HTML entrypoint must be a regular file');
    await copyFile(html);
  }
  for (const name of rootFiles) await copyFile(join(root, name));
  inputs.sort((a, b) => a.path.localeCompare(b.path, 'en'));
  if (!inputs.some(input => input.path === entrypoint)) throw new Error('Experiment entrypoint was not captured');
  const manifest = { schema: 'alife-frozen-inputs/v1', id, capturedAt: new Date().toISOString(), entrypoint,
    args: options.args ?? [], sourceDigest: digest(JSON.stringify(inputs)), inputs, directories: capturedDirectories.sort(),
    limits: 'Captured files are the executable snapshot. This is not a sandbox; installed Node and shared node_modules remain host dependencies. Root files may be captured across concurrent edits; runtime checks must establish their coherence.' };
  const registration = await storeEvidence(directory, 'frozen-inputs', manifest);
  let stdout = '', stderr = '', outputTruncated = false;
  const append = (previous: string, chunk: Buffer): string => {
    const combined = previous + chunk.toString('utf8');
    if (combined.length > 1024 * 1024) { outputTruncated = true; return combined.slice(-1024 * 1024); }
    return combined;
  };
  const execution = await new Promise<{ exitCode: number | null; signal: string | null; timedOut: boolean; error: string | null }>(done => {
    const child = spawn(process.execPath, [join(snapshot, entrypoint), ...(options.args ?? [])],
      { cwd: snapshot, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; child.kill(); }, timeoutMs);
    child.stdout.on('data', (chunk: Buffer) => { stdout = append(stdout, chunk); });
    child.stderr.on('data', (chunk: Buffer) => { stderr = append(stderr, chunk); });
    child.on('error', error => { clearTimeout(timeout); done({ exitCode: null, signal: null, timedOut, error: error.message }); });
    child.on('close', (exitCode, signal) => { clearTimeout(timeout); done({ exitCode, signal, timedOut, error: null }); });
  });
  const alteredInputs: string[] = [];
  const capturedNames = new Set(inputs.map(input => input.path));
  const directoryNames = new Set(capturedDirectories), observedDirectories = new Set<string>();
  async function checkInventory(directory: string): Promise<void> {
    let entries;
    try { entries = await readdir(directory, { withFileTypes: true }); }
    catch { alteredInputs.push(relative(snapshot, directory).replaceAll('\\', '/') || '.'); return; }
    for (const entry of entries) {
      const file = join(directory, entry.name), rel = relative(snapshot, file).replaceAll('\\', '/');
      if (rel === 'artifacts' && entry.isDirectory() && !entry.isSymbolicLink()) continue;
      if (entry.isSymbolicLink() || (!entry.isDirectory() && !entry.isFile())) alteredInputs.push(rel);
      else if (entry.isDirectory()) {
        observedDirectories.add(rel);
        if (!directoryNames.has(rel)) alteredInputs.push(rel);
        await checkInventory(file);
      }
      else if (!capturedNames.has(rel)) alteredInputs.push(rel);
    }
  }
  await checkInventory(snapshot);
  for (const name of capturedDirectories) if (!observedDirectories.has(name)) alteredInputs.push(name);
  for (const input of inputs) {
    try { if (digest(await readFile(join(snapshot, input.path))) !== input.sha256) alteredInputs.push(input.path); }
    catch { alteredInputs.push(input.path); }
  }
  const report = { schema: 'alife-frozen-execution/v1', id, entrypoint, snapshot, registration,
    generatedAt: new Date().toISOString(), execution, sourceImmutableDuringRun: alteredInputs.length === 0, alteredInputs: [...new Set(alteredInputs)].sort(),
    outcome: alteredInputs.length ? 'invalidated-snapshot-change' : execution.exitCode === 0 && !execution.error && !execution.timedOut ? 'completed' : 'execution-error',
    stdout, stderr, outputTruncated, qualification: false };
  await storeEvidence(directory, 'frozen-execution', report);
  await storeEvidence(join(root, 'artifacts'), 'frozen-execution', report);
  return report;
}
