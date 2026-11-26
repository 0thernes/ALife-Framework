# Errata & Corrections Log

All discovered factual inaccuracies, stale documentation claims, or numerical/formal discrepancies are recorded openly here (Build Standard v1.2.0 `B41` & Playbook v1.3).

| Date | ID | Finding Class | Location | Issue Discovered | Correction Applied |
| --- | --- | --- | --- | --- | --- |
| 2026-11-25 | E001 | `error` | `README.md` (pre-v3.0.0) | Listed Vite dev port as `55173` while `package.json` serves `56173`. | Corrected `README.md` to `56173`; added automated check `H0119` in `scripts/hardening-3x1000.ts`. |
| 2026-11-25 | E002 | `error` | `README.md` (pre-v3.0.0) | Listed Playwright E2E count as `8/8` and AST-scanned files as `40` after Tranches 20–24 expanded them to `10/10` and `45`. | Updated `README.md` to exact counts (`10/10` and `45`); enforced by `H0120`–`H0121`. |
| 2026-11-25 | E003 | `error` | `README.md` (pre-v3.0.0) | Cited `lnDet` and `powDet` instead of the real `src/core/math.ts` exports `logDet` and `pow2Det`. | Fixed `README.md` and `UPGRADING.md`; enforced by `H0122`. |
| 2026-11-25 | E004 | `bug` | `scripts/hardening-3x1000.ts` (Cycle 1) | Checked unbracketed keys (`OK`/`OVER`/`ADAPT`/`EXCL`) on `summarizeHybridCube()` instead of actual bracketed keys (`[OK]`/`[OVER]`/`[ADAPT]`/`[EXCL]`), and scanned gitignored `artifacts/` for the 5 MB tracked-file budget. | Corrected Cycle 2+ audit to check actual bracketed badge keys and git-tracked file sizes cleanly; verified `661+20+274+45 = 1,000`. |
| 2026-11-25 | E005 | `conflict` | Repository Attribution | Early draft identity rules referenced an unformed LLC; Playbook v1.3 Finding #1 requires accurate individual legal attribution. | Standardized all public authorship, licensing, Lean metadata, and AMS-LaTeX paper headers to `Alexander Stephen Donahue (Independent Researcher, Spokane, WA, USA)`. |

## 2026-11-26 statement audit

An independent statement audit of the pinned commit `48a2a0aa2baeea1e430c2134a7b963a7cf67727b` rebuilt the Lean suite and reproduced all 82 `#print axioms` lines. It found that several documents described the Lean suite more broadly than its statements. Audit log: <https://github.com/0thernes/0thernes-research-archive/blob/main/docs/reviews/2026-11-26-statement-audit.md>.

### Corrected in this pass (documentation)

| Where | What was wrong | Correction | Affects a theorem statement? |
| --- | --- | --- | --- |
| `README.md` (badge, Lean section), `CLAIMS.md` C01, `lean/formalization.yaml` review notes | Said "0 `sorry` in `lean/`" and "82 theorems". `lean/PalomarChallenge.lean` holds 8 `sorry` challenge stubs (excluded from `defaultTargets`), and 8 of the 82 names are `Palomar` aliases. | "0 `sorry` in built targets"; "74 theorems + 8 aliases". | No |
| `README.md`, `LIMITATIONS.md` §1-2, `CLAIMS.md` C06, `docs/statement-fidelity.md` M4, `docs/faq.md`, `docs/glossary.md`, `docs/MEGA_ATLAS_AUDIT.md` | Called the Hoggar, KCBS, Tsirelson and `srg(16,6,2,2)` entries Lean-certified or machine-checked witnesses. In Lean they are arithmetic on hard-coded constants; the structures are built only in TypeScript. | Stated that Lean checks arithmetic among constants and a CEGA-18 parity lemma under an assumed double-count hypothesis. | No |
| `LIMITATIONS.md` §2, `docs/statement-fidelity.md` M5-M6, `docs/MEGA_ATLAS_AUDIT.md` SYS-002, `CLAIMS.md` C05 | Listed `RS[15,11]` burst recovery, substrate distinctness and the cube partition as Lean results. Lean has no code or decoder; the counts are definitional sums. | Labelled as configuration-constant arithmetic; recovery, distinctness and partition are program-audited. | No |
| `docs/statement-fidelity.md` M1/M3, `docs/glossary.md` | "Second-Law sink monotonicity" and the WCAG clamp read as physical or rendering properties. | Pools 9-10 are non-donors by definition and the heat pool is monotone under `dissipateHeat`; the clamp is `min x 3000` for a Lean function. | No |
| `README.md`, `LIMITATIONS.md` §2, `docs/statement-fidelity.md` | Did not say that the Lean definitions are a hand-written model with no extraction or refinement link to the runtime, or that six-kernel agreement certifies proof checking only. | Added the model-linkage and comparator caveats. | No |

