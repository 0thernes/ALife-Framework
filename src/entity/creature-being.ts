import { createArena, type Arena } from '../core/arena.ts';
import { atan2Det, cosDet, sinDet, tanhDet } from '../core/math.ts';
import { DOMAIN, RandomStream } from '../core/philox.ts';
import { sha256Hex } from '../core/sha256.ts';
import { CardiacPerfusion, PERFUSION_SLOTS } from '../biology/cardiac-perfusion.ts';
import { CHEM } from '../biology/chemistry.ts';
import { EnthalpyAudit, ENTHALPY_AUDIT_SLOTS } from '../biology/enthalpy-audit.ts';
import { EMPTY_DAUGHTER_POOLS, FissionTransaction } from '../biology/fission.ts';
import { GarciaAversion, GARCIA_SLOTS } from '../biology/garcia-aversion.ts';
import { ImmuneDetox, IMMUNE_SLOTS } from '../biology/immune-detox.ts';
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
import { EventDrivenSpikingCore } from '../neural/spiking-core.ts';
import { FourTimescaleAffectiveArchitecture } from '../selfhood/affect-consciousness.ts';
import { FoldiakReafferenceFilter, SensorLogRing } from '../sensorium/interoception-replay.ts';
import { OmnimodalBus } from '../sensorium/omnibus.ts';
import { SoftHydrostat, type SoftTerrain } from '../softbody/hydrostat.ts';
import { INTEG, SoftIntegument } from '../softbody/integument.ts';
import { WeightSpaceEngine } from '../wse/weight-space-engine.ts';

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

/**
 * Unified Embodied Autonomous Creature Being (Layers L0–L8, Zero 3D).
 * Couples Wet Chemoton Soma, XPBD Soft Hydrostat, Integument, Omnimodal Sensorium,
 * Packed CSR Spiking Core, Hippocampal Hopfield-VSA & Sleep Replay, CTM/EFE Executive,
 * 4-Timescale Affect, and Ring-0-Guarded Weight-Space Engine onto ONE shared 11-Pool EnergyLedger.
 */
export class AutonomousCreatureBeing {
  readonly entityId: number;
  readonly seed: number;
  readonly arena: Arena;
  readonly ledger: EnergyLedger;
  readonly rng: RandomStream;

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

  // L4 Spiking Core, Neuromodulators & Circadian Sleep
  readonly spikingCore: EventDrivenSpikingCore;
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
  private wasAsleep = false;
  private readonly fissionTx = new FissionTransaction();
  private readonly spikeDrive = new Float64Array(64);
  private readonly rawSensory6 = new Float64Array(6);
  private readonly lastMotor3 = new Float64Array(3);

  constructor(entityId: number, seed: number, existingArena?: Arena, spawnX = -1.2, spawnY = 0.0) {
    this.entityId = entityId;
    this.seed = seed;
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

    // 64-unit packed ternary CSR spiking core (fanout 4)
    const units = 64;
    const fanout = 4;
    const rowPtr = new Uint32Array(units + 1);
    const colIdx = new Uint32Array(units * fanout);
    const weights = new Float64Array(units * fanout);
    for (let i = 0; i < units; i++) {
      rowPtr[i] = i * fanout;
      for (let f = 0; f < fanout; f++) {
        colIdx[i * fanout + f] = (i + f * 7 + 1) % units;
        weights[i * fanout + f] = f === 3 ? -0.32 : 0.34;
      }
    }
    rowPtr[units] = units * fanout;
    this.spikingCore = new EventDrivenSpikingCore(this.ledger, units, rowPtr, colIdx, weights, 'ternary');
    this.neuromodulators = new PrecursorNeuromodulatorSystem(this.ledger);
    this.btspLearner = new EligibilityBtspLearner(this.ledger, 32);
    this.circadian = new CircadianSleepFlipFlop(this.ledger);

    this.ca3Memory = new ModernHopfieldVsaCa3(this.ledger, 32);
    this.sleepReplay = new NremRemReplayConsolidator(this.ledger);
    this.efeController = new UrgencyGatedEfeController(this.ledger);
    this.wse = new WeightSpaceEngine(this.ledger, 8, 16);
    this.affect = new FourTimescaleAffectiveArchitecture(this.ledger, 0.15, true);
  }

