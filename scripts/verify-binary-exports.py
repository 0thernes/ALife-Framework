"""External Industry-Parser Verification for ALife v3.0 Sharded Exporter.

Validates that .parquet, .h5, .npz, .duckdb.sql, .csv, and .xlsx files emitted by
src/export/sharded-exporter.ts are 100% compliant with official binary standards
and round-trip with 0-ULP IEEE-754 Float64 equality in:
- Apache Arrow / PyArrow (pyarrow.parquet)
- HDF Group HDF5 (h5py)
- NumPy (numpy.load + zipfile.testzip CRC-32 check)
- DuckDB (duckdb SQL engine)
- ECMA-376 OpenXML Excel (openpyxl + stdlib zipfile.testzip)
"""
import csv
import json
import sys
import zipfile
from pathlib import Path

import duckdb
import h5py
import numpy as np
import openpyxl
import pyarrow.parquet as pq


def assert_bit_exact_f64(actual: np.ndarray, expected: np.ndarray, label: str) -> None:
    if actual.shape != expected.shape:
        raise AssertionError(f"{label}: shape mismatch {actual.shape} != {expected.shape}")
    act_bits = actual.astype("<f8").view("<u8")
    exp_bits = expected.astype("<f8").view("<u8")
    diffs = np.nonzero(act_bits != exp_bits)[0]
    if len(diffs) > 0:
        idx = int(diffs[0])
        raise AssertionError(
            f"{label}: IEEE-754 bit mismatch at row {idx}: actual={actual[idx]!r} (0x{act_bits[idx]:016x}) != expected={expected[idx]!r} (0x{exp_bits[idx]:016x})"
        )


def main() -> None:
    export_dir = Path(sys.argv[1])
    manifest = json.loads((export_dir / "expected.json").read_text(encoding="utf-8"))
    col_names: list[str] = manifest["columns"]
    expected_cols = {
        name: np.array([float(x) for x in manifest["data"][name]], dtype="<f8")
        for name in col_names
    }
    expected_rows = len(next(iter(expected_cols.values())))

    # 1. Apache Parquet via PyArrow
    pq_table = pq.read_table(export_dir / "probe.parquet")
    assert pq_table.column_names == col_names, f"Parquet columns {pq_table.column_names} != {col_names}"
    assert pq_table.num_rows == expected_rows
    for name in col_names:
        arr = pq_table.column(name).to_numpy(zero_copy_only=False)
        assert_bit_exact_f64(arr, expected_cols[name], f"Parquet[{name}]")

    # 2. HDF5 via h5py
    with h5py.File(export_dir / "probe.h5", "r") as hf:
        assert sorted(hf.keys()) == sorted(col_names), f"HDF5 keys {list(hf.keys())} != {col_names}"
        for name in col_names:
            arr = hf[name][:]
            assert_bit_exact_f64(arr, expected_cols[name], f"HDF5[{name}]")

    # 3. NPZ via zipfile.testzip() CRC-32 + numpy.load()
    with zipfile.ZipFile(export_dir / "probe.npz", "r") as zf:
        bad_crc = zf.testzip()
        assert bad_crc is None, f"NPZ CRC-32 check failed on {bad_crc}"
    with np.load(export_dir / "probe.npz", allow_pickle=False) as npz:
        assert sorted(npz.files) == sorted(col_names), f"NPZ files {npz.files} != {col_names}"
        for name in col_names:
            assert_bit_exact_f64(npz[name], expected_cols[name], f"NPZ[{name}]")

    # 4. DuckDB SQL via real DuckDB engine
    con = duckdb.connect(":memory:")
    sql_script = (export_dir / "probe.duckdb.sql").read_text(encoding="utf-8")
    con.execute(sql_script)
    res = con.execute("SELECT * FROM probe").fetchnumpy()
    for name in col_names:
        assert_bit_exact_f64(np.asarray(res[name], dtype="<f8"), expected_cols[name], f"DuckDB[{name}]")
    con.close()

    # 5. CSV
    with (export_dir / "probe.csv").open("r", encoding="utf-8", newline="") as cf:
        reader = list(csv.reader(cf))
        assert reader[0] == col_names
        assert len(reader) - 1 == expected_rows
        for c_idx, name in enumerate(col_names):
            arr = np.array([float(row[c_idx]) for row in reader[1:]], dtype="<f8")
            assert_bit_exact_f64(arr, expected_cols[name], f"CSV[{name}]")

    # 6. ECMA-376 OpenXML .xlsx via zipfile CRC-32 + openpyxl (verifying > 2,000 rows without truncation!)
    xlsx_path = export_dir / "probe.xlsx"
    with zipfile.ZipFile(xlsx_path, "r") as zf:
        bad_crc = zf.testzip()
        assert bad_crc is None, f"XLSX CRC-32 check failed on {bad_crc}"
    wb = openpyxl.load_workbook(xlsx_path, read_only=True, data_only=True)
    ws = wb.active
    xlsx_rows = list(ws.iter_rows(values_only=True))
    wb.close()
    assert list(xlsx_rows[0]) == col_names, f"XLSX header {xlsx_rows[0]} != {col_names}"
    assert len(xlsx_rows) - 1 == expected_rows, f"XLSX row count {len(xlsx_rows) - 1} != {expected_rows} (truncation check!)"
    for c_idx, name in enumerate(col_names):
        arr = np.array([float(row[c_idx]) for row in xlsx_rows[1:]], dtype="<f8")
        assert_bit_exact_f64(arr, expected_cols[name], f"XLSX[{name}]")

    print(
        json.dumps(
            {
                "verified": True,
                "rows": expected_rows,
                "columns": col_names,
                "parsers": {
                    "parquet": "pyarrow.parquet (0-ULP Float64 exact)",
                    "hdf5": "h5py (0-ULP Float64 exact)",
                    "npz": "numpy.load + zipfile CRC-32 (0-ULP Float64 exact)",
                    "duckdb": "duckdb SQL engine (0-ULP Float64 exact)",
                    "csv": "python csv + IEEE-754 float64 (0-ULP Float64 exact)",
                    "xlsx": "openpyxl + zipfile CRC-32 (0-ULP Float64 exact, zero truncation)",
                },
            }
        )
    )


if __name__ == "__main__":
    main()
