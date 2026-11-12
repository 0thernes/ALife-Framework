import catalogue from './catalogue.json' with { type: 'json' };

export type MilestoneStatus = { id: string; title: string; status: 'implemented' | 'partial' | 'planned'; note: string };
const notes: Record<string, string> = {
  M001: 'Fixed arenas and compiled WASM numerical kernel; allocation profiles distinguish JS allocations from zero sampled WASM-compute runtime bytes. Complete capacity/structural qualification remains open.',
  M002: 'Philox known answers, domain isolation, independent Rust/JS comparisons and browser continuation tested. Full platform qualification remains open.',
  M003: 'Standalone Git, seed partitions, AST policy and durable burn-on-fail registry with crash/reuse tests. Protected promotion runner integration remains open.',
  M004: 'Compensated 11-pool energy and explicit conserved-moiety reaction ledger; leak and second-law guards tested. Whole organism elemental mass accounting remains open.',
  M005: 'Bounded10ms integration repairs observed false survival and yields measured19.6x median speed gain. Full-state chemical and near-death convergence still fails; experimental solver work remains separate.',
  M006: 'Versioned binary snapshots and replay with sparse XOR fallback. Cross-OS deterministic-math certification pending.',
  M007: 'Guarded0–10-qubit register, gate/measurement operations and dephased classical control tested. Energetic organ coupling, canonical snapshot integration and qualified control experiment remain open.',
  M008: 'Eight typed adapters now bind actual JS/WASM organs; bounded controller edits and conservative gut stimuli are exposed in the browser and replayed in snapshots. Future organs and protected edit permissions remain open.',
  M009: 'Captured-source8-part causal sweep catches a disconnected mutant;7 mechanisms affect downstream pools, TTC has no witness in6 tested trials. All-parts gate and future-organ scope remain open.',
  M010: 'Source scanner and negative-control tests. Host isolation and originality review cannot be established by a scanner.',
  M011: '20-species/32-reaction coupled chemistry and actual conservative two-arena fission. 24 practice pairs show three-cycle dependence; protected assays and interactive colony integration remain open.',
  M012: 'Bounded implicit Michaelis uptake with ATP inhibition and shock checks; physiological calibration pending.',
  M013: 'Three-phase reserve use with practice paired protein-sparing measurements. Protected power-sized acceptance remains open.',
  M014: 'Nonnegative antithetic rails with a +25% basal-load practice comparison against P-only control. Protected acceptance and seasonal rheostasis remain open.',
  M015: 'Finite local-sensing foraging world pays ATP for movement and sensing. TTC causes earlier search/contact in20/24 tuning pairs, but primary benefit is not established (p=.5); protected and embodied-creature acceptance remain open.',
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
