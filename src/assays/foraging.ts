import { createArena } from '../core/arena.ts';
import { EnergyLedger, DEFAULT_POOLS, POOL } from '../biology/ledger.ts';
import { Metabolism, BIO } from '../biology/metabolism.ts';
import { exactPairedWilcoxon, holmCorrection, withinPairDominance, medianDifferenceLowerBound } from './statistics.ts';
import { LocalForagingWorld, FORAGE, FORAGING_WORLD_SLOTS, FORAGING_WORLD_PARAMETERS, FORAGING_WORLD_VERSION, FORAGING_ARMS, FORAGING_REGIMES } from './foraging-world.ts';
import type { ForagingArm, ForagingRegime, ForagingPartition } from './foraging-world.ts';
import { assertForagingChallenge } from './foraging-budget.ts';
import type { ForagingChallenge } from './foraging-budget.ts';
import { validateSeed } from '../core/seeds.ts';

export const FORAGING_PILOT_PROTOCOL = Object.freeze({
  id: 'active-local-foraging-pilot/v3', partition: 'practice', worldVersion: FORAGING_WORLD_VERSION,
  seconds: 1200, parameters: FORAGING_WORLD_PARAMETERS,
  arms: FORAGING_ARMS, regimes: FORAGING_REGIMES,
  primaryOutcome: 'Dead-or-hypoglycemic fraction over the full registered horizon',
  primaryContrast: 'TTC-lesion minus intact, separately in each of three regimes; Holm family=3',
  secondaryOutcomes: ['Alive seconds', 'Contact and consumption', 'Paid travel distance', 'TTC-specific pre-reactive search initiation', 'Intact minus competent simple controller'],
  interpretation: 'Synthetic abstract-world practice experiment. Local outcomes do not qualify biological effect sizes, a soft body, or M015.',
});

export interface ForagingCase {
  seed: number; arm: ForagingArm; regime: ForagingRegime; seconds: number;
  partition: ForagingPartition; challenge: string | null;
  alive: boolean; aliveSeconds: number; deathTime: number | null; liveHypoglycemicSeconds: number;
  deadOrHypoglycemicFraction: number; firstSearchTime: number | null; firstSearchBlood: number | null;
  firstTtcSearchTime: number | null; firstTtcSearchBlood: number | null; firstContactTime: number | null;
  ttcSearchStarts: number; reactiveSearchStarts: number; simpleSearchStarts: number;
  minimumTtc: number; consumedKj: number; distance: number; travelKj: number; sensorKj: number;
  maxEnergyResidual: number; maxMoietyResidual: number; basalMultiplier: number;
  terminalWindow: { sampledSeconds: number; atpKj: number; bloodKj: number; tissueKj: number; chemicalViable: boolean; damageSeconds: number } | null;
  finalPools: number[]; finalWorld: number[];
}

export interface ForagingCaseOptions { partition?: ForagingPartition; challenge?: ForagingChallenge }
export function createForagingCase(seed: number, arm: ForagingArm, regime: ForagingRegime, options: ForagingCaseOptions = {}) {
  const partition = options.partition ?? 'practice';
  if (options.challenge) assertForagingChallenge(options.challenge);
  const arena = createArena();
  const ledger = new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState);
  const initialPools = [...DEFAULT_POOLS];
  if (options.challenge) initialPools[POOL.PATCH] = options.challenge.patchEnergyKj;
  ledger.initialize(initialPools);
  const metabolism = new Metabolism(ledger, arena.bio); metabolism.initialize();
  const world = new LocalForagingWorld(ledger, metabolism, new Float64Array(FORAGING_WORLD_SLOTS));
  world.initialize(seed, arm, regime, partition, options.challenge);
  return { arena, ledger, metabolism, world };
}

