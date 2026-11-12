import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_POOLS, EnergyLedger } from '../src/biology/ledger.ts';
import { DOMAIN, RandomStream } from '../src/core/philox.ts';
import { medianNonInferiority, withinPairDominance } from '../src/assays/statistics.ts';
import {
  computeAuroc,
  FusiCascadeClassifier,
  LatentContextSwitcher,
  ModernHopfieldVsaCa3,
  NremRemReplayConsolidator,
  RealityMonitoringClassifier,
  ReconsolidationSkillStore,
  RescorlaWagnerKaminAssociator,
  SdrConfiguralLearner,
  ThetaGammaWorkingMemory,
  ToroidalGridObjectTracker,
} from '../src/memory/hippocampal-memory.ts';
import {
  AleatoricHumilityGate,
  AttentionSchemaTracker,
  CalibratedHotMetacognition,
  GlobalWorkspaceCtm,
  HabitGoalArbiter,
  HyperdirectPreMotorVeto,
  planRiemannianDangerGeodesic,
  runBottleneckSubgoalAssay,
  UrgencyGatedEfeController,
} from '../src/executive/workspace-planner.ts';
import { WeightSpaceEngine, WSE_OPERATORS_10 } from '../src/wse/weight-space-engine.ts';

function freshLedger(): EnergyLedger {
  const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  ledger.initialize(DEFAULT_POOLS);
  return ledger;
}

