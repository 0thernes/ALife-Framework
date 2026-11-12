import { resolve } from 'node:path';
import { runForagingDevelopment } from '../src/assays/foraging-development.ts';
import { evidenceRun } from './evidence-run.ts';

const count = Number(process.argv[2] ?? 24), root = resolve(import.meta.dirname, '..');
const report = await evidenceRun(root, 'foraging-development', () => {
  if (!Number.isInteger(count) || count < 1 || count > 120) throw new Error('Tuning case count must be 1–120');
  return runForagingDevelopment(Array.from({ length: count }, (_, index) => 2000 + index));
});
console.log(JSON.stringify({ outcome: report.outcome, error: report.error, preflight: report.result?.preflight,
  summary: report.result?.summary, acceptance: report.result?.acceptance }, null, 2));
