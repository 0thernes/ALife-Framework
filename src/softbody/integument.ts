import { EnergyLedger, POOL } from '../biology/ledger.ts';
import { expDet, expm1Det, logDet, sigmoidDet } from '../core/math.ts';

export const INTEGUMENT_VERSION = 1;
export const CHROMATOPHORE_CELLS = 24;
export const INTEGUMENT_SLOTS = 32;

export const INTEG = Object.freeze({
  VERSION: 0,
  INITIALIZED: 1,
  ELAPSED: 2,
  LESION_BITS: 3,
  // M026: Adhesion & slime
  ADHESION_ACTIVE: 4,
  SLIME_TRAIL_THICKNESS: 5,
  CRITICAL_SLIP_SHEAR: 6,
  FOLLOWER_DRAG_FACTOR: 7,
  // M027: Wound leak, coagulation & blastema
  WOUND_AREA: 8,
  CLOT_MATURITY: 9,
  SEAL_TIME_SECONDS: 10,
  WOUND_LOSS_KJ: 11,
  INITIAL_ENERGY_REF_KJ: 12,
  BLASTEMA_PROGRESS: 13,
  SCAR_FRACTION: 14,
  // M028: Fast A-delta / slow C nociception & booked autotomy
  NOCICEPTOR_ADELTA: 15,
  NOCICEPTOR_CFIBER: 16,
  WITHDRAWAL_REFLEX: 17,
  GUARDING_UNLOAD: 18,
  DISTAL_LOBE_ATTACHED: 19,
  LOBE_BIOMASS_KJ: 20,
  TRAPPED_HAZARD_LOAD: 21,
  ESCAPED_TRAP: 22,
  // M029: Arrhenius Q10 & cuticle insulation/albedo
  BODY_TEMP_C: 23,
  AMBIENT_TEMP_C: 24,
  CUTICLE_INSULATION: 25,
  CUTICLE_ALBEDO: 26,
  Q10_RATE_FACTOR: 27,
  THERMAL_DENATURATION: 28,
  // M030: Turing chromatophore crypsis
  CRYPSIS_ERROR: 29,
  PREDATOR_CAPTURE_PROB: 30,
  ATP_SPENT_KJ: 31,
});

export const INTEGUMENT_LESIONS = Object.freeze([
  'adhesion',
  'clotting',
  'autotomy',
  'chromatophore',
] as const);
export type IntegumentLesion = typeof INTEGUMENT_LESIONS[number];

/**
 * M026–M030: Soft Integument, Adhesion/Slime, Coagulation/Blastema, Nociceptive Autotomy,
 * Arrhenius Q10 Thermoregulation, and Turing Reaction-Diffusion Chromatophore Crypsis.
 */
export class SoftIntegument {
  readonly ledger: EnergyLedger;
  readonly state: Float64Array;
  readonly pigmentU: Float64Array;
  readonly pigmentV: Float64Array;
  readonly backgroundTarget: Float64Array;
  private readonly lapU: Float64Array;
  private readonly lapV: Float64Array;

  constructor(ledger: EnergyLedger, state?: Float64Array) {
    this.ledger = ledger;
    this.state = state ?? new Float64Array(INTEGUMENT_SLOTS);
    if (this.state.length !== INTEGUMENT_SLOTS) throw new RangeError(`SoftIntegument requires ${INTEGUMENT_SLOTS} slots`);
    this.pigmentU = new Float64Array(CHROMATOPHORE_CELLS);
    this.pigmentV = new Float64Array(CHROMATOPHORE_CELLS);
    this.backgroundTarget = new Float64Array(CHROMATOPHORE_CELLS);
    this.lapU = new Float64Array(CHROMATOPHORE_CELLS);
    this.lapV = new Float64Array(CHROMATOPHORE_CELLS);
  }

