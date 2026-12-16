import assert from "node:assert/strict";
import test from "node:test";

import { STR, STRINGS, getLanguage, setLanguage } from "../src/strings.js";
import { renderHtml } from "../src/report.mjs";

test("en and ru string sets have identical keys and no empty values", () => {
  assert.deepEqual(Object.keys(STRINGS.en).sort(), Object.keys(STRINGS.ru).sort());
  for (const lang of ["en", "ru"]) {
    for (const [key, value] of Object.entries(STRINGS[lang])) {
      assert.ok(String(value).trim(), `${lang}.${key} is empty`);
    }
  }
  try {
    setLanguage("ru");
    assert.equal(getLanguage(), "ru");
    assert.equal(STR.tagExact, "точно");
    const html = renderHtml({
      generatedAt: "2026-01-10T12:00:00.000Z",
      usdRate: 42,
      lang: "ru",
      results: [
        {
          appid: 1,
          title: "Demo Game",
          priceUah: 100,
          discountPct: 0,
          setSize: 5,
          drops: 3,
          minListings: 30,
          rough: { avgCardNetUah: 10, expectedUah: 30, ratio: 0.3 },
          exact: null,
        },
      ],
    });
    assert.match(html, /прикидка/);
    assert.match(html, /data-lang-btn="ru" aria-pressed="true"/);
  } finally {
    setLanguage("en");
  }
  assert.equal(STR.tagExact, "exact");
});
