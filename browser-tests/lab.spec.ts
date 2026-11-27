import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Simulation } from '../src/simulation.ts';
import { createFoundationOrgans } from '../src/biology/runtime-organs.ts';

const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
async function ready(page: Page) {
  await page.goto('/');
  await expect(page.locator('#run-toggle')).toBeEnabled();
  await expect(page.locator('#error-banner')).toBeHidden();
}

test('built browser worker matches Node at 10,000 ticks and round-trips checkpoints', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await ready(page);
  for (let step = 1; step <= 5; ++step) {
    await page.locator('#step').click();
    await expect(page.locator('#tick-value')).toHaveText((step * 2000).toLocaleString('en-US'));
  }
  await page.locator('#tab-record').click();
  await expect(page.locator('#backend-value')).toContainText('compiled WASM');
  await expect(page.locator('#capability-summary')).toContainText('WASM available');
  await expect(page.locator('#capability-summary')).toContainText('shared-seqlock');
  const saved = page.waitForEvent('download');
  await page.locator('#save-snapshot').click();
  const download = await saved;
  const path = await download.path();
  expect(path).toBeTruthy();
  const bytes = await readFile(path!);
  const nodeSim = new Simulation(); nodeSim.advance(10000);
  expect(digest(bytes)).toBe(digest(nodeSim.snapshot()));
  await expect(page.locator('#snapshot-hash')).toHaveText(digest(bytes));
  await page.locator('#reset').click();
  await expect(page.locator('#tick-value')).toHaveText('0');
  await page.locator('#snapshot-file').setInputFiles({ name: 'resume.alifebin', mimeType: 'application/octet-stream', buffer: bytes });
  await expect(page.locator('#tick-value')).toHaveText('10,000');
  const broken = Buffer.from(bytes); broken[broken.length - 1] ^= 1;
  await page.locator('#snapshot-file').setInputFiles({ name: 'corrupt.alifebin', mimeType: 'application/octet-stream', buffer: broken });
  await expect(page.locator('#error-banner')).toBeVisible();
  await expect(page.locator('#tick-value')).toHaveText('10,000');
  expect(errors).toEqual([]);
});

test('nonisolated browser selects bounded transfers and preserves canonical checkpoints', async ({ page }) => {
  await page.route('**/*', async route => {
    const response = await route.fetch();
    const headers = response.headers();
    delete headers['cross-origin-opener-policy']; delete headers['cross-origin-embedder-policy'];
    await route.fulfill({ response, headers });
  });
  await ready(page);
  expect(await page.evaluate(() => crossOriginIsolated)).toBe(false);
  for (let step = 1; step <= 5; step++) {
    await page.locator('#step').click();
    await expect(page.locator('#tick-value')).toHaveText((step * 2000).toLocaleString('en-US'));
  }
  await page.locator('#tab-record').click();
  await expect(page.locator('#capability-summary')).toContainText('double-buffer-transfer');
  const saved = page.waitForEvent('download'); await page.locator('#save-snapshot').click();
  const path = await (await saved).path();
  const expected = new Simulation(); expected.advance(10000);
  expect(digest(await readFile(path!))).toBe(digest(expected.snapshot()));
  await expect(page.locator('#error-banner')).toBeHidden();
});

test('practice controls, interventions and pause operate on the live worker', async ({ page }) => {
  await ready(page);
  await page.locator('#seed-input').fill('5001'); await page.locator('#reset').click();
  await expect(page.locator('#error-banner')).toBeVisible();
  await expect(page.locator('#tick-value')).toHaveText('0');
  await page.locator('#dismiss-error').click();
  await page.locator('#seed-input').fill('443'); await page.locator('#reset').click();
  await page.locator('#food').uncheck({ force: true });
  await page.locator('#lesion').selectOption('digestion');
  await page.locator('#step').click(); await expect(page.locator('#tick-value')).toHaveText('2,000');
  await expect(page.locator('#food')).not.toBeChecked();
  await expect(page.locator('#lesion')).toHaveValue('digestion');
  await page.locator('#speed').selectOption('60');
  await page.locator('#run-toggle').click();
  await expect.poll(async () => Number((await page.locator('#tick-value').textContent())!.replaceAll(',', ''))).toBeGreaterThan(120000);
  await page.locator('#run-toggle').click();
  await expect(page.locator('#run-toggle')).toContainText('Run');
  const paused = await page.locator('#tick-value').textContent();
  await page.waitForTimeout(250);
  await expect(page.locator('#tick-value')).toHaveText(paused!);
  await expect(page.locator('#error-banner')).toBeHidden();
});

