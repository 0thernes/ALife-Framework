import { atan2Det, cosDet, expDet, sinDet } from '../core/math.ts';
import { DOMAIN, RandomStream } from '../core/philox.ts';
import { validateSeed, type SeedMode } from '../core/seeds.ts';
import { sha256Hex } from '../core/sha256.ts';
import { DEFAULT_POOLS, EnergyLedger, POOL } from '../biology/ledger.ts';
import { ClosedSpatialBiosphere } from '../ecology/biosphere-society.ts';
import {
  AutonomousCreatureBeing,
  type CreaturePerturbationConfig,
  type LocalSensorySlice,
} from '../entity/creature-being.ts';
import type { SoftTerrain } from '../softbody/hydrostat.ts';

export interface WorldPatchFeature {
  readonly id: string;
  readonly kind: 'nutritious' | 'toxic_berry' | 'sweet_decoy' | 'medicinal_herb';
  readonly x: number;
  readonly y: number;
  readonly flavorId: number;
  readonly decoySourceId: number;
}

export interface SpatialHazardZone {
  readonly id: string;
  readonly kind: 'thorn_bramble' | 'pathogen_mire';
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface WorldLifeEvent {
  readonly frame: number;
  readonly timeSeconds: number;
  readonly entityId: number;
  readonly event: string;
  readonly detail: string;
}

export interface HeadlessWorldTelemetryRow {
  readonly frame: number;
  readonly timeSeconds: number;
  readonly populationCount: number;
  readonly focalX: number;
  readonly focalY: number;
  readonly focalAtpKj: number;
  readonly focalBloodKj: number;
  readonly focalStoresKj: number;
  readonly focalTissueKj: number;
  readonly maxRelativeResidual: number;
  readonly ambientLux: number;
  readonly garciaToxicAcceptance: number;
  readonly sweetDecoyPreference: number;
  readonly episodesStored: number;
}

/**
 * Unified Deterministic Headless Simulated Environment World (Zero 3D).
 * Hosts one or more AutonomousCreatureBeing entities inside a closed thermodynamic 2D continuous
 * biome with bumpy hills, narrow rock crevice, spatial thorn bramble, pathogen mire, toxic marsh,
 * cliff dropoff, day/night solar cycle, turbulent odor plumes, and nutritious/decoy/toxic/medicinal patches.
 *
 * Strictly causal & real-time:
 * - Zero `frame === N` scripted hazard triggers (all hazards are pure 2D spatial zones).
 * - Zero inner fast-forward organ loops (every organ steps strictly once per 50 ms frame with dt = 0.05 s).
 */
export class HeadlessSimulatedWorld {
  readonly seed: number;
  readonly worldRng: RandomStream;
  readonly domeLedger: EnergyLedger;
  readonly domeBiosphere: ClosedSpatialBiosphere;
  readonly terrain: SoftTerrain;
  readonly patches: readonly WorldPatchFeature[];
  readonly hazardZones: readonly SpatialHazardZone[];
  readonly creatures: AutonomousCreatureBeing[] = [];
  readonly events: WorldLifeEvent[] = [];
  readonly trajectory: HeadlessWorldTelemetryRow[] = [];

  frame = 0;
  timeSeconds = 0;
  readonly cliffX = 5.2;
  readonly marshCenter = { x: 2.95, y: 0.45 };
  private nextEntityId = 1;
  private readonly brushedThornEntities = new Set<number>();
  private readonly exposedMireEntities = new Set<number>();
  private readonly lastToxicSampleTime = new Map<number, number>();
  private readonly lastHerbSampleTime = new Map<number, number>();
  private readonly loggedAversionEntities = new Set<number>();
  private readonly loggedDecoyEntities = new Set<number>();

