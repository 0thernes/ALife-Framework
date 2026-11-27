# Limitations, Verification Boundaries & Real-vs-Metaphor Table

This document defines the exact epistemic and engineering boundaries of **ALife-Framework v3.0.0** (Build Standard v1.2.0 `B41` and Playbook v1.3).

## 1. Zero Overarching Mega-Atlas Open Problems Retired (`0 / 1,900`)

As audited line-by-line in [docs/MEGA_ATLAS_AUDIT.md](docs/MEGA_ATLAS_AUDIT.md), `ALife-Framework` solves **zero (`0 / 1,900`)** overarching open problems in `0thernes/unsolved-problems-mega-atlas`. The Lean proofs verify elementary integer invariants of a separate, hand-written model of *this kernel*. The finite witnesses (`Hoggar 315 > 189`, `CEGA-18`, `KCBS`, `srg(16,6,2,2)`) are constructed in TypeScript and reproduce known finite-dimensional separations; Lean checks only arithmetic among their constants. None of this resolves a parent mathematical or physical conjecture.

## 2. Explicit Scope of Lean 4.35.0 Proofs vs. Runtime Code

- **Model linkage:** The Lean theorems concern a separate integer model written by hand. No proof links it to the TypeScript/WASM code; the float64 runtime is related to it only by tests and differential oracles (`scripts/reference-oracle.ts` and `scripts/independent_python_oracle.py`). While `lean/comparator.json` now locks `14` semantic `definition_names` between challenge and solution, the comparator challenge (`lean/Challenge.lean`) still imports `ALifeProofs`, so six-kernel agreement certifies proof checking and challenge-solution definitional lock, NOT that the statements match the TypeScript/WASM software. The six-kernel CI steps need Linux and bubblewrap; the portable check is `cd lean && lake build && lake env lean ALifeProofs/VerifyAxioms.lean`.
- **Inside Lean 4.35.0 (`87` distinct theorems + `9` Palomar aliases = `96` audited names, `lean/`):** integer 11-pool First-Law residual invariance over finite transfer/import/export traces; conservation of total C and N over finite assimilate/shed/mineralize traces, with a single-step 4:1 assimilation ratio; basis-point HEPTARCH bounds (7 weights summing to 10000, each `<= 4800`, are all `< 5000` with at least 3 nonzero); the integer Pythagorean identity for orthogonal lists; Monarch `2p³ < p⁴` for `p >= 3`; `BitVec 4` XOR involution; a CEGA-18 parity lemma under an assumed double-count hypothesis; custody-ratchet monotonicity; plus `12` constructive false-variant refutations (`AdversarialTests.lean`, `AT01`–`AT12` + master conjunction) within the hand-written integer model.
- **Arithmetic on hard-coded constants only:** Hoggar (`63`, `315`, `252`, `189`, gap `126`), KCBS (`2*2 < 5`), Tsirelson (`2*2 < 8 < 4*4`), `srg(16,6,2,2)` Jordan traces (`15360`, `14976`, gap `384`), `RS[15,11]` parameters (`15 - 11 + 1 = 5`, radius `2`, `32` bits), and the 75-substrate, 1,000-cube, 25-species and 825-check counts. Lean defines no Pauli operator, ray, graph, matrix, code, encoder or decoder, and does not prove substrate distinctness or the cube partition.
- **Definitional:** the "Second-Law" sinks (pools 9 and 10) are non-donors by definition and the heat pool is monotone under `dissipateHeat`; no entropy statement is proved. The WCAG `<= 3000 mHz` clamp is `min x 3000` for a Lean function, not the renderer.
- **Not guarded:** ledger transfers check only pool indices and a non-negative amount, so a donor pool may become negative; no non-negativity theorem exists for the energy ledger.
- **Outside Lean 4.35.0 (verified via differential, property-based, and empirical tests):** IEEE-754 float64 rounding errors in `expDet`/`logDet`/`sinDet`/`cosDet`/`tanhDet`, XPBD soft-body collision PDEs, WebGL2 GLSL shader rendering, and Chromium DOM interactions. See [docs/statement-fidelity.md](docs/statement-fidelity.md).

## 3. Disclosed Scientific & Physical Simplifications

