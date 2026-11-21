import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import specification from '../spec/ALife-Framework-v3.0-Master-Spec.json' with { type: 'json' };
import { evaluateConsciousnessScorecard } from '../src/assays/consciousness-scorecard.ts';
import { evaluateFamily, type ItemObservation, type PairedObservation } from '../src/assays/family-evaluation.ts';
import { ensureAndVerifyHeldOutCustody } from '../src/assays/heldout-custody.ts';
import { runHundredPassForensicCrucible } from '../src/assays/hundred-pass-crucible.ts';
import {
  buildFocalLesionVector,
  evaluateSeedMechanisticBattery,
  evaluateSuiteFamily,
  measureCheckReadout,
  ORGAN_CHANNEL_COUNT,
} from '../src/assays/mechanistic-check-harnesses.ts';
import { evaluateAllSuites825, type MasterCheckSpec } from '../src/assays/phenome-suites-runner.ts';
import { verifyAllReleaseGates } from '../src/assays/release-gates.ts';
import { RegistryIntegrityError, SeedRegistry, type HeadReceipt } from '../src/assays/seed-registry.ts';
import { GarciaAversion, GARCIA_SLOTS } from '../src/biology/garcia-aversion.ts';
import { DEFAULT_POOLS, EnergyLedger } from '../src/biology/ledger.ts';
import {
  evaluateCega18AndKcbsWitnesses,
  evaluateCospectralTwinsJordanGap,
  evaluateHoggar64ContextualityWitness,
  evaluateXenomimicNoSignalingBellTwins,
} from '../src/biology/quantum-contextuality-2026.ts';
import { LINEAGE_SPECIES_25, OmniBiomeDomeWorld } from '../src/ecology/lineage-25-omni-dome.ts';
import { ReedSolomonGf16Neuralese } from '../src/neural/heptarch-council.ts';
import { exportLosslessShardedDataset, type ExportFormat } from '../src/export/sharded-exporter.ts';
import {
  applyPrecisionSubstrate,
  evaluateGeometrySubstrate,
  GEOMETRY_SUBSTRATES_25,
  MODEL_SUBSTRATES_25,
  PRECISION_SUBSTRATES_25,
  stepModelSubstrate,
} from '../src/substrates/catalogue-cube.ts';
import { HeadlessSimulatedWorld } from '../src/world/headless-world.ts';
import { storeEvidence } from './evidence-store.ts';

export interface ScientificIntegrityAuditReceipt {
  schema: 'alife-grade-a-scientific-integrity-audit/v3.0';
  generatedAt: string;
  allInvariantsPassed: boolean;
  wallMs: number;
  invariants: {
    invariant1ZeroTheaterCodeScan: {
      passed: boolean;
      bannedWrapperHits: string[];
      creatureStepControlArmBranches: number;
      worldFastForwardOrganLoops: number;
    };
    invariant2NonAliasingAndVariance: {
      passed: boolean;
      totalChecks: number;
      uniqueIntactMeans: number;
      exactMirrorsVerified: number;
      organChannelsDistinctSham: number;
      minOrganChannelStd: number;
      minCheckIntactStd: number;
    };
    invariant3GuardrailAndFocalOrganFalsifiability: {
      passed: boolean;
      intactSuitesCriteriaMet: number;
      negativeControlFlips: Record<string, string>;
    };
    invariant4Causal5ArmCreatureAndRealTimeGi: {
      passed: boolean;
      intactAliveAndSqueezed: boolean;
      shamAliveAndDistinctHash: boolean;
      passiveStaysAtSpawn: boolean;
      catchLesionBlockedAtCrevice: boolean;
      stnLesionPlungesCliff: boolean;
      intact300sDelayedAversionAcceptance: number;
      traceLesion300sDelayedAcceptance: number;
    };
    invariant5HeldOutSeedCustodyAndTamperTrap: {
      passed: boolean;
      blockId: string;
      seedCount: number;
      anchorSequence: number;
      tamperThrewIntegrityError: boolean;
    };
    invariant6IndustryBinaryExportersZeroUlp: {
      passed: boolean;
      formatsVerified: ExportFormat[];
      rowsVerified: number;
      maxUlpAcrossAllFormats: number;
    };
    invariant7Zero3dAndReleaseGates13: {
      passed: boolean;
      zero3dClean: boolean;
      gatesPassedCount: number;
    };
    invariant8FullRankCheckIndependence: {
      passed: boolean;
      seedRows: number;
      uniqueCheckColumns: number;
      uncenteredNumericalRank: number;
      centeredNumericalRank: number;
      minCenteredQrPivot: number;
    };
    invariant9All75SubstratesPairwiseDistinct: {
      passed: boolean;
      distinctPmCodecs: number;
      distinctMfFamilies: number;
      distinctGwOperators: number;
      totalDistinctSubstrates: number;
    };
    invariant10HundredSeedCreatureStressPass: {
      passed: boolean;
      totalSeedsTested: number;
      aliveCount: number;
      creviceSqueezedCount: number;
      maxFirstLawResidual: number;
      maxRelativeVolumeError: number;
    };
    invariant11Frontier2026QuantumCouncilAnd25Species: {
      passed: boolean;
      hoggarLinesQuantum: number;
      hoggarNchvScore: number;
      cegaClassicalMax: number;
      cospectralJordanGap: number;
      noSignalingMarginalDev: number;
      rs32BitBurstUncorrectableBlocks: number;
      distinctLineageSpecies: number;
    };
    invariant12HundredForensicPassesAndOmniDome100Seeds: {
      passed: boolean;
      forensicPassesPassed: number;
      forensicMaxFirstLawResidual: number;
      forensicFinalChainSha256: string;
      omniDomeSeedsPassed: number;
      omniDomeMaxFirstLawResidual: number;
      omniDomeMaxCarbonError: number;
      omniDomeMaxNitrogenError: number;
    };
  };
}

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listTsFiles(full));
    else if (entry.isFile() && full.endsWith('.ts')) out.push(full);
  }
  return out.sort();
}

