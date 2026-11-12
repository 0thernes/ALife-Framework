import { EnergyLedger, POOL } from './ledger.ts';

/** Synthetic conserved-moiety chemistry; quantities are abstract units, not moles. */
export const CHEM = Object.freeze({
  EXTERNAL: 28, S: 29, A: 30, A2: 31, A3: 32, A4: 33, A5: 34,
  T_PRECURSOR: 35, R: 36, T: 37, V: 38,
  P1: 39, P2: 40, P3: 41, P4: 42, P5: 43, P6: 44, P7: 45, P8: 46,
  WASTE: 47, MASS_INITIAL: 48, MASS_IMPORTS: 49, MASS_EXPORTS: 50,
  TRANSPORT_RATE: 51, AUTOCATALYSIS_RATE: 52, LIPID_RATE: 53,
  POLYMER_RATE: 54, COMPLETED_COPIES: 55, READY: 56, MODEL_VERSION: 57,
});
export const CHEMISTRY_VERSION = 2;
export const POLYMER_LENGTH = 8;
export const MOIETY_ENERGY = 0.01;
export const ASSEMBLY_COST = 0.0002;
export const FISSION_COST = 0.001;
export const SPECIES_NAMES = Object.freeze([
  'X_ext', 'X', 'A1', 'A2', 'A3', 'A4', 'A5', 'T_prime', 'R', 'T', 'V',
  'pV_1', 'pV_2', 'pV_3', 'pV_4', 'pV_5', 'pV_6', 'pV_7', 'pV_8', 'W',
]);
export const MOIETY_WEIGHTS = Object.freeze([5, 5, 1, 6, 5, 3, 2, 1, 1, 2, 2, 1, 2, 3, 4, 5, 6, 7, 8, 1]);
export interface Reaction {
  readonly id: string;
  readonly stoichiometry: readonly number[];
  readonly tissueEnergy: number;
  readonly heatCost: number;
}

function reaction(id: string, changes: readonly (readonly [number, number])[], tissueEnergy = 0, heatCost = 0): Reaction {
  const coefficients = Array<number>(20).fill(0);
  for (const [slot, coefficient] of changes) coefficients[slot - CHEM.EXTERNAL] += coefficient;
  return Object.freeze({ id, stoichiometry: Object.freeze(coefficients), tissueEnergy, heatCost });
}

// X + A1 -> A2 -> A3 + W -> A4 + V -> A5 + T' -> 2 A1.
// V + pV_n -> pV_(n+1) + R; T' + R -> membrane T.
// Each complete metabolic cycle supplies one monomer and one membrane precursor.
const reactions: Reaction[] = [
  reaction('transport', [[CHEM.EXTERNAL, -1], [CHEM.S, 1]]),
  reaction('cycle-1-activation', [[CHEM.S, -1], [CHEM.A, -1], [CHEM.A2, 1]], 5 * MOIETY_ENERGY, ASSEMBLY_COST),
  reaction('cycle-2-waste', [[CHEM.A2, -1], [CHEM.A3, 1], [CHEM.WASTE, 1]], -MOIETY_ENERGY),
  reaction('cycle-3-monomer', [[CHEM.A3, -1], [CHEM.A4, 1], [CHEM.V, 1]]),
  reaction('cycle-4-lipid-precursor', [[CHEM.A4, -1], [CHEM.A5, 1], [CHEM.T_PRECURSOR, 1]]),
  reaction('cycle-5-autocatalytic-return', [[CHEM.A5, -1], [CHEM.A, 2]]),
  reaction('membrane-assembly', [[CHEM.T_PRECURSOR, -1], [CHEM.R, -1], [CHEM.T, 1]], 0, ASSEMBLY_COST),
  reaction('template-initiation', [[CHEM.V, -1], [CHEM.P1, 1], [CHEM.R, 1]], 0, ASSEMBLY_COST),
];
for (let n = 1; n < POLYMER_LENGTH; n++) {
  reactions.push(reaction(`template-elongation-${n}`, [[CHEM.V, -1], [CHEM.P1 + n - 1, -1], [CHEM.P1 + n, 1], [CHEM.R, 1]], 0, ASSEMBLY_COST));
}
for (let slot: number = CHEM.A; slot <= CHEM.P8; slot++) {
  const weight = MOIETY_WEIGHTS[slot - CHEM.EXTERNAL];
  reactions.push(reaction(`turnover-${SPECIES_NAMES[slot - CHEM.EXTERNAL]}`, [[slot, -1], [CHEM.WASTE, weight]], -MOIETY_ENERGY * weight));
}
export const REACTIONS: readonly Reaction[] = Object.freeze(reactions);

/** Original explicit network coupled to the whole-body energy ledger.
 * Every mutable species, flux and accounting value belongs to bio[28..57].
 */
