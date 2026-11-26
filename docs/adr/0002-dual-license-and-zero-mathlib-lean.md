# ADR 0002: Dual Apache-2.0 / CC-BY-4.0 Licensing & Zero-Mathlib Pure Lean 4.35.0 Proofs

- **Status:** Accepted
- **Date:** 2026-11-25

## Context

Independent open-science repositories pairing executable simulation code, machine-checked Lean 4 proofs, and an academic white paper require (a) clear patent-safe software licensing compatible with Lean/Mathlib conventions alongside open scholarly attribution for manuscripts/figures, and (b) formal proofs that any skeptic can build and re-verify in under 15 seconds without downloading multi-gigabyte Mathlib oleans that rot across Lean minor versions.

## Decision

1. Adopt **Apache-2.0** (`LICENSE-CODE`) for all code, TypeScript, Rust/WASM, scripts, tests, and Lean 4 proofs, and **CC-BY-4.0** (`LICENSE`) for the AMS-LaTeX white paper, documentation, and figures.
2. Author all `82` formal theorems in **zero-Mathlib Pure Lean 4.35.0** (`lean/`), with `module` headers, strict `lakefile.toml` options (`autoImplicit = false`, `relaxedAutoImplicit = false`, unused/deprecated linters enabled), Palomar `Challenge`/`Solution`/`PalomarSolution` contracts, exhaustive `#print axioms` (`results/lean_axioms.txt`), and independent `leanchecker --fresh` replay.
3. Prove exact integer/basis-point/finite-dimensional algebraic invariants inside Lean and pair them with an independent `BigInt` reference oracle (`scripts/reference-oracle.ts`) and differential/property-based runtime tests for IEEE-754 float64 behavior (`docs/statement-fidelity.md`).

## Alternatives Considered

- *Importing Mathlib4 for real-analysis floating-point intervals:* Rejected due to multi-GB build/cache overhead and cross-version fragility for reviewers replicating in 5 seconds; tracked as a future `v3.2+` enhancement in `ROADMAP.md`.
- *Single MIT license for both code and prose:* Rejected because Apache-2.0 gives an explicit patent grant for code while CC-BY-4.0 is the standard academic attribution license for arXiv/Zenodo manuscripts and figures.

## Consequences

- Full `lake build` + `VerifyAxioms.lean` + `leanchecker --fresh` completes in seconds offline with zero external packages (`"packages": []` in `lean/lake-manifest.json`).
- Exact Lean-vs-runtime abstractions are transparently documented in `docs/statement-fidelity.md`.

## Correction (2026-11-26)

The `82` names in item 2 are 74 distinct theorems plus 8 Palomar aliases, and they concern a separate, hand-written integer model that no proof links to the runtime. No finite-dimensional quantum object is formalized (item 3): the contextuality, `RS[15,11]` and registry/cube entries are arithmetic on hard-coded constants. See `README.md` (What the Lean suite proves and what it does not) and `ERRATA.md`.
