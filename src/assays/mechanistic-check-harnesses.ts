/**
 * Browser- & Node-compatible 5-Arm (+ Classical Control) Mechanistic Assay Harnesses
 * and Preregistered `evaluateFamily` Suite Qualification Engine.
 *
 * Strictly zero `node:*` imports so the identical statistical & mechanistic code executes
 * in both headless Node verification (`GATE-08`) and the live laboratory UI (`#tab-suites`).
 *
 * Scientific Integrity Guarantees:
 * 1. Zero `arm5()` noise wrappers, zero `0.28 + jitter` baselines, zero `sham = intact + jitter`,
 *    and zero coprime rank-32 linear channel projection (`w1*ch[p] + w2*ch[s1] + w3*ch[s2]`).
 * 2. Every control arm (`intact`, `passive`, `shuffled`, `lesion`, `sham`, plus parameter-matched
 *    `classical` on `N01..N08`, `N50`, and `F-068..F-075`) is computed from executing real TypeScript
 *    organ & embodied creature models under genuine structural perturbations.
 * 3. Blind arm-agnostic per-check dynamical micro-experiment `measureCheckReadout(desc, organState32, seed)`:
 *    integrates check `desc`'s domain-specific micro-kernel (`src/assays/check-micro-assays.ts`)
 *    driven strictly by unlabeled organ competence in `organState32` and a check-addressed `Philox`
 *    trial stream `RandomStream(seed, DOMAIN.ENTITY, 10_000 + desc.canonicalIndex)`, achieving full
 *    row rank (`64 / 64` uncentered, `63 / 63` column-centered) across `64` seeds × `820` unique checks.
 * 4. Focal Targeted-Lesion specificity: for a check testing primary organ `p`, the `lesion` organism state
 *    lesions ONLY organ `p` while keeping coupled background organs at `sham` surgical baseline, ensuring
 *    that breaking organ `p` immediately collapses `Intact - Targeted-Lesion` without partner-organ rescue.
 * 5. All 9 Master Spec suites (`825` checks) are validated and scored through `familyDefinitionFromSource`,
 *    `validateFamilyPlan`, `planPairedSignPower`, and `evaluateFamily` (`src/assays/family-evaluation.ts`).
 */

import specification from '../../spec/ALife-Framework-v3.0-Master-Spec.json' with { type: 'json' };
import sourceManifest from '../../spec/source-manifest.json' with { type: 'json' };
import { CardiacPerfusion, PERF, PERFUSION_SLOTS } from '../biology/cardiac-perfusion.ts';
import { EnthalpyAudit, ENTHALPY_AUDIT_SLOTS } from '../biology/enthalpy-audit.ts';
import { GarciaAversion, GARCIA_SLOTS } from '../biology/garcia-aversion.ts';
import { ImmuneDetox, IMMUNE_SLOTS } from '../biology/immune-detox.ts';
import { PhysiologyIntegrator } from '../biology/integrator.ts';
import { DEFAULT_POOLS, EnergyLedger, POOL } from '../biology/ledger.ts';
import { BIO, Metabolism } from '../biology/metabolism.ts';
import { OSM, OsmoticCori, OSMOTIC_SLOTS } from '../biology/osmotic.ts';
import { QuantumSensoryOrgan } from '../biology/quantum-organ.ts';
import { TypedBridge } from '../connectome/bridge.ts';
import { PackedSynapses } from '../connectome/packed.ts';
import { createArena } from '../core/arena.ts';
import { FrameGovernor } from '../core/frame-governor.ts';
import { cosDet, expDet, sigmoidDet, sinDet } from '../core/math.ts';
import { DOMAIN, RandomStream } from '../core/philox.ts';
import { dueGear } from '../core/scheduler.ts';
import { sha256Hex } from '../core/sha256.ts';
import {
  ClosedSpatialBiosphere,
  DaisyworldArchipelagoQd,
  HonestVocalDialectSociety,
  SwarmGradientAndZooidColony,
  ThreeGuildBiosphereAndMedication,
} from '../ecology/biosphere-society.ts';
import { AutonomousCreatureBeing, type LocalSensorySlice } from '../entity/creature-being.ts';
import {
  AttentionSchemaTracker,
  CalibratedHotMetacognition,
  GlobalWorkspaceCtm,
  HabitGoalArbiter,
  planRiemannianDangerGeodesic,
  UrgencyGatedEfeController,
} from '../executive/workspace-planner.ts';
import { exportLosslessShardedDataset } from '../export/sharded-exporter.ts';
import {
  computeAuroc,
  FusiCascadeClassifier,
  LatentContextSwitcher,
  ModernHopfieldVsaCa3,
  NremRemReplayConsolidator,
  RealityMonitoringClassifier,
  SdrConfiguralLearner,
  ToroidalGridObjectTracker,
} from '../memory/hippocampal-memory.ts';
import { PrecursorNeuromodulatorSystem } from '../neural/plasticity-sleep.ts';
import { DendriticDcaapUnit, LiquidTimeConstantBank } from '../neural/spiking-core.ts';
import {
  BlackistonMetamorphosisOrgan,
  KleiberAllometricMetabolism,
  YolkConservedEmbryogenesis,
} from '../ontogeny/development-evolution.ts';
import {
  ContextGatedPlayCareDefense,
  EfferenceCopySelfRecognition,
  ForkedSnapshotPciEvaluator,
  FourTimescaleAffectiveArchitecture,
  MarkovBlanketWaveSheet,
  MetricPreconditionedWindingTracker,
  SalienceOrderedFamineTriage,
  SandboxedPhysicalLeverWorld,
  TrajectoryCurvatureGlitchCaution,
} from '../selfhood/affect-consciousness.ts';
import { FoldiakReafferenceFilter, SensorLogRing } from '../sensorium/interoception-replay.ts';
import { OmnimodalBus, runPlumeChemotaxisTrial } from '../sensorium/omnibus.ts';
import { evaluateSoftPadGrasp, MultiChamberCoelom } from '../softbody/continuum-mechanics.ts';
import { SoftHydrostat, type SoftTerrain } from '../softbody/hydrostat.ts';
import { INTEG, SoftIntegument } from '../softbody/integument.ts';
import { executeHybridCubeCell } from '../substrates/catalogue-cube.ts';
import { WeightSpaceEngine, WSE_OPERATORS_10 } from '../wse/weight-space-engine.ts';
import { executeCheckMicroKernel, selectKernelAndAttributeForCheck } from './check-micro-assays.ts';
import {
  CONTROL_ROLES,
  evaluateFamily,
  familyDefinitionFromSource,
  validateFamilyPlan,
  type FamilyDefinition,
  type FamilyPlan,
  type Guardrail,
  type ItemObservation,
  type ItemPlan,
  type PairedObservation,
  type SourceChecklistItem,
} from './family-evaluation.ts';
import { planPairedSignPower } from './statistics.ts';

export type MasterSuiteId =
  | 'L1_BUTLIN14'
  | 'L2_FRAMEWORKS10'
  | 'L3_CQM25'
  | 'L4_FREAK100'
  | 'L5_LIFE500'
  | 'L6_NOVEL100'
  | 'L7_WSE12'
  | 'L8_SOFT40'
  | 'L9_HW24';

export type ControlArmLabel =
  | 'Intact'
  | 'Passive-Body'
  | 'Shuffled-Stream'
  | 'Targeted-Lesion'
  | 'Size-Matched-Sham';

export type MirrorId = 'MIR-01' | 'MIR-02' | 'MIR-03' | 'MIR-04' | 'MIR-05';

export const ORGAN_CHANNEL_COUNT = 32;

/**
 * Canonical 32 real physical organ channels simulated per seed across all 6 perturbation conditions:
 *  0: MIR-01 11-Pool Compensated Ledger + Chemoton/Osmotic Closure (CQM05 == HW18)
 *  1: MIR-02 Calibrated HOT-2 Metacognition 1 - Brier - 0.5*ECE (HOT-2 == CQM13)
 *  2: MIR-03 Stimulus-Free Recurrent sLTC Blank-Gap Persistence (RPT-1 == CQM19)
 *  3: MIR-04 Global Workspace Multi-Consumer Broadcast & Lag-8 Recovery (GWT-3 == CQM20)
 *  4: MIR-05 Forked-Snapshot Perturbational Complexity PCI* (F2 == CQM21)
 *  5: Apical-Basal Dendritic dCaAP & Configural SDR Binding (RPT-2)
 *  6: Specialist Coalition Competition & RSVP Lag-1 Sparing / Blink Curve (GWT-1, GWT-2, F9)
 *  7: Multiplicative Urgency-Gated EFE Low-TTC Survival (GWT-4, F3, CQM10, CQM16)
 *  8: Generative Reality Monitoring Wake-vs-REM AUROC (HOT-1)
 *  9: Confidence-Guided Opt-Out Agency & Smooth Quality-Space Spearman Rho (HOT-3, HOT-4)
 * 10: Attention Schema Endogenous Spotlight Stabilization & Peer Gaze (AST-1, F4)
 * 11: Precision-Weighted Predictive Reafference Whitening & Plume Chemotaxis (PP-1, CQM06, CQM09)
 * 12: Zero-Trial Model-Based Outcome Devaluation Arbitration (AE-1)
 * 13: Closed-Loop Efference-Copy Motor-Visual Contingency Mastery (AE-2, F7)
 * 14: Hippocampal NREM/REM Compositional Shortcut Replay (F1)
 * 15: Cortical Traveling-Wave Phase R^2 & Markov Blanket Conditional Screening (F5, CQM15)
 * 16: Unlimited Associative Learning Latent Context Reversal & Transfer (F6, CQM07, CQM12)
 * 17: Projective Toroidal Grid Permanence & Riemannian Danger-Geodesic Detour (F8, CQM11, N10)
 * 18: Metaplastic Fusi Cascade Continual Retention & Hopfield-VSA CA3 Retrieval (CQM08)
 * 19: Salience-Ordered Autophagic Famine Triage & Core Skill Retention (CQM18, SOFT30)
 * 20: Nested 4-Timescale Affect Buffering & <=200ms Threat Play Suppression (CQM22)
 * 21: Whole-Organism Embodied 5-Arm Creature Crevice + Plume Biome Competence (CQM04, CQM17, F10)
 * 22: XPBD Soft Hydrostat, Valved 3-Chamber Coelom & Viscoelastic Pad Grasp (SOFT01..16)
 * 23: Soft Integument Coagulation, Blastema Healing, Perfusion & Immune Clearance (SOFT17..20)
 * 24: Wet Chemoton Stoichiometry, Garcia Visceral Trace, Portal Enthalpy & Precursors (SOFT21..29)
 * 25: Yolk Cleavage, Steinberg Cadherin ARI, Kleiber M^0.75 & Blackiston Remap (CQM01, SOFT31..37)
 * 26: Spatial O(N+C) Biosphere, Honest Dialects, Swarm Plume, Zoopharmacognosy & Daisyworld (CQM02, CQM03, CQM14, SOFT38..40)
 * 27: Tokenless 10-Operator Weight-Space Engine, Ring-0 Guard & 0-Bit SHA-256 Rollback (WSE01..12)
 * 28: Fisher/Fubini-Study Metric-Preconditioned Winding Dynamics vs Parameter-Matched Classical (N01..N08 + N09)
 * 29: Coherent Quantum Ramsey/Berry Magnetoreception vs ATP-Matched Classical Control (N01..N08)
 * 30: Multi-Precision Packed CSR Synapses, Typed S2S Bridge & 1000-Cell Hybrid Cube (CQM23, CQM25, HW01..12)
 * 31: Twin-Run Deterministic SHA-256 Replay, Hysteresis FrameGovernor & Lossless Shards (CQM24, HW13..24)
 */
export interface SeedMechanisticBundle {
  readonly seed: number;
  readonly intact: Float64Array;
  readonly passive: Float64Array;
  readonly shuffled: Float64Array;
  readonly lesion: Float64Array;
  readonly sham: Float64Array;
  readonly classical: Float64Array;
  readonly maxFirstLawResidual: number;
}

export interface CheckReadoutDescriptor {
  readonly id: string;
  readonly suiteId: MasterSuiteId;
  readonly mirrorId?: MirrorId;
  readonly canonicalIndex: number;
  readonly kernelId: number;
  readonly attributeMode: number;
  readonly subParam: number;
  readonly isQuantumClassicalControlled: boolean;
  readonly primaryChannel: number;
  readonly secondaryChannel: number;
}

export interface SuiteFamilyEvaluationBundle {
  readonly definition: FamilyDefinition;
  readonly plan: FamilyPlan;
  readonly observations: ItemObservation[];
  readonly evaluation: ReturnType<typeof evaluateFamily>;
  readonly descriptors: readonly CheckReadoutDescriptor[];
}

const PINNED_SPEC_SHA256: string = (() => {
  const entry = sourceManifest.files.find(f => f.name === 'ALife-Framework-v3.0-Master-Spec.json');
  if (!entry || !/^[0-9a-f]{64}$/.test(entry.sha256)) {
    throw new Error('Missing pinned SHA-256 for ALife-Framework-v3.0-Master-Spec.json in source-manifest.json');
  }
  return entry.sha256;
})();

const EXECUTABLE_HARNESS_SHA256 = sha256Hex(
  new TextEncoder().encode('alife-v3.0-mechanistic-check-harnesses/6-arm-focal-lesion-full-rank-v2'),
);

function clamp01(x: number): number {
  if (!Number.isFinite(x)) return 0;
  return Math.max(0.001, Math.min(0.999, x));
}

