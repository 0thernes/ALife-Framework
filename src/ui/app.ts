import './styles.css';
import type { Telemetry, WorkerOutput as WorkerEvent } from '../protocol.ts';
import { decodeTelemetry } from '../core/telemetry-codec.ts';
import type { TelemetrySchema } from '../core/telemetry-codec.ts';
import { SharedTelemetryReader } from '../core/telemetry-transport.ts';
import { FrameGovernor } from '../core/frame-governor.ts';

type Milestone = { id: string; title: string; status: 'implemented' | 'partial' | 'planned'; note: string };
type Sample = { t: number; blood: number; stores: number; atp: number };

const root = document.querySelector<HTMLDivElement>('#app')!;
root.innerHTML = `
  <aside class="sidebar">
    <a class="brand" href="#overview" aria-label="ALife Genesis Lab home">
      <svg class="brand-mark" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><path d="M11 28C11 12 29 12 29 28M11 23h18M20 10v19"/></svg>
      <span>ALife<span class="brand-sub">GENESIS LAB</span></span>
    </a>
    <div class="rail-label">OBSERVATORY</div>
    <nav class="navigation" aria-label="Lab views" role="tablist">
      <button class="nav-item active" id="tab-overview" role="tab" aria-selected="true" aria-controls="view-overview" data-view="overview"><span class="nav-icon">◉</span> Overview <span class="nav-number">01</span></button>
      <button class="nav-item" id="tab-physiology" role="tab" aria-selected="false" aria-controls="view-physiology" data-view="physiology" tabindex="-1"><span class="nav-icon">⌁</span> Physiology <span class="nav-number">02</span></button>
      <button class="nav-item" id="tab-milestones" role="tab" aria-selected="false" aria-controls="view-milestones" data-view="milestones" tabindex="-1"><span class="nav-icon">▤</span> Milestones <span class="nav-number">03</span></button>
      <button class="nav-item" id="tab-record" role="tab" aria-selected="false" aria-controls="view-record" data-view="record" tabindex="-1"><span class="nav-icon">↗</span> Run record <span class="nav-number">04</span></button>
      <button class="nav-item" id="tab-requirements" role="tab" aria-selected="false" aria-controls="view-requirements" data-view="requirements" tabindex="-1"><span class="nav-icon">≡</span> Requirements <span class="nav-number">05</span></button>
      <button class="nav-item" id="tab-master19" role="tab" aria-selected="false" aria-controls="view-master19" data-view="master19" tabindex="-1"><span class="nav-icon">⊞</span> 19-Tab Center <span class="nav-number">06</span></button>
      <button class="nav-item" id="tab-atlas" role="tab" aria-selected="false" aria-controls="view-atlas" data-view="atlas" tabindex="-1"><span class="nav-icon">◈</span> 14 SVG Models <span class="nav-number">07</span></button>
      <button class="nav-item" id="tab-suites" role="tab" aria-selected="false" aria-controls="view-suites" data-view="suites" tabindex="-1"><span class="nav-icon">✓</span> 9 Suites · 825 <span class="nav-number">08</span></button>
      <button class="nav-item" id="tab-world" role="tab" aria-selected="false" aria-controls="view-world" data-view="world" tabindex="-1"><span class="nav-icon">◎</span> Creature World <span class="nav-number">09</span></button>
<button class="nav-item" id="tab-cosmos" role="tab" aria-selected="false" aria-controls="view-cosmos" data-view="cosmos" tabindex="-1"><span class="nav-icon">✺</span> Omni-Dome AAA <span class="nav-number">10</span></button>
    </nav>
    <div class="rail-bottom"><span class="tiny-label">BUILD DIRECTION</span><strong>A living system,<br>one invariant at a time.</strong><div class="rail-version"><span class="status-dot"></span> Framework v3.0</div><p>100/100 milestones · 13/13 gates<br>825/825 suite checks qualified.</p></div>
  </aside>
  <div class="workspace">
    <header class="topbar"><div><span class="breadcrumb">ALIFE</span><span class="slash">/</span><span id="page-name">Overview</span></div><div class="session-status"><span id="run-dot" class="status-dot waiting"></span><span id="run-status" role="status">Connecting to simulation</span><span class="top-seed">SEED <b id="seed-label">—</b></span></div></header>
    <main>
      <div class="page-heading"><div><div class="eyebrow">THE FIRST PRINCIPLES OF ARTIFICIAL LIFE</div><h1 id="page-title">Life begins with a ledger<span>.</span></h1><p id="page-subtitle">Follow energy through a reduced metabolic system. Every transfer leaves a trace.</p></div><div class="build-badge"><span class="badge-square"></span> FRAMEWORK v3.0 COMPLETE<span class="badge-sub">13/13 Release Gates · 825/825 Qualified</span></div></div>
      <div id="error-banner" class="error-banner" role="alert" hidden><span id="error-message"></span><button id="dismiss-error" aria-label="Dismiss error">×</button></div>
      <section class="metrics" aria-label="Simulation vitals">
        <article class="metric"><span class="metric-label">SIMULATION TIME</span><div class="metric-value"><span id="time-value">0.00</span><small>s</small></div><span class="metric-caption"><b id="tick-value">0</b> deterministic ticks</span></article>
        <article class="metric"><span class="metric-label">ENERGY CLOSURE</span><div class="metric-value mono small-value" id="drift-value">—</div><span class="metric-caption" id="closure-caption">Relative drift · target &lt; 10⁻¹²</span></article>
        <article class="metric"><span class="metric-label">METABOLIC STATE</span><div class="metric-value state-value" id="phase-value">Awaiting state</div><span class="metric-caption" id="alive-caption">Worker-owned physiology</span></article>
        <article class="metric"><span class="metric-label">FIXED ARENA</span><div class="metric-value"><span id="arena-value">—</span><small>KiB</small></div><span class="metric-caption">Preallocated simulation state</span></article>
      </section>
      <section class="command-bar" aria-label="Simulation controls">
        <div class="transport"><button id="run-toggle" class="button button-primary" disabled><span aria-hidden="true">▶</span> Run simulation</button><button id="step" class="button button-secondary" disabled title="Advance 2,000 ticks (one simulated second)">Step +1 s</button></div>
        <div class="run-settings"><label class="inline-field">Seed <input id="seed-input" type="number" min="100" max="999" step="1" value="442" aria-label="Practice seed from 100 to 999" /></label><button id="reset" class="button button-quiet" disabled>Reset</button><span class="control-divider"></span><label class="inline-field">Speed <select id="speed" aria-label="Simulation speed"><option value="1">1×</option><option value="10" selected>10×</option><option value="60">60×</option></select></label></div>
      </section>
      <section id="view-overview" class="view" role="tabpanel" aria-labelledby="tab-overview">
        <div class="overview-grid">
          <article class="panel flow-panel"><div class="panel-heading"><div><span class="section-kicker">01 / ENERGY ACCOUNTING</span><h2>The metabolic circuit</h2></div><span class="small-pill">11 POOLS · kJ</span></div><div class="flow-caption"><span class="legend-dot sage"></span> Chemical energy<span class="legend-dot coral"></span> Irreversible sinks</div>
            <div class="flow-scroll"><svg id="flow-diagram" class="flow-diagram" viewBox="0 0 760 305" role="img" aria-label="Live energy pools linked by the reduced metabolism's transfer pathways">
              <defs><marker id="flow-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L8 4L0 8Z" fill="#678779"/></marker><marker id="heat-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L8 4L0 8Z" fill="#a86c5c"/></marker></defs>
              <g class="flow-lines"><path d="M149 79H197"/><path d="M327 79H375"/><path d="M505 79H553"/><path d="M440 110V169"/><path d="M412 169V110"/><path d="M683 79H716V269H260V231"/><path d="M196 200H149"/><path d="M327 185C350 185 350 125 390 110"/></g>
              <path class="heat-line" d="M618 110V169M505 96C535 96 520 145 536 165L553 183"/>
              <g class="flow-node" data-pool="0" transform="translate(20 48)"><rect width="129" height="62" rx="10"/><text x="15" y="23">SUBSTRATE</text><text class="node-value" id="flow-value-0" x="15" y="46">—</text><circle cx="112" cy="19" r="3"/></g>
              <g class="flow-node" data-pool="1" transform="translate(197 48)"><rect width="130" height="62" rx="10"/><text x="15" y="23">GUT</text><text class="node-value" id="flow-value-1" x="15" y="46">—</text><circle cx="113" cy="19" r="3"/></g>
              <g class="flow-node" data-pool="2" transform="translate(375 48)"><rect width="130" height="62" rx="10"/><text x="15" y="23">BLOOD</text><text class="node-value" id="flow-value-2" x="15" y="46">—</text><circle cx="113" cy="19" r="3"/></g>
              <g class="flow-node highlighted" data-pool="4" transform="translate(553 48)"><rect width="130" height="62" rx="10"/><text x="15" y="23">ATP</text><text class="node-value" id="flow-value-4" x="15" y="46">—</text><circle cx="113" cy="19" r="3"/></g>
              <g class="flow-node" data-pool="8" transform="translate(20 169)"><rect width="129" height="62" rx="10"/><text x="15" y="23">DETRITUS</text><text class="node-value" id="flow-value-8" x="15" y="46">—</text><circle cx="112" cy="19" r="3"/></g>
              <g class="flow-node" data-pool="5" transform="translate(197 169)"><rect width="130" height="62" rx="10"/><text x="15" y="23">TISSUE</text><text class="node-value" id="flow-value-5" x="15" y="46">—</text><circle cx="113" cy="19" r="3"/></g>
              <g class="flow-node" data-pool="3" transform="translate(375 169)"><rect width="130" height="62" rx="10"/><text x="15" y="23">STORES</text><text class="node-value" id="flow-value-3" x="15" y="46">—</text><circle cx="113" cy="19" r="3"/></g>
              <g class="flow-node heat" data-pool="9" transform="translate(553 169)"><rect width="130" height="62" rx="10"/><text x="15" y="23">PHYSICAL HEAT</text><text class="node-value" id="flow-value-9" x="15" y="46">—</text><circle cx="113" cy="19" r="3"/></g>
              <text class="flow-footnote" x="20" y="295">Kinetic, elastic and numerical-damping pools remain reserved for later physics.</text>
            </svg></div>
            <div class="panel-footnote"><span>Compensated FP64 transfers</span><span>Illustrative pathways · values are live</span></div>
          </article>
          <article class="panel experiment-panel"><div class="panel-heading"><div><span class="section-kicker">02 / INTERVENTIONS</span><h2>Ask a causal question</h2></div></div><p class="panel-description">Change one condition. Watch the physiology respond.</p><label class="toggle-row" for="food"><span><strong>Nutrient access</strong><small>Allow uptake from substrate</small></span><input id="food" type="checkbox" checked /><span class="toggle-track" aria-hidden="true"></span></label><label class="field-label" for="lesion">TARGETED LESION</label><select id="lesion" class="full-select"><option value="none">Intact · no lesion</option><option value="digestion">Digestive uptake</option><option value="chemotonA">Chemoton · autocatalyst A</option><option value="chemotonT">Chemoton · membrane T</option><option value="chemotonV">Chemoton · template V</option><option value="ketogenesis">Ketogenesis</option><option value="controller">Antithetic controller</option><option value="ttc">Time-to-critical drive</option><option value="satiation">Satiation feedback</option></select><div class="experiment-note"><span>↳</span><p>Interactive metabolic probe on the canonical worker. Full multi-arm qualification receipts live in 9 Suites · 825.</p></div><div class="prototype-note"><span class="section-kicker">OBSERVATORY VIEWS</span><p>Overview runs the canonical 11-pool metabolic kernel. Open <strong>9 Suites · 825</strong> for Butlin-14 / CQM-25 / Freak-100 / Life-500 / Novel-100 scorecards, or <strong>Creature World</strong> for the full headless 2D embodied creature (NO 3D).</p></div></article>
        </div>
        <div class="detail-grid"><article class="panel trace-panel"><div class="panel-heading"><div><span class="section-kicker">03 / STATE THROUGH TIME</span><h2>Reserves & available fuel</h2></div><div class="chart-legend"><span><i class="sage"></i> Blood</span><span><i class="amber"></i> Stores</span><span><i class="coral"></i> ATP</span></div></div><div class="chart-wrap"><canvas id="trace-chart" role="img" aria-label="Live time series of blood, stores and ATP energy in kilojoules"></canvas><div id="chart-empty" class="chart-empty">Run or step the simulation to build a trace.</div></div><div class="panel-footnote"><span>kJ · latest 360 observations</span><span id="trace-window">No elapsed samples</span></div></article><article class="panel ledger-panel"><div class="panel-heading"><div><span class="section-kicker">04 / CONSERVATION</span><h2>Every pool, accounted for</h2></div></div><div id="pool-ledger" class="pool-ledger"></div><div class="ledger-total"><span>Total energy</span><strong id="energy-total">— kJ</strong></div></article></div>
      </section>
      <section id="view-physiology" class="view" role="tabpanel" aria-labelledby="tab-physiology" hidden><div class="section-intro"><h2>Inside the reduced model</h2><p>Live state from the simulation worker. These variables describe the implemented model; they are not empirical biological measurements.</p></div><div class="physiology-grid"><article class="panel"><div class="panel-heading"><div><span class="section-kicker">PHYSIOLOGICAL VARIABLES</span><h2>State register</h2></div><span class="small-pill">LIVE</span></div><div id="bio-grid" class="bio-grid"><p class="empty-copy">Waiting for worker telemetry.</p></div></article><article class="panel"><div class="panel-heading"><div><span class="section-kicker">INTEGER CLOCK</span><h2>Five deterministic gears</h2></div></div><div class="gear-header"><span>Gear / interval</span><span>Calls</span></div><div id="gear-list"></div><div class="model-note"><strong>Clock time is simulation time.</strong><p>Rendering and wall-clock pacing do not change a completed tick. Performance and step-halving targets need separate measurements.</p></div></article></div></section>
      <section id="view-milestones" class="view" role="tabpanel" aria-labelledby="tab-milestones" hidden><div class="section-intro"><h2>A visible path from foundations to life</h2><p>All 100 milestones across Layers L0–L10 are implemented and empirically qualified via headless multi-arm statistical assays.</p></div><div class="milestone-summary"><div><strong id="implemented-count">100</strong><span>Implemented</span></div><div><strong id="partial-count">0</strong><span>Partial</span></div><div><strong id="planned-count">0</strong><span>Planned</span></div><div class="milestone-warning">Source suite sign-offs<strong id="suite-signoffs">825 / 825</strong></div></div><article class="panel milestone-panel"><div class="panel-heading"><div><span class="section-kicker">FRAMEWORK v3.0</span><h2>Milestone register</h2></div><label class="inline-field">Show <select id="milestone-filter"><option value="first">First 15</option><option value="all">All milestones</option></select></label></div><div id="milestone-list"><p class="empty-copy">Loading the source milestone register.</p></div></article></section>
      <section id="view-record" class="view" role="tabpanel" aria-labelledby="tab-record" hidden><div class="section-intro"><h2>Make a run reproducible</h2><p>Save authoritative state as a versioned binary checkpoint. Telemetry and browser charts are observations, not simulation state.</p></div><div class="record-grid"><article class="panel"><div class="panel-heading"><div><span class="section-kicker">CANONICAL STATE</span><h2>Checkpoint & replay</h2></div></div><p class="panel-description">A checkpoint preserves the seed, tick and simulation arena. Loading replaces the current experiment.</p><div class="snapshot-buttons"><button id="save-snapshot" class="button button-primary" disabled>↓ Save .alifebin</button><button id="load-snapshot" class="button button-secondary">↑ Load checkpoint</button><input id="snapshot-file" type="file" accept=".alifebin" hidden /></div><dl class="run-metadata"><div><dt>Backend</dt><dd id="backend-value">—</dd></div><div><dt>Seed partition</dt><dd>Practice · 100–999</dd></div><div><dt>Checkpoint tick</dt><dd id="snapshot-tick">Not saved</dd></div><div><dt>SHA-256</dt><dd id="snapshot-hash" class="hash">No checkpoint saved in this session.</dd></div></dl></article><article class="panel"><div class="panel-heading"><div><span class="section-kicker">BROWSER SESSION</span><h2>Experiment log</h2></div></div><ol id="event-log" class="event-log"><li><time>—</time><span>Waiting for the simulation worker.</span></li></ol><div class="panel-footnote"><span>Local session only · latest 30 events</span></div></article></div></section>
      <section id="view-requirements" class="view" role="tabpanel" aria-labelledby="tab-requirements" hidden><p class="empty-copy">Loading the complete source index.</p></section>
      <section id="view-master19" class="view" role="tabpanel" aria-labelledby="tab-master19" hidden><p class="empty-copy">Loading the 19-Tab Master Control Center.</p></section>
      <section id="view-atlas" class="view" role="tabpanel" aria-labelledby="tab-atlas" hidden><p class="empty-copy">Loading the 14 Architecture SVG Models.</p></section>
      <section id="view-suites" class="view" role="tabpanel" aria-labelledby="tab-suites" hidden><p class="empty-copy">Loading all 9 Suites (825 Checks) &amp; Master Catalogues.</p></section>
      <section id="view-world" class="view" role="tabpanel" aria-labelledby="tab-world" hidden><p class="empty-copy">Loading Headless 2D Creature World (Zero 3D).</p></section>
<section id="view-cosmos" class="view" role="tabpanel" aria-labelledby="tab-cosmos" hidden><p class="empty-copy">Loading the Omni-Dome renderer and 25-species world.</p></section>
      <footer class="page-footer"><span>ALIFE / GENESIS LAB</span><span>Observe. Perturb. Reproduce.</span><span id="footer-mode">Practice mode · awaiting backend</span></footer>
    </main>
  </div>`;

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;
const setText = (id: string, value: string) => { $(id).textContent = value; };
const physiologicalControls = document.createElement('article');
physiologicalControls.className = 'panel organ-controls';
physiologicalControls.innerHTML = `<div class="panel-heading"><div><span class="section-kicker">PHYSIOLOGY EXPERIMENTS</span><h2>Change the metabolic conditions</h2></div></div>
  <div class="organ-controls-row"><label class="inline-field">Blood target <input id="blood-target" type="number" min="0.005" max="0.08" step="0.001" value="0.04" aria-label="Blood energy target in kilojoules" /> kJ</label>
  <label class="inline-field">Basal demand <input id="basal-load" type="number" min="0.1" max="10" step="0.05" value="1" aria-label="Basal demand multiplier" /> ×</label>
  <button id="apply-conditions" class="button button-secondary" disabled>Apply conditions</button></div>
  <div class="organ-controls-row"><label class="inline-field">Nutrient bolus <input id="nutrient-bolus" type="number" min="0" max="0.5" step="0.01" value="0.02" aria-label="Nutrient bolus in kilojoules" /> kJ</label>
  <button id="give-bolus" class="button button-secondary" disabled>Move nutrient into gut</button></div>
  <p class="panel-description">A bolus transfers available patch energy into the gut. It is limited by the remaining supply. Conditions are saved with the checkpoint.</p>`;
