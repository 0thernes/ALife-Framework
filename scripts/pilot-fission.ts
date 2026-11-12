import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createArena } from '../src/core/arena.ts';
import { randomUint32, WORLD_EXOG } from '../src/core/philox.ts';
import { validateSeed } from '../src/core/seeds.ts';
import { EnergyLedger, DEFAULT_POOLS } from '../src/biology/ledger.ts';
import { Metabolism, BIO } from '../src/biology/metabolism.ts';
import { PhysiologyIntegrator, PHYSIOLOGY_INTEGRATOR_VERSION } from '../src/biology/integrator.ts';
import type { LesionName } from '../src/biology/metabolism.ts';
import { FissionTransaction, EMPTY_DAUGHTER_POOLS } from '../src/biology/fission.ts';
import type { FissionReceipt } from '../src/biology/fission.ts';
import { exactPairedWilcoxon, holmCorrection, withinPairDominance } from '../src/assays/statistics.ts';
import { evidenceRun } from './evidence-run.ts';

export const FISSION_PILOT_PROTOCOL = Object.freeze({
  id: 'chemoton-first-fission-practice/v2', partition: 'practice', dt: 0.05,
  integratorVersion: PHYSIOLOGY_INTEGRATOR_VERSION, microstepSeconds: 0.01,
  horizonSeconds: 2000, daughterObservationSeconds: 50,
  basalMultiplierRange: [0.9, 1.1], contactProbability: 0.88, contactUpdateSeconds: 1,
  decision: 'Attempt exactly one fission at the first chemistry-ready boundary; any rejected attempt is retained as failure.',
  outcome: 'One completed energy/moiety-conserving fission followed by 50 seconds of daughter survival from transferred reserves.',
  contrasts: ['intact minus chemotonA knockout', 'intact minus chemotonT knockout', 'intact minus chemotonV knockout'],
  environment: 'Finite initial patch and precursor; no imports/refills. Paired arms share keyed basal load and contact stream. Daughter receives no copied external resource and is observed without food contact.',
});

export interface FissionCase {
  seed: number; arm: string; basalMultiplier: number; durationSeconds: number;
  fissionAtSeconds: number | null; fissionError: string | null;
  motherAliveAtEnd: boolean; daughterAliveAfterObservation: boolean | null;
  daughterObservedSeconds: number; successfulDaughter: boolean;
  maxEnergyResidual: number; maxMassResidual: number;
  maxJointEnergyResidual: number; maxJointMassResidual: number;
  transaction: FissionReceipt | null;
  status: 'fission-and-survival' | 'fission-daughter-died' | 'fission-rejected' | 'mother-died-before-fission' | 'no-fission-by-horizon';
}

function body(empty: boolean): Metabolism {
  const arena = createArena();
  const ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  ledger.initialize(empty ? EMPTY_DAUGHTER_POOLS : DEFAULT_POOLS);
  const result = new Metabolism(ledger, arena.bio);
  if (!empty) result.initialize();
  return result;
}

export function runFissionCase(seed: number, lesion?: LesionName): FissionCase {
  validateSeed(seed, 'practice');
  if (lesion !== undefined && !['chemotonA', 'chemotonT', 'chemotonV'].includes(lesion)) throw new Error('Unregistered fission arm');
  const mother = body(false), daughter = body(true), transaction = new FissionTransaction();
  const motherIntegrator = new PhysiologyIntegrator(mother), daughterIntegrator = new PhysiologyIntegrator(daughter);
  const basalMultiplier = 0.9 + 0.2 * randomUint32(seed, WORLD_EXOG, 0, 0, 0, 2, 0) / 0x100000000;
  mother.bio[BIO.BASAL_MULTIPLIER] = basalMultiplier;
  if (lesion) mother.setLesion(lesion, true);
  const initialEnergy = mother.ledger.total(), initialMass = mother.chemistry.totalMoieties();
  let exogenous = randomUint32(seed, WORLD_EXOG, 0, 0, 0, 1, 0) / 0x100000000;
  const dt = FISSION_PILOT_PROTOCOL.dt;
  const horizon = Math.round(FISSION_PILOT_PROTOCOL.horizonSeconds / dt);
  const observation = Math.round(FISSION_PILOT_PROTOCOL.daughterObservationSeconds / dt);
  let fissionAtStep = -1, daughterSteps = 0, finalStep = 0;
  let attempted = false, fissionError: string | null = null, receipt: FissionReceipt | null = null;
  let maxEnergyResidual = 0, maxMassResidual = 0, maxJointEnergyResidual = 0, maxJointMassResidual = 0;
  for (let step = 1; step <= horizon + observation; step++) {
    finalStep = step;
    motherIntegrator.step(dt, exogenous >= 0.12);
    if (fissionAtStep >= 0) { daughterIntegrator.step(dt, false); daughterSteps++; }
    if (!attempted && mother.chemistry.ready) {
      attempted = true;
      try { receipt = { ...transaction.divide(mother, daughter) }; fissionAtStep = step; }
      catch (error) { fissionError = error instanceof Error ? error.message : String(error); }
    }
    if (step % 20 === 0 || fissionAtStep === step) {
      mother.ledger.assertValid(); mother.assertValid();
      maxEnergyResidual = Math.max(maxEnergyResidual, mother.ledger.residual());
      maxMassResidual = Math.max(maxMassResidual, mother.chemistry.massResidual());
      if (fissionAtStep >= 0) {
        daughter.ledger.assertValid(); daughter.assertValid();
        maxEnergyResidual = Math.max(maxEnergyResidual, daughter.ledger.residual());
        maxMassResidual = Math.max(maxMassResidual, daughter.chemistry.massResidual());
      }
      maxJointEnergyResidual = Math.max(maxJointEnergyResidual, Math.abs(mother.ledger.total() + daughter.ledger.total() - initialEnergy) / initialEnergy);
      maxJointMassResidual = Math.max(maxJointMassResidual, Math.abs(mother.chemistry.totalMoieties() + (fissionAtStep >= 0 ? daughter.chemistry.totalMoieties() : 0) - initialMass) / initialMass);
    }
    if (step % 20 === 0) exogenous = randomUint32(seed, WORLD_EXOG, 0, 0, step * 100, 1, 0) / 0x100000000;
    if (fissionAtStep >= 0 && daughterSteps >= observation) break;
    if (fissionAtStep < 0 && (!mother.alive || step >= horizon)) break;
  }
  mother.ledger.assertValid(); mother.assertValid();
  maxEnergyResidual = Math.max(maxEnergyResidual, mother.ledger.residual());
  maxMassResidual = Math.max(maxMassResidual, mother.chemistry.massResidual());
  if (fissionAtStep >= 0) {
    daughter.ledger.assertValid(); daughter.assertValid();
    maxEnergyResidual = Math.max(maxEnergyResidual, daughter.ledger.residual());
    maxMassResidual = Math.max(maxMassResidual, daughter.chemistry.massResidual());
  }
  maxJointEnergyResidual = Math.max(maxJointEnergyResidual, Math.abs(mother.ledger.total() + daughter.ledger.total() - initialEnergy) / initialEnergy);
  maxJointMassResidual = Math.max(maxJointMassResidual, Math.abs(mother.chemistry.totalMoieties() + (fissionAtStep >= 0 ? daughter.chemistry.totalMoieties() : 0) - initialMass) / initialMass);
  const successfulDaughter = fissionAtStep >= 0 && daughterSteps >= observation && daughter.alive;
  return {
    seed, arm: lesion ?? 'intact', basalMultiplier, durationSeconds: finalStep * dt,
    fissionAtSeconds: fissionAtStep >= 0 ? fissionAtStep * dt : null, fissionError,
    motherAliveAtEnd: mother.alive, daughterAliveAfterObservation: fissionAtStep >= 0 ? daughter.alive : null,
    daughterObservedSeconds: daughterSteps * dt, successfulDaughter,
    maxEnergyResidual, maxMassResidual, maxJointEnergyResidual, maxJointMassResidual, transaction: receipt,
    status: successfulDaughter ? 'fission-and-survival' : fissionAtStep >= 0 ? 'fission-daughter-died' :
      fissionError ? 'fission-rejected' : !mother.alive ? 'mother-died-before-fission' : 'no-fission-by-horizon',
  };
}

