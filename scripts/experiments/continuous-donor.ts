/** Experimental exact solution for a constant-rate, nonnegative donor balance.
 * Units: inventory kJ, rates kJ/s, time s. Outflows are priority-ordered only
 * after the donor reaches zero; while positive, every requested rate operates.
 */
export interface DonorSolution {
  finalInventory: number;
  depletionSeconds: number | null;
  netRateBeforeDepletion: number;
}

export function solveContinuousDonor(initial: number, inflowRate: number, outflowRates: ArrayLike<number>,
  seconds: number, integratedOutflows: Float64Array, solution: DonorSolution): void {
  if (!Number.isFinite(initial) || initial < 0 || !Number.isFinite(inflowRate) || inflowRate < 0 ||
      !Number.isFinite(seconds) || seconds <= 0 || seconds > 1 || !Number.isInteger(outflowRates.length) ||
      outflowRates.length < 1 || outflowRates.length > 8 || integratedOutflows.length !== outflowRates.length) throw new RangeError('Invalid continuous donor problem');
  let total = 0;
  for (let i = 0; i < outflowRates.length; i++) {
    if (!Number.isFinite(outflowRates[i]) || outflowRates[i] < 0) throw new RangeError('Invalid donor outflow rate');
    total += outflowRates[i];
  }
  const net = inflowRate - total, available = initial + inflowRate * seconds;
  if (!Number.isFinite(total) || !Number.isFinite(available)) throw new RangeError('Continuous donor arithmetic overflow');
  const depletes = net < 0 && initial <= -net * seconds;
  const positiveSeconds = depletes ? initial / -net : seconds;
  let remainingInflow = inflowRate;
  for (let i = 0; i < outflowRates.length; i++) {
    const afterZeroRate = Math.min(outflowRates[i], remainingInflow);
    integratedOutflows[i] = outflowRates[i] * positiveSeconds + afterZeroRate * (seconds - positiveSeconds);
    remainingInflow -= afterZeroRate;
  }
  solution.finalInventory = depletes ? 0 : initial + net * seconds;
  solution.depletionSeconds = depletes ? positiveSeconds : null;
  solution.netRateBeforeDepletion = net;
}

/** Exact measure of t in [0,seconds] for which max(0,initial+net*t)<threshold. */
export function durationBelow(initial: number, net: number, seconds: number, threshold: number): number {
  if (![initial, net, seconds, threshold].every(Number.isFinite) || initial < 0 || seconds < 0 || threshold < 0) throw new RangeError('Invalid threshold path');
  if (threshold === 0 || seconds === 0) return 0;
  if (net === 0) return initial < threshold ? seconds : 0;
  if (net < 0) return Math.max(0, Math.min(seconds, seconds - (initial - threshold) / -net));
  return Math.max(0, Math.min(seconds, (threshold - initial) / net));
}

/** Integrate damage'=1 while below threshold, else -recoveryRate (floor zero).
 * Returns exact hit time of the damage boundary, or null if no hit occurs.
 */
export function advanceThresholdDamage(initialInventory: number, net: number, seconds: number, threshold: number,
  initialDamage: number, boundary: number, recoveryRate: number, output: { damage: number; hitSeconds: number | null }): void {
  if (!Number.isFinite(initialDamage) || initialDamage < 0 || !Number.isFinite(boundary) || boundary <= 0 ||
      !Number.isFinite(recoveryRate) || recoveryRate < 0) throw new RangeError('Invalid damage state');
  const bad = durationBelow(initialInventory, net, seconds, threshold);
  const safe = seconds - bad;
  // Trial maps used by event localization must continue the virtual damage
  // path after a crossing. Freezing it at the boundary can make extrapolation
  // erase the crossing. The caller applies irreversible death at the hit time.
  const alreadyHit = initialDamage >= boundary;
  if (net < 0) {
    const atOnset = Math.max(0, initialDamage - recoveryRate * safe);
    output.damage = atOnset + bad;
    output.hitSeconds = output.damage >= boundary ? safe + boundary - atOnset : null;
  } else {
    output.hitSeconds = initialDamage + bad >= boundary ? boundary - initialDamage : null;
    output.damage = Math.max(0, initialDamage + bad - recoveryRate * safe);
  }
  if (alreadyHit) output.hitSeconds = 0;
}
