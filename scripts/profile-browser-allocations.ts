/** Chrome main-thread numerical-kernel allocation evidence; no sampling result is a zero-allocation proof. */
import { chromium } from '@playwright/test';
import { createServer } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.length !== 0 && (args.length !== 2 || args[0] !== '--output')) throw new Error('Usage: node scripts/profile-browser-allocations.ts [--output DIRECTORY]');
const output = resolve(root, args[1] ?? 'artifacts/allocations-browser-kernel');
await mkdir(output, { recursive: true });
const binary = await readFile(join(root, 'public/wasm/alife-core.wasm'));
const kernelSha256 = createHash('sha256').update(binary).digest('hex');
const referenceFiles = ['src/simulation.ts', 'src/biology/ledger.ts', 'src/biology/metabolism.ts',
  'src/biology/chemistry.ts', 'src/biology/integrator.ts', 'src/core/wasm-runtime.ts', 'src/core/wasm-memory.ts',
  'src/core/arena.ts', 'src/core/snapshot.ts', 'scripts/profile-browser-allocations.ts'];
async function captureSourceHashes(): Promise<Record<string, string>> {
  const hashes: Record<string, string> = {};
  for (const file of referenceFiles) hashes[file] = createHash('sha256').update(await readFile(join(root, file))).digest('hex');
  return hashes;
}
const sourceHashes = await captureSourceHashes();
const options = { samplingInterval: 64, stackDepth: 128, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true };
const server = await createServer({ root, configFile: false, server: { host: '127.0.0.1', port: 0, strictPort: false } });
await server.listen();
const address = server.httpServer!.address();
if (!address || typeof address === 'string') throw new Error('No local profiler address');
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${address.port}`);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('HeapProfiler.enable');
  await cdp.send('HeapProfiler.collectGarbage');
  await cdp.send('HeapProfiler.startSampling', options);
  await page.evaluate(() => {
    const scope = globalThis as unknown as { witness: object[] | null };
    function collectedBrowserAllocationWitness(): void {
      const objects: object[] = [];
      for (let i = 0; i < 8192; i++) objects.push({ i, data: `browser-calibration-${i}`.repeat(4) });
      scope.witness = objects;
    }
    collectedBrowserAllocationWitness(); scope.witness = null;
  });
  await cdp.send('HeapProfiler.collectGarbage');
  const calibration = (await cdp.send('HeapProfiler.stopSampling')).profile;
  const flattened = (profile: typeof calibration) => {
    const rows: { estimatedBytes: number; numericalRuntime: boolean; stack: typeof profile.head.callFrame[] }[] = [];
    function visit(node: typeof profile.head, parents: typeof profile.head.callFrame[], runtime: boolean): void {
      const stack = [...parents, node.callFrame];
      const numericalRuntime = runtime || /\/src\/(core\/|biology\/|simulation\.ts)/.test(node.callFrame.url);
      if (node.selfSize > 0) rows.push({ estimatedBytes: node.selfSize, numericalRuntime, stack });
      for (const child of node.children) visit(child, stack, numericalRuntime);
    }
    visit(profile.head, [], false);
    return rows.sort((a, b) => b.estimatedBytes - a.estimatedBytes);
  };
  const collectedWitnessEstimatedBytes = flattened(calibration)
    .filter(row => row.stack.some(frame => frame.functionName === 'collectedBrowserAllocationWitness'))
    .reduce((sum, row) => sum + row.estimatedBytes, 0);
  await writeFile(join(output, 'collection-calibration.heapprofile'), JSON.stringify(calibration));
  if (collectedWitnessEstimatedBytes <= 0) throw new Error('Chrome did not retain collected witness allocation stacks');
  const runs = [];
  for (const backend of ['js', 'wasm-compute'] as const) {
    for (let repetition = 1; repetition <= 3; repetition++) {
      await page.evaluate(async backend => {
        const simulationPath = '/src/simulation.ts', runtimePath = '/src/core/wasm-runtime.ts';
        const { Simulation } = await import(simulationPath);
        const { WasmRuntime } = await import(runtimePath);
        const bytes = await (await fetch('/wasm/alife-core.wasm')).arrayBuffer();
        const module = await WebAssembly.compile(bytes);
        const sim = backend === 'js' ? new Simulation(442) : new WasmRuntime(module, 442);
        for (let tick = 0; tick < 1_000_000; tick += 1000) sim.advance(1000);
        if (!sim.metabolism.alive) throw new Error('Profile fixture died during warmup');
        (globalThis as unknown as { allocationFixture: unknown }).allocationFixture = sim;
      }, backend);
      await cdp.send('HeapProfiler.collectGarbage');
      await cdp.send('HeapProfiler.startSampling', options);
      const measured = await page.evaluate(() => {
        const sim = (globalThis as unknown as { allocationFixture: { advance(ticks: number): void; tick: number; arena: { wasmMemory?: { growthAttempts: number } } } }).allocationFixture;
        const start = performance.now();
        sim.advance(10_000);
        return { elapsedMs: performance.now() - start, tick: sim.tick, growthAttempts: sim.arena.wasmMemory?.growthAttempts ?? 0 };
      });
      const profile = (await cdp.send('HeapProfiler.stopSampling')).profile;
      const rows = flattened(profile);
      const hash = await page.evaluate(async () => {
        const sim = (globalThis as unknown as { allocationFixture: { snapshot(): Uint8Array; validate(): void } }).allocationFixture;
        sim.validate();
        const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(sim.snapshot()));
        return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
      });
      const prefix = `${backend}-${repetition}`;
      await writeFile(join(output, `${prefix}.heapprofile`), JSON.stringify(profile));
      await writeFile(join(output, `${prefix}-stacks.json`), JSON.stringify(rows, null, 2) + '\n');
      runs.push({ backend, repetition, warmupTicks: 1_000_000, warmupBatchTicks: 1000, measuredTicks: 10_000, ...measured,
        estimatedNumericalRuntimeBytes: rows.filter(row => row.numericalRuntime).reduce((sum, row) => sum + row.estimatedBytes, 0),
        estimatedHarnessUiOrUnattributedBytes: rows.filter(row => !row.numericalRuntime).reduce((sum, row) => sum + row.estimatedBytes, 0),
        snapshotSha256: hash, profileArtifact: `${prefix}.heapprofile`, stacksArtifact: `${prefix}-stacks.json` });
    }
  }
  const binaryAfter = await readFile(join(root, 'public/wasm/alife-core.wasm'));
  const artifactStable = createHash('sha256').update(binaryAfter).digest('hex') === kernelSha256;
  const sourceStable = JSON.stringify(sourceHashes) === JSON.stringify(await captureSourceHashes());
  const allContinuationHashesEqual = new Set(runs.map(run => run.snapshotSha256)).size === 1;
  const report = { schemaVersion: 1, generatedAt: new Date().toISOString(), browser: browser.version(), kernelSha256,
    artifactStable, sourceHashes, sourceStable, options, collectedWitnessEstimatedBytes, allContinuationHashesEqual, runs,
    limitations: [
      'Poisson sampling estimates allocation volume; zero sampled bytes does not prove zero host allocations.',
      'The inspected target is the Chrome page main thread. The interactive app worker is not the profiled numerical fixture.',
      'Numerical attribution follows core/biology/simulation call-stack ancestry; raw UI, protocol and unattributed stacks are retained separately.',
      'Browser GC events are not measured here; Node GCProfiler reports are separate evidence.',
      'This measures one captured kernel and practice workload; it does not qualify all v3 framework capacity.',
    ], milestoneM001Qualified: false };
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ artifact: join(output, 'report.json'), browser: report.browser,
    artifactStable, allContinuationHashesEqual, runs: runs.map(({ backend, repetition, estimatedNumericalRuntimeBytes, growthAttempts }) =>
      ({ backend, repetition, estimatedNumericalRuntimeBytes, growthAttempts })), milestoneM001Qualified: false }, null, 2));
  if (!artifactStable || !sourceStable || !allContinuationHashesEqual || runs.some(run => run.growthAttempts !== 0)) process.exitCode = 1;
} finally { await browser.close(); await server.close(); }