export function runForagingCase(seed: number, arm: ForagingArm, regime: ForagingRegime, seconds: number = FORAGING_PILOT_PROTOCOL.seconds, options: ForagingCaseOptions = {}): ForagingCase {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 2000) throw new RangeError('Foraging horizon must be 1-2000 seconds');
  if (options.challenge && seconds > options.challenge.seconds) throw new Error('Requested case exceeds declared challenge horizon');
  const { ledger, metabolism, world } = createForagingCase(seed, arm, regime, options);
  let maxEnergyResidual = 0, maxMoietyResidual = 0;
  let terminalWindow: ForagingCase['terminalWindow'] = null;
  for (let tick = 0; tick < seconds / FORAGING_WORLD_PARAMETERS.dt; tick++) {
    const wasAlive = metabolism.alive, previousAtp = ledger.value(POOL.ATP), previousBlood = ledger.value(POOL.BLOOD), previousTissue = ledger.value(POOL.TISSUE);
    const previousViable = metabolism.chemistry.viable, previousDamage = metabolism.bio[BIO.DAMAGE];
    world.step();
    if (wasAlive && !metabolism.alive) terminalWindow = { sampledSeconds: tick * FORAGING_WORLD_PARAMETERS.dt,
      atpKj: previousAtp, bloodKj: previousBlood, tissueKj: previousTissue, chemicalViable: previousViable, damageSeconds: previousDamage };
    if (tick % 20 === 19) {
      world.assertValid(); maxEnergyResidual = Math.max(maxEnergyResidual, ledger.residual());
      maxMoietyResidual = Math.max(maxMoietyResidual, metabolism.chemistry.massResidual());
    }
  }
  const s = world.state, b = metabolism.bio, aliveSeconds = Math.min(seconds, b[BIO.ELAPSED]);
  const time = (slot: number) => s[slot] < 0 ? null : s[slot];
  return { seed, arm, regime, seconds, partition: options.partition ?? 'practice', challenge: options.challenge?.id ?? null, alive: metabolism.alive, aliveSeconds,
    deathTime: metabolism.alive ? null : aliveSeconds, liveHypoglycemicSeconds: b[BIO.HYPOGLYCEMIA_TIME],
    deadOrHypoglycemicFraction: Math.min(1, (seconds - aliveSeconds + b[BIO.HYPOGLYCEMIA_TIME]) / seconds),
    firstSearchTime: time(FORAGE.FIRST_SEARCH), firstSearchBlood: time(FORAGE.FIRST_SEARCH) === null ? null : s[FORAGE.FIRST_SEARCH_BLOOD],
    firstTtcSearchTime: time(FORAGE.FIRST_TTC_SEARCH), firstTtcSearchBlood: time(FORAGE.FIRST_TTC_SEARCH) === null ? null : s[FORAGE.FIRST_TTC_BLOOD],
    firstContactTime: time(FORAGE.FIRST_CONTACT), ttcSearchStarts: s[FORAGE.TTC_STARTS], reactiveSearchStarts: s[FORAGE.REACTIVE_STARTS], simpleSearchStarts: s[FORAGE.SIMPLE_STARTS],
    minimumTtc: s[FORAGE.MIN_TTC], consumedKj: s[FORAGE.CONSUMED], distance: s[FORAGE.DISTANCE], travelKj: s[FORAGE.TRAVEL_ENERGY], sensorKj: s[FORAGE.SENSOR_ENERGY],
    maxEnergyResidual, maxMoietyResidual, basalMultiplier: s[FORAGE.BASAL], terminalWindow,
    finalPools: Array.from({ length: 11 }, (_, index) => ledger.value(index)), finalWorld: Array.from(s) };
}

export function runForagingPilot(seeds: readonly number[], seconds: number = FORAGING_PILOT_PROTOCOL.seconds) {
  if (!seeds.length || seeds.length > 120 || new Set(seeds).size !== seeds.length) throw new RangeError('Use 1-120 unique practice seeds');
  seeds.forEach(seed => validateSeed(seed, 'practice'));
  const cases = FORAGING_REGIMES.map(regime => ({ regime, pairs: seeds.map(seed => ({
    seed, intact: runForagingCase(seed, 'intact', regime, seconds), lesion: runForagingCase(seed, 'ttc-lesion', regime, seconds),
    sham: runForagingCase(seed, 'sham', regime, seconds), simple: runForagingCase(seed, 'simple', regime, seconds),
  })) }));
  const differences = cases.map(regime => regime.pairs.map(pair => pair.lesion.deadOrHypoglycemicFraction - pair.intact.deadOrHypoglycemicFraction));
  const raw = differences.map(values => exactPairedWilcoxon(values, 'greater').pValue);
  const adjusted = holmCorrection(raw).adjustedP;
  const summary = cases.map((regime, index) => ({ regime: regime.regime, pairs: seeds.length,
    ttcSpecificInitiations: regime.pairs.filter(pair => pair.intact.ttcSearchStarts > 0).length,
    preDeficitTtcInitiations: regime.pairs.filter(pair => pair.intact.firstTtcSearchBlood !== null && pair.intact.firstTtcSearchBlood > 0.008).length,
    firstSearchEarlierThanLesion: regime.pairs.filter(pair => pair.intact.firstSearchTime !== null && (pair.lesion.firstSearchTime === null || pair.intact.firstSearchTime < pair.lesion.firstSearchTime)).length,
    intactAlive: regime.pairs.filter(pair => pair.intact.alive).length, lesionAlive: regime.pairs.filter(pair => pair.lesion.alive).length,
    simpleAlive: regime.pairs.filter(pair => pair.simple.alive).length,
    intactBetterPrimary: differences[index].filter(value => value > 0).length,
    intactWorsePrimary: differences[index].filter(value => value < 0).length,
    intactBetterThanSimple: regime.pairs.filter(pair => pair.intact.deadOrHypoglycemicFraction < pair.simple.deadOrHypoglycemicFraction).length,
    shamPrimaryExact: regime.pairs.every(pair => pair.intact.deadOrHypoglycemicFraction === pair.sham.deadOrHypoglycemicFraction),
    pRaw: raw[index], pHolm: adjusted[index], dominance: withinPairDominance(differences[index]), medianLowerBound: medianDifferenceLowerBound(differences[index]),
  }));
  return { protocol: FORAGING_PILOT_PROTOCOL, observedSeconds: seconds, seeds: [...seeds], cases, summary,
    acceptance: 'unqualified-practice-pilot', qualification: false,
    limits: ['No held-out seed used; these runs are for development and falsification.',
      'A synthetic 1D ring with local sensing is not a soft hydrostat, learned policy, or ecological validation.',
      'TTC-specific search is an explicit new assay controller; production Simulation and Rust kernel are unchanged.',
      'The simple controller uses the same local senses, speed, metabolic state and energetic price with a conservative reactive threshold.',
      'Sham is the identical abstract controller with a different arm identity, not a size-matched neural lesion.',
      'Wilcoxon statistics are diagnostics; no power or exchangeability claim is inferred from seed count.',
      'Finite food energy is spatially reconciled; chemical precursor mass remains in the existing aggregate chemistry inventory.',
      'Trace amounts below one maximum intake interval remain conserved but inaccessible in a patch.'] };
}
