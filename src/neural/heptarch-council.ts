import { EnergyLedger, POOL } from '../biology/ledger.ts';
import { expDet, tanhDet } from '../core/math.ts';
import { DOMAIN, RandomStream } from '../core/philox.ts';

/**
 * HEPTARCH 7-Seat Council Brain, 6-Phase Raider `Cold Strike`,
 * Glitchling Purkinje Cerebellar Un-Mirroring Filter (`scramble`, `leaky`, `backwards`, `misfire`),
 * and Exact `GF(2^4)` Reed-Solomon `RS[15,11]` Interleaved Burst-Proof Neuralese Codec.
 *
 * Strictly cross-OS IEEE-754 deterministic (zero host libm calls, zero `**`,
 * zero wall-clock or oracle symbols) and coupled to `EnergyLedger`.
 */

export const HEPTARCH_SEAT_NAMES = Object.freeze([
  'Surge',
  'Chronoscope',
  'Keel',
  'Capacitor',
  'Wildcard',
  'LongGame',
  'Jester',
] as const);

export type HeptarchSeatName = (typeof HEPTARCH_SEAT_NAMES)[number];

export type HeptarchOperationalState =
  | 'Stillwater'
  | 'Gambit'
  | 'Supernova'
  | 'ColdStrike'
  | 'Raid'
  | 'Zenkai'
  | 'Crossroads';

export type ColdStrikePhase =
  | 'Scout'
  | 'Mask'
  | 'Coil'
  | 'Breach'
  | 'Harvest'
  | 'Vanish';

export const COLD_STRIKE_PHASES: readonly ColdStrikePhase[] = Object.freeze([
  'Scout',
  'Mask',
  'Coil',
  'Breach',
  'Harvest',
  'Vanish',
]);

/**
 * Law 1: Exact Capped-Simplex Water-Filling Projection (`pi_i in [0, cap]`, `sum_i pi_i = 1`, `cap = 0.48`).
 * Provably prevents single-seat council dictatorship even under infinite logit spikes.
 */
export function cappedSoftmaxSimplex(
  logits: ArrayLike<number>,
  cap = 0.48,
  temperature = 1.0,
): Float64Array {
  const n = logits.length;
  if (n * cap < 1.0 - 1e-9) {
    throw new RangeError('Infeasible simplex cap: n * cap must be >= 1');
  }
  const invT = 1.0 / Math.max(1e-6, temperature);
  let maxL = -Infinity;
  for (let i = 0; i < n; i++) {
    const s = logits[i]! * invT;
    if (s > maxL) maxL = s;
  }

  const w = new Float64Array(n);
  let sumW = 0.0;
  for (let i = 0; i < n; i++) {
    const e = expDet(logits[i]! * invT - maxL);
    w[i] = e;
    sumW += e;
  }
  for (let i = 0; i < n; i++) w[i] /= Math.max(1e-18, sumW);

  // Iterative water-filling clip + redistribute over unclipped seats
  const locked = new Uint8Array(n);
  for (let iter = 0; iter < n; iter++) {
    let excess = 0.0;
    let freeSum = 0.0;
    let clippedAny = false;
    for (let i = 0; i < n; i++) {
      if (locked[i]) continue;
      if (w[i]! > cap) {
        excess += w[i]! - cap;
        w[i] = cap;
        locked[i] = 1;
        clippedAny = true;
      } else {
        freeSum += w[i]!;
      }
    }
    if (!clippedAny || excess <= 1e-15) break;
    if (freeSum > 1e-15) {
      const scale = 1.0 + excess / freeSum;
      for (let i = 0; i < n; i++) {
        if (!locked[i]) w[i] *= scale;
      }
    } else {
      const freeCount = locked.reduce((acc, v) => acc + (v === 0 ? 1 : 0), 0);
      if (freeCount > 0) {
        const add = excess / freeCount;
        for (let i = 0; i < n; i++) if (!locked[i]) w[i] += add;
      }
    }
  }
  return w;
}

