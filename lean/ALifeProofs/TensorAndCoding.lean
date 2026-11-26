module
-- SPDX-License-Identifier: Apache-2.0
-- Copyright (c) 2026 Alexander Stephen Donahue
/-!
# ALifeProofs.TensorAndCoding

Pure Lean 4.35.0 formal invariants for `src/neural/heptarch-council.ts` (`RS[15,11]`
interleaved burst-proof Neuralese over `GF(2^4)`) and `src/wse/frontier-tensor-2026.ts`
(Monarch block-butterfly parameter compression, Combinatorial Hodge Pythagorean energy
conservation, and the NESTOR 23-rung adaptive precision ladder).
-/

namespace ALifeProofs.TensorAndCoding

@[expose] public section

-- ==================== 1. GF(2^4) RS[15,11] MDS & INTERLEAVED BURST ====================

def rsN : Nat := 15
def rsK : Nat := 11
def rsMdsDistance : Nat := rsN - rsK + 1
def rsErrorRadius : Nat := (rsMdsDistance - 1) / 2
def rsInterleaveDepth : Nat := 4
def rsBurstNibbles : Nat := rsInterleaveDepth * rsErrorRadius
def rsBurstBits : Nat := rsBurstNibbles * 4

-- ==================== 2. MONARCH BLOCK-BUTTERFLY COMPRESSION ====================

/-- Monarch parameter count `2 * p^3` for `dim = p * p`. -/
def monarchParams (p : Nat) : Nat := 2 * p * p * p

/-- Dense equivalent matrix parameter count `(p * p)^2 = p^4`. -/
def denseParams (p : Nat) : Nat := (p * p) * (p * p)

-- ==================== 3. COMBINATORIAL HODGE PYTHAGOREAN IDENTITY ====================

/-- Squared L2 norm of an integer list. -/
def sqNorm : List Int → Int
  | [] => 0
  | x :: xs => x * x + sqNorm xs

/-- Inner product of two integer lists of equal length. -/
def dotInt : List Int → List Int → Int
  | [], _ => 0
  | _, [] => 0
  | x :: xs, y :: ys => x * y + dotInt xs ys

/-- Component-wise addition of two integer lists. -/
def vecAdd : List Int → List Int → List Int
  | [], _ => []
  | _, [] => []
  | x :: xs, y :: ys => (x + y) :: vecAdd xs ys

/-- NESTOR precision ladder rung count. -/
def nestorRungCount : Nat := 23

-- ==================== THEOREMS (10) ====================

theorem rs_mds_distance_eq_5 : rsMdsDistance = 5 := by rfl

theorem rs_error_radius_eq_2 : rsErrorRadius = 2 := by rfl

theorem rs_interleaved_burst_eq_32_bits :
    rsBurstNibbles = 8 ∧ rsBurstBits = 32 := by
  constructor <;> rfl

theorem gf16_xor_self_zero (a : BitVec 4) : a ^^^ a = 0 := by
  simp

theorem gf16_xor_involution (a b : BitVec 4) : (a ^^^ b) ^^^ b = a := by
  rw [BitVec.xor_assoc, BitVec.xor_self, BitVec.xor_zero]

theorem monarch_p4_exact_2x_compression :
    monarchParams 4 = 128 ∧ denseParams 4 = 256 ∧ 2 * monarchParams 4 = denseParams 4 := by
  exact ⟨rfl, rfl, rfl⟩

theorem monarch_strictly_smaller_for_p_ge_3 (p : Nat) (hp : 3 ≤ p) :
    monarchParams p < denseParams p := by
  unfold monarchParams denseParams
  have h1 : 2 * p * p * p < p * p * p * p := by
    have hp2 : 0 < p * p * p := Nat.mul_pos (Nat.mul_pos (by omega) (by omega)) (by omega)
    have hstep : 2 * (p * p * p) < p * (p * p * p) :=
      Nat.mul_lt_mul_of_pos_right (by omega) hp2
    have hl : 2 * p * p * p = 2 * (p * p * p) := by
      rw [Nat.mul_assoc 2 p p, Nat.mul_assoc 2 (p * p) p, Nat.mul_assoc p p p]
    have hr : p * p * p * p = p * (p * p * p) := by
      rw [Nat.mul_assoc p p p, Nat.mul_assoc p (p * p) p, Nat.mul_assoc p p p]
    rw [hl, hr]
    exact hstep
  have hdense : (p * p) * (p * p) = p * p * p * p := by
    rw [← Nat.mul_assoc (p * p) p p]
  rw [hdense]
  exact h1

