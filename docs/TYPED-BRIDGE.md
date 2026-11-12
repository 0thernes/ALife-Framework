# Typed S2S bridge foundation

`src/connectome/bridge.ts` implements an original bounded signal transform in the source's declared order: **Dequant → LayerNorm → KeyedStochQuant**. The relevant references are framework HTML Model 8, [supplement SF-SVG-002](./SOURCE-SUPPLEMENTAL-SCOPE.json), JSON geometry GW25, and WSE-OP07's keyed requantization requirement. The supplied sources do not specify normalization parameters, rounding addresses, or clipping/scales. This document states this implementation's choices; it does not attribute those choices to the source.

This is an allocating, outside-tick signal utility. It is not connected to the current brain, runtime arena, Rust kernel, or UI. It does not implement all 1,000 hybrid cells, biological specialist spheres, automatic precision promotion, or WSE's Tier-1 behavioral drift gate. Packed outputs use the existing codec as a storage container; they are not automatically a graph or a topology-preserving weight edit.

## Configuration and units

Construct `TypedBridge` with all these fields explicitly:

```typescript
const bridge = new TypedBridge({
  rows: 2, columns: 4,
  inputUnit: 'V', outputUnit: '1', axis: 'row-active',
  epsilon: 0.25, // input-unit squared, here V²; illustrative fixture value
  format: 'int4', scale: 0.5, clip: 3.5,
  baseAtpKj: 0.00001, perActiveValueAtpKj: 0.000001,
  targetRing: 1,
});
```

No numerical defaults are hidden. The example is a test configuration, not a calibrated biological parameter set. Rows and columns are positive integers with at most 1,048,576 total values. Input uses one of the existing unit tags; an omitted or mismatched unit rejects. LayerNorm removes the input scale, so this implementation supports only dimensionless output (`'1'`). Epsilon must be finite and strictly positive in squared input units. No affine gamma/beta, column normalization, or automatic physical-unit conversion is supplied.

Output supports symmetric int8 [-127,127], int4 [-7,7], or ternary {-1,0,+1}. A single explicitly configured FP16 scale is stored in every block. The scale must already be exactly representable as positive finite binary16; the constructor rejects silent scale rounding. Clip is positive, is no larger than `qmax*scale`, and must be an integer multiple of the scale. Requiring that grid alignment makes clip a hard bound on decoded output as well as on the pre-quantized signal. Ring 0 is rejected; the target ring is fixed in configuration. This is API validation, not hardware memory protection.

## Input, masks and transform

Dense input is FP16 stored in `Uint16Array` or FP32 stored in `Float32Array`, accompanied by two separate `Uint8Array` flag vectors: structural existence and lesion availability. Packed input is an existing `PackedSynapses` object; both masks are read independently from its validated format. Input length must equal rows×columns. All input values, including disabled lanes, must decode to finite numbers. Nonbinary masks, overlapping value/mask storage, shared/resizable buffers, and input ranges overlapping ledger arrays reject. Disjoint typed-array regions in one fixed arena are allowed. Output arrays are newly owned, so caller-selected output aliasing and duplicate output destinations are absent from this API.

1. **Dequantize.** Decode every lane using the existing finite FP16 decoder or packed codec. Read structural and lesion bits separately. Inputs remain unchanged.
2. **Normalize.** Within each row, only lanes whose two input mask bits are one participate. Compute a compensated mean and compensated population variance (divide by active count, not active count minus one). The normalized value is `(x-mean)/sqrt(variance+epsilon)`, then clipped to the declared interval. No normalization state carries across rows or calls. Constant and single-active rows yield zero. Zero-active rows yield disabled zero values; they do not divide by zero.
3. **Quantize.** For each eligible lane, scale into the signed integer grid and choose adjacent integer levels using its addressed Philox draw. Encode the integer codes and exact configured scale into the existing validated int8/int4/ternary block layout. Disabled lanes retain zero codes and their independent masks; padding is canonical.

The mean/variance computations use JavaScript binary64 and `Math.sqrt`; this bridge has numerical fixtures and same-engine keyed replay, not a new cross-engine floating-point proof. `maxQuantizationError` measures the absolute rounding error relative to the clipped normalized value. The transform does not claim to preserve raw input magnitudes, physical signals, or biological function.

## RNG address and controls

Every call supplies `{seed, entity, organ, tick, streamId}`. Seed/entity/tick are uint32, organ is uint16, and stream ID is in `[0, 2³¹-1]`. The domain is `ENTITY_INT`; no world stream or ambient randomness is consumed. The caller reserves a stream ID for each bridge within its entity/organ namespace. Input channel indices are implicit unique row-major positions, so every rounding draw has a distinct address:

