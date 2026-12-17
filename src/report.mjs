// Статическая HTML-таблица с результатами. Без зависимостей, открывается двойным кликом.

import { STR, STRINGS, formatString, getLanguage, setLanguage } from './strings.js';
import { CURRENCIES, currencyByCode, formatMoney, normalizePayload } from './currencies.mjs';

function locale() {
  return getLanguage() === 'ru' ? 'ru-RU' : 'en-US';
}

export function renderHtml(rawPayload) {
  const { generatedAt, usdRate, results, lang, currency: code, mode } = normalizePayload(rawPayload);
  const currency = currencyByCode(code) || CURRENCIES.UAH;
  const money = (n) => formatMoney(n, currency);
  const listings = mode === 'listings';
  try {
    setLanguage(lang || 'en');
  } catch {
    setLanguage('en');
  }
  const rows = results
    .map((r) => {
      const e = r.exact;
      const ratio = e ? e.ratio : r.rough.ratio;
      const pct = Math.round(ratio * 100);
      const cls = !e ? 'rough' : pct >= 100 ? 'good' : pct >= 60 ? 'near' : '';
      const spread = e && e.avgCardPatient > 0 ? e.avgCardNet / e.avgCardPatient : 1;
      const thin = e && !listings && spread < 0.6
        ? ` <span class="warn" data-i18n-warn="wide" title="${esc(STR.warnWideSpreadTitle)}">${esc(STR.warnWideSpread)}</span>`
        : r.minListings < 20
          ? ` <span class="warn" data-i18n-warn="thin" title="${esc(STR.warnThinMarketTitle)}">${esc(STR.warnThinMarket)}</span>`
          : '';
      return `<tr class="${cls}">
        <td><a href="https://store.steampowered.com/app/${r.appid}/" target="_blank" rel="noopener">${esc(r.title)}</a>${thin}</td>
        <td class="num">${money(r.price)}</td>
        <td class="num">${r.discountPct ? `-${r.discountPct}%` : ''}</td>
        <td class="num">${r.setSize} / ${r.drops}</td>
        <td class="num">${money(e ? e.avgCardNet : r.rough.avgCardNet)}</td>
        <td class="num">${money(e ? e.expected : r.rough.expected)}</td>
        <td class="num strong">${pct}%</td>
        <td class="num dim">${e && !listings ? `${Math.round(e.patientRatio * 100)}%` : '-'}</td>
        <td class="num dim">${e ? `${Math.round(e.worstRatio * 100)}%` : '-'}</td>
        <td class="tag" data-i18n="${tagKey(e)}">${esc(STR[tagKey(e)])}</td>
      </tr>`;
    })
    .join('\n');

  const note3Key = currency.code === 'UAH' ? 'note3Uah' : 'note3Cent';
  const metaText = formatString(STR.reportMeta, {
    date: new Date(generatedAt).toLocaleString(locale()),
    count: results.length,
    rate: usdRate,
    region: currency.cc.toUpperCase(),
    code: currency.code,
  });

  return `<!doctype html>
<html lang="${esc(getLanguage())}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Steam Card Scout</title>
<style>
  body { font-family: system-ui, sans-serif; margin: 24px; background: #1b2838; color: #c7d5e0; }
  h1 { font-size: 20px; margin: 0 0 4px; color: #fff; }
  p.meta { margin: 0 0 20px; color: #8f98a0; font-size: 13px; }
  table { border-collapse: collapse; width: 100%; font-size: 14px; }
  th, td { padding: 7px 10px; border-bottom: 1px solid #2a3f5a; text-align: left; }
  th { position: sticky; top: 0; background: #171a21; color: #fff; font-weight: 600; font-size: 12px; text-transform: uppercase; }
  td.num { text-align: right; font-variant-numeric: tabular-nums; }
  td.strong { font-weight: 700; color: #fff; }
  td.dim, td.tag { color: #8f98a0; font-size: 12px; }
  tr.good { background: rgba(102, 192, 68, 0.14); }
  tr.near { background: rgba(230, 180, 60, 0.10); }
  tr.rough { opacity: 0.65; }
  a { color: #66c0f4; text-decoration: none; }
  a:hover { text-decoration: underline; }
  .warn { color: #d9534f; font-size: 11px; margin-left: 6px; }
  .note { margin-top: 20px; color: #8f98a0; font-size: 12px; line-height: 1.6; }
  .lang-switch { display: flex; gap: 6px; margin-bottom: 12px; }
  .lang-btn { background: #171a21; color: #c7d5e0; border: 1px solid #2a3f5a; border-radius: 999px; padding: 5px 12px; cursor: pointer; font-weight: 700; }
  .lang-btn[aria-pressed="true"] { background: #66c0f4; color: #171a21; border-color: #66c0f4; }
</style>
<div class="lang-switch" role="group" aria-label="Language"><button type="button" class="lang-btn" data-lang-btn="en" aria-pressed="${getLanguage() === 'en' ? 'true' : 'false'}">EN</button><button type="button" class="lang-btn" data-lang-btn="ru" aria-pressed="${getLanguage() === 'ru' ? 'true' : 'false'}">RU</button></div>
<h1>Steam Card Scout</h1>
<p class="meta" data-i18n-meta data-date="${esc(generatedAt)}" data-count="${results.length}" data-rate="${esc(usdRate)}" data-region="${esc(currency.cc.toUpperCase())}" data-code="${esc(currency.code)}">${esc(metaText)}</p>
<table>
  <thead><tr>
    <th data-i18n="thGame">${esc(STR.thGame)}</th><th data-i18n="thPrice">${esc(STR.thPrice)}</th><th data-i18n="thDiscount">${esc(STR.thDiscount)}</th><th data-i18n="thSet">${esc(STR.thSet)}</th>
    <th data-i18n="thCard">${esc(STR.thCard)}</th><th data-i18n="${listings ? 'thListing' : 'thInstant'}">${esc(listings ? STR.thListing : STR.thInstant)}</th><th data-i18n="thPayoff">${esc(STR.thPayoff)}</th><th data-i18n="thPatient">${esc(STR.thPatient)}</th><th data-i18n="thWorst">${esc(STR.thWorst)}</th><th></th>
  </tr></thead>
  <tbody>${rows}</tbody>
</table>
<p class="note">
  ${listings
    ? `<span data-i18n="noteListing">${esc(STR.noteListing)}</span><br>`
    : `<span data-i18n="note1">${esc(STR.note1)}</span><br>
  <span data-i18n="note2">${esc(STR.note2)}</span><br>`}
  <span data-i18n="${note3Key}">${esc(STR[note3Key])}</span><br>
  <span data-i18n="note4">${esc(STR.note4)}</span><br>
  <span data-i18n="note5">${esc(STR.note5)}</span><br>
  <span data-i18n="note6">${esc(STR.note6)}</span>
</p>
<script>
const ALL_STRINGS=${JSON.stringify(STRINGS).replace(/</g, "\\u003c")};
const INITIAL_LANG=${JSON.stringify(getLanguage())};
(function(){
 var lang="en";
 try{var saved=localStorage.getItem("steam-card-scout:lang");lang=(saved==="ru"||saved==="en")?saved:INITIAL_LANG;}catch(e){lang=INITIAL_LANG;}
 function cur(){return ALL_STRINGS[lang]||ALL_STRINGS.en;}
 function applyLanguage(code){
  lang=code==="ru"?"ru":"en";
  try{localStorage.setItem("steam-card-scout:lang",lang);}catch(e){}
  document.documentElement.lang=lang;
  var S=cur();
  document.querySelectorAll("[data-i18n]").forEach(function(e){var v=S[e.getAttribute("data-i18n")];if(v!=null)e.textContent=v;});
  document.querySelectorAll("[data-i18n-meta]").forEach(function(e){
    var loc=lang==="ru"?"ru-RU":"en-US";
    e.textContent=S.reportMeta.replace("{date}",new Date(e.getAttribute("data-date")).toLocaleString(loc)).replace("{count}",e.getAttribute("data-count")||"0").replace("{rate}",e.getAttribute("data-rate")||"").replace(/\{region\}/g,e.getAttribute("data-region")||"").replace(/\{code\}/g,e.getAttribute("data-code")||"");
  });
  document.querySelectorAll("[data-i18n-warn]").forEach(function(e){
    var kind=e.getAttribute("data-i18n-warn");
    if(kind==="wide"){e.textContent=S.warnWideSpread;e.title=S.warnWideSpreadTitle;}
    if(kind==="thin"){e.textContent=S.warnThinMarket;e.title=S.warnThinMarketTitle;}
  });
  document.querySelectorAll("[data-lang-btn]").forEach(function(b){b.setAttribute("aria-pressed",b.getAttribute("data-lang-btn")===lang?"true":"false");});
 }
 document.querySelectorAll("[data-lang-btn]").forEach(function(b){b.addEventListener("click",function(){applyLanguage(b.getAttribute("data-lang-btn"));});});
 applyLanguage(lang);
})();
</script>`;
}

function tagKey(e) {
  if (!e) return 'tagRough';
  return e.mode === 'listings' ? 'tagListing' : 'tagExact';
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
