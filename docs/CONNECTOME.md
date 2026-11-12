# Compact synapse storage

This is a storage implementation for the supplied master specification's MEM-3 through MEM-7, HW03/HW04, and the storage prerequisites of M041. It does not implement spiking neurons, event queues, eligibility plasticity, structural rewiring, organ routing, hardware-tier throughput, or the behavioral qualification of those checks. The bootstrap simulation and compiled kernel are unchanged.

The source budget defines two independent one-bit masks per stored edge: structural existence and reversible lesion availability. An edge is enabled only when both bits are one. Restoring a lesion never changes the structural bit. Weight zero is a numerical value and does not itself change either mask.

| Storage | Per-edge/block payload | Additional allocation charged separately |
| --- | --- | --- |
| FP32 CSR | 4-byte weight, 4-byte target, 1-byte delay, two packed mask bits | 32-byte metadata and 4-byte source row pointers |
| Tiled FP16 CSR | 2-byte weight, 2-byte local target, 1-byte delay, two packed mask bits | 32-byte metadata, source-to-segment pointers, segment-to-edge pointers, segment tile indices, tile base table |
| int8 blocks | 32-byte weights, 2-byte FP16 scale, 2-byte tile, 8-byte masks, 2-byte shared delay: 46 bytes/32 slots | 32-byte metadata and graph topology |
| int4 blocks | 16-byte weights, 2-byte FP16 scale, 2-byte tile, 8-byte masks: 28 bytes/32 slots | 32-byte metadata, 2-byte shared delay sidecar per block, graph topology |
| Ternary blocks | 7-byte weights, 2-byte FP16 scale, 2-byte tile, 8-byte masks: 19 bytes/32 slots | 32-byte metadata, 2-byte shared delay sidecar per block, graph topology |

Byte ratios are backing-store accounting, not measured JavaScript object/header size, peak construction memory, RSS, GPU residency, or hardware-tier certification. Input arrays and construction workspace are caller-owned and excluded from retained graph bytes. The separate sparse eligibility ring budget (+0.40 B/synapse maximum) and bounded structural overlay (+16 MB maximum) remain unimplemented; zero allocated bytes for those absent features is not fulfillment of their contracts.

## Topology and delay contracts

FP32 CSR represents arbitrary directed multigraphs, retaining caller edge order within each source row. Delays are unsigned integer quanta from 0 through 255. The time quantum is explicit metadata, defaulting to the framework's 0.5 ms base interval. These are stored axonal delays; no event-delivery scheduler is supplied here.

Tiled FP16 CSR also represents arbitrary directed multigraphs. A tile covers at most 65,536 destination units. Consecutive edges within a source row that belong to the same tile form a segment; repeated tiles are allowed in a row so edge identifiers remain stable. Source-to-segment pointers and segment-to-edge pointers make empty rows and cross-tile rows explicit. A uint32 base table plus local uint16 target reconstructs each global target. Highly interleaved tile order can require one segment per edge; its actual metadata cost is reported rather than hidden inside 5.25 bytes/edge.

A packed block graph has source row pointers to blocks, and a uint32 target-base table selected by each block's uint16 tile identifier. Lane j targets base+j for j in 0..31. Each block has one source and one shared uint16 delay. This represents block-sparse, contiguous target runs, with structural holes permitted. It cannot encode arbitrary independent target addresses or independent per-edge delays without additional indexing or another representation. All 32 lanes must fit the unit range; arbitrary tail padding is available in the raw codec but is rejected by the executable block graph.

## Numeric contract

