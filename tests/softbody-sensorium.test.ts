import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { DEFAULT_POOLS, EnergyLedger, POOL } from '../src/biology/ledger.ts';
import { DOMAIN, RandomStream } from '../src/core/philox.ts';
import { sha256Hex } from '../src/core/sha256.ts';
import { exactPairedWilcoxon, withinPairDominance } from '../src/assays/statistics.ts';
import { SoftHydrostat, type SoftTerrain } from '../src/softbody/hydrostat.ts';
import { CHROMATOPHORE_CELLS, INTEG, SoftIntegument } from '../src/softbody/integument.ts';
import {
  BuoyancyBladder,
  evaluateSoftPadGrasp,
  GranularBurrow,
  MultiChamberCoelom,
  simulateAmoeboidCrawl,
  simulateReynoldsStroke,
} from '../src/softbody/continuum-mechanics.ts';
import {
  ActiveParallaxEye,
  CochleaLateralLine,
  ContinuumSkinSheet,
  OmnimodalBus,
  runPlumeChemotaxisTrial,
} from '../src/sensorium/omnibus.ts';
import {
  deterministicFloat64Sha256,
  FoldiakReafferenceFilter,
  InWorldFieldSense,
  meanOffDiagonalAbsCorrelation,
  NocturnalActiveSense,
  SensorLogRing,
  VisceralInsulaMap,
} from '../src/sensorium/interoception-replay.ts';

function freshLedger(): EnergyLedger {
  const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  ledger.initialize(DEFAULT_POOLS);
  return ledger;
}

test('Portable SHA-256 matches Node crypto SHA-256 across empty, short, and multi-block payloads', () => {
  for (const len of [0, 3, 55, 56, 64, 129, 1032]) {
    const buf = new Uint8Array(len);
    for (let i = 0; i < len; i++) buf[i] = (i * 131 + 17) & 0xff;
    const expected = createHash('sha256').update(buf).digest('hex');
    assert.equal(sha256Hex(buf), expected);
  }
});

test('M021 & M022 (SOFT01-02, SOFT06): Incompressible Hydrostatic Coelom (|dV|/V0 < 1.0%) & XPBD 10x wall impact 0-NaN E_diss >= 0', () => {
  const ledger = freshLedger();
  const body = new SoftHydrostat(ledger, { vertices: 24, restRadius: 0.5 });
  body.initialize(0, 0.5);
  const initialSpan = body.axialAndRadialSpan();

  // Radial inward squeeze drives axial elongation while conserving area/volume (< 1.0%)
  for (let s = 0; s < 40; s++) {
    body.step(0.005, { gravity: 0, radialSqueezeForce: 1.4 });
  }
  const squeezedSpan = body.axialAndRadialSpan();
  assert.ok(body.relativeVolumeError < 0.01, `Expected |dV|/V0 < 1.0%, got ${body.relativeVolumeError}`);
  assert.ok(squeezedSpan.radialSpan < initialSpan.radialSpan * 0.92, 'Expected radial compression');
  assert.ok(squeezedSpan.axialSpan > initialSpan.axialSpan * 1.05, 'Expected hydrostatic axial extension');

  // Punctured coelom control loses hydrostatic volume lock
  const punctLedger = freshLedger();
  const punctured = new SoftHydrostat(punctLedger);
  punctured.initialize(0, 0.5);
  punctured.setPuncture(0.6);
  for (let s = 0; s < 40; s++) punctured.step(0.005, { gravity: 0, radialSqueezeForce: 1.4 });
  assert.ok(punctured.relativeVolumeError > 0.10, 'Punctured control must lose hydrostatic volume conservation');

  // M022: 10x nominal impact velocity against rigid wall -> 0 NaN, reversible E_elastic, monotone E_diss_num >= -1e-15
  const impactLedger = freshLedger();
  const impactBody = new SoftHydrostat(impactLedger);
  impactBody.initialize(0, 0.5);
  impactBody.setTranslationalVelocity(8.5, 0); // >10x nominal 0.5 m/s gait speed
  let prevDiss = impactLedger.value(POOL.DISS);
  let sawElasticPeak = 0;
  for (let s = 0; s < 50; s++) {
    impactBody.step(0.002, { gravity: 0, wallX: 0.55 });
    const curDiss = impactLedger.value(POOL.DISS);
    assert.ok(curDiss - prevDiss >= -1e-15, 'Numerical dissipation must be monotone non-negative');
    prevDiss = curDiss;
    sawElasticPeak = Math.max(sawElasticPeak, impactLedger.value(POOL.ELASTIC));
  }
  assert.ok(sawElasticPeak > 0, 'Expected elastic strain energy storage during wall impact');
  assert.ok(impactLedger.residual() < 1e-12);
});

