/** Offline, preregistered-family analysis. This module never promotes a model. */
import { exactPairedWilcoxon, holmCorrection, medianNonInferiority, withinPairDominance } from './statistics.ts';
import type { Alternative } from './statistics.ts';

export const CONTROL_ROLES = ['targeted-lesion', 'sham-lesion', 'passive-body', 'shuffled', 'competent-simple'] as const;
export type ControlRole = typeof CONTROL_ROLES[number];
export type AnalysisStatus = 'criteria-met' | 'criteria-not-met' | 'inconclusive';
export interface FamilyDefinition {
  id: string; sourceSha256: string; itemIds: readonly string[];
  constraints?: readonly { id: string; minimumPairs: number; requiredControls: readonly ControlRole[] }[];
}
export interface SourceChecklistItem { id: string; suite_id: string; min_paired_seeds: number; fwer_family_size: number; control_arms: string }
export interface Contrast {
  metric: string; units: string; control: string;
  /** Multiplication by -1 makes a lower-is-better endpoint a benefit. */
  benefitSign: 1 | -1;
}
export interface PrimaryContrast extends Contrast {
  alternative: 'greater' | 'two-sided'; minDominance: number;
}
export type Guardrail =
  | { id: string; kind: 'all-pairs-range'; arm: string; metric: string; units: string; min: number; max: number }
  | ({ id: string; kind: 'median-noninferiority'; margin: number; alpha: number } & Contrast)
  | ({ id: string; kind: 'paired-superiority'; alpha: number; minDominance: number } & Contrast);
export interface PowerDeclaration {
  /** Metadata for an independently reviewed planning receipt, not a power calculation. */
  receiptSha256: string; method: string; assumptions: string;
  pairs: number; familySize: number; perContrastAlpha: number;
  powerLowerBound: number; targetPower: number;
}
export interface ItemPlan {
  id: string; pairs: number; pairIds: readonly string[];
  primary: PrimaryContrast;
  controls: readonly ({ role: ControlRole; arm: string; guardrailIds: readonly string[] }
    | { role: ControlRole; notApplicable: string })[];
  guardrails: readonly Guardrail[];
  anchors: readonly { arm: string; executableSourceSha256: string; configurationSha256: string }[];
  power: PowerDeclaration;
  /** The measurement/rounding rule must be set by the runner before observation. */
  measurementRule: string;
}
export interface FamilyPlan {
  schema: 1; id: string; sourceSha256: string; preregistrationSha256: string;
  executableSourceSha256: string; configurationSha256: string;
  alpha: number; items: readonly ItemPlan[];
}
export interface PairedObservation {
  pairId: string;
  /** Missing values are explicit nulls. Missing fields are also incomplete, never zeros. */
  arms: Readonly<Record<string, Readonly<Record<string, number | null>>>>;
}
export interface ItemObservation { id: string; pairs: readonly PairedObservation[] }

const SHA = /^[a-f0-9]{64}$/;
function text(value: unknown, label: string): asserts value is string {
  if (typeof value !== 'string' || !value.trim() || value.length > 4096) throw new TypeError(`Invalid ${label}`);
}
function hash(value: unknown): void { if (typeof value !== 'string' || !SHA.test(value)) throw new TypeError('Expected a SHA-256 digest'); }
function finite(value: unknown): asserts value is number { if (typeof value !== 'number' || !Number.isFinite(value)) throw new TypeError('Expected finite numeric data'); }
function alpha(value: number): void { finite(value); if (value <= 0 || value > .05) throw new RangeError('Alpha must be in (0,.05]'); }
function dominance(value: number): void { finite(value); if (value < .33 || value > 1) throw new RangeError('Dominance threshold must be in [.33,1]'); }
function unique(values: readonly string[], label: string): void {
  if (!Array.isArray(values)) throw new TypeError(`${label} must be an array`);
  values.forEach(v => text(v, label));
  if (new Set(values).size !== values.length) throw new Error(`Duplicate ${label}`);
}
function sameRoster(actual: readonly string[], expected: readonly string[], label: string): void {
  unique(actual, label); unique(expected, label);
  if (actual.length !== expected.length || actual.some(v => !expected.includes(v))) throw new Error(`Incomplete or unknown ${label}`);
}
function contrast(c: Contrast): void {
  text(c.metric, 'metric'); text(c.units, 'units'); text(c.control, 'control arm');
  if (c.control === 'intact') throw new Error('A contrast cannot compare intact with itself');
  if (c.benefitSign !== 1 && c.benefitSign !== -1) throw new RangeError('Benefit direction must be +1 or -1');
}
function usesArm(g: Guardrail, arm: string): boolean { return g.kind === 'all-pairs-range' ? g.arm === arm : g.control === arm; }

