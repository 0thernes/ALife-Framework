import { Simulation, LESIONS } from './simulation.ts';
import { milestones } from './spec/status.ts';
import { probeBrowserCapabilities } from './core/capabilities.ts';
import { WasmRuntime } from './core/wasm-runtime.ts';
import { createFoundationOrgans } from './biology/runtime-organs.ts';
import type { LesionName } from './biology/metabolism.ts';
import { createTelemetrySchema, encodeTelemetry } from './core/telemetry-codec.ts';
import type { TelemetrySchema } from './core/telemetry-codec.ts';
import { sharedTelemetryAvailable, createSharedTelemetryBuffer, SharedTelemetryWriter, DoubleBufferTelemetryPublisher } from './core/telemetry-transport.ts';
import type { WorkerInput, WorkerOutput } from './protocol.ts';

let sim: Simulation | WasmRuntime;
let compiledModule: WebAssembly.Module | null = null;
let organs: ReturnType<typeof createFoundationOrgans>;
let running = false, speed = 1, lastWall = performance.now(), lastEmit = 0, credit = 0;
const emit = (message: WorkerOutput): void => postMessage(message);
let telemetrySchema: TelemetrySchema;
let telemetryPayload: Float64Array;
let sharedWriter: SharedTelemetryWriter | undefined;
let transferPublisher: DoubleBufferTelemetryPublisher | undefined;
let observerDirty = false;
const publishTelemetry = (): void => {
  if (sharedWriter) { sharedWriter.write(telemetryPayload); observerDirty = false; }
  else if (transferPublisher) observerDirty = !transferPublisher.publish(telemetryPayload);
};
const telemetry = (): void => {
  if (!sim || !telemetrySchema) return;
  encodeTelemetry(sim.telemetry(running, speed), telemetrySchema, telemetryPayload);
  publishTelemetry(); lastEmit = performance.now();
};
function initializeTelemetry(): void {
  telemetrySchema = createTelemetrySchema(sim.telemetry());
  telemetryPayload = new Float64Array(telemetrySchema.length);
  if (sharedTelemetryAvailable(globalThis)) {
    const sharedBuffer = createSharedTelemetryBuffer(telemetrySchema.length);
    sharedWriter = new SharedTelemetryWriter(sharedBuffer, telemetrySchema.length);
    emit({ type: 'telemetry-init', schema: telemetrySchema, sharedBuffer });
  } else {
    transferPublisher = new DoubleBufferTelemetryPublisher(telemetrySchema.length, (frame, transfer) => {
      const message: WorkerOutput = { type: 'telemetry-frame', frame };
      postMessage(message, { transfer });
    });
    emit({ type: 'telemetry-init', schema: telemetrySchema });
  }
}
const fail = (error: unknown): void => {
  running = false; credit = 0;
  emit({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  telemetry();
};

setInterval(() => {
  if (!sim || !running) return;
  const now = performance.now();
  // Bound the work per event-loop turn. Wall-clock pacing never enters the
  // simulator state; slowing the browser cannot skip simulation ticks.
  credit += Math.min(now - lastWall, 250) * speed * 2;
  lastWall = now;
  const ticks = Math.min(20_000, Math.floor(credit));
  credit -= ticks;
  try {
    sim.advance(ticks);
    if (!sim.metabolism.alive) { running = false; credit = 0; telemetry(); }
    else if (now - lastEmit >= 100) telemetry();
  } catch (error) { fail(error); }
}, 16);

onmessage = async (event: MessageEvent<WorkerInput>) => {
  try {
    await ready;
    const message = event.data;
    switch (message.type) {
      case 'telemetry-return':
        // Acknowledgements never advance the simulation or generate new frames.
        // If both buffers were held, deliver the latest paused state when one returns.
        if (transferPublisher?.reclaim(message.slot, message.sequence, message.buffer) && observerDirty) publishTelemetry();
        return;
      case 'run': running = sim.metabolism.alive; lastWall = performance.now(); break;
      case 'pause': running = false; credit = 0; break;
      case 'step': running = false; credit = 0; sim.advance(2000); break;
      case 'reset': sim = compiledModule ? new WasmRuntime(compiledModule, message.seed) : new Simulation(message.seed); organs = createFoundationOrgans(sim); running = false; credit = 0; break;
      case 'speed':
        if (![1, 10, 60].includes(message.value)) throw new Error('Unsupported pacing speed.');
        speed = message.value; credit = 0; lastWall = performance.now(); break;
      case 'food':
        if (typeof message.enabled !== 'boolean') throw new Error('Food switch must be boolean.');
        sim.setFood(message.enabled); break;
      case 'lesion':
        if (!LESIONS.includes(message.name as typeof LESIONS[number])) throw new Error('Unknown lesion.');
        if (message.name === 'none') sim.setLesion('none');
        else organs.get(message.name as LesionName)!.lesion(0);
        break;
      case 'organ-write': {
        const organ = organs.get(message.organ as LesionName);
        if (!organ) throw new Error('Unknown implemented organ');
        organ.writeState(message.port, message.value, message.unit); break;
      }
      case 'organ-stimulus': {
        const organ = organs.get(message.organ as LesionName);
        if (!organ) throw new Error('Unknown implemented organ');
        organ.stimulate(message.port, message.delta, message.unit); break;
      }
      case 'snapshot': {
        const bytes = sim.snapshot(), tick = sim.tick;
        const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
        const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
        emit({ type: 'snapshot', bytes, hash, tick }); break;
      }
      case 'restore': {
        if (!(message.bytes instanceof Uint8Array) || message.bytes.byteLength > 16 * 1024 * 1024) throw new Error('Checkpoint is invalid or exceeds 16 MiB.');
        const restored = compiledModule ? WasmRuntime.restore(compiledModule, message.bytes) : Simulation.restore(message.bytes);
        sim = restored; organs = createFoundationOrgans(sim); running = false; credit = 0; break;
      }
      default: throw new Error('Unknown worker command.');
    }
    telemetry();
  } catch (error) { fail(error); }
};
const ready = (async () => {
  try {
    // This relative path resolves from /src/worker.ts in development and from
    // /assets/worker-*.js in the production build to the same public artifact.
    const binaryPath = '../wasm/alife-core.wasm';
    const receiptPath = '../wasm/alife-core.build.json';
    const [binaryResponse, receiptResponse] = await Promise.all([
      fetch(new URL(binaryPath, import.meta.url)), fetch(new URL(receiptPath, import.meta.url)),
    ]);
    if (!binaryResponse.ok || !receiptResponse.ok) throw new Error('Compiled backend artifact unavailable');
    const bytes = await binaryResponse.arrayBuffer();
    const buildReceipt = await receiptResponse.json() as { wasmSha256?: string };
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
    if (hash !== buildReceipt.wasmSha256) throw new Error('Compiled backend digest disagrees with its build receipt');
    const candidate = await WebAssembly.compile(bytes);
    const runtime = new WasmRuntime(candidate);
    runtime.validate();
    sim = runtime; compiledModule = candidate;
  } catch (error) {
    sim = new Simulation();
    emit({ type: 'backend-status', backend: 'js-reference', reason: error instanceof Error ? error.message : String(error) });
  }
  emit({ type: 'milestones', data: milestones });
  organs = createFoundationOrgans(sim);
  initializeTelemetry();
  void probeBrowserCapabilities().then(data => emit({ type: 'capabilities', data: { ...data,
    selectedTransport: sharedWriter ? 'shared-seqlock' : 'double-buffer-transfer' } }));
  telemetry();
})();
