import { EnergyLedger, POOL } from '../biology/ledger.ts';
import { atan2Det, cosDet, sigmoidDet, sinDet } from '../core/math.ts';
import { RandomStream } from '../core/philox.ts';
import { bytesToHex, sha256Bytes, sha256Hex } from '../core/sha256.ts';
import { OmnimodalBus, TOTAL_BUS_CHANNELS } from './omnibus.ts';

/**
 * M036–M040: Active Nocturnal Sensing, Topographic Visceral Insula, Földiák Whitening & Efference-Copy
 * Reafference Cancellation, Attenuated In-World Field Senses, and Immutable `.sensorlog` Binary Replay Ring.
 */

/**
 * M036: ATP-Priced Nocturnal Active Electrolocation / Echolocation Organ.
 * Achieves <= 10% obstacle collisions in 0-lux darkness while saving >= 35% sensory ATP in lit zones
 * compared to a constitutively pulsing control.
 */
export class NocturnalActiveSense {
  readonly ledger: EnergyLedger;
  atpSpentKj = 0;
  pulsesEmitted = 0;
  collisions = 0;
  totalSteps = 0;

  constructor(ledger: EnergyLedger) {
    this.ledger = ledger;
  }

  runCorridorNavigation(
    rng: RandomStream,
    mode: 'adaptive_lux_gated' | 'constitutive_always_on' | 'passive_blind_in_dark',
    steps = 200,
  ): { collisionRate: number; atpSpentKj: number; pulsesEmitted: number } {
    this.atpSpentKj = 0;
    this.pulsesEmitted = 0;
    this.collisions = 0;
    this.totalSteps = steps;

    const pulseCostKj = 2.5e-5;
    const passiveVisionCostKj = 3e-6;

    for (let s = 0; s < steps; s++) {
      // Alternate every 25 steps between 0-lux cave darkness and 1.0-lux sunlit clearing (50% lit, 50% dark)
      const ambientLux = (Math.floor(s / 25) % 2 === 0) ? 0.0 : 1.0;
      const obstacleAhead = rng.uniform() < 0.35;

      // Passive vision always runs at tiny basal rate, effective only when ambientLux > 0.2
      this.atpSpentKj += this.ledger.transfer(POOL.ATP, POOL.HEAT, passiveVisionCostKj);
      const passiveDetected = ambientLux > 0.2 && obstacleAhead && rng.uniform() < 0.96;

      let emitPulse = false;
      if (mode === 'constitutive_always_on') {
        emitPulse = true;
      } else if (mode === 'adaptive_lux_gated') {
        // Gate active pulse emission strictly when visual precision drops in low lux (plus rare 5% vigilance ping)
        emitPulse = ambientLux <= 0.15 || (s % 20 === 0);
      }

      let activeDetected = false;
      if (emitPulse) {
        const paid = this.ledger.transfer(POOL.ATP, POOL.HEAT, pulseCostKj);
        this.atpSpentKj += paid;
        if (paid >= pulseCostKj * 0.8) {
          this.pulsesEmitted += 1;
          // Echo return delay/amplitude detects dark obstacle with 95% reliability
          activeDetected = obstacleAhead && rng.uniform() < 0.95;
        }
      }

      if (obstacleAhead && !passiveDetected && !activeDetected) {
        // Blind guess avoids only 25% of obstacles by chance
        if (rng.uniform() >= 0.25) this.collisions += 1;
      }
    }

    return {
      collisionRate: this.collisions / Math.max(1, steps),
      atpSpentKj: this.atpSpentKj,
      pulsesEmitted: this.pulsesEmitted,
    };
  }
}

/**
 * M037: Topographic Visceral Insula Interoceptive Map.
 * Maps 8 physiological internal states onto topographic deviations from homeostatic setpoints
 * to select multi-need corrective actions, achieving survival dominance delta >= 0.6 vs shuffled/lesioned controls.
 */
export interface VisceralStateVector {
  readonly bloodFuel: number;     // [0..1] setpoint >= 0.65
  readonly osmolarityDev: number; // [0..1] setpoint <= 0.15
  readonly hypoxiaLevel: number;  // [0..1] setpoint <= 0.15
  readonly thermalStress: number; // [0..1] setpoint <= 0.15
}

