# Operations, Integrity Backups & Offsite Repo Mirror (`docs/operations.md`)

Documents archival integrity, cryptographic manifest verification, and offsite repository backup procedures for `ALife-Framework v3.0.0` (Build Standard v1.2.0 `A35`, `B39`).

## 1. Persistent Data & State Model

`ALife-Framework` is an offline-first simulation, proof, and research repository with **no database write server**. Persistent artifacts consist of:
- Canonical specification JSONs (`spec/*.json`, pinned by `spec/source-manifest.json` & `data/MANIFEST.sha256`).
- Frozen white paper & arXiv tarball (`paper/dist/Donahue_2026_alife_framework_v3.pdf`, `paper/dist/arxiv_submission.tar.gz`), compiled WASM kernel (`public/wasm/alife-core.wasm`), and Lean axiom printout (`results/lean_axioms.txt`), pinned by `CHECKSUMS.sha256`.

Verify all pinned SHA-256 digests locally at any time:
```bash
node scripts/verify-manifests.ts
```

## 2. Offsite Repository Mirror & Git Bundle Policy (`A35`)

To prevent single-host account-lockout or drive-failure data loss:
1. **Primary Remote:** `https://github.com/0thernes/ALife-Framework` (direct commits to `main`).
2. **Master Archive Registration:** Frozen PDF, SHA-256 digests, and pinned commit hash are registered in `Z:\[Vibe Coded (AI)]\ANTIGRAVITY\0thernes-research-archive` (`https://github.com/0thernes/0thernes-research-archive`).
3. **Offline Bundle Procedure (run on each major release):**
   ```powershell
   git bundle create ..\ALife-Framework-v3.0.0-20261125.bundle --all
   git bundle verify ..\ALife-Framework-v3.0.0-20261125.bundle
   ```
   Copy verified bundles to external archival storage (`I:\All GH Repos\`) alongside periodic Software Heritage `save.softwareheritage.org` snapshots after public push.
