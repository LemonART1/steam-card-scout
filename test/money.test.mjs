import assert from "node:assert/strict";
import test from "node:test";

import {
  CURRENCIES, currencyById, formatMoney, netMinor, normalizePayload, parseMoney, sellerNetUnits,
} from "../src/currencies.mjs";
import { verifyExact } from "../src/verify.mjs";
import { renderHtml } from "../src/report.mjs";
import { setLanguage } from "../src/strings.js";

test("fee in hryvnia has a minimum of a whole hryvnia on each part", () => {
  assert.equal(sellerNetUnits(3), 1);
  assert.equal(sellerNetUnits(4), 2);
  assert.equal(sellerNetUnits(5), 3);
  assert.equal(netMinor(300, CURRENCIES.UAH), 100);
  assert.equal(netMinor(599, CURRENCIES.UAH), 300); // 5.99 is rounded down to 5 hryvnia first
});

test("fee in dollars, euros and kopecks works in cents", () => {
  assert.equal(netMinor(8, CURRENCIES.USD), 6);   // $0.08 -> $0.06
  assert.equal(netMinor(8, CURRENCIES.EUR), 6);
  assert.equal(netMinor(543, CURRENCIES.RUB), 473); // 5,43 RUB leaves 4,73, checked against a live priceoverview
  // The same cheap card keeps a much larger share in cents than in hryvnia.
  assert.ok(netMinor(300, CURRENCIES.USD) / 300 > netMinor(300, CURRENCIES.UAH) / 300 + 0.2);
});

test("money text from Steam parses in every supported format", () => {
  assert.equal(parseMoney("$0.07"), 0.07);
  assert.equal(parseMoney("0,07€"), 0.07);
  assert.equal(parseMoney("5,43 руб."), 5.43);
  assert.equal(parseMoney("1 234,50 руб."), 1234.5);
  assert.equal(parseMoney("5₴"), 5);
  assert.equal(parseMoney("$1,234.50"), 1234.5);
  assert.equal(parseMoney(""), null);
});

test("money formatting puts the symbol where each currency has it", () => {
  assert.equal(formatMoney(4.5, CURRENCIES.USD), "$4.50");
  assert.equal(formatMoney(4.5, CURRENCIES.EUR), "4.50€");
  assert.equal(formatMoney(4.5, CURRENCIES.RUB), "4.50 ₽");
  assert.equal(formatMoney(4.5, CURRENCIES.UAH), "4.50₴");
  assert.equal(currencyById(5).code, "RUB");
});

const row = { cards: ["a", "b", "c", "d", "e"], drops: 3, price: 2 };
const noSleep = async () => {};

test("orders mode counts instant and patient income and skips a foreign currency book", async () => {
  const books = { a: [400, 500], b: [400, 500], c: [200, 300], d: [200, 300], e: [400, 500] };
  const deps = {
    sleep: noSleep,
    getOrderBook: async (name) => ({ currencyId: 18, buyOrderMinor: books[name][0], sellListingMinor: books[name][1] }),
  };
  const exact = await verifyExact(row, 0, { currency: CURRENCIES.UAH, mode: "orders", deps });
  // 4 UAH -> 2, 2 UAH -> 0 net
  assert.equal(exact.mode, "orders");
  assert.equal(exact.cardsPriced, 5);
  assert.ok(exact.ratio < exact.patientRatio);

  const foreign = { ...deps, getOrderBook: async () => ({ currencyId: 1, buyOrderMinor: 7, sellListingMinor: 8 }) };
  assert.equal(await verifyExact(row, 0, { currency: CURRENCIES.UAH, mode: "orders", deps: foreign }), null);
});

test("listings mode uses lowest listing prices in the requested currency", async () => {
  const asked = [];
  const deps = {
    sleep: noSleep,
    getPrice: async (name, { currency }) => { asked.push(currency); return { lowest: 0.08, median: 0.07 }; },
  };
  const exact = await verifyExact({ ...row, price: 0.5 }, 0, { currency: CURRENCIES.USD, mode: "listings", deps });
  assert.deepEqual([...new Set(asked)], [1]);
  assert.equal(exact.mode, "listings");
  assert.equal(exact.avgCardNet, 0.06);
  assert.equal(exact.expected, 0.18);
  assert.equal(exact.ratio, exact.patientRatio);
});

test("old hryvnia reports are converted and the report renders in each currency", () => {
  const old = {
    generatedAt: "2026-01-10T12:00:00.000Z", currency: "UAH", usdRate: 42, lang: "en",
    results: [{
      appid: 7, title: "Old", priceUah: 100, discountPct: 0, setSize: 5, drops: 3, minListings: 30,
      rough: { avgCardNetUah: 10, expectedUah: 30, ratio: 0.3 },
      exact: { avgCardNetUah: 8, avgCardPatientUah: 9, expectedUah: 24, patientUah: 27, worstUah: 18, ratio: 0.24, patientRatio: 0.27, worstRatio: 0.18, cardsPriced: 5 },
    }],
  };
  const fixed = normalizePayload(old);
  assert.equal(fixed.results[0].price, 100);
  assert.equal(fixed.results[0].exact.expected, 24);
  setLanguage("en");
  assert.match(renderHtml(old), /100\.00₴/);
  const usd = { ...fixed, currency: "USD", mode: "listings" };
  const html = renderHtml(usd);
  assert.match(html, /\$100\.00/);
  assert.match(html, /data-i18n="noteListing"/);
  assert.match(html, /data-code="USD"/);
  assert.match(renderHtml({ ...fixed, currency: "RUB" }), /100\.00 ₽/);
});
