export const WASM_PAGE_BYTES = 65536;
export const MAX_FIXED_MEMORY_BYTES = 128 * 1024 * 1024;

/**
 * Fixed memory backing only. Numeric kernels still execute in JavaScript.
 * The own grow guard also blocks grow(0), which can detach a nonshared buffer.
 * This is a cooperative runtime contract, not protection from hostile same-realm code
 * invoking WebAssembly.Memory.prototype.grow.call(memory, 0) directly.
 */
export interface FixedWasmMemory {
  readonly memory: WebAssembly.Memory;
  readonly buffer: ArrayBuffer;
  readonly pages: number;
  readonly byteLength: number;
  readonly growthAttempts: number;
  assertStable(): void;
}

export function createFixedWasmMemory(requiredBytes: number): FixedWasmMemory {
  if (!Number.isSafeInteger(requiredBytes) || requiredBytes <= 0 || requiredBytes > MAX_FIXED_MEMORY_BYTES) {
    throw new RangeError('Fixed WASM memory size must be a positive integer up to 128 MiB');
  }
  if (typeof WebAssembly === 'undefined' || typeof WebAssembly.Memory !== 'function') {
    throw new Error('WebAssembly.Memory is unavailable; select the JavaScript arena explicitly');
  }
  const pages = Math.ceil(requiredBytes / WASM_PAGE_BYTES);
  const memory = new WebAssembly.Memory({ initial: pages, maximum: pages, shared: false });
  return guardFixedWasmMemory(memory, pages);
}

/** Wrap a trusted compiler-emitted fixed memory. Its maximum is verified by the build ABI/tests. */
export function guardFixedWasmMemory(memory: WebAssembly.Memory, pages: number): FixedWasmMemory {
  if (!Number.isSafeInteger(pages) || pages <= 0 || pages * WASM_PAGE_BYTES > MAX_FIXED_MEMORY_BYTES || memory.buffer.byteLength !== pages * WASM_PAGE_BYTES) {
    throw new RangeError('WASM memory does not match its declared fixed capacity');
  }
  const buffer = memory.buffer;
  let growthAttempts = 0;
  Object.defineProperty(memory, 'grow', {
    value: (_delta: number): never => {
      growthAttempts++;
      throw new RangeError('Fixed arena forbids memory.grow, including grow(0)');
    },
    writable: false,
    configurable: false,
  });
  Object.freeze(memory);
  return Object.freeze({
    memory, buffer, pages, byteLength: pages * WASM_PAGE_BYTES,
    get growthAttempts(): number { return growthAttempts; },
    assertStable(): void {
      if (memory.buffer !== buffer || buffer.byteLength !== pages * WASM_PAGE_BYTES) {
        throw new Error('Fixed WASM arena buffer detached or replaced');
      }
    },
  });
}
