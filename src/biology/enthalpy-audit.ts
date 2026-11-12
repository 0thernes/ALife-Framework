import { EnergyLedger, POOL } from './ledger.ts';
import { expm1Det, sigmoidDet } from '../core/math.ts';
import { DIGESTION_KM, DIGESTION_VMAX, michaelisRemaining } from './metabolism.ts';

export const ENTHALPY_AUDIT_VERSION = 1;
export const ENTHALPY_SOURCE_COUNT = 4;
export const ENTHALPY_AUDIT_SLOTS = 32;

export const EAUDIT = Object.freeze({
  VERSION: 0,
  INITIALIZED: 1,
  ELAPSED: 2,
  LESION_BITS: 3,
  ACTIVE_SOURCE: 4,
  BOUT_VOLUME_UNITS: 5,
  BOUT_GUT_START_KJ: 6,
  BOUT_BLOOD_REALIZED_KJ: 7,
  BOUT_ELAPSED: 8,
  ATP_SPENT_KJ: 9,
  TOTAL_BOUTS: 10,
  DECOY_CHOICES: 11,
  // 12..15: innate oral hedonic sweetness per source [0, 1]
  ORAL_BASE: 12,
  // 16..19: post-ingestive hepatic-portal enthalpic value estimate (kJ per unit volume)
  METABOLIC_BASE: 16,
  // 20..23: post-ingestive confidence / bout exposure count per source
  CONFIDENCE_BASE: 20,
  // 24..27: cumulative volume consumed per source
  VOLUME_BASE: 24,
  // 28..31: cumulative realized blood enthalpy per source (kJ)
  YIELD_BASE: 28,
});

export const ENTHALPY_LESIONS = Object.freeze(['portalVagal', 'oralOnly'] as const);
export type EnthalpyLesion = typeof ENTHALPY_LESIONS[number];

export const ENTHALPY_AUDIT_PARAMETERS = Object.freeze({
  referenceKjPerUnit: 0.01,
  postIngestiveLearningRate: 0.85,
  confidencePerBout: 0.65,
  postIngestiveMaxWeight: 0.94,
  choiceInverseTemp: 14.0,
  portalSensorAtpKjPerSec: 1e-7,
  updateAtpKj: 5e-6,
  boutAuditDurationSeconds: 15.0,
});

/**
 * M018: Post-Ingestive Enthalpy Audit.
 * Reconciles innate oral sweetness cues against realized E_gut -> E_blood enthalpic uptake
 * via portal-vagal nutrient sensing, rejecting 0-kJ sweet decoys within <= 3 bouts.
 */
export class EnthalpyAudit {
  readonly ledger: EnergyLedger;
  readonly state: Float64Array;

  constructor(ledger: EnergyLedger, state: Float64Array) {
    if (state.length !== ENTHALPY_AUDIT_SLOTS) throw new RangeError(`EnthalpyAudit requires ${ENTHALPY_AUDIT_SLOTS} slots`);
    this.ledger = ledger;
    this.state = state;
  }

  initialize(oralSweetness: readonly number[] = [0.90, 0.30, 0.50, 0.20]): void {
    if (oralSweetness.length !== ENTHALPY_SOURCE_COUNT) throw new RangeError('Expected 4 oral sweetness priors');
    this.ledger.assertValid();
    this.state.fill(0);
    this.state[EAUDIT.VERSION] = ENTHALPY_AUDIT_VERSION;
    this.state[EAUDIT.INITIALIZED] = 1;
    this.state[EAUDIT.ACTIVE_SOURCE] = -1;
    for (let i = 0; i < ENTHALPY_SOURCE_COUNT; i++) {
      const v = oralSweetness[i]!;
      if (!Number.isFinite(v) || v < 0 || v > 1) throw new RangeError('Oral sweetness must be in [0, 1]');
      this.state[EAUDIT.ORAL_BASE + i] = v;
      // Optimistic prior proportional to oral cue until post-ingestive audit updates it
      this.state[EAUDIT.METABOLIC_BASE + i] = v * ENTHALPY_AUDIT_PARAMETERS.referenceKjPerUnit;
    }
  }

