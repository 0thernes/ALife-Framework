/** Bounded, lossy observer transport. Never store authoritative simulation state here. */
export const TELEMETRY_HEADER_BYTES = 16;
export const MAX_TELEMETRY_ELEMENTS = 8192;
export const MAX_READ_ATTEMPTS = 3;
const SEQUENCE = 0, PUBLISHED = 1, LENGTH = 2, VERSION = 3;
const TRANSPORT_VERSION = 1;

function checkLength(length: number): void {
  if (!Number.isInteger(length) || length < 1 || length > MAX_TELEMETRY_ELEMENTS) throw new RangeError('Telemetry length must be 1–8192 float64 values');
}
function checkPayload(payload: Float64Array, length: number): void {
  if (!(payload instanceof Float64Array) || payload.length !== length) throw new RangeError('Telemetry payload length mismatch');
  for (let i = 0; i < length; i++) if (!Number.isFinite(payload[i])) throw new RangeError('Telemetry payload must be finite');
}

/** Browser capability policy; no inference from constructor availability alone. */
export function sharedTelemetryAvailable(scope: { crossOriginIsolated?: boolean; SharedArrayBuffer?: unknown }): boolean {
  return scope.crossOriginIsolated === true && typeof scope.SharedArrayBuffer === 'function';
}

export function createSharedTelemetryBuffer(length: number): SharedArrayBuffer {
  checkLength(length);
  if (typeof SharedArrayBuffer !== 'function') throw new Error('SharedArrayBuffer is unavailable');
  const buffer = new SharedArrayBuffer(TELEMETRY_HEADER_BYTES + length * 8);
  const header = new Int32Array(buffer, 0, 4);
  Atomics.store(header, LENGTH, length);
  Atomics.store(header, VERSION, TRANSPORT_VERSION);
  return buffer;
}

function checkShared(buffer: SharedArrayBuffer, length: number): Int32Array {
  checkLength(length);
  if (typeof SharedArrayBuffer !== 'function' || !(buffer instanceof SharedArrayBuffer) ||
      buffer.byteLength !== TELEMETRY_HEADER_BYTES + length * 8) throw new RangeError('Invalid shared telemetry buffer');
  const header = new Int32Array(buffer, 0, 4);
  if (Atomics.load(header, LENGTH) !== length || Atomics.load(header, VERSION) !== TRANSPORT_VERSION) throw new Error('Shared telemetry schema mismatch');
  return header;
}

export class SharedTelemetryWriter {
  readonly length: number;
  private readonly header: Int32Array;
  private readonly words: Uint32Array;
  private readonly scratch: Float64Array;
  private readonly scratchWords: Uint32Array;
  publishedFrames = 0;

  constructor(buffer: SharedArrayBuffer, length: number) {
    this.header = checkShared(buffer, length);
    this.length = length;
    this.words = new Uint32Array(buffer, TELEMETRY_HEADER_BYTES, length * 2);
    this.scratch = new Float64Array(length);
    this.scratchWords = new Uint32Array(this.scratch.buffer);
  }

  /** One owner/writer only. Sequence return value is unsigned and wraps at 32 bits. */
  write(payload: Float64Array): number {
    checkPayload(payload, this.length);
    this.scratch.set(payload);
    const previous = Atomics.load(this.header, SEQUENCE);
    if ((previous & 1) !== 0 || Atomics.compareExchange(this.header, SEQUENCE, previous, (previous + 1) | 0) !== previous) {
      throw new Error('Shared telemetry already has an active writer');
    }
    // Payload uses atomic words at the same access size in both actors. The seqlock
    // rejects a mixed frame; observers never read concurrently written float64s.
    for (let i = 0; i < this.words.length; i++) Atomics.store(this.words, i, this.scratchWords[i]);
    Atomics.store(this.header, PUBLISHED, 1);
    const complete = (previous + 2) | 0;
    Atomics.store(this.header, SEQUENCE, complete);
    this.publishedFrames++;
    return complete >>> 0;
  }
}

export class SharedTelemetryReader {
  readonly length: number;
  private readonly header: Int32Array;
  private readonly words: Uint32Array;
  private readonly scratch: Float64Array;
  private readonly scratchWords: Uint32Array;
  private hasRead = false;
  lastSequence = 0;
  lastReadAttempts = 0;
  gapCount = 0;
  retryMisses = 0;

  constructor(buffer: SharedArrayBuffer, length: number) {
    this.header = checkShared(buffer, length);
    this.length = length;
    this.words = new Uint32Array(buffer, TELEMETRY_HEADER_BYTES, length * 2);
    this.scratch = new Float64Array(length);
    this.scratchWords = new Uint32Array(this.scratch.buffer);
  }

