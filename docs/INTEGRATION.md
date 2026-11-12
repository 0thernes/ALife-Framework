# Physiology integration: measured improvement, remaining failures

The original 50 ms sequential physiology update has a real integration error, including a false-survival result under a conservative stress load. Bounded 10 ms subcycling reduces the error and preserves the observed death event in this challenge. It does **not** yet satisfy all component accuracy budgets. M005 remains open. No held-out seeds were used in this work.

The v3 source requires measured speed of at least 5× and a 2× step-halving error below 1%, together with integer-divided gears, held states and conservative flux handoffs. M005 and HW10 do not supply an error norm, component units, absolute tolerances, or an event-time rule. The original benchmark's maximum pointwise relative error over every BIO/CHEM value is an additional implementation choice. Its failures must remain in evidence; interpreting them requires distinguishing ill-conditioned ratios from actual model error.

## What the diagnosis found

`node scripts/diagnose-integration.ts` copies the six executed source modules into a content-addressed sandbox before importing them. The measured model source digest for the results below is `141c7dbcbadf71043b00985b40542803cf3f9f02a79add1c8163c21755effa3b`. The captured bytes live under `artifacts/history/integration-sources/<digest>/`; immutable report copies live under `artifacts/history/integration-diagnosis/`. The convenient latest copy is `artifacts/integration-diagnosis.json`.

The experiment uses practice seeds 442–448 for 60 simulated seconds of fed/contact-variable behavior, and seeds 442/446 for 90 seconds of synthetic stress. Contact is held for one second, with the same addressed Philox inputs at every resolution. The stress removes contact at 10 seconds and transfers up to 0.003 kJ/s from blood to heat **before each microstep**. This is a numerical challenge, not a calibrated physiological assay. All named pool, BIO and CHEM values are recorded every second; alive/phase/readiness transitions are recorded on the microstep clock. Energy and conserved-moiety invariants are also checked.

The following chemical diagnostic is the largest absolute trajectory difference divided by that chemical observable's reference-trajectory peak. This is useful for diagnosing convergence, but its data-dependent scale is **not** the registered acceptance norm. The reference is a 0.5 ms integration. Values are maxima over each scenario's practice seeds.

| Microstep | Fed chemical peak-normalized error | Stress chemical peak-normalized error | Stress capped-TTC absolute error | Stress event sequence |
|---|---:|---:|---:|---|
| 50 ms, original | 2.5413% | 172.0145% over 90 s | 0.54268 s | Wrong: missing death |
| 25 ms | 1.2576% | 1.3460% | 0.26828 s | Matches |
| 10 ms, new production microstep | 0.4876% | 0.5217% | 0.10395 s | Matches |
| 8.333… ms, halved outer schedule | 0.4020% | 0.4301% | 0.08570 s | Matches |
| 5 ms | 0.2309% | 0.2471% | 0.04922 s | Matches |

Before death separates the trajectories, the original 50 ms stress chemical error is about 2.72%. The 172% full-run error reflects the subsequent live/dead divergence and must not be omitted by shortening the run. In seed 442, the original 50 ms run is still alive at 90 s with blood energy `8.2188e-5 kJ`; the 0.5 ms reference dies at 65.982 s, and the 10 ms run dies at 66.000 s. In seed 446 these death times are 65.963 s and 65.980 s. The original coarse run again remains alive.

This failure has a concrete mechanism. The external donor-limited drain is applied before mobilization/refill. A coarse step leaves an O(h) residual blood inventory after refill. At 50 ms that residual stays above the model's `5e-5 kJ` damage threshold; finer steps fall below it and accumulate irreversible damage. Conservation alone cannot detect this failure: maximum measured relative energy residual across the diagnosis is `1.11e-16`, and maximum moiety residual is `4.25e-14`.

The 0.5 ms reference was checked against 0.25 ms for seed 442 in each scenario. Maximum chemical peak-normalized differences were 0.01275% fed and 0.01365% stressed; maximum stress capped-TTC difference was 0.00271 s. This supports using 0.5 ms as a much finer comparator for these cases, not as an exact solution or a proof for every regime.

The error reduction is approximately first order. Chemistry processes the reaction chain in reverse order, deliberately holding newly produced intermediates until the next step. It mixes backward-Euler-like individual depletions, explicit production, and ordered donor limits. Positivity and exact stoichiometric accounting are useful properties, but do not remove this splitting error.

