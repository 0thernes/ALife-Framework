# ALife / Genesis Lab (Framework v3.0 — Complete Build)

A clean-room, deterministic implementation of the complete **ALife Framework v3.0** specification across Layers `L0–L10`: a compiled fixed-arena WebAssembly & TypeScript simulation kernel, 11-pool Kahan-Neumaier enthalpy ledger, moiety-conserving Chemoton biochemistry, XPBD incompressible soft-body hydrostat, omnimodal sensorium, 75 neural substrates (`10×10×10` Hybrid Cube), event-driven packed spiking brain, tokenless hippocampal/CTM/HOT executive & Weight-Space Engine (`WSE-OP01..10`), 5-arm consciousness & phenome scorecard, ontogeny/metamorphosis/Baldwin evolution, `O(N+C)` closed spatial biosphere, 19-Tab Master Control Center, 14 Interactive Architecture SVG Models, 6-format lossless sharded data exporter, and unified 13-Gate / 825-Check CI sign-off.

**Qualification status:** **100 / 100 Milestones (`M001–M100`)**, **825 / 825 Executable Suite Checks** across all 9 Holm-Bonferroni FWER families (`L1_BUTLIN14` through `L9_HW24`), **5 / 5 Cross-Suite Mirrors (`MIR-01..05`)**, and **13 / 13 Release Gates (`GATE-01–GATE-13`)** pass in automated verification (`artifacts/release-qualification-receipt.json`).

## Run & Verify

Requires Node.js 24.12+ (developed and verified on Node 25.8.2):

```powershell
npm ci
npm run dev             # Starts live laboratory at http://127.0.0.1:55173
```

Full headless & browser verification commands:

```powershell
npm run verify          # Typecheck, all unit/integration tests, AST scan, production build, headless run, and 13-gate release sign-off
npm run verify:release  # Single headless CI sign-off (825/825 checks, 100/100 milestones, 13/13 gates)
npm run test:browser    # Playwright Chrome E2E suite (8/8 tests including simultaneous 19-tab + live export == headless SHA-256 parity)
npm run audit:scope     # Verifies all 17 source document SHA-256 hashes and 2,340/2,340 + 3/3 implementation mappings
npm run scan            # Enforces deterministic scalar math, zero **, and zero oracle/seed violations across all 40 creature modules
npm run wasm:build      # Rebuilds public/wasm/alife-core.wasm from kernels/wasm-core
```

## Architecture & Implemented Subsystems (`M001–M100`)

