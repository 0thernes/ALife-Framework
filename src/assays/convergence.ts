/** Offline numerical-budget evaluation. Callers must preregister the contract. */
export type ObservableRule =
  | { kind: 'continuous'; unit: string; absoluteTolerance: number; relativeTolerance: number }
  | { kind: 'horizon'; unit: 's'; horizonSeconds: number; absoluteToleranceSeconds: number }
  | { kind: 'exact'; unit: string }
  | { kind: 'event'; unit: string; maxTimeErrorSeconds: number };
export interface NumericalNormContract {
  id: string;
  baseTickSeconds: number;
  rules: Readonly<Record<string, ObservableRule>>;
}
export interface ConvergencePoint { tick: number; observables: Readonly<Record<string, number>> }
export interface StateTransition { key: string; timeSeconds: number; value: number }
export interface ConvergenceTrace { points: readonly ConvergencePoint[]; transitions?: readonly StateTransition[] }
export interface ObservableComparison {
  name: string; unit: string; kind: ObservableRule['kind'];
  maximumAbsoluteError: number; maximumRawPointwiseRelativeError: number;
  maximumBudgetRatio: number | null; withinBudget: boolean;
  differingSampleCount: number;
  eventSequenceMatches?: boolean;
  maximumEventTimeErrorSeconds?: number | null;
}

function finiteNonnegative(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0) throw new RangeError(`${label} must be finite and nonnegative.`);
}
function validateContract(contract: NumericalNormContract): string[] {
  if (!contract || typeof contract.id !== 'string' || !contract.id.trim()) throw new TypeError('A named prospective numerical contract is required.');
  if (!Number.isFinite(contract.baseTickSeconds) || contract.baseTickSeconds <= 0) throw new RangeError('Base-tick seconds must be positive.');
  const keys = Object.keys(contract.rules ?? {});
  if (!keys.length) throw new TypeError('The numerical contract must cover observables.');
  for (const [name, rule] of Object.entries(contract.rules)) {
    if (!rule || typeof rule.unit !== 'string' || !rule.unit.trim()) throw new TypeError(`Missing units for ${name}.`);
    if (rule.kind === 'continuous') {
      finiteNonnegative(rule.absoluteTolerance, 'Absolute tolerance'); finiteNonnegative(rule.relativeTolerance, 'Relative tolerance');
      if (rule.absoluteTolerance === 0 && rule.relativeTolerance === 0) throw new RangeError('Use exact comparison when both continuous tolerances are zero.');
    } else if (rule.kind === 'horizon') {
      if (rule.unit !== 's' || !Number.isFinite(rule.horizonSeconds) || rule.horizonSeconds <= 0 ||
          !Number.isFinite(rule.absoluteToleranceSeconds) || rule.absoluteToleranceSeconds <= 0) throw new RangeError('Horizon rules require positive seconds and tolerance.');
    } else if (rule.kind === 'event') finiteNonnegative(rule.maxTimeErrorSeconds, 'Event-time tolerance');
    else if (rule.kind !== 'exact') throw new TypeError('Unknown numerical comparison rule.');
  }
  return keys;
}

function validateTrace(trace: ConvergenceTrace, keys: string[], contract: NumericalNormContract): void {
  if (!Array.isArray(trace.points) || trace.points.length < 2 || trace.points[0].tick !== 0) throw new TypeError('A convergence trace must start at tick0 and contain later observations.');
  let previous = -1;
  for (const point of trace.points) {
    if (!Number.isSafeInteger(point.tick) || point.tick <= previous) throw new TypeError('Observation ticks must be strictly increasing nonnegative integers.');
    previous = point.tick;
    if (Object.keys(point.observables).length !== keys.length || keys.some(key => !Object.hasOwn(point.observables, key) || !Number.isFinite(point.observables[key]))) {
      throw new TypeError('Every registered observable must be present and finite; no unregistered or omitted states.');
    }
    for (const key of keys) if (contract.rules[key].kind === 'horizon' && point.observables[key] < 0) throw new RangeError('Horizon observables cannot be negative.');
  }
  const eventKeys = keys.filter(key => contract.rules[key].kind === 'event');
  if (eventKeys.length && !Array.isArray(trace.transitions)) throw new TypeError('Event rules require full-resolution transition logs.');
  let lastTime = -1;
  const current = new Map(eventKeys.map(key => [key, trace.points[0].observables[key]]));
  const endTime = trace.points[trace.points.length - 1].tick * contract.baseTickSeconds;
  for (const event of trace.transitions ?? []) {
    if (!eventKeys.includes(event.key) || !Number.isFinite(event.timeSeconds) || event.timeSeconds < 0 || event.timeSeconds < lastTime || event.timeSeconds > endTime || !Number.isFinite(event.value)) {
      throw new TypeError('Invalid or unregistered state-transition event.');
    }
    if (current.get(event.key) === event.value) throw new TypeError('Transition event did not change the state.');
    current.set(event.key, event.value); lastTime = event.timeSeconds;
  }
  // Ensure event logs explain all recorded category changes rather than supplying
  // an empty log that makes disagreeing sampled states appear equivalent.
  for (const key of eventKeys) {
    const events = (trace.transitions ?? []).filter(event => event.key === key);
    let state = trace.points[0].observables[key], cursor = 0;
    for (const point of trace.points) {
      const seconds = point.tick * contract.baseTickSeconds;
      while (cursor < events.length && events[cursor].timeSeconds <= seconds) state = events[cursor++].value;
      if (state !== point.observables[key]) throw new TypeError('Transition log disagrees with a sampled categorical state.');
    }
  }
}

