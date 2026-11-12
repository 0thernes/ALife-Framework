import { Simulation, LESIONS } from './simulation.ts';
import { milestones } from './spec/status.ts';
import type { WorkerInput, WorkerOutput } from './protocol.ts';

let sim = new Simulation();
let running = false, speed = 1, lastWall = performance.now(), lastEmit = 0, credit = 0;
const emit = (message: WorkerOutput): void => postMessage(message);
const telemetry = (): void => { emit({ type: 'telemetry', data: sim.telemetry(running, speed) }); lastEmit = performance.now(); };
const fail = (error: unknown): void => {
  running = false; credit = 0;
  emit({ type: 'error', message: error instanceof Error ? error.message : String(error) });
  telemetry();
};

setInterval(() => {
  if (!running) return;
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
    const message = event.data;
    switch (message.type) {
      case 'run': running = sim.metabolism.alive; lastWall = performance.now(); break;
      case 'pause': running = false; credit = 0; break;
      case 'step': running = false; credit = 0; sim.advance(2000); break;
      case 'reset': sim = new Simulation(message.seed); running = false; credit = 0; break;
      case 'speed':
        if (![1, 10, 60].includes(message.value)) throw new Error('Unsupported pacing speed.');
        speed = message.value; credit = 0; lastWall = performance.now(); break;
      case 'food':
        if (typeof message.enabled !== 'boolean') throw new Error('Food switch must be boolean.');
        sim.setFood(message.enabled); break;
      case 'lesion':
        if (!LESIONS.includes(message.name as typeof LESIONS[number])) throw new Error('Unknown lesion.');
        sim.setLesion(message.name); break;
      case 'snapshot': {
        const bytes = sim.snapshot(), tick = sim.tick;
        const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(bytes));
        const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
        emit({ type: 'snapshot', bytes, hash, tick }); break;
      }
      case 'restore': {
        if (!(message.bytes instanceof Uint8Array) || message.bytes.byteLength > 16 * 1024 * 1024) throw new Error('Checkpoint is invalid or exceeds 16 MiB.');
        const restored = Simulation.restore(message.bytes);
        sim = restored; running = false; credit = 0; break;
      }
      default: throw new Error('Unknown worker command.');
    }
    telemetry();
  } catch (error) { fail(error); }
};
emit({ type: 'milestones', data: milestones });
telemetry();