test('M023, M024 & M025 (SOFT03-05, SOFT07, SOFT09-13, SOFT19): Biotensegrity crevice squeeze, 0-brain bumpy terrain, dual-medium gaits & continuum mechanics', () => {
  // M023: Catch-state stiffness dynamic range >= 12x & narrow 0.55x diameter crevice traversal
  const softLedger = freshLedger();
  const rigidLedger = freshLedger();
  const soft = new SoftHydrostat(softLedger);
  const rigid = new SoftHydrostat(rigidLedger);
  soft.initialize(-0.8, 0.5);
  rigid.initialize(-0.8, 0.5);
  rigid.setRigidStrutClone(true);

  const lowStiff = soft.effectiveStrutStiffness();
  soft.setCatchState(1.0);
  const highStiff = soft.effectiveStrutStiffness();
  assert.ok(highStiff / lowStiff >= 12.0, `Expected >= 12x catch-state stiffness range, got ${highStiff / lowStiff}`);
  soft.setCatchState(0.0); // release catch to squeeze through 0.55x diameter (0.55 m) crevice!

  const creviceTerrain: SoftTerrain = {
    heightAt: () => 0,
    slopeAt: () => 0,
    creviceCeilingAt: (x) => {
      if (x >= -0.5 && x < -0.2) return 1.0 - 1.5 * (x + 0.5);
      if (x >= -0.2 && x <= 0.6) return 0.55;
      return null;
    },
    mediumAt: () => 'land',
  };
  for (let s = 0; s < 320; s++) {
    soft.step(0.01, { terrain: creviceTerrain, gaitDrive: 0.9 });
    rigid.step(0.01, { terrain: creviceTerrain, gaitDrive: 0.9 });
  }
  assert.ok(soft.centerOfMass().x > 0.65, `Compliant hydrostat should pass crevice, x=${soft.centerOfMass().x}`);
  assert.ok(rigid.centerOfMass().x < -0.1, `Rigid clone must be blocked at crevice entrance, x=${rigid.centerOfMass().x}`);

  // M024: 0-Brain Passive Morphological Terrain Stability (>= 1.8x distance & peak F <= 0.5x rigid)
  const bumpSoftL = freshLedger();
  const bumpRigidL = freshLedger();
  const bumpSoft = new SoftHydrostat(bumpSoftL);
  const bumpRigid = new SoftHydrostat(bumpRigidL);
  bumpSoft.initialize(0, 0.55);
  bumpRigid.initialize(0, 0.55);
  bumpRigid.setRigidStrutClone(true);

  const bumpyTerrain: SoftTerrain = {
    heightAt: (x) => 0.08 * Math.sin(8 * x),
    slopeAt: (x) => 0.64 * Math.cos(8 * x),
    creviceCeilingAt: () => null,
    mediumAt: () => 'land',
  };
  for (let s = 0; s < 250; s++) {
    bumpSoft.step(0.01, { terrain: bumpyTerrain, gaitDrive: 0.85 });
    bumpRigid.step(0.01, { terrain: bumpyTerrain, gaitDrive: 0.85 });
  }
  assert.ok(
    bumpSoft.centerOfMass().x >= 1.8 * Math.max(0.01, bumpRigid.centerOfMass().x),
    `Expected >= 1.8x bumpy progression: soft=${bumpSoft.centerOfMass().x} vs rigid=${bumpRigid.centerOfMass().x}`,
  );
  assert.ok(
    bumpSoft.state[5]! <= 0.5 * bumpRigid.state[5]!,
    `Expected peak contact force <= 0.5x rigid: soft=${bumpSoft.state[5]} vs rigid=${bumpRigid.state[5]}`,
  );

  // M025: Dual-Medium Peristaltic Land & Undulatory Aquatic Swim Gaits (>= 0.4 BL/s in both media)
  for (const medium of ['land', 'water'] as const) {
    const l = freshLedger();
    const b = new SoftHydrostat(l);
    b.initialize(0, 0.5);
    const medTerrain: SoftTerrain = { heightAt: () => 0, slopeAt: () => 0, mediumAt: () => medium };
    for (let s = 0; s < 300; s++) b.step(0.01, { terrain: medTerrain, gaitDrive: 0.9 });
    const speedBls = (b.centerOfMass().x / 3.0) / b.bodyLength;
    assert.ok(speedBls >= 0.4, `Expected >= 0.4 BL/s in ${medium}, got ${speedBls}`);
  }

  // SOFT07, SOFT09, SOFT10, SOFT12, SOFT13, SOFT19 checks
  const chamberL = freshLedger();
  const chambers = new MultiChamberCoelom(chamberL);
  chambers.routePressureToLobe(2, 1.0, 0.5);
  assert.ok(chambers.lobeExtension[2]! > 0.25 && chambers.volumes[0]! + chambers.volumes[1]! + chambers.volumes[2]! - 3.0 < 1e-12);

  const profile = [0.0, 0.04, 0.09, 0.02, 0.12, 0.05, 0.01, 0.08];
  const softGrasp = evaluateSoftPadGrasp(chamberL, 0.08, 2.0, profile);
  const rigidGrasp = evaluateSoftPadGrasp(chamberL, 1e-5, 2.0, profile);
  assert.ok(softGrasp.contactAreaFraction >= 2.0 * rigidGrasp.contactAreaFraction);
  assert.ok(softGrasp.maxPulloutForceN >= 2.0 * rigidGrasp.maxPulloutForceN);

  const bladderL = freshLedger();
  const swimOnlyL = freshLedger();
  const bladder = new BuoyancyBladder(bladderL);
  const swimOnly = new BuoyancyBladder(swimOnlyL);
  for (let i = 0; i < 200; i++) {
    bladder.step(0.1, 5.0, 'ballast');
    swimOnly.step(0.1, 5.0, 'fin-swim-only');
  }
  assert.ok(bladder.atpSpentKj <= 0.25 * swimOnly.atpSpentKj, `Expected ballast ATP <= 25% of fin swimming`);

  const lowReWave = simulateReynoldsStroke(chamberL, 'low_Re_stokes', 'nonreciprocal_wave', 2.0);
  const lowReFlap = simulateReynoldsStroke(chamberL, 'low_Re_stokes', 'reciprocal_flap', 2.0);
  assert.ok(lowReWave.netDisplacementBl > 0.8 && Math.abs(lowReFlap.netDisplacementBl) < 0.05);

  const crawl = simulateAmoeboidCrawl(chamberL, true, 3.0);
  assert.ok(crawl.engulfedTarget);

  const burrow = new GranularBurrow(chamberL);
  for (let i = 0; i < 15; i++) burrow.excavate(0, 1.0, 0.2);
  assert.ok(Math.abs(burrow.refugeTemperatureC(0, 42.0, 20.0) - 20.0) < 11.0);
  assert.ok(chamberL.residual() < 1e-12);
});

