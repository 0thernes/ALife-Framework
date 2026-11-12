/**
 * Observed allocation evidence, never a zero-allocation proof.
 * Run: node scripts/profile-allocations.ts [--output artifacts/allocations]
 * Uses V8 Inspector sampling with both major/minor collected-object flags enabled.
 */
import { Session } from 'node:inspector';
import type { HeapProfiler } from 'node:inspector';
import { GCProfiler } from 'node:v8';
import { performance } from 'node:perf_hooks';
import { createHash } from 'node:crypto';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { Simulation } from '../src/simulation.ts';
import { WasmRuntime } from '../src/core/wasm-runtime.ts';
import { decodeSnapshot } from '../src/core/snapshot.ts';
type ProfileBackend = 'js' | 'wasm-memory' | 'wasm-compute';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const WARMUP_TICKS = 1_000_000;
const WARMUP_BATCH_TICKS = 1000;
const MEASURED_TICKS = 10_000;
const SAMPLING_INTERVAL_BYTES = 64;
const REPETITIONS = 3;
const SAMPLING_OPTIONS = {
  samplingInterval: SAMPLING_INTERVAL_BYTES,
  stackDepth: 128,
  includeObjectsCollectedByMajorGC: true,
  includeObjectsCollectedByMinorGC: true,
};

interface SampleNode extends HeapProfiler.SamplingHeapProfileNode { id?: number; children: SampleNode[] }
interface SamplingProfile { head: SampleNode; samples?: { size: number; nodeId: number; ordinal: number }[] }
interface Frame { functionName: string; url: string; line: number; column: number }
interface AttributedAllocation { estimatedBytes: number; runtime: boolean; stack: Frame[] }

function post<T = Record<string, never>>(session: Session, method: string, params: object = {}): Promise<T> {
  return new Promise((resolveCall, reject) => {
    session.post(method, params, (error, value) => error ? reject(error) : resolveCall(value as T));
  });
}

function sourcePath(url: string): string {
  let decoded = url;
  try { decoded = decodeURIComponent(url); } catch { /* Preserve unfamiliar Inspector URL as evidence. */ }
  return decoded.replaceAll('\\', '/');
}

function classify(profile: SamplingProfile): AttributedAllocation[] {
  const rows: AttributedAllocation[] = [];
  const runtimePrefix = sourcePath(pathToFileURL(join(ROOT, 'src')).href) + '/';
  function visit(node: SampleNode, parents: Frame[], runtimeParent: boolean): void {
    const path = sourcePath(node.callFrame.url);
    const runtime = runtimeParent || path.startsWith(runtimePrefix);
    const stack = [...parents, { functionName: node.callFrame.functionName, url: node.callFrame.url,
      line: node.callFrame.lineNumber + 1, column: node.callFrame.columnNumber + 1 }];
    if (node.selfSize > 0) rows.push({ estimatedBytes: node.selfSize, runtime, stack });
    for (const child of node.children) visit(child, stack, runtime);
  }
  visit(profile.head, [], false);
  return rows.sort((a, b) => b.estimatedBytes - a.estimatedBytes);
}

let calibrationEscape: object[] | null = null;
function collectedAllocationWitness(): void {
  const objects: object[] = [];
  for (let i = 0; i < 8192; i++) objects.push({ index: i, payload: `allocation-calibration-${i}`.repeat(4) });
  calibrationEscape = objects;
}

async function calibration(session: Session, output: string): Promise<{ collectedWitnessEstimatedBytes: number; confirmed: boolean }> {
  await post(session, 'HeapProfiler.collectGarbage');
  await post(session, 'HeapProfiler.startSampling', SAMPLING_OPTIONS);
  collectedAllocationWitness();
  if (calibrationEscape?.length !== 8192) throw new Error('Allocation calibration did not execute');
  calibrationEscape = null;
  // All witness references are gone before a forced major GC. The resulting profile must
  // still retain its allocation stack or the run cannot claim collected-object support.
  await post(session, 'HeapProfiler.collectGarbage');
  const { profile } = await post<{ profile: SamplingProfile }>(session, 'HeapProfiler.stopSampling');
  const attributed = classify(profile);
  const collectedWitnessEstimatedBytes = attributed.filter(row => row.stack.some(frame => frame.functionName === 'collectedAllocationWitness'))
    .reduce((sum, row) => sum + row.estimatedBytes, 0);
  await writeFile(join(output, 'collection-calibration.heapprofile'), JSON.stringify(profile));
  await writeFile(join(output, 'collection-calibration-stacks.json'), JSON.stringify(attributed, null, 2) + '\n');
  return { collectedWitnessEstimatedBytes, confirmed: collectedWitnessEstimatedBytes > 0 };
}