export interface PadAffectJet4 {
  readonly indicatorOnly: true;
  readonly pos: readonly [number, number, number]; // P, A, D in [-1, 1]
  readonly vel: readonly [number, number, number];
  readonly acc: readonly [number, number, number];
  readonly jerk: readonly [number, number, number];
}

export interface HeptarchDecisionSnapshot {
  readonly seatShares: Float64Array;
  readonly dominantSeat: HeptarchSeatName;
  readonly operationalState: HeptarchOperationalState;
  readonly coldStrikePhase: ColdStrikePhase;
  readonly emissionSignature: number;
  readonly tomCounterAction: number;
  readonly motorDrive2d: readonly [number, number];
  readonly padJet: PadAffectJet4;
}

/**
 * HEPTARCH 7-Seat Embodied Council Brain implementing Laws 1-5:
 * - Law 1: Capped Softmax (`pi_max <= 0.48`)
 * - Law 2: 4-Order PAD Affect Jet (`pos, vel, acc, jerk`, strictly `indicatorOnly`)
 * - Law 3: Physarum Flux-Capacitor Conductance Tubes
 * - Law 4: Seeded Asymmetric Timing Jitter
 * - Law 5: Bounded Level-`k` (`k <= 2`) Theory-of-Mind Opponent Predictor
 */
export class HeptarchCouncilBrain {
  readonly ledger: EnergyLedger;
  readonly rng: RandomStream;
  readonly physarumTubes = new Float64Array(7).fill(1.0 / 7.0);
  private padPos: [number, number, number] = [0.0, 0.0, 0.0];
  private padVel: [number, number, number] = [0.0, 0.0, 0.0];
  private padAcc: [number, number, number] = [0.0, 0.0, 0.0];
  private padJerk: [number, number, number] = [0.0, 0.0, 0.0];
  coldStrikeIndex = 0;
  operationalState: HeptarchOperationalState = 'Stillwater';
  private previousDanger = 0.0;

  constructor(ledger: EnergyLedger, seed = 707, entityId = 1) {
    this.ledger = ledger;
    this.rng = new RandomStream(seed, DOMAIN.ENTITY, 77, entityId, 7);
  }

  /** Law 5: Bounded Level-k (`k in {0, 1, 2}`) Theory-of-Mind response on cyclic tactical ring `[-1, 1]`. */
  computeBoundedTomAction(opponentObservedCue: number, depthK = 2): number {
    const clampedK = Math.max(0, Math.min(2, Math.floor(depthK)));
    // k=0: naive direct approach toward cue
    let predOpponent = tanhDet(opponentObservedCue);
    if (clampedK === 0) return predOpponent;
    // k=1: anticipate opponent's intercept flank (+90 deg phase / negative counter-gradient)
    const k1Response = tanhDet(-1.15 * predOpponent + 0.35);
    if (clampedK === 1) return k1Response;
    // k=2: anticipate opponent modeling our k=1 flank; counter-feint
    predOpponent = tanhDet(-1.1 * k1Response);
    return tanhDet(-1.15 * predOpponent - 0.25 * opponentObservedCue);
  }

