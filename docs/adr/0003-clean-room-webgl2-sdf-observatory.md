# ADR 0003: Clean-Room WebGL2 GLSL ES 3.00 SDF Observatory Without External 3D Engines

- **Status:** Accepted
- **Date:** 2026-11-25

## Context

Visualizing the 25-species 3-stratum Omni-Dome (`Terrestrial`, `Aquatics`, `Exosphere`) with scientific fidelity requires real-time spatial clarity without bloating `package.json`, pulling in third-party WebGL engine black boxes (`Three.js`, `Babylon.js`), or hiding simulation bugs behind cosmetic meshes (`GATE-12`).

## Decision

1. Implement a self-contained, zero-dependency WebGL2 GLSL ES 3.00 procedural signed-distance-field (SDF) raymarcher (`src/ui/aaa-dome-shader-engine.ts`) driven directly by live `OmniBiomeDomeWorld` agent coordinates, energy pools, weather, and landmarks.
2. Provide an automatic deterministic Canvas2D fallback when WebGL2 is unavailable (e.g., headless CI or software renderers).
3. Enforce WCAG 2.2 AA safety: hard `<= 3.0 Hz` photosensitive flash clamp (formally proved in Lean `HeptarchSimplex.clampFlashMilliHz_le_3000`), `prefers-reduced-motion`, `:focus-visible`, and zero external 3D asset binaries (`GATE-12`).

## Alternatives Considered

- *Three.js / Babylon.js with `.glb` models:* Rejected because external 3D asset pipelines violate `GATE-12` clean-room auditability and risk cosmetic theater disconnected from simulation physics.

## Consequences

- Zero runtime npm dependencies (`package.json` `dependencies` is empty), crisp procedural visuals verified by Playwright E2E tests (`10/10`), and instant deterministic fallback on headless runners.
