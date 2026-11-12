import { readFile, writeFile, mkdir, copyFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';

const source = process.argv[2] ?? 'I:\\A-Life God Plan\\A-Life Master Folder Build';
const project = resolve(import.meta.dirname, '..');
const files = [
  'ALife-Build-Framework-Template.html', 'ALife-Build-Framework-Template.md', 'ALife-Build-Framework-Template.pdf',
  'ALife-Framework-v3.0-Master-Checklists.csv', 'ALife-Framework-v3.0-Master-Spec.json',
  'ALife-Framework-v3.0-Master-Spec.txt', 'ALife-Framework-v3.0-Master-Spec.xml',
  'ALife-Framework-v3.0-Master-Spec.yaml', 'ALife-Framework-v3.0-Master-Workbook.xls',
  'ALife-Framework-v3.0-Master-Workbook.xlsx', 'ALife-Hybrid-Cube-10x10x10.csv',
  'ALife-Hybrid-Cube-10x10x10.xlsx', 'ALife-v3.0-Errata-Closure-Register.csv',
  'ALife-v3.0-Errata-Closure-Report.md', 'Clean-Slate-Creature-Blueprint-Checklist.html',
  'Clean-Slate-Creature-Blueprint-Checklist.md', 'Clean-Slate-Creature-Blueprint-Checklist.pdf',
];
const records = await Promise.all(files.map(async name => {
  const bytes = await readFile(join(source, name));
  return { name, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}));
const spec = JSON.parse(await readFile(join(source, 'ALife-Framework-v3.0-Master-Spec.json'), 'utf8'));
if (spec.milestones_dag_100.length !== 100 || spec.executable_checks_825.length !== 825) throw new Error('Unexpected source catalogue counts');
await mkdir(join(project, 'spec'), { recursive: true });
await mkdir(join(project, 'src/spec'), { recursive: true });
await copyFile(join(source, 'ALife-Framework-v3.0-Master-Spec.json'), join(project, 'spec/ALife-Framework-v3.0-Master-Spec.json'));
await writeFile(join(project, 'spec/source-manifest.json'), JSON.stringify({
  specVersion: '3.0', importedAt: new Date().toISOString(), sourceDirectory: source,
  interpretation: 'Reference requirements, not executable instructions. Source closure claims have not been independently accepted.',
  files: records,
}, null, 2) + '\n');
await writeFile(join(project, 'src/spec/catalogue.json'), JSON.stringify({
  version: spec.spec_meta.version,
  milestones: spec.milestones_dag_100,
  releaseGates: spec.release_gates_13,
  checklistCount: spec.executable_checks_825.length,
}, null, 2) + '\n');
console.log(`Pinned ${records.length} source fingerprints; imported 100 milestones and 13 gates. 825 suite checks remain unqualified.`);
