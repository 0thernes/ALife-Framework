import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_POOLS, EnergyLedger } from '../src/biology/ledger.ts';
import { TypedBridge } from '../src/connectome/bridge.ts';
import { DOMAIN, RandomStream } from '../src/core/philox.ts';
import { exactPairedWilcoxon, holmCorrection, withinPairDominance } from '../src/assays/statistics.ts';
import {
  ALL_SUBSTRATES_75,
  applyPrecisionSubstrate,
  evaluateCubeCell,
  evaluateGeometrySubstrate,
  executeHybridCubeCell,
  GEOMETRY_SUBSTRATES_25,
  MODEL_SUBSTRATES_25,
  PRECISION_SUBSTRATES_25,
  REFERENCE_STARTER_TRIPLES_5,
  stepModelSubstrate,
  summarizeHybridCube,
} from '../src/substrates/catalogue-cube.ts';
import {
  DendriticDcaapUnit,
  evaluateMultiScaleTemporalTask,
  EventDrivenSpikingCore,
  HomeostaticRecurrentCortex,
  runPeripheralGangliaAssay,
} from '../src/neural/spiking-core.ts';
import {
  CircadianSleepFlipFlop,
  EligibilityBtspLearner,
  GammaDelayBinder,
  NEUROMODULATORS_7,
  phaseDiffHours,
  PrecursorNeuromodulatorSystem,
  runNremShyAndPruning,
} from '../src/neural/plasticity-sleep.ts';

function freshLedger(): EnergyLedger {
  const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  ledger.initialize(DEFAULT_POOLS);
  return ledger;
}

test('75 Substrates, T1-T5 Starter Triples, and 10x10x10 Hybrid Cube match Master Spec 1,000/1,000 cells', () => {
  assert.equal(ALL_SUBSTRATES_75.length, 75);
  assert.equal(PRECISION_SUBSTRATES_25.length, 25);
  assert.equal(MODEL_SUBSTRATES_25.length, 25);
  assert.equal(GEOMETRY_SUBSTRATES_25.length, 25);

  // Execute every single PM01..PM25, MF01..MF25 (and EX01..EX25), and GW01..GW25 (and GM01..GM25) deterministically
  // and prove 75/75 pairwise mathematical distinctness (zero collapsed switch default fallbacks!)
  const pmProbe = [1.23456789012345e-5, -0.17345678901234, 0.34123456789012, 0.42198765432109, 0.83123456789012];
  const pmSignatures = new Set<string>();
  for (const pm of PRECISION_SUBSTRATES_25) {
    const vec = pmProbe.map((v, idx) => applyPrecisionSubstrate(pm.id, v, 0.27 + 0.13 * idx));
    for (const q of vec) assert.ok(Number.isFinite(q), `Nonfinite output for ${pm.id}`);
    pmSignatures.add(vec.map(x => x.toPrecision(17)).join(','));
  }
  assert.equal(pmSignatures.size, 25, `Expected 25/25 pairwise distinct PM codecs, got ${pmSignatures.size}`);

  const mfProbePairs: readonly [number, number][] = [[0.25, 0.60], [0.55, 0.72], [-0.30, 0.18], [0.85, 0.35]];
  const mfSignatures = new Set<string>();
  for (const mf of MODEL_SUBSTRATES_25) {
    const vec = mfProbePairs.map(([st, inp]) => {
      const y1 = stepModelSubstrate(mf.id, st, inp, 0.01);
      const y2 = stepModelSubstrate(mf.alias!, st, inp, 0.01);
      assert.ok(Number.isFinite(y1) && y1 === y2, `Mismatch on ${mf.id}/${mf.alias}`);
      return y1;
    });
    mfSignatures.add(vec.map(x => x.toPrecision(17)).join(','));
  }
  assert.equal(mfSignatures.size, 25, `Expected 25/25 pairwise distinct MF operators, got ${mfSignatures.size}`);

  const sampleVec = [0.8, -0.4, 1.5, 0.2, -1.1, 0.6];
  const gwSignatures = new Set<string>();
  for (const gw of GEOMETRY_SUBSTRATES_25) {
    const g1 = evaluateGeometrySubstrate(gw.id, sampleVec);
    const g2 = evaluateGeometrySubstrate(gw.alias!, sampleVec);
    assert.equal(g1.length, sampleVec.length);
    assert.deepEqual(g1, g2);
    gwSignatures.add(Array.from(g1, x => x.toPrecision(15)).join(','));
  }
  assert.equal(gwSignatures.size, 25, `Expected 25/25 pairwise distinct GW geometry operators, got ${gwSignatures.size}`);

  // Verify exact 1,000-cell match against pinned spec/ALife-Framework-v3.0-Master-Spec.json
  const masterSpec = JSON.parse(readFileSync('spec/ALife-Framework-v3.0-Master-Spec.json', 'utf8'));
  const summary = summarizeHybridCube();
  assert.deepEqual(summary, { '[OK]': 661, '[OVER]': 20, '[ADAPT]': 274, '[EXCL]': 45 });

  for (const specCell of masterSpec.hybrid_cube_10x10x10.cells_1000) {
    const evalCell = evaluateCubeCell(specCell.x_index, specCell.y_index, specCell.z_index);
    assert.equal(evalCell.cellId, specCell.cell_id);
    assert.equal(evalCell.badge, specCell.badge);
  }

  // Instantiate all 5 Reference Starter Triples T1..T5 ([OK]), reject [EXCL], and require TypedBridge on [ADAPT]
  const ledger = freshLedger();
  const input = new Float32Array([0.5, -0.3, 0.8, 0.1, -0.6, 0.4, 0.2, -0.5]);
  for (const t of REFERENCE_STARTER_TRIPLES_5) {
    const res = executeHybridCubeCell(t.x, t.y, t.z, input, ledger);
    assert.equal(res.badge, '[OK]');
    assert.equal(res.output.length, input.length);
  }

  // X5Y0Z0 is [EXCL]; X3Y0Z0 is [ADAPT]
  assert.throws(() => executeHybridCubeCell(5, 0, 0, input, ledger), /is \[EXCL\]/);
  assert.throws(() => executeHybridCubeCell(3, 0, 0, input, ledger), /requires an explicit TypedBridge/);

  const bridge = new TypedBridge({
    rows: 1,
    columns: input.length,
    inputUnit: '1',
    outputUnit: '1',
    axis: 'row-active',
    epsilon: 1e-4,
    format: 'int8',
    scale: 0.25,
    clip: 4.0,
    baseAtpKj: 1e-6,
    perActiveValueAtpKj: 1e-7,
    targetRing: 1,
  });
  const adapted = executeHybridCubeCell(3, 0, 0, input, ledger, bridge);
  assert.equal(adapted.badge, '[ADAPT]');
  assert.ok(ledger.residual() < 1e-12);
});