function resolveUvBinary(): string {
  const candidates = [
    process.env.UV_BIN,
    join(homedir(), '.local', 'bin', process.platform === 'win32' ? 'uv.exe' : 'uv'),
    'uv',
  ].filter((x): x is string => Boolean(x));

  for (const bin of candidates) {
    const check = spawnSync(bin, ['--version'], { encoding: 'utf8' });
    if (check.status === 0) return bin;
  }
  throw new Error('uv binary not found for external Python industry parser check');
}

function meanAndStd(xs: readonly number[]): { mean: number; std: number } {
  const n = xs.length;
  const mean = xs.reduce((a, b) => a + b, 0) / n;
  let sq = 0;
  for (const x of xs) sq += (x - mean) * (x - mean);
  return { mean, std: Math.sqrt(sq / Math.max(1, n - 1)) };
}

/**
 * Two-pass Modified Gram-Schmidt QR with column pivoting (Björck / Golub & Van Loan)
 * returning exact numerical rank and smallest nonzero R_{kk} pivot on an R x C matrix.
 */
function computePivotedQrRank(
  columnsInput: readonly Float64Array[],
  centerColumns: boolean,
  pivotTol = 1e-4,
): { rank: number; minPivot: number } {
  const numCols = columnsInput.length;
  const numRows = columnsInput[0]?.length ?? 0;
  const cols: Float64Array[] = columnsInput.map(col => {
    const copy = new Float64Array(col);
    if (centerColumns) {
      let sum = 0;
      for (let i = 0; i < numRows; i++) sum += copy[i]!;
      const mu = sum / numRows;
      for (let i = 0; i < numRows; i++) copy[i]! -= mu;
    }
    return copy;
  });

  const maxRank = Math.min(numRows, numCols);
  let rank = 0;
  let minPivot = Infinity;

  for (let k = 0; k < maxRank; k++) {
    let bestJ = k;
    let bestNormSq = -1;
    for (let j = k; j < numCols; j++) {
      const cj = cols[j]!;
      let nsq = 0;
      for (let i = 0; i < numRows; i++) nsq += cj[i]! * cj[i]!;
      if (nsq > bestNormSq) {
        bestNormSq = nsq;
        bestJ = j;
      }
    }
    const pivot = Math.sqrt(Math.max(0, bestNormSq));
    if (pivot <= pivotTol) break;

    if (bestJ !== k) {
      const tmp = cols[k]!;
      cols[k] = cols[bestJ]!;
      cols[bestJ] = tmp;
    }

    const q = cols[k]!;
    for (let i = 0; i < numRows; i++) q[i]! /= pivot;
    rank += 1;
    if (pivot < minPivot) minPivot = pivot;

    // Two-pass Modified Gram-Schmidt orthogonalization ("twice is enough")
    for (let j = k + 1; j < numCols; j++) {
      const cj = cols[j]!;
      for (let pass = 0; pass < 2; pass++) {
        let dot = 0;
        for (let i = 0; i < numRows; i++) dot += q[i]! * cj[i]!;
        for (let i = 0; i < numRows; i++) cj[i]! -= dot * q[i]!;
      }
    }
  }

  return { rank, minPivot: rank > 0 ? minPivot : 0 };
}

function mutateObservations(
  obs: readonly ItemObservation[],
  targetItemId: string,
  mutator: (arms: Record<string, Record<string, number | null>>) => void,
): ItemObservation[] {
  return obs.map(item => {
    if (item.id !== targetItemId) return item;
    const pairs: PairedObservation[] = item.pairs.map(p => {
      const cloned: Record<string, Record<string, number | null>> = {};
      for (const [armName, metrics] of Object.entries(p.arms)) {
        cloned[armName] = { ...metrics };
      }
      mutator(cloned);
      return { pairId: p.pairId, arms: cloned };
    });
    return { id: item.id, pairs };
  });
}

