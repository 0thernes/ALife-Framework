# Changelog

All notable changes to `ALife-Framework` are documented in this file. Format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and Semantic Versioning (`VERSION`).

## [3.1.0] - 2026-11-26

### Added
- **Lean 4.35.0 Adversarial Refutation Suite (`lean/ALifeProofs/AdversarialTests.lean`, `M8`):** Added `13` constructive refutation theorems (`AT01`–`AT12` + `adv_all_refutations`) bringing the Lean suite to **`87` distinct theorems plus `9` Palomar contract aliases (`96` audited declarations)** (`0` `sorry` in built targets; `9` challenge stubs in `lean/PalomarChallenge.lean`, excluded from `defaultTargets`), with `14` locked `definition_names` in `lean/comparator.json` and a live tamper-rejection harness (`scripts/test-lean-negative.ts`, `2/2` rejected).
- **Independent 60-Digit Python Oracle (`scripts/independent_python_oracle.py`, `results/python_oracle_report.json`):** Re-evaluates all portable scalar transcendentals, Cry4 singlet yields, FMO Lindblad trace/efficiencies, Hoggar/CEGA-18/`srg(16,6,2,2)` witnesses, and `RS[15,11]` coding in independent 60-digit `decimal` arithmetic (`20/20` PASS, max transcendental error `4.087e-16`, `0-ULP` TS↔WASM parity).
- **Real Source-Level Surgical Mutation Gate (`scripts/run-mutation-audit.ts`, `results/mutation-audit.json`):** Injects `8` surgical faults into live `src/` files in an isolated sandbox (`8/8 = 100.0%` killed).
- **Live Bibliography & Retraction Audit (`scripts/audit-citations.py`, `results/citation-audit.json`, `docs/literature-search-log.md`):** Live Crossref/arXiv/JSTOR verification across all `17` entries in `paper/refs.bib` (`17/17` PASS, `0` retractions, clickable `plainurl` DOIs in the rebuilt PDF).
- **Offline Interactive SVG Proof Blueprint (`scripts/build-blueprint.ts`, `public/blueprint/index.html`):** Strict-CSP (`script-src 'none'`), zero-CDN dependency DAG verifying `57/57` declarations across `9` nodes.
- **Cryptographic Timestamping & Governance (`scripts/timestamp-manifests.py`, `data/timestamps/`, `DEVIATIONS.md`, `DATASHEET.md`, `codemeta.json`):** Live DigiCert RFC 3161 `.tsr` + OpenTimestamps `.ots` receipts covering `CHECKSUMS.sha256`, strict Content Security Policy in `index.html`, protocol deviation log (`DEV-001`–`DEV-005`), and Gebru et al. (2021) dataset datasheet.
- **Expanded Cross-OS CI (`.github/workflows/ci.yml`):** 6-job CI matrix adding `windows-latest`, 6-kernel Lean paranoid checking, live tamper rejection, Playwright Chromium E2E under strict CSP, non-mutating `--no-write` oracle & mutation checks, and Tectonic clean-room verification.

### Fixed
- **E006 (`tanhDet` / `alife_tanh` near-zero catastrophic cancellation):** Caught by the 60-digit Python oracle (`6.063e-10` relative error at `x = 1e-7`); rewritten via `expm1Det(2|x|) / (expm1Det(2|x|) + 2)` in both `src/core/math.ts` and `kernels/wasm-core/src/math.rs`, reducing max transcendental error `1.48M×` to `4.087e-16` with `0-ULP` TS↔WASM parity and updated golden snapshot (`3cbee97f...`).
- **E007 (`MUT-05` untested default cap on `cappedSoftmaxSimplex`):** Caught by real source-level mutation testing; added default-argument regression test achieving `8/8` (`100.0%`) mutation kill rate.
- **E008 (Bibliography DOI rendering & Mega-Atlas version):** Switched `paper/main.tex` to `\bibliographystyle{plainurl}` with clickable DOIs (`0` Overfull `\hbox`), added verified DOIs/URLs to `paper/refs.bib`, updated `donahue2026megaatlas` to `V2.7.0`, and added `gebru2021datasheets`.

### Changed
- **Claim wording & white paper alignment (2026-11-26 statement audit):** Applied all 2026-11-26 statement-audit precision fixes across `README.md`, `paper/main.tex`, `CLAIMS.md` (`C01–C12`), `LIMITATIONS.md`, `CITATION.cff` (`abstract`), `lean/ALifeProofs/ContextualityWitnesses.lean` doc comment, `lean/README.md`, `lean/formalization.yaml`, `ERRATA.md`, and `docs/`: states explicitly that the Lean suite consists of `87` distinct theorems plus `9` Palomar contract aliases (`96` audited names) about a separate hand-written integer model with no proof link to the TypeScript/WASM runtime; distinguishes substantive quantified model theorems from arithmetic checks on hard-coded constants; notes definitional sinks/clamp and CEGA-18's assumed double-count hypothesis; states `0` `sorry` in built targets (`9` challenge stubs in `lean/PalomarChallenge.lean`); and clarifies that six-kernel agreement certifies proof checking and challenge-solution lock rather than runtime fidelity.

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
