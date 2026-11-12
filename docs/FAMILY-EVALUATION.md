# Complete-family statistical evaluation

`src/assays/family-evaluation.ts` analyzes a declared checklist family without promoting a creature or consuming a seed. It uses the existing exact conditional signed-rank, paired dominance, Holm, and exact median-bound implementations. `scripts/evaluate-family.ts` reads a plan and observations, binds the full family to the pinned JSON specification, and archives an auditable receipt. The distinction between statistical criteria and qualification is explicit: every result has `qualificationGranted: false`.

## Source roster and declaration

`familyDefinitionFromSource()` extracts every item in a requested `suite_id`, checks each source `fwer_family_size` against the actual complete roster, and retains the source minimum sample sizes and mandatory control arms. The nine source families contain all825 checks. Unknown control labels require explicit reconciliation rather than a guessed interpretation. A source-required arm cannot be waived with a `notApplicable` rationale. The complete supplied source has Intact, Passive-Body, Shuffled-Stream, Targeted-Lesion, and Size-Matched-Sham for every checklist item. The separate competent-simple role is declared either applicable with a guardrail or inapplicable with a reason; scientific review still determines whether that reason is permitted for the mechanism.

A `FamilyPlan` supplies source, executable, configuration and preregistration digests, family alpha in `(0,.05]`, and every family item. The preregistration digest identifies a separate protocol/planning artifact; it is not a self-hash of the plan containing that field. The command-line evaluator separately hashes the exact plan bytes it received. That establishes identity, not that the plan existed before outcomes were known.

Each item declares24–120 pair IDs, one primary intact-control contrast, units, a measurement/rounding rule, a benefit direction, a minimum observed paired dominance of at least.33, all control-role decisions, any prior-anchor source/configuration hashes, and every conjunctive guardrail. Applicable secondary controls require a guardrail that actually references their arm. Arm aliases, duplicate IDs, inconsistent units for the same metric, an incomplete source roster, or a sample size below the source minimum reject. A lower-is-better endpoint uses `benefitSign: -1`; all differences are then expressed as benefit before testing. Two-sided significance alone cannot pass an effect in the wrong direction.

An observation is one explicit pair ID with named arm/metric values. Each value is finite or explicitly null. Missing items, pairs, arms or required metrics are incomplete, never substituted with zero or silently omitted. Duplicate or unexpected pairs/items/arms and overflowing finite differences reject. Pair order does not affect the result. The runner remains responsible for truly matched seeds and conditions, independent experimental units, valid measurements and the declared rounding rule; an array shape cannot establish those facts.

## Primary and conjunctive inference

The primary uses the exact conditional sign-randomization distribution of signed ranks, including observed magnitude ties and the Wilcox zero convention. `primaryHolmP` applies Holm over every preregistered primary in the full family. An untestable primary contributes conservative p=1, keeping the original family size.

Guardrails support three declared contracts:

| Guardrail | Criterion | Statistical scope |
| --- | --- | --- |
| `all-pairs-range` | Every observed value lies in the inclusive declared range | A finite-sample engineering constraint, not a population coverage claim |
| `median-noninferiority` | Exact one-sided median lower bound is strictly greater than `-margin` | Paired difference relative to a declared control or prior anchor |
| `paired-superiority` | Directional exact signed-rank p≤declared alpha and observed dominance≥declared threshold | An additional required causal comparison |

Pointwise guard tests plus primary-only Holm would not control false **composite item** declarations across a family. The evaluator therefore also constructs one conjunctive p-value per item: the maximum of its primary p and every inferential guard p. An out-of-range engineering observation or missing guard contributes1. A passing range constraint contributes0 and makes no inferential claim. Holm applied to these item maxima is reported as `holmP` and is required for `criteria-met`, together with all original guard criteria and effect thresholds.

The maximum is an intersection-union test: under the union null that at least one required component null is true, rejection of the maximum implies rejection of that true component. Thus its probability is bounded by that component's valid p-value. Holm then controls false rejections across the complete set of item nulls. This remains contingent on valid component assumptions; it does not turn observed dominance into a population effect-size lower bound. The extra conjunctive correction is deliberately distinguished from the source's primary-only Holm report.

For median NI, the component p-value is the exact upper tail of `Binomial(N,.5)` at `count(d > -margin)`. Boundary ties remain nonsuccesses. Under the null median-at-or-below-threshold condition, the strict exceedance probability is at most.5, giving a conservative test even with atoms. This agrees with the existing strict order-statistic lower-bound criterion at the same alpha. Differences are benefit-oriented before this calculation.

## Power and result meanings

Each item references a separate power-planning receipt and states its method, assumptions, chosen N, family size, conservative alpha/m, achieved power lower bound and target power of at least.85. The evaluator checks numerical ranges and exact design consistency. It **does not verify the referenced receipt or calculate signed-rank power**. Supplying convincing-looking metadata is not proof of power. The existing sign-test planner cannot be relabeled as a general signed-rank power calculation.

- `criteria-met`: the supplied complete data satisfy the declared statistical and sample criteria, conditional on the supplied power declaration and all stated assumptions.
- `criteria-not-met`: complete, declared-sufficient data do not satisfy at least one criterion. This is not proof of no effect, inferiority, or equivalence.
- `inconclusive`: a required observation is incomplete or the declared power is insufficient. Such an item stays in the family; it cannot be removed to improve correction. Family status is inconclusive if any item is inconclusive, while every item-level failure remains visible.

No model promotion follows from any of these values. Protected execution still needs prospectively registered plans and planning receipts, immutable captured code, seed custody and burn-on-fail, complete source applicability review, hardware/runtime evidence, and model validity. This component does not implement those remaining controls by itself. It has no connection that increments qualified suite/milestone counts.

## Reproduction

```powershell
node --test tests/assays-family.test.ts
npm run assay:evaluate-family -- path-to-plan.json path-to-observations.json
```

The thirteen initial fixtures cover all825 source entries, the full-roster correction, exact tied primary tails, required controls, underpower, missing data, NI boundary ties, benefit reversal, invalid observations, units, and a review-supplied multiplicity counterexample. In that counterexample, each primary is overwhelming but each of two mandatory secondary tests has17 wins and7 losses. Its pointwise p≈.03196 is below.05; the composite family Holm p≈.06391 correctly fails the declared family criterion. These are disposable synthetic fixtures, not held-out creature evidence.
