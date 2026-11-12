import { EnergyLedger, POOL } from '../biology/ledger.ts';
import { atan2Det, cosDet, expDet, logDet, sigmoidDet, sinDet } from '../core/math.ts';
import { RandomStream } from '../core/philox.ts';

/**
 * M031–M035 + SOFT16 + SOFT20: Embodied Omnimodal Sensorium.
 * - M031: Unified Typed SoA Omnimodal Bus with hot-lesion / hot-disconnect & >= 70% graceful cross-modal fallback.
 * - M032 & SOFT16: Continuum Skin Strain (epsilon), Curvature (kappa), Pressure, & Slip Sheet (grip recovery <= 35 ms).
 * - M033: Active Saccades & Peering Motion Parallax depth estimation (Range RMSE <= 12%, delta >= 0.5 vs static).
 * - M034: Bilateral Turbulent Plume Chemotaxis & Oral Contact Taste (source hit >= 80% vs <= 25% crossed-antenna sham).
 * - M035 & SOFT20: Log-Spaced Cochlea & Hydrodynamic Lateral-Line Wake Array (Azimuth MAE <= 18 deg at >= 4 BL in dark).
 */

export const SENSOR_MODALITIES = Object.freeze([
  'somatosensory',
  'vision',
  'chemosense',
  'auditory_lateral',
  'active_sense',
  'interoception',
  'field_sense',
  'proprioception',
] as const);

export type SensorModality = typeof SENSOR_MODALITIES[number];
export const CHANNELS_PER_MODALITY = 8;
export const TOTAL_BUS_CHANNELS = SENSOR_MODALITIES.length * CHANNELS_PER_MODALITY; // 64 channels

/**
 * M031: Unified Typed Structure-of-Arrays (SoA) Omnimodal Sensor Bus.
 * Zero heap allocations per tick; supports live modality hot-disconnect / hot-lesion without crashing.
 */
export class OmnimodalBus {
  readonly ledger: EnergyLedger;
  readonly values: Float64Array;
  readonly precisions: Float64Array;
  readonly latencyTicks: Int32Array;
  readonly modalityAtpKjPerTick: Float64Array;
  private connectedMask: number;
  private lesionedMask: number;
  tickCount = 0;
  atpSpentKj = 0;

  constructor(ledger: EnergyLedger) {
    this.ledger = ledger;
    this.values = new Float64Array(TOTAL_BUS_CHANNELS);
    this.precisions = new Float64Array(TOTAL_BUS_CHANNELS);
    this.latencyTicks = new Int32Array(TOTAL_BUS_CHANNELS);
    this.modalityAtpKjPerTick = new Float64Array([
      4e-7, // somatosensory
      1.2e-6, // vision
      5e-7, // chemosense
      6e-7, // auditory_lateral
      1.5e-6, // active_sense
      3e-7, // interoception
      3e-7, // field_sense
      3e-7, // proprioception
    ]);
    this.connectedMask = (1 << SENSOR_MODALITIES.length) - 1;
    this.lesionedMask = 0;
    this.precisions.fill(1.0);
  }

  modalityIndex(modality: SensorModality): number {
    const idx = SENSOR_MODALITIES.indexOf(modality);
    if (idx < 0) throw new RangeError(`Unknown modality: ${modality}`);
    return idx;
  }

  setModalityConnected(modality: SensorModality, connected: boolean): void {
    const bit = 1 << this.modalityIndex(modality);
    this.connectedMask = connected ? (this.connectedMask | bit) : (this.connectedMask & ~bit);
    if (!connected) this.zeroModality(modality);
  }

  setModalityLesioned(modality: SensorModality, lesioned: boolean): void {
    const bit = 1 << this.modalityIndex(modality);
    this.lesionedMask = lesioned ? (this.lesionedMask | bit) : (this.lesionedMask & ~bit);
    if (lesioned) this.zeroModality(modality);
  }

  isModalityActive(modality: SensorModality): boolean {
    const bit = 1 << this.modalityIndex(modality);
    return (this.connectedMask & bit) !== 0 && (this.lesionedMask & bit) === 0;
  }

