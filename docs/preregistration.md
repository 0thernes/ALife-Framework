# Hypothesis Preregistration & Statistical Protocol (`docs/preregistration.md`)

Documents the fixed, pre-committed evaluation protocol governing all 9 qualification families (`825` checks), 5-arm causal controls, and 100-seed stress qualification in `ALife-Framework v3.0.0` (Build Standard v1.2.0 `B28–B32`).

## 1. Preregistered Arms (5-Arm Causal Control Architecture)

Every behavioral, sensory, cognitive, and phenome check is evaluated across paired seeds under five strictly isolated arms (plus `classical` control on quantum/ENAQT items `N01`, `F-068`):

1. **`Intact`:** Complete deterministic organism / organ network.
2. **`Size-Matched-Sham`:** Identical memory/compute footprint with non-target sham perturbation (must remain distinct from Intact yet non-collapsed).
3. **`Passive-Body` (`passive_0_brain`):** Zero motor/neural efferent output (tests against passive physics artifacts).
4. **`Shuffled-Stream`:** Time/channel-permuted sensory stream (tests against open-loop pattern replay).
5. **`Targeted-Lesion`:** Focal ablation of the check's primary causal organ channel (e.g., `ganglion_crevice_catch`, `stn_cliff_veto`, `garcia.trace`, `cry4.lesionMagneto`).

## 2. Fixed Families, Sample Sizes & Multiple-Comparison Correction

| Family ID | Checks | Min Paired Seeds | Primary Test | FWER Correction | Stopping Rule |
| --- | ---: | ---: | --- | --- | --- |
| `L1_BUTLIN14` | 14 | 64 | Paired sign-flip / Wilcoxon | Holm-Bonferroni (`α = 0.05`) | Fixed `N = 64` held-out seeds; no peeking |
| `L2_FRAMEWORKS10` | 10 | 64 | Paired sign-flip / Wilcoxon | Holm-Bonferroni (`α = 0.05`) | Fixed `N = 64` |
| `L3_CQM25` | 25 | 64 | Paired sign-flip / Wilcoxon | Holm-Bonferroni (`α = 0.05`) | Fixed `N = 64` |
| `L4_FREAK100` | 100 | 64 | Paired sign-flip / Wilcoxon | Holm-Bonferroni (`α = 0.05`) | Fixed `N = 64` |
| `L5_LIFE500` | 500 | 64 | Paired sign-flip / Wilcoxon | Holm-Bonferroni (`α = 0.05`) | Fixed `N = 64` |
| `L6_NOVEL100` | 100 | 64 | Paired sign-flip / Wilcoxon | Holm-Bonferroni (`α = 0.05`) | Fixed `N = 64` |
| `L7_WSE12` | 12 | 64 | Paired sign-flip / Wilcoxon | Holm-Bonferroni (`α = 0.05`) | Fixed `N = 64` |
| `L8_SOFT40` | 40 | 64 | Paired sign-flip / Wilcoxon | Holm-Bonferroni (`α = 0.05`) | Fixed `N = 64` |
| `L9_HW24` | 24 | 64 | Paired sign-flip / Wilcoxon | Holm-Bonferroni (`α = 0.05`) | Fixed `N = 64` |

- **Total:** `825` checks (`820` unique + `5` exact cross-suite mirrors `HW18`, `CQM13`, `CQM19`, `CQM20`, `CQM21`).
- **Effect Size & CI:** Seeded 95% bootstrap confidence intervals (`src/assays/statistics.ts`) alongside exact Holm-Bonferroni adjusted $p$-values.
- **Seed Custody:** Held-out seed blocks are hash-chained and burn-on-fail guarded by `SeedRegistry` (`src/assays/seed-registry.ts`). Underpowered sample sizes (`< 64`) throw deterministically (`Invariant 3`).

## 3. Disclosed Deviations

- `FMO ENAQT` (`FmoVibronicEnaqtFloraOrgan`): Explicitly registered as a **negative-advantage honesty check** — classical Förster hopping is expected to remain within `>= 0.95×` of the quantum Lindblad efficiency at intermediate dephasing (`tests/frontier-2026-and-100passes.test.ts`).
