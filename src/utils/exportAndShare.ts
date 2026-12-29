import type { ComparisonSummary, ProductInputs, RegionCode } from '../engine/types.js';

function safeCsvCell(raw: string): string {
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}

export function buildCsvContent(summary: ComparisonSummary): string {
  const header = [
    'SKU',
    'Region',
    'Platform',
    'GrossRevenue_USD',
    'COGS_Fulfillment_USD',
    'PlatformFees_USD',
    'Affiliate_Ads_USD',
    'ReturnLoss_USD',
    'NetProfit_USD',
    'NetMargin_Pct',
    'ROI_Pct',
    'BreakEven_ROAS',
    'Max_CPA_USD',
    'MinPrice_For_TargetMargin_USD',
  ];
  const rows = summary.results.map((r) => [
    safeCsvCell(summary.inputs.skuName),
    summary.inputs.region,
    safeCsvCell(r.name),
    r.grossRevenue.toFixed(2),
    r.cogsAndFulfillment.toFixed(2),
    r.platformFeesTotal.toFixed(2),
    r.affiliateAndAdsTotal.toFixed(2),
    r.returnLoss.toFixed(2),
    r.netProfit.toFixed(2),
    r.netMarginPct.toFixed(2),
    r.roiPct.toFixed(2),
    r.breakEvenRoas === null ? 'N/A' : `${r.breakEvenRoas.toFixed(2)}x`,
    r.maxCpa.toFixed(2),
    r.recommendedPrice === null ? 'N/A' : r.recommendedPrice.toFixed(2),
  ]);
  return '\uFEFF' + [header.join(','), ...rows.map((line) => line.join(','))].join('\r\n');
}