private theorem int_six_rearrange (a d b s1 s2 dp : Int) :
    a + d + b + (s1 + s2 + dp) = (a + s1) + (d + s2) + (b + dp) := by
  have ht : a + d + b + s1 = a + s1 + (d + b) := by
    rw [Int.add_assoc a d b, Int.add_assoc a (d + b) s1,
        Int.add_comm (d + b) s1, ← Int.add_assoc a s1 (d + b)]
  calc
    a + d + b + (s1 + s2 + dp)
        = (a + d + b + (s1 + s2)) + dp := (Int.add_assoc (a + d + b) (s1 + s2) dp).symm
    _   = (a + d + b + s1 + s2) + dp := by rw [← Int.add_assoc (a + d + b) s1 s2]
    _   = (a + s1 + (d + b) + s2) + dp := by rw [ht]
    _   = (a + s1 + d + b + s2) + dp := by rw [← Int.add_assoc (a + s1) d b]
    _   = (a + s1 + d + (b + s2)) + dp := by rw [Int.add_assoc (a + s1 + d) b s2]
    _   = (a + s1 + d + (s2 + b)) + dp := by rw [Int.add_comm b s2]
    _   = (a + s1 + d + s2 + b) + dp := by rw [← Int.add_assoc (a + s1 + d) s2 b]
    _   = (a + s1 + d + s2) + (b + dp) := Int.add_assoc (a + s1 + d + s2) b dp
    _   = (a + s1) + (d + s2) + (b + dp) := by rw [Int.add_assoc (a + s1) d s2]

theorem sqNorm_vecAdd_eq {g c : List Int} (hlen : g.length = c.length) :
    sqNorm (vecAdd g c) = sqNorm g + sqNorm c + 2 * dotInt g c := by
  induction g generalizing c with
  | nil =>
    cases c with
    | nil => rfl
    | cons _ _ => cases hlen
  | cons x xs ih =>
    cases c with
    | nil => cases hlen
    | cons y ys =>
      have hlen' : xs.length = ys.length := Nat.succ.inj hlen
      unfold vecAdd sqNorm dotInt
      have hsub := ih hlen'
      rw [hsub]
      have hxy : (x + y) * (x + y) = x * x + y * y + 2 * (x * y) := by
        rw [Int.add_mul, Int.mul_add, Int.mul_add, Int.mul_comm y x]
        have h2 : 2 * (x * y) = x * y + x * y := by
          rw [show (2 : Int) = 1 + 1 from rfl, Int.add_mul, Int.one_mul]
        rw [h2]
        calc
          x * x + x * y + (x * y + y * y)
              = x * x + (x * y + (x * y + y * y)) := Int.add_assoc _ _ _
          _   = x * x + (x * y + (y * y + x * y)) := by rw [Int.add_comm (x * y) (y * y)]
          _   = x * x + (y * y + (x * y + x * y)) := by
                  rw [← Int.add_assoc (x * y) (y * y) (x * y),
                      Int.add_comm (x * y) (y * y),
                      Int.add_assoc (y * y) (x * y) (x * y)]
          _   = x * x + y * y + (x * y + x * y) := (Int.add_assoc _ _ _).symm
      rw [hxy, Int.mul_add]
      exact int_six_rearrange (x * x) (y * y) (2 * (x * y)) (sqNorm xs) (sqNorm ys) (2 * dotInt xs ys)

theorem hodge_pythagorean_conservation {g c : List Int}
    (hlen : g.length = c.length) (horth : dotInt g c = 0) :
    sqNorm (vecAdd g c) = sqNorm g + sqNorm c := by
  rw [sqNorm_vecAdd_eq hlen, horth, Int.mul_zero, Int.add_zero]

theorem nestor_ladder_count_eq_23 : nestorRungCount = 23 := by rfl

end

end ALifeProofs.TensorAndCoding
