# Source format audit

This audit reads the 17 files supplied in `I:\A-Life God Plan\A-Life Master Folder Build` as reference material. It does not execute instructions embedded in them, modify the originals, accept their closure declarations, or qualify the implementation. Run `python scripts/audit-formats.py` with PyMuPDF and PyYAML installed. The run writes a detailed receipt to `artifacts/format-audit.json`, retains a content-addressed copy under `artifacts/history/format-audit/`, and extracts text and SVG labels under `artifacts/source-text/` and `artifacts/source-svg-models.json`. Unexpected failures write `artifacts/format-audit-error.json` and return a failing exit status; an earlier successful receipt is not updated on failure.

All 17 source hashes match the imported manifest. Both PDFs were text-extracted in full: 42 framework pages and 37 blueprint pages. Framework PDF pages 9 and 16 were additionally rendered and visually checked against Models 8 and 14. This is **not** a claim that this audit visually inspected all 79 pages. The two HTML files each contain 14 inline SVG models; all 14 corresponding model label sequences agree. SVG geometry, typography, accessibility and complete PDF rendering parity have not been exhaustively compared.

## What agrees

| Comparison | Observed result | Limit |
|---|---|---|
| Master checklist CSV → JSON | 825 capability rows; zero differences in six compared fields: suite, title, description, statistical gate, minimum seeds and FWER family size | The CSV also includes milestone and release rows; this is not a complete row-by-row audit of those kinds. |
| Master XLSX checklist sheet → JSON | 825 unique rows; all 12 non-ID checklist fields agree | Values are compared; presentation and spreadsheet behavior are not. |
| XML executable checklist → JSON | All 825 IDs present; eight exported fields agree | XML leaves out four checklist fields, detailed below. |
| Cube CSV, master XLSX cube sheet and standalone cube XLSX → JSON | All 1,000 IDs present; all 12 non-ID fields agree in each export | Compatibility rationales are source claims, not validated implementation capabilities. |
| Master XLS → master XLSX | Same seven sheet names and equal cell strings in every sheet | The `.xls` is SpreadsheetML XML, not legacy binary BIFF. Styles, formulas, macros and rendering are outside this comparison. |
| HTML, Markdown, TXT and PDF ID text coverage | All 825 checklist IDs appear in each full framework/blueprint representation | Finding an ID says nothing about the agreement or correctness of the surrounding requirement. |

The master workbook has `Overview_Thermo`, `Checklists_825`, `Milestones_100`, `Substrates_75_WSE`, `HybridCube_1000`, `Forensic_36_Gates_13` and `Errata_Closure_95` sheets. The script reads ZIP/XML and plain cell values directly; it does not open Excel or run document code.

## Export defects and limitations

**The delivered YAML is not parseable by a normal safe YAML loader.** Lines 850–853 use `[OK]`, `[OVER]`, `[ADAPT]` and `[EXCL]` as unquoted mapping keys. YAML interprets these as sequence keys; PyYAML raises `ConstructorError` because they are unhashable. The script records this error and performs an explicitly diagnostic, in-memory quoting of those four keys. The original remains unchanged.

Even after that repair, YAML is not structurally/type equivalent to JSON. Five differences remain: `spec_meta.version` becomes a float instead of a string; `spec_meta.date` becomes a date instead of a string; and each of the three `statistical_power_protocol.powerSizingTiers` rows is one comma-concatenated string instead of a three-element array. The latter loses the column structure of the power-sizing contract. The receipt retains the exact pointers and both values. Quoting the four keys alone is insufficient to make YAML a lossless interchange format.

**The XML is a selective export.** Its 16 top-level sections have no corresponding full sections for the JSON's clean-room borrowing register, 19 master-center tabs, statistical power protocol, six preregistration worksheet rows, nine build stages, or changelog. `Substrates` contains the precision, model, geometry and WSE groups, but not the five reference starter triples. Individual XML checklist records export eight non-ID fields and omit `suite_name`, `group`, `primary_contrast` and `control_arms`. These omissions do not invalidate the fields that match; they prevent treating XML as a complete replacement for JSON.

**The CSV supplies generic statistical metadata for milestone rows that JSON does not supply.** All 100 milestone rows have `Min_Paired_Seeds=24` and `FWER_Family_M=100`, including deterministic M001's zero-allocation profiler gate. This metadata must not silently override a milestone's explicit engineering acceptance procedure. The capability-row parity result above does not establish an evidence policy for all CSV record types.

