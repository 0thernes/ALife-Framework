/**
 * Honest Multi-Iteration Benchmarks + Real White-Paper Data Extractor + Golden & llms-full Generator.
 * Runs warmed fresh runs, computes median + IQR + correctness checksums (Build Standard B26, B27),
 * emits `results/bench-history.csv`, `results/paper_metrics.json`, `tests/golden/headless-summary-v3.json`,
 * and regenerates `llms-full.txt` from `AGENTS.md` + `docs/build-standard.md`.
 */

import { execSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, arch } from 'node:os';
import { resolve } from 'node:path';
import { DEFAULT_POOLS, EnergyLedger, POOL } from '../src/biology/ledger.ts';
import {
  Cryptochrome4RadicalPairOrgan,
  evaluateCega18AndKcbsWitnesses,
  evaluateCospectralTwinsJordanGap,
  evaluateHoggar64ContextualityWitness,
  FmoVibronicEnaqtFloraOrgan,
} from '../src/biology/quantum-contextuality-2026.ts';
import { LINEAGE_SPECIES_25, OmniBiomeDomeWorld } from '../src/ecology/lineage-25-omni-dome.ts';
import { runHundredPassForensicCrucible } from '../src/assays/hundred-pass-crucible.ts';
import { HeadlessSimulatedWorld } from '../src/world/headless-world.ts';

const ROOT = resolve(import.meta.dirname, '..');
mkdirSync(resolve(ROOT, 'results'), { recursive: true });
mkdirSync(resolve(ROOT, 'tests/golden'), { recursive: true });

function stats(vals: number[]): { median: number; q1: number; q3: number; iqr: number; min: number; max: number } {
  const s = [...vals].sort((a, b) => a - b);
  const at = (p: number) => s[Math.min(s.length - 1, Math.max(0, Math.floor(p * (s.length - 1))))]!;
  const q1 = at(0.25);
  const q3 = at(0.75);
  return {
    median: Number(at(0.5).toFixed(3)),
    q1: Number(q1.toFixed(3)),
    q3: Number(q3.toFixed(3)),
    iqr: Number((q3 - q1).toFixed(3)),
    min: Number(s[0]!.toFixed(3)),
    max: Number(s[s.length - 1]!.toFixed(3)),
  };
}

function benchTask(runs: number, warmup: number, fn: () => string): { timesMs: number[]; checksum: string } {
  let checksum = '';
  for (let w = 0; w < warmup; w++) checksum = fn();
  const timesMs: number[] = [];
  for (let r = 0; r < runs; r++) {
    const t0 = performance.now();
    const cs = fn();
    timesMs.push(performance.now() - t0);
    if (cs !== checksum) throw new Error(`Benchmark non-determinism detected: ${cs} !== ${checksum}`);
  }
  return { timesMs, checksum };
}

// 1. Benchmarks (7 measured runs + 2 warmup each with exact determinism checksum)
const bHeadless = benchTask(7, 2, () => {
  const w = new HeadlessSimulatedWorld(442, 'practice', { arm: 'intact' });
  w.advanceFrames(320);
  return w.creatures[0]!.stateHash();
});
const bOmniDome = benchTask(7, 2, () => {
  const d = new OmniBiomeDomeWorld(150);
  for (let t = 0; t < 60; t++) d.step(0.1);
  return d.lastTelemetry.totalSystemEnergyKj.toFixed(12);
});
const bCrucible = benchTask(5, 1, () => {
  const c = runHundredPassForensicCrucible(2026);
  return c.finalChainSha256;
});

