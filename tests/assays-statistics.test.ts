import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  exactPairedWilcoxon, withinPairDominance, holmCorrection,
  medianDifferenceLowerBound, medianNonInferiority,
  planPairedSignPower, positiveProbabilityFromDominance,
} from '../src/assays/statistics.ts';

test('signed ranks reproduce the published Wilcoxon corn example', () => {
  // SciPy official reference, Wilcoxon (1945) example; expected values independent of this implementation.
  const d = [6, 8, 14, 16, 23, 24, 28, 29, 41, -48, 49, 56, 60, -67, 75];
  const two = exactPairedWilcoxon(d);
  assert.equal(two.statistic, 24);
  assert.equal(two.pValue, 0.041259765625);
  const greater = exactPairedWilcoxon(d, 'greater');
  assert.equal(greater.statistic, 96);
  assert.equal(greater.pValue, 0.0206298828125);
  assert.equal(exactPairedWilcoxon(d.map(v => -v), 'less').pValue, greater.pValue);
});

test('actual tied-rank null agrees with exhaustive enumeration for every sign assignment', () => {
  // Magnitudes [1,1,2,4,4] have fixed average ranks [1.5,1.5,3,4.5,4.5].
  const magnitudes = [1, 1, 2, 4, 4];
  const ranks = [1.5, 1.5, 3, 4.5, 4.5];
  const outcomes: number[] = [];
  for (let mask = 0; mask < 32; mask++) outcomes.push(ranks.reduce((sum, rank, i) => sum + ((mask & (1 << i)) ? rank : 0), 0));
  for (let mask = 0; mask < 32; mask++) {
    const d = magnitudes.map((m, i) => (mask & (1 << i)) ? m : -m);
    d.push(0, -0); // Wilcox omits both zero signs, dominance does not.
    const lower = outcomes.filter(w => w <= outcomes[mask]).length / 32;
    const upper = outcomes.filter(w => w >= outcomes[mask]).length / 32;
    assert.equal(exactPairedWilcoxon(d, 'less').pValue, lower);
    assert.equal(exactPairedWilcoxon(d, 'greater').pValue, upper);
    const result = exactPairedWilcoxon(d);
    assert.equal(result.pValue, Math.min(1, 2 * Math.min(lower, upper)));
    assert.equal(result.nonzeroPairs, 5);
    assert.equal(result.zeroPairs, 2);
    assert.equal(result.tiedMagnitudeGroups, 2);
  }
});

test('120-pair extreme tail retains exact positive count rather than cancellation to zero', () => {
  const values = Array.from({ length: 120 }, (_, i) => i + 1);
  const result = exactPairedWilcoxon(values, 'greater');
  assert.deepEqual(result.exactP, { numerator: '1', denominator: (2n ** 120n).toString() });
  assert.equal(result.pValue, 2 ** -120);
  assert.equal(exactPairedWilcoxon(values).pValue, 2 ** -119);
  assert.equal(exactPairedWilcoxon(values, 'less').pValue, 1);
  assert.equal(exactPairedWilcoxon(new Array(120).fill(1), 'greater').pValue, 2 ** -120);
});

test('degenerate zero pairs and dominance have explicit semantics', () => {
  assert.equal(exactPairedWilcoxon([0, 0, 0]).pValue, 1);
  assert.equal(exactPairedWilcoxon([0, 0, 0]).statistic, 0);
  assert.equal(withinPairDominance([3, 1, -2, 0]), 0.25);
  assert.equal(withinPairDominance([0, 0]), 0);
  const supplied = [3, -1, 0, 2]; const before = [...supplied];
  exactPairedWilcoxon(supplied); assert.deepEqual(supplied, before);
});

test('Holm handles unsorted families, tied p values and step-down monotonicity', () => {
  const result = holmCorrection([0.03, 0.01, 0.04, 0.005]);
  assert.deepEqual(result.sortedIndices, [3, 1, 0, 2]);
  assert.deepEqual(result.adjustedP, [0.06, 0.03, 0.06, 0.02]);
  assert.deepEqual(result.reject, [false, true, false, true]);
  assert.deepEqual(holmCorrection([0.02, 0.02, 1]).adjustedP, [0.06, 0.06, 1]);
  assert.deepEqual(holmCorrection([]).adjustedP, []);
});

