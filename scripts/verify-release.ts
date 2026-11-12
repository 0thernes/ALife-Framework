import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import {
  verifyAllReleaseGates,
  type InjectedReleaseFailure,
} from '../src/assays/release-gates.ts';
import { storeEvidence } from './evidence-store.ts';

const rootDir = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
let injectFailure: InjectedReleaseFailure | undefined;

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--inject') {
    const val = args[i + 1] as InjectedReleaseFailure | undefined;
    if (!val || !['leaky', 'cosmetic', 'oracle', 'frozen', 'shuffled', 'unprobed_format', 'observer_divergence'].includes(val)) {
      throw new Error(`Invalid --inject failure mode: ${String(val)}`);
    }
    injectFailure = val;
    i++;
  }
}

const fullReport = await verifyAllReleaseGates({ rootDir, injectFailure });
const { fullSuitesDetail, ...report } = fullReport;

if (!injectFailure) {
  const outDir = join(rootDir, 'artifacts');
  await mkdir(outDir, { recursive: true });
  await storeEvidence(outDir, 'release-qualification-receipt', report);
  await writeFile(join(outDir, 'release-qualification-receipt.json'), JSON.stringify(report, null, 2) + '\n');
  if (fullSuitesDetail) {
    const scorecardPayload = {
      schema: 'alife-suites-825-scorecard/v3.0',
      generatedAt: report.generatedAt,
      gitCommit: report.gitCommit,
      suiteChecksPassed: report.suiteChecksPassed,
      suiteChecksTotal: report.suiteChecksTotal,
      suiteBreakdown: report.suiteBreakdown,
      butlinProfileF10: report.butlinProfileF10,
      mirrors5: report.mirrors5,
      suites: fullSuitesDetail,
    };
    await writeFile(join(outDir, 'suites-825-scorecard.json'), JSON.stringify(scorecardPayload, null, 2) + '\n');
  }
}

console.log(JSON.stringify(report, null, 2));

if (!report.allGatesPassed) {
  process.exitCode = 1;
}
