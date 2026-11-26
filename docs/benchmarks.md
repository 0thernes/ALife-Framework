# Honest Benchmarks & Performance Budgets (`docs/benchmarks.md`)

Measured benchmarks and explicit budgets for **ALife-Framework v3.0.0** (Build Standard v1.2.0 `A37`, `B26`, `B27`). Raw per-run history is logged in [results/bench-history.csv](../results/bench-history.csv) and [results/paper_metrics.json](../results/paper_metrics.json).

## 1. Test Environment

- **OS / Architecture:** Windows 11 x64 (`win32-x64`)
- **Runtime:** Node.js `v25.8.2` (`npm 11.11.1`)
- **Command:** `npm run bench` (`node scripts/benchmark-v3.ts`)
- **Correctness Gate:** Every timed iteration asserts bit-exact `stateHash` / telemetry checksum equality against warmup runs; any non-deterministic run throws immediately.

## 2. Measured Results (Warmed Repeated Runs, `2026-11-25`)

| Benchmark Task | Warmup / Measured Runs | Median (ms) | IQR (ms) | Min – Max (ms) | Budget (ms) | Correctness Checksum | Status |
| --- | --- | ---: | ---: | --- | ---: | --- | --- |
| `headless_creature_320f` (320 frames embodied 50 ms step) | 2 / 7 | **61.629** | 1.023 | 59.555 – 68.959 | `< 250.0` | `b159e35b97ad5e02` | PASS |
| `omni_dome_25sp_60t` (25 species × 60 coupled dome ticks) | 2 / 7 | **59.137** | 12.421 | 48.233 – 91.905 | `< 250.0` | `46.500...` (exact) | PASS |
| `forensic_crucible_100p` (100 sequential defect-reduction passes) | 1 / 5 | **382.006** | 23.454 | 362.061 – 409.634 | `< 1500.0` | deterministic SHA-256 | PASS |

## 3. Artifact & Memory Budgets (`A37`, `A24`)

| Artifact / Resource | Hard Budget | Current Measured Value | Verification Command |
| --- | --- | --- | --- |
| `public/wasm/alife-core.wasm` size | `< 256 KiB` | `~2 KiB` (`0` imports, `0` `memory.grow`) | `H0296` (`hardening-3x1000.ts`) |
| `AGENTS.md` size (Codex cap) | `< 32 KiB` | `~5.1 KiB` | `Audit-Repo.ps1` (`A32`) |
| `docs/media/social-preview.png` | `1280×640`, `< 1 MB` | `1280×640`, `97.1 KB` | `H0955` |
| Every tracked repo file (`A24`) | `< 5.0 MB` | Max tracked file `< 1.0 MB` | `Audit-Repo.ps1` (`A24`) |

## 4. Disclosed Cases Where We Are Slower (Honest Trade-Offs)

- **Portable `src/core/math.ts` vs. native V8 `Math.*`:** Deterministic polynomial/rational scalar functions (`expDet`, `logDet`, `sinDet`, `cosDet`) execute roughly `2×–4×` slower than host hardware `libm` intrinsics. This is a deliberate trade-off to guarantee zero cross-OS ULP drift (`ADR 0001`).
- **Full `npm run audit:science` & `harden:3x1000`:** Because `Invariant 6` invokes external Python (`uv run --with pyarrow,h5py,duckdb,numpy,openpyxl`) and `S05`/`S08` run live multi-seed simulations, end-to-end audits take ~35–75 seconds rather than milliseconds.