  stepCouncil(inputs: {
    energyRatio: number;         // [0..1]
    structuralIntegrity: number; // [0..1]
    noveltyWitness: number;      // [0..1] contextuality / curiosity drive
    predatorDanger: number;      // [0..1]
    preyOpportunity: number;     // [0..1]
    socialTreatyTrust: number;   // [-1..1]
    foodGradient2d: readonly [number, number];
    dt?: number;
  }): HeptarchDecisionSnapshot {
    const dt = inputs.dt ?? 0.1;

    // Law 2: Update 4-order PAD affective control jet (functional control variables, indicatorOnly)
    const targetP = Math.max(-1.0, Math.min(1.0, 1.4 * (inputs.energyRatio - 0.45) + 0.4 * inputs.socialTreatyTrust - 0.8 * inputs.predatorDanger));
    const targetA = Math.max(-1.0, Math.min(1.0, 1.3 * inputs.predatorDanger + 0.9 * inputs.preyOpportunity + 0.5 * inputs.noveltyWitness - 0.4));
    const targetD = Math.max(-1.0, Math.min(1.0, 1.1 * inputs.structuralIntegrity + 0.6 * inputs.energyRatio - 0.9 * inputs.predatorDanger - 0.3));
    const targets: [number, number, number] = [targetP, targetA, targetD];

    for (let c = 0; c < 3; c++) {
      const nextPos = this.padPos[c]! + Math.min(1.0, 2.5 * dt) * (targets[c]! - this.padPos[c]!);
      const nextVel = (nextPos - this.padPos[c]!) / Math.max(1e-4, dt);
      const nextAcc = (nextVel - this.padVel[c]!) / Math.max(1e-4, dt);
      const nextJerk = (nextAcc - this.padAcc[c]!) / Math.max(1e-4, dt);
      this.padPos[c] = nextPos;
      this.padVel[c] = nextVel;
      this.padAcc[c] = nextAcc;
      this.padJerk[c] = nextJerk;
    }

    // Seat raw logits (7 seats) + Law 3 Physarum tube conductance memory
    const rawLogits = new Float64Array([
      2.2 * (1.0 - inputs.energyRatio) + 1.5 * inputs.preyOpportunity + 0.6 * this.physarumTubes[0]!, // 0: Surge
      1.2 * Math.abs(this.padVel[0]) + 1.1 * inputs.noveltyWitness + 0.6 * this.physarumTubes[1]!,    // 1: Chronoscope
      2.4 * (1.0 - inputs.structuralIntegrity) + 1.1 * inputs.predatorDanger + 0.6 * this.physarumTubes[2]!, // 2: Keel
      1.6 * inputs.energyRatio * (1.0 - inputs.predatorDanger) + 0.8 * this.physarumTubes[3]!,        // 3: Capacitor
      2.1 * inputs.noveltyWitness + 0.5 * (1.0 - Math.abs(this.padPos[0])) + 0.6 * this.physarumTubes[4]!, // 4: Wildcard
      1.8 * Math.max(0.0, inputs.socialTreatyTrust) + 1.0 * inputs.structuralIntegrity + 0.6 * this.physarumTubes[5]!, // 5: LongGame
      2.0 * inputs.predatorDanger + 1.4 * inputs.preyOpportunity * inputs.noveltyWitness + 0.6 * this.physarumTubes[6]!, // 6: Jester
    ]);

    const shares = cappedSoftmaxSimplex(rawLogits, 0.48, 0.85);

    // Law 3: Physarum tube update dD_i/dt = (pi_i)^1.35 - 0.45 * D_i (using pi * sqrt(sqrt(pi)) ~ pi^1.25 + linear blend, zero **)
    let domIdx = 0;
    for (let i = 0; i < 7; i++) {
      const pi = shares[i]!;
      const pi125 = pi * Math.sqrt(Math.sqrt(Math.max(0.0, pi)));
      const flux = 0.6 * pi125 + 0.4 * pi * Math.sqrt(Math.max(0.0, pi));
      this.physarumTubes[i] = Math.max(0.01, this.physarumTubes[i]! + dt * (flux - 0.45 * this.physarumTubes[i]!));
      if (pi > shares[domIdx]!) domIdx = i;
    }

    // Operational macro-state & 6-Phase Cold Strike progression
    const zenkaiRecovery = this.previousDanger > 0.65 && inputs.predatorDanger < 0.25 && inputs.structuralIntegrity > 0.4;
    this.previousDanger = inputs.predatorDanger;

    if (zenkaiRecovery) {
      this.operationalState = 'Zenkai';
    } else if (inputs.preyOpportunity > 0.62 && inputs.predatorDanger > 0.30) {
      this.operationalState = 'ColdStrike';
      this.coldStrikeIndex = (this.coldStrikeIndex + 1) % 6;
    } else if (inputs.energyRatio < 0.22) {
      this.operationalState = 'Supernova';
    } else if (inputs.preyOpportunity > 0.72) {
      this.operationalState = 'Raid';
    } else if (inputs.noveltyWitness > 0.68) {
      this.operationalState = 'Gambit';
    } else if (Math.abs(this.padVel[1]) > 0.8) {
      this.operationalState = 'Crossroads';
    } else {
      this.operationalState = 'Stillwater';
    }

    const phase = COLD_STRIKE_PHASES[this.coldStrikeIndex]!;
    const stealthMask = this.operationalState === 'ColdStrike' && (phase === 'Mask' || phase === 'Coil' || phase === 'Vanish');
    const emissionSignature = stealthMask ? 0.14 : (this.operationalState === 'Supernova' ? 0.95 : 0.52);

    // Law 4 & Law 5: Asymmetric seeded timing jitter + Level-2 ToM tactical deflection
    const tomAction = this.computeBoundedTomAction(inputs.predatorDanger - inputs.socialTreatyTrust, 2);
    const jitter = (this.rng.uniform() - 0.5) * 0.18 * shares[6]!; // Jester-modulated unpredictability
    const gain = 0.55 + 0.75 * shares[0]! + (this.operationalState === 'ColdStrike' && phase === 'Breach' ? 0.55 : 0.0);

    const gx = inputs.foodGradient2d[0];
    const gy = inputs.foodGradient2d[1];
    const driveX = tanhDet(gain * gx + 0.25 * tomAction + jitter);
    const driveY = tanhDet(gain * gy - 0.25 * tomAction * inputs.predatorDanger - jitter);

    const cost = Math.min(2.5e-7, 0.002 * this.ledger.value(POOL.ATP));
    if (cost > 0) this.ledger.transfer(POOL.ATP, POOL.HEAT, cost);

    return {
      seatShares: shares,
      dominantSeat: HEPTARCH_SEAT_NAMES[domIdx]!,
      operationalState: this.operationalState,
      coldStrikePhase: phase,
      emissionSignature,
      tomCounterAction: tomAction,
      motorDrive2d: [driveX, driveY],
      padJet: {
        indicatorOnly: true,
        pos: [this.padPos[0], this.padPos[1], this.padPos[2]],
        vel: [this.padVel[0], this.padVel[1], this.padVel[2]],
        acc: [this.padAcc[0], this.padAcc[1], this.padAcc[2]],
        jerk: [this.padJerk[0], this.padJerk[1], this.padJerk[2]],
      },
    };
  }
}

