import type { ComparisonSummary, LocaleCode, PlatformResult, SavedSkuRecord } from '../engine/types.js';
import { COPY, FAQS, MONETIZATION_CONFIG } from '../i18n/copy.js';
import { renderWaterfallSvg } from '../render/charts.js';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtUsd(v: number, signed = false): string {
  const abs = Math.abs(v).toFixed(2);
  if (v < 0) return `-$${abs}`;
  return signed ? `+$${abs}` : `$${abs}`;
}

function renderPlatformCard(res: PlatformResult, isBest: boolean, locale: LocaleCode): string {
  const t = COPY[locale];
  const isZh = locale === 'zh';
  const statusLabel = res.status === 'loss' ? t.statusLoss : res.status === 'thin' ? t.statusThin : t.statusHealthy;
  const roasText = res.breakEvenRoas === null ? t.unprofitableAd : `${res.breakEvenRoas.toFixed(2)}x`;
  const recText = res.recommendedPrice === null ? t.noSolution : fmtUsd(res.recommendedPrice);

  const feeRows = res.feeBreakdown
    .map(
      (f) => `<li><span>${esc(isZh ? f.labelZh : f.labelEn)}</span><span class="num">-${fmtUsd(f.amount)}</span></li>`,
    )
    .join('');
  const itemizedTotal = res.feeBreakdown.reduce((sum, f) => sum + f.amount, 0);

  return `<article class="p-card ${isBest ? 'best' : ''} ${res.status === 'loss' ? 'loss' : ''}" data-platform="${res.id}">
    <div class="p-head">
      <div class="p-name"><span class="dot" style="background:${res.accentColor}"></span>${esc(res.name)}</div>
      <div style="display:flex;gap:6px;align-items:center">
        ${isBest ? `<span class="tag healthy">${esc(t.bestBadge)}</span>` : ''}
        <span class="tag ${res.status}">${esc(statusLabel)}</span>
      </div>
    </div>
    <div class="profit-big num ${res.status}">${fmtUsd(res.netProfit, true)}</div>
    <div class="metrics-mini">
      <div class="m-box"><span>${esc(t.netMargin)}</span><strong class="num">${res.netMarginPct.toFixed(1)}%</strong></div>
      <div class="m-box"><span>${esc(t.beRoas)}</span><strong class="num">${esc(roasText)}</strong></div>
      <div class="m-box"><span>${esc(t.maxCpa)}</span><strong class="num">${fmtUsd(res.maxCpa)}</strong></div>
      <div class="m-box"><span>${esc(t.recPrice)}</span><strong class="num">${esc(recText)}</strong></div>
    </div>
    <details>
      <summary style="cursor:pointer;font-size:12px;font-weight:700;color:var(--accent)">${esc(t.feeDetailToggle)} (${fmtUsd(itemizedTotal)})</summary>
      <ul class="fee-list">
        <li><span>${isZh ? '订单总收入 (含买家运费)' : 'Gross Revenue (incl. ship)'}</span><span class="num">${fmtUsd(res.grossRevenue)}</span></li>
        <li><span>${isZh ? '货本 + 运费/包材' : 'COGS + Shipping & Pack'}</span><span class="num">-${fmtUsd(res.cogsAndFulfillment)}</span></li>
        ${feeRows}
        <li><span>${isZh ? '退货率摊销损耗' : 'Refund Rate Drag'}</span><span class="num">-${fmtUsd(res.returnLoss)}</span></li>
        <li><span>${isZh ? '付费广告 CPA' : 'Paid Ad Spend (CPA)'}</span><span class="num">-${fmtUsd(res.preAdProfit - res.netProfit)}</span></li>
      </ul>
    </details>
  </article>`;
}

export function renderResultsSection(summary: ComparisonSummary, locale: LocaleCode): string {
  const t = COPY[locale];
  const best = summary.results.find((r) => r.id === summary.bestPlatformId)!;
  const kpiStrip = `<div class="kpi-strip">
    <div class="kpi-card"><span>${esc(t.naiveLabel)}</span><strong class="num" id="kpi-naive">${fmtUsd(summary.naiveProfit, true)}</strong></div>
    <div class="kpi-card ${best.netProfit >= 0 ? 'good' : 'warn'}"><span>${esc(t.bestLabel)} (${esc(best.name)})</span><strong class="num" id="kpi-best">${fmtUsd(best.netProfit, true)}</strong></div>
    <div class="kpi-card warn"><span>${esc(t.phantomLabel)}</span><strong class="num" id="kpi-phantom">-${fmtUsd(Math.max(0, summary.phantomGapWorst))}</strong></div>
  </div>`;

  const waterfall = `<div class="panel waterfall-wrap">
    <h3>${esc(t.waterfallTitle)}</h3>
    <p class="sub-muted">${esc(t.waterfallSub)}</p>
    ${renderWaterfallSvg(summary, locale)}
  </div>`;

  const cards = `<div>
    <h3 style="margin:0 0 10px;font-size:16px">${esc(t.cardsTitle)}</h3>
    <div class="cards-grid">
      ${summary.results.map((r) => renderPlatformCard(r, r.id === summary.bestPlatformId, locale)).join('')}
    </div>
  </div>`;

  return `${kpiStrip}${waterfall}${cards}`;
}

