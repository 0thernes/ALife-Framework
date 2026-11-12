import { EnergyLedger, POOL } from './ledger.ts';
import { Metabolism, BIO } from './metabolism.ts';
import { CHEM, MOIETY_WEIGHTS, MOIETY_ENERGY, FISSION_COST } from './chemistry.ts';

export const FISSION = Object.freeze({ DIVISIONS: 58, GENERATION: 59 });
export const EMPTY_DAUGHTER_POOLS: readonly number[] = Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
export interface FissionReceipt {
  division: number;
  generation: number;
  energyTransferredKJ: number;
  moietiesTransferred: number;
  fissionHeatKJ: number;
  energyBeforeKJ: number;
  energyAfterKJ: number;
  moietiesBefore: number;
  moietiesAfter: number;
}

function scratch(): Metabolism {
  const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  ledger.initialize(EMPTY_DAUGHTER_POOLS);
  return new Metabolism(ledger, new Float64Array(64));
}

function copyBody(source: Metabolism, destination: Metabolism): void {
  destination.bio.set(source.bio);
  destination.ledger.pools.set(source.ledger.pools);
  destination.ledger.compensation.set(source.ledger.compensation);
  destination.ledger.state.set(source.ledger.state);
}

function bufferAt(body: Metabolism, index: number): ArrayBufferLike {
  return index === 0 ? body.bio.buffer : index === 1 ? body.ledger.pools.buffer :
    index === 2 ? body.ledger.compensation.buffer : body.ledger.state.buffer;
}

/** A reusable staged transaction. Allocate once, then use with preallocated child arenas.
 * Scratch state and receipt are not authoritative; committed mother/daughter arrays are.
 */
export class FissionTransaction {
  private readonly parentStage = scratch();
  private readonly childStage = scratch();
  private readonly receipt: FissionReceipt = {
    division: 0, generation: 0, energyTransferredKJ: 0, moietiesTransferred: 0,
    fissionHeatKJ: 0, energyBeforeKJ: 0, energyAfterKJ: 0, moietiesBefore: 0, moietiesAfter: 0,
  };

  /** Returned receipt is a reusable view; copy it outside the simulation loop for archival use. */
  divide(mother: Metabolism, daughter: Metabolism): Readonly<FissionReceipt> {
    mother.ledger.assertValid();
    mother.assertValid();
    daughter.ledger.assertValid();
    if (!mother.alive || mother.bio[CHEM.READY] !== 1 || !mother.chemistry.ready) {
      throw new Error('Chemoton has not completed the material/template fission gate');
    }
    for (let a = 0; a < 4; a++) {
      for (let b = 0; b < 4; b++) {
        if (bufferAt(mother, a) === bufferAt(daughter, b)) throw new Error('Fission requires independent mother and daughter storage');
      }
    }
    for (let i = 0; i < daughter.bio.length; i++) {
      if (daughter.bio[i] !== 0) throw new Error('Daughter slot must be empty');
    }
    for (let i = 0; i < 11; i++) {
      if (daughter.ledger.pools[i] !== 0 || daughter.ledger.compensation[i] !== 0) throw new Error('Daughter energy must start empty');
    }
    for (let i = 0; i < 7; i++) {
      if (daughter.ledger.state[i] !== 0) throw new Error('Daughter ledger metadata must start empty');
    }
    const priorDivisions = mother.bio[FISSION.DIVISIONS];
    const priorGeneration = mother.bio[FISSION.GENERATION];
    if (!Number.isSafeInteger(priorDivisions) || priorDivisions < 0 || priorDivisions >= Number.MAX_SAFE_INTEGER ||
        !Number.isSafeInteger(priorGeneration) || priorGeneration < 0 || priorGeneration >= Number.MAX_SAFE_INTEGER) {
      throw new Error('Invalid or exhausted fission counters');
    }

    // All mutations occur in reusable staging views until both candidate cells validate.
    copyBody(mother, this.parentStage);
    copyBody(daughter, this.childStage);
    const parent = this.parentStage, child = this.childStage;
    const energyBefore = mother.ledger.total() + daughter.ledger.total();
    const moietiesBefore = mother.chemistry.totalMoieties();
    const paid = parent.ledger.transfer(POOL.ATP, POOL.HEAT, FISSION_COST);
    if (paid !== FISSION_COST) throw new Error('Insufficient ATP for fission');
    child.bio.set(parent.bio);
    let energyMoved = 0;
    for (let pool = POOL.GUT; pool <= POOL.ELASTIC; pool++) {
      const amount = parent.ledger.output(pool, parent.ledger.value(pool) * 0.5);
      child.ledger.input(pool, amount);
      energyMoved += amount;
    }

    let massMoved = 0;
    for (let slot = CHEM.S; slot <= CHEM.P8; slot++) {
      const half = parent.bio[slot] * 0.5;
      parent.bio[slot] -= half;
      child.bio[slot] = half;
      massMoved += half * MOIETY_WEIGHTS[slot - CHEM.EXTERNAL];
    }
    // External resource and previous waste are world-side inventories, never duplicated.
    child.bio[CHEM.EXTERNAL] = 0;
    child.bio[CHEM.WASTE] = 0;
    parent.bio[CHEM.MASS_EXPORTS] += massMoved;
    child.bio[CHEM.MASS_INITIAL] = 0;
    child.bio[CHEM.MASS_IMPORTS] = massMoved;
    child.bio[CHEM.MASS_EXPORTS] = 0;

    this.finishCell(parent, priorGeneration + 1, priorDivisions + 1);
    this.finishCell(child, priorGeneration + 1, 0);
    parent.ledger.assertValid(); parent.assertValid();
    child.ledger.assertValid(); child.assertValid();
    this.checkNewbornViability(parent);
    this.checkNewbornViability(child);
    const energyAfter = parent.ledger.total() + child.ledger.total();
    const massAfter = parent.chemistry.totalMoieties() + child.chemistry.totalMoieties();
    if (Math.abs(energyAfter - energyBefore) / Math.max(energyBefore, Number.MIN_VALUE) >= 1e-12 ||
        Math.abs(massAfter - moietiesBefore) / moietiesBefore >= 1e-12) {
      throw new Error('Fission joint energy or moiety closure failed');
    }

    this.receipt.division = priorDivisions + 1;
    this.receipt.generation = priorGeneration + 1;
    this.receipt.energyTransferredKJ = energyMoved;
    this.receipt.moietiesTransferred = massMoved;
    this.receipt.fissionHeatKJ = paid;
    this.receipt.energyBeforeKJ = energyBefore;
    this.receipt.energyAfterKJ = energyAfter;
    this.receipt.moietiesBefore = moietiesBefore;
    this.receipt.moietiesAfter = massAfter;
    copyBody(parent, mother);
    copyBody(child, daughter);
    return this.receipt;
  }