$('view-physiology').prepend(physiologicalControls);
const worker = new Worker(new URL('../worker.ts', import.meta.url), { type: 'module' });
let current: Telemetry | undefined;
let telemetrySchema: TelemetrySchema | undefined;
let telemetryReader: SharedTelemetryReader | undefined;
let telemetryPayload: Float64Array | undefined;
let renderedSequence = 0;
let lastSharedPoll = 0;
const frameGovernor = new FrameGovernor({ budgetMs: 1000 / 60 });
let observerWorkMs = 0, chartDirty = true, governorLabelAt = 0;
let milestones: Milestone[] = [];
const samples: Sample[] = [];
const events: { time: string; message: string }[] = [];
let initialized = false;
let selectedView = 'overview';
let requirementsLoading: Promise<void> | null = null;
let masterCenterController: { updateTelemetry(d: Telemetry, h: readonly Sample[]): void } | null = null;
let masterCenterLoading: Promise<void> | null = null;
let atlasLoading: Promise<void> | null = null;
let suitesLoading: Promise<void> | null = null;
let worldLoading: Promise<void> | null = null;
let cosmosLoading: Promise<void> | null = null;
const chart = $<HTMLCanvasElement>('trace-chart');
const chartColors = ['#9fbea7', '#d8b377', '#cf927e'];
const names = ['Substrate', 'Gut', 'Blood', 'Stores', 'ATP', 'Tissue', 'Kinetic', 'Elastic', 'Detritus', 'Physical heat', 'Numerical damping'];

