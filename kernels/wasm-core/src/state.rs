//! Default-shape, fixed-memory numerical kernel. The only unsafe operations are
//! bounds-checked scalar accesses to one 8-byte aligned static arena, plus its reset.
//! Calls are synchronous, import-free and non-reentrant; no Rust reference is retained
//! while JavaScript views can access the same bytes. No allocator is linked.
use core::ptr::{addr_of, addr_of_mut};

const FLOATS: usize = 1462;
const ARENA_BYTES: usize = 21936;
const COMP: usize = 11;
const BIO: usize = 22;
const LEDGER: usize = 86;
const WORLD: usize = 94;
const GUT: usize = 1;
const BLOOD: usize = 2;
const STORES: usize = 3;
const ATP: usize = 4;
const TISSUE: usize = 5;
const DETRITUS: usize = 8;
const HEAT: usize = 9;
const DISS: usize = 10;

#[repr(C, align(8))]
struct AlignedArena([u64; ARENA_BYTES / 8]);
static mut ARENA: AlignedArena = AlignedArena([0; ARENA_BYTES / 8]);
static mut TICK: u32 = 0;
static mut SEED: u32 = 0;
static mut INITIALIZED: bool = false;

#[inline(always)]
fn r(index: usize) -> f64 {
    if index >= FLOATS { super::fail(); }
    // SAFETY: aligned static has >= FLOATS f64 slots; index checked; no references escape.
    unsafe { addr_of!(ARENA.0).cast::<f64>().add(index).read() }
}
#[inline(always)]
fn w(index: usize, value: f64) {
    if index >= FLOATS { super::fail(); }
    // SAFETY: same bounds/alignment and single synchronous caller invariant as r().
    unsafe { addr_of_mut!(ARENA.0).cast::<f64>().add(index).write(value); }
}
#[inline(always)] fn b(index: usize) -> f64 { r(BIO + index) }
#[inline(always)] fn bw(index: usize, value: f64) { w(BIO + index, value); }
#[inline(always)] fn s(index: usize) -> f64 { r(LEDGER + index) }
#[inline(always)] fn sw(index: usize, value: f64) { w(LEDGER + index, value); }
#[inline(always)] fn world(index: usize) -> f64 { r(WORLD + index) }
#[inline(always)] fn ww(index: usize, value: f64) { w(WORLD + index, value); }
#[inline(always)] fn abs(x: f64) -> f64 { f64::from_bits(x.to_bits() & 0x7fff_ffff_ffff_ffff) }
#[inline(always)] fn min(a: f64, c: f64) -> f64 {
    if a.is_nan() || c.is_nan() { return f64::NAN; }
    if a == 0.0 && c == 0.0 { return f64::from_bits(a.to_bits() | c.to_bits()); }
    if a < c { a } else { c }
}
#[inline(always)] fn max(a: f64, c: f64) -> f64 {
    if a.is_nan() || c.is_nan() { return f64::NAN; }
    if a == 0.0 && c == 0.0 { return f64::from_bits(a.to_bits() & c.to_bits()); }
    if a > c { a } else { c }
}

