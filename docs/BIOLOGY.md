# Energy accounting and reduced metabolism

This physiology module supplies conservative energy accounting and reduced regulatory mechanisms for M004, M008, and M011–M015. It now includes an integrated explicit chemical network with a conserved abstract-moiety ledger, described in [CHEMISTRY.md](CHEMISTRY.md). Passing the engineering tests does not qualify those entire milestones. The eleven energy accounts conserve **enthalpy in kJ**, and the separate chemical model conserves one declared abstract material moiety; neither establishes whole-body elemental mass conservation. Biological parameters below are original illustrative choices rather than fitted animal measurements.

## State and energy boundary

`EnergyLedger` binds eleven `Float64` pool values, eleven Neumaier corrections, and eight metadata values supplied by the contiguous arena. Every transfer is debited from an available source and credited to a destination. Heat and numerical damping can receive energy but cannot donate it. Explicit imports/exports are separately compensated. The initial state contains exactly 1 kJ:

| Pool | Initial kJ |
| --- | ---: |
| Patch | 0.50 |
| Gut | 0.04 |
| Blood | 0.04 |
| Stores | 0.15 |
| ATP | 0.02 |
| Tissue | 0.25 |
| Kinetic, elastic, detritus, heat, numerical damping | 0 |

The relative residual is `abs(totalPools + cumulativeExports - baseline - cumulativeImports) / (baseline + cumulativeImports)`. A zero baseline and zero total have zero residual; energy appearing in a zero-energy system gives an infinite residual and fails validation. This denominator includes all explicitly imported energy; the supplied specification alternates between solar-only and all-input denominators. No solar source is implemented in this slice.

The eight metadata slots are baseline (0), imports/correction (1/2), exports/correction (3/4), recorded heat/damping high-water marks (5/6), and initialization marker (7). Legitimate sink credits update the high-water marks; validation only reads state. All physiology lives in the 64-slot `bio` view. Constructor binding and save/load do not reinitialize those arrays. Scalars held outside the arrays are immutable references or fixed parameters; replay does not depend on hidden mutable class state.

Restore validation rejects negative baselines, negative compensated external totals, invalid sink histories, nonfinite/overflowing closure denominators, invalid physiological flags and ranges, and A/T/V or glycogen inventories exceeding their parent energy accounts. Dead states must have zero organism energy and zero active fluxes. Both `EnergyLedger.assertValid()` and `Metabolism.assertValid()` are read-only; validating a checkpoint cannot change its trajectory state.

Normal-step arithmetic uses scalar values and existing typed arrays. Buffer stability is tested; zero managed-heap allocation still needs an appropriate allocation profiler and is not inferred from net heap change. Observer adapter methods may allocate.

## Implemented physiological couplings

**Digestion.** Substrate is gut enthalpy under a fixed illustrative lumen-volume conversion. `Vmax = 0.002 kJ/s`, `Km = 0.02 kJ`, with an ATP inhibition factor `1 / (1 + E_atp/0.03)`. The implicit depletion equation `S_next = S_old - dt * Vmax * S_next/(Km + S_next)` is solved using a cancellation-resistant positive quadratic root. The actual transfer is bounded by both available substrate and `Vmax*dt`. This is a chosen saturating reduced law, not a verified quasi-steady-state reduction for a particular real organism. The literature describes the conditions and limitations of such reductions: [Eilertsen and Schnell, 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7337988/).

**ATP and explicit chemistry.** Blood-to-ATP conversion uses an illustrative 65% energy yield; 35% enters physical heat. Basal ATP consumption becomes heat. The integrated 20-species chemistry tracks a five-intermediate autocatalytic cycle, lipid precursor/assembly, eight template-length bins, finite precursor stock, and waste. Each reaction conserves a declared abstract moiety; ATP pays for activation and assembly. `BIO.A/T/V` cache chemical enthalpy **inside** tissue rather than counting additional energy. Chemical viability affects mortality. Complete templates and material inventory determine reproductive eligibility, while actual fission and repeated-generation qualification remain open. See [the reaction, energy, and numerical contracts](CHEMISTRY.md).

**Fasting.** A glycogen subinventory is part of the stores pool. After contact intake stops, reserve use progresses through glycogen, lipid access with a filtered ketone proxy, and protein catabolism. Stores-to-blood transfers spend real stored energy; proteolysis debits tissue without consuming the protected A/T/V subinventories. The ketogenesis lesion changes access to lipid reserves and therefore changes the balance of stored fuel and tissue use. This is a reduced regulatory model: insulin, fatty-acid concentrations, beta-hydroxybutyrate molecular kinetics, and the claimed 1.6× sparing target are not established.

**Antithetic controller.** The nonnegative rails receive `setpoint*dt` and `blood*dt`, then undergo a common implicit mass-action annihilation with coefficient 2. Their difference integrates blood error with zero dilution. A proportional term plus rail difference commands conservative stores/blood transfers with finite actuator limits. The default setpoint is 0.04 kJ; the multiplier for basal demand lives in `BIO.BASAL_MULTIPLIER`. The rail structure is inspired by [Briat, Gupta and Khammash, 2016](https://www.sciencedirect.com/science/article/pii/S2405471216300400). The guarantees for the published mathematical setting do not automatically apply to this finite-reserve, saturating model. The M014 sustained disturbance and seasonal-rheostasis assays remain open.

**Satiation and anticipation.** Gut stretch, uptake-linked CCK proxy, and reserve-linked leptin proxy are filtered on 0.3-, 10-, and 60-second timescales. Their weighted sum reduces ingestion drive. A filtered blood slope produces a finite TTC sentinel of 1,000,000 seconds when blood is not falling; a finite low TTC increases drive. An environmental contact flag determines whether intake can transfer patch energy. This is an internal intake controller, not locomotion or spatial foraging. The less-than-2% hypoglycemia target and paired-lesion assays remain open.

**Mortality.** Sustained ATP/blood collapse, exhausted tissue, or low A/T/V inventories accumulates damage. At 15 seconds of accumulated damage, mortality irreversibly transfers remaining gut, blood, stores, ATP, tissue, kinetic, and elastic energy into detritus. Dead physiology cannot restart when food returns. This is a declared phenomenological viability rule.

## Typed adapter and lesion scope

`OrganAdapter` exposes parts, couplings, state read/write, stimulation, lesion, sham, and metrics. Its exact unit tags and bounds reject mismatched units, NaN, infinity, and read-only writes. Independent structural and lesion masks use `structuralMask & lesionMask`; restoring an assay lesion does not restore a structurally pruned connection. The adapter is a runtime contract within trusted code, not hardware protection against arbitrary same-process writes.

The generic adapter's `shamLesion()` is a handling-only sham. A true size-matched lesion on a matched noncritical anatomical target requires an assay-specific part map and is still open. The current physiological lesion toggles remove specific modeled processes; they are useful engineering interventions, not a complete preregistered causal inference protocol.

## Evidence and remaining acceptance work

`tests/biology-*.test.ts` exercises 10,000 conservative chemistry steps, compensated sub-ULP accumulation, explicit imports/exports, sink reversal rejection, gross and `2e-11` leak rejection, 100×Km digestion shocks, causal process lesions, reserve-phase transitions, irreversible death, adapter guards, mask separation, and array-only resume equality.

Remaining physiology qualification work includes experimentally calibrated chemistry, whole-body elemental mass accounting, quantitative paired survival/division assays, power and multiplicity control, comparative metabolic controls, dilution and actuator-limit analysis, spatial foraging, timestep-error qualification, and allocation profiling. No biological effect-size or release gate is marked passed by these engineering tests.
