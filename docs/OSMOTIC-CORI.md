# M016 osmotic pump and Cori component

This original bounded component addresses M016, SOFT24 and SOFT25 as a deterministic assay foundation. It is not integrated into the production arena, Rust kernel, soft-body mechanics or parent mortality. No milestone, empirical effect size or release gate is qualified. All rates, concentrations, thresholds and effective enthalpies below are declared illustrative choices, not fitted biology or copied parameter tables.

`OsmoticCori(ledger, Float64Array(128))` owns two finite well-mixed compartments: a contractile cell and a bath with a lumped hepatic recycler. Amounts are mmol, water-derived volumes mL, concentrations mmol/mL, time seconds and energy kJ. `initialize()` funds the finite initial component exactly once; `step(dt, exertion, oxidativeSupply)` accepts `0<dt<=1` and normalized inputs in [0,1]. It uses at most 20 substeps of at most 50 ms. `setLesion()` selects pump, Cori or acid-transport interventions. Read-only outputs include cell pH, signed osmotic mismatch, volume, funded force fraction, lysis and conservation residuals. No random number or ambient clock is used.

The 128-float view contains 24 species amounts, 24 compensated corrections, initialization and intervention state, baselines, finite-volume state, cumulative extents and compensated energy boundary counters. Constructor-created scratch views are non-authoritative. Setup and every step calculate and validate against scratch copies of both the component and parent ledger, then commit without callbacks or allocations. Invalid input, insufficient setup funding, invalid conservation or a staging failure leaves both authoritative states unchanged. Reinitialization is rejected. Copying both component and parent views reproduces subsequent state exactly.

## Matter and charge

Each compartment contains Na+, K+, Cl−, an impermeant monovalent X− moiety, water, glucose, lactate−, ATP4−, ADP3−, HPO4²−, buffer B− and protonated buffer BH. The exported formula matrix tracks C, H, O, N, P, Na, K, Cl, buffer skeleton and impermeant-anion moieties. For example, the chosen ionic formulas are glucose C6H12O6, lactate C3H5O3−, ATP C10H12N5O13P3⁴−, ADP C10H12N5O10P2³− and HPO4²−. The buffer and X skeletons are abstract fixed moieties, not invented molecular structures. Nucleotide equivalents represent ATP/GTP energetic bookkeeping; the model does not resolve purine-base-specific metabolism.

Every actual reaction matrix row preserves all ten inventories and charge separately in each compartment, including transport. The principal reactions are:

```
Glycolysis:     glucose + 2 ADP + 2 Pi -> 2 lactate + 2 ATP + 2 water
Hydrolysis:    ATP + B- + water -> ADP + Pi + BH
Charging:      ADP + Pi + BH + funded energy -> ATP + B- + water
Cori:          2 lactate + 6 ATP + 6 water + 4 B- -> glucose + 6 ADP + 6 Pi + 4 BH
Acid export:   lactate_cell + BH_cell + B_bath -> lactate_bath + B_cell + BH_bath
```

The six Cori nucleotide equivalents represent the energetic cost of four ATP and two GTP. Cori is **carbon recycling into glucose**, not lactate oxidation to CO2. Oxidative supply here is a capacity-limited, donor-funded transfer from the parent ATP pool; it is not an oxygen molecular inventory or a respiration pathway. The source's phrase “Cori oxidation” is therefore treated as loose terminology. Human tracer experiments distinguish lactate oxidation from incorporation into glucose. [Miller et al., 2002](https://pmc.ncbi.nlm.nih.gov/articles/PMC2290635/)

