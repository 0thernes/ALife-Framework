import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_POOLS, EnergyLedger } from '../src/biology/ledger.ts';
import { DOMAIN, RandomStream } from '../src/core/philox.ts';
import { withinPairDominance } from '../src/assays/statistics.ts';
import {
  ContextGatedPlayCareDefense,
  EfferenceCopySelfRecognition,
  ForkedSnapshotPciEvaluator,
  FourTimescaleAffectiveArchitecture,
  MarkovBlanketWaveSheet,
  MetricPreconditionedWindingTracker,
  SalienceOrderedFamineTriage,
  SandboxedPhysicalLeverWorld,
  TrajectoryCurvatureGlitchCaution,
} from '../src/selfhood/affect-consciousness.ts';
import { evaluateConsciousnessScorecard } from '../src/assays/consciousness-scorecard.ts';

function freshLedger(): EnergyLedger {
  const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  ledger.initialize(DEFAULT_POOLS);
  return ledger;
}

test('M071–M075: 4-timescale affect, <=200ms play suppression, AE-2 dPrime>=1.8, <=3-step glitch brake & 0-escape physical levers', () => {
  const ledger = freshLedger();

  // M071: 4-Timescale Affective Architecture (4 distinct tau bands: <5s, min, hours, heritable const; delta_pair >= 0.4)
  const affect = new FourTimescaleAffectiveArchitecture(ledger, 0.20, true);
  const taus = affect.measureEmpiricalTauSeconds();
  assert.ok(taus.tauFast < 5.0, `Expected fast emotion tau < 5s, got ${taus.tauFast}`);
  assert.ok(taus.tauMood >= 60.0 && taus.tauMood <= 600.0, `Expected peptide mood tau in minutes, got ${taus.tauMood}`);
  assert.ok(taus.tauAttitude >= 3600.0, `Expected peer attitude tau in hours, got ${taus.tauAttitude}`);
  assert.equal(taus.temperamentDrift, 0);

  const stabilityDiffs: number[] = [];
  for (let s = 0; s < 20; s++) {
    const nested = new FourTimescaleAffectiveArchitecture(freshLedger(), 0.25, true);
    const flat = new FourTimescaleAffectiveArchitecture(freshLedger(), 0.25, false);
    const rng = new RandomStream(510 + s, DOMAIN.ENTITY, 1);
    // Warm up friendly peer bond over 2 hours, then inject transient negative startle spikes!
    for (let k = 0; k < 40; k++) { nested.step(180, 0.2, 0.8); flat.step(180, 0.2, 0.8); }
    let nestedVar = 0, flatVar = 0;
    let prevN = nested.step(1.0, 0, 0.8), prevF = flat.step(1.0, 0, 0.8);
    for (let t = 0; t < 25; t++) {
      const shock = (t % 5 === 0 ? -1.2 : 0.1) + rng.gaussian() * 0.25;
      const vn = nested.step(1.0, shock, 0.8);
      const vf = flat.step(1.0, shock, 0.8);
      nestedVar += (vn - prevN) * (vn - prevN);
      flatVar += (vf - prevF) * (vf - prevF);
      prevN = vn; prevF = vf;
    }
    stabilityDiffs.push(flatVar - nestedVar);
  }
  assert.ok(withinPairDominance(stabilityDiffs) >= 0.4, 'Nested 4-timescale affect must buffer fast volatility (delta >= 0.4)');

  // M072: Context-Gated Play, Care & Defense (Play drops >= 95% within 200 ms on looming threat or stores < 30%)
  const pcd = new ContextGatedPlayCareDefense(ledger);
  for (let t = 0; t < 30; t++) pcd.step(0.05, 0.85, 0.0, 0.0, 0.0);
  const baselinePlay = pcd.playDrive;
  assert.ok(baselinePlay > 0.65, `Expected vigorous juvenile surplus play, got ${baselinePlay}`);

  // Introduce predator looming (0.9) across 4 ticks of 50 ms = 200 ms!
  for (let t = 0; t < 4; t++) pcd.step(0.05, 0.85, 0.90, 0.0, 0.0);
  const suppressedPlay = pcd.playDrive;
  assert.ok((baselinePlay - suppressedPlay) / baselinePlay >= 0.95, `Expected >= 95% play suppression within 200ms: ${baselinePlay} -> ${suppressedPlay}`);

  // Also test fasting stores < 30% + kin distress caregiving + toxin disgust
  const pcdFast = new ContextGatedPlayCareDefense(ledger);
  for (let t = 0; t < 30; t++) pcdFast.step(0.05, 0.80, 0.0, 0.0, 0.0);
  const preFastPlay = pcdFast.playDrive;
  const sub = pcdFast.step(0.20, 0.22, 0.0, 0.85, 0.80);
  assert.ok((preFastPlay - sub.play) / preFastPlay >= 0.95, 'Fasting < 30% must suppress play >= 95% within 200ms');
  assert.ok(sub.care > 0.7 && sub.disgust > 0.7);

  // M073: Efference-Copy Self-Recognition AE-2 (Self-contingent d' >= 1.8 vs 250ms-delayed sham)
  const selfRec = new EfferenceCopySelfRecognition(ledger);
  const rng73 = new RandomStream(530, DOMAIN.ENTITY, 2);
  const selfScores: number[] = [];
  const delayedScores: number[] = [];
  for (let trial = 0; trial < 30; trial++) {
    const u: number[] = [];
    const vis0ms: number[] = [];
    for (let t = 0; t < 24; t++) {
      const cmd = Math.sin(t * 0.6 + trial * 0.4) + rng73.gaussian() * 0.15;
      u.push(cmd);
      vis0ms.push(1.25 * cmd + rng73.gaussian() * 0.06);
    }
    // 250 ms delay = 5 ticks at 50 ms!
    const vis250ms = u.map((_, idx) => vis0ms[(idx + 24 - 5) % 24]!);
    selfScores.push(selfRec.evaluateContingencySequence(u, vis0ms).contingencyScore);
    delayedScores.push(selfRec.evaluateContingencySequence(u, vis250ms).contingencyScore);
  }
  const dPrime = EfferenceCopySelfRecognition.computeDPrime(selfScores, delayedScores);
  assert.ok(dPrime >= 1.8, `Expected self-contingent d' >= 1.8 vs 250ms delayed sham, got ${dPrime}`);

  // M074: Trajectory-Curvature & Glitch Caution (Brake latency <= 3 steps; delta >= 0.45 vs blind clone)
  const glitchDiffs: number[] = [];
  for (let s = 0; s < 20; s++) {
    const cautious = new TrajectoryCurvatureGlitchCaution(freshLedger(), 4, true);
    const blind = new TrajectoryCurvatureGlitchCaution(freshLedger(), 4, false);
    // Steps 0..2: smooth straight trajectory [t*0.2, t*0.1, 0, 0]
    for (let t = 0; t < 3; t++) {
      const h = [t * 0.2, t * 0.1, 0, 0];
      cautious.observeStep(h, 0.5, 0.5);
      blind.observeStep(h, 0.5, 0.5);
    }
    // Step 3+: enter perturbed-physics + zero-calorie mimic zone!
    let brakeLatency = 99;
    let cautiousLoss = 0, blindLoss = 0;
    for (let step = 1; step <= 6; step++) {
      const hGlitch = [0.6 - step * 0.25, 0.3 + (step % 2 ? 0.4 : -0.4), 0.35 * step, -0.3];
      const rc = cautious.observeStep(hGlitch, 0.5, 0.0);
      const rb = blind.observeStep(hGlitch, 0.5, 0.0);
      if (rc.brake && brakeLatency === 99) brakeLatency = step;
      if (!rc.brake) cautiousLoss += 1;
      if (!rb.brake) blindLoss += 1;
    }
    assert.ok(brakeLatency <= 3, `Expected anomaly brake latency <= 3 steps, got ${brakeLatency}`);
    glitchDiffs.push(blindLoss - cautiousLoss);
  }
  assert.ok(withinPairDominance(glitchDiffs) >= 0.45);

  // M075: Sandboxed Physical Lever Mastery (0 escapes; lever lift delta >= 0.45)
  const leverDiffs: number[] = [];
  for (let s = 0; s < 20; s++) {
    const skilled = new SandboxedPhysicalLeverWorld(freshLedger());
    const passive = new SandboxedPhysicalLeverWorld(freshLedger());
    // Fuzz malformed / adversarial out-of-range capability calls
    skilled.actuatePhysicalLever(-1, 999, 0.1);
    skilled.actuatePhysicalLever(99, Number.NaN, 0.1);
    skilled.actuatePhysicalLever(0, Number.POSITIVE_INFINITY, -5);
    assert.equal(skilled.sandboxEscapeCount, 0);
    assert.equal(skilled.rejectedFuzzCommands, 3);

    for (let t = 0; t < 15; t++) {
      skilled.actuatePhysicalLever(0, 0.9, 0.5); // Builds stone water dam
      skilled.actuatePhysicalLever(1, 0.9, 0.5); // Raises shade canopy
      passive.actuatePhysicalLever(0, 0.0, 0.5);
    }
    leverDiffs.push(skilled.basinHydration - passive.basinHydration);
  }
  assert.ok(withinPairDominance(leverDiffs) >= 0.45);
  ledger.assertValid();
});

