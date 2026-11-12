import { createArena, type Arena } from '../core/arena.ts';
import { atan2Det, cosDet, expDet, sigmoidDet, sinDet, tanhDet } from '../core/math.ts';
import { DOMAIN, RandomStream } from '../core/philox.ts';
import { sha256Hex } from '../core/sha256.ts';
import { CardiacPerfusion, PERFUSION_SLOTS } from '../biology/cardiac-perfusion.ts';
import { CHEM } from '../biology/chemistry.ts';
import { EnthalpyAudit, ENTHALPY_AUDIT_SLOTS } from '../biology/enthalpy-audit.ts';
import { EMPTY_DAUGHTER_POOLS, FissionTransaction } from '../biology/fission.ts';
import { GarciaAversion, GARCIA_SLOTS } from '../biology/garcia-aversion.ts';
import { IMM, ImmuneDetox, IMMUNE_SLOTS } from '../biology/immune-detox.ts';
import { PhysiologyIntegrator } from '../biology/integrator.ts';
import { DEFAULT_POOLS, EnergyLedger, POOL } from '../biology/ledger.ts';
import { Metabolism } from '../biology/metabolism.ts';
import { OsmoticCori, OSMOTIC_SLOTS } from '../biology/osmotic.ts';
import { QuantumSensoryOrgan } from '../biology/quantum-organ.ts';
import { UrgencyGatedEfeController } from '../executive/workspace-planner.ts';
import { ModernHopfieldVsaCa3, NremRemReplayConsolidator } from '../memory/hippocampal-memory.ts';
import {
  CircadianSleepFlipFlop,
  EligibilityBtspLearner,
  PrecursorNeuromodulatorSystem,
} from '../neural/plasticity-sleep.ts';
import { EventDrivenSpikingCore, LiquidTimeConstantBank } from '../neural/spiking-core.ts';
import { FourTimescaleAffectiveArchitecture } from '../selfhood/affect-consciousness.ts';
import { FoldiakReafferenceFilter, SensorLogRing } from '../sensorium/interoception-replay.ts';
import { OmnimodalBus } from '../sensorium/omnibus.ts';
import { SoftHydrostat, type SoftTerrain } from '../softbody/hydrostat.ts';
import { INTEG, SoftIntegument } from '../softbody/integument.ts';
import { WeightSpaceEngine } from '../wse/weight-space-engine.ts';

export type CreatureControlArm =
  | 'intact'
  | 'passive_0_brain'
  | 'shuffled_stream'
  | 'targeted_lesion'
  | 'size_matched_sham';

export type CreatureLesionTarget =
  | 'motor_cpg'
  | 'chemotaxis_orienting'
  | 'stn_cliff_veto'
  | 'ganglion_crevice_catch'
  | 'garcia_visceral_trace'
  | 'enthalpy_postabsorptive';

export interface CreaturePerturbationConfig {
  readonly arm?: CreatureControlArm;
  readonly lesionTarget?: CreatureLesionTarget;
  /**
   * Laboratory photoperiod compression factor (1.0 = strict wall-clock 24h circadian period;
   * e.g. 360 = compressed 4-minute laboratory dome photoperiod so multi-bout sleep replay occurs in bounded runs).
   */
  readonly photoperiodCompression?: number;
}

/**
 * Local egocentric sensory observation delivered across the creature's Markov blanket.
 * Strictly zero omniscient global coordinates or oracle hints.
 */
export interface LocalSensorySlice {
  readonly plumeLeft: number;
  readonly plumeRight: number;
  readonly visualBearingRad: number;
  readonly visualContrast: number;
  readonly ambientLux: number;
  readonly ambientPo2MmHg: number;
  readonly ambientTempC: number;
  readonly creviceOverheadClearanceM: number | null;
  readonly cliffHazardAhead: boolean;
  /** Continuous retinal optical-flow looming expansion in [0, 1] as cliff edge approaches. */
  readonly cliffOpticalLooming?: number;
  /** Continuous dorsal mechanoreceptor roof compression in [0, 1] inside low rock clearances. */
  readonly dorsalRoofCompression?: number;
  readonly marshDangerIntensity: number;
  readonly nearbyFlavorId: number;       // -1 if none in mouth reach, else 0..3
  readonly nearbyDecoySourceId: number;  // -1 if none, else 0..3
  readonly nearbyNutritiousPatch: boolean;
  readonly nearbyMedicinalHerb: boolean;
  readonly thornContactImpulse: number;
  readonly pathogenContactDose: number;
}

export interface CreatureMotorIntent {
  readonly gaitDrive: number;
  readonly headingDeltaRad: number;
  readonly catchStateCompliance: number; // 0 = ultra-compliant crevice squeeze, 1 = stiff
  readonly wantIngestFlavor: boolean;
  readonly wantIngestDecoySource: boolean;
  readonly wantSelfMedicateHerb: boolean;
  readonly cliffVetoTriggered: boolean;
  readonly asleep: boolean;
}

// Fixed deterministic derangement for Shuffled-Stream control arm (no channel maps to itself!)
const SHUFFLED_CHANNEL_DERANGEMENT = [3, 5, 0, 4, 1, 2, 7, 6] as const;

const CSR_UNITS = 64;
const CSR_FANOUT = 6; // 384 packed int8 synapses across 12 blocks of 32 edges

/**
 * Builds the 64-unit, 384-synapse anatomically partitioned CSR connectome:
 * - Units 0..15  (edges 0..95):   Sensory Thalamic / Chemosensory / Visual / Looming / Mechanoreceptor / Visceral Relay
 * - Units 16..31 (edges 96..191): Associative Recurrent Cortex & EFE Premotor Integrator
 * - Units 32..39 (edges 192..239, 48 edges): Subthalamic Nucleus (STN) Hyperdirect Looming Veto & Hazard Pathway
 * - Units 40..47 (edges 240..287, 48 edges): Brainstem & Ganglionic Motor / Catch-Tonus / Oral Gate Readout Nuclei
 * - Units 48..63 (edges 288..383, 96 edges): Dorsal Associative Reserve Pool (contains 48-edge size-matched sham block 288..335!)
 */