test('M026–M030 (SOFT14-15, SOFT17-18, SOFT26): Wet adhesion/slime, puncture coagulation <=15s, autotomy escape, Q10 crossover & Turing crypsis', () => {
  const ledger = freshLedger();
  const skin = new SoftIntegument(ledger);
  skin.initialize({ insulation: 0.8, albedo: 0.3, ambientTempC: 10.0 });

  // M026: Wet adhesion >= 3.0x slip shear & slime drag <= 0.80x
  skin.setWetAdhesion(true, true);
  skin.step(0.5);
  assert.ok(skin.state[INTEG.CRITICAL_SLIP_SHEAR]! >= 3.0, `Expected >= 3.0x slip shear, got ${skin.state[INTEG.CRITICAL_SLIP_SHEAR]}`);
  assert.ok(skin.state[INTEG.FOLLOWER_DRAG_FACTOR]! <= 0.80, `Expected <= 0.80x drag on slime trail`);

  // M027: Puncture wound seals in <= 15s with loss < 8% E0, followed by blastema regeneration
  const e0 = skin.state[INTEG.INITIAL_ENERGY_REF_KJ]!;
  skin.inflictPuncture(0.65);
  for (let t = 0; t < 20; t++) skin.step(0.5);
  assert.ok(skin.state[INTEG.SEAL_TIME_SECONDS]! > 0 && skin.state[INTEG.SEAL_TIME_SECONDS]! <= 15.0);
  assert.ok(skin.state[INTEG.WOUND_LOSS_KJ]! < 0.08 * e0);
  assert.equal(skin.state[INTEG.SCAR_FRACTION], 1.0);
  for (let t = 0; t < 30; t++) skin.step(1.0, { regenerateBlastema: true });
  assert.ok(skin.state[INTEG.BLASTEMA_PROGRESS]! > 0.95 && skin.state[INTEG.SCAR_FRACTION]! < 0.05);

  // M028: Booked fracture-plane lobe autotomy escapes pinned trap with |dE| < 1e-12
  skin.applyNociceptiveHazard(1.0, true);
  skin.step(0.2);
  assert.equal(skin.state[INTEG.ESCAPED_TRAP], 1);
  assert.equal(skin.state[INTEG.DISTAL_LOBE_ATTACHED], 0);
  assert.ok(ledger.residual() < 1e-12);

  // M029: Arrhenius Q10 & Cuticle Insulation/Albedo 2-niche fitness crossover (delta >= 0.5)
  const coldDiffs: number[] = [];
  const hotDiffs: number[] = [];
  for (let k = 0; k < 8; k++) {
    const lInsul = freshLedger();
    const lLight = freshLedger();
    const coldMorph = new SoftIntegument(lInsul);
    const hotMorph = new SoftIntegument(lLight);
    coldMorph.initialize({ insulation: 0.88, albedo: 0.15, ambientTempC: 6.0 + 0.2 * k });
    hotMorph.initialize({ insulation: 0.12, albedo: 0.88, ambientTempC: 6.0 + 0.2 * k });
    for (let t = 0; t < 40; t++) {
      coldMorph.step(1.0, { ambientTempC: 6.0 + 0.2 * k, exertion: 0.6, solarLoad: 0.4 });
      hotMorph.step(1.0, { ambientTempC: 6.0 + 0.2 * k, exertion: 0.6, solarLoad: 0.4 });
    }
    coldDiffs.push(coldMorph.thermalPerformance() - hotMorph.thermalPerformance());

    for (let t = 0; t < 40; t++) {
      coldMorph.step(1.0, { ambientTempC: 32.5 + 0.2 * k, exertion: 1.3, solarLoad: 1.2 });
      hotMorph.step(1.0, { ambientTempC: 32.5 + 0.2 * k, exertion: 1.3, solarLoad: 1.2 });
    }
    hotDiffs.push(hotMorph.thermalPerformance() - coldMorph.thermalPerformance());
  }
  assert.ok(withinPairDominance(coldDiffs) >= 0.5 && withinPairDominance(hotDiffs) >= 0.5);

  // M030: Turing Chromatophore Crypsis Skin (predator capture rate <= 0.55x fixed-pigment mutant)
  const intactChroma = new SoftIntegument(freshLedger());
  const mutantChroma = new SoftIntegument(freshLedger());
  intactChroma.initialize();
  mutantChroma.initialize();
  mutantChroma.setLesion('chromatophore', true);
  const dappledBg = new Float64Array(CHROMATOPHORE_CELLS);
  for (let i = 0; i < CHROMATOPHORE_CELLS; i++) dappledBg[i] = i % 2 === 0 ? 0.88 : 0.12;
  intactChroma.setBackgroundPattern(dappledBg);
  mutantChroma.setBackgroundPattern(dappledBg);
  for (let t = 0; t < 15; t++) {
    intactChroma.step(0.5);
    mutantChroma.step(0.5);
  }
  assert.ok(
    intactChroma.state[INTEG.PREDATOR_CAPTURE_PROB]! <= 0.55 * mutantChroma.state[INTEG.PREDATOR_CAPTURE_PROB]!,
    `Expected crypsis capture <= 0.55x mutant: ${intactChroma.state[INTEG.PREDATOR_CAPTURE_PROB]} vs ${mutantChroma.state[INTEG.PREDATOR_CAPTURE_PROB]}`,
  );
});

