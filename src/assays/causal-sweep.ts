import { Simulation } from '../simulation.ts';
import { BIO, LESION_NAMES } from '../biology/metabolism.ts';
import { POOL } from '../biology/ledger.ts';
import { RuntimeOrganAdapter } from '../biology/runtime-organs.ts';
import { validateSeed } from '../core/seeds.ts';

export interface CausalPart {
  id: string; description: string;
  /** An intervention on the mechanism, never on its measured downstream outputs. */
  perturb(simulation: Simulation): void;
}
export interface CausalRegime {
  id: string; seconds: number; food: boolean; loadAtSeconds?: number; basalLoadFactor?: number; refeedAtSeconds?: number;
}
export const foundationParts: readonly CausalPart[] = Object.freeze(LESION_NAMES.map(name => Object.freeze({
  id: name, description: `Implemented ${name} mechanism, disabled through its authoritative lesion selector`,
  perturb: (simulation: Simulation) => new RuntimeOrganAdapter(simulation, name).lesion(0),
})));
export const foundationRegimes: readonly CausalRegime[] = Object.freeze([
  Object.freeze({ id: 'fed-contact', seconds: 300, food: true }),
  Object.freeze({ id: 'fasting', seconds: 600, food: false }),
  Object.freeze({ id: 'fed-load', seconds: 300, food: true, loadAtSeconds: 120, basalLoadFactor: 1.25 }),
  Object.freeze({ id: 'fasting-surge-refeed', seconds: 240, food: false, loadAtSeconds: 0, basalLoadFactor: 4.0, refeedAtSeconds: 221 }),
]);
const outputPools = [POOL.BLOOD, POOL.ATP, POOL.STORES, POOL.TISSUE, POOL.DETRITUS, POOL.HEAT] as const;
const outputNames = ['blood', 'atp', 'stores', 'tissue', 'detritus', 'heat'] as const;
export interface CausalWitness {
  part: string; regime: string; seed: number; output: string | null; timeSeconds: number | null;
  maximumAbsoluteDifferenceKj: number; aboveEpsilon: boolean; baselineSurvived: boolean; perturbedSurvived: boolean;
}
export interface CausalSweepResult {
  schema: 'alife-causal-sweep/v1'; partition: 'practice'; epsilonKj: number;
  declaredParts: string[]; seeds: number[]; regimes: CausalRegime[]; witnesses: CausalWitness[];
  results: { part: string; causalWitnessFound: boolean; witnessingTrials: number; totalTrials: number }[];
  allDeclaredPartsHaveWitness: boolean; qualification: false; limitations: string[];
}

/** A finite local mechanistic screen. It cannot establish necessity, statistical
 * acceptance, or absence of causal effects outside the tested regimes. */