export class Chemistry {
  readonly ledger: EnergyLedger;
  readonly bio: Float64Array;
  constructor(ledger: EnergyLedger, bio: Float64Array) {
    if (bio.length !== 64) throw new RangeError('Chemistry requires the 64-slot physiology arena');
    this.ledger = ledger;
    this.bio = bio;
  }

  initialize(): void {
    const b = this.bio;
    b.fill(0, CHEM.EXTERNAL, 64);
    b[CHEM.EXTERNAL] = 10;
    b[CHEM.S] = 0.05;
    b[CHEM.A] = 1;
    b[CHEM.T] = 0.5;
    b[CHEM.V] = 0.125;
    b[CHEM.P8] = 0.125;
    b[CHEM.MODEL_VERSION] = CHEMISTRY_VERSION;
    b[CHEM.MASS_INITIAL] = this.totalMoieties();
    this.syncEnergyInventories();
    if (this.chemicalEnergy() > this.ledger.value(POOL.TISSUE)) throw new Error('Initial tissue cannot fund chemical inventories');
  }

  totalMoieties(): number {
    let total = 0, compensation = 0;
    for (let i = 0; i < 20; i++) {
      const term = this.bio[CHEM.EXTERNAL + i] * MOIETY_WEIGHTS[i];
      const next = total + term;
      compensation += Math.abs(total) >= Math.abs(term) ? (total - next) + term : (term - next) + total;
      total = next;
    }
    return total + compensation;
  }

  massResidual(): number {
    const expected = this.bio[CHEM.MASS_INITIAL] + this.bio[CHEM.MASS_IMPORTS];
    const actual = this.totalMoieties() + this.bio[CHEM.MASS_EXPORTS];
    if (!Number.isFinite(expected) || expected <= 0 || !Number.isFinite(actual) || actual < 0) return Infinity;
    return Math.abs(actual - expected) / expected;
  }

  autocatalyticMoieties(): number {
    let total = 0;
    for (let slot: number = CHEM.A; slot <= CHEM.A5; slot++) total += this.bio[slot] * MOIETY_WEIGHTS[slot - CHEM.EXTERNAL];
    return total;
  }
  membraneMoieties(): number { return this.bio[CHEM.T_PRECURSOR] + this.bio[CHEM.R] + 2 * this.bio[CHEM.T]; }
  templateMoieties(): number {
    let total = 2 * this.bio[CHEM.V];
    for (let n = 1; n <= POLYMER_LENGTH; n++) total += n * this.bio[CHEM.P1 + n - 1];
    return total;
  }
  chemicalEnergy(): number {
    return MOIETY_ENERGY * (this.autocatalyticMoieties() + this.membraneMoieties() + this.templateMoieties());
  }
  private syncEnergyInventories(): void {
    this.bio[0] = MOIETY_ENERGY * this.autocatalyticMoieties();
    this.bio[1] = MOIETY_ENERGY * this.membraneMoieties();
    this.bio[2] = MOIETY_ENERGY * this.templateMoieties();
  }

  /** Limit all donors and ATP cost before any species write. */
  private perform(index: number, requested: number): number {
    const r = REACTIONS[index];
    let extent = Math.max(0, requested);
    for (let i = 0; i < 20; i++) {
      if (r.stoichiometry[i] < 0) extent = Math.min(extent, this.bio[CHEM.EXTERNAL + i] / -r.stoichiometry[i]);
    }
    const atpCost = Math.max(0, r.tissueEnergy) + r.heatCost;
    if (atpCost > 0) extent = Math.min(extent, this.ledger.value(POOL.ATP) / atpCost);
    if (r.tissueEnergy < 0) extent = Math.min(extent, this.ledger.value(POOL.TISSUE) / -r.tissueEnergy);
    if (extent <= 0) return 0;
    if (r.tissueEnergy > 0) this.ledger.transfer(POOL.ATP, POOL.TISSUE, r.tissueEnergy * extent);
    if (r.heatCost > 0) this.ledger.transfer(POOL.ATP, POOL.HEAT, r.heatCost * extent);
    if (r.tissueEnergy < 0) this.ledger.transfer(POOL.TISSUE, POOL.DETRITUS, -r.tissueEnergy * extent);
    for (let i = 0; i < 20; i++) {
      const coefficient = r.stoichiometry[i];
      if (coefficient !== 0) this.bio[CHEM.EXTERNAL + i] += coefficient * extent;
    }
    return extent;
  }

  get viable(): boolean { return this.bio[CHEM.A] >= 0.1 && this.bio[CHEM.T] >= 0.05 && this.bio[CHEM.P8] >= 0.0125; }
  get ready(): boolean {
    return this.bio[8] === 1 && this.bio[CHEM.A] >= 1.8 && this.bio[CHEM.T] >= 0.9 &&
      this.bio[CHEM.P8] >= 0.25 && this.bio[CHEM.COMPLETED_COPIES] >= 0.125 && this.ledger.value(POOL.ATP) >= FISSION_COST;
  }