export interface GlitchlingFlawConfig {
  readonly scramblePerm: readonly [number, number, number, number]; // e.g. [2, 0, 3, 1]
  readonly backwardsSigns: readonly [number, number, number, number]; // +1 or -1 per channel
  readonly leakyBias: readonly [number, number, number, number];
  readonly misfireProb: number; // [0..0.35]
}

/**
 * Glitchling Purkinje Cerebellar Forward-Inverse Un-Mirroring Adapter:
 * Learns online strictly from motor efference copy vs proprioceptive re-afference
 * (zero oracle access to `GlitchlingFlawConfig`!) to invert simultaneous `scramble`
 * channel permutations, `backwards` sign inversions, `leaky` bias drift, and `misfire` dropouts.
 */
export class GlitchlingPurkinjeCerebellarAdapter {
  readonly ledger: EnergyLedger;
  readonly rng: RandomStream;
  /** Learned forward plant estimate `y_hat = F * u + b_hat` (`4 x 4` row-major). */
  readonly forwardPlantEst = new Float64Array(16);
  readonly biasEst = new Float64Array(4);
  private prevCleanRealized = new Float64Array(4);

  constructor(ledger: EnergyLedger, seed = 808) {
    this.ledger = ledger;
    this.rng = new RandomStream(seed, DOMAIN.ENTITY, 88, 2, 8);
    for (let i = 0; i < 4; i++) this.forwardPlantEst[i * 4 + i] = 0.5;
  }

