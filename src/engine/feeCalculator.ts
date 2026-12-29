import type {
  ComparisonSummary,
  FeeLineItem,
  MarketplaceId,
  PlatformResult,
  ProductInputs,
  RegionCode,
} from './types.js';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function clampMin0(n: number): number {
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

export function sanitizeInputs(raw: ProductInputs): ProductInputs {
  return {
    ...raw,
    sellingPrice: clampMin0(raw.sellingPrice),
    buyerShipping: clampMin0(raw.buyerShipping),
    cogs: clampMin0(raw.cogs),
    sellerShippingCost: clampMin0(raw.sellerShippingCost),
    packagingCost: clampMin0(raw.packagingCost),
    returnRatePct: Math.min(60, clampMin0(raw.returnRatePct)),
    adCpa: clampMin0(raw.adCpa),
    targetMarginPct: Math.min(85, Math.max(1, clampMin0(raw.targetMarginPct))),
    tiktokAffiliatePct: Math.min(50, clampMin0(raw.tiktokAffiliatePct)),
    tiktokFbtFee: clampMin0(raw.tiktokFbtFee),
    etsyOffsiteAdsPct: raw.etsyOffsiteAdsPct === 12 || raw.etsyOffsiteAdsPct === 15 ? raw.etsyOffsiteAdsPct : 0,
    amazonReferralPct: Math.min(45, clampMin0(raw.amazonReferralPct)),
    amazonFbaFee: clampMin0(raw.amazonFbaFee),
    shopifyPaymentPct: Math.min(15, clampMin0(raw.shopifyPaymentPct)),
    shopifyPaymentFixed: clampMin0(raw.shopifyPaymentFixed),
    shopifyAppPerOrder: clampMin0(raw.shopifyAppPerOrder),
  };
}

function getEtsyRegionRates(region: RegionCode): { payPct: number; payFixed: number; regPct: number } {
  if (region === 'UK') return { payPct: 0.04, payFixed: 0.2, regPct: 0.0032 };
  if (region === 'EU') return { payPct: 0.04, payFixed: 0.3, regPct: 0.0047 };
  return { payPct: 0.03, payFixed: 0.25, regPct: 0 };
}

function evaluateSinglePlatform(id: MarketplaceId, inp: ProductInputs): Omit<PlatformResult, 'recommendedPrice'> {
  const grossRevenue = inp.sellingPrice + inp.buyerShipping;
  const returnLoss = grossRevenue * (inp.returnRatePct / 100);
  const feeBreakdown: FeeLineItem[] = [];
  let platformFeesTotal = 0;
  let affiliateFee = 0;
  let shippingAndFulfillment = inp.sellerShippingCost + inp.packagingCost;
  let name = '';
  let accentColor = '#0EA5E9';

  if (id === 'tiktok') {
    name = inp.region === 'UK' ? 'TikTok Shop (UK)' : 'TikTok Shop (US/Global)';
    accentColor = '#06B6D4';
    const refRate = inp.region === 'UK' ? 0.09 : 0.06;
    const referralFee = grossRevenue * refRate;
    affiliateFee = grossRevenue * (inp.tiktokAffiliatePct / 100);
    platformFeesTotal = referralFee + inp.tiktokFbtFee;
    feeBreakdown.push(
      { key: 'referral', labelEn: `Referral Fee (${(refRate * 100).toFixed(0)}%)`, labelZh: `平台佣金 (${(refRate * 100).toFixed(0)}%)`, amount: round2(referralFee) },
      { key: 'affiliate', labelEn: `Creator Affiliate (${inp.tiktokAffiliatePct}%)`, labelZh: `达人带货分佣 (${inp.tiktokAffiliatePct}%)`, amount: round2(affiliateFee) },
    );
    if (inp.tiktokFbtFee > 0) {
      feeBreakdown.push({ key: 'fbt', labelEn: 'FBT / Handling Fee', labelZh: 'FBT 履约处理费', amount: round2(inp.tiktokFbtFee) });
    }
  } else if (id === 'etsy') {
    name = `Etsy 2026 (${inp.region})`;
    accentColor = '#F97316';
    const rates = getEtsyRegionRates(inp.region);
    const listingFee = grossRevenue > 0 ? 0.2 : 0;
    const txFee = grossRevenue * 0.065;
    const payFee = grossRevenue > 0 ? grossRevenue * rates.payPct + rates.payFixed : 0;
    const regFee = grossRevenue * rates.regPct;
    const offsiteFee = inp.etsyOffsiteAdsPct > 0 ? Math.min(100, grossRevenue * (inp.etsyOffsiteAdsPct / 100)) : 0;
    platformFeesTotal = listingFee + txFee + payFee + regFee + offsiteFee;
    feeBreakdown.push(
      { key: 'listing', labelEn: 'Listing Fee (fixed)', labelZh: '固定上架费', amount: round2(listingFee) },
      { key: 'tx', labelEn: 'Transaction Fee (6.5% incl. shipping)', labelZh: '成交费 (含运费 6.5%)', amount: round2(txFee) },
      { key: 'pay', labelEn: `Payment Processing (${(rates.payPct * 100).toFixed(0)}% + $${rates.payFixed.toFixed(2)})`, labelZh: `支付处理费 (${(rates.payPct * 100).toFixed(0)}% + $${rates.payFixed.toFixed(2)})`, amount: round2(payFee) },
    );
    if (regFee > 0) {
      feeBreakdown.push({ key: 'reg', labelEn: `2026 Regulatory Fee (${(rates.regPct * 100).toFixed(2)}%)`, labelZh: `2026 地区监管费 (${(rates.regPct * 100).toFixed(2)}%)`, amount: round2(regFee) });
    }
    if (offsiteFee > 0) {
      feeBreakdown.push({ key: 'offsite', labelEn: `Offsite Ads (${inp.etsyOffsiteAdsPct}%, $100 cap)`, labelZh: `站外广告费 (${inp.etsyOffsiteAdsPct}%, $100封顶)`, amount: round2(offsiteFee) });
    }
  } else if (id === 'amazon') {
    name = 'Amazon FBA';
    accentColor = '#F59E0B';
    const referralFee = grossRevenue > 0 ? Math.max(0.3, grossRevenue * (inp.amazonReferralPct / 100)) : 0;
    platformFeesTotal = referralFee + inp.amazonFbaFee;
    // On Amazon FBA, FBA fee covers last-mile delivery; sellerShippingCost represents inbound freight to FBA warehouse.
    feeBreakdown.push(
      { key: 'referral', labelEn: `Referral Fee (${inp.amazonReferralPct}%, $0.30 min)`, labelZh: `类目佣金 (${inp.amazonReferralPct}%, 最低$0.30)`, amount: round2(referralFee) },
      { key: 'fba', labelEn: 'FBA Fulfillment & Storage', labelZh: 'FBA 尾程配送与仓储费', amount: round2(inp.amazonFbaFee) },
    );
  } else {
    name = 'Shopify (DTC)';
    accentColor = '#10B981';
    const payFee = grossRevenue > 0 ? grossRevenue * (inp.shopifyPaymentPct / 100) + inp.shopifyPaymentFixed : 0;
    platformFeesTotal = payFee + inp.shopifyAppPerOrder;
    feeBreakdown.push(
      { key: 'pay', labelEn: `Card Processing (${inp.shopifyPaymentPct}% + $${inp.shopifyPaymentFixed.toFixed(2)})`, labelZh: `通道手续费 (${inp.shopifyPaymentPct}% + $${inp.shopifyPaymentFixed.toFixed(2)})`, amount: round2(payFee) },
      { key: 'apps', labelEn: 'Plan & App Amortization / Order', labelZh: '月租与插件单单摊销', amount: round2(inp.shopifyAppPerOrder) },
    );
  }

  const cogsAndFulfillment = inp.cogs + shippingAndFulfillment;
  const preAdProfit = grossRevenue - cogsAndFulfillment - platformFeesTotal - affiliateFee - returnLoss;
  const adSpend = inp.adCpa;
  const netProfit = preAdProfit - adSpend;
  const netMarginPct = grossRevenue > 0 ? (netProfit / grossRevenue) * 100 : 0;
  const totalOutlay = cogsAndFulfillment + platformFeesTotal + affiliateFee + adSpend + returnLoss;
  const roiPct = totalOutlay > 0 ? (netProfit / totalOutlay) * 100 : 0;
  const breakEvenRoas = preAdProfit > 0.005 ? grossRevenue / preAdProfit : null;
  const maxCpa = Math.max(0, preAdProfit);
  const status: PlatformResult['status'] = netProfit < 0 ? 'loss' : netMarginPct < 15 ? 'thin' : 'healthy';

  return {
    id,
    name,
    accentColor,
    grossRevenue: round2(grossRevenue),
    cogsAndFulfillment: round2(cogsAndFulfillment),
    platformFeesTotal: round2(platformFeesTotal),
    affiliateAndAdsTotal: round2(affiliateFee + adSpend),
    returnLoss: round2(returnLoss),
    preAdProfit: round2(preAdProfit),
    netProfit: round2(netProfit),
    netMarginPct: round2(netMarginPct),
    roiPct: round2(roiPct),
    breakEvenRoas: breakEvenRoas === null ? null : round2(breakEvenRoas),
    maxCpa: round2(maxCpa),
    status,
    feeBreakdown,
  };
}

export function solveRecommendedPrice(id: MarketplaceId, rawInp: ProductInputs): number | null {
  const inp = sanitizeInputs(rawInp);
  const target = inp.targetMarginPct;
  const check = (price: number): number => evaluateSinglePlatform(id, { ...inp, sellingPrice: price }).netMarginPct;
  let lo = 0.5;
  let hi = Math.max(20, inp.sellingPrice * 4 + inp.cogs * 6 + inp.adCpa * 6 + 50);
  while (check(hi) < target && hi < 1e7) {
    hi *= 4;
  }
  if (check(hi) < target) return null;
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2;
    if (check(mid) >= target) hi = mid;
    else lo = mid;
  }
  return round2(hi);
}

export function compareAllPlatforms(rawInputs: ProductInputs): ComparisonSummary {
  const inputs = sanitizeInputs(rawInputs);
  const ids: MarketplaceId[] = ['tiktok', 'etsy', 'amazon', 'shopify'];
  const results: PlatformResult[] = ids.map((id) => ({
    ...evaluateSinglePlatform(id, inputs),
    recommendedPrice: solveRecommendedPrice(id, inputs),
  }));

  const sorted = [...results].sort((a, b) => b.netProfit - a.netProfit);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  const naiveProfit = round2(inputs.sellingPrice + inputs.buyerShipping - inputs.cogs - inputs.sellerShippingCost - inputs.packagingCost);
  const phantomGapWorst = round2(naiveProfit - worst.netProfit);

  return {
    inputs,
    results,
    bestPlatformId: best.id,
    worstPlatformId: worst.id,
    naiveProfit,
    phantomGapWorst,
  };
}
