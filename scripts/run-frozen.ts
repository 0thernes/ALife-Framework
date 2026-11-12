import { resolve, join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { frozenExperiment } from './frozen-experiment.ts';
import { storeEvidence } from './evidence-store.ts';

const kinds: Record<string, string> = {
  'causal-sweep': 'causal-sweep', 'pilot-physiology': 'physiology-pilot',
  'pilot-fission': 'fission-pilot', 'benchmark-multirate': 'multirate-benchmark',
  'pilot-foraging': 'foraging-pilot',
  'tune-foraging': 'foraging-development',
  'pilot-osmotic': 'osmotic-component',
};
const name = process.argv[2];
if (!Object.hasOwn(kinds, name)) throw new Error(`Choose one frozen experiment: ${Object.keys(kinds).join(', ')}`);
const root = resolve(import.meta.dirname, '..');
const run = await frozenExperiment({ root, entrypoint: `scripts/${name}.ts`, args: process.argv.slice(3) });
console.log(JSON.stringify({ id: run.id, outcome: run.outcome, snapshot: run.snapshot, execution: run.execution }, null, 2));
if (run.outcome === 'completed') {
  const kind = kinds[name];
  const receipt = JSON.parse(await readFile(join(run.snapshot, 'artifacts', `${kind}.json`), 'utf8'));
  const archived = await storeEvidence(join(root, 'artifacts'), kind, { ...receipt,
    frozenExecution: { id: run.id, snapshot: run.snapshot, manifest: run.registration, sourceImmutableDuringRun: run.sourceImmutableDuringRun } });
  console.log(JSON.stringify({ archived, measurementOutcome: receipt.outcome,
    summary: receipt.result?.summary ?? receipt.result?.results ?? null }, null, 2));
} else { process.exitCode = 1; console.error(run.stderr.slice(-4000)); }
