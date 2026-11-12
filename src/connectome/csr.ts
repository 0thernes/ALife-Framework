import { bitAt, capacity, delayQuantum, HEADER_BYTES, index, initializeMask, integer, length, putBit, receipt, validateHeader, validateMaskInput, validateMaskPadding, validateRows, writeHeader } from './common.ts';
import type { MaskInput, StorageReceipt } from './common.ts';
import { decodeFloat16, encodeFloat16 } from './float16.ts';

export interface CsrInput extends MaskInput {
  unitCount: number;
  rowPointers: ArrayLike<number>;
  targets: ArrayLike<number>;
  weights: ArrayLike<number>;
  delays: ArrayLike<number>;
  delayQuantumSeconds?: number;
}
interface Plan {
  edges: number; units: number; segments: number; tiles: number; byteLength: number;
  delayOffset: number; maskOffset: number; components: Record<string, number>;
}

function validateInput(input: CsrInput, fp16: boolean): void {
  integer(input.unitCount, 1, 0xffffffff, 'unit count');
  integer(input.weights.length, 0, 0xffffffff, 'edge count');
  // Reject oversized shape before walking untrusted or enormous input arrays.
  capacity(HEADER_BYTES + 4 * (input.unitCount + 1) + (fp16 ? 5 : 9) * input.weights.length + 2 * Math.ceil(input.weights.length / 8));
  delayQuantum(input.delayQuantumSeconds ?? 0.0005);
  length(input.targets, input.weights.length, 'target');
  length(input.delays, input.weights.length, 'delay');
  validateRows(input.rowPointers, input.unitCount, input.weights.length);
  validateMaskInput(input, input.weights.length);
  for (let edge = 0; edge < input.weights.length; edge++) {
    integer(input.targets[edge], 0, input.unitCount - 1, 'target');
    integer(input.delays[edge], 0, 255, 'edge delay');
    if (fp16) encodeFloat16(input.weights[edge]);
    else if (!Number.isFinite(input.weights[edge]) || !Number.isFinite(Math.fround(input.weights[edge]))) throw new RangeError('Nonfinite FP32 weight');
  }
}
function fp32Plan(input: CsrInput): Plan {
  validateInput(input, false);
  const edges = input.weights.length, units = input.unitCount;
  const delayOffset = HEADER_BYTES + 4 * (units + 1) + 8 * edges, maskOffset = delayOffset + edges;
  return { edges, units, segments: 0, tiles: 0, delayOffset, maskOffset, byteLength: maskOffset + 2 * Math.ceil(edges / 8),
    components: { metadata: HEADER_BYTES, rowPointers: 4 * (units + 1), targets: 4 * edges, weights: 4 * edges,
      delays: edges, structuralMasks: Math.ceil(edges / 8), lesionMasks: Math.ceil(edges / 8) } };
}
function tiledPlan(input: CsrInput): Plan {
  validateInput(input, true);
  const edges = input.weights.length, units = input.unitCount, tiles = Math.ceil(units / 65536);
  let segments = 0;
  for (let row = 0; row < units; row++) {
    let previous = -1;
    for (let edge = input.rowPointers[row]; edge < input.rowPointers[row + 1]; edge++) {
      const tile = Math.floor(input.targets[edge] / 65536);
      if (tile !== previous) segments++;
      previous = tile;
    }
  }
  const delayOffset = HEADER_BYTES + 4 * (units + 1) + 4 * (segments + 1) + 4 * segments + 4 * tiles + 4 * edges;
  const maskOffset = delayOffset + edges, byteLength = maskOffset + 2 * Math.ceil(edges / 8);
  capacity(byteLength);
  return { edges, units, segments, tiles, delayOffset, maskOffset, byteLength,
    components: { metadata: HEADER_BYTES, rowTilePointers: 4 * (units + 1), segmentEdges: 4 * (segments + 1),
      segmentTiles: 4 * segments, tileBases: 4 * tiles, targets: 2 * edges, weights: 2 * edges,
      delays: edges, structuralMasks: Math.ceil(edges / 8), lesionMasks: Math.ceil(edges / 8) } };
}

