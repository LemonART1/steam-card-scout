// Supported wallet currencies and the money maths that depends on them.
//
// The payoff of a card drop is not just a currency conversion. Steam takes 5% (Steam) and 10%
// (developer) of the seller price, each part with a minimum of one "fee unit". The unit is
// different per currency: one cent in USD and EUR, one kopeck in RUB, but a whole hryvnia in UAH.
// So a 3 UAH card leaves 1 UAH after the fee (67% lost) while a $0.03 card leaves $0.01.

export const CURRENCIES = {
  USD: { code: 'USD', id: 1, cc: 'us', unitMinor: 1, symbol: '$', placement: 'before', defaultRate: 1 },
  EUR: { code: 'EUR', id: 3, cc: 'de', unitMinor: 1, symbol: '€', placement: 'after', defaultRate: 0.92 },
  RUB: { code: 'RUB', id: 5, cc: 'ru', unitMinor: 1, symbol: '₽', placement: 'after-space', defaultRate: 90 },
  UAH: { code: 'UAH', id: 18, cc: 'ua', unitMinor: 100, symbol: '₴', placement: 'after', defaultRate: 42 },
};

export const CURRENCY_CODES = Object.keys(CURRENCIES);

export function currencyByCode(code) {
  return CURRENCIES[String(code || '').toUpperCase()] || null;
}

export function currencyById(id) {
  return Object.values(CURRENCIES).find((c) => c.id === Number(id)) || null;
}

/**
 * What the seller receives when the buyer pays `buyerUnits` fee units.
 * Both fee parts are computed from the seller price and each has a minimum of one unit.
 */
export function sellerNetUnits(buyerUnits) {
  for (let seller = buyerUnits; seller >= 1; seller--) {
    const fee = Math.max(1, Math.floor(seller * 0.05)) + Math.max(1, Math.floor(seller * 0.10));
    if (seller + fee <= buyerUnits) return seller;
  }
  return 0;
}

/**
 * Net income in minor units (cents, kopecks) for a buyer price in minor units.
 * The buyer price is first rounded down to whole fee units, because Steam works in them.
 */
export function netMinor(buyerMinor, currency) {
  const unit = currency.unitMinor;
  return sellerNetUnits(Math.floor(buyerMinor / unit)) * unit;
}

/** "5₴" -> 5, "3,58₴" -> 3.58, "$1,234.50" -> 1234.5, "1 234,50 руб." -> 1234.5, "0,07€" -> 0.07 */
export function parseMoney(text) {
  if (!text) return null;
  // The dot of "руб." must not survive: only separators between digits count.
  let cleaned = String(text).replace(/[^\d,.\s]/g, '').replace(/\s/g, '').replace(/^[.,]+|[.,]+$/g, '');
  cleaned = cleaned.includes('.') && cleaned.includes(',')
    ? cleaned.replace(/,/g, '')
    : cleaned.replace(',', '.');
  const value = parseFloat(cleaned);
  return Number.isFinite(value) ? value : null;
}

/** Amount in currency units (like 5.43) as text with the currency symbol in its usual place. */
export function formatMoney(amount, currency) {
  const text = Number(amount).toFixed(2);
  switch (currency.placement) {
    case 'before': return `${currency.symbol}${text}`;
    case 'after-space': return `${text} ${currency.symbol}`;
    default: return `${text}${currency.symbol}`;
  }
}

/** Plain-text variant for the console, always with the ISO code. */
export function formatCode(amount, currency) {
  return `${Number(amount).toFixed(2)} ${currency.code}`;
}

/**
 * Reports written before multi-currency support store hryvnia values in fields named *Uah.
 * This returns a row with the generic names so old data/*.json files keep working.
 */
export function normalizeRow(row) {
  if (row.price !== undefined) return row;
  const out = { ...row, price: row.priceUah };
  delete out.priceUah;
  out.rough = {
    avgCardNet: row.rough?.avgCardNetUah,
    expected: row.rough?.expectedUah,
    ratio: row.rough?.ratio,
  };
  if (row.exact) {
    const e = row.exact;
    out.exact = {
      mode: 'orders',
      avgCardNet: e.avgCardNetUah,
      avgCardPatient: e.avgCardPatientUah,
      expected: e.expectedUah,
      patient: e.patientUah,
      worst: e.worstUah,
      ratio: e.ratio,
      patientRatio: e.patientRatio,
      worstRatio: e.worstRatio,
      cardsPriced: e.cardsPriced,
    };
  }
  return out;
}

export function normalizePayload(payload) {
  return {
    ...payload,
    currency: payload.currency || 'UAH',
    results: (payload.results || []).map(normalizeRow),
  };
}
