# Architecture & Implementation Decisions (v3.0 Complete)

## 1. Source Authority & Clean-Room Provenance

All 17 master documents in `I:\A-Life God Plan\A-Life Master Folder Build` remain untouched and SHA-256 verified against `spec/source-manifest.json` (`17/17` exact matches). All `2,340` JSON specification records and `3` diagram supplements (`SF-SVG-001..003`) are indexed without loss in `spec/implementation-map.json` and `spec/supplemental-implementation-map.json`. Zero external 3D meshes, sprites, audio files, or connectome dumps are used (`GATE-12`).

## 2. Bitwise Determinism & Numerical Discipline

- **Single Scalar Math Standard (`src/core/math.ts` & `kernels/wasm-core/src/math.rs`):** Host `libm` transcendentals (`Math.exp`, `Math.log`, `Math.sin`, `Math.cos`, `Math.tanh`, `Math.pow`, etc.) and the `**` exponentiation operator are banned across all 40 creature organ modules and enforced via `scripts/source-policy.ts` (`npm run scan`). Identical IEEE-754 minimax/Padé approximations are used in TypeScript and Rust/WASM.
- **Domain-Isolated Randomness (`src/core/philox.ts`):** Counter-based `Philox4x32-10` separates `DOMAIN.ENVIRONMENT` (`0`) from `DOMAIN.ENTITY` (`1`) so internal organ edits or neural lesions never perturb exogenous world events.
- **Observer Independence (`M099`, `HW20`, `GATE-11`):** Telemetry (`SharedArrayBuffer` 3-retry SeqLock or bounded 2-slot transferable double buffer), `FrameGovernor` (`SF-SVG-001`), the 19-Tab Master Control Center, the 14 SVG Architecture Models, and the 6-format lossless sharded exporter (`Parquet`, `HDF5`, `DuckDB`, `NPZ`, `CSV`, `<450K`-row sharded `XLSX`) operate strictly outside the authoritative tick loop, preserving `0-bit` SHA-256 `.alifebin` checkpoint parity against headless execution across `10,000` ticks.

## 3. Thermodynamic & Multi-Rate Integration Closure

- **11-Pool Compensated FP64 Ledger (`src/biology/ledger.ts`):** Tracks `PATCH`, `GUT`, `BLOOD`, `STORES`, `ATP`, `TISSUE`, `KINETIC`, `ELASTIC`, `DETRITUS`, `HEAT`, and `DISS` with Kahan-Neumaier compensation (`|ΔE|/(E0+Ein) < 1e-12`), nonnegative pool guards, monotone numerical dissipation (`ΔE_diss_num >= -1e-15`), and irreversible heat sinks (`0` heat-to-ATP backflow).
- **Explicit Conserved Moieties (`src/biology/chemistry.ts`):** Tracks elemental/synthetic moiety vectors separately from enthalpy across the 20-species / 32-reaction Gánti `A/T/pV_n` Chemoton network and two-cell fission transactions.

## 4. Statistical Power, Multi-Arm Controls & Anti-LARP Falsifiers

- **5-Arm & Holm-Bonferroni FWER Qualification (`src/assays/statistics.ts`, `consciousness-scorecard.ts`, `phenome-suites-runner.ts`):** Every suite family (`m = 10` up to `m = 500`) applies exact `BigInt` dynamic-programming paired Wilcoxon signed-rank p-values, Holm step-down FWER adjustment (`p_Holm <= 0.05`), within-pair ordinal dominance (`δ_pair >= 0.33`), Hodges-Lehmann `LCB_95% > -Δ_NI` sham specificity, and parameter-matched classical controls on quantum-inspired checks (`N01..N08`).
- **Automated Negative-Control Gate (`src/assays/mutant-gate.ts` & `src/assays/release-gates.ts`):** `Leaky (-2e-11 kJ)`, `Cosmetic`, `Oracle`, `Frozen`, and `Shuffled` mutants are `100%` automatically caught and rejected, and `scripts/verify-release.ts --inject <mode>` verifies non-zero CI exit codes whenever any failure mode is injected.
