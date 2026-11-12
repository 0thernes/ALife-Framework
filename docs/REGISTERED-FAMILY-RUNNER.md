# Registered complete-family runner

The Node-only runner connects the complete-family evaluator to the existing protected seed registry. It captures executable sources, retains exact planning artifacts, starts a separate single-primary attempt for each checklist item, and archives the complete family decision before finalizing any attempt. It does not qualify a model, calculate power, or increment suite/milestone counts. Its tests use temporary synthetic specifications and disposable registries; no project-held-out blocks were consumed while developing it.

The implementation is in `scripts/registered-family-capture.ts`, `scripts/registered-family-child.ts`, and `scripts/registered-family-runner.ts`. The existing `SeedRegistry` and `frozenExperiment` contracts are unchanged.

## Preparation and exact inputs

`captureRegisteredFamily({root, entrypoint})` creates a new run directory under `artifacts/registered-families/<uuid>`. It captures `src`, `scripts`, `kernels`, `public`, `spec`, the optional `docs` tree and `index.html`, and the package/lock/TypeScript/Vite configuration files. Documentation is captured when present because runtime UI modules import its source-scope JSON; `index.html` is the Vite browser entrypoint. Older synthetic fixtures can omit those inputs. Nested `target`, `node_modules` and `.git` directories are excluded. Symbolic links and unsupported filesystem entries reject. Resolved paths are compared case-insensitively only on Windows; other platforms retain case-sensitive comparisons. Each input has its relative path, byte length and SHA-256 in an inventory; empty directories are retained. The source digest binds the complete sorted input and directory inventory.

The capture contains two copies of source content: executable files in `source/` and original content-addressed bytes in `blobs/`. The exact `capture.json` bytes are also copied into the registration directory and both copies are checked throughout execution. Even a whitespace-only change or deletion of the original capture manifest invalidates the run. A child that persistently changes its executable copy invalidates the run, while the original bytes remain available for review. The capture is sequential, not an atomic snapshot of the live development tree. Coherence remains an explicit review/test responsibility. Later live-tree edits do not affect the copied execution.

The caller prepares a `FamilyPlan` whose `executableSourceSha256` is the returned capture digest. This happens before registration or seed exposure. The plan's separate `preregistrationSha256` identifies the original protocol artifact; it is not a circular hash of the plan containing that field. The runner then accepts:

```ts
const capture = await captureRegisteredFamily({
  root: projectRoot,
  entrypoint: 'scripts/my-registered-assay.ts',
});
// Prepare/review plan bytes against capture.sourceDigest before proceeding.
const result = await runRegisteredFamily(capture, {
  registry,                 // Caller-owned exclusive SeedRegistry instance.
  planBytes,
  configurationBytes,      // Exact JSON bytes; hash must match the plan.
  preregistrationBytes,    // Exact original protocol bytes.
  powerArtifacts,          // One exact referenced envelope per item.
  timeoutMs: 300000,       // Per child, bounded to100–3,600,000ms.
  signal,                  // Optional AbortSignal.
});
```

No default project registry path or automatic run command is provided. A caller must choose the registry explicitly. A completed or failed capture cannot be rerun: exclusive creation of its retained `run.lock` prevents reuse. The caller retains registry ownership and closes it after completion/error. A new attempt requires a newly captured and registered run and new blocks; it cannot reuse exposed seeds.

Before touching the registry, the runner copies caller-provided bytes, retains the complete plan/configuration/protocol/power files, validates their declared hashes, checks every power envelope's schema and design fields against its item, and executes the captured evaluator's preflight. Preflight verifies the pinned specification against its captured source manifest and validates the complete source-family roster, mandatory controls, minimum sample sizes, units and statistical design. A declared power lower bound below its declared target rejects before reservation. Primary declaration strings must also fit the existing registry's bounds.

A power file has schema `alife-power-declaration/v1`, its `itemId`, the declaration's `method`, `assumptions`, `pairs`, `familySize`, `perContrastAlpha`, `powerLowerBound`, and `targetPower`, plus an `evidence` value holding supporting material. Its exact byte digest must equal `item.power.receiptSha256`. This envelope establishes artifact identity and design agreement. It does **not** establish that the supplied power calculation or evidence is valid. Every registration/result records `powerValidity: 'externally-unverified'`.

## Protected sequence and complete-family result

