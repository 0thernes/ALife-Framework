/** Allocating, offline assay statistics. Never call these functions in tick(). */
export type Alternative = 'two-sided' | 'greater' | 'less';

export interface SignedRankResult {
  method: 'exact-conditional-sign-randomization';
  alternative: Alternative;
  zeroMethod: 'wilcox';
  pairs: number;
  nonzeroPairs: number;
  zeroPairs: number;
  tiedMagnitudeGroups: number;
  positiveRankSum: number;
  negativeRankSum: number;
  statistic: number;
  pValue: number;
  exactP: { numerator: string; denominator: string };
}

function finitePairs(values: readonly number[]): void {
  if (!Array.isArray(values) || values.length < 1 || values.length > 120) {
    throw new RangeError('An assay requires 1–120 paired differences.');
  }
  for (const value of values) if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new TypeError('Every paired difference must be finite.');
  }
}

function validAlpha(alpha: number): void {
  if (!Number.isFinite(alpha) || alpha <= 0 || alpha >= 1) throw new RangeError('alpha must be in (0, 1).');
}

/**
 * Exact conditional signed-rank test of d = intact - control.
 * Under H0, nonzero signs must be independent fair signs conditional on magnitudes
 * (e.g. independent differences symmetric about zero, or a justified paired
 * randomization design). Mere median-zero without symmetry is insufficient.
 *
 * Zeros are discarded before ranking (Wilcox convention). Equal absolute JS
 * numbers receive average ranks; no data-dependent rounding or tie tolerance is
 * applied. DP enumerates the actual tied-rank sign distribution, not an untied
 * lookup table. Two-sided p = min(1, 2 min(P(W+ <= w), P(W+ >= w))).
 */
export function exactPairedWilcoxon(
  differences: readonly number[], alternative: Alternative = 'two-sided',
): SignedRankResult {
  finitePairs(differences);
  if (!['two-sided', 'greater', 'less'].includes(alternative)) throw new RangeError('Unknown alternative.');
  const values = differences.filter(value => value !== 0).map(value => ({ value, magnitude: Math.abs(value), rank2: 0 }));
  values.sort((a, b) => a.magnitude - b.magnitude);
  let tiedMagnitudeGroups = 0;
  for (let start = 0; start < values.length;) {
    let end = start + 1;
    while (end < values.length && values[end].magnitude === values[start].magnitude) end++;
    if (end - start > 1) tiedMagnitudeGroups++;
    // Twice the average of one-based ranks start+1 through end.
    const rank2 = start + 1 + end;
    for (let i = start; i < end; i++) values[i].rank2 = rank2;
    start = end;
  }
  const totalRank2 = values.length * (values.length + 1);
  const counts: bigint[] = Array.from({ length: totalRank2 + 1 }, () => 0n);
  counts[0] = 1n;
  let reachable = 0;
  let observed2 = 0;
  for (const item of values) {
    for (let sum = reachable; sum >= 0; sum--) counts[sum + item.rank2] += counts[sum];
    reachable += item.rank2;
    if (item.value > 0) observed2 += item.rank2;
  }
  const denominator = 1n << BigInt(values.length);
  let lower = 0n;
  let upper = 0n;
  for (let i = 0; i <= totalRank2; i++) {
    if (i <= observed2) lower += counts[i];
    if (i >= observed2) upper += counts[i];
  }
  let numerator = alternative === 'less' ? lower : alternative === 'greater' ? upper : 2n * (lower < upper ? lower : upper);
  if (numerator > denominator) numerator = denominator;
  const positiveRankSum = observed2 / 2;
  const negativeRankSum = (totalRank2 - observed2) / 2;
  return {
    method: 'exact-conditional-sign-randomization', alternative, zeroMethod: 'wilcox',
    pairs: differences.length, nonzeroPairs: values.length, zeroPairs: differences.length - values.length,
    tiedMagnitudeGroups, positiveRankSum, negativeRankSum,
    statistic: alternative === 'two-sided' ? Math.min(positiveRankSum, negativeRankSum) : positiveRankSum,
    pValue: Number(numerator) / Number(denominator),
    exactP: { numerator: numerator.toString(), denominator: denominator.toString() },
  };
}

/** (positive - negative) / all pairs. Zero differences remain in the denominator. */
export function withinPairDominance(differences: readonly number[]): number {
  finitePairs(differences);
  let signed = 0;
  for (const value of differences) signed += value > 0 ? 1 : value < 0 ? -1 : 0;
  return signed / differences.length;
}

