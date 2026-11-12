import test from 'node:test';
import assert from 'node:assert/strict';
import { expDet, logDet, tanhDet } from '../src/core/math.ts';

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
