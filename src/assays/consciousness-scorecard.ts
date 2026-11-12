import type { AnalysisStatus } from './family-evaluation.ts';
import {
  evaluateSuiteFamily,
  getCheckReadoutDescriptor,
  type MirrorId,
  type SuiteFamilyEvaluationBundle,
} from './mechanistic-check-harnesses.ts';

/**
 * M080: Controlled 5-Arm Consciousness & Competence Scorecard Evaluator.
 *
 * Delegates 100% of organ execution, blind readout measurement, and preregistered
 * Holm-Bonferroni FWER + conjunctive 5-arm guardrail validation to `evaluateSuiteFamily`
 * (`src/assays/mechanistic-check-harnesses.ts` + `src/assays/family-evaluation.ts`):
 * - L1_BUTLIN14 (14 Theory-Derived Indicators: RPT-1..AE-2)
 * - L2_FRAMEWORKS10 (F1..F10, including 6-family profile vector without theory conflation)
 * - L3_CQM25 (CQM01..CQM25 Competence & Quality Metrics)
 * - MIR-01..MIR-05 (5 Bit-Exact Cross-Suite Mirror Harnesses across all 5 arms, including CQM05 == HW18)
 */

export type ControlArmName =
  | 'Intact'
  | 'Passive-Body'
  | 'Shuffled-Stream'
  | 'Targeted-Lesion'
  | 'Size-Matched-Sham';

export interface FiveArmIndicatorRecord {
  id: string;
  suiteId: 'L1_BUTLIN14' | 'L2_FRAMEWORKS10' | 'L3_CQM25';
  mirrorId?: MirrorId;
  pairedSeeds: number;
  armMeans: Record<ControlArmName, number>;
  intactMinusLesionDiffs: number[];
  intactMinusShamDiffs: number[];
  rawWilcoxonP: number;
  holmAdjustedP: number;
  deltaPair: number;
  shamSpecificityNonInferior: boolean;
  familyItemStatus: AnalysisStatus;
  passed: boolean;
}

export interface ButlinProfileVector {
  RPT: string;
  GWT: string;
  HOT: string;
  AST: string;
  PP: string;
  AE: string;
  qualifiedCount: number;
  totalCount: 14;
  fullSuiteBadge: boolean;
}

export interface MirrorVerificationRecord {
  mirrorId: MirrorId;
  leftId: string;
  rightId: string;
  sharedMetricValue: number;
  exactParity: boolean;
}

export interface ConsciousnessScorecardReceipt {
  pairedSeeds: number;
  butlin14: FiveArmIndicatorRecord[];
  frameworks10: FiveArmIndicatorRecord[];
  cqm25: FiveArmIndicatorRecord[];
  familyStatuses: {
    L1_BUTLIN14: AnalysisStatus;
    L2_FRAMEWORKS10: AnalysisStatus;
    L3_CQM25: AnalysisStatus;
    L9_HW24: AnalysisStatus;
  };
  profileF10: ButlinProfileVector;
  mirrors5: MirrorVerificationRecord[];
  deDuplicatedUniquePassed: number;
  allPassed: boolean;
}

export const BUTLIN14_IDS = [
  'RPT-1', 'RPT-2',
  'GWT-1', 'GWT-2', 'GWT-3', 'GWT-4',
  'HOT-1', 'HOT-2', 'HOT-3', 'HOT-4',
  'AST-1', 'PP-1',
  'AE-1', 'AE-2',
] as const;

export const FRAMEWORKS10_IDS = [
  'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10',
] as const;

export const CQM25_IDS = [
  'CQM01', 'CQM02', 'CQM03', 'CQM04', 'CQM05',
  'CQM06', 'CQM07', 'CQM08', 'CQM09', 'CQM10',
  'CQM11', 'CQM12', 'CQM13', 'CQM14', 'CQM15',
  'CQM16', 'CQM17', 'CQM18', 'CQM19', 'CQM20',
  'CQM21', 'CQM22', 'CQM23', 'CQM24', 'CQM25',
] as const;

