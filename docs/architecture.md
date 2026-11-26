# ALife Framework v3.0.0 — System Architecture (`docs/architecture.md`)

`ALife-Framework` implements a clean-room, deterministic 11-layer Artificial Life architecture (`L0–L10`) separated into a zero-libm numerical/biological core, a 25-species 3-stratum ecological biosphere, a Pure Lean 4.35.0 formal invariant layer, an automated scientific-integrity verification stack, and a zero-3D-dependency WebGL2/Canvas2D interactive observatory.

## Layered Architecture & Data Flow

```mermaid
flowchart TD
    L0["L0: Fixed SoA Arena, Philox4x32-10, IEEE-754 Math & #![no_std] Rust WASM"] --> L1["L1: 11-Pool Kahan Ledger, Chemoton, Garcia Conditioning & Quantum-Bio Organs"]
    L1 --> L2["L2-L3: XPBD Hydrostat, Stribeck/Bingham Rheology & Omnimodal Sensorium"]
    L2 --> L4["L4-L6: 75 Distinct Substrates, 10x10x10 Cube, HEPTARCH, RS[15,11] & Frontier WSE"]
    L4 --> L7["L7-L8: Affect/PCI*/Markov Blanket, 5-Arm Scorecard & Morphogenesis/Baldwin"]
    L7 --> L9["L9: 25-Species 3-Stratum Omni-Dome (Terrestrial / Aquatics / Exosphere)"]
    L9 --> L10["L10: 19-Tab + WebGL2 SDF Observatory & 6-Format 0-ULP Sharded Exporter"]
    L0 -. "Hand-written integer model, 74 theorems + 8 aliases, no proof link to runtime" .-> LEAN["Pure Lean 4.35.0 (ALifeProofs + PalomarSolution)"]
    L9 -. "Falsifiable Assays (825 Checks / 100 Passes / 3x1000)" .-> CI["12 Laureate Invariants, 13 Release Gates & Hardening Engine"]
```

## Core Design Principles

1. **Deterministic Isolation (`src/core/` & `kernels/wasm-core/`):** Every stochastic draw flows through domain-keyed `Philox4x32-10` (`RandomStream`). Every transcendental function in `src/core/math.ts` (`expDet`, `logDet`, `pow2Det`, `sinDet`, `cosDet`, `tanhDet`, `expm1Det`, `sigmoidDet`, `atan2Det`) uses portable polynomial/rational approximations. `scripts/scan.ts` enforces zero host `Math.sin/cos/exp/log/pow/random`, zero `**`, and zero wall-clock calls across all `45` core/organ files.
2. **Strict Thermodynamic & Stoichiometric Closure (`src/biology/`, `src/ecology/`):** `EnergyLedger` tracks 11 Kahan-Neumaier FP64 enthalpy accounts with irreversible sinks (`POOL.HEAT = 9`, `POOL.DISS = 10` throw if used as donors). `OmniBiomeDomeWorld` enforces closed 4:1 C/N conservation across autotrophs, consumers, and detritivores (`< 1e-10` error).
3. **Anti-Theater Verification Architecture (`src/assays/`, `scripts/`, `lean/`):** No synthetic score wrappers (`Invariant 1`), full-rank `64×820` observation matrix (`Invariant 8`), negative-mutant gate (`5/5` kills), 5-arm causal controls (`Intact | Passive | Shuffled | Lesion | Sham`), 6-format external Python `0-ULP` export audit, and `82` Pure Lean 4.35.0 kernel-checked theorems.
4. **Clean-Room Visual Observatory (`src/ui/`):** 19-Tab Master Control Center, 14 Interactive SVG Models, and Tab 10 AAA Omni-Dome WebGL2 GLSL ES 3.00 SDF raymarcher with deterministic Canvas2D fallback, WCAG 2.2 AA navigation, and `<= 3 Hz` flash clamp.

## Architecture Decision Records

See [docs/adr/README.md](adr/README.md) for the recorded design decisions (`0001–0003`) and rejected alternatives.
