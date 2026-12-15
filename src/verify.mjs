// Точная проверка игры по ордербуку в гривне. Общая для scan.mjs и verify-more.mjs.

import { getOrderBook, sellerNet, sleep } from './steam.mjs';

/**
 * Реальный ордербук в гривне по каждой карте сета.
 *
 * Считаем два сценария, потому что разница между ними бывает двукратной:
 *   instant — продать сразу по максимальному ордеру на покупку (деньги сегодня);
 *   patient — выставить лот по нижней цене продажи и ждать покупателя (может не дождаться).
 * Ранжируем по instant: это гарантированные деньги, а не надежда.
 *
 * @param row   строка отчёта: { cards: [hashName], drops, priceUah }
 * @param delay пауза между запросами к Маркету, мс
 */
export async function verifyExact(row, delay) {
  const instantNets = [];
  const patientNets = [];
  let priced = 0;

  for (const hashName of row.cards) {
    let book = null;
    try {
      book = await getOrderBook(hashName);
    } catch { /* карту пропускаем, но сет не бракуем */ }
    await sleep(delay);
    if (!book) continue;
    priced++;
    // Steam считает комиссию в целых гривнах, поэтому округляем цену вниз.
    if (book.buyOrder) instantNets.push(sellerNet(Math.floor(book.buyOrder)));
    if (book.sellListing) patientNets.push(sellerNet(Math.floor(book.sellListing)));
  }
  if (!priced || !instantNets.length) return null;

  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  const instantAvg = avg(instantNets);
  const patientAvg = patientNets.length ? avg(patientNets) : instantAvg;
  const instantUah = instantAvg * row.drops;
  const patientUah = patientAvg * row.drops;
  const worstUah = [...instantNets].sort((a, b) => a - b).slice(0, row.drops).reduce((a, b) => a + b, 0);

  return {
    avgCardNetUah: Math.round(instantAvg * 100) / 100,
    avgCardPatientUah: Math.round(patientAvg * 100) / 100,
    expectedUah: Math.round(instantUah * 100) / 100,
    patientUah: Math.round(patientUah * 100) / 100,
    worstUah,
    ratio: row.priceUah > 0 ? instantUah / row.priceUah : 0,
    patientRatio: row.priceUah > 0 ? patientUah / row.priceUah : 0,
    worstRatio: row.priceUah > 0 ? worstUah / row.priceUah : 0,
    cardsPriced: priced,
  };
}
