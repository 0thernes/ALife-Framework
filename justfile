# ALife-Framework v3.0.0 Task Runner (Build Standard v1.2.0 — A31, B01)
# No recipe installs git hooks or creates blocking gates.

set shell := ["bash", "-cu"]
set windows-shell := ["pwsh", "-NoLogo", "-NoProfile", "-Command"]

# List all available recipes
default:
    @just --list

# Install pinned Node dependencies cleanly
setup:
    npm ci

# Typecheck and build production bundle
build:
    npm run build

# Run full TypeScript unit, integration, and verification-ladder test suites
test:
    npm test

# Report-only static analysis, AST determinism scan, and Rust clippy check
lint:
    npm run lint

# Run honest multi-iteration benchmarks and append results/bench-history.csv
bench:
    npm run bench

# Run standalone quickstart example
run:
    npm run example

# Audit repository structure and completion against Build Standard v1.2.0
audit:
    pwsh scripts/Audit-Repo.ps1 -Path .

# Run Pure Lean 4.35.0 formal proof build, axiom audit, and independent leanchecker replay
lean:
    cd lean && lake build && lake env lean ALifeProofs/VerifyAxioms.lean && lake env leanchecker --fresh ALifeProofs

# Run 1,000-check indexed hardening audit (Cycle 3 strict)
harden:
    npm run harden:3x1000

# Verify SHA-256 data and release manifests
verify-data:
    node scripts/verify-manifests.ts

# End-to-end clean-clone reproduction of headline verification, Lean, and integrity artifacts
reproduce:
    npm run check
    npm test
    npm run scan
    npm run build
    npm run headless
    npm run verify:release
    npm run audit:scope
    npm run audit:science
    npm run passes:100
    npm run audit:axioms
    npm run harden:3x1000

# Prepare release checksums and verify release gates
release:
    npm run verify:release
    node scripts/verify-manifests.ts

# Remove disposable local build caches (keeps tracked sources & frozen paper artifacts)
clean:
    node -e "for (const p of ['dist','artifacts','paper/build','test-results','playwright-report']) { require('fs').rmSync(p, {recursive:true, force:true}); }"