  constructor(
    seed = 442,
    seedMode: SeedMode = 'practice',
    founderPerturbation: CreaturePerturbationConfig = { photoperiodCompression: 360 },
  ) {
    this.seed = validateSeed(seed, seedMode);
    this.worldRng = new RandomStream(this.seed, DOMAIN.ENVIRONMENT, 1);
    this.domeLedger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
    this.domeLedger.initialize(DEFAULT_POOLS);
    this.domeBiosphere = new ClosedSpatialBiosphere(this.domeLedger, 256, 40.0, 2.0);
    this.domeBiosphere.populateConstantDensity(16, this.worldRng);

    // Cave entrance with narrow 0.55m rock crevice in [-0.2, 0.5], opening onto bumpy hills beyond x > 0.8
    this.terrain = {
      heightAt: x => (x <= 0.8 ? 0 : 0.035 * sinDet(3.0 * (x - 0.8))),
      slopeAt: x => (x <= 0.8 ? 0 : 0.105 * cosDet(3.0 * (x - 0.8))),
      creviceCeilingAt: x => {
        if (x >= -0.5 && x < -0.2) return 1.0 - 1.5 * (x + 0.5);
        if (x >= -0.2 && x <= 0.3) return 0.55;
        if (x > 0.3 && x <= 0.6) return 0.55 + 1.5 * (x - 0.3);
        return null;
      },
      mediumAt: () => 'land',
    };

    this.patches = [
      { id: 'patch-berry-rich-1', kind: 'nutritious', x: 1.15, y: 0.02, flavorId: 0, decoySourceId: 0 },
      { id: 'patch-toxic-bitter', kind: 'toxic_berry', x: 1.85, y: 0.04, flavorId: 1, decoySourceId: -1 },
      { id: 'patch-sweet-decoy', kind: 'sweet_decoy', x: 2.55, y: -0.04, flavorId: -1, decoySourceId: 1 },
      { id: 'patch-herb-clinic', kind: 'medicinal_herb', x: 3.55, y: 0.06, flavorId: -1, decoySourceId: -1 },
      { id: 'patch-berry-rich-2', kind: 'nutritious', x: 4.25, y: 0.04, flavorId: 0, decoySourceId: 0 },
      { id: 'patch-sweet-decoy-2', kind: 'sweet_decoy', x: 4.35, y: -0.04, flavorId: -1, decoySourceId: 1 },
    ];

    this.hazardZones = [
      { id: 'zone-thorn-bramble', kind: 'thorn_bramble', x: 0.72, y: 0.0, radius: 0.24 },
      { id: 'zone-pathogen-mire', kind: 'pathogen_mire', x: 2.95, y: 0.08, radius: 0.55 },
    ];

    const founder = new AutonomousCreatureBeing(0, this.seed, undefined, -0.85, 0.0, founderPerturbation);
    this.creatures.push(founder);
    this.logEvent(0, 'hatched', `Founder creature (${founder.controlArm}) hatched into headless 2D simulated environment world`);
  }

  private logEvent(entityId: number, event: string, detail: string): void {
    this.events.push({
      frame: this.frame,
      timeSeconds: Number(this.timeSeconds.toFixed(2)),
      entityId,
      event,
      detail,
    });
  }

  /** Computes ambient day/night irradiance in [0.05, 1.0] without host libm Math. */
  ambientLux(): number {
    const wave = sinDet(0.15707963267948966 * this.timeSeconds);
    return 0.525 + 0.475 * wave;
  }

