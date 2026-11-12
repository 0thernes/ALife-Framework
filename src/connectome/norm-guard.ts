import { capacity, index, integer, receipt } from './common.ts';
import type { StorageReceipt } from './common.ts';

export interface GraphOperator {
  readonly unitCount: number;
  readonly edgeCount: number;
  rowStart(source: number): number;
  rowEnd(source: number): number;
  targetAt(edge: number): number;
  weightAt(edge: number): number;
  isEnabled(edge: number): boolean;
  validate(): void;
  receipt(): StorageReceipt;
}
export type ProtectionRing = 0 | 1 | 2;

/** Preallocated scratch, not authoritative organism state. Setup allocates; measure reuses it. */
export class NormWorkspace {
  readonly unitCount: number;
  readonly buffer: ArrayBuffer;
  readonly outgoingSums: Float64Array;
  readonly incomingSums: Float64Array;
  readonly outgoingCompensation: Float64Array;
  readonly incomingCompensation: Float64Array;
  readonly outgoingUpper: Float64Array;
  readonly incomingUpper: Float64Array;
  private readonly rounding: DataView;
  maxColumnUpper = 0;
  maxRowUpper = 0;
  lastBound = 0;

  constructor(unitCount: number) {
    integer(unitCount, 1, 0xffffffff, 'norm workspace units');
    capacity(48 * unitCount + 8);
    this.unitCount = unitCount;
    this.buffer = new ArrayBuffer(48 * unitCount + 8);
    this.outgoingSums = new Float64Array(this.buffer, 0, unitCount);
    this.incomingSums = new Float64Array(this.buffer, 8 * unitCount, unitCount);
    this.outgoingCompensation = new Float64Array(this.buffer, 16 * unitCount, unitCount);
    this.incomingCompensation = new Float64Array(this.buffer, 24 * unitCount, unitCount);
    this.outgoingUpper = new Float64Array(this.buffer, 32 * unitCount, unitCount);
    this.incomingUpper = new Float64Array(this.buffer, 40 * unitCount, unitCount);
    this.rounding = new DataView(this.buffer, 48 * unitCount, 8);
  }

  private nextUp(value: number): number {
    if (!Number.isFinite(value) || value < 0) throw new RangeError('Nonfinite norm arithmetic');
    if (value === 0) return Number.MIN_VALUE;
    this.rounding.setFloat64(0, value, true);
    const low = this.rounding.getUint32(0, true), high = this.rounding.getUint32(4, true);
    this.rounding.setUint32(0, (low + 1) >>> 0, true);
    this.rounding.setUint32(4, high + (low === 0xffffffff ? 1 : 0), true);
    const result = this.rounding.getFloat64(0, true);
    if (!Number.isFinite(result)) throw new RangeError('Norm upper bound overflow');
    return result;
  }
  private addUpper(a: number, b: number): number {
    const sum = a + b;
    if (!Number.isFinite(sum)) throw new RangeError('Norm sum overflow');
    // Error-free TwoSum residual under binary64 round-to-nearest, including gradual underflow.
    const virtualB = sum - a;
    const residual = (a - (sum - virtualB)) + (b - virtualB);
    return residual > 0 ? this.nextUp(sum) : sum;
  }
  private addCompensated(sums: Float64Array, compensation: Float64Array, at: number, value: number): void {
    const y = value - compensation[at], total = sums[at] + y;
    if (!Number.isFinite(total)) throw new RangeError('Compensated norm sum overflow');
    compensation[at] = (total - sums[at]) - y;
    sums[at] = total;
  }
  private sqrtProductUpper(a: number, b: number): number {
    if (a === 0 || b === 0) return 0;
    const product = a * b;
    if (!Number.isFinite(product)) throw new RangeError('Norm product overflow');
    // One representable step above a rounded product encloses the exact product.
    const upperProduct = this.nextUp(product);
    let root = Math.sqrt(upperProduct);
    if (!Number.isFinite(root) || root <= 0) throw new RangeError('Invalid norm square root');
    // Certify root >= upperProduct/root using an upward-rounded quotient. Unlike
    // squaring root, this remains useful when upperProduct is subnormal.
    // Do not assume a power
    // iteration estimate or an unverified sqrt approximation is an upper bound.
    for (let attempt = 0; attempt < 8; attempt++) {
      const quotient = upperProduct / root;
      if (!Number.isFinite(quotient)) throw new RangeError('Norm quotient verification overflow');
      if (this.nextUp(quotient) <= root) return root;
      root = this.nextUp(root);
    }
    throw new RangeError('Unable to certify norm square-root upper bound');
  }

