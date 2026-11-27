module
-- SPDX-License-Identifier: Apache-2.0
-- Copyright (c) 2026 Alexander Stephen Donahue

public import ALifeProofs

/-!
# Formal Challenge Specification (`M1`–`M7`) for ALife Framework v3.0.0

Clean exported theorem specification contract for independent kernel verification
(`lean`, `leanchecker --fresh`, and Palomar comparator contract `lean/comparator.json`).
All proofs live in `Solution.lean`, `PalomarSolution.lean`, and `ALifeProofs.*`.
-/

namespace ALifeProofs.Challenge

open ALifeProofs.LedgerConservation
open ALifeProofs.Stoichiometry
open ALifeProofs.HeptarchSimplex
open ALifeProofs.ContextualityWitnesses
open ALifeProofs.TensorAndCoding
open ALifeProofs.RegistryAndCube
open ALifeProofs.NonVacuity

@[expose] public section

def M1_LedgerConservation : Prop :=
  ledgerPoolCount = 11 ∧
  (isDonorPool 9 = false ∧ isDonorPool 10 = false) ∧
  (∀ s f t a, totalEnergy (closedTransfer s f t a) = totalEnergy s) ∧
  (∀ ops s, firstLawResidual (applyTrace s ops) = firstLawResidual s) ∧
  (∀ s f a, s.p9Heat ≤ (dissipateHeat s f a).p9Heat)

def M2_StoichiometryClosure : Prop :=
  (∀ s k, totalC (assimilate4to1 s k) = totalC s ∧ totalN (assimilate4to1 s k) = totalN s) ∧
  (∀ s k, (assimilate4to1 s k).biomassC - s.biomassC =
    4 * ((assimilate4to1 s k).biomassN - s.biomassN)) ∧
  (∀ ops s, totalC (applyBioTrace s ops) = totalC s ∧ totalN (applyBioTrace s ops) = totalN s) ∧
  (∀ s k, massNonNeg s → massNonNeg (assimilate4to1 s k))

def M3_HeptarchAndSafety : Prop :=
  seatCount = 7 ∧
  coldStrikePhases = 6 ∧
  (10000 ≤ seatCount * maxSeatCapBps) ∧
  (∀ c, isValidCappedSimplex c → 3 ≤ activeSeatCount c) ∧
  (∀ c, isValidCappedSimplex c → c.w0 < 5000 ∧ c.w1 < 5000 ∧ c.w2 < 5000 ∧ c.w3 < 5000 ∧
    c.w4 < 5000 ∧ c.w5 < 5000 ∧ c.w6 < 5000) ∧
  (∀ hz, clampFlashMilliHz hz ≤ 3000)

def M4_ContextualityWitnesses : Prop :=
  (hoggarPauliCount = 63 ∧ hoggarIsotropicLines = 315 ∧ hoggarNchvSignedBound = 189) ∧
  (hoggarNchvSignedBound < hoggarIsotropicLines ∧
    hoggarIsotropicLines - hoggarNchvSignedBound = 126) ∧
  (∀ basisSums totalRaySum, sum9 basisSums = 2 * totalRaySum → ¬ isValidKS9Bases basisSums) ∧
  (∀ basisSums totalRaySum, sum9 basisSums = 2 * totalRaySum →
    (∀ b : Fin 9, basisSums b ≤ 1) → sum9 basisSums ≤ 8) ∧
  (2 * 2 < 5 ∧ 2 * 2 < 8 ∧ 8 < 4 * 4) ∧
  (shrikhandeJordanCubicTrace < rookJordanCubicTrace ∧
    rookJordanCubicTrace - shrikhandeJordanCubicTrace = 384)

def M5_TensorAndCoding : Prop :=
  rsMdsDistance = 5 ∧
  rsErrorRadius = 2 ∧
  (rsBurstNibbles = 8 ∧ rsBurstBits = 32) ∧
  (∀ a b : BitVec 4, (a ^^^ b) ^^^ b = a) ∧
  (∀ p, 3 ≤ p → monarchParams p < denseParams p) ∧
  (∀ g c : List Int, g.length = c.length → dotInt g c = 0 →
    sqNorm (vecAdd g c) = sqNorm g + sqNorm c) ∧
  nestorRungCount = 23

def M6_RegistryAndCube : Prop :=
  totalSubstrates = 75 ∧
  (cubeTotal = 1000 ∧ cubeTotal = 10 * 10 * 10) ∧
  (totalLineageSpecies = 25 ∧ terrestrialSpecies = 12 ∧ aquaticsSpecies = 9 ∧ exosphereSpecies = 4) ∧
  (suiteCheckCounts.length = 9 ∧ sumList suiteCheckCounts = 825 ∧
    sumList suiteCheckCounts - mirrorDuplicates = 820) ∧
  (∀ h, h.sequence < (appendRecord h).sequence ∧
    h.sequence < (burnOnFail h).sequence ∧ h.burnedCount < (burnOnFail h).burnedCount) ∧
  (hardeningSections * hardeningChecksPerSection = 1000 ∧
    hardeningCycles * (hardeningSections * hardeningChecksPerSection) = 3000)

def M7_NonVacuityCertificate : Prop :=
  (totalEnergy sampleLedger = 1000000 ∧
   firstLawResidual (applyTrace sampleLedger [.transfer 0 4 5000, .imp 0 1000, .exp 4 500]) = 0) ∧
  (massNonNeg sampleBio ∧
   totalC (applyBioTrace sampleBio [.assimilate 10, .shed 20 5, .mineralize 12 3]) = 1500 ∧
   totalN (applyBioTrace sampleBio [.assimilate 10, .shed 20 5, .mineralize 12 3]) = 375) ∧
  (isValidCappedSimplex sampleCouncil ∧ activeSeatCount sampleCouncil = 3) ∧
  (sum9 sampleCega8of9 = 8 ∧ sum9 sampleCega8of9 = 2 * 4) ∧
  (dotInt sampleGrad sampleCurl = 0 ∧
   sqNorm (vecAdd sampleGrad sampleCurl) = sqNorm sampleGrad + sqNorm sampleCurl) ∧
  (clampFlashMilliHz 14000 = 3000 ∧ clampFlashMilliHz 1500 = 1500)

def M8_AdversarialRefutations : Prop :=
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
  (¬ (∀ g c : List Int, g.length = c.length → sqNorm (vecAdd g c) = sqNorm g + sqNorm c))

def AllALifeInvariants : Prop :=
  M1_LedgerConservation ∧
  M2_StoichiometryClosure ∧
  M3_HeptarchAndSafety ∧
  M4_ContextualityWitnesses ∧
  M5_TensorAndCoding ∧
  M6_RegistryAndCube ∧
  M7_NonVacuityCertificate ∧
  M8_AdversarialRefutations

end

end ALifeProofs.Challenge
