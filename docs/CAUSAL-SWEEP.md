# Causal screening of declared foundation mechanisms

`npm run assay:causal` runs the eight authoritative lesion-selectable physiology mechanisms across feeding, fasting and a 25% basal-load challenge. Two practice seeds share the same external stream in intact and perturbed trials. The observer measures six downstream energy pools at one-second intervals; neither lesion bits nor the directly perturbed state can serve as an effect by themselves. The registered engineering threshold is an absolute `1e-10 kJ` trajectory difference.

The captured-source run found witnesses for seven mechanisms. TTC had no witness in any of its six seed/regime trials. This is a failed local all-parts screen, not a claim that TTC can never matter. A separate local-foraging experiment is needed because the current contact-driven intake often saturates hunger or keeps blood near its controller set point. An intact survival score alone does not prove anticipation works.

`tests/assays-causal-sweep.test.ts` adds a deliberately disconnected voltage array as a declared part. Its perturbation leaves all downstream outputs unchanged and fails the screen while digestion passes. It also verifies that changing TTC lesion metadata alone cannot count as a causal witness. Empty, duplicate, held-out, nonfinite and unbounded designs reject before intervention.

This is an engineering connectivity test, not a powered causal acceptance assay. A difference can be harmful, and no difference in finite regimes is not a universal proof of disconnection. The eight-part inventory covers implemented physiology only; future source organs, modulators and body parameters still require declared regimes and probes. Intervention callbacks are trusted assay code and must be reviewed to ensure they do not directly overwrite measured outputs.

Use `npm run assay:frozen -- causal-sweep` during parallel development. `artifacts/causal-sweep.json` links to its captured source and immutable history. The earlier run invalidated by concurrent source changes remains retained.
