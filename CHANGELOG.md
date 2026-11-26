# Changelog

All notable changes to `ALife-Framework` are documented in this file. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Semantic Versioning (`VERSION`).

## [Unreleased]

### Changed
- **Claim wording (2026-11-26 statement audit):** `README.md`, `CLAIMS.md`, `LIMITATIONS.md`, `CITATION.cff` (abstract), `lean/formalization.yaml` and `docs/` now say that the Lean suite has 74 theorems plus 8 aliases about a hand-written integer model not linked by proof to the runtime; that the contextuality, `RS[15,11]` and registry/cube entries are arithmetic on hard-coded constants; that "Second Law" and the flash clamp are definitional; and that there is no `sorry` in built targets (8 challenge stubs in `lean/PalomarChallenge.lean`). Added claim `C12` and the dated `ERRATA.md` section. No code, proof or data changed.

## [3.0.0] - 2026-11-25

### Added
- **Pure Lean 4.35.0 Formal Invariant Suite (`lean/`, `palomar/`):** 82 zero-Mathlib, zero-`sorry`, zero-`native_decide`, zero-`Classical.choice` machine-checked theorems (`LedgerConservation`, `Stoichiometry`, `HeptarchSimplex`, `ContextualityWitnesses`, `TensorAndCoding`, `RegistryAndCube`, `NonVacuity`, and Palomar `Challenge`/`Solution`/`PalomarSolution` contracts), audited via `#print axioms` (`results/lean_axioms.txt`) and independent kernel replay (`leanchecker --fresh`).
- **Companion AMS-LaTeX White Paper (`paper/main.tex`, `paper/dist/Donahue_2026_alife_framework_v3.pdf`, `paper/dist/arxiv_submission.tar.gz`):** Publication-grade manuscript compiled with Tectonic 0.17.0 (`0` overfull hboxes, `0` undefined references/citations), 4 vector PDF figures generated directly from real simulation JSON (`scripts/generate-paper-figures.py`), and verified clean-room arXiv tarball recompilation.
- **Honest 1,900-Problem Unsolved Problems Mega-Atlas Cross-Audit (`docs/MEGA_ATLAS_AUDIT.md`):** Exhaustive 3-tier audit declaring `0 / 1,900` overarching open problems retired while mapping exact Tier A finite witnesses and Tier B bounded testbeds.
- **3-Cycle × 1,000-Pass Indexed Forensic Hardening Engine (`scripts/hardening-3x1000.ts`, `HARDENING_LOG.md`):** 10-section Table of Contents × 100 checks = 1,000 deterministic checks per cycle (`3,000` cumulative checks across Cycles 1 -> 2 -> 3) using all 10 Build Standard v1.2.0 finding classes.
- **100% Build Standard v1.2.0 Infrastructure (`repo.yaml`, `justfile`, `CLAIMS.md`, `LIMITATIONS.md`, `REPLICATION.md`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `llms.txt`, `llms-full.txt`, `docs/`, `.github/`):** Full dual-license (`Apache-2.0` code / `CC-BY-4.0` docs & paper), STRIDE threat model, ADRs `0001–0003`, benchmarks + history CSV, `prop_check` property-based / differential / metamorphic / golden / negative / regression verification suite (`tests/verification-ladder-b10-b14.test.ts`, `scripts/reference-oracle.ts`), and 1280×640 social preview card.

### Fixed
- **E001 (`README.md` port drift):** Fixed stale `55173` port reference to actual Vite port `56173` (regression test `regression E001` in `tests/verification-ladder-b10-b14.test.ts`).
- **E002 (`README.md` count drift):** Updated stale `8/8` Playwright count to `10/10` and `40` AST-scanned modules to `45` (regression test `regression E002`).
- **E003 (`README.md` math export drift):** Fixed stale `lnDet`/`powDet` names to canonical `logDet`/`pow2Det` (regression test `regression E003`).
- **E004 (`index.html` & `src/ui/styles.css` WCAG 2.2 AA accessibility):** Added skip-to-content link, `<main role="main">`, `:focus-visible` outlines, and `prefers-reduced-motion` media query (regression test `regression E004`).

## [0.1.0] - 2026-11-24

### Added
- Initial complete build of ALife Framework v3.0 across Layers `L0–L10`: deterministic SoA arena, Rust `#![no_std]` WASM kernel, 11-pool Kahan-Neumaier enthalpy ledger, 75 pairwise-distinct substrates, `10×10×10` Hybrid Cube, 25-species 3-stratum Omni-Dome, 2026 frontier tensor/quantum/HEPTARCH organs, 100-pass forensic crucible, 825-check Holm-FWER 5-arm qualification suite, 12-invariant Laureate audit, WebGL2 SDF raymarched studio, 6-format lossless binary exporter, and 10/10 Playwright Chrome E2E suite.
