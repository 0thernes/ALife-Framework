import { EnergyLedger, POOL } from './ledger.ts';
import { expm1Det, sigmoidDet } from '../core/math.ts';

export const GARCIA_VERSION = 1;
export const GARCIA_FLAVOR_COUNT = 4;
export const GARCIA_SLOTS = 32;

export const GARCIA = Object.freeze({
  VERSION: 0,
  INITIALIZED: 1,
  ELAPSED: 2,
  LESION_BITS: 3,
  // 4..7: slow gustatory eligibility traces per flavor [0, 1]
  TRACE_BASE: 4,
  // 8..11: familiarity / safe-exposure weights (latent inhibition) [0, 1]
  FAMILIARITY_BASE: 8,
  // 12..15: learned conditioned taste aversion weights [0, 1]
  AVERSION_BASE: 12,
  // 16..19: two-stage GI delay pipeline (stage1: lumen, stage2: portal/serosal)
  TOXIN_LUMEN: 16,
  TOXIN_PORTAL: 17,
  VISCERAL_NAUSEA: 18,
  PEAK_NAUSEA: 19,
  ATP_SPENT_KJ: 20,
  TOTAL_SAMPLED_BOUTS: 21,
  TOTAL_REJECTED_BOUTS: 22,
  // 23..26: cumulative ingested energy/mass per flavor
  INGESTED_BASE: 23,
  // 27..30: rejected bout count per flavor
  REJECTED_BASE: 27,
  STEPS: 31,
});

export const GARCIA_LESIONS = Object.freeze(['trace', 'areaPostrema'] as const);
export type GarciaLesion = typeof GARCIA_LESIONS[number];

export const GARCIA_PARAMETERS = Object.freeze({
  traceTauSeconds: 720,
  familiarityGain: 0.55,
  familiarityDecayTauSeconds: 7200,
  giStageTauSeconds: 180, // Two-stage gamma delay peaks at ~180-360s, bridging >=300s visceral lag
  nauseaDecayTauSeconds: 90,
  nauseaSensitivity: 4.5,
  learningRate: 0.085,
  aversionDecayTauSeconds: 86400,
  aversionMidpoint: 0.28,
  aversionSlope: 18.0,
  traceMaintenanceKjPerSec: 1e-7,
  plasticityKjPerUnit: 2e-5,
  emesisAtpKjPerToxinUnit: 5e-5,
});

/**
 * M017: Single-trial Conditioned Taste Aversion (Garcia visceral trace).
 * Bridges >= 300 s GI transit delay between oral flavor sampling and visceral malaise,
 * exhibiting latent inhibition for familiar safe flavors and single-trial avoidance for novel ones.
 */
export class GarciaAversion {
  readonly ledger: EnergyLedger;
  readonly state: Float64Array;

  constructor(ledger: EnergyLedger, state: Float64Array) {
    if (state.length !== GARCIA_SLOTS) throw new RangeError(`GarciaAversion requires ${GARCIA_SLOTS} slots`);
    this.ledger = ledger;
    this.state = state;
  }

  initialize(): void {
    this.ledger.assertValid();
    this.state.fill(0);
    this.state[GARCIA.VERSION] = GARCIA_VERSION;
    this.state[GARCIA.INITIALIZED] = 1;
  }

  setLesion(name: GarciaLesion, enabled: boolean): void {
    const bit = GARCIA_LESIONS.indexOf(name);
    if (bit < 0 || typeof enabled !== 'boolean') throw new RangeError('Unknown Garcia lesion');
    const mask = 1 << bit;
    this.state[GARCIA.LESION_BITS] = enabled ? (this.state[GARCIA.LESION_BITS] | mask) : (this.state[GARCIA.LESION_BITS] & ~mask);
  }

  private lesioned(bit: number): boolean {
    return (this.state[GARCIA.LESION_BITS] & (1 << bit)) !== 0;
  }

  /** Computes continuous acceptance factor in [0, 1] for an offered flavor channel (0..3). */
  acceptance(flavor: number): number {
    if (!Number.isInteger(flavor) || flavor < 0 || flavor >= GARCIA_FLAVOR_COUNT) {
      throw new RangeError('Invalid flavor index');
    }
    this.assertValid();
    const aversion = this.state[GARCIA.AVERSION_BASE + flavor];
    const P = GARCIA_PARAMETERS;
    const rejectProb = sigmoidDet(P.aversionSlope * (aversion - P.aversionMidpoint));
    const baseReject = sigmoidDet(-P.aversionSlope * P.aversionMidpoint);
    const normalizedReject = Math.min(1, Math.max(0, (rejectProb - baseReject) / (1 - baseReject)));
    return 1 - normalizedReject;
  }

