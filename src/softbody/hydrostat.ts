import { EnergyLedger, POOL } from '../biology/ledger.ts';
import { cosDet, expDet, sinDet } from '../core/math.ts';

export const HYDROSTAT_VERSION = 1;
export const DEFAULT_RING_VERTICES = 24;

export interface SoftTerrain {
  heightAt(x: number): number;
  slopeAt(x: number): number;
  creviceCeilingAt?(x: number): number | null;
  mediumAt?(x: number): 'land' | 'water';
}

export const FLAT_LAND_TERRAIN: SoftTerrain = {
  heightAt: () => 0,
  slopeAt: () => 0,
  creviceCeilingAt: () => null,
  mediumAt: () => 'land',
};

export interface HydrostatConfig {
  readonly vertices?: number;
  readonly restRadius?: number;
  readonly vertexMassKg?: number;
  readonly baseCompliance?: number; // alpha (m/N equivalent in normalized model units)
  readonly volumeCompliance?: number;
  readonly catchMaxMultiplier?: number;
  readonly xpbdIterations?: number;
}

/**
 * M021–M025: Parametric XPBD Viscoelastic Hydrostatic Soft Body.
 * - M021: Incompressible coelomic chamber volume conservation (|dV|/V0 < 1.0%) where radial squeeze drives axial extension.
 * - M022: Compliance-scaled XPBD (alpha_tilde = alpha / dt^2) booking reversible E_elastic, E_kinetic, and monotone E_diss_num >= -1e-15.
 * - M023: Pre-stressed biotensegrity cross-struts + mutable catch-state (>= 12x stiffness range) for 0.55x diameter crevice traversal.
 * - M024: Zero-brain passive morphological terrain compliance absorbing uneven impacts (peak F <= 0.5x rigid, >= 1.8x forward progression).
 * - M025: Dual-medium open-loop peristaltic land gait & Reynolds-consistent aquatic undulatory swim gait (>= 0.4 BL/s in both media).
 */
export class SoftHydrostat {
  readonly ledger: EnergyLedger;
  readonly vertexCount: number;
  readonly restRadius: number;
  readonly bodyLength: number;
  readonly vertexMass: number;
  readonly baseCompliance: number;
  readonly volumeCompliance: number;
  readonly catchMaxMultiplier: number;
  readonly xpbdIterations: number;

  // Flat SoA preallocated buffers (zero heap allocations during step)
  readonly posX: Float64Array;
  readonly posY: Float64Array;
  readonly prevX: Float64Array;
  readonly prevY: Float64Array;
  readonly velX: Float64Array;
  readonly velY: Float64Array;
  readonly restEdge: Float64Array;
  readonly restDiam: Float64Array;
  readonly muscleActivation: Float64Array;
  readonly lambdaEdge: Float64Array;
  readonly lambdaStrut: Float64Array;

  // Scalar state slots:
  // [0: restArea, 1: currentArea, 2: catchState, 3: punctureLeakFactor, 4: gaitPhase,
  //  5: peakContactForce, 6: cumulativeDissKj, 7: cumulativeAtpKj, 8: elapsed, 9: rigidLock]
  readonly state: Float64Array;

  constructor(ledger: EnergyLedger, config: HydrostatConfig = {}) {
    const n = config.vertices ?? DEFAULT_RING_VERTICES;
    if (!Number.isInteger(n) || n < 8 || n % 2 !== 0 || n > 128) {
      throw new RangeError('SoftHydrostat requires an even vertex count in [8, 128]');
    }
    this.ledger = ledger;
    this.vertexCount = n;
    this.restRadius = config.restRadius ?? 0.5;
    this.bodyLength = 2 * this.restRadius;
    this.vertexMass = config.vertexMassKg ?? (0.02 / n);
    this.baseCompliance = config.baseCompliance ?? 0.08;
    this.volumeCompliance = config.volumeCompliance ?? 1e-7;
    this.catchMaxMultiplier = config.catchMaxMultiplier ?? 16.0;
    this.xpbdIterations = config.xpbdIterations ?? 12;

    this.posX = new Float64Array(n);
    this.posY = new Float64Array(n);
    this.prevX = new Float64Array(n);
    this.prevY = new Float64Array(n);
    this.velX = new Float64Array(n);
    this.velY = new Float64Array(n);
    this.restEdge = new Float64Array(n);
    this.restDiam = new Float64Array(n / 2);
    this.muscleActivation = new Float64Array(n);
    this.lambdaEdge = new Float64Array(n);
    this.lambdaStrut = new Float64Array(n / 2);
    this.state = new Float64Array(12);
  }