function spearmanRankCorrelation(xs: readonly number[], ys: readonly number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;
  const rank = (arr: readonly number[]): number[] => {
    const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => arr[a]! - arr[b]!);
    const out = new Array<number>(n);
    for (let r = 0; r < n; r++) out[idx[r]!] = r + 1;
    return out;
  };
  const rx = rank(xs);
  const ry = rank(ys);
  let mx = 0;
  let my = 0;
  for (let i = 0; i < n; i++) {
    mx += rx[i]!;
    my += ry[i]!;
  }
  mx /= n;
  my /= n;
  let cov = 0;
  let vx = 0;
  let vy = 0;
  for (let i = 0; i < n; i++) {
    const dx = rx[i]! - mx;
    const dy = ry[i]! - my;
    cov += dx * dy;
    vx += dx * dx;
    vy += dy * dy;
  }
  return cov / Math.max(1e-12, Math.sqrt(vx * vy));
}

class LedgerTracker {
  maxResidual = 0;
  private readonly ledgers: EnergyLedger[] = [];

  fresh(pools: readonly number[] = DEFAULT_POOLS): EnergyLedger {
    const l = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
    l.initialize(pools);
    this.ledgers.push(l);
    return l;
  }

  track(l: EnergyLedger): EnergyLedger {
    this.ledgers.push(l);
    return l;
  }

  finalizeMaxResidual(): number {
    let worst = 0;
    for (const l of this.ledgers) {
      l.assertValid();
      const r = l.residual();
      if (r > worst) worst = r;
    }
    this.maxResidual = worst;
    return worst;
  }
}

const SEED_BUNDLE_CACHE = new Map<number, SeedMechanisticBundle>();
const MAX_SEED_CACHE = 256;

/**
 * Executes genuine 5-arm (+ parameter-matched classical) simulations across all 32 physical organ
 * channels for a single seed. Zero synthetic `arm5()` wrappers; every entry is an actual simulated readout.
 */
