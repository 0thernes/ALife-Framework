import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_POOLS, EnergyLedger } from '../src/biology/ledger.ts';
import { DOMAIN, RandomStream } from '../src/core/philox.ts';
import {
  computeTwoRenyiStabilizerMagic2Q,
  Cryptochrome4RadicalPairOrgan,
  evaluateCega18AndKcbsWitnesses,
  evaluateCospectralTwinsJordanGap,
  evaluateHoggar64ContextualityWitness,
  evaluateXenomimicNoSignalingBellTwins,
  FMO_MEASURED_GAMMA_OPT,
  FmoVibronicEnaqtFloraOrgan,
  jacobiSymmetricEigen,
} from '../src/biology/quantum-contextuality-2026.ts';
import {
  cappedSoftmaxSimplex,
  GlitchlingPurkinjeCerebellarAdapter,
  ReedSolomonGf16Neuralese,
} from '../src/neural/heptarch-council.ts';
import {
  certifiedMpsTruncateRank2,
  GatedDeltaNetMemory,
  jacobiSvdDense,
  muonNewtonSchulzOrthogonalize,
  poincareMobiusAdd,
  Rwkv7GooseStateCell,
} from '../src/wse/frontier-tensor-2026.ts';
import {
  clampPhotosensitiveFlashHz,
  LINEAGE_SPECIES_25,
  OmniBiomeDomeWorld,
} from '../src/ecology/lineage-25-omni-dome.ts';
import { runHundredPassForensicCrucible } from '../src/assays/hundred-pass-crucible.ts';

function freshLedger(): EnergyLedger {
  const l = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  l.initialize(DEFAULT_POOLS);
  return l;
}

// ---------------------------------------------------------------- Contextuality & magic (exact values)

test('Hoggar fiducial: 63 flat Paulis, 315 isotropic lines, 63 frustrated lines, QGT separates exactly', () => {
  const h = evaluateHoggar64ContextualityWitness();
  assert.equal(h.isotropicLineCount, 315);
  assert.ok(h.maxDeviationFromOneThird < 1e-12, `flatness deviation ${h.maxDeviationFromOneThird}`);
  assert.equal(h.frustratedHexagonLines, 63);
  assert.equal(h.hoggarNchvSignedScore, 189); // 252 satisfied - 63 frustrated
  assert.equal(h.qgtFrustratedCount, 63);
  assert.equal(h.qgtSatisfiedCount, 252);
});

test('CEGA-18: 9 orthogonal tetrads, every ray in 2 bases, classical max 8 by exhaustive search; KCBS = sqrt(5)', () => {
  const w = evaluateCega18AndKcbsWitnesses();
  assert.ok(w.cegaAllBasesOrthogonal);
  assert.ok(w.cegaEveryRayInTwoBases);
  assert.equal(w.cegaMaxClassicalSatisfiedBases, 8);
  assert.ok(Math.abs(w.kcbsQuantumValue - Math.sqrt(5)) < 1e-12);
  assert.ok(w.kcbsAdjacentOrthogonalityError < 1e-12);
});

test('Cospectral twins: equal 2nd-order Jordan trace, distinct 3rd-order (15360 vs 14976); Rook vs Shrikhande', () => {
  const c = evaluateCospectralTwinsJordanGap();
  assert.equal(c.sigma0QuadraticTrace, 2240);
  assert.equal(c.sigma1QuadraticTrace, 2240);
  assert.equal(c.sigma0JordanCubicTrace, 14976);
  assert.equal(c.sigma1JordanCubicTrace, 15360);
  assert.ok(c.srg16MaxEigenvalueDiff < 1e-9, 'Rook and Shrikhande graphs must be cospectral');
  assert.equal(c.rookLocalTriangleCubicSum, 192);
  assert.equal(c.shrikhandeLocalTriangleCubicSum, 0);
});