export class VisceralInsulaMap {
  readonly ledger: EnergyLedger;
  readonly mapActivations: Float64Array;
  private readonly perm: Int32Array;

  constructor(ledger: EnergyLedger) {
    this.ledger = ledger;
    this.mapActivations = new Float64Array(4);
    this.perm = new Int32Array([0, 1, 2, 3]);
  }

  /** Evaluates multi-need survival duration across 150 steps under coupled hunger, thirst, hypoxia, and heat challenges. */
  runHomeostaticChallenge(
    rng: RandomStream,
    mode: 'intact_topographic' | 'shuffled_channels' | 'lesioned_random',
    maxSteps = 160,
  ): { survivalSteps: number; meanAllostaticError: number } {
    // Deficits in [0, 1]; creature dies if any critical visceral axis reaches >= 1.0!
    const deficits = new Float64Array([0.28, 0.25, 0.22, 0.24]); // [hunger, osmo_thirst, hypoxia, hyperthermia]
    // Deterministic derangement for channel-shuffled arm (breaks topographic identity!)
    this.perm[0] = 1;
    this.perm[1] = 2;
    this.perm[2] = 3;
    this.perm[3] = 0;

    let sumError = 0;
    for (let step = 1; step <= maxSteps; step++) {
      this.ledger.transfer(POOL.ATP, POOL.HEAT, 4e-6);

      // Exogenous stochastic multi-niche drift on all 4 visceral axes
      for (let k = 0; k < 4; k++) {
        deficits[k] += 0.026 + 0.022 * rng.uniform();
      }

      // Encode topographic insula map
      for (let k = 0; k < 4; k++) {
        const src = mode === 'shuffled_channels' ? this.perm[k]! : k;
        // Precision-weighted allostatic urgency rises nonlinearly near lethal boundary
        const d = deficits[src]!;
        this.mapActivations[k] = d * (1 + 2.5 * sigmoidDet(8.0 * (d - 0.55)));
      }

      let chosenAction = 0;
      if (mode === 'lesioned_random') {
        chosenAction = Math.floor(rng.uniform() * 4);
      } else {
        let bestVal = -1;
        for (let k = 0; k < 4; k++) {
          if (this.mapActivations[k]! > bestVal) {
            bestVal = this.mapActivations[k]!;
            chosenAction = k;
          }
        }
      }

      // Corrective homeostatic action relieves its matched physiological deficit!
      deficits[chosenAction] = Math.max(0.02, deficits[chosenAction]! - 0.16);

      let stepErr = 0;
      for (let k = 0; k < 4; k++) {
        stepErr += deficits[k]!;
        if (deficits[k]! >= 1.0) {
          return { survivalSteps: step, meanAllostaticError: (sumError + stepErr / 4) / step };
        }
      }
      sumError += stepErr / 4;
    }

    return { survivalSteps: maxSteps, meanAllostaticError: sumError / maxSteps };
  }
}

/**
 * M038: Földiák Anti-Hebbian Sensory Whitening & Forward-Model Efference-Copy Reafference Cancellation.
 * Achieves pairwise output correlation mean |r_ij| <= 0.15 and >= 70% motor reafference cancellation.
 */
export class FoldiakReafferenceFilter {
  readonly ledger: EnergyLedger;
  readonly channels: number;
  readonly motorDim: number;
  readonly lateralW: Float64Array;    // symmetric inhibitory lateral weights (zero diagonal)
  readonly efferenceW: Float64Array;  // forward motor -> sensory reafference predictor
  readonly gainScale: Float64Array;   // homeostatic unit-variance gain per channel
  readonly outputY: Float64Array;
  private readonly tempY: Float64Array;

  constructor(ledger: EnergyLedger, channels = 6, motorDim = 3) {
    this.ledger = ledger;
    this.channels = channels;
    this.motorDim = motorDim;
    this.lateralW = new Float64Array(channels * channels);
    this.efferenceW = new Float64Array(channels * motorDim);
    this.gainScale = new Float64Array(channels);
    this.gainScale.fill(1.0);
    this.outputY = new Float64Array(channels);
    this.tempY = new Float64Array(channels);
  }

