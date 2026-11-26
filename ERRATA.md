# Errata & Corrections Log

All discovered factual inaccuracies, stale documentation claims, or numerical/formal discrepancies are recorded openly here (Build Standard v1.2.0 `B41` & Playbook v1.3).

| Date | ID | Finding Class | Location | Issue Discovered | Correction Applied |
| --- | --- | --- | --- | --- | --- |
| 2026-11-25 | E001 | `error` | `README.md` (pre-v3.0.0) | Listed Vite dev port as `55173` while `package.json` serves `56173`. | Corrected `README.md` to `56173`; added automated check `H0119` in `scripts/hardening-3x1000.ts`. |
| 2026-11-25 | E002 | `error` | `README.md` (pre-v3.0.0) | Listed Playwright E2E count as `8/8` and AST-scanned files as `40` after Tranches 20–24 expanded them to `10/10` and `45`. | Updated `README.md` to exact counts (`10/10` and `45`); enforced by `H0120`–`H0121`. |
| 2026-11-25 | E003 | `error` | `README.md` (pre-v3.0.0) | Cited `lnDet` and `powDet` instead of the real `src/core/math.ts` exports `logDet` and `pow2Det`. | Fixed `README.md` and `UPGRADING.md`; enforced by `H0122`. |
| 2026-11-25 | E004 | `bug` | `scripts/hardening-3x1000.ts` (Cycle 1) | Checked unbracketed keys (`OK`/`OVER`/`ADAPT`/`EXCL`) on `summarizeHybridCube()` instead of actual bracketed keys (`[OK]`/`[OVER]`/`[ADAPT]`/`[EXCL]`), and scanned gitignored `artifacts/` for the 5 MB tracked-file budget. | Corrected Cycle 2+ audit to check actual bracketed badge keys and git-tracked file sizes cleanly; verified `661+20+274+45 = 1,000`. |
| 2026-11-25 | E005 | `conflict` | Repository Attribution | Early draft identity rules referenced an unformed LLC; Playbook v1.3 Finding #1 requires accurate individual legal attribution. | Standardized all public authorship, licensing, Lean metadata, and AMS-LaTeX paper headers to `Alexander Stephen Donahue (Independent Researcher, Spokane, WA, USA)`. |
