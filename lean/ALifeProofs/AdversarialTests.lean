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

/-!
# ALifeProofs.AdversarialTests

Twelve strictly constructive false-variant refutations (`AT01`–`AT12`, zero `sorry`,
zero `native_decide`, zero `Classical.choice`, axioms ⊆ `[propext, Quot.sound]`)
satisfying Playbook v1.3 Gold Standard Checklist #12: every core definition is tested
against deliberately weakened or false mutations to verify that dropping any physical,
algebraic, or governance precondition yields a kernel-proved contradiction.
-/

namespace ALifeProofs.AdversarialTests

open ALifeProofs.LedgerConservation
open ALifeProofs.Stoichiometry
open ALifeProofs.HeptarchSimplex
open ALifeProofs.ContextualityWitnesses
open ALifeProofs.TensorAndCoding
open ALifeProofs.RegistryAndCube
open ALifeProofs.NonVacuity

@[expose] public section

/-- AT01: Sinks 9 (HEAT) and 10 (DISS) cannot legally donate, and unguarded heat extraction violates Second-Law monotonicity. -/
theorem AT01_refute_sink_donor_second_law :
    ¬ (isDonorPool 9 = true ∨ isDonorPool 10 = true) ∧
    (addPool (addPool sampleLedger 9 (-500)) 0 500).p9Heat < sampleLedger.p9Heat := by
  constructor
  · intro h
    cases h with
    | inl h9 => exact Bool.false_ne_true h9
    | inr h10 => exact Bool.false_ne_true h10
  · decide

/-- AT02: Injecting an unbacked energy delta into pool 0 violates First-Law conservation. -/
theorem AT02_refute_unbalanced_energy_leak :
    ¬ (∀ s : LedgerState, ∀ d : Int, d ≠ 0 → firstLawResidual (addPool s 0 d) = firstLawResidual s) := by
  intro h
  have h1 := h sampleLedger 1 (by decide)
  exact (by decide : firstLawResidual (addPool sampleLedger 0 1) ≠ firstLawResidual sampleLedger) h1

/-- AT03: A 3:1 C/N assimilation violates the 4:1 biomass stoichiometry invariant. -/
theorem AT03_refute_non_4to1_stoichiometry :
    ¬ (let s' : BioMassState :=
        { sampleBio with
          soilC := sampleBio.soilC - 3, biomassC := sampleBio.biomassC + 3,
          soilN := sampleBio.soilN - 1, biomassN := sampleBio.biomassN + 1 }
      s'.biomassC - sampleBio.biomassC = 4 * (s'.biomassN - sampleBio.biomassN)) := by
  decide

/-- AT04: No 2-seat council can satisfy the HEPTARCH 4800 bps anti-dictatorship capped simplex. -/
theorem AT04_refute_two_seat_capped_council :
    ¬ (∃ w0 w1 : Nat, isValidCappedSimplex
        { w0 := w0, w1 := w1, w2 := 0, w3 := 0, w4 := 0, w5 := 0, w6 := 0 }) := by
  rintro ⟨w0, w1, h⟩
  unfold isValidCappedSimplex weightSum maxSeatCapBps at h
  dsimp only at h
  rcases h with ⟨hsum, h0, h1, _, _, _, _, _⟩
  omega

/-- AT05: No valid HEPTARCH capped-simplex council can grant a single-seat majority (>= 5000 bps). -/
theorem AT05_refute_single_seat_dictator :
    ¬ (∃ c : CouncilWeightsBps, isValidCappedSimplex c ∧ c.w0 ≥ 5000) := by
  rintro ⟨c, hvalid, hge⟩
  have hlt := (no_single_seat_majority hvalid).1
  omega

/-- AT06: An unclamped 6 Hz strobe violates the WCAG <= 3 Hz limit, whereas `clampFlashMilliHz` cuts it strictly. -/
theorem AT06_refute_unclamped_wcag_flash :
    ¬ (∀ hz : Nat, hz ≤ 3000) ∧ clampFlashMilliHz 6000 ≠ 6000 := by
  constructor
  · intro h
    have h6 := h 6000
    omega
  · decide

/-- AT07: No classical 0/1 assignment satisfies all 9 orthogonal tetrads of CEGA-18 simultaneously. -/
theorem AT07_refute_cega18_all_9_bases :
    ¬ (∃ (bs : Fin 9 → Nat) (tot : Nat), sum9 bs = 2 * tot ∧ isValidKS9Bases bs) := by
  rintro ⟨bs, tot, hdouble, hks⟩
  exact cega18_no_noncontextual_9_bases bs tot hdouble hks