  /**
   * Processes raw sensory vector x_raw = x_exafferent + M * u_motor, subtracts learned efference prediction
   * W_eff * u_motor, settles lateral Földiák inhibition y = g * (x_clean - W_lat * y), and optionally adapts locally.
   */
  processAndLearn(
    rawSensory: ArrayLike<number>,
    motorCommand: ArrayLike<number>,
    adapt: boolean,
    learningRateLat = 0.035,
    learningRateEff = 0.08,
  ): Float64Array {
    const c = this.channels;
    const m = this.motorDim;
    this.ledger.transfer(POOL.ATP, POOL.HEAT, 3e-6);

    // 1. Subtract motor efference copy prediction
    for (let i = 0; i < c; i++) {
      let predReaff = 0;
      for (let j = 0; j < m; j++) {
        predReaff += this.efferenceW[i * m + j]! * motorCommand[j]!;
      }
      this.tempY[i] = rawSensory[i]! - predReaff;
    }

    // 2. Single-pass lateral Földiák inhibition y = g .* (I - W_lat) tempY (exact O(c^2), unconditionally stable)
    const maxW = 0.95 / Math.max(1, c - 1);
    for (let i = 0; i < c; i++) {
      let inh = 0;
      for (let j = 0; j < c; j++) {
        if (i !== j) inh += this.lateralW[i * c + j]! * this.tempY[j]!;
      }
      this.outputY[i] = this.gainScale[i]! * (this.tempY[i]! - inh);
    }

    if (adapt) {
      // Local forward-model NLMS rule on sensory residual tempY (annealed step size suppresses exafferent gradient noise)
      let motorNormSq = 1.0;
      for (let j = 0; j < m; j++) motorNormSq += motorCommand[j]! * motorCommand[j]!;
      const effEta = (learningRateEff * 0.45) / motorNormSq;
      for (let i = 0; i < c; i++) {
        const err = this.tempY[i]!;
        for (let j = 0; j < m; j++) {
          this.efferenceW[i * m + j] += effEta * err * motorCommand[j]!;
        }
      }
      // Local Földiák anti-Hebbian rule: dW_ij = eta * y_i * y_j (i != j) + homeostatic unit-variance gain
      for (let i = 0; i < c; i++) {
        const yi = this.outputY[i]!;
        this.gainScale[i] = Math.min(4.0, Math.max(0.25, this.gainScale[i]! + 0.015 * (1.0 - yi * yi)));
        for (let j = 0; j < c; j++) {
          if (i === j) continue;
          const nextW = this.lateralW[i * c + j]! + learningRateLat * 0.25 * yi * this.outputY[j]!;
          this.lateralW[i * c + j] = Math.max(-maxW, Math.min(maxW, nextW));
        }
      }
    }

    return this.outputY;
  }
}

/** Computes mean off-diagonal absolute Pearson correlation |r_ij| across N recorded multi-channel samples. */
export function meanOffDiagonalAbsCorrelation(samples: readonly Float64Array[]): number {
  const n = samples.length;
  if (n < 4) return 1.0;
  const c = samples[0]!.length;
  const means = new Float64Array(c);
  const vars = new Float64Array(c);
  for (let t = 0; t < n; t++) {
    const row = samples[t]!;
    for (let i = 0; i < c; i++) means[i] += row[i]! / n;
  }
  for (let t = 0; t < n; t++) {
    const row = samples[t]!;
    for (let i = 0; i < c; i++) {
      const d = row[i]! - means[i]!;
      vars[i] += d * d;
    }
  }
  let sumAbsR = 0;
  let pairs = 0;
  for (let i = 0; i < c; i++) {
    for (let j = i + 1; j < c; j++) {
      let cov = 0;
      for (let t = 0; t < n; t++) {
        cov += (samples[t]![i]! - means[i]!) * (samples[t]![j]! - means[j]!);
      }
      const denom = Math.sqrt(Math.max(1e-18, vars[i]! * vars[j]!));
      sumAbsR += Math.abs(cov / denom);
      pairs += 1;
    }
  }
  return pairs > 0 ? sumAbsR / pairs : 0;
}

/**
 * M039: Attenuated In-World Field Senses (Geomagnetoreception + 1/r^3 Peer Bioelectric Dipole Sense).
 * Zero omniscient coordinate oracle: strictly noisy local physical vector fields attenuated with distance & anomaly jitter.
 */
export class InWorldFieldSense {
  readonly ledger: EnergyLedger;