test('M041–M045 (SOFT08): Event-driven packed CSR core, sLTC/CfC, 2-comp dCaAP XOR, int4 peripheral ganglia & iSTDP/BCM/norm clamp', () => {
  const ledger = freshLedger();

  // M041: Packed CSR Event-Driven Spiking Core (k in [1%, 4%]; |dE| < 1e-12)
  const units = 100;
  const fanout = 4;
  const rowPtr = new Uint32Array(units + 1);
  const colIdx = new Uint32Array(units * fanout);
  const weights = new Float64Array(units * fanout);
  for (let i = 0; i < units; i++) {
    rowPtr[i] = i * fanout;
    for (let f = 0; f < fanout; f++) {
      colIdx[i * fanout + f] = (i + f * 7 + 1) % units;
      weights[i * fanout + f] = f === 3 ? -0.35 : 0.35;
    }
  }
  rowPtr[units] = units * fanout;
  const snn = new EventDrivenSpikingCore(ledger, units, rowPtr, colIdx, weights, 'ternary');
  const drive = new Float64Array(units);
  for (let t = 0; t < 120; t++) {
    for (let i = 0; i < units; i++) drive[i] = ((i + t) % 17 === 0) ? 0.65 : 0.08;
    const k = snn.step(drive, 0.005);
    assert.ok(k >= 0.01 && k <= 0.04, `Expected sparse firing k in [1%, 4%], got ${k}`);
  }
  assert.ok(snn.meanActiveFraction() >= 0.01 && snn.meanActiveFraction() <= 0.04);
  assert.ok(ledger.residual() < 1e-12);

  // M042: Adaptive sLTC / CfC Liquid Constants (Accuracy lift >= +20%; delta >= 0.45 vs fixed LIF)
  const diffs42: number[] = [];
  let sumAdaptive = 0;
  let sumFixed = 0;
  for (let s = 0; s < 16; s++) {
    const accAdapt = evaluateMultiScaleTemporalTask(200 + s, 'adaptive_sltc_cfc');
    const accFixed = evaluateMultiScaleTemporalTask(200 + s, 'fixed_fast_lif');
    sumAdaptive += accAdapt;
    sumFixed += accFixed;
    diffs42.push(accAdapt - accFixed);
  }
  assert.ok(sumAdaptive / 16 - sumFixed / 16 >= 0.20, `Expected >= +20% accuracy lift: ${sumAdaptive / 16} vs ${sumFixed / 16}`);
  assert.ok(withinPairDominance(diffs42) >= 0.45);

  // M043: Two-Compartment Apical dCaAP XOR (Acc >= 0.90 intact vs <= 0.55 apical cut)
  const dcaap = new DendriticDcaapUnit(ledger);
  const xorIntact = dcaap.evaluateNoisyXor(new RandomStream(301, DOMAIN.ENTITY, 1), 100);
  dcaap.apicalCut = true;
  const xorCut = dcaap.evaluateNoisyXor(new RandomStream(301, DOMAIN.ENTITY, 1), 100);
  assert.ok(xorIntact >= 0.90, `Expected intact dCaAP XOR >= 0.90, got ${xorIntact}`);
  assert.ok(xorCut <= 0.55, `Expected apical-cut dCaAP XOR <= 0.55, got ${xorCut}`);

  // M044 & SOFT08: Peripheral Ganglia >= 50% central spike/m offload @ >= speed + decerebrate survival
  const gang = runPeripheralGangliaAssay(ledger);
  assert.ok(gang.ganglionCentralSpikesPerMeter <= 0.50 * gang.centralOnlySpikesPerMeter);
  assert.ok(gang.ganglionSpeedMps >= gang.centralOnlySpeedMps);
  assert.ok(gang.decerebrateSurvived);

  // M045: Homeostatic iSTDP, BCM & ||W||_2 <= 0.99 Clamp (0 runaway blowups; >= 75% foraging kept under 25% lesion)
  const cortex = new HomeostaticRecurrentCortex(ledger, 20);
  assert.ok(cortex.enforceSpectralClamp(0.99) <= 0.99);
  const strongDrive = new Float64Array(20);
  strongDrive.fill(1.5);
  for (let t = 0; t < 80; t++) cortex.step(strongDrive, true);
  assert.equal(cortex.runawayEvents, 0);
  assert.ok(cortex.enforceSpectralClamp(0.99) <= 0.99);

  const baselineForaging = cortex.evaluateForagingCompetence(new RandomStream(350, DOMAIN.ENTITY, 2), 40);
  cortex.applyRandomDropConnectLesion(new RandomStream(351, DOMAIN.ENTITY, 3), 0.25);
  const lesionedForaging = cortex.evaluateForagingCompetence(new RandomStream(350, DOMAIN.ENTITY, 2), 40);
  assert.ok(lesionedForaging >= 0.75 * baselineForaging, `Expected >= 75% foraging kept: ${lesionedForaging} vs ${baselineForaging}`);
});

