import { createArena } from './core/arena.ts';
import type { Arena } from './core/arena.ts';
import { randomUint32, WORLD_EXOG } from './core/philox.ts';
import { BASE_DT, dueGear } from './core/scheduler.ts';
import { encodeSnapshot, decodeSnapshot } from './core/snapshot.ts';
import { validateSeed } from './core/seeds.ts';
import type { SeedMode } from './core/seeds.ts';
import { EnergyLedger, POOL_NAMES, DEFAULT_POOLS } from './biology/ledger.ts';
import { Metabolism, BIO } from './biology/metabolism.ts';
import { PhysiologyIntegrator } from './biology/integrator.ts';
import { CHEM } from './biology/chemistry.ts';
import type { Telemetry } from './protocol.ts';

export const LESIONS = ['none', 'digestion', 'chemotonA', 'chemotonT', 'chemotonV', 'ketogenesis', 'controller', 'ttc', 'satiation'] as const;
export type LesionName = typeof LESIONS[number];
// world[] slots are part of the canonical snapshot, never UI-owned state.
const FOOD = 0, LESION = 1, GEARS = 2, ENVIRONMENT = 7;
export interface SimulationOptions { memoryBackend?: 'js' | 'wasm'; seedMode?: SeedMode }

export class Simulation {
  readonly arena: Arena;
  readonly ledger: EnergyLedger;
  readonly metabolism: Metabolism;
  readonly physiologyIntegrator: PhysiologyIntegrator;
  readonly seed: number;
  tick: number;

  constructor(seed = 442, restored?: { arena: Arena; tick: number }, options: SimulationOptions = {}) {
    this.seed = validateSeed(seed, options.seedMode ?? 'practice');
    this.arena = restored?.arena ?? createArena({}, options.memoryBackend);
    this.tick = restored?.tick ?? 0;
    this.ledger = new EnergyLedger(this.arena.pools, this.arena.compensation, this.arena.ledgerState);
    this.metabolism = new Metabolism(this.ledger, this.arena.bio);
    this.physiologyIntegrator = new PhysiologyIntegrator(this.metabolism);
    if (!restored) {
      this.ledger.initialize(DEFAULT_POOLS);
      this.metabolism.initialize();
      this.arena.world[FOOD] = 1;
      this.arena.world[LESION] = 0;
      this.arena.world[ENVIRONMENT] = randomUint32(this.seed, WORLD_EXOG, 0, 0, 0, 1, 0) / 0x100000000;
    }
    this.validate();
  }

  get foodAvailable(): boolean { return this.arena.world[FOOD] === 1; }
  get lesion(): LesionName { return LESIONS[this.arena.world[LESION]]; }

  setFood(enabled: boolean): void {
    if (typeof enabled !== 'boolean') throw new TypeError('Food switch must be boolean');
    this.arena.world[FOOD] = enabled ? 1 : 0;
  }
  setLesion(name: string): void {
    const next = LESIONS.indexOf(name as LesionName);
    if (next < 0) throw new RangeError('Unknown lesion.');
    const previous = this.lesion;
    if (previous !== 'none') this.metabolism.setLesion(previous, false);
    if (name !== 'none') this.metabolism.setLesion(name as Exclude<LesionName, 'none'>, true);
    this.arena.world[LESION] = next;
  }

  // The inner tick path performs numeric writes into preallocated views.
  // Telemetry construction, hashing and I/O occur outside this path.
  tickOnce(): void {
    if (this.tick >= 0xffffffff) throw new RangeError('RNG address tick exhausted; begin a new versioned experiment.');
    ++this.tick;
    for (let gear = 0; gear < 5; ++gear) {
      if (!dueGear(this.tick, gear)) continue;
      ++this.arena.world[GEARS + gear];
      if (gear === 2) {
        this.physiologyIntegrator.stepTicks(100, this.foodAvailable && this.arena.world[ENVIRONMENT] >= 0.12);
        this.ledger.assertValid();
      } else if (gear === 3) {
        // Resource access is a held external signal. It never creates energy:
        // ingestion can only transfer existing patch stock into the gut.
        this.arena.world[ENVIRONMENT] = randomUint32(this.seed, WORLD_EXOG, 0, 0, this.tick, 1, 0) / 0x100000000;
      }
    }
  }

  advance(ticks: number): void {
    if (!Number.isSafeInteger(ticks) || ticks < 0 || ticks > 10_000_000 || this.tick + ticks > 0xffffffff) throw new RangeError('Invalid bounded tick count.');
    for (let i = 0; i < ticks; ++i) this.tickOnce();
  }

  snapshot(): Uint8Array { return encodeSnapshot(this.arena, { tick: this.tick, seed: this.seed }); }
  static restore(bytes: Uint8Array, options: SimulationOptions = {}): Simulation {
    const decoded = decodeSnapshot(bytes, { memoryBackend: options.memoryBackend });
    return new Simulation(decoded.seed, decoded, options);
  }

  validate(): void {
    if (!Number.isInteger(this.tick) || this.tick < 0 || this.tick > 0xffffffff) throw new RangeError('Invalid snapshot tick.');
    if (![0, 1].includes(this.arena.world[FOOD])) throw new Error('Invalid snapshot food switch.');
    const lesion = this.arena.world[LESION];
    if (!Number.isInteger(lesion) || lesion < 0 || lesion >= LESIONS.length) throw new Error('Invalid snapshot lesion.');
    if (this.arena.world[ENVIRONMENT] < 0 || this.arena.world[ENVIRONMENT] >= 1) throw new Error('Invalid snapshot exogenous value.');
    const expectedMask = lesion === 0 ? 0 : 2 ** (lesion - 1);
    if (this.arena.bio[BIO.LESION_BITS] !== expectedMask) throw new Error('Snapshot lesion selector and physiology disagree.');
    const divisors = [1, 10, 100, 2000, 120000];
    for (let gear = 0; gear < 5; ++gear) {
      if (this.arena.world[GEARS + gear] !== Math.floor(this.tick / divisors[gear])) throw new Error('Snapshot gear counters disagree with the clock.');
    }
    this.ledger.assertValid();
    this.metabolism.assertValid();
  }

  telemetry(running = false, speed = 1): Telemetry {
    const bio: Record<string, number> = {};
    for (const [name, index] of Object.entries(BIO)) bio[name] = this.arena.bio[index];
    for (const [name, index] of Object.entries(CHEM)) bio[`CHEM_${name}`] = this.arena.bio[index];
    return {
      tick: this.tick, timeSeconds: this.tick * BASE_DT, seed: this.seed, running, speed,
      foodAvailable: this.foodAvailable, lesion: this.lesion,
      phase: this.metabolism.phase, alive: this.metabolism.alive,
      pools: Array.from({ length: 11 }, (_, i) => this.ledger.value(i)),
      poolNames: [...POOL_NAMES], relativeDrift: this.ledger.residual(),
      initialEnergy: this.arena.ledgerState[0], totalEnergy: this.ledger.total(),
      arenaBytes: this.arena.byteLength, gearCalls: Array.from(this.arena.world.subarray(GEARS, GEARS + 5)),
      bio, backend: `CPU · JavaScript FP64 · ${this.arena.memoryBackend === 'wasm' ? 'fixed WASM memory' : 'ArrayBuffer memory'} · bounded telemetry copies`,
    };
  }
}
