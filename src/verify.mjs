// Точная проверка игры по реальным ценам Маркета. Общая для scan.mjs и verify-more.mjs.

import { getOrderBook, getPrice, sleep } from './steam.mjs';
import { netMinor } from './currencies.mjs';

/**
 * Реальные цены Маркета по каждой карте сета в валюте отчёта.
 *
 * Два сценария, потому что разница между ними бывает двукратной:
 *   instant: продать сразу по максимальному ордеру на покупку (деньги сегодня);
 *   patient: выставить лот по нижней цене продажи и ждать покупателя (может не дождаться).
 *
 * Ордербук Steam отдаёт только в валюте региона по IP, выбрать другую нельзя. Поэтому два режима:
 *   mode "orders":   валюта отчёта совпала с валютой ордербука, считаем оба сценария;
 *   mode "listings": валюта другая, ордеров в ней нет. Берём нижний лот через priceoverview
 *                    в нужной валюте, это сценарий "с ожиданием", и именно он идёт в окупаемость.
 *
 * @param row      строка отчёта: { cards: [hashName], drops, price }
 * @param delay    пауза между запросами к Маркету, мс
 * @param options  { currency, mode, deps } deps подменяет сетевые функции в тестах
 */
export async function verifyExact(row, delay, { currency, mode = 'orders', deps = {} } = {}) {
  const fetchBook = deps.getOrderBook || getOrderBook;
  const fetchPrice = deps.getPrice || getPrice;
  const pause = deps.sleep || sleep;

  const instantNets = []; // в минимальных единицах валюты
  const patientNets = [];
  let priced = 0;

  for (const hashName of row.cards) {
    if (mode === 'orders') {
      let book = null;
      try {
        book = await fetchBook(hashName);
      } catch { /* карту пропускаем, но сет не бракуем */ }
      await pause(delay);
      if (!book) continue;
      // Цены ордербука в чужой валюте считать нельзя: комиссия и округление у неё свои.
      if (book.currencyId && book.currencyId !== currency.id) continue;
      priced++;
      if (book.buyOrderMinor) instantNets.push(netMinor(book.buyOrderMinor, currency));
      if (book.sellListingMinor) patientNets.push(netMinor(book.sellListingMinor, currency));
    } else {
      let price = null;
      try {
        price = await fetchPrice(hashName, { currency: currency.id });
      } catch { /* карту пропускаем */ }
      await pause(delay);
      if (!price?.lowest) continue;
      priced++;
      patientNets.push(netMinor(Math.round(price.lowest * 100), currency));
    }
  }

  const primary = mode === 'orders' ? instantNets : patientNets;
  if (!priced || !primary.length) return null;

  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const toUnits = (minor) => Math.round(minor) / 100;
  const instantAvg = avg(primary);
  const patientAvg = patientNets.length ? avg(patientNets) : instantAvg;
  const instant = instantAvg * row.drops;
  const patient = patientAvg * row.drops;
  const worst = [...primary].sort((a, b) => a - b).slice(0, row.drops).reduce((a, b) => a + b, 0);
  const ratio = (minor) => (row.price > 0 ? minor / 100 / row.price : 0);

  return {
    mode,
    avgCardNet: toUnits(instantAvg),
    avgCardPatient: toUnits(patientAvg),
    expected: toUnits(instant),
    patient: toUnits(patient),
    worst: toUnits(worst),
    ratio: ratio(instant),
    patientRatio: ratio(patient),
    worstRatio: ratio(worst),
    cardsPriced: priced,
  };
}
