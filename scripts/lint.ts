/**
 * Report-only static analysis & linter runner (Build Standard v1.2.0 B17, B18).
 * Runs strict TypeScript check, deterministic AST scan, and optional Rust `cargo clippy`
 * on `kernels/wasm-core` without ever acting as a blocking git hook.
 */
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');

const tsc = spawnSync(process.execPath, [resolve(ROOT, 'node_modules/typescript/bin/tsc'), '--noEmit'], {
  cwd: ROOT,
  encoding: 'utf8',
});
console.log(`[lint] tsc --noEmit: status=${tsc.status}`);
if (tsc.stdout) console.log(tsc.stdout.trim());
if (tsc.stderr) console.error(tsc.stderr.trim());

const scan = spawnSync(process.execPath, ['scripts/scan.ts'], { cwd: ROOT, encoding: 'utf8' });
const scanObj = JSON.parse(scan.stdout || '{"findings":[]}') as { scope?: string[]; findings: unknown[] };
console.log(`[lint] AST determinism scan: ${scanObj.findings.length} findings across ${scanObj.scope?.length ?? 0} files`);

const cargoBin = existsSync(join(homedir(), '.cargo', 'bin', 'cargo.exe'))
  ? join(homedir(), '.cargo', 'bin', 'cargo.exe')
  : 'cargo';
// Allow `clippy::approx_constant` because kernels/wasm-core/src/math.rs intentionally freezes
// exact Cody-Waite hi/lo IEEE-754 bit patterns matching src/math/deterministic.ts to 0 ULP.
const clippy = spawnSync(
  cargoBin,
  [
    'clippy',
    '--target',
    'wasm32-unknown-unknown',
    '--manifest-path',
    'kernels/wasm-core/Cargo.toml',
    '--',
    '-A',
    'clippy::approx_constant',
  ],
  { cwd: ROOT, encoding: 'utf8' },
);
if (clippy.error) {
  console.log('[lint] cargo clippy: skipped (cargo not installed on PATH)');
} else {
  console.log(`[lint] cargo clippy (wasm32-unknown-unknown, report-only): status=${clippy.status}`);
}
if (tsc.status !== 0 || scanObj.findings.length > 0) {
  process.exitCode = 1;
}