async function sourceHashes(): Promise<Record<string, string>> {
  const files = ['src/simulation.ts', 'scripts/profile-allocations.ts', 'public/wasm/alife-core.wasm',
    'public/wasm/alife-core.build.json', 'kernels/wasm-core/src/lib.rs', 'kernels/wasm-core/src/state.rs'];
  for (const folder of ['src/core', 'src/biology']) {
    for (const entry of await readdir(join(ROOT, folder))) if (entry.endsWith('.ts')) files.push(`${folder}/${entry}`);
  }
  const result: Record<string, string> = {};
  for (const file of files.sort()) result[file] = createHash('sha256').update(await readFile(join(ROOT, file))).digest('hex');
  return result;
}

function initializedSimulation(backend: ProfileBackend, module: WebAssembly.Module): Simulation | WasmRuntime {
  if (backend === 'wasm-compute') return new WasmRuntime(module, 442);
  const sim = new Simulation(442);
  if (backend === 'js') return sim;
  const decoded = decodeSnapshot(sim.snapshot(), { memoryBackend: 'wasm' });
  return new Simulation(decoded.seed, decoded);
}

async function measure(session: Session, module: WebAssembly.Module, backend: ProfileBackend, repetition: number, output: string) {
  const sim = initializedSimulation(backend, module);
  // Warm the JS/WASM boundary as well as the numerical loop, not just one giant call.
  for (let tick = 0; tick < WARMUP_TICKS; tick += WARMUP_BATCH_TICKS) sim.advance(WARMUP_BATCH_TICKS);
  if (!sim.metabolism.alive) throw new Error('Profiling fixture died during warmup; refusing to measure an inactive metabolism');
  // Force collection only before the measurement. Zero GC is not an allocation metric.
  await post(session, 'HeapProfiler.collectGarbage');
  const beforeBuffer = sim.arena.buffer;
  const beforePhysicalBytes = sim.arena.allocatedByteLength;
  const growthAttemptsBefore = sim.arena.wasmMemory?.growthAttempts ?? 0;
  const gc = new GCProfiler();
  await post(session, 'HeapProfiler.startSampling', SAMPLING_OPTIONS);
  gc.start();
  const started = performance.now();
  sim.advance(MEASURED_TICKS);
  const elapsedMs = performance.now() - started;
  const gcReport = gc.stop();
  const { profile } = await post<{ profile: SamplingProfile }>(session, 'HeapProfiler.stopSampling');
  // Everything below is outside the measured simulation and sample interval.
  const allocations = classify(profile);
  const runtime = allocations.filter(row => row.runtime);
  const harness = allocations.filter(row => !row.runtime);
  sim.arena.wasmMemory?.assertStable();
  sim.validate();
  const prefix = `${backend}-${repetition + 1}`;
  await writeFile(join(output, `${prefix}.heapprofile`), JSON.stringify(profile));
  await writeFile(join(output, `${prefix}-stacks.json`), JSON.stringify(allocations, null, 2) + '\n');
  await writeFile(join(output, `${prefix}-gc.json`), JSON.stringify(gcReport, null, 2) + '\n');
  return {
    backend, repetition: repetition + 1, seed: sim.seed, warmupTicks: WARMUP_TICKS, warmupBatchTicks: WARMUP_BATCH_TICKS, measuredTicks: MEASURED_TICKS,
    startTick: WARMUP_TICKS, endTick: sim.tick, elapsedMs,
    estimatedRuntimeAllocationBytes: runtime.reduce((sum, row) => sum + row.estimatedBytes, 0),
    estimatedHarnessOrUnattributedBytes: harness.reduce((sum, row) => sum + row.estimatedBytes, 0),
    sampledAllocationRecords: profile.samples?.length ?? null,
    runtimeAllocationStackCount: runtime.length,
    gcEvents: gcReport.statistics.length,
    gcCostMicroseconds: gcReport.statistics.reduce((sum, event) => sum + event.cost, 0),
    gcScope: 'Synchronous advance interval plus GC-profiler start/stop overhead; no forced collection during ticks.',
    canonicalArenaBytes: sim.arena.byteLength, allocatedArenaBytes: beforePhysicalBytes,
    bufferIdentityUnchanged: sim.arena.buffer === beforeBuffer,
    physicalBytesUnchanged: sim.arena.buffer.byteLength === beforePhysicalBytes,
    guardedWasmGrowthAttempts: (sim.arena.wasmMemory?.growthAttempts ?? 0) - growthAttemptsBefore,
    snapshotSha256: createHash('sha256').update(sim.snapshot()).digest('hex'),
    artifacts: { profile: `${prefix}.heapprofile`, stacks: `${prefix}-stacks.json`, gc: `${prefix}-gc.json` },
  };
}

