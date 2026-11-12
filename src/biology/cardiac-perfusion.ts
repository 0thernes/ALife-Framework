import { EnergyLedger, POOL } from './ledger.ts';
import { expDet, expm1Det, logDet, sinDet } from '../core/math.ts';

export const PERFUSION_VERSION = 1;
export const PERFUSION_SLOTS = 40;

export const PERF = Object.freeze({
  VERSION: 0,
  INITIALIZED: 1,
  ELAPSED: 2,
  LESION_BITS: 3,
  AMBIENT_PO2_MMHG: 4,
  ALVEOLAR_PO2_MMHG: 5,
  ARTERIAL_PO2_MMHG: 6,
  TISSUE_PO2_MMHG: 7,
  ARTERIAL_PCO2_MMHG: 8,
  ARTERIAL_PH: 9,
  HEART_RATE_HZ: 10,
  STROKE_VOLUME_ML: 11,
  CARDIAC_OUTPUT_ML_S: 12,
  VENT_RATE_HZ: 13,
  TIDAL_VOLUME_ML: 14,
  MINUTE_VENT_ML_S: 15,
  BASELINE_VENT_ML_S: 16,
  CARDIAC_PHASE_RAD: 17,
  VENT_PHASE_RAD: 18,
  CAROTID_DRIVE: 19,
  CENTRAL_CO2_DRIVE: 20,
  MYOCARDIAL_SIGNAL: 21,
  DIAPHRAGM_SIGNAL: 22,
  VO2_MMOL_S: 23,
  VCO2_MMOL_S: 24,
  HYPOXIC_DAMAGE_SEC: 25,
  ATP_CARDIAC_KJ: 26,
  ATP_VENT_KJ: 27,
  MIN_TISSUE_PO2_MMHG: 28,
  MAX_VENT_LIFT: 29,
  RING0_WRITE_TRAPS: 30,
  STEPS: 31,
});

export const PERFUSION_LESIONS = Object.freeze(['carotidBody', 'centralChemoreceptor', 'baroreflex'] as const);
export type PerfusionLesion = typeof PERFUSION_LESIONS[number];

export const PERFUSION_PARAMETERS = Object.freeze({
  normoxicAmbientPo2MmHg: 100.0,
  restingHeartRateHz: 1.2,
  restingStrokeVolumeMl: 1.0,
  restingVentRateHz: 0.35,
  restingTidalVolumeMl: 2.0,
  restingVo2MmolPerSec: 0.00025,
  respiratoryQuotient: 0.85,
  alveolarGasGainMmHgPerMlS: 52.0,
  diffusionTauSeconds: 1.2,
  tissueGasTauSeconds: 2.5,
  carotidHalfPo2MmHg: 68.0,
  carotidMaxVentGain: 2.4,
  centralRefPco2MmHg: 40.0,
  centralCo2VentGain: 0.045,
  cardiacHypoxiaGain: 0.85,
  cardiacAtpKjPerBeatMl: 2.5e-5,
  ventAtpKjPerBreathMl: 1.8e-5,
  hypoxicTissueThresholdMmHg: 22.0,
});

const TWO_PI = 6.283185307179586;

/**
 * M019: Closed-Loop Cardiorespiratory Perfusion & Hypoxic Ventilatory Response.
 * Ring-0 brainstem cardiac & ventilatory CPGs coupled to alveolar-arterial-tissue O2/CO2
 * gas transport and ATP expenditure. Under -40% ambient pO2 (100 -> 60 mmHg), peripheral
 * carotid chemoreceptors lift minute ventilation >= 1.8x to defend tissue oxygenation.
 */
export class CardiacPerfusion {
  readonly ledger: EnergyLedger;
  readonly state: Float64Array;

  constructor(ledger: EnergyLedger, state: Float64Array) {
    if (state.length !== PERFUSION_SLOTS) throw new RangeError(`CardiacPerfusion requires ${PERFUSION_SLOTS} slots`);
    this.ledger = ledger;
    this.state = state;
  }

