import { capacity, delayQuantum, HEADER_BYTES, index, integer, length, receipt, validateHeader, validateMaskInput, writeHeader } from './common.ts';
import type { MaskInput, StorageReceipt } from './common.ts';
import { ceilFloat16, decodeFloat16, encodeFloat16, FLOAT16_MAX, roundEven } from './float16.ts';

export type PackedFormat = 'int8' | 'int4' | 'ternary';
export interface PackedInput extends MaskInput {
  format: PackedFormat;
  weights: ArrayLike<number>;
  tiles: ArrayLike<number>;
  delays: ArrayLike<number>;
  delayQuantumSeconds?: number;
}
const POW3 = [1, 3, 9, 27, 81] as const;

/** Setup-time quantization into bounded 32-slot blocks; no topology is implied. */
export class PackedSynapses {
  readonly format: PackedFormat;
  readonly edgeCount: number;
  readonly blockCount: number;
  readonly bytesPerBlock: number;
  readonly weightBytes: number;
  readonly buffer: ArrayBuffer;
  readonly metadataBuffer: ArrayBuffer;
  readonly delayBuffer?: ArrayBuffer;
  readonly delayQuantumSeconds: number;
  private readonly bytes: Uint8Array;
  private readonly data: DataView;
  private readonly delayData?: DataView;
  private readonly formatId: number;

  constructor(input: PackedInput) {
    const format = input.format;
    if (format !== 'int8' && format !== 'int4' && format !== 'ternary') throw new RangeError('Unknown packed format');
    integer(input.weights.length, 0, 0xffffffff, 'edge count');
    this.format = format;
    this.edgeCount = input.weights.length;
    this.blockCount = Math.ceil(this.edgeCount / 32);
    this.weightBytes = format === 'int8' ? 32 : format === 'int4' ? 16 : 7;
    this.bytesPerBlock = format === 'int8' ? 46 : format === 'int4' ? 28 : 19;
    this.formatId = format === 'int8' ? 3 : format === 'int4' ? 4 : 5;
    this.delayQuantumSeconds = input.delayQuantumSeconds ?? 0.0005;
    delayQuantum(this.delayQuantumSeconds);
    capacity(HEADER_BYTES + this.blockCount * (this.bytesPerBlock + (format === 'int8' ? 0 : 2)));
    length(input.tiles, this.blockCount, 'tile');
    length(input.delays, this.blockCount, 'block delay');
    validateMaskInput(input, this.edgeCount);
    const qmax = format === 'int8' ? 127 : format === 'int4' ? 7 : 1;
    for (let i = 0; i < this.edgeCount; i++) {
      if (!Number.isFinite(input.weights[i]) || Math.abs(input.weights[i]) > qmax * FLOAT16_MAX) throw new RangeError('Unrepresentable quantized weight');
    }
    for (let block = 0; block < this.blockCount; block++) {
      integer(input.tiles[block], 0, 65535, 'block tile');
      integer(input.delays[block], 0, 65535, 'shared block delay');
    }
    this.buffer = new ArrayBuffer(this.bytesPerBlock * this.blockCount);
    this.metadataBuffer = new ArrayBuffer(HEADER_BYTES);
    this.bytes = new Uint8Array(this.buffer);
    this.data = new DataView(this.buffer);
    if (format !== 'int8') {
      this.delayBuffer = new ArrayBuffer(2 * this.blockCount);
      this.delayData = new DataView(this.delayBuffer);
    }
    writeHeader(this.metadataBuffer, this.formatId, 0, this.edgeCount, this.blockCount, 0, this.delayQuantumSeconds);
    for (let block = 0; block < this.blockCount; block++) {
      const start = block * 32, stop = Math.min(start + 32, this.edgeCount), base = block * this.bytesPerBlock;
      let max = 0;
      for (let edge = start; edge < stop; edge++) max = Math.max(max, Math.abs(input.weights[edge]));
      const scaleBits = max === 0 ? encodeFloat16(1) : ceilFloat16(max / qmax);
      const scale = decodeFloat16(scaleBits);
      this.data.setUint16(base + this.weightBytes, scaleBits, true);
      this.data.setUint16(base + this.weightBytes + 2, input.tiles[block], true);
      if (format === 'int8') this.data.setUint16(base + 44, input.delays[block], true);
      else this.delayData!.setUint16(block * 2, input.delays[block], true);
      // Ternary zero is trit 1, including all non-edge padding lanes and three unused trits.
      if (format === 'ternary') this.bytes.fill(121, base, base + 7);
      for (let edge = start; edge < stop; edge++) {
        const lane = edge - start, quantized = roundEven(input.weights[edge] / scale);
        if (format === 'int8') this.data.setInt8(base + lane, quantized);
        else if (format === 'int4') this.bytes[base + (lane >>> 1)] |= (quantized & 15) << ((lane & 1) * 4);
        else this.bytes[base + Math.floor(lane / 5)] += quantized * POW3[lane % 5];
        if (!input.structural || input.structural[edge]) this.setMaskUnchecked(edge, false, true);
        if (!input.lesion || input.lesion[edge]) this.setMaskUnchecked(edge, true, true);
      }
    }
  }

