import { DEFAULT_POOLS, POOL } from '../biology/ledger.ts';
import { ASSEMBLY_COST, MOIETY_ENERGY } from '../biology/chemistry.ts';

export const FORAGING_WORLD_PARAMETERS = Object.freeze({
  dt: 0.05, circumference: 32, contactRadius: 0.35, sensorRange: 1.5,
  speed: 0.25, travelKjPerSecond: 0.00015, sensorKjPerSecond: 0.000005,
  ttcHorizon: 30, reactiveBlood: 0.016, reactiveGut: 0.002, reactiveStores: 0.02,
  simpleBlood: 0.03, simpleGut: 0.005, pulseFactor: 4, pulsePeriod: 90, pulseDuration: 30,
});
export interface ForagingChallenge {
  readonly id: string; readonly seconds: number; readonly circumference: number; readonly patches: number;
  readonly patchEnergyKj: number; readonly pulseFactor: number; readonly pulsePeriod: number;
  readonly pulseDuration: number; readonly atpReserveKj: number;
}

/** Declared before examining any Tuning outcomes. No controller thresholds changed. */
export const REACHABLE_FORAGING_CHALLENGE: Readonly<ForagingChallenge> = Object.freeze({
  id: 'reachable-budgeted-load/v1', seconds: 480, circumference: 16, patches: 8,
  patchEnergyKj: 0.7, pulseFactor: 4, pulsePeriod: 90, pulseDuration: 30, atpReserveKj: 0.05,
});

/** Necessary scale checks, not a proof of physiological rescue or food access.
 * Budget deliberately retains every initial tissue kJ and the critical blood floor.
 * All other available energy is credited at the existing 65% ATP synthesis yield.
 */
export function foragingBudget(challenge: ForagingChallenge) {
  if (!challenge || typeof challenge.id !== 'string' || !challenge.id.trim() || challenge.id.length > 120) throw new Error('Challenge requires a bounded identity');
  for (const name of ['seconds', 'circumference', 'patches', 'patchEnergyKj', 'pulseFactor', 'pulsePeriod', 'pulseDuration', 'atpReserveKj'] as const) {
    if (typeof challenge[name] !== 'number' || !Number.isFinite(challenge[name])) throw new Error('Challenge parameters must be finite numbers');
  }
  const { seconds, circumference, patches, patchEnergyKj, pulseFactor, pulsePeriod, pulseDuration, atpReserveKj } = challenge;
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 2000 || circumference < 2 || circumference > 64 ||
      !Number.isInteger(patches) || patches < 2 || patches > 8 || patchEnergyKj <= 0 || patchEnergyKj > 10 ||
      pulseFactor < 1 || pulseFactor > 10 || pulsePeriod < 1 || pulsePeriod > 2000 || pulseDuration <= 0 || pulseDuration > pulsePeriod ||
      atpReserveKj < 0 || atpReserveKj > 1) throw new Error('Challenge outside bounded domain');
  const p = FORAGING_WORLD_PARAMETERS;
  const peakSecondsUpper = Math.min(seconds, Math.ceil(seconds / pulsePeriod) * pulseDuration);
  const basalAtpUpper = 0.0003 * 1.1 * (seconds + (pulseFactor - 1) * peakSecondsUpper);
  const travelAtpUpper = p.travelKjPerSecond * seconds;
  const sensorAtp = p.sensorKjPerSecond * seconds;
  // No S regeneration exists. Every cycle-1 activation consumes one S; transport <=0.005/s.
  // Each activated substrate supplies at most one lipid precursor and one V monomer.
  const substrateUpper = 0.05 + 0.005 * seconds;
  const chemicalAtpUpper = substrateUpper * (5 * MOIETY_ENERGY + ASSEMBLY_COST) +
    substrateUpper * ASSEMBLY_COST + (0.125 + substrateUpper) * ASSEMBLY_COST;
  const availableAtpRetainingTissue = DEFAULT_POOLS[POOL.ATP] + 0.65 *
    (patchEnergyKj + DEFAULT_POOLS[POOL.GUT] + DEFAULT_POOLS[POOL.STORES] + Math.max(0, DEFAULT_POOLS[POOL.BLOOD] - 0.008));
  const requiredAtpUpper = basalAtpUpper + travelAtpUpper + sensorAtp + chemicalAtpUpper;
  // Placement jitter spans +/-12.5% of spacing: adjacent gap <=1.25*spacing.
  const maximumNeighborGap = circumference / patches * 1.25;
  const travelSecondsUpper = maximumNeighborGap / p.speed;
  // One e-fold Michaelis depletion scale at ATP=0.02, the maintained ATP ceiling.
  // This is a declared delay allowance, not a guarantee of adequate glucose recovery.
  const digestionAllowanceSeconds = 0.02 / (0.002 / (1 + 0.02 / 0.03));
  const reactionAndTravelSeconds = travelSecondsUpper + digestionAllowanceSeconds + p.dt;
  return { availableAtpRetainingTissue, basalAtpUpper, travelAtpUpper, sensorAtp, chemicalAtpUpper,
    requiredAtpUpper, retainedAtpMargin: availableAtpRetainingTissue - requiredAtpUpper,
    requiredReserveKj: atpReserveKj, maximumNeighborGap, travelSecondsUpper, digestionAllowanceSeconds,
    reactionAndTravelSeconds, ttcHorizon: p.ttcHorizon,
    energyFeasible: requiredAtpUpper + atpReserveKj <= availableAtpRetainingTissue,
    reachabilityCompatible: reactionAndTravelSeconds < p.ttcHorizon,
    limits: 'A static energy envelope and neighboring-patch travel scale do not guarantee dynamic access, uptake, intact chemistry, or survival. Exhausted patches may remove the neighbor assumption.' };
}

export function assertForagingChallenge(challenge: ForagingChallenge): ReturnType<typeof foragingBudget> {
  const budget = foragingBudget(challenge);
  if (!budget.energyFeasible) throw new Error('Prospective challenge exceeds conservative ATP budget including reserve');
  if (!budget.reachabilityCompatible) throw new Error('Prospective challenge travel/digestion scale exceeds TTC horizon');
  return budget;
}
