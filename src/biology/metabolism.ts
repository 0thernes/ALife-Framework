import { EnergyLedger, POOL } from './ledger.ts';

/** All mutable physiology lives in the caller's serializable 64-slot arena. */
export const BIO = Object.freeze({
  A: 0, T: 1, V: 2, Z1: 3, Z2: 4, STRETCH: 5, CCK: 6, LEPTIN: 7,
  ALIVE: 8, ELAPSED: 9, FASTING: 10, PHASE: 11, LAST_BLOOD: 12,
  BLOOD_SLOPE: 13, TTC: 14, INTAKE_RATE: 15, UPTAKE_RATE: 16,
  BASAL_RATE: 17, FORAGING: 18, GLYCOGEN: 19, KETONES: 20,
  DAMAGE: 21, HYPOGLYCEMIA_TIME: 22, INITIAL_TISSUE: 23, LESION_BITS: 24,
  BLOOD_SETPOINT: 25, BASAL_MULTIPLIER: 26, PROTEOLYSIS_RATE: 27,
});
export const LESION_NAMES = Object.freeze([
  'digestion', 'chemotonA', 'chemotonT', 'chemotonV', 'ketogenesis', 'controller', 'ttc', 'satiation',
] as const);
export type LesionName = typeof LESION_NAMES[number];
export const DIGESTION_VMAX = 0.002; // kJ/s, original illustrative parameter
export const DIGESTION_KM = 0.02; // kJ in a fixed illustrative lumen volume

/** Positive root of implicit Michaelis-Menten substrate depletion.
 * x = old - dt * vmax*x/(km+x). The rationalized root avoids cancellation.
 */
export function michaelisRemaining(old: number, dt: number, vmax: number, km: number): number {
  if (!Number.isFinite(old) || old < 0 || !Number.isFinite(dt) || dt < 0 ||
      !Number.isFinite(vmax) || vmax < 0 || !Number.isFinite(km) || km <= 0) {
    throw new RangeError('Invalid Michaelis-Menten state or parameter');
  }
  if (old === 0 || dt === 0 || vmax === 0) return old;
  const b = km + dt * vmax - old;
  const discriminant = Math.sqrt(b * b + 4 * old * km);
  const remaining = b >= 0 ? 2 * old * km / (discriminant + b) : (discriminant - b) * 0.5;
  return Math.min(old, Math.max(0, remaining));
}

export class Metabolism {
  readonly ledger: EnergyLedger;
  readonly bio: Float64Array;

  constructor(ledger: EnergyLedger, bio: Float64Array) {
    if (bio.length !== 64) throw new RangeError('Metabolism requires 64 arena slots');
    this.ledger = ledger;
    this.bio = bio;
  }

  initialize(): void {
    this.bio.fill(0);
    this.bio[BIO.A] = this.bio[BIO.T] = this.bio[BIO.V] = 0.01;
    if (this.ledger.value(POOL.TISSUE) < 0.03) throw new RangeError('Initial tissue must fund all three chemical inventories');
    this.bio[BIO.Z1] = this.bio[BIO.Z2] = 0.1;
    this.bio[BIO.ALIVE] = 1;
    this.bio[BIO.TTC] = 1e6;
    this.bio[BIO.GLYCOGEN] = Math.min(0.03, this.ledger.value(POOL.STORES));
    this.bio[BIO.LAST_BLOOD] = this.ledger.value(POOL.BLOOD);
    this.bio[BIO.INITIAL_TISSUE] = this.ledger.value(POOL.TISSUE);
    this.bio[BIO.BLOOD_SETPOINT] = 0.04;
    this.bio[BIO.BASAL_MULTIPLIER] = 1;
    this.bio[BIO.LEPTIN] = Math.min(1, this.ledger.value(POOL.STORES) / 0.15);
  }

  get alive(): boolean { return this.bio[BIO.ALIVE] === 1; }
  get phase(): string {
    if (!this.alive) return 'dead';
    return this.bio[BIO.PHASE] === 0 ? 'fed' : this.bio[BIO.PHASE] === 1 ? 'glycogen' :
      this.bio[BIO.PHASE] === 2 ? 'lipid / ketone' : 'proteolysis';
  }