- **FMO ENAQT Honest Förster Caveat:** The 4-chromophore Lindblad-like flora model (`FmoVibronicEnaqtFloraOrgan`) reproduces a non-monotonic dephasing curve $\eta(\gamma)$ with exact density-matrix trace conservation (`< 1e-12`), **and explicitly verifies that classical Förster hopping is NOT beaten at intermediate dephasing** (`tests/frontier-2026-and-100passes.test.ts`). No biological quantum advantage is claimed.
- **Cry4 Radical-Pair Compass:** Reduced 8-state axial Zeeman + hyperfine Haberkorn model demonstrating exact $\Phi_S(\pi - \theta) = \Phi_S(\theta)$ symmetry and lesion collapse; proves nothing about in vivo avian retinal magnetoreception at $313\text{ K}$ / $50\,\mu\text{T}$ (`CHEM-061`).
- **Consciousness & Sentience Indicators (`Butlin-14`, `Frameworks-10`, `CQM-25`):** Executable architectural/functional indicator tests ONLY (`indicatorOnly: true`). Simulated creatures possess **zero** demonstrated phenomenal consciousness, subjective qualia, or moral patienthood (`NEURO-001`, `PHIL-005`).
- **Finite Arena vs. Unbounded Open-Ended Evolution:** Fixed `TypedArray` memory guarantees deterministic zero-GC execution, which mathematically caps maximum state complexity (`AI-045` remains open).

## 4. Untested Platforms, Sample-Size Caveats & Peer-Review Status

- **Tested locally:** Windows 11 x64 (`Node v25.8.2`, `Lean v4.35.0`, `Rust 1.94.1`, `Tectonic 0.17.0`, Playwright Chromium).
- **Untested locally (covered by informational GitHub Actions matrix):** `ubuntu-latest` CI workflow is configured and ready; `macos-latest` and ARM64 (Apple Silicon / Linux `aarch64`) have not yet been executed locally and are explicitly declared untested.
- **Sample sizes:** Paired qualification families use `N = 64` seeds (`L1–L9`) and stress sweeps use `N = 100` seeds (`100..199`); results outside these seed ranges or over million-tick horizons are not exhaustively guaranteed beyond conserved algebraic invariants.
- **Peer review:** Independent solo research release (`Alexander Stephen Donahue`). Not externally peer-reviewed; no unminted DOI or arXiv ID is claimed.

## 5. Literal vs. Metaphor Table (`B41`)

| Term Used in Codebase / UI | Literal Engineering Reality | What It Is NOT (Metaphor Boundary) |
| --- | --- | --- |
| **Creature / Organism / Species (25 clades)** | Deterministic SoA state-vector structs executing closed-loop physics, metabolic ledgers, and control policies. | NOT living biological organisms, sentient beings, or carbon-based cells. |
| **Consciousness Scorecard (`Butlin-14`, `CQM-25`, `PCI*`)** | Automated software ablation tests measuring architectural routing, workspace broadcast, and LZ compression complexity of perturbation traces. | NOT a detector of subjective qualia, suffering, pleasure, or moral patienthood. |
| **Affective State / PAD Jet / Pain / Satiety** | Bounded scalar homeostatic error signals (`indicatorOnly: true`) modulating policy gain and foraging priority. | NOT felt human or animal emotional experience. |
| **HEPTARCH Council (`Surge..Jester`)** | 7-logit capped-simplex convex arbiter (`π_i <= 0.48`, `∑π_i = 1`) preventing single-objective takeover. | NOT conscious sub-personalities or deliberating minds. |
| **Quantum Organ / Bell Twins / Contextuality Witness** | Deterministic linear-algebraic density matrices, exact finite Pauli/KS combinatorial checks, and reduced ODEs on CPU float64, all in TypeScript. In Lean, only arithmetic on the resulting constants. | NOT physical quantum hardware, faster-than-light signaling, or proof of in vivo biological entanglement. |
| **Omni-Dome AAA Observatory** | Clean-room WebGL2 GLSL ES 3.00 signed-distance-field raymarcher (plus Canvas2D fallback) driven directly by live simulation state. | NOT a commercial AAA game engine or photorealistic physical fluid/optics renderer. |
| **100-Pass Crucible / 3×1,000 Hardening** | Automated deterministic regression, defect-reduction, and 1,000-check repository/kernel verification harnesses. | NOT a substitute for external human peer review or independent laboratory replication. |
