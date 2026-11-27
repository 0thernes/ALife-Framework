# Literature Search & Novelty Audit Log (`docs/literature-search-log.md`)

Structured log satisfying Playbook v1.3 Gold Standard Checklist (#15) & Pass 4 (*Novelty and literature: assume every mathematical/computational component is already known in the literature, verify primary sources, and prevent false novelty claims*).

---

## Audit Metadata
- **Date Logged:** `2026-11-26` (UTC)
- **Author:** Alexander Stephen Donahue (`Independent Researcher`, ORCID `0009-0006-8168-9648`)
- **Databases & Primary Sources Consulted:** Crossref REST API (`api.crossref.org`), arXiv API (`export.arxiv.org`), OpenAlex / JSTOR, Lean 4 Reference Manual (`lean-lang.org`), `unsolved-problems-mega-atlas` (`V2.7.0`, `1,900` problems), and peer-reviewed primary literature (`paper/refs.bib`, `17/17` live-verified with `0` retractions in `results/citation-audit.json`).

## Prior-Work Attribution & Non-Novelty Discipline

| Component in `ALife-Framework v3.1.0` | Established Primary Literature | Novelty Claimed? | Exact Scoped Contribution Here |
| --- | --- | --- | --- |
| Counter-based `Philox4x32-10` PRNG | Salmon et al. (SC '11, `doi:10.1145/2063384.2063405`) | **No** (prior art) | Clean-room zero-dependency TS + Rust `#![no_std]` WASM 0-ULP implementation with organ-isolated seed addressing |
| Compensated summation (`Kahan–Neumaier`) | Neumaier (ZAMM 1974, `doi:10.1002/zamm.19740540106`) | **No** (prior art) | Applied across 11 enthalpy pools + Lean 4.35.0 exact integer micro-joule trace conservation proof (`LedgerConservation.lean`) |
| Chemoton / stoichiometric autopoiesis | Gánti (OUP 2003, `doi:10.1093/acprof:oso/9780198507260.001.0001`) | **No** (prior art) | Exact 4:1 C/N conservation proof (`Stoichiometry.lean`) coupled to continuous 11-pool energy ledger |
| Compliant XPBD soft-body mechanics | Macklin, Müller & Chentanez (MIG '16, `doi:10.1145/2994258.2994272`) | **No** (prior art) | Deterministic 2D incompressible hydrostat coupled to 5-arm causal motor neural readout |
| Holm–Bonferroni FWER control | Holm (Scand. J. Stat. 1979, `jstor.org/stable/4615733`) | **No** (prior art) | Automated across all 9 suites (`m` up to `500`) with persistent burn-on-fail `SeedRegistry` custody |
| Consciousness indicator rubric (`Butlin-14`) | Butlin et al. (`arXiv:2308.08708`, `doi:10.48550/arXiv.2308.08708`) | **No** (prior art) | Explicitly implemented as architectural **indicators only** under 5-arm causal controls; zero sentience claimed |
| `CEGA-18`, `KCBS-5`, 3-qubit Hoggar lines | Cabello et al. (1996, `10.1016/0375-9601(96)00134-X`); Klyachko et al. (2008, `10.1103/PhysRevLett.101.020403`); Hoggar (1998, `10.1023/A:1005009727232`) | **No** (known finite witnesses) | Machine-checked zero-Mathlib constructive Lean 4.35.0 proofs (`ContextualityWitnesses.lean` + `AdversarialTests.lean`) + Python oracle parity |
| Radical-pair Cry4 & FMO ENAQT | Hore & Mouritsen (2016, `10.1146/annurev-biophys-032116-094545`); Plenio & Huelga (2008, `10.1088/1367-2630/10/11/113019`) | **No** (prior art) | Deterministic 8-state Cry4 & 4-site GKSL FMO models cross-checked against Python; explicit disclosure that classical Förster hopping is competitive (no quantum advantage claimed) |
| `GF(2^4)` `RS[15,11]` coding & Combinatorial Hodge | Reed & Solomon (1960, `10.1137/0108018`); Jiang et al. (2011, `10.1007/s10107-010-0419-x`) | **No** (prior art) | Pure constructive Lean 4.35.0 proofs (`TensorAndCoding.lean`) + 32-bit interleaved neuralese codec |
| Cospectral `srg(16,6,2,2)` (Shrikhande vs Rook) | Shrikhande (1959, `10.1214/aoms/1177706207`) | **No** (prior art) | Constructive Lean 4.35.0 cubic trace gap (`384`) & Python exact $K_4$ separation (`0` vs `8`) |
| Lean 4 proof assistant & Dataset Datasheets | de Moura & Ullrich (CADE-28, `10.1007/978-3-030-79876-5_37`); Gebru et al. (CACM 2021, `10.1145/3458723`) | **No** (prior art) | 96-theorem zero-Mathlib constructive suite verified by all 6 Lean 4.35.0 kernels + live negative tamper rejection |
| Unsolved Problems Mega-Atlas (`1,900` problems) | Donahue (2026, `github.com/0thernes/unsolved-problems-mega-atlas`, `V2.7.0`) | **0 / 1,900 retired** | Honest negative cross-audit (`docs/MEGA_ATLAS_AUDIT.md`) verifying zero grand open problems are solved |

## Summary Verdict
Zero false novelty or rediscovery claims exist: every mathematical, physical, statistical, and coding-theoretic foundation is attributed to its primary peer-reviewed literature (`17/17` live-verified, `0` retractions), and the novel engineering contribution is scoped strictly to their **unified deterministic fixed-arena integration, 96-theorem 6-kernel constructive Lean 4.35.0 certification, multi-language 0-ULP verification stack, and falsifiable 5-arm audit harness**.
