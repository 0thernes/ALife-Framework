import { access, readdir, readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { scanCreatureSource } from './source-policy.ts';

const repoRoot = resolve(import.meta.dirname, '..');
const organDirectories = [
  'src/biology',
  'src/connectome',
  'src/softbody',
  'src/sensorium',
  'src/substrates',
  'src/neural',
  'src/memory',
  'src/executive',
  'src/wse',
  'src/selfhood',
  'src/ontogeny',
  'src/ecology',
  'src/entity',
];
const coreDeterministicFiles = [
  'src/core/math.ts',
  'src/core/philox.ts',
  'src/core/quantum.ts',
  'src/core/quantum-operations.ts',
  'src/core/scheduler.ts',
  'src/core/seeds.ts',
];

async function exists(path: string): Promise<boolean> {
  try { await access(path); return true; } catch { return false; }
}

const targets: string[] = [...coreDeterministicFiles];
for (const dir of organDirectories) {
  const fullDir = join(repoRoot, dir);
  if (await exists(fullDir)) {
    const names = (await readdir(fullDir)).filter(name => name.endsWith('.ts')).sort();
    for (const name of names) targets.push(`${dir}/${name}`);
  }
}

const findings = (
  await Promise.all(
    targets.map(async relPath => scanCreatureSource(await readFile(join(repoRoot, relPath), 'utf8'), relPath)),
  )
).flat();

console.log(JSON.stringify({
  scope: targets,
  findings,
  interpretation: 'AST lint enforcing IEEE-754 exact Math, zero **, oracle/seed isolation, and module boundaries across all creature organs.',
}, null, 2));
if (findings.length) process.exitCode = 1;