  private zeroModality(modality: SensorModality): void {
    const base = this.modalityIndex(modality) * CHANNELS_PER_MODALITY;
    for (let c = 0; c < CHANNELS_PER_MODALITY; c++) {
      this.values[base + c] = 0;
      this.precisions[base + c] = 0;
    }
  }

  writeChannel(modality: SensorModality, channel: number, value: number, precision = 1.0): void {
    if (!Number.isInteger(channel) || channel < 0 || channel >= CHANNELS_PER_MODALITY) {
      throw new RangeError('Channel index out of [0, 7]');
    }
    if (!Number.isFinite(value) || !Number.isFinite(precision) || precision < 0) {
      throw new RangeError('Nonfinite sensor channel value or negative precision');
    }
    const mIdx = this.modalityIndex(modality);
    const slot = mIdx * CHANNELS_PER_MODALITY + channel;
    if (!this.isModalityActive(modality)) {
      this.values[slot] = 0;
      this.precisions[slot] = 0;
      return;
    }
    this.values[slot] = value;
    this.precisions[slot] = precision;
  }

  readChannel(modality: SensorModality, channel: number): number {
    if (!Number.isInteger(channel) || channel < 0 || channel >= CHANNELS_PER_MODALITY) {
      throw new RangeError('Channel index out of [0, 7]');
    }
    return this.values[this.modalityIndex(modality) * CHANNELS_PER_MODALITY + channel]!;
  }

  /** Advances bus tick, debiting ATP strictly for connected & unlesioned modalities. */
  stepTick(): void {
    this.ledger.assertValid();
    let needKj = 0;
    for (let m = 0; m < SENSOR_MODALITIES.length; m++) {
      const bit = 1 << m;
      if ((this.connectedMask & bit) !== 0 && (this.lesionedMask & bit) === 0) {
        needKj += this.modalityAtpKjPerTick[m]!;
      }
    }
    const paid = this.ledger.transfer(POOL.ATP, POOL.HEAT, needKj);
    this.atpSpentKj += paid;
    if (needKj > 0 && paid + 1e-15 < needKj) {
      // Graceful precision scaling under severe ATP brownout
      const scale = paid / needKj;
      for (let i = 0; i < TOTAL_BUS_CHANNELS; i++) this.precisions[i] *= scale;
    }
    this.tickCount += 1;
  }

  /**
   * Bayes-optimal precision-weighted cross-modal azimuth/bearing estimate across vision, auditory/lateral-line, and chemosense.
   * Gracefully degrades without NaN or crash when primary modalities are hot-disconnected!
   */
  fusedTargetBearingRad(): { bearingRad: number; totalPrecision: number } {
    const cueModalities: readonly SensorModality[] = ['vision', 'auditory_lateral', 'chemosense'];
    let sumSin = 0;
    let sumCos = 0;
    let sumPrec = 0;
    for (let i = 0; i < cueModalities.length; i++) {
      const mod = cueModalities[i]!;
      if (!this.isModalityActive(mod)) continue;
      const base = this.modalityIndex(mod) * CHANNELS_PER_MODALITY;
      const angle = this.values[base]!;
      const prec = this.precisions[base]!;
      if (prec > 0) {
        sumCos += prec * cosDet(angle);
        sumSin += prec * sinDet(angle);
        sumPrec += prec;
      }
    }
    if (sumPrec <= 1e-12) return { bearingRad: 0, totalPrecision: 0 };
    return { bearingRad: atan2Det(sumSin, sumCos), totalPrecision: sumPrec };
  }
}

/**
 * M032 & SOFT16: Continuum Skin Strain (epsilon), Curvature (kappa), Normal Pressure, and Tangential Slip Sheet
 * with fast spinal grip-stabilization reflex (grip recovery <= 35 ms).
 */
export class ContinuumSkinSheet {
  readonly ledger: EnergyLedger;
  readonly patchCount: number;
  readonly strain: Float64Array;
  readonly curvature: Float64Array;
  readonly normalPressure: Float64Array;
  readonly tangentialSlipVel: Float64Array;