  /** Physical environment / body applies the true hidden Glitchling flaws to raw motor command `uRaw`. */
  applyPhysicalFlawedPlant(uRaw: ArrayLike<number>, flaws: GlitchlingFlawConfig): Float64Array {
    const realized = new Float64Array(4);
    for (let outCh = 0; outCh < 4; outCh++) {
      const srcCh = flaws.scramblePerm[outCh]!;
      const sign = flaws.backwardsSigns[outCh]!;
      const leak = flaws.leakyBias[outCh]!;
      const misfire = this.rng.uniform() < flaws.misfireProb;
      const base = sign * uRaw[srcCh]! + leak;
      realized[outCh] = misfire ? 0.15 * this.prevCleanRealized[outCh]! : base;
      this.prevCleanRealized[outCh] = base;
    }
    return realized;
  }

  /** Computes pre-compensated command `uRaw` for desired motor target `target4d` using damped pseudo-inverse of `F_hat`. */
  computeCompensatedCommand(target4d: ArrayLike<number>, dampingLambda = 0.06): Float64Array {
    // Desired net linear part d = target - biasEst; solve (F^T F + lambda I) u = F^T d via 4x4 Gaussian elimination
    const d = new Float64Array(4);
    for (let i = 0; i < 4; i++) d[i] = target4d[i]! - this.biasEst[i]!;

    const a = new Float64Array(16);
    const rhs = new Float64Array(4);
    for (let i = 0; i < 4; i++) {
      let ftD = 0.0;
      for (let k = 0; k < 4; k++) ftD += this.forwardPlantEst[k * 4 + i]! * d[k]!;
      rhs[i] = ftD;
      for (let j = 0; j < 4; j++) {
        let sum = i === j ? dampingLambda : 0.0;
        for (let k = 0; k < 4; k++) sum += this.forwardPlantEst[k * 4 + i]! * this.forwardPlantEst[k * 4 + j]!;
        a[i * 4 + j] = sum;
      }
    }

    // 4x4 partial-pivot Gaussian elimination
    for (let col = 0; col < 4; col++) {
      let piv = col;
      for (let r = col + 1; r < 4; r++) {
        if (Math.abs(a[r * 4 + col]!) > Math.abs(a[piv * 4 + col]!)) piv = r;
      }
      if (piv !== col) {
        for (let c = col; c < 4; c++) {
          const tmp = a[col * 4 + c]!;
          a[col * 4 + c] = a[piv * 4 + c]!;
          a[piv * 4 + c] = tmp;
        }
        const tr = rhs[col]!;
        rhs[col] = rhs[piv]!;
        rhs[piv] = tr;
      }
      const diag = Math.abs(a[col * 4 + col]!) > 1e-9 ? a[col * 4 + col]! : 1e-9;
      for (let r = col + 1; r < 4; r++) {
        const factor = a[r * 4 + col]! / diag;
        for (let c = col; c < 4; c++) a[r * 4 + c] -= factor * a[col * 4 + c]!;
        rhs[r] -= factor * rhs[col]!;
      }
    }

    const u = new Float64Array(4);
    for (let i = 3; i >= 0; i--) {
      let sum = rhs[i]!;
      for (let j = i + 1; j < 4; j++) sum -= a[i * 4 + j]! * u[j]!;
      const diag = Math.abs(a[i * 4 + i]!) > 1e-9 ? a[i * 4 + i]! : 1e-9;
      u[i] = Math.max(-3.0, Math.min(3.0, sum / diag));
    }
    return u;
  }