## Why raw relative error is insufficient by itself

The old full-state comparison contains three distinct kinds of failure:

* A fed blood-slope observation is approximately `-5.84e-9 kJ/s` in the fine run versus `+5.82e-6 kJ/s` in the original coarse run. Dividing by the tiny reference gives about 998× relative error. The absolute slope error and its integrated predictive effect must also be reported.
* TTC may be thousands of seconds in one run and the `1e6 s` sentinel in another. Both are outside the implemented 30 s anticipation horizon. Their numerical ratio does not describe the current control difference. Active-horizon TTC still needs a strict error budget and an intervention that actually reaches that horizon.
* Phase codes, Boolean readiness and alive flags are categories. Division by code zero has no physical interpretation. Transition identity, ordering and timing are the appropriate comparisons. The false-survival result above is a hard failure under that comparison.

These observations do not excuse the original chemical error. A2–A5 trajectory errors around 2.5% and the coarse/fine survival disagreement remain meaningful failures even after the singular ratios are removed. Likewise, a large reference-peak scale can hide relative errors in early intermediates. Both diagnostic scales are retained; neither may replace a justified prospective component contract after observing a failure.

## Implemented bounded integrator

`src/biology/integrator.ts` exports `PhysiologyIntegrator`, `PHYSIOLOGY_INTEGRATOR_VERSION`, the 0.5 ms time quantum, and explicit outer/substep bounds.

`stepTicks(outerTicks, foodAvailable)` accepts an integer 1–2000 base ticks. It computes

```
n = ceil(outerTicks / 20)
h = outerTicks * 0.0005 / n
```

and makes exactly `n` existing `Metabolism.step(h, foodAvailable)` calls. `step(seconds, foodAvailable)` is a convenience API that first validates an integer base-clock interval. Invalid inputs fail before any numerical write. The maximum is 100 microsteps for a one-second outer interval. The production 50 ms gear uses five 10 ms steps; the halved 25 ms gear uses three 8.333… ms steps. The latter deliberately changes the microgrid rather than silently repeating the identical 10 ms grid.

The wrapper has no mutable clock, residual, adaptive history, or accumulator. All evolving state remains in the existing arena. Food/contact is held throughout the outer interval. Conservation and byte-for-byte continuation after restoring arena bytes are tested. JavaScript `Simulation` now invokes this wrapper at the 100-tick gear. The coordinated Rust port uses the same five 10 ms calls, and snapshot schema 3 distinguishes the changed numerical dynamics from schema 2.

Subcycling reduces first-order error; it does not make the integrator second order, symplectic, or qualified. The diagnostic 10 ms versus 8.333… ms microgrid comparison has maximum chemical peak-normalized differences of 0.08521% fed and 0.09122% stressed, with matching death sequences. These averages over each observable's full trajectory peak still do not imply componentwise accuracy at every observation.

## Fixed component contract and actual benchmark

`src/assays/convergence.ts` exports `evaluateConvergence(reference, candidate, contract)` and its trace/contract types. It requires a named complete contract, finite observations, matching strictly increasing clocks beginning at tick zero, and full transition logs for event variables. Transition logs must explain the sampled categorical states. No observable can be omitted. It returns both raw absolute/pointwise-relative discrepancies and the proposed component budgets; the returned result expressly does not establish a milestone qualification.

`src/assays/integration-contract.ts` supplies `foundation-component-units-proposal/v1`. It was fixed and archived before the new practice benchmark, after the exploratory diagnosis. This is prospective relative to that measurement, **not** independent validation of a norm selected without prior data. The contract is an engineering proposal that needs review before any held-out qualification.

For continuous states, the tested component ratio is

```
abs(candidate - reference)
----------------------------------------------
absoluteTolerance + 0.01 * max(abs(candidate), abs(reference))
```

Every component must stay within its budget; no averaging can dilute an outlier. Component-specific absolute tolerances are standard for mixed-unit ODE systems, although this maximum-component trajectory check is stricter than an integrator's weighted RMS local-error test. [SUNDIALS CVODE tolerance documentation](https://sundials.readthedocs.io/en/v7.2.1/cvode/Usage/index.html) describes scalar relative plus component-specific absolute tolerances; it does not validate this model's chosen tolerances.

