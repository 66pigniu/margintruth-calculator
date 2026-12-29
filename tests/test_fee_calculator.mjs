import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const calcPath = path.join(ROOT, 'dist-engine/feeCalculator.js');
const presetPath = path.join(ROOT, 'dist-engine/presets.js');

if (!fs.existsSync(calcPath)) {
  console.error('Missing dist-engine/feeCalculator.js. Run `npm run build` first.');
  process.exit(1);
}

const { compareAllPlatforms, solveRecommendedPrice } = await import(pathToFileURL(calcPath).href);
const { DEFAULT_INPUTS, PRESET_SCENARIOS } = await import(pathToFileURL(presetPath).href);

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`PASS | ${name}`);
}

test('1. TikTok Shop US (6%) vs UK (9%) + creator affiliate fee accuracy', () => {
  const us = compareAllPlatforms({ ...DEFAULT_INPUTS, region: 'US', sellingPrice: 100, buyerShipping: 0, cogs: 20, sellerShippingCost: 5, packagingCost: 0, returnRatePct: 0, adCpa: 0, tiktokAffiliatePct: 15, tiktokFbtFee: 0 });
  const ttUs = us.results.find((r) => r.id === 'tiktok');
  assert.equal(ttUs.platformFeesTotal, 6.0);
  assert.equal(ttUs.affiliateAndAdsTotal, 15.0);
  assert.equal(ttUs.netProfit, 54.0);

  const uk = compareAllPlatforms({ ...DEFAULT_INPUTS, region: 'UK', sellingPrice: 100, buyerShipping: 0, cogs: 20, sellerShippingCost: 5, packagingCost: 0, returnRatePct: 0, adCpa: 0, tiktokAffiliatePct: 15, tiktokFbtFee: 0 });
  const ttUk = uk.results.find((r) => r.id === 'tiktok');
  assert.equal(ttUk.platformFeesTotal, 9.0);
  assert.equal(ttUk.netProfit, 51.0);
});

test('2. Etsy 2026 charges 6.5% on item + shipping, UK regulatory fee, and $100 Offsite Ads cap', () => {
  const res = compareAllPlatforms({ ...DEFAULT_INPUTS, region: 'UK', sellingPrice: 80, buyerShipping: 20, cogs: 15, sellerShippingCost: 10, packagingCost: 0, returnRatePct: 0, adCpa: 0, etsyOffsiteAdsPct: 15 });
  const etsy = res.results.find((r) => r.id === 'etsy');
  // gross=100: listing 0.20 + tx 6.50 + UK pay (4.00+0.20=4.20) + UK reg 0.32 + offsite 15.00 = 26.22
  assert.equal(etsy.platformFeesTotal, 26.22);

  // Verify $100 Offsite Ads single-order cap on $1000 order (15% would be $150 -> capped at $100)
  const big = compareAllPlatforms({ ...DEFAULT_INPUTS, region: 'US', sellingPrice: 1000, buyerShipping: 0, cogs: 200, sellerShippingCost: 0, packagingCost: 0, returnRatePct: 0, adCpa: 0, etsyOffsiteAdsPct: 15 });
  const bigEtsy = big.results.find((r) => r.id === 'etsy');
  const offsiteItem = bigEtsy.feeBreakdown.find((f) => f.key === 'offsite');
  assert.equal(offsiteItem.amount, 100.0);
});

test('3. Amazon FBA enforces $0.30 minimum referral fee and FBA fulfillment deduction', () => {
  const tiny = compareAllPlatforms({ ...DEFAULT_INPUTS, sellingPrice: 1.0, buyerShipping: 0, cogs: 0.2, sellerShippingCost: 0, packagingCost: 0, returnRatePct: 0, adCpa: 0, amazonReferralPct: 15, amazonFbaFee: 3.5 });
  const amz = tiny.results.find((r) => r.id === 'amazon');
  const ref = amz.feeBreakdown.find((f) => f.key === 'referral');
  assert.equal(ref.amount, 0.3);
  assert.equal(amz.platformFeesTotal, 3.8);
});

