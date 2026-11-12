/** Fixed captured-candidate validation. No production imports or qualification. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cpus } from 'node:os';
import { storeEvidence } from './evidence-store.ts';
import type { ConvergenceTrace, StateTransition } from '../src/assays/convergence.ts';

const root = resolve(import.meta.dirname, '..');
const hash = (value: Uint8Array | string) => createHash('sha256').update(value).digest('hex');
const originalReceipt = await readFile(join(root, 'artifacts/integration-extent-audited.json'));
const candidate = JSON.parse(originalReceipt.toString()) as { sourceDigest: string; sandbox: string; sources: { path: string; sha256: string }[] };
const sandbox = join(root, 'artifacts/history/integration-experiments', candidate.sourceDigest);
for (const source of candidate.sources) if (hash(await readFile(join(sandbox, source.path))) !== source.sha256) throw new Error('Captured candidate changed');
const driverBytes = await readFile(import.meta.filename), scriptHash = hash(driverBytes);
const driverDirectory = join(root, 'artifacts/history/integration-drivers');
await mkdir(driverDirectory, { recursive: true });
const driverPath = join(driverDirectory, `${scriptHash}.ts`);
try { await writeFile(driverPath, driverBytes, { flag: 'wx' }); }
catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || !(await readFile(driverPath)).equals(driverBytes)) throw error; }
const modelContractBytes = await readFile(join(root, 'docs/CONTINUOUS-FLUX-EXPERIMENT.md'));
const { createArena } = await import(pathToFileURL(join(sandbox, 'src/core/arena.ts')).href) as typeof import('../src/core/arena.ts');
const { EnergyLedger, DEFAULT_POOLS, POOL_NAMES, POOL } = await import(pathToFileURL(join(sandbox, 'src/biology/ledger.ts')).href) as typeof import('../src/biology/ledger.ts');
const { BIO } = await import(pathToFileURL(join(sandbox, 'src/biology/metabolism.ts')).href) as typeof import('../src/biology/metabolism.ts');
const { CHEM } = await import(pathToFileURL(join(sandbox, 'src/biology/chemistry.ts')).href) as typeof import('../src/biology/chemistry.ts');
const { randomUint32, WORLD_EXOG } = await import(pathToFileURL(join(sandbox, 'src/core/philox.ts')).href) as typeof import('../src/core/philox.ts');
const { ExtentAuditedFluxMetabolism } = await import(pathToFileURL(join(sandbox, 'scripts/experiments/extent-audited-flux.ts')).href) as typeof import('./experiments/extent-audited-flux.ts');
const { evaluateConvergence } = await import(pathToFileURL(join(sandbox, 'src/assays/convergence.ts')).href) as typeof import('../src/assays/convergence.ts');
const { foundationNumericalContract } = await import(pathToFileURL(join(sandbox, 'src/assays/integration-contract.ts')).href) as typeof import('../src/assays/integration-contract.ts');
const rateNames = ['bio.INTAKE_RATE', 'bio.UPTAKE_RATE', 'bio.BASAL_RATE', 'bio.PROTEOLYSIS_RATE', 'chem.TRANSPORT_RATE', 'chem.AUTOCATALYSIS_RATE', 'chem.LIPID_RATE', 'chem.POLYMER_RATE'];
type Scenario = 'fed' | 'fast' | 'load' | 'stress' | 'long-starvation' | 'depleted' | 'availability' | 'ketogenesis-lesion';
interface Fixture { name: Scenario; seconds: number; seeds: number[] }
const fixtures: Fixture[] = [
  { name: 'fed', seconds: 60, seeds: [442, 446] }, { name: 'fast', seconds: 600, seeds: [442, 446] },
  { name: 'load', seconds: 300, seeds: [442, 446] }, { name: 'stress', seconds: 90, seeds: [442, 446] },
  { name: 'long-starvation', seconds: 1500, seeds: [442] }, { name: 'depleted', seconds: 120, seeds: [442] },
  { name: 'availability', seconds: 300, seeds: [442] }, { name: 'ketogenesis-lesion', seconds: 600, seeds: [442] },
];
const timing = process.argv.includes('--timing');
const protocol = {
  id: timing ? 'fixed-continuous-candidate-timing/v1' : 'fixed-continuous-candidate-validation/v1',
  sourceDigest: candidate.sourceDigest, sourceReceiptHash: hash(originalReceipt), scriptHash, driverPath,
  modelContractHash: hash(modelContractBytes), modelContract: modelContractBytes.toString(),
  fixtures: timing ? fixtures.filter(f => f.name === 'fed' || f.name === 'stress').map(f => ({ ...f, seeds: [442, 443, 444, 445, 446] })) : fixtures,
  dts: timing ? [0.01, 0.0005] : [0.01, 0.005, 0.0005], contract: foundationNumericalContract(),
  forcing: {
    fed: 'Seed-addressed contact, one-second held input; finite patch.',
    fast: 'No food from physical time zero.',
    load: 'Seed-addressed food; basal multiplier 1.25 from120s.',
    stress: 'Seed-addressed food until10s; then nofood and continuous blood load0.003kJ/s.',
    'long-starvation': 'Nofood fromzero,1500s horizon; independent expectation of irreversible death.',
    depleted: 'Initial blood0, ATP0, stores0, gut0; original tissue/chemistry and nofood. Persistent blood load0.003kJ/s.',
    availability: 'Food allowed only first7s of each20s block and addressed contact; basal multiplier2 on[100,180), blood load0.001 on[200,240).',
    'ketogenesis-lesion': 'Ketogenesis lesion frominitialization; nofood fromzero.',
  },
  observation: 'Raw final internal-interval rates retained; additional accepted booked quantities over identical physical one-second windows. Death truncates living time. Full event sequence, no survivor filtering.',
  timing: 'Same base500us scheduler counter work, held input,50ms invariant checks and1s observation; fine1x500us vs coarse5x10ms per50ms. No microstep trace or flux accumulation in timed section. Warmup both schedules; alternate order by seed.',
  qualification: false,
};
await storeEvidence(join(root, 'artifacts'), timing ? 'flux-candidate-timing-protocol' : 'flux-candidate-validation-protocol', protocol);

function run(fixture: Fixture, seed: number, dt: number, timed: boolean) {
  const arena = createArena(), ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  const pools = [...DEFAULT_POOLS];
  if (fixture.name === 'depleted') for (const pool of [POOL.GUT, POOL.BLOOD, POOL.STORES, POOL.ATP]) pools[pool] = 0;
  ledger.initialize(pools);
  const model = new ExtentAuditedFluxMetabolism(ledger, arena.bio); model.initialize();
  if (fixture.name === 'ketogenesis-lesion') model.setLesion('ketogenesis', true);
  model.assertValid(); ledger.assertValid();
  const points: ConvergenceTrace['points'][number][] = [], windowPoints: ConvergenceTrace['points'][number][] = [];
  const transitions: StateTransition[] = [], sums = new Float64Array(8), previousBlood: number[] = [];
  let maxEnergyResidual = 0, maxMassResidual = 0, maxAttempts = 0, maxSubsteps = 1, exhausted = 0;
  let alive = arena.bio[BIO.ALIVE], phase = arena.bio[BIO.PHASE], ready = arena.bio[CHEM.READY];
  let checksum = 0, deathTime: number | null = null;
  const observe = (second: number) => {
    const observables: Record<string, number> = {};
    POOL_NAMES.forEach((name, i) => { observables[name] = ledger.value(i); });
    Object.entries(BIO).forEach(([name, i]) => { observables[`bio.${name}`] = arena.bio[i]; });
    Object.entries(CHEM).forEach(([name, i]) => { observables[`chem.${name}`] = arena.bio[i]; });
    for (const value of Object.values(observables)) { if (!Number.isFinite(value)) throw new Error('Nonfinite observation'); checksum += value; }
    if (timed) return;
    points.push({ tick: second * 2000, observables });
    const physical = { ...observables }; rateNames.forEach((name, i) => { physical[name] = sums[i]; });
    windowPoints.push({ tick: second * 2000, observables: physical }); previousBlood.push(model.lastPreStepBlood);
  };
  const forcing = (second: number) => {
    const contact = randomUint32(seed, WORLD_EXOG, 0, 0, second * 2000, 1, 0) / 0x100000000 >= 0.12;
    let food = contact, drain = 0;
    if (['fast', 'long-starvation', 'depleted', 'ketogenesis-lesion'].includes(fixture.name)) food = false;
    if (fixture.name === 'stress' && second >= 10) { food = false; drain = 0.003; }
    if (fixture.name === 'depleted') drain = 0.003;
    if (fixture.name === 'load') arena.bio[BIO.BASAL_MULTIPLIER] = second >= 120 ? 1.25 : 1;
    if (fixture.name === 'availability') {
      food &&= second % 20 < 7; arena.bio[BIO.BASAL_MULTIPLIER] = second >= 100 && second < 180 ? 2 : 1;
      drain = second >= 200 && second < 240 ? 0.001 : 0;
    }
    return { food, drain };
  };
  const check = () => {
    ledger.assertValid(); model.assertValid();
    maxEnergyResidual = Math.max(maxEnergyResidual, ledger.residual());
    maxMassResidual = Math.max(maxMassResidual, model.chemistry.massResidual());
  };
  observe(0);
  const started = performance.now();
  for (let second = 0; second < fixture.seconds; second++) {
    sums.fill(0); const input = forcing(second);
    if (timed) {
      for (let tick = 1; tick <= 2000; tick++) {
        ++arena.world[2]; if (tick % 10 === 0) ++arena.world[3]; if (tick % 100 === 0) ++arena.world[4];
        const divisor = dt === 0.0005 ? 1 : 100;
        if (tick % divisor === 0) for (let j = 0; j < (divisor === 1 ? 1 : 5); j++) model.stepWithFlux(dt, input.food, input.drain);
        if (tick % 100 === 0) check();
      }
      ++arena.world[5]; if ((second + 1) % 60 === 0) ++arena.world[6];
    } else {
      const count = Math.round(1 / dt);
      for (let i = 0; i < count && model.alive; i++) {
        const living = model.stepWithFlux(dt, input.food, input.drain);
        sums.forEach((_, j) => { sums[j] += model.lastAcceptedFluxes[j]; });
        maxAttempts = Math.max(maxAttempts, model.lastMapAttempts); maxSubsteps = Math.max(maxSubsteps, model.lastAdaptiveSubsteps);
        if (model.lastExhaustedRefinement) exhausted++;
        const timeSeconds = second + i * dt + (alive !== arena.bio[BIO.ALIVE] ? living : dt);
        if (alive !== arena.bio[BIO.ALIVE]) { transitions.push({ key: 'bio.ALIVE', timeSeconds, value: arena.bio[BIO.ALIVE] }); deathTime = timeSeconds; }
        if (phase !== arena.bio[BIO.PHASE]) transitions.push({ key: 'bio.PHASE', timeSeconds, value: arena.bio[BIO.PHASE] });
        if (ready !== arena.bio[CHEM.READY]) transitions.push({ key: 'chem.READY', timeSeconds, value: arena.bio[CHEM.READY] });
        alive = arena.bio[BIO.ALIVE]; phase = arena.bio[BIO.PHASE]; ready = arena.bio[CHEM.READY];
        if ((i + 1) % Math.round(0.05 / dt) === 0) check();
      }
      check();
    }
    observe(second + 1);
  }
  const wallMs = performance.now() - started; check();
  return { fixture: fixture.name, seconds: fixture.seconds, seed, dt, wallMs, checksum, alive: model.alive, deathTime,
    livingSeconds: arena.bio[BIO.ELAPSED], hypoglycemicSeconds: arena.bio[BIO.HYPOGLYCEMIA_TIME], maxEnergyResidual, maxMassResidual,
    maxAttempts, maxSubsteps, exhausted, rawPreStepBlood: previousBlood, trace: { points, transitions }, windowedTrace: { points: windowPoints, transitions } };
}

const runs: ReturnType<typeof run>[] = [];
const failures: { fixture: string; seed: number; dt: number; message: string }[] = [];
const trials: { fixture: string; seed: number; coarseMs: number; fineMs: number; ratio: number }[] = [];
for (const fixture of protocol.fixtures) {
  if (timing) { run({ ...fixture, seconds: 5 }, 441, 0.01, true); run({ ...fixture, seconds: 5 }, 441, 0.0005, true); }
  for (const [index, seed] of fixture.seeds.entries()) {
    const dts = timing && index % 2 ? [...protocol.dts].reverse() : protocol.dts;
    const paired: ReturnType<typeof run>[] = [];
    for (const dt of dts) {
      try { const result = run(fixture, seed, dt, timing); runs.push(result); paired.push(result); }
      catch (error) { failures.push({ fixture: fixture.name, seed, dt, message: error instanceof Error ? error.message : String(error) }); }
    }
    if (timing && paired.length === 2) {
      const coarse = paired.find(r => r.dt === 0.01)!, fine = paired.find(r => r.dt === 0.0005)!;
      trials.push({ fixture: fixture.name, seed, coarseMs: coarse.wallMs, fineMs: fine.wallMs, ratio: fine.wallMs / coarse.wallMs });
    }
    console.log(JSON.stringify({ fixture: fixture.name, seed, completed: paired.map(r => ({ dt: r.dt, alive: r.alive, death: r.deathTime })), failures: failures.filter(f => f.fixture === fixture.name && f.seed === seed) }));
  }
}
const comparisons = timing ? [] : runs.filter(r => r.dt > 0.0005).flatMap(coarse => {
  const fine = runs.find(r => r.fixture === coarse.fixture && r.seed === coarse.seed && r.dt === 0.0005);
  return fine ? [{ fixture: coarse.fixture, seed: coarse.seed, dt: coarse.dt,
    raw: evaluateConvergence(fine.trace, coarse.trace, protocol.contract), windowed: evaluateConvergence(fine.windowedTrace, coarse.windowedTrace, protocol.contract) }] : [];
});
const summary = { failedRuns: failures.length, expectedRuns: protocol.fixtures.reduce((sum, f) => sum + f.seeds.length * protocol.dts.length, 0), completedRuns: runs.length,
  failedComparisons: comparisons.filter(c => !c.windowed.withinRegisteredNumericalBudget).map(c => ({ fixture: c.fixture, seed: c.seed, dt: c.dt, failed: c.windowed.comparisons.filter(x => !x.withinBudget).map(x => ({ name: x.name, ratio: x.maximumBudgetRatio })) })),
  timings: [...new Set(trials.map(t => t.fixture))].map(fixture => { const ratios = trials.filter(t => t.fixture === fixture).map(t => t.ratio).sort((a, b) => a - b); return { fixture, ratios, median: ratios[Math.floor(ratios.length / 2)] }; }),
  independentDeathChecks: runs.filter(r => ['stress', 'long-starvation', 'depleted'].includes(r.fixture)).map(r => ({ fixture: r.fixture, seed: r.seed, dt: r.dt, passed: !r.alive && (timing || r.trace.transitions.filter(e => e.key === 'bio.ALIVE' && e.value === 0).length === 1) })),
};
await storeEvidence(join(root, 'artifacts'), timing ? 'flux-candidate-timing' : 'flux-candidate-validation', {
  schema: 'alife-fixed-flux-candidate/v1', generatedAt: new Date().toISOString(), protocol, summary, failures, comparisons, runs, trials,
  environment: { node: process.version, cpu: cpus()[0]?.model }, qualification: false,
});
console.log(JSON.stringify(summary, null, 2));
if (failures.length) process.exitCode = 1;
