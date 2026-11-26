# Glossary (`docs/glossary.md`)

Alphabetized project vocabulary mapping every domain-specific term, literal-vs-metaphor boundary, and the 10 Build Standard v1.2.0 finding classes to exact code locations (Build Standard v1.2.0 `A44`).

## Project & Scientific Terms

- **Anti-LARP Firewall:** Static and dynamic verification barriers (`scripts/scan.ts`, `src/assays/mutant-gate.ts`, `scripts/audit-scientific-integrity.ts`) preventing host libm drift, synthetic score wrappers, or cosmetic physics bypasses.
- **CEGA-18:** Cabello's 18-vector 4-dimensional Kochen–Specker proof (`9` orthogonal tetrads, every ray in `2` bases), formally proved noncontextually unsatisfiable (`<= 8/9` classical) in `lean/ALifeProofs/ContextualityWitnesses.lean` and `src/biology/quantum-contextuality-2026.ts`.
- **Chemoton (`A/T/pV_n`):** Tibor Gánti's moiety-conserving minimal metabolic-template-membrane chemical cycle modeled in `src/biology/`.
- **Cry4 (`Cryptochrome4RadicalPairOrgan`):** Reduced 8-state axial Zeeman + hyperfine Haberkorn singlet–triplet spin-yield model in `src/biology/quantum-contextuality-2026.ts` (idealized computational model; not proof of in vivo avian magnetoreception).
- **EnergyLedger (11-Pool Kahan-Neumaier):** Contiguous FP64 compensated enthalpy ledger (`src/biology/ledger.ts`) with 9 donor pools (`0..8`) and 2 irreversible Second-Law sinks (`POOL.HEAT = 9`, `POOL.DISS = 10`), formally modeled in `lean/ALifeProofs/LedgerConservation.lean`.
- **FMO ENAQT (`FmoVibronicEnaqtFloraOrgan`):** 4-chromophore Lindblad-like environment-assisted quantum transport sweep (`src/biology/quantum-contextuality-2026.ts`) with explicit classical Förster non-advantage disclosure.
- **HEPTARCH Council:** 7-seat capped-simplex convex decision arbiter (`cappedSoftmaxSimplex`, `cap = 0.48`, `src/neural/heptarch-council.ts`) formally proved anti-dictatorial (`>= 3` active seats, no majority seat) in `lean/ALifeProofs/HeptarchSimplex.lean`.
- **Hoggar Witness (`W(5,2)`):** Exact 3-qubit 63-Pauli / 315-isotropic-line SIC-POVM contextuality gap (`315 > 189`, `63` frustrated lines) in `src/biology/quantum-contextuality-2026.ts` and `lean/ALifeProofs/ContextualityWitnesses.lean`.
- **Hybrid Cube (`10×10×10`):** Complete 1,000-cell cartesian matrix crossing 10 model families × 10 precision substrates × 10 geometry operators (`661 [OK]`, `20 [OVER]`, `274 [ADAPT]`, `45 [EXCL]`) in `src/substrates/catalogue-cube.ts`.
- **Indicator-Only (`indicatorOnly: true`):** Explicit contract marking behavioral/architectural consciousness or affect readouts (`src/assays/consciousness-scorecard.ts`, `src/neural/heptarch-council.ts`) as structural metrics rather than claims of subjective qualia.
- **NESTOR 23-Rung Ladder:** Ordered 23-rung numerical precision hierarchy from 1-bit analog/spike/stochastic rungs to FP64/double-double/Clifford `Cl(3,0)` (`src/wse/frontier-tensor-2026.ts`).
- **Omni-Dome (`OmniBiomeDomeWorld`):** Closed 25-species 3-stratum (`12` Terrestrial, `9` Aquatics, `4` Exosphere) deterministic biosphere enforcing First-Law energy (`< 1e-12`) and 4:1 C/N mass (`< 1e-10`) conservation (`src/ecology/lineage-25-omni-dome.ts`).
- **Palomar Contract:** Formal separation between proof-omitted `lean/PalomarChallenge.lean` (excluded from `defaultTargets`) and zero-`sorry` `lean/PalomarSolution.lean` paired with `lean/comparator.json` and `lean/formalization.yaml`.
- **Philox4x32-10 (`RandomStream`):** Counter-based stateless deterministic PRNG (`src/core/philox.ts` + `kernels/wasm-core/src/lib.rs`) providing stream isolation across domains, entities, organs, and ticks.
- **RS[15,11] Neuralese (`ReedSolomonGf16Neuralese`):** 4-way interleaved Reed–Solomon codec over `GF(2^4)` (`d = 5`, `t = 2`, 32-bit contiguous burst recovery) in `src/neural/heptarch-council.ts`.
- **SeedRegistry:** Hash-chained, burn-on-fail held-out seed custody store (`src/assays/seed-registry.ts`) preventing p-hacking and silent seed reuse.
- **XPBD Hydrostat:** Extended Position-Based Dynamics incompressible soft-body solver (`src/softbody/`) maintaining `|ΔV|/V0 < 1%` across crevice squeezing and impacts.

## Build Standard v1.2.0 Finding Classes (10 Canonical Buckets)

- **`bug`:** Code does not do what it intends (crash, wrong output, broken invariant).
- **`error`:** Wrong number, broken link, stale doc count, or factual misstatement.
- **`issue`:** Operational, workflow, usability, or maintainability friction.
- **`problem`:** Structural or architectural flaw requiring redesign or hard budget remediation.
- **`concern`:** Risk, fragility, security, or epistemic caveat worth tracking.
- **`dilemma`:** Trade-off between valid options where the owner decides.
- **`conflict`:** Contradiction between code, docs, specs, licenses, or policies.
- **`gap`:** Missing required artifact, feature, test, or documentation section.
- **`hole`:** Incomplete coverage or missing edge-case guard in an existing check.
- **`blindspot`:** Unexamined assumption, hidden confounder, or untested failure mode.