test('2-Renyi magic: 0 on |00> and |Phi+>, log2(16/9) on |T>|T>', () => {
  const z = new Float64Array(4);
  assert.equal(computeTwoRenyiStabilizerMagic2Q(new Float64Array([1, 0, 0, 0]), z), 0);
  assert.equal(computeTwoRenyiStabilizerMagic2Q(new Float64Array([Math.SQRT1_2, 0, 0, Math.SQRT1_2]), z), 0);
  const c = Math.SQRT1_2;
  const m2 = computeTwoRenyiStabilizerMagic2Q(
    new Float64Array([0.5, 0.5 * c, 0.5 * c, 0]),
    new Float64Array([0, 0.5 * c, 0.5 * c, 0.5]),
  );
  // Single-qubit |T>: M2 = log2(4/3); additive over tensor products -> 2 log2(4/3) = log2(16/9)
  assert.ok(Math.abs(m2 - Math.log2(16 / 9)) < 1e-10, `M2 = ${m2}`);
});

test('Bell twins from explicit rho: CHSH = cos^2(pi/8) at v=1, no-signaling exact, LHV bound crossed at v = 1/sqrt(2)', () => {
  const ideal = evaluateXenomimicNoSignalingBellTwins(0);
  assert.ok(Math.abs(ideal.quantumChshWinProbability - Math.cos(Math.PI / 8) ** 2) < 1e-12);
  assert.ok(ideal.noSignalingMarginalDeviation < 1e-12);
  assert.ok(ideal.reducedStateDeviation < 1e-12);
  assert.equal(ideal.signalingControlWinProbability, 1);
  assert.equal(ideal.signalingControlMarginalDeviation, 1);
  const pCrit = 1 - Math.SQRT1_2;
  assert.ok(evaluateXenomimicNoSignalingBellTwins(pCrit - 1e-3).quantumChshWinProbability > 0.75);
  assert.ok(evaluateXenomimicNoSignalingBellTwins(pCrit + 1e-3).quantumChshWinProbability < 0.75);
});

// ---------------------------------------------------------------- Quantum biology (honest shape claims)

test('Cryptochrome-4: inclination symmetry, lesion collapse to 1/4, shelter preserves contrast', () => {
  const cry = new Cryptochrome4RadicalPairOrgan(freshLedger());
  for (const th of [0.2, 0.7, 1.1]) {
    const a = cry.computeSingletYield(th).yieldVal;
    const b = cry.computeSingletYield(Math.PI - th).yieldVal;
    assert.ok(Math.abs(a - b) < 1e-12);
  }
  const exposed = cry.senseInclinationField(0.3, 1, 0.95, false).axialContrast;
  const shielded = cry.senseInclinationField(0.3, 1, 0.95, true).axialContrast;
  assert.ok(shielded > exposed);
  cry.lesionMagneto = true;
  const lesioned = cry.senseInclinationField(0.3, 1, 0, false);
  assert.equal(lesioned.singletYield, 0.25);
  assert.equal(lesioned.compassSignal, 0);
});

test('FMO ENAQT: non-monotone eta(gamma) with interior optimum near FMO_MEASURED_GAMMA_OPT; trace conserved', () => {
  const f = new FmoVibronicEnaqtFloraOrgan();
  const low = f.evaluateTransportEfficiency(0.005, 40, 800);
  const mid = f.evaluateTransportEfficiency(FMO_MEASURED_GAMMA_OPT, 40, 800);
  const high = f.evaluateTransportEfficiency(40, 40, 1600);
  assert.ok(mid.quantumTrapEfficiency > low.quantumTrapEfficiency);
  assert.ok(mid.quantumTrapEfficiency > high.quantumTrapEfficiency);
  for (const r of [low, mid, high]) assert.ok(r.traceConservationError < 1e-12);
  const opt = f.findEnaqtOptimalDephasing(40, 800);
  assert.ok(opt.gammaOpt > 1.0 && opt.gammaOpt < 4.0, `gamma* = ${opt.gammaOpt}`);
  assert.ok(Math.abs(opt.gammaOpt - FMO_MEASURED_GAMMA_OPT) < 1.0);
});

