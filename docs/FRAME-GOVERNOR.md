# Observer frame governor foundation

`src/core/frame-governor.ts` implements an isolated rendering policy for source principle P9, HW21, and diagram supplement SF-SVG-001. Its inputs are numeric observer-work durations and caller-supplied monotonic timestamps. It has no imports, host clocks, callbacks, timers, worker messages, or simulation references. Its outputs describe optional observer work; they never request changes to simulation ticks, speed, physics, meshes, ray counts, WSE timing, or lossless exports.

The relevant sources are the supplied framework Markdown HW21 and principle P9, framework HTML Model 14 around line 1596, and [the supplemental scope register](./SOURCE-SUPPLEMENTAL-SCOPE.json). Model 14 separately specifies a five-frame EMA for shedding, a thirty-frame EMA for recovery, a 0.05-budget recovery margin, and a thirty-frame exit dwell. These operations are not interchangeable. The interpretation below is an explicit implementation choice where the source leaves details open, rather than a claim that the source ambiguity never existed.

## State and transition interpretation

Construct `new FrameGovernor({ budgetMs: B })` with any finite positive budget. Common examples are `1000/60` and `1000/30` milliseconds. The class does not infer hardware tiers or adapt the budget. `classifyFrameBand(ms, B)` assigns every finite nonnegative raw duration to exactly one band:

| Raw band | Interval | Equality ownership |
| --- | --- | --- |
| 0 | `0 <= ms < 0.70B` | Excludes `0.70B` |
| 1 | `0.70B <= ms < 0.90B` | Includes `0.70B`, excludes `0.90B` |
| 2 | `0.90B <= ms <= B` | Includes `0.90B` and `B` |
| 3 | `ms > B` | Excludes `B` |

`observe(frameMs, nowMs)` records one completed observer measurement. The first valid sample initializes both EMAs to that sample and selects the initial raw band immediately, without a fabricated warm-up history. Later samples use standard span coefficients: `fast += (sample-fast)*2/(5+1)` and `slow += (sample-slow)*2/(30+1)`. A span is not a rectangular sample window, and it is not a requirement to wait that many samples before updating.

On later samples the five-frame EMA triggers one quality downgrade when it is **strictly greater than** the current band's upper boundary: `0.70B`, `0.90B`, or `B`. Downgrade takes priority over recovery, has no dwell, moves at most one band per valid sample, and resets recovery dwell. Band 3 has no further downgrade. The literal strict inequality from Model 14 is retained. Consequently an already-running Band-0 state may remain Band 0 when its fast EMA equals exactly `0.70B`, even though a newly initialized raw sample at that value belongs to Band 1. This is stateful hysteresis, not a gap in raw classification.

Recovery uses **both** the thirty-frame EMA and a separate thirty-valid-frame dwell. For Bands 1, 2, and 3 respectively, the slow EMA must be strictly below `0.65B`, `0.85B`, or `0.95B`. Those are the current lower boundary minus `0.05B`. The implementation uses those fixed ratio constants directly. Every consecutive valid observation that qualifies increments the dwell; equality or a nonqualifying sample resets it. The thirtieth qualifying observation improves quality by exactly one band and resets the dwell. Returning from Band 3 to Band 0 therefore requires three separate qualifying exits, not one shared thirty-frame countdown.

`observe(null, nowMs)` explicitly marks a missing frame. It preserves the filters and band, resets the recovery dwell, and emits no draw opportunity. Missing time does not become synthetic zero-cost frames. A timestamp jump on its own neither adds EMA samples nor advances dwell; callers should report a missing frame when continuity breaks. Timestamps must be finite, nonnegative, and monotonically nondecreasing. Equal timestamps are accepted for low-resolution clocks but cannot drain multiple render opportunities. Invalid samples/timestamps reject before any observer state changes.

`reset()` clears filters, band history, dwell, counters, and decimation timestamps, retaining the configured budget. A new timestamp origin may then be used. `inspect()` returns a frozen observer-status snapshot; `observe()` returns a frozen decision. These observer methods allocate small objects. No zero-allocation claim applies to them. Counters saturate at the maximum safe integer; the governor retains no growing sample history or pending-work queue.

## Rendering decisions and rate limits

| Band | Chart opportunities | Scene opportunities | Scene intent | Other observer intent |
| --- | --- | --- | --- | --- |
| 0 | At most 60 Hz | At most 60 Hz | Full | Normal |
| 1 | At most 15 Hz | At most 60 Hz | Full | Cull off-screen particles |
| 2 | At most 5 Hz | At most 5 Hz | Wireframe | Cull off-screen particles |
| 3 | At most 5 Hz | None | No 3D draw | Defer nonurgent **UI** I/O |

Band-3 charts retain Band 2's 5 Hz cap as a local implementation choice, allowing low-rate vital signs while 3D is disabled. Model 14 does not specify a replacement chart frequency for Band 3. `drawCharts` and `drawScene` are due flags, not executed rendering. Each uses elapsed caller time since the last granted opportunity and the current rate. The first eligible valid sample may grant one opportunity; later calls must satisfy the interval. A pause grants at most one subsequent opportunity with no accumulated catch-up backlog. A rate downgrade respects the last grant at the previous rate instead of immediately emitting an extra frame.

The browser now instantiates this policy with a `1000/60` ms budget. It measures JavaScript time spent applying telemetry to the DOM and drawing the chart, accumulates that work between observer callbacks, and uses the policy's `drawCharts` decision to consume a dirty chart. Resize and view-change handlers mark the chart dirty. Hidden-document callbacks report a missing observation. The run record displays the current band, chart-rate cap, and measured-work EMA.

This measurement does not include all browser work: asynchronous layout, paint, compositing, GPU work, and uninstrumented event handlers are outside its scope. It is not the entire requestAnimationFrame interval including idle waiting. Policy and browser replay tests do not establish end-to-end frame latency, 60 FPS, a qualified hardware tier, or the source diagram's promised budget lock.

The current application has no 3D renderer or particle system. Wireframe, paused 3D, and particle culling are therefore reserved intents rather than completed application features. Nonurgent UI-I/O deferral must never pause scientific lossless export, authoritative event logs, or simulation transport. This module neither implements nor controls any I/O. No Tier-2 approximation, crowd surrogate, or change to canonical computation is permitted by this interface.

## Verification and remaining qualification

Run `node --test tests/core-frame-governor.test.ts`. Ten tests cover multiple tier budgets, raw equality ownership, literal strict downgrade equality, independently checked EMA formulas, one-step shedding, the thirty-frame recovery dwell, strict margins, oscillation, interrupted/missing frames, timestamp pauses, bounded decimation, reset, invalid inputs, and frozen outputs. An AST check constrains this module to policy code without imports or named clock/timer/worker capabilities; that is a regression check, not an adversarial JavaScript sandbox.

The same test file runs 10,000 fixed simulation ticks for JavaScript and compiled WASM. For each backend, all four governor bands drive synthetic nineteen-inspector reads, lossy decimation, and periodic snapshot export/hash operations. Observer-owned copies are deliberately mutated. Each resulting canonical snapshot SHA-256 equals its headless reference. Simulation advancement remains on the same fixed tick schedule, independent of all governor decisions.

This proves the exercised numerical backend/policy fixture, not a browser with all nineteen implemented panels, a real 3D scene, a lossless export pipeline, or a qualified hardware tier. `browser-tests/lab.spec.ts` exercises the production observer alongside actual worker controls and verifies canonical snapshot parity. The limited UI integration and these tests do not close HW20, HW21, M099, GATE-11, or SF-SVG-001 in full.
