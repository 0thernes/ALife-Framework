# ALife / Genesis Lab

A runnable beginning of the ALife v3.0 framework: a deterministic simulation kernel, an energy-conserving physiology prototype, and a browser laboratory. The supplied documents define the requirements; they are not implementation evidence.

**Current scope:** M001–M015 have partial implementations. **0 of 825 suite checks, 0 of 100 milestones and 0 of 13 release gates are formally qualified.** This is a foundation and metabolism laboratory, with no embodied creature, spiking brain, learned policy, reproduction or consciousness claim.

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
```

The headless command writes `artifacts/foundation-run.json` and `artifacts/foundation-checkpoint.alifebin`. The JSON receipt pins source hashes, environment, seed, tick count, checkpoint SHA-256, energy residual and replay/observation checks. Generated receipts apply only to the recorded source digest.

## Implemented behavior

- One fixed contiguous typed-array arena reserves neural, synaptic, vertex, physiological and ledger state. Unused brain/mesh capacity is not an active organ.
- Addressed Philox4x32-10 randomness separates exogenous world draws from entity draws and is checked against official reference vectors.
- Five integer gears run at 0.5 ms, 5 ms, 50 ms, 1 s and 60 s. Chemistry currently runs at 50 ms; the environment holds its input between 1 s updates. Other gears are infrastructure counters, not implemented body/brain systems.
- Eleven compensated FP64 energy accounts support conservative transfers, explicit inputs/outputs, nonnegative balances and one-way heat/damping sinks. A subtle `2e-11` kJ leak is detected in the 1 kJ bootstrap world.
- The original reduced physiology model includes ATP-funded A/T/V synthesis, saturating implicit digestion, reserve mobilization, ketone-associated sparing, antithetic controller rails, three satiety timescales, TTC-dependent intake and irreversible mortality returning organism energy to detritus.
- Versioned little-endian checkpoints capture all authoritative state. XOR checkpoints use a full-snapshot fallback when a sparse representation is larger.
- Unit-tagged organ ports reject incompatible writes and non-finite values. Structural and lesion masks remain separate.
- A dedicated worker owns simulation state. UI telemetry and snapshots allocate outside the tick path. Actual telemetry uses bounded copied messages; SharedArrayBuffer transport is not implemented.

## How to read progress

The **Milestones** view includes all 100 requirements from the pinned specification. “Partial” means code exists for some of the contract. It does not mean the source's numerical, statistical, performance or cross-platform acceptance criterion passed. The later stages remain planned.

The first build intentionally uses small, original, illustrative model parameters. It is an energy-conserving compartment model, not a validated biochemical organism. In particular, energy units cannot prove elemental mass balance. See [biology model and limits](docs/BIOLOGY.md), [core contracts](docs/CORE.md), [UI behavior](docs/UI.md), and [implementation decisions](docs/DECISIONS.md).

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

1. Profile post-warmup allocations across 10,000 ticks and add the fixed-memory WASM backend before claiming M001.
2. Test replay and deterministic arithmetic in independently launched browser/OS environments; benchmark multirate against a meaningful single-rate reference and perform step halving.
3. Complete the persistent held-out seed registry, burn-on-fail lifecycle, preregistered multi-arm assays and power/multiplicity analysis. The current UI cannot consume held-out seeds.
4. Replace the reduced A/T/V inventories with explicit reaction/polymer stoichiometry and division, then qualify the fasting, clamp and TTC claims against the specified controls.
5. Once prerequisite gates pass, implement M016–M020 and the soft-body/sensory stage. The browser's diagrams are instrumentation, not a substitute for that body.

Local development introduces no remote services, analytics, API keys or external media. No GitHub publication or deployment is configured.
