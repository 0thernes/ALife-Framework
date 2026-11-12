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
  await expect(page.locator('#partial-count')).toHaveText('15');
  await expect(page.locator('#planned-count')).toHaveText('85');
  await expect(page.locator('#implemented-count')).toHaveText('0');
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
  await expect(page.locator('#source-detail-status')).toContainText('acceptance unverified');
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
