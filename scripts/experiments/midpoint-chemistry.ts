/** Experimental only: no production import or acceptance claim. */
import { Chemistry, CHEM, REACTIONS, MOIETY_ENERGY, POLYMER_LENGTH } from '../../src/biology/chemistry.ts';
import { POOL } from '../../src/biology/ledger.ts';

function quantity(bio: Float64Array, reaction: number, slot: number, extent: number): number {
  return bio[slot] + REACTIONS[reaction].stoichiometry[slot - CHEM.EXTERNAL] * extent;
}

/**
 * Palindromic composition of reaction-specific midpoint extent maps. Each map
 * books the original stoichiometric vector and energy transfers. Both midpoint
 * prediction and final extent are donor/ATP limited before any writes.
 * Smooth unconstrained regions have a candidate second-order construction;
 * active limiters/events can reduce order and must be measured explicitly.
 */
export class MidpointChemistry extends Chemistry {
  /** Irreversible booked extents from this elementary map, not future state. */
  readonly lastReactionExtents = new Float64Array(REACTIONS.length);
  private rate(index: number, extent: number, precursor: boolean): number {
    const b = this.bio;
    if (index === 0) {
      const membrane = quantity(b, index, CHEM.T, extent), external = quantity(b, index, CHEM.EXTERNAL, extent);
      return precursor ? 0.005 * membrane / (0.25 + membrane) * external / (0.2 + external) : 0;
    }
    if (index === 1) {
      const catalyst = quantity(b, index, CHEM.A, extent), substrate = quantity(b, index, CHEM.S, extent);
      return (b[24] & 2) === 0 ? 0.006 * catalyst * substrate / (0.02 + substrate) : 0;
    }
    if (index === 2) return 0.5 * quantity(b, index, CHEM.A2, extent);
    if (index === 3) return 0.5 * quantity(b, index, CHEM.A3, extent) / (1 + quantity(b, index, CHEM.V, extent) / 0.5);
    if (index === 4) return 0.5 * quantity(b, index, CHEM.A4, extent) / (1 + quantity(b, index, CHEM.T_PRECURSOR, extent) / 0.5);
    if (index === 5) return 0.5 * quantity(b, index, CHEM.A5, extent);
    if (index === 6) {
      const precursorQuantity = quantity(b, index, CHEM.T_PRECURSOR, extent), r = quantity(b, index, CHEM.R, extent);
      return (b[24] & 4) === 0 ? 0.5 * precursorQuantity * r / (0.05 + r) : 0;
    }
    if (index <= 14) {
      if ((b[24] & 8) !== 0) return 0;
      const catalyst = quantity(b, index, CHEM.A, extent), monomer = quantity(b, index, CHEM.V, extent), r = quantity(b, index, CHEM.R, extent);
      const condensation = monomer / (0.05 + monomer) / (1 + r / 0.5);
      return (index === 7 ? 0.006 : 0.5) * catalyst / (0.5 + catalyst) * condensation * quantity(b, index, index === 7 ? CHEM.P8 : CHEM.P1 + index - 8, extent);
    }
    const slot = CHEM.A + index - 15;
    return (slot === CHEM.V ? 0.0003 : 0.0006) * quantity(b, index, slot, extent);
  }

  private boundedExtent(index: number, requested: number): number {
    const reaction = REACTIONS[index]; let extent = Math.max(0, requested);
    for (let i = 0; i < 20; i++) if (reaction.stoichiometry[i] < 0) extent = Math.min(extent, this.bio[CHEM.EXTERNAL + i] / -reaction.stoichiometry[i]);
    const cost = Math.max(0, reaction.tissueEnergy) + reaction.heatCost;
    if (cost > 0) extent = Math.min(extent, this.ledger.value(POOL.ATP) / cost);
    if (reaction.tissueEnergy < 0) extent = Math.min(extent, this.ledger.value(POOL.TISSUE) / -reaction.tissueEnergy);
    return extent;
  }

  private applyExtent(index: number, extent: number): void {
    if (extent <= 0) return;
    this.lastReactionExtents[index] += extent;
    const reaction = REACTIONS[index];
    if (reaction.tissueEnergy > 0) this.ledger.transfer(POOL.ATP, POOL.TISSUE, reaction.tissueEnergy * extent);
    if (reaction.heatCost > 0) this.ledger.transfer(POOL.ATP, POOL.HEAT, reaction.heatCost * extent);
    if (reaction.tissueEnergy < 0) this.ledger.transfer(POOL.TISSUE, POOL.DETRITUS, -reaction.tissueEnergy * extent);
    for (let i = 0; i < 20; i++) if (reaction.stoichiometry[i] !== 0) this.bio[CHEM.EXTERNAL + i] += reaction.stoichiometry[i] * extent;
  }

  override step(dt: number, precursorAvailable: boolean): void {
    if (!Number.isFinite(dt) || dt <= 0 || dt > 1 || typeof precursorAvailable !== 'boolean') throw new RangeError('Invalid experimental chemistry step');
    this.lastReactionExtents.fill(0);
    if (this.bio[8] !== 1) return;
    let transport = 0, returned = 0, lipid = 0, polymer = 0;
    const half = dt / 2;
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < REACTIONS.length; i++) {
      const index = pass === 0 ? i : REACTIONS.length - 1 - i;
      const predicted = this.boundedExtent(index, half * this.rate(index, 0, precursorAvailable) / 2);
      const extent = this.boundedExtent(index, half * this.rate(index, predicted, precursorAvailable));
      this.applyExtent(index, extent);
      if (index === 0) transport += extent;
      else if (index === 5) returned += extent;
      else if (index === 6) lipid += extent;
      else if (index >= 7 && index <= 14) {
        polymer += extent;
        if (index === 7 + POLYMER_LENGTH - 1) this.bio[CHEM.COMPLETED_COPIES] += extent;
      }
    }
    this.bio[CHEM.TRANSPORT_RATE] = transport / dt;
    this.bio[CHEM.AUTOCATALYSIS_RATE] = returned / dt;
    this.bio[CHEM.LIPID_RATE] = lipid / dt;
    this.bio[CHEM.POLYMER_RATE] = polymer / dt;
    this.bio[0] = MOIETY_ENERGY * this.autocatalyticMoieties();
    this.bio[1] = MOIETY_ENERGY * this.membraneMoieties();
    this.bio[2] = MOIETY_ENERGY * this.templateMoieties();
    this.bio[CHEM.READY] = this.ready ? 1 : 0;
  }
}
