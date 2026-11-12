import { createArena } from '../core/arena.ts';
import { EnergyLedger, DEFAULT_POOLS, POOL_NAMES, POOL } from '../biology/ledger.ts';
import { Metabolism, BIO } from '../biology/metabolism.ts';
import { PhysiologyIntegrator } from '../biology/integrator.ts';
import { CHEM } from '../biology/chemistry.ts';
import { randomUint32, WORLD_EXOG } from '../core/philox.ts';
import { BASE_DT } from '../core/scheduler.ts';
import { validateSeed } from '../core/seeds.ts';
import type { ConvergenceTrace, StateTransition } from './convergence.ts';

export interface ScheduleOptions { scenario?: 'fed' | 'blood-drain'; captureTransitions?: boolean }
export interface ScheduledResult { seed: number; chemistryDivisor: number; ticks: number; chemistrySteps: number; physiologyMicrosteps: number; initialObservables: Record<string, number>; observables: Record<string, number>; trajectory: { tick: number; observables: Record<string, number> }[]; transitions?: StateTransition[]; scenario: 'fed' | 'blood-drain'; timingEligible: boolean; maxDrift: number; alive: boolean; phase: string; wallMs: number }
const observableKeys = [...POOL_NAMES, ...Object.keys(BIO).map(key => `bio.${key}`), ...Object.keys(CHEM).map(key => `chem.${key}`)];

/** An assay-only scheduler: same base clock, addressed held input and chemistry;
 * only the chemistry integration interval differs. It cannot emit production checkpoints.
 */
export function runSchedule(seed: number, ticks: number, chemistryDivisor: 1 | 50 | 100, options: ScheduleOptions = {}): ScheduledResult {
  validateSeed(seed, seed < 1000 ? 'practice' : 'tuning');
  if (!Number.isInteger(ticks) || ticks < 2000 || ticks > 10_000_000 || ticks % 2000 !== 0) throw new RangeError('Assay duration must be whole seconds in the bounded clock');
  if (![1, 50, 100].includes(chemistryDivisor)) throw new RangeError('Unsupported preregistered interval');
  const scenario = options.scenario ?? 'fed';
  if (scenario !== 'fed' && scenario !== 'blood-drain') throw new RangeError('Unsupported numerical challenge');
  if (options.captureTransitions !== undefined && typeof options.captureTransitions !== 'boolean') throw new TypeError('Invalid transition logging option');
  const arena = createArena(), ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  const metabolism = new Metabolism(ledger, arena.bio);
  const integrator = new PhysiologyIntegrator(metabolism);
  ledger.initialize(DEFAULT_POOLS); metabolism.initialize();
  let exogenous = randomUint32(seed, WORLD_EXOG, 0, 0, 0, 1, 0) / 0x100000000;
  let maxDrift = 0;
  const trajectory: ScheduledResult['trajectory'] = [];
  const transitions: StateTransition[] | undefined = options.captureTransitions ? [] : undefined;
  let outerStartSeconds = 0, microIndex = 0;
  // Diagnostic instrumentation is deliberately excluded from timing-eligible
  // trials. Its external flux is integrated on the actual microstep clock.
  if (transitions || scenario === 'blood-drain') {
    const advance = metabolism.step.bind(metabolism);
    let alive = arena.bio[BIO.ALIVE], phase = arena.bio[BIO.PHASE], ready = arena.bio[CHEM.READY];
    metabolism.step = (dt: number, food: boolean) => {
      const start = outerStartSeconds + microIndex * dt;
      if (scenario === 'blood-drain' && start >= 10 && metabolism.alive) ledger.transfer(POOL.BLOOD, POOL.HEAT, 0.003 * dt);
      advance(dt, food);
      const timeSeconds = outerStartSeconds + ++microIndex * dt;
      if (transitions) {
        if (alive !== arena.bio[BIO.ALIVE]) transitions.push({ key: 'bio.ALIVE', timeSeconds, value: arena.bio[BIO.ALIVE] });
        if (phase !== arena.bio[BIO.PHASE]) transitions.push({ key: 'bio.PHASE', timeSeconds, value: arena.bio[BIO.PHASE] });
        if (ready !== arena.bio[CHEM.READY]) transitions.push({ key: 'chem.READY', timeSeconds, value: arena.bio[CHEM.READY] });
      }
      alive = arena.bio[BIO.ALIVE]; phase = arena.bio[BIO.PHASE]; ready = arena.bio[CHEM.READY];
    };
  }
  function observe(): Record<string, number> {
    const values: Record<string, number> = {};
    POOL_NAMES.forEach((name, i) => { values[name] = ledger.value(i); });
    Object.entries(BIO).forEach(([name, i]) => { values[`bio.${name}`] = arena.bio[i]; });
    Object.entries(CHEM).forEach(([name, i]) => { values[`chem.${name}`] = arena.bio[i]; });
    return values;
  }
  const initialObservables = observe();
  const start = performance.now();
  for (let tick = 1; tick <= ticks; ++tick) {
    // Match common work in both schedules; a faster result is never inferred from divisors alone.
    ++arena.world[2];
    if (tick % 10 === 0) ++arena.world[3];
    if (tick % 100 === 0) ++arena.world[4];
    if (tick % chemistryDivisor === 0) {
      outerStartSeconds = (tick - chemistryDivisor) * BASE_DT; microIndex = 0;
      integrator.stepTicks(chemistryDivisor, exogenous >= 0.12 && !(scenario === 'blood-drain' && outerStartSeconds >= 10));
    }
    if (tick % 100 === 0) { ledger.assertValid(); maxDrift = Math.max(maxDrift, ledger.residual()); }
    if (tick % 2000 === 0) { ++arena.world[5]; exogenous = randomUint32(seed, WORLD_EXOG, 0, 0, tick, 1, 0) / 0x100000000; trajectory.push({ tick, observables: observe() }); }
    if (tick % 120000 === 0) ++arena.world[6];
  }
  const wallMs = performance.now() - start;
  metabolism.assertValid(); ledger.assertValid();
  const observables = observe();
  return { seed, chemistryDivisor, ticks, chemistrySteps: ticks / chemistryDivisor,
    physiologyMicrosteps: ticks / chemistryDivisor * Math.ceil(chemistryDivisor / 20),
    initialObservables, observables, trajectory, transitions, scenario,
    timingEligible: !transitions && scenario === 'fed', maxDrift, alive: metabolism.alive, phase: metabolism.phase, wallMs };
}

