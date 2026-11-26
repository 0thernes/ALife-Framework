# Contributing to ALife-Framework

Thank you for auditing, replicating, or proposing improvements to `ALife-Framework`.

## Workflow Rules (Direct to `main`, No Gates)

This repository follows Build Standard v1.2.0 (`docs/build-standard.md`):

1. **Direct-to-`main` development:** Commits land directly on `main`. There are no PR templates, no branch-protection gates, no commit-signing mandates, and no git hooks (`Rule R1–R4`).
2. **Informational CI only:** Workflows in `.github/workflows/` report build, test, Lean, and audit results without blocking pushes.
3. **Discussion via Issues:** Use GitHub Issues (`.github/ISSUE_TEMPLATE/`) with the 10-class finding taxonomy (`bug`, `error`, `issue`, `problem`, `concern`, `dilemma`, `conflict`, `gap`, `hole`, `blindspot`) for bug reports, scientific refutations, or design proposals.

## Local Setup & Verification

```bash
npm ci
npm run verify            # Typecheck, 320+ tests, AST scan, Vite build, headless run, 13/13 release gates
npm run audit:science     # 12 Laureate scientific-integrity invariants
npm run passes:100        # 100 sequential forensic passes + 100-seed Omni-Dome closure
npm run harden:3x1000     # 1,000-check indexed hardening audit (--strict)
npm run test:browser      # 10/10 Playwright Chromium E2E tests
```

Optional Lean 4.35.0 & paper builds:

```bash
cd lean && lake build && lake env lean ALifeProofs/VerifyAxioms.lean && lake env leanchecker --fresh ALifeProofs
```

## Non-Negotiable Code & Scientific Standards

- **Zero host libm / `**` / `Math.random` / wall-clock calls** inside `src/core/` and creature organ directories (`npm run scan` must report `0` findings).
- **Zero `sorry`, `admit`, `native_decide`, `Classical.choice`, or Mathlib imports** in `lean/`.
- **Every fixed bug** gets a named regression test (`B07`) and an entry in `CHANGELOG.md` and `HARDENING_LOG.md`.
- **Zero overclaiming:** Never claim that a finite simulation or witness solves an overarching Mega-Atlas open problem (`docs/MEGA_ATLAS_AUDIT.md`).
