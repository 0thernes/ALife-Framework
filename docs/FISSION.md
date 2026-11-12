# Conserving chemoton fission

`FissionTransaction.divide(mother, daughter)` performs a real two-cell state operation. The supplied mother becomes one offspring and an independently allocated empty daughter slot becomes the other. Both can continue through the existing `Metabolism.step()` implementation. This is chemical/physiological partition; it does not split a spatial soft-body mesh or create a colony scheduler.

## Admission and transaction

The mother must pass energy and physiology validation, be alive, have both the last-step readiness flag and current readiness predicate, and carry valid division/generation counters. The daughter must have an initialized **zero-energy** ledger and completely empty physiology state; calling the ordinary populated `Metabolism.initialize()` for that slot is incorrect. Mother and daughter must have independent backing storage.

`FissionTransaction` allocates two scratch bodies and a reusable receipt at construction. Successful division uses those existing arrays:

1. Copy both inputs into staging views.
2. Debit 0.001 kJ of maternal ATP into the maternal/world heat sink.
3. Transfer half of each organism energy account—gut through elastic—from mother to child. The mother records explicit exports and the child records matching imports. Patch stock, existing detritus, and prior heat remain with the mother/world account.
4. Partition intracellular precursor and all active chemical species equally. External precursor stock and prior waste are not copied. The mother records the transferred moieties as exports; the daughter begins with zero baseline and explicit matching imports.
5. Recompute chemical energy caches, halve glycogen and the amount-valued control rails, scale blood setpoint and basal load with the split, and reset newborn elapsed/fasting/hypoglycemia observation counters. Intensive hormonal signals and preexisting damage are inherited. Initial tissue is the newborn's actual transferred tissue. This simple size scaling does not establish allometric ontogeny.
6. Reset completed-template extent for the new cell cycle and clear readiness. Increment the continuing slot's completed-division count only for this completed transaction; start the new slot at zero local divisions. Both offspring receive the next generation number.
7. Validate each individual energy/mass ledger, joint energy/mass totals, chemical viability, and minimum newborn tissue, ATP, and blood reserves. Commit only after those checks succeed.

If staging fails—for example, a mother has exactly the fission cost but cannot leave ATP for either offspring—both input bodies remain byte-for-byte unchanged. The readiness predicate is necessary but the transaction's reserve checks remain authoritative. The operation does not fabricate reserves to make a candidate divide.

This is an exception-safe single-writer transaction, not a hardware-atomic multi-buffer instruction. The owner must publish observer snapshots only after both commits. The returned receipt is reused by the transaction object; an observer or offline assay must copy it before the next division if it wants to retain it.

## State and resource boundary

All authoritative outcome state remains in the body arrays. `bio[58]` stores completed divisions of the continuing slot and `bio[59]` stores generation. Those slots were reserved in snapshot schema 2; no numerical chemistry or metabolic stepping code changed to add this operation.

The daughter receives no free patch, precursor environment, heat sink balance, or waste inventory. In the pilot it receives **no food contact** after birth and survives, or fails to survive, on transferred reserves. Connecting newborns to a shared world resource service remains a separate integration task. Each ledger's import/export records permit its own closure, while the joint mother-plus-daughter check ensures the internal transfer has not created energy or moieties.

The fission workspace and empty daughter capacity must be included in eventual complete runtime memory accounting. Reusable success-path staging avoids introducing arrays at each operation, but an allocation qualification covering births is still separate from the ordinary tick profiler.

## Executable practice experiment

Run `node scripts/pilot-fission.ts 24` for the registered practice protocol in `FISSION_PILOT_PROTOCOL`. The default sample is practice seeds 100–123; locked held-out seeds are rejected. Each seed supplies a basal-load multiplier in `[0.9, 1.1]` and an independently keyed, once-per-second contact stream with 0.88 access probability. The intact and A/T/template-knockout arms share those nuisance conditions.

Each arm starts with the same finite 1 kJ budget and finite chemical precursor stock. The first eligible boundary triggers exactly one actual division attempt. The case then observes the daughter for 50 seconds without copied resources. A rejected attempt, death, or absence of fission by 2,000 seconds remains a failure outcome; the assay does not refill resources or replace failed cases. It records individual and joint energy/moiety residuals, the real transaction receipt, division time, and offspring survival.

The three preregistered diagnostic contrasts compare successful living daughters in intact versus each knockout arm. The report includes within-pair dominance and Holm-adjusted exact signed-rank diagnostics. These are labeled an **unqualified practice pilot**: synthetic assumptions, prospective power, an appropriate statistical null, anatomical sham controls, held-out validation, spatial fission, and repeated-generation persistence remain additional requirements.

`evidenceRun()` fingerprints source before and after the complete measurement, retains exceptions, and marks concurrent source changes as invalidating the run. Receipts are published through the immutable evidence history as well as `artifacts/fission-pilot.json`; a later run does not erase a failed or invalidated record.

## Tests

`tests/biology-fission.test.ts` verifies actual cost and transfer, two continuing living cells, no duplicated environmental resources, reset readiness, division counters, empty-destination enforcement, no changes on rejected requests, rollback after a staged reserve failure, and replay from state arrays. `tests/biology-fission-pilot.test.ts` exercises a smaller actual paired practice experiment and checks seed restrictions. The broader chemistry/metabolism suites continue to validate the same integrated numerical model.
