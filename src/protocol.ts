import type { MilestoneStatus } from './spec/status.ts';
import type { BackendCapabilities } from './core/capabilities.ts';
import type { TelemetrySchema } from './core/telemetry-codec.ts';
import type { TransferTelemetryFrame } from './core/telemetry-transport.ts';
import type { Unit } from './biology/adapter.ts';

export interface Telemetry {
  tick: number; timeSeconds: number; seed: number; running: boolean; speed: number;
  foodAvailable: boolean; lesion: string; phase: string; alive: boolean;
  pools: number[]; poolNames: string[]; relativeDrift: number; initialEnergy: number;
  totalEnergy: number; arenaBytes: number; gearCalls: number[];
  bio: Record<string, number>; backend: string;
}
export type WorkerInput = { type: 'run' | 'pause' | 'step' | 'snapshot' }
  | { type: 'reset'; seed: number } | { type: 'speed'; value: number }
  | { type: 'food'; enabled: boolean } | { type: 'lesion'; name: string }
  | { type: 'restore'; bytes: Uint8Array }
  | { type: 'organ-write'; organ: string; port: string; value: number; unit: Unit }
  | { type: 'organ-stimulus'; organ: string; port: string; delta: number; unit: Unit }
  | { type: 'telemetry-return'; slot: number; sequence: number; buffer: ArrayBuffer };
export type WorkerOutput = { type: 'telemetry-init'; schema: TelemetrySchema; sharedBuffer?: SharedArrayBuffer }
  | { type: 'telemetry-frame'; frame: TransferTelemetryFrame }
  | { type: 'snapshot'; bytes: Uint8Array; hash: string; tick: number }
  | { type: 'milestones'; data: MilestoneStatus[] }
  | { type: 'capabilities'; data: BackendCapabilities }
  | { type: 'backend-status'; backend: 'js-reference'; reason: string }
  | { type: 'error'; message: string };
