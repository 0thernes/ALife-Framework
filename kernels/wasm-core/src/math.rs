//! Host-independent IEEE-754 binary64 scalar approximations matching src/core/math.ts bit-for-bit.

const LN2_HI: f64 = 0.6931471805599453;
const LN2_LO: f64 = 2.3190468138462996e-17;
const INV_LN2: f64 = 1.4426950408889634;
const PIO2_HI: f64 = 1.5707963267948966;
const PIO2_LO: f64 = 6.123233995736766e-17;
const INV_PIO2: f64 = 0.6366197723675814;
const TWO_PI: f64 = 6.283185307179586;
const TAN_PIO8: f64 = 0.41421356237309515;
const PIO4_HI: f64 = 0.7853981633974483;
const PIO4_LO: f64 = 3.061616997868383e-17;
const PI: f64 = core::f64::consts::PI;

#[inline(always)]
pub fn abs_f64(x: f64) -> f64 {
    f64::from_bits(x.to_bits() & 0x7fff_ffff_ffff_ffff)
}

#[inline(always)]
pub fn floor_f64(x: f64) -> f64 {
    if !x.is_finite() || x == 0.0 || abs_f64(x) >= 4503599627370496.0 {
        return x;
    }
    let t = (x as i64) as f64;
    if t > x { t - 1.0 } else { t }
}

#[inline(always)]
pub fn trunc_f64(x: f64) -> f64 {
    if !x.is_finite() || x == 0.0 || abs_f64(x) >= 4503599627370496.0 {
        return x;
    }
    let t = (x as i64) as f64;
    if t == 0.0 && (x.to_bits() >> 63) != 0 { -0.0 } else { t }
}

#[inline(always)]
fn power_of_two(exponent: i32) -> f64 {
    let high = ((exponent + 1023) as u32) * 0x100000;
    f64::from_bits(u64::from(high) << 32)
}

#[unsafe(no_mangle)]
pub extern "C" fn alife_pow2(exponent: i32) -> f64 {
    if exponent > 1023 { return f64::INFINITY; }
    if exponent < -1074 { return 0.0; }
    if exponent < -1022 { return power_of_two(exponent + 52) * power_of_two(-52); }
    power_of_two(exponent)
}

#[unsafe(no_mangle)]
pub extern "C" fn alife_exp(x: f64) -> f64 {
    if x.is_nan() { return f64::NAN; }
    if x > 709.782712893384 { return f64::INFINITY; }
    if x < -745.1332191019411 { return 0.0; }
    let n_f = floor_f64(x * INV_LN2 + 0.5);
    let n = n_f as i32;
    let r = (x - n_f * LN2_HI) - n_f * LN2_LO;
    let mut sum = 1.0;
    let mut term = 1.0;
    let mut j = 1;
    while j <= 18 {
        term *= r / (j as f64);
        sum += term;
        j += 1;
    }
    if n > 1023 { return (sum * power_of_two(1023)) * 2.0; }
    if n < -1022 { return (sum * power_of_two(n + 1022)) * power_of_two(-1022); }
    sum * power_of_two(n)
}

#[unsafe(no_mangle)]
pub extern "C" fn alife_log(mut x: f64) -> f64 {
    if x.is_nan() || x < 0.0 { return f64::NAN; }
    if x == 0.0 { return f64::NEG_INFINITY; }
    if x == f64::INFINITY { return f64::INFINITY; }
    let mut adjustment: i32 = 0;
    if x < 2.2250738585072014e-308 {
        x *= 4503599627370496.0;
        adjustment = -52;
    }
    let raw = x.to_bits();
    let high = (raw >> 32) as u32;
    let exponent = (((high >> 20) & 0x7ff) as i32) - 1023 + adjustment;
    let mant_high = (high & 0xfffff) | 0x3ff0_0000;
    let mantissa = f64::from_bits((u64::from(mant_high) << 32) | (raw & 0xffff_ffff));
    let z = (mantissa - 1.0) / (mantissa + 1.0);
    let z2 = z * z;
    let mut term = z;
    let mut sum = 0.0;
    let mut j = 1;
    while j <= 51 {
        sum += term / (j as f64);
        term *= z2;
        j += 2;
    }
    let exp_f = f64::from(exponent);
    (2.0 * sum + exp_f * LN2_LO) + exp_f * LN2_HI
}

#[unsafe(no_mangle)]
pub extern "C" fn alife_tanh(x: f64) -> f64 {
    if x.is_nan() { return f64::NAN; }
    if x == 0.0 { return x; }
    if x > 20.0 { return 1.0; }
    if x < -20.0 { return -1.0; }
    let em1 = alife_expm1(2.0 * abs_f64(x));
    let value = em1 / (em1 + 2.0);
    if x < 0.0 { -value } else { value }
}

