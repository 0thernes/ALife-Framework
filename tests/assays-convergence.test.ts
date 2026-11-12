import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateConvergence } from '../src/assays/convergence.ts';
import type { NumericalNormContract, ConvergenceTrace } from '../src/assays/convergence.ts';

const contract: NumericalNormContract = { id: 'synthetic-review-fixture', baseTickSeconds: 1, rules: {
  blood: { kind: 'continuous', unit: 'kJ', absoluteTolerance: 1e-6, relativeTolerance: 0.01 },
  ttc: { kind: 'horizon', unit: 's', horizonSeconds: 30, absoluteToleranceSeconds: 0.3 },
  version: { kind: 'exact', unit: 'version' },
  alive: { kind: 'event', unit: 'boolean', maxTimeErrorSeconds: 0.1 },
} };
function trace(death = 1.5): ConvergenceTrace {
  return { points: [0, 1, 2].map(tick => ({ tick, observables: { blood: 0.04, ttc: 1000, version: 1, alive: tick < death ? 1 : 0 } })), transitions: [{ key: 'alive', timeSeconds: death, value: 0 }] };
}

test('conditioned budgets retain raw large TTC error and never imply source qualification', () => {
  const a = trace(), b = trace(1.55);
  b.points[1].observables = { ...b.points[1].observables, ttc: 1e6, blood: 0.0401 };
  const result = evaluateConvergence(a, b, contract);
  assert.equal(result.withinRegisteredNumericalBudget, true);
  assert.equal(result.maximumRawPointwiseRelativeError, 999);
  assert.equal(result.comparisons.find(c => c.name === 'ttc')!.maximumBudgetRatio, 0);
  assert.match(result.qualification, /Numerical comparison only/);
});

test('safety metadata, event delays and active-horizon control errors still fail', () => {
  const a = trace(), delayed = trace(1.8);
  assert.equal(evaluateConvergence(a, delayed, contract).withinRegisteredNumericalBudget, false);
  const b = trace(); b.points[1].observables = { ...b.points[1].observables, version: 2 };
  assert.equal(evaluateConvergence(a, b, contract).withinRegisteredNumericalBudget, false);
  const c = trace(); c.points[1].observables = { ...c.points[1].observables, ttc: 29 };
  assert.equal(evaluateConvergence(a, c, contract).withinRegisteredNumericalBudget, false);
});

test('missing observables or missing event histories cannot conceal disagreement', () => {
  const a = trace(), b = trace();
  b.transitions = [];
  assert.throws(() => evaluateConvergence(a, b, contract), /Transition log/);
  const c = trace(); c.points[1].observables = { blood: 0.04, version: 1, alive: 1 };
  assert.throws(() => evaluateConvergence(a, c, contract), /observable/);
  const d = trace(); d.points[1].tick = 3;
  assert.throws(() => evaluateConvergence(a, d, contract), /ticks/);
});

test('near-zero continuous values use their declared absolute unit budget', () => {
  const rule: NumericalNormContract = { id: 'synthetic-slope', baseTickSeconds: 1, rules: { slope: { kind: 'continuous', unit: 'kJ/s', absoluteTolerance: 1e-7, relativeTolerance: 0.01 } } };
  const a: ConvergenceTrace = { points: [{ tick: 0, observables: { slope: 0 } }, { tick: 1, observables: { slope: 0 } }] };
  const b: ConvergenceTrace = { points: [{ tick: 0, observables: { slope: 0 } }, { tick: 1, observables: { slope: 1e-8 } }] };
  assert.equal(evaluateConvergence(a, b, rule).withinRegisteredNumericalBudget, true);
  b.points[1].observables = { slope: 1e-6 };
  assert.equal(evaluateConvergence(a, b, rule).withinRegisteredNumericalBudget, false);
});