/** Caller verifies the actual file digest. Source rosters and mandatory arms are not inferred from outcomes. */
export function familyDefinitionFromSource(checks: readonly SourceChecklistItem[], sourceSha256: string, suiteId: string): FamilyDefinition {
  hash(sourceSha256); text(suiteId, 'suite ID');
  unique(checks.map(c => c.id), 'source checklist ID');
  const rows = checks.filter(c => c.suite_id === suiteId);
  if (!rows.length) throw new Error('Unknown source suite');
  const roleLabels: Record<string, ControlRole | 'intact'> = {
    'Intact': 'intact', 'Passive-Body (0-Brain)': 'passive-body', 'Shuffled-Stream': 'shuffled',
    'Targeted-Lesion': 'targeted-lesion', 'Size-Matched-Sham': 'sham-lesion', 'Competent Simple': 'competent-simple',
  };
  const constraints = rows.map(row => {
    if (row.fwer_family_size !== rows.length) throw new Error('Source family size disagrees with its complete roster');
    if (!Number.isInteger(row.min_paired_seeds) || row.min_paired_seeds < 24 || row.min_paired_seeds > 120) throw new Error('Unsupported source sample minimum');
    text(row.control_arms, 'source control arms');
    const roles = row.control_arms.split('|').map(label => {
      const key = label.trim();
      if (!Object.hasOwn(roleLabels, key)) throw new Error('Unrecognized source control label requires explicit reconciliation');
      return roleLabels[key];
    });
    unique(roles, 'source control role');
    if (!roles.includes('intact')) throw new Error('Source suite has no intact arm');
    return { id: row.id, minimumPairs: row.min_paired_seeds, requiredControls: roles.filter((r): r is ControlRole => r !== 'intact') };
  });
  return { id: suiteId, sourceSha256, itemIds: rows.map(r => r.id), constraints };
}

/** Validates an entire prespecified roster, never the subset that happened to pass. */
export function validateFamilyPlan(definition: FamilyDefinition, plan: FamilyPlan): void {
  text(definition.id, 'family ID'); hash(definition.sourceSha256);
  unique(definition.itemIds, 'source item');
  if (!definition.itemIds.length || definition.itemIds.length > 825) throw new RangeError('Invalid family size');
  if (plan.schema !== 1 || plan.id !== definition.id || plan.sourceSha256 !== definition.sourceSha256) throw new Error('Plan does not match its source family');
  hash(plan.preregistrationSha256); hash(plan.executableSourceSha256); hash(plan.configurationSha256); alpha(plan.alpha);
  sameRoster(plan.items.map(i => i.id), definition.itemIds, 'family item roster');
  if (definition.constraints) sameRoster(definition.constraints.map(c => c.id), definition.itemIds, 'source constraints');
  for (const item of plan.items) {
    if (!Number.isInteger(item.pairs) || item.pairs < 24 || item.pairs > 120) throw new RangeError('Each item requires24–120 prespecified pairs');
    unique(item.pairIds, 'pair ID');
    if (item.pairIds.length !== item.pairs) throw new Error('Pair roster does not match sample size');
    text(item.measurementRule, 'measurement rule'); contrast(item.primary); dominance(item.primary.minDominance);
    if (!['greater', 'two-sided'].includes(item.primary.alternative)) throw new Error('Primary direction must test a declared benefit');
    unique(item.guardrails.map(g => g.id), 'guardrail ID');
    for (const g of item.guardrails) {
      if (g.kind === 'all-pairs-range') {
        text(g.arm, 'range arm'); text(g.metric, 'metric'); text(g.units, 'units'); finite(g.min); finite(g.max);
        if (g.min > g.max) throw new RangeError('Inverted guardrail range');
      } else if (g.kind === 'median-noninferiority') {
        contrast(g); finite(g.margin); alpha(g.alpha);
        if (g.margin < 0) throw new RangeError('Negative non-inferiority margin');
      } else if (g.kind === 'paired-superiority') { contrast(g); alpha(g.alpha); dominance(g.minDominance); }
      else throw new Error('Unknown guardrail kind');
    }
    sameRoster(item.controls.map(c => c.role), CONTROL_ROLES, 'control-role roster');
    const constraint = definition.constraints?.find(c => c.id === item.id);
    if (constraint) {
      if (!Number.isInteger(constraint.minimumPairs) || constraint.minimumPairs < 24 || constraint.minimumPairs > 120 || item.pairs < constraint.minimumPairs) throw new Error('Declared sample size is below the source minimum');
      unique(constraint.requiredControls, 'required control');
      for (const role of constraint.requiredControls) {
        if (!CONTROL_ROLES.includes(role) || !item.controls.some(c => c.role === role && 'arm' in c)) throw new Error('Mandatory source control cannot be marked inapplicable');
      }
    }
    const arms: string[] = [];
    for (const c of item.controls) {
      if ('notApplicable' in c) {
        text(c.notApplicable, 'control applicability rationale');
        if ('arm' in c || 'guardrailIds' in c) throw new Error('Ambiguous control applicability');
        continue;
      }
      text(c.arm, 'control arm'); if (c.arm === 'intact') throw new Error('Control arm aliases intact');
      arms.push(c.arm); unique(c.guardrailIds, 'control guardrail ID');
      if (!c.guardrailIds.length && c.arm !== item.primary.control) throw new Error('Applicable secondary control has no conjunctive guardrail');
      for (const id of c.guardrailIds) {
        const guard = item.guardrails.find(g => g.id === id);
        if (!guard || !usesArm(guard, c.arm)) throw new Error('Control guardrail does not assess its arm');
      }
    }
    unique(arms, 'control arm');
    if (!arms.includes(item.primary.control)) throw new Error('Primary control is not an applicable control arm');
    for (const anchor of item.anchors) { text(anchor.arm, 'anchor arm'); hash(anchor.executableSourceSha256); hash(anchor.configurationSha256); }
    const available = ['intact', ...arms, ...item.anchors.map(a => a.arm)];
    unique(available, 'declared arm');
    // An anchor is a separate, explicitly declared paired arm, never a magic floor constant.
    for (const g of item.guardrails) if (!available.includes(g.kind === 'all-pairs-range' ? g.arm : g.control)) {
      throw new Error('Guardrail references an undeclared arm');
    }
    const metricUnits = new Map<string, string>();
    for (const endpoint of [item.primary, ...item.guardrails]) {
      if (metricUnits.has(endpoint.metric) && metricUnits.get(endpoint.metric) !== endpoint.units) throw new Error('The same metric has inconsistent units');
      metricUnits.set(endpoint.metric, endpoint.units);
    }
    const p = item.power; hash(p.receiptSha256); text(p.method, 'power method'); text(p.assumptions, 'power assumptions');
    if (p.pairs !== item.pairs || p.familySize !== plan.items.length || p.perContrastAlpha !== plan.alpha / plan.items.length) throw new Error('Power declaration differs from the locked family design');
    finite(p.powerLowerBound); finite(p.targetPower);
    if (p.powerLowerBound < 0 || p.powerLowerBound > 1 || p.targetPower < .85 || p.targetPower > 1) throw new RangeError('Invalid declared power');
  }
}

