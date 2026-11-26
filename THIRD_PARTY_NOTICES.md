# Third-Party Notices & Dependency License Report

`ALife-Framework v3.0.0` ships **zero third-party runtime dependencies** (`package.json` has zero `"dependencies"`). All simulation math, RNG (`Philox4x32-10`), WebGL2 GLSL ES 3.00 SDF raymarcher, binary exporters (Parquet/HDF5/DuckDB/NPZ/CSV/XLSX), and Lean 4.35.0 proofs are clean-room implementations.

## Development & Verification Dependencies (`package.json` `devDependencies`)

| Package | Pinned Version | License | Role |
| --- | --- | --- | --- |
| `typescript` | `5.9.3` | `Apache-2.0` | Strict static type checking (`tsc --noEmit`) |
| `vite` | `8.3.8` | `MIT` | Development server & static bundle builder |
| `@playwright/test` | `1.65.0` | `Apache-2.0` | Automated headless Chromium E2E laboratory verification |
| `@types/node` | `25.0.10` | `MIT` | Node.js TypeScript type definitions |

## External Build & Verification Toolchains (Not Bundled)

| Toolchain | Pinned / Verified Version | License | Role |
| --- | --- | --- | --- |
| Node.js | `25.8.2` (`>=24.12.0`) | `MIT` | Native TypeScript & test runner (`node --test`) |
| Rust / Cargo (`wasm32-unknown-unknown`) | `1.94.1` | `MIT OR Apache-2.0` | Compiles `kernels/wasm-core` (`#![no_std]`, zero runtime crates) |
| Lean 4 & Lake / `leanchecker` | `v4.35.0` (zero Mathlib) | `Apache-2.0` | Formal invariant verification (`lean/`) |
| Tectonic | `0.17.0` | `MIT` | AMS-LaTeX white paper compilation (`paper/main.tex`) |
| Python / `uv` (`matplotlib`, `numpy`, `pyarrow`, `h5py`, `duckdb`, `openpyxl`) | `3.13.12` | `PSF` / `BSD-3-Clause` / `Apache-2.0` / `MIT` | Independent external parser 0-ULP validation & paper figure generation |

## Compatibility Statement

All development and verification dependencies carry permissive licenses (`MIT`, `BSD-3-Clause`, `Apache-2.0`, `PSF`) fully compatible with `ALife-Framework`'s dual `Apache-2.0` (code) / `CC-BY-4.0` (documentation & manuscript) license. No GPL/AGPL code is bundled.