/// Correct binary64 rounding via an integer square root of a <=106-bit radicand.
/// No host import, libm, approximation tolerance or heap storage is involved.
#[unsafe(no_mangle)]
pub extern "C" fn alife_sqrt(x: f64) -> f64 {
    if x.is_nan() || x < 0.0 { return f64::NAN; }
    if x == 0.0 || x == f64::INFINITY { return x; }
    let bits = x.to_bits();
    let stored_exp = ((bits >> 52) & 0x7ff) as i32;
    let mut exponent = if stored_exp == 0 { -1022 } else { stored_exp - 1023 };
    let mut mantissa = bits & ((1u64 << 52) - 1);
    if stored_exp != 0 { mantissa |= 1u64 << 52; }
    while mantissa < (1u64 << 52) { mantissa <<= 1; exponent -= 1; }
    if exponent & 1 != 0 { mantissa <<= 1; exponent -= 1; }
    let n = u128::from(mantissa) << 52;
    let mut remainder = n;
    let mut result = 0u128;
    let mut bit = 1u128 << 126;
    while bit > remainder { bit >>= 2; }
    while bit != 0 {
        if remainder >= result + bit {
            remainder -= result + bit;
            result = (result >> 1) + bit;
        } else { result >>= 1; }
        bit >>= 2;
    }
    // (floor(sqrt(n)) + 0.5)^2 has fractional part .25, so exact ties cannot occur.
    let mut rounded = result + u128::from(n - result * result > result);
    let mut output_exp = exponent / 2;
    if rounded >= (1u128 << 53) { rounded >>= 1; output_exp += 1; }
    f64::from_bits(((output_exp + 1023) as u64) << 52 | ((rounded as u64) & ((1u64 << 52) - 1)))
}

#[inline(always)] fn value(pool: usize) -> f64 { r(pool) + r(COMP + pool) }
fn add(pool: usize, delta: f64) {
    let previous = r(pool);
    let sum = previous + delta;
    let correction = if abs(previous) >= abs(delta) { (previous - sum) + delta } else { (delta - sum) + previous };
    w(COMP + pool, r(COMP + pool) + correction);
    w(pool, sum);
    if pool == HEAT { sw(5, max(s(5), value(pool))); }
    else if pool == DISS { sw(6, max(s(6), value(pool))); }
}
fn transfer(from: usize, to: usize, requested: f64) -> f64 {
    if from >= 11 || to >= 11 || !requested.is_finite() || requested < 0.0 || (from >= HEAT && requested > 0.0) { super::fail(); }
    if from == to || requested == 0.0 { return 0.0; }
    let available = value(from);
    if !available.is_finite() || available < 0.0 { super::fail(); }
    let amount = min(available, requested);
    if !(value(to) + amount).is_finite() { super::fail(); }
    if amount == available { w(from, 0.0); w(COMP + from, 0.0); }
    else { add(from, -amount); }
    add(to, amount);
    amount
}
fn total_energy() -> f64 {
    let mut sum = 0.0;
    let mut correction = 0.0;
    for pool in 0..11 {
        let term = value(pool);
        let next = sum + term;
        correction += if abs(sum) >= abs(term) { (sum - next) + term } else { (term - next) + sum };
        sum = next;
    }
    sum + correction
}
fn ledger_valid() -> bool {
    if s(7) != 1.0 { return false; }
    for i in 0..8 { if !s(i).is_finite() { return false; } }
    let imports = s(1) + s(2);
    let exports = s(3) + s(4);
    let expected = s(0) + imports;
    if s(0) < 0.0 || !imports.is_finite() || imports < 0.0 || !exports.is_finite() || exports < 0.0 || s(5) < 0.0 || s(6) < 0.0 || !expected.is_finite() || expected < 0.0 { return false; }
    for i in 0..11 { if !r(i).is_finite() || !r(COMP + i).is_finite() || !value(i).is_finite() || value(i) < 0.0 { return false; } }
    if value(HEAT) < s(5) || value(DISS) < s(6) - 1e-15 { return false; }
    let actual = total_energy() + exports;
    if !actual.is_finite() || actual < 0.0 { return false; }
    if expected == 0.0 { actual == 0.0 } else { abs(actual - expected) / expected < 1e-12 }
}

