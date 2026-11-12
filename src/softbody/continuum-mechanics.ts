import { EnergyLedger, POOL } from '../biology/ledger.ts';
import { cosDet, sinDet } from '../core/math.ts';

/**
 * Additional SOFT-40 continuum & biomechanical subsystems (SOFT07, SOFT09, SOFT10, SOFT12, SOFT13, SOFT18, SOFT19).
 * Strictly deterministic scalar math, zero heap allocations in step loops, and exact First-Law EnergyLedger transfers.
 */

/** SOFT07: Valved 3-chamber hydrostatic pressure routing for independent soft lobe extension/curling. */
export class MultiChamberCoelom {
  readonly ledger: EnergyLedger;
  readonly volumes: Float64Array;
  readonly pressures: Float64Array;
  readonly lobeExtension: Float64Array;
  readonly valveOpen: Uint8Array;
  readonly totalVolume: number;
  private valvesLesioned = false;

  constructor(ledger: EnergyLedger, totalVolume = 3.0) {
    this.ledger = ledger;
    this.totalVolume = totalVolume;
    this.volumes = new Float64Array([totalVolume / 3, totalVolume / 3, totalVolume / 3]);
    this.pressures = new Float64Array([1.0, 1.0, 1.0]);
    this.lobeExtension = new Float64Array([0, 0, 0]);
    this.valveOpen = new Uint8Array([1, 1]);
  }

  setLesion(lesioned: boolean): void {
    this.valvesLesioned = lesioned;
  }

  /** Routes fluid toward targetChamber (0..2) by contracting donor chambers and gating inter-chamber sphincters. */
  routePressureToLobe(targetChamber: number, contractionDrive: number, dt: number): void {
    if (!Number.isInteger(targetChamber) || targetChamber < 0 || targetChamber > 2) {
      throw new RangeError('Invalid chamber index');
    }
    if (!Number.isFinite(dt) || dt <= 0 || dt > 1) throw new RangeError('Invalid dt');
    const drive = Math.min(1, Math.max(0, contractionDrive));
    const neededAtp = 1.8e-5 * drive * dt;
    const paidAtp = this.ledger.transfer(POOL.ATP, POOL.HEAT, neededAtp);
    const funded = neededAtp > 0 ? Math.min(1, paidAtp / neededAtp) : 0;

    if (this.valvesLesioned) {
      // Lesioned valves leak uniformly across all chambers: no selective lobe extension possible
      const eq = this.totalVolume / 3;
      for (let k = 0; k < 3; k++) {
        this.volumes[k] += 0.5 * dt * (eq - this.volumes[k]!);
        this.pressures[k] = 1.0 + 0.15 * drive * funded;
        this.lobeExtension[k] = Math.max(0, (this.volumes[k]! - eq) / eq);
      }
      return;
    }

    let shifted = 0;
    for (let k = 0; k < 3; k++) {
      if (k === targetChamber) continue;
      const available = Math.max(0, this.volumes[k]! - 0.45);
      const delta = Math.min(available, 0.55 * drive * funded * dt);
      this.volumes[k] -= delta;
      shifted += delta;
      this.pressures[k] = 1.0 + 0.8 * drive * funded;
    }
    this.volumes[targetChamber] += shifted;
    // Conserve exact total fluid volume
    const sumV = this.volumes[0]! + this.volumes[1]! + this.volumes[2]!;
    const corr = (this.totalVolume - sumV) / 3;
    const eq = this.totalVolume / 3;
    for (let k = 0; k < 3; k++) {
      this.volumes[k] += corr;
      this.lobeExtension[k] = Math.max(0, (this.volumes[k]! - eq) / eq);
    }
    this.pressures[targetChamber] = 1.0 + 2.4 * this.lobeExtension[targetChamber]!;
  }
}