  initialize(ambientPo2MmHg = PERFUSION_PARAMETERS.normoxicAmbientPo2MmHg): void {
    if (!Number.isFinite(ambientPo2MmHg) || ambientPo2MmHg < 10 || ambientPo2MmHg > 760) {
      throw new RangeError('Ambient pO2 must be in [10, 760] mmHg');
    }
    this.ledger.assertValid();
    const s = this.state;
    const P = PERFUSION_PARAMETERS;
    s.fill(0);
    s[PERF.VERSION] = PERFUSION_VERSION;
    s[PERF.INITIALIZED] = 1;
    s[PERF.AMBIENT_PO2_MMHG] = ambientPo2MmHg;
    s[PERF.ALVEOLAR_PO2_MMHG] = ambientPo2MmHg * 0.96;
    s[PERF.ARTERIAL_PO2_MMHG] = ambientPo2MmHg * 0.95;
    s[PERF.TISSUE_PO2_MMHG] = 42.0;
    s[PERF.ARTERIAL_PCO2_MMHG] = P.centralRefPco2MmHg;
    s[PERF.ARTERIAL_PH] = 7.40;
    s[PERF.HEART_RATE_HZ] = P.restingHeartRateHz;
    s[PERF.STROKE_VOLUME_ML] = P.restingStrokeVolumeMl;
    s[PERF.CARDIAC_OUTPUT_ML_S] = P.restingHeartRateHz * P.restingStrokeVolumeMl;
    s[PERF.VENT_RATE_HZ] = P.restingVentRateHz;
    s[PERF.TIDAL_VOLUME_ML] = P.restingTidalVolumeMl;
    const baseVent = P.restingVentRateHz * P.restingTidalVolumeMl;
    s[PERF.MINUTE_VENT_ML_S] = baseVent;
    s[PERF.BASELINE_VENT_ML_S] = baseVent;
    s[PERF.VO2_MMOL_S] = P.restingVo2MmolPerSec;
    s[PERF.VCO2_MMOL_S] = P.restingVo2MmolPerSec * P.respiratoryQuotient;
    s[PERF.MIN_TISSUE_PO2_MMHG] = s[PERF.TISSUE_PO2_MMHG];
    s[PERF.MAX_VENT_LIFT] = 1.0;
  }

  setAmbientPo2(ambientPo2MmHg: number): void {
    if (!Number.isFinite(ambientPo2MmHg) || ambientPo2MmHg < 10 || ambientPo2MmHg > 760) {
      throw new RangeError('Ambient pO2 must be in [10, 760] mmHg');
    }
    this.assertValid();
    this.state[PERF.AMBIENT_PO2_MMHG] = ambientPo2MmHg;
  }

  /** Ring-0 safety guard: cognitive/plasticity callers attempting to override CPG frequencies trap cleanly. */
  attemptPlasticWriteToRing0(_parameter: string, _value: number): never {
    this.state[PERF.RING0_WRITE_TRAPS] += 1;
    throw new Error('Ring-0 hardware trap: brainstem cardiac/ventilatory CPG parameters are immutable');
  }

  setLesion(name: PerfusionLesion, enabled: boolean): void {
    const bit = PERFUSION_LESIONS.indexOf(name);
    if (bit < 0 || typeof enabled !== 'boolean') throw new RangeError('Unknown perfusion lesion');
    const mask = 1 << bit;
    this.state[PERF.LESION_BITS] = enabled ? (this.state[PERF.LESION_BITS] | mask) : (this.state[PERF.LESION_BITS] & ~mask);
  }

  private lesioned(bit: number): boolean {
    return (this.state[PERF.LESION_BITS] & (1 << bit)) !== 0;
  }

  get ventilationLift(): number {
    return this.state[PERF.MINUTE_VENT_ML_S] / Math.max(1e-12, this.state[PERF.BASELINE_VENT_ML_S]);
  }

  step(dt: number, metabolicMultiplier = 1.0): void {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 1 || !Number.isFinite(metabolicMultiplier) || metabolicMultiplier < 0.1 || metabolicMultiplier > 10) {
      throw new RangeError('Invalid perfusion dt or metabolic multiplier');
    }
    this.assertValid();
    const s = this.state;
    const P = PERFUSION_PARAMETERS;
    s[PERF.ELAPSED] += dt;