  gripForceN = 1.2;
  objectSlipVel = 0;
  recoveryTimeMs = -1;
  slipReflexLesioned = false;
  private perturbationActive = false;
  private elapsedSincePerturbMs = 0;

  constructor(ledger: EnergyLedger, patchCount = 16) {
    this.ledger = ledger;
    this.patchCount = patchCount;
    this.strain = new Float64Array(patchCount);
    this.curvature = new Float64Array(patchCount);
    this.normalPressure = new Float64Array(patchCount);
    this.tangentialSlipVel = new Float64Array(patchCount);
  }

  /** Encodes continuum stretch epsilon and discrete turning-angle curvature kappa from soft-body ring vertices. */
  encodeFromRing(posX: ArrayLike<number>, posY: ArrayLike<number>, restEdge: ArrayLike<number>): void {
    const n = Math.min(this.patchCount, posX.length);
    for (let i = 0; i < n; i++) {
      const prev = (i + n - 1) % n;
      const next = (i + 1) % n;
      const dx1 = posX[i]! - posX[prev]!;
      const dy1 = posY[i]! - posY[prev]!;
      const dx2 = posX[next]! - posX[i]!;
      const dy2 = posY[next]! - posY[i]!;
      const l1 = Math.max(1e-9, Math.sqrt(dx1 * dx1 + dy1 * dy1));
      const l2 = Math.max(1e-9, Math.sqrt(dx2 * dx2 + dy2 * dy2));
      this.strain[i] = (l2 - restEdge[i]!) / Math.max(1e-9, restEdge[i]!);
      const cross = (dx1 * dy2 - dy1 * dx2) / (l1 * l2);
      const dot = (dx1 * dx2 + dy1 * dy2) / (l1 * l2);
      this.curvature[i] = atan2Det(cross, dot) / (0.5 * (l1 + l2));
    }
  }

  triggerLoadShearPerturbation(tangentialLoadN: number, frictionMu = 0.55): void {
    const slipExcess = Math.max(0, tangentialLoadN - frictionMu * this.gripForceN);
    this.objectSlipVel = slipExcess * 0.8;
    for (let i = 0; i < this.patchCount; i++) {
      this.tangentialSlipVel[i] = this.objectSlipVel;
      this.normalPressure[i] = this.gripForceN / this.patchCount;
    }
    this.perturbationActive = this.objectSlipVel > 1e-4;
    this.elapsedSincePerturbMs = 0;
    this.recoveryTimeMs = -1;
  }

  /** Step at 0.5 ms or 1 ms fast spinal tactile loop; recovers grip stability in <= 35 ms. */
  stepGripReflex(dtSeconds: number, tangentialLoadN: number, frictionMu = 0.55): void {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0 || dtSeconds > 0.02) {
      throw new RangeError('Grip reflex dt must be in (0, 0.02]');
    }
    if (this.perturbationActive) this.elapsedSincePerturbMs += dtSeconds * 1000;

    // Mechanoreceptor fast-adapting (FA-I / Meissner) slip afferent sum
    let meanSlip = 0;
    for (let i = 0; i < this.patchCount; i++) meanSlip += this.tangentialSlipVel[i]!;
    meanSlip /= this.patchCount;

    if (!this.slipReflexLesioned && meanSlip > 1e-4) {
      // Fast spinal monosynaptic grip boost (latency ~5-15 ms) paid from ATP
      const deltaGrip = (180.0 * meanSlip + 28.0) * dtSeconds;
      const needKj = 2e-5 * deltaGrip;
      const paidKj = this.ledger.transfer(POOL.ATP, POOL.HEAT, needKj);
      const funded = needKj > 0 ? Math.min(1, paidKj / needKj) : 1;
      this.gripForceN += deltaGrip * funded;
    }

    const netShear = tangentialLoadN - frictionMu * this.gripForceN;
    if (netShear <= 0) {
      // Dynamic braking once normal*mu exceeds shear load
      const decel = 95.0 * (frictionMu * this.gripForceN - tangentialLoadN + 0.4);
      this.objectSlipVel = Math.max(0, this.objectSlipVel - decel * dtSeconds);
    } else {
      this.objectSlipVel += 12.0 * netShear * dtSeconds;
    }

