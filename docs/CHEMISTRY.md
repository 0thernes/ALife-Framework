# Explicit conserved-moiety chemoton network

`src/biology/chemistry.ts` replaces the first prototype's three scalar growth laws with 20 explicit species and 32 stoichiometric reactions. It runs inside `Metabolism.step()`, shares the canonical physiology arena, spends the existing ATP account, contributes to tissue and detritus energy, controls chemical viability, and survives checkpoint replay. The network is therefore part of the organism trajectory rather than an isolated demonstration.

The organizational source is Gánti's coupling of autocatalytic metabolism, template growth, and membrane production: [Gánti, 1975, *Organization of chemical reactions into dividing and metabolizing units: the chemotons*](https://pubmed.ncbi.nlm.nih.gov/1156666/), with the reaction organization also described in [Fernando and Di Paolo, *The Chemoton: A Model for the Origin of Long RNA Templates*](https://ezequieldipaolo.net/wp-content/uploads/2019/09/chemoton.pdf). The implementation, numeric rates, conserved-moiety assignments, energy coefficients, and finite-resource environment here are original synthetic modeling choices. They are not a fitted model of actual prebiotic molecules or a claim to reproduce all of Gánti's kinetics.

## Reaction and conservation contract

The metabolic cycle is:

```text
X + A1  -> A2
A2      -> A3 + W
A3      -> A4 + V
A4      -> A5 + T_prime
A5      -> 2 A1
```

Its net reaction is `X + A1 -> 2 A1 + V + T_prime + W`: one new autocatalytic unit, one template precursor, one membrane precursor, and one waste unit per completed cycle. Template assembly supplies the missing membrane component:

```text
V + pV8             -> pV1 + pV8 + R   (template-catalyzed initiation)
V + pV_n            -> pV_(n+1) + R    (n = 1..7)
T_prime + R         -> T               (membrane assembly)
X_external          -> X               (T-dependent transport)
each active species -> weighted W       (irreversible turnover)
```

The complete template in the initiation reaction is a catalyst and has zero net stoichiometric coefficient. Its quantity explicitly multiplies the initiation rate. A completed `pV8` becomes another active template; there is no shortcut that directly increments a reproduction counter or creates an entire polymer without consuming its monomers.

The conserved abstract-moiety weights are:

| Species | Weight per quantity unit |
| --- | ---: |
| X_external, X | 5 |
| A1, A2, A3, A4, A5 | 1, 6, 5, 3, 2 |
| T_prime, R | 1, 1 |
| T, V | 2, 2 |
| pV_n | n |
| W | 1 |

Each reaction's integer vector has exactly zero weighted sum. `REACTIONS` exports those vectors, and a test checks that equality independently of the trajectory solver. The conserved mass is the weighted sum of all 20 inventories, including the finite external precursor stock and retained waste. A second check compares it against initial moieties plus explicit imports minus exports, with relative tolerance `1e-12`. Current runtime chemistry is closed to material imports/exports; the accounting slots remain zero.

This establishes conservation of **one declared abstract moiety**, not separate carbon, hydrogen, oxygen, nitrogen, charge, or solvent mass. The physiology's gut/blood/store pools remain energy accounts. Precursor material and metabolic fuel are separate resources in this model. Whole-body elemental accounting remains additional work.

## Energy coupling

Each activated structural moiety holds 0.01 kJ inside `E_tissue`. Activation of one five-moiety X therefore transfers 0.05 kJ from `E_atp` to `E_tissue`, plus 0.0002 kJ from ATP to physical heat. Membrane assembly and each polymerization step dissipate an additional 0.0002 kJ per reaction extent. Internal rearrangements preserve structural enthalpy. Waste-producing and turnover reactions transfer the corresponding structural energy from tissue to detritus. No reaction draws from heat or numerical damping.

The energy-valued `BIO.A`, `BIO.T`, and `BIO.V` fields are now derived caches of the active species inventories: autocatalytic intermediates; membrane lipid plus its two precursors; and free monomer plus polymer chains. Their sum is the chemical subinventory of tissue, not extra energy. Protein catabolism protects those inventories. Checkpoint validation rejects a cache/species mismatch or a chemical inventory larger than tissue.

On mortality, intracellular precursor and every active species move to retained waste. Chemical tissue energy enters detritus before the remaining organism energy is drained. External precursor remains external. Mass is not erased by death.

## Numerical method and declared rates

The runtime uses a bounded reaction-extent update. Before executing a reaction, it limits its extent against **every** consumed species and the required ATP/tissue debit. Species updates then apply the same extent to the entire stoichiometric vector. First-order metabolic transitions and turnover use positive implicit depletion; multi-reactant assembly uses bounded conservative extents. This is a first-order operator split, not an unconditional stiff-network accuracy guarantee.

Metabolic reactions advance in reverse pathway order so newly formed intermediates do not traverse the full cycle in one step. Polymer extension likewise visits lengths 7 down to 1 before initiating new strands. Fixed ordering is part of snapshot schema 2 and the deterministic runtime contract.

The declared synthetic parameters are: precursor transport maximum 0.005 units/s; activation coefficient 0.006/s; intermediate transition coefficients 0.5/s; membrane assembly coefficient 0.5/s; polymer initiation coefficient 0.006/s; extension coefficient 0.5/s; turnover 0.0006/s except free V at 0.0003/s. Rate formulas also contain positive substrate saturation and product inhibition. `dt` must be finite and in `(0, 1]` seconds. The ordinary integrated chemistry interval is 0.05 seconds.

## Causal coupling and reproductive scope

- The autocatalytic knockout blocks X activation; existing intermediates may finish before flux disappears.
- The membrane knockout blocks `T_prime + R -> T`; products accumulate, template condensation is inhibited by R, and membrane turnover reduces precursor transport.
- The template knockout blocks initiation and elongation; V accumulates and inhibits its producing metabolic transition, while the membrane loses its R supply.

`Chemistry.ready` requires an alive organism, A1 at least 1.8, membrane T at least 0.9, complete pV8 at least 0.25, at least 0.125 newly completed templates, and at least 0.001 kJ ATP reserved for fission. These thresholds ensure sufficient template/material for two viable halves in this synthetic model. They do **not** create a daughter, debit fission work, partition body geometry, or establish sustained generational reproduction. `CHEM.READY` is the value held at the last chemistry step; consumers requiring current eligibility should use the getter.

An actual conserving two-cell operation is now implemented separately in [FISSION.md](FISSION.md), together with a finite-resource practice pilot. The operation resets completed-copy extent for the next cell cycle and pays the fission cost; readiness by itself still does not count as a division. Repeated-generation survival/division assays and protected validation remain necessary before full M011 acceptance. The network engineering test additionally confirms that an explicitly fueled intact network reaches readiness while the three knockouts do not. That construction test is not a powered statistical claim of `delta >= 0.8` across held-out environments.

## State layout and evidence

All mutable chemical state lives in `bio[28..57]`: 20 species in slots 28–47; mass baseline/import/export in 48–50; transport/autocatalysis/membrane/polymer rates in 51–54; completed-copy extent for the current cell cycle in 55; held readiness in 56; chemistry version in 57. Fission reserves slots 58–59 for division count and generation. There is no hidden mutable solver state. Snapshot schema 2 rejects pre-chemistry schema-1 snapshots.

`tests/biology-chemistry.test.ts` checks exact integer reaction conservation, 10,000 steps across varied positive time intervals, nonnegative inventories, independent energy and material closure, template progression, three process knockouts, energy starvation, checkpoint-array replay, mortality conservation, and rejection of forged mass/cache/version state. The broader metabolism and simulation suites exercise the same live network.