test('M076–M079 + SOFT30: Fisher/winding preconditioner, N100 autophagic famine triage, forked PCI* & Markov blanket waves', () => {
  // M076: Metric-Preconditioned & Winding State (Chatter flips -60%; MSE -20% vs Euclidean step)
  const qgt = new MetricPreconditionedWindingTracker(freshLedger(), 4, true);
  const euc = new MetricPreconditionedWindingTracker(freshLedger(), 4, false);
  const rng76 = new RandomStream(560, DOMAIN.ENTITY, 3);
  const scales = [0.12, 4.2, 0.18, 3.8];
  let mseQgt = 0, mseEuc = 0;
  for (let t = 0; t < 160; t++) {
    const target = [
      Math.sin(t * 0.04),
      Math.cos(t * 0.04),
      -Math.sin(t * 0.03),
      0.8 * Math.cos(t * 0.05),
    ];
    const microNoiseTorque = rng76.gaussian() * 0.35; // Zero-mean noise around 0
    mseQgt += qgt.step(scales, target, microNoiseTorque).mse;
    mseEuc += euc.step(scales, target, microNoiseTorque).mse;
  }
  assert.ok(qgt.signFlips <= 0.40 * euc.signFlips, `Expected >= 60% chatter flip reduction: ${qgt.signFlips} vs ${euc.signFlips}`);
  assert.ok(mseQgt <= 0.80 * mseEuc, `Expected >= 20% MSE reduction: ${mseQgt} vs ${mseEuc}`);

  // M077 & SOFT30: Salience-Ordered Famine Triage (Core skill >= 85% vs <= 40% random drop; autophagic tissue->ATP bridge)
  const orderedLedger = freshLedger();
  const orderedTriage = new SalienceOrderedFamineTriage(orderedLedger, 60);
  const randTriage = new SalienceOrderedFamineTriage(freshLedger(), 60);
  const ordRes = orderedTriage.executeSevereFamineBout(0.65, true, new RandomStream(577, DOMAIN.ENTITY, 4));
  const rndRes = randTriage.executeSevereFamineBout(0.65, false, new RandomStream(577, DOMAIN.ENTITY, 4));
  assert.ok(ordRes.coreSkillRetention >= 0.85, `Expected core skill >= 85%, got ${ordRes.coreSkillRetention}`);
  assert.ok(rndRes.coreSkillRetention <= 0.40, `Expected random drop core skill <= 40%, got ${rndRes.coreSkillRetention}`);
  assert.ok(ordRes.autophagicAtpGeneratedKj > 0, 'SOFT30 autophagic tissue -> ATP bridge must mobilize positive enthalpy');
  assert.equal(ordRes.associativeClockScale, 0.25);
  orderedLedger.assertValid();

  // M078: Forked-Snapshot Perturbational PCI* across 24 paired seeds (PCI*_W >= 0.35; W - SWS >= 0.12; 0 live mutation)
  let sumWake = 0, sumSws = 0, sumCut = 0, sumSat = 0;
  for (let s = 0; s < 24; s++) {
    const pci = new ForkedSnapshotPciEvaluator(16, 0.12 + 0.003 * s);
    const w = pci.computeForkedPciStar('wake', new RandomStream(600 + s, DOMAIN.ENTITY, 5));
    const sws = pci.computeForkedPciStar('nrem_sws', new RandomStream(600 + s, DOMAIN.ENTITY, 5));
    const cut = pci.computeForkedPciStar('cut', new RandomStream(600 + s, DOMAIN.ENTITY, 5));
    const sat = pci.computeForkedPciStar('saturated', new RandomStream(600 + s, DOMAIN.ENTITY, 5));
    assert.equal(w.liveStateUnchanged, true, 'Forked-snapshot PCI* must never mutate live creature arena');
    sumWake += w.pciStar / 24;
    sumSws += sws.pciStar / 24;
    sumCut += cut.pciStar / 24;
    sumSat += sat.pciStar / 24;
  }
  assert.ok(sumWake >= 0.35, `Expected PCI*_Wake >= 0.35, got ${sumWake}`);
  assert.ok(sumWake - sumSws >= 0.12, `Expected PCI*_Wake - PCI*_SWS >= 0.12: wake=${sumWake}, sws=${sumSws}`);
  assert.ok(sumWake > sumCut && sumWake > sumSat);

  // M079: Markov Blanket Conditional Screening & Cortical Traveling Waves (Wave R^2 >= 0.65 vs <= 0.15 scrambled)
  const mbSheet = new MarkovBlanketWaveSheet(freshLedger(), 16);
  const intactWave = mbSheet.runTravelingWaveAssay(false, new RandomStream(650, DOMAIN.ENTITY, 6), 50);
  const scramWave = mbSheet.runTravelingWaveAssay(true, new RandomStream(650, DOMAIN.ENTITY, 6), 50);
  assert.ok(intactWave.phaseFitRSquared >= 0.65, `Expected intact wave R^2 >= 0.65, got ${intactWave.phaseFitRSquared}`);
  assert.ok(scramWave.phaseFitRSquared <= 0.15, `Expected scrambled wave R^2 <= 0.15, got ${scramWave.phaseFitRSquared}`);

  const screen = mbSheet.evaluateMarkovBlanketScreening(new RandomStream(660, DOMAIN.ENTITY, 7), 400);
  assert.ok(screen.partialBlanketResidualCorrSq <= 0.15 * screen.marginalCorrelationSq, 'Markov blanket must screen Internal from External');
});