test('FMO honesty: classical Forster surrogate is NOT beaten at intermediate dephasing (no advantage claimed)', () => {
  const r = new FmoVibronicEnaqtFloraOrgan().evaluateTransportEfficiency(2.0, 40, 800);
  assert.ok(r.classicalForsterEfficiency >= r.quantumTrapEfficiency * 0.95,
    `classical ${r.classicalForsterEfficiency} vs quantum ${r.quantumTrapEfficiency}`);
});

// ---------------------------------------------------------------- Tensor / weight-space

test('Jacobi eigen + SVD reconstruct their inputs', () => {
  const rng = new RandomStream(11, DOMAIN.ENTITY, 1);
  const n = 6;
  const s = new Float64Array(n * n);
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) { const v = rng.uniform() - 0.5; s[i * n + j] = v; s[j * n + i] = v; }
  const { eigs, vecs } = jacobiSymmetricEigen(s, n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    let acc = 0;
    for (let k = 0; k < n; k++) acc += vecs[i * n + k]! * eigs[k]! * vecs[j * n + k]!;
    assert.ok(Math.abs(acc - s[i * n + j]!) < 1e-10);
  }
  const a = new Float64Array(12);
  for (let i = 0; i < 12; i++) a[i] = rng.uniform() - 0.5;
  const svd = jacobiSvdDense(a, 3, 4);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    let acc = 0;
    for (let k = 0; k < 3; k++) acc += svd.u[r * 3 + k]! * svd.s[k]! * svd.vt[k * 4 + c]!;
    assert.ok(Math.abs(acc - a[r * 4 + c]!) < 1e-10);
  }
});

test('Certified MPS bound always upper-bounds the actual truncation error (50 random matrices)', () => {
  const rng = new RandomStream(52, DOMAIN.ENTITY, 2);
  for (let trial = 0; trial < 50; trial++) {
    const m = new Float64Array(30);
    for (let i = 0; i < 30; i++) m[i] = rng.gaussian();
    const r = certifiedMpsTruncateRank2(m, 5, 6, 1 + (trial % 4));
    assert.ok(r.actualRelativeFrobeniusError <= r.certifiedL2ErrorBound + 1e-12);
  }
});

test('Muon Newton-Schulz reduces condition number; Gated DeltaNet overwrite has zero crosstalk', () => {
  const g = new Float64Array([10, 0.2, 0, 0, 0.1, 1.8, 0.1, 0, 0, 0, 0.5, 0.05, 0, 0, 0, 0.2]);
  const r = muonNewtonSchulzOrthogonalize(g, 4, 4, 5);
  assert.ok(r.postConditionNumber < r.preConditionNumber / 10);
  const m = new GatedDeltaNetMemory(freshLedger(), 4);
  const k = [1, 0, 0, 0];
  m.write(k, [0.9, -0.8, 0.5, 0.1], 1, 1);
  m.write(k, [-0.4, 0.7, 0.2, 0.0], 1, 1);
  const out = m.read(k);
  assert.deepEqual(Array.from(out, v => Math.round(v * 1e12) / 1e12), [-0.4, 0.7, 0.2, 0]);
});

test('RWKV-7 Householder transitions realize non-commuting orthogonal S_n elements', () => {
  const a = new Rwkv7GooseStateCell(freshLedger(), 5);
  a.applyTransposition(0, 1); a.applyTransposition(1, 2);
  const b = new Rwkv7GooseStateCell(freshLedger(), 5);
  b.applyTransposition(1, 2); b.applyTransposition(0, 1);
  let diff = 0;
  for (let i = 0; i < 25; i++) {
    diff += Math.abs(a.state[i]! - b.state[i]!);
    assert.ok(Math.abs(Math.abs(a.state[i]!) - Math.round(Math.abs(a.state[i]!))) < 1e-12, 'entries must be 0/1');
  }
  assert.ok(diff > 1);
});

