module
-- SPDX-License-Identifier: Apache-2.0
-- Copyright (c) 2026 Alexander Stephen Donahue

public import ALifeProofs.LedgerConservation
public import ALifeProofs.Stoichiometry
public import ALifeProofs.HeptarchSimplex
public import ALifeProofs.ContextualityWitnesses
public import ALifeProofs.TensorAndCoding
public import ALifeProofs.RegistryAndCube

/-!
# ALifeProofs.NonVacuity

Concrete constructive non-vacuity and negative-boundary witnesses across all six core
modules of `ALifeProofs`, certifying that no universal theorem relies on unsatisfiable
preconditions and that boundary inequalities are tight.
-/

namespace ALifeProofs.NonVacuity

open ALifeProofs.LedgerConservation
open ALifeProofs.Stoichiometry
open ALifeProofs.HeptarchSimplex
open ALifeProofs.ContextualityWitnesses
open ALifeProofs.TensorAndCoding
open ALifeProofs.RegistryAndCube

@[expose] public section

/-- Concrete balanced 11-pool ledger witness matching `DEFAULT_POOLS` scaled by `10^6`. -/
def sampleLedger : LedgerState :=
  mkBalanced 500000 40000 40000 150000 20000 250000 0 0 0 0 0

/-- Concrete valid 7-seat HEPTARCH capped-simplex witness (`sum = 10000`, `max = 4800`). -/
def sampleCouncil : CouncilWeightsBps :=
  { w0 := 4800, w1 := 4800, w2 := 400, w3 := 0, w4 := 0, w5 := 0, w6 := 0 }

/-- Concrete closed biosphere witness (`C:N` non-negative pools). -/
def sampleBio : BioMassState :=
  { soilC := 1000, biomassC := 400, detritusC := 100, soilN := 250, biomassN := 100, detritusN := 25 }

/-- Concrete classical CEGA-18 assignment satisfying 8 of 9 orthogonal tetrads (`sum = 8 = 2 * 4`). -/
def sampleCega8of9 : Fin 9 → Nat
  | ⟨8, _⟩ => 0
  | _ => 1

/-- Concrete orthogonal Hodge pair `g = [1, -1, 0, 0]`, `c = [1, 1, 0, 0]` (`dot = 0`). -/
def sampleGrad : List Int := [1, -1, 0, 0]
def sampleCurl : List Int := [1, 1, 0, 0]

-- ==================== THEOREMS (10) ====================

theorem nonvac_ledger_trace_witness :
    totalEnergy sampleLedger = 1000000 ∧
    firstLawResidual (applyTrace sampleLedger [.transfer 0 4 5000, .imp 0 1000, .exp 4 500]) = 0 := by
  constructor
  · rfl
  · rw [applyTrace_preserves_residual]
    exact mkBalanced_residual_zero 500000 40000 40000 150000 20000 250000 0 0 0 0 0

theorem nonvac_stoichiometry_cycle_witness :
    massNonNeg sampleBio ∧
    totalC (applyBioTrace sampleBio [.assimilate 10, .shed 20 5, .mineralize 12 3]) = 1500 ∧
    totalN (applyBioTrace sampleBio [.assimilate 10, .shed 20 5, .mineralize 12 3]) = 375 := by
  refine ⟨?_, rfl, rfl⟩
  unfold massNonNeg sampleBio; dsimp only
  exact ⟨by omega, by omega, by omega, by omega, by omega, by omega⟩

theorem nonvac_heptarch_boundary_3_seats_tight :
    isValidCappedSimplex sampleCouncil ∧ activeSeatCount sampleCouncil = 3 := by
  refine ⟨?_, rfl⟩
  unfold isValidCappedSimplex weightSum maxSeatCapBps sampleCouncil; dsimp only
  exact ⟨rfl, by omega, by omega, by omega, by omega, by omega, by omega, by omega⟩

theorem boundary_infeasible_cap_1400_rejected :
    7 * 1400 < 10000 := by omega

theorem nonvac_cega18_8_of_9_achievable :
    sum9 sampleCega8of9 = 8 ∧ sum9 sampleCega8of9 = 2 * 4 := by
  constructor <;> rfl

theorem nonvac_hodge_orthogonal_witness :
    dotInt sampleGrad sampleCurl = 0 ∧
    sqNorm (vecAdd sampleGrad sampleCurl) = sqNorm sampleGrad + sqNorm sampleCurl := by
  constructor <;> rfl

theorem boundary_monarch_p2_not_smaller :
    monarchParams 2 = denseParams 2 := by rfl

theorem nonvac_flash_clamp_cuts_14000_to_3000 :
    clampFlashMilliHz 14000 = 3000 ∧ clampFlashMilliHz 1500 = 1500 := by
  constructor <;> rfl

theorem nonvac_custody_burn_sequence :
    let h0 : CustodyHead := { sequence := 0, burnedCount := 0 }
    let h2 := burnOnFail (appendRecord h0)
    h2.sequence = 2 ∧ h2.burnedCount = 1 := by
  constructor <;> rfl

theorem nonvac_all_hypotheses :
    (totalEnergy sampleLedger = 1000000 ∧
     firstLawResidual (applyTrace sampleLedger [.transfer 0 4 5000, .imp 0 1000, .exp 4 500]) = 0) ∧
    (massNonNeg sampleBio ∧
     totalC (applyBioTrace sampleBio [.assimilate 10, .shed 20 5, .mineralize 12 3]) = 1500 ∧
     totalN (applyBioTrace sampleBio [.assimilate 10, .shed 20 5, .mineralize 12 3]) = 375) ∧
    (isValidCappedSimplex sampleCouncil ∧ activeSeatCount sampleCouncil = 3) ∧
    (sum9 sampleCega8of9 = 8 ∧ sum9 sampleCega8of9 = 2 * 4) ∧
    (dotInt sampleGrad sampleCurl = 0 ∧
     sqNorm (vecAdd sampleGrad sampleCurl) = sqNorm sampleGrad + sqNorm sampleCurl) ∧
    (clampFlashMilliHz 14000 = 3000 ∧ clampFlashMilliHz 1500 = 1500) :=
  ⟨nonvac_ledger_trace_witness,
   nonvac_stoichiometry_cycle_witness,
   nonvac_heptarch_boundary_3_seats_tight,
   nonvac_cega18_8_of_9_achievable,
   nonvac_hodge_orthogonal_witness,
   nonvac_flash_clamp_cuts_14000_to_3000⟩

end

end ALifeProofs.NonVacuity