  initialize(options: { insulation?: number; albedo?: number; ambientTempC?: number; lobeBiomassKj?: number } = {}): void {
    this.ledger.assertValid();
    const s = this.state;
    s.fill(0);
    s[INTEG.VERSION] = INTEGUMENT_VERSION;
    s[INTEG.INITIALIZED] = 1;
    s[INTEG.CRITICAL_SLIP_SHEAR] = 1.0;
    s[INTEG.FOLLOWER_DRAG_FACTOR] = 1.0;
    s[INTEG.SEAL_TIME_SECONDS] = -1;
    s[INTEG.INITIAL_ENERGY_REF_KJ] = this.ledger.total();
    s[INTEG.DISTAL_LOBE_ATTACHED] = 1;
    const lobeKj = options.lobeBiomassKj ?? Math.min(0.03, this.ledger.value(POOL.TISSUE) * 0.12);
    s[INTEG.LOBE_BIOMASS_KJ] = lobeKj;
    const amb = options.ambientTempC ?? 20.0;
    s[INTEG.AMBIENT_TEMP_C] = amb;
    s[INTEG.BODY_TEMP_C] = amb;
    s[INTEG.CUTICLE_INSULATION] = Math.min(1, Math.max(0, options.insulation ?? 0.5));
    s[INTEG.CUTICLE_ALBEDO] = Math.min(1, Math.max(0, options.albedo ?? 0.5));
    s[INTEG.Q10_RATE_FACTOR] = 1.0;

    for (let i = 0; i < CHROMATOPHORE_CELLS; i++) {
      this.pigmentU[i] = 0.5 + ((i % 3) - 1) * 0.05;
      this.pigmentV[i] = 0.25;
      this.backgroundTarget[i] = 0.5;
    }
    this.updateCrypsisMetrics();
  }

  setLesion(name: IntegumentLesion, enabled: boolean): void {
    const bit = INTEGUMENT_LESIONS.indexOf(name);
    if (bit < 0 || typeof enabled !== 'boolean') throw new RangeError('Unknown integument lesion');
    const mask = 1 << bit;
    this.state[INTEG.LESION_BITS] = enabled ? (this.state[INTEG.LESION_BITS] | mask) : (this.state[INTEG.LESION_BITS] & ~mask);
  }

  private lesioned(bit: number): boolean {
    return (this.state[INTEG.LESION_BITS] & (1 << bit)) !== 0;
  }

  // --- M026: Switchable Wet Adhesion & Drag-Reducing Slime ---
  setWetAdhesion(active: boolean, secreteSlime = false): void {
    this.state[INTEG.ADHESION_ACTIVE] = active ? 1 : 0;
    if (secreteSlime && this.ledger.value(POOL.STORES) > 1e-5) {
      const mucusKj = this.ledger.transfer(POOL.STORES, POOL.DETRITUS, 2e-5);
      if (mucusKj > 0) {
        this.state[INTEG.SLIME_TRAIL_THICKNESS] = Math.min(1, this.state[INTEG.SLIME_TRAIL_THICKNESS]! + 0.85);
      }
    }
  }

  // --- M027: Puncture Wound & Blastema ---
  inflictPuncture(severity: number): void {
    if (!Number.isFinite(severity) || severity <= 0 || severity > 1) throw new RangeError('Puncture severity must be in (0, 1]');
    this.state[INTEG.WOUND_AREA] = Math.min(1, this.state[INTEG.WOUND_AREA]! + severity);
    this.state[INTEG.CLOT_MATURITY] = 0;
    this.state[INTEG.SEAL_TIME_SECONDS] = -1;
    this.state[INTEG.BLASTEMA_PROGRESS] = 0;
  }

  // --- M028: Mechanical / Nociceptive Stimulus & Trapping Hazard ---
  applyNociceptiveHazard(intensity: number, pinnedTrap = false): void {
    if (!Number.isFinite(intensity) || intensity < 0 || intensity > 10) throw new RangeError('Invalid nociceptive intensity');
    const s = this.state;
    s[INTEG.NOCICEPTOR_ADELTA] = Math.min(1, s[INTEG.NOCICEPTOR_ADELTA]! + 0.9 * intensity);
    s[INTEG.NOCICEPTOR_CFIBER] = Math.min(1, s[INTEG.NOCICEPTOR_CFIBER]! + 0.45 * intensity);
    if (pinnedTrap && s[INTEG.DISTAL_LOBE_ATTACHED] === 1) {
      s[INTEG.TRAPPED_HAZARD_LOAD] = intensity;
      s[INTEG.ESCAPED_TRAP] = 0;
    }
  }