function convertBundleToRecords(
  suiteId: 'L1_BUTLIN14' | 'L2_FRAMEWORKS10' | 'L3_CQM25',
  bundle: SuiteFamilyEvaluationBundle,
): FiveArmIndicatorRecord[] {
  return bundle.evaluation.items.map((evalItem, idx) => {
    const obs = bundle.observations[idx]!;
    const desc = getCheckReadoutDescriptor(evalItem.id);
    const n = obs.pairs.length;

    const sums: Record<ControlArmName, number> = {
      'Intact': 0,
      'Passive-Body': 0,
      'Shuffled-Stream': 0,
      'Targeted-Lesion': 0,
      'Size-Matched-Sham': 0,
    };
    const lesionDiffs: number[] = [];
    const shamDiffs: number[] = [];

    for (const pair of obs.pairs) {
      const vInt = pair.arms.intact!.score!;
      const vPas = pair.arms.passive!.score!;
      const vShu = pair.arms.shuffled!.score!;
      const vLes = pair.arms.lesion!.score!;
      const vSha = pair.arms.sham!.score!;

      sums['Intact'] += vInt / n;
      sums['Passive-Body'] += vPas / n;
      sums['Shuffled-Stream'] += vShu / n;
      sums['Targeted-Lesion'] += vLes / n;
      sums['Size-Matched-Sham'] += vSha / n;
      lesionDiffs.push(vInt - vLes);
      shamDiffs.push(vInt - vSha);
    }

    const shamNiGuard = evalItem.guardrails.find(g => g.id === 'sham-ni');
    const shamUpperGuard = evalItem.guardrails.find(g => g.id === 'sham-upper');
    const shamOk =
      shamNiGuard?.status === 'criteria-met' &&
      shamUpperGuard?.status === 'criteria-met';

    return {
      id: evalItem.id,
      suiteId,
      mirrorId: desc.mirrorId,
      pairedSeeds: n,
      armMeans: sums,
      intactMinusLesionDiffs: lesionDiffs,
      intactMinusShamDiffs: shamDiffs,
      rawWilcoxonP: evalItem.rawPrimaryP,
      holmAdjustedP: evalItem.holmP!,
      deltaPair: evalItem.primary.dominance ?? 0,
      shamSpecificityNonInferior: shamOk,
      familyItemStatus: evalItem.status,
      passed: evalItem.status === 'criteria-met',
    };
  });
}

function exactPairwiseFiveArmParity(
  leftBundle: SuiteFamilyEvaluationBundle,
  leftId: string,
  rightBundle: SuiteFamilyEvaluationBundle,
  rightId: string,
): { sharedIntactMean: number; exactParity: boolean } {
  const leftObs = leftBundle.observations.find(o => o.id === leftId);
  const rightObs = rightBundle.observations.find(o => o.id === rightId);
  const leftEval = leftBundle.evaluation.items.find(i => i.id === leftId);
  const rightEval = rightBundle.evaluation.items.find(i => i.id === rightId);
  if (!leftObs || !rightObs || !leftEval || !rightEval || leftObs.pairs.length !== rightObs.pairs.length) {
    return { sharedIntactMean: Number.NaN, exactParity: false };
  }

  let intactSum = 0;
  let exact = leftEval.status === 'criteria-met' && rightEval.status === 'criteria-met';
  const armKeys = ['intact', 'passive', 'shuffled', 'lesion', 'sham'] as const;

  for (let p = 0; p < leftObs.pairs.length; p++) {
    const lp = leftObs.pairs[p]!;
    const rp = rightObs.pairs[p]!;
    intactSum += lp.arms.intact!.score!;
    for (const arm of armKeys) {
      if (lp.arms[arm]!.score !== rp.arms[arm]!.score) {
        exact = false;
      }
    }
  }
  return {
    sharedIntactMean: intactSum / leftObs.pairs.length,
    exactParity: exact,
  };
}

