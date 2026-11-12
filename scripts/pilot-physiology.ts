import { resolve } from 'node:path';
import { runPhysiologyPilot } from '../src/assays/physiology.ts';
import { evidenceRun } from './evidence-run.ts';

const root = resolve(import.meta.dirname, '..');
const count = Number(process.argv[2] ?? 24);
const report = await evidenceRun(root, 'physiology-pilot', () => {
  if (!Number.isInteger(count) || count < 1 || count > 120) throw new RangeError('Pilot count must be 1–120');
  return runPhysiologyPilot(Array.from({ length: count }, (_, i) => 100 + i));
});
console.log(JSON.stringify({ outcome: report.outcome, error: report.error, summary: report.result ? {
  seeds: report.result.seeds, targets: report.result.targets, diagnostics: report.result.diagnosticStatistics,
  acceptance: report.result.acceptance,
} : null }, null, 2));
