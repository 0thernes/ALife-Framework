import {
  computeAquaticSwimPropulsion,
  computeMaterialTractionAndDrag,
  LINEAGE_SPECIES_25,
  OMNI_DOME_LANDMARKS,
  OmniBiomeDomeWorld,
  type LineageAgentInstance,
  type SurfaceMaterialKind,
} from '../ecology/lineage-25-omni-dome.ts';
import { DEFAULT_POOLS, EnergyLedger, POOL } from '../biology/ledger.ts';
import {
  computeStefanBoltzmannDomeFluxWm2,
  evaluateCega18AndKcbsWitnesses,
  evaluateHoggar64ContextualityWitness,
  evaluateXenomimicNoSignalingBellTwins,
  FMO_MEASURED_GAMMA_OPT,
  FmoVibronicEnaqtFloraOrgan,
} from '../biology/quantum-contextuality-2026.ts';
import { DOMAIN, RandomStream } from '../core/philox.ts';
import {
  certifiedMpsTruncateRank2,
  jacobiSvdDense,
  muonNewtonSchulzOrthogonalize,
  NESTOR_23_RUNG_LADDER,
  WeightSpaceTensorWorkbench,
} from '../wse/frontier-tensor-2026.ts';
import { runHundredPassForensicCrucible, type HundredPassCrucibleReport } from '../assays/hundred-pass-crucible.ts';
import { hslToRgb, OmniDomeRenderer, type CameraMode, type RenderSnapshot } from './aaa-dome-shader-engine.ts';

export const VISUAL_DOMAINS_16 = Object.freeze([
  'WORLD', 'BODY', 'HABITAT', 'ECOLOGY', 'ENVIRONMENT', 'GAME THEORY', 'BIOSPHERE', 'DOME',
  'AQUATICS', 'SPACE', 'MATERIALS', 'CYCLE OF LIFE', 'PLATFORMS', 'SENSORIES', 'CHEMISTRY', 'PHYSICS',
] as const);
export type VisualDomain = (typeof VISUAL_DOMAINS_16)[number];

const LENS_CAMERA: Partial<Record<VisualDomain, CameraMode>> = {
  WORLD: 'orbital', DOME: 'orbital', HABITAT: 'sanctuary', AQUATICS: 'abyss', SPACE: 'space', BODY: 'follow', SENSORIES: 'follow',
};

const LENS_BLURB: Record<VisualDomain, string> = {
  WORLD: 'Whole-world state of the 3-stratum Omni-Dome. Every number below is read from the running simulation.',
  BODY: 'Selected organism: segmented soft body, bioelectric V_mem, and its 11-pool enthalpy ledger.',
  HABITAT: 'Landmarks and how many organisms currently occupy each one (Aurora shelters protect the radical-pair compass).',
  ECOLOGY: 'Trophic guilds and the closed carbon/nitrogen reservoirs (living + soil + detritus = constant).',
  ENVIRONMENT: 'Dome climate: insolation vs Stefan-Boltzmann radiative export, weather cycle, aurora intensity.',
  'GAME THEORY': 'Treaty postures from the credibility-discounted interaction rule; deception discounts 1 - 0.6 * d.',
  BIOSPHERE: 'Conservation audit: First-Law residual per organism and stoichiometric mass error across the biosphere.',
  DOME: 'Geodesic shell R = 21.8 m and the organisms pressing against its containment boundary.',
  AQUATICS: 'Abyssal column: depths, Strouhal wake tuning and the Purcell low-Reynolds constraint.',
  SPACE: 'Sub-orbital exosphere band: altitudes and trehalose cryptobiosis state of the vacuum tardigrade.',
  MATERIALS: 'Stribeck friction curves mu(v) for the 5 habitat substrates (Bingham yield on hydrogel mud).',
  'CYCLE OF LIFE': 'Detritus mineralization, bioelectric limb regeneration, and dormancy/revival transitions.',
  PLATFORMS: 'Rendering backend, adaptive resolution, and per-step simulation cost on this device.',
  SENSORIES: 'Selected organism\u2019s cryptochrome radical-pair compass and its precision rung.',
  CHEMISTRY: 'FMO exciton transport efficiency vs dephasing (GKSL model) with the classical Forster surrogate as a control.',
  PHYSICS: 'Exact contextuality and Bell quantities computed from first principles (small classical simulations of quantum models).',
};

interface LensData { rows: [string, string][]; chart?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void }

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
}

function fmt(n: number, digits = 3): string {
  if (!Number.isFinite(n)) return String(n);
  if (n !== 0 && (Math.abs(n) < 1e-3 || Math.abs(n) >= 1e5)) return n.toExponential(2);
  return n.toFixed(digits);
}

function drawAxes(ctx: CanvasRenderingContext2D, w: number, h: number): void {
  ctx.fillStyle = '#121a1c'; ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = '#2c383a'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(28, 6); ctx.lineTo(28, h - 18); ctx.lineTo(w - 6, h - 18); ctx.stroke();
}