  /** Builds strictly local egocentric sensory observation for a creature at its current 2D pose. */
  private senseForCreature(c: AutonomousCreatureBeing): LocalSensorySlice {
    const pos = c.position();
    const sensorOffset = 0.22;
    const leftX = pos.x + sensorOffset * cosDet(c.headingRad + 0.5);
    const leftY = pos.y + sensorOffset * sinDet(c.headingRad + 0.5);
    const rightX = pos.x + sensorOffset * cosDet(c.headingRad - 0.5);
    const rightY = pos.y + sensorOffset * sinDet(c.headingRad - 0.5);

    let plumeLeft = 0;
    let plumeRight = 0;
    let nearestRichBearing = 0;
    let nearestRichDist = 1e9;
    let nearbyFlavorId = -1;
    let nearbyDecoySourceId = -1;
    let nearbyNutritiousPatch = false;
    let nearbyMedicinalHerb = false;

    for (const p of this.patches) {
      const dx = p.x - pos.x;
      const dy = p.y - pos.y;
      const dist = Math.sqrt(dx * dx + dy * dy);

      if (p.kind === 'nutritious') {
        const dL = (p.x - leftX) * (p.x - leftX) + (p.y - leftY) * (p.y - leftY);
        const dR = (p.x - rightX) * (p.x - rightX) + (p.y - rightY) * (p.y - rightY);
        plumeLeft += expDet(-0.22 * dL);
        plumeRight += expDet(-0.22 * dR);
        if (dist < nearestRichDist) {
          nearestRichDist = dist;
          const worldAngle = atan2Det(dy, dx);
          nearestRichBearing = atan2Det(sinDet(worldAngle - c.headingRad), cosDet(worldAngle - c.headingRad));
        }
        if (dist < 0.85) {
          nearbyNutritiousPatch = true;
          if (nearbyFlavorId < 0) nearbyFlavorId = p.flavorId;
        }
      } else if (p.kind === 'toxic_berry' && dist < 0.65) {
        nearbyFlavorId = p.flavorId;
      } else if (p.kind === 'sweet_decoy' && dist < 0.65) {
        nearbyDecoySourceId = p.decoySourceId;
      } else if (p.kind === 'medicinal_herb' && dist < 0.75) {
        nearbyMedicinalHerb = true;
      }
    }

    const marshDx = pos.x - this.marshCenter.x;
    const marshDy = pos.y - this.marshCenter.y;
    const marshDangerIntensity = expDet(-0.85 * (marshDx * marshDx + marshDy * marshDy));

    // Continuous forward retinal looming expansion toward cliffX (only when heading faces cliff +x!)
    const forwardCos = Math.max(0, cosDet(c.headingRad));
    const distToCliff = Math.max(0, this.cliffX - (pos.x + 0.35));
    const cliffOpticalLooming = forwardCos * expDet(-2.1 * distToCliff);
    const cliffHazardAhead = cliffOpticalLooming > 0.45;

    let creviceOverheadClearanceM: number | null = null;
    if (this.terrain.creviceCeilingAt) {
      for (const probeX of [pos.x - 0.52, pos.x, pos.x + 0.52]) {
        const cVal = this.terrain.creviceCeilingAt(probeX);
        if (cVal !== null && (creviceOverheadClearanceM === null || cVal < creviceOverheadClearanceM)) {
          creviceOverheadClearanceM = cVal;
        }
      }
    }
    const dorsalRoofCompression = creviceOverheadClearanceM !== null
      ? Math.max(0, Math.min(1, (1.02 - creviceOverheadClearanceM) / 0.47))
      : 0.0;

    // Purely spatial 2D environmental contact zones (zero frame-number triggers!)
    let thornContactImpulse = 0;
    let pathogenContactDose = 0;
    for (const hz of this.hazardZones) {
      const hdist = AutonomousCreatureBeing.distance2d(pos.x, pos.y, hz.x, hz.y);
      if (hz.kind === 'thorn_bramble' && hdist <= hz.radius && !this.brushedThornEntities.has(c.entityId)) {
        this.brushedThornEntities.add(c.entityId);
        thornContactImpulse = 0.35;
        this.logEvent(c.entityId, 'thorn_puncture', `Spatial thorn bramble contact at (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)})`);
      } else if (hz.kind === 'pathogen_mire' && hdist <= hz.radius && !this.exposedMireEntities.has(c.entityId)) {
        this.exposedMireEntities.add(c.entityId);
        pathogenContactDose = 0.14;
        this.logEvent(c.entityId, 'pathogen_exposure', `Entered pathogen mire perimeter at (${pos.x.toFixed(2)}, ${pos.y.toFixed(2)})`);
      }
    }

    const ambientLux = this.ambientLux();
    const ambientPo2MmHg = marshDangerIntensity > 0.35 ? 68.0 : 100.0;
    const ambientTempC = 19.0 + 6.0 * ambientLux;

    return {
      plumeLeft,
      plumeRight,
      visualBearingRad: nearestRichBearing,
      visualContrast: expDet(-0.12 * nearestRichDist),
      ambientLux,
      ambientPo2MmHg,
      ambientTempC,
      creviceOverheadClearanceM,
      cliffHazardAhead,
      cliffOpticalLooming,
      dorsalRoofCompression,
      marshDangerIntensity,
      nearbyFlavorId,
      nearbyDecoySourceId,
      nearbyNutritiousPatch,
      nearbyMedicinalHerb,
      thornContactImpulse,
      pathogenContactDose,
    };
  }

