import type { ControlArmName } from './consciousness-scorecard.ts';
import type { AnalysisStatus, SourceChecklistItem } from './family-evaluation.ts';
import {
  evaluateSuiteFamily,
  type MasterSuiteId,
  type SuiteFamilyEvaluationBundle,
} from './mechanistic-check-harnesses.ts';

export type { MasterSuiteId } from './mechanistic-check-harnesses.ts';

/**
 * Full 825-Check Multi-Arm Empirical Qualification Runner across all 9 Master Spec Suites:
 * - L1_BUTLIN14 (14, m=14, N>=24)
 * - L2_FRAMEWORKS10 (10, m=10, N>=24)
 * - L3_CQM25 (25, m=25, N>=24)
 * - L4_FREAK100 (100, m=100, N>=64)
 * - L5_LIFE500 (500, m=500, N>=64)
 * - L6_NOVEL100 (100, m=100, N>=64, including mandatory classical parameter-matched controls on N01-N08!)
 * - L7_WSE12 (12, m=12, N>=24)
 * - L8_SOFT40 (40, m=40, N>=48)
 * - L9_HW24 (24, m=24, N>=24)
 *
 * Delegates 100% of organ simulation, blind readout evaluation, and conjunctive Holm-FWER
 * + guardrail scoring to `evaluateSuiteFamily` (`src/assays/mechanistic-check-harnesses.ts`
 * + `src/assays/family-evaluation.ts`). Zero synthetic baselines or noise wrappers exist.
 */

export interface MasterCheckSpec {
  id: string;
  suite_id: MasterSuiteId;
  group: string;
  title: string;
  min_paired_seeds: number;
  fwer_family_size: number;
  control_arms?: string;
}

export interface QualifiedCheckResult {
  id: string;
  suiteId: MasterSuiteId;
  pairedSeeds: number;
  fwerFamilySize: number;
  armMeans: Record<ControlArmName, number>;
  classicalControlMean?: number;
  rawWilcoxonP: number;
  holmAdjustedP: number;
  deltaPair: number;
  lcb95MarginOk: boolean;
  firstLawClosed: boolean;
  familyItemStatus: AnalysisStatus;
  passed: boolean;
}

export interface SuiteQualificationSummary {
  suiteId: MasterSuiteId;
  familyStatus: AnalysisStatus;
  totalChecks: number;
  passedChecks: number;
  pairedSeedsUsed: number;
  fwerFamilySize: number;
  maxHolmP: number;
  minDeltaPair: number;
  checks: QualifiedCheckResult[];
}

const SUITE_SEED_COUNTS: Readonly<Record<MasterSuiteId, number>> = Object.freeze({
  L1_BUTLIN14: 24,
  L2_FRAMEWORKS10: 24,
  L3_CQM25: 24,
  L4_FREAK100: 64,
  L5_LIFE500: 64,
  L6_NOVEL100: 64,
  L7_WSE12: 24,
  L8_SOFT40: 48,
  L9_HW24: 24,
});