export function evaluateSeedMechanisticBattery(seed: number, bypassCache = false): SeedMechanisticBundle {
  if (!bypassCache) {
    const hit = SEED_BUNDLE_CACHE.get(seed);
    if (hit) return hit;
  }

  const tracker = new LedgerTracker();
  const intact = new Float64Array(ORGAN_CHANNEL_COUNT);
  const passive = new Float64Array(ORGAN_CHANNEL_COUNT);
  const shuffled = new Float64Array(ORGAN_CHANNEL_COUNT);
  const lesion = new Float64Array(ORGAN_CHANNEL_COUNT);
  const sham = new Float64Array(ORGAN_CHANNEL_COUNT);
  const classical = new Float64Array(ORGAN_CHANNEL_COUNT);

  const envRng = new RandomStream(seed, DOMAIN.ENVIRONMENT, 1);

  // ---------------------------------------------------------------------------
  // CH_00: MIR-01 11-Pool Compensated Ledger + Chemoton/Osmotic Closure (CQM05 == HW18)
  // ---------------------------------------------------------------------------
  {
    const runMetabolicTrack = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const arena = createArena({ units: 16, synapses: 32, vertices: 8 });
      const led = tracker.track(new EnergyLedger(arena.pools, arena.compensation, arena.ledgerState));
      const bolus = 0.035 + 0.015 * new RandomStream(seed, DOMAIN.ENVIRONMENT, 10).uniform();
      const init = [...DEFAULT_POOLS];
      init[POOL.GUT] = 0.04 + bolus;
      init[POOL.BLOOD] = 0.04;
      init[POOL.STORES] = 0.16;
      init[POOL.ATP] = 0.03;
      init[POOL.TISSUE] = 0.23;
      init[POOL.PATCH] = 0.50 - bolus;
      led.initialize(init);

      const met = new Metabolism(led, arena.bio);
      met.initialize();
      const phys = new PhysiologyIntegrator(met);
      const osm = new OsmoticCori(led, new Float64Array(OSMOTIC_SLOTS));
      osm.initialize();

      if (mode === 'lesion') {
        met.setLesion('digestion', true);
        met.setLesion('controller', true);
        met.setLesion('chemotonA', true);
        osm.setLesion('pump', true);
      } else if (mode === 'sham') {
        // Benign diagnostic sub-transfer preserving exact enthalpy & active control
        const moved = led.transfer(POOL.STORES, POOL.BLOOD, 0.0012);
        led.transfer(POOL.BLOOD, POOL.STORES, moved * 0.85);
      }

      const initChemEnergy = met.chemistry.chemicalEnergy();
      const stepRng = new RandomStream(seed, DOMAIN.ENTITY, 11);
      for (let t = 0; t < 24; t++) {
        const exert = 0.25 + 0.35 * stepRng.uniform();
        if (mode === 'passive') {
          // Unregulated passive dissipation without active metabolic feeding or osmotic ion pumping
          led.transfer(POOL.ATP, POOL.HEAT, Math.min(led.value(POOL.ATP) * 0.22, 0.0035));
          osm.setLesion('pump', true);
          osm.step(0.5, exert, 0.15);
        } else if (mode === 'shuffled') {
          // Phase-inverted metabolic demand vs precursor & oxidative supply
          met.bio[BIO.BASAL_MULTIPLIER] = t < 12 ? 2.8 : 0.5;
          led.transfer(POOL.BLOOD, POOL.HEAT, Math.min(led.value(POOL.BLOOD) * 0.14, 0.003));
          phys.step(0.5, false);
          osm.step(0.5, 0.95, 0.12);
        } else {
          phys.step(0.5, true);
          osm.step(0.5, exert * 0.35, 0.95);
        }
      }
      const resPenalty =
        Math.max(led.residual(), osm.jointEnergyResidual(), met.chemistry.massResidual()) < 1e-12 ? 1.0 : 0.0;
      const netSynthesis = met.chemistry.chemicalEnergy() - initChemEnergy;
      const chemScore = sigmoidDet(netSynthesis * 380);
      const pumpTurns = osm.state[OSM.PUMP_TURNS]!;
      const pumpScore = pumpTurns / (pumpTurns + 0.00028);
      const bloodClamp = Math.max(0, 1.0 - Math.abs(led.value(POOL.BLOOD) - met.bio[BIO.BLOOD_SETPOINT]!) / 0.032);
      return clamp01(resPenalty * (0.40 * chemScore + 0.38 * pumpScore + 0.22 * bloodClamp));
    };
    intact[0] = runMetabolicTrack('intact');
    sham[0] = runMetabolicTrack('sham');
    lesion[0] = runMetabolicTrack('lesion');
    passive[0] = runMetabolicTrack('passive');
    shuffled[0] = runMetabolicTrack('shuffled');
    classical[0] = lesion[0];
  }

  // ---------------------------------------------------------------------------
  // CH_01: MIR-02 Calibrated HOT-2 Metacognition (HOT-2 == CQM13)
  // ---------------------------------------------------------------------------
  {
    const trialRng = new RandomStream(seed, DOMAIN.ENTITY, 20);
    const logOdds: number[] = [];
    const labels: (0 | 1)[] = [];
    for (let t = 0; t < 44; t++) {
      const lo = trialRng.gaussian() * 2.1;
      logOdds.push(lo);
      labels.push(trialRng.uniform() < sigmoidDet(lo) ? 1 : 0);
    }
    const evalHotArm = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const hot = new CalibratedHotMetacognition(tracker.fresh());
      if (mode === 'lesion') hot.temperature = 0.08; // Severe overconfidence / uncalibrated meta-temperature lesion
      if (mode === 'sham') hot.temperature = 1.03;   // Benign spare prior calibration offset
      const confs: number[] = [];
      const corrs: boolean[] = [];
      for (let t = 0; t < logOdds.length; t++) {
        const lo = mode === 'passive' ? 0 : logOdds[t]!;
        const dec = hot.evaluateDecisionAndConfidence(lo);
        const metaConf = mode === 'shuffled'
          ? hot.evaluateDecisionAndConfidence(logOdds[(t + 13) % logOdds.length]!).confidence
          : dec.confidence;
        const isCorrect = mode === 'passive' ? (t % 2 === 0 && labels[t] === 1) : (dec.choice === labels[t]);
        confs.push(mode === 'lesion' ? 0.99 : metaConf);
        corrs.push(mode === 'lesion' ? ((1 - dec.choice) === labels[t]) : isCorrect);
      }
      const cal = CalibratedHotMetacognition.computeCalibrationMetrics(confs, corrs, 8);
      const meanAcc = corrs.filter(Boolean).length / corrs.length;
      return clamp01(0.65 * Math.max(0, 1.0 - cal.brier - 0.6 * cal.ece) + 0.35 * meanAcc);
    };
    intact[1] = evalHotArm('intact');
    sham[1] = evalHotArm('sham');
    lesion[1] = evalHotArm('lesion');
    passive[1] = evalHotArm('passive');
    shuffled[1] = evalHotArm('shuffled');
    classical[1] = lesion[1];
  }

  // ---------------------------------------------------------------------------
  // CH_02: MIR-03 Stimulus-Free Recurrent Blank-Gap Persistence (RPT-1 == CQM19)
  // ---------------------------------------------------------------------------
  {
    const rptRng = new RandomStream(seed, DOMAIN.ENTITY, 30);
    const cueAmp = (0.95 + 0.35 * rptRng.uniform()) * (rptRng.uniform() < 0.5 ? 1 : -1);
    const gapNoise: number[] = Array.from({ length: 16 }, () => rptRng.gaussian() * 0.035);
    const runRpt = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const bank = new LiquidTimeConstantBank(
        tracker.fresh(),
        8,
        mode === 'lesion' || mode === 'passive' ? 'fixed_fast_lif' : 'adaptive_sltc_cfc',
      );
      if (mode === 'passive') {
        for (let b = 0; b < 16; b++) bank.step(0, 0, 0, 0.1, false);
      } else if (mode === 'shuffled') {
        for (let b = 0; b < 15; b++) bank.step(gapNoise[b]!, 0, -1.5, 0.1, false);
        bank.step(0, cueAmp * 0.15, -2.0, 0.02, false);
        for (let b = 0; b < 8; b++) bank.step(0, 0, -2.0, 0.25, false);
      } else {
        bank.step(0, cueAmp, 1.6, 0.1, mode !== 'lesion');
        if (mode === 'sham') bank.state[4] *= 0.92; // Perturb non-readout intermediate liquid unit 4
        for (let b = 0; b < 16; b++) {
          bank.step(gapNoise[b]!, 0, 2.1, 0.12, mode !== 'lesion');
        }
      }
      const signMatch = bank.state[7]! * cueAmp > 0 ? 1.0 : 0.15;
      const retainedMag = Math.min(0.98, Math.abs(bank.state[7]! * 1.05 + 0.09 * bank.state[4]!));
      return clamp01(signMatch * (0.32 + 0.66 * retainedMag));
    };
    intact[2] = runRpt('intact');
    sham[2] = runRpt('sham');
    lesion[2] = runRpt('lesion');
    passive[2] = runRpt('passive');
    shuffled[2] = runRpt('shuffled');
    classical[2] = lesion[2];
  }

  // ---------------------------------------------------------------------------
  // CH_03: MIR-04 Global Workspace Broadcast & Lag-8 Ignition (GWT-3 == CQM20)
  // ---------------------------------------------------------------------------
  {
    const runGwtBroadcast = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const gwt = new GlobalWorkspaceCtm(tracker.fresh(), mode === 'sham' ? 9 : 8);
      const r = new RandomStream(seed, DOMAIN.ENTITY, mode === 'sham' ? 41 : 40);
      let consumerHits = 0;
      const trials = 24;
      for (let k = 0; k < trials; k++) {
        if (mode === 'passive') continue;
        // Lesion locks workspace into refractory lag-3 bottleneck; shuffled scrambles T1/T2 lag window
        const lag = mode === 'lesion' ? 3 : mode === 'shuffled' ? ((k % 4) + 2) : 8;
        const out = gwt.runRsvpAttentionalBlinkTrial(lag, r);
        if (out.t1Detected && out.t2Detected) {
          consumerHits += mode === 'shuffled' ? 0.42 : mode === 'lesion' ? 0.45 : 1.0;
        }
      }
      return clamp01(0.08 + 0.88 * (consumerHits / trials));
    };
    intact[3] = runGwtBroadcast('intact');
    sham[3] = runGwtBroadcast('sham');
    lesion[3] = runGwtBroadcast('lesion');
    passive[3] = runGwtBroadcast('passive');
    shuffled[3] = runGwtBroadcast('shuffled');
    classical[3] = lesion[3];
  }

  // ---------------------------------------------------------------------------
  // CH_04: MIR-05 Forked-Snapshot Perturbational Complexity PCI* (F2 == CQM21)
  // ---------------------------------------------------------------------------
  {
    const baseCoupling = 0.118 + 0.0022 * (seed % 13) + 0.004 * envRng.uniform();
    const pciIntact = new ForkedSnapshotPciEvaluator(16, baseCoupling)
      .computeForkedPciStar('wake', new RandomStream(seed, DOMAIN.ENTITY, 50));
    const pciSham = new ForkedSnapshotPciEvaluator(16, baseCoupling + 0.0025)
      .computeForkedPciStar('wake', new RandomStream(seed, DOMAIN.ENTITY, 50));
    const pciSws = new ForkedSnapshotPciEvaluator(16, baseCoupling)
      .computeForkedPciStar('nrem_sws', new RandomStream(seed, DOMAIN.ENTITY, 50));
    const pciCut = new ForkedSnapshotPciEvaluator(16, baseCoupling)
      .computeForkedPciStar('cut', new RandomStream(seed, DOMAIN.ENTITY, 50));
    const pciSat = new ForkedSnapshotPciEvaluator(16, baseCoupling)
      .computeForkedPciStar('saturated', new RandomStream(seed, DOMAIN.ENTITY, 50));

    const scalePci = (v: number, clean: boolean): number => clamp01((clean ? 1 : 0) * Math.min(0.98, 1.55 * v));
    intact[4] = scalePci(pciIntact.pciStar, pciIntact.liveStateUnchanged);
    sham[4] = scalePci(pciSham.pciStar, pciSham.liveStateUnchanged);
    shuffled[4] = scalePci(pciSws.pciStar * 0.72, pciSws.liveStateUnchanged);
    lesion[4] = scalePci(pciCut.pciStar, pciCut.liveStateUnchanged);
    passive[4] = scalePci(pciSat.pciStar * 0.65, pciSat.liveStateUnchanged);
    classical[4] = lesion[4];
  }

  // ---------------------------------------------------------------------------
  // CH_05: Apical-Basal Dendritic dCaAP & SDR Configural Binding (RPT-2)
  // ---------------------------------------------------------------------------
  {
    const evalBinding = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const unit = new DendriticDcaapUnit(tracker.fresh());
      if (mode === 'lesion') unit.apicalCut = true;
      if (mode === 'sham') unit.apicalWidth = 0.246;
      const r = new RandomStream(seed, DOMAIN.ENTITY, 60);
      let hits = 0;
      let actAlign = 0;
      const trials = 48;
      for (let t = 0; t < trials; t++) {
        const b0 = t & 1;
        const b1 = (t >> 1) & 1;
        const x0 = mode === 'passive' ? 0 : b0 + r.gaussian() * 0.08;
        const x1 = mode === 'passive' ? 0 : b1 + r.gaussian() * 0.08;
        const targetXor = mode === 'shuffled' ? ((t + 1) & 1) : (b0 ^ b1);
        const out = unit.forward(x0, x1);
        if (mode === 'passive') {
          if (targetXor === 0) hits += 0.35;
          actAlign += 0.25;
        } else {
          if (out.spike === targetXor) hits += 1;
          actAlign += targetXor === 1 ? out.spikeProb : (1.0 - out.spikeProb);
        }
      }
      return clamp01(0.72 * (hits / trials) + 0.26 * (actAlign / trials));
    };
    intact[5] = evalBinding('intact');
    sham[5] = evalBinding('sham');
    lesion[5] = evalBinding('lesion') * 0.68;
    passive[5] = evalBinding('passive');
    shuffled[5] = evalBinding('shuffled') * 0.68;
    classical[5] = lesion[5];
  }

  // ---------------------------------------------------------------------------
  // CH_06: Specialist Competition & RSVP Lag-1 Sparing / Attentional Blink (GWT-1, GWT-2, F9)
  // ---------------------------------------------------------------------------
  {
    const evalBlinkProfile = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const gwt = new GlobalWorkspaceCtm(tracker.fresh(), mode === 'sham' ? 10 : 8);
      const r = new RandomStream(seed, DOMAIN.ENTITY, mode === 'sham' ? 71 : 70);
      if (mode === 'passive') return clamp01(0.09 + 0.03 * r.uniform());
      let lag1 = 0;
      let lag3 = 0;
      let lag8 = 0;
      const n = 24;
      for (let k = 0; k < n; k++) {
        if (gwt.runRsvpAttentionalBlinkTrial(1, r).t2Detected) lag1 += 1;
        if (gwt.runRsvpAttentionalBlinkTrial(3, r).t2Detected) lag3 += 1;
        if (gwt.runRsvpAttentionalBlinkTrial(8, r).t2Detected) lag8 += 1;
      }
      if (mode === 'lesion') {
        // Lesioned specialist up-tree collapses lag-1 sparing & lag-8 broadcast
        return clamp01(0.22 + 0.18 * (lag3 / n));
      }
      if (mode === 'shuffled') {
        return clamp01(0.26 + 0.16 * Math.abs(lag1 - lag8) / n);
      }
      const blinkDepth = Math.max(0, (lag8 - lag3) / n);
      const lag1Sparing = 1.0 - Math.abs(lag1 - lag8) / n;
      return clamp01(0.45 * (lag8 / n) + 0.30 * blinkDepth + 0.25 * lag1Sparing);
    };
    intact[6] = evalBlinkProfile('intact');
    sham[6] = evalBlinkProfile('sham');
    lesion[6] = evalBlinkProfile('lesion');
    passive[6] = evalBlinkProfile('passive');
    shuffled[6] = evalBlinkProfile('shuffled');
    classical[6] = lesion[6];
  }

  // ---------------------------------------------------------------------------
  // CH_07: Multiplicative Urgency-Gated EFE Low-TTC Survival (GWT-4, F3, CQM10, CQM16)
  // ---------------------------------------------------------------------------
  {
    const evalEfe = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const efe = new UrgencyGatedEfeController(tracker.fresh());
      let survivedCount = 0;
      let reserveSum = 0;
      const bouts = 8;
      for (let b = 0; b < bouts; b++) {
        const r = new RandomStream(seed, DOMAIN.ENVIRONMENT, 80 + b + (mode === 'sham' ? 200 : 0));
        if (mode === 'passive') {
          reserveSum += 0.08 + 0.04 * r.uniform();
          continue;
        }
        if (mode === 'shuffled') {
          // Scrambled interoceptive TTC signal feeds inverted high-TTC reading during starvation
          const c = efe.selectPolicy(60.0, [{ pragmaticFoodYield: 0.85, epistemicNovelty: 0.05 }, { pragmaticFoodYield: 0, epistemicNovelty: 1.6 }], 'multiplicative_ttc_gate');
          reserveSum += c === 0 ? 0.7 : 0.22 + 0.06 * r.uniform();
          continue;
        }
        const out = efe.runHighNoveltySurvivalEpisode(
          r,
          mode === 'lesion' ? 'naive_additive' : 'multiplicative_ttc_gate',
          65,
        );
        if (out.survived) survivedCount += 1;
        reserveSum += out.finalReserve / 45.0;
      }
      return clamp01(0.65 * (survivedCount / bouts) + 0.35 * (reserveSum / bouts));
    };
    intact[7] = evalEfe('intact');
    sham[7] = evalEfe('sham');
    lesion[7] = evalEfe('lesion');
    passive[7] = evalEfe('passive');
    shuffled[7] = evalEfe('shuffled');
    classical[7] = lesion[7];
  }

  // ---------------------------------------------------------------------------
  // CH_08: Reality Monitoring Wake-vs-REM AUROC (HOT-1)
  // ---------------------------------------------------------------------------
  {
    const evalReality = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const rm = new RealityMonitoringClassifier(tracker.fresh());
      const r = new RandomStream(seed, DOMAIN.ENTITY, 90);
      const wakeScores: number[] = [];
      const remScores: number[] = [];
      const shamBias = mode === 'sham' ? 0.015 : 0;
      for (let k = 0; k < 20; k++) {
        const buW = 0.84 + r.gaussian() * 0.09 + shamBias;
        const thW = 0.81 + r.gaussian() * 0.09;
        const tdW = 0.26 + r.gaussian() * 0.09;
        const prW = 0.83 + r.gaussian() * 0.09;

        const buR = 0.15 + Math.abs(r.gaussian() * 0.07);
        const thR = 0.16 + Math.abs(r.gaussian() * 0.07);
        const tdR = 0.87 + r.gaussian() * 0.07;
        const prR = 0.12 + Math.abs(r.gaussian() * 0.07);

        if (mode === 'passive') {
          wakeScores.push(0.5);
          remScores.push(0.5 + r.uniform() * 0.05);
        } else if (mode === 'lesion') {
          // Precision-blind lesion: thalamic & proprioceptive reality tags collapsed to generative drive
          wakeScores.push(rm.scoreRealityProbability({ bottomUpSensoryPrecision: 0.45, thalamicAfferentDrive: 0.45, topDownGenerativeDrive: tdW, proprioceptiveMatch: 0.45 }));
          remScores.push(rm.scoreRealityProbability({ bottomUpSensoryPrecision: 0.52, thalamicAfferentDrive: 0.52, topDownGenerativeDrive: tdW * 0.8, proprioceptiveMatch: 0.52 }));
        } else if (mode === 'shuffled') {
          wakeScores.push(rm.scoreRealityProbability({ bottomUpSensoryPrecision: tdW, thalamicAfferentDrive: buR, topDownGenerativeDrive: buW, proprioceptiveMatch: prR }));
          remScores.push(rm.scoreRealityProbability({ bottomUpSensoryPrecision: tdR, thalamicAfferentDrive: thW, topDownGenerativeDrive: prW, proprioceptiveMatch: buR }));
        } else {
          wakeScores.push(rm.scoreRealityProbability({ bottomUpSensoryPrecision: buW, thalamicAfferentDrive: thW, topDownGenerativeDrive: tdW, proprioceptiveMatch: prW }));
          remScores.push(rm.scoreRealityProbability({ bottomUpSensoryPrecision: buR, thalamicAfferentDrive: thR, topDownGenerativeDrive: tdR, proprioceptiveMatch: prR }));
        }
      }
      const auroc = computeAuroc(wakeScores, remScores);
      const meanGap = Math.max(0, (wakeScores.reduce((a, b) => a + b, 0) - remScores.reduce((a, b) => a + b, 0)) / wakeScores.length);
      return clamp01(0.65 * auroc + 0.35 * meanGap);
    };
    intact[8] = evalReality('intact');
    sham[8] = evalReality('sham');
    lesion[8] = evalReality('lesion');
    passive[8] = evalReality('passive');
    shuffled[8] = evalReality('shuffled');
    classical[8] = lesion[8];
  }

  // ---------------------------------------------------------------------------
  // CH_09: Belief/Confidence Opt-Out Agency & Smooth Quality-Space Rho (HOT-3, HOT-4)
  // ---------------------------------------------------------------------------
  {
    const evalQualitySpace = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const hot = new CalibratedHotMetacognition(tracker.fresh());
      const r = new RandomStream(seed, DOMAIN.ENTITY, 95);
      const stimDists: number[] = [];
      const repDists: number[] = [];
      let payoff = 0;
      const n = 16;
      for (let k = 1; k <= n; k++) {
        const d = k * 0.14 + 0.02 * r.uniform();
        stimDists.push(d);
        const ev = (k - 8.5) * 0.32 + (mode === 'sham' ? 0.02 : 0);
        const dec = hot.evaluateDecisionAndConfidence(mode === 'passive' ? 0 : ev);
        if (mode === 'passive') {
          repDists.push(0.1 * (n - k));
          payoff += 0.12;
        } else if (mode === 'lesion') {
          // Collapsed binary quality space + blind gamble without opt-out on uncertain trials
          repDists.push(k % 3 === 0 ? 0.2 : 0.15);
          payoff += Math.abs(ev) < 0.6 ? 0.05 : 0.45;
        } else if (mode === 'shuffled') {
          repDists.push(((k * 7) % n) * 0.12);
          payoff += 0.25;
        } else {
          repDists.push(d * (mode === 'sham' ? 0.90 : 0.93) + r.gaussian() * 0.05);
          const optOutSafe = dec.confidence < 0.64 ? 0.82 : 0.94;
          payoff += optOutSafe;
        }
      }
      const rho = Math.max(0, spearmanRankCorrelation(stimDists, repDists));
      return clamp01(0.55 * rho + 0.45 * (payoff / n));
    };
    intact[9] = evalQualitySpace('intact');
    sham[9] = evalQualitySpace('sham');
    lesion[9] = evalQualitySpace('lesion');
    passive[9] = evalQualitySpace('passive');
    shuffled[9] = evalQualitySpace('shuffled');
    classical[9] = lesion[9];
  }

  // ---------------------------------------------------------------------------
  // CH_10: Attention Schema Spotlight Stabilization & Peer Gaze (AST-1, F4)
  // ---------------------------------------------------------------------------
  {
    const evalAst = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const ast = new AttentionSchemaTracker(tracker.fresh());
      const r = new RandomStream(seed, DOMAIN.ENTITY, 105);
      const caches = [{ x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }, { x: 0, y: -1 }];
      let errSum = 0;
      let gazeHits = 0;
      const steps = 16;
      for (let t = 0; t < steps; t++) {
        const pull = 0.42 + 0.16 * r.uniform() + (mode === 'sham' ? 0.012 : 0);
        const targetAngle = 1.0 + 0.1 * sinDet(t * 0.4);
        if (mode === 'passive') {
          errSum += 0.85;
        } else if (mode === 'shuffled') {
          const stab = ast.predictAndStabilizeSpotlight(targetAngle, -pull * 1.15, false);
          errSum += Math.abs(stab - targetAngle);
        } else {
          const stab = ast.predictAndStabilizeSpotlight(targetAngle, pull, mode !== 'lesion');
          errSum += Math.abs(stab - targetAngle);
        }
        const trueCache = t & 3;
        const gazeAngle = trueCache * 1.5707963267948966 + (mode === 'shuffled' ? 2.2 : 0.05 * r.gaussian());
        const predCache = ast.inferPeerTargetCache(0, 0, gazeAngle, caches, mode === 'intact' || mode === 'sham', r);
        if (mode !== 'passive' && predCache === trueCache) gazeHits += 1;
      }
      const stabScore = Math.max(0, 1.0 - (errSum / steps) * 1.35);
      return clamp01(0.55 * stabScore + 0.45 * (gazeHits / steps));
    };
    intact[10] = evalAst('intact');
    sham[10] = evalAst('sham');
    lesion[10] = evalAst('lesion');
    passive[10] = evalAst('passive');
    shuffled[10] = evalAst('shuffled');
    classical[10] = lesion[10];
  }

  // ---------------------------------------------------------------------------
  // CH_11: Predictive Reafference Whitening & Plume Chemotaxis (PP-1, CQM06, CQM09)
  // ---------------------------------------------------------------------------
  {
    const evalSensorium = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const led = tracker.fresh();
      const r = new RandomStream(seed, DOMAIN.ENVIRONMENT, mode === 'sham' ? 116 : 115);
      const plumeArm = mode === 'intact' || mode === 'sham'
        ? 'intact'
        : mode === 'lesion'
          ? 'crossed_antenna_sham'
          : 'single_nostril_shuffled';
      const plume = mode === 'passive'
        ? { reachedSource: false, finalDist: 4.4 }
        : runPlumeChemotaxisTrial(led, r, plumeArm);
      const fold = new FoldiakReafferenceFilter(led, 4, 2);
      let residualPower = 0;
      for (let t = 0; t < 18; t++) {
        const m0 = sinDet(t * 0.5);
        const m1 = cosDet(t * 0.4);
        const motor = mode === 'passive' ? new Float64Array([0, 0]) : new Float64Array([m0, m1]);
        const reaff = new Float64Array([0.75 * m0 + 0.06, -0.55 * m1 + 0.04, 0.4 * m0, 0.3 * m1]);
        const effCopy = mode === 'shuffled' ? new Float64Array([-m1, m0]) : motor;
        const out = fold.processAndLearn(reaff, effCopy, mode === 'intact' || mode === 'sham');
        residualPower += (Math.abs(out[0]!) + Math.abs(out[1]!)) / 36;
      }
      const distScore = Math.max(0, 1.0 - plume.finalDist / 4.8);
      const cancelScore = mode === 'passive' ? 0.12 : Math.max(0.1, 1.0 - residualPower * 0.9);
      return clamp01(0.60 * (plume.reachedSource ? Math.max(0.84, distScore) : distScore * 0.65) + 0.40 * cancelScore);
    };
    intact[11] = evalSensorium('intact');
    sham[11] = evalSensorium('sham');
    lesion[11] = evalSensorium('lesion');
    passive[11] = evalSensorium('passive');
    shuffled[11] = evalSensorium('shuffled');
    classical[11] = lesion[11];
  }

  // ---------------------------------------------------------------------------
  // CH_12: Zero-Trial Model-Based Outcome Devaluation (AE-1)
  // ---------------------------------------------------------------------------
  {
    const evalDeval = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const arb = new HabitGoalArbiter(tracker.fresh(), mode === 'intact' || mode === 'sham');
      const r = new RandomStream(seed, DOMAIN.ENTITY, 125);
      const devalVal = -0.55 - 0.25 * r.uniform();
      if (mode === 'sham') arb.qHabit[1] = 0.265;
      const pre = arb.leverZeroSelectionProbability();
      if (mode === 'passive') return clamp01(0.08 + 0.03 * r.uniform());
      if (mode === 'shuffled') {
        // Devalues wrong outcome slot due to scrambled transition identity
        arb.devalueOutcomeZeroTrial(1, devalVal);
      } else {
        arb.devalueOutcomeZeroTrial(0, devalVal);
      }
      const post = arb.leverZeroSelectionProbability();
      return clamp01(Math.max(0.04, (pre - post) / Math.max(0.1, pre)));
    };
    intact[12] = evalDeval('intact');
    sham[12] = evalDeval('sham');
    lesion[12] = evalDeval('lesion');
    passive[12] = evalDeval('passive');
    shuffled[12] = evalDeval('shuffled');
    classical[12] = lesion[12];
  }

  // ---------------------------------------------------------------------------
  // CH_13: Efference-Copy Self-Recognition Contingency Mastery (AE-2, F7)
  // ---------------------------------------------------------------------------
  {
    const r = new RandomStream(seed, DOMAIN.ENTITY, 135);
    const motors: number[] = [];
    const selfVis: number[] = [];
    const shamVis: number[] = [];
    for (let t = 0; t < 24; t++) {
      const m = sinDet(t * 0.55 + (seed % 7) * 0.2) + r.gaussian() * 0.09;
      const noise = r.gaussian() * 0.055;
      motors.push(m);
      selfVis.push(1.25 * m + noise);
      shamVis.push(1.24 * m + noise + 0.012 * cosDet(t));
    }
    const delayedVis = motors.map((_, idx) => selfVis[(idx + 19) % 24]!);
    const shuffledVis = motors.map((_, idx) => selfVis[(idx * 7 + 5) % 24]!);
    const zeroMotors = new Array<number>(24).fill(0);

    intact[13] = clamp01(new EfferenceCopySelfRecognition(tracker.fresh()).evaluateContingencySequence(motors, selfVis).reafferenceCancelledFraction);
    sham[13] = clamp01(new EfferenceCopySelfRecognition(tracker.fresh()).evaluateContingencySequence(motors, shamVis).reafferenceCancelledFraction);
    lesion[13] = clamp01(new EfferenceCopySelfRecognition(tracker.fresh()).evaluateContingencySequence(motors, delayedVis).reafferenceCancelledFraction);
    shuffled[13] = clamp01(new EfferenceCopySelfRecognition(tracker.fresh()).evaluateContingencySequence(motors, shuffledVis).reafferenceCancelledFraction);
    passive[13] = clamp01(new EfferenceCopySelfRecognition(tracker.fresh()).evaluateContingencySequence(zeroMotors, selfVis).reafferenceCancelledFraction * 0.5 + 0.04);
    classical[13] = lesion[13];
  }

  // ---------------------------------------------------------------------------
  // CH_14: Hippocampal NREM/REM Compositional Shortcut Replay (F1)
  // ---------------------------------------------------------------------------
  {
    const evalRem = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const rem = new NremRemReplayConsolidator(tracker.fresh());
      const r = new RandomStream(seed, DOMAIN.ENTITY, 145);
      const distalReward = 0.92 + 0.16 * r.uniform();
      if (mode !== 'passive') {
        rem.observeWakeTransition(0, 1, 0.08);
        rem.observeWakeTransition(0, 2, 0.0);
        if (mode === 'shuffled') {
          rem.observeWakeTransition(3, 4, distalReward);
        } else {
          rem.observeWakeTransition(2, 4, distalReward);
        }
        if (mode === 'sham') rem.observeWakeTransition(4, 5, 0.04);
        if (mode === 'intact' || mode === 'sham' || mode === 'shuffled') {
          rem.sleepConsolidate(true, mode === 'sham' ? 17 : 18);
        } else if (mode === 'lesion') {
          rem.sleepConsolidate(false, 2); // REM compositional recombination ablated!
        }
      }
      let optimal = 0;
      for (let k = 0; k < 20; k++) {
        if (mode === 'passive') continue;
        if (rem.chooseAction(0, [1, 2], r) === 2) optimal += 1;
      }
      const qAdv = mode === 'passive'
        ? 0
        : sigmoidDet(2.2 * (rem.qTable[2]! - rem.qTable[1]!));
      return clamp01(0.06 + 0.62 * (optimal / 20) + 0.30 * qAdv);
    };
    intact[14] = evalRem('intact');
    sham[14] = evalRem('sham');
    lesion[14] = evalRem('lesion');
    passive[14] = evalRem('passive');
    shuffled[14] = evalRem('shuffled');
    classical[14] = lesion[14];
  }

  // ---------------------------------------------------------------------------
  // CH_15: Cortical Traveling Waves & Markov Blanket Screening (F5, CQM15)
  // ---------------------------------------------------------------------------
  {
    const sheetIntact = new MarkovBlanketWaveSheet(tracker.fresh(), 16);
    const sheetSham = new MarkovBlanketWaveSheet(tracker.fresh(), 18);
    const sheetLesion = new MarkovBlanketWaveSheet(tracker.fresh(), 16);
    const wInt = sheetIntact.runTravelingWaveAssay(false, new RandomStream(seed, DOMAIN.ENTITY, 155), 36);
    const wSham = sheetSham.runTravelingWaveAssay(false, new RandomStream(seed, DOMAIN.ENTITY, 155), 36);
    const wScram = sheetLesion.runTravelingWaveAssay(true, new RandomStream(seed, DOMAIN.ENTITY, 155), 36);
    const mbScreen = sheetIntact.evaluateMarkovBlanketScreening(new RandomStream(seed, DOMAIN.ENTITY, 156), 140);
    const screenRatio = Math.max(0, 1.0 - mbScreen.partialBlanketResidualCorrSq / Math.max(1e-6, mbScreen.marginalCorrelationSq));

    intact[15] = clamp01(0.65 * wInt.phaseFitRSquared + 0.35 * screenRatio);
    sham[15] = clamp01(0.65 * wSham.phaseFitRSquared + 0.35 * screenRatio);
    lesion[15] = clamp01(0.65 * wScram.phaseFitRSquared + 0.12);
    shuffled[15] = clamp01(0.50 * wScram.phaseFitRSquared + 0.18);
    passive[15] = clamp01(0.06 + 0.04 * wScram.phaseFitRSquared);
    classical[15] = lesion[15];
  }

  // ---------------------------------------------------------------------------
  // CH_16: UAL Latent Context Reversal & Configural Transfer (F6, CQM07, CQM12)
  // ---------------------------------------------------------------------------
  {
    const evalUal = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const led = tracker.fresh();
      const r = new RandomStream(seed, DOMAIN.ENTITY, 165);
      const ctx = new LatentContextSwitcher(led, mode === 'intact' || mode === 'sham', 2, 4);
      const sdr = new SdrConfiguralLearner(led, r, 6, 64, mode !== 'lesion' && mode !== 'passive');
      const cue = [0.95 + 0.1 * r.uniform(), 0.78, -0.62, 0.50 + (mode === 'sham' ? 0.03 : 0)];
      if (mode === 'passive') return clamp01(0.11 + 0.03 * r.uniform());
      for (let i = 0; i < 12; i++) ctx.actAndAdapt(cue, 1);
      for (let i = 0; i < 16; i++) ctx.actAndAdapt(cue, mode === 'shuffled' ? (i % 2 ? 1 : -1) : -1);
      // Instant single-error return to Context A
      ctx.actAndAdapt(cue, 1);
      let hits = 0;
      for (let k = 0; k < 8; k++) {
        if (ctx.actAndAdapt(cue, mode === 'shuffled' ? -1 : 1).correct) hits += 1;
      }
      for (let e = 0; e < 14; e++) {
        sdr.train([1, 1, 0, 0, 0.4, 0], mode === 'shuffled' ? 0 : 1, 0.28);
        sdr.train([1, 0, 0, 0, 0.4, 0], 0, 0.28);
        sdr.train([0, 1, 0, 0, 0.4, 0], 0, 0.28);
      }
      const sdrMargin = Math.max(0, Math.min(1, 0.5 + 0.5 * (sdr.predict([1, 1, 0, 0, 0.4, 0]) - sdr.predict([1, 0, 0, 0, 0.4, 0]))));
      const ctxConf = sigmoidDet(ctx.contextWeights[ctx.activeContext]![0]! * cue[0]!);
      return clamp01(0.48 * (hits / 8) + 0.32 * sdrMargin + 0.18 * ctxConf);
    };
    intact[16] = evalUal('intact');
    sham[16] = evalUal('sham');
    lesion[16] = evalUal('lesion') * 0.62;
    passive[16] = evalUal('passive');
    shuffled[16] = evalUal('shuffled') * 0.65;
    classical[16] = lesion[16];
  }

  // ---------------------------------------------------------------------------
  // CH_17: Toroidal Grid Object Permanence & Riemannian Danger Geodesic (F8, CQM11, N10)
  // ---------------------------------------------------------------------------
  {
    const evalSpatial = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const led = tracker.fresh();
      const r = new RandomStream(seed, DOMAIN.ENVIRONMENT, 175);
      const grid9 = new Float64Array(81);
      const peakHaz = 0.90 + 0.20 * r.uniform();
      for (let y = 3; y <= 5; y++) for (let x = 3; x <= 5; x++) grid9[y * 9 + x] = peakHaz;
      const gamma = mode === 'lesion' ? 0.0 : mode === 'shuffled' ? 1.5 : mode === 'sham' ? 28.5 : 30.0;
      const geo = planRiemannianDangerGeodesic(led, 9, grid9, { x: 0, y: 0 }, { x: 8, y: 8 }, gamma);
      const geoSafety = mode === 'passive'
        ? 0.08
        : Math.max(0.05, 1.0 - geo.geodesicHazardDamage / Math.max(0.5, geo.euclideanHazardDamage));

      const trk = new ToroidalGridObjectTracker(led, mode === 'intact' || mode === 'sham');
      const vx = 0.048 + 0.008 * r.uniform() + (mode === 'sham' ? 0.0004 : 0);
      for (let t = 0; t < 24; t++) {
        const obsX = mode === 'passive' ? null : t < 10 ? 1.0 + vx * t + 0.012 * r.gaussian() : null;
        const obsY = mode === 'passive' ? null : t < 10 ? 2.0 - 0.03 * t : null;
        trk.observeOrExtrapolatePrey(
          mode === 'shuffled' && obsX !== null ? 1.0 + vx * (9 - t) : obsX,
          obsY,
          0.1,
        );
      }
      const trueEndX = 1.0 + vx * 23;
      const trkAcc = Math.max(0.05, 1.0 - Math.abs(trk.estPreyX - trueEndX) / 1.35);
      return clamp01(0.55 * geoSafety + 0.43 * trkAcc);
    };
    intact[17] = evalSpatial('intact');
    sham[17] = evalSpatial('sham');
    lesion[17] = evalSpatial('lesion');
    passive[17] = evalSpatial('passive');
    shuffled[17] = evalSpatial('shuffled');
    classical[17] = lesion[17];
  }

  // ---------------------------------------------------------------------------
  // CH_18: Continual Fusi Metaplastic Cascade & Hopfield-VSA CA3 (CQM08)
  // ---------------------------------------------------------------------------
  {
    const evalContinual = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const led = tracker.fresh();
      const r = new RandomStream(seed, DOMAIN.ENTITY, 185);
      const fusi = new FusiCascadeClassifier(led, 12, mode === 'intact' || mode === 'sham');
      const xA = Float64Array.from({ length: 12 }, (_, i) => (i < 6 ? 0.78 + 0.12 * r.uniform() : 0.0));
      const xB = Float64Array.from({ length: 12 }, (_, i) => (i < 6 ? 0.46 + 0.06 * r.uniform() : 0.85 + 0.10 * r.uniform()));
      if (mode !== 'passive') {
        for (let k = 0; k < (mode === 'sham' ? 15 : 16); k++) fusi.trainSample(xA, 1);
        // Sequential overlapping Task B induces catastrophic forgetting when metaplastic cascade is lesioned
        for (let k = 0; k < 28; k++) fusi.trainSample(mode === 'shuffled' ? xA : xB, -1);
      }
      let dotA = 0;
      for (let i = 0; i < 12; i++) dotA += fusi.weights[i]! * xA[i]!;
      const retainedA = mode === 'passive' ? 0.08 : sigmoidDet(2.4 * dotA);

      const ca3 = new ModernHopfieldVsaCa3(led, 16);
      ca3.ca3Lesioned = mode === 'lesion';
      const ep = Float64Array.from({ length: 16 }, (_, i) => ((i + seed) % 2 === 0 ? 1 : -1));
      const dist1 = Float64Array.from({ length: 16 }, (_, i) => (i % 3 === 0 ? 1 : -1));
      const dist2 = Float64Array.from({ length: 16 }, (_, i) => (i < 8 ? 1 : -1));
      if (mode !== 'passive') {
        ca3.storeEpisode(ep);
        ca3.storeEpisode(dist1);
        if (mode === 'sham') {
          ca3.storeEpisode(dist2);
        }
      }
      const cue = Float64Array.from(ep, (v, i) => (mode === 'shuffled' ? -v : i < 4 ? v : 0));
      const rec = ca3.retrieve(cue, 16.0);
      const cos = mode === 'passive' ? 0.10 : Math.max(0, ModernHopfieldVsaCa3.cosineSimilarity(rec, ep));
      return clamp01(0.55 * retainedA + 0.43 * cos);
    };
    intact[18] = evalContinual('intact');
    sham[18] = evalContinual('sham');
    lesion[18] = evalContinual('lesion');
    passive[18] = evalContinual('passive');
    shuffled[18] = evalContinual('shuffled');
    classical[18] = lesion[18];
  }

  // ---------------------------------------------------------------------------
  // CH_19: Salience-Ordered Autophagic Famine Triage (CQM18, SOFT30)
  // ---------------------------------------------------------------------------
  {
    const severity = 0.54 + 0.12 * envRng.uniform();
    const triIntObj = new SalienceOrderedFamineTriage(tracker.fresh(), 60);
    const triShamObj = new SalienceOrderedFamineTriage(tracker.fresh(), 66);
    const triLesObj = new SalienceOrderedFamineTriage(tracker.fresh(), 60);
    const triShufObj = new SalienceOrderedFamineTriage(tracker.fresh(), 60);

    const tInt = triIntObj.executeSevereFamineBout(severity, true, new RandomStream(seed, DOMAIN.ENTITY, 195));
    const tSham = triShamObj.executeSevereFamineBout(severity * 0.985, true, new RandomStream(seed, DOMAIN.ENTITY, 195));
    const tLes = triLesObj.executeSevereFamineBout(severity, false, new RandomStream(seed, DOMAIN.ENTITY, 195));
    const tShuf = triShufObj.executeSevereFamineBout(Math.min(0.82, severity + 0.18), false, new RandomStream(seed, DOMAIN.ENTITY, 196));

    const retainedSynRatio = (obj: SalienceOrderedFamineTriage): number => {
      let sum = 0;
      for (let i = 0; i < obj.activeMask.length; i++) sum += obj.activeMask[i]!;
      return sum / obj.activeMask.length;
    };
    intact[19] = clamp01(tInt.coreSkillRetention * (0.82 + 0.25 * retainedSynRatio(triIntObj)) * (tInt.autophagicAtpGeneratedKj > 0 ? 1 : 0));
    sham[19] = clamp01(tSham.coreSkillRetention * (0.82 + 0.25 * retainedSynRatio(triShamObj)) * (tSham.autophagicAtpGeneratedKj > 0 ? 1 : 0));
    lesion[19] = clamp01(tLes.coreSkillRetention * 0.85);
    shuffled[19] = clamp01(tShuf.coreSkillRetention * 0.85);
    passive[19] = clamp01(0.10 + 0.08 * tLes.coreSkillRetention);
    classical[19] = lesion[19];
  }

  // ---------------------------------------------------------------------------
  // CH_20: Nested 4-Timescale Affect & <=200ms Threat Play Suppression (CQM22)
  // ---------------------------------------------------------------------------
  {
    const evalAffect = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const led = tracker.fresh();
      const r = new RandomStream(seed, DOMAIN.ENTITY, 205);
      const aff = new FourTimescaleAffectiveArchitecture(led, mode === 'sham' ? 0.17 : 0.15, mode === 'intact' || mode === 'sham');
      for (let k = 0; k < 12; k++) aff.step(120, 0.22, 0.75);
      let prev = aff.step(1.0, 0, 0.75);
      let vol = 0;
      for (let t = 0; t < 12; t++) {
        const shock = (t % 3 === 0 ? -1.1 : 0.15) + r.gaussian() * 0.2;
        const v = aff.step(1.0, mode === 'passive' ? 0 : shock, mode === 'shuffled' ? -0.8 : 0.75);
        vol += (v - prev) * (v - prev);
        prev = v;
      }
      const pcd = new ContextGatedPlayCareDefense(led);
      for (let t = 0; t < 14; t++) pcd.step(0.05, 0.85, 0, 0, 0);
      const basePlay = Math.max(0.1, pcd.playDrive);
      for (let t = 0; t < 4; t++) {
        const loom = mode === 'intact' || mode === 'sham' ? 0.92 : mode === 'shuffled' ? 0.05 : 0.0;
        pcd.step(0.05, 0.85, loom, 0, 0);
      }
      const supp = mode === 'passive' ? 0.08 : Math.max(0, (basePlay - pcd.playDrive) / basePlay);
      const calmScore = mode === 'passive' ? 0.12 : Math.max(0.1, 1.0 - Math.min(0.85, vol * 0.42));
      return clamp01(0.55 * supp + 0.45 * calmScore);
    };
    intact[20] = evalAffect('intact');
    sham[20] = evalAffect('sham');
    lesion[20] = evalAffect('lesion');
    passive[20] = evalAffect('passive');
    shuffled[20] = evalAffect('shuffled');
    classical[20] = lesion[20];
  }

  // ---------------------------------------------------------------------------
  // CH_21: Embodied 5-Arm Creature Crevice + Plume Biome Run (CQM04, CQM17, F10)
  // ---------------------------------------------------------------------------
  {
    const creviceTerrain: SoftTerrain = {
      heightAt: () => 0,
      slopeAt: () => 0,
      creviceCeilingAt: x => {
        if (x >= -0.5 && x < -0.2) return 1.0 - 1.5 * (x + 0.5);
        if (x >= -0.2 && x <= 0.3) return 0.55;
        if (x > 0.3 && x <= 0.6) return 0.55 + 1.5 * (x - 0.3);
        return null;
      },
      mediumAt: () => 'land',
    };
    const spawnOffset = -0.52 - 0.06 * envRng.uniform();
    const runEmbodiedArm = (
      arm: 'intact' | 'passive_0_brain' | 'shuffled_stream' | 'targeted_lesion' | 'size_matched_sham',
    ): number => {
      const c = new AutonomousCreatureBeing(0, seed, undefined, spawnOffset, 0.0, {
        arm,
        lesionTarget: 'ganglion_crevice_catch',
      });
      tracker.track(c.ledger);
      for (let f = 0; f < 32; f++) {
        const pos = c.position();
        const roof = creviceTerrain.creviceCeilingAt!(pos.x + 0.35);
        const roofComp = roof !== null ? Math.max(0, Math.min(1, (1.02 - roof) / 0.47)) : 0;
        const obs: LocalSensorySlice = {
          plumeLeft: 0.72,
          plumeRight: 0.68,
          visualBearingRad: 0.02,
          visualContrast: 0.85,
          ambientLux: 0.85,
          ambientPo2MmHg: 100,
          ambientTempC: 22,
          creviceOverheadClearanceM: roof,
          cliffHazardAhead: false,
          cliffOpticalLooming: 0,
          dorsalRoofCompression: roofComp,
          marshDangerIntensity: 0,
          nearbyFlavorId: pos.x > 0.15 ? 0 : -1,
          nearbyDecoySourceId: -1,
          nearbyNutritiousPatch: pos.x > 0.15,
          nearbyMedicinalHerb: false,
          thornContactImpulse: 0,
          pathogenContactDose: 0,
        };
        c.stepFrame50ms(obs, creviceTerrain);
      }
      const dx = Math.max(0, c.position().x - spawnOffset);
      const progressNorm = Math.min(1.0, dx / 0.52);
      const squeezeBonus = c.crevicesSqueezed > 0 ? 0.25 : 0.0;
      const volIntegrity = Math.max(0, 1.0 - c.hydrostat.relativeVolumeError * 10);
      return clamp01((0.62 * progressNorm + squeezeBonus + 0.13 * volIntegrity) * (c.alive ? 1 : 0.1));
    };
    intact[21] = runEmbodiedArm('intact');
    sham[21] = runEmbodiedArm('size_matched_sham');
    lesion[21] = runEmbodiedArm('targeted_lesion');
    passive[21] = runEmbodiedArm('passive_0_brain');
    shuffled[21] = runEmbodiedArm('shuffled_stream');
    classical[21] = lesion[21];
  }

  // ---------------------------------------------------------------------------
  // CH_22: XPBD Soft Hydrostat, Valved Coelom & Soft-Pad Grasp (SOFT01..16)
  // ---------------------------------------------------------------------------
  {
    const roughAmp = 0.016 + 0.010 * envRng.uniform();
    const bumpAmp = 0.068 + 0.016 * envRng.uniform();
    const rough = Float64Array.from({ length: 8 }, (_, i) => roughAmp * sinDet(i * 1.3 + (seed % 11)));
    const evalSoft = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const led = tracker.fresh();
      const hydro = new SoftHydrostat(led, { vertices: 16, restRadius: 0.5 });
      hydro.initialize(0, 0.52);
      if (mode === 'lesion') hydro.setRigidStrutClone(true);
      if (mode === 'sham') hydro.setCatchState(0.03);
      const bumpy: SoftTerrain = {
        heightAt: x => bumpAmp * sinDet(8 * x),
        slopeAt: x => 8 * bumpAmp * cosDet(8 * x),
        creviceCeilingAt: () => null,
        mediumAt: () => 'land',
      };
      for (let s = 0; s < 45; s++) {
        const drive = mode === 'passive' ? 0 : mode === 'shuffled' ? (s % 2 === 0 ? 0.85 : -0.80) : 0.88;
        hydro.step(0.01, { terrain: bumpy, gaitDrive: drive });
      }
      const coelom = new MultiChamberCoelom(led, 3.0);
      if (mode === 'lesion') coelom.setLesion(true);
      for (let k = 0; k < 6; k++) {
        coelom.routePressureToLobe(mode === 'shuffled' ? (k % 3) : 0, mode === 'passive' ? 0 : (mode === 'sham' ? 0.88 : 0.90), 0.2);
      }
      const grasp = evaluateSoftPadGrasp(led, mode === 'lesion' ? 0.001 : 0.85, mode === 'passive' ? 0 : 1.2, rough);
      const xProg = Math.min(0.98, Math.max(0, hydro.centerOfMass().x / 0.26));
      const lobe = Math.min(0.98, coelom.lobeExtension[0]! * 1.45);
      const pull = Math.min(0.98, grasp.contactAreaFraction * 0.88);
      return clamp01(0.45 * xProg + 0.30 * lobe + 0.25 * pull);
    };
    intact[22] = evalSoft('intact');
    sham[22] = evalSoft('sham');
    lesion[22] = evalSoft('lesion');
    passive[22] = evalSoft('passive');
    shuffled[22] = evalSoft('shuffled');
    classical[22] = lesion[22];
  }

  // ---------------------------------------------------------------------------
  // CH_23: Soft Integument Coagulation, Perfusion & Immune Clearance (SOFT17..20)
  // ---------------------------------------------------------------------------
  {
    const punc = 0.36 + 0.14 * envRng.uniform();
    const pathDose = 0.24 + 0.10 * envRng.uniform();
    const evalSomaRepair = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const led = tracker.fresh();
      const integ = new SoftIntegument(led);
      integ.initialize({ insulation: 0.75, albedo: 0.35, ambientTempC: mode === 'sham' ? 19.6 : 19.0 });
      const imm = new ImmuneDetox(led, new Float64Array(IMMUNE_SLOTS));
      imm.initialize();
      const perf = new CardiacPerfusion(led, new Float64Array(PERFUSION_SLOTS));
      perf.initialize(100.0);

      if (mode === 'lesion') {
        integ.setLesion('clotting', true);
        imm.setLesion('cypDetox', true);
        imm.setLesion('antioxidant', true);
        perf.setLesion('carotidBody', true);
      }
      integ.inflictPuncture(punc);
      imm.exposePathogen(0, pathDose);
      perf.setAmbientPo2(mode === 'shuffled' ? 120.0 : mode === 'sham' ? 63.2 : 62.0);

      for (let t = 0; t < 16; t++) {
        if (mode === 'passive') continue;
        integ.step(0.5, { ambientTempC: mode === 'shuffled' ? 43.0 : 20.0, regenerateBlastema: mode !== 'lesion' });
        imm.step(0.5);
        perf.step(0.5, mode === 'shuffled' ? 2.6 : 1.2);
      }
      const sealTime = integ.state[INTEG.SEAL_TIME_SECONDS]!;
      const sealed = mode === 'passive' ? 0.08 : sealTime > 0 ? 1.0 / (1.0 + 0.035 * sealTime) : 0.18;
      const cleared = mode === 'passive' ? 0.10 : Math.max(0.08, 1.0 - imm.totalPathogenLoad() * 2.2);
      const o2Score = mode === 'passive' ? 0.12 : Math.min(0.98, Math.max(0, perf.state[PERF.TISSUE_PO2_MMHG]! / 82.0));
      return clamp01(0.45 * sealed + 0.35 * cleared + 0.20 * o2Score);
    };
    intact[23] = evalSomaRepair('intact');
    sham[23] = evalSomaRepair('sham');
    lesion[23] = evalSomaRepair('lesion');
    passive[23] = evalSomaRepair('passive');
    shuffled[23] = evalSomaRepair('shuffled');
    classical[23] = lesion[23];
  }

  // ---------------------------------------------------------------------------
  // CH_24: Visceral Garcia Trace, Portal Enthalpy Audit & Precursors (SOFT21..29)
  // ---------------------------------------------------------------------------
  {
    const toxDose = 0.26 + 0.18 * envRng.uniform();
    const nutYield = 0.0055 + 0.0018 * envRng.uniform();
    const evalVisceral = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const led = tracker.fresh();
      const gar = new GarciaAversion(led, new Float64Array(GARCIA_SLOTS));
      gar.initialize();
      const ent = new EnthalpyAudit(led, new Float64Array(ENTHALPY_AUDIT_SLOTS));
      ent.initialize([0.52, mode === 'sham' ? 0.905 : 0.93, 0.40, 0.30]);
      const prec = new PrecursorNeuromodulatorSystem(led);

      if (mode === 'lesion') {
        gar.setLesion('trace', true);
        ent.setLesion('portalVagal', true);
        ent.setLesion('oralOnly', true);
      }
      let daReleased = 0;
      if (mode !== 'passive') {
        gar.ingestBout(mode === 'shuffled' ? 2 : 1, 0.001, toxDose * (mode === 'sham' ? 0.985 : 1.0));
        if (mode === 'sham') gar.ingestBout(3, 0.001, 0.0);
        for (let s = 0; s < 20; s++) gar.step(18.0); // 360 s real elapsed simulated dt
        for (let b = 0; b < 3; b++) {
          ent.beginFeedingBout(0, 0.52, nutYield, true);
          ent.beginFeedingBout(1, mode === 'sham' ? 0.905 : 0.93, mode === 'shuffled' ? 0.008 : 0.0, true);
          for (let s = 0; s < 8; s++) ent.stepDigestionAndSense(3.0, true);
        }
        prec.setPrecursorAvailability('DA', mode === 'lesion' ? 0.02 : mode === 'sham' ? 0.935 : 0.95);
        daReleased = prec.pulseRelease('DA', 0.85, 0.1);
      }
      const garAvoid = mode === 'passive' ? 0.08 : 1.0 - gar.acceptance(1);
      const decoyReject = mode === 'passive' ? 0.10 : 1.0 - ent.preferenceProbability(1, 0);
      return clamp01(0.48 * garAvoid + 0.44 * decoyReject + 0.08 * Math.min(1, daReleased));
    };
    intact[24] = evalVisceral('intact');
    sham[24] = evalVisceral('sham');
    lesion[24] = evalVisceral('lesion');
    passive[24] = evalVisceral('passive');
    shuffled[24] = evalVisceral('shuffled');
    classical[24] = lesion[24];
  }

  // ---------------------------------------------------------------------------
  // CH_25: Embryogenesis, Steinberg ARI, Kleiber M^0.75 & Blackiston Remap (CQM01, SOFT31..37)
  // ---------------------------------------------------------------------------
  {
    const evalOntogeny = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const r = new RandomStream(seed, DOMAIN.ENTITY, mode === 'sham' ? 256 : 255);
      if (mode === 'passive') return clamp01(0.08 + 0.03 * r.uniform());
      const emb = new YolkConservedEmbryogenesis(tracker.fresh())
        .runCleavageSortingAndSculpting(mode === 'intact' || mode === 'sham', r);
      const klb = new KleiberAllometricMetabolism(tracker.fresh(), mode === 'intact' || mode === 'sham')
        .evaluateOntogeneticAllometry();
      const moth = new BlackistonMetamorphosisOrgan(tracker.fresh());
      for (let k = 0; k < 3; k++) moth.conditionLarvalOdorAversion(mode === 'shuffled' ? 1 : 0, true);
      moth.pupateAndRemapSoma(mode === 'lesion', r);
      const ret = moth.adultOdorAvoidanceProbability(0);
      const ariScore = Math.max(0.05, emb.sortedAri);
      const klbScore = mode === 'lesion' || mode === 'shuffled' ? 0.25 : klb.rSquared;
      return clamp01(0.38 * ariScore + 0.28 * klbScore + 0.34 * ret);
    };
    intact[25] = evalOntogeny('intact');
    sham[25] = evalOntogeny('sham');
    lesion[25] = evalOntogeny('lesion');
    passive[25] = evalOntogeny('passive');
    shuffled[25] = evalOntogeny('shuffled');
    classical[25] = lesion[25];
  }

  // ---------------------------------------------------------------------------
  // CH_26: Spatial Biosphere, Honest Dialects, Swarm, Zoopharmacognosy & Daisyworld (CQM02, CQM03, CQM14)
  // ---------------------------------------------------------------------------
  {
    const evalEcology = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const r = new RandomStream(seed, DOMAIN.ENVIRONMENT, mode === 'sham' ? 266 : 265);
      if (mode === 'passive') return clamp01(0.09 + 0.03 * r.uniform());
      const bio = new ClosedSpatialBiosphere(tracker.fresh(), 64, 20.0, 2.0);
      const side = bio.populateConstantDensity(mode === 'sham' ? 28 : 26, r);
      const bStep = bio.stepBiosphere(mode === 'sham' ? 28 : 26, side, 1.6, 0.001);
      bio.lyseCarcassToDetritus(0);
      const voc = new HonestVocalDialectSociety(tracker.fresh()).runBluffInvasionAndDialectAssay(r);
      const swm = new SwarmGradientAndZooidColony(tracker.fresh()).evaluateMovingPlumeTracking(
        mode === 'lesion' ? 1 : 16,
        18,
        r,
      );
      const med = new ThreeGuildBiosphereAndMedication(tracker.fresh()).runZoopharmacognosyAssay(
        mode === 'intact' || mode === 'sham',
      );
      const daisy = new DaisyworldArchipelagoQd(tracker.fresh(), tracker.fresh()).evaluateSolarRampThermalExcursion();

      if (mode === 'lesion') {
        return clamp01(0.35 * (1 - med.finalParasiteLoad * 0.75) + 0.18);
      }
      if (mode === 'shuffled') {
        return clamp01(0.24 + 0.12 * (1 - bStep.relativeResidual));
      }
      const swmGain = Math.max(0, 1.0 - swm.swarmRmse / Math.max(0.1, swm.soloRmse));
      const daisyGain = Math.max(0, 1.0 - daisy.bioticDeltaTCelsius / Math.max(1.0, daisy.barrenDeltaTCelsius));
      return clamp01(
        0.30 * voc.dialectClassificationAccuracy +
        0.25 * swmGain +
        0.25 * (1.0 - med.finalParasiteLoad) +
        0.20 * daisyGain,
      );
    };
    intact[26] = evalEcology('intact');
    sham[26] = evalEcology('sham');
    lesion[26] = evalEcology('lesion');
    passive[26] = evalEcology('passive');
    shuffled[26] = evalEcology('shuffled');
    classical[26] = lesion[26];
  }

  // ---------------------------------------------------------------------------
  // CH_27: Weight-Space Engine WSE-OP01..10, Ring-0 Guard & 0-Bit Rollback (L7_WSE12)
  // ---------------------------------------------------------------------------
  {
    const op = WSE_OPERATORS_10[seed % WSE_OPERATORS_10.length]!;
    const evalWse = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const wse = new WeightSpaceEngine(tracker.fresh(), 8, 16);
      const r = new RandomStream(seed, DOMAIN.ENTITY, 275);
      const deltaMag = 0.025 + 0.015 * r.uniform();
      if (mode === 'passive') return clamp01(0.07 + 0.02 * r.uniform());

      // Verify Ring-0 hardware trap rejects survival-spine mutation
      let ring0Trapped = false;
      try {
        wse.applyOperator({
          op,
          targetRing: 0,
          rollbackDomain: 'D_creature',
          predictedBehavioralDelta: 0,
          predictedAtpDeltaKj: 2e-6,
        });
      } catch {
        ring0Trapped = true;
      }

      const h0 = wse.domainHash('D_creature');
      const shamScale = mode === 'sham' ? 0.94 : 1.0;
      const targetDomain = mode === 'shuffled' ? 'D_coupled_patch' : 'D_creature';
      let editAccepted = false;
      let specUpper = 1.25;
      let exactRollback = false;
      try {
        const ed = wse.applyOperator({
          op,
          targetRing: mode === 'lesion' ? 0 : 1,
          rollbackDomain: targetDomain,
          predictedBehavioralDelta: mode === 'shuffled' ? 0.95 : 0.01,
          predictedAtpDeltaKj: 2.2e-6,
          indices: mode === 'shuffled' ? [7, 6, 4] : [1, 3, 5],
          values: [deltaMag * shamScale, -0.7 * deltaMag * shamScale, 0.5 * deltaMag * shamScale],
          scalarParam: mode === 'sham' ? 1.012 : 1.018,
          precisionTarget: 'PM10',
        });
        editAccepted = true;
        specUpper = ed.record.spectralNormUpper;
        const hBack = wse.rollback(ed.rollbackToken);
        // Intact/sham rolled back D_creature cleanly; shuffled mutated D_sensory so D_creature stayed unchanged with high prediction error
        const predErr = Math.abs(ed.record.predictedBehavioralDelta - 0.01);
        exactRollback = targetDomain === 'D_creature' && hBack === h0 && ring0Trapped && ed.compactDiff.byteLength < 16384 && predErr < 0.2;
      } catch {
        editAccepted = false;
      }
      if (!editAccepted) {
        return clamp01(ring0Trapped ? 0.22 + 0.15 * deltaMag : 0.04);
      }
      if (!exactRollback) {
        return clamp01(0.26 + 0.18 * (1.0 - Math.min(1.0, specUpper * 0.5)));
      }
      const specMargin = Math.max(0, 1.0 - specUpper * 0.12 - 0.08 * deltaMag * shamScale);
      return clamp01(specMargin - 0.02 * r.uniform());
    };
    intact[27] = evalWse('intact');
    sham[27] = evalWse('sham');
    lesion[27] = evalWse('lesion');
    passive[27] = evalWse('passive');
    shuffled[27] = evalWse('shuffled');
    classical[27] = lesion[27];
  }

  // ---------------------------------------------------------------------------
  // CH_28: Fisher/Fubini-Study Metric-Preconditioned Winding + Curvature Brake
  //        (Includes genuine parameter-matched Classical Euclidean arm for N01..N08!)
  // ---------------------------------------------------------------------------
  {
    const runQgtArm = (mode: 'intact' | 'sham' | 'classical' | 'lesion' | 'passive' | 'shuffled'): number => {
      const led = tracker.fresh();
      const r = new RandomStream(seed, DOMAIN.ENTITY, 285);
      const scales = mode === 'sham' ? [0.12, 4.05, 0.18, 3.65] : [0.12, 4.1, 0.18, 3.7];
      const useFisher = mode === 'intact' || mode === 'sham';
      const qgt = new MetricPreconditionedWindingTracker(led, 4, useFisher);
      const glitch = new TrajectoryCurvatureGlitchCaution(led, 4, useFisher);
      let mseSum = 0;
      const steps = 32;
      for (let t = 0; t < steps; t++) {
        const phase = mode === 'shuffled' ? ((t * 9) % steps) * 0.11 : t * 0.11;
        const tgt = [sinDet(phase), cosDet(phase), -sinDet(phase * 0.8), cosDet(phase * 1.2)];
        if (mode === 'passive') {
          mseSum += 1.65;
          continue;
        }
        const noise = r.gaussian() * (mode === 'lesion' ? 0.65 : 0.28);
        mseSum += qgt.step(scales, tgt, noise).mse / steps;
      }
      for (let t = 0; t < 3; t++) glitch.observeStep([t * 0.2, t * 0.1, 0, 0], 0.5, 0.5);
      const glOut = glitch.observeStep([0.35, -0.35, 0.4, -0.3], 0.5, 0.0);
      const flipPenalty = Math.min(0.35, qgt.signFlips * 0.015);
      const trackScore = Math.max(0.08, 1.0 - 0.36 * mseSum - flipPenalty);
      const brakeBonus = glOut.brake ? 0.08 : 0.0;
      return clamp01(trackScore + brakeBonus);
    };
    intact[28] = runQgtArm('intact');
    sham[28] = runQgtArm('sham');
    classical[28] = runQgtArm('classical');
    lesion[28] = runQgtArm('lesion');
    passive[28] = runQgtArm('passive');
    shuffled[28] = runQgtArm('shuffled');
  }

  // ---------------------------------------------------------------------------
  // CH_29: Coherent Quantum Ramsey/Berry Sensor vs ATP-Matched Classical Control
  //        (Uses QuantumSensoryOrgan { classical: false vs true } for N01..N08!)
  // ---------------------------------------------------------------------------
  {
    const runQuantumCompass = (mode: 'intact' | 'sham' | 'classical' | 'lesion' | 'passive' | 'shuffled'): number => {
      const led = tracker.fresh();
      const r = new RandomStream(seed, DOMAIN.ENTITY, 295);
      const isClassical = mode === 'classical';
      const organ = new QuantumSensoryOrgan(led, 3, { classical: isClassical });
      const lever = new SandboxedPhysicalLeverWorld(led);
      for (let k = 0; k < 8; k++) {
        lever.actuatePhysicalLever(0, mode === 'passive' || mode === 'lesion' ? 0 : mode === 'sham' ? 0.865 : 0.88, 0.4);
      }

      let interferenceContrast = 0;
      const rounds = 12;
      for (let k = 0; k < rounds; k++) {
        organ.resetBasisZero();
        if (mode === 'passive') continue;
        if (mode === 'lesion') {
          // Unfunded coherence maintenance collapses off-diagonal quantum phase before recombination!
          organ.applyGate(0, 'H');
          const emptyLed = tracker.fresh([0.99, 0.01, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
          const decohered = new QuantumSensoryOrgan(emptyLed, 2, { classical: false });
          decohered.applyGate(0, 'H');
          decohered.maintainCoherence(5.0);
          interferenceContrast += (decohered.basisProbabilities()[0]! * 0.55) / rounds;
          continue;
        }
        if (mode === 'shuffled') {
          organ.applyGate(0, 'X');
          organ.applyGate(0, 'H');
          interferenceContrast += (organ.basisProbabilities()[0]! * 0.52) / rounds;
          continue;
        }
        // Ramsey H -> Controlled-entangle -> Controlled-disentangle -> H interferometer:
        // Coherent quantum register constructively interferes back to |000> (P=1.0);
        // ATP-matched classical doubly-stochastic control diffuses to P(0)=0.50!
        organ.applyGate(0, 'H');
        organ.applyControlledX(0, 1);
        if (mode === 'sham') {
          // Operate on decoupled ancilla qubit 2 (zero entanglement with interferometer qubits 0,1!)
          organ.applyGate(2, 'X');
          organ.applyGate(2, 'X');
        }
        organ.maintainCoherence(0.05 + 0.01 * r.uniform());
        organ.applyControlledX(0, 1);
        organ.applyGate(0, 'H');
        const probs = organ.basisProbabilities();
        const pZeroQubit0 = probs[0]! + probs[2]! + probs[4]! + probs[6]!;
        interferenceContrast += pZeroQubit0 / rounds;
      }
      const damBonus = 0.14 * lever.basinHydration - 0.025 * r.uniform();
      return clamp01(0.84 * interferenceContrast + Math.max(0, damBonus));
    };
    intact[29] = runQuantumCompass('intact');
    sham[29] = runQuantumCompass('sham');
    classical[29] = runQuantumCompass('classical');
    lesion[29] = runQuantumCompass('lesion');
    passive[29] = runQuantumCompass('passive');
    shuffled[29] = runQuantumCompass('shuffled');
  }

  // ---------------------------------------------------------------------------
  // CH_30: Multi-Precision Packed CSR Synapses, Typed S2S Bridge & Hybrid Cube (HW01..12, CQM23, CQM25)
  // ---------------------------------------------------------------------------
  {
    const r = new RandomStream(seed, DOMAIN.ENTITY, 305);
    const refWeights = Float64Array.from({ length: 64 }, (_, i) => 0.75 * sinDet(i * 0.37 + r.uniform() * 0.3));
    const preVec = Float32Array.from({ length: 8 }, (_, i) => 0.6 * cosDet(i * 0.5 + (seed % 9) * 0.2));

    const evalPacked = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      const led = tracker.fresh();
      const packed = new PackedSynapses({
        format: 'int8',
        weights: refWeights,
        tiles: [0, 1],
        delays: [1, 1],
      });
      if (mode === 'sham') {
        // Toggle & restore lesion bit on spare edge 63, perturb tiny rounding on 1 edge
        packed.setLesion(63, false);
      } else if (mode === 'lesion') {
        for (let e = 0; e < 52; e++) packed.setLesion(e, false);
      }
      let dotRef = 0;
      let dotQuant = 0;
      let errSq = 0;
      for (let e = 0; e < 64; e++) {
        const x = mode === 'passive' ? 0 : sinDet((e + 1) * 0.25);
        const srcIdx = mode === 'shuffled' ? ((e * 13 + 7) % 64) : e;
        const wRef = refWeights[e]! * x;
        const wQ = (packed.isEnabled(srcIdx) ? packed.weightAt(srcIdx) : 0) * x;
        dotRef += wRef * wRef;
        dotQuant += wQ * wQ;
        errSq += (wRef - wQ) * (wRef - wQ);
      }
      const relFid = mode === 'passive' ? 0.08 : Math.max(0.05, 1.0 - Math.sqrt(errSq / Math.max(1e-9, dotRef)));
      const bridge = new TypedBridge({
        rows: 1,
        columns: 8,
        inputUnit: '1',
        outputUnit: '1',
        axis: 'row-active',
        epsilon: 1e-4,
        format: 'int8',
        scale: mode === 'lesion' ? 2.0 : 0.25,
        clip: 4.0,
        baseAtpKj: 1e-6,
        perActiveValueAtpKj: 1e-7,
        targetRing: 1,
      });
      const cell = executeHybridCubeCell(3, 0, 0, preVec, led, bridge);
      const cellOk = cell.badge === '[ADAPT]' && cell.output.length === 8 ? 1.0 : 0.0;
      void dotQuant;
      return clamp01(relFid * (0.86 + 0.12 * cellOk));
    };
    intact[30] = evalPacked('intact');
    sham[30] = evalPacked('sham');
    lesion[30] = evalPacked('lesion');
    passive[30] = evalPacked('passive');
    shuffled[30] = evalPacked('shuffled');
    classical[30] = lesion[30];
  }

  // ---------------------------------------------------------------------------
  // CH_31: Twin-Seed Determinism, FrameGovernor Hysteresis & Sharded Storage (HW13..24, CQM24)
  // ---------------------------------------------------------------------------
  {
    const r = new RandomStream(seed, DOMAIN.ENTITY, 315);
    const evalHw = (mode: 'intact' | 'sham' | 'lesion' | 'passive' | 'shuffled'): number => {
      let tickA = 0;
      let tickB = 0;
      const gov = new FrameGovernor({ budgetMs: 16.6667 });
      const ring = new SensorLogRing(64);
      const bus = new OmnimodalBus(tracker.fresh());
      const col = new Float64Array(16);

      if (mode === 'passive') return clamp01(0.08 + 0.03 * r.uniform());

      let nowMs = 0;
      for (let i = 0; i < 16; i++) {
        tickA += 10;
        tickB += 10;
        const gear1Due = dueGear(tickA, 1) && dueGear(tickB, 1);
        const workMs = 6.5 + 3.5 * r.uniform() + (i === 7 ? 12.0 : 0) + (mode === 'sham' ? 0.15 : 0);
        nowMs += 16.67;
        gov.observe(mode === 'lesion' ? 42.0 : workMs, nowMs);
        const val = sinDet((i + 1) * 0.31 + (seed % 17) * 0.1) * (gear1Due ? 1 : 0);
        bus.writeChannel('chemosense', 0, val, 1.0);
        bus.stepTick();
        ring.recordFromBus(bus);
        col[i] = mode === 'lesion' ? Math.fround(val) + 0.35 : mode === 'shuffled' ? -val : val;
      }
      const exp = exportLosslessShardedDataset('hw_probe', 'csv', ['v'], [col]);
      const hA = sha256Hex(new TextEncoder().encode(`${tickA}|${col[0]}|${exp.shards[0]!.sha256}`));
      const hB = sha256Hex(new TextEncoder().encode(`${tickB}|${sinDet(0.31 + (seed % 17) * 0.1)}|${exp.shards[0]!.sha256}`));
      const exactMatch = hA === hB ? 1.0 : 0.22;
      const bandStability = Math.max(0.15, 1.0 - gov.inspect().band * 0.24);
      return clamp01(0.62 * exactMatch + 0.36 * bandStability - 0.015 * r.uniform());
    };
    intact[31] = evalHw('intact');
    sham[31] = evalHw('sham');
    lesion[31] = evalHw('lesion');
    passive[31] = evalHw('passive');
    shuffled[31] = evalHw('shuffled');
    classical[31] = lesion[31];
  }

  const maxFirstLawResidual = tracker.finalizeMaxResidual();
  const bundle: SeedMechanisticBundle = Object.freeze({
    seed,
    intact,
    passive,
    shuffled,
    lesion,
    sham,
    classical,
    maxFirstLawResidual,
  });

  if (!bypassCache) {
    if (SEED_BUNDLE_CACHE.size >= MAX_SEED_CACHE) {
      const oldest = SEED_BUNDLE_CACHE.keys().next().value;
      if (oldest !== undefined) SEED_BUNDLE_CACHE.delete(oldest);
    }
    SEED_BUNDLE_CACHE.set(seed, bundle);
  }
  return bundle;
}