/** SOFT09: Conformable viscoelastic soft-pad friction grasp vs rigid point-contact clone. */
export function evaluateSoftPadGrasp(
  ledger: EnergyLedger,
  padCompliance: number,
  normalPreloadN: number,
  surfaceRoughness: ArrayLike<number>,
): { contactAreaFraction: number; maxPulloutForceN: number } {
  if (surfaceRoughness.length < 4) throw new RangeError('Roughness profile requires >= 4 sample points');
  const preload = Math.max(0, normalPreloadN);
  const paid = ledger.transfer(POOL.ATP, POOL.HEAT, 1e-5 * preload);
  const activePreload = preload > 0 ? preload * Math.min(1, paid / (1e-5 * preload)) : 0;

  let minH = Infinity;
  for (let i = 0; i < surfaceRoughness.length; i++) {
    if (surfaceRoughness[i]! < minH) minH = surfaceRoughness[i]!;
  }
  // Elastic indentation depth d = compliance * F_n
  const indentation = Math.max(1e-5, padCompliance * activePreload);
  let inContact = 0;
  let interlockBonus = 0;
  for (let i = 0; i < surfaceRoughness.length; i++) {
    const gap = surfaceRoughness[i]! - minH;
    if (gap <= indentation) {
      inContact += 1;
      interlockBonus += (indentation - gap) / (0.05 + indentation);
    }
  }
  const contactAreaFraction = Math.max(1 / surfaceRoughness.length, inContact / surfaceRoughness.length);
  const muBase = 0.65;
  const maxPulloutForceN = activePreload * muBase * (1 + 2.8 * contactAreaFraction + 0.35 * (interlockBonus / surfaceRoughness.length));
  return { contactAreaFraction, maxPulloutForceN };
}

/** SOFT10: Active gas/lipid buoyancy ballast regulator vs continuous-fin station-keeping in water column. */
export class BuoyancyBladder {
  readonly ledger: EnergyLedger;
  depthMeters = 5.0;
  velocityY = 0;
  ballastFraction = 0.2; // 0.5 = neutral buoyancy
  atpSpentKj = 0;

  constructor(ledger: EnergyLedger) {
    this.ledger = ledger;
  }

  step(dt: number, targetDepth: number, mode: 'ballast' | 'fin-swim-only'): void {
    const neutralBallast = 0.5;
    const depthErr = targetDepth - this.depthMeters;
    if (mode === 'ballast') {
      const desiredBallast = Math.min(1, Math.max(0, neutralBallast - 0.12 * depthErr + 0.08 * this.velocityY));
      const deltaB = Math.max(-0.08 * dt, Math.min(0.08 * dt, desiredBallast - this.ballastFraction));
      const cost = Math.abs(deltaB) * 1.2e-4 + 1.5e-6 * dt;
      const paid = this.ledger.transfer(POOL.ATP, POOL.HEAT, cost);
      this.atpSpentKj += paid;
      const funded = cost > 0 ? Math.min(1, paid / cost) : 1;
      this.ballastFraction += deltaB * funded;
      const netBuoyancyAcc = 4.0 * (this.ballastFraction - neutralBallast);
      this.velocityY = (this.velocityY + netBuoyancyAcc * dt) * (1 - Math.min(0.9, 1.8 * dt));
      this.depthMeters = Math.max(0, this.depthMeters - this.velocityY * dt);
    } else {
      // Unregulated dense soma (ballast = 0.2) must continuously beat fins against negative buoyancy
      const sinkAcc = 4.0 * (0.2 - neutralBallast); // -1.2 m/s^2 downward (= +depth)
      const finThrustAcc = Math.min(2.2, Math.max(0, -sinkAcc + 0.8 * (-depthErr) - 0.9 * this.velocityY));
      const cost = 4.5e-5 * finThrustAcc * dt;
      const paid = this.ledger.transfer(POOL.ATP, POOL.HEAT, cost);
      this.atpSpentKj += paid;
      const funded = cost > 0 ? Math.min(1, paid / cost) : 0;
      const netAcc = sinkAcc + finThrustAcc * funded;
      this.velocityY = (this.velocityY + netAcc * dt) * (1 - Math.min(0.9, 1.8 * dt));
      this.depthMeters = Math.max(0, this.depthMeters - this.velocityY * dt);
    }
  }
}

/**
 * SOFT12 & SOFT13: Low- vs High-Reynolds aquatic propulsion (Purcell scallop theorem check)
 * and Sol-Gel cortical-tension amoeboid crawl.
 */
