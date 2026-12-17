// Ищет игры, у которых выпадающие карточки возвращают заметную долю цены.
// Считает в USD, EUR, RUB или UAH: у комиссии Steam минимум в одну единицу валюты на каждую из двух
// частей (цент, копейка, а в гривне целая гривна), поэтому дешёвые карты режутся по-разному.
//
// Работает в два этапа, чтобы не утонуть в лимитах Steam:
//   этап 1 — грубая прикидка по долларовым ценам Маркета (1 запрос на игру);
//   этап 2 — точные цены в выбранной валюте для лучших кандидатов (1 запрос на карту).
//
// Использование:
//   node src/scan.mjs --pages 4 --limit 300 --verify 25
//
// Результат: data/report.json + data/report.html

import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { searchStore, getCards, detectFxRate, detectBookCurrency, sleep } from './steam.mjs';
import { CURRENCIES, CURRENCY_CODES, currencyByCode, currencyById, formatCode } from './currencies.mjs';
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
  console.log(STR.helpScan);
  process.exit(0);
}
const CURRENCY_ARG = String(args.currency ?? 'auto').toUpperCase();
if (CURRENCY_ARG !== 'AUTO' && !currencyByCode(CURRENCY_ARG)) {
  console.error(formatString(STR.invalidCurrency, { list: CURRENCY_CODES.join(', ') }));
  process.exit(2);
}
const PAGES = Number(args.pages ?? 3);
const LIMIT = Number(args.limit ?? 250);
const DELAY = Number(args.delay ?? 1800);
const VERIFY = Number(args.verify ?? 25);
const SORT = String(args.sort ?? 'Price_ASC');
const SPECIALS = !args.all;
// Фильтр по размеру сета: --set 5 или --minset 5 --maxset 6
const MIN_SET = Number(args.set ?? args.minset ?? 0);
const MAX_SET = Number(args.set ?? args.maxset ?? 99);
// Продолжение обхода каталога: --startpage 9 начинает с игры №900, чтобы не повторять уже проверенное.
const START_PAGE = Number(args.startpage ?? 0);
// Потолок цены игры в валюте отчёта: дорогие игры почти никогда не отбиваются карточками.
const MAX_PRICE = Number(args.maxprice ?? Infinity);
// Имя файла отчёта в data/, чтобы новый прогон не затирал предыдущий: --out report-2
const OUT = String(args.out ?? 'report');
// Только игры, которые Steam скрывает из обычного поиска (Adult Only Sexual Content).
// Полный список они возвращают только с ignore_preferences=1; чтобы не пересчитывать остальной
// каталог, оставляем из выдачи лишь игры с дескриптором 3.
const ADULT_ONLY = !!args.adultonly;
// Проверять по ордерам только игры с грубой оценкой не ниже порога (точный результат в среднем вдвое ниже
// грубой, максимум около 1.07 от неё), а число проверок ограничивать --verify как потолком.
const MIN_ROUGH = Number(args.minrough ?? 0);

/**
 * Этап 1: грубая оценка по долларовым ценам — нужна ТОЛЬКО чтобы отранжировать
 * кандидатов перед точной проверкой.
 *
 * Здесь намеренно НЕ применяется гривневая комиссия с минимумом в 1₴: она сплющивает
 * все дешёвые карты в одно значение и убивает порядок (в первом прогоне 8 игр из 10
 * получили одинаковые 15%). Берём долларовую цену без округлений — это верхняя
 * граница дохода, зато она сохраняет относительный порядок игр.
 */
function roughEvaluate(game, cards, rate) {
  // Цена карт приходит в долларах, rate переводит её в валюту отчёта (для USD он равен 1).
  const setSize = cards.normal.length;
  // Половина сета с округлением ВВЕРХ: из 5 карт падает 3, из 8 — 4.
  // Нечётные сеты за счёт этого отдают большую долю: 3/5 = 60% против 4/8 = 50%.
  const drops = Math.ceil(setSize / 2);
  if (!setSize || !drops) return null;

  const avgBuyer = (cards.normal.reduce((a, c) => a + c.buyerCents, 0) / cards.normal.length / 100) * rate;
  const avgNet = avgBuyer * 0.85; // комиссия без учёта минимумов — оптимистично, но монотонно
  const expected = avgNet * drops;
  const price = game.priceMinor / 100;

  return {
    ...game,
    price,
    setSize,
    drops,
    minListings: Math.min(...cards.normal.map((c) => c.listings)),
    foilCount: cards.foil.length,
    cards: cards.normal.map((c) => c.hashName),
    rough: {
      avgCardNet: Math.round(avgNet * 100) / 100,
      expected: Math.round(expected * 100) / 100,
      ratio: price > 0 ? expected / price : 0,
    },
  };
}


