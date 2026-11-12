import { arenaByteLength, arenaViews, createArena, MAX_ARENA_BYTES } from './arena.ts';
import type { Arena, MemoryBackend } from './arena.ts';
import { MATH_VERSION } from './math.ts';
import { RNG_VERSION } from './philox.ts';

// Version 2 introduced chemistry state; version 3 changes canonical physiology
// integration to five 10ms microsteps per 50ms gear. Old dynamics fail closed.
export const SNAPSHOT_VERSION = 3;
export const SNAPSHOT_HEADER_BYTES = 48;
const MAGIC = [65, 76, 73, 70, 69, 66, 73, 78]; // ALIFEBIN
const DIFF_MAGIC = [65, 76, 73, 70, 69, 88, 79, 82]; // ALIFEXOR
const DIFF_HEADER_BYTES = 28;
const MAX_SNAPSHOT_BYTES = MAX_ARENA_BYTES + SNAPSHOT_HEADER_BYTES;

/** Integrity checksum, not an authentication mechanism. SHA-256 receipts live in the run manifest. */
export function crc32(bytes: Uint8Array, zeroStart = -1, zeroEnd = -1): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= i >= zeroStart && i < zeroEnd ? 0 : bytes[i]!;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function encodeSnapshot(arena: Arena, metadata: { tick: number; seed: number }): Uint8Array {
  arena.wasmMemory?.assertStable();
  if (!Number.isInteger(metadata.tick) || metadata.tick < 0 || metadata.tick > 0xffffffff ||
      !Number.isInteger(metadata.seed) || metadata.seed < 0 || metadata.seed > 0xffffffff) {
    throw new RangeError('Snapshot tick and seed must be uint32');
  }
  const bytes = new Uint8Array(SNAPSHOT_HEADER_BYTES + arena.byteLength);
  const data = new DataView(bytes.buffer);
  bytes.set(MAGIC);
  data.setUint16(8, SNAPSHOT_VERSION, true);
  data.setUint16(10, SNAPSHOT_HEADER_BYTES, true);
  data.setUint16(12, MATH_VERSION, true);
  data.setUint16(14, RNG_VERSION, true);
  data.setUint32(16, metadata.tick, true);
  data.setUint32(20, metadata.seed, true);
  data.setUint32(24, arena.counts.units, true);
  data.setUint32(28, arena.counts.synapses, true);
  data.setUint32(32, arena.counts.vertices, true);
  data.setUint32(36, arena.byteLength, true);
  for (const view of arenaViews(arena)) {
    const start = SNAPSHOT_HEADER_BYTES + view.byteOffset - arena.byteOffset;
    if (view instanceof Float64Array) {
      for (let i = 0; i < view.length; i++) {
        if (!Number.isFinite(view[i])) throw new Error('Cannot snapshot non-finite state');
        data.setFloat64(start + i * 8, view[i]!, true);
      }
    } else if (view instanceof Uint32Array) {
      for (let i = 0; i < view.length; i++) data.setUint32(start + i * 4, view[i]!, true);
    } else bytes.set(view, start);
  }
  data.setUint32(40, crc32(bytes, 40, 44), true);
  return bytes;
}

export function decodeSnapshot(bytes: Uint8Array, options: { memoryBackend?: MemoryBackend } = {}): { arena: Arena; tick: number; seed: number } {
  if (bytes.length < SNAPSHOT_HEADER_BYTES || bytes.length > MAX_SNAPSHOT_BYTES) throw new Error('Invalid snapshot size');
  const data = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let i = 0; i < MAGIC.length; i++) if (bytes[i] !== MAGIC[i]) throw new Error('Invalid .alifebin magic');
  if (data.getUint16(8, true) !== SNAPSHOT_VERSION || data.getUint16(10, true) !== SNAPSHOT_HEADER_BYTES ||
      data.getUint16(12, true) !== MATH_VERSION || data.getUint16(14, true) !== RNG_VERSION ||
      data.getUint32(44, true) !== 0) throw new Error('Unsupported snapshot format or runtime version');
  const counts = { units: data.getUint32(24, true), synapses: data.getUint32(28, true), vertices: data.getUint32(32, true) };
  const byteLength = arenaByteLength(counts);
  if (data.getUint32(36, true) !== byteLength || bytes.length !== SNAPSHOT_HEADER_BYTES + byteLength) throw new Error('Snapshot dimensions do not match payload');
  if (data.getUint32(40, true) !== crc32(bytes, 40, 44)) throw new Error('Snapshot checksum mismatch');
  const arena = createArena(counts, options.memoryBackend);
  for (const view of arenaViews(arena)) {
    const start = SNAPSHOT_HEADER_BYTES + view.byteOffset - arena.byteOffset;
    if (view instanceof Float64Array) {
      for (let i = 0; i < view.length; i++) {
        const value = data.getFloat64(start + i * 8, true);
        if (!Number.isFinite(value)) throw new Error('Snapshot contains non-finite state');
        view[i] = value;
      }
    } else if (view instanceof Uint32Array) {
      for (let i = 0; i < view.length; i++) view[i] = data.getUint32(start + i * 4, true);
    } else view.set(bytes.subarray(start, start + view.byteLength));
  }
  // Reject noncanonical trailing padding rather than silently dropping bytes on re-encode.
  const paddingStart = arena.lesionMask.byteOffset + arena.lesionMask.byteLength - arena.byteOffset;
  for (let i = paddingStart; i < arena.byteLength; i++) if (bytes[SNAPSHOT_HEADER_BYTES + i] !== 0) throw new Error('Noncanonical snapshot padding');
  return { arena, tick: data.getUint32(16, true), seed: data.getUint32(20, true) };
}

