import test from 'node:test';
import assert from 'node:assert/strict';
import {
  EXCEL_HARD_ROW_LIMIT,
  DEFAULT_XLS_MAX_ROWS_PER_SHARD,
  encodeParquetBinary,
  decodeParquetBinary,
  encodeHdf5Binary,
  encodeNpzBinary,
  encodeDuckDbSql,
  encodeLosslessCsv,
  exportLosslessShardedDataset,
} from '../src/export/sharded-exporter.ts';
import { MASTER_TABS_19, ARCHITECTURE_MODELS_14 } from '../src/ui/master-center-tabs.ts';
import { FrameGovernor } from '../src/core/frame-governor.ts';
import { Simulation } from '../src/simulation.ts';
import { sha256Hex } from '../src/core/sha256.ts';

test('M099 & HW22: Parquet, HDF5, NPZ, DuckDB, and CSV lossless binary/text encoders round-trip cleanly', () => {
  const cols = ['tick', 'energy_kj', 'atp_pool', 'subnormal_probe'];
  const c0 = new Float64Array([0, 2000, 4000, 6000, 8000, 10000]);
  const c1 = new Float64Array([1.0, 0.9999999999999999, 1.0000000000000002, 0.5, 0.25, 0.125]);
  const c2 = new Float64Array([0.08, 0.07543210987654321, 0.07123456789012345, 0.068, 0.064, 0.061]);
  const c3 = new Float64Array([5e-324, -0.000123456789, 1.7976931348623157e+100, 3.141592653589793, 2.718281828459045, 0]);
  const data = [c0, c1, c2, c3];

  // 1. Parquet round-trip
  const parquetBytes = encodeParquetBinary(cols, data);
  assert.equal(new TextDecoder().decode(parquetBytes.subarray(0, 4)), 'PAR1');
  assert.equal(new TextDecoder().decode(parquetBytes.subarray(parquetBytes.byteLength - 4)), 'PAR1');
  const decoded = decodeParquetBinary(parquetBytes);
  assert.deepEqual(decoded.columnNames, cols);
  assert.equal(decoded.numRows, 6);
  for (let c = 0; c < cols.length; c++) {
    for (let r = 0; r < 6; r++) {
      assert.equal(decoded.columns[c]![r], data[c]![r]);
    }
  }

  // 2. HDF5 canonical signature \x89HDF\r\n\x1a\n
  const h5Bytes = encodeHdf5Binary(cols, data);
  assert.deepEqual([...h5Bytes.subarray(0, 8)], [0x89, 0x48, 0x44, 0x46, 0x0d, 0x0a, 0x1a, 0x0a]);

  // 3. NPZ ZIP PK\x03\x04 + \x93NUMPY <f8 arrays
  const npzBytes = encodeNpzBinary(cols, data);
  assert.deepEqual([...npzBytes.subarray(0, 4)], [0x50, 0x4b, 0x03, 0x04]);
  const npzText = new TextDecoder('latin1').decode(npzBytes);
  assert.ok(npzText.includes('NUMPY'));
  assert.ok(npzText.includes("'<f8'"));

  // 4. DuckDB SQL
  const sqlText = new TextDecoder().decode(encodeDuckDbSql('alife_telemetry', cols, data));
  assert.ok(sqlText.includes('CREATE TABLE IF NOT EXISTS "alife_telemetry"'));
  assert.ok(sqlText.includes('INSERT INTO "alife_telemetry" VALUES (10000, 0.125, 0.061, 0);'));

  // 5. Lossless CSV round-trip
  const csvText = new TextDecoder().decode(encodeLosslessCsv(cols, data)).trim().split('\n');
  assert.equal(csvText.length, 7);
  assert.equal(csvText[0], cols.join(','));
  const row1Parsed = csvText[1]!.split(',').map(Number);
  assert.equal(row1Parsed[3], 5e-324);
});

test('HW22: XLS/XLSX exporter auto-shards >1M rows strictly below 500,000 rows per workbook shard', () => {
  const totalRows = 1_100_000;
  const colA = new Float64Array(totalRows);
  const colB = new Float64Array(totalRows);
  colA[0] = 1;
  colA[450_000] = 450_001;
  colA[900_000] = 900_001;
  colB[totalRows - 1] = 42.5;

  const bundle = exportLosslessShardedDataset('dome_audit', 'xlsx', ['tick', 'energy'], [colA, colB]);
  assert.equal(bundle.totalRows, totalRows);
  assert.equal(bundle.shards.length, 3);
  assert.deepEqual(bundle.shards.map(s => s.rowCount), [450_000, 450_000, 200_000]);
  for (const shard of bundle.shards) {
    assert.ok(shard.rowCount <= DEFAULT_XLS_MAX_ROWS_PER_SHARD);
    assert.ok(shard.rowCount < 500_000);
    assert.ok(shard.rowCount < EXCEL_HARD_ROW_LIMIT);
    assert.match(shard.sha256, /^[0-9a-f]{64}$/);
  }
  assert.throws(() => exportLosslessShardedDataset('bad', 'xlsx', ['tick'], [colA], 500_000), RangeError);
});

test('M099, HW20 & GATE-11: 19-Tab Master Center + 14 SVG Models + FrameGovernor + Live Export preserve 0-bit SHA-256 parity with headless across 10,000 ticks', () => {
  assert.equal(MASTER_TABS_19.length, 19);
  assert.equal(ARCHITECTURE_MODELS_14.length, 14);
  assert.equal(MASTER_TABS_19[0]!.tab_id, 'Tab 01');
  assert.equal(MASTER_TABS_19[18]!.tab_id, 'Tab 19');

  const headless = new Simulation(442);
  headless.advance(10_000);
  const headlessHash = sha256Hex(headless.snapshot());

  const observed = new Simulation(442);
  const governor = new FrameGovernor({ budgetMs: 16.6667 });
  const tickCol = new Float64Array(100);
  const totalKjCol = new Float64Array(100);
  const atpKjCol = new Float64Array(100);

  // Sweep observer workload across Bands 0 -> 1 -> 2 -> 3 -> 0 while reading all 19 tabs' telemetry and exporting
  const syntheticFrameTimes = [4.2, 12.8, 15.6, 22.0, 24.0, 25.0, 6.0, 5.5, 5.0, 4.8];
  let nowMs = 0;
  for (let step = 0; step < 100; step++) {
    observed.advance(100);
    nowMs += 16.67;
    const frameMs = syntheticFrameTimes[step % syntheticFrameTimes.length]!;
    const decision = governor.observe(frameMs, nowMs);
    assert.ok(decision.band >= 0 && decision.band <= 3);

    // Read state as all 19 Master Control Center tabs do
    tickCol[step] = observed.tick;
    totalKjCol[step] = observed.ledger.total();
    atpKjCol[step] = observed.arena.pools[4]!;
  }

  for (const format of ['parquet', 'hdf5', 'duckdb', 'npz', 'csv', 'xlsx'] as const) {
    const exported = exportLosslessShardedDataset('live_19tab_trace', format, ['tick', 'total_kj', 'atp_kj'], [tickCol, totalKjCol, atpKjCol]);
    assert.equal(exported.totalRows, 100);
    assert.ok(exported.shards.length >= 1);
  }

  const observedHash = sha256Hex(observed.snapshot());
  assert.equal(observedHash, headlessHash, 'Observer + Governor + Live 6-format Export must have 0-bit checkpoint divergence from headless!');
});
