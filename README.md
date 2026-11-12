# ALife / Genesis Lab

A continuing implementation of the full ALife v3.0 framework: a compiled deterministic simulation kernel, energy- and moiety-conserving physiology, actual chemical fission experiments, and a browser laboratory. The supplied documents define the requirements; they are not implementation evidence.

**Current scope:** M001–M015 have partial implementations. **0 of 825 suite checks, 0 of 100 milestones and 0 of 13 release gates are formally qualified.** The laboratory includes actual two-cell chemical division experiments; an embodied creature, spiking brain, learned policy and persistent reproducing colony remain to be built.

## Run it

Use Node.js 24.12+ (this checkout was developed with Node 25.8.2):

```powershell
npm ci
npm run dev
```

Open <http://127.0.0.1:55173>. The simulation starts paused. Press **Run**, choose a pacing speed, toggle resource access, or lesion an implemented physiological mechanism. The 11 pool balances, A/T/V chemistry, controller rails, satiety and time series come from the simulation worker. Save a `.alifebin` checkpoint and import it to resume the same tick state. Port 55173 is used because this Windows host denies binding to the usual 5173.

```powershell
npm run verify          # typecheck, unit/integration tests, AST policy, production build, headless receipt
npm run headless -- 120000
npm run test:browser    # actual Chrome worker/UI tests; system Chrome must be installed
npm run audit:scope     # full source index and all 17 original document fingerprints
npm run assay:pilot     # paired practice physiology diagnostics (never a promotion)
npm run assay:fission   # real paired chemical fission and daughter-survival experiments
npm run assay:causal    # downstream effects of every implemented lesion-selectable mechanism
npm run assay:frozen -- causal-sweep  # captured executable source; development can continue
npm run benchmark:multirate
npm run profile:allocations
npm run wasm:build      # pinned Rust 1.94.1, wasm32 and LLVM tools required
```

The headless command writes `artifacts/foundation-run.json` and `artifacts/foundation-checkpoint.alifebin`. The JSON receipt pins source hashes, environment, seed, tick count, checkpoint SHA-256, energy residual and replay/observation checks. Generated receipts apply only to the recorded source digest.

## Implemented behavior

- One fixed contiguous typed-array arena reserves neural, synaptic, vertex, physiological and ledger state. Unused brain/mesh capacity is not an active organ.
- Addressed Philox4x32-10 randomness separates exogenous world draws from entity draws and is checked against official reference vectors.
- Five integer gears run at 0.5 ms, 5 ms, 50 ms, 1 s and 60 s. The 50 ms physiology gear uses five bounded 10 ms microsteps; the environment holds its input between 1 s updates. Other gears are infrastructure counters, not implemented body/brain systems.
- Eleven compensated FP64 energy accounts support conservative transfers, explicit inputs/outputs, nonnegative balances and one-way heat/damping sinks. A subtle `2e-11` kJ leak is detected in the 1 kJ bootstrap world.
- An original explicit 20-species network couples a five-step autocatalytic cycle, membrane production and eight-unit template polymers through 32 balanced reactions. It tracks conserved synthetic moieties separately from energy, with ATP-paid assembly and irreversible waste. These quantities do not establish an empirical elemental chemistry model.
- Physiology includes saturating implicit digestion, reserve mobilization, ketone-associated sparing, antithetic controller rails, three satiety timescales, TTC-dependent intake and irreversible mortality returning organism energy to detritus.
- A staged fission transaction creates two continuing cells, partitions energy and intracellular species, pays its ATP cost, and preserves the world resource and waste inventories. The paired command-line experiment exercises this operation; interactive population integration remains in development.
- Versioned little-endian checkpoints capture all authoritative state. XOR checkpoints use a full-snapshot fallback when a sparse representation is larger.
- Eight typed organ adapters bind to the actual JavaScript or WASM runtime. Browser controls edit bounded blood-target and basal-demand parameters or transfer a food bolus conservatively from the patch into the gut; all conditions persist in snapshots. Unit-tagged ports reject incompatible writes and non-finite values. Structural and lesion masks remain separate.
- A dedicated worker owns simulation state. UI telemetry and snapshots allocate outside the numerical tick. Cross-origin-isolated browsers use a SAB seqlock with at most three read attempts; other browsers use exactly two transferable buffers. Slow observations can be skipped without changing the simulation, and the run record reports gaps.
- The browser loads the compiled Rust/WASM FP64 kernel after verifying its build digest. A visible run-record entry reports any fallback to the JavaScript reference. Both backends use the same canonical snapshot format. CPU/WASM capabilities, cross-origin isolation and adapter shader-f16 availability are probed without claiming an implemented GPU simulation.
- A bounded observer governor adjusts chart opportunities using separate five-frame and thirty-frame EMAs, a recovery margin, and thirty-frame dwell. Its browser measurement covers telemetry DOM updates and chart JavaScript work; full paint/GPU timing and hardware qualification remain open. It cannot change simulation ticks.
- A command-line foraging world uses finite spatial food patches, short-range sensing, ATP-funded movement, and TTC-specific search with lesion, sham and simple controls. Earlier search/contact is observed in tuning runs, but a reliable physiological advantage has not been established. This abstract one-dimensional world is separate from the browser organism and a future soft body.
- Offline statistics implement exact tied signed ranks, Holm FWER, paired dominance and median non-inferiority bounds. A persistent held-out registry prevents reuse of consumed seed blocks and retains interrupted/failed attempts. No held-out model promotion has been run.
- FP32 CSR, tiled FP16 CSR and packed int8/int4/ternary graph storage have executable codecs and measured backing-store receipts. Delay, topology and mask costs are included explicitly; the tiny packed payload figures alone are not whole-graph memory costs. These graphs are not yet active creature brains.
- The optional bounded quantum register has coherent gates/measurement and a dephased classical control. It remains separate from organism physiology and checkpoints.
- A typed signal bridge implements decoding, active-row LayerNorm and keyed int8/int4/ternary quantization with conserved ATP bus costs and matched-cost controls. It is an outside-tick foundation utility; active brain and topology integration remain open.
- The Requirements view searches all 2,340 indexed JSON records and three diagram supplements, including the complete 825-item checklist. It loads only when opened, renders at most50 rows at once, and displays actual code mappings with their limits. Reference browsing cannot change simulation state.
- A complete-family evaluator checks source rosters, required control arms, exact primary tests, conjunctive guardrails and prior-floor NI. It preserves the full family when data are missing and separates primary Holm from composite-item Holm. External power receipts and protected execution remain separately required.