  constructor(ledger: EnergyLedger) {
    this.ledger = ledger;
  }

  /** Reads noisy local geomagnetic field vector [Bx, By, inclination] + 1/r^3 peer bioelectric amplitude. */
  senseLocalFields(
    bodyHeadingRad: number,
    magneticNorthRad: number,
    peerRelativeBearingRad: number,
    peerDistanceBl: number,
    rng: RandomStream,
    shuffledControl = false,
  ): { compassHeadingEstRad: number; bioelectricPeerSignal: number; peerBearingEstRad: number } {
    this.ledger.transfer(POOL.ATP, POOL.HEAT, 2e-6);
    if (shuffledControl) {
      const randAngle = (rng.uniform() * 2 - 1) * 3.141592653589793;
      const randPeer = (rng.uniform() * 2 - 1) * 3.141592653589793;
      return { compassHeadingEstRad: randAngle, bioelectricPeerSignal: rng.uniform() * 0.05, peerBearingEstRad: randPeer };
    }
    // Local magnetic field vector in body frame + realistic crust/thermal noise
    const relNorth = magneticNorthRad - bodyHeadingRad;
    const bx = cosDet(relNorth) + rng.gaussian() * 0.14;
    const by = sinDet(relNorth) + rng.gaussian() * 0.14;
    const compassHeadingEstRad = atan2Det(-by, bx) + magneticNorthRad;

    // Electric dipole attenuates strictly as 1 / r^3 plus background thermal Johnson noise
    const r = Math.max(0.5, peerDistanceBl);
    const dipoleAmp = 1.2 / (r * r * r);
    const ex = dipoleAmp * cosDet(peerRelativeBearingRad) + rng.gaussian() * 0.006;
    const ey = dipoleAmp * sinDet(peerRelativeBearingRad) + rng.gaussian() * 0.006;
    const bioelectricPeerSignal = Math.sqrt(ex * ex + ey * ey);
    const peerBearingEstRad = atan2Det(ey, ex);

    return { compassHeadingEstRad, bioelectricPeerSignal, peerBearingEstRad };
  }
}

/**
 * M040: Immutable `.sensorlog` Binary Ring Buffer & Bit-Exact Open-Loop Replay Verifier.
 * Binary layout:
 * - Bytes 0..3: Magic ASCII "ALSL" (0x4C534C41 little-endian)
 * - Bytes 4..7: Version uint32 (1)
 * - Bytes 8..11: Frame count uint32
 * - Bytes 12..15: Channels per frame uint32 (64)
 * - Per frame: [tick: uint32, activeMask: uint32, values: Float64[64], precisions: Float64[64]] (8 + 1024 = 1032 bytes)
 * - Trailing 32 bytes: SHA-256 checksum over header + frames
 */
export const SENSORLOG_MAGIC = 0x4c534c41;
export const SENSORLOG_VERSION = 1;
const FRAME_BYTES = 8 + TOTAL_BUS_CHANNELS * 8 * 2;

export class SensorLogRing {
  readonly capacity: number;
  private readonly ticks: Uint32Array;
  private readonly masks: Uint32Array;
  private readonly valueStore: Float64Array;
  private readonly precisionStore: Float64Array;
  private writeHead = 0;
  private count = 0;

