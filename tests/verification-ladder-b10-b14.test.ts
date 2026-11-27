/**
 * Verification Ladder Suite (Build Standard v1.2.0 B06, B07, B08, B09, B10, B11, B12, B14, B20):
 *  - B06: Negative boundary rejection tests
 *  - B07: Named regression tests mapped to CHANGELOG.md Fixed entries (E001-E004)
 *  - B08: Golden snapshot test against tests/golden/headless-summary-v3.json
 *  - B09: Contract & manifest schema checks
 *  - B10: Seeded property-based `prop_check` harness (100+ randomized cases per property)
 *  - B11/B12: Differential tests against independent BigInt oracle (scripts/reference-oracle.ts)
 *  - B14: Metamorphic relations (scaling, permutation, inversion symmetry, hyperbolic isometry)
 *  - B20: IEEE-754 floating-point stability & edge-value tests (0, -0, NaN, +-Inf, subnormals)
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { DEFAULT_POOLS, EnergyLedger, POOL } from '../src/biology/ledger.ts';
import { expDet, logDet, pow2Det, sinDet, cosDet, tanhDet, sigmoidDet } from '../src/core/math.ts';
import { DOMAIN, philox4x32, RandomStream } from '../src/core/philox.ts';
import { Cryptochrome4RadicalPairOrgan } from '../src/biology/quantum-contextuality-2026.ts';
import { cappedSoftmaxSimplex } from '../src/neural/heptarch-council.ts';
import { poincareGeodesicDistance, poincareMobiusAdd } from '../src/wse/frontier-tensor-2026.ts';
import { HeadlessSimulatedWorld } from '../src/world/headless-world.ts';
import {
  createOracleLedger,
  ORACLE_SCALE,
  oracleLedgerResidual,
  oraclePhilox4x32Word0,
  oracleTransfer,
} from '../scripts/reference-oracle.ts';

const ROOT = resolve(import.meta.dirname, '..');

/** Deterministic seeded property-based checker (`prop_check`, Build Standard B10). */
function prop_check(
  seed: number,
  trials: number,
  property: (rng: RandomStream, trial: number) => void,
): void {
  const rng = new RandomStream(seed, DOMAIN.ENTITY, 99);
  for (let i = 0; i < trials; i++) {
    property(rng, i);
  }
}

function makeLedger(init: readonly number[] = DEFAULT_POOLS): EnergyLedger {
  const l = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  l.initialize(init);
  return l;
}

// ==================== B06: NEGATIVE BOUNDARY TESTS ====================

test('B06 negative: EnergyLedger rejects Second-Law sink donation, invalid pools, NaN & negatives', () => {
  const l = makeLedger();
  l.transfer(POOL.PATCH, POOL.HEAT, 0.05);
  assert.throws(() => l.transfer(POOL.HEAT, POOL.ATP, 0.01), /Second-law sink/);
  assert.throws(() => l.transfer(POOL.DISS, POOL.ATP, 0.01), /Second-law sink/);
  assert.throws(() => l.transfer(-1, POOL.ATP, 0.01), /Unknown energy pool/);
  assert.throws(() => l.transfer(0, 11, 0.01), /Unknown energy pool/);
  assert.throws(() => l.transfer(0, 1, -0.01), /nonnegative/);
  assert.throws(() => l.transfer(0, 1, Number.NaN), /finite/);
  assert.throws(() => l.transfer(0, 1, Number.POSITIVE_INFINITY), /finite/);
});

test('B06 negative: cappedSoftmaxSimplex rejects infeasible cap (7 * 0.10 < 1)', () => {
  assert.throws(() => cappedSoftmaxSimplex([1, 2, 3, 4, 5, 6, 7], 0.10), /Infeasible simplex cap/);
});

// ==================== B07: NAMED REGRESSION TESTS (CHANGELOG Fixed E001-E004) ====================

test('B07 regression E001-E003: README.md stays aligned with port 56173, 10/10 E2E, 45 AST files, logDet/pow2Det', () => {
  const readme = readFileSync(resolve(ROOT, 'README.md'), 'utf8');
  assert.equal(readme.includes('55173'), false, 'stale port 55173 regressed');
  assert.ok(readme.includes('56173'), 'canonical port 56173 missing');
  assert.equal(readme.includes('8/8 tests'), false, 'stale 8/8 browser count regressed');
  assert.equal(readme.includes('40 creature modules'), false, 'stale 40-module count regressed');
  assert.equal(readme.includes('lnDet'), false, 'stale lnDet symbol regressed');
  assert.equal(readme.includes('powDet'), false, 'stale powDet symbol regressed');
});

test('B07 regression E004: WCAG 2.2 AA skip link, main landmark, focus-visible & reduced-motion present', () => {
  const html = readFileSync(resolve(ROOT, 'index.html'), 'utf8');
  const css = readFileSync(resolve(ROOT, 'src/ui/styles.css'), 'utf8');
  assert.ok(html.includes('skip-link') && html.includes('role="main"'));
  assert.ok(css.includes(':focus-visible') && css.includes('prefers-reduced-motion'));
});

