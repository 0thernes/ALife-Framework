/** Fixed backing-store cap, not a hardware-tier capacity certification. */
export const MAX_STORAGE_BYTES = 512 * 1024 * 1024;
export const STORAGE_VERSION = 1;
export const HEADER_BYTES = 32;
export interface StorageReceipt {
  format: string;
  storedEdges: number;
  allocatedBytes: number;
  bytesPerStoredEdge: number | null;
  components: Record<string, number>;
  scope: 'retained-array-buffers-only';
}
export interface MaskInput { structural?: ArrayLike<number>; lesion?: ArrayLike<number> }

export function integer(value: number, min: number, max: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new RangeError(`Invalid ${name}`);
}
export function capacity(bytes: number): void {
  integer(bytes, 0, MAX_STORAGE_BYTES, 'storage capacity (512 MiB cap)');
}
export function index(value: number, count: number): void { integer(value, 0, count - 1, 'storage index'); }
export function length(input: ArrayLike<number>, expected: number, name: string): void {
  if (input.length !== expected) throw new RangeError(`Invalid ${name} length`);
}
export function delayQuantum(value: number): void {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError('Invalid delay quantum');
}
export function validateMaskInput(input: MaskInput, count: number): void {
  for (const mask of [input.structural, input.lesion]) {
    if (!mask) continue;
    length(mask, count, 'mask');
    for (let i = 0; i < count; i++) integer(mask[i], 0, 1, 'mask bit');
  }
}
export function validateRows(rows: ArrayLike<number>, units: number, edges: number): void {
  length(rows, units + 1, 'row pointer');
  if (rows[0] !== 0 || rows[units] !== edges) throw new RangeError('Invalid CSR endpoints');
  for (let i = 1; i <= units; i++) integer(rows[i], rows[i - 1], edges, 'CSR pointer');
}
export function bitAt(mask: Uint8Array, edge: number): boolean { return (mask[edge >>> 3] & (1 << (edge & 7))) !== 0; }
export function putBit(mask: Uint8Array, edge: number, enabled: boolean): void {
  if (typeof enabled !== 'boolean') throw new TypeError('Mask update must be boolean');
  const byte = edge >>> 3, bit = 1 << (edge & 7);
  mask[byte] = enabled ? mask[byte] | bit : mask[byte] & ~bit;
}
export function initializeMask(mask: Uint8Array, input: ArrayLike<number> | undefined, count: number): void {
  for (let i = 0; i < count; i++) if (!input || input[i] === 1) mask[i >>> 3] |= 1 << (i & 7);
}
export function validateMaskPadding(mask: Uint8Array, count: number): void {
  if (count % 8 && (mask[mask.length - 1] >>> (count % 8)) !== 0) throw new RangeError('Nonzero mask padding');
}
export function writeHeader(buffer: ArrayBuffer, format: number, units: number, edges: number, groups: number, tiles: number, quantum: number): void {
  const view = new DataView(buffer, 0, HEADER_BYTES);
  view.setUint32(0, 0x53434c41, true); // ALCS
  view.setUint16(4, STORAGE_VERSION, true);
  view.setUint16(6, format, true);
  view.setUint32(8, units, true);
  view.setUint32(12, edges, true);
  view.setUint32(16, groups, true);
  view.setUint32(20, tiles, true);
  view.setFloat64(24, quantum, true);
}
export function validateHeader(buffer: ArrayBuffer, format: number, units: number, edges: number, groups: number, tiles: number, quantum: number): void {
  const v = new DataView(buffer, 0, HEADER_BYTES);
  if (v.getUint32(0, true) !== 0x53434c41 || v.getUint16(4, true) !== STORAGE_VERSION || v.getUint16(6, true) !== format ||
      v.getUint32(8, true) !== units || v.getUint32(12, true) !== edges || v.getUint32(16, true) !== groups ||
      v.getUint32(20, true) !== tiles || v.getFloat64(24, true) !== quantum) throw new RangeError('Storage metadata mismatch');
}
export function receipt(format: string, storedEdges: number, components: Record<string, number>): StorageReceipt {
  const allocatedBytes = Object.values(components).reduce((sum, bytes) => sum + bytes, 0);
  return { format, storedEdges, allocatedBytes, bytesPerStoredEdge: storedEdges ? allocatedBytes / storedEdges : null, components, scope: 'retained-array-buffers-only' };
}
