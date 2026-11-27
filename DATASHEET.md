# Datasheet for Datasets & Artifacts (`DATASHEET.md`)

Structured following Gebru et al. (2021), *Datasheets for Datasets* (`doi:10.1145/3458723`, Playbook v1.3 Section 2 #7). Covers every tracked specification, benchmark, golden snapshot, and verification dataset shipped in **ALife-Framework v3.1.0**.

---

## 1. Motivation
- **Purpose:** Provide deterministic, machine-verifiable, bit-exact reference datasets and empirical receipts supporting the ALife-Framework v3.1.0 simulation kernel, 825-check 5-arm qualification suite, 100-pass forensic crucible, 96-theorem Lean 4.35.0 formal invariant suite, and companion AMS-LaTeX white paper.
- **Creator:** Alexander Stephen Donahue (`Independent Researcher`, Spokane, WA, USA; ORCID `0009-0006-8168-9648`).
- **Funding:** Self-funded; zero external commercial or institutional funding.

## 2. Composition
| Dataset / Artifact | Path | Format & Size | SHA-256 Policy | Contents |
| --- | --- | --- | --- | --- |
| Master Specification | `spec/ALife-Framework-v3.0-Master-Spec.json` | JSON (~1.3 MB) | Pinned in `spec/source-manifest.json` | Canonical 9-suite, 825-check, 100-milestone, 75-substrate, 1,000-cube schema (`2,340` records, `27,864` leaves) |
| Implementation Bindings | `spec/implementation-map.json` & `spec/supplemental-implementation-map.json` | JSON | Verified by `npm run audit:scope` | Structural traceability from all `2,340 + 3` specification records to source and test files |
| Paper Metrics Receipt | `results/paper_metrics.json` | JSON (~36 KB) | Verified in `data/MANIFEST.sha256` | Real measurements from `scripts/benchmark-v3.ts` backing Figures 1–4 and Tables in `paper/main.tex` |
| Lean Axiom Transcript | `results/lean_axioms.txt` | UTF-8 LF text (~9 KB) | Verified in `CHECKSUMS.sha256` & `audit:axioms` | Exhaustive `#print axioms` output across all `96` audited constructive theorems |
| Python 60-Digit Oracle Receipt | `results/python_oracle_report.json` | JSON | Verified in `data/MANIFEST.sha256` | Independent 60-digit `Decimal` & exact `Fraction` cross-check of math, ledger, Cry4, FMO, contextuality, RS[15,11] |
| Source Mutation Audit Receipt | `results/mutation-audit.json` | JSON | Verified in `data/MANIFEST.sha256` | Real source-level surgical mutation test results (`8/8` killed) |
| Live Citation Audit Receipt | `results/citation-audit.json` | JSON | Verified in `data/MANIFEST.sha256` | Live Crossref/arXiv/URL & Retraction Watch audit of all `17` BibTeX entries (`0` retractions) |
| Benchmark History | `results/bench-history.csv` | CSV | Verified in `data/MANIFEST.sha256` | Dated wall-time and throughput regression log |
| Golden Headless Snapshot | `tests/golden/headless-summary-v3.json` | JSON | Verified in `data/MANIFEST.sha256` | Deterministic 10,000-tick reference fingerprint & energy conservation summary |

- **Personal / Sensitive Data:** **None.** Zero human-subject records, zero PII, zero biometric/clinical/telemetry data, zero scraped third-party personal content.
- **External Reference Corpus:** `docs/MEGA_ATLAS_AUDIT.md` cross-references the public `unsolved-problems-mega-atlas` (`V2.7.0`, `1,900` problems, SHA-256 `eb87b463b2d74dbba19562cc4585467864ad3d9966a62b67649a1e60fa28dd97`) without redistributing third-party copyrighted manuscripts.

## 3. Collection & Generation Process
- Every dataset in `results/` and `tests/golden/` is **100% deterministically generated** from the repository's own pinned source code (`Philox4x32-10` PRNG, fixed 56,173-slot Float64 arena, pinned `Node >= 24.12.0`, `Lean v4.35.0`, `Python 3.13`).
- Every cryptographic hash is recorded in `CHECKSUMS.sha256` and `data/MANIFEST.sha256`, independently attested via GitHub SLSA provenance (Sigstore Rekor) and timestamped via DigiCert RFC 3161 TSA (`.tsr`) and OpenTimestamps (`.ots`).

## 4. Preprocessing, Cleaning & Labeling
- No empirical data rows are silently filtered, winsorized, or dropped. Negative controls, null results, and the honest FMO classical-Förster comparison are preserved in full alongside positive results (`LIMITATIONS.md`, `CLAIMS.md`).
- Any post-registration methodological adjustment is logged append-only in `DEVIATIONS.md`.

## 5. Uses & Prohibited Interpretations
- **Intended Uses:** Independent replication, formal-methods benchmarking, differential math/physics testing, clean-room binary-exporter compliance verification, and reproducible artificial-life research.
- **Prohibited / Out-of-Scope Uses:** Must **not** be cited as evidence of phenomenal consciousness/sentience, physical wet-lab validation of avian magnetoreception or photosynthetic coherence, clinical/medical diagnostics, or resolution of any of the `1,900` overarching open problems in `unsolved-problems-mega-atlas`.

## 6. Distribution & Maintenance
- **License:** Documentation, datasets, and manuscripts are licensed under `CC-BY-4.0` (`LICENSE`); code, Lean proofs, and verification scripts are licensed under `Apache-2.0` (`LICENSE-CODE`).
- **Maintainer:** Alexander Stephen Donahue (`0_0@0thernes.art`); errata and corrections tracked in `ERRATA.md` and `CHANGELOG.md`.
