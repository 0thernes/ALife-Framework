module
-- SPDX-License-Identifier: Apache-2.0
-- Copyright (c) 2026 Alexander Stephen Donahue

public import ALifeProofs.LedgerConservation
public import ALifeProofs.Stoichiometry
public import ALifeProofs.HeptarchSimplex
public import ALifeProofs.ContextualityWitnesses
public import ALifeProofs.TensorAndCoding
public import ALifeProofs.RegistryAndCube
public import ALifeProofs.NonVacuity
public import ALifeProofs.AdversarialTests
public import PalomarSolution

/-!
# ALifeProofs.VerifyAxioms

Exhaustive `#print axioms` audit across all 96 formal theorems in `ALifeProofs`
(64 core invariants, 10 NonVacuity witnesses, 13 AdversarialTests false-variant
refutations, and 9 PalomarSolution contract theorems).
Every theorem must depend strictly on constructive kernel axioms within
`[propext, Quot.sound]` (or empty) — zero `sorryAx`, zero `Lean.ofReduceBool`,
zero `Classical.choice`, zero custom axioms.
-/

-- 1. LedgerConservation (12 theorems)
#print axioms ALifeProofs.LedgerConservation.ledger_pool_count_eq_11
#print axioms ALifeProofs.LedgerConservation.second_law_sinks_cannot_donate
#print axioms ALifeProofs.LedgerConservation.mkBalanced_residual_zero
#print axioms ALifeProofs.LedgerConservation.addPool_totalEnergy
#print axioms ALifeProofs.LedgerConservation.addPool_preserves_externals
#print axioms ALifeProofs.LedgerConservation.closedTransfer_conserves_total
#print axioms ALifeProofs.LedgerConservation.closedTransfer_preserves_residual
#print axioms ALifeProofs.LedgerConservation.externalImport_preserves_residual
#print axioms ALifeProofs.LedgerConservation.externalExport_preserves_residual
#print axioms ALifeProofs.LedgerConservation.applyOp_preserves_residual
#print axioms ALifeProofs.LedgerConservation.applyTrace_preserves_residual
#print axioms ALifeProofs.LedgerConservation.dissipateHeat_monotone

-- 2. Stoichiometry (10 theorems)
#print axioms ALifeProofs.Stoichiometry.assimilate4to1_conserves_C
#print axioms ALifeProofs.Stoichiometry.assimilate4to1_conserves_N
#print axioms ALifeProofs.Stoichiometry.assimilate4to1_exact_ratio
#print axioms ALifeProofs.Stoichiometry.shedToDetritus_conserves_CN
#print axioms ALifeProofs.Stoichiometry.mineralizeDetritus_conserves_CN
#print axioms ALifeProofs.Stoichiometry.applyBioOp_conserves_CN
#print axioms ALifeProofs.Stoichiometry.applyBioTrace_conserves_CN
#print axioms ALifeProofs.Stoichiometry.assimilate4to1_preserves_nonneg
#print axioms ALifeProofs.Stoichiometry.shedToDetritus_preserves_nonneg
#print axioms ALifeProofs.Stoichiometry.mineralizeDetritus_preserves_nonneg

-- 3. HeptarchSimplex (10 theorems)
#print axioms ALifeProofs.HeptarchSimplex.heptarch_seat_count_eq_7
#print axioms ALifeProofs.HeptarchSimplex.cold_strike_phases_eq_6
#print axioms ALifeProofs.HeptarchSimplex.simplex_cap_feasible
#print axioms ALifeProofs.HeptarchSimplex.no_single_seat_majority
#print axioms ALifeProofs.HeptarchSimplex.any_two_seats_below_total
#print axioms ALifeProofs.HeptarchSimplex.capped_simplex_at_least_three_active
#print axioms ALifeProofs.HeptarchSimplex.remaining_five_seats_hold_at_least_400bps
#print axioms ALifeProofs.HeptarchSimplex.cold_strike_next_in_range
#print axioms ALifeProofs.HeptarchSimplex.clampFlashMilliHz_le_3000
#print axioms ALifeProofs.HeptarchSimplex.clampFlashMilliHz_idempotent

-- 4. ContextualityWitnesses (12 theorems)
#print axioms ALifeProofs.ContextualityWitnesses.hoggar_pauli_count_eq_63
#print axioms ALifeProofs.ContextualityWitnesses.hoggar_isotropic_lines_eq_315
#print axioms ALifeProofs.ContextualityWitnesses.hoggar_satisfied_eq_252
#print axioms ALifeProofs.ContextualityWitnesses.hoggar_nchv_bound_eq_189
#print axioms ALifeProofs.ContextualityWitnesses.hoggar_strict_contextuality_gap_126
#print axioms ALifeProofs.ContextualityWitnesses.cega18_no_noncontextual_9_bases
#print axioms ALifeProofs.ContextualityWitnesses.cega18_classical_max_le_8
#print axioms ALifeProofs.ContextualityWitnesses.kcbs_squared_strict_separation
#print axioms ALifeProofs.ContextualityWitnesses.tsirelson_squared_strict_hierarchy
#print axioms ALifeProofs.ContextualityWitnesses.hoggar_d4_sic_parameters
#print axioms ALifeProofs.ContextualityWitnesses.cospectral_srg16_jordan_gap_384
#print axioms ALifeProofs.ContextualityWitnesses.srg16_6_2_2_feasibility