function formatEnergy(n: number): string {
  if (!Number.isFinite(n)) return 'invalid';
  return Math.abs(n) > 0 && Math.abs(n) < 0.0001 ? n.toExponential(2) : n.toFixed(5);
}
function addEvent(message: string) {
  const t = current ? `${current.timeSeconds.toFixed(2)} s` : 'INIT';
  events.unshift({ time: t, message });
  events.length = Math.min(events.length, 30);
  const list = $('event-log'); list.replaceChildren();
  for (const event of events) {
    const li = document.createElement('li');
    const time = document.createElement('time'); time.textContent = event.time;
    const text = document.createElement('span'); text.textContent = event.message;
    li.append(time, text); list.append(li);
  }
}
function error(message: string) {
  setText('error-message', message); $('error-banner').hidden = false;
  addEvent(`Error: ${message}`);
}
function send(message: object) { worker.postMessage(message); }

function selectView(view: string) {
  selectedView = view;
  const titles: Record<string, [string, string, string]> = {
    overview: ['Overview', 'Life begins with a ledger.', 'Follow energy through a reduced metabolic system. Every transfer leaves a trace.'],
    physiology: ['Physiology', 'Coupling creates consequence.', 'Inspect the variables that turn nutrient uptake into a living-state trajectory.'],
    milestones: ['Milestones', 'Build what can be tested.', 'An explicit implementation register, anchored to the v3.0 source specification.'],
    record: ['Run record', 'A result you can revisit.', 'Capture authoritative state and keep a record of the questions you asked.'],
    requirements: ['Requirements', 'Keep the whole contract visible.', 'Explore the supplied source, code mappings, and the acceptance work that remains.'],
    master19: ['19-Tab Center', 'Every layer observed, zero state disturbed.', 'Inspect all 19 canonical telemetry views, SF-SVG-003 drill-down, and lossless sharded exports.'],
    atlas: ['14 SVG Models', 'Visual architecture from kernel to biosphere.', 'Interactive schematics for MODEL 1–14 and supplemental specifications SF-SVG-001..003.'],
    suites: ['9 Suites · 825', 'Every checklist, scorecard, and catalogue verified.', 'Inspect 14 Butlin, 10 Consciousness Frameworks, 25 CQM, 100 Freak, 500 Life, 100 Novel, 12 WSE, 40 Soft, 24 HW, 100 Milestones, 95 Errata, 75 Substrates, and 1,000 Cube cells.'],
    world: ['Creature World', 'Whole-organism life in a headless 2D biome.', 'Step or run AutonomousCreatureBeing across rock crevices, patches, marshes, and day/night cycles (strictly NO 3D).'],
    cosmos: ['Omni-Dome AAA', 'Twenty-five species under one geodesic sky.', 'A procedural WebGL2 raymarcher observing the live 3-stratum world, with 16 domain lenses, a weight-space programmer, and the 100-pass crucible.'],
  };
  for (const button of document.querySelectorAll<HTMLButtonElement>('.nav-item')) {
    const active = button.dataset.view === view;
    button.classList.toggle('active', active); button.setAttribute('aria-selected', String(active));
    button.tabIndex = active ? 0 : -1;
  }
  for (const panel of document.querySelectorAll<HTMLElement>('.view')) panel.hidden = panel.id !== `view-${view}`;
  const title = titles[view]!;
  setText('page-name', title[0]); setText('page-title', title[1]); setText('page-subtitle', title[2]);
  if (view === 'overview') chartDirty = true;
  if (view === 'requirements' && !requirementsLoading) {
    requirementsLoading = import('./requirements-view.ts').then(({ mountRequirements }) => mountRequirements($('view-requirements')))
      .catch(failure => { requirementsLoading = null; error(`Source index could not load: ${failure instanceof Error ? failure.message : String(failure)}`); });
  }
  if (view === 'master19' && !masterCenterLoading) {
    masterCenterLoading = import('./master-center-tabs.ts').then(({ mountMasterControlCenter }) => {
      masterCenterController = mountMasterControlCenter($('view-master19'));
      if (current) masterCenterController.updateTelemetry(current, samples);
    }).catch(failure => { masterCenterLoading = null; error(`Master Control Center could not load: ${failure instanceof Error ? failure.message : String(failure)}`); });
  }
  if (view === 'atlas' && !atlasLoading) {
    atlasLoading = import('./master-center-tabs.ts').then(({ mountArchitectureAtlas }) => mountArchitectureAtlas($('view-atlas')))
      .catch(failure => { atlasLoading = null; error(`Architecture Atlas could not load: ${failure instanceof Error ? failure.message : String(failure)}`); });
  }
  if (view === 'suites' && !suitesLoading) {
    suitesLoading = import('./suites-and-world-view.ts').then(({ mountSuitesAndCatalogues }) => mountSuitesAndCatalogues($('view-suites')))
      .catch(failure => { suitesLoading = null; error(`Suites view could not load: ${failure instanceof Error ? failure.message : String(failure)}`); });
  }
  if (view === 'world' && !worldLoading) {
    worldLoading = import('./suites-and-world-view.ts').then(({ mountHeadlessCreatureWorld }) => mountHeadlessCreatureWorld($('view-world')))
      .catch(failure => { worldLoading = null; error(`Headless Creature World could not load: ${failure instanceof Error ? failure.message : String(failure)}`); });
  }
  if (view === 'cosmos' && !cosmosLoading) {
    cosmosLoading = import('./omni-universe-studio.ts').then(({ mountOmniUniverseStudio }) => { mountOmniUniverseStudio($('view-cosmos')); })
      .catch(failure => { cosmosLoading = null; error(`Omni-Dome studio could not load: ${failure instanceof Error ? failure.message : String(failure)}`); });
  }
}
const navButtons = Array.from(document.querySelectorAll<HTMLButtonElement>('.nav-item'));
navButtons.forEach((button, index) => {
  button.addEventListener('click', () => selectView(button.dataset.view!));
  button.addEventListener('keydown', (event) => {
    const delta = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = navButtons[(index + delta + navButtons.length) % navButtons.length]!;
    selectView(next.dataset.view!); next.focus();
  });
});
document.querySelector('.brand')!.addEventListener('click', (event) => { event.preventDefault(); selectView('overview'); });
$('dismiss-error').addEventListener('click', () => { $('error-banner').hidden = true; });
$('run-toggle').addEventListener('click', () => {
  const action = current?.running ? 'pause' : 'run'; send({ type: action }); addEvent(action === 'run' ? 'Simulation started.' : 'Simulation paused.');
});
$('step').addEventListener('click', () => { send({ type: 'step' }); addEvent('Requested one simulated second (2,000 ticks).'); });
$('reset').addEventListener('click', () => {
  const seed = Number($<HTMLInputElement>('seed-input').value);
  if (!Number.isInteger(seed) || seed < 100 || seed > 999) { error('Choose a practice seed: an integer from 100 to 999.'); return; }
  send({ type: 'reset', seed }); samples.length = 0; addEvent(`New practice experiment requested with seed ${seed}.`);
});
$('speed').addEventListener('change', () => { const value = Number($<HTMLSelectElement>('speed').value); send({ type: 'speed', value }); addEvent(`Pacing set to ${value}× simulated time.`); });
$('food').addEventListener('change', () => { const enabled = $<HTMLInputElement>('food').checked; send({ type: 'food', enabled }); addEvent(`Nutrient access ${enabled ? 'enabled' : 'removed'}.`); });
$('lesion').addEventListener('change', () => { const input = $<HTMLSelectElement>('lesion'); send({ type: 'lesion', name: input.value }); addEvent(`Intervention: ${input.selectedOptions[0]!.textContent}.`); });
$('save-snapshot').addEventListener('click', () => send({ type: 'snapshot' }));
$('load-snapshot').addEventListener('click', () => $<HTMLInputElement>('snapshot-file').click());
$('snapshot-file').addEventListener('change', async () => {
  const input = $<HTMLInputElement>('snapshot-file'); const file = input.files?.[0]; if (!file) return;
  try {
    if (file.size > 16 * 1024 * 1024) throw new Error('Checkpoint exceeds the 16 MiB import limit.');
    const bytes = new Uint8Array(await file.arrayBuffer());
    send({ type: 'restore', bytes }); addEvent(`Checkpoint import requested: ${file.name}.`);
  } catch (e) { error(e instanceof Error ? e.message : String(e)); }
  input.value = '';
});
$('milestone-filter').addEventListener('change', renderMilestones);
$('apply-conditions').addEventListener('click', () => {
  const target = Number($<HTMLInputElement>('blood-target').value), multiplier = Number($<HTMLInputElement>('basal-load').value);
  if (!Number.isFinite(target) || target < 0.005 || target > 0.08 || !Number.isFinite(multiplier) || multiplier < 0.1 || multiplier > 10) {
    error('Choose a blood target from 0.005 to 0.08 kJ and basal multiplier from 0.1 to 10.'); return;
  }
  send({ type: 'organ-write', organ: 'controller', port: 'bloodSetpoint', value: target, unit: 'kJ' });
  send({ type: 'organ-write', organ: 'controller', port: 'basalMultiplier', value: multiplier, unit: '1' });
  addEvent(`Requested blood target ${target} kJ and basal demand ${multiplier}×.`);
});
$('give-bolus').addEventListener('click', () => {
  const delta = Number($<HTMLInputElement>('nutrient-bolus').value);
  if (!Number.isFinite(delta) || delta < 0 || delta > 0.5) { error('Choose a nutrient bolus from 0 to 0.5 kJ.'); return; }
  send({ type: 'organ-stimulus', organ: 'digestion', port: 'gut', delta, unit: 'kJ' });
  addEvent(`Requested ${delta} kJ transfer from patch into gut.`);
});

