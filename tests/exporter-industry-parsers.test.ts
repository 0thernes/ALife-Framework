import test from 'node:test';
import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { spawnSync } from 'node:child_process';
import { exportLosslessShardedDataset } from '../src/export/sharded-exporter.ts';

function resolveUvBinary(): string | null {
  const candidates = [
    process.env.UV_BIN,
    path.join(os.homedir(), '.local', 'bin', process.platform === 'win32' ? 'uv.exe' : 'uv'),
    'uv',
  ].filter((x): x is string => Boolean(x));

  for (const bin of candidates) {
    const check = spawnSync(bin, ['--version'], { encoding: 'utf8' });
    if (check.status === 0) return bin;
  }
  return null;
}

test('Grade-A Industry Binary Format Compliance: 2,500+ rows verified with 0-ULP IEEE-754 Float64 bit equality in PyArrow, h5py, NumPy, DuckDB, and OpenPyXL', () => {
  const rows = 2_505; // Deliberately > 2,000 to falsify any silent row-truncation shortcut!
  const cols = ['tick', 'energy_kj', 'atp_pool', 'extreme_ieee754'];
  const c0 = new Float64Array(rows);
  const c1 = new Float64Array(rows);
  const c2 = new Float64Array(rows);
  const c3 = new Float64Array(rows);

  const specials = [
    5e-324, // min positive subnormal
    2.2250738585072014e-308, // min normal
    1.0 - Number.EPSILON / 2,
    1.0 + Number.EPSILON,
    -0.0009876543210987654,
    3.141592653589793,
    1.7976931348623157e+100,
    0.0,
  ];

  for (let r = 0; r < rows; r++) {
    c0[r] = r * 50;
    c1[r] = 1.0 + r * 1e-9;
    c2[r] = 0.08 * Math.cos(r * 0.01);
    c3[r] = specials[r % specials.length]! + (r >= specials.length ? r * 1e-12 : 0);
  }
  const data = [c0, c1, c2, c3];

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'alife-industry-export-'));
  try {
    for (const fmt of ['parquet', 'hdf5', 'npz', 'duckdb', 'csv', 'xlsx'] as const) {
      const bundle = exportLosslessShardedDataset('probe', fmt, cols, data);
      assert.equal(bundle.shards.length, 1);
      assert.equal(bundle.shards[0]!.rowCount, rows);
      fs.writeFileSync(path.join(tmpDir, bundle.shards[0]!.filename), bundle.shards[0]!.bytes);
    }

    fs.writeFileSync(
      path.join(tmpDir, 'expected.json'),
      JSON.stringify({
        columns: cols,
        data: {
          tick: Array.from(c0, x => String(x)),
          energy_kj: Array.from(c1, x => String(x)),
          atp_pool: Array.from(c2, x => String(x)),
          extreme_ieee754: Array.from(c3, x => String(x)),
        },
      }),
      'utf8',
    );

    const uvBin = resolveUvBinary();
    assert.ok(uvBin, 'uv binary must be available to run external Python industry parsers');
    const scriptPath = path.resolve(import.meta.dirname, '..', 'scripts', 'verify-binary-exports.py');
    const proc = spawnSync(
      uvBin,
      [
        'run',
        '--with', 'numpy',
        '--with', 'pyarrow',
        '--with', 'h5py',
        '--with', 'duckdb',
        '--with', 'openpyxl',
        'python',
        scriptPath,
        tmpDir,
      ],
      { encoding: 'utf8', timeout: 60_000 },
    );

    assert.equal(
      proc.status,
      0,
      `External industry parser check failed:\nSTDOUT: ${proc.stdout}\nSTDERR: ${proc.stderr}`,
    );
    const parsed = JSON.parse(proc.stdout.trim()) as { verified: boolean; rows: number };
    assert.equal(parsed.verified, true);
    assert.equal(parsed.rows, rows);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
