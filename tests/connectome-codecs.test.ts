import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeFloat16, encodeFloat16, roundEven } from '../src/connectome/float16.ts';
import { PackedSynapses } from '../src/connectome/packed.ts';

test('binary16 exhaustively roundtrips every finite bit pattern and rejects nonfinite state', () => {
  for (let bits = 0; bits <= 0xffff; bits++) {
    if ((bits & 0x7c00) === 0x7c00) {
      assert.throws(() => decodeFloat16(bits));
    } else assert.equal(encodeFloat16(decodeFloat16(bits)), bits);
  }
  for (const x of [Infinity, -Infinity, NaN, 65505, -65505]) assert.throws(() => encodeFloat16(x));
  for (const x of [-1, 65536, 0.5, NaN]) assert.throws(() => decodeFloat16(x));
  assert.equal(encodeFloat16(0), 0);
  assert.equal(encodeFloat16(-0), 0x8000);
  assert.equal(encodeFloat16(2 ** -25), 0);
  assert.equal(encodeFloat16(3 * 2 ** -25), 2);
  assert.equal(encodeFloat16(1 + 2 ** -11), 0x3c00);
  assert.equal(encodeFloat16(1 + 3 * 2 ** -11), 0x3c02);
  assert.equal(roundEven(-2.5), -2);
  assert.equal(roundEven(-3.5), -4);
});

test('direct binary64 to binary16 agrees with native conversion at ties and around ties', () => {
  const native = (Math as unknown as { f16round: (x: number) => number }).f16round;
  assert.equal(typeof native, 'function', 'Node25 native f16 is the independent test oracle');
  for (let bits = 0; bits < 0x7bff; bits++) {
    const a = decodeFloat16(bits), b = decodeFloat16(bits + 1), mid = (a + b) / 2;
    for (const value of [mid, mid - Math.max(Number.MIN_VALUE, mid * Number.EPSILON), mid + Math.max(Number.MIN_VALUE, mid * Number.EPSILON)]) {
      assert.ok(Object.is(decodeFloat16(encodeFloat16(value)), native(value)));
      assert.ok(Object.is(decodeFloat16(encodeFloat16(-value)), native(-value)));
    }
  }
  // Just above a half tie can double-round incorrectly if an intermediate FP32 is used.
  assert.equal(decodeFloat16(encodeFloat16(1 + 2 ** -11 + 2 ** -40)), 1 + 2 ** -10);
});

for (const format of ['int8', 'int4', 'ternary'] as const) {
  test(`${format} codec has specified block layout, bounded quantization error and independent masks`, () => {
    const weights = Float64Array.from({ length: 65 }, (_, i) => (i % 17 - 8) * 0.123456);
    weights[64] = 1e-9;
    const packed = new PackedSynapses({ format, weights, tiles: [0, 65535, 1], delays: [0, 65535, 17] });
    assert.equal(packed.blockCount, 3);
    assert.equal(packed.buffer.byteLength, 3 * ({ int8: 46, int4: 28, ternary: 19 }[format]));
    assert.equal(packed.delayBuffer?.byteLength ?? 0, format === 'int8' ? 0 : 6);
    assert.equal(packed.metadataBuffer.byteLength, 32);
    assert.equal(packed.tileAt(1), 65535);
    assert.equal(packed.delayAt(1), 65535);
    for (let i = 0; i < weights.length; i++) {
      assert.ok(Math.abs(packed.weightAt(i) - weights[i]) <= packed.scaleAt(Math.floor(i / 32)) / 2 + 1e-14);
      assert.equal(packed.isEnabled(i), true);
    }
    for (const i of [0, 7, 8, 31, 32, 63, 64]) {
      packed.setStructural(i, false);
      packed.setLesion(i, false);
      packed.setLesion(i, true);
      assert.equal(packed.isEnabled(i), false);
      packed.setStructural(i, true);
      assert.equal(packed.isEnabled(i), true);
    }
    const before = new Uint8Array(packed.buffer).slice();
    packed.validate();
    assert.deepEqual(new Uint8Array(packed.buffer), before);
    for (const invalid of [-1, 65, 1.5, NaN]) assert.throws(() => packed.weightAt(invalid));
    assert.throws(() => packed.tileAt(3));
    assert.throws(() => packed.delayAt(-1));
    assert.equal(packed.receipt().allocatedBytes, packed.buffer.byteLength + packed.metadataBuffer.byteLength + (packed.delayBuffer?.byteLength ?? 0));
  });

  test(`${format} rejects malformed inputs, reserves padding and handles zero/tiny/maximal scale`, () => {
    const qmax = { int8: 127, int4: 7, ternary: 1 }[format];
    for (const x of [NaN, Infinity, -Infinity, qmax * 65504 + 1]) {
      assert.throws(() => new PackedSynapses({ format, weights: [x], tiles: [0], delays: [0] }));
    }
    for (const bad of [-1, 65536, 0.1, NaN]) {
      assert.throws(() => new PackedSynapses({ format, weights: [1], tiles: [bad], delays: [0] }));
      assert.throws(() => new PackedSynapses({ format, weights: [1], tiles: [0], delays: [bad] }));
    }
    assert.throws(() => new PackedSynapses({ format, weights: [1], tiles: [], delays: [0] }));
    assert.throws(() => new PackedSynapses({ format, weights: [1], tiles: [0], delays: [0], structural: [2] }));
    for (const value of [0, Number.MIN_VALUE, -Number.MIN_VALUE, qmax * 65504, -qmax * 65504]) {
      const p = new PackedSynapses({ format, weights: [value], tiles: [0], delays: [0] });
      p.validate();
      assert.ok(Math.abs(p.weightAt(0) - value) <= p.scaleAt(0) / 2);
    }
    const empty = new PackedSynapses({ format, weights: [], tiles: [], delays: [] });
    empty.validate();
    assert.equal(empty.buffer.byteLength, 0);
    assert.throws(() => empty.weightAt(0));
  });
}