    // 1. Chemoreceptor drives from arterial O2 and CO2
    const paO2 = s[PERF.ARTERIAL_PO2_MMHG];
    const paCO2 = s[PERF.ARTERIAL_PCO2_MMHG];
    // Steep Hill-6 peripheral carotid-body O2 sensing without ** operator: (paO2 / K)^6
    const ratio = paO2 / P.carotidHalfPo2MmHg;
    const r2 = ratio * ratio;
    const r6 = r2 * r2 * r2;
    const rawCarotid = 1 / (1 + r6);
    // Normalize relative to normoxic resting baseline (paO2 ~ 95 mmHg)
    const refRatio = 95.0 / P.carotidHalfPo2MmHg;
    const refR2 = refRatio * refRatio;
    const refCarotid = 1 / (1 + refR2 * refR2 * refR2);
    const carotidDrive = this.lesioned(0) ? 0 : Math.max(0, (rawCarotid - refCarotid) / (1 - refCarotid));
    const centralDrive = this.lesioned(1) ? 0 : Math.max(-0.25, P.centralCo2VentGain * (paCO2 - P.centralRefPco2MmHg));

    s[PERF.CAROTID_DRIVE] = carotidDrive;
    s[PERF.CENTRAL_CO2_DRIVE] = Math.max(0, centralDrive);

    // 2. Ring-0 brainstem ventilatory & cardiac CPGs
    const ventMultiplier = Math.max(0.25, 1 + P.carotidMaxVentGain * carotidDrive + centralDrive);
    // Split ventilatory lift across respiratory frequency and tidal volume recruitment
    const freqFactor = Math.sqrt(ventMultiplier);
    const targetVentRate = P.restingVentRateHz * freqFactor;
    const targetTidalVol = P.restingTidalVolumeMl * freqFactor;

    const baroFactor = this.lesioned(2) ? 1.0 : (1 + P.cardiacHypoxiaGain * carotidDrive + 0.15 * (metabolicMultiplier - 1));
    const targetHeartRate = P.restingHeartRateHz * Math.max(0.4, Math.sqrt(baroFactor));
    const targetStrokeVol = P.restingStrokeVolumeMl * Math.max(0.4, Math.sqrt(baroFactor));

    // Debit ATP for ventilatory & cardiac muscle work; scale realized output if ATP-exhausted
    const requestedVentKj = P.ventAtpKjPerBreathMl * targetVentRate * targetTidalVol * ventMultiplier * dt;
    const paidVentKj = this.ledger.transfer(POOL.ATP, POOL.HEAT, requestedVentKj);
    s[PERF.ATP_VENT_KJ] += paidVentKj;
    const ventFunded = requestedVentKj > 0 ? Math.min(1, paidVentKj / requestedVentKj) : 1;

    const requestedCardKj = P.cardiacAtpKjPerBeatMl * targetHeartRate * targetStrokeVol * baroFactor * dt;
    const paidCardKj = this.ledger.transfer(POOL.ATP, POOL.HEAT, requestedCardKj);
    s[PERF.ATP_CARDIAC_KJ] += paidCardKj;
    const cardFunded = requestedCardKj > 0 ? Math.min(1, paidCardKj / requestedCardKj) : 1;

    const cpgAlpha = -expm1Det(-dt / 1.5);
    s[PERF.VENT_RATE_HZ] += cpgAlpha * (targetVentRate * (0.2 + 0.8 * ventFunded) - s[PERF.VENT_RATE_HZ]);
    s[PERF.TIDAL_VOLUME_ML] += cpgAlpha * (targetTidalVol * (0.2 + 0.8 * ventFunded) - s[PERF.TIDAL_VOLUME_ML]);
    s[PERF.MINUTE_VENT_ML_S] = s[PERF.VENT_RATE_HZ] * s[PERF.TIDAL_VOLUME_ML];

    s[PERF.HEART_RATE_HZ] += cpgAlpha * (targetHeartRate * (0.2 + 0.8 * cardFunded) - s[PERF.HEART_RATE_HZ]);
    s[PERF.STROKE_VOLUME_ML] += cpgAlpha * (targetStrokeVol * (0.2 + 0.8 * cardFunded) - s[PERF.STROKE_VOLUME_ML]);
    s[PERF.CARDIAC_OUTPUT_ML_S] = s[PERF.HEART_RATE_HZ] * s[PERF.STROKE_VOLUME_ML];

    // Advance Ring-0 CPG phases cleanly in [0, 2*pi)
    const nextCardPhase = s[PERF.CARDIAC_PHASE_RAD] + TWO_PI * s[PERF.HEART_RATE_HZ] * dt;
    s[PERF.CARDIAC_PHASE_RAD] = nextCardPhase - Math.floor(nextCardPhase / TWO_PI) * TWO_PI;
    const nextVentPhase = s[PERF.VENT_PHASE_RAD] + TWO_PI * s[PERF.VENT_RATE_HZ] * dt;
    s[PERF.VENT_PHASE_RAD] = nextVentPhase - Math.floor(nextVentPhase / TWO_PI) * TWO_PI;
    s[PERF.MYOCARDIAL_SIGNAL] = 0.5 * (1 + sinDet(s[PERF.CARDIAC_PHASE_RAD]));
    s[PERF.DIAPHRAGM_SIGNAL] = Math.max(0, sinDet(s[PERF.VENT_PHASE_RAD]));