/** Complete traces for registered norms; full microstep event logging is required. */
export function scheduleTrace(result: ScheduledResult): ConvergenceTrace {
  if (!result.transitions) throw new Error('A convergence trace requires microstep transition logging');
  return { points: [{ tick: 0, observables: result.initialObservables }, ...result.trajectory], transitions: result.transitions };
}

export function compareSchedule(reference: ScheduledResult, candidate: ScheduledResult) {
  if (reference.seed !== candidate.seed || reference.ticks !== candidate.ticks || reference.scenario !== candidate.scenario) throw new Error('Schedule comparisons must share seed, duration and challenge');
  if (!Number.isFinite(reference.wallMs) || !Number.isFinite(candidate.wallMs) || reference.wallMs <= 0 || candidate.wallMs <= 0) throw new Error('Timing samples must be finite and positive');
  function validateObservables(values: Record<string, number>): void {
    if (Object.keys(values).length !== observableKeys.length || observableKeys.some(key => !Object.hasOwn(values, key) || !Number.isFinite(values[key]))) throw new Error('Complete finite observables are required');
  }
  validateObservables(reference.observables); validateObservables(candidate.observables);
  const differences = Object.entries(reference.observables).map(([name, expected]) => {
    const actual = candidate.observables[name];
    if (!Number.isFinite(actual)) throw new Error('Missing/nonfinite observable');
    const absolute = Math.abs(actual - expected);
    // Relative errors for actual nonzero observables, with an absolute 1e-12 floor for zero pools.
    const relative = absolute / Math.max(Math.abs(expected), 1e-12);
    return { name, reference: expected, candidate: actual, absolute, relative };
  });
  if (reference.trajectory.length !== reference.ticks / 2000 || candidate.trajectory.length !== reference.trajectory.length) throw new Error('Complete one-second observation trajectory required');
  let trajectoryMaxRelativeError = 0;
  let worstTrajectoryPoint = { tick: 0, name: '', relative: 0 };
  for (let i = 0; i < reference.trajectory.length; ++i) {
    const expected = reference.trajectory[i], actual = candidate.trajectory[i];
    if (expected.tick !== (i + 1) * 2000 || actual.tick !== expected.tick) throw new Error('Observation trajectory clocks disagree');
    validateObservables(expected.observables); validateObservables(actual.observables);
    for (const name of observableKeys) {
      const relative = Math.abs(actual.observables[name] - expected.observables[name]) / Math.max(Math.abs(expected.observables[name]), 1e-12);
      if (relative > trajectoryMaxRelativeError) { trajectoryMaxRelativeError = relative; worstTrajectoryPoint = { tick: expected.tick, name, relative }; }
    }
  }
  return { differences, maxRelativeError: Math.max(trajectoryMaxRelativeError, ...differences.map(d => d.relative)), worstTrajectoryPoint,
    sameRegime: candidate.alive === reference.alive && candidate.phase === reference.phase,
    speedRatio: reference.wallMs / candidate.wallMs };
}