async function main() {
  // Ордербук Steam показывает только в валюте региона по IP. Узнаём её по одной странице карты.
  const bookCurrency = currencyById(await detectBookCurrency().catch(() => null));
  const currency = CURRENCY_ARG === 'AUTO' ? (bookCurrency || CURRENCIES.USD) : currencyByCode(CURRENCY_ARG);
  const mode = bookCurrency && bookCurrency.code === currency.code ? 'orders' : 'listings';
  console.log(formatString(STR.currencyLine, { code: currency.code, region: currency.cc.toUpperCase() }));
  if (mode === 'listings') {
    console.log(formatString(STR.listingsMode, { book: bookCurrency?.code ?? '?', code: currency.code }));
  }

  console.log(formatString(STR.detectingRate, { code: currency.code }));
  const rate = args.rate ? Number(args.rate) : await detectFxRate(currency);
  console.log(formatString(STR.rateIs, { rate, code: currency.code }));

  console.log(formatString(STR.collecting, { mode: SPECIALS ? STR.specialsMode : STR.allMode, sort: SORT }));
  const seen = new Map();
  for (let page = START_PAGE; page < START_PAGE + PAGES && seen.size < LIMIT; page++) {
    const { games, totalCount } = await searchStore({ start: page * 100, specials: SPECIALS, sortBy: SORT, cc: currency.cc, ignoreMature: ADULT_ONLY });
    if (page === 0) console.log(formatString(STR.totalFound, { count: totalCount }));
    if (!games.length) break;
    for (const g of games) {
      if (g.priceMinor <= 0) continue; // бесплатные: карточки за покупку не капают
      if (g.priceMinor / 100 > MAX_PRICE) continue;
      if (ADULT_ONLY && !g.descIds.includes(3)) continue;
      if (!seen.has(g.appid) && seen.size < LIMIT) seen.set(g.appid, g);
    }
    console.log(formatString(STR.pageCollected, { page: page + 1, count: seen.size }));
    await sleep(1500);
  }

  const games = [...seen.values()];
  console.log(formatString(STR.stage1, { count: games.length }));

  const rows = [];
  let mismatches = 0;
  let i = 0;
  for (const game of games) {
    i++;
    try {
      const cards = await getCards(game.appid);
      // Независимая сверка: название игры на самих карточках должно совпасть с названием из магазина.
      // Если нет — appid и название разъехались, и считать по такой паре нельзя.
      const cardGame = cards.normal[0]?.gameName;
      if (cardGame && !sameGame(cardGame, game.title)) {
        mismatches++;
        console.warn(formatString(STR.mismatch, { i, total: games.length, title: game.title, appid: game.appid, cardGame }));
        await sleep(DELAY);
        continue;
      }
      const row = roughEvaluate(game, cards, rate);
      if (row && (row.setSize < MIN_SET || row.setSize > MAX_SET)) {
        console.log(`${formatString(STR.outsideFilter, { i, total: games.length, title: game.title.slice(0, 38).padEnd(38), size: row.setSize })}`);
      } else if (row) {
        rows.push(row);
        console.log(
          `[${i}/${games.length}] ${game.title.slice(0, 38).padEnd(38)} ${fmt(row.price)} -> ~${fmt(row.rough.expected)} ${currency.code}  ${String(Math.round(row.rough.ratio * 100)).padStart(4)}%`,
        );
      }
    } catch (err) {
      console.warn(`[${i}/${games.length}] ${game.title}: ${err.message}`);
    }
    // Длинный обход не должен терять результаты при обрыве: сохраняем каждые 100 игр.
    if (i % 100 === 0) save(rows, rate, currency, mode);
    await sleep(DELAY);
  }

  console.log(formatString(STR.nameCheckSummary, { count: mismatches }));
  printSetSizeBreakdown(rows);

  rows.sort((a, b) => b.rough.ratio - a.rough.ratio);
  const shortlist = rows.filter((r) => r.rough.ratio >= MIN_ROUGH).slice(0, VERIFY);
  console.log(formatString(STR.stage2, { count: shortlist.length }));

  for (const row of shortlist) {
    try {
      row.exact = await verifyExact(row, DELAY, { currency, mode });
      // Пишем после каждой игры: длинный прогон идёт больше часа, и обрыв
      // на середине не должен стоить всей работы.
      save(rows, rate, currency, mode);
      if (row.exact) {
        const pct = Math.round(row.exact.ratio * 100);
        const patient = Math.round(row.exact.patientRatio * 100);
        console.log(
          `  ${row.title.slice(0, 34).padEnd(34)} ${fmt(row.price)} ${currency.code}  ${mode === 'listings' ? STR.thListing : STR.thInstant} ${fmt(row.exact.expected)} ${String(pct).padStart(4)}%  |  ${STR.thPatient} ${String(patient).padStart(4)}%${pct >= 100 ? STR.inPlus : pct >= 70 ? STR.closeTo : ''}`,
        );
      }
    } catch (err) {
      console.warn(`  ${row.title}: ${err.message}`);
    }
  }

  save(rows, rate, currency, mode);

  const verified = rows.filter((r) => r.exact);
  console.log(formatString(STR.doneLine, { rows: rows.length, verified: verified.length }));
  console.log(formatString(STR.paysFull, { count: verified.filter((r) => r.exact.ratio >= 1).length }));
  console.log(formatString(STR.paysAlmost, { count: verified.filter((r) => r.exact.ratio >= 0.6 && r.exact.ratio < 1).length }));
  console.log(formatString(STR.reportPathLine, { out: OUT }));
}

