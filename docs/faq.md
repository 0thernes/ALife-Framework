# Frequently Asked & Skeptical Questions (`docs/faq.md`)

Answers to common engineering and skeptical scientific questions, each grounded in runnable evidence (Build Standard v1.2.0 `A44`).

## 1. Did `ALife-Framework` solve any of the 1,900 open problems in `unsolved-problems-mega-atlas`?
**No — strictly `0 / 1,900` overarching open problems are solved or retired.** See [docs/MEGA_ATLAS_AUDIT.md](MEGA_ATLAS_AUDIT.md) for the exact 3-tier breakdown distinguishing finite witnesses computed in TypeScript (`Hoggar 315 > 189`, `CEGA-18`, `KCBS`, `srg(16,6,2,2)` — Tier A; Lean checks only arithmetic on their constants) and bounded computational testbeds (Tier B) from their genuinely open parent conjectures.

## 2. Are these simulated creatures actually conscious or sentient?
**No.** The `Butlin-14`, `Frameworks-10`, and `CQM-25` assays (`src/assays/consciousness-scorecard.ts`) test **engineered architectural and functional indicators only** (`indicatorOnly: true`). Nothing in this codebase detects or creates subjective qualia or moral patienthood. See [LIMITATIONS.md](../LIMITATIONS.md).

## 3. Why not use `Three.js`, `Math.sin`, or `Math.random`?
Host `Math.*` transcendental implementations vary across OSes/CPUs, `Math.random` breaks seed isolation, and external 3D game engines obscure whether visual motion reflects real physics. `ALife-Framework` enforces a clean-room firewall (`scripts/scan.ts`, `GATE-12`, [ADR 0001](adr/0001-deterministic-fixed-arena-kernel.md), [ADR 0003](adr/0003-clean-room-webgl2-sdf-observatory.md)) so every frame, export, and assay is bit-exact and auditable.

## 4. Does the FMO ENAQT flora model prove quantum advantage in photosynthesis?
**No.** `FmoVibronicEnaqtFloraOrgan` (`src/biology/quantum-contextuality-2026.ts`) demonstrates a clean non-monotonic Lindblad dephasing curve $\eta(\gamma)$ with `< 1e-12` trace error, AND includes an explicit honesty test (`tests/frontier-2026-and-100passes.test.ts`) proving the classical Förster hopping surrogate is **not** beaten at intermediate dephasing (`>= 0.95×`).

## 5. How can I verify the Lean 4.35.0 proofs without trusting the author?
Run `cd lean && lake build && lake env lean ALifeProofs/VerifyAxioms.lean && lake env leanchecker --fresh ALifeProofs` (takes ~5–15 seconds, zero Mathlib downloads). Then run `npm run audit:axioms` to confirm the verbatim `#print axioms` block in `README.md` matches live Lean output byte-for-byte.

## 6. How do I know the 825 qualification checks aren't cosmetic wrapper noise?
Run `npm run audit:science` (`scripts/audit-scientific-integrity.ts`). It executes **12 Laureate anti-theater invariants**, including an AST code scan against synthetic wrappers (`Invariant 1`), full-rank `64×820` pivoted QR rank `= 63` (`Invariant 8`), focal primary-organ knockouts and negative-control flips (`Invariant 3–4`), tamper-trapped `SeedRegistry` (`Invariant 5`), and external Python 0-ULP verification across all 6 binary export formats (`Invariant 6`).

## 7. What is this project NOT?
It is **not** a sentient AI system, **not** an unbounded open-ended evolution proof, **not** a physical quantum computer, **not** externally peer-reviewed, and **not** a substitute for wet-lab biology or clinical neurophysiology ([LIMITATIONS.md](../LIMITATIONS.md)).