-- 5. TensorAndCoding (10 theorems)
#print axioms ALifeProofs.TensorAndCoding.rs_mds_distance_eq_5
#print axioms ALifeProofs.TensorAndCoding.rs_error_radius_eq_2
#print axioms ALifeProofs.TensorAndCoding.rs_interleaved_burst_eq_32_bits
#print axioms ALifeProofs.TensorAndCoding.gf16_xor_self_zero
#print axioms ALifeProofs.TensorAndCoding.gf16_xor_involution
#print axioms ALifeProofs.TensorAndCoding.monarch_p4_exact_2x_compression
#print axioms ALifeProofs.TensorAndCoding.monarch_strictly_smaller_for_p_ge_3
#print axioms ALifeProofs.TensorAndCoding.sqNorm_vecAdd_eq
#print axioms ALifeProofs.TensorAndCoding.hodge_pythagorean_conservation
#print axioms ALifeProofs.TensorAndCoding.nestor_ladder_count_eq_23

-- 6. RegistryAndCube (10 theorems)
#print axioms ALifeProofs.RegistryAndCube.total_substrates_eq_75
#print axioms ALifeProofs.RegistryAndCube.hybrid_cube_partition_eq_1000
#print axioms ALifeProofs.RegistryAndCube.lineage_species_partition_eq_25
#print axioms ALifeProofs.RegistryAndCube.nine_suite_families_sum_825
#print axioms ALifeProofs.RegistryAndCube.unique_non_aliased_checks_eq_820
#print axioms ALifeProofs.RegistryAndCube.appendRecord_strictly_increases_seq
#print axioms ALifeProofs.RegistryAndCube.burnOnFail_monotone_both
#print axioms ALifeProofs.RegistryAndCube.custody_burned_never_decreases_append
#print axioms ALifeProofs.RegistryAndCube.hardening_per_cycle_eq_1000
#print axioms ALifeProofs.RegistryAndCube.hardening_three_cycles_eq_3000

-- 7. NonVacuity (10 theorems)
#print axioms ALifeProofs.NonVacuity.nonvac_ledger_trace_witness
#print axioms ALifeProofs.NonVacuity.nonvac_stoichiometry_cycle_witness
#print axioms ALifeProofs.NonVacuity.nonvac_heptarch_boundary_3_seats_tight
#print axioms ALifeProofs.NonVacuity.boundary_infeasible_cap_1400_rejected
#print axioms ALifeProofs.NonVacuity.nonvac_cega18_8_of_9_achievable
#print axioms ALifeProofs.NonVacuity.nonvac_hodge_orthogonal_witness
#print axioms ALifeProofs.NonVacuity.boundary_monarch_p2_not_smaller
#print axioms ALifeProofs.NonVacuity.nonvac_flash_clamp_cuts_14000_to_3000
#print axioms ALifeProofs.NonVacuity.nonvac_custody_burn_sequence
#print axioms ALifeProofs.NonVacuity.nonvac_all_hypotheses

-- 8. AdversarialTests (13 constructive false-variant refutations)
#print axioms ALifeProofs.AdversarialTests.AT01_refute_sink_donor_second_law
#print axioms ALifeProofs.AdversarialTests.AT02_refute_unbalanced_energy_leak
#print axioms ALifeProofs.AdversarialTests.AT03_refute_non_4to1_stoichiometry
#print axioms ALifeProofs.AdversarialTests.AT04_refute_two_seat_capped_council
#print axioms ALifeProofs.AdversarialTests.AT05_refute_single_seat_dictator
#print axioms ALifeProofs.AdversarialTests.AT06_refute_unclamped_wcag_flash
#print axioms ALifeProofs.AdversarialTests.AT07_refute_cega18_all_9_bases
#print axioms ALifeProofs.AdversarialTests.AT08_refute_hoggar_noncontextual_bound
#print axioms ALifeProofs.AdversarialTests.AT09_refute_cospectral_equal_jordan_cubic
#print axioms ALifeProofs.AdversarialTests.AT10_refute_rs15_11_corrects_3_errors
#print axioms ALifeProofs.AdversarialTests.AT11_refute_monarch_p2_strict_compression
#print axioms ALifeProofs.AdversarialTests.AT12_refute_non_orthogonal_hodge_pythagorean
#print axioms ALifeProofs.AdversarialTests.adv_all_refutations

-- 9. PalomarSolution Headline Contracts (9 theorems)
#print axioms ALifeProofs.Palomar.m1_ledger_conservation
#print axioms ALifeProofs.Palomar.m2_stoichiometry_closure
#print axioms ALifeProofs.Palomar.m3_heptarch_and_safety
#print axioms ALifeProofs.Palomar.m4_contextuality_witnesses
#print axioms ALifeProofs.Palomar.m5_tensor_and_coding
#print axioms ALifeProofs.Palomar.m6_registry_and_cube
#print axioms ALifeProofs.Palomar.m7_nonvacuity_certificate
#print axioms ALifeProofs.Palomar.m8_adversarial_refutations
#print axioms ALifeProofs.Palomar.prove_all_alife_invariants
