import { createArena } from '../core/arena.ts';
import { EnergyLedger, DEFAULT_POOLS, POOL } from '../biology/ledger.ts';
import { Metabolism, BIO } from '../biology/metabolism.ts';
import { PhysiologyIntegrator, PHYSIOLOGY_INTEGRATOR_VERSION } from '../biology/integrator.ts';
import type { LesionName } from '../biology/metabolism.ts';
import { randomUint32, WORLD_EXOG } from '../core/philox.ts';
import { validateSeed } from '../core/seeds.ts';
import { exactPairedWilcoxon, withinPairDominance, holmCorrection, medianDifferenceLowerBound } from './statistics.ts';

export const PHYSIOLOGY_PILOT_PROTOCOL = Object.freeze({
  id: 'foundation-physiology-pilot/v3', partition: 'practice', dt: 0.05,
  integratorVersion: PHYSIOLOGY_INTEGRATOR_VERSION, maximumMicrostepSeconds: 0.01,
  loadRange: [0.9, 1.1], clampWarmupSeconds: 120, clampEndSeconds: 300,
  clampWindowStartSeconds: 240, clampStepLoad: 1.25, clampRelativeErrorLimit: 0.01,
  fastingEndSeconds: 1500, proteinRetainedFraction: 0.9, proteinSparingRatioTarget: 1.6,
  satietyEndSeconds: 600, hypoglycemiaFractionLimit: 0.02,
  primaryContrasts: ['M013: intact minus ketogenesis-lesioned protein-spared time', 'M014: P-only minus intact mean absolute glucose error', 'M015: TTC-lesioned minus intact dead-or-hypoglycemic time fraction'],
  assumptions: 'Independent synthetic nuisance conditions keyed to each practice seed; paired arms share initial state and external contact stream. Signed-rank p-values additionally require a justified symmetric/sign-randomization null; reported diagnostics are not locked acceptance.',
});

interface CaseOptions { seed: number; lesion?: LesionName; seconds: number; fasting?: boolean; clamp?: boolean }
export interface PhysiologyCase {
  seed: number; lesion: string; alive: boolean; finalPhase: string; hypoglycemicFraction: number;
  meanClampError: number; proteinSparedSeconds: number | null; censored: boolean;
  maxEnergyResidual: number; finalPools: number[]; basalMultiplier: number;
  aliveSeconds: number; deathTime: number | null; liveHypoglycemicFraction: number;
}

export function runPhysiologyCase(options: CaseOptions): PhysiologyCase {
  const { seed, lesion, seconds, fasting = false, clamp = false } = options;
  validateSeed(seed, 'practice');
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 1500) throw new RangeError('Pilot duration outside registered bound');
  if (clamp && seconds < PHYSIOLOGY_PILOT_PROTOCOL.clampEndSeconds) throw new RangeError('Clamp must include its complete registered observation window');
  const arena = createArena();
  const ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  ledger.initialize(DEFAULT_POOLS);
  const metabolism = new Metabolism(ledger, arena.bio); metabolism.initialize();
  const integrator = new PhysiologyIntegrator(metabolism);
  if (lesion) metabolism.setLesion(lesion, true);
  const basalMultiplier = 0.9 + 0.2 * randomUint32(seed, WORLD_EXOG, 0, 0, 0, 2, 0) / 0x100000000;
  arena.bio[BIO.BASAL_MULTIPLIER] = basalMultiplier;
  const initialTissue = ledger.value(POOL.TISSUE);
  let exogenous = randomUint32(seed, WORLD_EXOG, 0, 0, 0, 1, 0) / 0x100000000;
  let proteinSparedSeconds: number | null = null, errorSum = 0, errorSamples = 0, maxEnergyResidual = 0;
  let deathTime: number | null = null;
  const dt = PHYSIOLOGY_PILOT_PROTOCOL.dt;
  const steps = Math.round(seconds / dt);
  for (let step = 1; step <= steps; ++step) {
    const time = step * dt;
    if (clamp && step === PHYSIOLOGY_PILOT_PROTOCOL.clampWarmupSeconds / dt + 1) arena.bio[BIO.BASAL_MULTIPLIER] = basalMultiplier * PHYSIOLOGY_PILOT_PROTOCOL.clampStepLoad;
    const wasAlive = metabolism.alive;
    integrator.step(dt, !fasting && exogenous >= 0.12);
    if (wasAlive && !metabolism.alive) deathTime = arena.bio[BIO.ELAPSED];
    if (step % 20 === 0) {
      ledger.assertValid(); metabolism.assertValid();
      maxEnergyResidual = Math.max(maxEnergyResidual, ledger.residual());
      exogenous = randomUint32(seed, WORLD_EXOG, 0, 0, step * 100, 1, 0) / 0x100000000;
    }
    if (proteinSparedSeconds === null && ledger.value(POOL.TISSUE) < initialTissue * PHYSIOLOGY_PILOT_PROTOCOL.proteinRetainedFraction) proteinSparedSeconds = time;
    if (clamp && time >= PHYSIOLOGY_PILOT_PROTOCOL.clampWindowStartSeconds) {
      errorSum += Math.abs(ledger.value(POOL.BLOOD) - arena.bio[BIO.BLOOD_SETPOINT]) / arena.bio[BIO.BLOOD_SETPOINT]; ++errorSamples;
    }
  }
  // ELAPSED stops on the death microstep. Counting whole outer intervals would
  // incorrectly credit up to 40ms of life after a within-interval death.
  const aliveSeconds = Math.min(seconds, arena.bio[BIO.ELAPSED]);
  return { seed, lesion: lesion ?? 'intact', alive: metabolism.alive, finalPhase: metabolism.phase,
    hypoglycemicFraction: Math.min(1, (arena.bio[BIO.HYPOGLYCEMIA_TIME] + seconds - aliveSeconds) / seconds),
    aliveSeconds, deathTime, liveHypoglycemicFraction: aliveSeconds ? arena.bio[BIO.HYPOGLYCEMIA_TIME] / aliveSeconds : 1,
    meanClampError: errorSamples ? errorSum / errorSamples : 0,
    proteinSparedSeconds, censored: proteinSparedSeconds === null, maxEnergyResidual,
    finalPools: Array.from({ length: 11 }, (_, i) => ledger.value(i)), basalMultiplier };
}

