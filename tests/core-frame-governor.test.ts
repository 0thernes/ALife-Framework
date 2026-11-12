import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import ts from 'typescript';
import { classifyFrameBand, FrameGovernor, DOWN_EMA_SPAN, UP_EMA_SPAN, EXIT_DWELL_FRAMES } from '../src/core/frame-governor.ts';
import { Simulation } from '../src/simulation.ts';
import { WasmRuntime } from '../src/core/wasm-runtime.ts';

test('raw bands cover every boundary with explicit equality ownership at multiple tier budgets', () => {
  for (const budget of [10, 1000 / 60, 1000 / 30]) {
    assert.equal(classifyFrameBand(0, budget), 0);
    assert.equal(classifyFrameBand(0.6999 * budget, budget), 0);
    assert.equal(classifyFrameBand(0.70 * budget, budget), 1);
    assert.equal(classifyFrameBand(0.8999 * budget, budget), 1);
    assert.equal(classifyFrameBand(0.90 * budget, budget), 2);
    assert.equal(classifyFrameBand(budget, budget), 2);
    assert.equal(classifyFrameBand(1.0001 * budget, budget), 3);
    for (const ratio of [0.5, 0.7, 0.9, 1, 1.1]) {
      const initial = new FrameGovernor({ budgetMs: budget }).observe(ratio * budget, 0);
      assert.equal(initial.band, classifyFrameBand(ratio * budget, budget));
      assert.equal(initial.fastEmaMs, ratio * budget);
      assert.equal(initial.slowEmaMs, ratio * budget);
      assert.equal(initial.transition, 'initialize');
      assert.equal(initial.exitDwellFrames, 0);
    }
  }
});

test('EMA spans mean alpha2/(N+1), and strict step-down equality retains the current band', () => {
  assert.equal(DOWN_EMA_SPAN, 5); assert.equal(UP_EMA_SPAN, 30); assert.equal(EXIT_DWELL_FRAMES, 30);
  for (const [initial, sample, ema, band] of [[6, 9, 7, 0], [8, 11, 9, 1], [9.5, 11, 10, 2]]) {
    const governor = new FrameGovernor({ budgetMs: 10 });
    governor.observe(initial, 0);
    const decision = governor.observe(sample, 1);
    assert.equal(decision.fastEmaMs, ema);
    assert.equal(decision.slowEmaMs, initial + 2 / 31 * (sample - initial));
    assert.equal(decision.band, band);
    assert.equal(decision.transition, 'hold');
    assert.equal(governor.observe(100, 2).band, band + 1);
  }
  const governor = new FrameGovernor({ budgetMs: 10 });
  governor.observe(1, 0);
  assert.equal(governor.observe(100, 1).band, 1);
  assert.equal(governor.observe(100, 2).band, 2);
  assert.equal(governor.observe(100, 3).band, 3, 'at most one downgrade per later observed frame');
});

test('recovery needs the slow EMA margin AND 30 consecutive qualifying frames for each band', () => {
  const governor = new FrameGovernor({ budgetMs: 10 });
  governor.observe(12, 0);
  let previousBand = 3, qualified = 0, recoveries = 0;
  for (let frame = 1; frame <= 160; frame++) {
    const decision = governor.observe(0, frame);
    const threshold = [0, 6.5, 8.5, 9.5][previousBand];
    qualified = previousBand > 0 && decision.slowEmaMs! < threshold ? qualified + 1 : 0;
    if (decision.transition === 'recover') {
      assert.equal(qualified, 30);
      assert.equal(decision.band, previousBand - 1);
      assert.equal(decision.exitDwellFrames, 0);
      recoveries++; qualified = 0;
    } else assert.equal(decision.exitDwellFrames, qualified);
    previousBand = decision.band;
  }
  assert.equal(recoveries, 3);
  assert.equal(governor.inspect().band, 0);
});