test('median lower bound has exact binomial coverage and cannot invent small-sample certainty', () => {
  const interval = medianDifferenceLowerBound([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  // P(Bin(10,.5)<=1)=11/1024; <=2=56/1024 exceeds .05.
  assert.equal(interval.orderStatistic, 2);
  assert.equal(interval.lowerBound, 2);
  assert.equal(interval.guaranteedCoverage, 1013 / 1024);
  assert.equal(interval.estimate, 5.5);
  const small = medianDifferenceLowerBound([5, 5, 5, 5]);
  assert.equal(small.lowerBound, -Infinity);
  assert.equal(small.finiteBound, false);
  assert.equal(small.guaranteedCoverage, 1);
  assert.equal(medianDifferenceLowerBound([5, 5, 5, 5, 5]).lowerBound, 5);
  assert.equal(medianDifferenceLowerBound([Number.MAX_VALUE, Number.MAX_VALUE]).estimate, Number.MAX_VALUE);
  assert.equal(medianDifferenceLowerBound([Number.MIN_VALUE, Number.MIN_VALUE]).estimate, Number.MIN_VALUE);
});

test('non-inferiority uses a preregistered median margin and strict lower-bound comparison', () => {
  const equal = new Array(24).fill(-0.1);
  assert.equal(medianNonInferiority(equal, 0.1).nonInferior, false);
  assert.equal(medianNonInferiority(equal, 0.11).nonInferior, true);
  assert.equal(medianNonInferiority([1, 1], 0.1).conclusion, 'not-established');
  assert.equal(medianNonInferiority(new Array(24).fill(0), 0).nonInferior, false);
});

test('all statistical entry points reject missing/nonfinite/oversized observations and invalid policies', () => {
  for (const bad of [[], [NaN], [Infinity], Array(121).fill(1)]) {
    assert.throws(() => exactPairedWilcoxon(bad));
    assert.throws(() => withinPairDominance(bad));
    assert.throws(() => medianDifferenceLowerBound(bad));
  }
  assert.throws(() => exactPairedWilcoxon([1], 'invalid' as never));
  for (const alpha of [-1, 0, 1, NaN]) {
    assert.throws(() => holmCorrection([0.1], alpha));
    assert.throws(() => medianDifferenceLowerBound([1], alpha));
  }
  for (const p of [-0.1, 1.1, NaN, Infinity]) assert.throws(() => holmCorrection([p]));
  assert.throws(() => medianNonInferiority([1], -0.1));
});

test('exact sign-test power matches all-success and two-extreme hand calculations', () => {
  const one = planPairedSignPower({ positiveProbability: 0.8, alternative: 'greater', familySize: 1, familywiseAlpha: 2 ** -24, minN: 24, maxN: 24 });
  assert.equal(one.upperMin, 24); assert.equal(one.lowerMax, null);
  assert.equal(one.nullRejectionProbability, 2 ** -24);
  assert.equal(one.power, 0.8 ** 24);
  const two = planPairedSignPower({ positiveProbability: 0.8, alternative: 'two-sided', familySize: 1, familywiseAlpha: 2 ** -23, minN: 24, maxN: 24 });
  assert.equal(two.upperMin, 24); assert.equal(two.lowerMax, 0);
  assert.ok(Math.abs(two.power - (0.8 ** 24 + 0.2 ** 24)) < 1e-16);
  assert.equal(two.nullRejectionProbability, 2 ** -23);
});

test('sign-test power agrees with a separately calculated exact binomial tail', () => {
  // Row 24 of Pascal's triangle; K>=17 is a .05 one-sided rejection region.
  const coefficients = [1,24,276,2024,10626,42504,134596,346104,735471,1307504,1961256,2496144,2704156,
    2496144,1961256,1307504,735471,346104,134596,42504,10626,2024,276,24,1];
  const expected = coefficients.slice(17).reduce((sum, c, j) => sum + c * (3 ** (17 + j)), 0) / (4 ** 24);
  const plan = planPairedSignPower({ positiveProbability: 0.75, alternative: 'greater', familySize: 1, minN: 24, maxN: 24 });
  assert.equal(plan.upperMin, 17);
  assert.equal(plan.nullRejectionProbability, 536155 / (2 ** 24));
  assert.equal(plan.power, expected);
  const mirrored = planPairedSignPower({ positiveProbability: 0.25, alternative: 'less', familySize: 1, minN: 24, maxN: 24 });
  assert.equal(mirrored.lowerMax, 7); assert.equal(mirrored.power, expected);
});

test('power planning budgets the whole family and declares insufficient designs instead of forcing 120', () => {
  const large = planPairedSignPower({ positiveProbability: positiveProbabilityFromDominance(0.55), alternative: 'greater', familySize: 25 });
  assert.equal(large.status, 'sufficient'); assert.ok(large.requiredPairs! >= 24 && large.requiredPairs! <= 120);
  assert.ok(large.power >= 0.85);
  assert.ok(large.candidates.slice(0, -1).every(point => point.power < 0.85));
  assert.ok(large.candidates.every(point => point.nullRejectionProbability <= 0.05 / 25));
  const subtle = planPairedSignPower({ positiveProbability: 0.55, alternative: 'two-sided', familySize: 500, desiredPower: 0.85 });
  assert.equal(subtle.status, 'insufficient'); assert.equal(subtle.requiredPairs, null);
  assert.equal(subtle.pairs, 120); assert.ok(subtle.power < 0.85);
  const certainty = planPairedSignPower({ positiveProbability: 1, alternative: 'greater', familySize: 25, desiredPower: 1 });
  assert.equal(certainty.requiredPairs, 24); assert.equal(certainty.power, 1);
});

test('power plan validation rejects unjustified direction, invalid family and out-of-scope sample sizes', () => {
  const valid = { positiveProbability: 0.75, alternative: 'greater' as const, familySize: 25 };
  for (const change of [
    { positiveProbability: NaN }, { positiveProbability: 1.1 }, { positiveProbability: 0.5 }, { positiveProbability: 0.4 },
    { familySize: 0 }, { familySize: 1.5 }, { minN: 23 }, { maxN: 121 }, { minN: 60, maxN: 30 },
    { desiredPower: 0 }, { desiredPower: 1.1 }, { familywiseAlpha: 0 },
  ]) assert.throws(() => planPairedSignPower({ ...valid, ...change }));
  assert.equal(positiveProbabilityFromDominance(0.5), 0.75);
  assert.throws(() => positiveProbabilityFromDominance(1.1));
});