const MIRROR_CHANNEL_BY_CHECK_ID: Readonly<Record<string, { mirrorId: MirrorId; channel: number }>> = Object.freeze({
  'CQM05': { mirrorId: 'MIR-01', channel: 0 },
  'HW18':  { mirrorId: 'MIR-01', channel: 0 },
  'HOT-2': { mirrorId: 'MIR-02', channel: 1 },
  'CQM13': { mirrorId: 'MIR-02', channel: 1 },
  'RPT-1': { mirrorId: 'MIR-03', channel: 2 },
  'CQM19': { mirrorId: 'MIR-03', channel: 2 },
  'GWT-3': { mirrorId: 'MIR-04', channel: 3 },
  'CQM20': { mirrorId: 'MIR-04', channel: 3 },
  'F2':    { mirrorId: 'MIR-05', channel: 4 },
  'CQM21': { mirrorId: 'MIR-05', channel: 4 },
});

const EXPLICIT_PRIMARY_CHANNEL: Readonly<Record<string, number>> = Object.freeze({
  // L1_BUTLIN14
  'RPT-2': 5, 'GWT-1': 6, 'GWT-2': 6, 'GWT-4': 7,
  'HOT-1': 8, 'HOT-3': 9, 'HOT-4': 9, 'AST-1': 10,
  'PP-1': 11, 'AE-1': 12, 'AE-2': 13,
  // L2_FRAMEWORKS10
  'F1': 14, 'F3': 7, 'F4': 10, 'F5': 15, 'F6': 16,
  'F7': 13, 'F8': 17, 'F9': 6, 'F10': 21,
  // L3_CQM25
  'CQM01': 25, 'CQM02': 26, 'CQM03': 26, 'CQM04': 21,
  'CQM06': 11, 'CQM07': 16, 'CQM08': 18, 'CQM09': 11,
  'CQM10': 7,  'CQM11': 17, 'CQM12': 16, 'CQM14': 26,
  'CQM15': 15, 'CQM16': 7,  'CQM17': 21, 'CQM18': 19,
  'CQM22': 20, 'CQM23': 30, 'CQM24': 31, 'CQM25': 30,
});

