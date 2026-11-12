import assert from 'node:assert/strict';
import test from 'node:test';
import { runScientificIntegrityAudit } from '../scripts/audit-scientific-integrity.ts';

test('Tranche 16 Grade-A Adversarial Scientific Self-Audit: all 7 anti-theater invariants pass with falsifiable negative controls', async () => {
  const receipt = await runScientificIntegrityAudit();

  assert.equal(receipt.invariants.invariant1ZeroTheaterCodeScan.passed, true, 'Invariant 1 (zero theater wrappers / puppeteering / clock warps) must pass');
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
  assert.equal(receipt.allInvariantsPassed, true);
});