export function runFissionPilot(seeds: readonly number[]) {
  if (seeds.length < 1 || seeds.length > 120 || new Set(seeds).size !== seeds.length) throw new Error('Use 1–120 unique practice seeds');
  for (const seed of seeds) validateSeed(seed, 'practice');
  const cases = seeds.map(seed => ({ seed, intact: runFissionCase(seed),
    chemotonA: runFissionCase(seed, 'chemotonA'), chemotonT: runFissionCase(seed, 'chemotonT'), chemotonV: runFissionCase(seed, 'chemotonV') }));
  const controls = ['chemotonA', 'chemotonT', 'chemotonV'] as const;
  const differences = controls.map(control => cases.map(c => Number(c.intact.successfulDaughter) - Number(c[control].successfulDaughter)));
  const p = differences.map(d => exactPairedWilcoxon(d, 'greater').pValue);
  const corrected = holmCorrection(p);
  const diagnostics = controls.map((control, i) => ({ control, pairs: cases.length,
    intactSuccesses: cases.filter(c => c.intact.successfulDaughter).length,
    controlSuccesses: cases.filter(c => c[control].successfulDaughter).length,
    dominance: withinPairDominance(differences[i]), pRaw: p[i], pHolm: corrected.adjustedP[i] }));
  return { protocol: FISSION_PILOT_PROTOCOL, seeds, cases, diagnostics,
    acceptance: 'unqualified-practice-pilot',
    localTargets: { allIntactDivideAndSurvive: cases.every(c => c.intact.successfulDaughter),
      allThreeKnockoutsLoseFission: cases.every(c => controls.every(control => !c[control].successfulDaughter)),
      closure: cases.every(c => [c.intact, c.chemotonA, c.chemotonT, c.chemotonV].every(arm =>
        arm.maxEnergyResidual < 1e-12 && arm.maxMassResidual < 1e-12 && arm.maxJointEnergyResidual < 1e-12 && arm.maxJointMassResidual < 1e-12)) },
    limits: ['Practice seeds only; no held-out seed or promotion consumed.', 'Synthetic rate and nutrient assumptions remain uncalibrated.',
      'Nuisance conditions vary by seed, but causal inference beyond this computational experiment requires a justified null and prospective power plan.',
      'No anatomical sham, repeated-generation colony, spatial fission, or evolutionary claim is established.',
      'Fission is an actual two-arena operation; integration into the interactive world is separate.'] };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(import.meta.dirname, '..');
  const count = Number(process.argv[2] ?? 24);
  if (!Number.isInteger(count) || count < 1 || count > 120) throw new RangeError('Pilot count must be 1–120');
  const report = await evidenceRun(root, 'fission-pilot', () => runFissionPilot(Array.from({ length: count }, (_, i) => 100 + i)));
  console.log(JSON.stringify({ outcome: report.outcome, targets: report.result?.localTargets, diagnostics: report.result?.diagnostics,
    acceptance: report.result?.acceptance, error: report.error }, null, 2));
}