test('catalogue is honest, keyboard reachable, and fits a mobile viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await ready(page);
  await page.locator('#tab-milestones').click();
  await expect(page.locator('#partial-count')).toHaveText('0');
  await expect(page.locator('#planned-count')).toHaveText('0');
  await expect(page.locator('#implemented-count')).toHaveText('100');
  await page.locator('#milestone-filter').selectOption('all');
  await expect(page.locator('.milestone-row')).toHaveCount(100);
  const dimensions = await page.evaluate(() => ({ page: document.documentElement.scrollWidth, viewport: innerWidth }));
  expect(dimensions.page).toBeLessThanOrEqual(dimensions.viewport);
  await page.locator('#tab-overview').focus(); await page.keyboard.press('ArrowRight');
  await expect(page.locator('#tab-physiology')).toHaveAttribute('aria-selected', 'true');
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/genesis-lab-mobile.png', fullPage: true });
});

test('live desktop laboratory renders without errors', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await ready(page);
  await page.locator('#speed').selectOption('60'); await page.locator('#run-toggle').click();
  await expect.poll(async () => Number((await page.locator('#tick-value').textContent())!.replaceAll(',', ''))).toBeGreaterThan(120000);
  await page.locator('#run-toggle').click();
  await expect(page.locator('#run-toggle')).toContainText('Run');
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/genesis-lab-desktop.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('typed live physiology commands conserve energy and match Node through governed rendering', async ({ page }) => {
  await ready(page);
  await page.locator('#tab-physiology').click();
  await page.locator('#blood-target').fill('0.045');
  await page.locator('#basal-load').fill('1.25');
  await page.locator('#apply-conditions').click();
  await expect(page.locator('.bio-cell').filter({ hasText: 'BASAL MULTIPLIER' }).locator('strong')).toHaveText('1.25000');
  await page.locator('#nutrient-bolus').fill('0.02'); await page.locator('#give-bolus').click();
  await expect(page.locator('#pool-1')).toHaveText('0.06000');
  await expect(page.locator('#energy-total')).toHaveText('1.00000 kJ');
  for (let step = 1; step <= 5; step++) {
    await page.locator('#step').click();
    await expect(page.locator('#tick-value')).toHaveText((step * 2000).toLocaleString('en-US'));
  }
  await page.locator('#tab-overview').click();
  await page.locator('#tab-record').click();
  await expect(page.locator('#governor-summary')).toContainText('observer work EMA');
  const saved = page.waitForEvent('download'); await page.locator('#save-snapshot').click();
  const path = await (await saved).path();
  const sim = new Simulation(), organs = createFoundationOrgans(sim);
  organs.get('controller')!.writeState('bloodSetpoint', 0.045, 'kJ');
  organs.get('controller')!.writeState('basalMultiplier', 1.25, '1');
  organs.get('digestion')!.stimulate('gut', 0.02, 'kJ'); sim.advance(10000);
  expect(digest(await readFile(path!))).toBe(digest(sim.snapshot()));
  await expect(page.locator('#error-banner')).toBeHidden();
});

test('complete source browser is bounded, searchable and leaves canonical simulation unchanged', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await ready(page);
  await page.locator('#tab-requirements').click();
  await expect(page.locator('#source-count')).toContainText('2,343 indexed records');
  await expect(page.locator('.source-record')).toHaveCount(50);
  await page.locator('#source-group').selectOption('executable_checks_825');
  await expect(page.locator('#source-count')).toContainText('825 matches');
  await page.locator('#source-next').click();
  await expect(page.locator('#source-page')).toHaveText('51–100 of 825');
  await page.locator('#source-search').fill('SOFT25');
  await page.locator('.source-record').filter({ has: page.locator('.source-record-id', { hasText: /^SOFT25$/ }) }).click();
  await expect(page.locator('#source-detail-body')).toContainText('Anaerobic lactate');
  await expect(page.locator('#source-detail-status')).toContainText('Implemented code & test mapping · empirically qualified');
  await page.locator('#source-group').selectOption('milestones_dag_100');
  await page.locator('#source-search').fill('M008');
  await page.locator('.source-record').filter({ has: page.locator('.source-record-id', { hasText: /^M008$/ }) }).click();
  await expect(page.locator('#source-detail-mapping')).toContainText('runtime-organs.ts');
  await page.locator('#source-group').selectOption('diagram_supplements');
  await page.locator('#source-search').fill('');
  await expect(page.locator('.source-record')).toHaveCount(3);
  for (let step = 1; step <= 5; step++) {
    await page.locator('#step').click();
    await expect(page.locator('#tick-value')).toHaveText((step * 2000).toLocaleString('en-US'));
  }
  await page.locator('#source-search').fill('<img src=x onerror=alert(1)>');
  await expect(page.locator('#source-page')).toHaveText('No matches');
  await page.locator('#source-search').fill('');
  await page.locator('.source-record').first().click();
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/genesis-lab-requirements.png', fullPage: true });
  await page.locator('#tab-record').click();
  const saved = page.waitForEvent('download'); await page.locator('#save-snapshot').click();
  const path = await (await saved).path();
  const sim = new Simulation(); sim.advance(10000);
  expect(digest(await readFile(path!))).toBe(digest(sim.snapshot()));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#tab-requirements').click();
  await expect(page.locator('#source-group')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: 'artifacts/genesis-lab-requirements-mobile.png', fullPage: true });
  expect(errors).toEqual([]);
});