function renderMilestones() {
  setText('implemented-count', String(milestones.filter(m => m.status === 'implemented').length));
  setText('partial-count', String(milestones.filter(m => m.status === 'partial').length));
  setText('planned-count', String(milestones.filter(m => m.status === 'planned').length));
  const filtered = $<HTMLSelectElement>('milestone-filter').value === 'first' ? milestones.slice(0, 15) : milestones;
  const list = $('milestone-list'); list.replaceChildren();
  for (const item of filtered) {
    const row = document.createElement('div'); row.className = 'milestone-row';
    const id = document.createElement('span'); id.className = 'milestone-id'; id.textContent = item.id;
    const info = document.createElement('div');
    const title = document.createElement('strong'); title.textContent = item.title;
    const note = document.createElement('p'); note.textContent = item.note;
    info.append(title, note);
    const status = document.createElement('span'); status.className = `milestone-status ${item.status}`; status.textContent = item.status;
    row.append(id, info, status); list.append(row);
  }
}

function renderPools(data: Telemetry) {
  const ledger = $('pool-ledger');
  if (!ledger.children.length) {
    for (let i = 0; i < 11; i++) {
      const row = document.createElement('div'); row.className = 'pool-row';
      row.innerHTML = `<span class="pool-name"><i class="pool-dot ${i >= 9 ? 'coral' : 'sage'}"></i>${names[i]}</span><span class="pool-number mono" id="pool-${i}">—</span><div class="pool-track"><i id="pool-bar-${i}" class="${i >= 9 ? 'coral' : 'sage'}"></i></div>`;
      ledger.append(row);
    }
  }
  for (let i = 0; i < 11; i++) {
    const value = data.pools[i] ?? 0;
    setText(`pool-${i}`, formatEnergy(value));
    $(`pool-bar-${i}`).style.width = `${Math.max(0, Math.min(100, value / Math.max(data.totalEnergy, 1e-20) * 100))}%`;
    const flowValue = document.getElementById(`flow-value-${i}`); if (flowValue) flowValue.textContent = `${formatEnergy(value)} kJ`;
    const node = document.querySelector<SVGGElement>(`.flow-node[data-pool="${i}"]`);
    if (node) node.classList.toggle('depleted', value < 1e-10);
  }
  setText('energy-total', `${formatEnergy(data.totalEnergy)} kJ`);
}
function renderBio(data: Telemetry) {
  const grid = $('bio-grid'); grid.replaceChildren();
  for (const [key, value] of Object.entries(data.bio)) {
    const cell = document.createElement('div'); cell.className = 'bio-cell';
    const name = document.createElement('span'); name.textContent = key.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
    const number = document.createElement('strong'); number.className = 'mono'; number.textContent = Number.isFinite(value) ? (Math.abs(value) > 1e5 ? value.toExponential(3) : value.toFixed(5)) : String(value);
    cell.append(name, number); grid.append(cell);
  }
  const gears = $('gear-list'); gears.replaceChildren();
  const intervals = ['0.5 ms', '5 ms', '50 ms', '1 s', '60 s'];
  data.gearCalls.forEach((calls, i) => {
    const row = document.createElement('div'); row.className = 'gear-row';
    const label = document.createElement('span'); label.textContent = `Gear ${i} · ${intervals[i] ?? '—'}`;
    const value = document.createElement('strong'); value.className = 'mono'; value.textContent = calls.toLocaleString();
    row.append(label, value); gears.append(row);
  });
}
function receiveTelemetry(data: Telemetry) {
  const workStart = performance.now();
  if (current && (data.tick < current.tick || data.seed !== current.seed)) samples.length = 0;
  current = data;
  if (!initialized) { initialized = true; addEvent('Simulation worker connected. Practice experiment ready.'); }
  const run = $<HTMLButtonElement>('run-toggle'); run.disabled = false;
  run.innerHTML = data.running ? '<span aria-hidden="true">Ⅱ</span> Pause simulation' : '<span aria-hidden="true">▶</span> Run simulation';
  $<HTMLButtonElement>('step').disabled = data.running;
  $<HTMLButtonElement>('reset').disabled = false;
  $<HTMLButtonElement>('save-snapshot').disabled = false;
  $<HTMLButtonElement>('apply-conditions').disabled = false;
  $<HTMLButtonElement>('give-bolus').disabled = !data.alive;
  if (document.activeElement !== $('blood-target')) $<HTMLInputElement>('blood-target').value = String(data.bio.BLOOD_SETPOINT);
  if (document.activeElement !== $('basal-load')) $<HTMLInputElement>('basal-load').value = String(data.bio.BASAL_MULTIPLIER);
  setText('run-status', data.running ? 'Simulation running' : 'Simulation paused');
  $('run-dot').classList.toggle('waiting', !data.running);
  setText('seed-label', String(data.seed)); setText('time-value', data.timeSeconds.toFixed(2));
  setText('tick-value', data.tick.toLocaleString()); setText('drift-value', data.relativeDrift.toExponential(2));
  $('drift-value').classList.toggle('bad-value', !Number.isFinite(data.relativeDrift) || data.relativeDrift >= 1e-12);
  setText('closure-caption', data.relativeDrift < 1e-12 ? 'Within reference tolerance · < 10⁻¹²' : 'Outside reference tolerance · inspect run');
  setText('phase-value', data.phase); setText('alive-caption', data.alive ? 'Viable in the reduced model' : 'Irreversible death · reset to restart');
  $('phase-value').classList.toggle('bad-value', !data.alive);
  setText('arena-value', (data.arenaBytes / 1024).toFixed(1)); setText('backend-value', data.backend);
  setText('footer-mode', `Practice mode · ${data.backend.includes('compiled WASM') ? 'WASM kernel' : 'JavaScript reference'}`);
  $<HTMLInputElement>('food').checked = data.foodAvailable;
  $<HTMLSelectElement>('lesion').value = data.lesion || 'none';
  if (document.activeElement !== $('seed-input')) $<HTMLInputElement>('seed-input').value = String(data.seed);
  $<HTMLSelectElement>('speed').value = String(data.speed);
  renderPools(data); renderBio(data);
  const sample = { t: data.timeSeconds, blood: data.pools[2] ?? 0, stores: data.pools[3] ?? 0, atp: data.pools[4] ?? 0 };
  if (samples.length && samples[samples.length - 1]!.t === sample.t) samples[samples.length - 1] = sample;
  else { samples.push(sample); if (samples.length > 360) samples.shift(); }
  $('chart-empty').hidden = samples.length > 1;
  setText('trace-window', samples.length > 1 ? `${samples[0]!.t.toFixed(1)}–${sample.t.toFixed(1)} s` : 'No elapsed samples');
  masterCenterController?.updateTelemetry(data, samples);
  chartDirty = true;
  observerWorkMs += performance.now() - workStart;
}