export function evaluateConsciousnessScorecard(seeds: readonly number[]): ConsciousnessScorecardReceipt {
  if (seeds.length < 24) {
    throw new RangeError(`M080 requires at least N >= 24 locked paired seeds, got ${seeds.length}`);
  }

  const bButlin = evaluateSuiteFamily('L1_BUTLIN14', seeds);
  const bFrameworks = evaluateSuiteFamily('L2_FRAMEWORKS10', seeds);
  const bCqm = evaluateSuiteFamily('L3_CQM25', seeds);
  const bHw = evaluateSuiteFamily('L9_HW24', seeds);

  const butlin14 = convertBundleToRecords('L1_BUTLIN14', bButlin);
  const frameworks10 = convertBundleToRecords('L2_FRAMEWORKS10', bFrameworks);
  const cqm25 = convertBundleToRecords('L3_CQM25', bCqm);

  const famPass = (prefix: string): number => butlin14.filter(r => r.id.startsWith(prefix) && r.passed).length;
  const totalQual = butlin14.filter(r => r.passed).length;
  const profileF10: ButlinProfileVector = {
    RPT: `${famPass('RPT-')}/2`,
    GWT: `${famPass('GWT-')}/4`,
    HOT: `${famPass('HOT-')}/4`,
    AST: `${famPass('AST-')}/1`,
    PP: `${famPass('PP-')}/1`,
    AE: `${famPass('AE-')}/2`,
    qualifiedCount: totalQual,
    totalCount: 14,
    fullSuiteBadge: totalQual === 14 && bButlin.evaluation.status === 'criteria-met',
  };

  const mir01 = exactPairwiseFiveArmParity(bCqm, 'CQM05', bHw, 'HW18');
  const mir02 = exactPairwiseFiveArmParity(bCqm, 'CQM13', bButlin, 'HOT-2');
  const mir03 = exactPairwiseFiveArmParity(bCqm, 'CQM19', bButlin, 'RPT-1');
  const mir04 = exactPairwiseFiveArmParity(bCqm, 'CQM20', bButlin, 'GWT-3');
  const mir05 = exactPairwiseFiveArmParity(bCqm, 'CQM21', bFrameworks, 'F2');

  const mirrors5: MirrorVerificationRecord[] = [
    { mirrorId: 'MIR-01', leftId: 'CQM05', rightId: 'HW18', sharedMetricValue: mir01.sharedIntactMean, exactParity: mir01.exactParity },
    { mirrorId: 'MIR-02', leftId: 'CQM13', rightId: 'HOT-2', sharedMetricValue: mir02.sharedIntactMean, exactParity: mir02.exactParity },
    { mirrorId: 'MIR-03', leftId: 'CQM19', rightId: 'RPT-1', sharedMetricValue: mir03.sharedIntactMean, exactParity: mir03.exactParity },
    { mirrorId: 'MIR-04', leftId: 'CQM20', rightId: 'GWT-3', sharedMetricValue: mir04.sharedIntactMean, exactParity: mir04.exactParity },
    { mirrorId: 'MIR-05', leftId: 'CQM21', rightId: 'F2', sharedMetricValue: mir05.sharedIntactMean, exactParity: mir05.exactParity },
  ];

  const findRec = (arr: FiveArmIndicatorRecord[], id: string): FiveArmIndicatorRecord => arr.find(x => x.id === id)!;
  const rawPassTotal =
    butlin14.filter(x => x.passed).length +
    frameworks10.filter(x => x.passed).length +
    cqm25.filter(x => x.passed).length;
  const duplicateWithin49 = [
    findRec(cqm25, 'CQM13').passed && findRec(butlin14, 'HOT-2').passed,
    findRec(cqm25, 'CQM19').passed && findRec(butlin14, 'RPT-1').passed,
    findRec(cqm25, 'CQM20').passed && findRec(butlin14, 'GWT-3').passed,
    findRec(cqm25, 'CQM21').passed && findRec(frameworks10, 'F2').passed,
  ].filter(Boolean).length;

  const allPassed =
    bButlin.evaluation.status === 'criteria-met' &&
    bFrameworks.evaluation.status === 'criteria-met' &&
    bCqm.evaluation.status === 'criteria-met' &&
    bHw.evaluation.status === 'criteria-met' &&
    mirrors5.every(m => m.exactParity) &&
    profileF10.fullSuiteBadge;

  return {
    pairedSeeds: seeds.length,
    butlin14,
    frameworks10,
    cqm25,
    familyStatuses: {
      L1_BUTLIN14: bButlin.evaluation.status,
      L2_FRAMEWORKS10: bFrameworks.evaluation.status,
      L3_CQM25: bCqm.evaluation.status,
      L9_HW24: bHw.evaluation.status,
    },
    profileF10,
    mirrors5,
    deDuplicatedUniquePassed: rawPassTotal - duplicateWithin49,
    allPassed,
  };
}