test('known packed int4 and base3 bytes use explicit lane ordering and detect corruption', () => {
  const nibbles = new PackedSynapses({ format: 'int4', weights: [-7, 7, -1, 1, 0], tiles: [0], delays: [0] });
  assert.deepEqual(Array.from(new Uint8Array(nibbles.buffer).slice(0, 3)), [0x79, 0x1f, 0]);
  new Uint8Array(nibbles.buffer)[0] = 0x78;
  assert.throws(() => nibbles.validate(), /reserved/i);
  const trits = new PackedSynapses({ format: 'ternary', weights: [-1, 0, 1, -1, 0], tiles: [0], delays: [0] });
  assert.equal(new Uint8Array(trits.buffer)[0], 102); // 0 + 1*3 + 2*9 + 0*27 + 1*81
  new Uint8Array(trits.buffer)[0] = 243;
  assert.throws(() => trits.validate(), /ternary/);
  const partial = new PackedSynapses({ format: 'int8', weights: [1], tiles: [0], delays: [0] });
  new Uint8Array(partial.buffer)[1] = 1;
  assert.throws(() => partial.validate(), /padding/);
});

test('all quantized levels and all 243 five-trit codes roundtrip exactly with unit scale', () => {
  for (const format of ['int8', 'int4'] as const) {
    const qmax = format === 'int8' ? 127 : 7;
    for (let value = -qmax; value <= qmax; value++) {
      const weights = new Float64Array(32); weights.fill(value); weights[31] = qmax;
      const p = new PackedSynapses({ format, weights, tiles: [0], delays: [0] });
      assert.equal(p.scaleAt(0), 1);
      for (let lane = 0; lane < 32; lane++) assert.equal(p.weightAt(lane), weights[lane]);
    }
  }
  for (let code = 0; code < 243; code++) {
    const weights = new Float64Array(32); weights[31] = 1;
    for (let lane = 0; lane < 5; lane++) weights[lane] = Math.floor(code / 3 ** lane) % 3 - 1;
    const p = new PackedSynapses({ format: 'ternary', weights, tiles: [0], delays: [0] });
    assert.equal(new Uint8Array(p.buffer)[0], code);
    for (let lane = 0; lane < 32; lane++) assert.equal(p.weightAt(lane), weights[lane]);
    p.validate();
  }
});

test('invalid metadata, scales, mask padding and noncanonical ternary high trits reject', () => {
  const make = () => new PackedSynapses({ format: 'ternary', weights: [1], tiles: [0], delays: [0] });
  const metadata = make(); new Uint8Array(metadata.metadataBuffer)[4] = 99;
  assert.throws(() => metadata.validate(), /metadata/);
  for (const badScale of [0, 0x8000, 0xbc00, 0x7c00, 0x7fff]) {
    const p = make(); new DataView(p.buffer).setUint16(7, badScale, true);
    assert.throws(() => p.validate());
  }
  const masks = make(); new Uint8Array(masks.buffer)[11] |= 2;
  assert.throws(() => masks.validate(), /padding/);
  const trits = make(); new Uint8Array(trits.buffer)[6] = 0;
  assert.throws(() => trits.validate(), /padding/);
  assert.throws(() => new PackedSynapses({ format: 'nf4' as 'int4', weights: [], tiles: [], delays: [] }));
  assert.throws(() => new PackedSynapses({ format: 'int4', weights: { length: 0xffffffff } as unknown as number[], tiles: [], delays: [] }));
});