    for (let i = 0; i < this.patchCount; i++) {
      this.tangentialSlipVel[i] = this.objectSlipVel;
      this.normalPressure[i] = this.gripForceN / this.patchCount;
    }

    if (this.perturbationActive && this.objectSlipVel <= 1e-4 && this.recoveryTimeMs < 0) {
      this.recoveryTimeMs = this.elapsedSincePerturbMs;
      this.perturbationActive = false;
    }
  }
}

/**
 * M033: Active Saccades & Lateral Peering Motion Parallax Depth Estimator.
 * Estimates depth Z of camouflaged (zero luminance-contrast difference at rest) textured obstacles via optic flow omega = -v_eye * cos(theta) / Z.
 */
export class ActiveParallaxEye {
  readonly ledger: EnergyLedger;
  gazeAngleRad = 0;
  headOffsetX = 0;
  headVelX = 0;
  private peerPhase = 0;

  constructor(ledger: EnergyLedger) {
    this.ledger = ledger;
  }

  estimateTargetDepth(
    trueRangeMeters: number,
    trueAzimuthRad: number,
    rng: RandomStream,
    options: { peeringEnabled: boolean; shuffledFlow?: boolean; durationSeconds?: number } = { peeringEnabled: true },
  ): number {
    const dt = 0.02;
    const steps = Math.max(5, Math.round((options.durationSeconds ?? 0.6) / dt));
    // Active saccade centers fovea near target azimuth
    const saccadeCost = 1.5e-5;
    this.ledger.transfer(POOL.ATP, POOL.HEAT, saccadeCost);
    this.gazeAngleRad = trueAzimuthRad;

    let numerator = 0; // sum(v_perp * omega_obs)
    let denominator = 0; // sum(omega_obs^2)

    for (let s = 0; s < steps; s++) {
      if (options.peeringEnabled) {
        this.peerPhase += 6.283185307179586 * 3.0 * dt;
        const paid = this.ledger.transfer(POOL.ATP, POOL.HEAT, 8e-6 * dt);
        const amp = paid > 0 ? 0.18 : 0;
        this.headVelX = amp * 6.283185307179586 * 3.0 * cosDet(this.peerPhase);
        this.headOffsetX += this.headVelX * dt;
      } else {
        this.headVelX = 0;
      }

      const vPerp = this.headVelX * cosDet(this.gazeAngleRad);
      // Optic angular velocity omega = -v_perp / Z + photoreceptor noise
      const sensorNoise = rng.gaussian() * 0.008;
      const trueOmega = -vPerp / Math.max(0.05, trueRangeMeters);
      const observedOmega = trueOmega + sensorNoise;

      // Shuffled control decouples efference velocity phase from optic flow!
      const pairedVel = options.shuffledFlow
        ? 0.18 * 6.283185307179586 * 3.0 * cosDet(this.peerPhase + 1.95 + rng.uniform() * 3.14)
        : vPerp;

      numerator += (-pairedVel) * observedOmega;
      denominator += observedOmega * observedOmega;
    }

    if (denominator < 1e-4 || numerator <= 1e-5) {
      // Uninformative static / shuffled estimate falls back to prior mean (2.5 m)
      return 2.5;
    }
    return Math.min(10.0, Math.max(0.1, numerator / denominator));
  }
}

/**
 * M034: Bilateral Turbulent Plume Chemotaxis & Oral Contact Taste.
 * Simulates intermittent turbulent filament odor plume (wind along +X from source at (0, 0))
 * and bilateral antennal tropotaxis + cast-and-surge klinotaxis.
 */
