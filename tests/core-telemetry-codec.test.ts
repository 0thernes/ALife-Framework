import test from 'node:test';
import assert from 'node:assert/strict';
import { Simulation, LESIONS } from '../src/simulation.ts';
import { createTelemetrySchema, encodeTelemetry, decodeTelemetry } from '../src/core/telemetry-codec.ts';

test('fixed telemetry codec round-trips live values for every lesion without mutating canonical state', () => {
  const sim = new Simulation();
  const schema = createTelemetrySchema(sim.telemetry()), payload = new Float64Array(schema.length);
  for (const lesion of LESIONS) {
    sim.setLesion(lesion); sim.advance(2000);
    const before = sim.snapshot(), expected = sim.telemetry(true, 60);
    encodeTelemetry(expected, schema, payload);
    const decoded = decodeTelemetry(payload, schema);
    assert.deepEqual({ ...decoded, bio: { ...decoded.bio } }, expected);
    assert.deepEqual(sim.snapshot(), before);
  }
});

test('telemetry codec rejects unknown fields, enums, schema changes and nonfinite frames', () => {
  const source = new Simulation().telemetry(), schema = createTelemetrySchema(source), out = new Float64Array(schema.length);
  assert.throws(() => encodeTelemetry({ ...source, phase: 'invented' }, schema, out), /enum/);
  assert.throws(() => encodeTelemetry({ ...source, backend: 'invented' }, schema, out), /schema/);
  assert.throws(() => encodeTelemetry({ ...source, bio: { ...source.bio, surprise: 1 } }, schema, out), /schema/);
  encodeTelemetry(source, schema, out); out[3] = 2;
  assert.throws(() => decodeTelemetry(out, schema), /enum/);
  encodeTelemetry(source, schema, out); out[15] = NaN;
  assert.throws(() => decodeTelemetry(out, schema), /Nonfinite/);
  encodeTelemetry(source, schema, out); out[14]++;
  assert.throws(() => decodeTelemetry(out, schema), /schema/);
});
