export type MarketplaceId = 'tiktok' | 'etsy' | 'amazon' | 'shopify';
export type RegionCode = 'US' | 'UK' | 'EU';
export type LocaleCode = 'en' | 'zh';

export interface ProductInputs {
  skuName: string;
  region: RegionCode;
  sellingPrice: number;
  buyerShipping: number;
  cogs: number;
  sellerShippingCost: number;
  packagingCost: number;
  returnRatePct: number;
  adCpa: number;
  targetMarginPct: number;
  // Platform-specific overrides
  tiktokAffiliatePct: number;
  tiktokFbtFee: number;
  etsyOffsiteAdsPct: 0 | 12 | 15;
  amazonReferralPct: number;
  amazonFbaFee: number;
  shopifyPaymentPct: number;
  shopifyPaymentFixed: number;
  shopifyAppPerOrder: number;
}

export interface FeeLineItem {
  key: string;
  labelEn: string;
  labelZh: string;
  amount: number;
}

export interface PlatformResult {
  id: MarketplaceId;
  name: string;
  accentColor: string;
  grossRevenue: number;
  cogsAndFulfillment: number;
  platformFeesTotal: number;
  affiliateAndAdsTotal: number;
  returnLoss: number;
  preAdProfit: number;
  netProfit: number;
  netMarginPct: number;
  roiPct: number;
  breakEvenRoas: number | null;
  maxCpa: number;
  recommendedPrice: number | null;
  status: 'healthy' | 'thin' | 'loss';
  feeBreakdown: FeeLineItem[];
}

export interface ComparisonSummary {
  inputs: ProductInputs;
  results: PlatformResult[];
  bestPlatformId: MarketplaceId;
  worstPlatformId: MarketplaceId;
  naiveProfit: number;
  phantomGapWorst: number;
}

export interface PresetScenario {
  id: string;
  badgeEn: string;
  badgeZh: string;
  titleEn: string;
  titleZh: string;
  summaryEn: string;
  summaryZh: string;
  inputs: ProductInputs;
}

export interface SavedSkuRecord {
  id: string;
  savedAt: string;
  inputs: ProductInputs;
  bestPlatform: MarketplaceId;
  bestProfit: number;
  bestMarginPct: number;
  worstProfit: number;
}
