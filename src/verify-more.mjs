// Дозаправка: точная проверка по ордерам игр, которые scan.mjs отсеял по грубой оценке.
// Грубая оценка завышает в среднем вдвое, но у части игр с оценкой ниже порога проверки точный
// результат всё равно выходит выше 90%, поэтому остаток стоит дочищать.
//
// Использование:
//   node src/verify-more.mjs --from report,report-2 --minrough 0.85 --minlots 8 --limit 80 --out report-3

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectBookCurrency } from './steam.mjs';
import { currencyByCode, currencyById, normalizePayload } from './currencies.mjs';
import { verifyExact } from './verify.mjs';
import { renderHtml } from './report.mjs';
import { STR, STRINGS, formatString, getLanguage, setLanguage } from './strings.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const args = parseArgs(process.argv.slice(2));
if (args.lang !== undefined && !STRINGS[args.lang]) {
  console.error(STR.invalidLang);
  process.exit(2);
}
setLanguage(args.lang || 'en');
if (args.help) {
  console.log(STR.helpVerifyMore);
  process.exit(0);
}
const FROM = String(args.from ?? 'report,report-2').split(',');
const MIN_ROUGH = Number(args.minrough ?? 0.85);
const MIN_LOTS = Number(args.minlots ?? 8);
const LIMIT = Number(args.limit ?? 80);
const DELAY = Number(args.delay ?? 2000);
const OUT = String(args.out ?? 'report-3');

const reports = FROM.map((name) => normalizePayload(JSON.parse(readFileSync(resolve(ROOT, `data/${name}.json`), 'utf8'))));
const rate = reports[0].usdRate;
// Все отчёты-источники должны быть в одной валюте, иначе цены не сравнить.
const currency = currencyByCode(reports[0].currency);
if (!currency || reports.some((r) => r.currency !== reports[0].currency)) {
  console.error(STR.mixedCurrencies);
  process.exit(2);
}
// Ордера Steam отдаёт только в валюте региона по IP: если она другая, считаем по нижним лотам.
const bookCurrency = currencyById(await detectBookCurrency().catch(() => null));
const mode = bookCurrency && bookCurrency.code === currency.code ? 'orders' : 'listings';

// Игры, уже проверенные по ордерам в любом из отчётов, повторно не трогаем.
const done = new Set();
for (const rep of reports) for (const r of rep.results) if (r.exact) done.add(r.appid);

const pool = new Map();
for (const rep of reports) {
  for (const r of rep.results) {
    if (r.exact || done.has(r.appid) || pool.has(r.appid)) continue;
    if (r.rough.ratio < MIN_ROUGH || r.minListings < MIN_LOTS) continue;
    pool.set(r.appid, r);
  }
}
const todo = [...pool.values()].sort((a, b) => b.rough.ratio - a.rough.ratio).slice(0, LIMIT);
console.log(formatString(STR.alreadyChecked, { done: done.size, count: todo.length, minrough: MIN_ROUGH, minlots: MIN_LOTS }));

const verified = [];
let i = 0;
for (const row of todo) {
  i++;
  try {
    row.exact = await verifyExact(row, DELAY, { currency, mode });
  } catch (err) {
    console.warn(`[${i}/${todo.length}] ${row.title}: ${err.message}`);
    continue;
  }
  if (!row.exact) {
    console.log(formatString(STR.noOrders, { i, total: todo.length, title: row.title.slice(0, 40).padEnd(40) }));
    continue;
  }
  verified.push(row);
  const pct = Math.round(row.exact.ratio * 100);
  console.log(
    `[${i}/${todo.length}] ${row.title.slice(0, 36).padEnd(36)} ${String(row.price).padStart(6)} ${currency.code}  ${mode === 'listings' ? STR.thListing : STR.thInstant} ${String(pct).padStart(4)}%  ${STR.thPatient} ${String(Math.round(row.exact.patientRatio * 100)).padStart(4)}%  appid ${row.appid}${pct >= 90 ? '  <<< 90%+' : ''}`,
  );
  save();
}
save();
console.log(formatString(STR.verifyDone, { verified: verified.length, count: verified.filter((r) => r.exact.ratio >= 0.9).length, out: OUT }));

function save() {
  const sorted = [...verified].sort((a, b) => b.exact.ratio - a.exact.ratio);
  mkdirSync(resolve(ROOT, 'data'), { recursive: true });
  const payload = { generatedAt: new Date().toISOString(), currency: currency.code, mode, usdRate: rate, count: sorted.length, lang: getLanguage(), results: sorted };
  writeFileSync(resolve(ROOT, `data/${OUT}.json`), JSON.stringify(payload, null, 2));
  writeFileSync(resolve(ROOT, `data/${OUT}.html`), renderHtml(payload));
}

function parseArgs(argv) {
  const out = {};
  for (let k = 0; k < argv.length; k++) {
    if (!argv[k].startsWith('--')) continue;
    const key = argv[k].slice(2);
    const next = argv[k + 1];
    if (next && !next.startsWith('--')) { out[key] = next; k++; } else { out[key] = true; }
  }
  return out;
}
