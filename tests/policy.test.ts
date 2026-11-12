import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSeed, validateInteractiveSeed } from '../src/core/seeds.ts';
import { scanCreatureSource } from '../scripts/source-policy.ts';

test('seed partitions are disjoint, bounded and interactive mode cannot use test seeds', () => {
  for (const seed of [100, 442, 999]) assert.equal(validateInteractiveSeed(seed), seed);
  for (const seed of [99, 1000, 2000, 5000, NaN, 442.5, 2 ** 32]) assert.throws(() => validateInteractiveSeed(seed));
  assert.equal(validateSeed(2000, 'tuning'), 2000);
  assert.equal(validateSeed(5000, 'test'), 5000);
  assert.throws(() => validateSeed(2999, 'test'));
  assert.throws(() => validateSeed(5000, 'tuning'));
});

test('AST gate catches direct and imported oracle access, test-seed literal, host libm Math, **, and ambient randomness', () => {
  for (const text of [
    'const seed = 5001;', 'seed = 5001;', 'const config = {seed:5001};', 'const {random} = Math;', 'const dx = worldState.food.x;',
    'import { food } from "../world.ts";', 'import { SeedRegistry } from "../core/seed-registry.ts";', 'import("../world.ts");',
    'const r = Math.random();', 'Math["random"]();', 'const stamp = Date.now();',
    'const f = globalThis["fetch"];',
    'const y = Math.exp(1.2);', 'const z = Math.log(2.0);', 'const s = Math.sin(0.5);', 'const p = Math.pow(10, 0.4);',
    'const r2 = 10 ** 0.4;', 'let a = 2; a **= 3;',
  ]) assert.ok(scanCreatureSource(text).length > 0, text);
  assert.deepEqual(scanCreatureSource('const heat = 5001; const x = Math.min(1, Math.sqrt(4)); // seed = 5001;'), []);
});