export function runPhysiologyPilot(seeds: readonly number[]) {
  if (seeds.length < 1 || seeds.length > 120 || new Set(seeds).size !== seeds.length) throw new RangeError('Use 1–120 unique practice seeds');
  const cases = seeds.map(seed => ({
    seed,
    fasting: { intact: runPhysiologyCase({ seed, seconds: 1500, fasting: true }), control: runPhysiologyCase({ seed, seconds: 1500, fasting: true, lesion: 'ketogenesis' }) },
    clamp: { intact: runPhysiologyCase({ seed, seconds: 300, clamp: true }), control: runPhysiologyCase({ seed, seconds: 300, clamp: true, lesion: 'controller' }) },
    satiation: { intact: runPhysiologyCase({ seed, seconds: 600 }), ttc: runPhysiologyCase({ seed, seconds: 600, lesion: 'ttc' }), satiation: runPhysiologyCase({ seed, seconds: 600, lesion: 'satiation' }) },
  }));
  const censored = cases.some(c => c.fasting.intact.censored || c.fasting.control.censored);
  const fastingDifferences = censored ? null : cases.map(c => c.fasting.intact.proteinSparedSeconds! - c.fasting.control.proteinSparedSeconds!);
  const clampDifferences = cases.map(c => c.clamp.control.meanClampError - c.clamp.intact.meanClampError);
  const ttcDifferences = cases.map(c => c.satiation.ttc.hypoglycemicFraction - c.satiation.intact.hypoglycemicFraction);
  const differences = [fastingDifferences, clampDifferences, ttcDifferences];
  const pValues = differences.map(d => d ? exactPairedWilcoxon(d, 'greater').pValue : 1);
  const corrected = holmCorrection(pValues);
  const diagnosticStatistics = differences.map((d, i) => ({ id: ['M013', 'M014', 'M015'][i],
    pairs: seeds.length, censored: d === null, pRaw: pValues[i], pHolm: corrected.adjustedP[i],
    dominance: d ? withinPairDominance(d) : null, medianLowerBound: d ? medianDifferenceLowerBound(d) : null }));
  const targets = {
    M013: !censored && cases.every(c => c.fasting.intact.proteinSparedSeconds! / c.fasting.control.proteinSparedSeconds! >= 1.6),
    M014: cases.every(c => c.clamp.intact.alive && c.clamp.intact.meanClampError < 0.01),
    M015: cases.every(c => c.satiation.intact.alive && c.satiation.intact.hypoglycemicFraction < 0.02),
  };
  return { protocol: PHYSIOLOGY_PILOT_PROTOCOL, seeds, cases, diagnosticStatistics, targets,
    acceptance: 'unqualified-practice-pilot',
    limits: ['No locked held-out seed was consumed.', 'No power claim is inferred from sample count.', 'M015 intake model has no spatial body or foraging yet.', 'Fasting protein-spared time means time to 10% structural tissue energy loss; censored times are not imputed.', 'Median bounds are for median differences, not mean differences.'] };
}
