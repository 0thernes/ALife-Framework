import { readFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
import { evaluateFamily, familyDefinitionFromSource } from '../src/assays/family-evaluation.ts';
import type { FamilyPlan, ItemObservation, SourceChecklistItem } from '../src/assays/family-evaluation.ts';
import { storeEvidence } from './evidence-store.ts';

const [planFile, observationsFile, ...extra] = process.argv.slice(2);
if (!planFile || !observationsFile || extra.length) throw new Error('Usage: node scripts/evaluate-family.ts PLAN.json OBSERVATIONS.json');
const root = resolve(import.meta.dirname, '..');
const [planBytes, observationBytes, sourceBytes, manifestBytes] = await Promise.all([
  readFile(resolve(planFile)), readFile(resolve(observationsFile)),
  readFile(join(root, 'spec/ALife-Framework-v3.0-Master-Spec.json')), readFile(join(root, 'spec/source-manifest.json')),
]);
const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
const sourceSha256 = sha(sourceBytes);
const manifest = JSON.parse(manifestBytes.toString('utf8'));
if (manifest.files.find((f: { name: string }) => f.name === 'ALife-Framework-v3.0-Master-Spec.json')?.sha256 !== sourceSha256) {
  throw new Error('Specification bytes differ from the imported source manifest');
}
const plan = JSON.parse(planBytes.toString('utf8')) as FamilyPlan;
const observations = JSON.parse(observationBytes.toString('utf8')) as ItemObservation[];
const source = JSON.parse(sourceBytes.toString('utf8')) as { executable_checks_825: SourceChecklistItem[] };
const definition = familyDefinitionFromSource(source.executable_checks_825, sourceSha256, plan.id);
const evaluation = evaluateFamily(definition, plan, observations);
const report = {
  schema: 'alife-family-evaluation/v1', generatedAt: new Date().toISOString(),
  environment: { node: process.version, platform: process.platform, architecture: process.arch },
  inputs: { planFileSha256: sha(planBytes), observationFileSha256: sha(observationBytes), sourceSha256 },
  interpretation: 'Retrospective supplied-data analysis. This command does not establish prospective registration, verify power artifacts or consume protected seeds.',
  definition, plan, observations, evaluation,
};
const archived = await storeEvidence(join(root, 'artifacts'), 'family-evaluation', report);
console.log(JSON.stringify({ archived, family: plan.id, familySize: evaluation.familySize, status: evaluation.status, qualificationGranted: false }, null, 2));
if (evaluation.status !== 'criteria-met') process.exitCode = 2;