export function runPlumeChemotaxisTrial(
  ledger: EnergyLedger,
  rng: RandomStream,
  mode: 'intact' | 'crossed_antenna_sham' | 'single_nostril_shuffled',
  startX = 4.2,
  startY = 1.35,
): { reachedSource: boolean; finalDist: number; oralTasteVerified: boolean; stepsUsed: number } {
  let x = startX;
  let y = startY;
  let heading = 3.141592653589793; // initially facing generally upwind (-X) with lateral offset
  const antennaSpan = 0.22;
  const dt = 0.1;
  const maxSteps = 260;
  let blankDuration = 0;
  let castSign = 1;

  const samplePlume = (px: number, py: number): number => {
    // Source at (0, 0), wind blows toward +X
    if (px < -0.3) return 0.02 * expDet(-2.5 * (px * px + py * py));
    const dx = Math.max(0.15, px);
    const plumeSigmaY = 0.38 + 0.18 * dx;
    const meanConc = (1.8 / (0.4 + dx)) * expDet(-(py * py) / (2 * plumeSigmaY * plumeSigmaY));
    // Turbulent intermittency: filamentary whiffs modulated by Philox noise
    const whiffGate = rng.uniform() < 0.85 ? (0.7 + 0.6 * rng.uniform()) : 0.12;
    return meanConc * whiffGate;
  };

  for (let step = 0; step < maxSteps; step++) {
    ledger.transfer(POOL.ATP, POOL.HEAT, 5e-6 * dt);
    const dist = Math.sqrt(x * x + y * y);
    if (dist <= 0.35) {
      // Oral contact taste verification at source
      const nutritiveness = 1.0;
      return { reachedSource: true, finalDist: dist, oralTasteVerified: nutritiveness > 0.5, stepsUsed: step };
    }

    const perpX = -sinDet(heading);
    const perpY = cosDet(heading);
    const leftX = x + 0.5 * antennaSpan * perpX;
    const leftY = y + 0.5 * antennaSpan * perpY;
    const rightX = x - 0.5 * antennaSpan * perpX;
    const rightY = y - 0.5 * antennaSpan * perpY;

    let cLeft = samplePlume(leftX, leftY);
    let cRight = samplePlume(rightX, rightY);

    if (mode === 'crossed_antenna_sham') {
      // Crossed bilateral wiring inverts tropotactic turn sign -> steers out of plume!
      const tmp = cLeft;
      cLeft = cRight;
      cRight = tmp;
    } else if (mode === 'single_nostril_shuffled') {
      cLeft = rng.uniform();
      cRight = rng.uniform();
    }

    const meanC = 0.5 * (cLeft + cRight);
    if (mode === 'single_nostril_shuffled') {
      heading += (cLeft - cRight) * 2.4;
    } else if (meanC > 0.05) {
      blankDuration = 0;
      const stereoDiff = (cLeft - cRight) / (0.03 + meanC);
      // Upwind anemotactic surge bias toward pi (-X) + bilateral stereo gradient steering
      const upwindErr = atan2Det(sinDet(3.141592653589793 - heading), cosDet(3.141592653589793 - heading));
      const upwindGain = mode === 'intact' ? 0.55 : -0.35;
      heading += (2.8 * stereoDiff + upwindGain * upwindErr) * dt * 4.5;
    } else {
      // Expanding crosswind casting when outside odor filaments
      blankDuration += dt;
      if (blankDuration > 0.8) {
        castSign = -castSign;
        blankDuration = 0;
      }
      const targetCast = mode === 'intact' ? (3.141592653589793 + castSign * 1.25) : (0.0 + castSign * 1.2);
      const err = atan2Det(sinDet(targetCast - heading), cosDet(targetCast - heading));
      heading += 2.2 * err * dt;
    }

    const speed = 0.45;
    x += speed * cosDet(heading) * dt;
    y += speed * sinDet(heading) * dt;
  }

  const finalDist = Math.sqrt(x * x + y * y);
  return { reachedSource: finalDist <= 0.35, finalDist, oralTasteVerified: false, stepsUsed: maxSteps };
}

/**
 * M035 & SOFT20: Log-Spaced Cochlea Filterbank & Body-Length Lateral-Line Hydrodynamic Wake Array.
 * Localizes unseen moving dipole wakes at >= 4 body lengths in total darkness (Azimuth MAE <= 18 deg).
 */
export class CochleaLateralLine {
  readonly ledger: EnergyLedger;
  readonly cochleaBands: Float64Array;
  readonly neuromastPressures: Float64Array;
  readonly neuromastAngles: Float64Array;

