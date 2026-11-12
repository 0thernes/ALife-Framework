import { test, expect } from '@playwright/test';
import type { Page } from '@playwright/test';
import { readFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { Simulation } from '../src/simulation.ts';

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
