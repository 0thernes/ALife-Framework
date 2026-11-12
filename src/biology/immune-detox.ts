import { EnergyLedger, POOL } from './ledger.ts';
import { expm1Det, sigmoidDet } from '../core/math.ts';

export const IMMUNE_VERSION = 1;
export const IMMUNE_EPITOPE_COUNT = 4;
export const IMMUNE_SLOTS = 40;

export const IMM = Object.freeze({
  VERSION: 0,
  INITIALIZED: 1,
  ELAPSED: 2,
  LESION_BITS: 3,
  XENOBIOTIC_LOAD: 4,
  CYP_ENZYME: 5,
  ROS_LOAD: 6,
  GSH_REDUCED: 7,
  CYTOKINE_IL1: 8,
  FEVER_DELTA_C: 9,
  LETHARGY_FACTOR: 10,
  INNATE_EFFECTORS: 11,
  ACTIVE_EPITOPE: 12,
  OXIDATIVE_DAMAGE: 13,
  ATP_CYP_KJ: 14,
  ATP_ANTIOXIDANT_KJ: 15,
  ATP_IMMUNE_KJ: 16,
  EXPOSURE_START_TIME: 17,
  LAST_CLEARANCE_SECONDS: 18,
  EXPOSURE_COUNT: 19,
  // 20..23: pathogen load per epitope
  PATHOGEN_BASE: 20,
  // 24..27: antigen-specific memory / trained-effector clone pool per epitope [0, 1]
  MEMORY_BASE: 24,
  // 28..31: active specific effector clones per epitope
  SPECIFIC_BASE: 28,
  // 32..35: recorded primary clearance time per epitope (-1 if none)
  PRIMARY_CLEAR_BASE: 32,
  // 36..39: recorded most recent clearance time per epitope (-1 if none)
  RECENT_CLEAR_BASE: 36,
});

export const IMMUNE_LESIONS = Object.freeze(['cypDetox', 'antioxidant', 'adaptiveMemory', 'cytokineFever'] as const);
export type ImmuneLesion = typeof IMMUNE_LESIONS[number];

export const IMMUNE_PARAMETERS = Object.freeze({
  basalCyp: 0.15,
  cypInductionRate: 0.08,
  cypDecayTau: 180.0,
  cypVmax: 0.04,
  cypKm: 0.15,
  cypAtpKjPerUnit: 8e-5,
  basalGsh: 1.0,
  gshRegenRate: 0.06,
  gshAtpKjPerUnit: 4e-5,
  rosScavengeRate: 0.45,
  basalRosGen: 0.002,
  pathogenGrowthRate: 0.035,
  feverInhibitionPerC: 0.005,
  maxFeverC: 2.2,
  innateRecruitmentRate: 0.035,
  innateKillRate: 0.012,
  specificKillRate: 0.45,
  memorySeedRate: 0.045,
  memoryRecallGain: 1.2,
  memoryDecayTau: 172800.0,
  clearanceThreshold: 1e-4,
  immuneAtpKjPerEffectorSec: 2e-6,
  feverAtpKjPerCSec: 1.5e-5,
});

/**
 * M020: Hepatic CYP450 Detoxification, ROS Antioxidant Defense, Cytokine Sickness Behavior,
 * and Antigen-Specific Adaptive/Trained Memory (t_clear2 <= 0.5x t_clear1).
 */
export class ImmuneDetox {
  readonly ledger: EnergyLedger;
  readonly state: Float64Array;

  constructor(ledger: EnergyLedger, state: Float64Array) {
    if (state.length !== IMMUNE_SLOTS) throw new RangeError(`ImmuneDetox requires ${IMMUNE_SLOTS} slots`);
    this.ledger = ledger;
    this.state = state;
  }

  initialize(): void {
    this.ledger.assertValid();
    const s = this.state;
    s.fill(0);
    s[IMM.VERSION] = IMMUNE_VERSION;
    s[IMM.INITIALIZED] = 1;
    s[IMM.CYP_ENZYME] = IMMUNE_PARAMETERS.basalCyp;
    s[IMM.GSH_REDUCED] = IMMUNE_PARAMETERS.basalGsh;
    s[IMM.ACTIVE_EPITOPE] = -1;
    for (let k = 0; k < IMMUNE_EPITOPE_COUNT; k++) {
      s[IMM.PRIMARY_CLEAR_BASE + k] = -1;
      s[IMM.RECENT_CLEAR_BASE + k] = -1;
    }
  }