test('M046–M050 (SOFT27): 7 precursor neuromodulators, <=5% eligibility e-prop/BTSP, PV+ gamma PLV, SCN sleep & NREM SHY pruning', () => {
  const ledger = freshLedger();

  // M046 & SOFT27: 7 Precursor-Limited Neuromodulators (7/7 directional shifts p_Holm <= 0.05)
  const rawPValues: number[] = [];
  for (let m = 0; m < NEUROMODULATORS_7.length; m++) {
    const modName = NEUROMODULATORS_7[m]!;
    const modDiffs: number[] = [];
    for (let s = 0; s < 14; s++) {
      const highSys = new PrecursorNeuromodulatorSystem(ledger);
      const depletedSys = new PrecursorNeuromodulatorSystem(ledger);
      highSys.setPrecursorAvailability(modName, 1.0);
      depletedSys.setPrecursorAvailability(modName, 0.0);
      highSys.pulseRelease(modName, 1.2, 0.2);
      depletedSys.pulseRelease(modName, 1.2, 0.2);
      const rHigh = highSys.behavioralReadouts(new RandomStream(400 + s, DOMAIN.ENTITY, m + 1));
      const rLow = depletedSys.behavioralReadouts(new RandomStream(400 + s, DOMAIN.ENTITY, m + 1));
      modDiffs.push(rHigh[m]! - rLow[m]!);
    }
    rawPValues.push(exactPairedWilcoxon(modDiffs, 'greater').pValue);
  }
  const holm = holmCorrection(rawPValues, 0.05);
  for (let m = 0; m < 7; m++) {
    assert.ok(holm.adjustedP[m]! <= 0.05 && holm.reject[m]!, `Expected p_Holm <= 0.05 for ${NEUROMODULATORS_7[m]}`);
  }

  // M047: Bounded <= 5% Eligibility Ring, e-prop & BTSP (Solve <= 15 trials; delta_pair >= 0.5 vs shuffled)
  const tmazeDiffs: number[] = [];
  let sumTrialsIntact = 0;
  for (let s = 0; s < 16; s++) {
    const learner1 = new EligibilityBtspLearner(ledger, 400);
    const learner2 = new EligibilityBtspLearner(ledger, 400);
    const resIntact = learner1.runDelayedTMaze(new RandomStream(500 + s, DOMAIN.ENTITY, 8), 'intact_eprop_btsp', 24);
    const resShuf = learner2.runDelayedTMaze(new RandomStream(500 + s, DOMAIN.ENTITY, 8), 'shuffled_reward', 24);
    assert.ok(learner1.activeEligibilityFraction <= 0.05, 'Eligibility ring must remain <= 5% of total synapses');
    sumTrialsIntact += resIntact.trialsToSolve;
    tmazeDiffs.push(resIntact.finalSuccessRate - resShuf.finalSuccessRate);
  }
  assert.ok(sumTrialsIntact / 16 <= 15.0, `Expected mean solve <= 15 trials, got ${sumTrialsIntact / 16}`);
  assert.ok(withinPairDominance(tmazeDiffs) >= 0.5);

  // M048: PV+ Gamma Coherence (PLV >= 0.45) & Conduction Delay Tuning (binding lift >= +18%)
  const binder = new GammaDelayBinder(ledger, 8);
  const offsets = [1.5, 4.2, 8.7, 2.3, 10.4, 6.1, 3.8, 9.2];
  binder.tuneConductionDelays(offsets, 12.0);
  const intactBind = binder.evaluateGammaBinding(offsets, new RandomStream(601, DOMAIN.ENTITY, 9), 'intact_pv_gamma');
  const shamBind = binder.evaluateGammaBinding(offsets, new RandomStream(601, DOMAIN.ENTITY, 9), 'phase_jittered_sham');
  assert.ok(intactBind.plv >= 0.45, `Expected PV+ gamma PLV >= 0.45, got ${intactBind.plv}`);
  assert.ok(intactBind.bindingAccuracy - shamBind.bindingAccuracy >= 0.18, `Expected >= +18% binding lift`);

  // M049: SCN Circadian x Adenosine Flip-Flop (entrains <= 3 days; free-running DD period 24 +/- 1 h)
  const scn = new CircadianSleepFlipFlop(ledger);
  scn.scnPhaseRad = 4.2; // Initially anti-phase jetlag!
  // 3 days + 6h (to subjective midday hour 6 of day 4 -> target phase pi/2)
  for (let h = 0; h < 78; h++) {
    const lux = (h % 24) < 12 ? 1.0 : 0.0;
    scn.stepHours(1.0, lux);
  }
  // At subjective midday (hour 6 of day 4), SCN is entrained within <= 2.5 hours of pi/2!
  assert.ok(phaseDiffHours(scn.scnPhaseRad, 1.5707963267948966) <= 2.5, `Expected SCN entrainment, diff=${phaseDiffHours(scn.scnPhaseRad, 1.5707963267948966)}`);

  // Free-running constant darkness (DD) period check over 100 hours
  const ddStartPhase = scn.scnPhaseRad;
  let wraps = 0;
  let prevP = ddStartPhase;
  for (let step = 0; step < 240; step++) {
    scn.stepHours(0.5, 0.0); // 120 hours total DD
    if (scn.scnPhaseRad < prevP - 3.0) wraps += 1;
    prevP = scn.scnPhaseRad;
  }
  const totalPhaseCycles = wraps + (scn.scnPhaseRad - ddStartPhase) / 6.283185307179586;
  const freeRunPeriodHours = 120.0 / totalPhaseCycles;
  assert.ok(Math.abs(freeRunPeriodHours - 24.0) <= 1.0, `Expected DD period 24 +/- 1h, got ${freeRunPeriodHours}`);

  // M050: Size-Scaled NREM SHY & Microglial Pruning (Weight norm CV <= 10%; >= +25% SNR retention lift)
  const rows = 8, cols = 12;
  const wSleep = new Float64Array(rows * cols);
  const wWakeOnly = new Float64Array(rows * cols);
  const tags = new Float64Array(rows * cols);
  const rngW = new RandomStream(701, DOMAIN.ENTITY, 10);
  for (let i = 0; i < wSleep.length; i++) {
    const isEngram = i % 9 === 0;
    tags[i] = isEngram ? 0.9 : 0.05;
    // Heterogeneous saturated wake weights across rows!
    const rowScale = 0.5 + 0.25 * Math.floor(i / cols);
    const val = rowScale * (isEngram ? 0.65 : 0.16 * rngW.uniform());
    wSleep[i] = val;
    wWakeOnly[i] = val;
  }
  const resSleep = runNremShyAndPruning(ledger, wSleep, tags, rows, cols, true);
  const resWake = runNremShyAndPruning(ledger, wWakeOnly, tags, rows, cols, false);
  assert.ok(resSleep.weightNormCv <= 0.10, `Expected SHY weight-norm CV <= 10%, got ${resSleep.weightNormCv}`);
  assert.ok(resSleep.prunedFraction > 0.30, 'Expected microglial pruning of weak untagged synapses');
  assert.ok(resSleep.signalToNoiseRatio >= 1.25 * resWake.signalToNoiseRatio, 'Expected >= +25% consolidated SNR retention');
  assert.ok(ledger.residual() < 1e-12);
});
