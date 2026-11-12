export const BASE_DT = 0.0005;
export const GEAR_DIVISORS = Object.freeze([1, 10, 100, 2000, 120000] as const);
export const GEAR_SECONDS = Object.freeze([0.0005, 0.005, 0.05, 1, 60] as const);

/** Call with the tick being completed (the first completed tick is 1). */
export function dueGear(tick: number, gear: number): boolean {
  if (!Number.isInteger(tick) || tick < 0 || tick > 0xffffffff || !Number.isInteger(gear) || gear < 0 || gear > 4) {
    throw new RangeError('Invalid clock tick or gear');
  }
  return tick !== 0 && tick % GEAR_DIVISORS[gear]! === 0;
}