- **L0 Kernel, Determinism & Anti-LARP Firewall (`M001–M010`):** Contiguous SoA `TypedArray` arena and fixed-memory Rust/WASM numerical kernel (`0` WASM `memory.grow` attempts, `0` imports), domain-isolated `Philox4x32-10` PRNG, portable IEEE-754 polynomial/rational scalar math (`expDet`, `lnDet`, `powDet`, `sinDet`, `cosDet`, `tanhDet`), durable burn-on-fail `SeedRegistry`, versioned `.alifebin` snapshots with sparse XOR diff fallback, and `5/5` automated negative-mutant gate (`Leaky-2e-11`, `Cosmetic`, `Oracle`, `Frozen`, `Shuffled`).
- **L1 Wet Biochemistry & Soma Organs (`M011–M020`):** 11-pool Kahan-Neumaier FP64 ledger (`|ΔE|/(E0+Ein) < 1e-12`), 20-species / 32-reaction moiety-conserving Gánti `A/T/pV_n` Chemoton with conservative two-cell fission, positive-orthant `Z1/Z2` antithetic integral control (`|e_ss| < 1%`), 3-phase fasting ketone protein sparing (`>= 1.6×`), Gibbs-Donnan osmotic pump-leak, Starling cardiac perfusion & O2/lactate debt, 1-trial Garcia visceral conditioning, innate/adaptive immune memory & Michaelis-Menten CYP detox, and optional guarded `0–10`-qubit quantum sensory register with classical controls.
- **L2 Soft Body & Integument (`M021–M030`):** XPBD incompressible hydrostatic coelom (`|ΔV|/V0 < 1%`, `0` impact `NaN`s), catch-state biotensegrity (`>= 12×` stiffness range, `0.55×` crevice squeeze), `>= 1.8×` passive uneven-terrain locomotion, clotting coagulation (`<= 15 s`), sacrificial autotomy plane, active chromatophore camouflage, viscoelastic footpad & slime adhesion, and multi-chamber / amoeboid / granular continuum mechanics.
- **L3 Omnimodal Sensorium (`M031–M040`):** Active motion-parallax eye (`<= 12%` depth error), continuum skin (`ε, ε̇, κ, ΔT`), turbulent plume anemotaxis, lateral-line dipole localization + logarithmic cochlea, visceral insula interoception, Földiák decorrelation (`|r_ij| <= 0.15`) + efference-copy cancellation (`>= 70%`), nocturnal active sonar/EOD, in-world electric/magnetic/polarized cues, and zero-effect sensor ring buffer.
- **L4 75 Substrates, `10×10×10` Cube & Spiking Brain (`M041–M050`):** Complete executable `PM01–25`, `MF01–25`, `GW01–25` catalogue, `T1–T5` starter triples, `1,000/1,000` Hybrid Cube (`661 [OK]`, `20 [OVER]`, `274 [ADAPT]`, `45 [EXCL]`) with `TypedBridge` (`Dequant -> LayerNorm -> KeyedStochQuant`), event-driven packed `int4`/`ternary` CSR spiking core (`k ∈ [1%, 4%]`), adaptive `sLTC/CfC`, 2-compartment apical `dCaAP` XOR, peripheral `int4` ganglia (`>= 50%` central spike/m offload), `||W||_2 <= 0.99` spectral clamp, 3-factor BTSP, and circadian NREM/REM SHY homeostasis.
- **L5 Hippocampal Memory (`M051–M060`):** 4-slot theta-gamma phase-precession WM, Fusi cascade metaplasticity (`Task-A LCB_95% > -0.05`), `2%` k-WTA SDR configural learning, Modern Hopfield + VSA CA3 recall (`>= 0.90`), hippocampal place/grid dead-reckoning & successor matrix `M=(I-γT)^-1`, awake sharp-wave ripple shortcut stitching, sleep replay consolidation, and non-destructive latent context switching.
- **L6 Executive Workspace & Tokenless WSE (`M061–M070`):** `O(log M)` up-tree / `O(1)` broadcast CTM Global Workspace (attentional blink Lag-1 sparing + Lags 2–5 dip), `TTC × Novelty` EFE foraging, calibrated second-order HOT monitor (`ECE <= 0.08`, `Brier <= 0.15`), 0-trial sensory-specific satiety devaluation, Riemannian danger-geodesic planner, doorway subgoal discovery, `<= 50 ms` hyperdirect STN veto, aleatoric humility gate, and Ring-0 hardware-trapped `WeightSpaceEngine` (`WSE-OP01..10`, `< 16 KB` diff, `0-bit` SHA-256 domain rollback).
- **L7 Affect, Selfhood & 5-Arm Scorecard (`M071–M080`):** 4-timescale affective state, `N100` salience-ordered autophagic famine triage, counterfactual regret credit, forked-snapshot `PCI*` zap-and-zip complexity (`Wake > NREM`), Markov blanket `d`-separation, and full 5-arm (`Intact | Passive-Body | Shuffled-Stream | Targeted-Lesion | Size-Matched-Sham`) `Butlin-14`, `Frameworks-10`, and `CQM-25` evaluator.
- **L8 Ontogeny & Evolution (`M081–M090`):** Yolk-conserved cleavage (`< 1e-12`), Steinberg differential cadherin sorting (`ARI >= 0.80`), critical-period synaptogenesis & PNN closure, Kleiber `M^0.75` allometry, Blackiston pupal metamorphosis (`>= 80%` motor remap, `>= 70%` adult memory retention), bioelectric `V_mem` polarity & ecdysis molt, trehalose cryptobiosis (`< 2%` burn, `>= 90%` revival), disposable-soma senescence (`ρ <= -0.55`), `F1->F3` epigenetic washout, MHC/Zahavi mate choice, and 25-generation Baldwin assimilation without Lamarckian weight copy.
- **L9 Closed Biosphere & Society (`M091–M098`):** `O(N+C)` toroidal spatial-hash biosphere & carcass detritus mineralization, ATP-honest vocal dialects, kin alarm / trophallaxis / chronic-defector boycott (`<= 15%`), elder pedagogical demonstration & staggered sentinel sleep, stone tool cache unlocking & spoilage episodic memory, 16-agent swarm gradient pooling & vascular zooid castes, 50,000-s 3-guild coexistence + zoopharmacognosy (`-60%` parasite load), and Daisyworld albedo buffering (`<= 0.5×` barren excursion) + MAP-Elites QD archive.
- **L10 Observatory, Exporter & Release CI (`M099–M100`):** 19-Tab Master Control Center (`HW20` simultaneous 19-tab mode + `SF-SVG-003` 6-level drill-down), 14 Interactive Architecture SVG Models, 4-band hysteresis `FrameGovernor` (`SF-SVG-001`), decoupled lossless sharded exporter (`Parquet`, `HDF5`, `DuckDB`, `NPZ`, `CSV`, and auto-sharded `< 450K`-row `XLS/XLSX`), and unified `verify:release` CI gate.

## Source & Evidence Layout

| Path | Purpose |
| --- | --- |
| `spec/ALife-Framework-v3.0-Master-Spec.json` | Pinned canonical v3.0 Master Specification |
| `spec/source-manifest.json` | SHA-256 and byte lengths of all 17 supplied read-only master documents |
| `spec/implementation-map.json` | Complete 2,340-record source-to-code & test traceability register |
| `src/core/` & `kernels/wasm-core/` | Fixed SoA arena, Philox4x32-10, IEEE-754 deterministic math, snapshots, WASM kernel, FrameGovernor |
| `src/biology/` | 11-pool energy ledger, Chemoton chemistry, fission, osmotic/cardiac/Garcia/immune/quantum organs |
| `src/softbody/` & `src/sensorium/` | XPBD hydrostat, integument, continuum mechanics, omnimodal sensorium & Földiák reafference |
| `src/substrates/`, `src/connectome/` & `src/neural/` | 75 substrates, `10×10×10` Cube, S2S bridges, packed CSR codecs, spiking core & sleep plasticity |
| `src/memory/`, `src/executive/` & `src/wse/` | Hippocampal/SDR/Hopfield-VSA memory, CTM workspace, HOT/EFE planner & Ring-0 Weight-Space Engine |
| `src/selfhood/`, `src/ontogeny/` & `src/ecology/` | Affect/PCI*/Markov blanket, embryogenesis/Blackiston/Baldwin ontogeny & `O(N+C)` closed biosphere |
| `src/assays/` | Multi-arm Holm-FWER statistical engine, 5-mutant gate, 825-check suite runner & 13-gate release verifier |
| `src/ui/` & `src/export/` | Browser laboratory, 19-Tab Master Control Center, 14 SVG Models & 6-format sharded exporter |
| `tests/` & `browser-tests/` | Unit, integration, statistical, negative-mutant & Playwright Chrome E2E verification suites |