1. Retain the source capture, all artifacts, captured preflight result, and complete registration receipt before reservation or seed exposure.
2. Reserve one disjoint block per item. A reservation exposes no seed values through the registry API.
3. Immediately before each child, verify executable sources, original blobs, exact capture-manifest bytes and retained registration artifacts. Then durably begin that item's single-primary attempt before receiving its seeds. The attempt points to the full registration receipt, source digest, configuration digest and one declared primary contrast. Lower-is-better directional primaries map to the registry's `less` direction.
4. Retain the explicit `pairId → seed` assignments and begin receipt. Supply only that item's assignments to a new captured child process. Keep all begun attempts open while later items run.
5. Retain each complete bounded child stdout/stderr and outcome. Missing data remain missing. Duplicate/unknown/malformed observation data invalidate the entire item's output; no selected subset is salvaged. Child failures produce missing data for that item in the full family.
6. Run the captured full-family evaluator with every successfully validated observation. Keep the complete original family size for composite intersection-union/ Holm correction. A persistent source/artifact change stops future exposure and invalidates evaluation; remaining reservations stay unbegun. Abort also stops later exposure.
7. Archive the complete family result **before** the first registry finalization. Only a complete `criteria-met` family can produce registry `pass`/accepted states, and these mean statistical status only. If the family is `criteria-not-met`, all consumed blocks finalize `fail`; if it is incomplete, aborted or invalidated, all consumed blocks finalize `inconclusive`. This applies even when some individual items met their criteria; their individual results remain visible in the family receipt.

If final evidence archiving fails, the runner does not accept or retire attempts without that complete receipt. It records a failure where storage permits and leaves open attempts consumed. The existing registry retires unfinished attempts on its next open, including recovery after a proven-dead runner process. Unbegun reservations remain reserved. If the runner crashes during finalization, already finalized records remain bound to the archived decision and unfinished records retire on recovery. Recovery never retries an exposed block or silently finishes acceptance.

Evidence files are created exclusively or content addressed, with file fsync before completion. Directory fsync remains dependent on host support, as in the existing evidence store/registry. Process-crash tests are not a claim about every power-loss/filesystem failure mode. Disk failure can also prevent the failure receipt itself from being written; open attempts still remain consumed in the registry journal if its durable begin event survived.

## Captured assay protocol and containment limits

The direct captured entrypoint exports `runRegisteredItem(request)`. The request contains `schema: 'alife-registered-item/v1'`, family ID, the complete item plan, that item's ordered assignments and parsed configuration. It returns one `ItemObservation` with the same item ID. Every arm of each pair must be generated under the assigned seed and declared conditions; the runner validates shape and identity but cannot prove an assay actually used its inputs honestly. The assay should write diagnostic logs to stderr; stdout is reserved for the bootstrap's JSON protocol.

The bootstrap, validator/evaluator and assay code all execute from the captured tree. Synchronous Node module hooks reject non-builtin imports outside the captured inventory and verify each imported file's retained digest. Shared installed `node_modules`, data-URL modules and uncaptured generated modules are not supported. `NODE_OPTIONS` and `NODE_PATH` are removed from the child environment to prevent unrelated inherited Node loader settings. Node builtins remain available. This uses Node's [synchronous module customization hooks](https://nodejs.org/api/module.html#moduleregisterhooksoptions), tested on the installed Node25 runtime.

This is cooperative import containment, **not an OS security sandbox**. A malicious child still has Node builtin capabilities and host process privileges; it could read other files, use network access, evaluate strings, start another process, attempt to replace hooks, or modify and restore data between checks. These behaviors need separately reviewed assay code and an external isolation/custody boundary. The hash checks detect persistent changes, not arbitrary transient edit-and-restore attacks. No cryptographic seed secrecy against the administrator is claimed. Each child receives one item's assignments, but host filesystem access is not technically isolated from other runner artifacts.

Each child has a wall-clock timeout and stdout/stderr each have a16MiB retained limit; exceeding a limit kills the direct child and marks its output incomplete/invalid. Input JSON is bounded to64MiB. The timeout/abort kills the direct child, not an independently spawned process tree. A sudden parent crash can leave its child running until that child's own bounded work completes or an external supervisor terminates it. The registry nonetheless burns its begun block. Host Node/V8/OS identity is recorded, but the executable binary and OS are not included in the source digest; independent runtime/hardware qualification remains necessary.

## Tests and current scope

```powershell
node --test tests/registered-family.test.ts
npx tsc --noEmit
```

The synthetic tests cover frozen execution despite live edits; exact retained artifacts; separate nonoverlapping assignments; begin-before-finalize event order; complete-family failure burning individually successful blocks; invalid duplicate output; persistent source changes stopping further exposure; original source retention; configuration/power/underpower preflight rejection; uncaptured imports; abort; unavailable final evidence storage; and real runner subprocess crash recovery. These tests establish runner contracts on temporary fixtures. They are not held-out evidence for any creature capability or proof that any scientific prerequisite has been met.