  /** Online Purkinje climbing-fiber sensory prediction error update (`F_hat`, `b_hat`) from `(uSent, yRealized)`. */
  observeProprioceptionAndAdapt(
    uSent: ArrayLike<number>,
    yRealized: ArrayLike<number>,
    lrPlant = 0.42,
    lrBias = 0.28,
  ): number {
    let uNormSq = 1.0;
    for (let j = 0; j < 4; j++) uNormSq += uSent[j]! * uSent[j]!;

    let errSq = 0.0;
    for (let i = 0; i < 4; i++) {
      let pred = this.biasEst[i]!;
      for (let j = 0; j < 4; j++) pred += this.forwardPlantEst[i * 4 + j]! * uSent[j]!;
      const err = yRealized[i]! - pred;
      errSq += err * err;
      this.biasEst[i] += (lrBias * err) / uNormSq;
      for (let j = 0; j < 4; j++) {
        this.forwardPlantEst[i * 4 + j] += (lrPlant * err * uSent[j]!) / uNormSq;
      }
    }
    const cost = Math.min(1.2e-7, 0.001 * this.ledger.value(POOL.ATP));
    if (cost > 0) this.ledger.transfer(POOL.ATP, POOL.HEAT, cost);
    return Math.sqrt(errSq * 0.25);
  }
}

/**
 * Exact `GF(2^4)` (`x^4 + x + 1 = 0`) Systematic Reed-Solomon `RS[15,11]` Codec
 * + `4 x 15` Block Interleaver (`60` nibbles = `240` bits, correcting ANY contiguous `32`-bit / `8`-nibble burst!).
 */
export class ReedSolomonGf16Neuralese {
  private readonly expTable = new Uint8Array(32);
  private readonly logTable = new Uint8Array(16);
  // Generator g(x) = (x + a^1)(x + a^2)(x + a^3)(x + a^4) = x^4 + g3 x^3 + g2 x^2 + g1 x + g0
  private readonly genCoeffs = new Uint8Array(4); // [g3, g2, g1, g0]

  constructor() {
    let val = 1;
    for (let i = 0; i < 15; i++) {
      this.expTable[i] = val;
      this.expTable[i + 15] = val;
      this.logTable[val] = i;
      val <<= 1;
      if (val & 0x10) val ^= 0x13; // x^4 + x + 1
    }
    this.expTable[30] = this.expTable[0]!;

    // Multiply (x + a^1)(x + a^2)(x + a^3)(x + a^4)
    let poly = [1];
    for (let r = 1; r <= 4; r++) {
      const root = this.expTable[r]!;
      const next = new Array<number>(poly.length + 1).fill(0);
      for (let i = 0; i < poly.length; i++) {
        next[i] ^= poly[i]!;
        next[i + 1] ^= this.gfMul(poly[i]!, root);
      }
      poly = next;
    }
    // poly = [1, g3, g2, g1, g0]
    this.genCoeffs[0] = poly[1]!;
    this.genCoeffs[1] = poly[2]!;
    this.genCoeffs[2] = poly[3]!;
    this.genCoeffs[3] = poly[4]!;
  }

  gfMul(a: number, b: number): number {
    if (a === 0 || b === 0) return 0;
    return this.expTable[this.logTable[a & 0x0f]! + this.logTable[b & 0x0f]!]!;
  }

  gfDiv(a: number, b: number): number {
    if (b === 0) throw new RangeError('GF(16) division by zero');
    if (a === 0) return 0;
    return this.expTable[this.logTable[a & 0x0f]! + 15 - this.logTable[b & 0x0f]!]!;
  }