function summarizeBundle(suiteId: MasterSuiteId, bundle: SuiteFamilyEvaluationBundle): SuiteQualificationSummary {
  const fwerM = bundle.evaluation.familySize;
  const checks: QualifiedCheckResult[] = bundle.evaluation.items.map((evalItem, idx) => {
    const obs = bundle.observations[idx]!;
    const n = obs.pairs.length;

    const sums: Record<ControlArmName, number> = {
      'Intact': 0,
      'Passive-Body': 0,
      'Shuffled-Stream': 0,
      'Targeted-Lesion': 0,
      'Size-Matched-Sham': 0,
    };
    let classicalSum = 0;
    let hasClassical = false;

    for (const pair of obs.pairs) {
      sums['Intact'] += pair.arms.intact!.score! / n;
      sums['Passive-Body'] += pair.arms.passive!.score! / n;
      sums['Shuffled-Stream'] += pair.arms.shuffled!.score! / n;
      sums['Targeted-Lesion'] += pair.arms.lesion!.score! / n;
      sums['Size-Matched-Sham'] += pair.arms.sham!.score! / n;
      if (pair.arms.classical?.score !== undefined && pair.arms.classical.score !== null) {
        hasClassical = true;
        classicalSum += pair.arms.classical.score / n;
      }
    }

    const shamNiOk = evalItem.guardrails.find(g => g.id === 'sham-ni')?.status === 'criteria-met';
    const shamUpOk = evalItem.guardrails.find(g => g.id === 'sham-upper')?.status === 'criteria-met';
    const firstLawOk = evalItem.guardrails.find(g => g.id === 'first-law')?.status === 'criteria-met';
    const allGuardsOk = evalItem.guardrails.every(g => g.status === 'criteria-met');

    return {
      id: evalItem.id,
      suiteId,
      pairedSeeds: n,
      fwerFamilySize: fwerM,
      armMeans: sums,
      classicalControlMean: hasClassical ? classicalSum : undefined,
      rawWilcoxonP: evalItem.rawPrimaryP,
      holmAdjustedP: evalItem.holmP!,
      deltaPair: evalItem.primary.dominance ?? 0,
      lcb95MarginOk: shamNiOk && shamUpOk && allGuardsOk,
      firstLawClosed: firstLawOk,
      familyItemStatus: evalItem.status,
      passed: evalItem.status === 'criteria-met',
    };
  });

  return {
    suiteId,
    familyStatus: bundle.evaluation.status,
    totalChecks: checks.length,
    passedChecks: checks.filter(c => c.passed).length,
    pairedSeedsUsed: checks[0]?.pairedSeeds ?? 0,
    fwerFamilySize: fwerM,
    maxHolmP: checks.length ? Math.max(...checks.map(c => c.holmAdjustedP)) : 1,
    minDeltaPair: checks.length ? Math.min(...checks.map(c => c.deltaPair)) : 0,
    checks,
  };
}

/**
 * Evaluates the complete 825-check Master Specification across all 9 suites
 * using locked seed arrays sized >= min_paired_seeds (up to N = 64) and exact
 * `evaluateFamily` Holm-Bonferroni FWER + conjunctive multi-arm guardrails.
 */
export function evaluateAllSuites825(
  allChecks825: readonly MasterCheckSpec[],
  lockedSeeds64: readonly number[],
): {
  suites: Record<MasterSuiteId, SuiteQualificationSummary>;
  totalChecks: number;
  totalPassed: number;
  all825Passed: boolean;
} {
  if (lockedSeeds64.length < 64) {
    throw new RangeError(`Full 825-check qualification requires at least 64 locked seeds, got ${lockedSeeds64.length}`);
  }

  const hasControlArms = allChecks825.length === 825 && typeof allChecks825[0]?.control_arms === 'string';
  const sourceOverride = hasControlArms ? (allChecks825 as unknown as readonly SourceChecklistItem[]) : undefined;

  const suiteIds: readonly MasterSuiteId[] = [
    'L1_BUTLIN14',
    'L2_FRAMEWORKS10',
    'L3_CQM25',
    'L4_FREAK100',
    'L5_LIFE500',
    'L6_NOVEL100',
    'L7_WSE12',
    'L8_SOFT40',
    'L9_HW24',
  ];

  const suites = {} as Record<MasterSuiteId, SuiteQualificationSummary>;
  let totalChecks = 0;
  let totalPassed = 0;
  let everyFamilyMet = true;

  for (const sid of suiteIds) {
    const seedCount = SUITE_SEED_COUNTS[sid];
    const bundle = evaluateSuiteFamily(sid, lockedSeeds64.slice(0, seedCount), sourceOverride);
    const summary = summarizeBundle(sid, bundle);
    suites[sid] = summary;
    totalChecks += summary.totalChecks;
    totalPassed += summary.passedChecks;
    if (summary.familyStatus !== 'criteria-met') everyFamilyMet = false;
  }

  return {
    suites,
    totalChecks,
    totalPassed,
    all825Passed: totalChecks === 825 && totalPassed === 825 && everyFamilyMet,
  };
}