  /** Read-only semantic validation for initialization and checkpoint restoration. */
  assertValid(): void {
    const b = this.bio;
    for (let i = 0; i < b.length; i++) {
      if (!Number.isFinite(b[i]) || (i !== BIO.BLOOD_SLOPE && b[i] < 0)) {
        throw new Error('Physiology state must be finite and nonnegative except signed blood slope');
      }
    }
    if (b[BIO.ALIVE] !== 0 && b[BIO.ALIVE] !== 1) throw new Error('Invalid physiology alive flag');
    if (!Number.isInteger(b[BIO.PHASE]) || b[BIO.PHASE] > 3) throw new Error('Invalid fasting phase');
    if (!Number.isInteger(b[BIO.LESION_BITS]) || b[BIO.LESION_BITS] > 255) throw new Error('Invalid physiology lesion mask');
    if (b[BIO.STRETCH] > 1 || b[BIO.CCK] > 1 || b[BIO.LEPTIN] > 1 ||
        b[BIO.KETONES] > 1 || b[BIO.FORAGING] > 1 || b[BIO.TTC] > 1e6) {
      throw new Error('Physiology signal outside declared range');
    }
    if (b[BIO.BLOOD_SETPOINT] <= 0 || b[BIO.INITIAL_TISSUE] <= 0 ||
        b[BIO.HYPOGLYCEMIA_TIME] > b[BIO.ELAPSED] + 1e-12 ||
        b[BIO.FASTING] > b[BIO.ELAPSED] + 1e-12) {
      throw new Error('Invalid physiology reference or elapsed-time accounting');
    }
    const tissue = this.ledger.value(POOL.TISSUE);
    const stores = this.ledger.value(POOL.STORES);
    if (b[BIO.A] + b[BIO.T] + b[BIO.V] > tissue + 1e-12 || b[BIO.GLYCOGEN] > stores + 1e-12) {
      throw new Error('Physiology subinventory exceeds its energy account');
    }
    if (!this.alive) {
      for (let pool = POOL.GUT; pool <= POOL.ELASTIC; pool++) {
        if (this.ledger.value(pool) !== 0) throw new Error('Dead physiology retains organism energy');
      }
      if (b[BIO.A] !== 0 || b[BIO.T] !== 0 || b[BIO.V] !== 0 || b[BIO.GLYCOGEN] !== 0 ||
          b[BIO.INTAKE_RATE] !== 0 || b[BIO.UPTAKE_RATE] !== 0 || b[BIO.BASAL_RATE] !== 0 ||
          b[BIO.PROTEOLYSIS_RATE] !== 0 || b[BIO.FORAGING] !== 0) {
        throw new Error('Dead physiology retains active inventories or fluxes');
      }
    }
  }

  setLesion(name: LesionName, enabled: boolean): void {
    const bit = LESION_NAMES.indexOf(name);
    if (bit < 0 || typeof enabled !== 'boolean') throw new RangeError('Unknown lesion or invalid toggle');
    const mask = 2 ** bit;
    this.bio[BIO.LESION_BITS] = enabled ? this.bio[BIO.LESION_BITS] | mask : this.bio[BIO.LESION_BITS] & ~mask;
  }

  private lesioned(bit: number): boolean { return (this.bio[BIO.LESION_BITS] & (2 ** bit)) !== 0; }

  /** Coupled reduced chemistry, not a validated full Ganti reaction network. */
  private chemicalCycle(index: number, synthesis: number, dt: number): void {
    const old = this.bio[index];
    const degraded = old - old / (1 + 0.0006 * dt);
    this.bio[index] -= this.ledger.transfer(POOL.TISSUE, POOL.DETRITUS, degraded);
    this.bio[index] += this.ledger.transfer(POOL.ATP, POOL.TISSUE, Math.max(0, synthesis) * dt);
  }

