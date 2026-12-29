import './style.css';
import { compareAllPlatforms } from './engine/feeCalculator.js';
import { DEFAULT_INPUTS, PRESET_SCENARIOS } from './engine/presets.js';
import type { LocaleCode, ProductInputs, RegionCode, SavedSkuRecord } from './engine/types.js';
import { COPY } from './i18n/copy.js';
import { renderBottomKnowledgeAndGrowth, renderResultsSection, renderSavedSkuTable } from './ui/templates.js';
import { buildCsvContent, decodeInputsFromUrl, downloadCsv, downloadReportPng, encodeInputsToUrl, renderReportPngDataUrl } from './utils/exportAndShare.js';

const STORAGE_SKUS_KEY = 'margintruth_saved_skus_v1';
const STORAGE_THEME_KEY = 'margintruth_theme_v1';
const STORAGE_LOCALE_KEY = 'margintruth_locale_v1';

let locale: LocaleCode = (localStorage.getItem(STORAGE_LOCALE_KEY) === 'zh' ? 'zh' : 'en');
let theme: 'light' | 'dark' = (localStorage.getItem(STORAGE_THEME_KEY) === 'dark' ? 'dark' : 'light');
const hasUrlOverrides = new URLSearchParams(window.location.search).has('p');
let activePresetId = hasUrlOverrides ? '' : PRESET_SCENARIOS[0].id;
let inputs: ProductInputs = decodeInputsFromUrl(DEFAULT_INPUTS);
let savedSkus: SavedSkuRecord[] = loadSavedSkus();

function escAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function loadSavedSkus(): SavedSkuRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_SKUS_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSavedSkus(): void {
  try {
    localStorage.setItem(STORAGE_SKUS_KEY, JSON.stringify(savedSkus));
  } catch {
    // Ignore storage restriction.
  }
}

function applyTheme(): void {
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.lang = locale === 'zh' ? 'zh-CN' : 'en';
}

function numField(id: keyof ProductInputs, label: string, val: number, step = '0.01', min = '0'): string {
  return `<div class="field"><label for="inp-${id}">${label}</label><input id="inp-${id}" data-field="${id}" type="number" step="${step}" min="${min}" value="${val}" /></div>`;
}

