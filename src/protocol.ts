import type { MilestoneStatus } from './spec/status.ts';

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
  | { type: 'restore'; bytes: Uint8Array };
export type WorkerOutput = { type: 'telemetry'; data: Telemetry }
  | { type: 'snapshot'; bytes: Uint8Array; hash: string; tick: number }
  | { type: 'milestones'; data: MilestoneStatus[] }
  | { type: 'error'; message: string };