  private die(): void {
    this.bio[BIO.ALIVE] = 0;
    this.bio[BIO.INTAKE_RATE] = 0;
    this.bio[BIO.UPTAKE_RATE] = 0;
    this.bio[BIO.FORAGING] = 0;
    this.bio[BIO.BASAL_RATE] = 0;
    this.bio[BIO.PROTEOLYSIS_RATE] = 0;
    for (let pool = POOL.GUT; pool <= POOL.ELASTIC; pool++) {
      this.ledger.transfer(pool, POOL.DETRITUS, this.ledger.value(pool));
    }
    this.bio[BIO.A] = this.bio[BIO.T] = this.bio[BIO.V] = this.bio[BIO.GLYCOGEN] = 0;
  }

  step(dt: number, foodAvailable: boolean): void {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 1) throw new RangeError('Chemistry dt must be in (0, 1] seconds');
    if (typeof foodAvailable !== 'boolean') throw new TypeError('Food availability must be boolean');
    if (!this.alive) return;
    const b = this.bio;
    const ledger = this.ledger;
    const bloodBefore = ledger.value(POOL.BLOOD);
    b[BIO.ELAPSED] += dt;

    // Three timescales; forward decisions consume only internal physiology and a contact flag.
    b[BIO.STRETCH] += dt / (0.3 + dt) * (ledger.value(POOL.GUT) / (DIGESTION_KM + ledger.value(POOL.GUT)) - b[BIO.STRETCH]);
    b[BIO.CCK] += dt / (10 + dt) * (b[BIO.UPTAKE_RATE] / DIGESTION_VMAX - b[BIO.CCK]);
    b[BIO.LEPTIN] += dt / (60 + dt) * (Math.min(1, ledger.value(POOL.STORES) / 0.15) - b[BIO.LEPTIN]);
    const slope = (bloodBefore - b[BIO.LAST_BLOOD]) / dt;
    b[BIO.BLOOD_SLOPE] += dt / (2 + dt) * (slope - b[BIO.BLOOD_SLOPE]);
    b[BIO.LAST_BLOOD] = bloodBefore;
    b[BIO.TTC] = b[BIO.BLOOD_SLOPE] < -1e-12 ?
      Math.min(1e6, Math.max(0, (bloodBefore - 0.008) / -b[BIO.BLOOD_SLOPE])) : 1e6;
    const satiety = this.lesioned(7) ? 0 : 0.55 * b[BIO.STRETCH] + 0.25 * b[BIO.CCK] + 0.2 * b[BIO.LEPTIN];
    const anticipation = !this.lesioned(6) && b[BIO.TTC] < 30 ? 0.3 * (1 - b[BIO.TTC] / 30) : 0;
    const hunger = Math.min(1, Math.max(0, 1 - satiety + anticipation));
    b[BIO.FORAGING] = hunger;
    const intake = foodAvailable ? ledger.transfer(POOL.PATCH, POOL.GUT, 0.0015 * hunger * dt) : 0;
    b[BIO.INTAKE_RATE] = intake / dt;
    b[BIO.FASTING] = intake > 1e-12 ? 0 : b[BIO.FASTING] + dt;

    // Allosteric ATP inhibition and positive implicit substrate depletion.
    const substrate = ledger.value(POOL.GUT);
    const vmax = this.lesioned(0) ? 0 : DIGESTION_VMAX / (1 + ledger.value(POOL.ATP) / 0.03);
    const remaining = michaelisRemaining(substrate, dt, vmax, DIGESTION_KM);
    b[BIO.UPTAKE_RATE] = ledger.transfer(POOL.GUT, POOL.BLOOD, Math.min(vmax * dt, substrate - remaining)) / dt;