/** Holm step-down FWER correction; output order matches input order. */
export function holmCorrection(pValues: readonly number[], alpha = 0.05): {
  adjustedP: number[]; reject: boolean[]; sortedIndices: number[]; alpha: number; familySize: number;
} {
  validAlpha(alpha);
  if (!Array.isArray(pValues)) throw new TypeError('pValues must be an array.');
  for (const p of pValues) if (!Number.isFinite(p) || p < 0 || p > 1) throw new RangeError('p-values must be in [0, 1].');
  const sortedIndices = pValues.map((_, i) => i).sort((a, b) => pValues[a] - pValues[b] || a - b);
  const adjustedP = new Array<number>(pValues.length);
  let running = 0;
  sortedIndices.forEach((index, rank) => {
    running = Math.max(running, Math.min(1, (pValues.length - rank) * pValues[index]));
    adjustedP[index] = running;
  });
  return { adjustedP, reject: adjustedP.map(p => p <= alpha), sortedIndices, alpha, familySize: pValues.length };
}

export interface MedianLowerBound {
  estimate: number;
  lowerBound: number;
  confidence: number;
  guaranteedCoverage: number;
  orderStatistic: number;
  finiteBound: boolean;
  pairs: number;
  method: 'exact-binomial-order-statistic';
}

/**
 * Distribution-free one-sided confidence interval [lowerBound, +Infinity) for
 * the population median of independent, identically distributed differences.
 * No symmetry is needed. Ties/atoms give conservative coverage. Choose the
 * largest k with P(Binomial(n, .5) <= k-1) <= alpha, then use X_(k).
 * k=0 means -Infinity: the sample cannot supply a finite bound at this level.
 * This is a median-difference bound, NOT a mean or dominance confidence bound.
 */
export function medianDifferenceLowerBound(differences: readonly number[], alpha = 0.05): MedianLowerBound {
  finitePairs(differences); validAlpha(alpha);
  const sorted = [...differences].sort((a, b) => a - b);
  const n = sorted.length;
  const denominator = 1n << BigInt(n);
  let choose = 1n;
  let tail = 0n;
  let acceptedTail = 0n;
  let k = 0;
  for (let j = 0; j < n; j++) {
    tail += choose;
    if (Number(tail) / Number(denominator) <= alpha) { k = j + 1; acceptedTail = tail; }
    else break;
    choose = choose * BigInt(n - j) / BigInt(j + 1);
  }
  // Avoid both large-value overflow and needless subnormal underflow.
  const lo = sorted[Math.floor((n - 1) / 2)], hi = sorted[Math.floor(n / 2)];
  const estimate = n % 2 ? lo : lo <= 0 && hi >= 0 ? lo / 2 + hi / 2 : lo + (hi - lo) / 2;
  return {
    estimate, lowerBound: k ? sorted[k - 1] : -Infinity,
    confidence: 1 - alpha, guaranteedCoverage: 1 - Number(acceptedTail) / Number(denominator),
    orderStatistic: k, finiteBound: k > 0, pairs: n, method: 'exact-binomial-order-statistic',
  };
}

/** Positive margin is an allowed decline in the same units as d=intact-control. */
export function medianNonInferiority(differences: readonly number[], margin: number, alpha = 0.05): MedianLowerBound & {
  margin: number; threshold: number; nonInferior: boolean; conclusion: 'noninferior' | 'not-established';
} {
  if (!Number.isFinite(margin) || margin < 0) throw new RangeError('The non-inferiority margin must be finite and nonnegative.');
  const interval = medianDifferenceLowerBound(differences, alpha);
  const nonInferior = interval.finiteBound && interval.lowerBound > -margin;
  return { ...interval, margin, threshold: -margin, nonInferior, conclusion: nonInferior ? 'noninferior' : 'not-established' };
}

export interface SignPowerOptions {
  /** Assumed P(intact-control > 0), for independent pairs with no zero differences. */
  positiveProbability: number;
  alternative: Alternative;
  familySize: number;
  familywiseAlpha?: number;
  desiredPower?: number;
  minN?: number;
  maxN?: number;
}
export interface SignPowerPoint {
  pairs: number;
  power: number;
  nullRejectionProbability: number;
  /** Reject K <= lowerMax and/or K >= upperMin; null means that tail is unused. */
  lowerMax: number | null;
  upperMin: number | null;
}
export interface SignPowerPlan extends SignPowerPoint {
  design: 'exact-binomial-sign-test';
  assumption: 'independent-pairs-with-no-zero-differences';
  status: 'sufficient' | 'insufficient';
  requiredPairs: number | null;
  positiveProbability: number;
  alternative: Alternative;
  familySize: number;
  familywiseAlpha: number;
  perContrastAlpha: number;
  desiredPower: number;
  minN: number;
  maxN: number;
  candidates: SignPowerPoint[];
}