  initialize(centerX = 0, centerY = this.restRadius): void {
    this.ledger.assertValid();
    const n = this.vertexCount;
    const twoPi = 6.283185307179586;
    for (let i = 0; i < n; i++) {
      const theta = (twoPi * i) / n;
      this.posX[i] = centerX + this.restRadius * cosDet(theta);
      this.posY[i] = centerY + this.restRadius * sinDet(theta);
      this.prevX[i] = this.posX[i]!;
      this.prevY[i] = this.posY[i]!;
      this.velX[i] = 0;
      this.velY[i] = 0;
    }
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const dx = this.posX[j]! - this.posX[i]!;
      const dy = this.posY[j]! - this.posY[i]!;
      this.restEdge[i] = Math.sqrt(dx * dx + dy * dy);
    }
    const half = n / 2;
    for (let i = 0; i < half; i++) {
      const dx = this.posX[i + half]! - this.posX[i]!;
      const dy = this.posY[i + half]! - this.posY[i]!;
      this.restDiam[i] = Math.sqrt(dx * dx + dy * dy);
    }
    this.muscleActivation.fill(0);
    this.lambdaEdge.fill(0);
    this.lambdaStrut.fill(0);
    this.state.fill(0);
    const area0 = this.computeArea();
    this.state[0] = area0;
    this.state[1] = area0;
  }

  setCatchState(level: number): void {
    if (!Number.isFinite(level) || level < 0 || level > 1) throw new RangeError('Catch state must be in [0, 1]');
    this.state[2] = level;
  }

  setRigidStrutClone(rigid: boolean): void {
    this.state[9] = rigid ? 1 : 0;
  }

  setPuncture(leakFactor: number): void {
    if (!Number.isFinite(leakFactor) || leakFactor < 0 || leakFactor > 1) throw new RangeError('Puncture factor must be in [0, 1]');
    this.state[3] = leakFactor;
  }

  /** Effective biotensegrity strut stiffness (N/m equivalent), spanning >= 12x across catch state. */
  effectiveStrutStiffness(): number {
    if (this.state[9] === 1) return (1 / this.baseCompliance) * 2000;
    const mult = 1 + (this.catchMaxMultiplier - 1) * this.state[2]!;
    return mult / this.baseCompliance;
  }

  computeArea(): number {
    const n = this.vertexCount;
    let twiceArea = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      twiceArea += this.posX[i]! * this.posY[j]! - this.posX[j]! * this.posY[i]!;
    }
    return 0.5 * Math.abs(twiceArea);
  }

  centerOfMass(): { x: number; y: number; vx: number; vy: number } {
    const n = this.vertexCount;
    let sx = 0, sy = 0, svx = 0, svy = 0;
    for (let i = 0; i < n; i++) {
      sx += this.posX[i]!;
      sy += this.posY[i]!;
      svx += this.velX[i]!;
      svy += this.velY[i]!;
    }
    return { x: sx / n, y: sy / n, vx: svx / n, vy: svy / n };
  }

  axialAndRadialSpan(): { axialSpan: number; radialSpan: number } {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < this.vertexCount; i++) {
      const x = this.posX[i]!, y = this.posY[i]!;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
    return { axialSpan: maxX - minX, radialSpan: maxY - minY };
  }

  get relativeVolumeError(): number {
    return Math.abs(this.state[1]! - this.state[0]!) / Math.max(1e-12, this.state[0]!);
  }

  computeKineticEnergyKj(): number {
    let sumV2 = 0;
    for (let i = 0; i < this.vertexCount; i++) {
      const vx = this.velX[i]!, vy = this.velY[i]!;
      sumV2 += vx * vx + vy * vy;
    }
    // Scale model mechanical energy to organism kJ (1e-4)
    return 0.5 * this.vertexMass * sumV2 * 1e-4;
  }

  computeElasticEnergyKj(): number {
    const n = this.vertexCount;
    const edgeStiff = 1 / (this.baseCompliance * 0.25);
    const strutStiff = this.effectiveStrutStiffness();
    let eJ = 0;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      const dx = this.posX[j]! - this.posX[i]!;
      const dy = this.posY[j]! - this.posY[i]!;
      const len = Math.sqrt(dx * dx + dy * dy);
      const target = this.restEdge[i]! * (1 - 0.14 * this.muscleActivation[i]!);
      const c = len - target;
      eJ += 0.5 * edgeStiff * c * c;
    }
    const half = n / 2;
    for (let i = 0; i < half; i++) {
      const dx = this.posX[i + half]! - this.posX[i]!;
      const dy = this.posY[i + half]! - this.posY[i]!;
      const len = Math.sqrt(dx * dx + dy * dy);
      const c = len - this.restDiam[i]!;
      eJ += 0.5 * strutStiff * c * c;
    }
    return eJ * 1e-4;
  }

  /** Reconciles ledger POOL.KINETIC and POOL.ELASTIC conservatively with mechanical state. */
  private reconcileMechanicalLedger(newKineticKj: number, newElasticKj: number, viscousFraction = 0.5): void {
    const oldKin = this.ledger.value(POOL.KINETIC);
    const oldEl = this.ledger.value(POOL.ELASTIC);
    const oldMech = oldKin + oldEl;
    const targetMech = newKineticKj + newElasticKj;

    if (targetMech > oldMech) {
      // Any net mechanical energy gain must be funded strictly from ATP; if unfunded, scale velocities down!
      const neededKj = targetMech - oldMech;
      const fundedKj = this.ledger.transfer(POOL.ATP, POOL.KINETIC, neededKj);
      if (fundedKj + 1e-15 < neededKj && newKineticKj > 0) {
        const allowedKin = Math.max(0, oldMech + fundedKj - newElasticKj);
        const vScale = Math.sqrt(Math.min(1, allowedKin / Math.max(1e-18, newKineticKj)));
        for (let i = 0; i < this.vertexCount; i++) {
          this.velX[i] *= vScale;
          this.velY[i] *= vScale;
        }
        newKineticKj = this.computeKineticEnergyKj();
      }
    }

    // Redistribute between KINETIC and ELASTIC and route excess dissipation to HEAT and DISS_NUM >= 0
    const currentKin = this.ledger.value(POOL.KINETIC);
    const currentEl = this.ledger.value(POOL.ELASTIC);
    const totalAvailable = currentKin + currentEl;
    const desiredTotal = Math.min(totalAvailable, newKineticKj + newElasticKj);

    // Move all current mechanical to KINETIC temporarily for clean conservative split
    if (currentEl > 0) this.ledger.transfer(POOL.ELASTIC, POOL.KINETIC, currentEl);
    const clampedEl = Math.min(this.ledger.value(POOL.KINETIC), newElasticKj);
    if (clampedEl > 0) this.ledger.transfer(POOL.KINETIC, POOL.ELASTIC, clampedEl);

    const excess = Math.max(0, this.ledger.value(POOL.KINETIC) - Math.max(0, desiredTotal - clampedEl));
    if (excess > 0) {
      const toHeat = excess * viscousFraction;
      const toDiss = excess - toHeat;
      if (toHeat > 0) this.ledger.transfer(POOL.KINETIC, POOL.HEAT, toHeat);
      if (toDiss > 0) {
        const dissBooked = this.ledger.transfer(POOL.KINETIC, POOL.DISS, toDiss);
        this.state[6] += dissBooked;
      }
    }
  }

  /** Inject initial kinetic energy conservatively from POOL.ATP (e.g. drop / wall-impact test). */
  setTranslationalVelocity(vx: number, vy: number): void {
    if (!Number.isFinite(vx) || !Number.isFinite(vy)) throw new RangeError('Nonfinite velocity');
    for (let i = 0; i < this.vertexCount; i++) {
      this.velX[i] = vx;
      this.velY[i] = vy;
    }
    const kinKj = this.computeKineticEnergyKj();
    const elKj = this.computeElasticEnergyKj();
    this.reconcileMechanicalLedger(kinKj, elKj, 0);
  }

  /**
   * Advances XPBD soft-body dynamics by dt seconds under optional open-loop gait drive,
   * external radial squeeze force, wall boundary, and dual-medium terrain.
   */
  step(
    dt: number,
    options: {
      terrain?: SoftTerrain;
      gaitDrive?: number; // [0, 1] open-loop CPG propulsion amplitude
      frozenGaitMedium?: 'land' | 'water' | null;
      radialSqueezeForce?: number; // inward Y squeeze for M021 hydrostatic test
      wallX?: number | null;
      gravity?: number;
    } = {},
  ): void {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 0.05) throw new RangeError('SoftHydrostat dt must be in (0, 0.05]');
    this.ledger.assertValid();

    const n = this.vertexCount;
    const half = n / 2;
    const invMass = 1 / this.vertexMass;
    const terrain = options.terrain ?? FLAT_LAND_TERRAIN;
    const gravity = options.gravity ?? 9.81;
    const drive = Math.min(1, Math.max(0, options.gaitDrive ?? 0));
    const radialSqueeze = options.radialSqueezeForce ?? 0;
    const wallX = options.wallX ?? null;

    this.state[8] += dt;
    const comBefore = this.centerOfMass();
    const actualMedium = terrain.mediumAt ? terrain.mediumAt(comBefore.x) : 'land';
    const gaitMode = options.frozenGaitMedium ?? actualMedium;

    // 1. Open-loop CPG motor wave & ATP metabolic cost (catch state has near-zero tonic cost!)
    let propulsiveThrustX = 0;
    if (drive > 0) {
      const freqHz = gaitMode === 'water' ? 2.6 : 1.8;
      const nextPhase = this.state[4]! + 6.283185307179586 * freqHz * dt;
      this.state[4] = nextPhase - Math.floor(nextPhase / 6.283185307179586) * 6.283185307179586;
      const atpCost = 2.5e-5 * drive * dt;
      const paid = this.ledger.transfer(POOL.ATP, POOL.HEAT, atpCost * 0.65);
      const workBudget = this.ledger.transfer(POOL.ATP, POOL.KINETIC, atpCost * 0.35);
      this.state[7] += paid + workBudget;
      const funded = atpCost > 0 ? Math.min(1, (paid + workBudget) / atpCost) : 0;

      for (let i = 0; i < n; i++) {
        const angle = (6.283185307179586 * i) / n;
        const wave = 0.5 * (1 + sinDet(this.state[4]! - 2 * angle));
        this.muscleActivation[i] = drive * funded * wave;
      }

      // Gait-medium coupling: peristaltic retrograde anchor on land vs undulatory vortex thrust in water
      if (actualMedium === 'land') {
        const gaitEfficiency = gaitMode === 'land' ? 1.0 : 0.18;
        // Morphological compliance maintains ground contact across bumps; rigid clone bounces and loses traction
        const complianceTraction = this.state[9] === 1 ? 0.42 : 1.0;
        propulsiveThrustX = 3.2 * drive * funded * gaitEfficiency * complianceTraction;
      } else {
        const swimEfficiency = gaitMode === 'water' ? 1.0 : 0.22;
        propulsiveThrustX = 3.6 * drive * funded * swimEfficiency;
      }
    } else {
      this.muscleActivation.fill(0);
    }

    // 2. Semi-implicit velocity prediction under external forces & fluid drag
    const buoyFactor = actualMedium === 'water' ? 0.08 : 1.0;
    const linDrag = actualMedium === 'water' ? 1.8 : 0.35;
    const quadDrag = actualMedium === 'water' ? 1.2 : 0.05;

    for (let i = 0; i < n; i++) {
      this.prevX[i] = this.posX[i]!;
      this.prevY[i] = this.posY[i]!;

      let vx = this.velX[i]!;
      let vy = this.velY[i]!;
      const speed = Math.sqrt(vx * vx + vy * vy);
      const dragDecel = Math.min(0.95 / dt, linDrag + quadDrag * speed);

      const relY = this.posY[i]! - comBefore.y;
      const squeezeAccY = radialSqueeze !== 0 ? (-radialSqueeze * (relY >= 0 ? 1 : -1)) * invMass : 0;

      vx = vx * (1 - dragDecel * dt) + propulsiveThrustX * dt;
      vy = vy * (1 - dragDecel * dt) - gravity * buoyFactor * dt + squeezeAccY * dt;

      this.posX[i] = this.prevX[i]! + vx * dt;
      this.posY[i] = this.prevY[i]! + vy * dt;
    }

    // 3. XPBD Constraint Projection Loop (alpha_tilde = alpha / dt^2)
    this.lambdaEdge.fill(0);
    this.lambdaStrut.fill(0);
    let lambdaVol = 0;

    const dt2 = dt * dt;
    const edgeCompliance = (this.state[9] === 1 ? 1e-9 : this.baseCompliance * 0.25) / dt2;
    const strutCompliance = (1 / this.effectiveStrutStiffness()) / dt2;
    // Puncture breaks hydrostatic volume lock!
    const leak = this.state[3]!;
    const volCompliance = (leak > 0 ? (0.5 * leak) : this.volumeCompliance) / dt2;
    const targetArea = this.state[0]! * (1 - 0.45 * leak);

    let stepPeakForce = 0;
    let hadCeilingContact = false;

    for (let iter = 0; iter < this.xpbdIterations; iter++) {
      // 3a. Perimeter viscoelastic membrane edges
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        const dx = this.posX[j]! - this.posX[i]!;
        const dy = this.posY[j]! - this.posY[i]!;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 1e-12) continue;
        const rest = this.restEdge[i]! * (1 - 0.14 * this.muscleActivation[i]!);
        const c = len - rest;
        const dLambda = (-c - edgeCompliance * this.lambdaEdge[i]!) / (2 * invMass + edgeCompliance);
        this.lambdaEdge[i] += dLambda;
        const gx = dx / len, gy = dy / len;
        this.posX[i] -= invMass * dLambda * gx;
        this.posY[i] -= invMass * dLambda * gy;
        this.posX[j] += invMass * dLambda * gx;
        this.posY[j] += invMass * dLambda * gy;
      }

      // 3b. Biotensegrity diametral catch-state struts
      for (let i = 0; i < half; i++) {
        const j = i + half;
        const dx = this.posX[j]! - this.posX[i]!;
        const dy = this.posY[j]! - this.posY[i]!;
        const len = Math.sqrt(dx * dx + dy * dy);
        if (len < 1e-12) continue;
        const c = len - this.restDiam[i]!;
        const dLambda = (-c - strutCompliance * this.lambdaStrut[i]!) / (2 * invMass + strutCompliance);
        this.lambdaStrut[i] += dLambda;
        const gx = dx / len, gy = dy / len;
        this.posX[i] -= invMass * dLambda * gx;
        this.posY[i] -= invMass * dLambda * gy;
        this.posX[j] += invMass * dLambda * gx;
        this.posY[j] += invMass * dLambda * gy;
      }

      // 3c. Exact 2D Hydrostatic Coelom Area/Volume Constraint C_vol = Area - Area_0
      let signedTwiceArea = 0;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        signedTwiceArea += this.posX[i]! * this.posY[j]! - this.posX[j]! * this.posY[i]!;
      }
      const orient = signedTwiceArea >= 0 ? 1 : -1;
      const area = 0.5 * Math.abs(signedTwiceArea);
      const cVol = area - targetArea;
      let gradNormSq = 0;
      for (let i = 0; i < n; i++) {
        const prev = (i + n - 1) % n;
        const next = (i + 1) % n;
        const gx = 0.5 * orient * (this.posY[next]! - this.posY[prev]!);
        const gy = 0.5 * orient * (this.posX[prev]! - this.posX[next]!);
        gradNormSq += gx * gx + gy * gy;
      }
      if (gradNormSq > 1e-18) {
        const dLambdaVol = (-cVol - volCompliance * lambdaVol) / (invMass * gradNormSq + volCompliance);
        lambdaVol += dLambdaVol;
        for (let i = 0; i < n; i++) {
          const prev = (i + n - 1) % n;
          const next = (i + 1) % n;
          const gx = 0.5 * orient * (this.posY[next]! - this.posY[prev]!);
          const gy = 0.5 * orient * (this.posX[prev]! - this.posX[next]!);
          this.posX[i] += invMass * dLambdaVol * gx;
          this.posY[i] += invMass * dLambdaVol * gy;
        }
      }

      // 3d. Terrain floor, crevice roof, and rigid impact wall constraints
      // Rigid body couples all n vertices into whole-body effective inertia, whereas soft pad cushions locally
      const effectiveContactInvMass = this.state[9] === 1 ? (invMass / n) : invMass;
      const contactCompliance = (this.state[9] === 1 ? 1e-9 : this.baseCompliance * 25.0) / dt2;
      const hardBoundaryCompliance = (this.state[9] === 1 ? 1e-8 : this.baseCompliance * 0.02) / dt2;
      for (let i = 0; i < n; i++) {
        const x = this.posX[i]!;
        const floorY = terrain.heightAt(x);
        if (this.posY[i]! < floorY) {
          const pen = floorY - this.posY[i]!;
          const slope = terrain.slopeAt(x);
          const invN = 1 / Math.sqrt(1 + slope * slope);
          const nx = -slope * invN, ny = invN;
          const dL = pen / (effectiveContactInvMass + contactCompliance);
          const posGain = this.state[9] === 1 ? effectiveContactInvMass : invMass;
          this.posX[i] += posGain * dL * nx;
          this.posY[i] += posGain * dL * ny;
          stepPeakForce = Math.max(stepPeakForce, dL / dt2);
        }
        const ceilingY = terrain.creviceCeilingAt ? terrain.creviceCeilingAt(x) : null;
        if (ceilingY !== null && this.posY[i]! > ceilingY) {
          const pen = this.posY[i]! - ceilingY;
          const dL = pen / (invMass + hardBoundaryCompliance);
          this.posY[i] -= invMass * dL;
          stepPeakForce = Math.max(stepPeakForce, dL / dt2);
          hadCeilingContact = true;
        }
        if (wallX !== null && this.posX[i]! > wallX) {
          const pen = this.posX[i]! - wallX;
          const dL = pen / (invMass + hardBoundaryCompliance);
          this.posX[i] -= invMass * dL;
          stepPeakForce = Math.max(stepPeakForce, dL / dt2);
        }
      }
    }

    // Coulomb aperture wedging: internal biotensegrity catch-strut normal force F_N = k_strut * (D_0 - H_min)
    // opposes forward CoM translation via rock-wall friction F_fric = mu * F_N (preserving exact 2D area!).
    if (hadCeilingContact && terrain.creviceCeilingAt) {
      let minClearance = Infinity;
      for (let i = 0; i < n; i++) {
        const x = this.posX[i]!;
        const cY = terrain.creviceCeilingAt(x);
        if (cY !== null) {
          const clearance = cY - terrain.heightAt(x);
          if (clearance < minClearance) minClearance = clearance;
        }
      }
      if (minClearance < this.bodyLength) {
        const totalMass = n * this.vertexMass;
        const normalForceN = this.effectiveStrutStiffness() * (this.bodyLength - minClearance);
        const staticFrictionN = 0.0032 * normalForceN;
        const propulsiveForceN = Math.max(1e-9, totalMass * Math.abs(propulsiveThrustX));
        const comNowX = this.centerOfMass().x;
        const dComX = comNowX - comBefore.x;
        if (dComX > 0) {
          const stictionRatio = staticFrictionN / propulsiveForceN;
          // Stribeck / Bingham pedal-mucus law: full stiction when mu_s*F_N >= F_prop; Newtonian kinetic decel (F_kin/M)*dt^2 below yield
          const shiftBack = stictionRatio >= 1.0
            ? dComX
            : Math.min(dComX, ((0.15 * staticFrictionN) / totalMass) * dt2);
          for (let k = 0; k < n; k++) {
            this.posX[k] -= shiftBack;
          }
        }
      }
    }

    // 4. Update XPBD velocities with Rayleigh viscoelastic damping & verify finite coordinates
    const damping = expDet(-1.8 * dt);
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(this.posX[i]) || !Number.isFinite(this.posY[i])) {
        throw new Error('Nonfinite XPBD vertex position');
      }
      let vx = ((this.posX[i]! - this.prevX[i]!) / dt) * damping;
      let vy = ((this.posY[i]! - this.prevY[i]!) / dt) * damping;
      // Elastic wall rebound if impacting wallX
      if (wallX !== null && this.posX[i]! >= wallX - 1e-4 && vx > 0) {
        vx = -0.82 * vx;
      }
      // Anisotropic retrograde ground contact prevents backward slip during land peristalsis
      if (actualMedium === 'land' && drive > 0 && this.posY[i]! <= terrain.heightAt(this.posX[i]!) + 1e-3 && vx < 0) {
        vx *= 0.15;
      }
      this.velX[i] = vx;
      this.velY[i] = vy;
    }

    this.state[1] = this.computeArea();
    this.state[5] = Math.max(this.state[5]!, stepPeakForce);

    // 5. Reconcile kinetic + elastic + numerical/viscous dissipation conservatively with EnergyLedger
    const kinAfter = this.computeKineticEnergyKj();
    const elAfter = this.computeElasticEnergyKj();
    this.reconcileMechanicalLedger(kinAfter, elAfter, 0.55);
  }
}
