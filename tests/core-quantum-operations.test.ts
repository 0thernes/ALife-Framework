import test from 'node:test';
import assert from 'node:assert/strict';
import { createQuantumRegister } from '../src/core/quantum.ts';
import { createClassicalControl, quantumGate, classicalGate, controlledX, quantumProbabilities, measureQubit,
  validateQuantumState, validateClassicalControl } from '../src/core/quantum-operations.ts';

const close = (actual: number, expected: number) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} != ${expected}`);
test('bounded coherent register and dephased control distinguish interference while sharing gate addresses', () => {
  const q = createQuantumRegister(1), c = createClassicalControl(1), probabilities = new Float64Array(2);
  for (let i = 0; i < 2; i++) { quantumGate(q, 0, 'H'); classicalGate(c, 0, 'H'); }
  quantumProbabilities(q, probabilities);
  close(probabilities[0], 1); close(probabilities[1], 0);
  assert.deepEqual(Array.from(c), [0.5, 0.5]);
  assert.equal(createQuantumRegister(10).byteLength, 16384);
  assert.equal(createClassicalControl(10).byteLength, 8192);
});

test('Bell circuit has correlated outcomes and explicit repeatable measurements in both controls', () => {
  for (const uniform of [0, 0.49, 0.51, 0.999]) for (const classical of [false, true]) {
    const state = classical ? createClassicalControl(2) : createQuantumRegister(2);
    if (classical) classicalGate(state, 0, 'H'); else quantumGate(state, 0, 'H');
    controlledX(state, 0, 1, classical);
    const outcome = measureQubit(state, 0, uniform, classical);
    assert.equal(measureQubit(state, 1, 0.7, classical), outcome);
    if (classical) validateClassicalControl(state); else validateQuantumState(state);
  }
});

test('Pauli signs and little-endian targets agree with independently stated basis transformations', () => {
  const q = createQuantumRegister(3);
  quantumGate(q, 2, 'Y'); // |000> -> i|100>
  close(q[9], 1); close(q[0], 0);
  quantumGate(q, 2, 'Z'); close(q[9], -1);
  quantumGate(q, 0, 'X'); close(q[11], -1); // -i|101>
  controlledX(q, 2, 1); close(q[15], -1); // -i|111>
  validateQuantumState(q);
});

test('invalid gates, aliases, qubits, states and random draws reject before mutation', () => {
  for (const value of [-1, 3.5, 32, NaN, Infinity]) assert.throws(() => createClassicalControl(value));
  const q = createQuantumRegister(1), before = q.slice();
  assert.throws(() => quantumGate(q, 2, 'H'));
  assert.throws(() => controlledX(q, 0, 0));
  assert.throws(() => measureQubit(q, 0, 1));
  assert.throws(() => quantumProbabilities(q, q.subarray(0, 2)));
  assert.deepEqual(q, before);
  assert.throws(() => quantumGate(new Float64Array(6), 0, 'H'));
  const invalid = createQuantumRegister(1); invalid[0] = NaN;
  assert.throws(() => validateQuantumState(invalid));
});

test('subnormal classical outcome probability collapses without reciprocal overflow', () => {
  const c = new Float64Array([1, Number.MIN_VALUE]);
  assert.equal(measureQubit(c, 0, 0, true), 1);
  assert.deepEqual(Array.from(c), [0, 1]);
});

test('overflowing finite probability entries cannot turn a NaN norm into a passing control', () => {
  const c = new Float64Array([Number.MAX_VALUE, Number.MAX_VALUE, 0, 0]), before = c.slice();
  assert.throws(() => validateClassicalControl(c), /normalized/);
  assert.throws(() => classicalGate(c, 0, 'H'), /normalized/);
  assert.throws(() => measureQubit(c, 0, 0.5, true), /normalized/);
  assert.deepEqual(c, before);
});