const WEIGHTS: [f64; 20] = [5.0, 5.0, 1.0, 6.0, 5.0, 3.0, 2.0, 1.0, 1.0, 2.0, 2.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0, 1.0];
const fn reaction_table() -> [[i8; 20]; 32] {
    let mut rows = [[0i8; 20]; 32];
    rows[0][0] = -1; rows[0][1] = 1;
    rows[1][1] = -1; rows[1][2] = -1; rows[1][3] = 1;
    rows[2][3] = -1; rows[2][4] = 1; rows[2][19] = 1;
    rows[3][4] = -1; rows[3][5] = 1; rows[3][10] = 1;
    rows[4][5] = -1; rows[4][6] = 1; rows[4][7] = 1;
    rows[5][6] = -1; rows[5][2] = 2;
    rows[6][7] = -1; rows[6][8] = -1; rows[6][9] = 1;
    rows[7][10] = -1; rows[7][11] = 1; rows[7][8] = 1;
    let mut n = 1;
    while n < 8 { rows[7 + n][10] = -1; rows[7 + n][10 + n] = -1; rows[7 + n][11 + n] = 1; rows[7 + n][8] = 1; n += 1; }
    let mut species = 2;
    while species <= 18 { rows[13 + species][species] = -1; rows[13 + species][19] = WEIGHTS[species] as i8; species += 1; }
    rows
}
const REACTIONS: [[i8; 20]; 32] = reaction_table();
fn tissue_energy(reaction: usize) -> f64 {
    if reaction == 1 { 5.0 * 0.01 } else if reaction == 2 { -0.01 }
    else if reaction >= 15 { -0.01 * WEIGHTS[reaction - 13] } else { 0.0 }
}
fn heat_cost(reaction: usize) -> f64 { if reaction == 1 || (6..=14).contains(&reaction) { 0.0002 } else { 0.0 } }
fn perform(index: usize, requested: f64) -> f64 {
    let row = &REACTIONS[index];
    let mut extent = max(0.0, requested);
    for i in 0..20 { if row[i] < 0 { extent = min(extent, b(28 + i) / -f64::from(row[i])); } }
    let tissue = tissue_energy(index);
    let heat = heat_cost(index);
    let atp_cost = max(0.0, tissue) + heat;
    if atp_cost > 0.0 { extent = min(extent, value(ATP) / atp_cost); }
    if tissue < 0.0 { extent = min(extent, value(TISSUE) / -tissue); }
    if extent <= 0.0 { return 0.0; }
    if tissue > 0.0 { transfer(ATP, TISSUE, tissue * extent); }
    if heat > 0.0 { transfer(ATP, HEAT, heat * extent); }
    if tissue < 0.0 { transfer(TISSUE, DETRITUS, -tissue * extent); }
    for i in 0..20 { if row[i] != 0 { bw(28 + i, b(28 + i) + f64::from(row[i]) * extent); } }
    extent
}
fn total_moieties() -> f64 {
    let mut total = 0.0;
    let mut correction = 0.0;
    for i in 0..20 {
        let term = b(28 + i) * WEIGHTS[i];
        let next = total + term;
        correction += if abs(total) >= abs(term) { (total - next) + term } else { (term - next) + total };
        total = next;
    }
    total + correction
}
fn auto_moieties() -> f64 { let mut total = 0.0; for slot in 30..=34 { total += b(slot) * WEIGHTS[slot - 28]; } total }
fn membrane_moieties() -> f64 { b(35) + b(36) + 2.0 * b(37) }
fn template_moieties() -> f64 { let mut total = 2.0 * b(38); for n in 1..=8 { total += n as f64 * b(39 + n - 1); } total }
fn chemical_energy() -> f64 { 0.01 * (auto_moieties() + membrane_moieties() + template_moieties()) }
fn sync_chemical_energy() { bw(0, 0.01 * auto_moieties()); bw(1, 0.01 * membrane_moieties()); bw(2, 0.01 * template_moieties()); }
fn chemistry_viable() -> bool { b(30) >= 0.1 && b(37) >= 0.05 && b(46) >= 0.0125 }
fn chemistry_ready() -> bool { b(8) == 1.0 && b(30) >= 1.8 && b(37) >= 0.9 && b(46) >= 0.25 && b(55) >= 0.125 && value(ATP) >= 0.001 }
fn chemistry_initialize() {
    for i in 28..64 { bw(i, 0.0); }
    bw(28, 10.0); bw(29, 0.05); bw(30, 1.0); bw(37, 0.5); bw(38, 0.125); bw(46, 0.125); bw(57, 2.0);
    bw(48, total_moieties()); sync_chemical_energy();
    if chemical_energy() > value(TISSUE) { super::fail(); }
}
fn chemistry_step(dt: f64, precursor: bool) {
    if b(8) != 1.0 { return; }
    let a = b(30) / (0.5 + b(30));
    let t = b(37) / (0.25 + b(37));
    let lesions = b(24) as u32;
    bw(51, perform(0, if precursor { 0.005 * t * b(28) / (0.2 + b(28)) * dt } else { 0.0 }) / dt);
    let k5 = 0.5 * dt;
    bw(52, perform(5, b(34) * k5 / (1.0 + k5)) / dt);
    let k4 = 0.5 * dt / (1.0 + b(35) / 0.5);
    perform(4, b(33) * k4 / (1.0 + k4));
    let k3 = 0.5 * dt / (1.0 + b(38) / 0.5);
    perform(3, b(32) * k3 / (1.0 + k3));
    perform(2, b(31) * k5 / (1.0 + k5));
    perform(1, if lesions & 2 == 0 { 0.006 * b(30) * b(29) / (0.02 + b(29)) * dt } else { 0.0 });
    bw(53, perform(6, if lesions & 4 == 0 { 0.5 * b(35) * b(36) / (0.05 + b(36)) * dt } else { 0.0 }) / dt);
    let mut polymer_extent = 0.0;
    if lesions & 8 == 0 {
        let condensation = b(38) / (0.05 + b(38)) / (1.0 + b(36) / 0.5);
        for n in (1..8).rev() {
            let extent = perform(7 + n, 0.5 * a * condensation * b(39 + n - 1) * dt);
            polymer_extent += extent;
            if n == 7 { bw(55, b(55) + extent); }
        }
        polymer_extent += perform(7, 0.006 * a * condensation * b(46) * dt);
    }
    bw(54, polymer_extent / dt);
    for slot in 30..=46 {
        let amount = b(slot);
        let rate = if slot == 38 { 0.0003 } else { 0.0006 };
        perform(15 + slot - 30, amount - amount / (1.0 + rate * dt));
    }
    sync_chemical_energy(); bw(56, if chemistry_ready() { 1.0 } else { 0.0 });
}
fn chemistry_deactivate() {
    transfer(TISSUE, DETRITUS, chemical_energy());
    for slot in 29..=46 { bw(47, b(47) + b(slot) * WEIGHTS[slot - 28]); bw(slot, 0.0); }
    for slot in 51..=54 { bw(slot, 0.0); }
    bw(56, 0.0); sync_chemical_energy();
}
fn chemistry_valid() -> bool {
    if b(57) != 2.0 { return false; }
    for slot in 28..=57 { if !b(slot).is_finite() || b(slot) < 0.0 { return false; } }
    let expected = b(48) + b(49);
    let actual = total_moieties() + b(50);
    if !expected.is_finite() || expected <= 0.0 || !actual.is_finite() || actual < 0.0 || !(abs(actual - expected) / expected < 1e-12) { return false; }
    if b(56) != 0.0 && b(56) != 1.0 { return false; }
    if chemical_energy() > value(TISSUE) + 1e-12 { return false; }
    abs(b(0) - 0.01 * auto_moieties()) <= 1e-12 && abs(b(1) - 0.01 * membrane_moieties()) <= 1e-12 && abs(b(2) - 0.01 * template_moieties()) <= 1e-12
}

