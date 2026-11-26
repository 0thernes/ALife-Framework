module
-- SPDX-License-Identifier: Apache-2.0
-- Copyright (c) 2026 Alexander Stephen Donahue
/-!
# ALifeProofs.Stoichiometry

Pure Lean 4.35.0 formal invariants for the closed 4:1 Carbon/Nitrogen ecological mass
cycle in `OmniBiomeDomeWorld` (`src/ecology/lineage-25-omni-dome.ts`):
  - Exact Carbon (`C`) conservation across biomass assimilation, senescence, and detritus mineralization.
  - Exact Nitrogen (`N`) conservation across all ecological transitions.
  - Exact `4:1` Redfield-like biomass synthesis stoichiometry (`ΔC_biomass = 4 * ΔN_biomass`).
  - Arbitrary finite trace conservation (`List BioOp`) and non-negativity preservation.
-/

namespace ALifeProofs.Stoichiometry

@[expose] public section

/-- Closed biosphere mass pools (integer micrograms of Carbon and Nitrogen). -/
structure BioMassState where
  soilC : Int
  biomassC : Int
  detritusC : Int
  soilN : Int
  biomassN : Int
  detritusN : Int
  deriving Repr, DecidableEq

/-- Total closed Carbon mass across soil, living biomass, and detritus. -/
def totalC (s : BioMassState) : Int := s.soilC + s.biomassC + s.detritusC

/-- Total closed Nitrogen mass across soil, living biomass, and detritus. -/
def totalN (s : BioMassState) : Int := s.soilN + s.biomassN + s.detritusN

/-- All 6 ecological mass pools are non-negative. -/
def massNonNeg (s : BioMassState) : Prop :=
  0 ≤ s.soilC ∧ 0 ≤ s.biomassC ∧ 0 ≤ s.detritusC ∧
  0 ≤ s.soilN ∧ 0 ≤ s.biomassN ∧ 0 ≤ s.detritusN

/-- 4:1 C/N biomass assimilation of `k` nitrogen units (`4*k` carbon + `k` nitrogen). -/
def assimilate4to1 (s : BioMassState) (k : Int) : BioMassState :=
  if 0 ≤ k ∧ 4 * k ≤ s.soilC ∧ k ≤ s.soilN then
    { s with
      soilC := s.soilC - 4 * k
      biomassC := s.biomassC + 4 * k
      soilN := s.soilN - k
      biomassN := s.biomassN + k }
  else s

/-- Biomass mortality / excretion transferring `(dc, dn)` into detritus. -/
def shedToDetritus (s : BioMassState) (dc dn : Int) : BioMassState :=
  if 0 ≤ dc ∧ dc ≤ s.biomassC ∧ 0 ≤ dn ∧ dn ≤ s.biomassN then
    { s with
      biomassC := s.biomassC - dc
      detritusC := s.detritusC + dc
      biomassN := s.biomassN - dn
      detritusN := s.detritusN + dn }
  else s

/-- Saprotrophic mineralization returning `(dc, dn)` from detritus to bioavailable soil. -/
def mineralizeDetritus (s : BioMassState) (dc dn : Int) : BioMassState :=
  if 0 ≤ dc ∧ dc ≤ s.detritusC ∧ 0 ≤ dn ∧ dn ≤ s.detritusN then
    { s with
      detritusC := s.detritusC - dc
      soilC := s.soilC + dc
      detritusN := s.detritusN - dn
      soilN := s.soilN + dn }
  else s

inductive BioOp where
  | assimilate (k : Int)
  | shed (dc dn : Int)
  | mineralize (dc dn : Int)
  deriving Repr, DecidableEq

def applyBioOp (s : BioMassState) (op : BioOp) : BioMassState :=
  match op with
  | .assimilate k => assimilate4to1 s k
  | .shed dc dn => shedToDetritus s dc dn
  | .mineralize dc dn => mineralizeDetritus s dc dn

