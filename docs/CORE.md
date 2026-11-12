# Deterministic bootstrap core

This implements the v3.0 framework's initial runtime contracts in TypeScript and an original compiled Rust/WASM kernel. `WasmRuntime` executes the current default-shape bootstrap loop, compensated energy ledger, metabolism, explicit chemical reaction network, clock and random addressing inside WASM. `Simulation` remains the JavaScript reference. Separately, the reference arena can use either an ArrayBuffer or fixed WebAssembly.Memory backing; choosing WASM memory alone does not switch arithmetic to compiled WASM. There is no GPU backend, spiking connectome, or soft-body solver yet. Reserved arrays do not establish those capabilities.

## Arena and clock

`createArena(counts, memoryBackend)` creates one fixed, aligned backing store; the default backend is `'js'`. Float64 arrays hold the eleven energy pools, their compensation, 64 physiology slots, eight ledger accumulator slots, sixteen world slots, neural voltages, weights, and three coordinates per reserved vertex. Uint32 arrays hold edge endpoints; independent Uint8 masks hold structural existence and reversible lesions. Setup and loading allocate. No helper claiming to be a simulation tick allocates a new arena.

For `'wasm'`, `initial` and `maximum` page counts are identical and the physical buffer is rounded up to 64 KiB pages. `arena.byteLength` remains the logical, canonical payload size; `arena.allocatedByteLength` reports the physical allocation. Page slack is excluded from snapshots. Compiled memory additionally uses the exported aligned static-arena address as `arena.byteOffset`; serialization subtracts that base from each view offset. Compiler stack and globals are not confused with authoritative arena payload. `arena.wasmMemory` provides the guarded memory, page count, growth-attempt counter, and a buffer-stability check. The guard rejects both positive growth and `grow(0)`, since even zero growth can detach a nonshared memory buffer. Native positive growth is also rejected by the fixed maximum. This is a cooperative runtime contract: hostile code in the same JavaScript realm can call the native prototype directly, and a later stability check detects the detached buffer. It is not a security sandbox. See the [WebAssembly JavaScript API memory semantics](https://webassembly.github.io/spec/js-api/index.html#memories).

The public bootstrap memory cap is 128 MiB. Dimensions and total size are validated before allocation. This cap is an implementation limit, not a validated hardware-tier capacity result.

The five clock divisors are 1, 10, 100, 2,000, and 120,000 over a 0.5 ms base step. Tick 1 is the first completed interval. `dueGear(0, gear)` is false. Every authoritative tick is a uint32; advancement must stop at 4,294,967,295 rather than wrap (about 24.9 simulated days). A longer-lived clock requires a versioned format/address change. Root simulation owns conservative coupling and state holds.

Buffer stability is not proof of zero JavaScript heap allocation. M001 remains unqualified. Real allocation sampling has detected allocations in the numerical JavaScript paths despite zero GC events in the measured interval; see the profiling procedure below. M005's fivefold speedup and one-percent step-halving targets require measured, comparable workloads and are not established by integer scheduling tests.

## Random addressing

The generator uses the published Philox4x32-10 constants and round transformation, with independently written scalar arithmetic. Products use 16-bit limbs for their high halves and `Math.imul` for their low halves. No BigInt is used in runtime code. BigInt appears only in a test oracle that independently verifies multiplication.

Version 1 packs its inputs without hashing or truncation:

| Word | Value and range |
| --- | --- |
| key 0 | seed, uint32 |
| key 1 | version in bits 24–31, domain in bits 16–23, organ in bits 0–15 |
| counter 0 | tick, uint32 |
| counter 1 | entity ID, uint32 |
| counter 2 | purpose, uint32 |
| counter 3 | draw index, uint32 |

Domain 0 is `WORLD_EXOG`, with entity and organ both zero. Domain 1 is `ENTITY_INT`. Caller IDs must remain stable across deletions; compacting or reusing an entity ID would change scientific identity despite correct RNG implementation. Values outside the stated bounds throw. Address packing is injective; the returned 32-bit random values can naturally coincide. This is not a cryptographic generator.

The test suite checks all three official 10-round known-answer vectors and 10,000 ticks of call-order/entity-deletion isolation. The mathematical algorithm comes from [Salmon et al., *Parallel Random Numbers: As Easy as 1, 2, 3* (2011)](https://www.thesalmons.org/john/random123/papers/random123sc11.pdf). Numerical expected values were checked against the authors' [Random123 known-answer data](https://raw.githubusercontent.com/DEShawResearch/random123/main/tests/kat_vectors) on November 11, 2026. No source implementation was copied.

## Deterministic scalar math

Math version 1 supplies `expDet`, `logDet`, and `tanhDet`. Exponential uses ln(2) range reduction and an 18-term fixed Taylor polynomial. Logarithm normalizes binary64's exponent and uses a fixed odd-power series. Both use basic arithmetic and a worker-local eight-byte scratch view, avoiding host `exp`, `log`, `pow`, and `tanh` functions.

These are approximations, not correctly rounded libm replacements. On the tested runtime, a 0.1-spaced grid over [-700, 700] has exponential relative error below 2e-13 and log(exp(x)) absolute error below 3e-13 against host references. Edge cases include subnormals. The tests provide numerical checks, not an exhaustive error proof or cross-engine qualification. Canonical runs should pin code and math version; bit-exact browser/OS parity needs independent execution on those engines.

## Snapshot format

All Float64 and Uint32 values serialize explicitly little-endian. A snapshot contains all authoritative arena arrays and the tick/seed metadata; transient UI state is excluded. Floats must be finite. Padding is zero. Negative zero is preserved. Loading creates fresh memory and checks bounds, dimensions, version, payload length, checksum, finite floats, and canonical padding.

| Header byte offset | Field |
| --- | --- |
| 0 | eight ASCII bytes `ALIFEBIN` |
| 8 | uint16 snapshot/dynamics version (3) |
| 10 | uint16 header length (48) |
| 12 | uint16 math version (1) |
| 14 | uint16 random-address version (1) |
| 16 | uint32 completed tick |
| 20 | uint32 seed |
| 24 / 28 / 32 | uint32 unit / synapse / vertex counts |
| 36 | uint32 arena payload bytes |
| 40 | uint32 CRC32 across header and payload, treating bytes 40–43 as zero |
| 44 | reserved uint32 zero |
| 48 | canonical arena payload |

CRC32 detects accidental corruption; it is not an authenticity check. Run receipts should additionally hash the canonical snapshot with SHA-256. This codec can preserve state only if the simulation stores all authoritative mutable state in its arena or the specified header fields.

Snapshot version 2 added the explicit chemistry schema in physiology slots 28–63. Version 3 preserves that layout but changes the canonical physiology advance from one 50 ms step to five coupled 10 ms microsteps, holding external contact through the interval. Versions 1 and 2 are rejected rather than silently reinterpreting old state or old dynamics. The chemistry state marker remains model version 2. `decodeSnapshot(bytes, { memoryBackend: 'wasm' })` restores the identical logical state in fixed WASM-backed memory; omitting the option selects JavaScript memory. Backend choice is an execution-manifest property and does not change scientific snapshot bytes. Snapshot encoding checks that a WASM buffer has not detached or changed identity.

`encodeXorDiff(base, target)` groups contiguous changed bytes and stores offset/length/XOR runs. If sparse encoding is larger, it stores the complete target. `applyXorDiff` checks the base checksum, ordered bounds, sizes, and reconstructed target checksum. This handles changed snapshot dimensions as a full payload. A sparse bootstrap test is under 64 KiB; no general checkpoint-size claim is made.

## Optional quantum register

`createQuantumRegister(q)` rejects nonintegers and values outside 0–10 before allocating `2 * 2**q` Float64 values. The result is an interleaved complex state initialized to basis state zero and occupies at most 16 KiB. Optional coherent H/X/Y/Z/controlled-X operations, probabilities and measurement now have a separate dephased classical control; see `QUANTUM-REGISTER.md`. These small classical state-vector operations are not integrated into the creature, ledger, canonical snapshot or compiled kernel. No quantum benefit is established.

## Verification

Run `node --test tests/core-*.test.ts` with the pinned Node runtime. The core tests cover known-answer RNG behavior, independent integer-product verification, address bounds/isolation, arena layout/masks, gear cadence, numeric approximations, canonical endian replay, corrupt-input rejection, XOR reconstruction/fallback, and quantum allocation caps. Whole-simulation replay, biological claims, allocation profiling, step-halving, and browser observer independence belong to integration validation.

The additional `core-memory.test.ts` tests fixed native capacity, rejection of `grow(0)` and `grow(1)`, detection of native-prototype bypass, canonical JS/WASM-memory parity, and a 10,000-tick continuation. Setting `ALIFE_BROWSER_MEMORY_TEST=1` enables an actual headless Chrome test, using a temporary local Vite server, that compares Chrome's JavaScript, WASM-memory-only and compiled-WASM paths against a Node reference checkpoint/hash. This has passed for the captured local runtime; it is not a claim about untested engines or operating systems.

## Compiled numerical backend

`kernels/wasm-core` is a dependency-free `no_std` Rust cdylib, pinned to Rust 1.94.1 and `wasm32-unknown-unknown`. Run `node scripts/build-wasm.ts`; the script builds twice into independent target directories, checks matching bytes, and emits `public/wasm/alife-core.wasm` plus its source-hashed build receipt. `llvm-tools-preview` is pinned alongside the compiler so the structural audit uses decoded instructions from LLVM, not an opcode-looking byte search.

The current kernel reserves a fixed 32 KiB stack and one exported 21,936-byte static arena inside a fixed 64 KiB memory. The compiler selects the aligned arena address; JavaScript queries and validates its pointer/length instead of hardcoding an address. Scalar reads/writes cross a small documented unsafe Rust boundary, with checked indexes and no escaping Rust references. The module has no host imports, is synchronous and non-reentrant, and has no allocator or `alloc` crate. Rust call-graph and instruction audits reject indirect calls, recursion, `memory.grow`, `table.grow`, and WASM GC allocation instructions. Build receipts retain the actual decoded function count, maximum direct-call depth, memory limits, static arena bounds, and disassembly hash.

This supports a structural **no dynamic WASM heap** argument for this compiled kernel. It does not prove zero JavaScript host allocation, prove arbitrary untrusted same-realm isolation, or qualify the unimplemented population/connectome capacity required by the full framework.

The stateful ABI exposes initialization, tick/seed metadata, advancement, food/lesion interventions, semantic validation, restore metadata, and static arena bounds. The canonical payload matches the JavaScript layout; unsupported nondefault shapes fail explicitly. All mutable numerical state lives in the arena, except tick/seed serialized in the snapshot header and a restored initialization flag. `new WasmRuntime(module, seed, { seedMode })` and `WasmRuntime.restore(module, bytes, { seedMode })` default to practice mode and require explicit caller selection for tuning/test. The host's persistent promotion runner owns held-out authorization and retirement; raw integer kernel exports are not an authority boundary.

The no-std square root is independently implemented using binary64 significand decomposition and a <=106-bit integer radicand. An integer square root and exact remainder comparison determine nearest rounding; no host import or transcendental library is used. Tests compare exact bits for edge cases and 20,000 deterministic finite patterns. Other parity tests cover all nine lesion selectors across three practice seeds, 200,000 ticks per scenario, cross-backend continuation, and fasting/death beyond two million ticks. Passed parity establishes the current model's implementation agreement, not the biological validity or numerical convergence of that model.

## Allocation evidence

Run `node scripts/profile-allocations.ts` to write `artifacts/allocations/report.json`, raw Chrome-compatible `.heapprofile` files, attributed allocation stacks, and separate GC reports. Use `--output DIRECTORY` to retain multiple experiments. The script captures source SHA-256 hashes before and after the run and rejects a source-changing measurement.

The workload is practice seed 442, 1,000,000 warmup ticks with a still-live metabolism, then exactly 10,000 measured ticks, repeated three times for each of `js`, `wasm-memory`, and `wasm-compute`. Warmup is batched into 1,000 calls of 1,000 ticks to exercise the host wrapper as well as the kernel. Node Inspector samples allocations at a 64-byte average Poisson interval with `includeObjectsCollectedByMajorGC` and `includeObjectsCollectedByMinorGC` requested. A positive control allocates temporary objects, removes all references, forces collection, and verifies that their allocation stack remains in the returned profile. The protocol behavior is described in [Chrome DevTools HeapProfiler.startSampling](https://chromedevtools.github.io/devtools-protocol/tot/HeapProfiler/#method-startSampling).

Every nonzero allocation stack is retained. A sample is attributed to the runtime when its stack contains a project `src/` frame; the rest is explicitly labeled harness or unattributed. Reported bytes are the profiler's sampled estimates, not exact allocation counts. GCProfiler separately records GC events and pause costs around the synchronous advance interval; those counts are not used as an allocation proxy. The report does not infer allocation volume from net heap growth.

Initial experiments are retained in `artifacts/allocations` (100,000 warmup ticks) and `artifacts/allocations-long-warmup` (1,000,000). Both found nonzero allocations attributed mainly to ledger numerical aggregation/validation and metabolism, despite zero observed GC events and zero guarded WASM growth attempts. The raw reports identify the exact source snapshots and runtime. Longer warmup did not remove the finding. Such samples can include runtime boxing and profiling/JIT effects; they still prohibit claiming that this JavaScript path has demonstrated zero allocation. No numerical semantics were weakened or validation disabled to improve the result.

`node scripts/profile-browser-allocations.ts` performs analogous Chrome main-thread measurements against the actual compiled module and JavaScript reference. It retains raw profiles and every attributed stack; it does not confuse the UI worker with the profiled fixture or use a heap-size delta as allocation evidence. Browser GC counts are not measured by this script; Node's separate GCProfiler output remains a distinct measurement.

The first compiled-browser experiment found two zero-sample runs and one 232-byte sample attributed to the JS buffer-stability guard. That evidence remains in `artifacts/allocations-browser-kernel`. Its single large warmup call had warmed the kernel, but barely exercised the wrapper. After warming both boundaries in 1,000 batches, the captured Node and Chrome experiments (`artifacts/allocations-compiled-warmed-boundary` and `artifacts/allocations-browser-warmed-boundary`) showed zero sampled numerical allocations in all three compiled runs, with matching continuation hashes and zero growth attempts. JavaScript controls continued to show nonzero samples. These measurements retain their exact artifact/source snapshots and must be refreshed after numerical changes.

Zero sampled bytes still does not establish exact zero host allocations. The structural WASM argument and empirical Node/Chrome evidence are separate. All reports leave the broader M001 milestone unqualified while full-framework capacities and comprehensive conformance remain outstanding.

The canonical 10 ms subcycling change has separately refreshed evidence in `artifacts/allocations-integrator-v1` and `artifacts/allocations-browser-integrator-v1`. On that captured version-3 binary, all three compiled Node runs and all three compiled Chrome runs again reported zero sampled numerical allocation bytes and zero growth attempts; Node recorded zero GC events for the compiled runs. Both reports confirmed matching continuation hashes across their backends and stable captured sources/artifacts. The JavaScript controls showed nonzero allocations, including two GC events in one Node run. Earlier evidence directories refer to their older numerical versions and are retained as history, not substituted for current-source validation.
