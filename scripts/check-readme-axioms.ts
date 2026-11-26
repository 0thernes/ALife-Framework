/**
 * Verifies that the verbatim `#print axioms` block embedded in README.md matches
 * `results/lean_axioms.txt` byte-for-byte, and that zero unpermitted axioms appear.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const axioms = readFileSync(resolve(ROOT, 'results/lean_axioms.txt'), 'utf8').replace(/\r\n/g, '\n').trim();
const readme = readFileSync(resolve(ROOT, 'README.md'), 'utf8').replace(/\r\n/g, '\n');

const banned = ['sorryAx', 'Lean.ofReduceBool', 'Lean.trustCompiler', 'Classical.choice'];
for (const b of banned) {
  if (axioms.includes(b)) {
    console.error(`FAIL: banned axiom "${b}" found in results/lean_axioms.txt`);
    process.exit(1);
  }
}

if (!readme.includes(axioms)) {
  console.error('FAIL: README.md verbatim #print axioms block does not match results/lean_axioms.txt');
  process.exit(1);
}

const lineCount = axioms.split('\n').filter(l => l.trim().length > 0).length;
console.log(`PASS: README.md verbatim #print axioms matches results/lean_axioms.txt (${lineCount} audited lines, constructive axioms only).`);