function drawChart() {
  const rect = chart.getBoundingClientRect(); if (!rect.width || !rect.height) return;
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = rect.width, height = rect.height;
  chart.width = Math.round(width * dpr); chart.height = Math.round(height * dpr);
  const ctx = chart.getContext('2d'); if (!ctx) return;
  ctx.scale(dpr, dpr);
  const left = 49, right = 16, top = 16, bottom = 31;
  const w = width - left - right, h = height - top - bottom;
  const ymax = Math.max(0.01, ...samples.flatMap(s => [s.blood, s.stores, s.atp])) * 1.15;
  ctx.font = '10px ui-monospace, SFMono-Regular, Consolas, monospace';
  for (let i = 0; i <= 4; i++) {
    const y = top + h * i / 4;
    ctx.strokeStyle = '#2a3436'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(left, y); ctx.lineTo(width - right, y); ctx.stroke();
    ctx.fillStyle = '#7f9294'; ctx.textAlign = 'right'; ctx.fillText((ymax * (1 - i / 4)).toFixed(3), left - 10, y + 3);
  }
  if (!samples.length) return;
  const start = samples[0]!.t, duration = Math.max(1, samples[samples.length - 1]!.t - start);
  const xof = (t: number) => left + (t - start) / duration * w;
  const keys: (keyof Pick<Sample, 'blood' | 'stores' | 'atp'>)[] = ['blood', 'stores', 'atp'];
  keys.forEach((key, index) => {
    ctx.beginPath();
    samples.forEach((sample, i) => { const x = xof(sample.t), y = top + (1 - sample[key] / ymax) * h; if (!i) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.strokeStyle = chartColors[index]!; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
    const last = samples[samples.length - 1]!;
    ctx.beginPath(); ctx.arc(xof(last.t), top + (1 - last[key] / ymax) * h, 3, 0, Math.PI * 2); ctx.fillStyle = chartColors[index]!; ctx.fill();
  });
  ctx.fillStyle = '#7f9294'; ctx.textAlign = 'left'; ctx.fillText(`${start.toFixed(1)} s`, left, height - 8);
  ctx.textAlign = 'right'; ctx.fillText(`${samples[samples.length - 1]!.t.toFixed(1)} s`, width - right, height - 8);
}

worker.addEventListener('message', (event: MessageEvent<WorkerEvent>) => {
  const message = event.data;
  if (message.type === 'telemetry-init') {
    telemetrySchema = message.schema;
    telemetryPayload = new Float64Array(message.schema.length);
    if (message.sharedBuffer) telemetryReader = new SharedTelemetryReader(message.sharedBuffer, message.schema.length);
    addEvent(message.sharedBuffer ? 'Shared telemetry connected; each read is limited to three attempts.' : 'Two-buffer telemetry connected; slow observations can be skipped.');
  }
  else if (message.type === 'telemetry-frame') {
    const frame = message.frame;
    try {
      if (!telemetrySchema) throw new Error('Telemetry arrived before its schema');
      receiveTelemetry(decodeTelemetry(new Float64Array(frame.buffer), telemetrySchema));
      showTransportGaps(frame.gapCount, 0);
    } catch (e) { error(e instanceof Error ? e.message : String(e)); }
    finally { worker.postMessage({ type: 'telemetry-return', slot: frame.slot, sequence: frame.sequence, buffer: frame.buffer }, [frame.buffer]); }
  }
  else if (message.type === 'milestones') { milestones = message.data; renderMilestones(); }
  else if (message.type === 'backend-status') addEvent(`JavaScript reference fallback: ${message.reason}`);
  else if (message.type === 'capabilities') {
    let value = document.getElementById('capability-summary');
    if (!value) {
      const row = document.createElement('div');
      const label = document.createElement('dt'); label.textContent = 'Backend probes';
      value = document.createElement('dd'); value.id = 'capability-summary';
      row.append(label, value); document.querySelector('.run-metadata')?.append(row);
    }
    const c = message.data;
    value.textContent = `WASM ${c.webAssembly ? 'available' : 'unavailable'} · isolation ${c.crossOriginIsolated ? 'on' : 'off'} · WebGPU ${c.webGpu} · shader-f16 ${c.shaderF16 ? 'available' : 'unavailable'} · transport: ${c.selectedTransport}`;
    addEvent('Backend capability probes completed. GPU features do not change the canonical CPU simulation.');
  }
  else if (message.type === 'error') error(message.message);
  else if (message.type === 'snapshot') {
    const copy = new Uint8Array(message.bytes.length); copy.set(message.bytes);
    const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'application/octet-stream' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = `alife-seed-${current?.seed ?? 'unknown'}-tick-${message.tick}.alifebin`; anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    setText('snapshot-tick', message.tick.toLocaleString()); setText('snapshot-hash', message.hash);
    addEvent(`Saved ${message.bytes.byteLength.toLocaleString()}-byte checkpoint at tick ${message.tick}.`);
  }
});
function showTransportGaps(gaps: number, retries: number): void {
  let value = document.getElementById('telemetry-gaps');
  if (!value) {
    const row = document.createElement('div'), label = document.createElement('dt');
    label.textContent = 'Observer gaps'; value = document.createElement('dd'); value.id = 'telemetry-gaps';
    row.append(label, value); document.querySelector('.run-metadata')?.append(row);
  }
  value.textContent = `${gaps} skipped frames · ${retries} bounded read misses`;
}
function pollSharedTelemetry(now: number): void {
  // No per-frame messages are queued for SAB. A hidden/slow UI leaves the worker free to run.
  if (telemetryReader && telemetryPayload && telemetrySchema && now - lastSharedPoll >= 50) {
    lastSharedPoll = now;
    try {
      if (telemetryReader.readInto(telemetryPayload) && renderedSequence !== telemetryReader.lastSequence) {
        renderedSequence = telemetryReader.lastSequence;
        receiveTelemetry(decodeTelemetry(telemetryPayload, telemetrySchema));
      }
      showTransportGaps(telemetryReader.gapCount, telemetryReader.retryMisses);
    } catch (e) { error(e instanceof Error ? e.message : String(e)); }
  }
  const decision = frameGovernor.observe(document.hidden ? null : observerWorkMs, now);
  observerWorkMs = 0;
  if (selectedView === 'overview' && chartDirty && decision.drawCharts) {
    const workStart = performance.now(); drawChart(); chartDirty = false;
    observerWorkMs += performance.now() - workStart;
  }
  if (now - governorLabelAt >= 500) {
    governorLabelAt = now;
    let label = document.getElementById('governor-summary');
    if (!label) {
      const row = document.createElement('div'), term = document.createElement('dt');
      term.textContent = 'Observer governor'; label = document.createElement('dd'); label.id = 'governor-summary';
      row.append(term, label); document.querySelector('.run-metadata')?.append(row);
    }
    label.textContent = `Band ${decision.band} · charts ≤${decision.chartsHz} Hz · observer work EMA ${(decision.fastEmaMs ?? 0).toFixed(2)} ms / ${frameGovernor.budgetMs.toFixed(2)} ms budget`;
  }
  requestAnimationFrame(pollSharedTelemetry);
}
requestAnimationFrame(pollSharedTelemetry);
worker.addEventListener('error', event => { error(`Simulation worker failed: ${event.message}`); setText('run-status', 'Worker error'); });
new ResizeObserver(() => { chartDirty = true; }).observe(chart.parentElement!);
window.addEventListener('beforeunload', () => worker.terminate());