  setLesion(name: EnthalpyLesion, enabled: boolean): void {
    const bit = ENTHALPY_LESIONS.indexOf(name);
    if (bit < 0 || typeof enabled !== 'boolean') throw new RangeError('Unknown EnthalpyAudit lesion');
    const mask = 1 << bit;
    this.state[EAUDIT.LESION_BITS] = enabled ? (this.state[EAUDIT.LESION_BITS] | mask) : (this.state[EAUDIT.LESION_BITS] & ~mask);
  }

  private lesioned(bit: number): boolean {
    return (this.state[EAUDIT.LESION_BITS] & (1 << bit)) !== 0;
  }

  /** Integrated utility combining oral sweetness and learned post-ingestive enthalpy. */
  utility(source: number): number {
    if (!Number.isInteger(source) || source < 0 || source >= ENTHALPY_SOURCE_COUNT) throw new RangeError('Invalid source index');
    const s = this.state;
    const P = ENTHALPY_AUDIT_PARAMETERS;
    const oral = s[EAUDIT.ORAL_BASE + source];
    if (this.lesioned(1)) return oral;
    const conf = s[EAUDIT.CONFIDENCE_BASE + source];
    const metabolicNorm = Math.min(2, s[EAUDIT.METABOLIC_BASE + source] / P.referenceKjPerUnit);
    const wPost = P.postIngestiveMaxWeight * conf;
    return (1 - wPost) * oral + wPost * metabolicNorm;
  }

  /** Continuous preference probability of source A over source B in [0, 1]. */
  preferenceProbability(sourceA: number, sourceB: number): number {
    this.assertValid();
    const uA = this.utility(sourceA);
    const uB = this.utility(sourceB);
    return sigmoidDet(ENTHALPY_AUDIT_PARAMETERS.choiceInverseTemp * (uA - uB));
  }

  /**
   * Executes a discrete feeding bout on a chosen source with declared volume (units)
   * and true caloric density (kJ/unit, e.g. 0 for non-nutritive sweet decoy, 0.01 for dull nutritive food),
   * integrating E_gut -> E_blood absorption over the post-ingestive audit window and updating portal RPE.
   */
  executeFeedingBout(source: number, volumeUnits: number, trueKjPerUnit: number, isDecoy = false): {
    ingestedKj: number;
    realizedBloodKj: number;
    updatedMetabolicEstimate: number;
  } {
    if (!Number.isInteger(source) || source < 0 || source >= ENTHALPY_SOURCE_COUNT) throw new RangeError('Invalid source index');
    if (!Number.isFinite(volumeUnits) || volumeUnits <= 0 || !Number.isFinite(trueKjPerUnit) || trueKjPerUnit < 0) {
      throw new RangeError('Invalid bout volume or caloric density');
    }
    this.assertValid();
    const s = this.state;
    const P = ENTHALPY_AUDIT_PARAMETERS;

    const gutBeforeIngestion = this.ledger.value(POOL.GUT);
    const requestedKj = volumeUnits * trueKjPerUnit;
    const ingestedKj = requestedKj > 0 ? this.ledger.transfer(POOL.PATCH, POOL.GUT, requestedKj) : 0;

    s[EAUDIT.ACTIVE_SOURCE] = source;
    s[EAUDIT.BOUT_VOLUME_UNITS] = volumeUnits;
    s[EAUDIT.BOUT_GUT_START_KJ] = gutBeforeIngestion;
    s[EAUDIT.BOUT_BLOOD_REALIZED_KJ] = 0;
    s[EAUDIT.BOUT_ELAPSED] = 0;
    s[EAUDIT.TOTAL_BOUTS] += 1;
    if (isDecoy) s[EAUDIT.DECOY_CHOICES] += 1;
    s[EAUDIT.VOLUME_BASE + source] += volumeUnits;

    // Advance post-ingestive digestion & portal-vagal enthalpy sensing in 0.5s substeps
    const substeps = 30;
    const dt = P.boutAuditDurationSeconds / substeps;
    for (let step = 0; step < substeps; step++) {
      this.stepDigestionAndSense(dt);
    }

    const realizedBloodKj = s[EAUDIT.BOUT_BLOOD_REALIZED_KJ];
    this.commitPostIngestiveUpdate();
    return {
      ingestedKj,
      realizedBloodKj,
      updatedMetabolicEstimate: s[EAUDIT.METABOLIC_BASE + source],
    };
  }

