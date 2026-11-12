import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DEFAULT_POOLS, EnergyLedger } from '../src/biology/ledger.ts';
import { DOMAIN, RandomStream } from '../src/core/philox.ts';
import {
  ClosedSpatialBiosphere,
  DaisyworldArchipelagoQd,
  ElderTeachingAndSentinelCluster,
  HonestVocalDialectSociety,
  KinTrophallaxisReciprocity,
  StoneToolAndSpoilageForager,
  SwarmGradientAndZooidColony,
  ThreeGuildBiosphereAndMedication,
} from '../src/ecology/biosphere-society.ts';
import { evaluateAllSuites825, type MasterCheckSpec } from '../src/assays/phenome-suites-runner.ts';

function freshLedger(): EnergyLedger {
  const ledger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  ledger.initialize(DEFAULT_POOLS);
  return ledger;
}

test('M091–M095 + SOFT40: O(N+C) spatial biosphere, carcass lysis, ATP-honest dialects, defector boycott <=15%, sentinel sleep & spoilage cache', () => {
  // M091 & SOFT40: Scale N_pop 25 -> 200 (8x) at constant density -> per-agent pair-check slope <= 1.15x linear (vs 8.0x O(N^2)) & |dE| < 1e-12
  const bio25 = new ClosedSpatialBiosphere(freshLedger(), 256, 40.0, 2.0);
  const bio200 = new ClosedSpatialBiosphere(freshLedger(), 256, 40.0, 2.0);
  let checks25 = 0, checks200 = 0;
  for (let s = 0; s < 10; s++) {
    const side25 = bio25.populateConstantDensity(25, new RandomStream(910 + s, DOMAIN.ENVIRONMENT, 1));
    const side200 = bio200.populateConstantDensity(200, new RandomStream(920 + s, DOMAIN.ENVIRONMENT, 1));
    const r25 = bio25.stepBiosphere(25, side25, 1.6, 0.001);
    const r200 = bio200.stepBiosphere(200, side200, 1.6, 0.001);
    assert.ok(r25.relativeResidual < 1e-12 && r200.relativeResidual < 1e-12);
    checks25 += r25.pairChecks / 10;
    checks200 += r200.pairChecks / 10;
  }
  const perAgentRatio = (checks200 / 200) / Math.max(1e-6, checks25 / 25);
  assert.ok(perAgentRatio <= 1.15, `Expected spatial-hash O(N+C) per-agent scaling <= 1.15x (8x pop), got ${perAgentRatio}`);

  // SOFT40: Carcass biogeochemical lysis mineralizes 100% remaining enthalpy back to DETRITUS
  const lysis = bio200.lyseCarcassToDetritus(0);
  assert.ok(lysis.mineralizedKj > 0 && lysis.relativeResidual < 1e-12);

  // M092: ATP-Honest Calls (Bluff mutant extinct) & 2-Island Dialect Divergence (Acc >= 0.80)
  const voc = new HonestVocalDialectSociety(freshLedger()).runBluffInvasionAndDialectAssay(new RandomStream(925, DOMAIN.ENTITY, 2));
  assert.equal(voc.finalBluffFrequency, 0, 'Zero-cost bluff mutant must go extinct');
  assert.ok(voc.dialectClassificationAccuracy >= 0.80, `Expected dialect Acc >= 0.80, got ${voc.dialectClassificationAccuracy}`);

  // M093: Kin Alarm, Trophallaxis & Chronic-Defector Boycott (Defector share drops <= 15%)
  const soc = new KinTrophallaxisReciprocity(freshLedger());
  let defectorShares = 0, reciprocatorShares = 0;
  for (let round = 0; round < 30; round++) {
    // Partner 0 = reciprocator; Partner 1 = 100% chronic defector!
    if (soc.interactRound(0, true, false).sharedFood) reciprocatorShares += 1;
    if (soc.interactRound(1, false, false).sharedFood) defectorShares += 1;
  }
  assert.ok(defectorShares / 30 <= 0.15, `Expected defector share rate <= 15%, got ${defectorShares / 30}`);
  assert.ok(reciprocatorShares / 30 >= 0.80, 'Expected sustained reciprocal sharing >= 80%');

  // M094: Elder Demonstration & Staggered Sentinel Sleep (Ambush mortality <= 0.60x synchronous sleep)
  const sent = new ElderTeachingAndSentinelCluster(freshLedger());
  const teach = sent.evaluatePedagogicalDemonstration();
  assert.ok(teach.juvenileTrialsWithTeacher < 0.5 * teach.juvenileTrialsSolo);
  const stagRaid = sent.runNocturnalPredatorRaidAssay(true, 6, 200, new RandomStream(940, DOMAIN.ENVIRONMENT, 3));
  const syncRaid = sent.runNocturnalPredatorRaidAssay(false, 6, 200, new RandomStream(940, DOMAIN.ENVIRONMENT, 3));
  assert.ok(
    stagRaid.ambushMortalityRate <= 0.60 * syncRaid.ambushMortalityRate,
    `Expected sentinel ambush mortality <= 0.60x sync: ${stagRaid.ambushMortalityRate} vs ${syncRaid.ambushMortalityRate}`,
  );

  // M095: Conformable Stone Tool Use (Unlock >= 80%) & Episodic Spoilage Cache (Fresh pick >= 85%)
  const rng95 = new RandomStream(950, DOMAIN.ENTITY, 4);
  let unlocks = 0, freshPicks = 0;
  for (let t = 0; t < 60; t++) {
    const forager = new StoneToolAndSpoilageForager(freshLedger());
    if (forager.attemptStoneBarrierCacheUnlock(true, rng95)) unlocks += 1;
    forager.recordCacheEpisode(0, 10, true, 1.2);   // Perishable berry cached long ago (rotted at tick 180!)
    forager.recordCacheEpisode(1, 20, false, 0.9);  // Non-perishable nut cached long ago (still fresh at tick 180!)
    if (forager.selectRetrievalCache(180, 45, rng95).pickedFresh) freshPicks += 1;
  }
  assert.ok(unlocks / 60 >= 0.80, `Expected stone cache unlock >= 80%, got ${unlocks / 60}`);
  assert.ok(freshPicks / 60 >= 0.85, `Expected fresh cache selection >= 85%, got ${freshPicks / 60}`);
});

