# Upgrading & Deprecation Policy

## Deprecation Policy (A41)

- Public TypeScript APIs, `.alifebin` snapshot schemas, and CLI scripts follow Semantic Versioning (`VERSION`).
- Any breaking removal or signature change is announced at least one minor version in advance with `@deprecated` JSDoc annotations and documented here with before/after examples.

## Upgrading from `0.1.0` to `3.0.0`

### 1. Package Version & Dual Licensing
- `package.json` version is unified with `VERSION` (`3.0.0`) and now explicitly declares `"license": "Apache-2.0"` (`LICENSE-CODE`), while documentation, white paper, and figures are licensed `CC-BY-4.0` (`LICENSE`).

### 2. Dev / Preview Port Unification
- Older `README.md` prose referenced port `55173`; the actual Vite port since `0.1.0` is `56173` (`http://127.0.0.1:56173`). Update any local bookmarks or scripts to `56173`.

### 3. Deterministic Math Exports (`src/core/math.ts`)
- Use `logDet` and `pow2Det` (the actual exported names in `src/core/math.ts`), not the stale `lnDet` / `powDet` names that previously appeared in `README.md`.
  ```ts
  // Before (stale README prose):
  // import { lnDet, powDet } from './src/core/math.ts';
  // After (canonical exports):
  import { logDet, pow2Det } from './src/core/math.ts';
  ```

### 4. New Verification & Hardening Commands
- Added `npm run lint`, `npm run audit:axioms`, `npm run harden:3x1000`, `npm run bench`, and `npm run example`, plus one-word `just` recipes in `justfile`.
