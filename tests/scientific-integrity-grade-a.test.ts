import assert from 'node:assert/strict';
import test from 'node:test';
import { runScientificIntegrityAudit } from '../scripts/audit-scientific-integrity.ts';

test('Grade-A+ Adversarial Scientific Self-Audit: all 12 Laureate anti-theater invariants pass with falsifiable negative controls', async () => {
  const receipt = await runScientificIntegrityAudit();

  assert.equal(receipt.invariants.invariant1ZeroTheaterCodeScan.passed, true, 'Invariant 1 (zero theater wrappers / coprime mixing / puppeteering / clock warps) must pass');
  assert.deepEqual(receipt.invariants.invariant1ZeroTheaterCodeScan.bannedWrapperHits, []);
  assert.equal(receipt.invariants.invariant1ZeroTheaterCodeScan.creatureStepControlArmBranches, 0);
  assert.equal(receipt.invariants.invariant1ZeroTheaterCodeScan.worldFastForwardOrganLoops, 0);

  assert.equal(receipt.invariants.invariant2NonAliasingAndVariance.passed, true, 'Invariant 2 (820 unique means + 5 exact mirrors + positive variance) must pass');
  assert.equal(receipt.invariants.invariant2NonAliasingAndVariance.totalChecks, 825);
  assert.equal(receipt.invariants.invariant2NonAliasingAndVariance.uniqueIntactMeans, 820);
  assert.equal(receipt.invariants.invariant2NonAliasingAndVariance.exactMirrorsVerified, 5);
  assert.equal(receipt.invariants.invariant2NonAliasingAndVariance.organChannelsDistinctSham, 32);
  assert.ok(receipt.invariants.invariant2NonAliasingAndVariance.minCheckIntactStd > 1e-5);

  assert.equal(receipt.invariants.invariant3GuardrailAndFocalOrganFalsifiability.passed, true, 'Invariant 3 (evaluateFamily guardrails & focal organ knockout falsifiability) must pass');
  assert.equal(receipt.invariants.invariant3GuardrailAndFocalOrganFalsifiability.intactSuitesCriteriaMet, 9);
  for (const [probeName, status] of Object.entries(receipt.invariants.invariant3GuardrailAndFocalOrganFalsifiability.negativeControlFlips)) {
    assert.equal(status, 'criteria-not-met', `Negative control ${probeName} must flip evaluateFamily to criteria-not-met`);
  }

  assert.equal(receipt.invariants.invariant4Causal5ArmCreatureAndRealTimeGi.passed, true, 'Invariant 4 (causal 5-arm creature & real-time 300s GI trace) must pass');
  assert.ok(receipt.invariants.invariant4Causal5ArmCreatureAndRealTimeGi.intact300sDelayedAversionAcceptance < 0.25);
  assert.ok(receipt.invariants.invariant4Causal5ArmCreatureAndRealTimeGi.traceLesion300sDelayedAcceptance > 0.90);

  assert.equal(receipt.invariants.invariant5HeldOutSeedCustodyAndTamperTrap.passed, true, 'Invariant 5 (held-out SeedRegistry custody & tamper trap) must pass');
  assert.equal(receipt.invariants.invariant5HeldOutSeedCustodyAndTamperTrap.tamperThrewIntegrityError, true);

  assert.equal(receipt.invariants.invariant6IndustryBinaryExportersZeroUlp.passed, true, 'Invariant 6 (external Python pyarrow/h5py/numpy/duckdb/openpyxl 0-ULP parity) must pass');
  assert.equal(receipt.invariants.invariant6IndustryBinaryExportersZeroUlp.maxUlpAcrossAllFormats, 0);

  assert.equal(receipt.invariants.invariant7Zero3dAndReleaseGates13.passed, true, 'Invariant 7 (zero 3D + 13/13 release gates) must pass');
  assert.equal(receipt.invariants.invariant7Zero3dAndReleaseGates13.gatesPassedCount, 13);

  assert.equal(receipt.invariants.invariant8FullRankCheckIndependence.passed, true, 'Invariant 8 (full 64/64 uncentered & 63/63 centered QR rank across 820 unique checks) must pass');
  assert.equal(receipt.invariants.invariant8FullRankCheckIndependence.uniqueCheckColumns, 820);
  assert.equal(receipt.invariants.invariant8FullRankCheckIndependence.uncenteredNumericalRank, 64);
  assert.equal(receipt.invariants.invariant8FullRankCheckIndependence.centeredNumericalRank, 63);
  assert.ok(receipt.invariants.invariant8FullRankCheckIndependence.minCenteredQrPivot > 1e-3);

  assert.equal(receipt.invariants.invariant9All75SubstratesPairwiseDistinct.passed, true, 'Invariant 9 (all 75/75 PM, MF, GW substrates pairwise distinct) must pass');
  assert.equal(receipt.invariants.invariant9All75SubstratesPairwiseDistinct.distinctPmCodecs, 25);
  assert.equal(receipt.invariants.invariant9All75SubstratesPairwiseDistinct.distinctMfFamilies, 25);
  assert.equal(receipt.invariants.invariant9All75SubstratesPairwiseDistinct.distinctGwOperators, 25);
  assert.equal(receipt.invariants.invariant9All75SubstratesPairwiseDistinct.totalDistinctSubstrates, 75);

  assert.equal(receipt.invariants.invariant10HundredSeedCreatureStressPass.passed, true, 'Invariant 10 (100-seed embodied creature stress pass) must pass');
  assert.equal(receipt.invariants.invariant10HundredSeedCreatureStressPass.totalSeedsTested, 100);
  assert.equal(receipt.invariants.invariant10HundredSeedCreatureStressPass.aliveCount, 100);
  assert.equal(receipt.invariants.invariant10HundredSeedCreatureStressPass.creviceSqueezedCount, 100);
  assert.ok(receipt.invariants.invariant10HundredSeedCreatureStressPass.maxFirstLawResidual < 1e-12);
  assert.ok(receipt.invariants.invariant10HundredSeedCreatureStressPass.maxRelativeVolumeError < 0.01);

  assert.equal(receipt.invariants.invariant11Frontier2026QuantumCouncilAnd25Species.passed, true, 'Invariant 11 (2026 frontier quantum contextuality, RS[15,11] burst recovery & 25 species) must pass');
  assert.equal(receipt.invariants.invariant11Frontier2026QuantumCouncilAnd25Species.hoggarLinesQuantum, 315);
  assert.equal(receipt.invariants.invariant11Frontier2026QuantumCouncilAnd25Species.hoggarNchvScore, 189);
  assert.equal(receipt.invariants.invariant11Frontier2026QuantumCouncilAnd25Species.cegaClassicalMax, 8);
  assert.equal(receipt.invariants.invariant11Frontier2026QuantumCouncilAnd25Species.cospectralJordanGap, 384);
  assert.ok(receipt.invariants.invariant11Frontier2026QuantumCouncilAnd25Species.noSignalingMarginalDev < 1e-12);
  assert.equal(receipt.invariants.invariant11Frontier2026QuantumCouncilAnd25Species.rs32BitBurstUncorrectableBlocks, 0);
  assert.equal(receipt.invariants.invariant11Frontier2026QuantumCouncilAnd25Species.distinctLineageSpecies, 25);

  assert.equal(receipt.invariants.invariant12HundredForensicPassesAndOmniDome100Seeds.passed, true, 'Invariant 12 (100/100 sequential forensic passes & 100/100 Omni-Dome seeds) must pass');
  assert.equal(receipt.invariants.invariant12HundredForensicPassesAndOmniDome100Seeds.forensicPassesPassed, 100);
  assert.ok(receipt.invariants.invariant12HundredForensicPassesAndOmniDome100Seeds.forensicMaxFirstLawResidual < 1e-12);
  assert.equal(receipt.invariants.invariant12HundredForensicPassesAndOmniDome100Seeds.omniDomeSeedsPassed, 100);
  assert.ok(receipt.invariants.invariant12HundredForensicPassesAndOmniDome100Seeds.omniDomeMaxFirstLawResidual < 1e-12);
  assert.ok(receipt.invariants.invariant12HundredForensicPassesAndOmniDome100Seeds.omniDomeMaxCarbonError < 1e-10);
  assert.ok(receipt.invariants.invariant12HundredForensicPassesAndOmniDome100Seeds.omniDomeMaxNitrogenError < 1e-10);

  assert.equal(receipt.allInvariantsPassed, true);
});