  get alive(): boolean {
    return this.metabolism.alive && !this.osmotic.lysed;
  }

  position(): { x: number; y: number } {
    return { x: this.hydrostat.centerOfMass().x, y: this.posY };
  }

  /**
   * Advances the complete embodied creature by one 50 ms behavioral/physiological frame
   * (containing 100 Gear-0 0.5ms neural ticks and 10 Gear-1 5ms XPBD soft-body ticks).
   */
  stepFrame50ms(obs: LocalSensorySlice, terrain: SoftTerrain): CreatureMotorIntent {
    this.tick += 100;
    if (!this.alive) {
      return {
        gaitDrive: 0,
        headingDeltaRad: 0,
        catchStateCompliance: 0,
        wantIngestFlavor: false,
        wantIngestDecoySource: false,
        wantSelfMedicateHerb: false,
        cliffVetoTriggered: false,
        asleep: false,
      };
    }

    // 1. Omnimodal Sensorium & Földiák Efference-Copy Whitening
    this.sensorBus.writeChannel('chemosense', 0, obs.plumeLeft, 1.0);
    this.sensorBus.writeChannel('chemosense', 1, obs.plumeRight, 1.0);
    this.sensorBus.writeChannel('vision', 0, obs.visualBearingRad, obs.ambientLux > 0.15 ? 1.0 : 0.25);
    this.sensorBus.writeChannel('vision', 1, obs.visualContrast, obs.ambientLux > 0.15 ? 1.0 : 0.25);
    this.sensorBus.writeChannel('interoception', 0, this.ledger.value(POOL.ATP), 1.0);
    this.sensorBus.writeChannel('interoception', 1, this.ledger.value(POOL.BLOOD), 1.0);
    this.sensorBus.writeChannel('somatosensory', 0, obs.thornContactImpulse, 1.0);
    // Nocturnal lux-gated active sense save ATP during bright day
    this.sensorBus.setModalityConnected('active_sense', obs.ambientLux <= 0.15);
    this.sensorBus.stepTick();
    this.sensorLog.recordFromBus(this.sensorBus);

    this.rawSensory6[0] = obs.plumeRight - obs.plumeLeft;
    this.rawSensory6[1] = obs.visualBearingRad;
    this.rawSensory6[2] = obs.marshDangerIntensity;
    this.rawSensory6[3] = this.ledger.value(POOL.BLOOD) * 10;
    this.rawSensory6[4] = obs.thornContactImpulse;
    this.rawSensory6[5] = obs.ambientLux;
    const whitened = this.foldiakFilter.processAndLearn(this.rawSensory6, this.lastMotor3, true);

    // 2. Spiking Core (Gear-0 sparse neural burst) & Quantum Radical-Pair Compass
    for (let u = 0; u < 64; u++) {
      this.spikeDrive[u] = (u % 19 === 0 ? 0.62 : 0.08) + 0.03 * tanhDet(whitened[u % 6]!);
    }
    this.spikingCore.step(this.spikeDrive, 0.005);
    if (this.tick % 2000 === 0) {
      this.quantumCompass.resetBasisZero();
      this.quantumCompass.applyGate(0, 'H');
      this.quantumCompass.maintainCoherence(0.05);
    }

    // 3. Soma Homeostasis: Injuries, Pathogens, Perfusion & Osmotic Balance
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

    // 4. Circadian Sleep-Wake Flip-Flop & NREM/REM Hippocampal Consolidation (accelerated biological clock for world epochs)
    this.circadian.stepHours(this.circadian.asleep ? 0.25 : 0.045, obs.ambientLux);
    if (this.circadian.asleep) {
      if (!this.wasAsleep) {
        this.sleepReplay.sleepConsolidate(true, 16);
        this.sleepBoutsCompleted += 1;
      }
      this.wasAsleep = true;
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

    // 5. Affective State & Urgency-Gated EFE Executive Policy Selection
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

    // 6. Hyperdirect <=50ms Cliff Veto, Crevice Catch-Release & Marsh Avoidance Steering
    let cliffVetoTriggered = false;
    let gaitDrive = policyIdx === 0 ? 0.88 : 0.55;
    let headingDelta = 0.45 * (obs.plumeRight - obs.plumeLeft) + 0.35 * obs.visualBearingRad;

    if (obs.marshDangerIntensity > 0.2) {
      // Route around toxic marsh hazard
      headingDelta += 0.65;
    }
    if (obs.cliffHazardAhead) {
      // STN hyperdirect pre-motor brake!
      cliffVetoTriggered = true;
      this.cliffVetoes += 1;
      gaitDrive = -0.35;
      headingDelta = 1.25;
    }

    // Release catch-state stiffness to 0.0 when approaching or squeezing under a low rock crevice!
    const inLowCrevice = obs.creviceOverheadClearanceM !== null && obs.creviceOverheadClearanceM <= 0.98;
    const catchState = inLowCrevice ? 0.0 : 0.55;
    this.hydrostat.setCatchState(catchState);
    if (obs.creviceOverheadClearanceM !== null && obs.creviceOverheadClearanceM <= 0.65) {
      this.crevicesSqueezed += 1;
    }

    this.headingRad = atan2Det(sinDet(this.headingRad + headingDelta * 0.05), cosDet(this.headingRad + headingDelta * 0.05));

    // Step 5 substeps of 10ms XPBD soft-body physics along terrain
    for (let sub = 0; sub < 5; sub++) {
      this.hydrostat.step(0.01, { terrain, gaitDrive: inLowCrevice ? 0.92 : gaitDrive });
    }
    this.posY += 0.05 * gaitDrive * 0.35 * sinDet(this.headingRad);

    this.lastMotor3[0] = gaitDrive;
    this.lastMotor3[1] = headingDelta;
    this.lastMotor3[2] = affectSignal;

    // 7. Taste-Aversion Gate, Post-Absorptive Decoy Gate & Zoopharmacognosy Self-Medication
    const wantIngestFlavor = obs.nearbyFlavorId >= 0 && this.garcia.acceptance(obs.nearbyFlavorId) > 0.35;
    const wantIngestDecoySource =
      obs.nearbyDecoySourceId >= 0 &&
      this.enthalpyAudit.preferenceProbability(obs.nearbyDecoySourceId, 0) > 0.25;
    const wantSelfMedicateHerb = obs.nearbyMedicinalHerb && this.immune.totalPathogenLoad() > 0.02;

    // Step 1s-scale visceral trace & enthalpy audit timers continuously
    this.garcia.step(0.05);
    this.enthalpyAudit.stepDigestionAndSense(0.05);
    this.immune.step(0.05);

    // 8. Safe Online Weight-Space Adaptation (every 40 frames = 2s simulated)
    if (this.tick % 4000 === 0 && this.ledger.value(POOL.ATP) > 0.02) {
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
        // Automatic 0-bit homeostasis rollback on distress!
        const restored = this.wse.rollback(edit.rollbackToken);
        if (restored !== preHash) throw new Error('WSE rollback hash mismatch');
      } else {
        this.wseAdaptations += 1;
      }
    }

    // 9. Advance core 20-species Chemoton & metabolic reserves (fed when contacting nutritious patch)
    this.physiology.step(0.05, obs.nearbyNutritiousPatch && this.ledger.value(POOL.PATCH) > 1e-4);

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
    if (!this.alive || this.arena.bio[CHEM.READY] !== 1 || !this.metabolism.chemistry.ready) {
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
    return new AutonomousCreatureBeing(nextEntityId, this.seed + nextEntityId * 7, daughterArena, pos.x - 0.35, pos.y + 0.25);
  }

  /** Deterministic SHA-256 state digest of the creature's arena, body vertices, and sensor log count. */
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
    ]);
    const raw = new Uint8Array(this.arena.buffer.byteLength + summary.byteLength);
    raw.set(new Uint8Array(this.arena.buffer), 0);
    raw.set(new Uint8Array(summary.buffer), this.arena.buffer.byteLength);
    return sha256Hex(raw);
  }

  /** Computes Euclidean distance without ** operator. */
  static distance2d(x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
  }
}