  setLesion(name: ImmuneLesion, enabled: boolean): void {
    const bit = IMMUNE_LESIONS.indexOf(name);
    if (bit < 0 || typeof enabled !== 'boolean') throw new RangeError('Unknown immune/detox lesion');
    const mask = 1 << bit;
    this.state[IMM.LESION_BITS] = enabled ? (this.state[IMM.LESION_BITS] | mask) : (this.state[IMM.LESION_BITS] & ~mask);
  }

  private lesioned(bit: number): boolean {
    return (this.state[IMM.LESION_BITS] & (1 << bit)) !== 0;
  }

  exposeXenobiotic(dose: number): void {
    if (!Number.isFinite(dose) || dose <= 0 || dose > 100) throw new RangeError('Invalid xenobiotic dose');
    this.assertValid();
    this.state[IMM.XENOBIOTIC_LOAD] += dose;
  }

  exposePathogen(epitope: number, inoculum: number): void {
    if (!Number.isInteger(epitope) || epitope < 0 || epitope >= IMMUNE_EPITOPE_COUNT) throw new RangeError('Invalid pathogen epitope');
    if (!Number.isFinite(inoculum) || inoculum <= IMMUNE_PARAMETERS.clearanceThreshold || inoculum > 100) {
      throw new RangeError('Pathogen inoculum must exceed clearance threshold');
    }
    this.assertValid();
    const s = this.state;
    s[IMM.PATHOGEN_BASE + epitope] += inoculum;
    s[IMM.ACTIVE_EPITOPE] = epitope;
    s[IMM.EXPOSURE_START_TIME] = s[IMM.ELAPSED];
    s[IMM.EXPOSURE_COUNT] += 1;
  }

  totalPathogenLoad(): number {
    let sum = 0;
    for (let k = 0; k < IMMUNE_EPITOPE_COUNT; k++) sum += this.state[IMM.PATHOGEN_BASE + k];
    return sum;
  }

  /**
   * Zoopharmacognosy phytochemical alkaloid dose: debits metabolic activation cost from ATP -> HEAT
   * and recruits innate + specific antimicrobial effectors so subsequent real-time `step(dt)` frames
   * clear pathogen burden physiologically without clock fast-forwarding.
   */
  ingestMedicinalAlkaloid(potency: number): number {
    if (!Number.isFinite(potency) || potency <= 0 || potency > 5) throw new RangeError('Invalid alkaloid potency');
    this.assertValid();
    const s = this.state;
    const neededKj = 2.5e-5 * potency;
    const paidKj = this.ledger.transfer(POOL.ATP, POOL.HEAT, neededKj);
    s[IMM.ATP_IMMUNE_KJ] += paidKj;
    const funded = neededKj > 0 ? Math.min(1, paidKj / neededKj) : 0;
    s[IMM.INNATE_EFFECTORS] = Math.min(1.5, s[IMM.INNATE_EFFECTORS] + 0.85 * potency * funded);
    for (let k = 0; k < IMMUNE_EPITOPE_COUNT; k++) {
      if (s[IMM.PATHOGEN_BASE + k] > 0) {
        s[IMM.SPECIFIC_BASE + k] = Math.min(2.0, s[IMM.SPECIFIC_BASE + k] + 0.95 * potency * funded);
      }
    }
    return paidKj;
  }

  step(dt: number, metabolicFluxFactor = 1.0): void {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 5 || !Number.isFinite(metabolicFluxFactor) || metabolicFluxFactor < 0 || metabolicFluxFactor > 10) {
      throw new RangeError('Invalid ImmuneDetox dt or metabolic flux factor');
    }
    this.assertValid();
    const s = this.state;
    const P = IMMUNE_PARAMETERS;
    s[IMM.ELAPSED] += dt;

    // 1. Hepatic CYP450 induction and ATP-funded xenobiotic clearance
    const xeno = s[IMM.XENOBIOTIC_LOAD];
    if (!this.lesioned(0)) {
      const targetCyp = Math.min(2.0, P.basalCyp + 1.85 * (xeno / (0.25 + xeno)));
      s[IMM.CYP_ENZYME] += (-expm1Det(-dt / (xeno > 1e-4 ? 25.0 : P.cypDecayTau))) * (targetCyp - s[IMM.CYP_ENZYME]);
      if (xeno > 0) {
        const rawClear = Math.min(xeno, P.cypVmax * s[IMM.CYP_ENZYME] * (xeno / (P.cypKm + xeno)) * dt);
        const neededKj = rawClear * P.cypAtpKjPerUnit;
        const paidKj = this.ledger.transfer(POOL.ATP, POOL.HEAT, neededKj);
        s[IMM.ATP_CYP_KJ] += paidKj;
        const funded = neededKj > 0 ? Math.min(1, paidKj / neededKj) : 1;
        s[IMM.XENOBIOTIC_LOAD] = Math.max(0, xeno - rawClear * funded);
      }
    } else {
      s[IMM.CYP_ENZYME] = 0;
    }