| Observable class | Absolute allowance | Relative allowance / additional requirement |
|---|---:|---|
| Energy pools and energy subinventories | `1e-8 kJ` | 1%; alive/phase events also constrained |
| Dimensionless signals | `1e-6` | 1% |
| Synthetic controller rails | `1e-8 kJ s` | 1% |
| Ordinary metabolic energy fluxes | `1e-9 kJ/s` | 1% |
| Blood slope | `(0.01 * 0.04) / 30 = 1.3333e-5 kJ/s` | 1%; additional survival/phase constraints remain mandatory |
| Elapsed/fasting/damage/hypoglycemia durations | `0.0005 s` | 1% |
| Chemical species | `1e-9` abstract species-quantity units | 1%; these are not moles |
| Reaction extent rates | `1e-9` extent units/s | 1% |
| TTC | `0.3 s` after `min(TTC,30 s)` | Preserve uncapped raw error; test active-horizon cases |
| Alive, phase, readiness | `0.05 s` event-time difference | Identical initial category and transition-value sequence |
| Version, lesion mask, initial mass, fixed references | 0 | Exact equality |

The blood-slope allowance budgets a 1% error in the 0.04 kJ setpoint projected over the 30 s horizon. It does not protect the much smaller viability threshold by itself, hence the separate death/event constraints and the stricter blood-energy budget. The `1e-8 kJ` pool floor is 0.02% of the smallest blood damage threshold. The chemical and signal floors are conservative proposed resolutions, not experimentally established irrelevance bounds. Future sensitivity work must justify them without silently enlarging them to match observed failures.

The TTC rule expresses 1% of the actionable horizon, not 1% of an arbitrary infinite-time sentinel. The urgency gain error is the capped-TTC error divided by 30. Under the stress challenge, the original 50 ms capped-TTC error of 0.54268 s would fail the 0.3 s proposal; the 10 ms error of 0.10395 s is smaller. This isolated success cannot qualify all state variables.

`node scripts/benchmark-multirate.ts` archives the proposed protocol before measurements, then records source fingerprints before and after. It separately runs uninstrumented performance trials and fully instrumented numerical trials. The actual wrapper is exercised in both. Instrumented transitions or synthetic stress cannot contribute to the speed ratio. Fine/coarse execution order alternates by seed; common scheduler work and one-second output remain matched.

The first stable-source v3 run measured a median **19.574×** speed ratio on the recorded machine. Its strict fed maximum pointwise relative errors were **194.972×** versus single-rate and **98.519×** under outer-step halving. Component budgets also failed: in fed step-halving, `T_PRECURSOR` reached **1.042×** its allowed budget and `AUTOCATALYSIS_RATE` **1.653×**; versus single-rate these reached approximately **5.746×** and **8.966×**. Stress additionally exposes near-zero blood, rail and proteolysis discrepancies. The benchmark explicitly records `componentBudgetsMet: false`, `localTargetMet: false` and `milestoneQualified: false`. The original v2 failed receipt remains in immutable history.

The physiology pilot also now invokes the production wrapper. Its survival denominator uses `BIO.ELAPSED`, which stops at the death microstep, instead of crediting an entire outer interval when death occurs partway through it. Its new protocol is `foundation-physiology-pilot/v3`; all pilot results remain practice evidence.

## Next integrator work

Further reducing the fixed microstep is a useful convergence check, but may consume the required measured speed margin. A physically principled repair should first define the common continuous model and the observation semantics: instantaneous reaction rate versus interval-average booked flux are different quantities and must not be mixed merely to improve a benchmark.

The next solver should evaluate coupled reaction extents and energy transfers from consistent stage states, preserve each reaction's stoichiometric moiety identity, and book identical extents to the energy ledger. Near donor exhaustion, it must integrate competing withdrawal/refill fluxes together or localize depletion events, instead of treating their artificial within-step ordering as biology. Damage and phase threshold crossings need explicit event tests; low aggregate energy error is insufficient.

