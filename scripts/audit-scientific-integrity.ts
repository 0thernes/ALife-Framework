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
import { exportLosslessShardedDataset, type ExportFormat } from '../src/export/sharded-exporter.ts';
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
  const bannedPatterns = ['arm5(', 'shamJitter', 'lesionJitter', '0.28 +'];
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
          intact: { score: measureCheckReadout(rptDesc, brokenIntact), energyResidual: sb.maxFirstLawResidual },
          passive: { score: measureCheckReadout(rptDesc, sb.passive) },
          shuffled: { score: measureCheckReadout(rptDesc, sb.shuffled) },
          lesion: { score: measureCheckReadout(rptDesc, focalLes) },
          sham: { score: measureCheckReadout(rptDesc, sb.sham) },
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

  const allInvariantsPassed =
    inv1Passed && inv2Passed && inv3Passed && inv4Passed && inv5Passed && inv6Passed && inv7Passed;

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
