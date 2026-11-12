/** Optional bounded state register. No quantum-computational advantage is implied. */
export function createQuantumRegister(q: number): Float64Array {
  if (!Number.isInteger(q) || q < 0 || q > 10) throw new RangeError('Q must be an integer in [0, 10]');
  const register = new Float64Array(2 * (2 ** q));
  register[0] = 1;
  return register;
}
