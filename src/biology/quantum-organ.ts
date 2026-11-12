import { EnergyLedger, POOL } from './ledger.ts';
import { ENTITY_INT, randomUnit } from '../core/philox.ts';
import { createQuantumRegister } from '../core/quantum.ts';
import {
  classicalGate,
  controlledX,
   createClassicalControl,
  measureQubit,
  quantumGate,
  quantumProbabilities,
  validateClassicalControl,
  validateQuantumState,
} from '../core/quantum-operations.ts';
import type { QuantumGate } from '../core/quantum-operations.ts';

export const QUANTUM_ORGAN_ID = 7;
export const QUANTUM_ORGAN_MAX_QUBITS = 10;

export const QUANTUM_ORGAN_COSTS = Object.freeze({
  singleGateAtpKj: 1e-7,
  twoQubitGateAtpKj: 2.5e-7,
  measurementAtpKj: 5e-7,
  coherenceMaintenanceKjPerQubitSec: 2e-7,
});

/**
 * M007: Optional bounded Q <= 10 state-vector organ with matched ATP-debited
 * classical dephased control and addressed Philox projective measurement.
 * Makes zero claim of quantum hardware or unconditional advantage; coherent vs
 * dephased classical arms pay identical energetic prices per operation.
 */
export class QuantumSensoryOrgan {
  readonly qubits: number;
  readonly classical: boolean;
  readonly ledger: EnergyLedger;
  readonly state: Float64Array;
  readonly probabilities: Float64Array;
  readonly meta: Float64Array; // [atpSpentKj, gatesApplied, measurements, decoherenceEvents]

  constructor(
    ledger: EnergyLedger,
    qubits = 4,
    options: { classical?: boolean; stateBuffer?: Float64Array; metaBuffer?: Float64Array } = {},
  ) {
    if (!Number.isInteger(qubits) || qubits < 1 || qubits > QUANTUM_ORGAN_MAX_QUBITS) {
      throw new RangeError(`QuantumSensoryOrgan requires integer qubits in [1, ${QUANTUM_ORGAN_MAX_QUBITS}]`);
    }
    this.qubits = qubits;
    this.classical = options.classical ?? false;
    this.ledger = ledger;
    const expectedLen = this.classical ? (1 << qubits) : 2 * (1 << qubits);
    if (options.stateBuffer) {
      if (options.stateBuffer.length !== expectedLen) throw new RangeError('Mismatched quantum state buffer length');
      this.state = options.stateBuffer;
    } else {
      this.state = this.classical ? createClassicalControl(qubits) : createQuantumRegister(qubits);
    }
    this.probabilities = new Float64Array(1 << qubits);
    this.meta = options.metaBuffer ?? new Float64Array(4);
    if (this.meta.length < 4) throw new RangeError('QuantumSensoryOrgan metaBuffer requires >= 4 slots');
  }

  resetBasisZero(): void {
    this.state.fill(0);
    this.state[0] = 1;
  }

  private debitAtp(costKj: number): boolean {
    if (this.ledger.value(POOL.ATP) + 1e-18 < costKj) return false;
    const paid = this.ledger.transfer(POOL.ATP, POOL.HEAT, costKj);
    this.meta[0] += paid;
    return paid + 1e-18 >= costKj;
  }

  applyGate(target: number, gate: QuantumGate): boolean {
    this.assertValid();
    if (!this.debitAtp(QUANTUM_ORGAN_COSTS.singleGateAtpKj)) return false;
    if (this.classical) classicalGate(this.state, target, gate);
    else quantumGate(this.state, target, gate);
    this.meta[1] += 1;
    return true;
  }

  applyControlledX(control: number, target: number): boolean {
    this.assertValid();
    if (!this.debitAtp(QUANTUM_ORGAN_COSTS.twoQubitGateAtpKj)) return false;
    controlledX(this.state, control, target, this.classical);
    this.meta[1] += 1;
    return true;
  }

  maintainCoherence(dtSeconds: number): boolean {
    if (!Number.isFinite(dtSeconds) || dtSeconds <= 0) throw new RangeError('dtSeconds must be > 0');
    this.assertValid();
    const cost = QUANTUM_ORGAN_COSTS.coherenceMaintenanceKjPerQubitSec * this.qubits * dtSeconds;
    if (this.debitAtp(cost)) return true;
    // Unfunded coherence collapses off-diagonal phase information into diagonal classical probabilities
    if (!this.classical) {
      quantumProbabilities(this.state, this.probabilities);
      for (let basis = 0; basis < this.probabilities.length; basis++) {
        this.state[2 * basis] = Math.sqrt(Math.max(0, this.probabilities[basis]!));
        this.state[2 * basis + 1] = 0;
      }
      this.meta[3] += 1;
    }
    return false;
  }

  measure(target: number, seed: number, entityId: number, tick: number, drawIndex = 0): 0 | 1 | null {
    this.assertValid();
    if (!this.debitAtp(QUANTUM_ORGAN_COSTS.measurementAtpKj)) return null;
    const u = randomUnit(seed, ENTITY_INT, entityId, QUANTUM_ORGAN_ID, tick, target, drawIndex);
    const outcome = measureQubit(this.state, target, u, this.classical);
    this.meta[2] += 1;
    return outcome;
  }

  basisProbabilities(): Float64Array {
    this.assertValid();
    if (this.classical) {
      this.probabilities.set(this.state);
    } else {
      quantumProbabilities(this.state, this.probabilities);
    }
    return this.probabilities;
  }

  assertValid(): void {
    this.ledger.assertValid();
    if (this.classical) validateClassicalControl(this.state);
    else validateQuantumState(this.state);
    for (let i = 0; i < 4; i++) {
      if (!Number.isFinite(this.meta[i]) || this.meta[i]! < 0) throw new Error('Invalid QuantumSensoryOrgan metadata');
    }
  }
}