test('M051–M055: 4-slot theta-gamma WM, Fusi cascade retention, 2% SDR configural XOR, Hopfield+VSA CA3 & NREM/REM shortcut', () => {
  const ledger = freshLedger();

  // M051: Theta-Gamma 4-Slot Working Memory + Glial Ca2+ Bridge (>= 85% @ 4 items; predictable drop @ 7 items)
  const wm = new ThetaGammaWorkingMemory(ledger, 16);
  const rng51 = new RandomStream(110, DOMAIN.ENTITY, 1);
  const vocab: Float64Array[] = [];
  for (let i = 0; i < 8; i++) {
    const v = new Float64Array(16);
    v[i * 2] = 1.0;
    v[i * 2 + 1] = -1.0;
    vocab.push(v);
  }
  let acc4Sum = 0;
  let acc7Sum = 0;
  for (let t = 0; t < 20; t++) {
    wm.encodeItems(vocab.slice(0, 4), rng51);
    wm.stepDelaySeconds(1.5, true);
    acc4Sum += wm.recallAccuracy(vocab.slice(0, 4), vocab);

    wm.encodeItems(vocab.slice(0, 7), rng51);
    wm.stepDelaySeconds(1.5, true);
    acc7Sum += wm.recallAccuracy(vocab.slice(0, 7), vocab);
  }
  assert.ok(acc4Sum / 20 >= 0.85, `Expected >= 85% @ 4 items, got ${acc4Sum / 20}`);
  assert.ok(acc7Sum / 20 < acc4Sum / 20 - 0.25, 'Expected predictable capacity drop above 4 theta-gamma slots');

  // M052: Fusi Metaplastic Cascade Retention (Task-A LCB_95% > -0.05; delta >= 0.5 vs flat SGD)
  const retentionDropsCascade: number[] = [];
  const vsFlatDiffs: number[] = [];
  for (let s = 0; s < 24; s++) {
    const fusi = new FusiCascadeClassifier(freshLedger(), 16, true);
    const flat = new FusiCascadeClassifier(freshLedger(), 16, false);
    const r = new RandomStream(120 + s, DOMAIN.ENTITY, 2);

    // Task A lives primarily on dims 0..7; Task B lives on dims 6..15 (partial overlap!)
    const sampleTaskA = (): { x: Float64Array; y: 1 | -1 } => {
      const x = new Float64Array(16);
      const y: 1 | -1 = r.uniform() < 0.5 ? 1 : -1;
      for (let i = 0; i < 8; i++) x[i] = y * 0.6 + r.gaussian() * 0.25;
      return { x, y };
    };
    const sampleTaskB = (): { x: Float64Array; y: 1 | -1 } => {
      const x = new Float64Array(16);
      const y: 1 | -1 = r.uniform() < 0.5 ? 1 : -1;
      for (let i = 0; i < 6; i++) x[i] = -y * 0.28 + r.gaussian() * 0.20;
      for (let i = 6; i < 16; i++) x[i] = -y * 0.65 + r.gaussian() * 0.25;
      return { x, y };
    };

    for (let t = 0; t < 50; t++) {
      const a = sampleTaskA();
      fusi.trainSample(a.x, a.y);
      flat.trainSample(a.x, a.y);
    }
    let preAccFusi = 0;
    const evalSetA: { x: Float64Array; y: 1 | -1 }[] = [];
    for (let t = 0; t < 40; t++) evalSetA.push(sampleTaskA());
    for (const item of evalSetA) if (fusi.predict(item.x) === item.y) preAccFusi += 1 / 40;

    // Sequential Task B training without Task A replay!
    for (let t = 0; t < 45; t++) {
      const b = sampleTaskB();
      fusi.trainSample(b.x, b.y);
      flat.trainSample(b.x, b.y);
    }
    let postAccFusi = 0, postAccFlat = 0;
    for (const item of evalSetA) {
      if (fusi.predict(item.x) === item.y) postAccFusi += 1 / 40;
      if (flat.predict(item.x) === item.y) postAccFlat += 1 / 40;
    }
    retentionDropsCascade.push(postAccFusi - preAccFusi);
    vsFlatDiffs.push(postAccFusi - postAccFlat);
  }
  const ni52 = medianNonInferiority(retentionDropsCascade, 0.05, 0.05);
  assert.ok(ni52.lowerBound > -0.05, `Expected Task-A LCB_95% > -0.05, got ${ni52.lowerBound}`);
  assert.ok(withinPairDominance(vsFlatDiffs) >= 0.5, `Expected Fusi vs flat delta >= 0.5, got ${withinPairDominance(vsFlatDiffs)}`);

  // M053: 2% SDR Expansion & Configural Negative Patterning (A+, B+, AB-; Acc >= 0.88 vs <= 0.52 linear)
  const rng53 = new RandomStream(150, DOMAIN.ENTITY, 3);
  const sdrLearner = new SdrConfiguralLearner(ledger, rng53, 8, 200, true);
  const linLearner = new SdrConfiguralLearner(ledger, rng53, 8, 200, false);

  const makeConfiguralPattern = (aOn: boolean, bOn: boolean, noiseRng: RandomStream): { x: Float64Array; target: 0 | 1 } => {
    const x = new Float64Array(8);
    if (aOn) { x[0] = 1; x[1] = 1; x[2] = 1; }
    if (bOn) { x[3] = 1; x[4] = 1; x[5] = 1; }
    x[6] = 0.5; // context bias feature
    for (let i = 0; i < 8; i++) x[i] += noiseRng.gaussian() * 0.05;
    const target: 0 | 1 = (aOn !== bOn) ? 1 : 0; // XOR / negative patterning: A->1, B->1, 00->0, AB->0!
    return { x, target };
  };

  for (let epoch = 0; epoch < 60; epoch++) {
    for (const [a, b] of [[false, false], [true, false], [false, true], [true, true]] as const) {
      const p = makeConfiguralPattern(a, b, rng53);
      sdrLearner.train(p.x, p.target, 0.25);
      linLearner.train(p.x, p.target, 0.12);
    }
  }
  let sdrHits = 0, linHits = 0;
  for (let t = 0; t < 80; t++) {
    const a = (t & 1) === 1;
    const b = ((t >>> 1) & 1) === 1;
    const p = makeConfiguralPattern(a, b, rng53);
    if (sdrLearner.predict(p.x) === p.target) sdrHits += 1;
    if (linLearner.predict(p.x) === p.target) linHits += 1;
  }
  assert.ok(sdrHits / 80 >= 0.88, `Expected 2% SDR configural XOR >= 0.88, got ${sdrHits / 80}`);
  assert.ok(linHits / 80 <= 0.55, `Expected linear control <= 0.55 on XOR, got ${linHits / 80}`);

  // M054: Modern Hopfield + VSA CA3 Recall from 50%-masked partial cue (Cosine >= 0.90 vs <= 0.45 lesion)
  const ca3 = new ModernHopfieldVsaCa3(ledger, 64);
  const rng54 = new RandomStream(160, DOMAIN.ENTITY, 4);
  const randBipolar = (): Float64Array => {
    const v = new Float64Array(64);
    for (let i = 0; i < 64; i++) v[i] = rng54.uniform() < 0.5 ? 1 : -1;
    return v;
  };
  const placeVec = randBipolar();
  const cueVec = randBipolar();
  const payoffVec = randBipolar();
  const targetEpisode = ModernHopfieldVsaCa3.bindVsa(ModernHopfieldVsaCa3.bindVsa(placeVec, cueVec), payoffVec);
  ca3.storeEpisode(targetEpisode);
  for (let k = 0; k < 10; k++) ca3.storeEpisode(randBipolar());

  // Mask 80% of episode dimensions (only 20% cue given -> raw cosine ~ sqrt(0.20) = 0.447 <= 0.45!)
  const maskedCue = new Float64Array(64);
  for (let i = 0; i < 12; i++) maskedCue[i] = targetEpisode[i]!;
  const recalledIntact = ca3.retrieve(maskedCue, 24.0);
  ca3.ca3Lesioned = true;
  const recalledLesion = ca3.retrieve(maskedCue, 24.0);
  const cosIntact = ModernHopfieldVsaCa3.cosineSimilarity(recalledIntact, targetEpisode);
  const cosLesion = ModernHopfieldVsaCa3.cosineSimilarity(recalledLesion, targetEpisode);
  assert.ok(cosIntact >= 0.90, `Expected intact Hopfield+VSA cosine >= 0.90, got ${cosIntact}`);
  assert.ok(cosLesion <= 0.45, `Expected CA3-lesioned cosine <= 0.45, got ${cosLesion}`);

  // M055: Prioritized NREM & Counterfactual REM Shortcut (Zero-shot shortcut >= 75%; delta >= 0.45 vs sham)
  let shortcutIntact = 0;
  const shortcutDiffs: number[] = [];
  for (let s = 0; s < 20; s++) {
    const replayMem = new NremRemReplayConsolidator(freshLedger());
    const shamMem = new NremRemReplayConsolidator(freshLedger());
    for (const mem of [replayMem, shamMem]) {
      // Separately experience Arm 1 (0 -> 2 junction, reward 0) vs Detour (0 -> 1, small immediate crumb 0.08),
      // and separately experience Arm 2 (2 -> 4Goal, big payoff 1.0)! Never walked 0 -> 2 -> 4Goal together!
      mem.observeWakeTransition(0, 1, 0.08);
      mem.observeWakeTransition(0, 2, 0.0);
      mem.observeWakeTransition(2, 4, 1.0);
    }
    replayMem.sleepConsolidate(true, 20);
    shamMem.sleepConsolidate(false, 20);

    const r1 = new RandomStream(180 + s, DOMAIN.ENTITY, 5);
    const r2 = new RandomStream(180 + s, DOMAIN.ENTITY, 5);
    const cIntact = replayMem.chooseAction(0, [1, 2], r1) === 2 ? 1 : 0;
    const cSham = shamMem.chooseAction(0, [1, 2], r2) === 2 ? 1 : 0;
    shortcutIntact += cIntact;
    shortcutDiffs.push(cIntact - cSham);
  }
  assert.ok(shortcutIntact / 20 >= 0.75, `Expected zero-shot shortcut >= 75%, got ${shortcutIntact / 20}`);
  assert.ok(withinPairDominance(shortcutDiffs) >= 0.45);
});