Binary16 conversion uses round-to-nearest, ties-to-even and rejects nonfinite inputs or magnitudes above 65,504. Signed zero is retained in floating formats. The implementation converts directly from binary64, avoiding double rounding through FP32. This rounding rule follows the [ECMAScript NumberToRawBytes floating-point conversion contract](https://tc39.es/ecma262/multipage/structured-data.html#sec-numbertorawbytes).

Group quantization uses symmetric int8 [-127,127], symmetric int4 [-7,7], or ternary {-1,0,+1}. The block scale is an FP16 value rounded upward from max(abs(weight))/qmax, with the smallest positive binary16 scale as a lower bound. All-zero blocks use scale 1. Nearest-even integer rounding gives absolute error at most half the stored scale, apart from ordinary binary64 arithmetic roundoff. Saturation is rejected by the representable input range; asymmetric int4, stochastic rounding, scale adaptation, and a biological accuracy guarantee are not implemented.

Int4 stores the low-index lane in the low nibble, using signed two's-complement nibbles; -8 is reserved. Ternary maps -1,0,+1 to trits 0,1,2, storing the low-index lane in the least significant base-3 digit, five trits per byte. The last byte has two real lanes and three canonical zero-weight padding trits. Values 243..255 and noncanonical padding are invalid. Raw partial blocks use zero-weight, disabled mask padding. Packed block fields use explicit little-endian reads/writes. CSR typed arrays use the host's native byte order and are not a portable checkpoint format.

The public buffers are fixed-size and bounded at construction. Typed-array views are exposed for integration, so callers that mutate them must run validation before trusted traversal. The storage layer is not a security boundary against same-realm code. Setup and receipt creation allocate; this work makes no zero-JavaScript-allocation claim about accessor execution.

## Executable API and evidence

`Fp32Csr` and `TiledFp16Csr` accept `unitCount`, source `rowPointers`, `targets`, `weights`, `delays`, optional per-edge `structural`/`lesion` flags, and optional `delayQuantumSeconds`. They retain owned copies in one fixed ArrayBuffer. The tiled constructor preserves edge order, including duplicate targets and repeated cross-tile segments. `PackedSynapses` accepts a format, weights, uint16 tile identifiers and shared block delays. `BlockGraph` supplies source-to-block row pointers and the explicit target-base table. It retains the supplied packed object by reference, allowing mask edits through either object; its topology arrays are copied.

The common graph accessors are `rowStart(source)`, `rowEnd(source)`, `targetAt(edge)`, `weightAt(edge)`, `delayAt(edge)`, `isEnabled(edge)`, `setStructural(edge, boolean)`, and `setLesion(edge, boolean)`. Traversal is executable with integer edge ranges; packed scalar decoding does not materialize expanded weights. The tiled graph currently finds an edge's segment using binary search, so random target access is O(log segments); no throughput result is implied. `PackedSynapses.delayAt` accepts a **block** index, while graph `delayAt` accepts an **edge** index.

**Mask setter convention:** `setLesion(edge, true)` writes the availability bit to one, restoring lesion availability; `setLesion(edge, false)` disables the edge. It does not mean "apply a lesion." `setStructural(edge, false)` prunes an edge and is unaffected by lesion restoration. This differs from the existing physiology `OrganAdapter.lesion(index, true)`, which applies a lesion. Integration code must translate those command semantics explicitly.

All constructors reject retained allocations above 512 MiB before allocation; this is a current per-graph implementation cap. It allows the measured laptop fixture but excludes a single 100-million-edge FP32 graph (925 MB plus metadata). No full focal/crowd allocation or behavioral capacity qualification is claimed.

Run `node --test tests/connectome-codecs.test.ts tests/connectome-graphs.test.ts` for finite binary16 exhaustive roundtrip, independent native binary16 midpoint checks, all integer levels and 243 five-trit byte patterns, mask preservation, corruption/boundary rejection, empty rows, cross-tile topology, graph traversal and sparse matrix-product equivalence.

Run `node tests/connectome-memory-receipt.ts` to regenerate [the actual memory receipt](./connectome-memory-receipt.json). It constructs 8,192-unit, 500,000-edge graphs in all five representations, confirms every endpoint/delay/mask against the same input, validates each graph, sums unique actual buffer byte lengths, and records source SHA-256 hashes before/after. These are observed retained backing allocations:

| Representation | Specified payload bytes | Full retained graph bytes | Full bytes/stored edge |
| --- | ---: | ---: | ---: |
| FP32 CSR | 4,625,000 | 4,657,804 | 9.315608 |
| Tiled FP16 CSR | 2,625,000 | 2,723,348 | 5.446696 |
| int8 block graph | 718,750 | 752,578 | 1.505156 |
| int4 block graph | 437,500 | 502,578 | 1.005156 |
| Ternary block graph | 296,875 | 361,953 | 0.723906 |

The int4/ternary full totals include their omitted 31,250-byte delay sidecars. All packed graphs include a 32,772-byte source pointer table, a 1,024-byte target-base table, and 32-byte metadata. Binary16 conversion shares one additional 8-byte module scratch buffer, explicitly listed once in the receipt. The measured graphs have no disabled padding; masks applied later reduce active edges without shrinking backing storage. The source's small payload-only ratios therefore must not be presented as full arbitrary-graph memory cost.

## Conservative contractive guard foundation

`NormWorkspace.measure(graph)` evaluates the actual decoded enabled operator `output[target] += weight * input[source]`. It computes compensated absolute outgoing and incoming sums, plus separate upward-rounded sums for the bound. Source outgoing sums bound matrix column sums; target incoming sums bound matrix row sums. The returned bound is `sqrt(columnMaximum * rowMaximum)`, using the induced-norm inequality `||W||2 <= sqrt(||W||1 ||W||infinity)`. Absolute values of duplicate edges are summed separately, so cancellation can make the bound more conservative. This is an upper bound, not a power-iteration estimate or an exact singular-value calculation; a contractive matrix may be rejected.

Under JavaScript binary64 round-to-nearest arithmetic with gradual underflow, error-free TwoSum detects an addition rounded below its exact sum and steps it upward. Products step upward once. The square-root candidate is accepted only when an upward-rounded `upperProduct / candidate` is at most the candidate; a bounded eight-step correction rejects if that certificate cannot be established. Thus a library square-root approximation alone is not trusted as a bound. Nonfinite weights (even masked weights), invalid topology, sum/product overflow, and shape mismatches reject. Tiny products can obtain a loose positive bound when rounded up from underflow. Zero operators return exactly zero.

The six preallocated Float64 arrays hold two compensated sums, two compensations, and two directed upper sums; one additional 8-byte scratch word supports representable-number stepping. Total workspace is `48*units+8` bytes: **393,224 bytes for 8,192 units**. The actual memory receipt includes this separately for each graph configuration, plus combined graph/workspace totals. Scratch is reused between measurements; buffer reuse is not proof of zero boxed JavaScript allocations. Work is O(units+edges) for FP32 and packed graphs, with additional binary segment search cost in the current tiled accessor. The specification's O(1), <0.1 ms online gate is not established.

`ContractiveGraphSlot(graph, ring, limit=0.99)` accepts only an initially bounded graph, binds the protection ring, and allocates the workspace. `replace(candidate)` blocks Ring-0 before reading the candidate; Ring-1/2 replacement validates actual post-quantization values and masks, then replaces the current reference only if the bound is within the limit. Rejected candidates leave the old graph reference and bytes intact. The maximum retained graph-plus-workspace allocation is also checked against 512 MiB. No ATP debit, audit journal, automatic rescaling, bit-level undo, promotion gate, or behavioral WSE assay is supplied.

This is a cooperative API gate. Callers retain references to the graph and its exposed buffers; direct writes outside this gate bypass it, and changes made after a check require a fresh check. It does not satisfy hardware-enforced Ring-0 immutability or prove future time-varying dynamics contractive. The bound concerns the instantaneous aggregate linear operator and does not establish stability of delayed recurrent dynamics. Run `node --test tests/connectome-norm.test.ts` for nonnormal/eigenvalue traps, conservative rejection, quantization boundary changes, masks, overflow/underflow, scratch reuse, accounting, and protected/rejected replacements.