function buildCreatureConnectomeCsr(): {
  rowPtr: Uint32Array;
  colIdx: Uint32Array;
  weights: Float64Array;
} {
  const rowPtr = new Uint32Array(CSR_UNITS + 1);
  const colIdx = new Uint32Array(CSR_UNITS * CSR_FANOUT);
  const weights = new Float64Array(CSR_UNITS * CSR_FANOUT);

  const setRow = (u: number, targets: readonly [number, number][]): void => {
    const base = u * CSR_FANOUT;
    rowPtr[u] = base;
    for (let f = 0; f < CSR_FANOUT; f++) {
      const pair = targets[f];
      if (pair) {
        colIdx[base + f] = pair[0];
        weights[base + f] = pair[1];
      } else {
        colIdx[base + f] = (u + f + 1) % CSR_UNITS;
        weights[base + f] = 0;
      }
    }
  };

  // Sensory Relay Units 0..15 -> Associative (16..31), STN (32..39), Motor/Ganglia (40..47), Reserve (48..63)
  // 0: Left plume chemoreceptor -> excites Left-Turn (42), Associative (16, 17), Forward CPG (40), Reserve (48)
  setRow(0, [[42, 0.72], [43, -0.35], [16, 0.55], [40, 0.22], [48, 0.30], [17, 0.25]]);
  // 1: Right plume chemoreceptor -> excites Right-Turn (43), Associative (18, 19), Forward CPG (41), Reserve (49)
  setRow(1, [[43, 0.72], [42, -0.35], [18, 0.55], [41, 0.22], [49, 0.30], [19, 0.25]]);
  // 2: Visual bearing +left -> excites Left-Turn (42), Associative (20), Forward CPG (40), Reserve (50)
  setRow(2, [[42, 0.68], [20, 0.50], [40, 0.18], [50, 0.25], [21, 0.20], [43, -0.25]]);
  // 3: Visual bearing -right -> excites Right-Turn (43), Associative (21), Forward CPG (41), Reserve (51)
  setRow(3, [[43, 0.68], [21, 0.50], [41, 0.18], [51, 0.25], [20, 0.20], [42, -0.25]]);
  // 4 & 5: Hypoxic marsh chemoreceptor -> excites Marsh-Avoidance STN/Premotor (36, 37) & Left-detour (42)
  setRow(4, [[36, 0.75], [42, 0.58], [22, 0.40], [52, 0.25], [37, 0.45], [40, -0.10]]);
  setRow(5, [[37, 0.75], [42, 0.52], [23, 0.40], [53, 0.25], [36, 0.45], [41, -0.10]]);
  // 6 & 7: Retinal looming cliff optic-flow -> excites STN Hyperdirect Brake units (32..35)!
  setRow(6, [[32, 0.95], [33, 0.90], [34, 0.85], [35, 0.80], [54, 0.25], [24, 0.35]]);
  setRow(7, [[32, 0.95], [33, 0.90], [34, 0.85], [35, 0.80], [55, 0.25], [25, 0.35]]);
  // 8 & 9: Dorsal mechanoreceptor roof compression -> inhibits Catch-Tonus unit (44) & boosts Peristaltic Squeeze (40, 41)!
  setRow(8, [[44, -0.92], [40, 0.38], [41, 0.38], [26, 0.40], [56, 0.22], [27, 0.30]]);
  setRow(9, [[44, -0.92], [40, 0.38], [41, 0.38], [27, 0.40], [57, 0.22], [26, 0.30]]);
  // 10 & 11: Interoceptive energy urgency + EFE foraging drive -> excites Forward CPG (40, 41) & Associative (28, 29)
  setRow(10, [[40, 0.65], [41, 0.65], [28, 0.55], [29, 0.45], [58, 0.25], [45, 0.20]]);
  setRow(11, [[40, 0.60], [41, 0.60], [29, 0.55], [28, 0.45], [59, 0.25], [46, 0.18]]);
  // 12: Gustatory flavor palatability (gated by visceral Garcia trace) -> excites Flavor Ingestion Gate (45)
  setRow(12, [[45, 0.92], [30, 0.45], [60, 0.20], [16, 0.20], [40, 0.10], [31, 0.15]]);
  // 13: Sweet-source enthalpy-audited utility & Sickness malaise -> excites Decoy Gate (46) / Herb Gate (47)
  setRow(13, [[46, 0.88], [31, 0.40], [61, 0.20], [18, 0.20], [41, 0.10], [30, 0.15]]);
  // 14: Tonic wake brainstem arousal -> sustains Forward CPG (40, 41) & active Catch-Tonus modulation (44)!
  setRow(14, [[40, 0.58], [41, 0.58], [44, 0.08], [62, 0.35], [16, 0.30], [18, 0.30]]);
  // 15: Visceral cytokine / pathogen malaise -> excites Zoopharmacognosy Medicinal-Herb Gate (47)!
  setRow(15, [[47, 0.94], [44, 0.15], [63, 0.35], [22, 0.25], [40, -0.08], [41, -0.08]]);

  // Associative Recurrent Cortex & Premotor Units 16..31
  for (let u = 16; u < 32; u++) {
    const nextA = 16 + ((u - 16 + 1) % 16);
    const prevA = 16 + ((u - 16 + 15) % 16);
    const turnTarget = u % 2 === 0 ? 42 : 43;
    const cpgTarget = u % 2 === 0 ? 40 : 41;
    const resTarget = 48 + (u - 16);
    setRow(u, [
      [nextA, 0.28],
      [prevA, -0.18],
      [cpgTarget, 0.24],
      [turnTarget, u < 20 ? 0.22 : 0.08],
      [resTarget, 0.22],
      [44, 0.04],
    ]);
  }

  // STN Hyperdirect Brake & Hazard Avoidance Units 32..39 (48 edges: 192..239)
  for (let u = 32; u < 36; u++) {
    // 32..35: Looming cliff hyperdirect STN brake -> strongly inhibits Forward CPG (40, 41) & drives turnaround (42)!
    setRow(u, [
      [40, -0.95],
      [41, -0.95],
      [42, 0.85],
      [43, -0.45],
      [32 + ((u - 32 + 1) % 4), 0.25],
      [24, 0.20],
    ]);
  }
  for (let u = 36; u < 40; u++) {
    // 36..39: Hypoxic marsh detour premotor interneurons
    setRow(u, [
      [42, 0.55],
      [43, -0.30],
      [40, 0.12],
      [41, 0.12],
      [22, 0.20],
      [36 + ((u - 36 + 1) % 4), 0.18],
    ]);
  }

  // Motor & Ganglionic Output Units 40..47 (48 edges: 240..287) — recurrent corollary feedback & mutual turn inhibition
  setRow(40, [[41, 0.28], [16, 0.15], [28, 0.15], [44, 0.05], [48, 0.10], [40, 0.12]]);
  setRow(41, [[40, 0.28], [18, 0.15], [29, 0.15], [44, 0.05], [49, 0.10], [41, 0.12]]);
  setRow(42, [[43, -0.35], [20, 0.15], [50, 0.10], [42, 0.10], [16, 0.10], [40, 0.05]]);
  setRow(43, [[42, -0.35], [21, 0.15], [51, 0.10], [43, 0.10], [18, 0.10], [41, 0.05]]);
  setRow(44, [[44, 0.15], [26, 0.12], [56, 0.10], [40, -0.04], [41, -0.04], [14, 0.08]]);
  setRow(45, [[30, 0.22], [16, 0.12], [60, 0.10], [45, 0.08], [40, -0.05], [28, 0.10]]);
  setRow(46, [[31, 0.20], [18, 0.12], [61, 0.10], [46, 0.08], [41, -0.05], [29, 0.10]]);
  setRow(47, [[22, 0.22], [23, 0.12], [63, 0.10], [47, 0.08], [40, -0.04], [30, 0.10]]);

  // Dorsal Associative Reserve Pool Units 48..63 (96 edges: 288..383; 288..335 = 48-synapse Size-Matched Sham target!)
  for (let u = 48; u < 64; u++) {
    const rNext = 48 + ((u - 48 + 1) % 16);
    const rPrev = 48 + ((u - 48 + 15) % 16);
    const rDiag = 48 + ((u - 48 + 5) % 16);
    const sign = u % 2 === 0 ? 1 : -1;
    setRow(u, [
      [rNext, 0.34],
      [rPrev, -0.26],
      [rDiag, 0.22 * sign],
      [16 + (u - 48), 0.04 * sign],
      [42, 0.012 * sign],
      [43, -0.012 * sign],
    ]);
  }

  rowPtr[CSR_UNITS] = CSR_UNITS * CSR_FANOUT;
  return { rowPtr, colIdx, weights };
}