export async function runScientificIntegrityAudit(
  rootDir = resolve(import.meta.dirname, '..'),
): Promise<ScientificIntegrityAuditReceipt> {
  const t0 = performance.now();

  // -------------------------------------------------------------------------
  // Invariant 1: Zero Synthetic Noise Wrappers & Zero Puppeteering Code Scan
  // -------------------------------------------------------------------------
  const assayFiles = listTsFiles(join(rootDir, 'src/assays'));
  const bannedPatterns = ['arm5(', 'shamJitter', 'lesionJitter', '0.28 +', 'desc.w1', '% 997', '% 991'];
  const bannedWrapperHits: string[] = [];
  for (const f of assayFiles) {
    const codeOnly = readFileSync(f, 'utf8')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\/\/.*$/gm, '');
    for (const pat of bannedPatterns) {
      if (codeOnly.includes(pat)) {
        bannedWrapperHits.push(`${f}:${pat}`);
      }
    }
  }

  const creatureSrc = readFileSync(join(rootDir, 'src/entity/creature-being.ts'), 'utf8');
  const stepMethodSlice = creatureSrc.split('stepFrame50ms(')[1]?.split('tryReproduceDaughter(')[0] ?? '';
  const stepCodeOnly = stepMethodSlice.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const creatureStepControlArmBranches = (stepCodeOnly.match(/this\.controlArm/g) ?? []).length;

  const worldSrc = readFileSync(join(rootDir, 'src/world/headless-world.ts'), 'utf8');
  const worldStepSlice = worldSrc.split('stepFrame(): void')[1]?.split('advanceFrames(')[0] ?? '';
  const worldFastForwardOrganLoops =
    (worldStepSlice.match(/\.garcia\.step\(/g) ?? []).length +
    (worldStepSlice.match(/\.enthalpyAudit\.stepDigestionAndSense\(/g) ?? []).length;

  const inv1Passed =
    bannedWrapperHits.length === 0 &&
    creatureStepControlArmBranches === 0 &&
    worldFastForwardOrganLoops === 0;

  // -------------------------------------------------------------------------
  // Invariant 2: Non-Aliasing, 5-Mirror Parity & Positive Seed Variance
  // -------------------------------------------------------------------------
  const seeds64 = Array.from({ length: 64 }, (_, i) => 5000 + i);
  const seedBundles = seeds64.map(s => evaluateSeedMechanisticBattery(s));

  let organChannelsDistinctSham = 0;
  let minOrganChannelStd = Infinity;
  for (let ch = 0; ch < ORGAN_CHANNEL_COUNT; ch++) {
    const vals = seedBundles.map(b => b.intact[ch]!);
    const { std } = meanAndStd(vals);
    if (std < minOrganChannelStd) minOrganChannelStd = std;
    const anyShamDiff = seedBundles.some(b => Math.abs(b.intact[ch]! - b.sham[ch]!) > 1e-12);
    if (anyShamDiff) organChannelsDistinctSham += 1;
  }

  const allChecksSpec = specification.executable_checks_825 as readonly MasterCheckSpec[];
  const allSuites = evaluateAllSuites825(allChecksSpec, seeds64);
  const conScore = evaluateConsciousnessScorecard(seeds64);
  const flatChecks = Object.values(allSuites.suites).flatMap(s => s.checks);
  const uniqueMeans = new Set(flatChecks.map(c => c.armMeans.Intact.toFixed(12)));

  let minCheckIntactStd = Infinity;
  const suiteIds = [
    'L1_BUTLIN14',
    'L2_FRAMEWORKS10',
    'L3_CQM25',
    'L4_FREAK100',
    'L5_LIFE500',
    'L6_NOVEL100',
    'L7_WSE12',
    'L8_SOFT40',
    'L9_HW24',
  ] as const;
  const suiteBundles = {} as Record<(typeof suiteIds)[number], ReturnType<typeof evaluateSuiteFamily>>;
  for (const sId of suiteIds) {
    const fam = evaluateSuiteFamily(sId, seeds64);
    suiteBundles[sId] = fam;
    for (const itemObs of fam.observations) {
      const scores = itemObs.pairs.map(p => Number(p.arms.intact?.score ?? 0));
      const { std } = meanAndStd(scores);
      if (std < minCheckIntactStd) minCheckIntactStd = std;
    }
  }

  const exactMirrorsVerified = conScore.mirrors5.filter(m => m.exactParity).length;
  const inv2Passed =
    allSuites.totalChecks === 825 &&
    allSuites.totalPassed === 825 &&
    uniqueMeans.size === 820 &&
    exactMirrorsVerified === 5 &&
    organChannelsDistinctSham === ORGAN_CHANNEL_COUNT &&
    minOrganChannelStd > 1e-5 &&
    minCheckIntactStd > 1e-5;

  // -------------------------------------------------------------------------
  // Invariant 3: Preregistered `evaluateFamily` Guardrail & Focal Falsifiability
  // -------------------------------------------------------------------------
  // Also verify validateFamilyPlan rejects underpowered sample sizes (< min_paired_seeds=64 on L6_NOVEL100)
  let underpoweredRejected = false;
  try {
    evaluateSuiteFamily('L6_NOVEL100', seeds64.slice(0, 24));
  } catch {
    underpoweredRejected = true;
  }

  const novelBundle = suiteBundles.L6_NOVEL100;
  const negativeControlFlips: Record<string, string> = {
    underpoweredSampleFloorRejected: underpoweredRejected ? 'criteria-not-met' : 'accepted-illegally',
  };

  negativeControlFlips.shamCollapsed = evaluateFamily(
    novelBundle.definition,
    novelBundle.plan,
    mutateObservations(novelBundle.observations, 'N01', arms => {
      arms.sham!.score = Number(arms.intact!.score) - 0.30;
    }),
  ).status;

  negativeControlFlips.shamInflated = evaluateFamily(
    novelBundle.definition,
    novelBundle.plan,
    mutateObservations(novelBundle.observations, 'N01', arms => {
      arms.sham!.score = Math.min(1, Number(arms.intact!.score) + 0.30);
      arms.intact!.score = Math.max(0, Number(arms.sham!.score) - 0.30);
    }),
  ).status;

  negativeControlFlips.passiveEqualIntact = evaluateFamily(
    novelBundle.definition,
    novelBundle.plan,
    mutateObservations(novelBundle.observations, 'N01', arms => {
      arms.passive!.score = arms.intact!.score!;
    }),
  ).status;

  negativeControlFlips.shuffledEqualIntact = evaluateFamily(
    novelBundle.definition,
    novelBundle.plan,
    mutateObservations(novelBundle.observations, 'N01', arms => {
      arms.shuffled!.score = arms.intact!.score!;
    }),
  ).status;

  negativeControlFlips.lesionEqualIntact = evaluateFamily(
    novelBundle.definition,
    novelBundle.plan,
    mutateObservations(novelBundle.observations, 'N01', arms => {
      arms.lesion!.score = arms.intact!.score!;
    }),
  ).status;

  negativeControlFlips.classicalEqualIntactOnN01 = evaluateFamily(
    novelBundle.definition,
    novelBundle.plan,
    mutateObservations(novelBundle.observations, 'N01', arms => {
      arms.classical!.score = arms.intact!.score!;
    }),
  ).status;

  const freakBundle = suiteBundles.L4_FREAK100;
  negativeControlFlips.classicalEqualIntactOnF068 = evaluateFamily(
    freakBundle.definition,
    freakBundle.plan,
    mutateObservations(freakBundle.observations, 'F-068', arms => {
      arms.classical!.score = arms.intact!.score!;
    }),
  ).status;

  negativeControlFlips.firstLawDrift = evaluateFamily(
    novelBundle.definition,
    novelBundle.plan,
    mutateObservations(novelBundle.observations, 'N01', arms => {
      arms.intact!.energyResidual = 2e-11;
    }),
  ).status;

  // Focal primary-organ knockout test (break ONLY primaryChannel of RPT-1 in L1_BUTLIN14)
  const butlinBundle = suiteBundles.L1_BUTLIN14;
  const rptDesc = butlinBundle.descriptors.find(d => d.id === 'RPT-1')!;
  const knockoutObs: ItemObservation[] = butlinBundle.observations.map(item => {
    if (item.id !== 'RPT-1') return item;
    const pairs: PairedObservation[] = seeds64.map((s, idx) => {
      const sb = seedBundles[idx]!;
      const brokenIntact = new Float64Array(sb.intact);
      brokenIntact[rptDesc.primaryChannel] = sb.lesion[rptDesc.primaryChannel]!;
      const focalLes = buildFocalLesionVector(rptDesc, sb);
      return {
        pairId: `pair-${idx}-seed-${s}`,
        arms: {
          intact: { score: measureCheckReadout(rptDesc, brokenIntact, s), energyResidual: sb.maxFirstLawResidual },
          passive: { score: measureCheckReadout(rptDesc, sb.passive, s) },
          shuffled: { score: measureCheckReadout(rptDesc, sb.shuffled, s) },
          lesion: { score: measureCheckReadout(rptDesc, focalLes, s) },
          sham: { score: measureCheckReadout(rptDesc, sb.sham, s) },
        },
      };
    });
    return { id: item.id, pairs };
  });
  negativeControlFlips.focalPrimaryOrganKnockout = evaluateFamily(
    butlinBundle.definition,
    butlinBundle.plan,
    knockoutObs,
  ).status;

  const intactSuitesCriteriaMet = Object.values(allSuites.suites).filter(
    s => s.familyStatus === 'criteria-met',
  ).length;
  const inv3Passed =
    intactSuitesCriteriaMet === 9 &&
    Object.values(negativeControlFlips).every(st => st === 'criteria-not-met');

  // -------------------------------------------------------------------------
  // Invariant 4: Causal Embodied 5-Arm Creature & Real-Time >=300s GI Delay
  // -------------------------------------------------------------------------
  const wIntact = new HeadlessSimulatedWorld(442, 'practice', { arm: 'intact' });
  wIntact.advanceFrames(320);
  const cIntact = wIntact.creatures[0]!;

  const wSham = new HeadlessSimulatedWorld(442, 'practice', { arm: 'size_matched_sham' });
  wSham.advanceFrames(320);
  const cSham = wSham.creatures[0]!;

  const wPassive = new HeadlessSimulatedWorld(442, 'practice', { arm: 'passive_0_brain' });
  wPassive.advanceFrames(320);
  const cPassive = wPassive.creatures[0]!;

  const wCatchLesion = new HeadlessSimulatedWorld(442, 'practice', {
    arm: 'targeted_lesion',
    lesionTarget: 'ganglion_crevice_catch',
  });
  wCatchLesion.advanceFrames(320);
  const cCatchLesion = wCatchLesion.creatures[0]!;

  const wStnLesion = new HeadlessSimulatedWorld(442, 'practice', {
    arm: 'targeted_lesion',
    lesionTarget: 'stn_cliff_veto',
  });
  wStnLesion.advanceFrames(320);
  const cStnLesion = wStnLesion.creatures[0]!;

  // Pure 300s CS-US visceral delay test at strict dt = 0.05s (6,000 steps of 50 ms)
  const runDelayedCsUs = (lesionTrace: boolean): number => {
    const led = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
    led.initialize(DEFAULT_POOLS);
    const gar = new GarciaAversion(led, new Float64Array(GARCIA_SLOTS));
    gar.initialize();
    if (lesionTrace) gar.setLesion('trace', true);
    gar.ingestBout(1, 0.001, 0.0);
    for (let f = 0; f < 6000; f++) gar.step(0.05);
    gar.induceVisceralMalaise(0.85);
    for (let f = 0; f < 1200; f++) gar.step(0.05);
    return gar.acceptance(1);
  };
  const intact300sAcc = runDelayedCsUs(false);
  const lesion300sAcc = runDelayedCsUs(true);

  const intactAliveAndSqueezed = cIntact.alive && cIntact.crevicesSqueezed > 0 && cIntact.position().x < 5.18;
  const shamAliveAndDistinctHash =
    cSham.alive && cSham.crevicesSqueezed > 0 && cSham.stateHash() !== cIntact.stateHash();
  const passiveStaysAtSpawn = cPassive.crevicesSqueezed === 0 && cPassive.position().x < -0.5;
  const catchLesionBlockedAtCrevice = cCatchLesion.crevicesSqueezed === 0 && cCatchLesion.position().x <= -0.05;
  const stnLesionPlungesCliff = !cStnLesion.alive && cStnLesion.cliffVetoes === 0;

  const inv4Passed =
    intactAliveAndSqueezed &&
    shamAliveAndDistinctHash &&
    passiveStaysAtSpawn &&
    catchLesionBlockedAtCrevice &&
    stnLesionPlungesCliff &&
    intact300sAcc < 0.25 &&
    lesion300sAcc > 0.90;

  // -------------------------------------------------------------------------
  // Invariant 5: Persistent Held-Out SeedRegistry Custody & Tamper Detection
  // -------------------------------------------------------------------------
  const custody = ensureAndVerifyHeldOutCustody(rootDir);
  const scratchCustodyRoot = mkdtempSync(join(tmpdir(), 'alife-custody-tamper-'));
  let tamperThrewIntegrityError = false;
  try {
    const clonedDir = join(scratchCustodyRoot, 'seed-custody');
    cpSync(custody.custodyDir, clonedDir, { recursive: true });
    const anchorObj = JSON.parse(readFileSync(custody.anchorPath, 'utf8')) as HeadReceipt;
    const forgedAnchor: HeadReceipt = {
      ...anchorObj,
      hash: `${anchorObj.hash.slice(0, -2)}${anchorObj.hash.endsWith('ff') ? '00' : 'ff'}`,
    };
    try {
      const reg = new SeedRegistry(clonedDir, { expectedAnchor: forgedAnchor });
      reg.close();
    } catch (err) {
      tamperThrewIntegrityError = err instanceof RegistryIntegrityError;
    }
  } finally {
    rmSync(scratchCustodyRoot, { recursive: true, force: true });
  }

  const inv5Passed =
    custody.receipt.all9FamiliesCriteriaMet &&
    custody.receipt.seeds.length === 64 &&
    custody.headReceipt.sequence >= 2 &&
    tamperThrewIntegrityError;

  // -------------------------------------------------------------------------
  // Invariant 6: External Industry Binary Parsers (0-ULP IEEE-754 Parity)
  // -------------------------------------------------------------------------
  const formatsVerified: ExportFormat[] = ['parquet', 'hdf5', 'npz', 'duckdb', 'csv', 'xlsx'];
  const scratchExportDir = mkdtempSync(join(tmpdir(), 'alife-science-export-'));
  const rowsVerified = 2_050;
  let maxUlpAcrossAllFormats = 0;
  let inv6Passed = false;
  try {
    const colNames = ['tick', 'energy_kj', 'residual'];
    const c0 = new Float64Array(rowsVerified);
    const c1 = new Float64Array(rowsVerified);
    const c2 = new Float64Array(rowsVerified);
    for (let r = 0; r < rowsVerified; r++) {
      c0[r] = r * 50;
      c1[r] = 100.125 + r * 1e-9;
      c2[r] = r % 2 === 0 ? 1.1102230246251565e-16 : 5e-324;
    }
    const cols = [c0, c1, c2];
    for (const fmt of formatsVerified) {
      const bundle = exportLosslessShardedDataset('probe', fmt, colNames, cols);
      writeFileSync(join(scratchExportDir, bundle.shards[0]!.filename), bundle.shards[0]!.bytes);
    }
    writeFileSync(
      join(scratchExportDir, 'expected.json'),
      JSON.stringify({
        columns: colNames,
        data: {
          tick: Array.from(c0, x => String(x)),
          energy_kj: Array.from(c1, x => String(x)),
          residual: Array.from(c2, x => String(x)),
        },
      }),
      'utf8',
    );
    const uvBin = resolveUvBinary();
    const proc = spawnSync(
      uvBin,
      [
        'run',
        '--with', 'numpy',
        '--with', 'pyarrow',
        '--with', 'h5py',
        '--with', 'duckdb',
        '--with', 'openpyxl',
        'python',
        join(rootDir, 'scripts/verify-binary-exports.py'),
        scratchExportDir,
      ],
      { encoding: 'utf8', timeout: 60_000 },
    );
    if (proc.status !== 0) {
      throw new Error(`verify-binary-exports.py failed:\n${proc.stdout}\n${proc.stderr}`);
    }
    const pyResult = JSON.parse(proc.stdout.trim()) as { verified: boolean; rows: number };
    maxUlpAcrossAllFormats = pyResult.verified ? 0 : 1;
    inv6Passed = pyResult.verified && pyResult.rows === rowsVerified;
  } finally {
    rmSync(scratchExportDir, { recursive: true, force: true });
  }

  // -------------------------------------------------------------------------
  // Invariant 7: Zero-3D Clean-Room Discipline & 13/13 Mandatory Release Gates
  // -------------------------------------------------------------------------
  const pkgJson = readFileSync(join(rootDir, 'package.json'), 'utf8').toLowerCase();
  const banned3dLibs = ['"three"', '"babylonjs"', '"@babylonjs', '"regl"', '"playcanvas"', '"cesium"'];
  const zero3dClean = banned3dLibs.every(lib => !pkgJson.includes(lib));
  const releaseReport = await verifyAllReleaseGates({ rootDir });
  const gatesPassedCount = releaseReport.gates.filter(g => g.passed).length;
  const inv7Passed = zero3dClean && releaseReport.allGatesPassed && gatesPassedCount === 13;

  // -------------------------------------------------------------------------
  // Invariant 8: Full-Rank 64x820 Check Observation Matrix (Zero Rank-32 Collapse)
  // -------------------------------------------------------------------------
  const mirrorDuplicateIds = new Set(['HW18', 'CQM13', 'CQM19', 'CQM20', 'CQM21']);
  const uniqueCheckCols: Float64Array[] = [];
  for (const sId of suiteIds) {
    const fam = suiteBundles[sId];
    for (const itemObs of fam.observations) {
      if (mirrorDuplicateIds.has(itemObs.id)) continue;
      const col = new Float64Array(seeds64.length);
      for (let i = 0; i < seeds64.length; i++) {
        col[i] = Number(itemObs.pairs[i]!.arms.intact!.score!);
      }
      uniqueCheckCols.push(col);
    }
  }
  const uncenteredQr = computePivotedQrRank(uniqueCheckCols, false, 1e-4);
  const centeredQr = computePivotedQrRank(uniqueCheckCols, true, 1e-4);
  const inv8Passed =
    uniqueCheckCols.length === 820 &&
    uncenteredQr.rank === 64 &&
    centeredQr.rank === 63 &&
    centeredQr.minPivot > 1e-3;

  // -------------------------------------------------------------------------
  // Invariant 9: All 75 Substrates (25 PM + 25 MF + 25 GW) Pairwise Distinct
  // -------------------------------------------------------------------------
  const pmProbe = [1.23456789012345e-5, -0.17345678901234, 0.34123456789012, 0.42198765432109, 0.83123456789012];
  const pmSigs = new Set(
    PRECISION_SUBSTRATES_25.map(pm =>
      pmProbe.map((v, idx) => applyPrecisionSubstrate(pm.id, v, 0.27 + 0.13 * idx).toPrecision(17)).join(','),
    ),
  );
  const mfProbePairs: readonly [number, number][] = [[0.25, 0.60], [0.55, 0.72], [-0.30, 0.18], [0.85, 0.35]];
  const mfSigs = new Set(
    MODEL_SUBSTRATES_25.map(mf =>
      mfProbePairs.map(([st, inp]) => stepModelSubstrate(mf.id, st, inp, 0.01).toPrecision(17)).join(','),
    ),
  );
  const gwProbe = [0.8, -0.4, 1.5, 0.2, -1.1, 0.6];
  const gwSigs = new Set(
    GEOMETRY_SUBSTRATES_25.map(gw =>
      Array.from(evaluateGeometrySubstrate(gw.id, gwProbe), v => v.toPrecision(15)).join(','),
    ),
  );
  const distinctPmCodecs = pmSigs.size;
  const distinctMfFamilies = mfSigs.size;
  const distinctGwOperators = gwSigs.size;
  const totalDistinctSubstrates = distinctPmCodecs + distinctMfFamilies + distinctGwOperators;
  const inv9Passed =
    distinctPmCodecs === 25 &&
    distinctMfFamilies === 25 &&
    distinctGwOperators === 25 &&
    totalDistinctSubstrates === 75;

  // -------------------------------------------------------------------------
  // Invariant 10: 100-Seed Embodied Creature Biome Stress Qualification ("100 passes")
  // -------------------------------------------------------------------------
  const totalSeedsTested = 100;
  let aliveCount = 0;
  let creviceSqueezedCount = 0;
  let maxFirstLawResidual100 = 0;
  let maxRelativeVolumeError100 = 0;
  for (let s = 100; s < 100 + totalSeedsTested; s++) {
    const w = new HeadlessSimulatedWorld(s, 'practice', { arm: 'intact' });
    w.advanceFrames(180);
    const c = w.creatures[0]!;
    if (c.alive) aliveCount += 1;
    if (c.crevicesSqueezed > 0) creviceSqueezedCount += 1;
    const eRes = c.ledger.residual();
    if (eRes > maxFirstLawResidual100) maxFirstLawResidual100 = eRes;
    const vErr = c.hydrostat.relativeVolumeError;
    if (vErr > maxRelativeVolumeError100) maxRelativeVolumeError100 = vErr;
  }
  const inv10Passed =
    aliveCount === totalSeedsTested &&
    creviceSqueezedCount >= 95 &&
    maxFirstLawResidual100 < 1e-12 &&
    maxRelativeVolumeError100 < 0.01;

  // -------------------------------------------------------------------------
  // Invariant 11: 2026 Frontier Quantum Contextuality, RS[15,11] Burst Codec & 25-Species Matrix
  // -------------------------------------------------------------------------
  const hoggar = evaluateHoggar64ContextualityWitness();
  const cega = evaluateCega18AndKcbsWitnesses();
  const cospec = evaluateCospectralTwinsJordanGap();
  const bell = evaluateXenomimicNoSignalingBellTwins(0.0);
  const rs = new ReedSolomonGf16Neuralese();
  const burstPkt = rs.encodeInterleavedVector11([0.85, -0.72, 0.44, -0.15, 0.91, -0.63, 0, 0.33, -0.88, 0.52, -0.27]);
  for (let k = 12; k < 20; k++) burstPkt[k] ^= 0x0d; // 32-bit contiguous burst
  const burstDec = rs.decodeInterleavedVector11(burstPkt);
  const distinctLineageSpecies = new Set(LINEAGE_SPECIES_25.map(s => `${s.id}:${s.modelSubstrateId}:${s.geometrySubstrateId}`)).size;
  const cospectralJordanGap = Math.abs(cospec.sigma1JordanCubicTrace - cospec.sigma0JordanCubicTrace);
  const inv11Passed =
    hoggar.quantumCorrelationSum === 315 &&
    hoggar.hoggarNchvSignedScore === 189 &&
    hoggar.qgtFrustratedCount === 63 &&
    cega.cegaMaxClassicalSatisfiedBases === 8 &&
    cega.cegaQuantumSatisfiedBases === 9 &&
    cospectralJordanGap === 384 &&
    cospec.srg16MaxEigenvalueDiff < 1e-9 &&
    bell.noSignalingMarginalDeviation < 1e-12 &&
    bell.quantumChshWinProbability > 0.85 &&
    burstDec.uncorrectableBlocks === 0 &&
    distinctLineageSpecies === 25;

  // -------------------------------------------------------------------------
  // Invariant 12: 100 Sequential Forensic Passes & 100-Seed Omni-Dome Biosphere Closure
  // -------------------------------------------------------------------------
  const crucible100 = runHundredPassForensicCrucible(2026);
  let omniDomeSeedsPassed = 0;
  let omniDomeMaxFirstLawResidual = 0;
  let omniDomeMaxCarbonError = 0;
  let omniDomeMaxNitrogenError = 0;
  for (let s = 100; s <= 199; s++) {
    const dome = new OmniBiomeDomeWorld(s);
    for (let t = 0; t < 20; t++) dome.step(0.1);
    const tel = dome.lastTelemetry;
    if (
      Number.isFinite(tel.totalSystemEnergyKj) &&
      tel.totalSystemEnergyKj > 0 &&
      tel.firstLawMaxAgentResidual < 1e-12 &&
      tel.totalCarbonMassError < 1e-10 &&
      tel.totalNitrogenMassError < 1e-10
    ) {
      omniDomeSeedsPassed += 1;
    }
    if (tel.firstLawMaxAgentResidual > omniDomeMaxFirstLawResidual) omniDomeMaxFirstLawResidual = tel.firstLawMaxAgentResidual;
    if (tel.totalCarbonMassError > omniDomeMaxCarbonError) omniDomeMaxCarbonError = tel.totalCarbonMassError;
    if (tel.totalNitrogenMassError > omniDomeMaxNitrogenError) omniDomeMaxNitrogenError = tel.totalNitrogenMassError;
  }
  const inv12Passed =
    crucible100.allStrictlyImproved &&
    crucible100.passedCount === 100 &&
    crucible100.maxFirstLawResidual < 1e-12 &&
    omniDomeSeedsPassed === 100 &&
    omniDomeMaxFirstLawResidual < 1e-12 &&
    omniDomeMaxCarbonError < 1e-10 &&
    omniDomeMaxNitrogenError < 1e-10;

  const allInvariantsPassed =
    inv1Passed &&
    inv2Passed &&
    inv3Passed &&
    inv4Passed &&
    inv5Passed &&
    inv6Passed &&
    inv7Passed &&
    inv8Passed &&
    inv9Passed &&
    inv10Passed &&
    inv11Passed &&
    inv12Passed;

  const receipt: ScientificIntegrityAuditReceipt = {
    schema: 'alife-grade-a-scientific-integrity-audit/v3.0',
    generatedAt: new Date().toISOString(),
    allInvariantsPassed,
    wallMs: Number((performance.now() - t0).toFixed(2)),
    invariants: {
      invariant1ZeroTheaterCodeScan: {
        passed: inv1Passed,
        bannedWrapperHits,
        creatureStepControlArmBranches,
        worldFastForwardOrganLoops,
      },
      invariant2NonAliasingAndVariance: {
        passed: inv2Passed,
        totalChecks: allSuites.totalChecks,
        uniqueIntactMeans: uniqueMeans.size,
        exactMirrorsVerified,
        organChannelsDistinctSham,
        minOrganChannelStd,
        minCheckIntactStd,
      },
      invariant3GuardrailAndFocalOrganFalsifiability: {
        passed: inv3Passed,
        intactSuitesCriteriaMet,
        negativeControlFlips,
      },
      invariant4Causal5ArmCreatureAndRealTimeGi: {
        passed: inv4Passed,
        intactAliveAndSqueezed,
        shamAliveAndDistinctHash,
        passiveStaysAtSpawn,
        catchLesionBlockedAtCrevice,
        stnLesionPlungesCliff,
        intact300sDelayedAversionAcceptance: intact300sAcc,
        traceLesion300sDelayedAcceptance: lesion300sAcc,
      },
      invariant5HeldOutSeedCustodyAndTamperTrap: {
        passed: inv5Passed,
        blockId: custody.receipt.blockId,
        seedCount: custody.receipt.seeds.length,
        anchorSequence: custody.headReceipt.sequence,
        tamperThrewIntegrityError,
      },
      invariant6IndustryBinaryExportersZeroUlp: {
        passed: inv6Passed,
        formatsVerified,
        rowsVerified,
        maxUlpAcrossAllFormats,
      },
      invariant7Zero3dAndReleaseGates13: {
        passed: inv7Passed,
        zero3dClean,
        gatesPassedCount,
      },
      invariant8FullRankCheckIndependence: {
        passed: inv8Passed,
        seedRows: seeds64.length,
        uniqueCheckColumns: uniqueCheckCols.length,
        uncenteredNumericalRank: uncenteredQr.rank,
        centeredNumericalRank: centeredQr.rank,
        minCenteredQrPivot: centeredQr.minPivot,
      },
      invariant9All75SubstratesPairwiseDistinct: {
        passed: inv9Passed,
        distinctPmCodecs,
        distinctMfFamilies,
        distinctGwOperators,
        totalDistinctSubstrates,
      },
      invariant10HundredSeedCreatureStressPass: {
        passed: inv10Passed,
        totalSeedsTested,
        aliveCount,
        creviceSqueezedCount,
        maxFirstLawResidual: maxFirstLawResidual100,
        maxRelativeVolumeError: maxRelativeVolumeError100,
      },
      invariant11Frontier2026QuantumCouncilAnd25Species: {
        passed: inv11Passed,
        hoggarLinesQuantum: hoggar.quantumCorrelationSum,
        hoggarNchvScore: hoggar.hoggarNchvSignedScore,
        cegaClassicalMax: cega.cegaMaxClassicalSatisfiedBases,
        cospectralJordanGap,
        noSignalingMarginalDev: bell.noSignalingMarginalDeviation,
        rs32BitBurstUncorrectableBlocks: burstDec.uncorrectableBlocks,
        distinctLineageSpecies,
      },
      invariant12HundredForensicPassesAndOmniDome100Seeds: {
        passed: inv12Passed,
        forensicPassesPassed: crucible100.passedCount,
        forensicMaxFirstLawResidual: crucible100.maxFirstLawResidual,
        forensicFinalChainSha256: crucible100.finalChainSha256,
        omniDomeSeedsPassed,
        omniDomeMaxFirstLawResidual,
        omniDomeMaxCarbonError,
        omniDomeMaxNitrogenError,
      },
    },
  };

  const outDir = join(rootDir, 'artifacts');
  await mkdir(outDir, { recursive: true });
  await storeEvidence(outDir, 'scientific-integrity-grade-a-receipt', receipt);
  return receipt;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const receipt = await runScientificIntegrityAudit();
  console.log(JSON.stringify(receipt, null, 2));
  if (!receipt.allInvariantsPassed) {
    process.exitCode = 1;
  }
}
