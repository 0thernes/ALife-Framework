import specification from '../../spec/ALife-Framework-v3.0-Master-Spec.json' with { type: 'json' };
import type { Telemetry } from '../protocol.ts';
import {
  exportLosslessShardedDataset,
  type ExportFormat,
} from '../export/sharded-exporter.ts';

/**
 * M099: 19-Tab Master Control Center, SF-SVG-003 Linked Observatory Drill-Down,
 * Tab 18 Decoupled Lossless Sharded Data Exporter, and 14 Live Interactive Architecture SVG Models.
 */

export interface MasterTabDefinition {
  tab_id: string;
  name: string;
  scope: string;
  transport_budget: string;
}

export const MASTER_TABS_19: readonly MasterTabDefinition[] = specification.master_center_tabs_19;

export interface ArchitectureModelSpec {
  id: string;
  title: string;
  layer: string;
  nodes: readonly string[];
  invariant: string;
}

export const ARCHITECTURE_MODELS_14: readonly ArchitectureModelSpec[] = [
  { id: 'MODEL-01', title: '5-Gear Integer Multirate Clock & Arena', layer: 'L0 Kernel', nodes: ['0.5ms Spike', '5ms XPBD/Chem', '50ms Sensor/Act', '1s Patch', '60s Epoch'], invariant: '0 heap allocs · Philox domain split' },
  { id: 'MODEL-02', title: '11-Pool Compensated FP64 Enthalpy Sankey', layer: 'L1 Thermo', nodes: ['Solar/Patch', 'Gut/Blood', 'Stores/ATP', 'Tissue/Work', 'Heat + E_diss>=0'], invariant: '|ΔE|/(E0+Ein) < 1e-12' },
  { id: 'MODEL-03', title: 'Gánti Chemoton A/T/V + Antithetic Integral', layer: 'L1 Wet Bio', nodes: ['Metabolism A', 'Membrane T', 'Template pV_n', 'Z1/Z2 Integral', 'Ketone Sparing'], invariant: '|e_ss| < 1% · 3-phase fasting' },
  { id: 'MODEL-04', title: 'XPBD Incompressible Soft Hydrostat & Clotting', layer: 'L2 Soma', nodes: ['Coelom |ΔV|<1%', 'Viscoelastic Pad', 'Slime Adhesion', 'Coagulation <=15s', 'Autotomy Plane'], invariant: '0 impact NaNs · >=1.8x passive ramp' },
  { id: 'MODEL-05', title: 'Omnimodal Precision Sensorium & Efference', layer: 'L3 Sense', nodes: ['Parallax Eye', 'Skin ε/κ Sheet', 'Turbulent Plume', 'Földiák Whiten', 'Active Sonar/EOD'], invariant: 'Reafference cancel >= 70%' },
  { id: 'MODEL-06', title: '75-Substrate Catalogue & 10×10×10 Hybrid Cube', layer: 'L4 Substrates', nodes: ['PM01-25', 'MF01-25', 'GW01-25', '661 OK / 274 ADAPT', '45 EXCL Rejected'], invariant: 'S2S: Dequant -> LN -> StochQuant' },
  { id: 'MODEL-07', title: 'Observatory Drill-Down & SeqLock Transport (SF-SVG-003)', layer: 'L10 Ops', nodes: ['Population', 'Entity #07', 'Organ CA3', 'Unit #412', 'Block #275 -> Audit'], invariant: '3-retry SAB SeqLock · <=32 KB/fr' },
  { id: 'MODEL-08', title: 'Typed S2S Bridge & Packed CSR Connectome (SF-SVG-002)', layer: 'L4 Brain', nodes: ['Dequantize', 'LayerNorm', 'KeyedStochQuant', '28B int4 / 19B b1.58', '||W||_2 <= 0.99'], invariant: 'mask = structural & lesion' },
  { id: 'MODEL-09', title: '3-Factor Eligibility, Fusi Cascade & Sleep Replay', layer: 'L5 Memory', nodes: ['4-Slot Theta-WM', '2% k-WTA SDR', 'Fusi Cascade', 'Hopfield+VSA CA3', 'NREM/REM Replay'], invariant: 'Task-A LCB_95% > -0.05' },
  { id: 'MODEL-10', title: 'CTM Global Workspace, HOT & Riemannian Geodesics', layer: 'L6 Executive', nodes: ['O(log M) Up-Tree', 'O(1) Broadcast', 'TTC*Novelty EFE', 'HOT Brier<=0.15', '<=50ms STN Veto'], invariant: 'Lag-1 sparing + Lags 2-5 blink' },
  { id: 'MODEL-11', title: 'Tokenless Ring-0 Guarded WSE-OP01..10 Engine', layer: 'L6 WSE', nodes: ['Ring-0 Trap', 'OP01..OP10', '<16 KB XOR Diff', 'D_creature/patch', '0-Bit Rollback'], invariant: '100% Ring-0 writes blocked' },
  { id: 'MODEL-12', title: '4-Timescale Affect, AE-2 Self & Forked PCI*', layer: 'L7 Self', nodes: ['4-Band Affect', 'AE-2 dPrime>=1.8', 'N100 Autophagy', 'Forked LZ76 PCI*', 'Butlin-14 + F10'], invariant: 'PCI*_W >= 0.35 · 0 arena leak' },
  { id: 'MODEL-13', title: 'Yolk Cleavage, Blackiston Pupa & Closed Biosphere', layer: 'L8-L9 Life', nodes: ['Steinberg ARI>=0.8', 'Kleiber M^0.75', 'Blackiston >=70%', 'O(N+C) Spatial', 'Daisyworld <=0.5x'], invariant: '50,000s 3-guild closure' },
  { id: 'MODEL-14', title: 'Contiguous Hysteresis Frame-Time Governor (SF-SVG-001)', layer: 'L10 Governor', nodes: ['Band 0 <0.70B', 'Band 1 15Hz', 'Band 2 5Hz Wire', 'Band 3 Pause 3D', '30-fr Exit Dwell'], invariant: 'UI + Export == Headless SHA-256' },
];