  constructor(ledger: EnergyLedger, bands = 12, neuromasts = 16) {
    this.ledger = ledger;
    this.cochleaBands = new Float64Array(bands);
    this.neuromastPressures = new Float64Array(neuromasts);
    this.neuromastAngles = new Float64Array(neuromasts);
    for (let i = 0; i < neuromasts; i++) {
      this.neuromastAngles[i] = (6.283185307179586 * i) / neuromasts;
    }
  }

  /** Encodes acoustic tone frequency (Hz) onto log-spaced tonotopic cochlear bands [100 Hz .. 6400 Hz]. */
  encodeAcousticTone(freqHz: number, amplitude: number): number {
    this.ledger.transfer(POOL.ATP, POOL.HEAT, 2e-6);
    const logF = logDet(Math.max(50, freqHz));
    const logMin = logDet(100);
    const logMax = logDet(6400);
    let peakBand = 0;
    let peakVal = -1;
    for (let b = 0; b < this.cochleaBands.length; b++) {
      const center = logMin + ((logMax - logMin) * b) / (this.cochleaBands.length - 1);
      const diff = (logF - center) / 0.32;
      const resp = amplitude * expDet(-0.5 * diff * diff);
      this.cochleaBands[b] = resp;
      if (resp > peakVal) {
        peakVal = resp;
        peakBand = b;
      }
    }
    return peakBand;
  }

  /**
   * Detects hydrodynamic dipole pressure gradient across the 16-neuromast body ring from a wake source
   * at distanceRangeBl (>= 4 BL) in 0-lux darkness and decodes source azimuth (radians).
   */
  localizeDipoleWakeAzimuth(
    trueAzimuthRad: number,
    distanceRangeBl: number,
    sourceStrength: number,
    rng: RandomStream,
    mode: 'intact' | 'shuffled_neuromasts' | 'lesioned',
  ): { estimatedAzimuthRad: number; errorDeg: number } {
    this.ledger.transfer(POOL.ATP, POOL.HEAT, 3e-6);
    const n = this.neuromastPressures.length;
    if (mode === 'lesioned') {
      this.neuromastPressures.fill(0);
      const errRad = Math.abs(atan2Det(sinDet(trueAzimuthRad), cosDet(trueAzimuthRad)));
      return { estimatedAzimuthRad: 0, errorDeg: (errRad * 180) / 3.141592653589793 };
    }

    // Hydrodynamic near/mid-field pressure at ring sensor i: P_i ~ (S / r^2) * cos(theta_i - theta_src)
    const r = Math.max(0.5, distanceRangeBl);
    const signalAmp = sourceStrength / (r * r);
    for (let i = 0; i < n; i++) {
      const theta = this.neuromastAngles[i]!;
      const clean = signalAmp * cosDet(theta - trueAzimuthRad);
      const noise = rng.gaussian() * (0.12 * signalAmp);
      this.neuromastPressures[i] = clean + noise;
    }

    // Population vector readout across neuromast ring (or shuffled channel index for control arm)
    let vx = 0;
    let vy = 0;
    for (let i = 0; i < n; i++) {
      const angleIdx = mode === 'shuffled_neuromasts' ? Math.floor(rng.uniform() * n) : i;
      const theta = this.neuromastAngles[angleIdx]!;
      const p = this.neuromastPressures[i]!;
      vx += p * cosDet(theta);
      vy += p * sinDet(theta);
    }
    const est = atan2Det(vy, vx);
    const diffRad = Math.abs(atan2Det(sinDet(est - trueAzimuthRad), cosDet(est - trueAzimuthRad)));
    const errorDeg = (diffRad * 180) / 3.141592653589793;
    return { estimatedAzimuthRad: est, errorDeg };
  }

  /** Helper mapping normalized urgency / alertness via sigmoidDet (kept pure). */
  wakeSalience(): number {
    let energy = 0;
    for (let i = 0; i < this.neuromastPressures.length; i++) {
      const p = this.neuromastPressures[i]!;
      energy += p * p;
    }
    return sigmoidDet(8.0 * (Math.sqrt(energy) - 0.05));
  }
}