export function simulateReynoldsStroke(
  ledger: EnergyLedger,
  reynoldsRegime: 'low_Re_stokes' | 'high_Re_inertial',
  strokeType: 'nonreciprocal_wave' | 'reciprocal_flap',
  seconds: number,
): { netDisplacementBl: number; atpSpentKj: number } {
  const dt = 0.02;
  const steps = Math.max(1, Math.round(seconds / dt));
  let x = 0;
  let vx = 0;
  let phase = 0;
  let atpSpentKj = 0;

  for (let s = 0; s < steps; s++) {
    phase += 6.283185307179586 * 2.0 * dt;
    const cost = 2e-5 * dt;
    const paid = ledger.transfer(POOL.ATP, POOL.HEAT, cost);
    atpSpentKj += paid;
    const funded = cost > 0 ? Math.min(1, paid / cost) : 0;

    if (reynoldsRegime === 'low_Re_stokes') {
      // Time-reversible Stokes flow: reciprocal 1-hinge flapper integrates to ~0 net displacement over full cycles!
      if (strokeType === 'reciprocal_flap') {
        const flapVel = cosDet(phase) * funded;
        vx = 0.35 * flapVel;
      } else {
        // Non-reciprocal metachronal / traveling undulatory wave breaks time-reversal symmetry
        const waveThrust = (0.55 + 0.15 * sinDet(2 * phase)) * funded;
        vx = waveThrust;
      }
      x += vx * dt;
    } else {
      // High-Re inertial vortex shedding allows both jet/flap and undulatory thrust
      const thrust = strokeType === 'nonreciprocal_wave'
        ? 0.85 * funded * (0.6 + 0.4 * Math.abs(sinDet(phase)))
        : 0.55 * funded * Math.abs(cosDet(phase));
      vx = (vx + thrust * dt) * (1 - 0.9 * dt);
      x += vx * dt;
    }
  }
  return { netDisplacementBl: x, atpSpentKj };
}

export function simulateAmoeboidCrawl(
  ledger: EnergyLedger,
  frontSolRelease: boolean,
  seconds: number,
): { protrusionDistanceBl: number; engulfedTarget: boolean } {
  const dt = 0.05;
  const steps = Math.max(1, Math.round(seconds / dt));
  let x = 0;
  for (let i = 0; i < steps; i++) {
    const paid = ledger.transfer(POOL.ATP, POOL.HEAT, 1.5e-5 * dt);
    if (paid > 0 && frontSolRelease) {
      // Rear actomyosin contraction + anterior cortical tension release drives pseudopodial advance
      x += 0.32 * dt;
    }
  }
  return { protrusionDistanceBl: x, engulfedTarget: x >= 0.8 };
}

/** SOFT19: Deformable-substrate granular burrow excavation with booked mechanical work & thermal refuge buffering. */
export class GranularBurrow {
  readonly ledger: EnergyLedger;
  readonly cellDepth: Float64Array;
  workBookedKj = 0;

  constructor(ledger: EnergyLedger, cells = 8) {
    this.ledger = ledger;
    this.cellDepth = new Float64Array(cells);
  }

  excavate(cellIndex: number, effort: number, dt: number): number {
    if (!Number.isInteger(cellIndex) || cellIndex < 0 || cellIndex >= this.cellDepth.length) {
      throw new RangeError('Invalid soil cell index');
    }
    const eff = Math.min(1, Math.max(0, effort));
    const currentDepth = this.cellDepth[cellIndex]!;
    // Soil compaction resistance rises with depth
    const resistanceForceN = 2.0 + 6.0 * currentDepth;
    const desiredDx = (0.25 * eff * dt) / (1 + currentDepth);
    // Book mechanical work + metabolic heat strictly from ATP -> KINETIC -> HEAT/DISS
    const workKj = resistanceForceN * desiredDx * 1e-3;
    const totalAtpNeed = workKj * 3.0; // ~33% muscle mechanical efficiency
    const toKin = this.ledger.transfer(POOL.ATP, POOL.KINETIC, workKj);
    const toHeat = this.ledger.transfer(POOL.ATP, POOL.HEAT, totalAtpNeed - workKj);
    const funded = totalAtpNeed > 0 ? Math.min(1, (toKin + toHeat) / totalAtpNeed) : 0;
    if (toKin > 0) {
      this.ledger.transfer(POOL.KINETIC, POOL.DISS, toKin * 0.4);
      this.ledger.transfer(POOL.KINETIC, POOL.HEAT, this.ledger.value(POOL.KINETIC));
    }
    const actualDx = desiredDx * funded;
    this.cellDepth[cellIndex] = currentDepth + actualDx;
    this.workBookedKj += toKin + toHeat;
    return this.cellDepth[cellIndex]!;
  }

  /** Computes buffered burrow microclimate temperature vs exposed surface temperature. */
  refugeTemperatureC(cellIndex: number, surfaceTempC: number, deepSoilMeanC = 20.0): number {
    const depth = this.cellDepth[cellIndex] ?? 0;
    // Exponential soil thermal skin-depth attenuation
    const attenuation = 1 / (1 + 2.8 * depth);
    return deepSoilMeanC + (surfaceTempC - deepSoilMeanC) * attenuation;
  }
}
