// Тонкая обёртка над публичными эндпоинтами Steam: магазин + Community Market.
// Поиск карточек по умолчанию в долларах (Маркет отдаёт там только USD), точные цены по валюте запроса.

import { STR, formatString } from './strings.js';
import { CURRENCIES, parseMoney, sellerNetUnits } from './currencies.mjs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * fetch с повторами и уважением к 429. Steam банит по IP на несколько минут,
 * если долбить без пауз, поэтому бэкофф здесь щедрый.
 */
export async function getJson(url, { retries = 4 } = {}) {
  for (let attempt = 0; ; attempt++) {
    let res;
    try {
      res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
    } catch (err) {
      if (attempt >= retries) throw err;
      await sleep(3000 * (attempt + 1));
      continue;
    }
    if (res.status === 429 || res.status >= 500) {
      if (attempt >= retries) throw new Error(formatString(STR.httpOnUrl, { status: res.status, url }));
      const wait = res.status === 429 ? 60000 : 5000 * (attempt + 1);
      console.warn(formatString(STR.retryWait, { status: res.status, seconds: Math.round(wait / 1000) }));
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(formatString(STR.httpOnUrl, { status: res.status, url }));
    const text = await res.text();
    try {
      return JSON.parse(text);
    } catch {
      throw new Error(formatString(STR.notJson, { url, text: text.slice(0, 120) }));
    }
  }
}

/**
 * Сколько продавец реально получит на руки, если покупатель платит buyerUnits.
 * Комиссия считается в единицах комиссии валюты: центы для USD и EUR, копейки для RUB,
 * целые гривны для UAH (см. currencies.mjs). Оставлено для совместимости.
 */
export const sellerNet = sellerNetUnits;

/**
 * Цена одной карты в выбранной валюте кошелька. Единственный эндпоинт, который уважает
 * параметр currency для любой валюты, но по одному запросу на карту, поэтому его дёргают
 * только для отобранных кандидатов.
 *
 * Возвращает цены в десятичных единицах валюты (5.43 = 5,43 руб.). lowest это нижний лот
 * с комиссией, то есть цена для покупателя.
 */
export async function getPrice(marketHashName, { appid = 753, currency = 18 } = {}) {
  const params = new URLSearchParams({
    appid: String(appid),
    market_hash_name: marketHashName,
    currency: String(currency),
  });
  const data = await getJson(`https://steamcommunity.com/market/priceoverview/?${params}`);
  if (!data.success) return null;
  return {
    lowest: parseMoney(data.lowest_price),
    median: parseMoney(data.median_price),
    volume: Number(String(data.volume || '0').replace(/[^\d]/g, '')) || 0,
  };
}

/**
 * Ордербук карты: максимальный ордер на покупку и минимальный лот на продажу.
 *
 * Ордер важнее лота: это цена, по которой карту купят ПРЯМО СЕЙЧАС. Нижний лот —
 * лишь то, за сколько кто-то надеется продать; чтобы уйти по нему, надо ждать
 * покупателя и подрезать конкурентов.
 *
 * Данные берём из HTML страницы предмета: новый фронтенд Маркета встраивает их
 * в SSR-состояние (старого Market_LoadOrderSpread + itemordershistogram больше нет).
 * Значения в сотых долях валюты региона, которую Steam определяет по IP: 700 = 7,00₴.
 * Выбрать другую валюту у этой страницы нельзя (проверено: параметры и cookie не работают),
 * поэтому вместе с ценами возвращается currencyId (eCurrency из страницы).
 */
export async function getOrderBook(marketHashName) {
  const url = `https://steamcommunity.com/market/listings/753/${encodeURIComponent(marketHashName)}`;
  const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' } });
  if (res.status === 429) {
    await sleep(60000);
    throw new Error(formatString(STR.httpOnUrl, { status: 429, url: marketHashName }));
  }
  if (!res.ok) throw new Error(formatString(STR.httpOnUrl, { status: res.status, url: marketHashName }));
  const html = await res.text();

  const buy = html.match(/amtMaxBuyOrder\\*"?:\s*(\d+)/)?.[1];
  const sell = html.match(/amtMinSellOrder\\*"?:\s*(\d+)/)?.[1];
  if (buy === undefined && sell === undefined) return null;

  const currencyId = Number(html.match(/eCurrency\\*"?\s*:\s*(\d+)/)?.[1]) || null;
  return {
    currencyId,
    buyOrderMinor: buy !== undefined ? Number(buy) : null,     // за столько купят сейчас, в сотых долях
    sellListingMinor: sell !== undefined ? Number(sell) : null, // за столько висит нижний лот
  };
}

/**
 * Полная страница карты: глубина ордеров на покупку и продажу, история цен и продаж по дням.
 *
 * Новый фронтенд Маркета кладёт всё это в SSR-состояние страницы:
 *   rgCompactBuyOrders  = [цена, количество, цена, количество, ...] по убыванию цены
 *   rgCompactSellOrders = то же для лотов, по возрастанию цены
 *   price_median / purchases — медианная цена и число продаж за сутки
 * Цены в сотых долях валюты региона по IP: 1400 = 14,00₴.
 * При 429 ждём минуту и пробуем ещё раз (до 3 раз).
 */
export async function getMarketPage(marketHashName, { retries = 3 } = {}) {
  const url = `https://steamcommunity.com/market/listings/753/${encodeURIComponent(marketHashName)}`;
  let html = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'en-US,en;q=0.9' } });
    if (res.status === 429) {
      if (attempt === retries) throw new Error(formatString(STR.httpOnUrl, { status: 429, url: marketHashName }));
      console.warn(STR.retry429Page);
      await sleep(60000);
      continue;
    }
    if (!res.ok) throw new Error(formatString(STR.httpOnUrl, { status: res.status, url: marketHashName }));
    html = await res.text();
    break;
  }

  const pairs = (name) => {
    const m = html.match(new RegExp(`${name}\\\\*"\\s*:\\s*\\[([\\d,\\s]*)\\]`));
    if (!m) return null;
    const nums = m[1].split(',').map((s) => Number(s.trim())).filter((n) => Number.isFinite(n));
    const out = [];
    for (let i = 0; i + 1 < nums.length; i += 2) out.push({ price: nums[i] / 100, qty: nums[i + 1] });
    return out;
  };
  const buyDepth = pairs('rgCompactBuyOrders');
  const sellDepth = pairs('rgCompactSellOrders');
  if (!buyDepth && !sellDepth) return null;

  const num = (name) => {
    const m = html.match(new RegExp(`${name}\\\\*"\\s*:\\s*(\\d+)`));
    return m ? Number(m[1]) : null;
  };

  // История: берём последние 30 суток (записи за старые периоды приходят агрегированно).
  const history = [];
  const re = /time\\*"\s*:\s*(\d+)\s*,\s*\\*"price_median\\*"\s*:\s*([\d.]+)\s*,\s*\\*"purchases\\*"\s*:\s*(\d+)/g;
  const since = Date.now() / 1000 - 30 * 86400;
  for (let m; (m = re.exec(html)); ) {
    if (Number(m[1]) >= since) history.push({ t: Number(m[1]), price: Number(m[2]), purchases: Number(m[3]) });
  }

  return {
    buyDepth: buyDepth ?? [],
    sellDepth: sellDepth ?? [],
    totalBuyOrders: num('cBuyOrders'),
    totalSellOrders: num('cSellOrders'),
    history,
  };
}

/**
 * Настоящий курс USD -> валюта: цена одного и того же предмета Маркета в двух валютах.
 * Считать по ценам игр нельзя: там региональное ценообразование Steam, а не курс.
 * Берём ликвидные предметы, чтобы округление меньше искажало. Для USD курс равен 1.
 */
export async function detectFxRate(currency = CURRENCIES.UAH, samples = [
  { appid: 730, name: 'Fracture Case' },
  { appid: 730, name: 'Revolution Case' },
  { appid: 753, name: '620-Mannequin' },
]) {
  if (currency.code === 'USD') return 1;
  const rates = [];
  for (const s of samples) {
    try {
      const target = await getPrice(s.name, { appid: s.appid, currency: currency.id });
      await sleep(1500);
      const usd = await getPrice(s.name, { appid: s.appid, currency: 1 });
      if (target?.median && usd?.median) rates.push(target.median / usd.median);
    } catch { /* пропускаем неудачный образец */ }
    await sleep(1500);
  }
  if (!rates.length) return currency.defaultRate;
  rates.sort((x, y) => x - y);
  return Math.round(rates[Math.floor(rates.length / 2)] * 100) / 100;
}

/** Валюта, в которой Steam показывает ордербук с этого IP. Маркет не даёт её выбрать. */
export async function detectBookCurrency(probe = '620-Mannequin') {
  const book = await getOrderBook(probe);
  return book?.currencyId ?? null;
}

/**
 * Страница поиска магазина. category2=29 — «Steam Trading Cards».
 * Возвращает [{ appid, title, priceCents, discountPct, originalCents }].
 */
export async function searchStore({ start = 0, specials = true, sortBy = 'Price_ASC', maxPriceCents = null, cc = 'us', ignoreMature = false } = {}) {
  const params = new URLSearchParams({
    query: '',
    start: String(start),
    count: '100',
    category1: '998', // только игры: без DLC, саундтреков, паков окраски и ПО
    category2: '29',
    sort_by: sortBy,
    infinite: '1',
    json: '1',
    cc,
    l: 'english',
    ndl: '1',
  });
  if (specials) params.set('specials', '1');
  // По умолчанию поиск Steam скрывает игры с дескриптором 3 (Adult Only Sexual Content),
  // это около 7% каталога (8834 против 8260 на 08.10.2026). ignore_preferences=1 их возвращает.
  if (ignoreMature) params.set('ignore_preferences', '1');
  if (maxPriceCents != null) params.set('maxprice', String(Math.round(maxPriceCents / 100)));

  const data = await getJson(`https://store.steampowered.com/search/results/?${params}`);
  // Режем по началу каждой ссылки, а не по слову search_result_row: appid, href и
  // data-ds-* лежат в атрибутах ДО class="search_result_row", и при делении по этому слову
  // appid уезжал в хвост предыдущего куска, а каждая игра получала ID следующей.
  const rows = String(data.results_html || '')
    .split(/(?=<a href="https:\/\/store\.steampowered\.com\/(?:app|sub|bundle)\/)/)
    .filter((r) => r.startsWith('<a'));

  const games = [];
  for (const row of rows) {
    const appid = row.match(/data-ds-appid="(\d+)"/)?.[1];
    if (!appid || appid.includes(',')) continue; // пачки/бандлы пропускаем
    const title = row.match(/<span class="title">([^<]+)<\/span>/)?.[1];
    // data-price-final всегда в сотых долях валюты региона: 22500 = 225₴, 499 = $4.99, 36900 = 369 руб.
    const priceMinor = row.match(/data-price-final="(\d+)"/)?.[1];
    if (!title || priceMinor === undefined) continue;

    games.push({
      appid: Number(appid),
      title: decodeHtml(title),
      priceMinor: Number(priceMinor),
      discountPct: Number(row.match(/data-discount="(\d+)"/)?.[1] ?? 0),
      // Дескрипторы содержимого: 3 = Adult Only Sexual Content, 4 = Frequent nudity/sexual content
      descIds: (row.match(/data-ds-descids="\[([^\]]*)\]"/)?.[1] ?? '').split(',').filter(Boolean).map(Number),
    });
  }
  return { games, totalCount: Number(data.total_count || 0) };
}

/**
 * Карточки игры с Маркета.
 *
 * Старый `market/search/render` Steam убрал (отвечает 404, ноябрь 2026): новый интерфейс Маркета ходит на
 * `market/actions?q=Search&qp=[{...}]` с фильтрами в JSON. Фильтр игры — `Game: ['app_<id>']`, тип предмета —
 * `item_class: ['item_class_2']` (карточки). За страницу отдаётся до 30 предметов, дальше листаем через `start`.
 * Цены в ответе в долларах (подытог продавца + комиссии), покупательская цена = подытог + unSteamFee + unPublisherFee.
 */
export async function getCards(appid) {
  const results = [];
  for (let start = 0; start < 300; ) {
    const qp = [{ appid: 753, strQuery: '', filters: { Game: [`app_${appid}`], item_class: ['item_class_2'] }, price: { eCurrency: 1 }, accessoryFilters: {}, start }];
    const data = (await getJson(`https://steamcommunity.com/market/actions?q=Search&qp=${encodeURIComponent(JSON.stringify(qp))}`)).data;
    const batch = data?.results || [];
    results.push(...batch);
    start += batch.length;
    if (!batch.length || results.length >= Number(data.total_count || 0)) break;
    await sleep(1200);
  }
  const all = results.map((r) => {
    const d = r.asset_description || {};
    const subtotalCents = Math.round(parseFloat(String(r.strMinSellSubtotal || '').replace(/[^0-9.]/g, '')) * 100) || 0;
    return {
      name: d.name,
      hashName: d.market_hash_name || r.strHash, // нужен для точечного запроса цены в гривне
      // Тип предмета подписан названием игры: "Portal 2 Trading Card" -> "Portal 2".
      // Используется как независимая сверка appid с названием из магазина.
      gameName: String(d.type || '').replace(/\s+(Foil\s+)?Trading Card$/i, ''),
      buyerCents: subtotalCents ? subtotalCents + (Number(r.unSteamFee) || 0) + (Number(r.unPublisherFee) || 0) : 0,
      listings: Number(r.cSellOrders) || 0,
      foil: /\(Foil\)|Foil Trading Card/i.test(`${r.strHash} ${d.type || ''}`),
    };
  });
  return {
    normal: all.filter((c) => !c.foil && c.buyerCents > 0),
    foil: all.filter((c) => c.foil && c.buyerCents > 0),
  };
}

/**
 * Наборы карточек (Booster Pack) на Маркете. item_class_5 = Booster Pack.
 * Сортировка по цене в долларах — только для грубого отбора кандидатов,
 * точные гривны и живость рынка проверяются потом через getOrderBook.
 */
export async function searchBoosterPacks({ start = 0, count = 100, sortDir = 'desc' } = {}) {
  const params = new URLSearchParams({
    norender: '1',
    start: String(start),
    count: String(count),
    appid: '753',
    'category_753_item_class[]': 'tag_item_class_5',
    sort_column: 'price',
    sort_dir: sortDir,
  });
  const data = await getJson(`https://steamcommunity.com/market/search/render/?${params}`);
  const packs = (data.results || []).map((r) => ({
    hashName: r.hash_name,
    title: r.name.replace(/ Booster Pack$/, ''),
    appid: Number(String(r.hash_name).split('-')[0]), // "1380220-Starsand Booster Pack" -> appid игры
    listings: Number(r.sell_listings) || 0,
    buyerCents: Number(r.sell_price) || 0, // цена лота в USD-центах, для грубой сортировки
  }));
  return { packs, totalCount: Number(data.total_count || 0) };
}

function decodeHtml(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export { sleep };
