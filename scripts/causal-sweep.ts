import { resolve } from 'node:path';
import { causalSweep, foundationParts, foundationRegimes } from '../src/assays/causal-sweep.ts';
import { evidenceRun } from './evidence-run.ts';

const root = resolve(import.meta.dirname, '..');
const report = await evidenceRun(root, 'causal-sweep', () => causalSweep(foundationParts, foundationRegimes, [442, 446]));
console.log(JSON.stringify({ outcome: report.outcome, error: report.error, results: report.result?.results,
  allDeclaredPartsHaveWitness: report.result?.allDeclaredPartsHaveWitness, qualification: false }, null, 2));