  /** Returns false after at most three attempts and preserves the caller's last frame. */
  readInto(destination: Float64Array): boolean {
    if (!(destination instanceof Float64Array) || destination.length !== this.length) throw new RangeError('Telemetry destination length mismatch');
    this.lastReadAttempts = 0;
    if (Atomics.load(this.header, PUBLISHED) !== 1) return false;
    for (let attempt = 0; attempt < MAX_READ_ATTEMPTS; attempt++) {
      this.lastReadAttempts++;
      const before = Atomics.load(this.header, SEQUENCE);
      if ((before & 1) !== 0) continue;
      for (let i = 0; i < this.words.length; i++) this.scratchWords[i] = Atomics.load(this.words, i);
      const after = Atomics.load(this.header, SEQUENCE);
      if (before !== after || (after & 1) !== 0) continue;
      const sequence = after >>> 0;
      const advance = ((sequence - this.lastSequence) >>> 0) / 2;
      if ((!this.hasRead || sequence !== this.lastSequence) && advance > 1) this.gapCount += advance - 1;
      this.lastSequence = sequence;
      this.hasRead = true;
      destination.set(this.scratch);
      return true;
    }
    this.retryMisses++;
    return false;
  }
}

export interface TransferTelemetryFrame {
  kind: 'alife-telemetry-frame';
  slot: 0 | 1;
  sequence: number;
  gapCount: number;
  buffer: ArrayBuffer;
}
export type TelemetrySend = (frame: TransferTelemetryFrame, transferList: ArrayBuffer[]) => void;
interface TransferSlot {
  inFlight: boolean;
  view: Float64Array;
  packet: TransferTelemetryFrame;
  transferList: ArrayBuffer[];
}
function transferSlot(slot: 0 | 1, length: number): TransferSlot {
  const buffer = new ArrayBuffer(length * 8);
  return { inFlight: false, view: new Float64Array(buffer),
    packet: { kind: 'alife-telemetry-frame', slot, sequence: 0, gapCount: 0, buffer }, transferList: [buffer] };
}

/** Application-owned two-buffer transfer protocol. No pending queue and no waiting. */
export class DoubleBufferTelemetryPublisher {
  readonly length: number;
  private readonly send: TelemetrySend;
  private readonly slots: readonly [TransferSlot, TransferSlot];
  private sequence = 0;
  sentFrames = 0;
  gapCount = 0;
  sendFailures = 0;
  rejectedReturns = 0;

  constructor(length: number, send: TelemetrySend) {
    checkLength(length);
    if (typeof send !== 'function') throw new TypeError('Telemetry sender is required');
    this.length = length;
    this.send = send;
    this.slots = [transferSlot(0, length), transferSlot(1, length)];
  }

  get inFlight(): number { return Number(this.slots[0].inFlight) + Number(this.slots[1].inFlight); }

  publish(payload: Float64Array): boolean {
    checkPayload(payload, this.length);
    if (this.sequence >= Number.MAX_SAFE_INTEGER) { this.gapCount++; return false; }
    const sequence = ++this.sequence;
    const slot = !this.slots[0].inFlight ? this.slots[0] : !this.slots[1].inFlight ? this.slots[1] : null;
    if (!slot) { this.gapCount++; return false; }
    slot.view.set(payload);
    slot.packet.sequence = sequence;
    slot.packet.gapCount = this.gapCount;
    slot.inFlight = true;
    try {
      this.send(slot.packet, slot.transferList);
      this.sentFrames++;
      return true;
    } catch {
      this.sendFailures++;
      this.gapCount++;
      // A callback may throw after transferring. Keep that slot in flight if detached.
      if (slot.packet.buffer.byteLength === this.length * 8) slot.inFlight = false;
      return false;
    }
  }

  /** Call on a returned transferable message, outside the simulation tick. */
  reclaim(slotId: number, sequence: number, buffer: ArrayBuffer): boolean {
    if ((slotId !== 0 && slotId !== 1) || !Number.isSafeInteger(sequence) || sequence < 1 ||
        !(buffer instanceof ArrayBuffer) || buffer.byteLength !== this.length * 8) {
      this.rejectedReturns++; return false;
    }
    const slot = this.slots[slotId];
    if (!slot.inFlight || slot.packet.sequence !== sequence) { this.rejectedReturns++; return false; }
    slot.packet.buffer = buffer;
    slot.transferList[0] = buffer;
    slot.view = new Float64Array(buffer);
    slot.inFlight = false;
    return true;
  }
}
