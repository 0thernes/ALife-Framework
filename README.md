# ALife Framework v3.0.0 (`alife-genesis-lab`)

![Status: Active](https://img.shields.io/badge/status-active-2ea44f.svg)
![Version: 3.0.0](https://img.shields.io/badge/version-3.0.0-0969da.svg)
![Code License: Apache-2.0](https://img.shields.io/badge/code%20license-Apache--2.0-blue.svg)
![Docs & Paper License: CC-BY-4.0](https://img.shields.io/badge/docs%20%26%20paper-CC--BY--4.0-lightgrey.svg)
![Lean 4.35.0: 74 theorems + 8 aliases](https://img.shields.io/badge/Lean%204.35.0-74%20theorems%20%2B%208%20aliases-8957e5.svg)
![Build Standard: v1.2.0](https://img.shields.io/badge/Build%20Standard-v1.2.0-1f883d.svg)

A clean-room, zero-runtime-dependency deterministic Artificial Life simulation platform spanning **Layers `L0–L10`** (TypeScript + `#![no_std]` Rust WebAssembly + WebGL2 GLSL ES 3.00 SDF observatory) paired with a **Lean 4.35.0 suite of 74 distinct theorems (82 audited names, including 8 contract aliases) about a separate, hand-written integer model of the kernel**, **825-check 5-arm Holm–Bonferroni FWER assays**, **12 Laureate anti-theater invariants**, a **100-pass forensic crucible**, **3 × 1,000 indexed hardening audits**, a **1,900-problem Mega-Atlas cross-audit (`0 / 1,900` overarching solved)**, and a **companion AMS-LaTeX white paper**. The Lean model is not linked by proof to the TypeScript/WASM runtime; see [What the Lean suite proves](#what-the-lean-suite-proves-and-what-it-does-not).

- **Author:** Alexander Stephen Donahue (`Independent Researcher, Spokane, WA, USA`, ORCID [`0009-0006-8168-9648`](https://orcid.org/0009-0006-8168-9648), `0_0@0thernes.art`)
- **Maintenance Status:** `active` (solo independent research project; English `en-US`, `UTF-8` locale supported across UI, CLI, and docs)
- **White Paper (Frozen PDF):** [paper/dist/Donahue_2026_alife_framework_v3.pdf](paper/dist/Donahue_2026_alife_framework_v3.pdf) · **arXiv Clean-Room Source:** [paper/dist/arxiv_submission.tar.gz](paper/dist/arxiv_submission.tar.gz)

![ALife Genesis Lab — AAA WebGL2 Omni-Dome Observatory](docs/media/omni-dome-aaa.png)

---

## Quickstart

Requires **Node.js `>= 24.12.0`** (verified on Windows 11 x64 with Node `v25.8.2`, Lean `v4.35.0`, Rust `1.94.1`, Tectonic `0.17.0`). Works **100% offline** with zero secrets or external runtime services.

```bash
git clone https://github.com/0thernes/ALife-Framework.git
cd ALife-Framework
npm ci

# Launch the interactive 19-Tab + AAA WebGL2 Omni-Dome laboratory on http://127.0.0.1:56173
npm run dev
```

Run the core headless verification stack from a clean clone:

```bash
npm run verify          # Typecheck, 330+ unit tests, AST scan (45 files), Vite build, headless run, 13/13 release gates
npm run audit:scope     # Verifies all 17 spec SHA-256 hashes & 2,340 source-to-code mappings
npm run audit:science   # 12 Laureate anti-theater invariants (64x820 QR rank 63, 0-ULP Python export checks, 5-arm controls)
npm run passes:100      # 100 sequential forensic crucible passes + 100-seed Omni-Dome closure
npm run harden:3x1000   # 1,000-check indexed hardening audit (Cycle 3 --strict)
npm run test:browser    # Playwright Chromium E2E suite (10/10 tests incl. live export == headless SHA-256 parity)
```

---

## Usage Examples

### 1. Run the Standalone Quickstart Demo (`examples/quickstart-demo.ts`)

```bash
npm run example
# Equivalent: node examples/quickstart-demo.ts
```

Executes the 11-pool Kahan–Neumaier ledger, steps the 25-species 3-stratum `OmniBiomeDomeWorld`, applies HEPTARCH Law 1 capped-simplex projection (`cap = 0.48`), recovers a 32-bit contiguous burst in `GF(2^4)` `RS[15,11]`, and evaluates the Hoggar (`315 > 189`) and CEGA-18 (`9` quantum vs `8` classical) witnesses.

### 2. Import Deterministic Core Modules in TypeScript

```ts
import { DEFAULT_POOLS, EnergyLedger, POOL } from './src/biology/ledger.ts';
import { expDet, logDet, pow2Det, sinDet, cosDet, tanhDet } from './src/core/math.ts';
import { OmniBiomeDomeWorld } from './src/ecology/lineage-25-omni-dome.ts';

const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
ledger.initialize(DEFAULT_POOLS);
ledger.transfer(POOL.PATCH, POOL.ATP, 0.05);
console.log('First-Law residual:', ledger.residual(), 'logDet(e):', logDet(expDet(1)), 'pow2Det(10):', pow2Det(10));

const dome = new OmniBiomeDomeWorld(2026);
for (let t = 0; t < 20; t++) dome.step(0.1);
console.log('Omni-Dome First-Law max residual:', dome.lastTelemetry.firstLawMaxAgentResidual);
```

### 3. Build Standard Audit & One-Word `just` Recipes

```bash
pwsh scripts/Audit-Repo.ps1 -Path .     # Build Standard v1.2.0 score (100.0% Structure / Completion / Core)
just --list                             # Lists setup, build, test, lint, bench, lean, harden, reproduce, release
```

![ALife Genesis Lab — 2D Embodied Creature World](docs/media/creature-world-2d.png)

---

## Lean 4.35.0 Verification (87 Theorems + 9 Contract Aliases = 96 Audited Names)

Zero Mathlib and zero `native_decide`. There is no `sorry` in the built targets; the 9 `sorry` stubs in `lean/PalomarChallenge.lean` are the comparator challenge statements and that file is excluded from `defaultTargets`. Each of the 96 audited names depends on at most `[propext, Quot.sound]` (35 depend on no axioms), and none uses `Classical.choice`. The 96 names are 87 theorems with distinct proofs (including 13 constructive adversarial false-variant refutations in `ALifeProofs/AdversarialTests.lean`) plus 9 `ALifeProofs.Palomar.*` aliases of the `Solution` bundles.

```bash
cd lean
lake build
lake env lean ALifeProofs/VerifyAxioms.lean
lake env leanchecker --fresh ALifeProofs
lake env leanchecker --fresh PalomarSolution
cd ..
npm run audit:axioms
```

<details>
<summary><strong>Verbatim <code>#print axioms</code> Output (all 96 audited theorems — drift-checked against <code>results/lean_axioms.txt</code>)</strong></summary>

```text
'ALifeProofs.LedgerConservation.ledger_pool_count_eq_11' does not depend on any axioms
'ALifeProofs.LedgerConservation.second_law_sinks_cannot_donate' does not depend on any axioms
'ALifeProofs.LedgerConservation.mkBalanced_residual_zero' depends on axioms: [propext, Quot.sound]
'ALifeProofs.LedgerConservation.addPool_totalEnergy' depends on axioms: [propext, Quot.sound]
'ALifeProofs.LedgerConservation.addPool_preserves_externals' does not depend on any axioms
'ALifeProofs.LedgerConservation.closedTransfer_conserves_total' depends on axioms: [propext, Quot.sound]
'ALifeProofs.LedgerConservation.closedTransfer_preserves_residual' depends on axioms: [propext, Quot.sound]
'ALifeProofs.LedgerConservation.externalImport_preserves_residual' depends on axioms: [propext, Quot.sound]
'ALifeProofs.LedgerConservation.externalExport_preserves_residual' depends on axioms: [propext, Quot.sound]
'ALifeProofs.LedgerConservation.applyOp_preserves_residual' depends on axioms: [propext, Quot.sound]
'ALifeProofs.LedgerConservation.applyTrace_preserves_residual' depends on axioms: [propext, Quot.sound]
'ALifeProofs.LedgerConservation.dissipateHeat_monotone' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Stoichiometry.assimilate4to1_conserves_C' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Stoichiometry.assimilate4to1_conserves_N' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Stoichiometry.assimilate4to1_exact_ratio' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Stoichiometry.shedToDetritus_conserves_CN' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Stoichiometry.mineralizeDetritus_conserves_CN' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Stoichiometry.applyBioOp_conserves_CN' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Stoichiometry.applyBioTrace_conserves_CN' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Stoichiometry.assimilate4to1_preserves_nonneg' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Stoichiometry.shedToDetritus_preserves_nonneg' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Stoichiometry.mineralizeDetritus_preserves_nonneg' depends on axioms: [propext, Quot.sound]
'ALifeProofs.HeptarchSimplex.heptarch_seat_count_eq_7' does not depend on any axioms
'ALifeProofs.HeptarchSimplex.cold_strike_phases_eq_6' does not depend on any axioms
'ALifeProofs.HeptarchSimplex.simplex_cap_feasible' depends on axioms: [propext, Quot.sound]
'ALifeProofs.HeptarchSimplex.no_single_seat_majority' depends on axioms: [propext, Quot.sound]
'ALifeProofs.HeptarchSimplex.any_two_seats_below_total' depends on axioms: [propext, Quot.sound]
'ALifeProofs.HeptarchSimplex.capped_simplex_at_least_three_active' depends on axioms: [propext, Quot.sound]
'ALifeProofs.HeptarchSimplex.remaining_five_seats_hold_at_least_400bps' depends on axioms: [propext, Quot.sound]
'ALifeProofs.HeptarchSimplex.cold_strike_next_in_range' depends on axioms: [propext, Quot.sound]
'ALifeProofs.HeptarchSimplex.clampFlashMilliHz_le_3000' depends on axioms: [propext]
'ALifeProofs.HeptarchSimplex.clampFlashMilliHz_idempotent' depends on axioms: [propext, Quot.sound]
'ALifeProofs.ContextualityWitnesses.hoggar_pauli_count_eq_63' does not depend on any axioms
'ALifeProofs.ContextualityWitnesses.hoggar_isotropic_lines_eq_315' does not depend on any axioms
'ALifeProofs.ContextualityWitnesses.hoggar_satisfied_eq_252' does not depend on any axioms
'ALifeProofs.ContextualityWitnesses.hoggar_nchv_bound_eq_189' does not depend on any axioms
'ALifeProofs.ContextualityWitnesses.hoggar_strict_contextuality_gap_126' depends on axioms: [propext, Quot.sound]
'ALifeProofs.ContextualityWitnesses.cega18_no_noncontextual_9_bases' depends on axioms: [propext, Quot.sound]
'ALifeProofs.ContextualityWitnesses.cega18_classical_max_le_8' depends on axioms: [propext, Quot.sound]
'ALifeProofs.ContextualityWitnesses.kcbs_squared_strict_separation' depends on axioms: [propext, Quot.sound]
'ALifeProofs.ContextualityWitnesses.tsirelson_squared_strict_hierarchy' depends on axioms: [propext, Quot.sound]
'ALifeProofs.ContextualityWitnesses.hoggar_d4_sic_parameters' does not depend on any axioms
'ALifeProofs.ContextualityWitnesses.cospectral_srg16_jordan_gap_384' depends on axioms: [propext, Quot.sound]
'ALifeProofs.ContextualityWitnesses.srg16_6_2_2_feasibility' does not depend on any axioms
'ALifeProofs.TensorAndCoding.rs_mds_distance_eq_5' does not depend on any axioms
'ALifeProofs.TensorAndCoding.rs_error_radius_eq_2' does not depend on any axioms
'ALifeProofs.TensorAndCoding.rs_interleaved_burst_eq_32_bits' does not depend on any axioms
'ALifeProofs.TensorAndCoding.gf16_xor_self_zero' depends on axioms: [propext, Quot.sound]
'ALifeProofs.TensorAndCoding.gf16_xor_involution' depends on axioms: [propext, Quot.sound]
'ALifeProofs.TensorAndCoding.monarch_p4_exact_2x_compression' does not depend on any axioms
'ALifeProofs.TensorAndCoding.monarch_strictly_smaller_for_p_ge_3' depends on axioms: [propext, Quot.sound]
'ALifeProofs.TensorAndCoding.sqNorm_vecAdd_eq' depends on axioms: [propext]
'ALifeProofs.TensorAndCoding.hodge_pythagorean_conservation' depends on axioms: [propext]
'ALifeProofs.TensorAndCoding.nestor_ladder_count_eq_23' does not depend on any axioms
'ALifeProofs.RegistryAndCube.total_substrates_eq_75' does not depend on any axioms
'ALifeProofs.RegistryAndCube.hybrid_cube_partition_eq_1000' does not depend on any axioms
'ALifeProofs.RegistryAndCube.lineage_species_partition_eq_25' does not depend on any axioms
'ALifeProofs.RegistryAndCube.nine_suite_families_sum_825' does not depend on any axioms
'ALifeProofs.RegistryAndCube.unique_non_aliased_checks_eq_820' does not depend on any axioms
'ALifeProofs.RegistryAndCube.appendRecord_strictly_increases_seq' depends on axioms: [propext, Quot.sound]
'ALifeProofs.RegistryAndCube.burnOnFail_monotone_both' depends on axioms: [propext, Quot.sound]
'ALifeProofs.RegistryAndCube.custody_burned_never_decreases_append' depends on axioms: [propext, Quot.sound]
'ALifeProofs.RegistryAndCube.hardening_per_cycle_eq_1000' does not depend on any axioms
'ALifeProofs.RegistryAndCube.hardening_three_cycles_eq_3000' does not depend on any axioms
'ALifeProofs.NonVacuity.nonvac_ledger_trace_witness' depends on axioms: [propext, Quot.sound]
'ALifeProofs.NonVacuity.nonvac_stoichiometry_cycle_witness' depends on axioms: [propext, Quot.sound]
'ALifeProofs.NonVacuity.nonvac_heptarch_boundary_3_seats_tight' depends on axioms: [propext, Quot.sound]
'ALifeProofs.NonVacuity.boundary_infeasible_cap_1400_rejected' depends on axioms: [propext, Quot.sound]
'ALifeProofs.NonVacuity.nonvac_cega18_8_of_9_achievable' depends on axioms: [propext]
'ALifeProofs.NonVacuity.nonvac_hodge_orthogonal_witness' does not depend on any axioms
'ALifeProofs.NonVacuity.boundary_monarch_p2_not_smaller' does not depend on any axioms
'ALifeProofs.NonVacuity.nonvac_flash_clamp_cuts_14000_to_3000' does not depend on any axioms
'ALifeProofs.NonVacuity.nonvac_custody_burn_sequence' does not depend on any axioms
'ALifeProofs.NonVacuity.nonvac_all_hypotheses' depends on axioms: [propext, Quot.sound]
'ALifeProofs.AdversarialTests.AT01_refute_sink_donor_second_law' does not depend on any axioms
'ALifeProofs.AdversarialTests.AT02_refute_unbalanced_energy_leak' does not depend on any axioms
'ALifeProofs.AdversarialTests.AT03_refute_non_4to1_stoichiometry' does not depend on any axioms
'ALifeProofs.AdversarialTests.AT04_refute_two_seat_capped_council' depends on axioms: [propext, Quot.sound]
'ALifeProofs.AdversarialTests.AT05_refute_single_seat_dictator' depends on axioms: [propext, Quot.sound]
'ALifeProofs.AdversarialTests.AT06_refute_unclamped_wcag_flash' depends on axioms: [propext, Quot.sound]
'ALifeProofs.AdversarialTests.AT07_refute_cega18_all_9_bases' depends on axioms: [propext, Quot.sound]
'ALifeProofs.AdversarialTests.AT08_refute_hoggar_noncontextual_bound' does not depend on any axioms
'ALifeProofs.AdversarialTests.AT09_refute_cospectral_equal_jordan_cubic' does not depend on any axioms
'ALifeProofs.AdversarialTests.AT10_refute_rs15_11_corrects_3_errors' does not depend on any axioms
'ALifeProofs.AdversarialTests.AT11_refute_monarch_p2_strict_compression' does not depend on any axioms
'ALifeProofs.AdversarialTests.AT12_refute_non_orthogonal_hodge_pythagorean' does not depend on any axioms
'ALifeProofs.AdversarialTests.adv_all_refutations' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Palomar.m1_ledger_conservation' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Palomar.m2_stoichiometry_closure' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Palomar.m3_heptarch_and_safety' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Palomar.m4_contextuality_witnesses' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Palomar.m5_tensor_and_coding' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Palomar.m6_registry_and_cube' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Palomar.m7_nonvacuity_certificate' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Palomar.m8_adversarial_refutations' depends on axioms: [propext, Quot.sound]
'ALifeProofs.Palomar.prove_all_alife_invariants' depends on axioms: [propext, Quot.sound]
```

</details>

### What the Lean suite proves and what it does not

All statements concern a separate integer model written by hand in `lean/ALifeProofs/`. No extraction or refinement proof links that model to `src/` (TypeScript) or `public/wasm/` (Rust/WASM); the float64 runtime is related to it only by tests.

- **Substantive theorems (kernel-checked, for the model):** any finite trace of ledger transfer/import/export operations leaves the 11-pool First-Law residual (total energy minus initial total plus imports minus exports) unchanged (`applyTrace_preserves_residual`); any finite trace of assimilate/shed/mineralize operations conserves total C and total N (`applyBioTrace_conserves_CN`); each single assimilation step changes biomass C by exactly 4 times its change in biomass N (`assimilate4to1_exact_ratio`); any 7 natural-number weights summing to 10000, each at most 4800, are all below 5000 with at least 3 nonzero (`no_single_seat_majority`, `capped_simplex_at_least_three_active`); the integer Pythagorean identity for orthogonal equal-length integer lists (`hodge_pythagorean_conservation`); `2p³ < p⁴` for `p ≥ 3` (`monarch_strictly_smaller_for_p_ge_3`); and custody-ratchet monotonicity.
- **Arithmetic on hard-coded constants:** about 27 of the 74 theorems are `rfl`/`omega` checks on literals. The Hoggar (`315 > 189`), KCBS (`2*2 < 5`), Tsirelson (`2*2 < 8 < 4*4`) and `srg(16,6,2,2)` (`15360 - 14976 = 384`) entries, the `RS[15,11]` parameters (`15 - 11 + 1 = 5`), and the 75-substrate, 1,000-cube, 25-species and 825-check counts are sums or comparisons of declared numbers. No Pauli operator, ray, graph, matrix, code, encoder or decoder is defined in Lean. The structures and their values are computed in TypeScript (`src/biology/quantum-contextuality-2026.ts`, `src/neural/heptarch-council.ts`, `src/substrates/catalogue-cube.ts`); MDS distance of the actual code, burst recovery, substrate distinctness and the cube partition are program-audited, not kernel-checked.
- **CEGA-18:** `cega18_classical_max_le_8` is a general parity lemma that takes the double-counting identity as a hypothesis; the 18 rays and 9 bases are never built in Lean.
- **Definitional facts:** "Second-Law" pools 9 and 10 are non-donors by definition (`isDonorPool idx := idx < 9`) and the heat pool is monotone under `dissipateHeat`; no entropy statement is proved. `clampFlashMilliHz_le_3000` proves `min x 3000 ≤ 3000` for a Lean function; the rendered flash rate is tested only by Playwright.
- **Guards:** ledger transfers are guarded only by pool indices and a non-negative amount, so a donor pool may become negative; there is no non-negativity theorem for the energy ledger.
- **Six kernels:** CI (Linux only, needs bubblewrap) runs `lake check --paranoid` and `lake comparator --paranoid`. The comparator challenge imports the same author-written definitions (`lean/Challenge.lean`, `"definition_names": []`), so six-kernel agreement certifies that the proofs typecheck, not that the statements match the software. The portable check is `cd lean && lake build && lake env lean ALifeProofs/VerifyAxioms.lean`.
- **Novelty:** these are elementary sum-invariance, parity and pigeonhole facts used as engineering bookkeeping. No open problem is retired.

---

## Architecture (`L0–L10`) & Verified Subsystems

- **L0 Fixed-Arena Kernel & Anti-LARP Firewall (`M001–M010`):** Contiguous SoA `Float64Array` arena and `#![no_std]` Rust WASM kernel (`public/wasm/alife-core.wasm`, `0` imports, `0` `memory.grow`), domain-isolated `Philox4x32-10` PRNG, portable IEEE-754 scalar math (`expDet`, `logDet`, `pow2Det`, `sinDet`, `cosDet`, `tanhDet`, `expm1Det`, `sigmoidDet`, `atan2Det`), AST firewall across all `45` core + organ files (`0` findings), burn-on-fail `SeedRegistry`, and `5/5` negative-mutant kills.
- **L1 Wet Biochemistry & Quantum-Bio Organs (`M011–M020`):** 11-pool Kahan–Neumaier FP64 ledger (`maxFirstLawResidual = 2.22e-16 < 1e-12`), moiety-conserving Gánti Chemoton, antithetic `Z1/Z2` integral control, 300-s real-time Garcia visceral conditioning, 8-state Cry4 radical-pair compass (`Phi_S(pi - theta) == Phi_S(theta)`), FMO ENAQT sweep (with honest classical Förster non-advantage control), Cahan–Datta `p-Bit` Ising routing, and finite contextuality witnesses computed in TypeScript (`Hoggar 315 > 189`, `CEGA-18 9 > 8`, `KCBS sqrt(5)`, `srg(16,6,2,2)` Jordan cubic gap `384`; Lean checks only arithmetic on these constants).
- **L2–L3 Soft Body & Sensorium (`M021–M040`):** XPBD incompressible hydrostat (`|ΔV|/V0 < 1%`), catch-state biotensegrity (`0.55×` crevice squeeze), Stribeck–Bingham rheology, active motion-parallax vision, turbulent plume anemotaxis, lateral-line dipole localization, and Földiák reafference cancellation.
- **L4–L6 75 Substrates, HEPTARCH & Frontier WSE (`M041–M070`):** `75/75` pairwise-distinct substrates (`PM01–25`, `MF01–25`, `GW01–25`), `10×10×10` Hybrid Cube (`661 [OK]`, `20 [OVER]`, `274 [ADAPT]`, `45 [EXCL]`), HEPTARCH 7-seat capped-simplex council (`pi_max <= 0.48`), Purkinje 4-flaw cerebellar un-mirroring, `GF(2^4)` `RS[15,11]` 32-bit burst-proof Neuralese, Muon Newton–Schulz, certified rank-2 MPS truncation, Gated DeltaNet, RWKV-7 Householder, Monarch butterfly, Poincaré Möbius geometry, Combinatorial Hodge decomposition, NESTOR 23-rung ladder, and Ring-0 WSE (`0`-bit SHA-256 rollback).
- **L7–L10 Scorecard, 25-Species Omni-Dome & Observatory (`M071–M100`):** 5-arm indicator batteries (`Butlin-14`, `Frameworks-10`, `CQM-25`; `indicatorOnly: true`), 25-species 3-stratum closed Omni-Dome (`12` Terrestrial, `9` Aquatics, `4` Exosphere; `4:1` C/N mass error `< 1e-10`), `19`-Tab Master Control Center + clean-room WebGL2 GLSL ES 3.00 SDF raymarcher (WCAG 2.2 AA + `<= 3 Hz` flash clamp), and `6`-format `0-ULP` binary exporters (`Parquet`, `HDF5`, `DuckDB`, `NPZ`, `CSV`, `XLSX`).

---

## Honest Verification Boundary & Mega-Atlas Cross-Audit

- **Unsolved Problems Mega-Atlas (`0 / 1,900` Overarching Open Problems Solved):** Audited in [docs/MEGA_ATLAS_AUDIT.md](docs/MEGA_ATLAS_AUDIT.md) against `MegaAtlas_Unsolved_Problems_V2.json.gz` (SHA-256 `eb87b463b2d74dbba19562cc4585467864ad3d9966a62b67649a1e60fa28dd97`). Exact finite witnesses (`QM-011`, `QM-007`, `QC-037`, `AI-036`, `SYS-002`) and bounded testbeds do **not** retire their parent conjectures.
- **FMO Förster Honesty:** Our FMO model explicitly asserts that classical Förster hopping is **not** beaten at intermediate dephasing; zero biological quantum advantage is claimed.
- **No Phenomenal Sentience Claims:** Indicator suites (`Butlin-14`, `CQM-25`) evaluate structural software mechanisms only (`indicatorOnly: true`).

## Limitations

- **Platforms Tested vs. Untested:** Locally verified on Windows 11 x64 (`Node v25.8.2`, `Lean v4.35.0`, `Tectonic 0.17.0`, Chromium); `ubuntu-latest` CI is configured in `.github/workflows/ci.yml`; **macOS and ARM64 are locally untested**.
- **Lean vs. Float64 Boundary:** Lean 4.35.0 proves integer and basis-point invariants of a separate, hand-written model; no proof links that model to the runtime, and no finite-dimensional quantum object is formalized. IEEE-754 float64 transcendental routines are verified differentially against independent `BigInt` oracles ([docs/statement-fidelity.md](docs/statement-fidelity.md)).
- **Sample Sizes & Peer Review:** Paired statistical families use `N = 64` seeds (`L1–L9`) and stress sweeps use `N = 100` seeds. Independent research preprint — not externally peer-reviewed. Full Literal-vs-Metaphor table in [LIMITATIONS.md](LIMITATIONS.md) and corrections in [ERRATA.md](ERRATA.md).

---

## Documentation & Governance Map

| Document | Purpose |
| --- | --- |
| [CLAIMS.md](CLAIMS.md) | Numbered claims ledger (`C01–C12`) with commands, tests & refutation conditions |
| [LIMITATIONS.md](LIMITATIONS.md) | Verification boundaries, untested platforms & Literal-vs-Metaphor table |
| [REPLICATION.md](REPLICATION.md) | Clean-clone replication protocol, tolerances & dated replication log |
| [docs/MEGA_ATLAS_AUDIT.md](docs/MEGA_ATLAS_AUDIT.md) | Honest cross-audit against all 1,900 Mega-Atlas open problems (`0 / 1,900` retired) |
| [docs/statement-fidelity.md](docs/statement-fidelity.md) | Row-by-row Lean 4.35.0 -> White Paper -> Runtime fidelity matrix |
| [HARDENING_LOG.md](HARDENING_LOG.md) | Full 3-cycle × 1,000-pass (`3,000` checks) hardening audit record |
| [docs/architecture.md](docs/architecture.md) · [docs/adr/README.md](docs/adr/README.md) | L0–L10 architecture diagram & Architecture Decision Records (`0001–0003`) |
| [docs/benchmarks.md](docs/benchmarks.md) · [docs/preregistration.md](docs/preregistration.md) | Multi-iteration median/IQR benchmarks & Holm–Bonferroni preregistration |
| [docs/faq.md](docs/faq.md) · [docs/glossary.md](docs/glossary.md) | Skeptical FAQ, project glossary & 10 finding-class definitions |
| [docs/threat-model.md](docs/threat-model.md) · [docs/operations.md](docs/operations.md) | STRIDE threat model, SHA-256 verification & offsite backup mirror policy |
| [docs/reviews/2026-11-25-red-team-audit.md](docs/reviews/2026-11-25-red-team-audit.md) | Adversarial red-team review (`RT-01`..`RT-11`) across all 10 finding classes |
| [AGENTS.md](AGENTS.md) · [llms.txt](llms.txt) · [repo.yaml](repo.yaml) | Canonical coding-agent entry point & Build Standard v1.2.0 manifest |

## Licensing & Citation

- **Dual License:** Source code, WASM, scripts, tests, and Lean 4.35.0 proofs are licensed under **Apache-2.0** ([LICENSE-CODE](LICENSE-CODE)); the white paper, documentation, and figures are licensed under **CC-BY-4.0** ([LICENSE](LICENSE)). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
- **Citation:** See [CITATION.cff](CITATION.cff) and [CITATION.bib](CITATION.bib).

```bibtex
@software{donahue2026alife,
  author  = {Donahue, Alexander Stephen},
  title   = {{ALife Framework v3.0.0: Deterministic Fixed-Arena Artificial-Life Architecture, Pure Lean 4.35.0 Formal Kernel Invariants, and Multi-Stratum Scientific Integrity Verification}},
  version = {3.0.0},
  year    = {2026},
  url     = {https://github.com/0thernes/ALife-Framework}
}
```
