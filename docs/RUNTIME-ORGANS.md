# Typed commands and observations on actual physiology

`createFoundationOrgans(runtime)` binds eight adapters to either the JavaScript reference or the compiled WASM runtime. The adapters implement parts, couplings, reads, writes, stimuli, lesion, sham and metrics against actual runtime state. They do not maintain a second copy of organism state. Commands and inspection execute outside the numerical tick.

Energy ports read the compensated ledger through `ledger.value`, rather than exposing only its raw sum. Direct energy writes are forbidden. A positive digestion/gut stimulus transfers existing patch energy into the gut and is donor-limited. It cannot create energy or stimulate dead physiology. If post-validation rejects the transfer, both affected pool values and both compensation values are restored exactly.

Controller commands can change `bloodSetpoint` within 0.005–0.08 kJ and `basalMultiplier` within 0.1–10. These are illustrative laboratory bounds, not biological calibration. Writes require the exact unit tag, a finite value, a valid starting state and post-validation. A rejected scalar command restores the previous authoritative value. Other physiological observations remain read-only. Normalized signals and synthetic species amounts use unit `1`; species amounts are not mislabeled as conserved weighted moiety totals. Coupling descriptors show existing dependencies, not replacement stoichiometric equations.

The foundation exposes one active lesion selector at a time. Applying another mechanism replaces the selector; clearing a different adapter does not erase the current lesion. Adapter metrics always read the authoritative selector, so external valid interventions and checkpoint restoration do not leave stale mask copies. `shamLesion(0)` performs validation without changing state; it is a handling-only sham, not a size-matched anatomical lesion.

The runtime contract requires a read-only validator and an atomic authoritative lesion setter. The built-in JavaScript and compiled WASM runtimes satisfy this cooperative interface. This is not protection against malicious same-realm callbacks or direct external writes to public arrays. The generic structural/lesion mask adapter remains separate from this eight-mechanism biochemical selection surface.

The worker now routes organ writes and nutrient stimuli through these adapters. The Physiology panel exposes blood target, basal demand and bolus controls. Its intervention values persist in `.alifebin` state. Worker reset and restore construct adapters for the new runtime. The no-cosmetic-parts sweep also uses the same adapter lesion entry point.

Verification covers all eight mechanisms, exact units including missing tags, compensated observations, forbidden energy writes, invalid-input state preservation, normal-death rejection in both backends, exact rollback after injected post-validation failures, snapshot reconstruction, and JavaScript/WASM continuation under matching typed interventions. Actual Chrome commands followed by 10,000 ticks match the Node canonical checkpoint.

Broader multi-organ routing, anatomical masks and size-matched sham design, all substrate adapters, and complete protected causal qualification remain open.
