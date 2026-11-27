# AGENTS.md — Canonical Agent Entry Point (`ALife-Framework` v3.1.0)

> Single source of truth for all coding agents (Codex, Claude Code, Gemini CLI, Antigravity, Cursor, OpenCode). Full standard: [docs/build-standard.md](docs/build-standard.md).

## Purpose

`ALife-Framework` v3.1.0 (`alife-genesis-lab`) is a clean-room, deterministic artificial-life simulation kernel across Layers `L0–L10` (TypeScript + Rust `#![no_std]` WASM + WebGL2 GLSL ES 3.00 SDF observatory) paired with a **Lean 4.35.0 suite of 87 distinct theorems (plus 9 Palomar contract aliases, 96 audited names) about a separate, hand-written integer model that no proof links to the runtime**, an **independent 60-digit Python oracle (`4.087e-16` max error)**, **`8/8` real source-level mutation kills**, **`17/17` live citation/retraction checks**, **825-check 5-arm Holm-Bonferroni FWER assays**, a **100-pass forensic crucible**, **two full 3×1,000 indexed hardening rounds**, an **honest 1,900-problem Mega-Atlas cross-audit (`0/1,900` overarching solved)**, an **offline SVG Proof Blueprint**, **RFC 3161 + OpenTimestamps receipts**, and a **companion AMS-LaTeX white paper**.

- **Author:** Alexander Stephen Donahue (`Independent Researcher, Spokane, WA, USA`, ORCID `0009-0006-8168-9648`, `0_0@0thernes.art`). Do NOT assert `0thernes LLC` as a legal entity.
- **Dual License:** Code, WASM, scripts, tests, and Lean proofs are **Apache-2.0** (`LICENSE-CODE`); manuscript, docs, and figures are **CC-BY-4.0** (`LICENSE`).

## Repository Layout

| Path | Role |
| --- | --- |
| `src/core/`, `kernels/wasm-core/` | Fixed SoA arena, `Philox4x32-10`, deterministic IEEE-754 math (`expDet`, `logDet`, `pow2Det`, `sinDet`, `cosDet`, `tanhDet`), `#![no_std]` Rust WASM kernel (`0` imports) |
| `src/biology/`, `src/softbody/`, `src/sensorium/` | 11-pool Kahan-Neumaier enthalpy ledger, Chemoton, Garcia conditioning, XPBD hydrostat, omnimodal sensorium, quantum biology (`Cry4`, `FMO ENAQT`, `p-Bit`, Hoggar/CEGA-18/KCBS/cospectral witnesses) |
| `src/substrates/`, `src/connectome/`, `src/neural/`, `src/memory/`, `src/executive/`, `src/wse/` | 75 pairwise-distinct substrates, `10×10×10` Hybrid Cube, HEPTARCH 7-seat council, Purkinje un-mirroring, `GF(2^4)` `RS[15,11]` burst codec, Muon/MPS/Titans/DeltaNet/RWKV-7/Monarch/Poincaré/Hodge/NESTOR 23 |
| `src/selfhood/`, `src/ontogeny/`, `src/ecology/`, `src/entity/`, `src/world/` | Affect/PCI*/Markov blanket, morphogenesis/Baldwin ontogeny, 25-species 3-stratum Omni-Dome (`Terrestrial`/`Aquatics`/`Exosphere`), embodied creature & headless world |
| `src/assays/`, `src/export/`, `src/ui/` | 825-check Holm-FWER 5-arm harnesses, 5-mutant gate, 100-pass crucible, 13 release gates, 6-format lossless exporter, 19-tab + AAA WebGL2 SDF observatory |
| `lean/`, `palomar/` | Zero-Mathlib Pure Lean 4.35.0 proof suite (`82` audited theorems, `0` `sorry` in `lean/`, `0` `native_decide`), `VerifyAxioms.lean`, Palomar comparator specs |
| `paper/`, `paper/dist/` | AMS-LaTeX white paper (`main.tex`, `refs.bib`, 4 real-data vector PDF figures), frozen PDF (`Donahue_2026_alife_framework_v3.pdf`), clean-room `arxiv_submission.tar.gz` |
| `tests/`, `browser-tests/`, `examples/`, `scripts/`, `docs/`, `results/` | 63+ test suites (incl. `prop_check`/differential/metamorphic/golden/negative/regression), 10 Playwright E2E tests, quickstart example, 3×1,000 hardening auditor, Build Standard docs |

## Canonical Commands

```bash
npm ci                     # Install pinned dev dependencies
npm run verify             # Typecheck, tests, AST scan, Vite build, headless, 13/13 release gates
npm run audit:science      # 12 Laureate scientific-integrity invariants
npm run passes:100         # 100 sequential forensic passes + 100-seed Omni-Dome closure
npm run audit:scope        # Verify 17 spec SHA-256 hashes & 2,340 mappings
npm run audit:axioms       # Verify README verbatim #print axioms == results/lean_axioms.txt
npm run harden:3x1000      # 1,000-check indexed hardening audit (Cycle 3 --strict)
npm run test:browser       # 10/10 Playwright Chromium E2E tests (port 56173)
npm run example            # Run standalone examples/quickstart-demo.ts
pwsh scripts/Audit-Repo.ps1 -Path .   # Build Standard v1.2.0 score
cd lean && lake build && lake env lean ALifeProofs/VerifyAxioms.lean && lake env leanchecker --fresh ALifeProofs
```

## Hard Rules (`R1–R8`, Non-Negotiable)

- **R1–R4 (Direct to `main`, Zero Gates):** Commit directly to `main`. Never install git hooks, commit/tag signing, branch protection, PR templates, Dependabot/Renovate, CodeRabbit, or `.github/copilot-instructions.md`. CI is strictly informational.
- **R5 (Zero Secrets / < 5 MB Budget):** Never commit `.env`, credentials, `dist/`, `artifacts/`, `lean/.lake/`, `paper/build/`, or any tracked file `> 5 MB`.
- **R6 (Zero Fabrication & Epistemic Honesty):** Every number, benchmark, figure, `#print axioms` line, and Mega-Atlas verdict must come from real execution of current code. Explicitly maintain `0 / 1,900` overarching Mega-Atlas open problems solved ([docs/MEGA_ATLAS_AUDIT.md](docs/MEGA_ATLAS_AUDIT.md)), the FMO classical Förster caveat, and no phenomenal sentience claims.
- **R7 (10 Finding Classes):** Classify every audit finding into exactly one class: `bug`, `error`, `issue`, `problem`, `concern`, `dilemma`, `conflict`, `gap`, `hole`, `blindspot` (defined in [docs/glossary.md](docs/glossary.md)).
- **R8 (Deterministic Clean-Room Firewall):** Zero host libm (`Math.sin/cos/exp/log/pow/random`), zero `**`, zero wall-clock calls in `src/core/` and all creature organs (`npm run scan` = 0 findings). Zero external 3D libraries (`Three.js`/`Babylon.js`).

## Known Traps

- **PowerShell bracket paths:** If running on Windows under bracketed paths (`Z:\[Vibe Coded (AI)]\...`), always use `-LiteralPath` with PowerShell file cmdlets.
- **Vite `dist/` vs `paper/dist/`:** Root `dist/` is gitignored and overwritten by `vite build`; frozen paper artifacts live in `paper/dist/`.
- **Hybrid Cube badge keys:** `summarizeHybridCube()` returns bracketed keys (`[OK]`, `[OVER]`, `[ADAPT]`, `[EXCL]`).
- **Port:** Vite dev & preview bind strictly to `http://127.0.0.1:56173`.
