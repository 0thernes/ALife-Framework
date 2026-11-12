import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import {
  verifyAllReleaseGates,
  type InjectedReleaseFailure,
} from '../src/assays/release-gates.ts';

test('M100: All 13 Release Gates, 825 Executable Checks, and 5 Cross-Suite Mirrors pass in unified verification', async () => {
  const report = await verifyAllReleaseGates();
  assert.equal(report.gatesTotalCount, 13);
  assert.equal(report.gatesPassedCount, 13, `Failed gates: ${report.gates.filter(g => !g.passed).map(g => `${g.gateId}: ${g.evidence}`).join('; ')}`);
  assert.equal(report.suiteChecksTotal, 825);
  assert.equal(report.suiteChecksPassed, 825);
  assert.equal(report.mirrorsVerifiedCount, 5);
  assert.equal(report.milestonesQualifiedCount, 100);
  assert.equal(report.allGatesPassed, true);
});

test('M100 Control Falsifier: Injecting any mutant, leak, observer divergence, or unprobed format fails CI and returns non-zero exit code', async () => {
  const modes: InjectedReleaseFailure[] = [
    'leaky',
    'cosmetic',
    'oracle',
    'frozen',
    'shuffled',
    'unprobed_format',
    'observer_divergence',
  ];
  for (const mode of modes) {
    const res = await verifyAllReleaseGates({ injectFailure: mode, fastNegativeControl: true });
    assert.equal(res.allGatesPassed, false, `Expected injected failure ${mode} to fail release verification`);
    assert.ok(res.gatesPassedCount < 13);
  }

  // Also verify actual CLI exit code == 1 when --inject leaky is passed to scripts/verify-release.ts
  const root = resolve(import.meta.dirname, '..');
  const cli = spawnSync(process.execPath, ['scripts/verify-release.ts', '--inject', 'leaky'], {
    cwd: root,
    encoding: 'utf8',
  });
  assert.equal(cli.status, 1, `Expected CLI exit code 1 on injected leak, got ${cli.status}`);
});
