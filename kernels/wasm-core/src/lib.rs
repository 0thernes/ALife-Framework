//! Stateless helpers only: not the stateful chemistry/simulation kernel.
//! Independently implements the published Philox integer transformation.
#![no_std]

use core::panic::PanicInfo;
mod math;
mod state;

#[panic_handler]
fn panic(_info: &PanicInfo<'_>) -> ! {
    core::arch::wasm32::unreachable()
}

#[unsafe(no_mangle)]
pub extern "C" fn alife_kernel_abi_version() -> u32 { 1 }

#[unsafe(no_mangle)]
pub extern "C" fn alife_rng_address_version() -> u32 { 1 }

#[inline(always)]
fn fail() -> ! { core::arch::wasm32::unreachable() }

#[unsafe(no_mangle)]
pub extern "C" fn alife_philox_word(
    mut c0: u32, mut c1: u32, mut c2: u32, mut c3: u32,
    mut k0: u32, mut k1: u32, lane: u32,
) -> u32 {
    if lane > 3 { fail(); }
    for _ in 0..10 {
        let product0 = 0xd2511f53u64 * u64::from(c0);
        let product1 = 0xcd9e8d57u64 * u64::from(c2);
        c0 = ((product1 >> 32) as u32) ^ c1 ^ k0;
        c1 = product1 as u32;
        c2 = ((product0 >> 32) as u32) ^ c3 ^ k1;
        c3 = product0 as u32;
        k0 = k0.wrapping_add(0x9e3779b9);
        k1 = k1.wrapping_add(0xbb67ae85);
    }
    match lane { 0 => c0, 1 => c1, 2 => c2, _ => c3 }
}

#[unsafe(no_mangle)]
pub extern "C" fn alife_random_uint32(
    seed: u32, domain: u32, entity: u32, organ: u32,
    tick: u32, purpose: u32, draw_index: u32,
) -> u32 {
    if domain > 255 || organ > 65535 || (domain == 0 && (entity != 0 || organ != 0)) { fail(); }
    let key1 = (1u32 << 24) | (domain << 16) | organ;
    alife_philox_word(tick, entity, purpose, draw_index, seed, key1, 0)
}

#[unsafe(no_mangle)]
pub extern "C" fn alife_gear_due(tick: u32, gear: u32) -> u32 {
    let divisor = match gear {
        0 => 1, 1 => 10, 2 => 100, 3 => 2000, 4 => 120000, _ => fail(),
    };
    u32::from(tick != 0 && tick % divisor == 0)
}
