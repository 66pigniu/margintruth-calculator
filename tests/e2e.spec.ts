import { expect, test } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOT_DIR = path.join(ROOT, 'evidence');

test('MarginTruth desktop + mobile E2E, live calc, persistence, export & 3 screenshots', async ({ page }) => {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  // 1. Desktop 1440x900 Light English (SEO primary view)
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.locator('h1')).toContainText('MarginTruth');
  await expect(page.locator('.p-card')).toHaveCount(4);
  await expect(page.locator('.waterfall-svg')).toBeVisible();

  // Verify JSON-LD SEO structured data present in DOM
  const ldCount = await page.locator('script[type="application/ld+json"]').count();
  expect(ldCount).toBeGreaterThanOrEqual(2);

  // Screenshot 1: Desktop light English (full page)
  await page.screenshot({ path: path.join(SHOT_DIR, '01_desktop_light.png'), fullPage: true });

  // 2. Switch to Etsy 2026 preset & verify live calculation change
  const initialSummary = await page.evaluate(() => (window as any).__MARGINTRUTH__.getSummary());
  await page.click('[data-preset="etsy-3d-print"]');
  const etsyPresetSummary = await page.evaluate(() => (window as any).__MARGINTRUTH__.getSummary());
  expect(etsyPresetSummary.inputs.region).toBe('UK');
  expect(etsyPresetSummary.inputs.etsyOffsiteAdsPct).toBe(15);
  expect(etsyPresetSummary.results[1].platformFeesTotal).not.toEqual(initialSummary.results[1].platformFeesTotal);

  // 3. Edit selling price live and verify recalculation + preset active state clears
  const priceInput = page.locator('#inp-sellingPrice');
  await priceInput.fill('39.99');
  await expect(page.locator('.preset-btn.active')).toHaveCount(0);
  const editedSummary = await page.evaluate(() => (window as any).__MARGINTRUTH__.getSummary());
  expect(editedSummary.inputs.sellingPrice).toBe(39.99);
  expect(editedSummary.results[0].grossRevenue).toBeGreaterThan(etsyPresetSummary.results[0].grossRevenue);

  // 4. Save SKU and verify persistence after reload
  await page.click('#btn-save-sku');
  await expect(page.locator('.sku-table tbody tr')).toHaveCount(1);

  // 5. Verify PNG DataURL, CSV content, and Share URL roundtrip
  const pngDataUrl: string = await page.evaluate(() => (window as any).__MARGINTRUTH__.getPngPreview());
  const csvText: string = await page.evaluate(() => (window as any).__MARGINTRUTH__.getCsvPreview());
  const shareUrl: string = await page.evaluate(() => (window as any).__MARGINTRUTH__.getShareUrl());
  expect(pngDataUrl.startsWith('data:image/png;base64,')).toBe(true);
  expect(pngDataUrl.length).toBeGreaterThan(20_000);
  expect(csvText).toContain('BreakEven_ROAS');
  expect(shareUrl).toContain('p=39.99');

  // 6. Toggle Chinese + Dark Mode and capture Screenshot 2
  await page.click('#btn-locale');
  await page.click('#btn-theme');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('.hero h2')).toContainText('幻觉利润');
  await page.screenshot({ path: path.join(SHOT_DIR, '02_desktop_dark_zh.png'), fullPage: true });

  // 7. Navigate via Share URL & verify persisted SKU + restored query params + no stale preset highlight
  await page.goto(shareUrl);
  await expect(page.locator('.preset-btn.active')).toHaveCount(0);
  const restored = await page.evaluate(() => (window as any).__MARGINTRUTH__.getSummary());
  expect(restored.inputs.sellingPrice).toBe(39.99);
  expect(restored.inputs.region).toBe('UK');
  await expect(page.locator('.sku-table tbody tr')).toHaveCount(1);

  // 8. Mobile 390x844 responsive check (no horizontal document overflow + full page capture)
  await page.click('#btn-locale'); // back to EN
  await page.click('#btn-theme');  // back to light
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const overflowPx = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflowPx).toBeLessThanOrEqual(2);
  await page.screenshot({ path: path.join(SHOT_DIR, '03_mobile_responsive.png'), fullPage: true });

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