abstract class SparseGraph {
  readonly unitCount: number;
  readonly edgeCount: number;
  readonly buffer: ArrayBuffer;
  readonly delays: Uint8Array;
  readonly structuralMask: Uint8Array;
  readonly lesionMask: Uint8Array;
  readonly delayQuantumSeconds: number;
  protected readonly plan: Plan;
  private readonly formatId: number;
  constructor(input: CsrInput, plan: Plan, formatId: number) {
    this.unitCount = plan.units; this.edgeCount = plan.edges; this.plan = plan; this.formatId = formatId;
    this.delayQuantumSeconds = input.delayQuantumSeconds ?? 0.0005;
    this.buffer = new ArrayBuffer(plan.byteLength);
    this.delays = new Uint8Array(this.buffer, plan.delayOffset, this.edgeCount);
    const maskBytes = Math.ceil(this.edgeCount / 8);
    this.structuralMask = new Uint8Array(this.buffer, plan.maskOffset, maskBytes);
    this.lesionMask = new Uint8Array(this.buffer, plan.maskOffset + maskBytes, maskBytes);
    this.delays.set(input.delays);
    initializeMask(this.structuralMask, input.structural, this.edgeCount);
    initializeMask(this.lesionMask, input.lesion, this.edgeCount);
    writeHeader(this.buffer, formatId, this.unitCount, this.edgeCount, plan.segments, plan.tiles, this.delayQuantumSeconds);
  }
  abstract rowStart(source: number): number;
  abstract rowEnd(source: number): number;
  abstract targetAt(edge: number): number;
  abstract weightAt(edge: number): number;
  delayAt(edge: number): number { index(edge, this.edgeCount); return this.delays[edge]; }
  isEnabled(edge: number): boolean { index(edge, this.edgeCount); return bitAt(this.structuralMask, edge) && bitAt(this.lesionMask, edge); }
  setStructural(edge: number, enabled: boolean): void { index(edge, this.edgeCount); putBit(this.structuralMask, edge, enabled); }
  setLesion(edge: number, enabled: boolean): void { index(edge, this.edgeCount); putBit(this.lesionMask, edge, enabled); }
  validate(): void {
    validateHeader(this.buffer, this.formatId, this.unitCount, this.edgeCount, this.plan.segments, this.plan.tiles, this.delayQuantumSeconds);
    validateMaskPadding(this.structuralMask, this.edgeCount); validateMaskPadding(this.lesionMask, this.edgeCount);
    for (let edge = 0; edge < this.edgeCount; edge++) {
      integer(this.targetAt(edge), 0, this.unitCount - 1, 'target');
      if (!Number.isFinite(this.weightAt(edge))) throw new RangeError('Nonfinite stored weight');
    }
  }
  receipt(): StorageReceipt { return receipt(this.formatId === 1 ? 'fp32-csr' : 'fp16-tiled-csr', this.edgeCount, { ...this.plan.components }); }
}

/** Arbitrary directed multigraph, including duplicate targets and empty source rows. */
export class Fp32Csr extends SparseGraph {
  readonly rowPointers: Uint32Array;
  readonly targets: Uint32Array;
  readonly weights: Float32Array;
  constructor(input: CsrInput) {
    super(input, fp32Plan(input), 1);
    this.rowPointers = new Uint32Array(this.buffer, HEADER_BYTES, this.unitCount + 1);
    this.targets = new Uint32Array(this.buffer, HEADER_BYTES + this.rowPointers.byteLength, this.edgeCount);
    this.weights = new Float32Array(this.buffer, HEADER_BYTES + this.rowPointers.byteLength + this.targets.byteLength, this.edgeCount);
    this.rowPointers.set(input.rowPointers); this.targets.set(input.targets); this.weights.set(input.weights);
  }
  rowStart(source: number): number { index(source, this.unitCount); return this.rowPointers[source]; }
  rowEnd(source: number): number { index(source, this.unitCount); return this.rowPointers[source + 1]; }
  targetAt(edge: number): number { index(edge, this.edgeCount); return this.targets[edge]; }
  weightAt(edge: number): number { index(edge, this.edgeCount); return this.weights[edge]; }
  override validate(): void { validateRows(this.rowPointers, this.unitCount, this.edgeCount); super.validate(); }
}