    // Undiluted antithetic rails. A common implicit annihilation preserves their difference.
    const setpoint = b[BIO.BLOOD_SETPOINT];
    const blood = ledger.value(POOL.BLOOD);
    if (!this.lesioned(5)) {
      const z1 = b[BIO.Z1] + dt * setpoint;
      const z2 = b[BIO.Z2] + dt * blood;
      const k = 2 * dt;
      const q = 1 + k * (z1 + z2);
      const common = 2 * k * z1 * z2 / (q + Math.sqrt(q * q - 4 * k * k * z1 * z2));
      b[BIO.Z1] = z1 - common;
      b[BIO.Z2] = z2 - common;
    }
    const command = 0.1 * (setpoint - blood) + (this.lesioned(5) ? 0 : 0.2 * (b[BIO.Z1] - b[BIO.Z2]));
    b[BIO.PHASE] = b[BIO.FASTING] < 5 ? 0 : b[BIO.GLYCOGEN] > 1e-6 ? 1 : ledger.value(POOL.STORES) > 5e-4 ? 2 : 3;
    const ketogenic = !this.lesioned(4) && b[BIO.PHASE] === 2;
    b[BIO.KETONES] += dt / (20 + dt) * ((ketogenic ? 1 : 0) - b[BIO.KETONES]);
    b[BIO.PROTEOLYSIS_RATE] = 0;
    if (command > 0) {
      const desired = Math.min(0.002, command) * dt;
      const fatAccess = b[BIO.GLYCOGEN] > 1e-6 ? 1 : this.lesioned(4) ? 0.15 : 0.3 + 0.7 * b[BIO.KETONES];
      const mobilized = ledger.transfer(POOL.STORES, POOL.BLOOD, Math.min(desired, 0.0015 * fatAccess * dt));
      b[BIO.GLYCOGEN] = Math.max(0, b[BIO.GLYCOGEN] - mobilized);
      const tissueAvailable = Math.max(0, ledger.value(POOL.TISSUE) - b[BIO.A] - b[BIO.T] - b[BIO.V]);
      const proteolysis = ledger.transfer(POOL.TISSUE, POOL.BLOOD, Math.min(tissueAvailable, Math.max(0, desired - mobilized)));
      b[BIO.PROTEOLYSIS_RATE] = proteolysis / dt;
    } else {
      const stored = ledger.transfer(POOL.BLOOD, POOL.STORES, Math.min(-command, 0.002) * dt);
      b[BIO.GLYCOGEN] += Math.min(stored, Math.max(0, 0.03 - b[BIO.GLYCOGEN]));
    }

    // ATP synthesis: an explicit 65% energetic yield; the remaining 35% enters heat.
    const fuel = Math.min(ledger.value(POOL.BLOOD), Math.max(0, 0.02 - ledger.value(POOL.ATP)) / 0.65, 0.002 * dt);
    ledger.transfer(POOL.BLOOD, POOL.ATP, fuel * 0.65);
    ledger.transfer(POOL.BLOOD, POOL.HEAT, fuel * 0.35);
    b[BIO.BASAL_RATE] = ledger.transfer(POOL.ATP, POOL.HEAT, 0.0003 * b[BIO.BASAL_MULTIPLIER] * dt) / dt;

    // A/T/V are real energetic subinventories of TISSUE, not extra energy pools.
    const a = b[BIO.A] / (b[BIO.A] + 0.005);
    const t = b[BIO.T] / (b[BIO.T] + 0.005);
    const v = b[BIO.V] / (b[BIO.V] + 0.005);
    this.chemicalCycle(BIO.A, this.lesioned(1) ? 0 : 0.000025 * a * t * v, dt);
    this.chemicalCycle(BIO.T, this.lesioned(2) ? 0 : 0.000017 * a * v, dt);
    this.chemicalCycle(BIO.V, this.lesioned(3) ? 0 : 0.000017 * a * t, dt);

    const hypoglycemic = ledger.value(POOL.BLOOD) < 0.008;
    if (hypoglycemic) b[BIO.HYPOGLYCEMIA_TIME] += dt;
    if (ledger.value(POOL.ATP) < 1e-6 || ledger.value(POOL.BLOOD) < 0.00005 ||
        Math.min(b[BIO.A], b[BIO.T], b[BIO.V]) < 0.001 || ledger.value(POOL.TISSUE) < 0.031) {
      b[BIO.DAMAGE] += dt;
    } else b[BIO.DAMAGE] = Math.max(0, b[BIO.DAMAGE] - dt * 0.1);
    if (b[BIO.DAMAGE] >= 15) this.die();
  }
}