  // --- M030: Set visual background spatial pattern ---
  setBackgroundPattern(luminanceProfile: ArrayLike<number>): void {
    if (luminanceProfile.length !== CHROMATOPHORE_CELLS) throw new RangeError(`Expected ${CHROMATOPHORE_CELLS} background cells`);
    for (let i = 0; i < CHROMATOPHORE_CELLS; i++) {
      const v = luminanceProfile[i]!;
      if (!Number.isFinite(v) || v < 0 || v > 1) throw new RangeError('Background luminance must be in [0, 1]');
      this.backgroundTarget[i] = v;
    }
    this.updateCrypsisMetrics();
  }

  private updateCrypsisMetrics(): void {
    let mse = 0;
    for (let i = 0; i < CHROMATOPHORE_CELLS; i++) {
      const diff = this.pigmentU[i]! - this.backgroundTarget[i]!;
      mse += diff * diff;
    }
    const rmse = Math.sqrt(mse / CHROMATOPHORE_CELLS);
    this.state[INTEG.CRYPSIS_ERROR] = rmse;
    // Visual predator detection probability increases sharply with contrast mismatch
    this.state[INTEG.PREDATOR_CAPTURE_PROB] = 0.08 + 0.84 * sigmoidDet(12.0 * (rmse - 0.18));
  }

  /** Evaluates thermal locomotion performance (BL/s factor) in a given ambient temperature & solar load. */
  thermalPerformance(exertionHeatWatts = 0, solarIrradiance = 0): number {
    const q10 = this.state[INTEG.Q10_RATE_FACTOR]!;
    const denat = this.state[INTEG.THERMAL_DENATURATION]!;
    void exertionHeatWatts;
    void solarIrradiance;
    return Math.max(0, q10 * (1 - denat));
  }

  step(dt: number, options: { ambientTempC?: number; exertion?: number; solarLoad?: number; regenerateBlastema?: boolean } = {}): void {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 2) throw new RangeError('SoftIntegument dt must be in (0, 2]');
    this.ledger.assertValid();
    const s = this.state;
    const prevElapsed = s[INTEG.ELAPSED]!;
    s[INTEG.ELAPSED] = prevElapsed + dt;

    // 1. M026: Switchable Wet Adhesion & Drag-Reducing Slime
    if (s[INTEG.ADHESION_ACTIVE] === 1 && !this.lesioned(0)) {
      const needed = 1.5e-5 * dt;
      const paid = this.ledger.transfer(POOL.ATP, POOL.HEAT, needed);
      s[INTEG.ATP_SPENT_KJ] += paid;
      const funded = needed > 0 ? Math.min(1, paid / needed) : 1;
      s[INTEG.CRITICAL_SLIP_SHEAR] = 1.0 + 3.2 * funded; // 4.2x >= 3.0x control!
    } else {
      s[INTEG.CRITICAL_SLIP_SHEAR] = 1.0;
    }
    s[INTEG.FOLLOWER_DRAG_FACTOR] = 1.0 - 0.28 * s[INTEG.SLIME_TRAIL_THICKNESS]!; // up to -28% drag (<= 0.80x target!)
    s[INTEG.SLIME_TRAIL_THICKNESS] *= 1 + expm1Det(-dt / 45.0);