test('4. Shopify processing fee (2.9% + $0.30) + app amortization accuracy', () => {
  const res = compareAllPlatforms({ ...DEFAULT_INPUTS, sellingPrice: 100, buyerShipping: 0, cogs: 20, sellerShippingCost: 5, packagingCost: 0, returnRatePct: 0, adCpa: 10, shopifyPaymentPct: 2.9, shopifyPaymentFixed: 0.3, shopifyAppPerOrder: 0.8 });
  const shop = res.results.find((r) => r.id === 'shopify');
  assert.equal(shop.platformFeesTotal, 4.0);
  assert.equal(shop.preAdProfit, 71.0);
  assert.equal(shop.netProfit, 61.0);
  assert.equal(shop.maxCpa, 71.0);
  assert.equal(shop.breakEvenRoas, 1.41);
});

test('5. Reverse target-margin price solver closes within 0.08% across all 4 platforms', () => {
  const base = { ...DEFAULT_INPUTS, targetMarginPct: 25, etsyOffsiteAdsPct: 12 };
  for (const id of ['tiktok', 'etsy', 'amazon', 'shopify']) {
    const rec = solveRecommendedPrice(id, base);
    assert.ok(rec !== null && rec > base.cogs, `${id} should produce a valid recommended price`);
    const verify = compareAllPlatforms({ ...base, sellingPrice: rec }).results.find((r) => r.id === id);
    assert.ok(Math.abs(verify.netMarginPct - 25) < 0.08, `${id} margin ${verify.netMarginPct} expected ~25%`);
  }
});

test('6. Loss-making order marks status=loss and breakEvenRoas=null when preAdProfit <= 0', () => {
  const loss = compareAllPlatforms({ ...DEFAULT_INPUTS, sellingPrice: 10, buyerShipping: 0, cogs: 12, sellerShippingCost: 4, packagingCost: 1, adCpa: 2 });
  for (const r of loss.results) {
    assert.equal(r.status, 'loss');
    assert.ok(r.netProfit < 0);
    assert.equal(r.breakEvenRoas, null);
    assert.equal(r.maxCpa, 0);
  }
});

test('7. All 4 preset scenarios evaluate cleanly with zero NaN/Infinity values', () => {
  for (const preset of PRESET_SCENARIOS) {
    const summary = compareAllPlatforms(preset.inputs);
    assert.equal(summary.results.length, 4);
    for (const r of summary.results) {
      assert.ok(Number.isFinite(r.netProfit) && Number.isFinite(r.netMarginPct) && Number.isFinite(r.roiPct));
    }
  }
});

test('8. Negative or NaN inputs are safely sanitized without throwing', () => {
  const res = compareAllPlatforms({ ...DEFAULT_INPUTS, sellingPrice: -50, cogs: Number.NaN, returnRatePct: 999 });
  assert.equal(res.inputs.sellingPrice, 0);
  assert.equal(res.inputs.cogs, 0);
  assert.equal(res.inputs.returnRatePct, 60);
  const etsyZero = res.results.find((r) => r.id === 'etsy');
  assert.equal(etsyZero.platformFeesTotal, 0);
});

test('9. High-cost product expands solver upper bound past $50,000 cleanly', () => {
  const rec = solveRecommendedPrice('shopify', { ...DEFAULT_INPUTS, sellingPrice: 20000, cogs: 30000, sellerShippingCost: 500, adCpa: 2000, targetMarginPct: 25 });
  assert.ok(rec !== null && rec > 40000, `expected high-ticket price > 40000, got ${rec}`);
  const verify = compareAllPlatforms({ ...DEFAULT_INPUTS, sellingPrice: rec, cogs: 30000, sellerShippingCost: 500, adCpa: 2000, targetMarginPct: 25 }).results.find((r) => r.id === 'shopify');
  assert.ok(Math.abs(verify.netMarginPct - 25) < 0.08);
});

console.log(JSON.stringify({ check: 'test_fee_calculator', pass: true, total_tests: passed, failed: 0 }, null, 2));
