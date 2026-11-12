import { REACHABLE_FORAGING_CHALLENGE, assertForagingChallenge } from './foraging-budget.ts';
import { runForagingCase } from './foraging.ts';
import { validateSeed } from '../core/seeds.ts';
import { exactPairedWilcoxon, withinPairDominance, medianDifferenceLowerBound } from './statistics.ts';

export const FORAGING_DEVELOPMENT_PROTOCOL = Object.freeze({
  id: 'feasible-local-foraging-development/v1', partition: 'tuning', challenge: REACHABLE_FORAGING_CHALLENGE,
  declaration: 'Parameters and budget declared before running Tuning seeds2000–2023. This corrects the prior challenge feasibility failure without changing controller thresholds, sensors, motor efficiency, physiology, or competent simple policy.',
  primaryContrast: 'TTC lesion minus intact dead-or-hypoglycemic fraction; one exploratory contrast, no release acceptance',
  secondary: 'Pre-reactive search initiation, earlier contact, competent simple comparison, energy/moiety closure',
});

export function runForagingDevelopment(seeds: readonly number[]) {
  if (!seeds.length || seeds.length > 120 || new Set(seeds).size !== seeds.length) throw new Error('Use 1–120 unique Tuning seeds');
  seeds.forEach(seed => validateSeed(seed, 'tuning'));
  const challenge = REACHABLE_FORAGING_CHALLENGE, preflight = assertForagingChallenge(challenge);
  const options = { partition: 'tuning', challenge } as const;
  const cases = seeds.map(seed => ({ seed,
    intact: runForagingCase(seed, 'intact', 'scarcity-load', challenge.seconds, options),
    lesion: runForagingCase(seed, 'ttc-lesion', 'scarcity-load', challenge.seconds, options),
    sham: runForagingCase(seed, 'sham', 'scarcity-load', challenge.seconds, options),
    simple: runForagingCase(seed, 'simple', 'scarcity-load', challenge.seconds, options),
  }));
  const differences = cases.map(pair => pair.lesion.deadOrHypoglycemicFraction - pair.intact.deadOrHypoglycemicFraction);
  const summary = {
    pairs: seeds.length, intactAlive: cases.filter(pair => pair.intact.alive).length, lesionAlive: cases.filter(pair => pair.lesion.alive).length,
    simpleAlive: cases.filter(pair => pair.simple.alive).length,
    ttcSpecificInitiations: cases.filter(pair => pair.intact.ttcSearchStarts > 0).length,
    preDeficitTtcInitiations: cases.filter(pair => pair.intact.firstTtcSearchBlood !== null && pair.intact.firstTtcSearchBlood > 0.008).length,
    firstSearchEarlierThanLesion: cases.filter(pair => pair.intact.firstSearchTime !== null && (pair.lesion.firstSearchTime === null || pair.intact.firstSearchTime < pair.lesion.firstSearchTime)).length,
    earlierContactThanLesion: cases.filter(pair => pair.intact.firstContactTime !== null && (pair.lesion.firstContactTime === null || pair.intact.firstContactTime < pair.lesion.firstContactTime)).length,
    intactBetterPrimary: differences.filter(value => value > 0).length, intactWorsePrimary: differences.filter(value => value < 0).length,
    intactBetterThanSimple: cases.filter(pair => pair.intact.deadOrHypoglycemicFraction < pair.simple.deadOrHypoglycemicFraction).length,
    shamPrimaryExact: cases.every(pair => pair.intact.deadOrHypoglycemicFraction === pair.sham.deadOrHypoglycemicFraction),
    pRaw: exactPairedWilcoxon(differences, 'greater').pValue, dominance: withinPairDominance(differences), medianLowerBound: medianDifferenceLowerBound(differences),
  };
  return { protocol: FORAGING_DEVELOPMENT_PROTOCOL, preflight, seeds: [...seeds], cases, summary,
    acceptance: 'unqualified-tuning-development', qualification: false,
    limits: ['No held-out seeds consumed. This development run cannot promote a release claim.',
      'Budget and neighboring-patch timing checks are necessary scale screens, not proofs of uptake, viable chemistry or dynamic food access.',
      'The horizon, geometry and finite endowment changed prospectively; prior practice failures remain in their original receipts.',
      'Both TTC contributions are absent from the competent simple baseline. No baseline controller is deprived of local senses or normal reactive action.',
      'An injected-signal unit test proves action wiring only. Natural pre-deficit initiation and beneficial outcome are reported separately.'] };
}