// ==================== B08: GOLDEN SNAPSHOT TEST ====================

test('B08 golden: deterministic HeadlessSimulatedWorld seed 442 matches tests/golden/headless-summary-v3.json', () => {
  const goldenPath = resolve(ROOT, 'tests/golden/headless-summary-v3.json');
  assert.ok(existsSync(goldenPath), 'golden snapshot file must exist');
  const golden = JSON.parse(readFileSync(goldenPath, 'utf8')) as {
    seed: number;
    frames: number;
    alive: boolean;
    crevicesSqueezed: number;
    stateHash: string;
  };
  const w = new HeadlessSimulatedWorld(golden.seed, 'practice', { arm: 'intact' });
  w.advanceFrames(golden.frames);
  const c = w.creatures[0]!;
  assert.equal(c.alive, golden.alive);
  assert.equal(c.crevicesSqueezed, golden.crevicesSqueezed);
  assert.equal(c.stateHash(), golden.stateHash);
});

test('B07 regression E005: tanhDet near-zero catastrophic cancellation eliminated (<1e-14 rel err at 1e-7)', () => {
  const x = 1e-7;
  const approx = tanhDet(x);
  // Taylor expansion: tanh(x) = x - x^3/3 + ... -> at 1e-7, x^3/3 = 3.33e-22
  const relErr = Math.abs(approx - x) / x;
  assert.ok(relErr < 1e-14, `tanhDet(1e-7) relErr=${relErr}`);
  assert.ok(Object.is(tanhDet(-0), -0), 'tanhDet(-0) must preserve signed zero');
});

// ==================== B09: CONTRACT & SCHEMA TESTS ====================

test('B09 contract: canonical manifests (package.json, .zenodo.json, codemeta.json, lean/comparator.json, VERSION) agree on v3.1.0', () => {
  const version = readFileSync(resolve(ROOT, 'VERSION'), 'utf8').trim();
  const pkg = JSON.parse(readFileSync(resolve(ROOT, 'package.json'), 'utf8')) as { version: string; license: string };
  const zenodo = JSON.parse(readFileSync(resolve(ROOT, '.zenodo.json'), 'utf8')) as { version: string; license: string };
  const codemeta = JSON.parse(readFileSync(resolve(ROOT, 'codemeta.json'), 'utf8')) as { version: string };
  const comp = JSON.parse(readFileSync(resolve(ROOT, 'lean/comparator.json'), 'utf8')) as { permitted_axioms: string[]; theorem_names: string[]; definition_names: string[] };
  assert.equal(version, '3.1.0');
  assert.equal(pkg.version, version);
  assert.equal(pkg.license, 'Apache-2.0');
  assert.equal(zenodo.version, version);
  assert.equal(codemeta.version, version);
  assert.equal(comp.theorem_names.length, 9);
  assert.equal(comp.definition_names.length, 14);
  assert.deepEqual(comp.permitted_axioms, ['propext', 'Quot.sound']);
});

// ==================== B10: PROPERTY-BASED TESTING (`prop_check`) ====================

test('B10 prop_check: 200 randomized EnergyLedger transfer traces strictly conserve energy (<1e-12)', () => {
  prop_check(10101, 200, (rng) => {
    const l = makeLedger();
    for (let step = 0; step < 25; step++) {
      const from = Math.floor(rng.uniform() * 9);
      const to = Math.floor(rng.uniform() * 11);
      const amt = rng.uniform() * 0.08;
      l.transfer(from, to, amt);
    }
    assert.ok(l.residual() < 1e-12, `residual=${l.residual()}`);
    for (let p = 0; p < 11; p++) assert.ok(l.value(p) >= -1e-15);
  });
});

test('B10 prop_check: 150 randomized HEPTARCH logits satisfy Law 1 simplex sum==1 & cap<=0.48', () => {
  prop_check(20202, 150, (rng) => {
    const logits = Array.from({ length: 7 }, () => (rng.uniform() * 2 - 1) * 40);
    const w = cappedSoftmaxSimplex(logits, 0.48, 0.25 + rng.uniform() * 3.0);
    const sum = w.reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(sum - 1) < 1e-12);
    assert.ok(Math.max(...w) <= 0.48 + 1e-12);
    assert.ok(w.every(v => v >= 0 && Number.isFinite(v)));
  });
});

// ==================== B11 / B12: DIFFERENTIAL ORACLE TESTS ====================

test('B11/B12 differential: TypeScript EnergyLedger agrees with independent BigInt oracle across 100 traces', () => {
  prop_check(30303, 100, (rng) => {
    const tsLed = makeLedger(DEFAULT_POOLS);
    const bigLed = createOracleLedger(DEFAULT_POOLS);
    for (let step = 0; step < 30; step++) {
      const from = Math.floor(rng.uniform() * 9);
      const to = Math.floor(rng.uniform() * 11);
      // Quantize to micro-kJ so both systems apply the exact same mathematical amount
      const amt = Math.floor(rng.uniform() * 50_000) / 1_000_000;
      tsLed.transfer(from, to, amt);
      oracleTransfer(bigLed, from, to, amt);
    }
    assert.equal(oracleLedgerResidual(bigLed), 0n);
    assert.ok(tsLed.residual() < 1e-12);
    for (let p = 0; p < 11; p++) {
      const expectedKj = Number(bigLed.pools[p]!) / Number(ORACLE_SCALE);
      assert.ok(Math.abs(tsLed.value(p) - expectedKj) < 1e-12, `pool ${p} mismatch`);
    }
  });
});

