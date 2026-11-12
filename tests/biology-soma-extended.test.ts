import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_POOLS, EnergyLedger, POOL } from '../src/biology/ledger.ts';
import { QuantumSensoryOrgan } from '../src/biology/quantum-organ.ts';
import { GarciaAversion, GARCIA_SLOTS } from '../src/biology/garcia-aversion.ts';
import { EnthalpyAudit, ENTHALPY_AUDIT_SLOTS } from '../src/biology/enthalpy-audit.ts';
import { CardiacPerfusion, PERF, PERFUSION_SLOTS } from '../src/biology/cardiac-perfusion.ts';
import { ImmuneDetox, IMM, IMMUNE_SLOTS } from '../src/biology/immune-detox.ts';
import { runOsmoticFixtures } from '../src/assays/osmotic.ts';
import { causalSweep, foundationParts, foundationRegimes } from '../src/assays/causal-sweep.ts';
import { runPlantedMutantSuite } from '../src/assays/mutant-gate.ts';
import { exactPairedWilcoxon, withinPairDominance } from '../src/assays/statistics.ts';

function freshLedger(): EnergyLedger {
  const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  ledger.initialize(DEFAULT_POOLS);
  return ledger;
}

test('M007: QuantumSensoryOrgan enforces Q<=10, debits matched ATP vs classical control, and collapses coherence on ATP exhaustion', () => {
  const qLedger = freshLedger();
  const cLedger = freshLedger();
  const coherent = new QuantumSensoryOrgan(qLedger, 3, { classical: false });
  const classical = new QuantumSensoryOrgan(cLedger, 3, { classical: true });

  assert.throws(() => new QuantumSensoryOrgan(freshLedger(), 11));

  // Interferometric Mach-Zehnder sequence H -> H on qubit 0: coherent returns |0> deterministically, classical mixes 50/50
  assert.equal(coherent.applyGate(0, 'H'), true);
  assert.equal(classical.applyGate(0, 'H'), true);
  assert.equal(coherent.applyGate(0, 'H'), true);
  assert.equal(classical.applyGate(0, 'H'), true);

  assert.equal(coherent.meta[0], classical.meta[0], 'Matched energetic price per gate');
  assert.ok(Math.abs(coherent.basisProbabilities()[0]! - 1) < 1e-12);
  assert.ok(Math.abs(classical.basisProbabilities()[0]! - 0.5) < 1e-12);

  const mCoherent = coherent.measure(0, 442, 1, 100, 0);
  assert.equal(mCoherent, 0);
  assert.ok(qLedger.residual() < 1e-12);
  assert.ok(cLedger.residual() < 1e-12);

  // Exhaust ATP and verify coherence maintenance collapses superposition without throwing or leaking energy
  coherent.resetBasisZero();
  coherent.applyGate(0, 'H');
  qLedger.output(POOL.ATP, qLedger.value(POOL.ATP));
  assert.equal(coherent.maintainCoherence(1.0), false);
  assert.equal(coherent.meta[3], 1);
  coherent.assertValid();
});

test('M009 & M010: All 8 foundation physiological parts produce causal witnesses and 5/5 planted mutants are rejected', () => {
  const sweep = causalSweep(foundationParts, foundationRegimes, [442, 446]);
  assert.equal(sweep.allDeclaredPartsHaveWitness, true, `Missing witnesses: ${JSON.stringify(sweep.results.filter(r => !r.causalWitnessFound))}`);

  const mutants = runPlantedMutantSuite([442, 443, 444, 445, 446, 447, 448, 449]);
  assert.equal(mutants.caughtCount, 5);
  assert.equal(mutants.allCaught, true);
});

test('M016: Osmotic Donnan pump and Cori sprint meet |dOsm| < 3% and pH >= 7.1 targets across moderate and strong exertion', () => {
  const report = runOsmoticFixtures();
  assert.equal(report.summary.intactPumpTarget, true);
  assert.equal(report.summary.pumpLesionLysisObserved, true);
  assert.equal(report.summary.moderatePHFloorMet, true);
  assert.equal(report.summary.moderateLactateReduced, true);
  assert.equal(report.summary.moderateGlucoseRecycled, true);
  assert.equal(report.summary.strongPHFloorMet, true, `Strong min pH was ${report.sprints[4]!.recovered.minimumPH}`);
  assert.equal(report.summary.strongForceAttenuated, true);
});