  /**
   * Starts an asynchronous real-time feeding bout whose post-absorptive enthalpy audit
   * integrates naturally across subsequent `stepDigestionAndSense(dt, true)` frames without fast-forwarding.
   */
  beginFeedingBout(source: number, volumeUnits: number, trueKjPerUnit: number, isDecoy = false): number {
    if (!Number.isInteger(source) || source < 0 || source >= ENTHALPY_SOURCE_COUNT) throw new RangeError('Invalid source index');
    if (!Number.isFinite(volumeUnits) || volumeUnits <= 0 || !Number.isFinite(trueKjPerUnit) || trueKjPerUnit < 0) {
      throw new RangeError('Invalid bout volume or caloric density');
    }
    this.assertValid();
    const s = this.state;
    if (s[EAUDIT.ACTIVE_SOURCE] >= 0) {
      return 0; // Previous post-absorptive portal audit window still integrating
    }
    const gutBeforeIngestion = this.ledger.value(POOL.GUT);
    const requestedKj = volumeUnits * trueKjPerUnit;
    const ingestedKj = requestedKj > 0 ? this.ledger.transfer(POOL.PATCH, POOL.GUT, requestedKj) : 0;

    s[EAUDIT.ACTIVE_SOURCE] = source;
    s[EAUDIT.BOUT_VOLUME_UNITS] = volumeUnits;
    s[EAUDIT.BOUT_GUT_START_KJ] = gutBeforeIngestion;
    s[EAUDIT.BOUT_BLOOD_REALIZED_KJ] = 0;
    s[EAUDIT.BOUT_ELAPSED] = 0;
    s[EAUDIT.TOTAL_BOUTS] += 1;
    if (isDecoy) s[EAUDIT.DECOY_CHOICES] += 1;
    s[EAUDIT.VOLUME_BASE + source] += volumeUnits;
    return ingestedKj;
  }

  /** Step gut->blood absorption and portal enthalpy integration for dt seconds. */
  stepDigestionAndSense(dt: number, autoCommitWhenWindowElapsed = false): number {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 5) throw new RangeError('Invalid enthalpy audit dt');
    this.assertValid();
    const s = this.state;
    const P = ENTHALPY_AUDIT_PARAMETERS;
    s[EAUDIT.ELAPSED] += dt;

    const sensorPaid = this.ledger.transfer(POOL.ATP, POOL.HEAT, P.portalSensorAtpKjPerSec * dt);
    s[EAUDIT.ATP_SPENT_KJ] += sensorPaid;

    const gut = this.ledger.value(POOL.GUT);
    const vmax = DIGESTION_VMAX / (1 + this.ledger.value(POOL.ATP) / 0.03);
    const remaining = michaelisRemaining(gut, dt, vmax, DIGESTION_KM);
    const absorbedKj = this.ledger.transfer(POOL.GUT, POOL.BLOOD, Math.min(vmax * dt, gut - remaining));