  /** y[target] += weight*x[source]. Returns sqrt(||W||1_upper * ||W||inf_upper). */
  measure(graph: GraphOperator): number {
    this.lastBound = NaN; this.maxColumnUpper = NaN; this.maxRowUpper = NaN;
    if (graph.unitCount !== this.unitCount) throw new RangeError('Norm workspace shape mismatch');
    integer(graph.edgeCount, 0, 0xffffffff, 'graph edge count');
    graph.validate();
    this.outgoingSums.fill(0); this.incomingSums.fill(0);
    this.outgoingCompensation.fill(0); this.incomingCompensation.fill(0);
    this.outgoingUpper.fill(0); this.incomingUpper.fill(0);
    let cursor = 0;
    for (let source = 0; source < this.unitCount; source++) {
      const start = graph.rowStart(source), end = graph.rowEnd(source);
      if (start !== cursor) throw new RangeError('Graph rows do not partition edge storage');
      integer(end, start, graph.edgeCount, 'norm row end');
      for (let edge = start; edge < end; edge++) {
        const target = graph.targetAt(edge), weight = graph.weightAt(edge), enabled = graph.isEnabled(edge);
        index(target, this.unitCount);
        if (!Number.isFinite(weight)) throw new RangeError('Nonfinite graph weight');
        if (typeof enabled !== 'boolean') throw new TypeError('Graph mask must resolve to boolean');
        if (!enabled) continue;
        const magnitude = Math.abs(weight);
        this.addCompensated(this.outgoingSums, this.outgoingCompensation, source, magnitude);
        this.addCompensated(this.incomingSums, this.incomingCompensation, target, magnitude);
        this.outgoingUpper[source] = this.addUpper(this.outgoingUpper[source], magnitude);
        this.incomingUpper[target] = this.addUpper(this.incomingUpper[target], magnitude);
      }
      cursor = end;
    }
    if (cursor !== graph.edgeCount) throw new RangeError('Graph has unowned edges');
    let maxColumn = 0, maxRow = 0;
    for (let unit = 0; unit < this.unitCount; unit++) {
      maxColumn = Math.max(maxColumn, this.outgoingUpper[unit]);
      maxRow = Math.max(maxRow, this.incomingUpper[unit]);
    }
    const result = this.sqrtProductUpper(maxColumn, maxRow);
    this.maxColumnUpper = maxColumn; this.maxRowUpper = maxRow; this.lastBound = result;
    return result;
  }
  receipt(): StorageReceipt {
    return receipt('norm-workspace', 0, { compensatedAbsSums: 16 * this.unitCount, compensation: 16 * this.unitCount,
      directedUpperSums: 16 * this.unitCount, roundingScratch: 8 });
  }
}

/** Cooperative graph replacement gate. This is not hardware-backed immutable memory. */
export class ContractiveGraphSlot {
  readonly workspace: NormWorkspace;
  readonly #limit: number;
  readonly #ring: ProtectionRing;
  #graph: GraphOperator;
  constructor(graph: GraphOperator, ring: ProtectionRing, limit = 0.99) {
    integer(ring, 0, 2, 'protection ring');
    if (!Number.isFinite(limit) || limit <= 0 || limit >= 1) throw new RangeError('Contractive limit must lie in (0,1)');
    this.#ring = ring; this.#limit = limit;
    this.workspace = new NormWorkspace(graph.unitCount);
    capacity(graph.receipt().allocatedBytes + this.workspace.buffer.byteLength);
    if (this.workspace.measure(graph) > limit) throw new RangeError('Initial graph exceeds conservative norm limit');
    this.#graph = graph;
  }
  get ring(): ProtectionRing { return this.#ring; }
  get limit(): number { return this.#limit; }
  get current(): GraphOperator { return this.#graph; }
  /** Candidate is already quantized. A failed validation/guard leaves the current reference intact. */
  replace(candidate: GraphOperator): number {
    if (this.#ring === 0) throw new Error('Ring-0 graph replacement is forbidden');
    capacity(candidate.receipt().allocatedBytes + this.workspace.buffer.byteLength);
    const bound = this.workspace.measure(candidate);
    if (bound > this.#limit) throw new RangeError('Candidate exceeds conservative norm limit');
    this.#graph = candidate;
    return bound;
  }
  receipt(): StorageReceipt {
    const graph = this.#graph.receipt();
    return receipt(`${graph.format}+norm-guard`, graph.storedEdges, { ...graph.components, ...this.workspace.receipt().components });
  }
}