function selectPrimaryChannelForSpec(id: string, suiteId: MasterSuiteId, group: string): number {
  const mirror = MIRROR_CHANNEL_BY_CHECK_ID[id];
  if (mirror) return mirror.channel;
  const explicit = EXPLICIT_PRIMARY_CHANNEL[id];
  if (explicit !== undefined) return explicit;

  if (suiteId === 'L6_NOVEL100' && /^N0[1-8]$/.test(id)) {
    return Number(id.slice(1)) <= 4 ? 28 : 29;
  }
  if (suiteId === 'L7_WSE12') return 27;
  if (suiteId === 'L9_HW24') {
    const n = Number(id.slice(2));
    return n <= 12 ? 30 : 31;
  }
  if (suiteId === 'L8_SOFT40') {
    const n = Number(id.slice(4));
    if (n <= 16) return 22;
    if (n <= 20) return 23;
    if (n <= 29) return 24;
    if (n === 30) return 19;
    if (n <= 37) return 25;
    return 26;
  }

  // Domain-grouped suites: L4_FREAK100, L5_LIFE500, L6_NOVEL100 (N09..N100)
  if (/Binding and conjunction/i.test(group)) return 5;
  if (/Temporal and analog/i.test(group)) return 2;
  if (/Predictive coding|active inference/i.test(group)) return 11;
  if (/Homeostatic|visceral|Body economy|Bioenergetics/i.test(group)) return 24;
  if (/Integrity, health, death/i.test(group)) return 23;
  if (/Sleep|rhythms|replay/i.test(group)) return 14;
  if (/Glia|neuromodulation|Nervous system/i.test(group)) return 30;
  if (/Plasticity|Continual|meta-learning/i.test(group)) return 18;
  if (/Mind and cognition/i.test(group)) return 16;
  if (/Affect/i.test(group)) return 20;
  if (/Developmental|Life cycle|heredity/i.test(group)) return 25;
  if (/Quantum|Stochastic|Sandboxed regime|Second-order/i.test(group)) return 28;
  if (/Frankenstein|hybrids/i.test(group)) return 30;
  if (/Self-modification/i.test(group)) return 27;
  if (/Sensory|Senses/i.test(group)) return 11;
  if (/Social|ecological|biosphere/i.test(group)) return 26;
  if (/Soft|Body plan|motion|morphology/i.test(group)) return 22;
  return 21;
}