#[inline(always)] fn lesioned(bit: u32) -> bool { (b(24) as u32) & (1 << bit) != 0 }
fn michaelis(old: f64, dt: f64, vmax: f64, km: f64) -> f64 {
    if old == 0.0 || dt == 0.0 || vmax == 0.0 { return old; }
    let linear = km + dt * vmax - old;
    let discriminant = alife_sqrt(linear * linear + 4.0 * old * km);
    let remaining = if linear >= 0.0 { 2.0 * old * km / (discriminant + linear) } else { (discriminant - linear) * 0.5 };
    min(old, max(0.0, remaining))
}
fn die() {
    bw(8, 0.0); bw(15, 0.0); bw(16, 0.0); bw(18, 0.0); bw(17, 0.0); bw(27, 0.0);
    chemistry_deactivate();
    for pool in GUT..=7 { transfer(pool, DETRITUS, value(pool)); }
    bw(0, 0.0); bw(1, 0.0); bw(2, 0.0); bw(19, 0.0);
}
fn metabolism_step(dt: f64, food: bool) {
    if b(8) != 1.0 { return; }
    let blood_before = value(BLOOD);
    bw(9, b(9) + dt);
    bw(5, b(5) + dt / (0.3 + dt) * (value(GUT) / (0.02 + value(GUT)) - b(5)));
    bw(6, b(6) + dt / (10.0 + dt) * (b(16) / 0.002 - b(6)));
    bw(7, b(7) + dt / (60.0 + dt) * (min(1.0, value(STORES) / 0.15) - b(7)));
    let slope = (blood_before - b(12)) / dt;
    bw(13, b(13) + dt / (2.0 + dt) * (slope - b(13)));
    bw(12, blood_before);
    bw(14, if b(13) < -1e-12 { min(1e6, max(0.0, (blood_before - 0.008) / -b(13))) } else { 1e6 });
    let satiety = if lesioned(7) { 0.0 } else { 0.55 * b(5) + 0.25 * b(6) + 0.2 * b(7) };
    let anticipation = if !lesioned(6) && b(14) < 30.0 { 0.3 * (1.0 - b(14) / 30.0) } else { 0.0 };
    let hunger = min(1.0, max(0.0, 1.0 - satiety + anticipation));
    bw(18, hunger);
    let intake = if food { transfer(0, GUT, 0.0015 * hunger * dt) } else { 0.0 };
    bw(15, intake / dt); bw(10, if intake > 1e-12 { 0.0 } else { b(10) + dt });
    let substrate = value(GUT);
    let vmax = if lesioned(0) { 0.0 } else { 0.002 / (1.0 + value(ATP) / 0.03) };
    let remaining = michaelis(substrate, dt, vmax, 0.02);
    bw(16, transfer(GUT, BLOOD, min(vmax * dt, substrate - remaining)) / dt);
    let setpoint = b(25);
    let blood = value(BLOOD);
    if !lesioned(5) {
        let z1 = b(3) + dt * setpoint;
        let z2 = b(4) + dt * blood;
        let k = 2.0 * dt;
        let q = 1.0 + k * (z1 + z2);
        let common = 2.0 * k * z1 * z2 / (q + alife_sqrt(q * q - 4.0 * k * k * z1 * z2));
        bw(3, z1 - common); bw(4, z2 - common);
    }
    let command = 0.1 * (setpoint - blood) + if lesioned(5) { 0.0 } else { 0.2 * (b(3) - b(4)) };
    bw(11, if b(10) < 5.0 { 0.0 } else if b(19) > 1e-6 { 1.0 } else if value(STORES) > 5e-4 { 2.0 } else { 3.0 });
    let ketogenic = !lesioned(4) && b(11) == 2.0;
    bw(20, b(20) + dt / (20.0 + dt) * ((if ketogenic { 1.0 } else { 0.0 }) - b(20)));
    bw(27, 0.0);
    if command > 0.0 {
        let desired = min(0.002, command) * dt;
        let fat_access = if b(19) > 1e-6 { 1.0 } else if lesioned(4) { 0.15 } else { 0.3 + 0.7 * b(20) };
        let mobilized = transfer(STORES, BLOOD, min(desired, 0.0015 * fat_access * dt));
        bw(19, max(0.0, b(19) - mobilized));
        let tissue_available = max(0.0, value(TISSUE) - b(0) - b(1) - b(2));
        let proteolysis = transfer(TISSUE, BLOOD, min(tissue_available, max(0.0, desired - mobilized)));
        bw(27, proteolysis / dt);
    } else {
        let stored = transfer(BLOOD, STORES, min(-command, 0.002) * dt);
        bw(19, b(19) + min(stored, max(0.0, 0.03 - b(19))));
    }
    let fuel = min(min(value(BLOOD), max(0.0, 0.02 - value(ATP)) / 0.65), 0.002 * dt);
    transfer(BLOOD, ATP, fuel * 0.65); transfer(BLOOD, HEAT, fuel * 0.35);
    bw(17, transfer(ATP, HEAT, 0.0003 * b(26) * dt) / dt);
    chemistry_step(dt, intake > 0.0);
    if value(BLOOD) < 0.008 { bw(22, b(22) + dt); }
    if value(ATP) < 1e-6 || value(BLOOD) < 0.00005 || !chemistry_viable() || value(TISSUE) < 0.031 { bw(21, b(21) + dt); }
    else { bw(21, max(0.0, b(21) - dt * 0.1)); }
    if b(21) >= 15.0 { die(); }
}
fn physiology_valid() -> bool {
    for i in 0..64 { if !b(i).is_finite() || (i != 13 && b(i) < 0.0) { return false; } }
    if b(8) != 0.0 && b(8) != 1.0 { return false; }
    if b(11) != f64::from(b(11) as u32) || b(11) > 3.0 || b(24) != f64::from(b(24) as u32) || b(24) > 255.0 { return false; }
    if b(5) > 1.0 || b(6) > 1.0 || b(7) > 1.0 || b(20) > 1.0 || b(18) > 1.0 || b(14) > 1e6 { return false; }
    if b(25) <= 0.0 || b(23) <= 0.0 || b(22) > b(9) + 1e-12 || b(10) > b(9) + 1e-12 { return false; }
    if b(0) + b(1) + b(2) > value(TISSUE) + 1e-12 || b(19) > value(STORES) + 1e-12 { return false; }
    if b(8) == 0.0 {
        for pool in GUT..=7 { if value(pool) != 0.0 { return false; } }
        for i in [0, 1, 2, 19, 15, 16, 17, 27, 18] { if b(i) != 0.0 { return false; } }
    }
    chemistry_valid()
}
fn full_valid(tick: u32) -> bool {
    for i in 0..FLOATS { if !r(i).is_finite() { return false; } }
    if world(0) != 0.0 && world(0) != 1.0 { return false; }
    let lesion = world(1);
    if lesion < 0.0 || lesion > 8.0 || lesion != f64::from(lesion as u32) || world(7) < 0.0 || world(7) >= 1.0 { return false; }
    let expected_mask = if lesion == 0.0 { 0.0 } else { f64::from(1u32 << ((lesion as u32) - 1)) };
    if b(24) != expected_mask { return false; }
    let divisors = [1, 10, 100, 2000, 120000];
    for gear in 0..5 { if world(2 + gear) != f64::from(tick / divisors[gear]) { return false; } }
    ledger_valid() && physiology_valid()
}

