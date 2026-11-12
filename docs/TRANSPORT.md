# Bounded observer telemetry transport

The production worker and dashboard now use this transport. In an isolated browser the worker publishes a fixed numeric schema through SAB and the dashboard polls at most every 50 ms from animation frames. There are no per-frame notification messages to accumulate while the tab is hidden. In a nonisolated browser the worker owns exactly two transferable slots; the dashboard returns each buffer after decoding, and a return can flush the latest previously dropped observation without advancing canonical time. Both modes passed actual Chrome checkpoint comparison against Node at 10,000 ticks.

`src/core/telemetry-codec.ts` sends the static labels once, encodes finite numeric state into a fixed Float64 payload, and rejects unknown enums or schema changes. `Observer gaps` in the run record reports skipped frames and bounded shared-read misses. This remains a lossy observation channel; canonical checkpoint delivery is separate. The physiology itself stays in the worker's arena. Encoding, stable reads, decoding, DOM updates and JavaScript host messages may allocate or copy outside the numerical tick.

`src/core/telemetry-transport.ts` implements the two application-owned paths required by P9/HW14: a single-writer shared-memory seqlock with at most three reader attempts, and a two-buffer transferable fallback. Both transports are lossy observation channels. They contain no simulation variables, scheduler decisions, or commands that alter a creature trajectory.

## Startup policy and shared path

The browser owner must call `sharedTelemetryAvailable(globalThis)` and select shared transport **only** when `crossOriginIsolated === true` and the `SharedArrayBuffer` constructor is available. Constructor availability alone is insufficient. Mozilla documents the [cross-origin isolation requirement](https://developer.mozilla.org/en-US/docs/Web/API/Window/crossOriginIsolated) and [shared-buffer behavior](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer). The standalone low-level factory also works in Node workers for tests; browser capability selection remains the application's responsibility.

The shared allocation has a 16-byte header followed by a fixed float64 payload:

| Header word | Role |
| --- | --- |
| 0 | 32-bit odd/even publication sequence |
| 1 | Whether any complete frame has been published |
| 2 | Fixed payload element count |
| 3 | Transport schema version |

Payload length must be 1–8,192 float64 elements. A writer first validates and encodes the source into its preallocated local scratch view. It claims an even sequence with a compare/exchange, publishes an odd sequence, stores every payload word, and finally publishes the next even sequence. There must be one writer owner; the compare/exchange detects an overlapping writer but is not a general multi-writer scheduling protocol.

Both sides access the shared payload as atomic 32-bit words representing float64 bit patterns. They never perform concurrent non-atomic float64 reads/writes on that memory. A reader loads the sequence, rejects an odd value, copies atomic payload words into preallocated private scratch, and loads the sequence again. Only an unchanged even sequence is accepted. At most three total attempts occur; the reader never waits or spins beyond that bound.

After acceptance, `readInto(destination)` copies the stable scratch values into the caller's preallocated observer cache. On failure, the destination is unchanged. `lastReadAttempts`, `retryMisses`, `lastSequence`, and `gapCount` are transport-local diagnostics. Skipped complete publications increase the reader gap count when a subsequent frame is accepted.

The sequence wraps after 2^31 complete writes. The protocol assumes fewer than 2^31 publications occur during one bounded read attempt or between gap-accounting samples; a transport should be recreated if its lifecycle could violate that horizon. This is transport consistency, not an authentication or cross-engine snapshot format.

```ts
// Setup in the owning simulation worker; payload is already an observer-owned cache.
const shared = createSharedTelemetryBuffer(payload.length);
const writer = new SharedTelemetryWriter(shared, payload.length);
// Send { shared, length: payload.length } once; do not put SAB in a transfer list.
writer.write(payload);

// Setup in the observer after receiving the descriptor.
const reader = new SharedTelemetryReader(shared, length);
const visible = new Float64Array(length);
// Each render/telemetry opportunity:
if (reader.readInto(visible)) render(visible);
```

“Zero copy” applies only to the shared storage boundary: both workers reference the same SAB backing data. The writer's encoding step and the reader's stable observer snapshot **do copy** values. GPU upload, rendering, serialization, and file export are outside this guarantee. Observer caches must not alias authoritative simulation arrays.

## Transferable fallback and ownership

`DoubleBufferTelemetryPublisher` allocates exactly two fixed-size payload buffers, their views, packet envelopes, and transfer lists at setup. `publish(payload)` copies into one owned available buffer and calls the supplied sender synchronously. The sender must immediately call `postMessage(frame, transferList)` so ownership actually transfers. The frame contains `kind`, `slot`, `sequence`, cumulative `gapCount`, and `buffer`.

If both slots are in flight, publication returns `false`, increments the gap counter, and performs no send. There is no pending frame queue, promise, blocking wait, or allocation of a replacement buffer. A slow consumer therefore loses observer frames while the simulation can continue.

The receiver reads or copies the frame before returning its buffer using a transfer list. It must stop using the detached view after that return. The publisher's `reclaim(slot, sequence, buffer)` accepts only the current in-flight lease with the correct size; stale/duplicate/malformed returns are rejected. It creates a new typed view when ownership returns, outside the simulation tick. Node's [worker-thread documentation](https://github.com/nodejs/node/blob/main/doc/api/worker_threads.md) describes the distinction between transferred ArrayBuffers and shared SABs and the detachment behavior used by this protocol.

```ts
// Simulation worker setup:
const publisher = new DoubleBufferTelemetryPublisher(length,
  (frame, transfers) => self.postMessage(frame, transfers));

// An observer publication opportunity, outside the numerical tick:
publisher.publish(payload); // false means this observer sample was dropped

// Main-thread frame handler:
const received = new Float64Array(message.buffer);
visible.set(received); // visible is a persistent observer cache
worker.postMessage({ kind: 'telemetry-return', slot: message.slot,
  sequence: message.sequence, buffer: message.buffer }, [message.buffer]);

// Worker return handler:
publisher.reclaim(message.slot, message.sequence, message.buffer);
```

Sender exceptions increment send-failure and gap diagnostics. If the buffer is still locally owned it becomes available again; if a custom sender threw after transfer, the slot remains in flight until the actual buffer returns. No fallback path silently turns into an unbounded structured-clone stream.

## Scope and evidence

Ordinary shared writes/reads and fallback publications use setup-allocated containers. Browser/worker message machinery and fallback view reattachment are outside that narrow claim. A full application allocation profile is still required; the transport does not infer zero allocation from stable buffer sizes.

`tests/core-telemetry.test.ts` checks explicit browser capability selection, bounded three-attempt failure with an unchanged last frame, skipped-publication counts, invalid-source rejection before writer lock, actual Node-worker concurrent writes without an accepted torn frame, real MessageChannel ownership transfers/returns, two-in-flight capacity under a slow reader, 100 dropped publications without source mutation, stale return rejection, and sender failure recovery.

The module alone does not establish all of HW14 or P9. Integration must ensure the browser selects the correct branch, observer publication cannot alter the physics schedule, transport counters stay outside canonical state, and UI-open/exporting versus headless hashes agree over the required horizon. Lossless export uses a separate backpressure-aware channel and must not reuse this lossy UI transport.
