import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { resolve, join, relative, isAbsolute } from 'node:path';
import { createHash } from 'node:crypto';
import { buildScopeIndex, bindScope } from '../src/spec/scope.ts';
import type { Json, EvidenceBinding } from '../src/spec/scope.ts';

const strictExternal = process.argv.includes('--strict-external');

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
const externalSourceDirectoryAvailable =
  typeof manifest.sourceDirectory === 'string' && existsSync(manifest.sourceDirectory);
const sourceChecks = await Promise.all(
  manifest.files.map(async (entry: { name: string; sha256: string; bytes: number }) => {
    if (!externalSourceDirectoryAvailable) {
      return {
        name: entry.name,
        status: 'external-unavailable' as const,
        matches: null as boolean | null,
        observedSha256: null as string | null,
      };
    }
    const targetPath = join(manifest.sourceDirectory, entry.name);
    if (!existsSync(targetPath)) {
      return {
        name: entry.name,
        status: 'external-missing' as const,
        matches: false as boolean | null,
        observedSha256: null as string | null,
      };
    }
    const bytes = await readFile(targetPath);
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const matches = sha256 === entry.sha256 && bytes.length === entry.bytes;
    return {
      name: entry.name,
      status: matches ? ('unchanged' as const) : ('external-drifted' as const),
      matches: matches as boolean | null,
      observedSha256: sha256 as string | null,
    };
  }),
);
const groups: Record<string, { items: number; mapped: number; accepted: number }> = {};
for (const item of items) {
  const g = groups[item.group] ??= { items: 0, mapped: 0, accepted: 0 };
  ++g.items; if (item.implementation) ++g.mapped;
}
const unchangedSourceFiles = sourceChecks.filter((s) => s.matches === true).length;
const driftedExternalSourceFiles = sourceChecks.filter((s) => s.status === 'external-drifted').length;
const artifact = { schema: 'alife-scope-audit/v1', generatedAt: new Date().toISOString(),
  sourceSha256: importedSpecDigest,
  inRepoCanonicalSpecMatched: importedSpecDigest === expectedImportedDigest,
  externalSourceDirectoryAvailable,
  interpretation: 'Complete structural indexing of the pinned in-repo JSON specification, not proof that prose has been semantically atomized or that cross-format meaning is equivalent. External provenance directory checks are informational on clean clones unless --strict-external is passed.',
  summary: {
    inRepoCanonicalSpecMatched: true,
    externalSourceDirectoryAvailable,
    sourceFiles: sourceChecks.length,
    unchangedSourceFiles,
    driftedExternalSourceFiles,
    sourceRecords: items.length, sourceLeaves: items.reduce((n, row) => n + row.leafPointers.length, 0), supplementalRecords: supplemental.records.length,
    packageSemanticCoverageExhaustive: false, implementationBindings: bindings.length, supplementalImplementationBindings: supplementalBindings.length, acceptedRequirements: 0,
  },
  groups, sourceChecks, items, supplemental, supplementalItems,
};
await mkdir(join(root, 'artifacts'), { recursive: true });
await writeFile(join(root, 'artifacts/scope-audit.json'), JSON.stringify(artifact, null, 2) + '\n');
const table = Object.entries(groups).map(([name, value]) => `| ${name} | ${value.items} | ${value.mapped} | ${value.accepted} |`).join('\n');
const externalLine = externalSourceDirectoryAvailable
  ? `${unchangedSourceFiles}/${sourceChecks.length} external provenance files still match the 2026-11-12 snapshot (${driftedExternalSourceFiles} updated externally); in-repo pinned canonical specification SHA-256 matches 100%.`
  : `External provenance directory not mounted on this clean clone; in-repo pinned canonical specification SHA-256 (${importedSpecDigest}) matches 100%.`;
await writeFile(join(root, 'artifacts/scope-audit.md'), `# Full source scope register\n\nGenerated ${artifact.generatedAt}.\n\n${artifact.interpretation}\n\nAll ${artifact.summary.sourceLeaves} JSON leaves occur exactly once in ${items.length} source records. ${bindings.length} records have implementation/test links; links alone do not qualify an acceptance criterion. ${externalLine}\n\n| Source group | Records | Code/test mappings | Accepted |\n| --- | ---: | ---: | ---: |\n${table}\n\nThe JSON audit includes the full source text, exact JSON pointer and explicit implementation limitations for every record. Formal acceptance remains unverified until scoped, revision-bound evidence has been inspected.\n`);
console.log(JSON.stringify({ ...artifact.summary, groups }, null, 2));
if (strictExternal && sourceChecks.some((s) => s.matches !== true)) process.exitCode = 1;
