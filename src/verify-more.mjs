// Дозаправка: точная проверка по ордерам игр, которые scan.mjs отсеял по грубой оценке.
// Грубая оценка завышает в среднем вдвое, но у части игр с оценкой ниже порога проверки точный
// результат всё равно выходит выше 90%, поэтому остаток стоит дочищать.
//
// Использование:
//   node src/verify-more.mjs --from report,report-2 --minrough 0.85 --minlots 8 --limit 80 --out report-3

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sleep } from './steam.mjs';
import { verifyExact } from './verify.mjs';
import { renderHtml } from './report.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const args = parseArgs(process.argv.slice(2));
const FROM = String(args.from ?? 'report,report-2').split(',');
const MIN_ROUGH = Number(args.minrough ?? 0.85);
const MIN_LOTS = Number(args.minlots ?? 8);
const LIMIT = Number(args.limit ?? 80);
const DELAY = Number(args.delay ?? 2000);
const OUT = String(args.out ?? 'report-3');

const reports = FROM.map((name) => JSON.parse(readFileSync(resolve(ROOT, `data/${name}.json`), 'utf8')));
const rate = reports[0].usdRate;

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
console.log(`Уже проверено: ${done.size}. К проверке: ${todo.length} (грубая оценка >= ${MIN_ROUGH}, лотов >= ${MIN_LOTS})\n`);

const verified = [];
let i = 0;
for (const row of todo) {
  i++;
  try {
    row.exact = await verifyExact(row, DELAY);
  } catch (err) {
    console.warn(`[${i}/${todo.length}] ${row.title}: ${err.message}`);
    continue;
  }
  if (!row.exact) {
    console.log(`[${i}/${todo.length}] ${row.title.slice(0, 40).padEnd(40)} нет ордеров`);
    continue;
  }
  verified.push(row);
  const pct = Math.round(row.exact.ratio * 100);
  console.log(
    `[${i}/${todo.length}] ${row.title.slice(0, 36).padEnd(36)} ${String(row.priceUah).padStart(3)}₴  сразу ${String(pct).padStart(4)}%  с ожиданием ${String(Math.round(row.exact.patientRatio * 100)).padStart(4)}%  appid ${row.appid}${pct >= 90 ? '  <<< 90%+' : ''}`,
  );
  save();
}
save();
console.log(`\nГотово. Проверено: ${verified.length}, из них 90%+ сразу: ${verified.filter((r) => r.exact.ratio >= 0.9).length}. Отчёт: data/${OUT}.html`);

function save() {
  const sorted = [...verified].sort((a, b) => b.exact.ratio - a.exact.ratio);
  mkdirSync(resolve(ROOT, 'data'), { recursive: true });
  const payload = { generatedAt: new Date().toISOString(), currency: 'UAH', usdRate: rate, count: sorted.length, results: sorted };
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