test('Mobius addition stays inside the unit disk', () => {
  const rng = new RandomStream(57, DOMAIN.ENTITY, 3);
  for (let t = 0; t < 200; t++) {
    const x: [number, number] = [(rng.uniform() - 0.5) * 1.9, (rng.uniform() - 0.5) * 1.9];
    const nx = Math.hypot(x[0], x[1]);
    if (nx >= 0.99) continue;
    const y: [number, number] = [(rng.uniform() - 0.5) * 1.3, (rng.uniform() - 0.5) * 1.3];
    if (Math.hypot(y[0], y[1]) >= 0.99) continue;
    const z = poincareMobiusAdd(x, y);
    assert.ok(Math.hypot(z[0], z[1]) < 1);
  }
});

// ---------------------------------------------------------------- HEPTARCH / Purkinje / RS codec

test('Capped simplex: sums to 1 and caps at 0.48 under extreme logits', () => {
  const w = cappedSoftmaxSimplex([500, 1, 0, -1, 2, 3, -50], 0.48);
  const sum = w.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum - 1) < 1e-12);
  assert.ok(Math.max(...w) <= 0.48 + 1e-12);
});

test('RS[15,11]: corrects every random 1- and 2-symbol error pattern (300 trials)', () => {
  const rs = new ReedSolomonGf16Neuralese();
  const rng = new RandomStream(69, DOMAIN.ENTITY, 4);
  for (let trial = 0; trial < 300; trial++) {
    const msg = new Uint8Array(11);
    for (let i = 0; i < 11; i++) msg[i] = Math.floor(rng.uniform() * 16);
    const cw = rs.encodeBlock11To15(msg);
    const nErr = 1 + (trial % 2);
    const p1 = Math.floor(rng.uniform() * 15);
    let p2 = Math.floor(rng.uniform() * 15);
    if (p2 === p1) p2 = (p1 + 7) % 15;
    cw[p1] ^= 1 + Math.floor(rng.uniform() * 15);
    if (nErr === 2) cw[p2] ^= 1 + Math.floor(rng.uniform() * 15);
    const dec = rs.decodeBlock15To11(cw);
    assert.equal(dec.uncorrectable, false);
    assert.deepEqual(Array.from(dec.message11), Array.from(msg));
  }
});

test('Interleaved RS packet survives an 8-nibble burst at EVERY offset', () => {
  const rs = new ReedSolomonGf16Neuralese();
  const vec = [0.85, -0.72, 0.44, -0.15, 0.91, -0.63, 0, 0.33, -0.88, 0.52, -0.27];
  const clean = rs.encodeInterleavedVector11(vec);
  const ref = rs.decodeInterleavedVector11(clean).vector11;
  for (let off = 0; off <= 52; off++) {
    const pkt = new Uint8Array(clean);
    for (let k = off; k < off + 8; k++) pkt[k] ^= 0x0b;
    const out = rs.decodeInterleavedVector11(pkt);
    assert.equal(out.uncorrectableBlocks, 0, `offset ${off}`);
    for (let i = 0; i < 11; i++) assert.equal(out.vector11[i], ref[i]);
  }
});

test('Purkinje adapter learns the hidden flawed plant from re-afference only', () => {
  const p = new GlitchlingPurkinjeCerebellarAdapter(freshLedger(), 11);
  const flaws = { scramblePerm: [2, 0, 3, 1] as const, backwardsSigns: [-1, 1, -1, -1] as const, leakyBias: [0.25, -0.2, 0.15, -0.18] as const, misfireProb: 0 };
  const rng = new RandomStream(3, DOMAIN.ENTITY, 9);
  for (let s = 0; s < 80; s++) {
    const u = [rng.uniform() * 2 - 1, rng.uniform() * 2 - 1, rng.uniform() * 2 - 1, rng.uniform() * 2 - 1];
    p.observeProprioceptionAndAdapt(u, p.applyPhysicalFlawedPlant(u, flaws), 0.55, 0.35);
  }
  const target = [0.6, -0.5, 0.4, -0.3];
  const y = p.applyPhysicalFlawedPlant(p.computeCompensatedCommand(target), flaws);
  const rmse = Math.sqrt(target.reduce((a, t, i) => a + (y[i]! - t) ** 2, 0) / 4);
  assert.ok(rmse < 0.05, `rmse ${rmse}`);
});