  /**
   * Oral taste + ingestion bout from POOL.PATCH -> POOL.GUT.
   * Returns actual energy ingested (kJ). Novel flavors leave a strong slow eligibility trace;
   * pre-exposed safe flavors exhibit latent inhibition via familiarity gating.
   */
  ingestBout(flavor: number, requestedKj: number, hiddenToxinDose = 0): number {
    if (!Number.isInteger(flavor) || flavor < 0 || flavor >= GARCIA_FLAVOR_COUNT) throw new RangeError('Invalid flavor index');
    if (!Number.isFinite(requestedKj) || requestedKj < 0 || !Number.isFinite(hiddenToxinDose) || hiddenToxinDose < 0) {
      throw new RangeError('Invalid bout energy or toxin dose');
    }
    this.assertValid();
    const s = this.state;
    const P = GARCIA_PARAMETERS;
    s[GARCIA.TOTAL_SAMPLED_BOUTS] += 1;
    const accept = this.acceptance(flavor);
    if (accept < 0.15) {
      s[GARCIA.TOTAL_REJECTED_BOUTS] += 1;
      s[GARCIA.REJECTED_BASE + flavor] += 1;
    }
    const desiredKj = requestedKj * accept;
    const ingestedKj = desiredKj > 0 ? this.ledger.transfer(POOL.PATCH, POOL.GUT, desiredKj) : 0;
    s[GARCIA.INGESTED_BASE + flavor] += ingestedKj;

    if (ingestedKj > 0 || requestedKj > 0) {
      const familiarity = s[GARCIA.FAMILIARITY_BASE + flavor];
      const novelty = 1 - familiarity;
      const noveltyGate = novelty * novelty;
      if (!this.lesioned(0)) {
        const boost = noveltyGate * Math.min(1, 0.25 + 0.75 * accept);
        s[GARCIA.TRACE_BASE + flavor] = Math.min(1, Math.max(s[GARCIA.TRACE_BASE + flavor] * noveltyGate, boost));
      }
      if (accept >= 0.5 && hiddenToxinDose === 0) {
        s[GARCIA.FAMILIARITY_BASE + flavor] = Math.min(1, familiarity + P.familiarityGain * (1 - familiarity));
      }
    }
    if (hiddenToxinDose > 0 && accept > 0) {
      s[GARCIA.TOXIN_LUMEN] += hiddenToxinDose * accept;
    }
    return ingestedKj;
  }

  /** Direct visceral malaise injection (e.g., delayed LiCl / radiation / exogenous toxin arrival). */
  induceVisceralMalaise(intensity: number): void {
    if (!Number.isFinite(intensity) || intensity < 0 || intensity > 10) throw new RangeError('Invalid malaise intensity');
    this.assertValid();
    if (!this.lesioned(1)) {
      this.state[GARCIA.VISCERAL_NAUSEA] = Math.min(1, this.state[GARCIA.VISCERAL_NAUSEA] + intensity);
      this.state[GARCIA.PEAK_NAUSEA] = Math.max(this.state[GARCIA.PEAK_NAUSEA], this.state[GARCIA.VISCERAL_NAUSEA]);
    }
  }