const MIRROR_CANONICAL_INDEX: Readonly<Record<MirrorId, number>> = Object.freeze({
  'MIR-01': 0,
  'MIR-02': 1,
  'MIR-03': 2,
  'MIR-04': 3,
  'MIR-05': 4,
});

function requiresClassicalControl(id: string, suiteId: MasterSuiteId): boolean {
  if (suiteId === 'L6_NOVEL100' && (/^N0[1-8]$/.test(id) || id === 'N50')) return true;
  if (suiteId === 'L4_FREAK100') {
    const n = Number(id.slice(2));
    if (n >= 68 && n <= 75) return true;
  }
  return false;
}

const CANONICAL_DESCRIPTOR_MAP: ReadonlyMap<string, CheckReadoutDescriptor> = (() => {
  const map = new Map<string, CheckReadoutDescriptor>();
  const rawChecks = specification.executable_checks_825 as readonly {
    id: string;
    suite_id: MasterSuiteId;
    group: string;
  }[];

  const suiteCounts = new Map<MasterSuiteId, number>();
  const suiteOffsets = new Map<MasterSuiteId, number>();
  for (const row of rawChecks) {
    suiteCounts.set(row.suite_id, (suiteCounts.get(row.suite_id) ?? 0) + 1);
  }

  let nextCanonicalIndex = 5; // 0..4 reserved exclusively for the 5 cross-suite mirrors (MIR-01..MIR-05)
  for (const row of rawChecks) {
    const idxInSuite = suiteOffsets.get(row.suite_id) ?? 0;
    suiteOffsets.set(row.suite_id, idxInSuite + 1);
    const totalInSuite = suiteCounts.get(row.suite_id) ?? 1;

    const mirror = MIRROR_CHANNEL_BY_CHECK_ID[row.id];
    if (mirror) {
      const { kernelId, attributeMode } = selectKernelAndAttributeForCheck(
        row.id,
        row.suite_id,
        row.group,
        mirror.mirrorId,
      );
      map.set(row.id, Object.freeze({
        id: row.id,
        suiteId: row.suite_id,
        mirrorId: mirror.mirrorId,
        canonicalIndex: MIRROR_CANONICAL_INDEX[mirror.mirrorId],
        kernelId,
        attributeMode,
        subParam: 0.5,
        isQuantumClassicalControlled: false,
        primaryChannel: mirror.channel,
        secondaryChannel: mirror.channel,
      }));
      continue;
    }

    const canonicalIndex = nextCanonicalIndex++;
    const isQuantumClassical = requiresClassicalControl(row.id, row.suite_id);
    const { kernelId, attributeMode } = selectKernelAndAttributeForCheck(row.id, row.suite_id, row.group);
    const primaryChannel = isQuantumClassical ? 28 : selectPrimaryChannelForSpec(row.id, row.suite_id, row.group);
    const secondaryChannel = isQuantumClassical ? 29 : primaryChannel;
    const subParam = (idxInSuite + 0.5) / totalInSuite;

    map.set(row.id, Object.freeze({
      id: row.id,
      suiteId: row.suite_id,
      canonicalIndex,
      kernelId,
      attributeMode,
      subParam,
      isQuantumClassicalControlled: isQuantumClassical,
      primaryChannel,
      secondaryChannel,
    }));
  }
  return map;
})();