// ---------------------------------------------------------------- Ecology, conservation, safety, crucible

test('25 species: unique ids, bijective model and geometry substrates, all 3 strata and 7 guilds', () => {
  assert.equal(LINEAGE_SPECIES_25.length, 25);
  assert.equal(new Set(LINEAGE_SPECIES_25.map(s => s.id)).size, 25);
  assert.equal(new Set(LINEAGE_SPECIES_25.map(s => s.modelSubstrateId)).size, 25);
  assert.equal(new Set(LINEAGE_SPECIES_25.map(s => s.geometrySubstrateId)).size, 25);
  assert.equal(new Set(LINEAGE_SPECIES_25.map(s => s.stratum)).size, 3);
  assert.equal(new Set(LINEAGE_SPECIES_25.map(s => s.trophicRole)).size, 7);
});

test('Omni-Dome: First-Law and C/N closure over 120 ticks (full weather cycle), deterministic replay', () => {
  const a = new OmniBiomeDomeWorld(150);
  const b = new OmniBiomeDomeWorld(150);
  for (let t = 0; t < 120; t++) {
    const ta = a.step(0.1);
    b.step(0.1);
    assert.ok(ta.firstLawMaxAgentResidual < 1e-12);
    assert.ok(ta.totalCarbonMassError < 1e-10);
    assert.ok(ta.totalNitrogenMassError < 1e-10);
    for (const ag of a.agents) assert.ok(ag.lastFlashPhaseHz <= 3.0);
  }
  for (let i = 0; i < 25; i++) {
    assert.equal(a.agents[i]!.pos3d[0], b.agents[i]!.pos3d[0]);
    assert.equal(a.agents[i]!.ledger.total(), b.agents[i]!.ledger.total());
  }
  for (const ag of a.agents) ag.ledger.assertValid();
});

test('Photosensitive clamp', () => {
  assert.equal(clampPhotosensitiveFlashHz(14), 3);
  assert.equal(clampPhotosensitiveFlashHz(Number.NaN), 0.2);
  assert.equal(clampPhotosensitiveFlashHz(1.5), 1.5);
});

test('HEPTARCH default cap=0.48 anti-dictatorship holds without explicit cap argument (MUT-05 regression)', () => {
  const shares = cappedSoftmaxSimplex([100, 0, 0, 0, 0, 0, 0]);
  const maxShare = Math.max(...shares);
  const sum = shares.reduce((a, b) => a + b, 0);
  assert.ok(maxShare <= 0.48 + 1e-12, `default cap breached: maxShare=${maxShare}`);
  assert.ok(Math.abs(sum - 1.0) < 1e-12, `simplex sum drift: ${sum}`);
});

test('100-pass crucible: 100/100 strict improvements, First-Law closed, hash chain deterministic', () => {
  const r1 = runHundredPassForensicCrucible(2026);
  assert.equal(r1.passes.length, 100);
  const failed = r1.passes.filter(p => !p.nonRegressionOk).map(p => p.passId);
  assert.deepEqual(failed, []);
  assert.ok(r1.maxFirstLawResidual < 1e-12);
  for (const p of r1.passes) assert.ok(p.baselineDefect > 0 && p.upgradedDefect < p.baselineDefect);
  const r2 = runHundredPassForensicCrucible(2026);
  assert.equal(r1.finalChainSha256, r2.finalChainSha256);
});
