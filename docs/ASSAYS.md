# Offline acceptance infrastructure

These modules implement statistical analysis and held-out seed bookkeeping. They do not qualify a creature, establish the scientific effect sizes in the specification, or replace a preregistered power plan. No held-out experiment on the live model was run while developing them. Tests use published statistical examples, exhaustively enumerated synthetic data, and disposable synthetic registry records.

The [complete-family evaluator](./FAMILY-EVALUATION.md) now binds all nine source rosters, enforces required arm/sample declarations, retains missing items in multiplicity correction, and checks conjunctive controls and paired prior floors. It reports primary Holm separately from the stronger correction over composite item criteria. It does not verify external power-planning receipts or grant a qualification.

## Statistics API

`src/assays/statistics.ts` is pure TypeScript and may allocate. It belongs in offline runners, never the simulation hot path. Observations must be an array of 1–120 finite paired differences with a preregistered direction, normally `intact - control`. The caller is responsible for correct pairing, independence across experimental units, missing-data policy, measurement resolution, and a complete contrast family.

| Export | Contract |
| --- | --- |
| `exactPairedWilcoxon(differences, alternative = 'two-sided')` | Exact conditional sign-randomization distribution of the signed-rank statistic. Returns rank sums, pair/tie/zero counts, numeric `pValue`, and exact numerator/denominator strings. Alternatives are `greater`, `less`, and `two-sided`. |
| `withinPairDominance(differences)` | `(positive differences - negative differences) / all pairs`. Zeros stay in the denominator. This is not unpaired Cliff's delta. |
| `holmCorrection(pValues, alpha = 0.05)` | Holm step-down FWER adjustment; adjusted p-values and reject flags retain input order. Include the entire preregistered family, including unsuccessful contrasts. An empty family returns empty results. |
| `medianDifferenceLowerBound(differences, alpha = 0.05)` | One-sided interval `[lowerBound, +Infinity)` for the population median difference, using exact binomial order statistics. Returns the achieved coverage, selected order statistic, median estimate, and whether the bound is finite. |
| `medianNonInferiority(differences, margin, alpha = 0.05)` | Establishes the declared median endpoint only if its lower bound is strictly greater than `-margin`. Failure to establish it is `not-established`, not proof of inferiority or equivalence. |
| `planPairedSignPower(options)` | Exact binomial sign-test power at conservative `familywiseAlpha / familySize`, searching every candidate size from `minN` (default 24) through `maxN` (default 120). Returns sufficient/insufficient, required pairs or null, actual power, rejection thresholds and the searched candidate curve. |
| `positiveProbabilityFromDominance(delta)` | Maps a prespecified paired dominance to `(1 + delta) / 2` **only under a no-zero-difference model**. |

The signed-rank null requires independent fair signs conditional on the observed nonzero magnitudes. Independent differences symmetric about zero satisfy this condition; merely having median zero is insufficient. A justified paired randomization design can supply a different basis for sign exchangeability. The API omits zero differences before ranking (the Wilcox convention), assigns averaged ranks to equal absolute values, and doubles ranks so the dynamic program uses integer indices. All subset counts are `BigInt`, including the 120-pair extreme tail. Numeric p-values are floating-point presentations of exact count ratios; numerator and denominator strings retain the exact result.

The distribution is computed using the observed tied ranks. This avoids applying an untied reference distribution to data containing ties. Two-sided p-values use twice the smaller inclusive tail, capped at one. All-zero differences have a degenerate null and return p=1. No rounding or tolerance is applied to discover ties: measurement resolution must be defined before inspecting outcomes. The [official SciPy signed-rank reference](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats.wilcoxon.html) describes the symmetry assumption, zero convention, and why its untied exact method is unsuitable for tied observations. Its published corn-data example is used as an independent numerical fixture.