#[unsafe(no_mangle)] pub extern "C" fn alife_arena_ptr() -> u32 {
    // SAFETY: exposing a raw address creates no Rust reference; memory is fixed and aligned.
    unsafe { addr_of_mut!(ARENA.0).cast::<u8>() as u32 }
}
#[unsafe(no_mangle)] pub extern "C" fn alife_arena_len() -> u32 { ARENA_BYTES as u32 }
#[unsafe(no_mangle)] pub extern "C" fn alife_state_schema_version() -> u32 { 3 }
#[unsafe(no_mangle)] pub extern "C" fn alife_tick() -> u32 { unsafe { TICK } }
#[unsafe(no_mangle)] pub extern "C" fn alife_seed() -> u32 { unsafe { SEED } }
#[unsafe(no_mangle)] pub extern "C" fn alife_initialize(seed: u32) -> u32 {
    // Seed-partition authority belongs to the host runner; this numerical ABI accepts uint32.
    // SAFETY: exclusive synchronous initialization clears exactly the static arena, not stack/globals.
    unsafe { core::ptr::write_bytes(addr_of_mut!(ARENA.0).cast::<u8>(), 0, ARENA_BYTES); }
    for i in (FLOATS * 8 + 1024 * 8)..ARENA_BYTES {
        // SAFETY: byte interval is exactly the two fixed 1024-byte mask arrays.
        unsafe { addr_of_mut!(ARENA.0).cast::<u8>().add(i).write(1); }
    }
    let defaults = [0.5, 0.04, 0.04, 0.15, 0.02, 0.25, 0.0, 0.0, 0.0, 0.0, 0.0];
    for i in 0..11 { w(i, defaults[i]); }
    sw(0, total_energy()); sw(5, value(HEAT)); sw(6, value(DISS)); sw(7, 1.0);
    chemistry_initialize(); bw(3, 0.1); bw(4, 0.1); bw(8, 1.0); bw(14, 1e6);
    bw(19, min(0.03, value(STORES))); bw(12, value(BLOOD)); bw(23, value(TISSUE));
    bw(25, 0.04); bw(26, 1.0); bw(7, min(1.0, value(STORES) / 0.15));
    ww(0, 1.0); ww(1, 0.0);
    ww(7, f64::from(super::alife_random_uint32(seed, 0, 0, 0, 0, 1, 0)) / 4294967296.0);
    unsafe { SEED = seed; TICK = 0; INITIALIZED = true; }
    if full_valid(0) { 0 } else { 2 }
}
#[unsafe(no_mangle)] pub extern "C" fn alife_restore_metadata(seed: u32, tick: u32) -> u32 {
    if !full_valid(tick) { return 1; }
    unsafe { SEED = seed; TICK = tick; INITIALIZED = true; }
    0
}
#[unsafe(no_mangle)] pub extern "C" fn alife_validate() -> u32 {
    if unsafe { INITIALIZED } && full_valid(unsafe { TICK }) { 0 } else { 1 }
}
#[unsafe(no_mangle)] pub extern "C" fn alife_set_food(enabled: u32) -> u32 {
    if enabled > 1 || !unsafe { INITIALIZED } { return 1; }
    ww(0, f64::from(enabled)); 0
}
#[unsafe(no_mangle)] pub extern "C" fn alife_set_lesion(lesion: u32) -> u32 {
    if lesion > 8 || !unsafe { INITIALIZED } { return 1; }
    bw(24, if lesion == 0 { 0.0 } else { f64::from(1u32 << (lesion - 1)) });
    ww(1, f64::from(lesion)); 0
}
#[unsafe(no_mangle)] pub extern "C" fn alife_advance(ticks: u32) -> u32 {
    let mut tick = unsafe { TICK };
    if !unsafe { INITIALIZED } || ticks > 10_000_000 || ticks > u32::MAX - tick { return 1; }
    let seed = unsafe { SEED };
    for _ in 0..ticks {
        tick += 1;
        // Mirror JS completed-tick order: chemistry at Gear2, then new exogenous hold at Gear3.
        for gear in 0..5 {
            if super::alife_gear_due(tick, gear) == 0 { continue; }
            ww(2 + gear as usize, world(2 + gear as usize) + 1.0);
            if gear == 2 {
                let food = world(0) == 1.0 && world(7) >= 0.12;
                // PhysiologyIntegrator v1: 100 base ticks => ceil(100/20)=5.
                // External contact is held through all five coupled microsteps.
                let dt = (100.0 * 0.0005) / 5.0;
                for _ in 0..5 { metabolism_step(dt, food); }
                if !ledger_valid() { super::fail(); }
            } else if gear == 3 {
                ww(7, f64::from(super::alife_random_uint32(seed, 0, 0, 0, tick, 1, 0)) / 4294967296.0);
            }
        }
        unsafe { TICK = tick; }
    }
    0
}