/** Сохраняет отчёт. Проверенные игры идут первыми, отсортированные по деньгам «сразу». */
function save(rows, rate, currency, mode) {
  const sorted = [...rows].sort((a, b) => {
    if (!!a.exact !== !!b.exact) return a.exact ? -1 : 1;
    return (b.exact?.ratio ?? b.rough.ratio) - (a.exact?.ratio ?? a.rough.ratio);
  });
  mkdirSync(resolve(ROOT, 'data'), { recursive: true });
  const payload = { generatedAt: new Date().toISOString(), currency: currency.code, mode, usdRate: rate, count: sorted.length, lang: getLanguage(), results: sorted };
  writeFileSync(resolve(ROOT, `data/${OUT}.json`), JSON.stringify(payload, null, 2));
  writeFileSync(resolve(ROOT, `data/${OUT}.html`), renderHtml(payload));
}

/**
 * Разбивка по размеру сета: где карты дороже и где выше итоговая окупаемость.
 * Средняя цена карты и окупаемость — вещи разные: маленький сет даёт мало дропов,
 * поэтому дорогие карты там не всегда выигрывают.
 */
function printSetSizeBreakdown(rows) {
  const groups = new Map();
  for (const r of rows) {
    if (!groups.has(r.setSize)) groups.set(r.setSize, []);
    groups.get(r.setSize).push(r);
  }
  const sizes = [...groups.keys()].sort((a, b) => a - b);
  if (sizes.length < 2) return;

  console.log(STR.breakdownTitle);
  console.log(STR.breakdownHeader);
  for (const size of sizes) {
    const g = groups.get(size);
    const avgCard = g.reduce((a, r) => a + r.rough.avgCardNet, 0) / g.length;
    const avgRatio = g.reduce((a, r) => a + r.rough.ratio, 0) / g.length;
    console.log(
      `  ${String(size).padStart(3)}  ${String(g[0].drops).padStart(6)}  ${String(g.length).padStart(3)}   ${avgCard.toFixed(2).padStart(9)}    ${(avgRatio * 100).toFixed(0).padStart(15)}%`,
    );
  }
}

/** Названия считаем совпавшими, если один содержит другой после отбрасывания знаков и регистра. */
function sameGame(a, b) {
  const norm = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const x = norm(a);
  const y = norm(b);
  return !!x && !!y && (x === y || x.includes(y) || y.includes(x));
}

const fmt = (n) => n.toFixed(2).padStart(7);

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const key = argv[i].slice(2);
    const next = argv[i + 1];
    if (next && !next.startsWith('--')) { out[key] = next; i++; } else { out[key] = true; }
  }
  return out;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
