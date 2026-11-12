import { bindArena, DEFAULT_COUNTS, arenaByteLength } from './arena.ts';
import type { Arena } from './arena.ts';
import { guardFixedWasmMemory, WASM_PAGE_BYTES } from './wasm-memory.ts';
import { decodeSnapshot, encodeSnapshot, SNAPSHOT_VERSION } from './snapshot.ts';
import { validateSeed } from './seeds.ts';
import type { SeedMode } from './seeds.ts';
import { Simulation, LESIONS } from '../simulation.ts';
import type { LesionName } from '../simulation.ts';
import type { EnergyLedger } from '../biology/ledger.ts';
import type { Metabolism } from '../biology/metabolism.ts';
import type { Telemetry } from '../protocol.ts';

interface StatefulExports {
  memory: WebAssembly.Memory;
  alife_kernel_abi_version(): number;
  alife_state_schema_version(): number;
  alife_arena_ptr(): number;
  alife_arena_len(): number;
  alife_initialize(seed: number): number;
  alife_restore_metadata(seed: number, tick: number): number;
  alife_tick(): number;
  alife_seed(): number;
  alife_advance(ticks: number): number;
  alife_validate(): number;
  alife_set_food(enabled: number): number;
  alife_set_lesion(lesion: number): number;
}

/**
 * Stateful compiled backend for the current default-shape bootstrap simulation.
 * All ticks, ledger operations, physiology, chemistry and RNG run inside WASM.
 * The JS reference is used only for inspection/semantic diagnostics outside advance().
 */
export class WasmRuntime {
  readonly arena: Arena;
  readonly ledger: EnergyLedger;
  readonly metabolism: Metabolism;
  readonly seed: number;
  readonly backend = 'wasm-compute' as const;
  private readonly kernel: StatefulExports;
  private readonly inspection: Simulation;

  constructor(module: WebAssembly.Module, seed = 442, options: { seedMode?: SeedMode } = {}) {
    this.seed = validateSeed(seed, options.seedMode ?? 'practice');
    if (WebAssembly.Module.imports(module).length !== 0) throw new Error('WASM runtime must not import host capabilities');
    const instance = new WebAssembly.Instance(module);
    this.kernel = instance.exports as unknown as StatefulExports;
    if (this.kernel.alife_kernel_abi_version() !== 1 || this.kernel.alife_state_schema_version() !== SNAPSHOT_VERSION) {
      throw new Error('Unsupported stateful WASM ABI or snapshot schema');
    }
    if (this.kernel.alife_arena_len() !== arenaByteLength(DEFAULT_COUNTS)) throw new Error('WASM arena shape mismatch');
    const memory = this.kernel.memory;
    const backing = guardFixedWasmMemory(memory, memory.buffer.byteLength / WASM_PAGE_BYTES);
    this.arena = bindArena(backing.buffer, DEFAULT_COUNTS, {
      byteOffset: this.kernel.alife_arena_ptr() >>> 0, memoryBackend: 'wasm', wasmMemory: backing,
    });
    if (this.kernel.alife_initialize(this.seed) !== 0) throw new Error('WASM initialization failed');
    this.inspection = new Simulation(this.seed, { arena: this.arena, tick: 0 }, { seedMode: options.seedMode });
    this.ledger = this.inspection.ledger;
    this.metabolism = this.inspection.metabolism;
  }

  get tick(): number { return this.kernel.alife_tick() >>> 0; }
  get foodAvailable(): boolean { return this.arena.world[0] === 1; }
  get lesion(): LesionName { return LESIONS[this.arena.world[1]]; }

  setFood(enabled: boolean): void {
    if (typeof enabled !== 'boolean') throw new TypeError('Food switch must be boolean');
    if (this.kernel.alife_set_food(enabled ? 1 : 0) !== 0) throw new Error('WASM food intervention rejected');
  }
  setLesion(name: string): void {
    const lesion = LESIONS.indexOf(name as LesionName);
    if (lesion < 0 || this.kernel.alife_set_lesion(lesion) !== 0) throw new RangeError('Unknown or rejected lesion');
  }
  advance(ticks: number): void {
    if (!Number.isSafeInteger(ticks) || ticks < 0 || ticks > 10_000_000 || this.tick + ticks > 0xffffffff) throw new RangeError('Invalid bounded tick count');
    this.arena.wasmMemory!.assertStable();
    if (this.kernel.alife_advance(ticks) !== 0) throw new Error('WASM advance precondition failed');
  }
  tickOnce(): void { this.advance(1); }
  validate(): void {
    this.arena.wasmMemory!.assertStable();
    this.inspection.tick = this.tick;
    this.inspection.validate();
    if (this.kernel.alife_validate() !== 0) throw new Error('WASM state invariant failed');
  }
  snapshot(): Uint8Array { return encodeSnapshot(this.arena, { tick: this.tick, seed: this.seed }); }
  telemetry(running = false, speed = 1): Telemetry {
    this.inspection.tick = this.tick;
    const telemetry = this.inspection.telemetry(running, speed);
    telemetry.backend = 'CPU · compiled WASM FP64 numerical kernel · fixed memory · bounded telemetry copies';
    return telemetry;
  }
  static restore(module: WebAssembly.Module, bytes: Uint8Array, options: { seedMode?: SeedMode } = {}): WasmRuntime {
    const decoded = decodeSnapshot(bytes);
    if (decoded.arena.counts.units !== DEFAULT_COUNTS.units || decoded.arena.counts.synapses !== DEFAULT_COUNTS.synapses || decoded.arena.counts.vertices !== DEFAULT_COUNTS.vertices) {
      throw new Error('Compiled WASM backend currently supports the default arena shape only');
    }
    const runtime = new WasmRuntime(module, decoded.seed, options);
    const target = new Uint8Array(runtime.arena.buffer, runtime.arena.byteOffset, runtime.arena.byteLength);
    const source = new Uint8Array(decoded.arena.buffer, decoded.arena.byteOffset, decoded.arena.byteLength);
    target.set(source);
    if (runtime.kernel.alife_restore_metadata(decoded.seed, decoded.tick) !== 0) throw new Error('WASM checkpoint semantic validation failed');
    runtime.validate();
    return runtime;
  }
}