function value(row: PairedObservation, arm: string, metric: string): number | null {
  if (!Object.hasOwn(row.arms, arm) || !Object.hasOwn(row.arms[arm], metric)) return null;
  return row.arms[arm][metric];
}
function differences(rows: readonly PairedObservation[], c: Contrast): number[] | null {
  const result: number[] = [];
  for (const row of rows) {
    const a = value(row, 'intact', c.metric), b = value(row, c.control, c.metric);
    if (a === null || b === null) return null;
    const d = c.benefitSign * (a - b); finite(d); result.push(d);
  }
  return result;
}
/** For H0 median(d)<=threshold, P(d>threshold)<=1/2. Ties remain nonsuccesses. */
function medianThresholdP(ds: readonly number[], threshold: number) {
  const successes = ds.filter(d => d > threshold).length, n = ds.length;
  let choose = 1n, numerator = 0n;
  for (let k = 0; k <= n; k++) {
    if (k >= successes) numerator += choose;
    if (k < n) choose = choose * BigInt(n - k) / BigInt(k + 1);
  }
  const denominator = 1n << BigInt(n);
  return { pValue: Number(numerator) / Number(denominator), successes, pairs: n,
    exactP: { numerator: numerator.toString(), denominator: denominator.toString() },
    method: 'exact-binomial-median-threshold' as const };
}
function evaluateGuardrail(g: Guardrail, rows: readonly PairedObservation[]) {
  if (g.kind === 'all-pairs-range') {
    const values = rows.map(row => value(row, g.arm, g.metric));
    if (values.some(v => v === null)) return { id: g.id, kind: g.kind, status: 'inconclusive' as AnalysisStatus, conjunctiveP: 1, details: null };
    const numeric = values as number[];
    const met = numeric.every(v => v >= g.min && v <= g.max);
    return { id: g.id, kind: g.kind, status: (met ? 'criteria-met' : 'criteria-not-met') as AnalysisStatus, conjunctiveP: met ? 0 : 1,
      details: { min: Math.min(...numeric), max: Math.max(...numeric), inclusiveRange: [g.min, g.max] } };
  }
  const ds = differences(rows, g);
  if (ds === null) return { id: g.id, kind: g.kind, status: 'inconclusive' as AnalysisStatus, conjunctiveP: 1, details: null };
  if (g.kind === 'median-noninferiority') {
    const result = medianNonInferiority(ds, g.margin, g.alpha);
    const thresholdTest = medianThresholdP(ds, -g.margin);
    return { id: g.id, kind: g.kind, status: (result.nonInferior ? 'criteria-met' : 'criteria-not-met') as AnalysisStatus,
      conjunctiveP: thresholdTest.pValue, details: { ...result, thresholdTest } };
  }
  const test = exactPairedWilcoxon(ds, 'greater'), effect = withinPairDominance(ds);
  return { id: g.id, kind: g.kind, status: (test.pValue <= g.alpha && effect >= g.minDominance ? 'criteria-met' : 'criteria-not-met') as AnalysisStatus,
    conjunctiveP: test.pValue, details: { test, dominance: effect } };
}

