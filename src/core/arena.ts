import { createFixedWasmMemory } from './wasm-memory.ts';
import type { FixedWasmMemory } from './wasm-memory.ts';

/** One fixed, aligned structure-of-arrays allocation. Allocation occurs only at setup/load. */
export type MemoryBackend = 'js' | 'wasm';
export interface ArenaCounts { units: number; synapses: number; vertices: number }
export interface Arena {
  buffer: ArrayBuffer;
  pools: Float64Array;
  compensation: Float64Array;
  bio: Float64Array;
  ledgerState: Float64Array;
  world: Float64Array;
  voltages: Float64Array;
  weights: Float64Array;
  pre: Uint32Array;
  post: Uint32Array;
  vertices: Float64Array;
  structuralMask: Uint8Array;
  lesionMask: Uint8Array;
  counts: Readonly<ArenaCounts>;
  byteLength: number;
  readonly allocatedByteLength: number;
  readonly byteOffset: number;
  readonly memoryBackend: MemoryBackend;
  readonly wasmMemory?: FixedWasmMemory;
}

export const DEFAULT_COUNTS: Readonly<ArenaCounts> = Object.freeze({ units: 256, synapses: 1024, vertices: 24 });
export const MAX_ARENA_BYTES = 128 * 1024 * 1024;

export function arenaByteLength(counts: ArenaCounts): number {
  if (!Number.isInteger(counts.units) || counts.units < 1 || counts.units > 1_000_000 ||
      !Number.isInteger(counts.synapses) || counts.synapses < 0 || counts.synapses > 8_000_000 ||
      !Number.isInteger(counts.vertices) || counts.vertices < 3 || counts.vertices > 1_000_000) {
    throw new RangeError('Invalid arena dimensions');
  }
  const floats = 11 + 11 + 64 + 8 + 16 + counts.units + counts.synapses + 3 * counts.vertices;
  const bytes = Math.ceil((8 * floats + 10 * counts.synapses) / 8) * 8;
  if (bytes > MAX_ARENA_BYTES) throw new RangeError('Arena exceeds 128 MiB bootstrap cap');
  return bytes;
}

export function createArena(options: Partial<ArenaCounts> = {}, memoryBackend: MemoryBackend = 'js'): Arena {
  if (memoryBackend !== 'js' && memoryBackend !== 'wasm') throw new RangeError('Unknown arena memory backend');
  const counts = Object.freeze({ ...DEFAULT_COUNTS, ...options });
  const byteLength = arenaByteLength(counts);
  const wasmMemory = memoryBackend === 'wasm' ? createFixedWasmMemory(byteLength) : undefined;
  const buffer = wasmMemory?.buffer ?? new ArrayBuffer(byteLength);
  const arena = bindArena(buffer, counts, { memoryBackend, wasmMemory });
  arena.structuralMask.fill(1);
  arena.lesionMask.fill(1);
  return arena;
}

/** Overlay compiler-owned fixed memory without touching authoritative state. Setup/load only. */
export function bindArena(buffer: ArrayBuffer, counts: ArenaCounts, options: {
  byteOffset?: number; memoryBackend?: MemoryBackend; wasmMemory?: FixedWasmMemory;
} = {}): Arena {
  const byteLength = arenaByteLength(counts);
  const byteOffset = options.byteOffset ?? 0;
  const memoryBackend = options.memoryBackend ?? 'js';
  if (!Number.isSafeInteger(byteOffset) || byteOffset < 0 || byteOffset % 8 !== 0 || byteOffset + byteLength > buffer.byteLength) {
    throw new RangeError('Invalid arena base offset or buffer capacity');
  }
  if (memoryBackend !== 'js' && memoryBackend !== 'wasm') throw new RangeError('Unknown arena memory backend');
  if (options.wasmMemory && options.wasmMemory.buffer !== buffer) throw new Error('Arena backing wrapper does not match buffer');
  let offset = byteOffset;
  function f64(length: number): Float64Array {
    const view = new Float64Array(buffer, offset, length);
    offset += length * 8;
    return view;
  }
  const pools = f64(11);
  const compensation = f64(11);
  const bio = f64(64);
  const ledgerState = f64(8);
  const world = f64(16);
  const voltages = f64(counts.units);
  const weights = f64(counts.synapses);
  const vertices = f64(counts.vertices * 3);
  const pre = new Uint32Array(buffer, offset, counts.synapses);
  offset += counts.synapses * 4;
  const post = new Uint32Array(buffer, offset, counts.synapses);
  offset += counts.synapses * 4;
  const structuralMask = new Uint8Array(buffer, offset, counts.synapses);
  offset += counts.synapses;
  const lesionMask = new Uint8Array(buffer, offset, counts.synapses);
  return { buffer, pools, compensation, bio, ledgerState, world, voltages, weights, pre, post, vertices,
    structuralMask, lesionMask, counts: Object.freeze({ ...counts }), byteLength, byteOffset,
    allocatedByteLength: buffer.byteLength, memoryBackend, wasmMemory: options.wasmMemory };
}

/** Setup/serialization helper; do not call inside a simulation tick. */
export function arenaViews(arena: Arena): (Float64Array | Uint32Array | Uint8Array)[] {
  return [arena.pools, arena.compensation, arena.bio, arena.ledgerState, arena.world, arena.voltages,
    arena.weights, arena.vertices, arena.pre, arena.post, arena.structuralMask, arena.lesionMask];
}
