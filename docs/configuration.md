# Configuration & Environment Reference (`docs/configuration.md`)

All core simulations, unit tests, Lean builds, and hardening checks run **100% offline with zero required environment variables or secrets** (Build Standard v1.2.0 `A33`). Optional overrides are listed below and mirrored in `.env.example`.

| Variable | Type | Default | Required | Effect |
| --- | --- | --- | --- | --- |
| `ALIFE_PORT` | integer | `56173` | No | Local HTTP port for Vite dev/preview server (`127.0.0.1:56173`). |
| `UV_BIN` | file path | auto (`~/.local/bin/uv`, `PATH`) | No | Path to `uv` binary used by `scripts/audit-scientific-integrity.ts` (`Invariant 6`) to invoke external Python parsers (`pyarrow`, `h5py`, `duckdb`, `numpy`, `openpyxl`). |
| `ELAN_BIN` | directory path | `~/.elan/bin` | No | Directory containing `lean`, `lake`, and `leanchecker` (`v4.35.0`). |
| `TECTONIC_BIN` | file path | `~/.local/bin/tectonic` | No | Path to Tectonic `0.17.0` compiler for rebuilding `paper/main.tex`. |

## CLI Flags (Key Scripts)

- `node scripts/hardening-3x1000.ts --cycle <1|2|3> [--out <path>] [--strict]`: Runs the 1,000-check indexed hardening audit; `--strict` exits non-zero if any check fails.
- `node scripts/benchmark-v3.ts [--runs <n>]`: Executes warmed benchmark runs (default `7`) and records median + IQR in `results/bench-history.csv`.