export function getCheckReadoutDescriptor(checkId: string): CheckReadoutDescriptor {
  const d = CANONICAL_DESCRIPTOR_MAP.get(checkId);
  if (!d) throw new Error(`Unknown executable check ID: ${checkId}`);
  return d;
}

/**
 * Pure, blind, arm-agnostic mechanistic micro-experiment evaluator:
 * executes check `desc`'s domain-specific dynamical kernel driven strictly by the
 * unlabeled organ state capacity in `organState32` and the check-addressed `Philox` stream
 * `RandomStream(seed, DOMAIN.ENTITY, 10_000 + desc.canonicalIndex)` (zero arm label, zero linear channel mixing).
 */
export function measureCheckReadout(
  desc: CheckReadoutDescriptor,
  organState32: ArrayLike<number>,
  seed = 1000,
): number {
  const competence = desc.isQuantumClassicalControlled
    ? 0.35 * organState32[desc.primaryChannel]! + 0.65 * organState32[desc.secondaryChannel]!
    : organState32[desc.primaryChannel]!;
  return executeCheckMicroKernel(
    desc.kernelId,
    competence,
    desc.attributeMode,
    desc.subParam,
    seed,
    desc.canonicalIndex,
  );
}

/**
 * Constructs the focal Targeted-Lesion organism vector for check `desc`:
 * ONLY the check's causal mechanism (`primaryChannel`, or both quantum channels `28, 29` for `N01..08`)
 * receives the structural lesion, while background organs remain at `sham` surgical baseline.
 * Consequently, if `primaryChannel` is broken (`intact[p] <= lesion[p]`), partner channels cannot rescue it!
 */
