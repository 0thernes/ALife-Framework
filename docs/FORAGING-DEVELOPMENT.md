# Prospective feasible foraging challenge

The earlier 1,200-second practice load experiment remains a lifetime/difference diagnostic with its original negative TTC result. It is not relabeled a successful survival assay. Its basal demand alone exceeded an extremely generous ATP envelope. The next configuration was declared before inspecting Tuning outcomes, in `REACHABLE_FORAGING_CHALLENGE` and `FORAGING_DEVELOPMENT_PROTOCOL`.

The declaration uses 480 seconds, 0.7 kJ of finite patch energy (1.2 kJ total initial energy), eight patches on a 16-unit ring, and the same 4× demand pulse for 30 of every 90 seconds. The organism's speed, per-second motor price, local sensor range, reactive rules, 30-second TTC trigger, physiology and competent simple policy are unchanged. New patch spacing and endowment are environmental conditions. The matched arms share them. The baseline has full local sensing and normal reactive action; it lacks both TTC search and TTC intake contributions.

`foragingBudget()` computes an explicit envelope before a prospective challenge can start:

- Retain all initial tissue and 0.008 kJ blood; credit other initial energy at the actual 65% synthesis yield. Available ATP is 0.6193 kJ.
- Bound high-demand exposure by the worst pulse phase and basal multiplier 1.1. Basal ATP demand is at most 0.3366 kJ.
- Allow movement for the entire horizon, 0.072 kJ, and sensing for the entire horizon, 0.0024 kJ.
- Bound chemistry from the actual irreversible network. Initially available substrate is 0.05; transport cannot exceed 0.005 units/second. Each substrate can pay activation once and supply at most one membrane precursor and one template monomer. Including initially available monomer gives an ATP upper bound of 0.123995 kJ for all synthesis/assembly.
- The total upper bound is 0.534995 kJ, leaving 0.084305 kJ before the required 0.05 kJ reserve. Thus this declaration passes the conservative static energy screen.

The patch placement jitter gives a maximum initial neighboring gap of 2.5 units. At 0.25 units/second this takes 10 seconds. A declared one-e-fold Michaelis depletion allowance at the maintained ATP ceiling is 16.67 seconds, plus 0.05 seconds response latency: 26.72 seconds, below the unchanged 30-second TTC window. This is a necessary scale compatibility check. It does **not** prove adequate glucose rescue, uptake throughput, viable chemistry, or access after neighboring patches are exhausted. These remain observed outcomes. No global food oracle is supplied to the controller.

`assertForagingChallenge()` rejects energy-infeasible declarations and incompatible travel/digestion scales independently. It validates finite parameters and bounded domains. Challenge initialization requires the declared initial ledger pools; restoration checks the original endowment against the ledger baseline. The old practice modes remain representable without pretending they pass the new guard.

World version 3 stores the partition and every numeric challenge parameter in the caller's 64-float view. Explicit Tuning mode accepts only seeds 2000–2999. Practice remains 100–999. Protected/Test mode is not available through this API. The production checkpoint format and numerical kernels remain unchanged; these are assay-owned views. Regression tests cover retained configuration and exact continuation, mismatched partitions, protected-seed rejection, malformed numbers, both preflight failure classes, and the conservative budget arithmetic.

Run `node scripts/run-frozen.ts tune-foraging 24` for the declared seeds 2000–2023. The script retains captured sources, preflight values, all four paired arms, and the result as `unqualified-tuning-development`. Its primary diagnostic remains the TTC-lesion minus intact dead-or-hypoglycemic fraction. Trigger counts, earlier contact, competent-simple comparison and closure are reported separately. Neither sample count nor a favorable diagnostic automatically establishes power, biological effect size, M015 acceptance or release qualification.

Terminal failures now retain a physiology sample from the outer interval immediately before death: ATP, blood, tissue, chemistry viability and accumulated damage. That observation is at most 50 ms before the terminal microstep; it is not an exclusive causal attribution. Future improvements must address identified physical or numerical problems and retain unsuccessful development runs. The controller thresholds are not adjusted after inspecting this experiment to manufacture a pass.

## Observed Tuning result

The declared 24-pair run on seeds 2000–2023 completed against unchanged captured sources. Receipt: `artifacts/history/foraging-development/86ffc897995b341222e4045493c5bb8efabb012602b5efdcdc9382ad010a013e.json`; frozen execution: `bfb740fa-7115-466f-b298-809ab24ce815`.

Intact survived in 24/24 cases, TTC-lesion in 23/24, and competent simple in 24/24. Twenty intact cases initiated TTC-specific search before deficit and reached food earlier than their lesioned pair. Median first contacts were 122.9 seconds for intact, 239.2 for lesion and 65.9 for simple. Sham remained exact. The primary outcome favored intact in one pair and lesion in none; its diagnostic p-value was 0.5 and paired dominance 0.0417. **This is insufficient evidence of a reliable beneficial TTC effect**, despite an observed action pathway and one prevention of a blood crisis. The competent simple policy was not beaten on the primary outcome.

The single death was TTC-lesion seed 2003 at 476.95 seconds. The recorded sample at 476.90 seconds had blood approximately zero, ATP 0.01638 kJ, tissue 0.04341 kJ, viable chemistry and accumulated damage 14.96 seconds. This supports blood depletion as the active terminal condition within the sampling window; it does not retrospectively diagnose every earlier practice death. No other case accumulated hypoglycemic time. Maximum reported energy residual was zero at the sampled precision and maximum chemical-moiety residual was `2.26e-14`.

These results support the feasibility correction and causal effect on local action/contact. They do not remove the previous negative evidence, promote M015, establish empirical biology, or justify changing the primary endpoint after seeing that only one pair differed. No further parameter search was performed on this result.
