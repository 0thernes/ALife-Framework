import test from 'node:test';
import assert from 'node:assert/strict';
import { causalSweep, foundationParts } from '../src/assays/causal-sweep.ts';

test('causal sweep catches a declared disconnected part while accepting a real digestion perturbation', () => {
  const cosmetic = { id: 'display-only', description: 'Deliberately disconnected negative mutant',
    perturb: (sim: import('../src/simulation.ts').Simulation) => { sim.arena.voltages[0] = 123; } };
  const report = causalSweep([foundationParts[0], cosmetic], [{ id: 'fed', seconds: 10, food: true }], [442, 446]);
  assert.equal(report.results[0].causalWitnessFound, true);
  assert.equal(report.results[1].causalWitnessFound, false);
  assert.equal(report.allDeclaredPartsHaveWitness, false);
  assert.equal(report.qualification, false);
  assert.ok(report.witnesses.filter(row => row.part === cosmetic.id).every(row => row.maximumAbsoluteDifferenceKj === 0 && row.output === null));
});

test('causal screen is deterministic and does not mistake changing lesion metadata for downstream causality', () => {
  const part = foundationParts.find(part => part.id === 'ttc')!;
  const regime = [{ id: 'early-fed', seconds: 2, food: true }];
  const a = causalSweep([part], regime, [442]);
  assert.deepEqual(a, causalSweep([part], regime, [442]));
  assert.equal(a.results[0].causalWitnessFound, false);
});

test('causal sweep rejects held-out, duplicate and unbounded declarations before perturbing', () => {
  const regime = [{ id: 'fed', seconds: 1, food: true }];
  assert.throws(() => causalSweep(foundationParts, regime, [5000]), /seed/i);
  assert.throws(() => causalSweep(foundationParts, regime, [442, 442]), /distinct/);
  assert.throws(() => causalSweep([foundationParts[0], foundationParts[0]], regime, [442]), /unique/);
  assert.throws(() => causalSweep(foundationParts, [{ ...regime[0], seconds: Infinity }], [442]), /regime/);
  assert.throws(() => causalSweep(foundationParts, regime, [442], 0), /threshold/);
});