function renderShell(): void {
  applyTheme();
  const t = COPY[locale];
  const isZh = locale === 'zh';
  const app = document.getElementById('app')!;

  const presetsHtml = PRESET_SCENARIOS.map(
    (p) => `<button type="button" class="preset-btn ${p.id === activePresetId ? 'active' : ''}" data-preset="${p.id}">
      <strong>${isZh ? p.badgeZh : p.badgeEn}</strong> · ${isZh ? p.titleZh : p.titleEn}
    </button>`,
  ).join('');

  app.innerHTML = `
    <header class="topbar">
      <div class="brand">
        <div class="brand-mark">M$</div>
        <div><h1>MarginTruth</h1><p>${t.brandSub}</p></div>
      </div>
      <div class="top-actions">
        <span class="pill">${t.privacyPill}</span>
        <button id="btn-locale" class="top-btn" type="button">${isZh ? 'Switch to EN' : '切换中文'}</button>
        <button id="btn-theme" class="top-btn" type="button">${theme === 'dark' ? (isZh ? '浅色模式' : 'Light Mode') : (isZh ? '深色模式' : 'Dark Mode')}</button>
      </div>
    </header>
    <main class="wrap">
      <section class="hero">
        <h2>${t.heroTitle}</h2>
        <p>${t.heroDesc}</p>
        <div class="preset-row"><span class="preset-label">${t.presetsLabel}</span>${presetsHtml}</div>
      </section>
      <div class="workspace">
        <aside class="panel">
          <h3>${t.inputsHeading}</h3>
          <div class="field-grid">
            <div class="field full"><label for="inp-skuName">${t.skuName}</label><input id="inp-skuName" data-field="skuName" type="text" value="${escAttr(inputs.skuName)}" /></div>
            <div class="field full"><label for="inp-region">${t.region}</label>
              <select id="inp-region" data-field="region">
                <option value="US" ${inputs.region === 'US' ? 'selected' : ''}>${isZh ? '美国 US（TikTok 6% · Etsy 无监管费）' : 'US — TikTok 6% · Etsy 3%+$0.25'}</option>
                <option value="UK" ${inputs.region === 'UK' ? 'selected' : ''}>${isZh ? '英国 UK（TikTok 9% · Etsy 0.32%监管费）' : 'UK — TikTok 9% · Etsy +0.32% Reg'}</option>
                <option value="EU" ${inputs.region === 'EU' ? 'selected' : ''}>${isZh ? '欧盟 EU（Etsy 0.47% 监管费）' : 'EU — Etsy 4%+$0.30 · +0.47% Reg'}</option>
              </select>
            </div>
            ${numField('sellingPrice', t.sellingPrice, inputs.sellingPrice)}
            ${numField('buyerShipping', t.buyerShipping, inputs.buyerShipping)}
            ${numField('cogs', t.cogs, inputs.cogs)}
            ${numField('sellerShippingCost', t.sellerShipping, inputs.sellerShippingCost)}
            ${numField('packagingCost', t.packaging, inputs.packagingCost)}
            ${numField('returnRatePct', t.returnRate, inputs.returnRatePct, '0.5')}
            ${numField('adCpa', t.adCpa, inputs.adCpa, '0.5')}
            ${numField('targetMarginPct', t.targetMargin, inputs.targetMarginPct, '1', '1')}
          </div>
          <details class="adv-details" id="advanced-panel">
            <summary>${t.advancedToggle}</summary>
            <div class="field-grid">
              ${numField('tiktokAffiliatePct', t.tiktokAffiliate, inputs.tiktokAffiliatePct, '1')}
              ${numField('tiktokFbtFee', t.tiktokFbt, inputs.tiktokFbtFee)}
              <div class="field full"><label for="inp-etsyOffsiteAdsPct">${t.etsyOffsite}</label>
                <select id="inp-etsyOffsiteAdsPct" data-field="etsyOffsiteAdsPct">
                  <option value="0" ${inputs.etsyOffsiteAdsPct === 0 ? 'selected' : ''}>${isZh ? '0%（自然流量 / 未触发站外广告）' : '0% (Organic / Off)'}</option>
                  <option value="12" ${inputs.etsyOffsiteAdsPct === 12 ? 'selected' : ''}>${isZh ? '12%（年销 >$1万 强制档位）' : '12% (>$10k/yr Mandatory Tier)'}</option>
                  <option value="15" ${inputs.etsyOffsiteAdsPct === 15 ? 'selected' : ''}>${isZh ? '15%（年销 <$1万 标准站外广告）' : '15% (<$10k/yr Standard Tier)'}</option>
                </select>
              </div>
              ${numField('amazonReferralPct', t.amazonRef, inputs.amazonReferralPct, '0.5')}
              ${numField('amazonFbaFee', t.amazonFba, inputs.amazonFbaFee)}
              ${numField('shopifyPaymentPct', t.shopifyPayPct, inputs.shopifyPaymentPct, '0.1')}
              ${numField('shopifyPaymentFixed', t.shopifyPayFixed, inputs.shopifyPaymentFixed)}
              ${numField('shopifyAppPerOrder', t.shopifyApp, inputs.shopifyAppPerOrder)}
            </div>
          </details>
        </aside>
        <section>
          <div class="toolbar">
            <button id="btn-save-sku" class="btn primary" type="button">${t.btnSaveSku}</button>
            <button id="btn-export-png" class="btn" type="button">${t.btnExportPng}</button>
            <button id="btn-export-csv" class="btn" type="button">${t.btnExportCsv}</button>
            <button id="btn-share-link" class="btn" type="button">${t.btnShareLink}</button>
          </div>
          <div id="results-root"></div>
        </section>
      </div>
      <section class="panel section-block">
        <h3>${t.savedTitle}</h3>
        <div id="saved-skus-root"></div>
      </section>
      ${renderBottomKnowledgeAndGrowth(locale)}
    </main>
  `;

  bindShellEvents();
  updateOutputs();
}