  /** Encodes 11 message nibbles (`0..15`) into a 15-nibble systematic `RS[15,11]` codeword. */
  encodeBlock11To15(msg11: Uint8Array): Uint8Array {
    if (msg11.length !== 11) throw new RangeError('RS[15,11] expects 11 nibbles');
    const rem = new Uint8Array(4);
    for (let i = 0; i < 11; i++) {
      const feedback = (msg11[i]! & 0x0f) ^ rem[0]!;
      rem[0] = rem[1]! ^ this.gfMul(this.genCoeffs[0]!, feedback);
      rem[1] = rem[2]! ^ this.gfMul(this.genCoeffs[1]!, feedback);
      rem[2] = rem[3]! ^ this.gfMul(this.genCoeffs[2]!, feedback);
      rem[3] = this.gfMul(this.genCoeffs[3]!, feedback);
    }
    const cw = new Uint8Array(15);
    for (let i = 0; i < 11; i++) cw[i] = msg11[i]! & 0x0f;
    for (let i = 0; i < 4; i++) cw[11 + i] = rem[i]!;
    return cw;
  }

  private computeSyndromes(cw15: Uint8Array): Uint8Array {
    const syn = new Uint8Array(4);
    for (let j = 0; j < 4; j++) {
      const root = this.expTable[j + 1]!;
      let acc = 0;
      for (let i = 0; i < 15; i++) {
        acc = this.gfMul(acc, root) ^ (cw15[i]! & 0x0f);
      }
      syn[j] = acc;
    }
    return syn;
  }

  /** Decodes a 15-nibble received block, correcting up to `t = 2` arbitrary nibble errors exactly. */
  decodeBlock15To11(rx15: Uint8Array): { message11: Uint8Array; correctedSymbols: number; uncorrectable: boolean } {
    const cw = new Uint8Array(15);
    for (let i = 0; i < 15; i++) cw[i] = rx15[i]! & 0x0f;

    const s = this.computeSyndromes(cw);
    if (s[0] === 0 && s[1] === 0 && s[2] === 0 && s[3] === 0) {
      return { message11: cw.slice(0, 11), correctedSymbols: 0, uncorrectable: false };
    }

    const s0 = s[0]!;
    const s1 = s[1]!;
    const s2 = s[2]!;
    const s3 = s[3]!;
    // Determinant Delta = S0 * S2 + S1^2 for t=2 PGZ algebraic decoder
    const delta = this.gfMul(s0, s2) ^ this.gfMul(s1, s1);

    if (delta === 0) {
      // Single-error candidate: X1 = S1 / S0 = alpha^p1
      if (s0 === 0) {
        return { message11: cw.slice(0, 11), correctedSymbols: 0, uncorrectable: true };
      }
      const x1 = this.gfDiv(s1, s0);
      if (x1 === 0) {
        return { message11: cw.slice(0, 11), correctedSymbols: 0, uncorrectable: true };
      }
      const p1 = this.logTable[x1]!;
      const idx1 = 14 - p1;
      const e1 = this.gfDiv(s0, x1);
      cw[idx1] ^= e1;
      const post = this.computeSyndromes(cw);
      const ok = post[0] === 0 && post[1] === 0 && post[2] === 0 && post[3] === 0;
      return { message11: cw.slice(0, 11), correctedSymbols: ok ? 1 : 0, uncorrectable: !ok };
    }

    // Two-error PGZ solution: sigma1 = (S0*S3 + S1*S2)/Delta, sigma2 = (S1*S3 + S2^2)/Delta
    const sigma1 = this.gfDiv(this.gfMul(s0, s3) ^ this.gfMul(s1, s2), delta);
    const sigma2 = this.gfDiv(this.gfMul(s1, s3) ^ this.gfMul(s2, s2), delta);

    // Chien search over powers p in 0..14 (X = alpha^p, X^-1 = alpha^(15-p))
    const rootsP: number[] = [];
    for (let p = 0; p < 15; p++) {
      const invX = this.expTable[(15 - p) % 15]!;
      const invX2 = this.gfMul(invX, invX);
      const val = 1 ^ this.gfMul(sigma1, invX) ^ this.gfMul(sigma2, invX2);
      if (val === 0) rootsP.push(p);
    }

    if (rootsP.length !== 2) {
      return { message11: cw.slice(0, 11), correctedSymbols: 0, uncorrectable: true };
    }

    const p1 = rootsP[0]!;
    const p2 = rootsP[1]!;
    const x1 = this.expTable[p1]!;
    const x2 = this.expTable[p2]!;
    const xDiff = x1 ^ x2;
    const e1 = this.gfDiv(this.gfMul(s0, x2) ^ s1, this.gfMul(x1, xDiff));
    const e2 = this.gfDiv(this.gfMul(s0, x1) ^ s1, this.gfMul(x2, xDiff));

    cw[14 - p1] ^= e1;
    cw[14 - p2] ^= e2;
    const post = this.computeSyndromes(cw);
    const ok = post[0] === 0 && post[1] === 0 && post[2] === 0 && post[3] === 0;
    return { message11: cw.slice(0, 11), correctedSymbols: ok ? 2 : 0, uncorrectable: !ok };
  }

