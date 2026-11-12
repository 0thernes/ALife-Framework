import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_POOLS, EnergyLedger } from '../src/biology/ledger.ts';
import { DOMAIN, RandomStream } from '../src/core/philox.ts';
import {
  BioelectricMorphogenesisAndMolt,
  BlackistonMetamorphosisOrgan,
  CriticalPeriodSynaptogenesisPruner,
  CryptobioticVitrificationOrgan,
  DisposableSomaSenescenceEngine,
  EpigeneticStressThriftLineage,
  KleiberAllometricMetabolism,
  MeioticMhcZahaviMateSelector,
  runBaldwinAssimilationEvolution,
  transferCompensatedLactation,
  YolkConservedEmbryogenesis,
} from '../src/ontogeny/development-evolution.ts';

function freshLedger(): EnergyLedger {
  const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  ledger.initialize(DEFAULT_POOLS);
  return ledger;
}

function spearmanRho(xs: readonly number[], ys: readonly number[]): number {
  const n = xs.length;
  const rank = (arr: readonly number[]): number[] => {
    const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => arr[a]! - arr[b]!);
    const out = new Array<number>(n);
    for (let r = 0; r < n; r++) out[idx[r]!] = r + 1;
    return out;
  };
  const rx = rank(xs), ry = rank(ys);
  let mx = 0, my = 0;
  for (let i = 0; i < n; i++) { mx += rx[i]! / n; my += ry[i]! / n; }
  let cov = 0, vx = 0, vy = 0;
  for (let i = 0; i < n; i++) {
    const dx = rx[i]! - mx, dy = ry[i]! - my;
    cov += dx * dy; vx += dx * dx; vy += dy * dy;
  }
  return cov / Math.sqrt(Math.max(1e-12, vx * vy));
}