Lactate does not receive a fabricated proton-production coefficient. Net glycolysis and ATP hydrolysis are separate. Hydrolysis protonates finite buffer; funded nucleotide regeneration and coupled transport handle those equivalents. This is consistent with measuring ATP synthesis and proton handling as coupled processes, rather than equating lactate concentration with acidity. [Kemp et al., 2001](https://pmc.ncbi.nlm.nih.gov/articles/PMC2278815/)

The approximate buffer readout is `pH = 7 + log10(B/BH)`, with a numerical log floor of 1e-30 mmol to keep exhausted-buffer readouts finite. It is not a complete acid-base equilibrium solver. Contractile capacity declines linearly between pH 7.2 and 6.5 and is zero below that range; actual force additionally requires funded nucleotide hydrolysis. This illustrative response is not a universal empirical muscle law. Experiments show pH and phosphate can affect force and ATP turnover, but do not establish this chosen curve. [Potma et al., 1995](https://pmc.ncbi.nlm.nih.gov/articles/PMC1236496/)

## Pump, water and lysis

The pump transports three Na outward and two K inward, with a fast outward Cl counterflux to preserve electroneutrality. That extra Cl flux is an explicit quasistatic reduction; it does not claim that the ATPase itself transports chloride. Passive NaCl and KCl pair extents relax concentration-product gradients through bounded implicit solves. This represents Donnan partitioning in an electroneutral pump-leak model with retained charge, not full membrane voltage, capacitance or spatial electro-diffusion. Pump-leak control of cell volume and substrate-dependent 3:2 cation transport have primary experimental grounding. [Tosteson and Hoffman, 1960](https://pmc.ncbi.nlm.nih.gov/articles/PMC2195084/), [Post et al., 1967](https://pubmed.ncbi.nlm.nih.gov/6033582/)

The pump pays ATP for every completed extent and stalls if the declared ideal-solution transport work would exceed its available ATP energy. Ion Gibbs availability is a stall diagnostic, not a hidden enthalpy account. Passive mixing returns no ATP, work or fictitious mixing heat. The component has no pressure-work coupling to a soft body.

Water uses a 48-iteration bounded implicit solve driven by the difference in total solute concentration. Water and all chemical donors remain finite and nonnegative. Initial cell volume is 1 mL, bath volume 10 mL; bath Na/Cl are solved to give initial electroneutrality and equal osmolarity. The precisely defined M016 comparison is `abs((Osm_cell - Osm_bath)/Osm_bath) < 0.03`; volume change is a separate measured quantity. Osmotic mismatch may be small even while a pump-disabled cell swells, so the lesion contrast also measures volume and lysis.

At 1.5× initial cell volume, the component latches lysis irreversibly, sets force to zero and retains/finalizes its material state. It does not scatter material, reset the latch, or change the parent's alive flag. Parent death propagation and rupture mechanics remain integration work.

## Energy boundary

Reference enthalpies are 1.0 kJ/mmol glucose, 0.45 lactate and 0.04 ATP; other represented species have zero reference contribution. Glycolysis releases 0.02 kJ/mmol glucose as heat while retaining two ATP; Cori releases 0.14 while consuming six ATP. The full carbohydrate loop consumes four ATP equivalents and dissipates 0.16 kJ. It cannot create free ATP.

Initialization transfers 0.055 kJ from parent STORES and 0.00012 kJ from parent ATP into explicitly held component substrate/nucleotides. Subsequent charging uses `parent.output(ATP, amount)` exactly once. Released energy returns through `parent.input(HEAT, amount)` exactly once. Component imports and exports are compensated. The parent ledger alone excludes this escrow; closed-world verification checks **parent energy plus component chemical energy**, adjusting only genuine external boundary changes. Ion amounts and component substrate cannot be spent twice by the parent's metabolism.

Initial cell Na/K/X are 0.015/0.12/0.04 mmol; cell/bath glucose are 0.005/0.05 mmol; buffer totals are 0.02/0.2 mmol at pH 7.4. Nucleotide charging is capped at 0.0005 mmol/s per compartment. Baseline pump extent is 0.0001 mmol/s; leak coefficients are derived from that declared initial pump-leak steady state. All declarations are exported in the module and recorded in the assay protocol.

## Declared fixtures and limits

`pilot-osmotic.ts` records deterministic matched pump-intact/lesion/sham cases for 3,000 seconds and rest/sprint/recovery cases of 20/10/180 seconds. The moderate sprint uses exertion 0.4 and oxidative capacity 0.5; the strong stress uses 1.0 and 0.1. Cori and acid-transport lesions are included. Failures of the pH or osmotic targets are retained in the receipt. These fixtures are not independent biological samples and have no invented seed count, p-value or power claim.

Tests cover the actual formula matrix, finite donors, conservation, setup and step rollback, repeated initialization rejection, restoration, pump/sham behavior, pH-dependent force independent of lactate amount, and a short shared-ledger coupling to actual `Metabolism`. That coupling test establishes an energetic interface, not qualified integrated physiology.

## First captured fixture result

The declared version 1 fixtures completed against unchanged captured sources in frozen execution `6457e40a-2002-4453-b5b0-34eabfe7caed`. The immutable receipt is `artifacts/history/osmotic-component/24f61ef9505eb2de3f6f57e5bc1a428146a217437383675a8d99c40cbdb5060c.json`. No rate or threshold was changed after inspecting these results.

| Fixture | Observed result | Local target interpretation |
|---|---|---|
| Intact pump, 3,000 s | Volume 0.999865 mL; maximum relative osmotic mismatch `1.23e-7`; pH 7.4 | Within the declared osmotic target; sham identical |
| Pump ATPase blocked | Lysis at 840.9 s and volume 1.500005 mL | Causal swelling/lysis outcome observed |
| Moderate sprint + recovery | Minimum pH 7.10948; lactate 0.00374282 → 0.00000459021 mmol; recovered pH 7.39978 | Declared pH floor met; costly Cori recycling observed |
| Cori lesion | Lactate remained 0.00388712 mmol; no glucose recycling; zero Cori turns | Redistribution alone does not remove lactate carbon |
| Acid-transport lesion | pH 7.04598 remained depressed through recovery | Local pH target failed with the transport path removed |
| Strong stress | Minimum pH 6.83975; end-sprint force 0.48657 for a requested 1.0; recovered pH 7.39791 | **pH target failed**; force attenuation and recovery observed |

The maximum element/moiety residual among reported endpoints was approximately `1.86e-16`. Joint parent-plus-component energy residual was zero at reported precision; component energy residual was at most approximately `1.26e-16`. The strong-stress failure is retained rather than averaged into the moderate fixture or promoted to a pass. These are deterministic component outcomes with synthetic parameters, not statistical biological evidence or an M016 qualification.