function drawSeries(ctx: CanvasRenderingContext2D, w: number, h: number, xs: number[], ys: number[], color: string, yMin: number, yMax: number, xMin: number, xMax: number): void {
  ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.beginPath();
  xs.forEach((x, i) => {
    const px = 28 + ((x - xMin) / Math.max(1e-12, xMax - xMin)) * (w - 36);
    const py = h - 18 - ((ys[i]! - yMin) / Math.max(1e-12, yMax - yMin)) * (h - 26);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
}

export function mountOmniUniverseStudio(host: HTMLElement): { dispose(): void } {
  host.replaceChildren();
  host.classList.add('cosmos-root');

  let seed = 137;
  let world = new OmniBiomeDomeWorld(seed);
  let playing = false;
  let selected = 0;
  let lens: VisualDomain = 'WORLD';
  let stepMsAvg = 0;
  const tempHistory: number[] = [];
  const residualHistory: number[] = [];

  // ---------------------------------------------------------------- layout
  const intro = el('div', 'section-intro cosmos-intro');
  intro.append(
    el('h2', undefined, 'Omni-Dome · 25 species · 3 strata · live'),
    el('p', undefined, 'A clean-room WebGL2 raymarcher (automatic Canvas2D fallback) observing the deterministic 25-species OmniBiomeDomeWorld. The renderer only reads snapshots; it never changes simulation state. Drag to orbit, scroll to zoom.'),
  );

  const stage = el('div', 'cosmos-stage');
  const canvas = el('canvas', 'cosmos-viewport');
  canvas.id = 'cosmos-viewport';
  canvas.setAttribute('aria-label', 'Omni-Dome 3D view of the live simulation');
  const hud = el('div', 'cosmos-hud mono');
  hud.id = 'cosmos-hud';
  const hudRight = el('div', 'cosmos-hud cosmos-hud-right mono');
  hudRight.id = 'cosmos-renderer-info';
  stage.append(canvas, hud, hudRight);

  const controls = el('div', 'cosmos-controls');
  const playBtn = el('button', 'button button-primary', '▶ Play'); playBtn.id = 'cosmos-play';
  const stepBtn = el('button', 'button button-secondary', 'Step ×10'); stepBtn.id = 'cosmos-step';
  const seedLabel = el('label', 'inline-field', 'Seed ');
  const seedInput = el('input'); seedInput.id = 'cosmos-seed'; seedInput.type = 'number'; seedInput.min = '100'; seedInput.max = '999'; seedInput.value = String(seed);
  seedLabel.append(seedInput);
  const resetBtn = el('button', 'button button-secondary', 'Reset world'); resetBtn.id = 'cosmos-reset';
  const camLabel = el('label', 'inline-field', 'Camera ');
  const camSelect = el('select'); camSelect.id = 'cosmos-camera';
  for (const [v, t] of [['orbital', 'Orbital dome'], ['sanctuary', 'Big-Tree sanctuary'], ['abyss', 'Abyssal trench'], ['space', 'Sub-orbital space'], ['follow', 'Follow specimen']] as const) {
    const o = el('option', undefined, t); o.value = v; camSelect.append(o);
  }
  camLabel.append(camSelect);
  controls.append(playBtn, stepBtn, seedLabel, resetBtn, camLabel);

  const lensBar = el('div', 'cosmos-lens-bar');
  lensBar.setAttribute('role', 'tablist');
  lensBar.setAttribute('aria-label', '16 visual domains');
  for (const d of VISUAL_DOMAINS_16) {
    const b = el('button', 'cosmos-lens', d);
    b.dataset.lens = d;
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => selectLens(d));
    lensBar.append(b);
  }
  const lensPanel = el('article', 'panel cosmos-lens-panel'); lensPanel.id = 'cosmos-lens-panel';

  const bestiary = el('article', 'panel cosmos-bestiary');
  bestiary.append(el('div', 'panel-heading', ''));
  (bestiary.firstChild as HTMLElement).append(Object.assign(el('div'), { innerHTML: '<span class="section-kicker">LINEAGE · 25 SPECIES</span><h2>Bestiary</h2>' }));
  const speciesList = el('div', 'cosmos-species-list');
  LINEAGE_SPECIES_25.forEach((sp, i) => {
    const b = el('button', 'cosmos-species');
    b.dataset.species = sp.id;
    const [r, g, bl] = hslToRgb(sp.pigmentHueDeg, 0.7, 0.55);
    const sw = el('span', 'cosmos-swatch'); sw.style.background = `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(bl * 255)})`;
    const txt = el('span', 'cosmos-species-text');
    txt.append(el('strong', undefined, sp.commonName), el('small', undefined, `${sp.stratum} · ${sp.trophicRole} · ${sp.cladeOrigin}`));
    b.append(sw, txt);
    b.addEventListener('click', () => selectSpecies(i));
    speciesList.append(b);
  });
  const inspector = el('div', 'cosmos-inspector mono'); inspector.id = 'cosmos-inspector';
  bestiary.append(speciesList, inspector);

  // ---------------------------------------------------------------- weight-space programmer
  const wsePanel = el('article', 'panel cosmos-wse');
  wsePanel.innerHTML = '<div class="panel-heading"><div><span class="section-kicker">DIRECT WEIGHT-SPACE PROGRAMMER</span><h2>Tensor · precision · rollback</h2></div></div>';
  const wseBody = el('div', 'cosmos-wse-body');
  const heat = el('canvas', 'cosmos-heatmap'); heat.id = 'wse-heatmap'; heat.width = 192; heat.height = 192;
  const wseControls = el('div', 'cosmos-wse-controls');
  const mk = (id: string, text: string): HTMLButtonElement => { const b = el('button', 'button button-secondary', text); b.id = id; return b; };
  const muonBtn = mk('wse-muon', 'Muon orthogonalize');
  const taskBtn = mk('wse-task', 'Orthogonal task-vector edit');
  const chiLabel = el('label', 'inline-field', 'MPS rank χ ');
  const chiInput = el('input'); chiInput.id = 'wse-mps-chi'; chiInput.type = 'range'; chiInput.min = '1'; chiInput.max = '8'; chiInput.value = '3';
  chiLabel.append(chiInput);
  const mpsBtn = mk('wse-mps-apply', 'Certified MPS compress');
  const rungLabel = el('label', 'inline-field', 'NESTOR rung ');
  const rungInput = el('input'); rungInput.id = 'wse-rung'; rungInput.type = 'range'; rungInput.min = '1'; rungInput.max = '23'; rungInput.value = '15';
  rungLabel.append(rungInput);
  const saveBtn = mk('wse-save', 'Save checkpoint');
  const rollBtn = mk('wse-rollback', 'Rollback (SHA-256)');
  wseControls.append(muonBtn, taskBtn, chiLabel, mpsBtn, rungLabel, saveBtn, rollBtn);
  const wseReadout = el('div', 'cosmos-wse-readout mono'); wseReadout.id = 'wse-readout';
  wseBody.append(heat, wseControls, wseReadout);
  wsePanel.append(wseBody);

  const wseLedger = new EnergyLedger(new Float64Array(11), new Float64Array(11), new Float64Array(8));
  wseLedger.initialize(DEFAULT_POOLS);
  const wb = new WeightSpaceTensorWorkbench(wseLedger, 8, 206);
  let savedHash = wb.stateSha256();
  let lastOp = 'Initial checkpoint saved.';
  const taskRng = new RandomStream(4242, DOMAIN.ENTITY, 61);

  const drawHeat = (): void => {
    const ctx = heat.getContext('2d');
    if (!ctx) return;
    const n = wb.dim; const cs = heat.width / n;
    let maxAbs = 1e-9;
    for (const v of wb.weights) maxAbs = Math.max(maxAbs, Math.abs(v));
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const v = wb.weights[i * n + j]! / maxAbs; // diverging map: amber (+) / steel blue (-) over the dark surface
      const m = Math.abs(v);
      const base = [25, 35, 38];
      const tint = v >= 0 ? [216, 179, 119] : [110, 160, 210];
      ctx.fillStyle = `rgb(${Math.round(base[0]! + (tint[0]! - base[0]!) * m)},${Math.round(base[1]! + (tint[1]! - base[1]!) * m)},${Math.round(base[2]! + (tint[2]! - base[2]!) * m)})`;
      ctx.fillRect(j * cs, i * cs, cs - 1, cs - 1);
    }
  };
  const refreshWse = (): void => {
    const svd = jacobiSvdDense(wb.weights, wb.dim, wb.dim, 16);
    const rung = NESTOR_23_RUNG_LADDER[wb.activePrecisionRung - 1]!;
    const out = wb.forwardWithPrecision([0.5, -0.25, 0.75, 0.1, -0.6, 0.3, 0.05, -0.15]);
    const hash = wb.stateSha256();
    wseReadout.replaceChildren(
      el('div', undefined, `σ_max ${fmt(svd.summary.sigmaMax)} · κ ${fmt(svd.summary.conditionNumber)} · ‖W‖_F ${fmt(svd.summary.frobeniusNorm)}`),
      el('div', undefined, `rung ${rung.rung} ${rung.code} (${rung.bitsPerParam} bits) · y[0..3] = ${Array.from(out.slice(0, 4), v => v.toFixed(3)).join(', ')}`),
      Object.assign(el('div', 'hash'), { id: 'wse-hash', textContent: `SHA-256 ${hash}` }),
      Object.assign(el('div'), { id: 'wse-last-op', textContent: lastOp }),
    );
    drawHeat();
  };
  muonBtn.addEventListener('click', () => {
    const r = muonNewtonSchulzOrthogonalize(wb.weights, wb.dim, wb.dim, 5, wseLedger);
    for (let i = 0; i < wb.weights.length; i++) wb.weights[i] = r.orthogonalized[i]! * 0.95;
    wb.clampSpectralNorm(0.99);
    lastOp = `Muon: κ ${fmt(r.preConditionNumber)} → ${fmt(r.postConditionNumber)} (5 Newton-Schulz steps, then σ_max clamp 0.99)`;
    refreshWse();
  });
  taskBtn.addEventListener('click', () => {
    const pos = new Float64Array(wb.weights.length); const neg = new Float64Array(wb.weights.length);
    for (let i = 0; i < pos.length; i++) { pos[i] = taskRng.gaussian() * 0.1; neg[i] = 0.5 * pos[i]! + taskRng.gaussian() * 0.05; }
    const r = wb.applyOrthogonalTaskVectors(pos, neg, 0.25, 0.2);
    lastOp = `Task edit: residual cos(τ⁺⊥, τ⁻) = ${fmt(r.orthogonalityCosine)} · σ_max ${fmt(r.postSpectralNorm)}`;
    refreshWse();
  });
  mpsBtn.addEventListener('click', () => {
    const chi = Number(chiInput.value);
    const r = certifiedMpsTruncateRank2(wb.weights, wb.dim, wb.dim, chi);
    wb.weights.set(r.reconstructed);
    lastOp = `MPS χ=${chi}: actual ‖ΔW‖/‖W‖ = ${fmt(r.actualRelativeFrobeniusError)} ≤ certified ${fmt(r.certifiedL2ErrorBound)} ${r.actualRelativeFrobeniusError <= r.certifiedL2ErrorBound + 1e-12 ? '✓' : '✗'}`;
    refreshWse();
  });
  rungInput.addEventListener('input', () => {
    wb.activePrecisionRung = Number(rungInput.value);
    lastOp = `Precision rung set to ${wb.activePrecisionRung} (${NESTOR_23_RUNG_LADDER[wb.activePrecisionRung - 1]!.code}); forward pass re-quantized.`;
    refreshWse();
  });
  saveBtn.addEventListener('click', () => {
    savedHash = wb.saveCheckpoint().sha256;
    lastOp = `Checkpoint saved ${savedHash.slice(0, 16)}…`;
    refreshWse();
  });
  rollBtn.addEventListener('click', () => {
    const h = wb.rollbackToCheckpoint(0);
    rungInput.value = String(wb.activePrecisionRung);
    lastOp = `Rollback → ${h.slice(0, 16)}… ${h === savedHash ? '✓ bit-identical to saved checkpoint' : '✗ MISMATCH'}`;
    refreshWse();
  });

  // ---------------------------------------------------------------- 100-pass crucible explorer
  const cruciblePanel = el('article', 'panel cosmos-crucible');
  cruciblePanel.innerHTML = '<div class="panel-heading"><div><span class="section-kicker">FORENSIC CRUCIBLE</span><h2>100 sequential passes</h2></div></div>';
  const crucibleIntro = el('p', 'panel-description', 'Each pass measures a defect under a control (degenerate, naive or unfixed variant), measures the same defect with the upgrade, and requires strict improvement with First-Law closure. Receipts are SHA-256 hash-chained. Runs in this browser on demand.');
  const crucibleRun = el('button', 'button button-primary', 'Run 100-pass crucible'); crucibleRun.id = 'crucible-run';
  const crucibleSummary = el('div', 'cosmos-crucible-summary mono'); crucibleSummary.id = 'crucible-summary';
  const crucibleFilters = el('div', 'cosmos-crucible-filters');
  const crucibleTable = el('div', 'cosmos-crucible-table'); crucibleTable.id = 'crucible-table';
  cruciblePanel.append(crucibleIntro, crucibleRun, crucibleSummary, crucibleFilters, crucibleTable);
  let crucible: HundredPassCrucibleReport | null = null;
  const renderCrucible = (domain: number): void => {
    if (!crucible) return;
    crucibleTable.replaceChildren();
    for (const p of crucible.passes) {
      if (domain > 0 && p.domainIndex !== domain) continue;
      const row = el('details', 'crucible-row');
      row.dataset.pass = p.passId;
      const sum = el('summary');
      const bar = el('span', 'crucible-bar'); bar.style.setProperty('--imp', `${Math.max(0, Math.min(1, p.relativeImprovement)) * 100}%`);
      sum.append(el('span', `crucible-badge ${p.nonRegressionOk ? 'ok' : 'fail'}`, p.nonRegressionOk ? '✓' : '✗'), el('span', 'mono', p.passId), el('span', 'crucible-title', p.title), bar);
      const body = el('div', 'crucible-body');
      body.append(
        el('p', undefined, `Weakness: ${p.detectedWeakness}`),
        el('p', undefined, `Upgrade: ${p.causalUpgrade}`),
        el('p', 'mono', `${p.metricUnit}: ${fmt(p.baselineDefect, 4)} → ${fmt(p.upgradedDefect, 4)} · First-Law ${fmt(p.firstLawResidual)}`),
        el('p', 'mono hash', `chain ${p.chainSha256}`),
      );
      row.append(sum, body);
      crucibleTable.append(row);
    }
  };
  crucibleRun.addEventListener('click', () => {
    crucibleRun.disabled = true;
    crucibleSummary.textContent = 'Running 100 passes…';
    setTimeout(() => {
      const t0 = performance.now();
      crucible = runHundredPassForensicCrucible(2026);
      const ms = performance.now() - t0;
      crucibleSummary.replaceChildren(
        el('strong', undefined, `${crucible.passedCount} / ${crucible.totalPasses} passes strictly improved`),
        el('span', undefined, ` · max First-Law residual ${fmt(crucible.maxFirstLawResidual)} · ${ms.toFixed(0)} ms`),
        Object.assign(el('div', 'hash'), { textContent: `final chain SHA-256 ${crucible.finalChainSha256}` }),
      );
      crucibleFilters.replaceChildren();
      const all = el('button', 'crucible-filter active', 'All'); all.dataset.domain = '0';
      crucibleFilters.append(all);
      for (const d of crucible.domainSummaries) {
        const b = el('button', 'crucible-filter', `D${String(d.domainIndex).padStart(2, '0')} ${d.passed}/10`);
        b.dataset.domain = String(d.domainIndex);
        b.title = d.domainName;
        crucibleFilters.append(b);
      }
      for (const b of crucibleFilters.querySelectorAll<HTMLButtonElement>('.crucible-filter')) {
        b.addEventListener('click', () => {
          for (const o of crucibleFilters.querySelectorAll('.crucible-filter')) o.classList.toggle('active', o === b);
          renderCrucible(Number(b.dataset.domain));
        });
      }
      renderCrucible(0);
      crucibleRun.disabled = false;
      crucibleRun.textContent = 'Re-run (deterministic)';
    }, 30);
  });

  const honesty = el('article', 'panel cosmos-honesty');
  honesty.innerHTML = '<div class="panel-heading"><div><span class="section-kicker">SCOPE &amp; HONESTY</span><h2>What this is and is not</h2></div></div>'
    + '<ul class="cosmos-honesty-list">'
    + '<li>A deterministic model world with explicit energy and C/N bookkeeping. It is not a biological measurement.</li>'
    + '<li>Quantum quantities (radical pair, FMO, contextuality, Bell) are exact classical simulations of small quantum models. No quantum hardware or advantage is implied.</li>'
    + '<li>In this FMO model the classical Förster surrogate matches or beats the coherent model at intermediate dephasing; no quantum-transport advantage is claimed.</li>'
    + '<li>Affect and council variables are control signals tagged <code>indicatorOnly</code>, not claims of sentience.</li>'
    + '<li>Graphics are procedural (signed-distance fields and Canvas2D); no external meshes, textures or 3D libraries.</li>'
    + '</ul>';

  const lower = el('div', 'cosmos-lower');
  lower.append(bestiary, wsePanel, cruciblePanel, honesty);
  host.append(intro, stage, controls, lensBar, lensPanel, lower);

  // ---------------------------------------------------------------- renderer
  const params = new URLSearchParams(location.search);
  const forced = params.get('renderer');
  const renderer = new OmniDomeRenderer(canvas, forced === 'canvas2d' || forced === 'webgl2' ? forced : undefined);

  const snapshotOf = (): RenderSnapshot => ({
    creatures: world.agents.map(a => {
      const mass = a.spec.baseMassKg;
      const radius = 0.32 + 0.22 * Math.cbrt(mass);
      return {
        pos: [a.pos3d[0], a.pos3d[1], a.pos3d[2]] as const,
        headingRad: a.headingRad,
        radius,
        length: radius * (1.4 + 0.22 * a.activeSegments),
        rgb: hslToRgb(a.spec.pigmentHueDeg, 0.7, 0.55),
        glow: a.spec.bioluminescence,
        flashHz: a.lastFlashPhaseHz,
        segments: Math.max(1, Math.round(a.activeSegments)),
        dormant: a.cryptobiosisTunActive,
      };
    }),
    landmarks: OMNI_DOME_LANDMARKS.map(l => ({ pos: l.pos3d, radius: l.radiusMeters, kind: l.kind })),
    trailGrid: world.physarumTrailGrid,
    weather: world.weather,
    auroraIntensity: world.auroraIntensity,
    domeTempKelvin: world.domeTempKelvin,
    selectedIndex: selected,
  });

  // ---------------------------------------------------------------- lens data
  let enaqtCurve: { g: number[]; q: number[]; c: number[] } | null = null;
  let physicsConsts: { hoggar: ReturnType<typeof evaluateHoggar64ContextualityWitness>; cega: ReturnType<typeof evaluateCega18AndKcbsWitnesses> } | null = null;
  const agentsIn = (pred: (a: LineageAgentInstance) => boolean): LineageAgentInstance[] => world.agents.filter(pred);

  const lensData = (): LensData => {
    const t = world.lastTelemetry;
    const a = world.agents[selected]!;
    switch (lens) {
      case 'WORLD': return { rows: [
        ['Seed', String(seed)], ['Tick', String(world.tick)], ['Simulated time', `${(world.tick * 0.1).toFixed(1)} s`],
        ['Weather', world.weather], ['Organisms', String(world.agents.length)], ['Strata', 'Terrestrial · Aquatics · Exosphere'],
      ] };
      case 'BODY': return { rows: [
        ['Specimen', a.spec.commonName], ['Segments', `${a.activeSegments.toFixed(2)} / ${a.spec.bodySegments}`], ['Mass', `${a.spec.baseMassKg} kg`],
        ['V_mem', `${a.vMemMv.toFixed(2)} mV`], ['ATP', `${fmt(a.ledger.value(POOL.ATP))} kJ`], ['Stores', `${fmt(a.ledger.value(POOL.STORES))} kJ`],
        ['Tissue', `${fmt(a.ledger.value(POOL.TISSUE))} kJ`], ['Heat (cumulative)', `${fmt(a.ledger.value(POOL.HEAT))} kJ`],
      ] };
      case 'HABITAT': return { rows: OMNI_DOME_LANDMARKS.map(l => {
        const occ = world.agents.filter(ag => Math.hypot(ag.pos3d[0] - l.pos3d[0], ag.pos3d[1] - l.pos3d[1], ag.pos3d[2] - l.pos3d[2]) <= l.radiusMeters).length;
        return [l.name, `${occ} inside · r ${l.radiusMeters} m${l.shieldsAurora ? ' · aurora shelter' : ''}`] as [string, string];
      }) };
      case 'ECOLOGY': {
        let livingC = 0; let livingN = 0;
        for (const ag of world.agents) { livingC += ag.carbonMol; livingN += ag.nitrogenMol; }
        const guilds = new Map<string, number>();
        for (const ag of world.agents) guilds.set(ag.spec.trophicRole, (guilds.get(ag.spec.trophicRole) ?? 0) + 1);
        const pools = [['Soil C', world.soilCarbonMol], ['Detritus C', world.detritusCarbonMol], ['Living C', livingC], ['Soil N', world.soilNitrogenMol], ['Detritus N', world.detritusNitrogenMol], ['Living N', livingN]] as const;
        return {
          rows: [...Array.from(guilds, ([k, v]) => [k, String(v)] as [string, string]), ['C total error', fmt(t.totalCarbonMassError)], ['N total error', fmt(t.totalNitrogenMassError)]],
          chart: (ctx, w, h) => {
            drawAxes(ctx, w, h);
            const max = Math.max(...pools.map(p => p[1]));
            pools.forEach((p, i) => {
              const bw = (w - 40) / pools.length;
              const bh = (p[1] / max) * (h - 30);
              ctx.fillStyle = i < 3 ? '#a9c5ac' : '#d8b377';
              ctx.fillRect(32 + i * bw, h - 18 - bh, bw - 6, bh);
              ctx.fillStyle = '#8e9f9f'; ctx.font = '9px sans-serif'; ctx.fillText(p[0], 32 + i * bw, h - 5);
            });
          },
        };
      }
      case 'ENVIRONMENT': {
        const rad = computeStefanBoltzmannDomeFluxWm2(world.domeTempKelvin);
        return {
          rows: [['Dome temperature', `${world.domeTempKelvin.toFixed(2)} K`], ['Radiative export', `${rad.toFixed(1)} W/m²`], ['Weather', world.weather], ['Aurora intensity', world.auroraIntensity.toFixed(2)]],
          chart: (ctx, w, h) => {
            drawAxes(ctx, w, h);
            if (tempHistory.length < 2) return;
            const lo = Math.min(...tempHistory) - 0.5; const hi = Math.max(...tempHistory) + 0.5;
            drawSeries(ctx, w, h, tempHistory.map((_, i) => i), tempHistory, '#cf927e', lo, hi, 0, tempHistory.length - 1);
            ctx.fillStyle = '#8e9f9f'; ctx.font = '9px sans-serif'; ctx.fillText(`T(K) ${lo.toFixed(1)}–${hi.toFixed(1)}`, 34, 14);
          },
        };
      }
      case 'GAME THEORY': return { rows: [
        ['Alliances', String(t.activeTreaties.alliances)], ['Truces', String(t.activeTreaties.truces)], ['Wars', String(t.activeTreaties.wars)],
        ...world.agents.filter(ag => ag.deceptionRate > 0.3).map(ag => [`${ag.spec.commonName} deception`, `${ag.deceptionRate.toFixed(2)} → credible signal ${(1 - 0.6 * ag.deceptionRate).toFixed(2)}`] as [string, string]),
      ] };
      case 'BIOSPHERE': return {
        rows: [['Total enthalpy', `${fmt(t.totalSystemEnergyKj)} kJ`], ['Max First-Law residual', fmt(t.firstLawMaxAgentResidual)], ['Carbon mass error', fmt(t.totalCarbonMassError)], ['Nitrogen mass error', fmt(t.totalNitrogenMassError)]],
        chart: (ctx, w, h) => {
          drawAxes(ctx, w, h);
          if (residualHistory.length < 2) return;
          const ys = residualHistory.map(v => Math.log10(Math.max(1e-18, v)));
          drawSeries(ctx, w, h, ys.map((_, i) => i), ys, '#a9c5ac', -18, -10, 0, ys.length - 1);
          ctx.strokeStyle = '#cf927e'; ctx.setLineDash([4, 4]);
          const y12 = h - 18 - ((-12 + 18) / 8) * (h - 26);
          ctx.beginPath(); ctx.moveTo(28, y12); ctx.lineTo(w - 6, y12); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = '#8e9f9f'; ctx.font = '9px sans-serif'; ctx.fillText('log10 residual · dashed = 1e-12 gate', 34, 14);
        },
      };
      case 'DOME': {
        const near = agentsIn(ag => Math.hypot(ag.pos3d[0], ag.pos3d[1]) > world.domeRadiusMeters - 2.5).length;
        return { rows: [['Radius', `${world.domeRadiusMeters} m`], ['Containment radius', `${(world.domeRadiusMeters - 1.3).toFixed(1)} m`], ['Organisms within 2.5 m of glass', String(near)], ['Shell', 'Stereographic triangular rib lattice + Fresnel glass']] };
      }
      case 'AQUATICS': {
        const aq = agentsIn(ag => ag.spec.stratum === 'Aquatics');
        const low = computeAquaticSwimPropulsion(0.01, 3, 0.1, 0, 0);
        const lowNr = computeAquaticSwimPropulsion(0.01, 3, 0.1, 0, Math.PI / 2);
        const cruise = computeAquaticSwimPropulsion(120, 2.4, 0.14, 0.8, 1.57);
        return { rows: [
          ['Aquatic organisms', String(aq.length)], ['Depth range', `${Math.min(...aq.map(x => x.pos3d[2])).toFixed(1)} … ${Math.max(...aq.map(x => x.pos3d[2])).toFixed(1)} m`],
          ['Cruise Strouhal', cruise.strouhalNumber.toFixed(3)], ['Wake efficiency', cruise.hydrodynamicEfficiency.toFixed(3)],
          ['Purcell reciprocal thrust (Re≪1)', fmt(low.netThrustN)], ['Two-hinge non-reciprocal thrust', fmt(lowNr.netThrustN)],
        ] };
      }
      case 'SPACE': {
        const ex = agentsIn(ag => ag.spec.stratum === 'Exosphere');
        return { rows: ex.map(ag => [ag.spec.commonName, `z ${ag.pos3d[2].toFixed(1)} m${ag.cryptobiosisTunActive ? ' · TUN (vitrified)' : ''}`] as [string, string]).concat([['Aurora', world.auroraIntensity.toFixed(2)]]) };
      }
      case 'MATERIALS': {
        const mats: SurfaceMaterialKind[] = ['Granite', 'WetBiofilm', 'SilicaSand', 'HydrogelMud', 'GeodesicGlass'];
        const colors = ['#d8b377', '#7fbf4a', '#e5d29a', '#a07a5a', '#9fd3f0'];
        return {
          rows: mats.map(m => [m, `μ_s ${computeMaterialTractionAndDrag(m, 0, 10, 100).frictionCoeff.toFixed(2)} · μ(1 m/s) ${computeMaterialTractionAndDrag(m, 1, 10, 100).frictionCoeff.toFixed(2)}`] as [string, string]),
          chart: (ctx, w, h) => {
            drawAxes(ctx, w, h);
            const vs = Array.from({ length: 40 }, (_, i) => i / 39);
            mats.forEach((m, k) => drawSeries(ctx, w, h, vs, vs.map(v => computeMaterialTractionAndDrag(m, v, 10, 100).frictionCoeff), colors[k]!, 0, 1, 0, 1));
            ctx.fillStyle = '#8e9f9f'; ctx.font = '9px sans-serif'; ctx.fillText('μ(v), v ∈ [0, 1] m/s', 34, 14);
          },
        };
      }
      case 'CYCLE OF LIFE': {
        const injured = agentsIn(ag => ag.activeSegments < ag.spec.bodySegments - 1e-6).length;
        const dormant = agentsIn(ag => ag.cryptobiosisTunActive).length;
        return { rows: [['Detritus C / N', `${world.detritusCarbonMol.toFixed(3)} / ${world.detritusNitrogenMol.toFixed(3)} mol`], ['Mineralization rate', '6 % per simulated second'], ['Regenerating organisms', String(injured)], ['Dormant (tun)', String(dormant)]] };
      }
      case 'PLATFORMS': {
        const s = renderer.getStatus();
        return { rows: [['Backend', s.backend], ['Reason', s.reason], ['GPU', s.gpu], ['Render scale', s.renderScale.toFixed(2)], ['Avg frame', `${s.avgFrameMs.toFixed(1)} ms`], ['Sim step (avg)', `${stepMsAvg.toFixed(2)} ms`]] };
      }
      case 'SENSORIES': {
        const r = a.compass.lastReadout;
        const rung = NESTOR_23_RUNG_LADDER[Math.max(0, Math.min(22, a.nestor.activeRung - 1))]!;
        return { rows: [['Specimen', a.spec.commonName], ['Singlet yield Φ_S', r.singletYield.toFixed(5)], ['Axial contrast', fmt(r.axialContrast)], ['Compass signal', r.compassSignal.toFixed(3)], ['Sheltered', r.shieldedBySanctuary ? 'yes' : 'no'], ['Precision rung', `${rung.rung} ${rung.code}`]] };
      }
      case 'CHEMISTRY': {
        if (!enaqtCurve) {
          const f = new FmoVibronicEnaqtFloraOrgan();
          const g = [0.01, 0.05, 0.1, 0.2, 0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 16];
          const res = g.map(x => f.evaluateTransportEfficiency(x, 40, 400));
          enaqtCurve = { g, q: res.map(r => r.quantumTrapEfficiency), c: res.map(r => r.classicalForsterEfficiency) };
        }
        const cv = enaqtCurve;
        return {
          rows: [['Model', '4-site FMO-like GKSL, RK4, horizon 40'], ['Measured optimum γ*', String(FMO_MEASURED_GAMMA_OPT)], ['η at γ*', cv.q[7]!.toFixed(3)], ['Classical surrogate at γ*', cv.c[7]!.toFixed(3)]],
          chart: (ctx, w, h) => {
            drawAxes(ctx, w, h);
            const xs = cv.g.map(x => Math.log10(x));
            drawSeries(ctx, w, h, xs, cv.q, '#a9c5ac', 0, 0.5, -2, 1.3);
            drawSeries(ctx, w, h, xs, cv.c, '#cf927e', 0, 0.5, -2, 1.3);
            ctx.fillStyle = '#8e9f9f'; ctx.font = '9px sans-serif'; ctx.fillText('η vs log10 γ · green coherent · coral classical', 34, 14);
          },
        };
      }
      case 'PHYSICS': {
        if (!physicsConsts) physicsConsts = { hoggar: evaluateHoggar64ContextualityWitness(), cega: evaluateCega18AndKcbsWitnesses() };
        const bell = evaluateXenomimicNoSignalingBellTwins(0.15 * world.auroraIntensity);
        return { rows: [
          ['Hoggar W(5,2) lines', `${physicsConsts.hoggar.quantumCorrelationSum} quantum vs ${physicsConsts.hoggar.hoggarNchvSignedScore} best classical`],
          ['QGT frustrated lines', String(physicsConsts.hoggar.qgtFrustratedCount)],
          ['CEGA-18 bases', `${physicsConsts.cega.cegaMaxClassicalSatisfiedBases} classical max vs 9 quantum`],
          ['KCBS', `${physicsConsts.cega.kcbsQuantumValue.toFixed(5)} vs 2`],
          ['CHSH win (aurora-degraded)', `${(100 * bell.quantumChshWinProbability).toFixed(2)} % vs 75 %`],
          ['No-signaling deviation', fmt(bell.noSignalingMarginalDeviation)],
        ] };
      }
    }
  };

  const lensCanvas = el('canvas', 'cosmos-lens-chart');
  lensCanvas.width = 520; lensCanvas.height = 180;
  const renderLens = (): void => {
    const data = lensData();
    const head = el('div', 'panel-heading');
    head.innerHTML = `<div><span class="section-kicker">LENS · ${VISUAL_DOMAINS_16.indexOf(lens) + 1} / 16</span><h2 id="cosmos-lens-title">${lens}</h2></div>`;
    const blurb = el('p', 'panel-description', LENS_BLURB[lens]);
    const grid = el('dl', 'cosmos-kv');
    for (const [k, v] of data.rows) { const d = el('div'); d.append(el('dt', undefined, k), el('dd', 'mono', v)); grid.append(d); }
    const children: HTMLElement[] = [head, blurb, grid];
    if (data.chart) {
      const ctx = lensCanvas.getContext('2d');
      if (ctx) data.chart(ctx, lensCanvas.width, lensCanvas.height);
      children.push(lensCanvas);
    }
    lensPanel.replaceChildren(...children);
  };

  const renderInspector = (): void => {
    const a = world.agents[selected]!;
    const s = a.spec;
    inspector.replaceChildren(
      el('strong', undefined, `${s.index}. ${s.commonName}`),
      el('div', undefined, s.signatureMechanism),
      el('div', undefined, `${s.id} · ${s.precisionSubstrateId} / ${s.modelSubstrateId} / ${s.geometrySubstrateId}`),
      el('div', undefined, `pos (${a.pos3d.map(v => v.toFixed(1)).join(', ')}) · treaty ${a.treatyPosture} (${a.treatyTrust.toFixed(2)})`),
      el('div', undefined, `council ${a.council.operationalState} · rung ${a.nestor.activeRung} · flash ${a.lastFlashPhaseHz.toFixed(2)} Hz`),
      el('div', undefined, `ATP ${fmt(a.ledger.value(POOL.ATP))} kJ · First-Law residual ${fmt(a.ledger.residual())}`),
    );
  };

  const renderHud = (): void => {
    const t = world.lastTelemetry;
    hud.textContent = `Tick ${world.tick} · ${world.weather} · ${world.domeTempKelvin.toFixed(1)} K\nFirst-Law max |ΔE|/E = ${fmt(t.firstLawMaxAgentResidual)} · C err ${fmt(t.totalCarbonMassError)}\nTreaties A${t.activeTreaties.alliances} T${t.activeTreaties.truces} W${t.activeTreaties.wars}`;
    const s = renderer.getStatus();
    hudRight.textContent = `${s.backend.toUpperCase()}${s.avgFrameMs > 0 ? ` · ${s.avgFrameMs.toFixed(0)} ms` : ''}`;
    hudRight.title = s.reason;
  };

  const publish = (): void => {
    renderer.pushSnapshot(snapshotOf(), performance.now());
    renderHud();
    renderInspector();
    renderLens();
  };

  const stepWorld = (n: number): void => {
    const t0 = performance.now();
    for (let i = 0; i < n; i++) {
      world.step(0.1);
      tempHistory.push(world.domeTempKelvin); if (tempHistory.length > 240) tempHistory.shift();
      residualHistory.push(world.lastTelemetry.firstLawMaxAgentResidual); if (residualHistory.length > 240) residualHistory.shift();
    }
    const ms = (performance.now() - t0) / n;
    stepMsAvg = stepMsAvg === 0 ? ms : stepMsAvg * 0.9 + ms * 0.1;
    publish();
  };

  function selectLens(d: VisualDomain): void {
    lens = d;
    for (const b of lensBar.querySelectorAll<HTMLButtonElement>('.cosmos-lens')) {
      const on = b.dataset.lens === d;
      b.classList.toggle('active', on); b.setAttribute('aria-selected', String(on));
    }
    const cam = LENS_CAMERA[d];
    if (cam) { renderer.cameraMode = cam; camSelect.value = cam; }
    renderLens();
  }

  function selectSpecies(i: number): void {
    selected = i;
    for (const b of speciesList.querySelectorAll<HTMLButtonElement>('.cosmos-species')) b.classList.toggle('active', b.dataset.species === LINEAGE_SPECIES_25[i]!.id);
    publish();
  }

  let timer = 0;
  playBtn.addEventListener('click', () => {
    playing = !playing;
    playBtn.textContent = playing ? '❚❚ Pause' : '▶ Play';
    if (playing) timer = window.setInterval(() => stepWorld(1), 100);
    else window.clearInterval(timer);
  });
  stepBtn.addEventListener('click', () => stepWorld(10));
  resetBtn.addEventListener('click', () => {
    const v = Math.round(Number(seedInput.value));
    seed = Number.isFinite(v) ? Math.max(100, Math.min(999, v)) : 137;
    seedInput.value = String(seed);
    world = new OmniBiomeDomeWorld(seed);
    tempHistory.length = 0; residualHistory.length = 0;
    publish();
  });
  camSelect.addEventListener('change', () => { renderer.cameraMode = camSelect.value as CameraMode; });

  selectLens('WORLD');
  selectSpecies(0);
  refreshWse();
  renderer.start();

  return {
    dispose(): void {
      window.clearInterval(timer);
      renderer.stop();
    },
  };
}
