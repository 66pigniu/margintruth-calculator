import type { ComparisonSummary, LocaleCode } from '../engine/types.js';

function esc(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function renderWaterfallSvg(summary: ComparisonSummary, locale: LocaleCode): string {
  const isZh = locale === 'zh';
  const width = 920;
  const rowH = 54;
  const topPad = 40;
  const leftLabelW = 190;
  const rightMetaW = 148;
  const barAreaW = width - leftLabelW - rightMetaW - 24;
  const height = topPad + summary.results.length * rowH + 22;

  const legend = [
    { color: '#64748B', label: isZh ? '货本与物流' : 'COGS & Ship' },
    { color: '#F59E0B', label: isZh ? '平台隐形抽成' : 'Platform Fees' },
    { color: '#8B5CF6', label: isZh ? '达人 / 投流广告' : 'Affiliate & Ads' },
    { color: '#FB7185', label: isZh ? '退货损耗' : 'Refund Drag' },
    { color: '#10B981', label: isZh ? '真实净利' : 'Net Profit' },
    { color: '#EF4444', label: isZh ? '亏损缺口' : 'Net Loss' },
  ];

  const legendHtml = legend
    .map((item, idx) => {
      const lx = 16 + idx * 148;
      return `<g transform="translate(${lx}, 12)">
        <rect width="12" height="12" rx="3" fill="${item.color}" />
        <text x="18" y="10" class="svg-legend">${esc(item.label)}</text>
      </g>`;
    })
    .join('');

  const rowsHtml = summary.results
    .map((res, idx) => {
      const y = topPad + idx * rowH;
      const rev = Math.max(0.01, res.grossRevenue);
      const totalBarBase = Math.max(
        rev,
        res.cogsAndFulfillment + res.platformFeesTotal + res.affiliateAndAdsTotal + res.returnLoss,
      );
      const scale = barAreaW / totalBarBase;

      const segments = [
        { val: res.cogsAndFulfillment, color: '#64748B' },
        { val: res.platformFeesTotal, color: '#F59E0B' },
        { val: res.affiliateAndAdsTotal, color: '#8B5CF6' },
        { val: res.returnLoss, color: '#FB7185' },
        { val: res.netProfit > 0 ? res.netProfit : 0, color: '#10B981' },
      ];

      let cursor = leftLabelW;
      const segRects = segments
        .map((seg) => {
          const w = Math.max(0, seg.val * scale);
          if (w < 0.5) return '';
          const rect = `<rect x="${cursor.toFixed(1)}" y="${y + 10}" width="${w.toFixed(1)}" height="24" rx="2" fill="${seg.color}" />`;
          cursor += w;
          return rect;
        })
        .join('');

      // Revenue reference dashed tick when cost exceeds revenue (loss)
      const revLineX = leftLabelW + rev * scale;
      const lossOverlay =
        res.netProfit < 0
          ? `<line x1="${revLineX.toFixed(1)}" y1="${y + 6}" x2="${revLineX.toFixed(1)}" y2="${y + 38}" stroke="#EF4444" stroke-width="2" stroke-dasharray="3 2" />
             <rect x="${revLineX.toFixed(1)}" y="${y + 10}" width="${Math.max(4, (totalBarBase - rev) * scale).toFixed(1)}" height="24" fill="rgba(239,68,68,0.22)" stroke="#EF4444" stroke-width="1.5" rx="2" />`
          : '';

      const profitStr = `${res.netProfit >= 0 ? '+' : '-'}$${Math.abs(res.netProfit).toFixed(2)}`;
      const marginStr = `${res.netMarginPct.toFixed(1)}%`;
      const toneClass = res.status === 'loss' ? 'svg-val-loss' : res.status === 'thin' ? 'svg-val-thin' : 'svg-val-ok';

      return `<g>
        <text x="16" y="${y + 26}" class="svg-row-label">${esc(res.name)}</text>
        <rect x="${leftLabelW}" y="${y + 10}" width="${barAreaW}" height="24" rx="4" class="svg-track" />
        ${segRects}
        ${lossOverlay}
        <text x="${width - 14}" y="${y + 21}" text-anchor="end" class="svg-val ${toneClass}">${profitStr}</text>
        <text x="${width - 14}" y="${y + 36}" text-anchor="end" class="svg-sub">${marginStr} ${isZh ? '净利率' : 'margin'}</text>
      </g>`;
    })
    .join('');

  return `<svg viewBox="0 0 ${width} ${height}" width="100%" role="img" aria-label="2026 Marketplace Cost Breakdown Waterfall Chart" class="waterfall-svg">
    ${legendHtml}
    ${rowsHtml}
  </svg>`;
}
