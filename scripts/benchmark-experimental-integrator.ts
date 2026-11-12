/** Timing-only follow-up for the captured midpoint candidate; no production changes. */
import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { cpus } from 'node:os';
import { storeEvidence } from './evidence-store.ts';

const root = resolve(import.meta.dirname, '..');
const experiment = JSON.parse(await readFile(join(root, 'artifacts/integration-experiment.json'), 'utf8')) as { sourceDigest: string; sources: { path: string; sha256: string }[] };
if (!/^[0-9a-f]{64}$/.test(experiment.sourceDigest)) throw new Error('Invalid captured experiment digest');
const sandbox = join(root, 'artifacts/history/integration-experiments', experiment.sourceDigest);
for (const source of experiment.sources) {
  if (source.path.includes('..') || !/^(src|scripts)\/[a-zA-Z0-9/_-]+\.ts$/.test(source.path)) throw new Error('Invalid captured source path');
  if (createHash('sha256').update(await readFile(join(sandbox, source.path))).digest('hex') !== source.sha256) throw new Error('Captured experiment bytes changed');
}
const { createArena } = await import(pathToFileURL(join(sandbox, 'src/core/arena.ts')).href) as typeof import('../src/core/arena.ts');
const { EnergyLedger, DEFAULT_POOLS } = await import(pathToFileURL(join(sandbox, 'src/biology/ledger.ts')).href) as typeof import('../src/biology/ledger.ts');
const { Metabolism } = await import(pathToFileURL(join(sandbox, 'src/biology/metabolism.ts')).href) as typeof import('../src/biology/metabolism.ts');
const { randomUint32, WORLD_EXOG } = await import(pathToFileURL(join(sandbox, 'src/core/philox.ts')).href) as typeof import('../src/core/philox.ts');
const { MidpointChemistry } = await import(pathToFileURL(join(sandbox, 'scripts/experiments/midpoint-chemistry.ts')).href) as typeof import('./experiments/midpoint-chemistry.ts');
const protocol = { id: 'experimental-midpoint-timing/v1', sourceDigest: experiment.sourceDigest, seeds: [442, 443, 444, 445, 446], ticks: 120000,
  singleSeconds: 0.0005, coarseOuterSeconds: 0.05, coarseMicrostepSeconds: 0.01,
  timing: 'Identical captured midpoint chemistry in both arms. Same five common gear-counter operations, one-second finite-state observation, 50ms invariant checks. No microstep logging or stress injection. Alternate fine/coarse execution order by seed.',
  qualification: 'Timing for an isolated experimental candidate only; no claim that accuracy or all M005 requirements pass.' };
await storeEvidence(join(root, 'artifacts'), 'experimental-midpoint-timing-protocol', protocol);

function run(seed: number, divisor: 1 | 100) {
  const arena = createArena(), ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  ledger.initialize(DEFAULT_POOLS);
  const metabolism = new Metabolism(ledger, arena.bio);
  Object.defineProperty(metabolism, 'chemistry', { value: new MidpointChemistry(ledger, arena.bio) });
  metabolism.initialize();
  let contact = randomUint32(seed, WORLD_EXOG, 0, 0, 0, 1, 0) / 0x100000000 >= 0.12;
  let checksum = 0;
  const started = performance.now();
  for (let tick = 1; tick <= protocol.ticks; tick++) {
    ++arena.world[2];
    if (tick % 10 === 0) ++arena.world[3];
    if (tick % 100 === 0) ++arena.world[4];
    if (tick % divisor === 0) {
      const count = divisor === 1 ? 1 : 5, dt = divisor * 0.0005 / count;
      for (let j = 0; j < count; j++) metabolism.step(dt, contact);
    }
    if (tick % 100 === 0) ledger.assertValid();
    if (tick % 2000 === 0) {
      ++arena.world[5];
      contact = randomUint32(seed, WORLD_EXOG, 0, 0, tick, 1, 0) / 0x100000000 >= 0.12;
      for (let i = 0; i < 64; i++) checksum += arena.bio[i];
    }
    if (tick % 120000 === 0) ++arena.world[6];
  }
  const wallMs = performance.now() - started;
  metabolism.assertValid(); ledger.assertValid();
  return { seed, divisor, wallMs, checksum, maxFinalEnergyResidual: ledger.residual(), massResidual: metabolism.chemistry.massResidual(), alive: metabolism.alive };
}
run(441, 1); run(441, 100);
const trials = protocol.seeds.map((seed, index) => {
  const first = run(seed, index % 2 ? 100 : 1), second = run(seed, index % 2 ? 1 : 100);
  const single = first.divisor === 1 ? first : second, coarse = first.divisor === 100 ? first : second;
  if (!(single.wallMs > 0 && coarse.wallMs > 0)) throw new Error('Nonpositive timing');
  return { seed, single, coarse, ratio: single.wallMs / coarse.wallMs };
});
const ordered = trials.map(trial => trial.ratio).sort((a, b) => a - b);
const report = { protocol, sourceDigest: experiment.sourceDigest, scriptHash: createHash('sha256').update(await readFile(import.meta.filename)).digest('hex'),
  generatedAt: new Date().toISOString(), environment: { node: process.version, cpu: cpus()[0]?.model }, trials,
  medianSpeedRatio: ordered[Math.floor(ordered.length / 2)], milestoneQualified: false };
await storeEvidence(join(root, 'artifacts'), 'experimental-midpoint-timing', report);
console.log(JSON.stringify({ sourceDigest: experiment.sourceDigest, medianSpeedRatio: report.medianSpeedRatio, ratios: ordered }, null, 2));