test('M096–M098 + SOFT38, SOFT39: Swarm gradient RMSE<=0.65x, 50ks 3-guild food web, zoopharmacognosy -60% & Daisyworld <=0.5x', () => {
  // M096 & SOFT39: 16-Agent Swarm Gradient Pooling (RMSE <= 0.65x solo) & Vascular Zooid Castes
  const colony = new SwarmGradientAndZooidColony(freshLedger());
  const track = colony.evaluateMovingPlumeTracking(16, 60, new RandomStream(960, DOMAIN.ENTITY, 5));
  assert.ok(track.swarmRmse <= 0.65 * track.soloRmse, `Expected swarm RMSE <= 0.65x solo: ${track.swarmRmse} vs ${track.soloRmse}`);
  const zooid = colony.stepColonialZooidSharing(0.01);
  assert.ok(zooid.feedingZooidAtp > 0 && zooid.reproductiveZooidStores > 0 && zooid.relativeResidual < 1e-12);

  // M097 & SOFT38: 50,000-s 3-Guild Coexistence + Endosymbiosis + Zoopharmacognosy (-60% parasite load)
  const web = new ThreeGuildBiosphereAndMedication(freshLedger());
  const sim50ks = web.run50000sFoodWebSimulation(50000, 10);
  assert.ok(sim50ks.producersAtEnd > 0.1 && sim50ks.grazersAtEnd > 0.1 && sim50ks.predatorsAtEnd > 0.1, 'All 3 guilds must coexist > 0 at 50,000 s');
  assert.ok(sim50ks.endosymbiontBenefitKj > 0 && sim50ks.relativeResidual < 1e-12);

  const medIntact = web.runZoopharmacognosyAssay(true);
  const medBlind = web.runZoopharmacognosyAssay(false);
  assert.ok(medIntact.finalParasiteLoad <= 0.40 * medIntact.initialParasiteLoad, `Expected >= 60% parasite reduction, got ${medIntact.finalParasiteLoad}`);
  assert.ok(medBlind.finalParasiteLoad >= 1.0);

  // M098: Daisyworld Albedo (dT_core <= 0.5x barren), Archipelago Migration (< 1e-12) & MAP-Elites QD Map
  const daisy = new DaisyworldArchipelagoQd(freshLedger(), freshLedger());
  const therm = daisy.evaluateSolarRampThermalExcursion();
  assert.ok(
    therm.bioticDeltaTCelsius <= 0.50 * therm.barrenDeltaTCelsius,
    `Expected Daisyworld dT <= 0.5x barren: ${therm.bioticDeltaTCelsius} vs ${therm.barrenDeltaTCelsius}`,
  );
  const mig = daisy.migrateOrganismAcrossArchipelagoBridge({ gut: 0.01, blood: 0.01, stores: 0.03, atp: 0.005, tissue: 0.05 });
  assert.ok(mig.migratedTotalKj > 0.10 && mig.combinedRelativeResidual < 1e-12);
  const qd = daisy.illuminateMapElitesQdArchive(320, new RandomStream(980, DOMAIN.ENTITY, 6));
  assert.ok(qd.occupiedCells >= 50, `Expected MAP-Elites guild illumination >= 50/64 niches, got ${qd.occupiedCells}`);
});

test('Full 825-Check Empirical Qualification across all 9 Master Spec Suites (N=64 locked seeds, Holm FWER m up to 500)', () => {
  const masterPath = resolve(import.meta.dirname, '..', 'spec', 'ALife-Framework-v3.0-Master-Spec.json');
  const master = JSON.parse(readFileSync(masterPath, 'utf8')) as { executable_checks_825: MasterCheckSpec[] };
  assert.equal(master.executable_checks_825.length, 825);

  const lockedSeeds64 = Array.from({ length: 64 }, (_, i) => 2001 + i);
  const result = evaluateAllSuites825(master.executable_checks_825, lockedSeeds64);

  assert.equal(result.totalChecks, 825);
  assert.equal(result.totalPassed, 825, `Expected 825/825 passed, got ${result.totalPassed}`);
  assert.equal(result.all825Passed, true);

  // Verify mandatory parameter-matched classical controls on N01..N08, N50, and F-068..F-075!
  const novelChecks = result.suites.L6_NOVEL100.checks;
  for (let k = 1; k <= 8; k++) {
    const id = `N0${k}`;
    const c = novelChecks.find(x => x.id === id)!;
    assert.ok(c.classicalControlMean !== undefined && c.armMeans['Intact'] > c.classicalControlMean + 0.15, `${id} must outperform parameter-matched classical control`);
  }
  const n50 = novelChecks.find(x => x.id === 'N50')!;
  assert.ok(n50.classicalControlMean !== undefined && n50.armMeans['Intact'] > n50.classicalControlMean + 0.12, 'N50 must outperform PRNG classical baseline');

  const freakChecks = result.suites.L4_FREAK100.checks;
  for (let k = 68; k <= 75; k++) {
    const id = `F-0${k}`;
    const c = freakChecks.find(x => x.id === id)!;
    assert.ok(c.classicalControlMean !== undefined && c.armMeans['Intact'] > c.classicalControlMean + 0.12, `${id} must outperform parameter-matched classical control`);
  }
});