  step(dt: number): void {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 120) throw new RangeError('Garcia step dt must be in (0, 120]');
    this.assertValid();
    const substeps = Math.max(1, Math.ceil(dt));
    const h = dt / substeps;
    for (let i = 0; i < substeps; i++) this.microstep(h);
  }

  private microstep(dt: number): void {
    const s = this.state;
    const P = GARCIA_PARAMETERS;
    s[GARCIA.ELAPSED] += dt;

    // Pay metabolic trace-maintenance cost from ATP -> HEAT
    let activeTraceSum = 0;
    for (let k = 0; k < GARCIA_FLAVOR_COUNT; k++) activeTraceSum += s[GARCIA.TRACE_BASE + k];
    if (activeTraceSum > 1e-9) {
      const paid = this.ledger.transfer(POOL.ATP, POOL.HEAT, P.traceMaintenanceKjPerSec * activeTraceSum * dt);
      s[GARCIA.ATP_SPENT_KJ] += paid;
    }
    const atpFunded = this.ledger.value(POOL.ATP) > 1e-7;

    // Two-stage GI transit delay (lumen -> portal -> visceral area postrema)
    const giAlpha = -expm1Det(-dt / P.giStageTauSeconds);
    const movedToPortal = s[GARCIA.TOXIN_LUMEN] * giAlpha;
    s[GARCIA.TOXIN_LUMEN] = Math.max(0, s[GARCIA.TOXIN_LUMEN] - movedToPortal);
    const absorbedToxin = s[GARCIA.TOXIN_PORTAL] * giAlpha;
    s[GARCIA.TOXIN_PORTAL] = Math.max(0, s[GARCIA.TOXIN_PORTAL] + movedToPortal - absorbedToxin);

    if (absorbedToxin > 0) {
      const detoxPaid = this.ledger.transfer(POOL.ATP, POOL.HEAT, absorbedToxin * P.emesisAtpKjPerToxinUnit);
      s[GARCIA.ATP_SPENT_KJ] += detoxPaid;
      if (!this.lesioned(1)) {
        const nauseaDrive = P.nauseaSensitivity * absorbedToxin;
        s[GARCIA.VISCERAL_NAUSEA] = Math.min(1, s[GARCIA.VISCERAL_NAUSEA] + nauseaDrive);
      }
    }

    const nausea = this.lesioned(1) ? 0 : s[GARCIA.VISCERAL_NAUSEA];
    s[GARCIA.PEAK_NAUSEA] = Math.max(s[GARCIA.PEAK_NAUSEA], nausea);

    // Associative plasticity coupling active gustatory trace (already novelty-gated at ingestion) with visceral nausea
    if (nausea > 0.02 && !this.lesioned(0) && atpFunded) {
      for (let k = 0; k < GARCIA_FLAVOR_COUNT; k++) {
        const effectiveEligibility = s[GARCIA.TRACE_BASE + k];
        if (effectiveEligibility > 1e-4) {
          const current = s[GARCIA.AVERSION_BASE + k];
          const requestedDelta = Math.min(1 - current, P.learningRate * effectiveEligibility * nausea * dt);
          if (requestedDelta > 0) {
            const neededKj = requestedDelta * P.plasticityKjPerUnit;
            const paidKj = this.ledger.transfer(POOL.ATP, POOL.HEAT, neededKj);
            s[GARCIA.ATP_SPENT_KJ] += paidKj;
            const fundedFraction = neededKj > 0 ? Math.min(1, paidKj / neededKj) : 1;
            s[GARCIA.AVERSION_BASE + k] = Math.min(1, current + requestedDelta * fundedFraction);
          }
        }
      }
    }

    // Exponential decay of traces, nausea, familiarity, and aversion
    const traceRetention = 1 + expm1Det(this.lesioned(0) ? -dt / 5 : -dt / P.traceTauSeconds);
    const famRetention = 1 + expm1Det(-dt / P.familiarityDecayTauSeconds);
    const avRetention = 1 + expm1Det(-dt / P.aversionDecayTauSeconds);
    const nauseaRetention = 1 + expm1Det(-dt / P.nauseaDecayTauSeconds);

    for (let k = 0; k < GARCIA_FLAVOR_COUNT; k++) {
      s[GARCIA.TRACE_BASE + k] *= atpFunded ? traceRetention : (1 + expm1Det(-dt / 10));
      s[GARCIA.FAMILIARITY_BASE + k] *= famRetention;
      s[GARCIA.AVERSION_BASE + k] *= avRetention;
    }
    s[GARCIA.VISCERAL_NAUSEA] *= nauseaRetention;
    s[GARCIA.STEPS] += 1;
  }

  assertValid(): void {
    this.ledger.assertValid();
    const s = this.state;
    if (s[GARCIA.INITIALIZED] !== 1 || s[GARCIA.VERSION] !== GARCIA_VERSION) {
      throw new Error('Uninitialized or unsupported GarciaAversion state');
    }
    for (let i = 0; i < s.length; i++) {
      if (!Number.isFinite(s[i]) || s[i] < 0) throw new Error('Nonfinite or negative GarciaAversion slot');
    }
    if (!Number.isInteger(s[GARCIA.LESION_BITS]) || s[GARCIA.LESION_BITS] > 3) {
      throw new Error('Invalid GarciaAversion lesion mask');
    }
    for (let k = 0; k < GARCIA_FLAVOR_COUNT; k++) {
      if (s[GARCIA.TRACE_BASE + k] > 1 || s[GARCIA.FAMILIARITY_BASE + k] > 1 || s[GARCIA.AVERSION_BASE + k] > 1) {
        throw new Error('GarciaAversion normalized trace/weight out of [0, 1]');
      }
    }
    if (s[GARCIA.VISCERAL_NAUSEA] > 1 || s[GARCIA.PEAK_NAUSEA] > 1) {
      throw new Error('GarciaAversion nausea signal out of [0, 1]');
    }
  }
}