def applyBioTrace (s : BioMassState) (ops : List BioOp) : BioMassState :=
  ops.foldl applyBioOp s

-- ==================== THEOREMS (10) ====================

theorem assimilate4to1_conserves_C (s : BioMassState) (k : Int) :
    totalC (assimilate4to1 s k) = totalC s := by
  unfold assimilate4to1 totalC
  split <;> (try dsimp only) <;> omega

theorem assimilate4to1_conserves_N (s : BioMassState) (k : Int) :
    totalN (assimilate4to1 s k) = totalN s := by
  unfold assimilate4to1 totalN
  split <;> (try dsimp only) <;> omega

theorem assimilate4to1_exact_ratio (s : BioMassState) (k : Int) :
    (assimilate4to1 s k).biomassC - s.biomassC =
      4 * ((assimilate4to1 s k).biomassN - s.biomassN) := by
  unfold assimilate4to1
  split <;> (try dsimp only) <;> omega

theorem shedToDetritus_conserves_CN (s : BioMassState) (dc dn : Int) :
    totalC (shedToDetritus s dc dn) = totalC s ∧
    totalN (shedToDetritus s dc dn) = totalN s := by
  unfold shedToDetritus totalC totalN
  split <;> (try dsimp only) <;> constructor <;> omega

theorem mineralizeDetritus_conserves_CN (s : BioMassState) (dc dn : Int) :
    totalC (mineralizeDetritus s dc dn) = totalC s ∧
    totalN (mineralizeDetritus s dc dn) = totalN s := by
  unfold mineralizeDetritus totalC totalN
  split <;> (try dsimp only) <;> constructor <;> omega

theorem applyBioOp_conserves_CN (s : BioMassState) (op : BioOp) :
    totalC (applyBioOp s op) = totalC s ∧ totalN (applyBioOp s op) = totalN s := by
  cases op with
  | assimilate k => exact ⟨assimilate4to1_conserves_C s k, assimilate4to1_conserves_N s k⟩
  | shed dc dn => exact shedToDetritus_conserves_CN s dc dn
  | mineralize dc dn => exact mineralizeDetritus_conserves_CN s dc dn

theorem applyBioTrace_conserves_CN (ops : List BioOp) (s : BioMassState) :
    totalC (applyBioTrace s ops) = totalC s ∧ totalN (applyBioTrace s ops) = totalN s := by
  induction ops generalizing s with
  | nil => exact ⟨rfl, rfl⟩
  | cons op rest ih =>
    unfold applyBioTrace
    simp only [List.foldl_cons]
    have hr := ih (applyBioOp s op)
    unfold applyBioTrace at hr
    have hop := applyBioOp_conserves_CN s op
    exact ⟨hr.1.trans hop.1, hr.2.trans hop.2⟩

theorem assimilate4to1_preserves_nonneg {s : BioMassState} {k : Int} (h : massNonNeg s) :
    massNonNeg (assimilate4to1 s k) := by
  unfold assimilate4to1 massNonNeg at *
  split
  · rename_i hc
    dsimp only
    exact ⟨by omega, by omega, by omega, by omega, by omega, by omega⟩
  · exact h

theorem shedToDetritus_preserves_nonneg {s : BioMassState} {dc dn : Int} (h : massNonNeg s) :
    massNonNeg (shedToDetritus s dc dn) := by
  unfold shedToDetritus massNonNeg at *
  split
  · rename_i hc
    dsimp only
    exact ⟨by omega, by omega, by omega, by omega, by omega, by omega⟩
  · exact h

theorem mineralizeDetritus_preserves_nonneg {s : BioMassState} {dc dn : Int} (h : massNonNeg s) :
    massNonNeg (mineralizeDetritus s dc dn) := by
  unfold mineralizeDetritus massNonNeg at *
  split
  · rename_i hc
    dsimp only
    exact ⟨by omega, by omega, by omega, by omega, by omega, by omega⟩
  · exact h

end

end ALifeProofs.Stoichiometry