test('M031–M035 (SOFT16, SOFT20): Omnimodal bus graceful fallback, <=35ms grip reflex, parallax RMSE<=12%, chemotaxis >=80%, wake MAE<=18 deg', () => {
  const ledger = freshLedger();

  // M031: Omnimodal SoA Bus hot-disconnect 0 crashes & >= 70% cross-modal bearing competence
  const bus = new OmnimodalBus(ledger);
  const trueBearing = 0.65;
  bus.writeChannel('vision', 0, trueBearing + 0.02, 4.0);
  bus.writeChannel('auditory_lateral', 0, trueBearing - 0.04, 2.0);
  bus.writeChannel('chemosense', 0, trueBearing + 0.05, 1.5);
  bus.stepTick();
  const fullEst = bus.fusedTargetBearingRad();
  assert.ok(Math.abs(fullEst.bearingRad - trueBearing) < 0.05);

  // Hot-disconnect primary vision channel mid-flight!
  bus.setModalityConnected('vision', false);
  bus.stepTick();
  const degradedEst = bus.fusedTargetBearingRad();
  const fullScore = 1 - Math.abs(fullEst.bearingRad - trueBearing) / Math.PI;
  const degradedScore = 1 - Math.abs(degradedEst.bearingRad - trueBearing) / Math.PI;
  assert.ok(degradedScore >= 0.70 * fullScore, 'Expected >= 70% graceful cross-modal localization competence');

  // M032 & SOFT16: Continuum Skin Strain & Slip Sheet recovers grip stability in <= 35 ms
  const skinSheet = new ContinuumSkinSheet(ledger);
  const hydro = new SoftHydrostat(ledger);
  hydro.initialize();
  skinSheet.encodeFromRing(hydro.posX, hydro.posY, hydro.restEdge);
  skinSheet.triggerLoadShearPerturbation(1.35, 0.55);
  assert.ok(skinSheet.objectSlipVel > 0);
  for (let ms = 0; ms < 40; ms++) {
    skinSheet.stepGripReflex(0.001, 1.35, 0.55);
  }
  assert.ok(
    skinSheet.recoveryTimeMs > 0 && skinSheet.recoveryTimeMs <= 35.0,
    `Expected grip recovery <= 35 ms, got ${skinSheet.recoveryTimeMs}`,
  );

  // M033: Active Saccades & Peering Motion Parallax (Range RMSE <= 12%, delta >= 0.5 vs static/shuffled)
  const eye = new ActiveParallaxEye(ledger);
  let sumSqRelErr = 0;
  const parallaxDiffs: number[] = [];
  const trials = 16;
  for (let i = 0; i < trials; i++) {
    const rng = new RandomStream(1000 + i, DOMAIN.ENVIRONMENT, 1);
    const trueZ = 0.8 + 0.18 * i;
    const estActive = eye.estimateTargetDepth(trueZ, 0.15, rng, { peeringEnabled: true });
    const estStatic = eye.estimateTargetDepth(trueZ, 0.15, rng, { peeringEnabled: false });
    const relErr = Math.abs(estActive - trueZ) / trueZ;
    sumSqRelErr += relErr * relErr;
    parallaxDiffs.push(Math.abs(estStatic - trueZ) - Math.abs(estActive - trueZ));
  }
  const rangeRmse = Math.sqrt(sumSqRelErr / trials);
  assert.ok(rangeRmse <= 0.12, `Expected motion-parallax Range RMSE <= 12%, got ${rangeRmse}`);
  assert.ok(withinPairDominance(parallaxDiffs) >= 0.5);

  // M034: Bilateral Plume Chemotaxis (>= 80% source hits vs <= 25% crossed-antenna sham)
  let intactHits = 0;
  let shamHits = 0;
  const plumeTrials = 20;
  for (let i = 0; i < plumeTrials; i++) {
    const r1 = new RandomStream(2000 + i, DOMAIN.ENVIRONMENT, 2);
    const r2 = new RandomStream(2000 + i, DOMAIN.ENVIRONMENT, 2);
    if (runPlumeChemotaxisTrial(ledger, r1, 'intact').reachedSource) intactHits += 1;
    if (runPlumeChemotaxisTrial(ledger, r2, 'crossed_antenna_sham').reachedSource) shamHits += 1;
  }
  assert.ok(intactHits / plumeTrials >= 0.80, `Expected >= 80% plume hits, got ${intactHits / plumeTrials}`);
  assert.ok(shamHits / plumeTrials <= 0.25, `Expected <= 25% sham plume hits, got ${shamHits / plumeTrials}`);

  // M035 & SOFT20: Log-Cochlea & Lateral-Line Array (Azimuth MAE <= 18 deg at >= 4 BL in total dark; delta >= 0.5)
  const latLine = new CochleaLateralLine(ledger);
  assert.ok(latLine.encodeAcousticTone(3200, 1.0) > latLine.encodeAcousticTone(200, 1.0));
  let sumErrDeg = 0;
  const wakeDiffs: number[] = [];
  for (let i = 0; i < 20; i++) {
    const rng1 = new RandomStream(3000 + i, DOMAIN.ENVIRONMENT, 3);
    const rng2 = new RandomStream(3000 + i, DOMAIN.ENVIRONMENT, 3);
    const trueAz = -2.5 + 0.25 * i;
    const intactWake = latLine.localizeDipoleWakeAzimuth(trueAz, 4.5, 1.0, rng1, 'intact');
    const shufWake = latLine.localizeDipoleWakeAzimuth(trueAz, 4.5, 1.0, rng2, 'shuffled_neuromasts');
    sumErrDeg += intactWake.errorDeg;
    wakeDiffs.push(shufWake.errorDeg - intactWake.errorDeg);
  }
  const maeDeg = sumErrDeg / 20;
  assert.ok(maeDeg <= 18.0, `Expected lateral-line Azimuth MAE <= 18 deg, got ${maeDeg}`);
  assert.ok(withinPairDominance(wakeDiffs) >= 0.5);
});

