import type { Telemetry } from '../protocol.ts';

export const TELEMETRY_PHASES = ['fed', 'glycogen', 'lipid / ketone', 'proteolysis', 'dead'] as const;
export const TELEMETRY_LESIONS = ['none', 'digestion', 'chemotonA', 'chemotonT', 'chemotonV', 'ketogenesis', 'controller', 'ttc', 'satiation'] as const;
export interface TelemetrySchema {
  version: 1; length: number; poolNames: string[]; bioNames: string[]; backend: string;
}
const SCALAR_COUNT = 15, POOL_COUNT = 11, GEAR_COUNT = 5;

/** Static labels are sent once. Numeric observer state has a fixed bounded shape. */
export function createTelemetrySchema(data: Telemetry): TelemetrySchema {
  if (data.poolNames.length !== POOL_COUNT || data.gearCalls.length !== GEAR_COUNT) throw new Error('Unexpected telemetry shape');
  const bioNames = Object.keys(data.bio);
  if (bioNames.length < 1 || bioNames.length > 128) throw new Error('Unexpected biology telemetry shape');
  return { version: 1, length: SCALAR_COUNT + POOL_COUNT + GEAR_COUNT + bioNames.length,
    poolNames: [...data.poolNames], bioNames, backend: data.backend };
}

export function encodeTelemetry(data: Telemetry, schema: TelemetrySchema, out: Float64Array): void {
  if (out.length !== schema.length || data.pools.length !== POOL_COUNT || data.gearCalls.length !== GEAR_COUNT ||
      data.backend !== schema.backend || Object.keys(data.bio).length !== schema.bioNames.length) throw new Error('Telemetry schema changed');
  const phase = TELEMETRY_PHASES.indexOf(data.phase as typeof TELEMETRY_PHASES[number]);
  const lesion = TELEMETRY_LESIONS.indexOf((data.lesion || 'none') as typeof TELEMETRY_LESIONS[number]);
  if (phase < 0 || lesion < 0) throw new Error('Unknown telemetry enum');
  out[0] = data.tick; out[1] = data.timeSeconds; out[2] = data.seed; out[3] = Number(data.running);
  out[4] = data.speed; out[5] = Number(data.foodAvailable); out[6] = lesion; out[7] = phase; out[8] = Number(data.alive);
  out[9] = data.relativeDrift; out[10] = data.initialEnergy; out[11] = data.totalEnergy; out[12] = data.arenaBytes;
  out[13] = schema.version; out[14] = schema.length;
  let offset = SCALAR_COUNT;
  for (const value of data.pools) out[offset++] = value;
  for (const value of data.gearCalls) out[offset++] = value;
  for (const name of schema.bioNames) out[offset++] = data.bio[name];
  for (const value of out) if (!Number.isFinite(value)) throw new Error('Nonfinite telemetry value');
}

export function decodeTelemetry(data: Float64Array, schema: TelemetrySchema): Telemetry {
  if (schema.version !== 1 || data.length !== schema.length || data[13] !== 1 || data[14] !== schema.length ||
      schema.length !== SCALAR_COUNT + POOL_COUNT + GEAR_COUNT + schema.bioNames.length) throw new Error('Telemetry schema mismatch');
  for (const value of data) if (!Number.isFinite(value)) throw new Error('Nonfinite telemetry value');
  const lesion = TELEMETRY_LESIONS[data[6]], phase = TELEMETRY_PHASES[data[7]];
  if (!lesion || !phase || ![0, 1].includes(data[3]) || ![0, 1].includes(data[5]) || ![0, 1].includes(data[8])) throw new Error('Invalid telemetry enum');
  let offset = SCALAR_COUNT;
  const pools = Array.from(data.subarray(offset, offset += POOL_COUNT));
  const gearCalls = Array.from(data.subarray(offset, offset += GEAR_COUNT));
  const bio: Record<string, number> = Object.create(null);
  for (const name of schema.bioNames) bio[name] = data[offset++];
  return { tick: data[0], timeSeconds: data[1], seed: data[2], running: data[3] === 1, speed: data[4],
    foodAvailable: data[5] === 1, lesion, phase, alive: data[8] === 1, relativeDrift: data[9], initialEnergy: data[10],
    totalEnergy: data[11], arenaBytes: data[12], pools, poolNames: schema.poolNames, gearCalls, bio, backend: schema.backend };
}