test('M081–M085 + SOFT31–37: Yolk cleavage & Steinberg ARI>=0.80, critical-period prune, Kleiber M^0.75, Blackiston pupa & V_mem polarity', () => {
  // M081 + SOFT31..34: Yolk-Conserved Cleavage, Steinberg Cadherin Sorting (ARI >= 0.80), Apoptosis & YAP/TAZ
  const embryoIntact = new YolkConservedEmbryogenesis(freshLedger());
  const embryoMutant = new YolkConservedEmbryogenesis(freshLedger());
  const resIntact = embryoIntact.runCleavageSortingAndSculpting(true, new RandomStream(801, DOMAIN.ENTITY, 1));
  const resMutant = embryoMutant.runCleavageSortingAndSculpting(false, new RandomStream(801, DOMAIN.ENTITY, 1));
  assert.ok(resIntact.relativeEnergyResidual < 1e-12, `Expected |dE| < 1e-12, got ${resIntact.relativeEnergyResidual}`);
  assert.ok(resIntact.sortedAri >= 0.80, `Expected Steinberg cadherin sorting ARI >= 0.80, got ${resIntact.sortedAri}`);
  assert.ok(resMutant.sortedAri < 0.25, `Expected cadherin knockout mutant to fail sorting, got ${resMutant.sortedAri}`);
  assert.equal(resIntact.lumenApoptoticCells, 6);
  assert.ok(resIntact.yapAlignment >= 0.90, `Expected YAP/TAZ tensile fiber alignment >= 0.90, got ${resIntact.yapAlignment}`);

  // M082: Critical-Period Overgrowth & Prune (Selectivity d' >= 1.5; >= 30% wires pruned; adult closure)
  const cpRich = new CriticalPeriodSynaptogenesisPruner(freshLedger(), 80);
  const cpDeprived = new CriticalPeriodSynaptogenesisPruner(freshLedger(), 80);
  const richOut = cpRich.rearJuvenileAndPrune(true, 0.9, new RandomStream(820, DOMAIN.ENTITY, 2));
  const depOut = cpDeprived.rearJuvenileAndPrune(false, 0.9, new RandomStream(820, DOMAIN.ENTITY, 2));
  assert.ok(richOut.selectivityDPrime >= 1.5, `Expected juvenile critical-period selectivity d' >= 1.5, got ${richOut.selectivityDPrime}`);
  assert.ok(richOut.prunedFraction >= 0.30, `Expected >= 30% wire pruning, got ${richOut.prunedFraction}`);
  assert.ok(richOut.selectivityDPrime > depOut.selectivityDPrime + 1.0);
  assert.equal(cpRich.criticalPeriodOpen, false, 'PNN condensation must close critical period in adulthood');

  // M083: Kleiber M^0.75 Allometry across >= 8x mass span (Slope in [0.70, 0.80], R^2 >= 0.95 vs M^1.0 mutant)
  const kleiber = new KleiberAllometricMetabolism(freshLedger(), true).evaluateOntogeneticAllometry();
  const isometric = new KleiberAllometricMetabolism(freshLedger(), false).evaluateOntogeneticAllometry();
  assert.ok(kleiber.massSpanRatio >= 8.0);
  assert.ok(kleiber.slope >= 0.70 && kleiber.slope <= 0.80, `Expected Kleiber slope in [0.70, 0.80], got ${kleiber.slope}`);
  assert.ok(kleiber.rSquared >= 0.95, `Expected Kleiber R^2 >= 0.95, got ${kleiber.rSquared}`);
  assert.ok(Math.abs(isometric.slope - 1.0) < 0.02);

  // M084 & SOFT35: Blackiston Metamorphosis Retention (>= 80% motor remap; adult odor avoid >= 0.70 vs <= 0.20 ctrl)
  const trainedMoth = new BlackistonMetamorphosisOrgan(freshLedger());
  const naiveMoth = new BlackistonMetamorphosisOrgan(freshLedger());
  const scrambledMoth = new BlackistonMetamorphosisOrgan(freshLedger());
  for (let t = 0; t < 4; t++) {
    trainedMoth.conditionLarvalOdorAversion(1, true);
    scrambledMoth.conditionLarvalOdorAversion(1, true);
  }
  const pupaIntact = trainedMoth.pupateAndRemapSoma(false, new RandomStream(840, DOMAIN.ENTITY, 3));
  naiveMoth.pupateAndRemapSoma(false, new RandomStream(841, DOMAIN.ENTITY, 3));
  scrambledMoth.pupateAndRemapSoma(true, new RandomStream(842, DOMAIN.ENTITY, 3));
  assert.ok(pupaIntact.replacedMotorEdgeFraction >= 0.80, `Expected >= 80% somatic motor edge replacement, got ${pupaIntact.replacedMotorEdgeFraction}`);
  assert.ok(trainedMoth.adultOdorAvoidanceProbability(1) >= 0.70, 'Adult must retain >= 70% larval conditioned aversion');
  assert.ok(naiveMoth.adultOdorAvoidanceProbability(1) <= 0.20, 'Naive adult control must have <= 20% avoidance');
  assert.ok(scrambledMoth.adultOdorAvoidanceProbability(1) <= 0.20, 'Scrambled-CA3 pupa must have <= 20% avoidance');

  // M085 + SOFT36, SOFT37: Bioelectric V_mem Polarity (>= 90% vs <= 30% clamped) & Ecdysis Molt Survival
  const bio = new BioelectricMorphogenesisAndMolt(freshLedger());
  const rng85 = new RandomStream(850, DOMAIN.ENTITY, 4);
  let intactTailCount = 0, clampedTailCount = 0, shelteredMoltSurv = 0, exposedMoltSurv = 0;
  for (let k = 0; k < 40; k++) {
    if (bio.regenerateAmputatedPosterior(true, rng85).correctTailPolarity) intactTailCount += 1;
    if (bio.regenerateAmputatedPosterior(false, rng85).correctTailPolarity) clampedTailCount += 1;
    if (new BioelectricMorphogenesisAndMolt(freshLedger()).executeEcdysisMoltCycle(true, 0.9, rng85).survivedMolt) shelteredMoltSurv += 1;
    if (new BioelectricMorphogenesisAndMolt(freshLedger()).executeEcdysisMoltCycle(false, 0.9, rng85).survivedMolt) exposedMoltSurv += 1;
  }
  assert.ok(intactTailCount / 40 >= 0.90, `Expected >= 90% bioelectric tail polarity, got ${intactTailCount / 40}`);
  assert.ok(clampedTailCount / 40 <= 0.30, `Expected <= 30% clamped V_mem polarity, got ${clampedTailCount / 40}`);
  assert.ok(shelteredMoltSurv > exposedMoltSurv + 20, 'Sheltered post-molt window must dramatically outperform exposed ecdysis');
});