const args = process.argv.slice(2);
if (args.length !== 0 && (args.length !== 2 || args[0] !== '--output')) throw new Error('Usage: node scripts/profile-allocations.ts [--output DIRECTORY]');
const output = resolve(ROOT, args[1] ?? 'artifacts/allocations');
await mkdir(output, { recursive: true });
const hashesBefore = await sourceHashes();
const wasmModule = new WebAssembly.Module(await readFile(join(ROOT, 'public/wasm/alife-core.wasm')));
const session = new Session();
session.connect();
try {
  await post(session, 'HeapProfiler.enable');
  const collection = await calibration(session, output);
  if (!collection.confirmed) throw new Error('Collected-allocation calibration failed; refusing to report misleading surviving-object-only evidence');
  const runs = [];
  for (const backend of ['js', 'wasm-memory', 'wasm-compute'] as const) {
    for (let repetition = 0; repetition < REPETITIONS; repetition++) runs.push(await measure(session, wasmModule, backend, repetition, output));
  }
  const hashesAfter = await sourceHashes();
  const sourceStable = JSON.stringify(hashesBefore) === JSON.stringify(hashesAfter);
  let revision: string | null = null;
  try { revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { /* An uncommitted initial repository still gets source hashes. */ }
  const allHashesEqual = new Set(runs.map(run => run.snapshotSha256)).size === 1;
  const report = {
    schemaVersion: 1, generatedAt: new Date().toISOString(), revision,
    runtime: { node: process.version, v8: process.versions.v8, platform: process.platform, arch: process.arch },
    sourceHashes: hashesBefore, sourceStableDuringMeasurement: sourceStable,
    method: 'Node Inspector HeapProfiler Poisson allocation sampling; major/minor collected objects requested and collected-allocation calibration retained.',
    samplingOptions: SAMPLING_OPTIONS, collectionCalibration: collection,
    limitations: [
      'Sampling estimates allocation volume; zero sampled bytes is not proof of zero allocations.',
      'All raw call stacks are retained. Runtime attribution follows src/ stack ancestry; other samples are harness or unattributed.',
      'GC counts and durations are reported separately and cannot substitute for allocation measurement.',
      'No net-heap delta is presented as allocated bytes.',
      'js and wasm-memory run arithmetic in JavaScript; wasm-compute runs the current bootstrap numerical loop in compiled WASM.',
      'The guarded growth counter covers normal .grow calls; hostile same-realm prototype bypass is outside its boundary.',
      'Only this seed, workload, runtime and captured source hashes were measured; all M001 requirements are not qualified.',
    ],
    allContinuationHashesEqual: allHashesEqual,
    milestoneM001: { qualified: false, reason: 'Allocation sampling is not an exhaustive zero-allocation proof; full framework capacity remains unimplemented.' },
    runs,
  };
  await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2) + '\n');
  console.log(JSON.stringify({ artifact: relative(ROOT, join(output, 'report.json')), sourceStable,
    collectedAllocationCalibration: collection.confirmed, allHashesEqual,
    runs: runs.map(({ backend, repetition, estimatedRuntimeAllocationBytes, gcEvents, guardedWasmGrowthAttempts }) =>
      ({ backend, repetition, estimatedRuntimeAllocationBytes, gcEvents, guardedWasmGrowthAttempts })),
    milestoneM001Qualified: false }, null, 2));
  if (!sourceStable || !allHashesEqual || runs.some(run => !run.bufferIdentityUnchanged || !run.physicalBytesUnchanged || run.guardedWasmGrowthAttempts !== 0)) process.exitCode = 1;
} finally { session.disconnect(); }