/** Missing or underpowered items remain in m with conservative p=1 when untestable. */
export function evaluateFamily(definition: FamilyDefinition, plan: FamilyPlan, observations: readonly ItemObservation[]) {
  validateFamilyPlan(definition, plan);
  unique(observations.map(o => o.id), 'observed item');
  for (const o of observations) {
    const item = plan.items.find(i => i.id === o.id);
    if (!item) throw new Error('Observation is outside the preregistered family');
    unique(o.pairs.map(p => p.pairId), 'observed pair');
    const allowedArms = new Set(['intact', ...item.controls.flatMap(c => 'arm' in c ? [c.arm] : []), ...item.anchors.map(a => a.arm)]);
    for (const row of o.pairs) {
      if (!item.pairIds.includes(row.pairId)) throw new Error('Observation uses an unregistered pair');
      if (!row.arms || typeof row.arms !== 'object' || Array.isArray(row.arms)) throw new TypeError('Invalid observation arms');
      for (const [arm, metrics] of Object.entries(row.arms)) {
        if (!allowedArms.has(arm) || !metrics || typeof metrics !== 'object' || Array.isArray(metrics)) throw new Error('Unknown or malformed observation arm');
        for (const [metric, v] of Object.entries(metrics)) { text(metric, 'observed metric'); if (v !== null) finite(v); }
      }
    }
  }
  const analyses = plan.items.map(item => {
    const rows = observations.find(o => o.id === item.id)?.pairs ?? [];
    const completeRoster = rows.length === item.pairs;
    const ds = completeRoster ? differences(rows, item.primary) : null;
    const test = ds === null ? null : exactPairedWilcoxon(ds, item.primary.alternative as Alternative);
    const effect = ds === null ? null : withinPairDominance(ds);
    const guardrails = completeRoster ? item.guardrails.map(g => evaluateGuardrail(g, rows)) : [];
    return { id: item.id, expectedPairs: item.pairs, observedPairs: rows.length, completeRoster, primary: { test, dominance: effect },
      guardrails, declaredPowerSufficient: item.power.powerLowerBound >= item.power.targetPower,
      rawPrimaryP: test?.pValue ?? 1,
      rawPForFamily: Math.max(test?.pValue ?? 1, ...guardrails.map(g => g.conjunctiveP)), conservativeMissingPrimaryP: test === null };
  });
  const primaryHolm = holmCorrection(analyses.map(a => a.rawPrimaryP), plan.alpha);
  const holm = holmCorrection(analyses.map(a => a.rawPForFamily), plan.alpha);
  const items = analyses.map((a, index) => {
    const p = plan.items[index];
    const incomplete = !a.completeRoster || !a.primary.test || !a.declaredPowerSufficient || a.guardrails.some(g => g.status === 'inconclusive');
    const met = holm.reject[index] && a.primary.dominance !== null && a.primary.dominance >= p.primary.minDominance && a.guardrails.every(g => g.status === 'criteria-met');
    const status: AnalysisStatus = incomplete ? 'inconclusive' : met ? 'criteria-met' : 'criteria-not-met';
    return { ...a, primaryHolmP: primaryHolm.adjustedP[index], holmP: holm.adjustedP[index], status };
  });
  const status: AnalysisStatus = items.some(i => i.status === 'inconclusive') ? 'inconclusive'
    : items.every(i => i.status === 'criteria-met') ? 'criteria-met' : 'criteria-not-met';
  return { schema: 1 as const, familyId: plan.id, familySize: plan.items.length, alpha: plan.alpha,
    status, items, qualificationGranted: false as const,
    limits: 'Statistical criteria only. Planning receipts, preregistration timing, frozen source, seed custody, source applicability and model validity require independent verification.' };
}