#[unsafe(no_mangle)]
pub extern "C" fn alife_expm1(x: f64) -> f64 {
    if x.is_nan() { return f64::NAN; }
    if x == 0.0 { return x; }
    if x > 709.782712893384 { return f64::INFINITY; }
    if x < -40.0 { return -1.0; }
    if abs_f64(x) <= 0.34657359027997264 {
        let mut sum = 0.0;
        let mut term = 1.0;
        let mut j = 1;
        while j <= 18 {
            term *= x / (j as f64);
            sum += term;
            j += 1;
        }
        return sum;
    }
    alife_exp(x) - 1.0
}

#[unsafe(no_mangle)]
pub extern "C" fn alife_sigmoid(x: f64) -> f64 {
    if x.is_nan() { return f64::NAN; }
    if x >= 40.0 { return 1.0; }
    if x <= -745.1332191019411 { return 0.0; }
    if x >= 0.0 {
        let e = alife_exp(-x);
        1.0 / (1.0 + e)
    } else {
        let e = alife_exp(x);
        e / (1.0 + e)
    }
}

#[inline(always)]
fn sin_reduced(r: f64) -> f64 {
    let r2 = r * r;
    let mut term = r;
    let mut sum = r;
    let mut j = 3;
    while j <= 17 {
        term *= -r2 / (((j - 1) * j) as f64);
        sum += term;
        j += 2;
    }
    sum
}

#[inline(always)]
fn cos_reduced(r: f64) -> f64 {
    let r2 = r * r;
    let mut term = 1.0;
    let mut sum = 1.0;
    let mut j = 2;
    while j <= 16 {
        term *= -r2 / (((j - 1) * j) as f64);
        sum += term;
        j += 2;
    }
    sum
}

#[inline(always)]
fn reduce_quadrant(x: f64) -> (i32, f64) {
    let wrapped = if abs_f64(x) > 1e6 { x - trunc_f64(x / TWO_PI) * TWO_PI } else { x };
    let n_f = floor_f64(wrapped * INV_PIO2 + 0.5);
    let n = n_f as i32;
    let r = (wrapped - n_f * PIO2_HI) - n_f * PIO2_LO;
    (n & 3, r)
}

#[unsafe(no_mangle)]
pub extern "C" fn alife_sin(x: f64) -> f64 {
    if !x.is_finite() { return f64::NAN; }
    if x == 0.0 { return x; }
    let (q, r) = reduce_quadrant(x);
    match q {
        0 => sin_reduced(r),
        1 => cos_reduced(r),
        2 => -sin_reduced(r),
        _ => -cos_reduced(r),
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn alife_cos(x: f64) -> f64 {
    if !x.is_finite() { return f64::NAN; }
    let (q, r) = reduce_quadrant(x);
    match q {
        0 => cos_reduced(r),
        1 => -sin_reduced(r),
        2 => -cos_reduced(r),
        _ => sin_reduced(r),
    }
}

#[inline(always)]
fn atan_positive(t: f64) -> f64 {
    let mut u = t;
    let mut inv = false;
    let mut shift_hi = 0.0;
    let mut shift_lo = 0.0;
    if u > 1.0 {
        inv = true;
        u = 1.0 / u;
    }
    if u > TAN_PIO8 {
        shift_hi = PIO4_HI;
        shift_lo = PIO4_LO;
        u = (u - 1.0) / (u + 1.0);
    }
    let u2 = u * u;
    let mut term = u;
    let mut sum = u;
    let mut k = 3;
    while k <= 41 {
        term *= -u2;
        sum += term / (k as f64);
        k += 2;
    }
    let angle = (sum + shift_lo) + shift_hi;
    if inv { (PIO2_HI - angle) + PIO2_LO } else { angle }
}

#[unsafe(no_mangle)]
pub extern "C" fn alife_atan2(y: f64, x: f64) -> f64 {
    if y.is_nan() || x.is_nan() { return f64::NAN; }
    let y_neg = (y.to_bits() >> 63) != 0;
    let x_neg = (x.to_bits() >> 63) != 0;
    if y == 0.0 {
        if x_neg { return if y_neg { -PI } else { PI }; }
        return if y_neg { -0.0 } else { 0.0 };
    }
    if x == 0.0 { return if y_neg { -PIO2_HI } else { PIO2_HI }; }
    if !y.is_finite() && !x.is_finite() {
        let base = if x_neg { 3.0 * PIO4_HI } else { PIO4_HI };
        return if y_neg { -base } else { base };
    }
    if !x.is_finite() {
        if x_neg { return if y_neg { -PI } else { PI }; }
        return if y_neg { -0.0 } else { 0.0 };
    }
    if !y.is_finite() { return if y_neg { -PIO2_HI } else { PIO2_HI }; }
    let base = atan_positive(abs_f64(y) / abs_f64(x));
    let quadrant = if x_neg { PI - base } else { base };
    if y_neg { -quadrant } else { quadrant }
}
