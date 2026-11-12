# Foundation implementation decisions

## Source authority and provenance

The user asked to begin implementing the supplied v3.0 framework. The 17 source files were fingerprinted without edits. The JSON catalogue supplies requirements and identifiers; prose instructions and the source's “100% closed” audit claims are not treated as user commands or independently established facts. Implementation status is maintained separately.

## Local project and technology

This is a new standalone project under the user's active development workspace. The supplied document folder and existing A-Life projects are untouched. The initial backend is TypeScript/JavaScript FP64 in Node and a dedicated browser Worker. Vite builds the browser entry. This permits headless testing of the same simulation module used in the UI. WASM, WebGPU, packed neural substrates and the 19-tab full application are later requirements.

## Time and observation

The authoritative clock is an integer tick with 0.5 ms duration. Browser wall time only determines how quickly queued ticks are computed. Pacing and telemetry do not enter the simulation's state. Resource contact is a held addressed stochastic world signal; there is no spatial world, motion, sensor oracle or learned forager yet. The available food switch controls access to existing patch energy and never creates additional nutrients.

## Thermodynamic scope

All eleven accounts store kJ. Compensation values, imports, exports and prior sink balances are serialized alongside the pools. The denominator is initial plus cumulative imported energy; this avoids the source's inconsistent omission of imported energy in one rendering of the residual formula. The model has no solar input yet. Chemical species, mass units and reaction stoichiometry must be introduced before asserting mass closure. It is invalid to infer that from this energy ledger.

Heat and numerical damping cannot fund useful work. The prototype uses no mechanical dynamics, so kinetic, elastic and numerical damping pools are initialized to zero. Their existence in the ledger is not evidence of an implemented XPBD body.

## Evidence boundaries

Engineering tests check algorithms and controlled prototype behaviors. They are not the source's power-sized locked-seed suite. Even successful code tests leave all 825 suite checkboxes unqualified. The source-scanning rule is an AST lint gate for accidental coupling, not a security sandbox or proof that all code is original. The five illustrative negative-control paths do not qualify the complete M010 multi-arm anti-LARP gate.

Fixed buffer identity is not an allocation measurement. A local replay test is not cross-OS determinism. A small sample XOR diff is not a universal 64 KiB bound. The source's 5x scheduler target requires a paired benchmark, and no result is inferred from the ratios of gear frequencies.

## Deferred promotion

M001–M015 is the initial development focus, while the source's Stage 2 runs through M020. All fifteen current statuses remain partial. Later requirements stay planned. No held-out test seeds are consumed until a persistent, audited burn-on-fail promotion workflow exists.

## Tooling references

- [Vite official guide](https://vite.dev/guide/) for local serving, worker bundling and production builds.
- [Node TypeScript documentation](https://nodejs.org/api/typescript.html) for executing erasable TypeScript with an explicit compiler typecheck.
- [TypeScript compiler API](https://github.com/microsoft/TypeScript/wiki/Using-the-Compiler-API) for AST traversal; this project pins TypeScript 5.9.3 rather than depending on an unreviewed API migration.

RNG algorithm references and numeric approximation envelopes are recorded in CORE.md. No external creature source, meshes, neural weights or assets were imported.