### Errors in the frozen paper (`paper/main.tex`, `paper/dist/Donahue_2026_alife_framework_v3.pdf`; not changed in place)

| Where | What is wrong | Correction | Affects a theorem statement? |
| --- | --- | --- | --- |
| `paper/main.tex` line 50 (Abstract); line 79 (claims table, C01); line 143 (Lean section); line 170 (fidelity table, `PalomarSolution` row) | "82 audited theorems ... zero `sorry`" / "zero `sorry` in `lean/`". | 74 theorems with distinct proofs plus 8 `Palomar` aliases; 0 `sorry` in built targets, with 8 `sorry` challenge stubs in `lean/PalomarChallenge.lean`. | No |
| `paper/main.tex` line 52 (Abstract, "Honest verification boundary") and line 139 (Lean section) | "certify closed integer, basis-point, and finite-dimensional algebraic invariants of this kernel" / "formalized 82 kernel invariants". | The theorems concern a separate, hand-written integer model with no proof link to the runtime; no finite-dimensional quantum object is formalized. | No |
| `paper/main.tex` lines 166-168 (statement-fidelity table, rows M4-M6) | Present the Hoggar/KCBS/Tsirelson/`srg` numbers, `RS[15,11]` "MDS d=5, 32-bit burst", and the 75/1,000/25/825 counts as formal results. | These are arithmetic on hard-coded constants; the structures, decoding, distinctness and partition are checked in TypeScript. | No |

### Known issues in the formal code (not yet fixed)

| Where | What is wrong | Correction | Affects a theorem statement? |
| --- | --- | --- | --- |
| `lean/ALifeProofs/ContextualityWitnesses.lean` lines 7-12 (module doc comment) | Says "formal verification of exact finite-dimensional contextuality" and "certify EXACT FINITE WITNESSES". No finite-dimensional object is defined; e.g. `def hoggarFrustratedLines : Nat := 63` is a literal. | Reword to "arithmetic relations among constants used by the contextuality module". | No (comment only) |
| `lean/ALifeProofs/LedgerConservation.lean` lines 98-102 (`closedTransfer`) | Guards only `fromIdx < 9`, `toIdx < 11` and `0 ≤ amt`; a donor pool may become negative, and no non-negativity theorem exists for the energy ledger. | Add a donor-balance guard and a non-negativity theorem, or keep the limitation documented. | No (current statements hold as written) |
| `lean/ALifeProofs/ContextualityWitnesses.lean` (`cega18_classical_max_le_8`) | Takes the double-counting identity as hypothesis `hDoubleCount`; the 18 rays and 9 bases are never built. | Build the incidence structure in Lean, or keep the hypothesis documented. | No |
| `lean/Challenge.lean` line 5, `lean/comparator.json` | The challenge imports `ALifeProofs` and lists no `definition_names`, so the comparator checks proofs against the author's own definitions. | Restate the contract definitions inside the challenge file. | No |
