import catalogue from './catalogue.json' with { type: 'json' };

export type MilestoneStatus = { id: string; title: string; status: 'implemented' | 'partial' | 'planned'; note: string };
const notes: Record<string, string> = {
  M001: 'Fixed contiguous SoA arena; allocation-free source discipline. Engine allocation profiling and WASM qualification pending.',
  M002: 'Philox4x32-10 known-answer and address-isolation tests; cross-engine certification pending.',
  M003: 'Practice/tuning partitions, source fingerprints and AST checks. Held-out promotion and burn-on-fail registry not enabled.',
  M004: 'Compensated 11-pool energy transfers, irreversible sinks and gross/subtle leak tests. Chemical mass stoichiometry pending.',
  M005: 'Integer 5-gear clock with held inputs. Full coupled-system step-halving and 5x measured speed target pending.',
  M006: 'Versioned binary snapshots and replay with sparse XOR fallback. Cross-OS deterministic-math certification pending.',
  M007: 'Guarded optional 0–10-qubit state allocation. Quantum organ and matched classical control experiment pending.',
  M008: 'Unit-tagged ports and finite-state guards; full multi-organ integration and edit permissions pending.',
  M009: 'Paired perturbation checks for the prototype. Whole-organism causal scope and registered ecological regimes pending.',
  M010: 'Source scanner and negative-control tests. Host isolation and originality review cannot be established by a scanner.',
  M011: 'Energy-funded coupled A/T/V chemistry prototype. Polymer stoichiometry, division and preregistered three-cycle assay pending.',
  M012: 'Bounded implicit Michaelis uptake with ATP inhibition and shock checks; physiological calibration pending.',
  M013: 'Three-phase reserve use and ketone-sparing prototype. Required 1.6x controlled effect not qualified.',
  M014: 'Nonnegative antithetic rails controlling blood reserve flux. Specified steady-state load assay not qualified.',
  M015: 'TTC, stretch, CCK and leptin drive resource intake. Embodied foraging and paired hypoglycemia assay pending.',
};

export const milestones: MilestoneStatus[] = catalogue.milestones.map(m => ({
  id: m.id, title: m.title, status: notes[m.id] ? 'partial' : 'planned',
  note: notes[m.id] ?? `Planned. Depends on ${m.prereqs.join(', ') || 'the foundation'}.`,
}));
export const qualification = {
  suiteChecksPassed: 0, suiteChecksTotal: catalogue.checklistCount,
  milestonesQualified: 0, releaseGatesPassed: 0,
  stagePromotion: 'blocked on acceptance evidence',
};