test('M036–M040: Nocturnal active sense, visceral insula, Foldiak whitening & reafference, field sense, and 0-bit .sensorlog replay', () => {
  // M036: ATP-Priced Nocturnal Active Sense (<= 10% collisions & >= 35% ATP saved vs constitutive)
  const lAdapt = freshLedger();
  const lConst = freshLedger();
  const activeAdapt = new NocturnalActiveSense(lAdapt);
  const activeConst = new NocturnalActiveSense(lConst);
  const navAdapt = activeAdapt.runCorridorNavigation(new RandomStream(401, DOMAIN.ENVIRONMENT, 1), 'adaptive_lux_gated', 240);
  const navConst = activeConst.runCorridorNavigation(new RandomStream(401, DOMAIN.ENVIRONMENT, 1), 'constitutive_always_on', 240);
  assert.ok(navAdapt.collisionRate <= 0.10, `Expected <= 10% dark collision rate, got ${navAdapt.collisionRate}`);
  assert.ok(
    navAdapt.atpSpentKj <= 0.65 * navConst.atpSpentKj,
    `Expected >= 35% sensory ATP saved: ${navAdapt.atpSpentKj} vs ${navConst.atpSpentKj}`,
  );

  // M037: Topographic Visceral Insula Map (homeostatic survival dominance delta >= 0.6 vs shuffled)
  const insulaDiffs: number[] = [];
  for (let i = 0; i < 16; i++) {
    const map1 = new VisceralInsulaMap(freshLedger());
    const map2 = new VisceralInsulaMap(freshLedger());
    const s1 = map1.runHomeostaticChallenge(new RandomStream(500 + i, DOMAIN.ENVIRONMENT, 2), 'intact_topographic');
    const s2 = map2.runHomeostaticChallenge(new RandomStream(500 + i, DOMAIN.ENVIRONMENT, 2), 'shuffled_channels');
    insulaDiffs.push(s1.survivalSteps - s2.survivalSteps);
  }
  assert.ok(withinPairDominance(insulaDiffs) >= 0.6, `Expected insula survival delta >= 0.6, got ${withinPairDominance(insulaDiffs)}`);

  // M038: Foldiak Decorrelation (mean |r_ij| <= 0.15) & Efference-Copy Reafference Cancellation (>= 70%)
  const filterL = freshLedger();
  const filter = new FoldiakReafferenceFilter(filterL, 6, 3);
  const rngF = new RandomStream(601, DOMAIN.ENTITY, 1);
  // True unknown motor-to-sensory reafference coupling matrix M (6x3)
  const trueM = new Float64Array(18);
  for (let i = 0; i < 18; i++) trueM[i] = ((i % 5) - 2) * 0.45;

  const generateStep = (): { raw: Float64Array; motor: Float64Array; reaffNorm: number } => {
    const motor = new Float64Array([rngF.gaussian(), rngF.gaussian(), rngF.gaussian()]);
    // Strongly correlated latent exafferent factors!
    const common = rngF.gaussian() * 1.4;
    const raw = new Float64Array(6);
    let reaffSq = 0;
    for (let i = 0; i < 6; i++) {
      const exaff = 0.75 * common + 0.35 * rngF.gaussian();
      let reaff = 0;
      for (let j = 0; j < 3; j++) reaff += trueM[i * 3 + j]! * motor[j]!;
      reaffSq += reaff * reaff;
      raw[i] = exaff + reaff;
    }
    return { raw, motor, reaffNorm: Math.sqrt(reaffSq) };
  };

  // Adapt online for 600 steps
  for (let t = 0; t < 600; t++) {
    const { raw, motor } = generateStep();
    filter.processAndLearn(raw, motor, true);
  }

  // Evaluate whitening correlation and pure-reafference cancellation on 200 held-out steps
  const outputs: Float64Array[] = [];
  let sumRawReaff = 0;
  let sumResidualReaff = 0;
  for (let t = 0; t < 200; t++) {
    const { raw, motor } = generateStep();
    const y = filter.processAndLearn(raw, motor, false);
    outputs.push(new Float64Array(y));

    // Pure self-generated motor pulse (exafference = 0) to measure exact reafference cancellation
    const pureReaff = new Float64Array(6);
    let rawSq = 0;
    let resSq = 0;
    for (let i = 0; i < 6; i++) {
      let r = 0;
      for (let j = 0; j < 3; j++) r += trueM[i * 3 + j]! * motor[j]!;
      pureReaff[i] = r;
      rawSq += r * r;
      let pred = 0;
      for (let j = 0; j < 3; j++) pred += filter.efferenceW[i * 3 + j]! * motor[j]!;
      const rem = r - pred;
      resSq += rem * rem;
    }
    sumRawReaff += Math.sqrt(rawSq);
    sumResidualReaff += Math.sqrt(resSq);
  }
  const meanAbsCorr = meanOffDiagonalAbsCorrelation(outputs);
  const cancelledFraction = 1 - sumResidualReaff / Math.max(1e-12, sumRawReaff);
  assert.ok(meanAbsCorr <= 0.15, `Expected Foldiak mean |r_ij| <= 0.15, got ${meanAbsCorr}`);
  assert.ok(cancelledFraction >= 0.70, `Expected >= 70% reafference cancellation, got ${cancelledFraction}`);

  // M039: Attenuated In-World Field Senses (delta_pair >= 0.33 vs shuffled=chance)
  const fieldSense = new InWorldFieldSense(filterL);
  const fieldDiffs: number[] = [];
  for (let i = 0; i < 24; i++) {
    const rIntact = new RandomStream(700 + i, DOMAIN.ENVIRONMENT, 4);
    const rShuf = new RandomStream(700 + i, DOMAIN.ENVIRONMENT, 4);
    const trueHeading = -2.0 + 0.16 * i;
    const intactRead = fieldSense.senseLocalFields(trueHeading, 0.4, -0.5, 1.8, rIntact, false);
    const shufRead = fieldSense.senseLocalFields(trueHeading, 0.4, -0.5, 1.8, rShuf, true);
    const intactErr = Math.abs(Math.atan2(Math.sin(intactRead.compassHeadingEstRad - trueHeading), Math.cos(intactRead.compassHeadingEstRad - trueHeading)));
    const shufErr = Math.abs(Math.atan2(Math.sin(shufRead.compassHeadingEstRad - trueHeading), Math.cos(shufRead.compassHeadingEstRad - trueHeading)));
    fieldDiffs.push(shufErr - intactErr);
  }
  const wField = exactPairedWilcoxon(fieldDiffs, 'greater');
  assert.ok(wField.pValue <= 0.01 && withinPairDominance(fieldDiffs) >= 0.33);

  // M040: Immutable `.sensorlog` Binary Ring Buffer & 0-bit SHA-256 Open-Loop Replay
  const replayBus = new OmnimodalBus(filterL);
  const ring = new SensorLogRing(32);
  const liveAccumulator = new Float64Array(64);

  for (let t = 0; t < 40; t++) {
    replayBus.writeChannel('vision', t % 8, 0.1 * t + 0.05, 1.5);
    replayBus.writeChannel('somatosensory', (t + 3) % 8, -0.04 * t, 2.0);
    replayBus.stepTick();
    ring.recordFromBus(replayBus);
    if (t >= 8) {
      // Last 32 frames retained in capacity-32 ring
      for (let c = 0; c < 64; c++) {
        liveAccumulator[c] = liveAccumulator[c]! * 0.92 + replayBus.values[c]! * replayBus.precisions[c]!;
      }
    }
  }

  const binaryLog = ring.exportBinary();
  const replayedAccumulator = new Float64Array(64);
  const verified = SensorLogRing.verifyAndReplay(binaryLog, (_tick, _mask, vals, precs) => {
    for (let c = 0; c < 64; c++) {
      replayedAccumulator[c] = replayedAccumulator[c]! * 0.92 + vals[c]! * precs[c]!;
    }
  });
  assert.equal(verified.frameCount, 32);
  assert.equal(deterministicFloat64Sha256(replayedAccumulator), deterministicFloat64Sha256(liveAccumulator));

  // Corrupt 1 bit -> must reject!
  const corrupted = new Uint8Array(binaryLog);
  corrupted[24] ^= 0x01;
  assert.throws(() => SensorLogRing.verifyAndReplay(corrupted, () => {}), /Corrupt \.sensorlog SHA-256/);
  assert.ok(filterL.residual() < 1e-12);
});
