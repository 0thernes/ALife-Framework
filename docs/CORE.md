# Deterministic bootstrap core

This is an original TypeScript implementation of the v3.0 framework's initial runtime contracts. It is a CPU JavaScript backend. It does not contain a WASM runtime, GPU backend, spiking connectome, or soft-body solver yet. Reserved arrays do not establish those capabilities.

## Arena and clock

`createArena()` creates one non-resizable, aligned ArrayBuffer. Float64 arrays hold the eleven energy pools, their compensation, 64 physiology slots, eight ledger accumulator slots, sixteen world slots, neural voltages, weights, and three coordinates per reserved vertex. Uint32 arrays hold edge endpoints; independent Uint8 masks hold structural existence and reversible lesions. Setup and loading allocate. No helper claiming to be a simulation tick allocates a new arena.

The public bootstrap memory cap is 128 MiB. Dimensions and total size are validated before allocation. This cap is an implementation limit, not a validated hardware-tier capacity result.

The five clock divisors are 1, 10, 100, 2,000, and 120,000 over a 0.5 ms base step. Tick 1 is the first completed interval. `dueGear(0, gear)` is false. Every authoritative tick is a uint32; advancement must stop at 4,294,967,295 rather than wrap (about 24.9 simulated days). A longer-lived clock requires a versioned format/address change. Root simulation owns conservative coupling and state holds.

Buffer stability is not proof of zero JavaScript heap allocation. M001 still needs an allocation profiler across 10,000 warmed ticks; net heap change and GC counts alone are insufficient. M005's fivefold speedup and one-percent step-halving targets require measured, comparable workloads and are not established by integer scheduling tests.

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
| 8 | uint16 snapshot version (1) |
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

`encodeXorDiff(base, target)` groups contiguous changed bytes and stores offset/length/XOR runs. If sparse encoding is larger, it stores the complete target. `applyXorDiff` checks the base checksum, ordered bounds, sizes, and reconstructed target checksum. This handles changed snapshot dimensions as a full payload. A sparse bootstrap test is under 64 KiB; no general checkpoint-size claim is made.

## Optional quantum register

`createQuantumRegister(q)` rejects nonintegers and values outside 0–10 before allocating `2 * 2**q` Float64 values. The result is an interleaved complex state initialized to basis state zero and occupies at most 16 KiB. There is no quantum simulator, gate set, or demonstrated quantum benefit in this bootstrap.

## Verification

Run `node --test tests/core-*.test.ts` with the pinned Node runtime. The core tests cover known-answer RNG behavior, independent integer-product verification, address bounds/isolation, arena layout/masks, gear cadence, numeric approximations, canonical endian replay, corrupt-input rejection, XOR reconstruction/fallback, and quantum allocation caps. Whole-simulation replay, biological claims, allocation profiling, step-halving, and browser observer independence belong to integration validation.