export function downloadCsv(summary: ComparisonSummary): void {
  const csv = buildCsvContent(summary);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `margintruth-${summary.inputs.region.toLowerCase()}-report.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function renderReportPngDataUrl(summary: ComparisonSummary): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 675;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const bg = ctx.createLinearGradient(0, 0, 1200, 675);
  bg.addColorStop(0, '#0B1220');
  bg.addColorStop(1, '#111C33');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 675);

  ctx.fillStyle = '#10B981';
  ctx.font = '700 18px "Segoe UI", sans-serif';
  ctx.fillText('MARGINTRUTH 2026 · MULTI-PLATFORM PROFIT REALITY CHECK', 48, 56);

  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 32px "Segoe UI", sans-serif';
  ctx.fillText(summary.inputs.skuName.slice(0, 48), 48, 102);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 18px Consolas, monospace';
  ctx.fillText(
    `Region: ${summary.inputs.region}  |  Price: $${summary.inputs.sellingPrice.toFixed(2)}  |  COGS: $${summary.inputs.cogs.toFixed(2)}  |  Ad CPA: $${summary.inputs.adCpa.toFixed(2)}  |  Target Margin: ${summary.inputs.targetMarginPct}%`,
    48,
    138,
  );

  // 4 platform cards
  summary.results.forEach((res, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = 48 + col * 564;
    const y = 172 + row * 212;
    const w = 540;
    const h = 192;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
    ctx.strokeStyle = res.id === summary.bestPlatformId ? '#10B981' : res.status === 'loss' ? '#EF4444' : '#334155';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#E2E8F0';
    ctx.font = '700 22px "Segoe UI", sans-serif';
    ctx.fillText(res.name, x + 22, y + 38);

    const profitColor = res.status === 'loss' ? '#F87171' : res.status === 'thin' ? '#FBBF24' : '#34D399';
    ctx.fillStyle = profitColor;
    ctx.font = '800 38px Consolas, monospace';
    ctx.fillText(`${res.netProfit >= 0 ? '+' : '-'}$${Math.abs(res.netProfit).toFixed(2)}`, x + 22, y + 92);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '600 18px Consolas, monospace';
    ctx.fillText(`Net Margin: ${res.netMarginPct.toFixed(1)}%   |   Fees: $${res.platformFeesTotal.toFixed(2)}`, x + 22, y + 130);
    ctx.fillStyle = '#94A3B8';
    ctx.fillText(
      `Break-Even ROAS: ${res.breakEvenRoas ? `${res.breakEvenRoas.toFixed(2)}x` : 'N/A'}   |   Min Price: ${res.recommendedPrice ? `$${res.recommendedPrice.toFixed(2)}` : 'N/A'}`,
      x + 22,
      y + 162,
    );
  });

  ctx.fillStyle = '#64748B';
  ctx.font = '500 15px Consolas, monospace';
  ctx.fillText('Calculated 100% locally & free at https://66pigniu.github.io/margintruth-calculator/', 48, 636);
  return canvas.toDataURL('image/png');
}

export function downloadReportPng(summary: ComparisonSummary): void {
  const dataUrl = renderReportPngDataUrl(summary);
  if (!dataUrl) return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `margintruth-${summary.inputs.region.toLowerCase()}-card.png`;
  a.click();
}

export function encodeInputsToUrl(inputs: ProductInputs): string {
  const params = new URLSearchParams();
  params.set('sku', inputs.skuName);
  params.set('reg', inputs.region);
  params.set('p', String(inputs.sellingPrice));
  params.set('bs', String(inputs.buyerShipping));
  params.set('c', String(inputs.cogs));
  params.set('ss', String(inputs.sellerShippingCost));
  params.set('pk', String(inputs.packagingCost));
  params.set('rr', String(inputs.returnRatePct));
  params.set('cpa', String(inputs.adCpa));
  params.set('tm', String(inputs.targetMarginPct));
  params.set('ta', String(inputs.tiktokAffiliatePct));
  params.set('tf', String(inputs.tiktokFbtFee));
  params.set('eo', String(inputs.etsyOffsiteAdsPct));
  params.set('ar', String(inputs.amazonReferralPct));
  params.set('af', String(inputs.amazonFbaFee));
  params.set('sp', String(inputs.shopifyPaymentPct));
  params.set('sf', String(inputs.shopifyPaymentFixed));
  params.set('sa', String(inputs.shopifyAppPerOrder));
  const base = `${window.location.origin}${window.location.pathname}`;
  return `${base}?${params.toString()}`;
}

export function decodeInputsFromUrl(fallback: ProductInputs): ProductInputs {
  const q = new URLSearchParams(window.location.search);
  if (!q.has('p')) return { ...fallback };
  const num = (k: string, def: number): number => {
    const v = Number(q.get(k));
    return Number.isFinite(v) ? v : def;
  };
  const regRaw = q.get('reg');
  const region: RegionCode = regRaw === 'UK' || regRaw === 'EU' ? regRaw : 'US';
  const eoRaw = num('eo', fallback.etsyOffsiteAdsPct);
  const etsyOffsiteAdsPct: 0 | 12 | 15 = eoRaw === 12 || eoRaw === 15 ? eoRaw : 0;
  return {
    ...fallback,
    skuName: q.get('sku') || fallback.skuName,
    region,
    sellingPrice: num('p', fallback.sellingPrice),
    buyerShipping: num('bs', fallback.buyerShipping),
    cogs: num('c', fallback.cogs),
    sellerShippingCost: num('ss', fallback.sellerShippingCost),
    packagingCost: num('pk', fallback.packagingCost),
    returnRatePct: num('rr', fallback.returnRatePct),
    adCpa: num('cpa', fallback.adCpa),
    targetMarginPct: num('tm', fallback.targetMarginPct),
    tiktokAffiliatePct: num('ta', fallback.tiktokAffiliatePct),
    tiktokFbtFee: num('tf', fallback.tiktokFbtFee),
    etsyOffsiteAdsPct,
    amazonReferralPct: num('ar', fallback.amazonReferralPct),
    amazonFbaFee: num('af', fallback.amazonFbaFee),
    shopifyPaymentPct: num('sp', fallback.shopifyPaymentPct),
    shopifyPaymentFixed: num('sf', fallback.shopifyPaymentFixed),
    shopifyAppPerOrder: num('sa', fallback.shopifyAppPerOrder),
  };
}
