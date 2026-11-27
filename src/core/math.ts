/** Versioned scalar approximations using basic IEEE-754 operations, not host libm transcendentals. */
export const MATH_VERSION = 1;
const LN2_HI = 0.6931471805599453;
const LN2_LO = 2.3190468138462996e-17;
const INV_LN2 = 1.4426950408889634;
const PIO2_HI = 1.5707963267948966;
const PIO2_LO = 6.123233995736766e-17;
const INV_PIO2 = 0.6366197723675814;
const TWO_PI = 6.283185307179586;
const TAN_PIO8 = 0.41421356237309515;
const PIO4_HI = 0.7853981633974483;
const PIO4_LO = 3.061616997868383e-17;
const bits = new DataView(new ArrayBuffer(8));

function powerOfTwo(exponent: number): number {
  // Caller limits exponent to normal powers. Shared scratch is synchronous and worker-local.
  bits.setUint32(0, 0, true);
  bits.setUint32(4, (exponent + 1023) * 0x100000, true);
  return bits.getFloat64(0, true);
}

/** Exact IEEE-754 binary64 power of two for integer exponents in [-1074, 1023]. */
export function pow2Det(exponent: number): number {
  if (!Number.isInteger(exponent)) throw new RangeError('pow2Det requires an integer exponent');
  if (exponent > 1023) return Infinity;
  if (exponent < -1074) return 0;
  if (exponent < -1022) return powerOfTwo(exponent + 52) * powerOfTwo(-52);
  return powerOfTwo(exponent);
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
  if (Number.isNaN(x)) return NaN;
  if (x === 0) return x;
  if (x > 20) return 1;
  if (x < -20) return -1;
  const em1 = expm1Det(2 * Math.abs(x));
  const value = em1 / (em1 + 2);
  return x < 0 ? -value : value;
}

/** Deterministic exp(x) - 1 without catastrophic cancellation near zero. */
export function expm1Det(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x === 0) return x;
  if (x > 709.782712893384) return Infinity;
  if (x < -40) return -1;
  if (Math.abs(x) <= 0.34657359027997264) {
    let sum = 0;
    let term = 1;
    for (let j = 1; j <= 18; j++) { term *= x / j; sum += term; }
    return sum;
  }
  return expDet(x) - 1;
}

/** Numerically stable logistic sigmoid 1 / (1 + exp(-x)). */
export function sigmoidDet(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x >= 40) return 1;
  if (x <= -745.1332191019411) return 0;
  if (x >= 0) {
    const e = expDet(-x);
    return 1 / (1 + e);
  }
  const e = expDet(x);
  return e / (1 + e);
}

function sinReduced(r: number): number {
  const r2 = r * r;
  let term = r;
  let sum = r;
  for (let j = 3; j <= 17; j += 2) {
    term *= -r2 / ((j - 1) * j);
    sum += term;
  }
  return sum;
}

function cosReduced(r: number): number {
  const r2 = r * r;
  let term = 1;
  let sum = 1;
  for (let j = 2; j <= 16; j += 2) {
    term *= -r2 / ((j - 1) * j);
    sum += term;
  }
  return sum;
}

function reduceQuadrant(x: number): { q: number; r: number } {
  const wrapped = Math.abs(x) > 1e6 ? x - Math.trunc(x / TWO_PI) * TWO_PI : x;
  const n = Math.floor(wrapped * INV_PIO2 + 0.5);
  const r = (wrapped - n * PIO2_HI) - n * PIO2_LO;
  return { q: n & 3, r };
}

export function sinDet(x: number): number {
  if (!Number.isFinite(x)) return NaN;
  if (x === 0) return x;
  const { q, r } = reduceQuadrant(x);
  if (q === 0) return sinReduced(r);
  if (q === 1) return cosReduced(r);
  if (q === 2) return -sinReduced(r);
  return -cosReduced(r);
}

export function cosDet(x: number): number {
  if (!Number.isFinite(x)) return NaN;
  const { q, r } = reduceQuadrant(x);
  if (q === 0) return cosReduced(r);
  if (q === 1) return -sinReduced(r);
  if (q === 2) return -cosReduced(r);
  return sinReduced(r);
}

function atanPositive(t: number): number {
  let u = t;
  let inv = false;
  let shiftHi = 0;
  let shiftLo = 0;
  if (u > 1) {
    inv = true;
    u = 1 / u;
  }
  if (u > TAN_PIO8) {
    shiftHi = PIO4_HI;
    shiftLo = PIO4_LO;
    u = (u - 1) / (u + 1);
  }
  const u2 = u * u;
  let term = u;
  let sum = u;
  for (let k = 3; k <= 41; k += 2) {
    term *= -u2;
    sum += term / k;
  }
  const angle = (sum + shiftLo) + shiftHi;
  return inv ? ((PIO2_HI - angle) + PIO2_LO) : angle;
}

export function atan2Det(y: number, x: number): number {
  if (Number.isNaN(y) || Number.isNaN(x)) return NaN;
  const yNeg = y < 0 || Object.is(y, -0);
  const xNeg = x < 0 || Object.is(x, -0);
  if (y === 0) {
    if (xNeg) return yNeg ? -Math.PI : Math.PI;
    return yNeg ? -0 : 0;
  }
  if (x === 0) return yNeg ? -PIO2_HI : PIO2_HI;
  if (!Number.isFinite(y) && !Number.isFinite(x)) {
    const base = xNeg ? 3 * PIO4_HI : PIO4_HI;
    return yNeg ? -base : base;
  }
  if (!Number.isFinite(x)) {
    if (xNeg) return yNeg ? -Math.PI : Math.PI;
    return yNeg ? -0 : 0;
  }
  if (!Number.isFinite(y)) return yNeg ? -PIO2_HI : PIO2_HI;
  const base = atanPositive(Math.abs(y) / Math.abs(x));
  const quadrant = xNeg ? Math.PI - base : base;
  return yNeg ? -quadrant : quadrant;
}