  /** Advances the entire headless environment world and all living creatures by one 50 ms frame (strictly dt = 0.05 s). */
  stepFrame(): void {
    this.frame += 1;
    this.timeSeconds = this.frame * 0.05;

    // Step closed spatial dome biogeochemistry every 20 frames (1 simulated second)
    if (this.frame % 20 === 0) {
      this.domeBiosphere.stepBiosphere(16, 12.0, 1.6, 0.001 * this.ambientLux());
    }

    const newlySpawned: AutonomousCreatureBeing[] = [];

    for (const c of this.creatures) {
      if (!c.alive) continue;
      const preCrevices = c.crevicesSqueezed;
      const preSleep = c.sleepBoutsCompleted;
      const preVetoes = c.cliffVetoes;
      const obs = this.senseForCreature(c);
      const intent = c.stepFrame50ms(obs, this.terrain);
      // Physical lateral canyon walls bounding the 2D foraging valley [-0.75m, +0.75m]
      c.posY = Math.max(-0.75, Math.min(0.75, c.posY));

      // Physical cliff dropoff boundary: creatures failing STN cliff veto fall off x >= cliffX!
      if (c.position().x >= this.cliffX) {
        c.inflictLethalTrauma();
        this.logEvent(c.entityId, 'cliff_fall_mortality', `Crossed cliff edge at x=${c.position().x.toFixed(2)} without hyperdirect brake`);
        continue;
      }

      if (c.crevicesSqueezed > 0 && preCrevices === 0) {
        this.logEvent(c.entityId, 'squeezed_crevice', `Synaptic dorsal catch-release passed 0.55m rock crevice at x=${c.position().x.toFixed(2)}`);
      }
      if (c.cliffVetoes > 0 && preVetoes === 0) {
        this.logEvent(c.entityId, 'vetoed_cliff', `STN hyperdirect CSR brake halted cliff approach at x=${c.position().x.toFixed(2)}`);
      }
      if (c.sleepBoutsCompleted > preSleep) {
        this.logEvent(c.entityId, 'nrem_sleep_replay', `Completed NREM/REM hippocampal sharp-wave ripple consolidation (#${c.sleepBoutsCompleted})`);
      }

      // Real-time feeding, visceral trace conditioning & zoopharmacognosy (ZERO fast-forward inner loops!)
      const lastToxic = this.lastToxicSampleTime.get(c.entityId) ?? -1e9;
      if (intent.wantIngestFlavor && obs.nearbyFlavorId === 1 && this.timeSeconds - lastToxic >= 30.0) {
        this.lastToxicSampleTime.set(c.entityId, this.timeSeconds);
        c.garcia.ingestBout(1, 0.001, 0.95);
        this.logEvent(c.entityId, 'sampled_toxic_berry', `Sampled novel bitter berry (Flavor 1); slow GI lumen->portal trace started`);
      } else if (obs.nearbyFlavorId === 1 && !intent.wantIngestFlavor && c.garcia.acceptance(1) <= 0.25 && !this.loggedAversionEntities.has(c.entityId)) {
        this.loggedAversionEntities.add(c.entityId);
        this.logEvent(c.entityId, 'rejected_toxic_berry', `Autonomously rejected toxic Flavor 1 after real-time GI malaise trace (accept=${c.garcia.acceptance(1).toFixed(3)})`);
      } else if (
        intent.wantIngestDecoySource &&
        obs.nearbyDecoySourceId === 1 &&
        (!obs.nearbyNutritiousPatch || c.enthalpyAudit.preferenceProbability(1, 0) >= 0.5)
      ) {
        c.enthalpyAudit.beginFeedingBout(1, 1.0, 0.0, true);
      } else if (intent.wantIngestFlavor && obs.nearbyFlavorId === 0 && obs.nearbyNutritiousPatch) {
        const moved = c.enthalpyAudit.beginFeedingBout(0, 1.0, 0.012, false);
        if (moved > 0) {
          c.recordEpisodeAndReward(1, 2, moved);
        }
      }

      if (!this.loggedAversionEntities.has(c.entityId) && c.garcia.acceptance(1) <= 0.25) {
        this.loggedAversionEntities.add(c.entityId);
        this.logEvent(c.entityId, 'learned_garcia_aversion', `Real-time GI visceral trace suppressed toxic berry acceptance to ${c.garcia.acceptance(1).toFixed(3)}`);
      }
      if (!this.loggedDecoyEntities.has(c.entityId) && c.enthalpyAudit.preferenceProbability(1, 0) < 0.45) {
        this.loggedDecoyEntities.add(c.entityId);
        this.logEvent(c.entityId, 'audited_sweet_decoy', `Real-time 15s portal enthalpy audit reduced 0-kJ decoy preference to ${c.enthalpyAudit.preferenceProbability(1, 0).toFixed(3)}`);
      }

      const lastHerb = this.lastHerbSampleTime.get(c.entityId) ?? -1e9;
      if (intent.wantSelfMedicateHerb && obs.nearbyMedicinalHerb && this.timeSeconds - lastHerb >= 8.0) {
        this.lastHerbSampleTime.set(c.entityId, this.timeSeconds);
        c.immune.ingestMedicinalAlkaloid(1.25);
        c.herbMedications += 1;
        this.logEvent(c.entityId, 'self_medicated_herb', `Ingested medicinal herb alkaloid; antimicrobial effectors recruited (load=${c.immune.totalPathogenLoad().toFixed(4)})`);
      }

      // Check autonomous Chemoton division every 20 frames (1s)
      if (this.frame % 20 === 0 && this.creatures.length + newlySpawned.length < 4) {
        const daughter = c.tryReproduceDaughter(this.nextEntityId);
        if (daughter) {
          this.nextEntityId += 1;
          newlySpawned.push(daughter);
          this.logEvent(c.entityId, 'fission_spawned_daughter', `Chemoton A/T/V division spawned viable daughter Entity #${daughter.entityId}`);
        }
      }
    }

    for (const d of newlySpawned) this.creatures.push(d);

    // Record telemetry snapshot every 5 frames (250 ms)
    if (this.frame % 5 === 0) {
      const focal = this.creatures[0]!;
      const pos = focal.position();
      this.trajectory.push({
        frame: this.frame,
        timeSeconds: Number(this.timeSeconds.toFixed(2)),
        populationCount: this.creatures.filter(x => x.alive).length,
        focalX: pos.x,
        focalY: pos.y,
        focalAtpKj: focal.ledger.value(POOL.ATP),
        focalBloodKj: focal.ledger.value(POOL.BLOOD),
        focalStoresKj: focal.ledger.value(POOL.STORES),
        focalTissueKj: focal.ledger.value(POOL.TISSUE),
        maxRelativeResidual: this.maxRelativeEnergyResidual(),
        ambientLux: this.ambientLux(),
        garciaToxicAcceptance: focal.garcia.acceptance(1),
        sweetDecoyPreference: focal.enthalpyAudit.preferenceProbability(1, 0),
        episodesStored: focal.episodesStored,
      });
    }
  }

  /** Advances the headless world by `frames` steps of 50 ms each. */
  advanceFrames(frames: number): void {
    for (let i = 0; i < frames; i++) this.stepFrame();
  }

  /** Maximum First-Law relative energy residual across dome ledger and all creature + osmotic joint ledgers. */
  maxRelativeEnergyResidual(): number {
    let maxRes = this.domeLedger.residual();
    for (const c of this.creatures) {
      c.ledger.assertValid();
      c.osmotic.assertValid();
      maxRes = Math.max(maxRes, c.ledger.residual(), c.osmotic.jointEnergyResidual());
    }
    return maxRes;
  }

  /** Deterministic SHA-256 digest of the entire headless world + all creature states. */
  worldStateHash(): string {
    const parts = [
      `frame=${this.frame}`,
      `dome=${this.domeLedger.total().toFixed(15)}`,
      ...this.creatures.map(c => c.stateHash()),
    ];
    return sha256Hex(new TextEncoder().encode(parts.join('|')));
  }
}
