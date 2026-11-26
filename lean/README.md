# ALifeProofs — Pure Lean 4.35.0 Formal Invariant Suite

Zero-Mathlib, zero-`sorry`, zero-`native_decide`, zero-`Classical.choice` formal proof suite verifying **82 audited theorems** across the mathematical kernel invariants of **ALife Framework v3.0.0**.

## 5-Second Verification

```bash
cd lean
lake build
lake env lean ALifeProofs/VerifyAxioms.lean
lake env leanchecker --fresh ALifeProofs
```

## Module Map

| Module | Theorems | Scope |
| --- | ---: | --- |
| `ALifeProofs/LedgerConservation.lean` | 12 | 11-pool First-Law trace conservation, Second-Law sink monotonicity & donor block |
| `ALifeProofs/Stoichiometry.lean` | 10 | Closed 4:1 C/N ecological cycle conservation & non-negativity |
| `ALifeProofs/HeptarchSimplex.lean` | 10 | 7-seat capped-simplex anti-dictatorship (`<= 4800 bps`), 3-seat lower bound, WCAG `<= 3 Hz` flash clamp |
| `ALifeProofs/ContextualityWitnesses.lean` | 12 | Hoggar `315 > 189` gap, exact CEGA-18 parity impossibility (`<= 8` classical), KCBS, Tsirelson hierarchy, `srg(16,6,2,2)` Jordan cubic gap `384` |
| `ALifeProofs/TensorAndCoding.lean` | 10 | `RS[15,11]` MDS `d=5`, 32-bit interleaved burst, `GF(2^4)` XOR involution, Monarch `2p^3 < p^4` (`p>=3`), Hodge Pythagorean conservation, NESTOR 23 |
| `ALifeProofs/RegistryAndCube.lean` | 10 | 75 substrates, `10×10×10` cube (`661+20+274+45`), 25 species (`12+9+4`), 825/820 checks, SeedRegistry burn-on-fail ratchet, `3×1,000` hardening |
| `ALifeProofs/NonVacuity.lean` | 10 | Concrete constructive & negative-boundary witnesses across all 6 core modules |
| `PalomarSolution.lean` (`Challenge.lean`/`Solution.lean`) | 8 | Headline Palomar comparator contracts (`M1`–`M7` + `prove_all_alife_invariants`) |
| **Total** | **82** | **Axioms strictly within `[propext, Quot.sound]` (zero `Classical.choice`, zero `sorryAx`)** |

See [../docs/statement-fidelity.md](../docs/statement-fidelity.md) for the exact row-by-row Lean-to-Paper-to-Code fidelity table and disclosed divergences.