  step(dt: number, precursorAvailable: boolean): void {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 1 || typeof precursorAvailable !== 'boolean') throw new RangeError('Invalid chemistry step');
    const b = this.bio;
    if (b[8] !== 1) return;
    const a = b[CHEM.A] / (0.5 + b[CHEM.A]);
    const t = b[CHEM.T] / (0.25 + b[CHEM.T]);
    const lesions = b[24];
    b[CHEM.TRANSPORT_RATE] = this.perform(0, precursorAvailable ? 0.005 * t * b[CHEM.EXTERNAL] / (0.2 + b[CHEM.EXTERNAL]) * dt : 0) / dt;
    const k5 = 0.5 * dt;
    // Reverse pathway order holds each fresh intermediate until the next chemistry step.
    b[CHEM.AUTOCATALYSIS_RATE] = this.perform(5, b[CHEM.A5] * k5 / (1 + k5)) / dt;
    const k4 = 0.5 * dt / (1 + b[CHEM.T_PRECURSOR] / 0.5);
    this.perform(4, b[CHEM.A4] * k4 / (1 + k4));
    const k3 = 0.5 * dt / (1 + b[CHEM.V] / 0.5);
    this.perform(3, b[CHEM.A3] * k3 / (1 + k3));
    this.perform(2, b[CHEM.A2] * k5 / (1 + k5));
    this.perform(1, (lesions & 2) === 0 ? 0.006 * b[CHEM.A] * b[CHEM.S] / (0.02 + b[CHEM.S]) * dt : 0);
    b[CHEM.LIPID_RATE] = this.perform(6, (lesions & 4) === 0 ? 0.5 * b[CHEM.T_PRECURSOR] * b[CHEM.R] / (0.05 + b[CHEM.R]) * dt : 0) / dt;
    let polymerExtent = 0;
    if ((lesions & 8) === 0) {
      const condensation = b[CHEM.V] / (0.05 + b[CHEM.V]) / (1 + b[CHEM.R] / 0.5);
      for (let n = POLYMER_LENGTH - 1; n >= 1; n--) {
        const extent = this.perform(7 + n, 0.5 * a * condensation * b[CHEM.P1 + n - 1] * dt);
        polymerExtent += extent;
        if (n === POLYMER_LENGTH - 1) b[CHEM.COMPLETED_COPIES] += extent;
      }
      polymerExtent += this.perform(7, 0.006 * a * condensation * b[CHEM.P8] * dt);
    }
    b[CHEM.POLYMER_RATE] = polymerExtent / dt;
    for (let slot: number = CHEM.A; slot <= CHEM.P8; slot++) {
      const amount = b[slot];
      const rate = slot === CHEM.V ? 0.0003 : 0.0006;
      this.perform(15 + slot - CHEM.A, amount - amount / (1 + rate * dt));
    }
    this.syncEnergyInventories();
    b[CHEM.READY] = this.ready ? 1 : 0;
  }

  deactivate(): void {
    this.ledger.transfer(POOL.TISSUE, POOL.DETRITUS, this.chemicalEnergy());
    for (let slot = CHEM.S; slot <= CHEM.P8; slot++) {
      this.bio[CHEM.WASTE] += this.bio[slot] * MOIETY_WEIGHTS[slot - CHEM.EXTERNAL];
      this.bio[slot] = 0;
    }
    this.bio.fill(0, CHEM.TRANSPORT_RATE, CHEM.POLYMER_RATE + 1);
    this.bio[CHEM.READY] = 0;
    this.syncEnergyInventories();
  }

  assertValid(): void {
    const b = this.bio;
    if (b[CHEM.MODEL_VERSION] !== CHEMISTRY_VERSION) throw new Error('Unsupported chemistry state version');
    for (let slot = CHEM.EXTERNAL; slot <= CHEM.MODEL_VERSION; slot++) {
      if (!Number.isFinite(b[slot]) || b[slot] < 0) throw new Error('Invalid chemical species or accounting state');
    }
    if (!(this.massResidual() < 1e-12)) throw new Error('Chemical moiety mass closure failed');
    if (b[CHEM.READY] !== 0 && b[CHEM.READY] !== 1) throw new Error('Invalid chemical readiness flag');
    if (this.chemicalEnergy() > this.ledger.value(POOL.TISSUE) + 1e-12) throw new Error('Chemical inventories exceed tissue energy');
    if (Math.abs(b[0] - MOIETY_ENERGY * this.autocatalyticMoieties()) > 1e-12 ||
        Math.abs(b[1] - MOIETY_ENERGY * this.membraneMoieties()) > 1e-12 ||
        Math.abs(b[2] - MOIETY_ENERGY * this.templateMoieties()) > 1e-12) throw new Error('Chemical energy subinventory cache mismatch');
  }
}