    // 2. Mitochondrial + phagocytic ROS generation and NADPH/GSH antioxidant defense
    const pathogenTotalBefore = this.totalPathogenLoad();
    const rosGenerated = (P.basalRosGen * metabolicFluxFactor + 0.015 * s[IMM.XENOBIOTIC_LOAD] + 0.01 * s[IMM.INNATE_EFFECTORS]) * dt;
    s[IMM.ROS_LOAD] += rosGenerated;

    if (!this.lesioned(1)) {
      const gshDeficit = Math.max(0, P.basalGsh - s[IMM.GSH_REDUCED]);
      if (gshDeficit > 0) {
        const regen = Math.min(gshDeficit, P.gshRegenRate * dt);
        const neededKj = regen * P.gshAtpKjPerUnit;
        const paidKj = this.ledger.transfer(POOL.ATP, POOL.HEAT, neededKj);
        s[IMM.ATP_ANTIOXIDANT_KJ] += paidKj;
        const funded = neededKj > 0 ? Math.min(1, paidKj / neededKj) : 1;
        s[IMM.GSH_REDUCED] = Math.min(P.basalGsh, s[IMM.GSH_REDUCED] + regen * funded);
      }
      const scavenged = Math.min(s[IMM.ROS_LOAD], s[IMM.GSH_REDUCED], P.rosScavengeRate * s[IMM.GSH_REDUCED] * s[IMM.ROS_LOAD] * dt);
      s[IMM.ROS_LOAD] = Math.max(0, s[IMM.ROS_LOAD] - scavenged);
      s[IMM.GSH_REDUCED] = Math.max(0, s[IMM.GSH_REDUCED] - 0.5 * scavenged);
    }
    if (s[IMM.ROS_LOAD] > 0.05) {
      s[IMM.OXIDATIVE_DAMAGE] += (s[IMM.ROS_LOAD] - 0.05) * dt;
    }

    // 3. Cytokine IL-1beta / TNF sickness behavior (lethargy + febrile thermogenesis)
    const targetCytokine = this.lesioned(3) ? 0 : Math.min(1, pathogenTotalBefore / (0.15 + pathogenTotalBefore));
    s[IMM.CYTOKINE_IL1] += (-expm1Det(-dt / 12.0)) * (targetCytokine - s[IMM.CYTOKINE_IL1]);
    const requestedFeverC = P.maxFeverC * s[IMM.CYTOKINE_IL1];
    if (requestedFeverC > 1e-4) {
      const feverNeedKj = requestedFeverC * P.feverAtpKjPerCSec * dt;
      const feverPaidKj = this.ledger.transfer(POOL.ATP, POOL.HEAT, feverNeedKj);
      s[IMM.ATP_IMMUNE_KJ] += feverPaidKj;
      const funded = feverNeedKj > 0 ? Math.min(1, feverPaidKj / feverNeedKj) : 1;
      s[IMM.FEVER_DELTA_C] = requestedFeverC * funded;
    } else {
      s[IMM.FEVER_DELTA_C] = 0;
    }
    s[IMM.LETHARGY_FACTOR] = 0.65 * s[IMM.CYTOKINE_IL1];

    // 4. Innate + antigen-specific clonal/trained memory clearance
    let effectorBurden = s[IMM.INNATE_EFFECTORS];
    for (let k = 0; k < IMMUNE_EPITOPE_COUNT; k++) effectorBurden += s[IMM.SPECIFIC_BASE + k] + 0.05 * s[IMM.MEMORY_BASE + k];
    const immuneNeedKj = Math.max(1e-8 * dt, effectorBurden * P.immuneAtpKjPerEffectorSec * dt);
    const immunePaidKj = this.ledger.transfer(POOL.ATP, POOL.HEAT, immuneNeedKj);
    s[IMM.ATP_IMMUNE_KJ] += immunePaidKj;
    const immuneFunded = immuneNeedKj > 0 ? Math.min(1, immunePaidKj / immuneNeedKj) : 1;