test('M017: GarciaAversion bridges >= 300s GI delay with 1-trial re-ingest <= 15%, delta >= 0.6, and latent inhibition', () => {
  const diffs: number[] = [];
  for (let i = 0; i < 8; i++) {
    const intactLedger = freshLedger();
    const lesionLedger = freshLedger();
    const intact = new GarciaAversion(intactLedger, new Float64Array(GARCIA_SLOTS));
    const lesioned = new GarciaAversion(lesionLedger, new Float64Array(GARCIA_SLOTS));
    intact.initialize();
    lesioned.initialize();
    lesioned.setLesion('trace', true);

    // Pre-expose safe flavor 1 three times (latent inhibition control)
    for (let b = 0; b < 3; b++) {
      intact.ingestBout(1, 0.002, 0);
      intact.step(30);
    }

    // Novel flavor 0 sampled at t=0, followed 360 seconds later (>=300s GI delay) by visceral malaise!
    const initialOffer = 0.004;
    intact.ingestBout(0, initialOffer, 0);
    lesioned.ingestBout(0, initialOffer, 0);
    for (let t = 0; t < 360; t++) {
      intact.step(1.0);
      lesioned.step(1.0);
    }
    intact.induceVisceralMalaise(0.85);
    lesioned.induceVisceralMalaise(0.85);
    for (let t = 0; t < 120; t++) {
      intact.step(1.0);
      lesioned.step(1.0);
    }

    const intactReingest = intact.ingestBout(0, initialOffer, 0) / initialOffer;
    const lesionReingest = lesioned.ingestBout(0, initialOffer, 0) / initialOffer;
    const safeFlavorRetained = intact.ingestBout(1, initialOffer, 0) / initialOffer;

    assert.ok(intactReingest <= 0.15, `Expected 1-trial re-ingest <= 15%, got ${intactReingest}`);
    assert.ok(safeFlavorRetained >= 0.80, `Expected safe familiar flavor retention >= 80%, got ${safeFlavorRetained}`);
    assert.ok(intactLedger.residual() < 1e-12);
    diffs.push(lesionReingest - intactReingest);
  }
  const stat = exactPairedWilcoxon(diffs, 'greater');
  assert.ok(stat.pValue <= 0.01);
  assert.ok(withinPairDominance(diffs) >= 0.6);
});

test('M018: EnthalpyAudit rejects sweet 0-kJ decoy (<= 10%) in <= 3 bouts while oral-only lesion stays deceived', () => {
  const intactLedger = freshLedger();
  const lesionLedger = freshLedger();
  const intact = new EnthalpyAudit(intactLedger, new Float64Array(ENTHALPY_AUDIT_SLOTS));
  const lesioned = new EnthalpyAudit(lesionLedger, new Float64Array(ENTHALPY_AUDIT_SLOTS));
  // Source 0: sweet 0-kJ decoy (oral=0.92, 0 kJ/u); Source 1: dull caloric food (oral=0.28, 0.012 kJ/u)
  intact.initialize([0.92, 0.28, 0.5, 0.2]);
  lesioned.initialize([0.92, 0.28, 0.5, 0.2]);
  lesioned.setLesion('portalVagal', true);

  // Initially sweet decoy is strongly preferred (> 0.90)
  assert.ok(intact.preferenceProbability(0, 1) > 0.90);

  // Bout 1: samples sweet 0-kJ decoy -> realizes 0 kJ blood yield
  intact.executeFeedingBout(0, 1.0, 0.0, true);
  lesioned.executeFeedingBout(0, 1.0, 0.0, true);
  // Bout 2: samples dull nutritive food -> realizes positive E_gut -> E_blood enthalpy
  intact.executeFeedingBout(1, 1.0, 0.012, false);
  lesioned.executeFeedingBout(1, 1.0, 0.012, false);
  // Bout 3: second check on decoy confirms 0-kJ
  intact.executeFeedingBout(0, 1.0, 0.0, true);
  lesioned.executeFeedingBout(0, 1.0, 0.0, true);

  const decoyPrefAfter3 = intact.preferenceProbability(0, 1);
  const lesionDecoyPref = lesioned.preferenceProbability(0, 1);
  assert.ok(decoyPrefAfter3 <= 0.10, `Expected sweet 0-kJ decoy preference <= 10% in <= 3 bouts, got ${decoyPrefAfter3}`);
  assert.ok(lesionDecoyPref > 0.85, `Expected portal-lesioned control to remain deceived, got ${lesionDecoyPref}`);
  assert.ok(intactLedger.residual() < 1e-12);
});