/** Arbitrary directed edges with explicit source->tile-segment->edge tables; no reordering. */
export class TiledFp16Csr extends SparseGraph {
  readonly rowTilePointers: Uint32Array;
  readonly segmentEdges: Uint32Array;
  readonly segmentTiles: Uint32Array;
  readonly tileBases: Uint32Array;
  readonly targets: Uint16Array;
  readonly weights: Uint16Array;
  constructor(input: CsrInput) {
    super(input, tiledPlan(input), 2);
    let offset = HEADER_BYTES;
    this.rowTilePointers = new Uint32Array(this.buffer, offset, this.unitCount + 1); offset += this.rowTilePointers.byteLength;
    this.segmentEdges = new Uint32Array(this.buffer, offset, this.plan.segments + 1); offset += this.segmentEdges.byteLength;
    this.segmentTiles = new Uint32Array(this.buffer, offset, this.plan.segments); offset += this.segmentTiles.byteLength;
    this.tileBases = new Uint32Array(this.buffer, offset, this.plan.tiles); offset += this.tileBases.byteLength;
    this.weights = new Uint16Array(this.buffer, offset, this.edgeCount); offset += this.weights.byteLength;
    this.targets = new Uint16Array(this.buffer, offset, this.edgeCount);
    for (let tile = 0; tile < this.plan.tiles; tile++) this.tileBases[tile] = tile * 65536;
    let segment = 0;
    for (let row = 0; row < this.unitCount; row++) {
      this.rowTilePointers[row] = segment;
      let previous = -1;
      for (let edge = input.rowPointers[row]; edge < input.rowPointers[row + 1]; edge++) {
        const tile = Math.floor(input.targets[edge] / 65536);
        if (tile !== previous) {
          this.segmentEdges[segment] = edge; this.segmentTiles[segment] = tile; segment++;
        }
        previous = tile;
        this.targets[edge] = input.targets[edge] - tile * 65536;
        this.weights[edge] = encodeFloat16(input.weights[edge]);
      }
    }
    this.rowTilePointers[this.unitCount] = segment;
    this.segmentEdges[segment] = this.edgeCount;
  }
  rowStart(source: number): number { index(source, this.unitCount); return this.segmentEdges[this.rowTilePointers[source]]; }
  rowEnd(source: number): number { index(source, this.unitCount); return this.segmentEdges[this.rowTilePointers[source + 1]]; }
  targetAt(edge: number): number {
    index(edge, this.edgeCount);
    let low = 0, high = this.plan.segments;
    while (low + 1 < high) {
      const middle = Math.floor((low + high) / 2);
      if (this.segmentEdges[middle] <= edge) low = middle; else high = middle;
    }
    return this.tileBases[this.segmentTiles[low]] + this.targets[edge];
  }
  weightAt(edge: number): number { index(edge, this.edgeCount); return decodeFloat16(this.weights[edge]); }
  override validate(): void {
    validateRows(this.rowTilePointers, this.unitCount, this.plan.segments);
    validateRows(this.segmentEdges, this.plan.segments, this.edgeCount);
    for (let i = 0; i < this.plan.segments; i++) {
      if (this.segmentEdges[i + 1] <= this.segmentEdges[i]) throw new RangeError('Empty or reversed tile segment');
      integer(this.segmentTiles[i], 0, this.plan.tiles - 1, 'segment tile');
    }
    for (let i = 0; i < this.plan.tiles; i++) if (this.tileBases[i] !== i * 65536) throw new RangeError('Invalid canonical tile base');
    super.validate();
  }
}