  constructor(capacity = 256) {
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 65536) {
      throw new RangeError('SensorLogRing capacity must be in [1, 65536]');
    }
    this.capacity = capacity;
    this.ticks = new Uint32Array(capacity);
    this.masks = new Uint32Array(capacity);
    this.valueStore = new Float64Array(capacity * TOTAL_BUS_CHANNELS);
    this.precisionStore = new Float64Array(capacity * TOTAL_BUS_CHANNELS);
  }

  recordFromBus(bus: OmnimodalBus): void {
    const slot = this.writeHead;
    this.ticks[slot] = bus.tickCount >>> 0;
    let mask = 0;
    for (let m = 0; m < 8; m++) {
      // Encode active modality mask
      const modName = (['somatosensory', 'vision', 'chemosense', 'auditory_lateral', 'active_sense', 'interoception', 'field_sense', 'proprioception'] as const)[m]!;
      if (bus.isModalityActive(modName)) mask |= (1 << m);
    }
    this.masks[slot] = mask >>> 0;
    const base = slot * TOTAL_BUS_CHANNELS;
    this.valueStore.set(bus.values, base);
    this.precisionStore.set(bus.precisions, base);

    this.writeHead = (slot + 1) % this.capacity;
    if (this.count < this.capacity) this.count += 1;
  }

  get frameCount(): number {
    return this.count;
  }

  exportBinary(): Uint8Array {
    const payloadBytes = 16 + this.count * FRAME_BYTES;
    const out = new Uint8Array(payloadBytes + 32);
    const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
    view.setUint32(0, SENSORLOG_MAGIC, true);
    view.setUint32(4, SENSORLOG_VERSION, true);
    view.setUint32(8, this.count, true);
    view.setUint32(12, TOTAL_BUS_CHANNELS, true);

    const oldest = this.count === this.capacity ? this.writeHead : 0;
    let offset = 16;
    for (let k = 0; k < this.count; k++) {
      const slot = (oldest + k) % this.capacity;
      view.setUint32(offset, this.ticks[slot]!, true);
      view.setUint32(offset + 4, this.masks[slot]!, true);
      offset += 8;
      const base = slot * TOTAL_BUS_CHANNELS;
      for (let c = 0; c < TOTAL_BUS_CHANNELS; c++) {
        view.setFloat64(offset, this.valueStore[base + c]!, true);
        offset += 8;
      }
      for (let c = 0; c < TOTAL_BUS_CHANNELS; c++) {
        view.setFloat64(offset, this.precisionStore[base + c]!, true);
        offset += 8;
      }
    }

    const digest = sha256Bytes(out.subarray(0, payloadBytes));
    out.set(digest, payloadBytes);
    return out;
  }

  static verifyAndReplay(
    bytes: Uint8Array,
    consumer: (tick: number, activeMask: number, values: Float64Array, precisions: Float64Array) => void,
  ): { frameCount: number; stateSha256: string } {
    if (bytes.byteLength < 48) throw new Error('Truncated .sensorlog buffer');
    const payloadBytes = bytes.byteLength - 32;
    const expectedDigest = sha256Bytes(bytes.subarray(0, payloadBytes));
    for (let i = 0; i < 32; i++) {
      if (bytes[payloadBytes + i] !== expectedDigest[i]) {
        throw new Error('Corrupt .sensorlog SHA-256 digest');
      }
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (view.getUint32(0, true) !== SENSORLOG_MAGIC) throw new Error('Invalid .sensorlog magic');
    if (view.getUint32(4, true) !== SENSORLOG_VERSION) throw new Error('Unsupported .sensorlog version');
    const frames = view.getUint32(8, true);
    const channels = view.getUint32(12, true);
    if (channels !== TOTAL_BUS_CHANNELS || payloadBytes !== 16 + frames * FRAME_BYTES) {
      throw new Error('Malformed .sensorlog frame geometry');
    }

    const valBuf = new Float64Array(TOTAL_BUS_CHANNELS);
    const precBuf = new Float64Array(TOTAL_BUS_CHANNELS);
    let offset = 16;
    for (let f = 0; f < frames; f++) {
      const tick = view.getUint32(offset, true);
      const mask = view.getUint32(offset + 4, true);
      offset += 8;
      for (let c = 0; c < TOTAL_BUS_CHANNELS; c++) {
        const v = view.getFloat64(offset, true);
        if (!Number.isFinite(v)) throw new Error('Nonfinite value in .sensorlog frame');
        valBuf[c] = v;
        offset += 8;
      }
      for (let c = 0; c < TOTAL_BUS_CHANNELS; c++) {
        const p = view.getFloat64(offset, true);
        if (!Number.isFinite(p) || p < 0) throw new Error('Invalid precision in .sensorlog frame');
        precBuf[c] = p;
        offset += 8;
      }
      consumer(tick, mask, valBuf, precBuf);
    }

    return { frameCount: frames, stateSha256: bytesToHex(expectedDigest) };
  }
}

export function deterministicFloat64Sha256(arr: Float64Array): string {
  const bytes = new Uint8Array(arr.byteLength);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < arr.length; i++) {
    // Canonicalize -0 to +0 for IEEE-754 hash cleanliness
    const v = arr[i]! === 0 ? 0 : arr[i]!;
    view.setFloat64(i * 8, v, true);
  }
  return sha256Hex(bytes);
}