  private quantizedAt(edge: number): number {
    const base = Math.floor(edge / 32) * this.bytesPerBlock, lane = edge % 32;
    if (this.format === 'int8') return this.data.getInt8(base + lane);
    if (this.format === 'int4') {
      const nibble = (this.bytes[base + (lane >>> 1)] >>> ((lane & 1) * 4)) & 15;
      return nibble >= 8 ? nibble - 16 : nibble;
    }
    return Math.floor(this.bytes[base + Math.floor(lane / 5)] / POW3[lane % 5]) % 3 - 1;
  }
  scaleAt(block: number): number {
    index(block, this.blockCount);
    return decodeFloat16(this.data.getUint16(block * this.bytesPerBlock + this.weightBytes, true));
  }
  tileAt(block: number): number {
    index(block, this.blockCount);
    return this.data.getUint16(block * this.bytesPerBlock + this.weightBytes + 2, true);
  }
  delayAt(block: number): number {
    index(block, this.blockCount);
    return this.format === 'int8' ? this.data.getUint16(block * this.bytesPerBlock + 44, true) : this.delayData!.getUint16(block * 2, true);
  }
  weightAt(edge: number): number {
    index(edge, this.edgeCount);
    return this.quantizedAt(edge) * this.scaleAt(Math.floor(edge / 32));
  }
  private maskOffset(edge: number, lesion: boolean): number {
    return Math.floor(edge / 32) * this.bytesPerBlock + this.weightBytes + 4 + (lesion ? 4 : 0) + ((edge % 32) >>> 3);
  }
  private maskAt(edge: number, lesion: boolean): boolean { return (this.bytes[this.maskOffset(edge, lesion)] & (1 << (edge & 7))) !== 0; }
  private setMaskUnchecked(edge: number, lesion: boolean, enabled: boolean): void {
    const offset = this.maskOffset(edge, lesion), bit = 1 << (edge & 7);
    this.bytes[offset] = enabled ? this.bytes[offset] | bit : this.bytes[offset] & ~bit;
  }
  isEnabled(edge: number): boolean { index(edge, this.edgeCount); return this.maskAt(edge, false) && this.maskAt(edge, true); }
  setStructural(edge: number, enabled: boolean): void {
    index(edge, this.edgeCount);
    if (typeof enabled !== 'boolean') throw new TypeError('Mask update must be boolean');
    this.setMaskUnchecked(edge, false, enabled);
  }
  setLesion(edge: number, enabled: boolean): void {
    index(edge, this.edgeCount);
    if (typeof enabled !== 'boolean') throw new TypeError('Mask update must be boolean');
    this.setMaskUnchecked(edge, true, enabled);
  }
  validate(): void {
    validateHeader(this.metadataBuffer, this.formatId, 0, this.edgeCount, this.blockCount, 0, this.delayQuantumSeconds);
    for (let block = 0; block < this.blockCount; block++) {
      if (!(this.scaleAt(block) > 0)) throw new RangeError('Invalid quantization scale');
      const base = block * this.bytesPerBlock;
      if (this.format === 'ternary') {
        for (let i = 0; i < 7; i++) if (this.bytes[base + i] > 242) throw new RangeError('Invalid ternary byte');
        if (Math.floor(this.bytes[base + 6] / 9) !== 13) throw new RangeError('Noncanonical ternary padding trits');
      }
      for (let lane = 0; lane < 32; lane++) {
        const edge = block * 32 + lane, q = this.quantizedAt(edge);
        if ((this.format === 'int8' && q === -128) || (this.format === 'int4' && q === -8)) throw new RangeError('Reserved quantized code');
        if (edge >= this.edgeCount && (q !== 0 || this.maskAt(edge, false) || this.maskAt(edge, true))) throw new RangeError('Nonzero block padding');
      }
    }
  }
  receipt(): StorageReceipt {
    return receipt(this.format, this.edgeCount, {
      metadata: HEADER_BYTES, quantizedWeights: this.weightBytes * this.blockCount,
      fp16Scales: 2 * this.blockCount, tileIds: 2 * this.blockCount, structuralMasks: 4 * this.blockCount,
      lesionMasks: 4 * this.blockCount, sharedDelays: 2 * this.blockCount,
    });
  }
}