test('margin equality, near-threshold oscillation and interrupted dwell cannot chatter upward', () => {
  const warm = new FrameGovernor({ budgetMs: 10 }); warm.observe(8, 0);
  for (let frame = 1; frame <= 1000; frame++) {
    const decision = warm.observe(6.5, frame);
    assert.equal(decision.band, 1, 'strict less-than recovery does not accept equality');
  }
  const oscillating = new FrameGovernor({ budgetMs: 10 }); oscillating.observe(8, 0);
  for (let frame = 1; frame <= 1000; frame++) {
    assert.equal(oscillating.observe(frame % 2 ? 6.8 : 7.2, frame).band, 1);
  }
  const interrupted = new FrameGovernor({ budgetMs: 10 }); interrupted.observe(12, 0);
  let frame = 0;
  while (interrupted.inspect().exitDwellFrames !== 29 && frame < 1000) interrupted.observe(0, ++frame);
  assert.equal(interrupted.inspect().exitDwellFrames, 29);
  const slow = interrupted.inspect().slowEmaMs;
  const missing = interrupted.observe(null, ++frame);
  assert.equal(missing.exitDwellFrames, 0);
  assert.equal(missing.slowEmaMs, slow);
  assert.equal(missing.band, 3);
  const resume = interrupted.observe(0, frame + 100000);
  assert.equal(resume.exitDwellFrames, 1, 'wall time cannot substitute for qualifying frames');
  assert.equal(resume.band, 3);
});

test('missing frames neither seed nor update filters and never invent render opportunities', () => {
  const governor = new FrameGovernor({ budgetMs: 16.7 });
  const absent = governor.observe(null, 20);
  assert.equal(absent.initialized, false);
  assert.equal(absent.fastEmaMs, null);
  assert.equal(absent.slowEmaMs, null);
  assert.equal(absent.validFrames, 0);
  assert.equal(absent.missingFrames, 1);
  assert.equal(absent.drawCharts, false); assert.equal(absent.drawScene, false);
  governor.observe(17, 30);
  const before = governor.inspect(), after = governor.observe(null, 10000);
  assert.equal(after.band, before.band); assert.equal(after.fastEmaMs, before.fastEmaMs); assert.equal(after.slowEmaMs, before.slowEmaMs);
  assert.equal(after.validFrames, 1); assert.equal(after.missingFrames, 2);
});

test('decimation enforces 60/15/5Hz opportunities, wireframe/off intent and no catch-up backlog', () => {
  for (const [sample, band, hz, mode] of [[5, 0, 60, 'full'], [8, 1, 15, 'full'], [9.5, 2, 5, 'wireframe'], [12, 3, 5, 'none']] as const) {
    const governor = new FrameGovernor({ budgetMs: 10 });
    let charts = 0, scenes = 0, lastChart = -Infinity, lastScene = -Infinity;
    for (let now = 0; now < 1000; now++) {
      const decision = governor.observe(sample, now);
      assert.equal(decision.band, band); assert.equal(decision.chartsHz, hz); assert.equal(decision.sceneMode, mode);
      assert.equal(decision.cullOffscreenParticles, band >= 1);
      assert.equal(decision.deferNonUrgentUiIo, band === 3);
      if (decision.drawCharts) { assert.ok(now - lastChart >= 1000 / hz); charts++; lastChart = now; }
      if (decision.drawScene) { assert.ok(now - lastScene >= 1000 / decision.sceneHz); scenes++; lastScene = now; }
    }
    assert.ok(charts <= hz && charts > 0);
    assert.equal(scenes === 0, band === 3);
    const resumed = governor.observe(sample, 100000);
    assert.equal(resumed.drawCharts, true);
    assert.equal(governor.observe(sample, 100000).drawCharts, false, 'same time cannot drain a backlog');
  }
});