/** Only under a no-zero-difference model does delta_pair = 2 P(d>0) - 1. */
export function positiveProbabilityFromDominance(dominance: number): number {
  if (!Number.isFinite(dominance) || dominance < -1 || dominance > 1) throw new RangeError('No-tie paired dominance must be in [-1, 1].');
  return (dominance + 1) / 2;
}

/**
 * Exact sign-test design with conservative alpha_FWER / familySize budgeting.
 * This calculates binomial power, NOT signed-rank power. It is valid only under
 * the supplied independent, no-zero alternative P(d>0); effect uncertainty and
 * sample attrition require separate preregistered allowances.
 * Search every n because discrete-test power need not grow monotonically.
 */
export function planPairedSignPower(options: SignPowerOptions): SignPowerPlan {
  const { positiveProbability: p, alternative, familySize } = options;
  const familywiseAlpha = options.familywiseAlpha ?? 0.05;
  const desiredPower = options.desiredPower ?? 0.85;
  const minN = options.minN ?? 24, maxN = options.maxN ?? 120;
  validAlpha(familywiseAlpha);
  if (!Number.isFinite(desiredPower) || desiredPower <= 0 || desiredPower > 1) throw new RangeError('Desired power must be in (0, 1].');
  if (!Number.isSafeInteger(familySize) || familySize < 1) throw new RangeError('Family size must be a positive safe integer.');
  if (!Number.isInteger(minN) || !Number.isInteger(maxN) || minN < 24 || maxN > 120 || minN > maxN) {
    throw new RangeError('Power planning requires 24 <= minN <= maxN <= 120.');
  }
  if (!Number.isFinite(p) || p < 0 || p > 1) throw new RangeError('Positive probability must be in [0, 1].');
  if (!['less', 'greater', 'two-sided'].includes(alternative)) throw new RangeError('Unknown power-plan alternative.');
  if ((alternative === 'greater' && p <= 0.5) || (alternative === 'less' && p >= 0.5) || p === 0.5) {
    throw new RangeError('The declared alternative must have an effect in its preregistered direction.');
  }
  const perContrastAlpha = familywiseAlpha / familySize;
  const tailAlpha = perContrastAlpha / (alternative === 'two-sided' ? 2 : 1);
  const candidates: SignPowerPoint[] = [];
  for (let n = minN; n <= maxN; n++) {
    const denominator = 1n << BigInt(n);
    const coefficients: bigint[] = [1n];
    for (let k = 1; k <= n; k++) coefficients.push(coefficients[k - 1] * BigInt(n - k + 1) / BigInt(k));
    let cumulative = 0n;
    let lowerCritical = -1;
    for (let k = 0; k <= n; k++) {
      cumulative += coefficients[k];
      if (Number(cumulative) / Number(denominator) <= tailAlpha) lowerCritical = k;
      else break;
    }
    const lowerMax = alternative !== 'greater' && lowerCritical >= 0 ? lowerCritical : null;
    const upperMin = alternative !== 'less' && lowerCritical >= 0 ? n - lowerCritical : null;
    let power = 0, compensation = 0;
    let nullCount = 0n;
    for (let k = 0; k <= n; k++) {
      if ((lowerMax !== null && k <= lowerMax) || (upperMin !== null && k >= upperMin)) {
        nullCount += coefficients[k];
        const probability = Number(coefficients[k]) * (p ** k) * ((1 - p) ** (n - k));
        const adjusted = probability - compensation;
        const sum = power + adjusted;
        compensation = (sum - power) - adjusted;
        power = sum;
      }
    }
    const point: SignPowerPoint = {
      pairs: n, power: Math.max(0, Math.min(1, power)),
      nullRejectionProbability: Number(nullCount) / Number(denominator), lowerMax, upperMin,
    };
    candidates.push(point);
    if (point.power >= desiredPower || n === maxN) {
      const sufficient = point.power >= desiredPower;
      return {
        ...point, design: 'exact-binomial-sign-test', assumption: 'independent-pairs-with-no-zero-differences',
        status: sufficient ? 'sufficient' : 'insufficient', requiredPairs: sufficient ? n : null,
        positiveProbability: p, alternative, familySize, familywiseAlpha, perContrastAlpha,
        desiredPower, minN, maxN, candidates,
      };
    }
  }
  throw new Error('Unreachable validated power range.');
}
