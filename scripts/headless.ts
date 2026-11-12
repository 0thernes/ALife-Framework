import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, join, relative } from 'node:path';
import { createHash } from 'node:crypto';
import { platform, arch, cpus } from 'node:os';
import { Simulation } from '../src/simulation.ts';
import { qualification } from '../src/spec/status.ts';
import { encodeXorDiff } from '../src/core/snapshot.ts';
import { storeEvidence } from './evidence-store.ts';

const root = resolve(import.meta.dirname, '..');
const output = resolve(root, 'artifacts');
const ticks = Number(process.argv[2] ?? 120000);
if (!Number.isInteger(ticks) || ticks < 2 || ticks > 10_000_000) throw new Error('Ticks must be an integer in [2, 10000000].');
const hash = (bytes: Uint8Array | string) => createHash('sha256').update(bytes).digest('hex');
async function sourceFiles(directory: string): Promise<string[]> {
  const files: string[] = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...await sourceFiles(path));
    else files.push(path);
  }
  return files.sort();
}
const directories = ['src', 'scripts', 'tests', 'browser-tests'];
const files = [
  ...(await Promise.all(directories.map(name => sourceFiles(join(root, name))))).flat(),
  ...['package.json', 'package-lock.json', 'tsconfig.json', 'vite.config.ts', 'playwright.config.ts', 'index.html'].map(name => join(root, name)),
].sort();
const inputs = await Promise.all(files.map(async file => ({ path: relative(root, file).replaceAll('\\', '/'), sha256: hash(await readFile(file)) })));
const sourceDigest = hash(JSON.stringify(inputs));
const sim = new Simulation();
const start = performance.now();
const midpoint = Math.floor(ticks / 2);
sim.advance(midpoint);
const checkpoint = sim.snapshot();
const resumed = Simulation.restore(checkpoint);
sim.advance(ticks - midpoint);
const wallMs = performance.now() - start;
resumed.advance(ticks - midpoint);
const baseline = sim.snapshot(), replay = resumed.snapshot();
const observed = new Simulation();
for (let completed = 0; completed < ticks;) {
  const count = Math.min(100, ticks - completed);
  observed.advance(count); observed.telemetry(); observed.snapshot(); completed += count;
}
const telemetry = sim.telemetry();
const replayEqual = hash(baseline) === hash(replay);
const observerEqual = hash(baseline) === hash(observed.snapshot());
const leak = new Simulation(); leak.arena.pools[2] -= 2e-11;
let leakRejected = false;
try { leak.ledger.assertValid(); } catch { leakRejected = true; }
const report = {
  schema: 'alife-foundation-receipt/v1', generatedAt: new Date().toISOString(), sourceDigest,
  environment: { node: process.version, platform: platform(), arch: arch(), cpu: cpus()[0]?.model },
  sourceFiles: inputs, specSource: JSON.parse(await readFile(join(root, 'spec/source-manifest.json'), 'utf8')).files.find((f: { name: string }) => f.name.endsWith('Master-Spec.json')),
  run: { seed: sim.seed, partition: 'practice', ticks, simulatedSeconds: telemetry.timeSeconds, gearCalls: telemetry.gearCalls, arenaBytes: telemetry.arenaBytes },
  result: { replayEqual, observerEqual, leakRejected, relativeEnergyDrift: telemetry.relativeDrift, alive: telemetry.alive, phase: telemetry.phase,
    snapshotSha256: hash(baseline), snapshotBytes: baseline.byteLength, midpointXorBytes: encodeXorDiff(checkpoint, baseline).byteLength,
    pools: Object.fromEntries(telemetry.poolNames.map((name, i) => [name, telemetry.pools[i]])) },
  measurement: { wallMs, ticksPerSecond: ticks / (wallMs / 1000), scope: 'Single local JS run including one midpoint serialization and restore; not the M005 paired speed comparison or zero-allocation evidence.' },
  qualification,
  limits: ['Practice-only prototype; no held-out seeds consumed.', 'Energy accounting is not a chemical mass-balance proof.', 'No cross-OS parity, WASM/GPU, embodied creature, biological effect-size qualification or whole-framework release claim.'],
};
await mkdir(output, { recursive: true });
await storeEvidence(output, 'foundation-run', report);
await writeFile(join(output, 'foundation-checkpoint.alifebin'), baseline);
console.log(JSON.stringify({ ...report, sourceFiles: `${inputs.length} hashed input files (see artifacts/foundation-run.json)` }, null, 2));
if (!replayEqual || !observerEqual || !leakRejected || telemetry.relativeDrift >= 1e-12) process.exitCode = 1;
