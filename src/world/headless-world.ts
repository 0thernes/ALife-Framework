import { atan2Det, cosDet, expDet, sinDet } from '../core/math.ts';
import { DOMAIN, RandomStream } from '../core/philox.ts';
import { validateSeed, type SeedMode } from '../core/seeds.ts';
import { sha256Hex } from '../core/sha256.ts';
import { DEFAULT_POOLS, EnergyLedger, POOL } from '../biology/ledger.ts';
import { ClosedSpatialBiosphere } from '../ecology/biosphere-society.ts';
import { AutonomousCreatureBeing, type LocalSensorySlice } from '../entity/creature-being.ts';
import type { SoftTerrain } from '../softbody/hydrostat.ts';

export interface WorldPatchFeature {
  readonly id: string;
  readonly kind: 'nutritious' | 'toxic_berry' | 'sweet_decoy' | 'medicinal_herb';
  readonly x: number;
  readonly y: number;
  readonly flavorId: number;
  readonly decoySourceId: number;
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
 * biome with bumpy hills, narrow rock crevice, toxic marsh, cliff edge, day/night solar cycle,
 * turbulent odor plumes, nutritious/decoy/toxic/medicinal patches, thorns, and fission reproduction.
 */
export class HeadlessSimulatedWorld {
  readonly seed: number;
  readonly worldRng: RandomStream;
  readonly domeLedger: EnergyLedger;
  readonly domeBiosphere: ClosedSpatialBiosphere;
  readonly terrain: SoftTerrain;
  readonly patches: readonly WorldPatchFeature[];
  readonly creatures: AutonomousCreatureBeing[] = [];
  readonly events: WorldLifeEvent[] = [];
  readonly trajectory: HeadlessWorldTelemetryRow[] = [];

  frame = 0;
  timeSeconds = 0;
  readonly cliffX = 5.2;
  readonly marshCenter = { x: 2.9, y: 0.45 };
  private nextEntityId = 1;

  constructor(seed = 442, seedMode: SeedMode = 'practice') {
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
        if (x >= -0.2 && x <= 0.5) return 0.55;
        return null;
      },
      mediumAt: () => 'land',
    };

    this.patches = [
      { id: 'patch-berry-rich-1', kind: 'nutritious', x: 1.15, y: 0.0, flavorId: 0, decoySourceId: 0 },
      { id: 'patch-toxic-bitter', kind: 'toxic_berry', x: 1.95, y: 0.08, flavorId: 1, decoySourceId: -1 },
      { id: 'patch-sweet-decoy', kind: 'sweet_decoy', x: 2.65, y: -0.08, flavorId: -1, decoySourceId: 1 },
      { id: 'patch-herb-clinic', kind: 'medicinal_herb', x: 3.55, y: 0.10, flavorId: -1, decoySourceId: -1 },
      { id: 'patch-berry-rich-2', kind: 'nutritious', x: 4.35, y: 0.0, flavorId: 0, decoySourceId: 0 },
    ];