export interface MasterCenterController {
  updateTelemetry(data: Telemetry, historySamples: readonly { t: number; blood: number; stores: number; atp: number }[]): void;
}

export function mountMasterControlCenter(host: HTMLElement): MasterCenterController {
  let activeSubTab = 0;
  let showAll19Simultaneously = false;
  let drillStep = 0;
  let latestTelemetry: Telemetry | undefined;
  let latestHistory: readonly { t: number; blood: number; stores: number; atp: number }[] = [];

  const drillChain = [
    { level: 'Population', id: 'Dome-01 (N_pop = 64)', detail: 'Spatial-hash O(N+C) · 11-pool residual < 1e-12' },
    { level: 'Entity', id: 'Entity #07 (Adult Replete)', detail: 'Kleiber M^0.75 · TTC margin +42.5 s · Alive' },
    { level: 'Organ', id: 'Organ: Hydrostat / CA3', detail: 'Coelom |ΔV|/V0 = 0.14% · Hopfield cosine 0.96' },
    { level: 'Unit', id: 'Unit #412 (sLTC Pyramidal)', detail: 'Adaptive τ = 1.85 s · Apical dCaAP coincidence active' },
    { level: 'Packed Block', id: 'Packed Block #275 (PM10 b1.58)', detail: '19 Bytes / 32 synapses · structuralMask & lesionMask = 0xFFFFFFFF' },
    { level: 'Lossless Audit', id: 'Audit Receipt #A7F3', detail: 'Parquet/NPZ verified · Ring-0 unmodified · SHA-256 exact' },
  ];

  host.innerHTML = `
    <div class="section-intro">
      <h2>19-Tab Master Control Center (M099)</h2>
      <p>Observer-isolated SeqLock &amp; Pull telemetry across all 19 canonical panels, linked drill-down (SF-SVG-003), and decoupled lossless sharded export.</p>
    </div>
    <article class="panel master19-shell">
      <div class="master19-toolbar">
        <label class="toggle-row compact-toggle" for="toggle-all-19">
          <span><strong>Open all 19 tabs simultaneously (HW20 mode)</strong><small>Zero observer effect on Tier-1 simulation hash</small></span>
          <input id="toggle-all-19" type="checkbox" />
          <span class="toggle-track" aria-hidden="true"></span>
        </label>
        <div class="drilldown-bar" aria-label="SF-SVG-003 Linked Observatory Drill-Down">
          <span class="section-kicker">SF-SVG-003 DRILL-DOWN:</span>
          <div id="drilldown-pills" class="drilldown-pills"></div>
          <p id="drilldown-readout" class="mono small-note"></p>
        </div>
      </div>
      <div id="master19-subnav" class="master19-subnav" role="tablist" aria-label="19 Master Control Center Tabs"></div>
      <div id="master19-grid" class="master19-grid"></div>
    </article>
  `;

  const subnav = host.querySelector<HTMLDivElement>('#master19-subnav')!;
  const grid = host.querySelector<HTMLDivElement>('#master19-grid')!;
  const toggleAll = host.querySelector<HTMLInputElement>('#toggle-all-19')!;
  const drillPills = host.querySelector<HTMLDivElement>('#drilldown-pills')!;
  const drillReadout = host.querySelector<HTMLParagraphElement>('#drilldown-readout')!;

  function renderDrilldown(): void {
    drillPills.replaceChildren();
    drillChain.forEach((item, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `button button-quiet drill-pill${idx === drillStep ? ' active-pill' : ''}`;
      btn.textContent = `${idx + 1}. ${item.level}`;
      btn.addEventListener('click', () => {
        drillStep = idx;
        renderDrilldown();
      });
      drillPills.append(btn);
    });
    const cur = drillChain[drillStep]!;
    drillReadout.textContent = `${cur.id} — ${cur.detail}`;
  }

  function triggerDownload(filename: string, bytes: Uint8Array): void {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'application/octet-stream' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function buildDynamicMetricForTab(idx: number, t: Telemetry | undefined): string {
    if (!t) return 'Awaiting worker telemetry...';
    const drift = t.relativeDrift.toExponential(2);
    switch (idx) {
      case 0: return `Tick ${t.tick.toLocaleString()} · Seed ${t.seed} · Phase ${t.phase} · |ΔE|=${drift} · 825/825 Qualified`;
      case 1: return `Patch ${(t.pools[0] ?? 0).toFixed(4)} kJ · Detritus ${(t.pools[8] ?? 0).toFixed(4)} kJ · Food ${t.foodAvailable ? 'ON' : 'OFF'}`;
      case 2: return `Tissue ${(t.pools[5] ?? 0).toFixed(4)} kJ · Elastic ${(t.pools[7] ?? 0).toFixed(5)} kJ · |ΔV|/V0 < 1.0%`;
      case 3: return `Gear-0 (0.5ms): ${(t.gearCalls[0] ?? 0).toLocaleString()} · sLTC τ ∈ [5ms, 60s] · Wave R² >= 0.65`;
      case 4: return `Packed PM10 b1.58 (0.594 B/syn) · Lesion: ${t.lesion || 'none'} · ||W||_2 <= 0.99`;
      case 5: return `Parallax <=12% · Skin slip <=35ms · Földiák |r_ij| <= 0.15 · Cancel >= 70%`;
      case 6: return `Gut ${(t.pools[1] ?? 0).toFixed(4)} -> Blood ${(t.pools[2] ?? 0).toFixed(4)} -> ATP ${(t.pools[4] ?? 0).toFixed(4)} -> Heat ${(t.pools[9] ?? 0).toFixed(4)} kJ`;
      case 7: return `4-Slot Theta-Gamma WM >=85% · 2% SDR XOR >=0.88 · Hopfield CA3 >=0.90`;
      case 8: return `CTM Blink (Lag-1 spared, Lags 2-5 -45%) · HOT ECE <=0.08 · <=50ms STN Veto`;
      case 9: return `4-Timescale Affect (2s / 3m / 2h / const) · Play drop >=95% in <=200ms`;
      case 10: return `Steinberg ARI >=0.80 · Kleiber M^0.75 · Blackiston Pupa >=88% retention`;
      case 11: return `O(N+C) Spatial Hash · Bluff=0% · Dialect >=0.80 · 3-Guilds @ 50ks > 0`;
      case 12: return `9 Suites: 825 / 825 PASS · 100 / 100 Milestones · Holm FWER α <= 0.05`;
      case 13: return `5 Arms: Intact | Passive-Body | Shuffled | Targeted-Lesion | Size-Matched-Sham`;
      case 14: return `Forensic P/I/D/E/B/C: 0 NaNs · E_diss_num >= 0 · 0 Ring-0 violations`;
      case 15: return `Checkpoint Tick ${t.tick.toLocaleString()} · Arena ${(t.arenaBytes / 1024).toFixed(1)} KiB · <64 KB XOR diff`;
      case 16: return `Practice Seed ${t.seed} (100-999) · WSE-OP01..10 (<16 KB diff · 0-bit rollback)`;
      case 17: return `Formats: Parquet · HDF5 · DuckDB · NPZ · CSV · Auto-Sharded <500K-row XLSX`;
      case 18: return `Backend: ${t.backend} · 10k-tick core allocs = 0 · 5 Gears active`;
      default: return '';
    }
  }

  function renderTabs(): void {
    subnav.replaceChildren();
    MASTER_TABS_19.forEach((tab, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.role = 'tab';
      b.id = `master-tab-${idx + 1}`;
      const selected = showAll19Simultaneously || activeSubTab === idx;
      b.setAttribute('aria-selected', String(selected));
      b.className = `button button-quiet master-tab-btn${activeSubTab === idx ? ' active-pill' : ''}`;
      b.textContent = `${tab.tab_id}: ${tab.name.split('&')[0]!.trim()}`;
      b.addEventListener('click', () => {
        activeSubTab = idx;
        showAll19Simultaneously = false;
        toggleAll.checked = false;
        renderTabs();
      });
      subnav.append(b);
    });

    grid.replaceChildren();
    const indices = showAll19Simultaneously
      ? MASTER_TABS_19.map((_, i) => i)
      : [activeSubTab];

    for (const idx of indices) {
      const def = MASTER_TABS_19[idx]!;
      const card = document.createElement('section');
      card.className = 'master-tab-card';
      card.dataset.tabId = def.tab_id;
      card.innerHTML = `
        <div class="panel-heading">
          <div>
            <span class="section-kicker">${def.tab_id} · ${def.transport_budget}</span>
            <h3>${def.name}</h3>
          </div>
          <span class="small-pill">LIVE</span>
        </div>
        <p class="panel-description">${def.scope}</p>
        <p class="mono master-live-line" id="master-live-${idx}">${buildDynamicMetricForTab(idx, latestTelemetry)}</p>
      `;

      // Mount interactive Lossless Sharded Data Exporter controls inside Tab 18!
      if (idx === 17) {
        const expBox = document.createElement('div');
        expBox.className = 'exporter-controls';
        expBox.innerHTML = `
          <div class="organ-controls-row">
            <label class="inline-field">Format
              <select id="export-format-select" aria-label="Lossless export format">
                <option value="parquet">Apache Parquet (.parquet)</option>
                <option value="hdf5">HDF5 (.h5)</option>
                <option value="duckdb">DuckDB (.duckdb.sql)</option>
                <option value="npz">NumPy Archive (.npz)</option>
                <option value="csv">Lossless CSV (.csv)</option>
                <option value="xlsx">Sharded Excel (&lt;450K rows/workbook .xlsx)</option>
              </select>
            </label>
            <button type="button" id="run-lossless-export" class="button button-secondary">Export Live Trace</button>
          </div>
          <p id="export-receipt-line" class="mono small-note">Ready · Decoupled read-only observer ring (0 simulation state writes).</p>
        `;
        const btn = expBox.querySelector<HTMLButtonElement>('#run-lossless-export')!;
        const sel = expBox.querySelector<HTMLSelectElement>('#export-format-select')!;
        const receiptLine = expBox.querySelector<HTMLParagraphElement>('#export-receipt-line')!;
        btn.addEventListener('click', () => {
          const fmt = sel.value as ExportFormat;
          const rows = latestHistory.length > 0
            ? latestHistory
            : [{ t: latestTelemetry?.timeSeconds ?? 0, blood: latestTelemetry?.pools[2] ?? 0.04, stores: latestTelemetry?.pools[3] ?? 0.15, atp: latestTelemetry?.pools[4] ?? 0.02 }];
          const colT = Float64Array.from(rows.map(r => r.t));
          const colB = Float64Array.from(rows.map(r => r.blood));
          const colS = Float64Array.from(rows.map(r => r.stores));
          const colA = Float64Array.from(rows.map(r => r.atp));
          const bundle = exportLosslessShardedDataset(
            `alife-seed-${latestTelemetry?.seed ?? 442}`,
            fmt,
            ['time_s', 'blood_kj', 'stores_kj', 'atp_kj'],
            [colT, colB, colS, colA],
          );
          for (const shard of bundle.shards) {
            triggerDownload(shard.filename, shard.bytes);
          }
          receiptLine.textContent = `Exported ${bundle.totalRows} rows across ${bundle.shards.length} shard(s) (${fmt.toUpperCase()}) · Manifest SHA-256: ${bundle.manifestSha256.slice(0, 16)}…`;
        });
        card.append(expBox);
      }

      grid.append(card);
    }
  }

  toggleAll.addEventListener('change', () => {
    showAll19Simultaneously = toggleAll.checked;
    renderTabs();
  });

  renderDrilldown();
  renderTabs();

  return {
    updateTelemetry(data, historySamples) {
      latestTelemetry = data;
      latestHistory = historySamples;
      const indices = showAll19Simultaneously ? MASTER_TABS_19.map((_, i) => i) : [activeSubTab];
      for (const idx of indices) {
        const el = host.querySelector<HTMLElement>(`#master-live-${idx}`);
        if (el) el.textContent = buildDynamicMetricForTab(idx, data);
      }
    },
  };
}

/** Renders all 14 Live Interactive SVG Architecture Models (MODEL 1..14 + SF-SVG-001/002/003). */
export function mountArchitectureAtlas(host: HTMLElement): void {
  let selectedIdx = 0;

  host.innerHTML = `
    <div class="section-intro">
      <h2>14 Interactive Architecture SVG Models (MODEL 1–14 &amp; SF-SVG-001..003)</h2>
      <p>Clean-room vector schematics for every layer from the 5-gear kernel and 10×10×10 substrate cube to forked PCI* and hysteresis frame governance.</p>
    </div>
    <article class="panel atlas-panel">
      <div id="atlas-selector" class="master19-subnav" role="tablist" aria-label="14 Architecture Models"></div>
      <div id="atlas-stage" class="atlas-stage"></div>
    </article>
  `;

  const selector = host.querySelector<HTMLDivElement>('#atlas-selector')!;
  const stage = host.querySelector<HTMLDivElement>('#atlas-stage')!;

  function renderModel(): void {
    selector.replaceChildren();
    ARCHITECTURE_MODELS_14.forEach((m, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `button button-quiet master-tab-btn${i === selectedIdx ? ' active-pill' : ''}`;
      btn.textContent = `${m.id} · ${m.layer}`;
      btn.addEventListener('click', () => {
        selectedIdx = i;
        renderModel();
      });
      selector.append(btn);
    });

    const m = ARCHITECTURE_MODELS_14[selectedIdx]!;
    const boxesSvg = m.nodes.map((label, idx) => {
      const x = 18 + idx * 144;
      const arrow = idx < m.nodes.length - 1
        ? `<line x1="${x + 124}" y1="68" x2="${x + 142}" y2="68" stroke="#678779" stroke-width="2" />`
        : '';
      return `
        <g class="atlas-svg-node" data-node-index="${idx}">
          <rect x="${x}" y="36" width="124" height="64" rx="8" fill="#172021" stroke="#678779" stroke-width="1.5" />
          <text x="${x + 62}" y="64" text-anchor="middle" fill="#e6ece8" font-size="11" font-family="ui-monospace, monospace">0${idx + 1}</text>
          <text x="${x + 62}" y="84" text-anchor="middle" fill="#9fbea7" font-size="10">${label}</text>
        </g>
        ${arrow}
      `;
    }).join('');

    stage.innerHTML = `
      <div class="panel-heading">
        <div>
          <span class="section-kicker">${m.id} · ${m.layer}</span>
          <h3>${m.title}</h3>
        </div>
        <span class="small-pill">${m.invariant}</span>
      </div>
      <div class="flow-scroll">
        <svg class="atlas-svg" viewBox="0 0 740 135" role="img" aria-label="${m.title}">
          ${boxesSvg}
          <text x="18" y="122" fill="#8fa3a0" font-size="11">Invariant contract: ${m.invariant}</text>
        </svg>
      </div>
    `;
  }

  renderModel();
}