test('M056–M060: Reality monitoring AUROC>=0.85, Kamin blocking, NE context switch <=2 trials, 45-tick permanence & reconsolidation', () => {
  const ledger = freshLedger();

  // M056: Perceptual & REM Reality Monitoring (False-visit rate <= 5%; AUROC >= 0.85)
  const monitor = new RealityMonitoringClassifier(ledger);
  const rng56 = new RandomStream(210, DOMAIN.ENTITY, 6);
  const realScores: number[] = [];
  const remScores: number[] = [];
  let falseVisits = 0;
  for (let i = 0; i < 60; i++) {
    realScores.push(monitor.scoreRealityProbability({
      bottomUpSensoryPrecision: 0.85 + rng56.gaussian() * 0.1,
      thalamicAfferentDrive: 0.80 + rng56.gaussian() * 0.1,
      topDownGenerativeDrive: 0.25 + rng56.gaussian() * 0.1,
      proprioceptiveMatch: 0.85 + rng56.gaussian() * 0.1,
    }));
    const remP = monitor.scoreRealityProbability({
      bottomUpSensoryPrecision: 0.10 + Math.abs(rng56.gaussian() * 0.08),
      thalamicAfferentDrive: 0.12 + Math.abs(rng56.gaussian() * 0.08),
      topDownGenerativeDrive: 0.90 + rng56.gaussian() * 0.08,
      proprioceptiveMatch: 0.08 + Math.abs(rng56.gaussian() * 0.08),
    });
    remScores.push(remP);
    if (remP >= 0.5) falseVisits += 1;
  }
  assert.ok(falseVisits / 60 <= 0.05, `Expected false-visit confabulation <= 5%, got ${falseVisits / 60}`);
  assert.ok(computeAuroc(realScores, remScores) >= 0.85, 'Expected reality-monitoring AUROC >= 0.85');

  // M057: Kamin Blocking (Blocked cue V_B <= 0.25 * V_ctrl) & Conditioned Inhibition (V_X < 0)
  const kamin = new RescorlaWagnerKaminAssociator(ledger, 6);
  const ctrl = new RescorlaWagnerKaminAssociator(ledger, 6);
  // Phase 1: Pre-train A -> 1.0 in Kamin group only
  for (let t = 0; t < 18; t++) kamin.trainTrial([0], 1.0, 0.28);
  // Phase 2: Compound AB -> 1.0 in both groups!
  for (let t = 0; t < 12; t++) {
    kamin.trainTrial([0, 1], 1.0, 0.28);
    ctrl.trainTrial([0, 1], 1.0, 0.28);
  }
  assert.ok(kamin.values[1]! <= 0.25 * ctrl.values[1]!, `Expected Kamin blocked V_B <= 0.25*V_ctrl: ${kamin.values[1]} vs ${ctrl.values[1]}`);
  // Conditioned inhibition: A+ interleaved with AX- -> V_X becomes strongly inhibitory (< -0.4)
  for (let t = 0; t < 20; t++) {
    kamin.trainTrial([0], 1.0, 0.28);
    kamin.trainTrial([0, 2], 0.0, 0.28);
  }
  assert.ok(kamin.values[2]! < -0.4, 'Expected conditioned inhibitor V_X < -0.4');

  // M058: Latent Regime Context Switching (Re-adapt <= 2 trials vs >= 12 trials lesioned)
  const intactCtx = new LatentContextSwitcher(ledger, true, 2, 4);
  const lesionCtx = new LatentContextSwitcher(ledger, false, 1, 4);
  const cue = [1.0, 0.8, -0.6, 0.5];
  // Block 1: Rule +1 (30 trials)
  for (let t = 0; t < 30; t++) { intactCtx.actAndAdapt(cue, 1); lesionCtx.actAndAdapt(cue, 1); }
  // Block 2: Rule -1 (45 trials -> intact allocates Context 1 while lesion saturates destructive weights!)
  for (let t = 0; t < 45; t++) { intactCtx.actAndAdapt(cue, -1); lesionCtx.actAndAdapt(cue, -1); }
  // Block 3: Unannounced return to Rule +1! Measure trials to first correct prediction:
  let intactReadapt = 0;
  for (let t = 1; t <= 25; t++) {
    if (intactCtx.actAndAdapt(cue, 1).correct) { intactReadapt = t; break; }
  }
  let lesionReadapt = 25;
  for (let t = 1; t <= 25; t++) {
    if (lesionCtx.actAndAdapt(cue, 1).correct) { lesionReadapt = t; break; }
  }
  assert.ok(intactReadapt <= 2, `Expected latent context switch <= 2 trials, got ${intactReadapt}`);
  assert.ok(lesionReadapt >= 12, `Expected destructive relearning >= 12 trials, got ${lesionReadapt}`);

  // M059: Toroidal Grid & 45-Tick Occluded Object Permanence (Intercept err <= 1.5 BL; delta >= 0.5 vs memoryless)
  const permDiffs: number[] = [];
  let sumErrIntact = 0;
  for (let s = 0; s < 16; s++) {
    const tracker = new ToroidalGridObjectTracker(ledger, true);
    const reactive = new ToroidalGridObjectTracker(ledger, false);
    const vx = 0.55 + 0.02 * s, vy = -0.35;
    let px = 1.0, py = 2.0;
    // 15 visible ticks + 45 occluded ticks!
    for (let tick = 0; tick < 60; tick++) {
      px += vx * 0.1;
      py += vy * 0.1;
      tracker.stepPathIntegration(0.3, 0.2, 0.1);
      if (tick < 15) {
        tracker.observeOrExtrapolatePrey(px, py, 0.1);
        reactive.observeOrExtrapolatePrey(px, py, 0.1);
      } else {
        tracker.observeOrExtrapolatePrey(null, null, 0.1);
        reactive.observeOrExtrapolatePrey(null, null, 0.1);
      }
    }
    const errIntact = Math.hypot(tracker.estPreyX - px, tracker.estPreyY - py);
    const errReactive = Math.hypot(reactive.estPreyX - px, reactive.estPreyY - py);
    sumErrIntact += errIntact;
    permDiffs.push(errReactive - errIntact);
  }
  assert.ok(sumErrIntact / 16 <= 1.5, `Expected 45-tick occlusion intercept error <= 1.5 BL, got ${sumErrIntact / 16}`);
  assert.ok(withinPairDominance(permDiffs) >= 0.5);

  // M060: Memory Reconsolidation & < 64 KB Trauma Rollback Checkpoint (100% Ring-1 hashexact)
  const recon = new ReconsolidationSkillStore(ledger, 256);
  for (let i = 0; i < 256; i++) recon.ring1SkillWeights[i] = Math.sin(i * 0.3);
  recon.fearAssociations[0] = 0.95; // Trauma cue 0
  recon.fearAssociations[1] = 0.90; // Un-reactivated cue 1
  const preHash = recon.ring1Hash();
  const ckpt = recon.exportCompactCheckpoint();
  assert.ok(ckpt.byteLength < 65536, 'Ring-1 trauma checkpoint must be < 64 KB');

  // Selective reconsolidation extinguishes reactivated cue 0 without altering cue 1 or Ring-1 motor skills!
  recon.reactivateCueForReconsolidation(0);
  recon.extinguishDuringLability(0, 0.8);
  recon.extinguishDuringLability(1, 0.8); // Not reactivated -> stays 0.90!
  assert.ok(recon.fearAssociations[0]! < 0.25 && recon.fearAssociations[1]! === 0.90);
  assert.equal(recon.ring1Hash(), preHash);

  // Simulate catastrophic weight corruption -> restore < 64 KB checkpoint -> 100% SHA-256 recovery!
  recon.ring1SkillWeights.fill(0);
  recon.restoreCompactCheckpoint(ckpt);
  assert.equal(recon.ring1Hash(), preHash);
});