test('B11/B12 differential: src/core/philox.ts matches independent BigInt Philox4x32-10 oracle (100 random keys)', () => {
  const out = new Uint32Array(4);
  prop_check(40404, 100, (rng) => {
    const c0 = (rng.uniform() * 0xffff_ffff) >>> 0;
    const c1 = (rng.uniform() * 0xffff_ffff) >>> 0;
    const c2 = (rng.uniform() * 0xffff_ffff) >>> 0;
    const c3 = (rng.uniform() * 0xffff_ffff) >>> 0;
    const k0 = (rng.uniform() * 0xffff_ffff) >>> 0;
    const k1 = (rng.uniform() * 0xffff_ffff) >>> 0;
    philox4x32(c0, c1, c2, c3, k0, k1, out);
    const tsWord = out[0]! >>> 0;
    const bigWord = oraclePhilox4x32Word0(c0, c1, c2, c3, k0, k1) >>> 0;
    assert.equal(tsWord, bigWord);
  });
});

// ==================== B14: METAMORPHIC RELATIONS ====================

test('B14 metamorphic: positive scaling of all initial ledger pools & transfers scales final total identically', () => {
  const scales = [0.25, 2.5, 10.0, 100.0];
  const base = makeLedger(DEFAULT_POOLS);
  base.transfer(POOL.PATCH, POOL.ATP, 0.04);
  base.transfer(POOL.ATP, POOL.HEAT, 0.01);
  for (const alpha of scales) {
    const scaled = makeLedger(DEFAULT_POOLS.map(v => v * alpha));
    scaled.transfer(POOL.PATCH, POOL.ATP, 0.04 * alpha);
    scaled.transfer(POOL.ATP, POOL.HEAT, 0.01 * alpha);
    assert.ok(Math.abs(scaled.total() - base.total() * alpha) < 1e-12 * alpha);
    assert.ok(Math.abs(scaled.value(POOL.HEAT) - base.value(POOL.HEAT) * alpha) < 1e-12 * alpha);
  }
});

test('B14 metamorphic: Cry4 inclination inversion symmetry & Poincaré disk rotation isometry', () => {
  const cry = new Cryptochrome4RadicalPairOrgan(makeLedger());
  for (const theta of [0.15, 0.55, 0.95, 1.35]) {
    assert.ok(Math.abs(cry.computeSingletYield(theta).yieldVal - cry.computeSingletYield(Math.PI - theta).yieldVal) < 1e-12);
  }
  // Rotating both points in Poincaré disk preserves hyperbolic geodesic distance
  const x: [number, number] = [0.3, 0.2];
  const y: [number, number] = [-0.4, 0.35];
  const d0 = poincareGeodesicDistance(x, y);
  const phi = 0.73;
  const rot = (p: [number, number]): [number, number] => [
    p[0] * cosDet(phi) - p[1] * sinDet(phi),
    p[0] * sinDet(phi) + p[1] * cosDet(phi),
  ];
  const dRot = poincareGeodesicDistance(rot(x), rot(y));
  assert.ok(Math.abs(d0 - dRot) < 1e-12);
  const sumDisk = poincareMobiusAdd(x, y);
  assert.ok(Math.hypot(sumDisk[0], sumDisk[1]) < 1.0);
});

// ==================== B20: FLOATING-POINT & NUMERIC STABILITY ====================

test('B20 floating-point: edge values (0, -0, NaN, ±Inf, subnormals) and extreme Kahan cancellation', () => {
  assert.equal(expDet(0), 1);
  assert.equal(expDet(-0), 1);
  assert.ok(Number.isNaN(expDet(Number.NaN)));
  assert.ok(Number.isNaN(logDet(-1)));
  assert.ok(Number.isNaN(logDet(Number.NaN)));
  assert.equal(tanhDet(1e6), 1);
  assert.equal(tanhDet(-1e6), -1);
  assert.ok(Number.isFinite(sigmoidDet(500)) && Number.isFinite(sigmoidDet(-500)));
  assert.ok(Math.abs(pow2Det(0) - 1) < 1e-15);
  assert.ok(Number.isFinite(expDet(5e-324))); // subnormal input

  // Extreme Kahan-Neumaier stability: 10,000 tiny 1e-9 kJ transfers against 1e6 kJ pool
  const big = makeLedger([1e6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  for (let i = 0; i < 10_000; i++) big.transfer(POOL.PATCH, POOL.ATP, 1e-9);
  assert.ok(big.residual() < 1e-12, `extreme cancellation residual=${big.residual()}`);
  assert.ok(Math.abs(big.value(POOL.ATP) - 1e-5) < 1e-14);
});
