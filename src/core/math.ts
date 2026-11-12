/** Versioned scalar approximations using basic IEEE-754 operations, not host libm transcendentals. */
export const MATH_VERSION = 1;
const LN2_HI = 0.6931471805599453;
const LN2_LO = 2.3190468138462996e-17;
const INV_LN2 = 1.4426950408889634;
const bits = new DataView(new ArrayBuffer(8));

function powerOfTwo(exponent: number): number {
  // Caller limits exponent to normal powers. Shared scratch is synchronous and worker-local.
  bits.setUint32(0, 0, true);
  bits.setUint32(4, (exponent + 1023) * 0x100000, true);
  return bits.getFloat64(0, true);
}

export function expDet(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x > 709.782712893384) return Infinity;
  if (x < -745.1332191019411) return 0;
  const n = Math.floor(x * INV_LN2 + 0.5);
  const r = (x - n * LN2_HI) - n * LN2_LO;
  // |r| <= ln(2)/2. Fixed 18 terms bound truncation below double rounding error here.
  let sum = 1;
  let term = 1;
  for (let j = 1; j <= 18; j++) { term *= r / j; sum += term; }
  if (n > 1023) return (sum * powerOfTwo(1023)) * 2;
  if (n < -1022) return (sum * powerOfTwo(n + 1022)) * powerOfTwo(-1022);
  return sum * powerOfTwo(n);
}

export function logDet(x: number): number {
  if (Number.isNaN(x) || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;
  let adjustment = 0;
  if (x < 2.2250738585072014e-308) { x *= 4503599627370496; adjustment = -52; }
  bits.setFloat64(0, x, true);
  const high = bits.getUint32(4, true);
  const exponent = ((high >>> 20) & 0x7ff) - 1023 + adjustment;
  bits.setUint32(4, (high & 0xfffff) | 0x3ff00000, true);
  const mantissa = bits.getFloat64(0, true);
  const z = (mantissa - 1) / (mantissa + 1);
  const z2 = z * z;
  let term = z;
  let sum = 0;
  for (let j = 1; j <= 51; j += 2) { sum += term / j; term *= z2; }
  return (2 * sum + exponent * LN2_LO) + exponent * LN2_HI;
}

export function tanhDet(x: number): number {
  if (x > 20) return 1;
  if (x < -20) return -1;
  const e = expDet(2 * Math.abs(x));
  const value = (e - 1) / (e + 1);
  return x < 0 ? -value : value;
}