    const founder = new AutonomousCreatureBeing(0, this.seed, undefined, -0.85, 0.0);
    this.creatures.push(founder);
    this.logEvent(0, 'hatched', 'Founder creature hatched into headless 2D simulated environment world');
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
    // 40-second accelerated day-night cycle so headless runs experience full light/dark transitions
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
        plumeLeft += expDet(-0.18 * dL);
        plumeRight += expDet(-0.18 * dR);
        if (dist < nearestRichDist) {
          nearestRichDist = dist;
          const worldAngle = atan2Det(dy, dx);
          nearestRichBearing = atan2Det(sinDet(worldAngle - c.headingRad), cosDet(worldAngle - c.headingRad));
        }
        if (dist < 1.35) {
          nearbyNutritiousPatch = true;
          nearbyFlavorId = p.flavorId;
        }
      } else if (p.kind === 'toxic_berry' && dist < 1.15) {
        nearbyFlavorId = p.flavorId;
      } else if (p.kind === 'sweet_decoy' && dist < 1.15) {
        nearbyDecoySourceId = p.decoySourceId;
      } else if (p.kind === 'medicinal_herb' && dist < 1.25) {
        nearbyMedicinalHerb = true;
      }
    }

    const marshDx = pos.x - this.marshCenter.x;
    const marshDy = pos.y - this.marshCenter.y;
    const marshDangerIntensity = expDet(-0.8 * (marshDx * marshDx + marshDy * marshDy));
    const cliffHazardAhead = pos.x >= this.cliffX - 0.85;
    let creviceOverheadClearanceM: number | null = null;
    if (this.terrain.creviceCeilingAt) {
      for (const probeX of [pos.x - 0.52, pos.x, pos.x + 0.52]) {
        const cVal = this.terrain.creviceCeilingAt(probeX);
        if (cVal !== null && (creviceOverheadClearanceM === null || cVal < creviceOverheadClearanceM)) {
          creviceOverheadClearanceM = cVal;
        }
      }
    }

    // Deterministic environmental challenges at specific world landmarks/frames
    const thornContactImpulse = this.frame === 25 ? 0.35 : 0;
    const pathogenContactDose = this.frame === 40 ? 0.14 : 0;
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
      marshDangerIntensity,
      nearbyFlavorId,
      nearbyDecoySourceId,
      nearbyNutritiousPatch,
      nearbyMedicinalHerb,
      thornContactImpulse,
      pathogenContactDose,
    };
  }

  /** Advances the entire headless environment world and all living creatures by one 50 ms frame. */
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

      if (c.crevicesSqueezed > 0 && preCrevices === 0) {
        this.logEvent(c.entityId, 'squeezed_crevice', `Released catch-state stiffness to pass 0.55m rock crevice at x=${c.position().x.toFixed(2)}`);
      }
      if (c.cliffVetoes > 0 && preVetoes === 0) {
        this.logEvent(c.entityId, 'vetoed_cliff', `Hyperdirect STN pre-motor brake halted cliff approach at x=${c.position().x.toFixed(2)}`);
      }
      if (c.sleepBoutsCompleted > preSleep) {
        this.logEvent(c.entityId, 'nrem_sleep_replay', `Completed NREM/REM hippocampal sharp-wave ripple consolidation (#${c.sleepBoutsCompleted})`);
      }

      // World-creature feeding, conditioning & zoopharmacognosy interactions
      if (intent.wantIngestFlavor && obs.nearbyFlavorId === 1) {
        // Toxic bitter berry (Flavor 1): 1-trial visceral malaise conditioning!
        const beforeAcc = c.garcia.acceptance(1);
        c.garcia.ingestBout(1, 0.001, 0.95);
        // Advance visceral malaise delay trace across window so conditioned aversion consolidates
        for (let w = 0; w < 320; w++) c.garcia.step(1.0);
        const afterAcc = c.garcia.acceptance(1);
        if (beforeAcc > 0.5 && afterAcc <= 0.25) {
          this.logEvent(c.entityId, 'learned_garcia_aversion', `1-trial visceral conditioning suppressed toxic berry acceptance ${beforeAcc.toFixed(2)} -> ${afterAcc.toFixed(2)}`);
        }
      } else if (intent.wantIngestFlavor && obs.nearbyFlavorId === 0 && obs.nearbyNutritiousPatch) {
        // Nutritious berry (Flavor 0): conservative patch -> gut nutrient intake + hippocampal episode storage
        const moved = c.ledger.transfer(POOL.PATCH, POOL.GUT, 0.0025);
        if (moved > 0) {
          c.recordEpisodeAndReward(1, 2, moved);
        }
      }

      if (intent.wantIngestDecoySource && obs.nearbyDecoySourceId === 1) {
        // 0-kJ sweet decoy: post-absorptive enthalpy audit detects zero blood fuel yield and extinguishes preference!
        const beforePref = c.enthalpyAudit.preferenceProbability(1, 0);
        c.enthalpyAudit.executeFeedingBout(1, 1.0, 0.0, true);
        const afterPref = c.enthalpyAudit.preferenceProbability(1, 0);
        if (beforePref > 0.5 && afterPref < beforePref) {
          this.logEvent(c.entityId, 'audited_sweet_decoy', `Post-absorptive enthalpy audit reduced 0-kJ decoy preference ${beforePref.toFixed(2)} -> ${afterPref.toFixed(2)}`);
        }
      }

      if (intent.wantSelfMedicateHerb && obs.nearbyMedicinalHerb) {
        // Zoopharmacognosy: bitter medicinal herb accelerates pathogen clearance!
        for (let h = 0; h < 25; h++) c.immune.step(1.0);
        c.herbMedications += 1;
        this.logEvent(c.entityId, 'self_medicated_herb', `Ingested medicinal herb; remaining pathogen load=${c.immune.totalPathogenLoad().toFixed(4)}`);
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