function updateOutputs(): void {
  const summary = compareAllPlatforms(inputs);
  const root = document.getElementById('results-root');
  if (root) root.innerHTML = renderResultsSection(summary, locale);

  const savedRoot = document.getElementById('saved-skus-root');
  if (savedRoot) {
    savedRoot.innerHTML = renderSavedSkuTable(savedSkus, locale);
    savedRoot.querySelectorAll<HTMLButtonElement>('[data-del-sku]').forEach((btn) => {
      btn.addEventListener('click', () => {
        savedSkus = savedSkus.filter((s) => s.id !== btn.dataset.delSku);
        persistSavedSkus();
        updateOutputs();
      });
    });
  }

  (window as unknown as { __MARGINTRUTH__: Record<string, unknown> }).__MARGINTRUTH__ = {
    getSummary: () => summary,
    getLocale: () => locale,
    getTheme: () => theme,
    getSavedCount: () => savedSkus.length,
    getCsvPreview: () => buildCsvContent(summary),
    getPngPreview: () => renderReportPngDataUrl(summary),
    getShareUrl: () => encodeInputsToUrl(inputs),
  };
}

function bindShellEvents(): void {
  document.getElementById('btn-locale')?.addEventListener('click', () => {
    locale = locale === 'en' ? 'zh' : 'en';
    localStorage.setItem(STORAGE_LOCALE_KEY, locale);
    renderShell();
  });

  document.getElementById('btn-theme')?.addEventListener('click', () => {
    theme = theme === 'dark' ? 'light' : 'dark';
    localStorage.setItem(STORAGE_THEME_KEY, theme);
    renderShell();
  });

  document.querySelectorAll<HTMLButtonElement>('[data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const hit = PRESET_SCENARIOS.find((p) => p.id === btn.dataset.preset);
      if (!hit) return;
      activePresetId = hit.id;
      inputs = { ...hit.inputs };
      renderShell();
    });
  });

  document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('[data-field]').forEach((el) => {
    const handler = () => {
      const key = el.dataset.field as keyof ProductInputs;
      if (key === 'skuName') inputs.skuName = el.value;
      else if (key === 'region') inputs.region = el.value as RegionCode;
      else if (key === 'etsyOffsiteAdsPct') inputs.etsyOffsiteAdsPct = Number(el.value) as 0 | 12 | 15;
      else (inputs as unknown as Record<string, number>)[key] = Number(el.value) || 0;
      if (activePresetId) {
        activePresetId = '';
        document.querySelectorAll('.preset-btn.active').forEach((b) => b.classList.remove('active'));
      }
      updateOutputs();
    };
    el.addEventListener('input', handler);
    el.addEventListener('change', handler);
  });

  document.getElementById('btn-save-sku')?.addEventListener('click', () => {
    const summary = compareAllPlatforms(inputs);
    const best = summary.results.find((r) => r.id === summary.bestPlatformId)!;
    const worst = summary.results.find((r) => r.id === summary.worstPlatformId)!;
    savedSkus.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      savedAt: new Date().toISOString(),
      inputs: { ...summary.inputs },
      bestPlatform: best.id,
      bestProfit: best.netProfit,
      bestMarginPct: best.netMarginPct,
      worstProfit: worst.netProfit,
    });
    savedSkus = savedSkus.slice(0, 20);
    persistSavedSkus();
    updateOutputs();
  });

  document.getElementById('btn-export-png')?.addEventListener('click', () => downloadReportPng(compareAllPlatforms(inputs)));
  document.getElementById('btn-export-csv')?.addEventListener('click', () => downloadCsv(compareAllPlatforms(inputs)));
  document.getElementById('btn-share-link')?.addEventListener('click', async (ev) => {
    const url = encodeInputsToUrl(inputs);
    window.history.replaceState(null, '', url);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard may be restricted in headless contexts; URL bar still updated.
    }
    const btn = ev.currentTarget as HTMLButtonElement;
    const orig = btn.textContent;
    btn.textContent = COPY[locale].copied;
    setTimeout(() => { btn.textContent = orig; }, 1600);
  });
}

renderShell();