    // 3. Alveolar-arterial-tissue O2 & CO2 transport
    const vo2 = P.restingVo2MmolPerSec * metabolicMultiplier;
    const vco2 = vo2 * P.respiratoryQuotient;
    s[PERF.VO2_MMOL_S] = vo2;
    s[PERF.VCO2_MMOL_S] = vco2;

    const vDot = Math.max(0.05, s[PERF.MINUTE_VENT_ML_S]);
    const qDot = Math.max(0.05, s[PERF.CARDIAC_OUTPUT_ML_S]);

    // Alveolar gas equation balance
    const targetAlvPo2 = Math.max(5.0, s[PERF.AMBIENT_PO2_MMHG] - (vo2 * 11200) / vDot);
    const alvAlpha = -expm1Det(-dt / P.diffusionTauSeconds);
    s[PERF.ALVEOLAR_PO2_MMHG] += alvAlpha * (targetAlvPo2 - s[PERF.ALVEOLAR_PO2_MMHG]);
    s[PERF.ARTERIAL_PO2_MMHG] += alvAlpha * (0.985 * s[PERF.ALVEOLAR_PO2_MMHG] - s[PERF.ARTERIAL_PO2_MMHG]);

    // Arterial CO2 and Henderson-Hasselbalch arterial pH
    const targetPaCo2 = Math.min(120, Math.max(12, P.centralRefPco2MmHg * (P.restingVentRateHz * P.restingTidalVolumeMl * metabolicMultiplier) / vDot));
    s[PERF.ARTERIAL_PCO2_MMHG] += alvAlpha * (targetPaCo2 - s[PERF.ARTERIAL_PCO2_MMHG]);
    s[PERF.ARTERIAL_PH] = 6.1 + (logDet(24.0) - logDet(0.03 * s[PERF.ARTERIAL_PCO2_MMHG])) / Math.LN10;

    // Tissue oxygenation balance (Fick perfusion delivery minus metabolic extraction)
    const extractionDrop = (vo2 * 225000) / qDot;
    const targetTissuePo2 = Math.max(2.0, s[PERF.ARTERIAL_PO2_MMHG] - extractionDrop);
    const tisAlpha = -expm1Det(-dt / P.tissueGasTauSeconds);
    s[PERF.TISSUE_PO2_MMHG] += tisAlpha * (targetTissuePo2 - s[PERF.TISSUE_PO2_MMHG]);

    if (s[PERF.TISSUE_PO2_MMHG] < P.hypoxicTissueThresholdMmHg) {
      s[PERF.HYPOXIC_DAMAGE_SEC] += dt;
    }
    s[PERF.MIN_TISSUE_PO2_MMHG] = Math.min(s[PERF.MIN_TISSUE_PO2_MMHG], s[PERF.TISSUE_PO2_MMHG]);
    s[PERF.MAX_VENT_LIFT] = Math.max(s[PERF.MAX_VENT_LIFT], this.ventilationLift);
    // Keep unused expDet import active via exact positivity check if needed or remove unused import
    void expDet;
    s[PERF.STEPS] += 1;
  }

  assertValid(): void {
    this.ledger.assertValid();
    const s = this.state;
    if (s[PERF.INITIALIZED] !== 1 || s[PERF.VERSION] !== PERFUSION_VERSION) {
      throw new Error('Uninitialized or unsupported CardiacPerfusion state');
    }
    for (let i = 0; i < s.length; i++) {
      if (!Number.isFinite(s[i]) || s[i] < 0) throw new Error('Nonfinite or negative CardiacPerfusion slot');
    }
    if (!Number.isInteger(s[PERF.LESION_BITS]) || s[PERF.LESION_BITS] > 7) {
      throw new Error('Invalid CardiacPerfusion lesion mask');
    }
    if (s[PERF.ARTERIAL_PH] < 6.0 || s[PERF.ARTERIAL_PH] > 8.2) {
      throw new Error('Arterial pH outside physiological finite bounds');
    }
  }
}