    const targetInnate = Math.min(1.5, 1.5 * (pathogenTotalBefore / (0.1 + pathogenTotalBefore)));
    s[IMM.INNATE_EFFECTORS] += (-expm1Det(-dt * P.innateRecruitmentRate)) * (targetInnate * immuneFunded - s[IMM.INNATE_EFFECTORS]);

    const memRetention = 1 + expm1Det(-dt / P.memoryDecayTau);
    for (let k = 0; k < IMMUNE_EPITOPE_COUNT; k++) {
      const load = s[IMM.PATHOGEN_BASE + k];
      const mem = this.lesioned(2) ? 0 : s[IMM.MEMORY_BASE + k];

      if (load > 0) {
        // Naive primary priming exhibits lymph-node clonal-selection lag (~28s), whereas pre-existing memory recalls immediately
        const infectionAge = Math.max(0, s[IMM.ELAPSED] - s[IMM.EXPOSURE_START_TIME]);
        const naivePrimed = sigmoidDet(0.5 * (infectionAge - 28.0));
        const recallDrive = (0.045 * naivePrimed + P.memoryRecallGain * mem) * (load / (0.02 + load)) * immuneFunded;
        s[IMM.SPECIFIC_BASE + k] = Math.min(2.0, s[IMM.SPECIFIC_BASE + k] + recallDrive * dt);
        if (!this.lesioned(2)) {
          s[IMM.MEMORY_BASE + k] = Math.min(1.0, s[IMM.MEMORY_BASE + k] + P.memorySeedRate * naivePrimed * (load / (0.05 + load)) * immuneFunded * dt);
        }

        const growthRate = Math.max(0, P.pathogenGrowthRate - P.feverInhibitionPerC * s[IMM.FEVER_DELTA_C]);
        const killRate = P.innateKillRate * s[IMM.INNATE_EFFECTORS] + P.specificKillRate * s[IMM.SPECIFIC_BASE + k];
        const nextLoad = load * (1 + expm1Det((growthRate - killRate) * dt));
        if (nextLoad <= P.clearanceThreshold) {
          s[IMM.PATHOGEN_BASE + k] = 0;
          if (s[IMM.ACTIVE_EPITOPE] === k) {
            const clearDuration = Math.max(dt, s[IMM.ELAPSED] - s[IMM.EXPOSURE_START_TIME]);
            s[IMM.LAST_CLEARANCE_SECONDS] = clearDuration;
            if (s[IMM.PRIMARY_CLEAR_BASE + k] < 0) s[IMM.PRIMARY_CLEAR_BASE + k] = clearDuration;
            s[IMM.RECENT_CLEAR_BASE + k] = clearDuration;
            s[IMM.ACTIVE_EPITOPE] = -1;
          }
        } else {
          s[IMM.PATHOGEN_BASE + k] = nextLoad;
        }
      } else {
        s[IMM.SPECIFIC_BASE + k] *= 1 + expm1Det(-dt / 45.0);
      }
      s[IMM.MEMORY_BASE + k] = this.lesioned(2) ? 0 : s[IMM.MEMORY_BASE + k] * memRetention;
    }
  }

  assertValid(): void {
    this.ledger.assertValid();
    const s = this.state;
    if (s[IMM.INITIALIZED] !== 1 || s[IMM.VERSION] !== IMMUNE_VERSION) {
      throw new Error('Uninitialized or unsupported ImmuneDetox state');
    }
    for (let i = 0; i < s.length; i++) {
      if (!Number.isFinite(s[i])) throw new Error('Nonfinite ImmuneDetox slot');
      const allowMinusOne = i === IMM.ACTIVE_EPITOPE || (i >= IMM.PRIMARY_CLEAR_BASE && i < IMM.RECENT_CLEAR_BASE + IMMUNE_EPITOPE_COUNT);
      if (!allowMinusOne && s[i] < 0) throw new Error('Negative ImmuneDetox slot');
    }
    if (!Number.isInteger(s[IMM.LESION_BITS]) || s[IMM.LESION_BITS] > 15) {
      throw new Error('Invalid ImmuneDetox lesion mask');
    }
    for (let k = 0; k < IMMUNE_EPITOPE_COUNT; k++) {
      if (s[IMM.MEMORY_BASE + k] > 1) throw new Error('Immune memory clone slot exceeds 1');
    }
  }
}