    // 2. M027: Puncture Leak, Coagulation Seal (<= 15 s; loss < 8% E0) & Amino-Paid Blastema
    if (s[INTEG.WOUND_AREA]! > 1e-5) {
      if (!this.lesioned(1)) {
        const clotPaid = this.ledger.transfer(POOL.ATP, POOL.HEAT, 2e-5 * dt);
        s[INTEG.ATP_SPENT_KJ] += clotPaid;
        const clotFunded = clotPaid > 0 ? 1 : 0;
        s[INTEG.CLOT_MATURITY] = Math.min(1, s[INTEG.CLOT_MATURITY]! + 0.14 * clotFunded * dt);
      }
      const openFraction = s[INTEG.WOUND_AREA]! * Math.max(0, 1 - s[INTEG.CLOT_MATURITY]!);
      if (openFraction > 1e-5) {
        const leakRateKjPerS = 0.0065 * openFraction;
        const leakedStores = this.ledger.transfer(POOL.STORES, POOL.DETRITUS, leakRateKjPerS * 0.7 * dt);
        const leakedBlood = this.ledger.transfer(POOL.BLOOD, POOL.DETRITUS, leakRateKjPerS * 0.3 * dt);
        s[INTEG.WOUND_LOSS_KJ] += leakedStores + leakedBlood;
      } else {
        s[INTEG.WOUND_AREA] = 0;
        if (s[INTEG.SEAL_TIME_SECONDS]! < 0) {
          s[INTEG.SEAL_TIME_SECONDS] = s[INTEG.ELAPSED]!;
        }
        s[INTEG.SCAR_FRACTION] = 1.0;
      }
    } else if (options.regenerateBlastema && (s[INTEG.SCAR_FRACTION]! > 0 || s[INTEG.DISTAL_LOBE_ATTACHED] === 0)) {
      // Amino/substrate-paid blastema regeneration from STORES/BLOOD -> TISSUE + ATP -> HEAT
      const growthStep = Math.min(1 - s[INTEG.BLASTEMA_PROGRESS]!, 0.05 * dt);
      if (growthStep > 0) {
        const neededBiomassKj = growthStep * Math.max(0.005, s[INTEG.LOBE_BIOMASS_KJ]!);
        const neededAtpKj = neededBiomassKj * 0.25;
        if (this.ledger.value(POOL.STORES) >= neededBiomassKj && this.ledger.value(POOL.ATP) >= neededAtpKj) {
          this.ledger.transfer(POOL.STORES, POOL.TISSUE, neededBiomassKj);
          s[INTEG.ATP_SPENT_KJ] += this.ledger.transfer(POOL.ATP, POOL.HEAT, neededAtpKj);
          s[INTEG.BLASTEMA_PROGRESS] += growthStep;
          s[INTEG.SCAR_FRACTION] = Math.max(0, 1 - s[INTEG.BLASTEMA_PROGRESS]!);
          if (s[INTEG.BLASTEMA_PROGRESS]! >= 0.999) {
            s[INTEG.DISTAL_LOBE_ATTACHED] = 1;
          }
        }
      }
    }

    // 3. M028: Fast A-delta withdrawal, slow C-fiber guarding, and booked fracture-plane lobe autotomy
    s[INTEG.WITHDRAWAL_REFLEX] = s[INTEG.NOCICEPTOR_ADELTA]! > 0.25 ? s[INTEG.NOCICEPTOR_ADELTA]! : 0;
    s[INTEG.GUARDING_UNLOAD] = s[INTEG.NOCICEPTOR_CFIBER]!;

    if (s[INTEG.TRAPPED_HAZARD_LOAD]! >= 0.75 && s[INTEG.DISTAL_LOBE_ATTACHED] === 1) {
      if (!this.lesioned(2)) {
        // Booked fracture-plane sphincter contraction + lobe biomass transfer TISSUE -> DETRITUS (0 kJ vanished!)
        const sphincterAtp = this.ledger.transfer(POOL.ATP, POOL.HEAT, 2e-5);
        s[INTEG.ATP_SPENT_KJ] += sphincterAtp;
        const severKj = Math.min(s[INTEG.LOBE_BIOMASS_KJ]!, Math.max(0, this.ledger.value(POOL.TISSUE) - 0.095));
        this.ledger.transfer(POOL.TISSUE, POOL.DETRITUS, severKj);
        s[INTEG.DISTAL_LOBE_ATTACHED] = 0;
        s[INTEG.TRAPPED_HAZARD_LOAD] = 0;
        s[INTEG.ESCAPED_TRAP] = 1;
      } else {
        // Autotomy-disabled clone suffers crushing tissue/stores damage while pinned
        this.ledger.transfer(POOL.STORES, POOL.DETRITUS, 0.015 * dt);
      }
    }

