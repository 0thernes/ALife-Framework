import { integer } from './common.ts';
import { pow2Det } from '../core/math.ts';

// One module-level setup allocation, reused to inspect binary64 exponents exactly.
const bits64 = new DataView(new ArrayBuffer(8));
export const FLOAT16_MAX = 65504;
export const FLOAT16_MIN = 5.960464477539063e-8; // 2^-24 exact in binary64
const SUBNORMAL_THRESHOLD = 6.103515625e-5; // 2^-14 exact in binary64
const SUBNORMAL_SCALE = 16777216; // 2^24 exact in binary64

export function roundEven(x: number): number {
  const floor = Math.floor(x), fraction = x - floor;
  return fraction < 0.5 ? floor : fraction > 0.5 ? floor + 1 : floor % 2 === 0 ? floor : floor + 1;
}

/** Finite binary64 -> binary16, directly rounded nearest/even (no FP32 intermediate). */
export function encodeFloat16(value: number): number {
  if (!Number.isFinite(value) || Math.abs(value) > FLOAT16_MAX) throw new RangeError('Weight is outside finite binary16 range');
  const sign = value < 0 || Object.is(value, -0) ? 0x8000 : 0;
  const magnitude = Math.abs(value);
  if (magnitude < SUBNORMAL_THRESHOLD) return sign | roundEven(magnitude * SUBNORMAL_SCALE);
  bits64.setFloat64(0, magnitude, true);
  const exponent = ((bits64.getUint32(4, true) >>> 20) & 0x7ff) - 1023;
  const mantissa = roundEven((magnitude / pow2Det(exponent) - 1) * 1024);
  // A rounded mantissa of 1024 carries directly into the exponent field.
  return sign | ((exponent + 15) * 1024 + mantissa);
}

export function decodeFloat16(bits: number): number {
  integer(bits, 0, 0xffff, 'binary16 word');
  const exponent = (bits >>> 10) & 31, mantissa = bits & 1023;
  if (exponent === 31) throw new RangeError('Nonfinite binary16 state');
  const magnitude = exponent === 0 ? mantissa * FLOAT16_MIN : (1 + mantissa / 1024) * pow2Det(exponent - 15);
  return bits & 0x8000 ? -magnitude : magnitude;
}

/** Smallest positive finite binary16 value >= requested scale. */
export function ceilFloat16(value: number): number {
  if (!Number.isFinite(value) || value < 0 || value > FLOAT16_MAX) throw new RangeError('Unrepresentable group scale');
  const requested = Math.max(FLOAT16_MIN, value);
  const bits = encodeFloat16(requested);
  return decodeFloat16(bits) < requested ? bits + 1 : bits;
}
