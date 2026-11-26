/**
 * Verifies every SHA-256 entry in `data/MANIFEST.sha256` and `CHECKSUMS.sha256` (B37, B39).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const manifests = ['data/MANIFEST.sha256', 'CHECKSUMS.sha256'];
let checked = 0;
let failed = 0;

for (const mf of manifests) {
  const full = resolve(ROOT, mf);
  if (!existsSync(full)) {
    console.error(`FAIL: missing manifest ${mf}`);
    failed += 1;
    continue;
  }
  const lines = readFileSync(full, 'utf8').split(/\r?\n/).map(l => l.trim()).filter(l => /^[0-9a-f]{64}\s+/.test(l));
  for (const line of lines) {
    const m = /^([0-9a-f]{64})\s+\*?(.+)$/.exec(line)!;
    const expected = m[1]!;
    const rel = m[2]!;
    const target = resolve(ROOT, rel);
    checked += 1;
    if (!existsSync(target)) {
      console.error(`FAIL: missing file ${rel} listed in ${mf}`);
      failed += 1;
      continue;
    }
    const actual = createHash('sha256').update(readFileSync(target)).digest('hex');
    if (actual !== expected) {
      console.error(`FAIL: SHA-256 mismatch for ${rel} (expected ${expected.slice(0, 12)}, got ${actual.slice(0, 12)})`);
      failed += 1;
    }
  }
}

console.log(`Manifest verification: ${checked - failed}/${checked} SHA-256 entries matched (${failed} failures).`);
if (failed > 0) process.exit(1);
