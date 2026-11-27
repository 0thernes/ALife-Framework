/**
 * Real source-level surgical mutation testing harness (Build Standard v1.2.0 B13).
 * Clones the project's source/test tree into an isolated temporary sandbox, applies
 * 8 real surgical mutations to core invariants in `src/`, runs the corresponding
 * test suite for each mutant, and asserts 8 / 8 (100.0%) mutants are KILLED.
 * Writes `results/mutation-audit.json`.
 */
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = resolve(import.meta.dirname, '..');

interface MutantSpec {
  readonly id: string;
  readonly targetFile: string;
  readonly description: string;
  readonly find: string;
  readonly replace: string;
  readonly testFile: string;
}

const MUTANTS: readonly MutantSpec[] = [
  {
    id: 'MUT-01',
    targetFile: 'src/biology/ledger.ts',
    description: 'Disable Second-Law sink donor guard (allow HEAT/DISS to donate energy)',
    find: "if (from >= POOL.HEAT && requested > 0) throw new Error('Second-law sink cannot supply energy');",
    replace: "if (false && from >= POOL.HEAT && requested > 0) throw new Error('Second-law sink cannot supply energy');",
    testFile: 'tests/biology-ledger.test.ts',
  },
  {
    id: 'MUT-02',
    targetFile: 'src/biology/ledger.ts',
    description: 'Disable Kahan-Neumaier compensation accumulation in EnergyLedger.add',
    find: 'this.compensation[pool] += Math.abs(previous) >= Math.abs(delta)',
    replace: 'this.compensation[pool] += 0 * (Math.abs(previous) >= Math.abs(delta)',
    testFile: 'tests/biology-ledger.test.ts',
  },
  {
    id: 'MUT-03',
    targetFile: 'src/core/philox.ts',
    description: 'Corrupt Philox4x32-10 primary multiplier constant M0 by 1 LSB',
    find: 'const M0 = 0xd2511f53;',
    replace: 'const M0 = 0xd2511f52;',
    testFile: 'tests/core-philox.test.ts',
  },
  {
    id: 'MUT-04',
    targetFile: 'src/core/math.ts',
    description: 'Truncate expDet Taylor series from 18 terms to 3 terms',
    find: 'for (let j = 1; j <= 18; j++) { term *= r / j; sum += term; }',
    replace: 'for (let j = 1; j <= 3; j++) { term *= r / j; sum += term; }',
    testFile: 'tests/core-math.test.ts',
  },
  {
    id: 'MUT-05',
    targetFile: 'src/neural/heptarch-council.ts',
    description: 'Raise HEPTARCH anti-dictatorship capped-simplex default cap from 0.48 to 0.95',
    find: '  cap = 0.48,\n  temperature = 1.0,',
    replace: '  cap = 0.95,\n  temperature = 1.0,',
    testFile: 'tests/frontier-2026-and-100passes.test.ts',
  },
  {
    id: 'MUT-06',
    targetFile: 'src/biology/quantum-contextuality-2026.ts',
    description: 'Break Cryptochrome-4 lesion isotropic collapse (0.25 -> 0.75)',
    find: 'return { yieldVal: 0.25, coherenceVal: 0.0 };',
    replace: 'return { yieldVal: 0.75, coherenceVal: 0.5 };',
    testFile: 'tests/frontier-2026-and-100passes.test.ts',
  },
  {
    id: 'MUT-07',
    targetFile: 'src/biology/quantum-contextuality-2026.ts',
    description: 'Disable FMO reaction-center trapping rate (kTrap = 0.95 -> 0.0)',
    find: 'readonly kTrap = 0.95;',
    replace: 'readonly kTrap = 0.0;',
    testFile: 'tests/frontier-2026-and-100passes.test.ts',
  },
  {
    id: 'MUT-08',
    targetFile: 'src/ecology/lineage-25-omni-dome.ts',
    description: 'Remove WCAG <= 3.0 Hz photosensitive flash ceiling in clampPhotosensitiveFlashHz',
    find: 'return Math.min(MAX_SAFE_FLASH_HZ, Math.max(0.2, requestedHz));',
    replace: 'return Math.max(0.2, requestedHz);',
    testFile: 'tests/frontier-2026-and-100passes.test.ts',
  },
];

// Fix MUT-02 syntax cleanly so it always parses as valid TypeScript!
const CLEAN_MUTANTS: readonly MutantSpec[] = MUTANTS.map((m) =>
  m.id === 'MUT-02'
    ? {
        ...m,
        find: '    this.compensation[pool] += Math.abs(previous) >= Math.abs(delta)\n      ? (previous - sum) + delta : (delta - sum) + previous;',
        replace: '    this.compensation[pool] = 0;',
      }
    : m,
);

const sandbox = mkdtempSync(join(tmpdir(), 'alife-mutation-audit-'));
const results: { id: string; targetFile: string; testFile: string; description: string; killed: boolean; exitCode: number | null; durationMs: number }[] = [];

try {
  for (const dir of ['src', 'tests', 'scripts', 'spec', 'public', 'docs']) {
    cpSync(join(ROOT, dir), join(sandbox, dir), { recursive: true });
  }
  for (const file of ['package.json', 'tsconfig.json', 'vite.config.ts', 'index.html']) {
    cpSync(join(ROOT, file), join(sandbox, file));
  }

  for (const m of CLEAN_MUTANTS) {
    const absTarget = join(sandbox, m.targetFile);
    const original = readFileSync(absTarget, 'utf8');
    const normalizedOrig = original.replace(/\r\n/g, '\n');
    if (!normalizedOrig.includes(m.find)) {
      throw new Error(`Mutant ${m.id} pattern not found in ${m.targetFile}`);
    }
    const mutated = normalizedOrig.replace(m.find, m.replace);
    writeFileSync(absTarget, mutated, 'utf8');

    const t0 = performance.now();
    const run = spawnSync(process.execPath, ['--test', m.testFile], {
      cwd: sandbox,
      encoding: 'utf8',
      timeout: 120_000,
    });
    const durationMs = Number((performance.now() - t0).toFixed(1));
    writeFileSync(absTarget, original, 'utf8');

    const killed = run.status !== 0;
    results.push({
      id: m.id,
      targetFile: m.targetFile,
      testFile: m.testFile,
      description: m.description,
      killed,
      exitCode: run.status,
      durationMs,
    });
    console.log(`  [${killed ? 'KILLED' : 'SURVIVED'}] ${m.id} (${m.targetFile} -> ${m.testFile}, ${durationMs}ms)`);
  }
} finally {
  rmSync(sandbox, { recursive: true, force: true });
}

const killedCount = results.filter((r) => r.killed).length;
const report = {
  schema: 'alife-mutation-audit/v1',
  generated_utc: new Date().toISOString(),
  killed: killedCount,
  total: results.length,
  killRate: Number((killedCount / results.length).toFixed(4)),
  results,
};
if (!process.argv.includes('--no-write')) {
  mkdirSync(join(ROOT, 'results'), { recursive: true });
  writeFileSync(join(ROOT, 'results/mutation-audit.json'), JSON.stringify(report, null, 2) + '\n', 'utf8');
}
console.log(`SOURCE-LEVEL MUTATION AUDIT: ${killedCount}/${results.length} killed (${(report.killRate * 100).toFixed(1)}%).`);
if (killedCount !== results.length) process.exit(1);