**The errata closure matrix contains mismatched evidence pointers.** For example, the original closure report maps ALF-034's Holm/FDR terminology issue to the 11-pool thermodynamic contract (line 52), ALF-039's HOT-1/2/3 distinction to the chemoton triad (line 57), ALF-081's originality/provenance issue to release-gate export synchronization (line 99), and ALF-092's non-color cube encoding to generic audit/visual claims (line 110). This is evidence that those closure rows are unreliable cross-references, not proof that the underlying requirements remain unfixed. Inspect the owning requirement and its implementation directly. The report's line 5 claims `95/95` closures and `671/671` assertions; the named `v3_deep_audit.mjs` and its assertion receipts are not among the 17 delivered files and were not independently rerun here.

## Requirements that a JSON-only import misses

`scripts/import-spec.ts` copies the full source JSON, fingerprints all 17 files and generates a small browser catalogue. `src/spec/scope.ts` now preserves every leaf of that JSON exactly once. Neither operation imports substantive source-only diagram labels. Full coverage of JSON leaves therefore cannot establish full coverage of the supplied package.

Three concrete additions are recorded in `docs/SOURCE-SUPPLEMENTAL-SCOPE.json`, with `unverified` acceptance and no added pass credit:

| ID | Source location | Additional contract |
|---|---|---|
| SF-SVG-001 | Framework HTML Model 14, starting line 1596; framework PDF page 16; blueprint HTML Model 14, line 1485 | Step down render quality when a **5-frame EMA** exceeds the upper band; step up when a **30-frame EMA** falls below `band lower - 0.05 B`. HW21 in JSON specifies bands and 30-frame dwell but not this two-filter rule or margin. The SVG also prescribes 15 Hz charts in band 1, 5 Hz wireframe in band 2 and paused 3D draw in band 3. |
| SF-SVG-002 | Framework HTML Model 8, line 1114; framework PDF page 9; blueprint HTML Model 8, line 1067 | Each typed S2S bridge explicitly applies **Dequant → LayerNorm → KeyedStochQuant**. JSON has typed bridges and keyed rounding, but no `Dequant` or `LayerNorm` operation. The diagram associates bridges with lesion/sham/shuffle controls and ATP bus cost; those existing broad requirements remain connected to the added transformation detail. |
| SF-SVG-003 | Framework HTML Model 7, line 1030; blueprint HTML Model 7, line 985 | The control center's navigable relationship is **Population → Entity → Organ → Unit → Packed Block → Lossless Audit**. JSON describes constituent tabs but does not encode this exact linked drill-down contract. The specimen entity/unit/block numbers are illustrative identifiers, not fixed requirements. |

The governor still needs an explicit interpretation of EMA span versus dwell: the Model 14 caption says “30-frame hysteresis exit dwell,” while its bottom rule says “30-frame EMA.” These are different operations. An implementation must document its choice and exact equality behavior at band boundaries, then test transitions and unchanged canonical simulation hashes. Similarly, the S2S transform needs declared normalization axis, epsilon, clipping/scales and RNG keys before reproducibility can be claimed. The supplemental register records these open decisions rather than inventing source parameters.

There is also a first-playable wording conflict. Blueprint Markdown lines 5 and 16 equate Stages 0–2 with M001–M015, while its stage table at line 72 places M011–M020 in Stage 2. Model 1 calls the first 15 a “First Viable Hydrostat”; the explicit milestone DAG places additional soft-body work later. The explicit M001–M015 list is usable as a scoped bootstrap, but completing it must not be described as completing all of Stage 2 or the full hydrostat architecture. This source ambiguity remains visible rather than expanding milestone completion claims.

## Reading the diagrams as specifications

The Model 7 dashboard values—tick 148,200, 8.4 ms, drift `1.4e-15`, 4.8 million synapses—and the Model 6 plotted arm scores are illustrative mockups, not measurements of this repository. Model 13 explicitly labels its workload-derived 8.6× speedup illustrative and separately demands measured speedup at M005. A graphic copied into the source package is not an assay receipt.

The SVG inventory preserves all model labels for subsequent architecture review. This pass does not claim an exhaustive semantic reconciliation of every prose paragraph, diagram edge, equation and PDF annotation. It establishes the shared-field parity above, records concrete defects and supplements, and keeps source interpretation separate from engineering tests and biological qualification. No milestone, checklist item or release gate is promoted by this audit.