/**
 * Compare equal observation clocks under an explicit, complete norm contract.
 * Continuous scale is atol_i + rtol_i * max(|reference|, |candidate|).
 * Horizon rules retain raw TTC errors but compare min(TTC, declared horizon).
 * Exact metadata must match. Event states require matching transition sequences
 * with bounded timing differences, not meaningless division by category codes.
 *
 * The returned numerical-budget result is NOT a milestone qualification. The
 * function cannot prove that the contract was preregistered or its tolerances
 * are scientifically justified; the evidence runner must establish both.
 */
export function evaluateConvergence(reference: ConvergenceTrace, candidate: ConvergenceTrace, contract: NumericalNormContract) {
  const keys = validateContract(contract);
  validateTrace(reference, keys, contract); validateTrace(candidate, keys, contract);
  if (reference.points.length !== candidate.points.length || reference.points.some((point, i) => point.tick !== candidate.points[i].tick)) {
    throw new TypeError('Paired convergence traces must use the same observation clock.');
  }
  const comparisons: ObservableComparison[] = keys.map(name => ({ name, unit: contract.rules[name].unit,
    kind: contract.rules[name].kind, maximumAbsoluteError: 0, maximumRawPointwiseRelativeError: 0,
    maximumBudgetRatio: contract.rules[name].kind === 'exact' || contract.rules[name].kind === 'event' ? null : 0,
    withinBudget: true, differingSampleCount: 0 }));
  for (let i = 0; i < reference.points.length; i++) for (const result of comparisons) {
    const x = reference.points[i].observables[result.name], y = candidate.points[i].observables[result.name];
    const absolute = Math.abs(y - x);
    result.maximumAbsoluteError = Math.max(result.maximumAbsoluteError, absolute);
    result.maximumRawPointwiseRelativeError = Math.max(result.maximumRawPointwiseRelativeError, absolute / Math.max(Math.abs(x), 1e-12));
    if (x !== y) result.differingSampleCount++;
    const rule = contract.rules[result.name];
    if (rule.kind === 'exact') result.withinBudget &&= x === y;
    else if (rule.kind === 'continuous' || rule.kind === 'horizon') {
      const scale = rule.kind === 'continuous' ? rule.absoluteTolerance + rule.relativeTolerance * Math.max(Math.abs(x), Math.abs(y)) : rule.absoluteToleranceSeconds;
      const error = rule.kind === 'horizon' ? Math.abs(Math.min(x, rule.horizonSeconds) - Math.min(y, rule.horizonSeconds)) : absolute;
      const ratio = scale === 0 ? (error === 0 ? 0 : Infinity) : error / scale;
      result.maximumBudgetRatio = Math.max(result.maximumBudgetRatio ?? 0, ratio);
      result.withinBudget &&= ratio <= 1;
    }
  }
  for (const result of comparisons) {
    const rule = contract.rules[result.name]; if (rule.kind !== 'event') continue;
    const a = reference.transitions!.filter(event => event.key === result.name), b = candidate.transitions!.filter(event => event.key === result.name);
    const sequenceMatches = reference.points[0].observables[result.name] === candidate.points[0].observables[result.name] &&
      a.length === b.length && a.every((event, i) => event.value === b[i].value);
    const maximumTime = sequenceMatches ? Math.max(0, ...a.map((event, i) => Math.abs(event.timeSeconds - b[i].timeSeconds))) : null;
    result.eventSequenceMatches = sequenceMatches; result.maximumEventTimeErrorSeconds = maximumTime;
    result.withinBudget = sequenceMatches && maximumTime! <= rule.maxTimeErrorSeconds;
    result.maximumBudgetRatio = maximumTime === null ? null : rule.maxTimeErrorSeconds === 0 ? (maximumTime === 0 ? 0 : Infinity) : maximumTime / rule.maxTimeErrorSeconds;
  }
  return { contract: structuredClone(contract), comparisons,
    withinRegisteredNumericalBudget: comparisons.every(row => row.withinBudget),
    maximumRawPointwiseRelativeError: Math.max(...comparisons.map(row => row.maximumRawPointwiseRelativeError)),
    qualification: 'Numerical comparison only; requires independently justified prospective tolerances, performance measurements, invariants and full milestone scope.' };
}
