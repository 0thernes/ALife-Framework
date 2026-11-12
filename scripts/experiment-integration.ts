/** Exploratory, immutable-source solver comparison. Never changes production. */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { storeEvidence } from './evidence-store.ts';

const root = resolve(import.meta.dirname, '..');
const windowStudy = process.argv.includes('--windowed');
const paths = ['src/core/arena.ts', 'src/core/wasm-memory.ts', 'src/core/philox.ts', 'src/biology/ledger.ts',
  'src/biology/metabolism.ts', 'src/biology/chemistry.ts', 'src/assays/convergence.ts', 'src/assays/integration-contract.ts',
  'scripts/experiments/midpoint-chemistry.ts'];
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
const { evaluateConvergence } = await import(pathToFileURL(join(sandbox, 'src/assays/convergence.ts')).href) as typeof import('../src/assays/convergence.ts');
const { foundationNumericalContract } = await import(pathToFileURL(join(sandbox, 'src/assays/integration-contract.ts')).href) as typeof import('../src/assays/integration-contract.ts');
import type { ConvergenceTrace, StateTransition } from '../src/assays/convergence.ts';

type Solver = 'original' | 'midpoint';
type DrainOrder = 'none' | 'pre' | 'post' | 'symmetric';
const protocol = { purpose: 'Exploratory solver diagnosis, no qualification', sourceDigest,
  seeds: windowStudy ? [442] : [442, 446], dts: windowStudy ? [0.01, 0.005, 0.0005] : [0.05, 0.01, 0.005, 0.0005], fineCheckDt: 0.00025,
  contract: foundationNumericalContract(), fedSeconds: 60, stressSeconds: 90,
  rateObservation: 'Keep last-microstep average in raw traces. Additionally measure each booked flux over the same one-second interval in every solver, capturing rates before death cleanup. This is an explicitly different physical observation, not a silently changed tolerance.',
  stress: 'Remove food at10s and donor-limit a0.003kJ/s blood-to-heat load; compare pre/post/symmetric placement. Different boundary allocations may define different limits and are not automatically equivalent models.' };
await storeEvidence(join(root, 'artifacts'), 'integration-experiment-protocol', protocol);

function run(seed: number, dt: number, solver: Solver, drainOrder: DrainOrder) {
  const arena = createArena(), ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  ledger.initialize(DEFAULT_POOLS);
  const metabolism = new Metabolism(ledger, arena.bio);
  if (solver === 'midpoint') Object.defineProperty(metabolism, 'chemistry', { value: new MidpointChemistry(ledger, arena.bio) });
  metabolism.initialize();
  const transitions: StateTransition[] = [], points: ConvergenceTrace['points'][number][] = [];
  const windowPoints: ConvergenceTrace['points'][number][] = [];
  const rateNames = ['bio.INTAKE_RATE', 'bio.UPTAKE_RATE', 'bio.BASAL_RATE', 'bio.PROTEOLYSIS_RATE', 'chem.TRANSPORT_RATE', 'chem.AUTOCATALYSIS_RATE', 'chem.LIPID_RATE', 'chem.POLYMER_RATE'];
  const rateSlots = [BIO.INTAKE_RATE, BIO.UPTAKE_RATE, BIO.BASAL_RATE, BIO.PROTEOLYSIS_RATE, CHEM.TRANSPORT_RATE, CHEM.AUTOCATALYSIS_RATE, CHEM.LIPID_RATE, CHEM.POLYMER_RATE];
  const fluxSums = new Float64Array(rateSlots.length);
  const chemistryStep = metabolism.chemistry.step.bind(metabolism.chemistry);
  metabolism.chemistry.step = (interval, precursor) => {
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
  }
  observe(0);
  const started = performance.now();
  for (let second = 0; second < seconds; second++) {
    fluxSums.fill(0);
    const stress = drainOrder !== 'none' && second >= 10;
    const food = !stress && randomUint32(seed, WORLD_EXOG, 0, 0, second * 2000, 1, 0) / 0x100000000 >= 0.12;
    for (let j = 0; j < steps; j++) {
      if (stress && metabolism.alive && (drainOrder === 'pre' || drainOrder === 'symmetric')) ledger.transfer(POOL.BLOOD, POOL.HEAT, 0.003 * dt * (drainOrder === 'symmetric' ? 0.5 : 1));
      metabolism.step(dt, food);
      if (stress && metabolism.alive && (drainOrder === 'post' || drainOrder === 'symmetric')) ledger.transfer(POOL.BLOOD, POOL.HEAT, 0.003 * dt * (drainOrder === 'symmetric' ? 0.5 : 1));
      const timeSeconds = second + (j + 1) * dt;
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
    maxEnergyResidual, maxMassResidual, trace: { points, transitions }, windowedTrace: { points: windowPoints, transitions } };
}
const runs: ReturnType<typeof run>[] = [];
const solvers: Solver[] = windowStudy ? ['midpoint'] : ['original', 'midpoint'];
const orders: DrainOrder[] = windowStudy ? ['none', 'pre'] : ['none', 'pre', 'post', 'symmetric'];
for (const solver of solvers) {
  for (const order of orders) for (const seed of protocol.seeds) for (const dt of protocol.dts) runs.push(run(seed, dt, solver, order));
  console.log(`Completed isolated ${solver} comparisons.`);
}
for (const order of orders) runs.push(run(442, 0.00025, 'midpoint', order));
const comparisons = runs.filter(candidate => candidate.dt > 0.0005).map(candidate => {
  const reference = runs.find(run => run.seed === candidate.seed && run.solver === candidate.solver && run.drainOrder === candidate.drainOrder && run.dt === 0.0005)!;
  const result = evaluateConvergence(reference.trace, candidate.trace, protocol.contract);
  return { solver: candidate.solver, drainOrder: candidate.drainOrder, seed: candidate.seed, dt: candidate.dt,
    sameAlive: reference.alive === candidate.alive, result,
    windowedResult: evaluateConvergence(reference.windowedTrace, candidate.windowedTrace, protocol.contract) };
});
const referenceChecks = runs.filter(run => run.dt === 0.00025).map(reference => ({ solver: reference.solver, drainOrder: reference.drainOrder,
  result: evaluateConvergence(reference.trace, runs.find(run => run.seed === reference.seed && run.solver === reference.solver && run.drainOrder === reference.drainOrder && run.dt === 0.0005)!.trace, protocol.contract) }));
const report = { schema: 'alife-integration-experiment/v1', generatedAt: new Date().toISOString(),
  sourceDigest, sources: sources.map(({ path, sha256 }) => ({ path, sha256 })), sandbox,
  scriptHash: createHash('sha256').update(await readFile(import.meta.filename)).digest('hex'),
  qualification: 'Exploratory captured-source solver experiment. No production mutation. Timings include diagnostics and cannot satisfy a speed gate.',
  protocol, comparisons, referenceChecks, runs };
await storeEvidence(join(root, 'artifacts'), windowStudy ? 'integration-flux-experiment' : 'integration-experiment', report);
console.log(JSON.stringify({ sourceDigest, comparisons: comparisons.filter(c => c.seed === 442 && c.dt === 0.01).map(c => ({ solver: c.solver, drainOrder: c.drainOrder, sameAlive: c.sameAlive,
  failed: c.result.comparisons.filter(row => !row.withinBudget).map(row => ({ name: row.name, ratio: row.maximumBudgetRatio })),
  windowedFailed: c.windowedResult.comparisons.filter(row => !row.withinBudget).map(row => ({ name: row.name, ratio: row.maximumBudgetRatio })) })) }, null, 2));
