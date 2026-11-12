# Runtime organ adapter review

Reviewed `src/biology/runtime-organs.ts`, its original tests, and the owning JavaScript/WASM runtime, ledger, metabolism, and chemistry code. This review concerns the outside-tick laboratory inspection/command interface for eight currently implemented mechanisms. It does not establish a full anatomical organ graph, compartment-specific ATP accounts, biological validation, or hardware isolation.

Three concrete findings were reproduced and corrected by the source owner:

| Finding | Original behavior | Verified correction |
| --- | --- | --- |
| Rejected nutrient command corrupted dead state | After ordinary fasting death, a 0.02 kJ stimulus moved patch energy into the dead gut. Post-validation threw, but patch/gut remained changed and the runtime stayed invalid. Both numerical backends reproduced this. A live post-validation rejection likewise left the transfer applied. | Positive nutrient stimulation rejects death before mutation. Failed transfers/post-validation restore exact patch/gut pool values and both compensation slots, rather than attempting an inverse floating-point transfer. |
| Omitted unit bypassed typed writes | `writeState(..., undefined)` and `stimulate(..., undefined)` bypassed the optional private port check. A controller setpoint and gut bolus accepted untyped mutation at runtime despite TypeScript signatures. | Public mutating methods require exact equality with the port's unit, including rejection of missing/undefined units before mutation. |
| Raw chemistry amounts were labeled moiety totals | `substrateMoieties`, `membraneMoieties`, and `monomerMoieties` returned unweighted species amounts. Their conserved-moiety weights are respectively 5, 2, and 2. | Raw inventory ports now use `substrateAmount`, `membraneAmount`, and `monomerAmount`, with synthetic dimensionless units. Couplings remain endpoint descriptors, not stoichiometric transport equations. |

Additional checks confirmed that scalar controller commands restore the changed authoritative bio slot when post-validation fails; all energy ports read compensated ledger values and remain read-only; controller bounds and units are enforced; the handling-only sham does not modify state; the existing single active lesion selector is shared consistently across adapters; and a lesion command now validates existing runtime state before changing that selector.

`tests/biology-runtime-organs-review.test.ts` contains eight review regressions. The original `tests/biology-runtime-organs.test.ts` contains three additional tests. The combined **11/11 passed**, and `npx tsc --noEmit` passed after the corrections. Reproduce with:

```powershell
node --test tests/biology-runtime-organs.test.ts tests/biology-runtime-organs-review.test.ts
npx tsc --noEmit
```

The review tests exercise normal mortality and rejected nutrient commands independently on JavaScript and compiled WASM; exact compensated rollback after a live validation rejection; omitted/mismatched unit rejection; chemistry amount naming; validation before lesion mutation; and all eight adapters' ports, coupling units, lesion selector changes, checkpoint restoration, and continued cross-backend byte parity. The original intervention test also checks the same nutrient/controller/satiation commands through 120,000 ticks.

The callback boundary remains cooperative: `validate()` must be read-only with respect to authoritative state, and `setLesion()` must be atomic on failure. The supplied runtime implementations meet those assumptions for their accepted inputs. Arbitrary callbacks that mutate unrelated state and then throw are not sandboxed or generally rolled back by this adapter. Direct same-process access to the underlying buffers also bypasses the command API. This review does not expand those guarantees.

Browser integration and its receipts are owned separately. Passing these numerical/command fixtures does not establish all-tab browser behavior, arbitrary simultaneous multi-lesion support, physical chemical units, or completion of the broader source milestones. No additional material defect was found in the reviewed scope after the fixes.