test('M080: Controlled 5-Arm Butlin-14 + Frameworks-10 + CQM-25 + MIR-01..05 Scorecard (N=24 locked seeds, Holm FWER <= 0.05)', () => {
  const lockedSeeds = Array.from({ length: 24 }, (_, i) => 1001 + i);
  const receipt = evaluateConsciousnessScorecard(lockedSeeds);

  assert.equal(receipt.pairedSeeds, 24);
  assert.equal(receipt.butlin14.length, 14);
  assert.equal(receipt.frameworks10.length, 10);
  assert.equal(receipt.cqm25.length, 25);
  assert.equal(receipt.mirrors5.length, 5);

  for (const ind of receipt.butlin14) {
    assert.ok(ind.holmAdjustedP <= 0.05, `${ind.id} failed Holm FWER: p_Holm=${ind.holmAdjustedP}`);
    assert.ok(ind.deltaPair >= 0.33, `${ind.id} failed dominance: delta=${ind.deltaPair}`);
    assert.equal(ind.shamSpecificityNonInferior, true, `${ind.id} failed size-matched sham specificity`);
    assert.equal(ind.passed, true);
  }
  for (const fw of receipt.frameworks10) {
    assert.ok(fw.holmAdjustedP <= 0.05 && fw.deltaPair >= 0.33 && fw.passed, `${fw.id} failed statistical qualification`);
  }
  for (const cq of receipt.cqm25) {
    assert.ok(cq.holmAdjustedP <= 0.05 && cq.deltaPair >= 0.33 && cq.passed, `${cq.id} failed statistical qualification`);
  }
  for (const m of receipt.mirrors5) {
    assert.equal(m.exactParity, true, `Mirror ${m.mirrorId} (${m.leftId} <-> ${m.rightId}) failed shared harness parity`);
  }

  assert.deepEqual(receipt.profileF10, {
    RPT: '2/2',
    GWT: '4/4',
    HOT: '4/4',
    AST: '1/1',
    PP: '1/1',
    AE: '2/2',
    qualifiedCount: 14,
    totalCount: 14,
    fullSuiteBadge: true,
  });
  assert.equal(receipt.deDuplicatedUniquePassed, 45);
  assert.equal(receipt.allPassed, true);
});
