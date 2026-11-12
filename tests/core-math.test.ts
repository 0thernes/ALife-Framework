import test from 'node:test';
import assert from 'node:assert/strict';
import { atan2Det, cosDet, expDet, expm1Det, logDet, pow2Det, sigmoidDet, sinDet, tanhDet } from '../src/core/math.ts';

test('versioned exponential agrees with host reference within declared approximation envelope', () => {
  for (let i = -7000; i <= 7000; i++) {
    const x = i / 10;
    const expected = Math.exp(x);
    const error = Math.abs(expDet(x) / expected - 1);
    assert.ok(error < 2e-13, `${x}: relative error ${error}`);
  }
  assert.equal(expDet(0), 1);
  assert.equal(expDet(-Infinity), 0);
  assert.equal(expDet(Infinity), Infinity);
  assert.equal(expDet(-1000), 0);
  assert.ok(Number.isNaN(expDet(NaN)));
  assert.equal(expDet(-744), Math.exp(-744));
});

test('versioned logarithm handles normal and subnormal numbers with bounded absolute error', () => {
  for (let i = -7000; i <= 7000; i++) {
    const x = Math.exp(i / 10);
    assert.ok(Math.abs(logDet(x) - Math.log(x)) < 3e-13, `log(${x})`);
  }
  for (const x of [Number.MIN_VALUE, 1e-310, 0.9999999999999999, 1.0000000000000002, Number.MAX_VALUE]) {
    assert.ok(Math.abs(logDet(x) - Math.log(x)) < 3e-13, `log edge ${x}`);
  }
  assert.equal(logDet(1), 0);
  assert.equal(logDet(0), -Infinity);
  assert.equal(logDet(Infinity), Infinity);
  assert.ok(Number.isNaN(logDet(-1)));
  assert.ok(Number.isNaN(logDet(NaN)));
});

test('bounded deterministic hyperbolic tangent is odd and approximates host reference', () => {
  for (let i = -200; i <= 200; i++) {
    const x = i / 10;
    assert.ok(Math.abs(tanhDet(x) - Math.tanh(x)) < 2e-14);
    assert.ok(Math.abs(tanhDet(x) + tanhDet(-x)) < 2e-14);
  }
  assert.equal(tanhDet(1000), 1);
  assert.equal(tanhDet(-1000), -1);
});

test('expm1Det avoids near-zero cancellation and matches Math.expm1 across tiny and large scales', () => {
  for (let exp = -16; exp <= -1; exp++) {
    for (const sign of [-1, 1]) {
      const x = sign * Math.pow(10, exp) * 3.7;
      const expected = Math.expm1(x);
      const rel = Math.abs((expm1Det(x) - expected) / expected);
      assert.ok(rel < 2e-14, `expm1(${x}): rel=${rel}`);
    }
  }
  for (let i = -500; i <= 500; i++) {
    const x = i / 10;
    const expected = Math.expm1(x);
    const err = Math.abs(expm1Det(x) - expected) / Math.max(1e-15, Math.abs(expected));
    assert.ok(err < 2e-13, `expm1(${x}): err=${err}`);
  }
  assert.ok(Object.is(expm1Det(-0), -0));
  assert.equal(expm1Det(0), 0);
  assert.equal(expm1Det(-100), -1);
  assert.equal(expm1Det(1000), Infinity);
  assert.ok(Number.isNaN(expm1Det(NaN)));
});

test('pow2Det, sigmoidDet, sinDet, cosDet, and atan2Det match IEEE-754 and reference bounds', () => {
  for (let e = -1074; e <= 1023; e += 17) {
    assert.equal(pow2Det(e), Math.pow(2, e), `pow2(${e})`);
  }
  assert.equal(pow2Det(1024), Infinity);
  assert.equal(pow2Det(-1075), 0);
  assert.throws(() => pow2Det(0.5));

  for (let i = -400; i <= 400; i += 5) {
    const x = i / 10;
    const ref = 1 / (1 + Math.exp(-x));
    assert.ok(Math.abs(sigmoidDet(x) - ref) < 2e-14, `sigmoid(${x})`);
    assert.ok(Math.abs(sigmoidDet(x) + sigmoidDet(-x) - 1) < 2e-14);
  }
  assert.equal(sigmoidDet(0), 0.5);

  for (let i = -1000; i <= 1000; i++) {
    const theta = i * 0.031;
    assert.ok(Math.abs(sinDet(theta) - Math.sin(theta)) < 2e-14, `sin(${theta})`);
    assert.ok(Math.abs(cosDet(theta) - Math.cos(theta)) < 2e-14, `cos(${theta})`);
    const unit = sinDet(theta) * sinDet(theta) + cosDet(theta) * cosDet(theta);
    assert.ok(Math.abs(unit - 1) < 4e-14);
  }
  assert.ok(Number.isNaN(sinDet(Infinity)));
  assert.ok(Number.isNaN(cosDet(NaN)));

  for (let yi = -20; yi <= 20; yi += 3) {
    for (let xi = -20; xi <= 20; xi += 3) {
      const got = atan2Det(yi, xi);
      const want = Math.atan2(yi, xi);
      assert.ok(Math.abs(got - want) < 3e-14, `atan2(${yi},${xi})`);
    }
  }
  assert.equal(atan2Det(0, -1), Math.PI);
  assert.equal(atan2Det(-0, -1), -Math.PI);
  assert.equal(atan2Det(1, 0), Math.PI / 2);
  assert.equal(atan2Det(-1, 0), -Math.PI / 2);
});
