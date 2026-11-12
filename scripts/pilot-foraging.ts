import { resolve } from 'node:path';
import { runForagingPilot } from '../src/assays/foraging.ts';
import { evidenceRun } from './evidence-run.ts';

const root = resolve(import.meta.dirname, '..');
const count = Number(process.argv[2] ?? 24), seconds = Number(process.argv[3] ?? 1200);
const report = await evidenceRun(root, 'foraging-pilot', () => {
  if (!Number.isInteger(count) || count < 1 || count > 120) throw new RangeError('Pilot count must be 1-120');
  return runForagingPilot(Array.from({ length: count }, (_, index) => 100 + index), seconds);
});
console.log(JSON.stringify({ outcome: report.outcome, error: report.error, summary: report.result?.summary ?? null,
  acceptance: report.result?.acceptance ?? null }, null, 2));
