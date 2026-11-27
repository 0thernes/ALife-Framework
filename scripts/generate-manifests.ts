/**
 * Generates deterministic SHA-256 manifests at `data/MANIFEST.sha256` and `CHECKSUMS.sha256` (B37, B39).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
mkdirSync(resolve(ROOT, 'data'), { recursive: true });

function hashLine(rel: string): string {
  const full = resolve(ROOT, rel);
  if (!existsSync(full)) throw new Error(`Missing file for SHA-256 manifest: ${rel}`);
  const digest = createHash('sha256').update(readFileSync(full)).digest('hex');
  return `${digest}  ${rel}`;
}

const dataFiles = [
  'spec/ALife-Framework-v3.0-Master-Spec.json',
  'spec/source-manifest.json',
  'spec/implementation-map.json',
  'results/paper_metrics.json',
  'results/python_oracle_report.json',
  'results/mutation-audit.json',
  'results/citation-audit.json',
  'results/bench-history.csv',
  'tests/golden/headless-summary-v3.json',
];

const releaseFiles = [
  'paper/dist/Donahue_2026_alife_framework_v3.pdf',
  'paper/dist/arxiv_submission.tar.gz',
  'public/wasm/alife-core.wasm',
  'results/lean_axioms.txt',
  'paper/figures/fig01_first_law_and_cn_closure.pdf',
  'paper/figures/fig02_enaqt_and_cry4_physics.pdf',
  'paper/figures/fig03_hundred_pass_improvements.pdf',
  'paper/figures/fig04_lineage25_strata_and_contextuality.pdf',
  'docs/media/social-preview.png',
  'docs/media/omni-dome-aaa.png',
  'docs/media/creature-world-2d.png',
];

writeFileSync(resolve(ROOT, 'data/MANIFEST.sha256'), dataFiles.map(hashLine).join('\n') + '\n', 'utf8');
writeFileSync(resolve(ROOT, 'CHECKSUMS.sha256'), releaseFiles.map(hashLine).join('\n') + '\n', 'utf8');
console.log(`Generated data/MANIFEST.sha256 (${dataFiles.length} entries) and CHECKSUMS.sha256 (${releaseFiles.length} entries).`);