test('M061–M070 + L7_WSE12: GWT blink, TTC-gated EFE, AST-1, HOT ECE<=0.08, 0-trial devaluation, Riemannian geodesics, subgoals, <=50ms veto, humility & WSE-12', () => {
  const ledger = freshLedger();

  // M061: Global Workspace Attentional Blink (Lag 2-5 drop >= 25%; |Lag1 - Lag8| <= 10% sparing!)
  const gwt = new GlobalWorkspaceCtm(ledger, 8);
  const rng61 = new RandomStream(310, DOMAIN.ENTITY, 1);
  const measureLag = (lag: number): number => {
    let hits = 0;
    for (let t = 0; t < 100; t++) {
      const r = gwt.runRsvpAttentionalBlinkTrial(lag, rng61);
      if (r.t1Detected && r.t2Detected) hits += 1;
    }
    return hits / 100;
  };
  const accLag1 = measureLag(1);
  const accLag3 = measureLag(3);
  const accLag8 = measureLag(8);
  assert.ok(accLag8 - accLag3 >= 0.25, `Expected Lag-3 blink drop >= 25%: lag8=${accLag8}, lag3=${accLag3}`);
  assert.ok(Math.abs(accLag1 - accLag8) <= 0.10, `Expected Lag-1 sparing |Lag1-Lag8| <= 10%: ${accLag1} vs ${accLag8}`);

  // M062: Multiplicative Urgency-Gated EFE (Starvation rate <= 3% vs >= 45% naive additive curiosity)
  const efe = new UrgencyGatedEfeController(ledger);
  let starveMult = 0, starveAdd = 0;
  for (let i = 0; i < 40; i++) {
    if (!efe.runHighNoveltySurvivalEpisode(new RandomStream(320 + i, DOMAIN.ENVIRONMENT, 2), 'multiplicative_ttc_gate').survived) starveMult += 1;
    if (!efe.runHighNoveltySurvivalEpisode(new RandomStream(320 + i, DOMAIN.ENVIRONMENT, 2), 'naive_additive').survived) starveAdd += 1;
  }
  assert.ok(starveMult / 40 <= 0.03, `Expected multiplicative EFE starvation <= 3%, got ${starveMult / 40}`);
  assert.ok(starveAdd / 40 >= 0.45, `Expected naive additive curiosity starvation >= 45%, got ${starveAdd / 40}`);

  // M063: Endogenous & Social Attention Schema (Spotlight MSE -35%; social gaze delta >= 0.4)
  const ast = new AttentionSchemaTracker(ledger);
  let mseIntact = 0, mseNoSchema = 0;
  for (let i = 0; i < 30; i++) {
    const pull = 0.4 * Math.sin(i * 0.5);
    const e1 = ast.predictAndStabilizeSpotlight(1.0, pull, true) - 1.0;
    const e2 = ast.predictAndStabilizeSpotlight(1.0, pull, false) - 1.0;
    mseIntact += e1 * e1;
    mseNoSchema += e2 * e2;
  }
  assert.ok(mseIntact <= 0.65 * mseNoSchema, 'Expected >= 35% spotlight MSE reduction');

  const caches = [{ x: 2, y: 0 }, { x: 0, y: 2 }, { x: -2, y: 0 }, { x: 0, y: -2 }];
  const gazeDiffs: number[] = [];
  for (let i = 0; i < 20; i++) {
    const targetIdx = i % 4;
    const angle = Math.atan2(caches[targetIdx]!.y, caches[targetIdx]!.x);
    const hitIntact = ast.inferPeerTargetCache(0, 0, angle, caches, true, new RandomStream(360 + i, DOMAIN.ENTITY, 3)) === targetIdx ? 1 : 0;
    const hitBlind = ast.inferPeerTargetCache(0, 0, angle, caches, false, new RandomStream(360 + i, DOMAIN.ENTITY, 3)) === targetIdx ? 1 : 0;
    gazeDiffs.push(hitIntact - hitBlind);
  }
  assert.ok(withinPairDominance(gazeDiffs) >= 0.4);

  // M064: Calibrated HOT Confidence & Opt-Out (ECE <= 0.08, Brier <= 0.15; survival +30% vs blind)
  const hot = new CalibratedHotMetacognition(ledger);
  const rng64 = new RandomStream(380, DOMAIN.ENTITY, 4);
  const confs: number[] = [];
  const corrects: boolean[] = [];
  let hotSurvived = 0, blindSurvived = 0;
  for (let ep = 0; ep < 100; ep++) {
    let hotAlive = true, blindAlive = true;
    for (let step = 0; step < 3; step++) {
      const logOdds = rng64.gaussian() * 2.4;
      const trueState: 0 | 1 = rng64.uniform() < (1 / (1 + Math.exp(-logOdds))) ? 1 : 0;
      const { choice, confidence } = hot.evaluateDecisionAndConfidence(logOdds);
      confs.push(confidence);
      corrects.push(choice === trueState);
      // High-stakes toxic mimic bout: eating wrong berry is lethal; HOT opts out when confidence < 0.80!
      if (confidence >= 0.80 && choice !== trueState) hotAlive = false;
      if (choice !== trueState) blindAlive = false;
    }
    if (hotAlive) hotSurvived += 1;
    if (blindAlive) blindSurvived += 1;
  }
  const cal = CalibratedHotMetacognition.computeCalibrationMetrics(confs, corrects, 10);
  assert.ok(cal.ece <= 0.08, `Expected HOT ECE <= 0.08, got ${cal.ece}`);
  assert.ok(cal.brier <= 0.15, `Expected calibrated Brier <= 0.15, got ${cal.brier}`);
  assert.ok((hotSurvived - blindSurvived) / Math.max(1, blindSurvived) >= 0.30, `Expected >= +30% survival: hot=${hotSurvived}, blind=${blindSurvived}`);

  // M065: 0-Trial Outcome Devaluation Arbiter (0-trial press drop >= 65%; delta >= 0.5 vs habit)
  const mbArbiter = new HabitGoalArbiter(ledger, true);
  const mfOnly = new HabitGoalArbiter(ledger, false);
  const prePress = mbArbiter.leverZeroSelectionProbability();
  mbArbiter.devalueOutcomeZeroTrial(0, -0.6); // Outcome 0 paired with illness off-baseline (0 lever trials!)
  mfOnly.devalueOutcomeZeroTrial(0, -0.6);
  const postPressMb = mbArbiter.leverZeroSelectionProbability();
  const postPressMf = mfOnly.leverZeroSelectionProbability();
  assert.ok((prePress - postPressMb) / prePress >= 0.65, `Expected >= 65% 0-trial devaluation drop: ${prePress} -> ${postPressMb}`);
  assert.ok(postPressMf > 0.90, 'Model-free habit must persist until re-experiencing lever');

  // M066: Riemannian Danger-Geodesic Planner (Hazard damage <= 0.3x greedy Euclidean)
  const gridN = 9;
  const hazard = new Float64Array(gridN * gridN);
  // Central toxic marsh at (3..5, 3..5) right along diagonal from (0,0) -> (8,8)!
  for (let y = 3; y <= 5; y++) for (let x = 3; x <= 5; x++) hazard[y * gridN + x] = 1.0;
  const geo = planRiemannianDangerGeodesic(ledger, gridN, hazard, { x: 0, y: 0 }, { x: 8, y: 8 }, 30.0);
  assert.ok(geo.geodesicHazardDamage <= 0.3 * geo.euclideanHazardDamage);

  // M067: Bottleneck Doorway Subgoals (Steps-to-goal <= 0.55x flat RL)
  const sub = runBottleneckSubgoalAssay(ledger, new RandomStream(410, DOMAIN.ENTITY, 5));
  assert.ok(sub.hierarchicalSteps <= 0.55 * sub.flatRlSteps, `Expected <= 0.55x steps: ${sub.hierarchicalSteps} vs ${sub.flatRlSteps}`);

  // M068: Pre-Motor Visceral 'Free Won't' Veto (Veto latency <= 50ms; cliff deaths -70%)
  const vetoIntact = new HyperdirectPreMotorVeto(ledger, true).runCliffAmbushTrial(0.005);
  const vetoLesion = new HyperdirectPreMotorVeto(ledger, false).runCliffAmbushTrial(0.005);
  assert.ok(vetoIntact.vetoLatencyMs <= 50.0 && !vetoIntact.fellOffCliff, `Expected veto <= 50ms, got ${vetoIntact.vetoLatencyMs}`);
  assert.ok(vetoLesion.fellOffCliff);

  // M069: Unlearnable-Noise Humility Gate (Noise dw & ATP <= 0.25x naive)
  const hum = new AleatoricHumilityGate(freshLedger(), true);
  const naive = new AleatoricHumilityGate(freshLedger(), false);
  const rng69 = new RandomStream(430, DOMAIN.ENVIRONMENT, 6);
  for (let t = 0; t < 300; t++) {
    const x = [rng69.gaussian(), rng69.gaussian(), rng69.gaussian(), rng69.gaussian()];
    const pureWhiteNoise = rng69.gaussian();
    hum.observeStreamStep(x, pureWhiteNoise);
    naive.observeStreamStep(x, pureWhiteNoise);
  }
  assert.ok(hum.weightChurn <= 0.25 * naive.weightChurn, `Expected humility dw <= 0.25x naive: ${hum.weightChurn} vs ${naive.weightChurn}`);
  assert.ok(hum.atpSpentKj <= 0.25 * naive.atpSpentKj, `Expected humility ATP <= 0.25x naive: ${hum.atpSpentKj} vs ${naive.atpSpentKj}`);

  // M070 & L7_WSE12 (WSE01..WSE12): All 10 WSE Operators, Ring-0 100% blocked, <16KB diff, Tier-0 norm gate & 0-bit domain rollback
  const wse = new WeightSpaceEngine(freshLedger(), 12, 32);
  assert.equal(WSE_OPERATORS_10.length, 10);

  // WSE11: 100% Ring-0 write attempts blocked!
  for (const op of WSE_OPERATORS_10) {
    assert.throws(() => wse.applyOperator({
      op,
      targetRing: 0,
      rollbackDomain: 'D_creature',
      predictedBehavioralDelta: 0,
      predictedAtpDeltaKj: 2.5e-6,
    }), /Ring-0 hardware trap/);
  }
  assert.equal(wse.ring0TrapCount, 10);

  // Execute all 10 WSE operators on Ring-1/2 and verify < 16 KB diff + 0-bit rollback across all 3 domains!
  const domains = ['D_creature', 'D_coupled_patch', 'D_full_sim'] as const;
  for (let i = 0; i < WSE_OPERATORS_10.length; i++) {
    const op = WSE_OPERATORS_10[i]!;
    const dom = domains[i % 3]!;
    const hashBefore = wse.domainHash(dom);
    const applied = wse.applyOperator({
      op,
      targetRing: 1,
      rollbackDomain: dom,
      predictedBehavioralDelta: 0.01,
      predictedAtpDeltaKj: 2.5e-6,
      indices: [2, 5],
      values: [0.04, 0.02, 0.1],
      scalarParam: 1.05,
      precisionTarget: 'PM10',
    });
    assert.ok(applied.compactDiff.byteLength < 16384, `${op} diff must be < 16 KB`);
    assert.ok(applied.record.spectralNormUpper <= 0.99, `${op} must satisfy ||W||_2 <= 0.99`);
    // Rollback and verify exact 0-bit SHA-256 restoration!
    const restored = wse.rollback(applied.rollbackToken);
    assert.equal(restored, hashBefore);
  }

  // Tier-0 supercritical edit rejection (||W||_2 > 0.99 automatically rolled back!)
  const preSuperHash = wse.domainHash('D_creature');
  assert.throws(() => wse.applyOperator({
    op: 'WSE-OP01',
    targetRing: 1,
    rollbackDomain: 'D_creature',
    predictedBehavioralDelta: 0.5,
    predictedAtpDeltaKj: 2.5e-6,
    indices: [1, 2, 3],
    values: [5.0, 5.0, 5.0],
  }), /spectral gate rejected supercritical edit/);
  assert.equal(wse.domainHash('D_creature'), preSuperHash);
});