- Rounding: purpose `2*streamId`, draw index `channel`.
- Shuffle: purpose `2*streamId+1`, draw index `channel*32+attempt`.

Rounding uses `floor(fraction*2³²)` as an integer threshold against a uint32 draw. Thus its probability differs from ideal continuous stochastic rounding by less than `2⁻³²`; conditional mean bias relative to the clipped input is bounded by `scale/2³²`, rather than being claimed exactly zero for all real fractions. Boundary codes are never produced outside the declared signed range. Repeated identical inputs/configuration/key produce the same codes regardless of intervening calls. There is no mutable RNG cursor. Reusing the same key deliberately reuses noise; unique experiment scheduling and held-out-seed authorization belong to the enclosing harness.

`transmit()`, `shamLesion()`, `lesion()`, and `shuffle()` take the same input/key/ledger arguments. Sham runs the intact path bit-for-bit. Shuffle performs a keyed Fisher–Yates permutation **within each row's eligible positions after normalization**, retaining the masks and row membership. Integer selection uses rejection sampling, avoiding modulo bias, with at most 32 attempts per shuffle position; exhaustion rejects before commit. Rounding and permutation use separate purposes, so shuffle cannot advance an intact rounding stream.

The lesion is an explicitly **matched-cost output/coupling intervention**: it performs the same normalization and keyed quantization, retains the transformed codes and structural mask, then clears output lesion availability. Its ATP charge uses the same preintervention eligible input count as intact/sham/shuffle. This prevents a free-energy advantage in the intervention fixture. It is not a universal physiological lesion model. Upstream input lesions still determine which values participate in normalization. Restoring output availability cannot restore an absent structural edge.

## ATP transaction and ownership

For a frame with at least one eligible input, bus cost is `baseAtpKj + eligibleCount*perActiveValueAtpKj`. The base must be nonnegative and per-value cost strictly positive. A completely inactive input has zero bus activity and zero cost in all four arms. This modeled cost does not measure host CPU energy or automatically include any upstream neuron costs.

The bridge validates shape, units, masks, scales, key bounds, ledger invariants and full ATP funding; computes and validates the complete new packed frame; and performs all required allocations before authoritative mutation. It then transfers the full cost from ATP to physical heat, validates closure, and publishes the new current frame. Partial funding rejects. A failed transfer or post-validation restores exact ATP/heat pool values, both compensation values, and the heat high-water mark, leaving the prior output reference intact. Reversing the transfer is not used as rollback.

The energy ledger and its read-only validator are trusted components. The three ledger array ranges must be fixed, nonshared and pairwise disjoint; this layout is checked before transformation or payment. Disjoint ranges within the shared backing buffer of either actual runtime arena are supported. Arbitrary callbacks or direct external buffer mutations are not sandboxed or generally rolled back. Current and prior frame buffers remain exposed through the packed codec for integration; a caller retaining or mutating them owns those consequences. The bridge's last output is a result cache outside the current canonical arena and has no save/load integration. Its explicit frame key/configuration, not a hidden RNG cursor, determines replay.

All output tile IDs and delays are zero placeholders because this is a typed signal frame, not an indexed synapse graph. Downstream graph installation requires an explicit topology and delay contract. If a caller interprets transformed values as candidate couplings, the existing `NormWorkspace`/`ContractiveGraphSlot` can validate the **decoded** candidate graph before replacement. That separate gate is not automatically invoked here, and paying for a bridge computation does not authorize a later graph edit.

## Memory and verification

Each frame reports `retainedOutputBytes` from the packed codec's actual backing stores, including metadata, masks, and delay sidecar. `temporaryArrayBytes` accounts for the owned decoded Float64 values, two byte masks, Int16 codes, row permutation indices, and temporary tile/delay arrays. For N values, C columns and B=ceil(N/32) blocks, temporary typed-array backing is `12N+4C+4B` bytes. These figures exclude caller input, JavaScript object/view headers, any retained older frames, and the existing codec's shared 8-byte FP16 scratch. They are not peak RSS or a zero-allocation claim.

Run `node --test tests/connectome-bridge.test.ts`. Fixtures cover independent normalization/Philox output calculation; constant/single/zero-active rows; all source and output codecs; independent masks; sham equality; matched-cost lesion; row-preserving shuffle; call-order-independent replay; signed rounding brackets and deterministic empirical rounding means; clipping; exact funding; invalid units/keys/configuration; input alias rules; actual buffer accounting; and exact energy/output rollback on injected read-only post-validation rejection. These are numerical and accounting checks, not paired functional brain-assay qualification.