/**
 * Unified Embodied Autonomous Creature Being (Layers L0–L8, Zero 3D).
 * Couples Wet Chemoton Soma, XPBD Soft Hydrostat, Integument, Omnimodal Sensorium,
 * Packed int8 CSR Spiking Core, Adaptive sLTC Bank, Hippocampal Hopfield-VSA & Sleep Replay,
 * CTM/EFE Executive, 4-Timescale Affect, and Ring-0-Guarded Weight-Space Engine onto ONE shared 11-Pool EnergyLedger.
 *
 * Zero `if`-statement motor puppeteering: all locomotion, chemotaxis steering, STN cliff braking,
 * dorsal crevice catch-state compliance, and oral ingestion gates emerge strictly through CSR synaptic propagation.
 */
export class AutonomousCreatureBeing {
  readonly entityId: number;
  readonly seed: number;
  readonly arena: Arena;
  readonly ledger: EnergyLedger;
  readonly rng: RandomStream;
  readonly controlArm: CreatureControlArm;
  readonly lesionTarget: CreatureLesionTarget;
  readonly photoperiodCompression: number;

  // L1 Wet Biochemistry & Soma Organs
  readonly metabolism: Metabolism;
  readonly physiology: PhysiologyIntegrator;
  readonly osmotic: OsmoticCori;
  readonly perfusion: CardiacPerfusion;
  readonly garcia: GarciaAversion;
  readonly enthalpyAudit: EnthalpyAudit;
  readonly immune: ImmuneDetox;
  readonly quantumCompass: QuantumSensoryOrgan;

  // L2 Soft Body & Integument
  readonly hydrostat: SoftHydrostat;
  readonly integument: SoftIntegument;

  // L3 Omnimodal Sensorium & Lossless Ring
  readonly sensorBus: OmnimodalBus;
  readonly foldiakFilter: FoldiakReafferenceFilter;
  readonly sensorLog: SensorLogRing;

  // L4 Spiking Core, Adaptive sLTC Bank, Neuromodulators & Circadian Sleep
  readonly spikingCore: EventDrivenSpikingCore;
  readonly sltcBank: LiquidTimeConstantBank;
  readonly neuromodulators: PrecursorNeuromodulatorSystem;
  readonly btspLearner: EligibilityBtspLearner;
  readonly circadian: CircadianSleepFlipFlop;

  // L5 Hippocampal Episodic CA3 & NREM/REM Replay
  readonly ca3Memory: ModernHopfieldVsaCa3;
  readonly sleepReplay: NremRemReplayConsolidator;

