# ALifeProofs — Pure Lean 4.35.0 Formal Invariant Suite

Zero-Mathlib, zero-`native_decide`, zero-`Classical.choice` proof suite of **74 distinct theorems (82 audited names, including 8 Palomar contract aliases)** about a separate, hand-written integer model of the **ALife Framework v3.0.0** kernel. No proof links this model to the TypeScript/WASM runtime. There is no `sorry` in the built targets; `PalomarChallenge.lean`, which is excluded from `defaultTargets`, holds 8 challenge stubs. See [What the Lean suite proves and what it does not](../README.md#what-the-lean-suite-proves-and-what-it-does-not).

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
| `ALifeProofs/LedgerConservation.lean` | 12 | 11-pool First-Law residual invariance over finite operation traces; pools 9 and 10 are non-donors by definition and the heat pool is monotone under `dissipateHeat` (no entropy statement); transfers do not guard donor balances |
| `ALifeProofs/Stoichiometry.lean` | 10 | Closed 4:1 C/N ecological cycle conservation & non-negativity |
| `ALifeProofs/HeptarchSimplex.lean` | 10 | 7-seat capped-simplex bounds (caps `<= 4800 bps` give no seat at `5000` or more and at least 3 nonzero seats); `min x 3000 <= 3000` for the Lean function `clampFlashMilliHz`, not the renderer |
| `ALifeProofs/ContextualityWitnesses.lean` | 12 | Arithmetic on hard-coded constants (Hoggar `315 > 189`, KCBS `2*2 < 5`, Tsirelson `2*2 < 8 < 4*4`, `15360 - 14976 = 384`) and a CEGA-18 parity lemma under an assumed double-count hypothesis; no ray, operator or graph is defined |
| `ALifeProofs/TensorAndCoding.lean` | 10 | `RS[15,11]` parameter arithmetic (`15 - 11 + 1 = 5`, burst length `32` as a product of constants; no code, encoder or decoder is defined), `BitVec 4` XOR involution, Monarch `2p^3 < p^4` (`p>=3`), integer Pythagorean identity for orthogonal equal-length lists, NESTOR count `23` |
| `ALifeProofs/RegistryAndCube.lean` | 10 | Sums of declared counts (75 substrates, `661+20+274+45 = 1000` cube cells, `12+9+4 = 25` species, 825/820 checks, `3×1,000` hardening; distinctness and partition are checked in TypeScript) and SeedRegistry custody-ratchet monotonicity |
| `ALifeProofs/NonVacuity.lean` | 10 | Concrete constructive & negative-boundary witnesses across all 6 core modules |
| `PalomarSolution.lean` (`Challenge.lean`/`Solution.lean`) | 8 | Aliases of the module theorems for the Palomar comparator contracts (`M1`–`M7` + `prove_all_alife_invariants`) |
| **Total** | **82** (74 distinct + 8 aliases) | **Axioms strictly within `[propext, Quot.sound]` (zero `Classical.choice`, zero `sorryAx`)** |

See [../docs/statement-fidelity.md](../docs/statement-fidelity.md) for the exact row-by-row Lean-to-Paper-to-Code fidelity table and disclosed divergences.
