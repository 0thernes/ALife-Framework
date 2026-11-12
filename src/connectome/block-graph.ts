import { capacity, index, integer, receipt, validateRows } from './common.ts';
import type { StorageReceipt } from './common.ts';
import type { PackedSynapses } from './packed.ts';

export interface BlockGraphInput {
  unitCount: number;
  rowPointers: ArrayLike<number>;
  targetBases: ArrayLike<number>;
  packed: PackedSynapses;
}

/** Every block belongs to one source row; lane j targets targetBases[tile]+j. */
export class BlockGraph {
  readonly unitCount: number;
  readonly edgeCount: number;
  readonly packed: PackedSynapses;
  readonly topologyBuffer: ArrayBuffer;
  readonly rowPointers: Uint32Array;
  readonly targetBases: Uint32Array;
  readonly delayQuantumSeconds: number;
  constructor(input: BlockGraphInput) {
    integer(input.unitCount, 1, 0xffffffff, 'unit count');
    integer(input.targetBases.length, 0, 65536, 'block target-base count');
    if (input.packed.edgeCount % 32 !== 0) throw new RangeError('Executable block graph requires full 32-lane blocks');
    const bytes = 4 * (input.unitCount + 1 + input.targetBases.length);
    capacity(bytes + input.packed.receipt().allocatedBytes);
    validateRows(input.rowPointers, input.unitCount, input.packed.blockCount);
    for (let i = 0; i < input.targetBases.length; i++) integer(input.targetBases[i], 0, input.unitCount - 32, 'block target base');
    input.packed.validate();
    for (let block = 0; block < input.packed.blockCount; block++) integer(input.packed.tileAt(block), 0, input.targetBases.length - 1, 'block tile reference');
    this.unitCount = input.unitCount; this.edgeCount = input.packed.edgeCount; this.packed = input.packed;
    this.delayQuantumSeconds = input.packed.delayQuantumSeconds;
    this.topologyBuffer = new ArrayBuffer(bytes);
    this.rowPointers = new Uint32Array(this.topologyBuffer, 0, this.unitCount + 1);
    this.targetBases = new Uint32Array(this.topologyBuffer, this.rowPointers.byteLength, input.targetBases.length);
    this.rowPointers.set(input.rowPointers); this.targetBases.set(input.targetBases);
  }
  rowStart(source: number): number { index(source, this.unitCount); return this.rowPointers[source] * 32; }
  rowEnd(source: number): number { index(source, this.unitCount); return this.rowPointers[source + 1] * 32; }
  targetAt(edge: number): number { index(edge, this.edgeCount); return this.targetBases[this.packed.tileAt(Math.floor(edge / 32))] + edge % 32; }
  weightAt(edge: number): number { return this.packed.weightAt(edge); }
  delayAt(edge: number): number { index(edge, this.edgeCount); return this.packed.delayAt(Math.floor(edge / 32)); }
  isEnabled(edge: number): boolean { return this.packed.isEnabled(edge); }
  setStructural(edge: number, enabled: boolean): void { this.packed.setStructural(edge, enabled); }
  setLesion(edge: number, enabled: boolean): void { this.packed.setLesion(edge, enabled); }
  validate(): void {
    validateRows(this.rowPointers, this.unitCount, this.packed.blockCount);
    for (let i = 0; i < this.targetBases.length; i++) integer(this.targetBases[i], 0, this.unitCount - 32, 'block target base');
    this.packed.validate();
    for (let i = 0; i < this.packed.blockCount; i++) integer(this.packed.tileAt(i), 0, this.targetBases.length - 1, 'block tile reference');
  }
  receipt(): StorageReceipt {
    return receipt(`${this.packed.format}-block-graph`, this.edgeCount, {
      ...this.packed.receipt().components, sourceBlockPointers: this.rowPointers.byteLength, targetBaseTable: this.targetBases.byteLength,
    });
  }
}