## How to read progress

The **Milestones** view includes all 100 requirements from the pinned specification. “Partial” means code exists for some of the contract. It does not mean the source's numerical, statistical, performance or cross-platform acceptance criterion passed. The later stages remain planned.

The model uses small, original, illustrative parameters. Explicit moiety conservation remains distinct from validated elemental mass chemistry. See [biology](docs/BIOLOGY.md), [reaction network](docs/CHEMISTRY.md), [fission](docs/FISSION.md), [core contracts](docs/CORE.md), [acceptance infrastructure](docs/ASSAYS.md), and [implementation decisions](docs/DECISIONS.md).

Additional evidence and implementation notes cover [numerical failures and solver experiments](docs/INTEGRATION.md), [bounded telemetry](docs/TRANSPORT.md), [observer governor](docs/FRAME-GOVERNOR.md), [runtime organ controls](docs/RUNTIME-ORGANS.md), [foraging development](docs/FORAGING-DEVELOPMENT.md), [compact graph storage](docs/CONNECTOME.md), [causal screening](docs/CAUSAL-SWEEP.md), [captured experiments](docs/FROZEN-EXPERIMENTS.md), [optional quantum controls](docs/QUANTUM-REGISTER.md), and [cross-format source defects and diagram supplements](docs/SOURCE-FORMATS.md). The JSON index covers every literal leaf; it does not exhaust the semantic content of the entire package.

The source labels M001–M015 the first playable target, while Stage 2 extends through M020. No automatic stage promotion follows from the first fifteen partial implementations. The complete source requirements remain visible rather than being rewritten to match this prototype.

## Source and evidence layout

| Path | Purpose |
| --- | --- |
| `spec/ALife-Framework-v3.0-Master-Spec.json` | Exact imported master specification |
| `spec/source-manifest.json` | SHA-256 and byte lengths of all 17 supplied documents |
| `src/core/` | Arena, Philox, deterministic math, clock, snapshots, seed/quantum guards |
| `src/biology/` | Compensated energy ledger, physiology and typed adapters |
| `src/simulation.ts` | Authoritative integration and replay boundary |
| `src/worker.ts` | Pacing, commands and telemetry outside the core |
| `src/spec/status.ts` | Explicit implementation versus qualification tracking |
| `tests/` | Engineering verification and regression tests |
| `scripts/` | Source import, AST policy, headless evidence runner |
| `artifacts/` | Generated receipts, checkpoints and browser captures (not tracked) |

## Next acceptance work

1. Complete capacity qualification and independent platform checks beyond Windows Node/Chrome. The compiled-kernel structural audit found no dynamic WASM heap; warmed numerical samples were zero in both hosts. Preserve the measured JS allocation failures and sampling limits.
2. Repair the measured full-state integration sensitivity. The earlier endpoint-only speed/error result does not qualify the expanded chemical and viability trajectories.
3. Integrate the persistent held-out registry with prospectively powered, preregistered multi-arm promotion runners. Keep practice, tuning and protected evaluation separate.
4. Integrate real fission into the authoritative world and qualify chemical-cycle, fasting, clamp and TTC behavior in active regimes. The existing nutrient-rich TTC contrast has zero lift.
5. Complete all remaining M016–M100 mechanisms, 825 suite requirements, 75 substrates, 1,000 compatibility cells, 19 master-center panels and release gates in the supplied files. The complete goal remains active.

Local development introduces no remote services, analytics, API keys or external media. No GitHub publication or deployment is configured.