export function renderSavedSkuTable(records: SavedSkuRecord[], locale: LocaleCode): string {
  const t = COPY[locale];
  const isZh = locale === 'zh';
  if (records.length === 0) {
    return `<p class="sub-muted" style="margin:4px 0 0">${esc(t.savedEmpty)}</p>`;
  }
  const rows = records
    .map(
      (rec) => `<tr>
      <td><strong>${esc(rec.inputs.skuName)}</strong> <span style="color:var(--muted);font-size:11px">(${esc(rec.inputs.region)})</span></td>
      <td class="num">${fmtUsd(rec.inputs.sellingPrice)}</td>
      <td class="num">${fmtUsd(rec.inputs.cogs)}</td>
      <td>${esc(rec.bestPlatform.toUpperCase())}</td>
      <td class="num" style="color:${rec.bestProfit >= 0 ? 'var(--green)' : 'var(--red)'};font-weight:700">${fmtUsd(rec.bestProfit, true)} (${rec.bestMarginPct.toFixed(1)}%)</td>
      <td class="num" style="color:${rec.worstProfit >= 0 ? 'var(--amber)' : 'var(--red)'}">${fmtUsd(rec.worstProfit, true)}</td>
      <td><button class="del-btn" data-del-sku="${esc(rec.id)}" type="button">${isZh ? '删除' : 'Remove'}</button></td>
    </tr>`,
    )
    .join('');

  return `<div class="table-wrap"><table class="sku-table">
    <thead><tr>
      <th>SKU</th><th>${isZh ? '售价' : 'Price'}</th><th>COGS</th><th>${isZh ? '最优平台' : 'Best'}</th>
      <th>${isZh ? '最高净利' : 'Best Net'}</th><th>${isZh ? '最差净利' : 'Worst Net'}</th><th></th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

export function renderBottomKnowledgeAndGrowth(locale: LocaleCode): string {
  const t = COPY[locale];
  const isZh = locale === 'zh';
  const guides = isZh
    ? [
        ['TikTok Shop 达人分佣叠加', '除 6%（美）/ 9%（英）基础佣金外，达人带货分佣常高达 10%–20%，叠加退货与投流极易吞噬全部利润。'],
        ['Etsy 2026 运费抽成 + 监管费', '6.5% 成交费对「商品价 + 买家运费」同时征收；英/欧区还需扣除监管运营费，触发站外广告再扣 12%–15%。'],
        ['Amazon FBA 尾程派送挤压', '15% 类目佣金叠加 $4–$6+ FBA 配送与月度仓储费，低客单（<$20）商品往往只有极薄毛利。'],
        ['Shopify 低抽成 vs 高获客 CPA', '独立站平台费最低（约 2.9%+$0.30），但需自担付费广告 CPA，必须紧盯保本 ROAS 红线控制出价。'],
      ]
    : [
        ['TikTok Shop Creator Affiliate Stack', 'Beyond 6% (US) or 9% (UK) referral fees, 10%–20% affiliate commissions plus refund loss frequently wipe out low-AOV profits.'],
        ['Etsy 2026 Shipping & Regulatory Fees', 'Etsy applies its 6.5% fee to both item price and buyer-paid shipping, plus UK/EU 2026 Regulatory Operating Fees and 12%–15% Offsite Ads.'],
        ['Amazon FBA Fulfillment Squeeze', '15% category referral fees plus $4–$6+ FBA pick-and-pack costs severely compress margins on sub-$25 items.'],
        ['Shopify Low Fees vs Paid Traffic CPA', 'DTC stores keep the highest fee margin (~2.9% + $0.30), making Break-Even ROAS and Max CPA your primary scaling guardrail.'],
      ];

  const guideHtml = guides.map(([h, p]) => `<div class="guide-card"><h4>${esc(h)}</h4><p>${esc(p)}</p></div>`).join('');
  const faqHtml = FAQS.map(
    (f) => `<details class="faq-item"><summary>${esc(isZh ? f.qZh : f.qEn)}</summary><p>${esc(isZh ? f.aZh : f.aEn)}</p></details>`,
  ).join('');
  const resHtml = MONETIZATION_CONFIG.partners
    .map(
      (p) => `<a class="res-card" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px">
          <strong>${esc(p.name)}</strong><span class="tag healthy">${esc(isZh ? p.tagZh : p.tagEn)}</span>
        </div>
        <p style="margin:0;font-size:13px;color:var(--muted)">${esc(isZh ? p.descZh : p.descEn)}</p>
      </a>`,
    )
    .join('');

  return `<section class="section-block"><h3 style="margin:0 0 12px">${esc(t.guideTitle)}</h3><div class="guide-grid">${guideHtml}</div></section>
    <section class="section-block"><h3 style="margin:0 0 12px">${esc(t.faqTitle)}</h3>${faqHtml}</section>
    <section class="section-block"><h3 style="margin:0 0 12px">${esc(t.resourcesTitle)}</h3><div class="res-grid">${resHtml}</div></section>
    <footer class="footer">${esc(t.footerNote)} · <a href="${esc(MONETIZATION_CONFIG.supportUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--accent);font-weight:700">${isZh ? '在 Ko-fi 支持本项目' : 'Support MarginTruth on Ko-fi'}</a></footer>`;
}