The median bound uses `X_(k)`, where `k` is the largest integer satisfying `P(Binomial(n, 1/2) <= k-1) <= alpha`. If no positive `k` exists, the bound is negative infinity. For example, four observations cannot provide a finite distribution-free 95% one-sided median lower bound. The observations must be independent and identically distributed differences; symmetry is unnecessary. Discrete distributions and ties can make coverage conservative. This follows the order-statistic/binomial construction discussed in the [NIST median confidence-limit reference](https://www.itl.nist.gov/div898/software/dataplot/refman1/auxillar/mediancl.htm); the implementation uses a one-sided, noninterpolated bound. It does not estimate a mean-difference confidence interval or provide a confidence interval for paired dominance.

Holm provides within-family multiplicity control when each input p-value is valid, without requiring independence among those tests. It does not repair adaptive family selection, reused held-out data, unregistered stopping, or repeated promotions. A runner must preregister its family and repeated-attempt policy. The non-inferiority interval is pointwise; simultaneous bounds require an explicit allocation of alpha across endpoints.

### Conditional power planning

```ts
const plan = planPairedSignPower({
  positiveProbability: 0.775, // prespecified alternative P(d > 0), no zeros
  alternative: 'greater',
  familySize: 25,
  familywiseAlpha: 0.05,
  desiredPower: 0.85,
  minN: 24,
  maxN: 120,
});
// plan.status must be 'sufficient' before using plan.requiredPairs.
```

The function derives integer rejection counts from the exact `Binomial(n, 1/2)` null, then sums their probabilities under `Binomial(n, positiveProbability)`. Directional tests allocate their budget to the declared tail; two-sided tests split it equally. Bonferroni `alpha/m` budgeting supplies a conservative family error allowance suitable before Holm adjustment. It does not assume that the specification's sample-size table delivers a fixed power for every assay. In particular, subtle effects in a 500-contrast family can remain insufficient at 120 pairs, and the API returns `requiredPairs: null` in that case.

The alternative probability must be justified using a prespecified model or a separate tuning-data analysis. The calculation assumes independent pairs and no zero differences. If zeros or attrition are expected, the plan needs an explicit conservative model for usable pairs; the dominance-to-probability conversion alone is invalid. This is a sign-test power calculation, not signed-rank power, and it is not a universal lower bound on signed-rank power. Sign frequency alone does not specify how signed-rank magnitudes behave under the alternative. A signed-rank endpoint requires its own distributional or pilot-based power justification. Do not use this planner to silently certify an unrelated statistical test.

## Persistent held-out registry

`src/assays/seed-registry.ts` imports Node filesystem, process, and crypto capabilities. It is strictly an offline runner module, not a browser or creature API. The shared seed validator retains the exact partitions: Practice 100–999, Tuning 2000–2999, and Test 5000–`0xffffffff`. Gaps and values outside uint32 are rejected. The registry allocates fresh contiguous test blocks of 1–120 seeds, beginning at 5000.

```ts
import { SeedRegistry } from '../src/assays/seed-registry.ts';

const registry = new SeedRegistry('/absolute/runner-only/seed-registry', {
  recoverDeadWriter: true,
  // expectedAnchor: independentlyRetainedReceipt,
});
try {
  const block = registry.reserveBlock(24, 'Preregistered assay family');
  const attempt = registry.beginAttempt(block.id, {
    preregistrationHash, sourceHash, configHash, // lowercase SHA-256 digests
    contrast: { id: 'assay-primary', metric: 'declared endpoint', units: 's', alternative: 'greater' },
  });
  // Only this runner receives attempt.seeds. Pass opaque seeded streams into
  // isolated simulations, not registry handles, held-out labels or raw seeds.
  // Persist attempt.receipt independently before running a consequential assay.
  // Run only the preregistered experiment and save evidence durably.
  registry.finalizeAttempt(attempt.attemptId, outcome, evidenceHash, reason);
  // Retain registry.receipt() with the external evidence record.
} finally {
  registry.close();
}
```

The example illustrates the API; it is not a completed promotion runner. A runner must verify that the provided hashes refer to actual source, configuration and preregistration artifacts, enforce the declared power/contrast policies, isolate creature access, and derive the recorded outcome from evidence. The registry checks hash syntax and preserves records; it cannot judge whether a claimed result is scientifically valid.

Exports are `SeedRegistry`, `RegistryLockedError`, `RegistryIntegrityError`, and the types `AttemptOutcome`, `AttemptDeclaration`, `HeadReceipt`, `BlockReceipt`, `AttemptSummary`, and `RegistryOptions`. Instance methods are:

- `reserveBlock(count, label)`: durably reserves a fresh nonoverlapping block and returns metadata without seed values.
- `beginAttempt(blockId, declaration)`: commits exclusive use of the block **before** returning a frozen seed array, attempt ID, and receipt. Each block may begin only once.
- `finalizeAttempt(attemptId, outcome, evidenceHash, reason)`: records `pass`, `fail`, or `inconclusive` once. Failure and inconclusive outcomes permanently retire the block. Passed blocks are retained as accepted and are also unavailable to future attempts.
- `inspect()`: returns copied summaries, declarations and outcomes, excluding seed values and ranges.
- `receipt()`: returns the registry ID, latest sequence and hash for independent retention.
- `verifyIntegrity(expectedAnchor?)`: validates the journal and its transitions against the in-memory head and optional trusted prefix receipt.
- `close()`: releases this writer's lock. Incomplete attempts remain consumed; the next opener records them as inconclusive and retires their blocks.
- `durability`: reports `file-and-directory-fsync` or `file-fsync-only` according to host support.

### Persistence, recovery and limits

Every event is an immutable, numbered JSON file containing its previous-event hash and SHA-256 content digest. An independently replaced head file records the committed sequence. Writes use a unique file, file `fsync`, atomic rename, and directory `fsync` where supported. An interruption between an event rename and head replacement leaves a verifiable suffix; recovery adopts it conservatively. It never rolls it back to free a used seed. Invalid hashes, missing sequences, impossible transitions, changed manifests, or a head referring to a missing tail fail closed.

A writer holds an exclusive `.writer.lock`. Acquisitions and dead-writer recovery are serialized through a short-lived `.acquire.lock` so two recovery processes cannot delete each other's new writer locks. Recovery requires explicit `recoverDeadWriter: true`, the same hostname, and a PID proven absent by the operating system. A live, reused, remote, inaccessible, or malformed owner cannot be automatically evicted. A process that crashes during acquisition can leave the acquisition gate behind; this intentionally fails closed and requires an operator to verify that no acquisition is live before repairing that gate. The library never treats elapsed wall time as permission to steal a lock.

File synchronization cannot prove physical power-loss durability on every filesystem. In particular, Windows may not expose directory `fsync` through Node; the capability is reported rather than claimed. Unknown I/O failures poison the open instance, which must be closed and reopened. Recovery tests exercise abrupt runner exit and interrupted head replacement, not a physical power cut.

Hash chains and the head detect corruption and partial edits. They do **not** prevent an administrator from recomputing all hashes or restoring both the directory and its local head to an earlier backup. Supply an independently retained `expectedAnchor` to detect rewriting or rollback through that trusted point. These receipts are not secret cryptographic keys. No local-only mechanism can detect the coordinated rollback of every copy of its own evidence. Registry files also contain seed ranges for recovery; isolation and OS access control must prevent the creature from reading runner files. “Node-only” and API summaries are architectural boundaries, not a hostile-code sandbox.

## Validation

`tests/assays-statistics.test.ts` checks the published corn example, all 32 assignments of a tied-rank fixture, zero handling, directional symmetry, the exact 120-pair tail, Holm behavior, exact median coverage, margin boundaries, invalid inputs, and floating-point extremes. Power checks include hand-derived all-success/two-extreme rejection regions, a separately supplied row of Pascal's triangle, direction reversal, family error budgets, first-sufficient sample selection, and explicit insufficient-at-120 outcomes.

`tests/assays-seeds.test.ts` uses temporary directories to verify partition boundaries, nonoverlap, reuse rejection for every outcome, two-process writer exclusion, abrupt-exit recovery, ordinary unfinished-attempt recovery, interrupted-head adoption, corrupted/deleted events, manifest mutation, trusted-anchor rollback detection, and invalid declarations. These records do not consume or qualify actual project held-out experiments.