  // L6 Executive EFE & Safe Weight-Space Engine
  readonly efeController: UrgencyGatedEfeController;
  readonly wse: WeightSpaceEngine;

  // L7 Nested 4-Timescale Affect
  readonly affect: FourTimescaleAffectiveArchitecture;

  // Continuous 2D body heading & life-history counters
  headingRad = 0;
  posY = 0;
  tick = 0;
  episodesStored = 0;
  crevicesSqueezed = 0;
  cliffVetoes = 0;
  sleepBoutsCompleted = 0;
  wseAdaptations = 0;
  herbMedications = 0;
  fellOffCliff = false;
  ablatedSynapseCount = 0;

  private wasAsleep = false;
  private readonly fissionTx = new FissionTransaction();
  private readonly spikeDrive = new Float64Array(CSR_UNITS);
  private readonly preRates = new Float64Array(CSR_UNITS);
  private readonly midRates = new Float64Array(CSR_UNITS);
  private readonly postCurrents = new Float64Array(CSR_UNITS);
  private readonly sensoryChannels8 = new Float64Array(8);
  private readonly routedSensory8 = new Float64Array(8);
  private readonly sensoryRoute8 = new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);
  private readonly rawSensory6 = new Float64Array(6);
  private readonly lastMotor3 = new Float64Array(3);
  private hasEnabledConnectome = true;

  constructor(
    entityId: number,
    seed: number,
    existingArena?: Arena,
    spawnX = -1.2,
    spawnY = 0.0,
    perturbation: CreaturePerturbationConfig = {},
  ) {
    this.entityId = entityId;
    this.seed = seed;
    this.controlArm = perturbation.arm ?? 'intact';
    this.lesionTarget = perturbation.lesionTarget ?? 'motor_cpg';
    this.photoperiodCompression = perturbation.photoperiodCompression ?? 1.0;

    this.arena = existingArena ?? createArena();
    this.ledger = new EnergyLedger(this.arena.pools, this.arena.compensation, this.arena.ledgerState);
    this.rng = new RandomStream(seed, DOMAIN.ENTITY, entityId + 1);

    this.metabolism = new Metabolism(this.ledger, this.arena.bio);
    this.physiology = new PhysiologyIntegrator(this.metabolism);

    if (!existingArena) {
      const initPools = [...DEFAULT_POOLS];
      initPools[POOL.PATCH] = 0.45;
      initPools[POOL.GUT] = 0.06;
      initPools[POOL.BLOOD] = 0.05;
      initPools[POOL.STORES] = 0.18;
      initPools[POOL.ATP] = 0.06;
      initPools[POOL.TISSUE] = 0.20;
      this.ledger.initialize(initPools);
      this.metabolism.initialize();
    }

    this.osmotic = new OsmoticCori(this.ledger, new Float64Array(OSMOTIC_SLOTS));
    this.osmotic.initialize();

    this.perfusion = new CardiacPerfusion(this.ledger, new Float64Array(PERFUSION_SLOTS));
    this.perfusion.initialize(100.0);

    this.garcia = new GarciaAversion(this.ledger, new Float64Array(GARCIA_SLOTS));
    this.garcia.initialize();

    this.enthalpyAudit = new EnthalpyAudit(this.ledger, new Float64Array(ENTHALPY_AUDIT_SLOTS));
    // Source 0 = nutritious berry (0.55 sweet), Source 1 = 0-kJ artificial sweet decoy (0.92 sweet!)
    this.enthalpyAudit.initialize([0.55, 0.92, 0.40, 0.25]);

    this.immune = new ImmuneDetox(this.ledger, new Float64Array(IMMUNE_SLOTS));
    this.immune.initialize();

    this.quantumCompass = new QuantumSensoryOrgan(this.ledger, 2);
    this.quantumCompass.resetBasisZero();

    this.hydrostat = new SoftHydrostat(this.ledger, {
      vertices: 24,
      restRadius: 0.5,
      xpbdIterations: 16,
      volumeCompliance: 1e-8,
    });
    this.hydrostat.initialize(spawnX, 0.5);
    this.posY = spawnY;

    this.integument = new SoftIntegument(this.ledger);
    this.integument.initialize({ ambientTempC: 22.0, insulation: 0.55, albedo: 0.45 });

    this.sensorBus = new OmnimodalBus(this.ledger);
    this.foldiakFilter = new FoldiakReafferenceFilter(this.ledger, 6, 3);
    this.sensorLog = new SensorLogRing(512);

    const csr = buildCreatureConnectomeCsr();
    this.spikingCore = new EventDrivenSpikingCore(this.ledger, CSR_UNITS, csr.rowPtr, csr.colIdx, csr.weights, 'int8');
    this.sltcBank = new LiquidTimeConstantBank(
      this.ledger,
      8,
      this.controlArm === 'passive_0_brain' ? 'fixed_fast_lif' : 'adaptive_sltc_cfc',
    );
    this.neuromodulators = new PrecursorNeuromodulatorSystem(this.ledger);
    this.btspLearner = new EligibilityBtspLearner(this.ledger, 32);
    this.circadian = new CircadianSleepFlipFlop(this.ledger);

    this.ca3Memory = new ModernHopfieldVsaCa3(this.ledger, 32);
    this.sleepReplay = new NremRemReplayConsolidator(this.ledger);
    this.efeController = new UrgencyGatedEfeController(this.ledger);
    this.wse = new WeightSpaceEngine(this.ledger, 8, 16);
    this.affect = new FourTimescaleAffectiveArchitecture(this.ledger, 0.15, true);

    this.applyStructuralPerturbation();
  }

  /** Applies genuine PackedSynapses lesion-mask or organ ablations for 5-arm causal falsification. */
  private applyStructuralPerturbation(): void {
    const packed = this.spikingCore.packed;
    let ablated = 0;
    const disableRange = (startEdge: number, endEdgeExclusive: number): void => {
      for (let e = startEdge; e < endEdgeExclusive; e++) {
        if (packed.isEnabled(e)) {
          packed.setLesion(e, false);
          ablated += 1;
        }
      }
    };

    if (this.controlArm === 'passive_0_brain') {
      disableRange(0, packed.edgeCount);
    } else if (this.controlArm === 'size_matched_sham') {
      // Ablate exactly 48 synapses in the Dorsal Associative Reserve Pool (units 48..55, edges 288..335)
      disableRange(48 * CSR_FANOUT, 56 * CSR_FANOUT);
    } else if (this.controlArm === 'targeted_lesion') {
      switch (this.lesionTarget) {
        case 'motor_cpg':
          // Ablate 48 edges of Motor/Ganglionic CPG nucleus (units 40..47) + incoming CPG projections from 10, 11, 14
          disableRange(40 * CSR_FANOUT, 48 * CSR_FANOUT);
          for (const src of [10, 11, 14]) {
            for (let f = 0; f < 2; f++) packed.setLesion(src * CSR_FANOUT + f, false);
          }
          for (let u = 16; u < 32; u++) packed.setLesion(u * CSR_FANOUT + 2, false);
          break;
        case 'stn_cliff_veto':
          // Ablate 48 edges of the STN Hyperdirect Veto pathway (units 32..39, edges 192..239)
          disableRange(32 * CSR_FANOUT, 40 * CSR_FANOUT);
          break;
        case 'ganglion_crevice_catch':
          // Ablate dorsal mechanoreceptor -> ganglionic catch-release inhibitory synapses (units 8 & 9)
          disableRange(8 * CSR_FANOUT, 10 * CSR_FANOUT);
          break;
        case 'chemotaxis_orienting':
          // Ablate bilateral olfactory & visual steering projections (units 0..3 -> 24 edges + associative turn edges)
          disableRange(0, 4 * CSR_FANOUT);
          for (let u = 16; u < 32; u++) packed.setLesion(u * CSR_FANOUT + 3, false);
          break;
        case 'garcia_visceral_trace':
          this.garcia.setLesion('trace', true);
          disableRange(12 * CSR_FANOUT, 13 * CSR_FANOUT);
          break;
        case 'enthalpy_postabsorptive':
          this.enthalpyAudit.setLesion('portalVagal', true);
          this.enthalpyAudit.setLesion('oralOnly', true);
          break;
      }
    }
    if (this.controlArm === 'shuffled_stream') {
      for (let c = 0; c < 8; c++) {
        this.sensoryRoute8[c] = SHUFFLED_CHANNEL_DERANGEMENT[c]!;
      }
    }
    this.ablatedSynapseCount = ablated;
    this.hasEnabledConnectome = ablated < packed.edgeCount;
  }

  get alive(): boolean {
    return this.metabolism.alive && !this.osmotic.lysed && !this.fellOffCliff;
  }

  /** Terminates viability upon lethal environmental trauma (e.g. unvetoed cliff dropoff), returning soma energy to detritus. */
  inflictLethalTrauma(): void {
    this.fellOffCliff = true;
  }

  position(): { x: number; y: number } {
    return { x: this.hydrostat.centerOfMass().x, y: this.posY };
  }

  /**
   * Propagates neural firing rates strictly across enabled PackedSynapses CSR edges
   * (2-hop sensory -> associative/STN/reserve -> brainstem/ganglionic motor readout).
   */
  private propagateSynapticReadout(): void {
    const packed = this.spikingCore.packed;
    const rowPtr = this.spikingCore.rowPtr;
    const colIdx = this.spikingCore.colIdx;

    // Hop 1: Sensory & Tonic units (0..15) + previous-step spike trace -> Interneurons / STN / Reserve / Direct Motor
    this.midRates.fill(0);
    for (let src = 0; src < CSR_UNITS; src++) {
      const rate = this.preRates[src]!;
      if (Math.abs(rate) < 1e-9) continue;
      const start = rowPtr[src]!;
      const end = rowPtr[src + 1]!;
      for (let edge = start; edge < end; edge++) {
        if (!packed.isEnabled(edge)) continue;
        const dst = colIdx[edge]!;
        this.midRates[dst] += rate * packed.weightAt(edge);
      }
    }

    // Apply bounded dendritic nonlinearity on interneuron / STN / reserve nuclei (16..39, 48..63)
    this.postCurrents.set(this.midRates);
    for (let u = 16; u < CSR_UNITS; u++) {
      if (u >= 40 && u < 48) continue; // Motor readout units accumulate Hop 1 + Hop 2 currents
      const act = tanhDet(this.midRates[u]!);
      if (Math.abs(act) < 1e-9) continue;
      const start = rowPtr[u]!;
      const end = rowPtr[u + 1]!;
      for (let edge = start; edge < end; edge++) {
        if (!packed.isEnabled(edge)) continue;
        const dst = colIdx[edge]!;
        this.postCurrents[dst] += act * packed.weightAt(edge);
      }
    }
  }

  /**
   * Advances the complete embodied creature by one 50 ms behavioral/physiological frame
   * (containing 100 Gear-0 0.5ms neural ticks and 5 substeps of 10ms XPBD soft-body physics).
   */
  stepFrame50ms(obs: LocalSensorySlice, terrain: SoftTerrain): CreatureMotorIntent {
    this.tick += 100;
    if (!this.alive) {
      return {
        gaitDrive: 0,
        headingDeltaRad: 0,
        catchStateCompliance: 0.55,
        wantIngestFlavor: false,
        wantIngestDecoySource: false,
        wantSelfMedicateHerb: false,
        cliffVetoTriggered: false,
        asleep: false,
      };
    }

    // Derive continuous sensory receptor scalars across the Markov blanket
    const loomingScalar = obs.cliffOpticalLooming !== undefined
      ? obs.cliffOpticalLooming
      : (obs.cliffHazardAhead ? 0.92 : 0.0);
    const roofCompressionScalar = obs.dorsalRoofCompression !== undefined
      ? obs.dorsalRoofCompression
      : (obs.creviceOverheadClearanceM !== null
        ? Math.max(0, Math.min(1, (1.02 - obs.creviceOverheadClearanceM) / 0.47))
        : 0.0);

    // 1. Omnimodal Sensorium & Lossless Ring
    const visPrecision = obs.ambientLux > 0.15 ? 1.0 : 0.25;
    this.sensorBus.writeChannel('chemosense', 0, obs.plumeLeft, 1.0);
    this.sensorBus.writeChannel('chemosense', 1, obs.plumeRight, 1.0);
    this.sensorBus.writeChannel('vision', 0, obs.visualBearingRad, visPrecision);
    this.sensorBus.writeChannel('vision', 1, loomingScalar, 1.0);
    this.sensorBus.writeChannel('interoception', 0, this.ledger.value(POOL.ATP), 1.0);
    this.sensorBus.writeChannel('interoception', 1, this.ledger.value(POOL.BLOOD), 1.0);
    this.sensorBus.writeChannel('somatosensory', 0, obs.thornContactImpulse + roofCompressionScalar, 1.0);
    this.sensorBus.setModalityConnected('active_sense', obs.ambientLux <= 0.15);
    this.sensorBus.stepTick();
    this.sensorLog.recordFromBus(this.sensorBus);

    // 2. Soma Homeostasis: Injuries, Pathogens, Perfusion & Osmotic Balance (strictly dt = 0.05 s)
    if (obs.thornContactImpulse > 0.1) {
      this.integument.inflictPuncture(obs.thornContactImpulse);
    }
    if (obs.pathogenContactDose > 0) {
      this.immune.exposePathogen(0, obs.pathogenContactDose);
    }
    this.integument.step(0.05, {
      ambientTempC: obs.ambientTempC,
      exertion: Math.min(1, Math.abs(this.lastMotor3[0]!)),
      regenerateBlastema: true,
    });
    this.perfusion.setAmbientPo2(obs.ambientPo2MmHg);
    this.perfusion.step(0.05, 1.0 + 0.4 * Math.abs(this.lastMotor3[0]!));
    this.osmotic.step(
      0.05,
      Math.min(1, 0.15 * Math.abs(this.lastMotor3[0]!)),
      Math.min(1, Math.max(0.1, obs.ambientPo2MmHg / 100.0)),
    );

    // 3. Circadian Sleep-Wake Flip-Flop & NREM/REM Hippocampal Consolidation
    const dtHours = (0.05 / 3600.0) * this.photoperiodCompression;
    this.circadian.stepHours(dtHours, obs.ambientLux);
    if (this.circadian.asleep) {
      if (!this.wasAsleep && this.hasEnabledConnectome) {
        this.sleepReplay.sleepConsolidate(true, 16);
        this.sleepBoutsCompleted += 1;
      }
      this.wasAsleep = true;
      this.garcia.step(0.05);
      this.enthalpyAudit.stepDigestionAndSense(0.05, true);
      this.immune.step(0.05);
      this.physiology.step(0.05, false);
      return {
        gaitDrive: 0,
        headingDeltaRad: 0,
        catchStateCompliance: 0.2,
        wantIngestFlavor: false,
        wantIngestDecoySource: false,
        wantSelfMedicateHerb: false,
        cliffVetoTriggered: false,
        asleep: true,
      };
    }
    this.wasAsleep = false;

    // 4. Affective State & Urgency-Gated EFE Executive Modulation
    const energyTtcSeconds = (this.ledger.value(POOL.BLOOD) + this.ledger.value(POOL.STORES)) * 120.0;
    const valence = (this.ledger.value(POOL.ATP) - 0.04) * 4.0 - obs.thornContactImpulse - 0.5 * this.immune.totalPathogenLoad();
    const affectSignal = this.affect.step(0.05, valence, 0);

    const policyIdx = this.efeController.selectPolicy(
      energyTtcSeconds,
      [
        { pragmaticFoodYield: 0.85 + 0.5 * (obs.plumeLeft + obs.plumeRight), epistemicNovelty: 0.15 },
        { pragmaticFoodYield: 0.10, epistemicNovelty: 0.95 * obs.visualContrast },
      ],
      'multiplicative_ttc_gate',
    );
    const efeForageDrive = policyIdx === 0 ? 0.90 : 0.50;

    // 5. Build 8-channel normalized sensory afferent vector & optional Shuffled-Stream permutation
    const flavorPalatability = obs.nearbyFlavorId >= 0 ? this.garcia.acceptance(obs.nearbyFlavorId) : 0.0;
    const decoyUtility = obs.nearbyDecoySourceId >= 0
      ? this.enthalpyAudit.preferenceProbability(obs.nearbyDecoySourceId, 0)
      : 0.0;
    const malaiseHerbDrive = obs.nearbyMedicinalHerb
      ? sigmoidDet(18.0 * (this.immune.totalPathogenLoad() + this.immune.state[IMM.CYTOKINE_IL1]! - 0.02))
      : 0.0;

    this.sensoryChannels8[0] = Math.min(1.5, obs.plumeLeft);
    this.sensoryChannels8[1] = Math.min(1.5, obs.plumeRight);
    this.sensoryChannels8[2] = obs.visualBearingRad * visPrecision;
    this.sensoryChannels8[3] = Math.min(1.5, obs.marshDangerIntensity);
    this.sensoryChannels8[4] = Math.min(1.5, loomingScalar);
    this.sensoryChannels8[5] = Math.min(1.5, roofCompressionScalar);
    this.sensoryChannels8[6] = efeForageDrive;
    this.sensoryChannels8[7] = flavorPalatability;

    for (let c = 0; c < 8; c++) {
      this.routedSensory8[c] = this.sensoryChannels8[this.sensoryRoute8[c]!]!;
    }

    // Földiák efference-copy whitening + Adaptive sLTC temporal integration
    this.rawSensory6[0] = this.routedSensory8[0]! - this.routedSensory8[1]!;
    this.rawSensory6[1] = this.routedSensory8[2]!;
    this.rawSensory6[2] = this.routedSensory8[3]!;
    this.rawSensory6[3] = this.routedSensory8[4]!;
    this.rawSensory6[4] = this.routedSensory8[5]!;
    this.rawSensory6[5] = obs.ambientLux;
    const whitened = this.foldiakFilter.processAndLearn(this.rawSensory6, this.lastMotor3, this.hasEnabledConnectome);
    this.sltcBank.step(0, this.rawSensory6[0]!, 1.2 + Math.abs(this.rawSensory6[3]!), 0.05, this.hasEnabledConnectome);

    // 6. Inject receptor currents into Sensory Thalamic Relay units (0..15) & step Packed CSR Spiking Core
    this.preRates.fill(0);
    if (this.hasEnabledConnectome) {
      this.preRates[0] = this.routedSensory8[0]!;
      this.preRates[1] = this.routedSensory8[1]!;
      this.preRates[2] = Math.max(0, this.routedSensory8[2]!);
      this.preRates[3] = Math.max(0, -this.routedSensory8[2]!);
      this.preRates[4] = this.routedSensory8[3]!;
      this.preRates[5] = this.routedSensory8[3]!;
      this.preRates[6] = this.routedSensory8[4]!;
      this.preRates[7] = this.routedSensory8[4]!;
      this.preRates[8] = this.routedSensory8[5]!;
      this.preRates[9] = this.routedSensory8[5]!;
      this.preRates[10] = this.routedSensory8[6]!;
      this.preRates[11] = 0.5 * this.routedSensory8[6]! + 0.25 * tanhDet(this.sltcBank.state[2]!);
      this.preRates[12] = this.routedSensory8[7]!;
      this.preRates[13] = decoyUtility;
      this.preRates[14] = 1.0; // Wake brainstem reticular arousal
      this.preRates[15] = malaiseHerbDrive;

      for (let u = 0; u < CSR_UNITS; u++) {
        this.spikeDrive[u] = u < 16
          ? 0.45 * this.preRates[u]! + 0.08
          : 0.08 + 0.04 * tanhDet(whitened[u % 6]!);
        if (u >= 48) {
          // Tonic cortical reserve activity (perturbed genuinely when size_matched_sham ablates reserve synapses!)
          this.preRates[u] = 0.35 * sinDet(0.01 * this.tick + u * 0.4) + 0.25 * Number(this.spikingCore.spikeOut[u]!);
        }
      }

      // Advance Gear-0 event-driven spiking bursts across packed CSR connectome
      for (let burst = 0; burst < 2; burst++) {
        this.spikingCore.step(this.spikeDrive, 0.005);
      }
      if (this.tick % 2000 === 0) {
        this.quantumCompass.resetBasisZero();
        this.quantumCompass.applyGate(0, 'H');
        this.quantumCompass.maintainCoherence(0.05);
      }
    }

    // 7. Synaptic Motor & Ganglionic Readout (100% through enabled PackedSynapses CSR weights — zero arm branches!)
    this.propagateSynapticReadout();

    // STN units 32..35 efferent inhibitory brake current delivered across enabled CSR edges onto Motor CPG (40, 41)
    let stnBrakeDelivered = 0;
    for (let u = 32; u < 36; u++) {
      const act = Math.max(0, tanhDet(this.midRates[u]!));
      if (act < 1e-9) continue;
      for (let edge = this.spikingCore.rowPtr[u]!; edge < this.spikingCore.rowPtr[u + 1]!; edge++) {
        if (!this.spikingCore.packed.isEnabled(edge)) continue;
        const dst = this.spikingCore.colIdx[edge]!;
        const w = this.spikingCore.packed.weightAt(edge);
        if ((dst === 40 || dst === 41) && w < 0) {
          stnBrakeDelivered += act * (-w);
        }
      }
    }
    const cliffVetoTriggered = stnBrakeDelivered > 1.2;
    if (cliffVetoTriggered) {
      this.cliffVetoes += 1;
    }

    // Locomotor CPG readout from brainstem motor units 40 & 41 (naturally 0 when CSR connectome is ablated)
    const cpgRaw = 0.5 * (this.postCurrents[40]! + this.postCurrents[41]!);
    const gaitDrive = tanhDet(cpgRaw);

    // Bilateral steering readout from premotor units 42 (+left/+ccw) minus 43 (-right/-cw)
    const turnNet = this.postCurrents[42]! - this.postCurrents[43]!;
    const headingDelta = 1.65 * tanhDet(turnNet);

    // Ganglionic catch-connective stiffness readout: passive resting collagen = 0.55 + neural modulation from unit 44
    const catchState = Math.max(0.0, Math.min(0.90, 0.55 + this.postCurrents[44]!));
    this.hydrostat.setCatchState(catchState);
    if (roofCompressionScalar > 0.65 && catchState <= 0.15) {
      this.crevicesSqueezed += 1;
    }

    // Oral ingestion & zoopharmacognosy motor gates from units 45, 46, 47
    const wantIngestFlavor = obs.nearbyFlavorId >= 0 && this.postCurrents[45]! > 0.35;
    const wantIngestDecoySource = obs.nearbyDecoySourceId >= 0 && this.postCurrents[46]! > 0.30;
    const wantSelfMedicateHerb = obs.nearbyMedicinalHerb && this.postCurrents[47]! > 0.35;

    this.headingRad = atan2Det(
      sinDet(this.headingRad + headingDelta * 0.05),
      cosDet(this.headingRad + headingDelta * 0.05),
    );

    // Step 5 substeps of 10ms XPBD soft-body physics along 2D terrain (axial projection cos(headingRad)!)
    const axialGaitDrive = gaitDrive * cosDet(this.headingRad);
    for (let sub = 0; sub < 5; sub++) {
      this.hydrostat.step(0.01, { terrain, gaitDrive: axialGaitDrive });
    }
    this.posY += 0.05 * gaitDrive * 0.38 * sinDet(this.headingRad);

    this.lastMotor3[0] = gaitDrive;
    this.lastMotor3[1] = headingDelta;
    this.lastMotor3[2] = affectSignal;

    // 8. Step visceral trace, portal enthalpy audit & immune clearance strictly at real-time dt = 0.05 s
    this.garcia.step(0.05);
    this.enthalpyAudit.stepDigestionAndSense(0.05, true);
    this.immune.step(0.05);

    // 9. Safe Online Weight-Space Adaptation (every 40 frames = 2s simulated, active connectome only)
    if (this.hasEnabledConnectome && this.tick % 4000 === 0 && this.ledger.value(POOL.ATP) > 0.02) {
      const preHash = this.wse.domainHash('D_creature');
      const edit = this.wse.applyOperator({
        op: 'WSE-OP01',
        targetRing: 1,
        rollbackDomain: 'D_creature',
        predictedBehavioralDelta: 0.01,
        predictedAtpDeltaKj: 2.5e-6,
        indices: [0, 2],
        values: [0.02 * tanhDet(affectSignal), 0.01],
      });
      if (affectSignal < -0.65) {
        const restored = this.wse.rollback(edit.rollbackToken);
        if (restored !== preHash) throw new Error('WSE rollback hash mismatch');
      } else {
        this.wseAdaptations += 1;
      }
    }

    // 10. Advance core 20-species Chemoton & metabolic reserves (fed ONLY when active oral gate ingests nutritious patch!)
    const activelyFeeding = wantIngestFlavor && obs.nearbyNutritiousPatch && this.ledger.value(POOL.PATCH) > 1e-4;
    this.physiology.step(0.05, activelyFeeding);

    return {
      gaitDrive,
      headingDeltaRad: headingDelta,
      catchStateCompliance: catchState,
      wantIngestFlavor,
      wantIngestDecoySource,
      wantSelfMedicateHerb,
      cliffVetoTriggered,
      asleep: false,
    };
  }

  /** Stores a hippocampal VSA episode (Place ⊗ Cue) and records wake replay transition. */
  recordEpisodeAndReward(zoneIndex: number, nextZoneIndex: number, rewardKj: number): void {
    const vec = new Float64Array(32);
    const pos = this.position();
    for (let i = 0; i < 32; i++) {
      vec[i] = sinDet((i + 1) * (pos.x + 0.7 * pos.y + zoneIndex)) >= 0 ? 1 : -1;
    }
    this.ca3Memory.storeEpisode(vec);
    this.sleepReplay.observeWakeTransition(zoneIndex % 6, nextZoneIndex % 6, rewardKj);
    this.neuromodulators.pulseRelease('DA', Math.min(1.0, rewardKj * 20));
    this.btspLearner.recordPresynapticBout([zoneIndex % 32], 0.8);
    this.btspLearner.applyThreeFactorBroadcast(Math.min(1.0, rewardKj * 25), 0.45);
    this.episodesStored += 1;
  }

  /** Attempts conservative two-cell / daughter division when Chemoton A/T/V templates are ready. */
  tryReproduceDaughter(nextEntityId: number): AutonomousCreatureBeing | null {
    if (!this.alive || this.controlArm === 'passive_0_brain' || this.arena.bio[CHEM.READY] !== 1 || !this.metabolism.chemistry.ready) {
      return null;
    }
    if (this.ledger.value(POOL.TISSUE) < 0.07 || this.ledger.value(POOL.ATP) < 0.002) {
      return null;
    }
    const daughterArena = createArena();
    const daughterLedger = new EnergyLedger(daughterArena.pools, daughterArena.compensation, daughterArena.ledgerState);
    daughterLedger.initialize(EMPTY_DAUGHTER_POOLS);
    const daughterMetabolism = new Metabolism(daughterLedger, daughterArena.bio);
    this.fissionTx.divide(this.metabolism, daughterMetabolism);
    const pos = this.position();
    return new AutonomousCreatureBeing(
      nextEntityId,
      this.seed + nextEntityId * 7,
      daughterArena,
      pos.x - 0.35,
      pos.y + 0.25,
      { arm: this.controlArm, lesionTarget: this.lesionTarget, photoperiodCompression: this.photoperiodCompression },
    );
  }

  /** Deterministic SHA-256 state digest of the creature's arena, packed connectome, body pose, and counters. */
  stateHash(): string {
    const pos = this.position();
    const summary = new Float64Array([
      this.tick,
      pos.x,
      pos.y,
      this.headingRad,
      this.ledger.total(),
      this.integument.state[INTEG.WOUND_LOSS_KJ]!,
      this.immune.totalPathogenLoad(),
      this.episodesStored,
      this.spikingCore.totalSpikes,
    ]);
    const connectomeBytes = new Uint8Array(this.spikingCore.packed.buffer);
    const raw = new Uint8Array(this.arena.buffer.byteLength + connectomeBytes.byteLength + summary.byteLength);
    raw.set(new Uint8Array(this.arena.buffer), 0);
    raw.set(connectomeBytes, this.arena.buffer.byteLength);
    raw.set(new Uint8Array(summary.buffer), this.arena.buffer.byteLength + connectomeBytes.byteLength);
    return sha256Hex(raw);
  }

  /** Computes Euclidean distance without ** operator. */
  static distance2d(x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
  }
}