  /**
   * Interleaves 4 `RS[15,11]` blocks (`11` signed `[-1, 1]` Neuralese vector coordinates quantized to 16-bit = 44 nibbles)
   * into a `60`-nibble (`240`-bit) burst-proof packet surviving ANY contiguous `32`-bit (`8`-nibble) channel wipe!
   */
  encodeInterleavedVector11(vec11: ArrayLike<number>): Uint8Array {
    const raw44 = new Uint8Array(44);
    for (let i = 0; i < 11; i++) {
      const clamped = Math.max(-1.0, Math.min(1.0, i < vec11.length ? vec11[i]! : 0.0));
      const u16 = Math.round(((clamped + 1.0) * 0.5) * 65535);
      raw44[i * 4] = (u16 >>> 12) & 0x0f;
      raw44[i * 4 + 1] = (u16 >>> 8) & 0x0f;
      raw44[i * 4 + 2] = (u16 >>> 4) & 0x0f;
      raw44[i * 4 + 3] = u16 & 0x0f;
    }

    const blocks: Uint8Array[] = [];
    for (let b = 0; b < 4; b++) {
      const slice = new Uint8Array(11);
      for (let k = 0; k < 11; k++) slice[k] = raw44[b * 11 + k]!;
      blocks.push(this.encodeBlock11To15(slice));
    }

    // Column-interleave: packet[col * 4 + b] = blocks[b][col]
    const packet60 = new Uint8Array(60);
    for (let col = 0; col < 15; col++) {
      for (let b = 0; b < 4; b++) {
        packet60[col * 4 + b] = blocks[b]![col]!;
      }
    }
    return packet60;
  }

  decodeInterleavedVector11(packet60: Uint8Array): {
    vector11: Float64Array;
    totalCorrectedNibbles: number;
    uncorrectableBlocks: number;
  } {
    const raw44 = new Uint8Array(44);
    let totalCorr = 0;
    let uncorr = 0;

    for (let b = 0; b < 4; b++) {
      const rx = new Uint8Array(15);
      for (let col = 0; col < 15; col++) rx[col] = packet60[col * 4 + b]!;
      const dec = this.decodeBlock15To11(rx);
      totalCorr += dec.correctedSymbols;
      if (dec.uncorrectable) uncorr++;
      for (let k = 0; k < 11; k++) raw44[b * 11 + k] = dec.message11[k]!;
    }

    const vec = new Float64Array(11);
    for (let i = 0; i < 11; i++) {
      const u16 =
        ((raw44[i * 4]! & 0x0f) << 12) |
        ((raw44[i * 4 + 1]! & 0x0f) << 8) |
        ((raw44[i * 4 + 2]! & 0x0f) << 4) |
        (raw44[i * 4 + 3]! & 0x0f);
      vec[i] = (u16 / 65535.0) * 2.0 - 1.0;
    }
    return { vector11: vec, totalCorrectedNibbles: totalCorr, uncorrectableBlocks: uncorr };
  }
}