const commitSha = execSync('git rev-parse --short HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
const dateStr = new Date().toISOString().slice(0, 10);
const cpuModel = cpus()[0]?.model ?? 'unknown';
const envDesc = `${platform()}-${arch()} Node ${process.version} (${cpuModel.replace(/,/g, ';')})`;

const sHeadless = stats(bHeadless.timesMs);
const sOmni = stats(bOmniDome.timesMs);
const sCruc = stats(bCrucible.timesMs);

const csvHeader = 'date,commit,task,runs,median_ms,iqr_ms,min_ms,max_ms,checksum,environment\n';
const csvRows = [
  `${dateStr},${commitSha},headless_creature_320f,7,${sHeadless.median},${sHeadless.iqr},${sHeadless.min},${sHeadless.max},${bHeadless.checksum.slice(0, 16)},"${envDesc}"`,
  `${dateStr},${commitSha},omni_dome_25sp_60t,7,${sOmni.median},${sOmni.iqr},${sOmni.min},${sOmni.max},${bOmniDome.checksum},"${envDesc}"`,
  `${dateStr},${commitSha},forensic_crucible_100p,5,${sCruc.median},${sCruc.iqr},${sCruc.min},${sCruc.max},${bCrucible.checksum.slice(0, 16)},"${envDesc}"`,
].join('\n') + '\n';
writeFileSync(resolve(ROOT, 'results/bench-history.csv'), csvHeader + csvRows, 'utf8');

// 2. Golden snapshot (B08)
const gWorld = new HeadlessSimulatedWorld(442, 'practice', { arm: 'intact' });
gWorld.advanceFrames(320);
const gCreature = gWorld.creatures[0]!;
const goldenObj = {
  schema: 'alife-golden-headless-v3.0.0',
  seed: 442,
  frames: 320,
  alive: gCreature.alive,
  crevicesSqueezed: gCreature.crevicesSqueezed,
  firstLawResidual: gCreature.ledger.residual(),
  relativeVolumeError: gCreature.hydrostat.relativeVolumeError,
  stateHash: gCreature.stateHash(),
};
writeFileSync(resolve(ROOT, 'tests/golden/headless-summary-v3.json'), JSON.stringify(goldenObj, null, 2) + '\n', 'utf8');

// 3. Real Paper Metrics JSON for scripts/generate-paper-figures.py (ZERO fabricated numbers!)
const omniSeedSeries: Array<{ seed: number; energyRes: number; cErr: number; nErr: number; totalEnergyKj: number }> = [];
for (let s = 100; s <= 199; s++) {
  const d = new OmniBiomeDomeWorld(s);
  for (let t = 0; t < 20; t++) d.step(0.1);
  const tel = d.lastTelemetry;
  omniSeedSeries.push({
    seed: s,
    energyRes: tel.firstLawMaxAgentResidual,
    cErr: tel.totalCarbonMassError,
    nErr: tel.totalNitrogenMassError,
    totalEnergyKj: tel.totalSystemEnergyKj,
  });
}

const fmoOrgan = new FmoVibronicEnaqtFloraOrgan();
const gammas = [0.005, 0.02, 0.08, 0.25, 0.6, 1.2, 2.0, 3.5, 6.0, 12.0, 25.0, 40.0];
const fmoCurve = gammas.map(g => {
  const r = fmoOrgan.evaluateTransportEfficiency(g, 40, g >= 20 ? 1600 : 800);
  return {
    gamma: g,
    quantumEfficiency: r.quantumTrapEfficiency,
    classicalForsterEfficiency: r.classicalForsterEfficiency,
    traceError: r.traceConservationError,
  };
});

const ledCry = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
ledCry.initialize(DEFAULT_POOLS);
const cry = new Cryptochrome4RadicalPairOrgan(ledCry);
const cryAnglesDeg = Array.from({ length: 19 }, (_, i) => i * 10);
const cryCurve = cryAnglesDeg.map(deg => {
  const rad = (deg * Math.PI) / 180;
  const r = cry.computeSingletYield(rad);
  return { angleDeg: deg, singletYield: r.yieldVal };
});

const crucible = runHundredPassForensicCrucible(2026);
const crucibleSeries = crucible.passes.map(p => ({
  passId: p.passId,
  category: p.domainName,
  baselineDefect: p.baselineDefect,
  upgradedDefect: p.upgradedDefect,
  firstLawResidual: p.firstLawResidual,
}));

const hoggar = evaluateHoggar64ContextualityWitness();
const cega = evaluateCega18AndKcbsWitnesses();
const cospec = evaluateCospectralTwinsJordanGap();

const strataCounts: Record<string, number> = { Terrestrial: 0, Aquatics: 0, Exosphere: 0 };
const trophicCounts: Record<string, number> = {};
for (const sp of LINEAGE_SPECIES_25) {
  strataCounts[sp.stratum] = (strataCounts[sp.stratum] ?? 0) + 1;
  trophicCounts[sp.trophicRole] = (trophicCounts[sp.trophicRole] ?? 0) + 1;
}

const paperMetrics = {
  generatedAt: new Date().toISOString(),
  commitSha,
  environment: envDesc,
  benchmarks: { headless: sHeadless, omniDome: sOmni, crucible: sCruc },
  golden: goldenObj,
  omniSeedSeries,
  fmoCurve,
  cryCurve,
  crucibleSeries,
  crucibleChainSha256: crucible.finalChainSha256,
  witnesses: {
    hoggarQuantum: hoggar.quantumCorrelationSum,
    hoggarClassical: hoggar.hoggarNchvSignedScore,
    hoggarFrustrated: hoggar.qgtFrustratedCount,
    cegaQuantum: cega.cegaQuantumSatisfiedBases,
    cegaClassical: cega.cegaMaxClassicalSatisfiedBases,
    kcbsQuantum: cega.kcbsQuantumValue,
    kcbsClassical: 2.0,
    rookJordanCubic: cospec.sigma1JordanCubicTrace,
    shrikhandeJordanCubic: cospec.sigma0JordanCubicTrace,
  },
  strataCounts,
  trophicCounts,
};
writeFileSync(resolve(ROOT, 'results/paper_metrics.json'), JSON.stringify(paperMetrics, null, 2) + '\n', 'utf8');

// 4. Regenerate llms-full.txt cleanly from AGENTS.md + docs/build-standard.md (A32)
const agentsTxt = readFileSync(resolve(ROOT, 'AGENTS.md'), 'utf8');
const stdTxt = readFileSync(resolve(ROOT, 'docs/build-standard.md'), 'utf8');
const llmsFull = [
  '# ALife-Framework v3.0.0 — Complete LLM Context (Generated)',
  '',
  '<!-- Generated by scripts/benchmark-v3.ts from AGENTS.md and docs/build-standard.md. Do not hand-edit. -->',
  '',
  agentsTxt.trim(),
  '',
  '---',
  '',
  stdTxt.trim(),
  '',
].join('\n');
writeFileSync(resolve(ROOT, 'llms-full.txt'), llmsFull, 'utf8');

console.log(JSON.stringify({
  status: 'OK',
  benchmarks: { headless: sHeadless, omniDome: sOmni, crucible: sCruc },
  goldenStateHash: goldenObj.stateHash,
  cruciblePasses: crucibleSeries.length,
  omniSeeds: omniSeedSeries.length,
}, null, 2));