/** Sparse XOR runs when smaller, otherwise a full target payload. No universal size bound. */
export function encodeXorDiff(base: Uint8Array, target: Uint8Array): Uint8Array {
  if (base.length > MAX_SNAPSHOT_BYTES || target.length > MAX_SNAPSHOT_BYTES) throw new RangeError('Diff exceeds snapshot cap');
  let sparseSize = 0;
  if (base.length === target.length) {
    let i = 0;
    while (i < target.length) {
      if (base[i] === target[i]) { i++; continue; }
      const start = i++;
      while (i < target.length && base[i] !== target[i]) i++;
      sparseSize += 8 + i - start;
    }
  } else sparseSize = Infinity;
  const full = sparseSize >= target.length;
  const payloadSize = full ? target.length : sparseSize;
  const patch = new Uint8Array(DIFF_HEADER_BYTES + payloadSize);
  const data = new DataView(patch.buffer);
  patch.set(DIFF_MAGIC);
  data.setUint16(8, 1, true);
  data.setUint16(10, full ? 1 : 0, true);
  data.setUint32(12, target.length, true);
  data.setUint32(16, crc32(base), true);
  data.setUint32(20, crc32(target), true);
  data.setUint32(24, payloadSize, true);
  if (full) patch.set(target, DIFF_HEADER_BYTES);
  else {
    let offset = DIFF_HEADER_BYTES;
    let i = 0;
    while (i < target.length) {
      if (base[i] === target[i]) { i++; continue; }
      const start = i++;
      while (i < target.length && base[i] !== target[i]) i++;
      data.setUint32(offset, start, true);
      data.setUint32(offset + 4, i - start, true);
      offset += 8;
      for (let j = start; j < i; j++) patch[offset++] = base[j]! ^ target[j]!;
    }
  }
  return patch;
}

export function applyXorDiff(base: Uint8Array, patch: Uint8Array): Uint8Array {
  if (base.length > MAX_SNAPSHOT_BYTES || patch.length < DIFF_HEADER_BYTES || patch.length > MAX_SNAPSHOT_BYTES + DIFF_HEADER_BYTES) throw new Error('Invalid diff size');
  const data = new DataView(patch.buffer, patch.byteOffset, patch.byteLength);
  for (let i = 0; i < DIFF_MAGIC.length; i++) if (patch[i] !== DIFF_MAGIC[i]) throw new Error('Invalid XOR diff magic');
  const mode = data.getUint16(10, true);
  const length = data.getUint32(12, true);
  if (data.getUint16(8, true) !== 1 || mode > 1 || length > MAX_SNAPSHOT_BYTES ||
      data.getUint32(24, true) !== patch.length - DIFF_HEADER_BYTES) throw new Error('Unsupported or malformed XOR diff');
  if (data.getUint32(16, true) !== crc32(base)) throw new Error('XOR diff base checksum mismatch');
  let result: Uint8Array;
  if (mode === 1) {
    if (patch.length !== DIFF_HEADER_BYTES + length) throw new Error('Full diff length mismatch');
    result = patch.slice(DIFF_HEADER_BYTES);
  } else {
    if (base.length !== length) throw new Error('Sparse diff length mismatch');
    result = base.slice();
    let offset = DIFF_HEADER_BYTES;
    let previousEnd = 0;
    while (offset < patch.length) {
      if (offset + 8 > patch.length) throw new Error('Truncated diff run header');
      const start = data.getUint32(offset, true);
      const count = data.getUint32(offset + 4, true);
      offset += 8;
      if (count === 0 || start < previousEnd || start + count > length || offset + count > patch.length) throw new Error('Invalid diff run');
      for (let i = 0; i < count; i++) result[start + i] = result[start + i]! ^ patch[offset + i]!;
      offset += count;
      previousEnd = start + count;
    }
  }
  if (crc32(result) !== data.getUint32(20, true)) throw new Error('XOR diff target checksum mismatch');
  return result;
}