test('reset clears all observer history and invalid inputs preserve the previous state', () => {
  for (const budget of [0, -1, NaN, Infinity, -Infinity]) assert.throws(() => new FrameGovernor({ budgetMs: budget }));
  const governor = new FrameGovernor({ budgetMs: 10 }); governor.observe(20, 50);
  const before = governor.inspect();
  for (const frame of [-1, NaN, Infinity, -Infinity, undefined as unknown as number]) {
    assert.throws(() => governor.observe(frame, 51)); assert.deepEqual(governor.inspect(), before);
  }
  for (const now of [-1, NaN, Infinity, 49]) {
    assert.throws(() => governor.observe(1, now)); assert.deepEqual(governor.inspect(), before);
  }
  assert.ok(Object.isFrozen(before));
  assert.ok(Object.isFrozen(governor.observe(20, 51)));
  governor.reset();
  assert.equal(governor.budgetMs, 10);
  assert.deepEqual(governor.inspect(), { initialized: false, band: 0, fastEmaMs: null, slowEmaMs: null, exitDwellFrames: 0, validFrames: 0, missingFrames: 0, lastTimestampMs: null });
  assert.equal(governor.observe(1, 0).band, 0);
  // Extreme finite values remain valid measurements; no division by a tiny budget occurs.
  const extreme = new FrameGovernor({ budgetMs: Number.MIN_VALUE });
  assert.equal(extreme.observe(Number.MAX_VALUE, 0).band, 3);
  assert.ok(Number.isFinite(extreme.observe(0, 1).fastEmaMs!));
});

test('governor module exposes a policy without simulation imports, host clocks, timers or worker messaging', async () => {
  const source = await readFile(new URL('../src/core/frame-governor.ts', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('frame-governor.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const forbidden = new Set(['Simulation', 'WasmRuntime', 'Date', 'performance', 'setTimeout', 'setInterval', 'requestAnimationFrame', 'postMessage', 'Worker', 'fetch']);
  function visit(node: ts.Node): void {
    assert.equal(ts.isImportDeclaration(node), false, 'policy has no runtime imports');
    if (ts.isIdentifier(node)) assert.equal(forbidden.has(node.text), false, `unexpected capability ${node.text}`);
    ts.forEachChild(node, visit);
  }
  visit(ast);
});

const wasmBytes = await readFile(new URL('../public/wasm/alife-core.wasm', import.meta.url));
const wasmModule = new WebAssembly.Module(wasmBytes);
for (const backend of ['js', 'wasm'] as const) {
  test(`${backend}: 10000 fixed ticks retain canonical SHA under all governor bands, lossy observers and exports`, () => {
    const create = () => backend === 'js' ? new Simulation(442) : new WasmRuntime(wasmModule, 442);
    const headless = create(); headless.advance(10000);
    const expected = createHash('sha256').update(headless.snapshot()).digest('hex');
    const visited = new Set<number>();
    for (const frameCost of [5, 8, 9.5, 12]) {
      const observed = create(), governor = new FrameGovernor({ budgetMs: 10 });
      let chartFrames = 0, skippedFrames = 0, exported = 0;
      for (let frame = 0; frame < 200; frame++) {
        observed.advance(50); // Fixed independent simulation schedule; never conditional on governor output.
        const decision = governor.observe(frameCost, frame * 1000 / 60);
        visited.add(decision.band);
        if (decision.drawCharts) {
          for (let inspector = 0; inspector < 19; inspector++) {
            const telemetry = observed.telemetry(true, inspector + 1);
            telemetry.pools.fill(-1); // UI-owned copies cannot write through to authoritative state.
          }
          chartFrames++;
        } else skippedFrames++;
        if (frame % 7 === 0) {
          const snapshot = observed.snapshot();
          createHash('sha256').update(snapshot).digest('hex');
          snapshot.fill(0); exported++;
        }
      }
      assert.ok(chartFrames > 0 && exported > 0);
      if (frameCost >= 8) assert.ok(skippedFrames > 0);
      assert.equal(createHash('sha256').update(observed.snapshot()).digest('hex'), expected);
    }
    assert.deepEqual([...visited], [0, 1, 2, 3]);
  });
}
