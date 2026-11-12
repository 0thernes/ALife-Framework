/** Exploratory, immutable-source solver comparison. Never changes production. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { storeEvidence } from './evidence-store.ts';

const root = resolve(import.meta.dirname, '..');
const scriptBytes = await readFile(import.meta.filename);
const scriptHash = createHash('sha256').update(scriptBytes).digest('hex');
const driverDirectory = join(root, 'artifacts/history/integration-drivers');
await mkdir(driverDirectory, { recursive: true });
const driverPath = join(driverDirectory, `${scriptHash}.ts`);
try { await writeFile(driverPath, scriptBytes, { flag: 'wx' }); }
catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || !(await readFile(driverPath)).equals(scriptBytes)) throw error; }
const windowStudy = process.argv.includes('--windowed');
const extentAuditedStudy = process.argv.includes('--extent-audited');
const fundedAtpStudy = process.argv.includes('--funded-atp') || extentAuditedStudy;
const adaptiveStudy = process.argv.includes('--adaptive-flux') || fundedAtpStudy;
const extrapolatedStudy = process.argv.includes('--extrapolated-flux') || adaptiveStudy;
const continuousStudy = process.argv.includes('--continuous-flux') || extrapolatedStudy;
const paths = ['src/core/arena.ts', 'src/core/wasm-memory.ts', 'src/core/philox.ts', 'src/core/math.ts', 'src/biology/ledger.ts',
  'src/biology/metabolism.ts', 'src/biology/chemistry.ts', 'src/assays/convergence.ts', 'src/assays/integration-contract.ts',
  'scripts/experiments/midpoint-chemistry.ts', 'scripts/experiments/continuous-donor.ts', 'scripts/experiments/flux-metabolism.ts', 'scripts/experiments/extrapolated-flux.ts', 'scripts/experiments/adaptive-flux.ts', 'scripts/experiments/funded-atp-flux.ts', 'scripts/experiments/extent-audited-flux.ts'];
const sources = await Promise.all(paths.map(async path => {
  const bytes = await readFile(join(root, path));
  return { path, bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
}));
const sourceDigest = createHash('sha256').update(JSON.stringify(sources.map(({ path, sha256 }) => ({ path, sha256 })))).digest('hex');
const sandbox = join(root, 'artifacts/history/integration-experiments', sourceDigest);
for (const source of sources) {
  const path = join(sandbox, source.path); await mkdir(dirname(path), { recursive: true });
  try { await writeFile(path, source.bytes, { flag: 'wx' }); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || !(await readFile(path)).equals(source.bytes)) throw error; }
}
const { createArena } = await import(pathToFileURL(join(sandbox, 'src/core/arena.ts')).href) as typeof import('../src/core/arena.ts');
const { EnergyLedger, DEFAULT_POOLS, POOL_NAMES, POOL } = await import(pathToFileURL(join(sandbox, 'src/biology/ledger.ts')).href) as typeof import('../src/biology/ledger.ts');
const { Metabolism, BIO } = await import(pathToFileURL(join(sandbox, 'src/biology/metabolism.ts')).href) as typeof import('../src/biology/metabolism.ts');
const { CHEM } = await import(pathToFileURL(join(sandbox, 'src/biology/chemistry.ts')).href) as typeof import('../src/biology/chemistry.ts');
const { randomUint32, WORLD_EXOG } = await import(pathToFileURL(join(sandbox, 'src/core/philox.ts')).href) as typeof import('../src/core/philox.ts');
const { MidpointChemistry } = await import(pathToFileURL(join(sandbox, 'scripts/experiments/midpoint-chemistry.ts')).href) as typeof import('./experiments/midpoint-chemistry.ts');
const { ContinuousFluxMetabolism } = await import(pathToFileURL(join(sandbox, 'scripts/experiments/flux-metabolism.ts')).href) as typeof import('./experiments/flux-metabolism.ts');
const { ExtrapolatedFluxMetabolism } = await import(pathToFileURL(join(sandbox, 'scripts/experiments/extrapolated-flux.ts')).href) as typeof import('./experiments/extrapolated-flux.ts');
const { AdaptiveFluxMetabolism } = await import(pathToFileURL(join(sandbox, 'scripts/experiments/adaptive-flux.ts')).href) as typeof import('./experiments/adaptive-flux.ts');
const { FundedAtpFluxMetabolism } = await import(pathToFileURL(join(sandbox, 'scripts/experiments/funded-atp-flux.ts')).href) as typeof import('./experiments/funded-atp-flux.ts');
const { ExtentAuditedFluxMetabolism } = await import(pathToFileURL(join(sandbox, 'scripts/experiments/extent-audited-flux.ts')).href) as typeof import('./experiments/extent-audited-flux.ts');
const { evaluateConvergence } = await import(pathToFileURL(join(sandbox, 'src/assays/convergence.ts')).href) as typeof import('../src/assays/convergence.ts');
const { foundationNumericalContract } = await import(pathToFileURL(join(sandbox, 'src/assays/integration-contract.ts')).href) as typeof import('../src/assays/integration-contract.ts');
import type { ConvergenceTrace, StateTransition } from '../src/assays/convergence.ts';

type Solver = 'original' | 'midpoint' | 'continuous-flux' | 'extrapolated-flux' | 'adaptive-flux' | 'funded-atp' | 'extent-audited';
type DrainOrder = 'none' | 'pre' | 'post' | 'symmetric' | 'continuous';
const protocol = { purpose: 'Exploratory solver diagnosis, no qualification', sourceDigest,
  seeds: windowStudy ? [442] : [442, 446], dts: windowStudy || continuousStudy ? [0.01, 0.005, 0.0005] : [0.05, 0.01, 0.005, 0.0005], fineCheckDt: 0.00025,
  contract: foundationNumericalContract(), fedSeconds: 60, stressSeconds: 90,
  extentAdmissibility: extentAuditedStudy ? 'Require every irreversible reaction extent and directed ledger transfer nonnegative under common extrapolation limiter. Reconstruct extrapolated species and pools from accepted extents. Positive complete fine map is fallback; death conversion separately accounted.' : 'Endpoint and aggregate constraints only; no claim of individual irreversible accepted extent positivity.',
  rateObservation: 'Keep last-microstep average in raw traces. Additionally measure each booked flux over the same one-second interval in every solver, capturing rates before death cleanup. This is an explicitly different physical observation, not a silently changed tolerance.',
  historyObservation: extrapolatedStudy ? 'The analytical derivative filter no longer uses LAST_BLOOD; it caches current end-of-step blood in this model. Differently timed pre-step samples remain separately recorded as rawPreStepBlood.' : 'LAST_BLOOD retains the raw previous-step sample.',
  atpClosure: fundedAtpStudy ? 'Chemical demand is booked before simultaneous ATP refill/basal expenditure; digestion allostery and the instantaneous CCK drive sample the physical start state. Declared closure, not independently validated biological priority.' : 'Earlier sequential ATP/chemistry closure.',
  stress: continuousStudy ? 'Declared continuous donor closure: remove food at10s and request0.003kJ/s blood-to-heat load. Before depletion all demands act; after exact depletion prioritize ATP, storage, drain. Candidate and fine comparator use this same new definition; this does not pass the older pre-drain protocol.' : 'Remove food at10s and donor-limit a0.003kJ/s blood-to-heat load; compare pre/post/symmetric placement. Different boundary allocations may define different limits and are not automatically equivalent models.' };
await storeEvidence(join(root, 'artifacts'), 'integration-experiment-protocol', protocol);

function run(seed: number, dt: number, solver: Solver, drainOrder: DrainOrder) {
  const arena = createArena(), ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  ledger.initialize(DEFAULT_POOLS);
  const metabolism = solver === 'extent-audited' ? new ExtentAuditedFluxMetabolism(ledger, arena.bio) : solver === 'funded-atp' ? new FundedAtpFluxMetabolism(ledger, arena.bio) : solver === 'adaptive-flux' ? new AdaptiveFluxMetabolism(ledger, arena.bio) : solver === 'extrapolated-flux' ? new ExtrapolatedFluxMetabolism(ledger, arena.bio) : solver === 'continuous-flux' ? new ContinuousFluxMetabolism(ledger, arena.bio) : new Metabolism(ledger, arena.bio);
  if (solver === 'midpoint') Object.defineProperty(metabolism, 'chemistry', { value: new MidpointChemistry(ledger, arena.bio) });
  metabolism.initialize();
  const transitions: StateTransition[] = [], points: ConvergenceTrace['points'][number][] = [];
  const windowPoints: ConvergenceTrace['points'][number][] = [];
  const rawPreStepBlood: { tick: number; value: number }[] = [];
  let limiterSteps = 0, minimumLimiterTheta = 1, maximumEventIterations = 0;
  let refinedIntervals = 0, maximumAdaptiveSubsteps = 1, maximumMapAttempts = 0, exhaustedRefinements = 0;
  const rateNames = ['bio.INTAKE_RATE', 'bio.UPTAKE_RATE', 'bio.BASAL_RATE', 'bio.PROTEOLYSIS_RATE', 'chem.TRANSPORT_RATE', 'chem.AUTOCATALYSIS_RATE', 'chem.LIPID_RATE', 'chem.POLYMER_RATE'];
  const rateSlots = [BIO.INTAKE_RATE, BIO.UPTAKE_RATE, BIO.BASAL_RATE, BIO.PROTEOLYSIS_RATE, CHEM.TRANSPORT_RATE, CHEM.AUTOCATALYSIS_RATE, CHEM.LIPID_RATE, CHEM.POLYMER_RATE];
  const fluxSums = new Float64Array(rateSlots.length);
  const chemistryStep = metabolism.chemistry.step.bind(metabolism.chemistry);
  if (!(metabolism instanceof ContinuousFluxMetabolism)) metabolism.chemistry.step = (interval, precursor) => {
    chemistryStep(interval, precursor);
    // These are booked interval-average rates. Capture before Metabolism.die
    // zeros them, so the last living microstep's transfers are not lost.
    for (let i = 0; i < rateSlots.length; i++) fluxSums[i] += arena.bio[rateSlots[i]] * interval;
  };
  const seconds = drainOrder === 'none' ? protocol.fedSeconds : protocol.stressSeconds;
  const steps = Math.round(1 / dt);
  let maxEnergyResidual = 0, maxMassResidual = 0;
  let alive = arena.bio[BIO.ALIVE], phase = arena.bio[BIO.PHASE], ready = arena.bio[CHEM.READY];
  function observe(tick: number) {
    const observables: Record<string, number> = {};
    POOL_NAMES.forEach((name, index) => { observables[name] = ledger.value(index); });
    Object.entries(BIO).forEach(([name, index]) => { observables[`bio.${name}`] = arena.bio[index]; });
    Object.entries(CHEM).forEach(([name, index]) => { observables[`chem.${name}`] = arena.bio[index]; });
    points.push({ tick, observables });
    const windowObservables = { ...observables };
    for (let i = 0; i < rateNames.length; i++) windowObservables[rateNames[i]] = fluxSums[i]; // one-second average
    windowPoints.push({ tick, observables: windowObservables });
    rawPreStepBlood.push({ tick, value: tick > 0 && metabolism instanceof ExtrapolatedFluxMetabolism ? metabolism.lastPreStepBlood : arena.bio[BIO.LAST_BLOOD] });
  }
  observe(0);
  const started = performance.now();
  for (let second = 0; second < seconds; second++) {
    fluxSums.fill(0);
    const stress = drainOrder !== 'none' && second >= 10;
    const food = !stress && randomUint32(seed, WORLD_EXOG, 0, 0, second * 2000, 1, 0) / 0x100000000 >= 0.12;
    for (let j = 0; j < steps; j++) {
      if (stress && metabolism.alive && (drainOrder === 'pre' || drainOrder === 'symmetric')) ledger.transfer(POOL.BLOOD, POOL.HEAT, 0.003 * dt * (drainOrder === 'symmetric' ? 0.5 : 1));
      let livingSeconds = dt;
      if (metabolism instanceof ContinuousFluxMetabolism) {
        livingSeconds = metabolism.stepWithFlux(dt, food, stress ? 0.003 : 0);
        for (let i = 0; i < fluxSums.length; i++) fluxSums[i] += metabolism.lastAcceptedFluxes[i];
        maximumEventIterations = Math.max(maximumEventIterations, metabolism.lastEventIterations);
        if (livingSeconds > 0 && metabolism instanceof ExtrapolatedFluxMetabolism && metabolism.lastLimiterTheta < 1) { limiterSteps++; minimumLimiterTheta = Math.min(minimumLimiterTheta, metabolism.lastLimiterTheta); }
        if (livingSeconds > 0 && metabolism instanceof AdaptiveFluxMetabolism) {
          if (metabolism.lastAdaptiveSubsteps > 1) refinedIntervals++;
          maximumAdaptiveSubsteps = Math.max(maximumAdaptiveSubsteps, metabolism.lastAdaptiveSubsteps);
          maximumMapAttempts = Math.max(maximumMapAttempts, metabolism.lastMapAttempts);
          if (metabolism.lastExhaustedRefinement) exhaustedRefinements++;
        }
      } else metabolism.step(dt, food);
      if (stress && metabolism.alive && (drainOrder === 'post' || drainOrder === 'symmetric')) ledger.transfer(POOL.BLOOD, POOL.HEAT, 0.003 * dt * (drainOrder === 'symmetric' ? 0.5 : 1));
      const timeSeconds = second + j * dt + (alive !== arena.bio[BIO.ALIVE] ? livingSeconds : dt);
      if (alive !== arena.bio[BIO.ALIVE]) transitions.push({ key: 'bio.ALIVE', timeSeconds, value: arena.bio[BIO.ALIVE] });
      if (phase !== arena.bio[BIO.PHASE]) transitions.push({ key: 'bio.PHASE', timeSeconds, value: arena.bio[BIO.PHASE] });
      if (ready !== arena.bio[CHEM.READY]) transitions.push({ key: 'chem.READY', timeSeconds, value: arena.bio[CHEM.READY] });
      alive = arena.bio[BIO.ALIVE]; phase = arena.bio[BIO.PHASE]; ready = arena.bio[CHEM.READY];
      if ((j + 1) % Math.round(0.05 / dt) === 0) {
        ledger.assertValid(); metabolism.assertValid();
        maxEnergyResidual = Math.max(maxEnergyResidual, ledger.residual());
        maxMassResidual = Math.max(maxMassResidual, metabolism.chemistry.massResidual());
      }
    }
    observe((second + 1) * 2000);
  }
  return { seed, dt, solver, drainOrder, wallMs: performance.now() - started, alive: metabolism.alive,
    maxEnergyResidual, maxMassResidual, limiterSteps, minimumLimiterTheta, maximumEventIterations, rawPreStepBlood,
    refinedIntervals, maximumAdaptiveSubsteps, maximumMapAttempts, exhaustedRefinements,
    trace: { points, transitions }, windowedTrace: { points: windowPoints, transitions } };
}
const runs: ReturnType<typeof run>[] = [];
const evidenceKind = extentAuditedStudy ? 'integration-extent-audited' : fundedAtpStudy ? 'integration-funded-atp' : adaptiveStudy ? 'integration-adaptive-flux' : extrapolatedStudy ? 'integration-extrapolated-flux' : continuousStudy ? 'integration-continuous-flux' : windowStudy ? 'integration-flux-experiment' : 'integration-experiment';
try {
const solvers: Solver[] = extentAuditedStudy ? ['extent-audited'] : fundedAtpStudy ? ['funded-atp'] : adaptiveStudy ? ['adaptive-flux'] : extrapolatedStudy ? ['extrapolated-flux'] : continuousStudy ? ['continuous-flux'] : windowStudy ? ['midpoint'] : ['original', 'midpoint'];
const orders: DrainOrder[] = continuousStudy ? ['none', 'continuous'] : windowStudy ? ['none', 'pre'] : ['none', 'pre', 'post', 'symmetric'];
for (const solver of solvers) {
  for (const order of orders) for (const seed of protocol.seeds) for (const dt of protocol.dts) runs.push(run(seed, dt, solver, order));
  console.log(`Completed isolated ${solver} comparisons.`);
}
for (const order of orders) runs.push(run(442, 0.00025, extentAuditedStudy ? 'extent-audited' : fundedAtpStudy ? 'funded-atp' : adaptiveStudy ? 'adaptive-flux' : extrapolatedStudy ? 'extrapolated-flux' : continuousStudy ? 'continuous-flux' : 'midpoint', order));
const comparisons = runs.filter(candidate => candidate.dt > 0.0005).map(candidate => {
  const reference = runs.find(run => run.seed === candidate.seed && run.solver === candidate.solver && run.drainOrder === candidate.drainOrder && run.dt === 0.0005)!;
  const result = evaluateConvergence(reference.trace, candidate.trace, protocol.contract);
  return { solver: candidate.solver, drainOrder: candidate.drainOrder, seed: candidate.seed, dt: candidate.dt,
    sameAlive: reference.alive === candidate.alive, result,
    windowedResult: evaluateConvergence(reference.windowedTrace, candidate.windowedTrace, protocol.contract) };
});
const referenceChecks = runs.filter(run => run.dt === 0.00025).map(reference => ({ solver: reference.solver, drainOrder: reference.drainOrder,
  result: evaluateConvergence(reference.trace, runs.find(run => run.seed === reference.seed && run.solver === reference.solver && run.drainOrder === reference.drainOrder && run.dt === 0.0005)!.trace, protocol.contract),
  windowedResult: evaluateConvergence(reference.windowedTrace, runs.find(run => run.seed === reference.seed && run.solver === reference.solver && run.drainOrder === reference.drainOrder && run.dt === 0.0005)!.windowedTrace, protocol.contract) }));
const report = { schema: 'alife-integration-experiment/v1', generatedAt: new Date().toISOString(),
  sourceDigest, sources: sources.map(({ path, sha256 }) => ({ path, sha256 })), sandbox,
  scriptHash, driverPath,
  qualification: 'Exploratory captured-source solver experiment. No production mutation. Timings include diagnostics and cannot satisfy a speed gate.',
  protocol, comparisons, referenceChecks, runs,
  independentChallengeCheck: continuousStudy ? { expected: 'Both stress seeds die exactly once before90s under this declared persistent load.',
    observed: runs.filter(run => run.drainOrder === 'continuous').map(run => ({ seed: run.seed, dt: run.dt, alive: run.alive,
      deathEvents: run.trace.transitions.filter(event => event.key === 'bio.ALIVE' && event.value === 0).length })) } : null };
await storeEvidence(join(root, 'artifacts'), evidenceKind, report);
console.log(JSON.stringify({ sourceDigest, comparisons: comparisons.filter(c => c.seed === 442 && c.dt === 0.01).map(c => ({ solver: c.solver, drainOrder: c.drainOrder, sameAlive: c.sameAlive,
  failed: c.result.comparisons.filter(row => !row.withinBudget).map(row => ({ name: row.name, ratio: row.maximumBudgetRatio })),
  windowedFailed: c.windowedResult.comparisons.filter(row => !row.withinBudget).map(row => ({ name: row.name, ratio: row.maximumBudgetRatio })) })) }, null, 2));
} catch (failure) {
  const error = failure instanceof Error ? { name: failure.name, message: failure.message, stack: failure.stack } : { message: String(failure) };
  await storeEvidence(join(root, 'artifacts'), evidenceKind, { schema: 'alife-integration-experiment/v1', outcome: 'error',
    generatedAt: new Date().toISOString(), sourceDigest, sandbox, scriptHash, driverPath, protocol, error, completedRuns: runs, qualification: false });
  console.error(JSON.stringify(error)); process.exitCode = 1;
}
