import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Worker, MessageChannel } from 'node:worker_threads';
import { once } from 'node:events';
import {
  createSharedTelemetryBuffer, SharedTelemetryWriter, SharedTelemetryReader,
  DoubleBufferTelemetryPublisher, sharedTelemetryAvailable, MAX_READ_ATTEMPTS,
} from '../src/core/telemetry-transport.ts';
import type { TransferTelemetryFrame } from '../src/core/telemetry-transport.ts';

test('browser shared capability requires actual cross-origin isolation', () => {
  assert.equal(sharedTelemetryAvailable({ SharedArrayBuffer }), false);
  assert.equal(sharedTelemetryAvailable({ SharedArrayBuffer, crossOriginIsolated: false }), false);
  assert.equal(sharedTelemetryAvailable({ crossOriginIsolated: true }), false);
  assert.equal(sharedTelemetryAvailable({ SharedArrayBuffer, crossOriginIsolated: true }), true);
});

test('seqlock returns consistent frames, counts skips, and bounds failure to three attempts', () => {
  const shared = createSharedTelemetryBuffer(4);
  const writer = new SharedTelemetryWriter(shared, 4), reader = new SharedTelemetryReader(shared, 4);
  const source = new Float64Array([0.25, 2, -3, 1e-300]), destination = new Float64Array([9, 9, 9, 9]);
  assert.equal(reader.readInto(destination), false);
  writer.write(source); writer.write(source); writer.write(source);
  assert.equal(reader.readInto(destination), true);
  assert.deepEqual(destination, source);
  assert.equal(reader.gapCount, 2);
  const before = destination.slice();
  Atomics.store(new Int32Array(shared, 0, 4), 0, 7);
  assert.equal(reader.readInto(destination), false);
  assert.equal(reader.lastReadAttempts, MAX_READ_ATTEMPTS);
  assert.deepEqual(destination, before);
  assert.equal(reader.retryMisses, 1);
});

test('invalid source cannot leave an odd publication sequence', () => {
  const shared = createSharedTelemetryBuffer(1), writer = new SharedTelemetryWriter(shared, 1);
  assert.throws(() => writer.write(new Float64Array([NaN])), /finite/);
  assert.equal(Atomics.load(new Int32Array(shared, 0, 4), 0), 0);
  assert.throws(() => createSharedTelemetryBuffer(0));
  assert.throws(() => createSharedTelemetryBuffer(8193));
});

test('actual worker concurrency never accepts a torn shared frame', { timeout: 20000 }, async () => {
  const length = 128, shared = createSharedTelemetryBuffer(length), done = new SharedArrayBuffer(4);
  const reader = new SharedTelemetryReader(shared, length), output = new Float64Array(length), flag = new Int32Array(done);
  const worker = new Worker(`
    const { workerData, parentPort } = require('node:worker_threads');
    (async () => {
      const { SharedTelemetryWriter } = await import(workerData.moduleUrl);
      const writer = new SharedTelemetryWriter(workerData.shared, workerData.length);
      const payload = new Float64Array(workerData.length);
      parentPort.postMessage('ready');
      await new Promise(resolve => parentPort.once('message', resolve));
      for (let frame = 1; frame <= 20000; frame++) {
        for (let i = 0; i < payload.length; i++) payload[i] = frame * 256 + i;
        writer.write(payload);
      }
      Atomics.store(new Int32Array(workerData.done), 0, 1);
    })().catch(error => { throw error; });
  `, { eval: true, workerData: { shared, done, length, moduleUrl: new URL('../src/core/telemetry-transport.ts', import.meta.url).href } });
  const exited = once(worker, 'exit');
  let accepted = 0, polls = 0;
  try {
    await once(worker, 'message');
    worker.postMessage('start');
    const deadline = performance.now() + 10000;
    while (Atomics.load(flag, 0) === 0 && performance.now() < deadline) {
      if (reader.readInto(output)) {
        accepted++;
        for (let i = 1; i < length; i++) assert.equal(output[i], output[0] + i);
      }
      polls++;
      if (polls % 1000 === 0) await new Promise<void>(resolve => setImmediate(resolve));
    }
    assert.equal(Atomics.load(flag, 0), 1, 'writer finishes within bounded test polls');
    assert.equal(reader.readInto(output), true);
    assert.equal(output[0], 20000 * 256);
    assert.ok(accepted > 0);
    const [code] = await exited;
    assert.equal(code, 0);
  } finally { await worker.terminate(); }
});

test('two transferable buffers enforce ownership and drop only telemetry for a slow consumer', async () => {
  const { port1, port2 } = new MessageChannel();
  const frames: TransferTelemetryFrame[] = [];
  port2.on('message', frame => frames.push(frame));
  const publisher = new DoubleBufferTelemetryPublisher(3, (frame, transfer) => port1.postMessage(frame, transfer));
  const source = new Float64Array([1, 2, 3]), before = source.slice();
  try {
    assert.equal(publisher.publish(source), true);
    assert.equal(publisher.publish(source), true);
    for (let i = 0; i < 100; i++) assert.equal(publisher.publish(source), false);
    assert.equal(publisher.inFlight, 2);
    assert.equal(publisher.gapCount, 100);
    assert.deepEqual(source, before);
    while (frames.length < 2) await new Promise<void>(resolve => setImmediate(resolve));
    assert.deepEqual(new Float64Array(frames[0].buffer), source);
    const first = frames[0];
    assert.equal(publisher.reclaim(first.slot, first.sequence + 1, first.buffer), false);
    const returnMessage = once(port1, 'message');
    port2.postMessage(first, [first.buffer]);
    assert.equal(first.buffer.byteLength, 0, 'consumer loses buffer ownership on return');
    const [returned] = await returnMessage as [TransferTelemetryFrame];
    assert.equal(publisher.reclaim(returned.slot, returned.sequence, returned.buffer), true);
    assert.equal(publisher.reclaim(returned.slot, returned.sequence, returned.buffer), false);
    assert.equal(publisher.inFlight, 1);
    assert.equal(publisher.publish(source), true);
    while (frames.length < 3) await new Promise<void>(resolve => setImmediate(resolve));
    assert.equal(frames[2].gapCount, 100);
    assert.equal(frames[2].sequence, 103);
    assert.equal(publisher.inFlight, 2);
  } finally { port1.close(); port2.close(); }
});

test('sender exceptions do not create queues or leak locally owned slots', () => {
  const publisher = new DoubleBufferTelemetryPublisher(1, () => { throw new Error('closed port'); });
  for (let i = 0; i < 10; i++) assert.equal(publisher.publish(new Float64Array([i])), false);
  assert.equal(publisher.inFlight, 0);
  assert.equal(publisher.sendFailures, 10);
  assert.equal(publisher.gapCount, 10);
});