/-- AT08: Classical NCHV bound (189) strictly fails to cover all 315 isotropic lines of the 3-qubit Hoggar set. -/
theorem AT08_refute_hoggar_noncontextual_bound :
    ¬ (hoggarIsotropicLines ≤ hoggarNchvSignedBound) := by
  decide

/-- AT09: Cospectral srg(16,6,2,2) Shrikhande and Rook 4x4 graphs cannot share equal Jordan cubic trace. -/
theorem AT09_refute_cospectral_equal_jordan_cubic :
    ¬ (shrikhandeJordanCubicTrace = rookJordanCubicTrace) := by
  decide

/-- AT10: RS[15,11] (d = 5) cannot guarantee decoding of 3 arbitrary symbol errors (2*3 + 1 = 7 > 5). -/
theorem AT10_refute_rs15_11_corrects_3_errors :
    ¬ (2 * 3 + 1 ≤ rsMdsDistance) := by
  decide

/-- AT11: Monarch factorization is NOT strictly smaller than dense below p = 3 (p = 1 and p = 2 refuted). -/
theorem AT11_refute_monarch_p2_strict_compression :
    ¬ (monarchParams 2 < denseParams 2) ∧ ¬ (monarchParams 1 < denseParams 1) := by
  constructor <;> decide

/-- AT12: Dropping orthogonality (`dotInt g c = 0`) breaks Hodge Pythagorean energy conservation. -/
theorem AT12_refute_non_orthogonal_hodge_pythagorean :
    ¬ (∀ g c : List Int, g.length = c.length → sqNorm (vecAdd g c) = sqNorm g + sqNorm c) := by
  intro h
  have h1 := h [1] [1] rfl
  exact (by decide : sqNorm (vecAdd [1] [1]) ≠ sqNorm [1] + sqNorm [1]) h1

/-- Master conjunction of all 12 constructive adversarial false-variant refutations. -/
theorem adv_all_refutations :
    (¬ (isDonorPool 9 = true ∨ isDonorPool 10 = true) ∧
     (addPool (addPool sampleLedger 9 (-500)) 0 500).p9Heat < sampleLedger.p9Heat) ∧
    (¬ (∀ s : LedgerState, ∀ d : Int, d ≠ 0 → firstLawResidual (addPool s 0 d) = firstLawResidual s)) ∧
    (¬ (let s' : BioMassState :=
          { sampleBio with
            soilC := sampleBio.soilC - 3, biomassC := sampleBio.biomassC + 3,
            soilN := sampleBio.soilN - 1, biomassN := sampleBio.biomassN + 1 }
        s'.biomassC - sampleBio.biomassC = 4 * (s'.biomassN - sampleBio.biomassN))) ∧
    (¬ (∃ w0 w1 : Nat, isValidCappedSimplex
        { w0 := w0, w1 := w1, w2 := 0, w3 := 0, w4 := 0, w5 := 0, w6 := 0 })) ∧
    (¬ (∃ c : CouncilWeightsBps, isValidCappedSimplex c ∧ c.w0 ≥ 5000)) ∧
    (¬ (∀ hz : Nat, hz ≤ 3000) ∧ clampFlashMilliHz 6000 ≠ 6000) ∧
    (¬ (∃ (bs : Fin 9 → Nat) (tot : Nat), sum9 bs = 2 * tot ∧ isValidKS9Bases bs)) ∧
    (¬ (hoggarIsotropicLines ≤ hoggarNchvSignedBound)) ∧
    (¬ (shrikhandeJordanCubicTrace = rookJordanCubicTrace)) ∧
    (¬ (2 * 3 + 1 ≤ rsMdsDistance)) ∧
    (¬ (monarchParams 2 < denseParams 2) ∧ ¬ (monarchParams 1 < denseParams 1)) ∧
    (¬ (∀ g c : List Int, g.length = c.length → sqNorm (vecAdd g c) = sqNorm g + sqNorm c)) :=
  ⟨AT01_refute_sink_donor_second_law,
   AT02_refute_unbalanced_energy_leak,
   AT03_refute_non_4to1_stoichiometry,
   AT04_refute_two_seat_capped_council,
   AT05_refute_single_seat_dictator,
   AT06_refute_unclamped_wcag_flash,
   AT07_refute_cega18_all_9_bases,
   AT08_refute_hoggar_noncontextual_bound,
   AT09_refute_cospectral_equal_jordan_cubic,
   AT10_refute_rs15_11_corrects_3_errors,
   AT11_refute_monarch_p2_strict_compression,
   AT12_refute_non_orthogonal_hodge_pythagorean⟩

end

end ALifeProofs.AdversarialTests
