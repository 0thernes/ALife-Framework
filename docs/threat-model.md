# STRIDE Threat Model (`docs/threat-model.md`)

Build Standard v1.2.0 `B36` security and scientific-integrity threat model for **ALife-Framework v3.0.0** (dated `2026-11-25`).

## 1. Assets & Trust Boundaries

- **Assets:** (1) Deterministic simulation kernel & WASM binary (`src/core/`, `public/wasm/alife-core.wasm`), (2) Held-out seed custody ledger (`SeedRegistry`), (3) Pure Lean 4.35.0 proof environment (`lean/`), (4) Frozen white paper & SHA-256 manifests (`paper/dist/`, `CHECKSUMS.sha256`, `data/MANIFEST.sha256`).
- **Trust Boundaries:**
  - *Boundary 1:* User-supplied `.alifebin` snapshot / UI parameters -> browser observatory (`src/ui/`, `src/export/`).
  - *Boundary 2:* Local build/CI supply chain -> `package-lock.json`, `Cargo.lock`, `lean/lean-toolchain`.
  - *Boundary 3:* Scientific verification receipts -> `SeedRegistry` hash chain & `VerifyAxioms.lean` output.

## 2. STRIDE Analysis & Linked Automated Checks

| STRIDE Class | Specific Threat | Mitigation | Linked Automated Test / Check |
| --- | --- | --- | --- |
| **Spoofing** | Forged `SeedRegistry` anchor or backdated held-out qualification receipt. | SHA-256 hash-chained `SeedRegistry` with expected-anchor verification throwing `RegistryIntegrityError`. | `Invariant 5` (`scripts/audit-scientific-integrity.ts`), `tests/verification-ladder-b10-b14.test.ts` |
| **Tampering** | Silent injection of `sorry`, `native_decide`, custom Lean axioms, or host `Math.random()` / libm drift. | Zero-`sorry`/zero-`native_decide` static audit + live `VerifyAxioms.lean` + `leanchecker --fresh` + `scripts/scan.ts` AST firewall + `CHECKSUMS.sha256`. | `npm run scan`, `npm run audit:axioms`, `S03`/`S09`/`S10` of `hardening-3x1000.ts` |
| **Repudiation** | Unrecorded metric changes, silent errata edits, or fabricated benchmarks. | Append-only `docs/run-log.md`, `ERRATA.md`, `HARDENING_LOG.md`, `results/bench-history.csv`, and git commit provenance on `main`. | `S08` (`B40`), `B27` |
| **Information Disclosure** | Accidental commit of API tokens, `.env`, or personal data. | Offline zero-telemetry design; `.env` gitignored; `.gitleaks.toml` + CI `gitleaks` + regex scan in `Audit-Repo.ps1` (`A24`) & `H0099`. | `scripts/Audit-Repo.ps1` (`A24`), `.github/workflows/ci.yml` (`gitleaks`) |
| **Denial of Service** | Unbounded WASM heap allocation, `NaN` physics explosion, or photosensitive strobe > 3 Hz in WebGL2 UI. | Fixed-arena WASM (`0` `memory.grow`, `0` imports), `FrameGovernor` hysteresis, finite-bounds guards, and formal `clampFlashMilliHz <= 3000` (`<= 3 Hz`). | `S03` WASM audit, `M3` Lean theorem, `tests/frontier-2026-and-100passes.test.ts` |
| **Elevation of Privilege** | Arbitrary code execution via `eval()`/`new Function()`, DOM XSS, or unsafe Rust FFI memory corruption. | Zero `eval`/`new Function` (`H0147`), `#![no_std]` Rust WASM with zero `unsafe { ... }` blocks and `0` imports, strict COOP/COEP headers (`vite.config.ts`). | `S02` (`H0134`, `H0135`, `H0143`, `H0147`) |
