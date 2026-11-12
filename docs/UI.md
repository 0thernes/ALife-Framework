# Genesis Lab browser interface

The browser is an observer and a practice-experiment controller. The worker owns simulation state. The interface plots received energy values and physiological variables, and keeps a bounded, non-authoritative history of 360 telemetry samples and 30 session actions.

The four views are Overview, Physiology, Milestones and Run record. They intentionally show the implemented metabolic foundation. There is no embodied creature animation, neural display, or claim of subjective experience. Diagram connections illustrate model pathways; they do not claim to display measured instantaneous flux. Kinetic, elastic and numerical-damping pools are labeled as reserved for later physics.

Run and pause control wall-clock pacing. Step asks the worker for 2,000 ticks (one simulated second). Speed changes pacing, not the integration interval. Practice seeds are restricted to integers 100–999 by the interface; worker validation is independently required. Nutrient access and lesions are explicit interventions, sent to the worker. The UI never writes arena memory directly.

Binary checkpoints are requested from the worker, downloaded as `.alifebin`, and accompanied by the worker-provided SHA-256. Import is limited to 16 MiB in both the browser and worker and must pass structural and semantic state validation. Import replaces the active experiment. The UI session log is not an archival provenance record and is not included in checkpoints.

Milestone labels distinguish implemented, partial and planned code. None of those labels signs off a source acceptance gate. The dashboard displays `0 / 825` source-suite sign-offs and a persistent “Foundation prototype — not yet qualified” badge.

Accessibility includes semantic regions, native form inputs, keyboard-focus outlines, arrow-key tab navigation, accessible control labels, a worker status region, and an error alert. The layout adapts to narrow screens. The energy diagram can scroll horizontally rather than shrink its labels below a readable size; the ledger provides its numeric values in text. The interface uses local system fonts and has no external font or image dependencies.