test('M099 & HW20: 19-Tab Master Control Center, 14 SVG Models, and Live Lossless Export preserve 0-bit SHA-256 parity with headless across 10,000 ticks', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await ready(page);

  // Open 19-Tab Master Control Center and enable simultaneous HW20 19-tab mode
  await page.locator('#tab-master19').click();
  await page.locator('#toggle-all-19').check({ force: true });
  await expect(page.locator('.master-tab-card')).toHaveCount(19);
  await expect(page.locator('.drill-pill')).toHaveCount(6);
  await page.locator('.drill-pill').nth(5).click();
  await expect(page.locator('#drilldown-readout')).toContainText('Parquet');

  // Step 10,000 ticks while all 19 tabs are open simultaneously
  for (let step = 1; step <= 5; step++) {
    await page.locator('#step').click();
    await expect(page.locator('#tick-value')).toHaveText((step * 2000).toLocaleString('en-US'));
  }

  // Trigger live Parquet export from Tab 18
  const exportDownload = page.waitForEvent('download');
  await page.locator('#run-lossless-export').click();
  const parquetFile = await exportDownload;
  expect(parquetFile.suggestedFilename()).toContain('.parquet');
  await expect(page.locator('#export-receipt-line')).toContainText('Exported');

  // Inspect 14 Architecture SVG Models view
  await page.locator('#tab-atlas').click();
  await expect(page.locator('#atlas-selector button')).toHaveCount(14);
  await page.locator('#atlas-selector button').nth(13).click();
  await expect(page.locator('.atlas-svg')).toBeVisible();

  // Save .alifebin checkpoint and prove 0-bit SHA-256 equality with pure headless Node Simulation
  await page.locator('#tab-record').click();
  const snapDownload = page.waitForEvent('download');
  await page.locator('#save-snapshot').click();
  const snapPath = await (await snapDownload).path();
  const headless = new Simulation();
  headless.advance(10000);
  expect(digest(await readFile(snapPath!))).toBe(digest(headless.snapshot()));
  expect(errors).toEqual([]);
});