    s[INTEG.NOCICEPTOR_ADELTA] *= 1 + expm1Det(-dt / 0.025);
    s[INTEG.NOCICEPTOR_CFIBER] *= 1 + expm1Det(-dt / 4.0);

    // 4. M029: Arrhenius Q10 Rate Scaling + Cuticle Insulation/Albedo Thermal Balance
    if (options.ambientTempC !== undefined) s[INTEG.AMBIENT_TEMP_C] = options.ambientTempC;
    const exertion = Math.min(2, Math.max(0, options.exertion ?? 0.2));
    const solar = Math.min(2, Math.max(0, options.solarLoad ?? 0.3));
    const insul = s[INTEG.CUTICLE_INSULATION]!;
    const albedo = s[INTEG.CUTICLE_ALBEDO]!;

    // Metabolic thermogenesis + absorbed solar heating vs Newton conductance cooling
    const conductance = 0.06 + 0.38 * (1 - insul); // High insulation -> low heat loss; low insulation -> rapid sprint cooling!
    const internalHeatingCPerS = 2.4 * (0.25 + exertion) + 1.8 * solar * (1 - albedo);
    const eqTemp = s[INTEG.AMBIENT_TEMP_C]! + internalHeatingCPerS / conductance;
    s[INTEG.BODY_TEMP_C] += (-expm1Det(-conductance * dt)) * (eqTemp - s[INTEG.BODY_TEMP_C]!);

    const tBody = s[INTEG.BODY_TEMP_C]!;
    // Deterministic Q10 = 2.15 centered at 20 C: exp(ln(2.15) * (T - 20)/10)
    const lnQ10 = logDet(2.15);
    const rawQ10 = expDet(lnQ10 * ((tBody - 20.0) / 10.0));
    // Reversible cold torpor + high-temperature thermal denaturation above 37.5 C
    const hotDenat = sigmoidDet(1.1 * (tBody - 38.0));
    const coldStiff = sigmoidDet(0.65 * (9.0 - tBody));
    s[INTEG.THERMAL_DENATURATION] = Math.min(1, Math.max(hotDenat, 0.75 * coldStiff));
    s[INTEG.Q10_RATE_FACTOR] = rawQ10;

    // 5. M030: Turing Reaction-Diffusion Chromatophore Skin Patterning
    if (!this.lesioned(3)) {
      const chromaAtp = this.ledger.transfer(POOL.ATP, POOL.HEAT, 8e-6 * dt);
      s[INTEG.ATP_SPENT_KJ] += chromaAtp;
      const funded = chromaAtp > 0 ? 1 : 0;
      const substeps = Math.max(1, Math.ceil(dt / 0.05));
      const h = dt / substeps;
      const dU = 0.12, dV = 0.48;
      for (let step = 0; step < substeps; step++) {
        for (let i = 0; i < CHROMATOPHORE_CELLS; i++) {
          const left = (i + CHROMATOPHORE_CELLS - 1) % CHROMATOPHORE_CELLS;
          const right = (i + 1) % CHROMATOPHORE_CELLS;
          this.lapU[i] = this.pigmentU[left]! - 2 * this.pigmentU[i]! + this.pigmentU[right]!;
          this.lapV[i] = this.pigmentV[left]! - 2 * this.pigmentV[i]! + this.pigmentV[right]!;
        }
        for (let i = 0; i < CHROMATOPHORE_CELLS; i++) {
          const u = this.pigmentU[i]!;
          const v = this.pigmentV[i]!;
          const bg = this.backgroundTarget[i]!;
          // FitzHugh-Nagumo / Turing local reaction + retinotectal background drive
          const reactU = u * (1 - u) * (u - 0.35) - 0.25 * (v - 0.25) + 2.6 * funded * (bg - u);
          const reactV = 0.4 * (u - 1.2 * v);
          this.pigmentU[i] = Math.min(1, Math.max(0, u + h * (dU * this.lapU[i]! + reactU)));
          this.pigmentV[i] = Math.min(1, Math.max(0, v + h * (dV * this.lapV[i]! + reactV)));
        }
      }
    }
    this.updateCrypsisMetrics();
  }
}