  private finishCell(cell: Metabolism, generation: number, divisions: number): void {
    const b = cell.bio;
    b[BIO.A] = MOIETY_ENERGY * cell.chemistry.autocatalyticMoieties();
    b[BIO.T] = MOIETY_ENERGY * cell.chemistry.membraneMoieties();
    b[BIO.V] = MOIETY_ENERGY * cell.chemistry.templateMoieties();
    b[BIO.GLYCOGEN] *= 0.5;
    b[BIO.Z1] *= 0.5; b[BIO.Z2] *= 0.5;
    b[BIO.BLOOD_SETPOINT] *= 0.5;
    b[BIO.BASAL_MULTIPLIER] *= 0.5;
    b[BIO.LAST_BLOOD] = cell.ledger.value(POOL.BLOOD);
    b[BIO.INITIAL_TISSUE] = cell.ledger.value(POOL.TISSUE);
    b[BIO.BLOOD_SLOPE] = 0; b[BIO.TTC] = 1e6;
    b[BIO.ELAPSED] = 0; b[BIO.FASTING] = 0; b[BIO.HYPOGLYCEMIA_TIME] = 0;
    b[BIO.PHASE] = 0;
    b[BIO.INTAKE_RATE] = 0; b[BIO.UPTAKE_RATE] = 0; b[BIO.BASAL_RATE] = 0; b[BIO.PROTEOLYSIS_RATE] = 0;
    b[CHEM.COMPLETED_COPIES] = 0; b[CHEM.READY] = 0;
    b.fill(0, CHEM.TRANSPORT_RATE, CHEM.POLYMER_RATE + 1);
    b[FISSION.DIVISIONS] = divisions; b[FISSION.GENERATION] = generation;
  }

  private checkNewbornViability(cell: Metabolism): void {
    if (!cell.alive || !cell.chemistry.viable || cell.ledger.value(POOL.TISSUE) < 0.031 ||
        cell.ledger.value(POOL.ATP) < 1e-6 || cell.ledger.value(POOL.BLOOD) < 0.00005 || cell.chemistry.ready) {
      throw new Error('Fission would leave a nonviable or already-ready newborn');
    }
  }
}
