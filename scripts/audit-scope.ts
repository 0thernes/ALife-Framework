import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { resolve, join, relative, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { buildScopeIndex, bindScope } from '../src/spec/scope.ts';
import type { Json, EvidenceBinding } from '../src/spec/scope.ts';

const root = resolve(import.meta.dirname, '..');
const specificationBytes = await readFile(join(root, 'spec/ALife-Framework-v3.0-Master-Spec.json'));
const specification = JSON.parse(specificationBytes.toString('utf8')) as Json;
const records = buildScopeIndex(specification);
const bindings = JSON.parse(await readFile(join(root, 'spec/implementation-map.json'), 'utf8')) as EvidenceBinding[];
const supplementalBindings = JSON.parse(await readFile(join(root, 'spec/supplemental-implementation-map.json'), 'utf8')) as EvidenceBinding[];
for (const binding of [...bindings, ...supplementalBindings]) {
  for (const file of [...binding.implementation, ...binding.tests]) {
    const full = resolve(root, file), within = relative(root, full);
    if (within.startsWith('..') || isAbsolute(within) || !(await stat(full)).isFile()) throw new Error(`Evidence path is not a project file: ${file}`);
  }
}
const items = bindScope(records, bindings);
const supplemental = JSON.parse(await readFile(join(root, 'docs/SOURCE-SUPPLEMENTAL-SCOPE.json'), 'utf8'));
if (supplemental.schema !== 'alife-source-supplemental-scope/v1' || !Array.isArray(supplemental.records) ||
    new Set(supplemental.records.map((record: { id: string }) => record.id)).size !== supplemental.records.length ||
    supplemental.records.some((record: { acceptance: string }) => record.acceptance !== 'unverified')) throw new Error('Invalid supplemental source register');
const supplementalItems = bindScope(buildScopeIndex({ diagram_supplements: Object.fromEntries(
  supplemental.records.map((record: { id: string }) => [record.id, record]),
) } as Json), supplementalBindings);
const manifest = JSON.parse(await readFile(join(root, 'spec/source-manifest.json'), 'utf8'));
const importedSpecDigest = createHash('sha256').update(specificationBytes).digest('hex');
const expectedImportedDigest = manifest.files.find((entry: { name: string }) => entry.name === 'ALife-Framework-v3.0-Master-Spec.json')?.sha256;
if (importedSpecDigest !== expectedImportedDigest) throw new Error('Imported canonical specification differs from its pinned source fingerprint');
const sourceChecks = await Promise.all(manifest.files.map(async (entry: { name: string; sha256: string; bytes: number }) => {
  const bytes = await readFile(join(manifest.sourceDirectory, entry.name));
  const sha256 = createHash('sha256').update(bytes).digest('hex');
  return { name: entry.name, matches: sha256 === entry.sha256 && bytes.length === entry.bytes, observedSha256: sha256 };
}));
const groups: Record<string, { items: number; mapped: number; accepted: number }> = {};
for (const item of items) {
  const g = groups[item.group] ??= { items: 0, mapped: 0, accepted: 0 };
  ++g.items; if (item.implementation) ++g.mapped;
}
const artifact = { schema: 'alife-scope-audit/v1', generatedAt: new Date().toISOString(),
  sourceSha256: createHash('sha256').update(specificationBytes).digest('hex'),
  interpretation: 'Complete structural indexing of the JSON source, not proof that prose has been semantically atomized or that cross-format meaning is equivalent. All reference documents remain in scope.',
  summary: { sourceFiles: sourceChecks.length, unchangedSourceFiles: sourceChecks.filter((s: { matches: boolean }) => s.matches).length,
    sourceRecords: items.length, sourceLeaves: items.reduce((n, row) => n + row.leafPointers.length, 0), supplementalRecords: supplemental.records.length,
    packageSemanticCoverageExhaustive: false, implementationBindings: bindings.length, supplementalImplementationBindings: supplementalBindings.length, acceptedRequirements: 0 },
  groups, sourceChecks, items, supplemental, supplementalItems,
};
await mkdir(join(root, 'artifacts'), { recursive: true });
await writeFile(join(root, 'artifacts/scope-audit.json'), JSON.stringify(artifact, null, 2) + '\n');
const table = Object.entries(groups).map(([name, value]) => `| ${name} | ${value.items} | ${value.mapped} | ${value.accepted} |`).join('\n');
await writeFile(join(root, 'artifacts/scope-audit.md'), `# Full source scope register\n\nGenerated ${artifact.generatedAt}.\n\n${artifact.interpretation}\n\nAll ${artifact.summary.sourceLeaves} JSON leaves occur exactly once in ${items.length} source records. ${bindings.length} records have implementation/test links; links alone do not qualify an acceptance criterion. ${artifact.summary.unchangedSourceFiles}/${sourceChecks.length} supplied files match the imported fingerprints.\n\n| Source group | Records | Code/test mappings | Accepted |\n| --- | ---: | ---: | ---: |\n${table}\n\nThe JSON audit includes the full source text, exact JSON pointer and explicit implementation limitations for every record. Formal acceptance remains unverified until scoped, revision-bound evidence has been inspected.\n`);
console.log(JSON.stringify({ ...artifact.summary, groups }, null, 2));
if (sourceChecks.some((s: { matches: boolean }) => !s.matches)) process.exitCode = 1;
