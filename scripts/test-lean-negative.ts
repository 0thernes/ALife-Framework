/**
 * Standalone negative Lean 4.35.0 kernel & axiom tamper rejection test (Playbook v1.3 #12, Build Standard B06).
 * Copies `lean/` into an isolated temp directory, injects (1) a `sorry` into `PalomarSolution.lean`
 * and (2) an unauthorized custom `axiom` into `PalomarSolution.lean`, and asserts both are detected/rejected
 * by `VerifyAxioms.lean` and (when `--with-comparator` is passed on Linux) by `lake comparator --paranoid`.
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(import.meta.dirname, '..');
const withComparator = process.argv.includes('--with-comparator');

function resolveLake(): string {
  const leanDir = join(ROOT, 'lean');
  const candidates = [
    join(homedir(), '.elan', 'bin', process.platform === 'win32' ? 'lake.exe' : 'lake'),
    'lake',
  ];
  for (const cand of candidates) {
    if (cand === 'lake' || existsSync(cand)) {
      const probe = spawnSync(cand, ['--version'], { cwd: leanDir, encoding: 'utf8' });
      if (probe.status === 0) return cand;
    }
  }
  throw new Error('lake binary not found on PATH or ~/.elan/bin');
}

const lakeBin = resolveLake();
const elanBin = join(homedir(), '.elan', 'bin');
const env = { ...process.env, PATH: `${elanBin}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH ?? ''}` };

function runTamperCase(label: string, mutate: (src: string) => string, expectedAxiomPattern: RegExp): void {
  const work = mkdtempSync(join(tmpdir(), 'alife-lean-neg-'));
  try {
    cpSync(join(ROOT, 'lean'), work, {
      recursive: true,
      filter: (src) => !src.includes('.lake'),
    });
    const solPath = join(work, 'PalomarSolution.lean');
    const orig = readFileSync(solPath, 'utf8');
    const mutated = mutate(orig);
    if (mutated === orig) throw new Error(`Tamper mutation for ${label} had no effect`);
    writeFileSync(solPath, mutated, 'utf8');

    const build = spawnSync(lakeBin, ['build', 'PalomarSolution'], { cwd: work, encoding: 'utf8', env, timeout: 180_000 });
    const verify = spawnSync(lakeBin, ['env', 'lean', 'ALifeProofs/VerifyAxioms.lean'], { cwd: work, encoding: 'utf8', env, timeout: 120_000 });
    const combined = `${build.stdout}\n${build.stderr}\n${verify.stdout}\n${verify.stderr}`;
    const detected = build.status !== 0 || verify.status !== 0 || expectedAxiomPattern.test(combined);
    if (!detected) {
      throw new Error(`FAIL [${label}]: tampered PalomarSolution was NOT rejected or flagged by VerifyAxioms!`);
    }
    if (withComparator && build.status === 0) {
      spawnSync(lakeBin, ['build', 'PalomarChallenge'], { cwd: work, encoding: 'utf8', env, timeout: 120_000 });
      const cmp = spawnSync(lakeBin, ['comparator', '--config', 'comparator.json', '--paranoid'], { cwd: work, encoding: 'utf8', env, timeout: 240_000 });
      if (cmp.status === 0) {
        throw new Error(`FAIL [${label}]: 6-kernel lake comparator WRONGLY ACCEPTED tampered PalomarSolution!`);
      }
    }
    console.log(`PASS [${label}]: tampered proof cleanly caught (${withComparator ? 'VerifyAxioms + 6-kernel comparator' : 'VerifyAxioms'}).`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

runTamperCase(
  'sorry-injection',
  (src) => src.replace('ALifeProofs.Solution.m1_ledger_conservation', 'by sorry'),
  /sorryAx|uses `sorry`/,
);

runTamperCase(
  'custom-axiom-injection',
  (src) => src.replace(
    'public theorem m1_ledger_conservation : M1_LedgerConservation :=\n  ALifeProofs.Solution.m1_ledger_conservation',
    'axiom forged_m1 : M1_LedgerConservation\n\npublic theorem m1_ledger_conservation : M1_LedgerConservation :=\n  forged_m1',
  ),
  /forged_m1|error/,
);

console.log('ALL NEGATIVE LEAN KERNEL TAMPER TESTS PASSED (2/2 rejected).');