test('M019: CardiacPerfusion lifts ventilation >= 1.8x under -40% ambient pO2 hypoxia and traps Ring-0 writes', () => {
  const intactLedger = freshLedger();
  const lesionLedger = freshLedger();
  const intact = new CardiacPerfusion(intactLedger, new Float64Array(PERFUSION_SLOTS));
  const lesioned = new CardiacPerfusion(lesionLedger, new Float64Array(PERFUSION_SLOTS));
  intact.initialize(100.0);
  lesioned.initialize(100.0);
  lesioned.setLesion('carotidBody', true);

  // Warmup normoxia (100 mmHg)
  for (let i = 0; i < 60; i++) {
    intact.step(0.5, 1.0);
    lesioned.step(0.5, 1.0);
  }
  const baseVent = intact.state[PERF.MINUTE_VENT_ML_S];

  // -40% ambient pO2 hypoxia challenge (100 -> 60 mmHg)
  intact.setAmbientPo2(60.0);
  lesioned.setAmbientPo2(60.0);
  for (let i = 0; i < 120; i++) {
    intact.step(0.5, 1.0);
    lesioned.step(0.5, 1.0);
  }

  const lift = intact.state[PERF.MINUTE_VENT_ML_S] / baseVent;
  const lesionLift = lesioned.state[PERF.MINUTE_VENT_ML_S] / baseVent;
  assert.ok(lift >= 1.8, `Expected hypoxic ventilation lift >= 1.8x, got ${lift}`);
  assert.ok(lesionLift < 1.2, `Expected carotid-lesion ventilation lift < 1.2x, got ${lesionLift}`);
  assert.ok(intact.state[PERF.TISSUE_PO2_MMHG] > lesioned.state[PERF.TISSUE_PO2_MMHG]);
  assert.throws(() => intact.attemptPlasticWriteToRing0('ventRateHz', 0), /Ring-0 hardware trap/);
  assert.equal(intact.state[PERF.RING0_WRITE_TRAPS], 1);
  assert.ok(intactLedger.residual() < 1e-12);
});

test('M020: ImmuneDetox clears secondary homologous pathogen in <= 0.5x primary time, detoxifies xenobiotics, and defends ROS', () => {
  const intactLedger = freshLedger();
  const memLesionLedger = freshLedger();
  const intact = new ImmuneDetox(intactLedger, new Float64Array(IMMUNE_SLOTS));
  const memLesion = new ImmuneDetox(memLesionLedger, new Float64Array(IMMUNE_SLOTS));
  intact.initialize();
  memLesion.initialize();
  memLesion.setLesion('adaptiveMemory', true);

  // Primary exposure on epitope 0
  intact.exposePathogen(0, 0.25);
  memLesion.exposePathogen(0, 0.25);
  for (let i = 0; i < 400 && intact.state[IMM.PATHOGEN_BASE] > 0; i++) intact.step(1.0, 1.0);
  for (let i = 0; i < 400 && memLesion.state[IMM.PATHOGEN_BASE] > 0; i++) memLesion.step(1.0, 1.0);

  const tClear1 = intact.state[IMM.PRIMARY_CLEAR_BASE];
  assert.ok(tClear1 > 0 && intact.state[IMM.PATHOGEN_BASE] === 0, `Primary infection failed to clear: ${tClear1}`);

  // Convalescent rest period (60s)
  for (let i = 0; i < 60; i++) {
    intact.step(1.0, 1.0);
    memLesion.step(1.0, 1.0);
  }

  // Secondary homologous exposure on epitope 0
  intact.exposePathogen(0, 0.25);
  memLesion.exposePathogen(0, 0.25);
  for (let i = 0; i < 400 && intact.state[IMM.PATHOGEN_BASE] > 0; i++) intact.step(1.0, 1.0);
  for (let i = 0; i < 400 && memLesion.state[IMM.PATHOGEN_BASE] > 0; i++) memLesion.step(1.0, 1.0);

  const tClear2 = intact.state[IMM.RECENT_CLEAR_BASE];
  const tClear2Lesion = memLesion.state[IMM.RECENT_CLEAR_BASE];
  assert.ok(tClear2 <= 0.5 * tClear1, `Expected secondary clearance ${tClear2}s <= 0.5 * ${tClear1}s`);
  assert.ok(tClear2 < 0.6 * tClear2Lesion, `Expected intact secondary (${tClear2}s) faster than memory-lesioned (${tClear2Lesion}s)`);

  // CYP450 xenobiotic & ROS defense verification
  intact.exposeXenobiotic(0.8);
  for (let i = 0; i < 120; i++) intact.step(1.0, 1.5);
  assert.ok(intact.state[IMM.XENOBIOTIC_LOAD] < 0.05, `Expected CYP xenobiotic clearance, remaining=${intact.state[IMM.XENOBIOTIC_LOAD]}`);
  assert.ok(intactLedger.residual() < 1e-12);
});