test('9 Suites (825 Checks: 14 Butlin, 10 Frameworks, 25 CQM, 100 Freak, 500 Life, 100 Novel, 12 WSE, 40 Soft, 24 HW) and Headless 2D Creature World render & step cleanly', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  await ready(page);

  await page.locator('#tab-suites').click();
  await expect(page.locator('#suites-total-badge')).toHaveText('825 / 825 QUALIFIED', { timeout: 30_000 });
  await expect(page.locator('.suite-score-card')).toHaveCount(9);
  await expect(page.locator('.suite-item-row')).toHaveCount(14); // Default L1_BUTLIN14 = 14 rows

  await page.locator('.suite-score-card[data-sel="L2_FRAMEWORKS10"]').click();
  await expect(page.locator('.suite-item-row')).toHaveCount(10);

  await page.locator('.suite-score-card[data-sel="L3_CQM25"]').click();
  await expect(page.locator('.suite-item-row')).toHaveCount(25);

  await page.locator('.suite-score-card[data-sel="L4_FREAK100"]').click();
  await expect(page.locator('#active-list-heading')).toContainText('100 / 100 Qualified');
  await expect(page.locator('.suite-item-row')).toHaveCount(50);

  await page.locator('.cat-pill[data-sel="CAT_ERRATA95"]').click();
  await expect(page.locator('#active-list-heading')).toContainText('95 Closed Audit');

  // Open Headless 2D Creature World (Zero 3D) and advance 50 frames (2.5s = 5,000 base ticks)
  await page.locator('#tab-world').click();
  await expect(page.locator('#world-hash-line')).toContainText('Frame 0');
  await page.locator('#world-step-50').click();
  await expect(page.locator('#world-hash-line')).toContainText('Frame 50');
  const hashLine50 = (await page.locator('#world-hash-line').textContent()) ?? '';
  const match50 = /First-Law \|ΔE\|=([0-9.eE+-]+)/.exec(hashLine50);
  expect(match50).toBeTruthy();
  expect(Number(match50![1])).toBeLessThan(1e-12);
  await expect(page.locator('#world-events-list')).toContainText('squeezed_crevice');
  await expect(page.locator('#world-events-list')).toContainText('sampled_toxic_berry');
  // Real-time visceral physics: at 2.5s (Frame 50), slow GI lumen->portal trace has NOT yet induced aversion!
  await expect(page.locator('#world-events-list')).not.toContainText('learned_garcia_aversion');

  // Advance +1,600 frames (80s real simulated time = 1,650 frames total) to verify real-time 15s enthalpy audit & slow GI aversion
  await page.locator('#world-step-1600').click();
  await expect(page.locator('#world-hash-line')).toContainText('Frame 1650');
  const hashLine1650 = (await page.locator('#world-hash-line').textContent()) ?? '';
  const match1650 = /First-Law \|ΔE\|=([0-9.eE+-]+)/.exec(hashLine1650);
  expect(match1650).toBeTruthy();
  expect(Number(match1650![1])).toBeLessThan(1e-12);
  await expect(page.locator('#world-events-list')).toContainText('audited_sweet_decoy');
  await expect(page.locator('#world-events-list')).toContainText('learned_garcia_aversion');
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/genesis-lab-creature-world.png', fullPage: true });

  // Mobile layout check on 9 Suites view
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#tab-suites').click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

test('Tab 10 Omni-Dome AAA: WebGL2/Canvas2D viewport, all 16 visual domains, 25-species bestiary, Weight-Space SHA-256 rollback & 100-Pass Forensic Crucible', async ({ page }) => {
  test.setTimeout(60_000);
  const errors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  await ready(page);

  await page.locator('#tab-cosmos').click();
  await expect(page.locator('#cosmos-viewport')).toBeVisible({ timeout: 25_000 });
  await expect(page.locator('#cosmos-hud')).toContainText('Tick 0');

  // Step the 25-species 3-stratum world by 10 ticks and confirm First-Law closure on live HUD
  await page.locator('#cosmos-step').click();
  await expect(page.locator('#cosmos-hud')).toContainText('Tick 10');
  const hudText = (await page.locator('#cosmos-hud').textContent()) ?? '';
  const flMatch = /First-Law max \|ΔE\|\/E = ([0-9.eE+-]+)/.exec(hudText);
  expect(flMatch).toBeTruthy();
  expect(Number(flMatch![1])).toBeLessThan(1e-12);

  // Verify the rendered viewport canvas actually drew non-uniform pixels (not blank)
  await page.waitForTimeout(200);
  const nonBlankPixels = await page.evaluate(() => {
    const c = document.getElementById('cosmos-viewport') as HTMLCanvasElement | null;
    if (!c || c.width === 0 || c.height === 0) return false;
    const url = c.toDataURL('image/png');
    return url.length > 2000;
  });
  expect(nonBlankPixels).toBe(true);

  // Switch through all 16 visual domains and confirm each renders its title cleanly
  const domains16 = [
    'WORLD', 'BODY', 'HABITAT', 'ECOLOGY', 'ENVIRONMENT', 'GAME THEORY', 'BIOSPHERE', 'DOME',
    'AQUATICS', 'SPACE', 'MATERIALS', 'CYCLE OF LIFE', 'PLATFORMS', 'SENSORIES', 'CHEMISTRY', 'PHYSICS',
  ];
  await expect(page.locator('.cosmos-lens')).toHaveCount(16);
  for (const d of domains16) {
    await page.locator(`.cosmos-lens[data-lens="${d}"]`).click();
    await expect(page.locator('#cosmos-lens-title')).toHaveText(d);
  }
  // Return to WORLD lens for screenshot
  await page.locator('.cosmos-lens[data-lens="WORLD"]').click();

  // Select a species from the 25-species bestiary and verify inspector updates
  await expect(page.locator('.cosmos-species')).toHaveCount(25);
  await page.locator('.cosmos-species[data-species="SP09_XENOMIMIC_BELL_TWINS"]').click();
  await expect(page.locator('#cosmos-inspector')).toContainText('Xenomimic Entangled Cuttle-Pair');

  // Direct Weight-Space / Tensor / Precision programmer: checkpoint -> Muon -> MPS -> Rollback exact SHA-256
  const initialHash = (await page.locator('#wse-hash').textContent()) ?? '';
  expect(initialHash).toContain('SHA-256 ');
  await page.locator('#wse-muon').click();
  await expect(page.locator('#wse-last-op')).toContainText('Muon:');
  const postMuonHash = (await page.locator('#wse-hash').textContent()) ?? '';
  expect(postMuonHash).not.toBe(initialHash);
  await page.locator('#wse-mps-apply').click();
  await expect(page.locator('#wse-last-op')).toContainText('✓');
  await page.locator('#wse-rollback').click();
  await expect(page.locator('#wse-last-op')).toContainText('bit-identical to saved checkpoint');
  expect(await page.locator('#wse-hash').textContent()).toBe(initialHash);

  // Run the 100-Pass Forensic Crucible live in browser
  await page.locator('#crucible-run').click();
  await expect(page.locator('#crucible-summary')).toContainText('100 / 100 passes strictly improved', { timeout: 15_000 });
  await expect(page.locator('.crucible-row')).toHaveCount(100);

  // Capture desktop full-page screenshot for visual inspection
  await mkdir('artifacts', { recursive: true });
  await page.screenshot({ path: 'artifacts/genesis-lab-aaa-omni-dome.png', fullPage: true });

  // Mobile 390x844 responsiveness check on Tab 10
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  // Verify forced WebGL2 shader compiles/links with zero JS/console errors (gracefully falls back only if no WebGL2)
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?renderer=webgl2');
  await expect(page.locator('#run-toggle')).toBeEnabled();
  await expect(page.locator('#error-banner')).toBeHidden();
  await page.locator('#tab-cosmos').click();
  await expect(page.locator('#cosmos-viewport')).toBeVisible({ timeout: 25_000 });
  await page.waitForTimeout(250);
  const backendUsed = await page.locator('#cosmos-viewport').getAttribute('data-renderer');
  const backendReason = await page.locator('#cosmos-viewport').getAttribute('data-renderer-reason');
  expect(['webgl2', 'canvas2d']).toContain(backendUsed);
  // If WebGL2 was available, confirm our GLSL shader did NOT fail compile/link!
  expect(backendReason ?? '').not.toContain('compile failed');
  expect(backendReason ?? '').not.toContain('link failed');

  expect(errors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
