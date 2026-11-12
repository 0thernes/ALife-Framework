export type SeedMode = 'practice' | 'tuning' | 'test';

export function validateSeed(seed: number, mode: SeedMode = 'practice'): number {
  if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw new RangeError('Seed must be a uint32 integer.');
  const accepted = mode === 'practice' ? seed >= 100 && seed <= 999
    : mode === 'tuning' ? seed >= 2000 && seed <= 2999
      : mode === 'test' && seed >= 5000;
  if (!accepted) throw new RangeError(`Seed ${seed} is outside the ${mode} partition.`);
  return seed;
}

// Normal interactive sessions cannot consume held-out seeds. A persistent,
// burn-on-fail promotion harness must be qualified before enabling test mode.
export function validateInteractiveSeed(seed: number): number {
  return validateSeed(seed, 'practice');
}