    if (s[EAUDIT.ACTIVE_SOURCE] >= 0) {
      s[EAUDIT.BOUT_BLOOD_REALIZED_KJ] += absorbedKj;
      s[EAUDIT.BOUT_ELAPSED] += dt;
      s[EAUDIT.YIELD_BASE + s[EAUDIT.ACTIVE_SOURCE]] += absorbedKj;
      if (autoCommitWhenWindowElapsed && s[EAUDIT.BOUT_ELAPSED] >= P.boutAuditDurationSeconds) {
        this.commitPostIngestiveUpdate();
      }
    }
    return absorbedKj;
  }

  commitPostIngestiveUpdate(): void {
    this.assertValid();
    const s = this.state;
    const P = ENTHALPY_AUDIT_PARAMETERS;
    const source = s[EAUDIT.ACTIVE_SOURCE];
    if (source < 0) return;

    if (!this.lesioned(0) && s[EAUDIT.BOUT_VOLUME_UNITS] > 0) {
      const paid = this.ledger.transfer(POOL.ATP, POOL.HEAT, P.updateAtpKj);
      s[EAUDIT.ATP_SPENT_KJ] += paid;
      const funded = P.updateAtpKj > 0 ? Math.min(1, paid / P.updateAtpKj) : 1;
      if (funded > 0) {
        // Exact First-Law enthalpy attributable to this bout: (absorbed to blood) + (GUT_end - GUT_before_ingest)
        const netBoutEnthalpyKj = Math.max(0, s[EAUDIT.BOUT_BLOOD_REALIZED_KJ] + this.ledger.value(POOL.GUT) - s[EAUDIT.BOUT_GUT_START_KJ]);
        const realizedDensity = netBoutEnthalpyKj / s[EAUDIT.BOUT_VOLUME_UNITS];
        const prevEstimate = s[EAUDIT.METABOLIC_BASE + source];
        const alpha = P.postIngestiveLearningRate * funded;
        s[EAUDIT.METABOLIC_BASE + source] = Math.max(0, prevEstimate + alpha * (realizedDensity - prevEstimate));
        const prevConf = s[EAUDIT.CONFIDENCE_BASE + source];
        s[EAUDIT.CONFIDENCE_BASE + source] = Math.min(1, prevConf + (1 - prevConf) * (1 + expm1Det(-P.confidencePerBout * funded) === 1 ? P.confidencePerBout * funded : -expm1Det(-P.confidencePerBout * funded)));
      }
    }
    s[EAUDIT.ACTIVE_SOURCE] = -1;
    s[EAUDIT.BOUT_VOLUME_UNITS] = 0;
  }

  assertValid(): void {
    this.ledger.assertValid();
    const s = this.state;
    if (s[EAUDIT.INITIALIZED] !== 1 || s[EAUDIT.VERSION] !== ENTHALPY_AUDIT_VERSION) {
      throw new Error('Uninitialized or unsupported EnthalpyAudit state');
    }
    for (let i = 0; i < s.length; i++) {
      if (!Number.isFinite(s[i])) throw new Error('Nonfinite EnthalpyAudit slot');
      if (i !== EAUDIT.ACTIVE_SOURCE && s[i] < 0) throw new Error('Negative EnthalpyAudit slot');
    }
    if (!Number.isInteger(s[EAUDIT.ACTIVE_SOURCE]) || s[EAUDIT.ACTIVE_SOURCE] < -1 || s[EAUDIT.ACTIVE_SOURCE] >= ENTHALPY_SOURCE_COUNT) {
      throw new Error('Invalid EnthalpyAudit active source');
    }
    if (!Number.isInteger(s[EAUDIT.LESION_BITS]) || s[EAUDIT.LESION_BITS] > 3) {
      throw new Error('Invalid EnthalpyAudit lesion mask');
    }
    for (let i = 0; i < ENTHALPY_SOURCE_COUNT; i++) {
      if (s[EAUDIT.ORAL_BASE + i] > 1 || s[EAUDIT.CONFIDENCE_BASE + i] > 1) {
        throw new Error('EnthalpyAudit bounded slot out of [0, 1]');
      }
    }
  }
}