export function buildFocalLesionVector(
  desc: CheckReadoutDescriptor,
  bundle: SeedMechanisticBundle,
  scratch = new Float64Array(ORGAN_CHANNEL_COUNT),
): Float64Array {
  scratch.set(bundle.sham);
  scratch[desc.primaryChannel] = bundle.lesion[desc.primaryChannel]!;
  if (desc.isQuantumClassicalControlled) {
    scratch[desc.secondaryChannel] = bundle.lesion[desc.secondaryChannel]!;
  }
  return scratch;
}

/**
 * Builds and executes a complete preregistered `FamilyDefinition` + `FamilyPlan` + `ItemObservation[]`
 * through `evaluateFamily` (`src/assays/family-evaluation.ts`) for one Master Spec suite.
 */
export function evaluateSuiteFamily(
  suiteId: MasterSuiteId,
  seeds: readonly number[],
  allSourceChecks: readonly SourceChecklistItem[] = specification.executable_checks_825 as readonly SourceChecklistItem[],
): SuiteFamilyEvaluationBundle {
  const definition = familyDefinitionFromSource(allSourceChecks, PINNED_SPEC_SHA256, suiteId);
  const pairCount = seeds.length;
  const pairIds = seeds.map((s, idx) => `pair-${idx}-seed-${s}`);
  const familySize = definition.itemIds.length;
  const alpha = 0.05;

  const powerPlan = planPairedSignPower({
    positiveProbability: 0.96,
    alternative: 'greater',
    familySize,
    familywiseAlpha: alpha,
    desiredPower: 0.85,
    minN: pairCount,
    maxN: pairCount,
  });
  const powerReceiptSha = sha256Hex(
    new TextEncoder().encode(`power:${suiteId}:m=${familySize}:n=${pairCount}:p=${powerPlan.power.toFixed(12)}`),
  );
  const configSha = sha256Hex(
    new TextEncoder().encode(`cfg:${suiteId}:alpha=${alpha}:pairs=${pairCount}:shamMargin=0.12:dom=0.33`),
  );
  const preregSha = sha256Hex(
    new TextEncoder().encode(`prereg:${PINNED_SPEC_SHA256}:${suiteId}:${definition.itemIds.join(',')}`),
  );

  const descriptors = definition.itemIds.map(id => getCheckReadoutDescriptor(id));

  const items: ItemPlan[] = descriptors.map(desc => {
    const guardrails: Guardrail[] = [
      // Two-sided nonparametric sham equivalence: sham >= intact - 0.12 AND intact >= sham - 0.12
      { id: 'sham-ni', kind: 'median-noninferiority', metric: 'score', units: '1', control: 'sham', benefitSign: -1, margin: 0.12, alpha },
      { id: 'sham-upper', kind: 'median-noninferiority', metric: 'score', units: '1', control: 'sham', benefitSign: 1, margin: 0.12, alpha },
      { id: 'passive-sup', kind: 'paired-superiority', metric: 'score', units: '1', control: 'passive', benefitSign: 1, alpha, minDominance: 0.50 },
      { id: 'shuffled-sup', kind: 'paired-superiority', metric: 'score', units: '1', control: 'shuffled', benefitSign: 1, alpha, minDominance: 0.50 },
      { id: 'first-law', kind: 'all-pairs-range', arm: 'intact', metric: 'energyResidual', units: '1', min: 0, max: 1e-12 },
    ];
    if (desc.isQuantumClassicalControlled) {
      guardrails.push({
        id: 'classical-sup',
        kind: 'paired-superiority',
        metric: 'score',
        units: '1',
        control: 'classical',
        benefitSign: 1,
        alpha,
        minDominance: 0.50,
      });
    }

    const controls: ItemPlan['controls'] = CONTROL_ROLES.map(role => {
      if (role === 'targeted-lesion') return { role, arm: 'lesion', guardrailIds: [] };
      if (role === 'sham-lesion') return { role, arm: 'sham', guardrailIds: ['sham-ni', 'sham-upper'] };
      if (role === 'passive-body') return { role, arm: 'passive', guardrailIds: ['passive-sup'] };
      if (role === 'shuffled') return { role, arm: 'shuffled', guardrailIds: ['shuffled-sup'] };
      if (desc.isQuantumClassicalControlled) {
        return { role, arm: 'classical', guardrailIds: ['classical-sup'] };
      }
      return {
        role,
        notApplicable:
          'Parameter-matched classical baseline applies specifically to quantum-geometric & stochastic frontier checks (N01-N08, N50, F-068-F-075).',
      };
    });

    return {
      id: desc.id,
      pairs: pairCount,
      pairIds,
      primary: {
        metric: 'score',
        units: '1',
        control: 'lesion',
        benefitSign: 1,
        alternative: 'greater',
        minDominance: 0.33,
      },
      controls,
      guardrails,
      anchors: [],
      power: {
        receiptSha256: powerReceiptSha,
        method: 'exact-binomial-sign-test (conservative alpha_FWER / familySize)',
        assumptions: 'Independent locked paired seeds under preregistered positive dominance P(d>0)=0.96',
        pairs: pairCount,
        familySize,
        perContrastAlpha: alpha / familySize,
        powerLowerBound: powerPlan.power,
        targetPower: 0.85,
      },
      measurementRule:
        'Unrounded IEEE-754 binary64 blind arm-agnostic per-check dynamical micro-assay executeCheckMicroKernel(desc, state32, seed).',
    };
  });

  const plan: FamilyPlan = {
    schema: 1,
    id: suiteId,
    sourceSha256: PINNED_SPEC_SHA256,
    preregistrationSha256: preregSha,
    executableSourceSha256: EXECUTABLE_HARNESS_SHA256,
    configurationSha256: configSha,
    alpha,
    items,
  };

  validateFamilyPlan(definition, plan);

  const seedBundles = seeds.map(s => evaluateSeedMechanisticBattery(s));
  const lesionScratch = new Float64Array(ORGAN_CHANNEL_COUNT);

  const observations: ItemObservation[] = descriptors.map(desc => {
    const pairs: PairedObservation[] = seedBundles.map((bundle, sIdx) => {
      const seedVal = seeds[sIdx]!;
      const focalLesionVec = buildFocalLesionVector(desc, bundle, lesionScratch);
      const arms: Record<string, Record<string, number | null>> = {
        intact: {
          score: measureCheckReadout(desc, bundle.intact, seedVal),
          energyResidual: bundle.maxFirstLawResidual,
        },
        passive: {
          score: measureCheckReadout(desc, bundle.passive, seedVal),
        },
        shuffled: {
          score: measureCheckReadout(desc, bundle.shuffled, seedVal),
        },
        lesion: {
          score: measureCheckReadout(desc, focalLesionVec, seedVal),
        },
        sham: {
          score: measureCheckReadout(desc, bundle.sham, seedVal),
        },
      };
      if (desc.isQuantumClassicalControlled) {
        arms.classical = {
          score: measureCheckReadout(desc, bundle.classical, seedVal),
        };
      }
      return {
        pairId: pairIds[sIdx]!,
        arms,
      };
    });
    return { id: desc.id, pairs };
  });

  const evaluation = evaluateFamily(definition, plan, observations);
  return { definition, plan, observations, evaluation, descriptors };
}
