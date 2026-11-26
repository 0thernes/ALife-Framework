# ADR 0001: Deterministic Fixed-Arena Kernel & Portable IEEE-754 Scalar Math

- **Status:** Accepted
- **Date:** 2026-11-24

## Context

Host JavaScript engines (V8, SpiderMonkey, JavaScriptCore) and operating system C math libraries (`libm`) differ by 1–4 ULP on transcendental functions (`Math.sin`, `Math.exp`, `Math.log`, `**`), and garbage-collected dynamic object allocation introduces non-deterministic latency jitter and heap drift in long-horizon Artificial Life simulations.

## Decision

1. Isolate all core and creature organ state into contiguous Structure-of-Arrays (`Float64Array` / `Int8Array` / `Uint8Array`) buffers backed by a fixed-memory `#![no_std]` Rust WebAssembly kernel (`0` `memory.grow`, `0` imports).
2. Route all randomness through domain-isolated `Philox4x32-10` (`src/core/philox.ts`) and all transcendental math through portable polynomial/rational routines in `src/core/math.ts` (`expDet`, `logDet`, `pow2Det`, `sinDet`, `cosDet`, `tanhDet`, `expm1Det`, `sigmoidDet`, `atan2Det`).
3. Enforce this firewall statically with `scripts/scan.ts` across all `45` core and organ files (`0` findings required).

## Alternatives Considered

- *Using native `Math.*` with loose tolerances:* Rejected because chaotic ecological/neural dynamics amplify 1-ULP platform drift into completely divergent trajectories, breaking cross-OS bit-exact replay (`B03`).
- *Pure C/C++ Emscripten runtime:* Rejected to avoid unsafe pointer arithmetic (`B15`/`B16`) and heavyweight build dependencies.

## Consequences

- Bit-exact `stateHash` parity across repeated runs and lossless export parity (`0-ULP` across 6 binary formats).
- Slightly higher implementation discipline in `src/core/math.ts`, balanced by differential and floating-point edge-value tests (`tests/verification-ladder-b10-b14.test.ts`).