test('M086–M090 + SOFT28, SOFT29: Cryptobiosis, disposable-soma rho<=-0.55, F1->F3 thrift washout, Zahavi/MHC mate choice & Baldwin assimilation', () => {
  // M086 & SOFT29: Cryptobiotic Trehalose Vitrification (< 2% basal burn; >= 90% revival + memory vs 0% lesion)
  let intactRevived = 0, lesionRevived = 0;
  for (let s = 0; s < 30; s++) {
    const vit = new CryptobioticVitrificationOrgan(freshLedger(), true);
    const les = new CryptobioticVitrificationOrgan(freshLedger(), false);
    const rVit = vit.endureDesiccationFreeze10000s(10000, new RandomStream(860 + s, DOMAIN.ENTITY, 5));
    const rLes = les.endureDesiccationFreeze10000s(10000, new RandomStream(860 + s, DOMAIN.ENTITY, 5));
    assert.ok(rVit.burnRatioToBasal < 0.02, `Expected < 2% basal burn during cryptobiosis, got ${rVit.burnRatioToBasal}`);
    if (rVit.revived && rVit.memoryCosineRetention > 0.99) intactRevived += 1;
    if (rLes.revived) lesionRevived += 1;
  }
  assert.ok(intactRevived / 30 >= 0.90, `Expected >= 90% cryptobiotic revival, got ${intactRevived / 30}`);
  assert.equal(lesionRevived, 0, 'Vitrification-lesioned clone must have 0% survival across 10,000-s freeze');

  // M087 + SOFT28: Disposable-Soma Senescence Trade-Off (Spearman rho(fecundity, lifespan) <= -0.55)
  const sen = new DisposableSomaSenescenceEngine(freshLedger());
  const rng87 = new RandomStream(870, DOMAIN.ENTITY, 6);
  const fecs: number[] = [];
  const spans: number[] = [];
  for (let g = 0; g < 24; g++) {
    const repairFrac = 0.10 + (0.75 * g) / 23;
    const out = sen.simulateLifeHistory(repairFrac, rng87);
    fecs.push(out.earlyFecundity);
    spans.push(out.lifespanEpochs);
  }
  const rho87 = spearmanRho(fecs, spans);
  assert.ok(rho87 <= -0.55, `Expected disposable-soma Spearman rho <= -0.55, got ${rho87}`);

  // M088: Stress Evolvability & F1->F3 Reversible Maternal Thrift Mark (F1 span +25%; F3 washout < 5%)
  const f0 = new EpigeneticStressThriftLineage(freshLedger(), true);
  const baselineSpan = f0.measureFamineSurvivalTicks(0.08);
  const f1 = f0.exposeParentToStressAndTransmit(1.0, 0.8); // Maternal severe famine + cortisol!
  const f2 = f1.exposeParentToStressAndTransmit(0.0, 0.0); // Plentiful F1 -> partial washout
  const f3 = f2.exposeParentToStressAndTransmit(0.0, 0.0); // Plentiful F2 -> F3 washout < 5%!
  const f1Span = f1.measureFamineSurvivalTicks(0.08);
  const f3Span = f3.measureFamineSurvivalTicks(0.08);
  assert.ok(f1.germlineMutationStd > f0.germlineMutationStd * 1.8, 'Cortisol stress must elevate germline evolvability');
  assert.ok((f1Span - baselineSpan) / baselineSpan >= 0.25, `Expected F1 famine span >= +25%: ${f1Span} vs ${baselineSpan}`);
  assert.ok((f3Span - baselineSpan) / baselineSpan < 0.05 && f3.thriftMethylationMark < 0.05, `Expected F3 washout < 5%: span=${f3Span}, mark=${f3.thriftMethylationMark}`);

  // M089: Recombination & Zahavi/MHC Mate Choice (Outbred replete preference >= 0.72)
  const chooser = new MeioticMhcZahaviMateSelector(freshLedger(), 0b1010_1100_0101_0011);
  const repleteOutbredLedger = freshLedger();
  const depletedOutbredLedger = freshLedger();
  depletedOutbredLedger.transfer(4, 9, 0.014); // Drain ATP of depleted suitor so it cannot afford costly signal!
  const repleteSiblingLedger = freshLedger();

  const sigRepleteOutbred = MeioticMhcZahaviMateSelector.emitHonestZahaviSignal(repleteOutbredLedger, 1.0);
  const sigDepletedOutbred = MeioticMhcZahaviMateSelector.emitHonestZahaviSignal(depletedOutbredLedger, 1.0);
  const sigRepleteSibling = MeioticMhcZahaviMateSelector.emitHonestZahaviSignal(repleteSiblingLedger, 1.0);
  assert.ok(sigRepleteOutbred > sigDepletedOutbred * 2.0, 'Zahavi handicap must prevent depleted suitor from faking ornament');

  const suitors = [
    { mhcMask: 0b0101_0011_1010_1100, zahaviSignal: sigRepleteOutbred },  // 0: Replete & maximally MHC-dissimilar outbred!
    { mhcMask: 0b0101_0011_1010_1100, zahaviSignal: sigDepletedOutbred }, // 1: Depleted outbred
    { mhcMask: 0b1010_1100_0101_0011, zahaviSignal: sigRepleteSibling },  // 2: Replete MHC-identical sibling
  ];
  const rng89 = new RandomStream(890, DOMAIN.ENTITY, 7);
  let outbredRepletePicks = 0;
  for (let t = 0; t < 100; t++) {
    if (chooser.chooseMate(suitors, rng89) === 0) outbredRepletePicks += 1;
  }
  assert.ok(outbredRepletePicks / 100 >= 0.72, `Expected outbred replete preference >= 0.72, got ${outbredRepletePicks / 100}`);

  const gamete = MeioticMhcZahaviMateSelector.meioticRecombine(
    new Float64Array([1, 1, 1, 1, 1, 1]),
    new Float64Array([-1, -1, -1, -1, -1, -1]),
    rng89,
  );
  assert.equal(gamete.length, 6);

  // M090: Compensated Maternal Nursing (|dE|/(E0+Ein) < 1e-12) + Trivers Weaning + 25-Gen Baldwin Effect (-40% trials)
  const mother = freshLedger();
  const pup = freshLedger();
  const nurse1 = transferCompensatedLactation(mother, pup, 0.02, 0.75, 0.20);
  assert.equal(nurse1.weaned, false);
  assert.ok(nurse1.milkDeliveredKj > 0.015);
  assert.ok(nurse1.combinedSystemResidual < 1e-12, `Expected combined parent+pup |dE| < 1e-12, got ${nurse1.combinedSystemResidual}`);
  const nurseWeaned = transferCompensatedLactation(mother, pup, 0.02, 0.75, 0.80);
  assert.equal(nurseWeaned.weaned, true);

  const baldwin = runBaldwinAssimilationEvolution(25, 24, new RandomStream(900, DOMAIN.ENTITY, 8));
  assert.equal(baldwin.lamarckianCopyUsed, false);
  assert.ok(
    baldwin.genFinalTrialsToLearn <= 0.60 * baldwin.gen0TrialsToLearn,
    `Expected >= 40% reduction in learning trials by Gen 25: ${baldwin.gen0TrialsToLearn} -> ${baldwin.genFinalTrialsToLearn}`,
  );
});