A second-order positive conservative method is a candidate, not an unproved drop-in fix. Modified Patankar Runge–Kutta methods have positive/conservative second-order constructions for production–destruction systems. The present multi-reactant network must first be mapped in a way that preserves its stoichiometric and energy constraints. [Kopecz and Meister's order-condition paper](https://arxiv.org/abs/1702.04589) supplies a primary reference; the method's assumptions and conservation claims must be demonstrated for this implementation. Symmetric/Strang splitting would also require suitable subflow accuracy and event treatment; reversing the current ordered updates alone does not establish second-order behavior.

Before any acceptance promotion, rerun the fixed component contract and raw diagnostics across fed, fasting, depletion, near-threshold, lesion and active-TTC regimes; include a finer reference check, full event histories, actual coupled-subsystem timing, invariant preservation, checkpoint replay, and JavaScript/Rust/browser parity. A changed scientific tolerance requires a new versioned rationale and prospective experiment. It must not overwrite the failed result that motivated the change.

## Isolated midpoint candidate and flux-observation experiment

The follow-up candidate is confined to `scripts/experiments/midpoint-chemistry.ts`. Production `Chemistry` and `Metabolism` have not been replaced by it. `node scripts/experiment-integration.ts` captures the executed original sources plus this candidate and the unchanged component contract before running. The recorded candidate source digest is `dd15d547c29db9ddfb762e710ebc70c021f37e06e946d92f5355113f3f080860`.

Each elementary reaction predicts a donor-limited midpoint extent, evaluates its kinetic rate at that intermediate state, then books the final donor-limited extent using the original stoichiometry and original paired energy debits. A forward sequence of half-interval reaction maps is followed by the reversed half-interval sequence. This palindromic composition cancels the leading ordering error in smooth regions. A separate funded chemistry test observes approximately fourfold inventory-error reduction under halving, and lesion tests preserve positivity plus both conserved accounts. Active donor constraints or discontinuities may reduce the method's order; the test is not a theorem for the full organism.

At 10 ms versus the candidate's own 0.5 ms reference, all fed chemical **inventory** components satisfy the existing unit budgets. The original operator had 11 failing chemical components in that comparison. The candidate retains two failures in last-microstep average fluxes: autocatalysis reaches 1.658 times its budget and lipid assembly 1.016 times. Maximum energy residual remains `1.11e-16`; the fine fed candidate's moiety residual is approximately `4.33e-14`.

The remaining flux comparison mixes different physical observation windows: the coarse stored rate averages the final 10 ms, while the fine rate averages the final 0.5 ms. Even an exact evolving flux generally gives different averages over these intervals. The additional command

```
node scripts/experiment-integration.ts --windowed
```

keeps those raw observations and separately measures booked transfers over the **same one-second interval** for both resolutions. It captures the rates before death cleanup, so a final living microstep is included. The unchanged component tolerances then pass for the fed seed-442 trajectory, including its fluxes. This is an explicitly different observation contract, not an enlargement of a tolerance or independent acceptance evidence. It is consistent with validating conservative flux handoffs over a common communication window; a production implementation would need serialized accumulators and declared consumer semantics. The current production stored rates remain unchanged.

Stress still fails. Pre-step drain at 10 ms versus 0.5 ms retains large near-zero blood, controller-rail and proteolysis errors. Post-step and symmetric drain placement also produce failures; for example, a candidate death at 66.010 s versus 65.9825 s straddles the 66 s observation, making an organism-energy jump appear in many continuous components despite a small event-time error. Reordering the drain is therefore not an adequate repair. The immutable experiment keeps all four drain-order cases and 0.25 ms checks.

The next unresolved work is a consistent donor-depletion model: integrate competing blood supply and withdrawal fluxes with a declared allocation rule at zero inventory, localize threshold crossings, and define how discontinuous death/reset states are compared at paired observation times. A continuous-state norm and a separate event-time allowance can otherwise contradict each other around a reset. Any event-aligned comparison must be prospective, retain the raw clock-aligned discrepancies, and never forgive a missing or reordered death. These issues are visible even in fine-reference comparisons, so simply reducing the fixed step is not a complete remedy.

`node scripts/benchmark-experimental-integrator.ts` verifies and imports the captured candidate bytes, then measures the same candidate at 0.5 ms and five 10 ms microsteps per 50 ms outer interval. Five alternating practice-seed pairs gave a median speed ratio of **19.900×**, with individual ratios **17.909–20.515×**. These timing trials contain matched scheduler counters, invariant checks and one-second observations, and no microstep event observer. This shows useful speed margin for the experimental numerical method. It does not establish that its unresolved stress accuracy or full M005 requirements pass.

Evidence remains available as `artifacts/integration-experiment.json`, `artifacts/integration-flux-experiment.json`, and `artifacts/experimental-midpoint-timing.json`, with immutable content-addressed histories. The candidate remains outside production and has no Rust port.
