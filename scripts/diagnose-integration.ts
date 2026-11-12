/** Numerical diagnosis only. Never publishes a milestone acceptance flag. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { storeEvidence } from './evidence-store.ts';

const root = resolve(import.meta.dirname, '..');
const sourcePaths = [
  'src/core/arena.ts', 'src/core/wasm-memory.ts', 'src/core/philox.ts',
  'src/biology/ledger.ts', 'src/biology/metabolism.ts', 'src/biology/chemistry.ts',
];
const captured = await Promise.all(sourcePaths.map(async path => {
  const bytes = await readFile(join(root, path));
  return { path, bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
}));
const sourceDigest = createHash('sha256').update(JSON.stringify(captured.map(({ path, sha256 }) => ({ path, sha256 })))).digest('hex');
const sandbox = join(root, 'artifacts', 'history', 'integration-sources', sourceDigest);
for (const file of captured) {
  const destination = join(sandbox, file.path); await mkdir(dirname(destination), { recursive: true });
  try { await writeFile(destination, file.bytes, { flag: 'wx' }); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || !(await readFile(destination)).equals(file.bytes)) throw error; }
}
// These are the exact captured bytes, not live modules that could change during the experiment.
const { createArena } = await import(pathToFileURL(join(sandbox, 'src/core/arena.ts')).href) as typeof import('../src/core/arena.ts');
const { EnergyLedger, DEFAULT_POOLS, POOL_NAMES, POOL } = await import(pathToFileURL(join(sandbox, 'src/biology/ledger.ts')).href) as typeof import('../src/biology/ledger.ts');
const { Metabolism, BIO } = await import(pathToFileURL(join(sandbox, 'src/biology/metabolism.ts')).href) as typeof import('../src/biology/metabolism.ts');
const { CHEM } = await import(pathToFileURL(join(sandbox, 'src/biology/chemistry.ts')).href) as typeof import('../src/biology/chemistry.ts');
const { randomUint32, WORLD_EXOG } = await import(pathToFileURL(join(sandbox, 'src/core/philox.ts')).href) as typeof import('../src/core/philox.ts');

type Scenario = 'fed' | 'stress';
interface Point { seconds: number; values: Record<string, number> }
interface Run {
  seed: number; scenario: Scenario; dt: number; trajectory: Point[];
  wallMs: number; minTtc: number; urgentDuration: number;
  maxEnergyResidual: number; maxMassResidual: number;
  events: { seconds: number; kind: string; value: number }[];
}
interface Metric {
  name: string; referencePeak: number; maximumAbsolute: number; peakNormalized: number;
  worstAbsolute: { seconds: number; reference: number; candidate: number };
  maximumPointwiseRelative: number; worstRelative: { seconds: number; reference: number; candidate: number };
}
function run(seed: number, dt: number, scenario: Scenario): Run {
  const arena = createArena(), ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  ledger.initialize(DEFAULT_POOLS);
  const metabolism = new Metabolism(ledger, arena.bio); metabolism.initialize();
  const trajectory: Point[] = [], events: Run['events'] = [];
  const substeps = Math.round(1 / dt), invariantEvery = Math.round(0.05 / dt);
  let maxEnergyResidual = 0, maxMassResidual = 0, minTtc = 1e6, urgentDuration = 0;
  let exogenous = randomUint32(seed, WORLD_EXOG, 0, 0, 0, 1, 0) / 0x100000000;
  let alive = arena.bio[BIO.ALIVE], phase = arena.bio[BIO.PHASE], ready = arena.bio[CHEM.READY];
  function observe(seconds: number) {
    const values: Record<string, number> = {};
    POOL_NAMES.forEach((name, i) => { values[name] = ledger.value(i); });
    Object.entries(BIO).forEach(([name, i]) => { values[`bio.${name}`] = arena.bio[i]; });
    Object.entries(CHEM).forEach(([name, i]) => { values[`chem.${name}`] = arena.bio[i]; });
    trajectory.push({ seconds, values });
  }
  observe(0);
  const started = performance.now();
  for (let second = 0; second < (scenario === 'stress' ? 90 : 60); second++) {
    // A separate, declared sandbox challenge; not fitted to make an acceptance gate pass.
    const stress = scenario === 'stress' && second >= 10;
    for (let j = 0; j < substeps; j++) {
      if (stress && metabolism.alive) ledger.transfer(POOL.BLOOD, POOL.HEAT, 0.003 * dt);
      metabolism.step(dt, !stress && exogenous >= 0.12);
      const seconds = second + (j + 1) * dt;
      minTtc = Math.min(minTtc, arena.bio[BIO.TTC]);
      if (metabolism.alive && arena.bio[BIO.TTC] < 30) urgentDuration += dt;
      for (const [name, value, previous] of [
        ['alive', arena.bio[BIO.ALIVE], alive], ['phase', arena.bio[BIO.PHASE], phase], ['ready', arena.bio[CHEM.READY], ready],
      ] as const) if (value !== previous) events.push({ seconds, kind: name, value });
      alive = arena.bio[BIO.ALIVE]; phase = arena.bio[BIO.PHASE]; ready = arena.bio[CHEM.READY];
      if ((j + 1) % invariantEvery === 0) {
        ledger.assertValid(); metabolism.assertValid();
        maxEnergyResidual = Math.max(maxEnergyResidual, ledger.residual());
        maxMassResidual = Math.max(maxMassResidual, metabolism.chemistry.massResidual());
      }
    }
    observe(second + 1);
    exogenous = randomUint32(seed, WORLD_EXOG, 0, 0, (second + 1) * 2000, 1, 0) / 0x100000000;
  }
  return { seed, scenario, dt, trajectory, wallMs: performance.now() - started, minTtc, urgentDuration, maxEnergyResidual, maxMassResidual, events };
}
function compare(reference: Run, candidate: Run) {
  const metrics: Metric[] = Object.keys(reference.trajectory[0].values).map(name => ({ name, referencePeak: 0, maximumAbsolute: 0,
    peakNormalized: 0, worstAbsolute: { seconds: 0, reference: 0, candidate: 0 }, maximumPointwiseRelative: 0,
    worstRelative: { seconds: 0, reference: 0, candidate: 0 } }));
  let cappedTtcAbsolute = 0, urgencyGainAbsolute = 0, projectedSlopeEnergyError30s = 0;
  let activeTtcPoints = 0, activeFlagMismatches = 0;
  for (let i = 0; i < reference.trajectory.length; i++) {
    const expected = reference.trajectory[i], actual = candidate.trajectory[i];
    for (const metric of metrics) {
      const x = expected.values[metric.name], y = actual.values[metric.name];
      const absolute = Math.abs(x - y), relative = absolute / Math.max(Math.abs(x), 1e-12);
      metric.referencePeak = Math.max(metric.referencePeak, Math.abs(x));
      if (absolute > metric.maximumAbsolute) { metric.maximumAbsolute = absolute; metric.worstAbsolute = { seconds: expected.seconds, reference: x, candidate: y }; }
      if (relative > metric.maximumPointwiseRelative) { metric.maximumPointwiseRelative = relative; metric.worstRelative = { seconds: expected.seconds, reference: x, candidate: y }; }
    }
    const tx = expected.values['bio.TTC'], ty = actual.values['bio.TTC'];
    cappedTtcAbsolute = Math.max(cappedTtcAbsolute, Math.abs(Math.min(30, tx) - Math.min(30, ty)));
    urgencyGainAbsolute = Math.max(urgencyGainAbsolute, Math.abs(Math.max(0, 1 - tx / 30) - Math.max(0, 1 - ty / 30)));
    if (tx < 30 || ty < 30) activeTtcPoints++;
    if ((tx < 30) !== (ty < 30)) activeFlagMismatches++;
    projectedSlopeEnergyError30s = Math.max(projectedSlopeEnergyError30s, Math.abs(expected.values['bio.BLOOD_SLOPE'] - actual.values['bio.BLOOD_SLOPE']) * 30);
  }
  for (const metric of metrics) metric.peakNormalized = metric.maximumAbsolute / Math.max(metric.referencePeak, 1e-12);
  const chemical = metrics.filter(m => m.name.startsWith('chem.') && !['chem.MODEL_VERSION', 'chem.MASS_INITIAL', 'chem.MASS_IMPORTS', 'chem.MASS_EXPORTS', 'chem.READY'].includes(m.name));
  const pools = metrics.filter(m => m.name.startsWith('E_'));
  return {
    seed: candidate.seed, scenario: candidate.scenario, candidateDt: candidate.dt, referenceDt: reference.dt,
    maxPointwiseRelative: Math.max(...metrics.map(m => m.maximumPointwiseRelative)),
    maxChemicalPeakNormalized: Math.max(...chemical.map(m => m.peakNormalized)),
    maxPoolPeakNormalized: Math.max(...pools.map(m => m.peakNormalized)),
    cappedTtcAbsoluteSeconds: cappedTtcAbsolute, urgencyGainAbsolute, projectedSlopeEnergyError30s,
    activeTtcPoints, activeFlagMismatches,
    eventSequenceMatches: reference.events.map(e => `${e.kind}:${e.value}`).join(',') === candidate.events.map(e => `${e.kind}:${e.value}`).join(','),
    eventTimeMaxDifference: reference.events.length === candidate.events.length ? Math.max(0, ...reference.events.map((e, i) => Math.abs(e.seconds - candidate.events[i].seconds))) : null,
    metrics,
  };
}

// At 50ms the bounded wrapper selects 5x10ms; at 25ms it selects
// 3x8.333...ms. Include both actual microgrids instead of comparing two
// outer schedules that silently take the same internal steps.
const dts = [0.05, 0.025, 0.01, 0.025 / 3, 0.005, 0.0005];
const seeds = [442, 443, 444, 445, 446, 447, 448];
const runs: Run[] = [];
for (const scenario of ['fed', 'stress'] as const) {
  const selectedSeeds = scenario === 'fed' ? seeds : [442, 446];
  for (const seed of selectedSeeds) for (const dt of dts) runs.push(run(seed, dt, scenario));
  console.log(`Completed ${scenario} convergence trajectories.`);
}
runs.push(run(442, 0.00025, 'fed'), run(442, 0.00025, 'stress'));
const comparisons = runs.filter(r => r.dt !== 0.0005 && r.dt !== 0.00025).map(candidate => compare(runs.find(r => r.seed === candidate.seed && r.scenario === candidate.scenario && r.dt === 0.0005)!, candidate));
const referenceChecks = ['fed', 'stress'].map(scenario => compare(runs.find(r => r.seed === 442 && r.scenario === scenario && r.dt === 0.00025)!, runs.find(r => r.seed === 442 && r.scenario === scenario && r.dt === 0.0005)!));
const stepHalving = runs.filter(r => r.dt === 0.05).map(candidate => compare(runs.find(r => r.seed === candidate.seed && r.scenario === candidate.scenario && r.dt === 0.025)!, candidate));
const boundedStepHalving = runs.filter(r => r.dt === 0.01).map(candidate => compare(runs.find(r => r.seed === candidate.seed && r.scenario === candidate.scenario && r.dt === 0.025 / 3)!, candidate));
const summaries = (['fed', 'stress'] as const).flatMap(scenario => dts.filter(dt => dt !== 0.0005).map(dt => {
  const group = comparisons.filter(c => c.scenario === scenario && c.candidateDt === dt);
  return { scenario, dt, maxPointwiseRelative: Math.max(...group.map(c => c.maxPointwiseRelative)),
    maxChemicalPeakNormalized: Math.max(...group.map(c => c.maxChemicalPeakNormalized)),
    maxPoolPeakNormalized: Math.max(...group.map(c => c.maxPoolPeakNormalized)),
    cappedTtcAbsoluteSeconds: Math.max(...group.map(c => c.cappedTtcAbsoluteSeconds)),
    urgencyGainAbsolute: Math.max(...group.map(c => c.urgencyGainAbsolute)),
    projectedSlopeEnergyError30s: Math.max(...group.map(c => c.projectedSlopeEnergyError30s)),
    eventTimeMaxDifference: Math.max(...group.map(c => c.eventTimeMaxDifference ?? Infinity)),
  };
}));
const scriptHash = createHash('sha256').update(await readFile(import.meta.filename)).digest('hex');
const report = {
  schema: 'alife-integration-diagnosis/v1', generatedAt: new Date().toISOString(),
  qualification: 'Numerical diagnosis only; original failed M005 receipt remains failed. No acceptance flag is calculated.',
  sourceDigest, sandbox, sources: captured.map(({ path, sha256 }) => ({ path, sha256 })), scriptHash,
  protocol: { fedDurationSeconds: 60, stressDurationSeconds: 90, seeds, stressSeeds: [442, 446], intervals: dts, referenceCheckInterval: 0.00025,
    stress: 'At 10s remove nutrient contact and impose a conservative blood-to-heat load of 0.003 kJ/s before each physiology microstep; synthetic intervention solely to expose TTC and viability sensitivity.',
    sampledEverySeconds: 1, inputHoldSeconds: 1, inputRngAddress: 'WORLD_EXOG tick=2000*timeSeconds',
    norms: 'Raw pointwise relative retained; absolute and peak-normalized diagnostics are additional, not replacement acceptance thresholds. TTC cap30s follows the implemented urgency horizon.',
    timing: 'Diagnostic harness allocates event tuples during integration. wallMs is not a scheduler performance acceptance measurement.' },
  summaries, referenceChecks, stepHalving, boundedStepHalving, comparisons, runs,
};
await storeEvidence(join(root, 'artifacts'), 'integration-diagnosis', report);
console.log(JSON.stringify({ sourceDigest, summaries, referenceChecks: referenceChecks.map(c => ({ scenario: c.scenario, maxChemicalPeakNormalized: c.maxChemicalPeakNormalized, maxPoolPeakNormalized: c.maxPoolPeakNormalized, cappedTtcAbsoluteSeconds: c.cappedTtcAbsoluteSeconds, eventTimeMaxDifference: c.eventTimeMaxDifference })) }, null, 2));