export function causalSweep(parts: readonly CausalPart[], regimes: readonly CausalRegime[], seeds: readonly number[], epsilonKj = 1e-10): CausalSweepResult {
  if (!parts.length || parts.length > 256 || new Set(parts.map(part => part.id)).size !== parts.length ||
      parts.some(part => !part.id.trim() || !part.description.trim() || typeof part.perturb !== 'function')) throw new Error('Declare unique, bounded causal parts');
  if (!regimes.length || regimes.length > 32 || new Set(regimes.map(regime => regime.id)).size !== regimes.length) throw new Error('Declare unique bounded regimes');
  for (const regime of regimes) {
    if (!regime.id.trim() || !Number.isInteger(regime.seconds) || regime.seconds < 1 || regime.seconds > 2000 || typeof regime.food !== 'boolean') throw new Error('Invalid causal regime');
    if ((regime.loadAtSeconds === undefined) !== (regime.basalLoadFactor === undefined) ||
        (regime.loadAtSeconds !== undefined && (!Number.isInteger(regime.loadAtSeconds) || regime.loadAtSeconds < 0 || regime.loadAtSeconds >= regime.seconds)) ||
        (regime.basalLoadFactor !== undefined && (!Number.isFinite(regime.basalLoadFactor) || regime.basalLoadFactor <= 0 || regime.basalLoadFactor > 10))) throw new Error('Invalid causal load challenge');
    if (regime.refeedAtSeconds !== undefined && (!Number.isInteger(regime.refeedAtSeconds) || regime.refeedAtSeconds < 0 || regime.refeedAtSeconds >= regime.seconds)) {
      throw new Error('Invalid causal refeed schedule');
    }
  }
  if (!seeds.length || seeds.length > 120 || new Set(seeds).size !== seeds.length) throw new Error('Declare distinct practice seeds');
  for (const seed of seeds) validateSeed(seed, 'practice');
  if (!Number.isFinite(epsilonKj) || epsilonKj <= 0) throw new Error('A positive physical output threshold is required');
  const witnesses: CausalWitness[] = [];
  for (const regime of regimes) for (const seed of seeds) {
    // Reuse one immutable baseline trajectory for every perturbation in this regime.
    const baseline = new Simulation(seed); baseline.setFood(regime.food);
    const baselineTrace = new Float64Array(regime.seconds * outputPools.length);
    for (let second = 0; second < regime.seconds; second++) {
      if (regime.loadAtSeconds === second) baseline.arena.bio[BIO.BASAL_MULTIPLIER] = regime.basalLoadFactor!;
      if (regime.refeedAtSeconds === second) baseline.setFood(true);
      baseline.advance(2000);
      outputPools.forEach((pool, index) => { baselineTrace[second * outputPools.length + index] = baseline.ledger.value(pool); });
    }
    baseline.validate();
    for (const part of parts) {
      const perturbed = new Simulation(seed); perturbed.setFood(regime.food);
      part.perturb(perturbed); perturbed.validate();
      let maximum = 0, output: string | null = null, timeSeconds: number | null = null;
      for (let second = 0; second < regime.seconds; second++) {
        if (regime.loadAtSeconds === second) perturbed.arena.bio[BIO.BASAL_MULTIPLIER] = regime.basalLoadFactor!;
        if (regime.refeedAtSeconds === second) perturbed.setFood(true);
        perturbed.advance(2000);
        for (let index = 0; index < outputPools.length; index++) {
          const value = perturbed.ledger.value(outputPools[index]);
          const delta = Math.abs(value - baselineTrace[second * outputPools.length + index]);
          if (!Number.isFinite(delta)) throw new Error('A nonfinite downstream output invalidates the causal trial');
          if (delta > maximum) { maximum = delta; output = outputNames[index]; timeSeconds = second + 1; }
        }
      }
      perturbed.validate();
      witnesses.push({ part: part.id, regime: regime.id, seed, output, timeSeconds, maximumAbsoluteDifferenceKj: maximum,
        aboveEpsilon: maximum > epsilonKj, baselineSurvived: baseline.metabolism.alive, perturbedSurvived: perturbed.metabolism.alive });
    }
  }
  const results = parts.map(part => {
    const trials = witnesses.filter(witness => witness.part === part.id), witnessingTrials = trials.filter(trial => trial.aboveEpsilon).length;
    return { part: part.id, causalWitnessFound: witnessingTrials > 0, witnessingTrials, totalTrials: trials.length };
  });
  return { schema: 'alife-causal-sweep/v1', partition: 'practice', epsilonKj, declaredParts: parts.map(part => part.id),
    seeds: [...seeds], regimes: regimes.map(regime => ({ ...regime })), witnesses, results,
    allDeclaredPartsHaveWitness: results.every(result => result.causalWitnessFound), qualification: false,
    limitations: ['Witnesses show a downstream trajectory difference, not beneficial effect, necessity or statistical significance.',
      'No witness means not established in these finite regimes; it is not a universal proof that a part is cosmetic.',
      'The foundation inventory covers eight implemented lesion-selectable physiological mechanisms. Reserved brain/body arrays and future source parts are not declared active.',
      'Interventions are trusted assay code; the API cannot prove that a caller avoided directly writing a measured output. Review the registered interventions.',
      'No protected seeds or automatic milestone promotion are used.'] };
}
