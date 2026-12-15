// Статическая HTML-таблица с результатами. Без зависимостей, открывается двойным кликом.

const uah = (n) => `${Number(n).toFixed(2)}₴`;

export function renderHtml({ generatedAt, usdRate, results }) {
  const rows = results
    .map((r) => {
      const e = r.exact;
      const ratio = e ? e.ratio : r.rough.ratio;
      const pct = Math.round(ratio * 100);
      const cls = !e ? 'rough' : pct >= 100 ? 'good' : pct >= 60 ? 'near' : '';
      // Большой разрыв между ордером и лотом = продать быстро можно сильно дешевле, чем кажется.
      const spread = e && e.avgCardPatientUah > 0 ? e.avgCardNetUah / e.avgCardPatientUah : 1;
      const thin = e && spread < 0.6
        ? ' <span class="warn" title="ордера сильно ниже лотов — быстрая продажа даст заметно меньше">широкий спред</span>'
        : r.minListings < 20
          ? ' <span class="warn" title="мало лотов на Маркете">тонкий рынок</span>'
          : '';
      return `<tr class="${cls}">
        <td><a href="https://store.steampowered.com/app/${r.appid}/" target="_blank" rel="noopener">${esc(r.title)}</a>${thin}</td>
        <td class="num">${uah(r.priceUah)}</td>
        <td class="num">${r.discountPct ? `-${r.discountPct}%` : ''}</td>
        <td class="num">${r.setSize} / ${r.drops}</td>
        <td class="num">${uah(e ? e.avgCardNetUah : r.rough.avgCardNetUah)}</td>
        <td class="num">${uah(e ? e.expectedUah : r.rough.expectedUah)}</td>
        <td class="num strong">${pct}%</td>
        <td class="num dim">${e ? `${Math.round(e.patientRatio * 100)}%` : '—'}</td>
        <td class="num dim">${e ? `${Math.round(e.worstRatio * 100)}%` : '—'}</td>
        <td class="tag">${e ? 'точно' : 'прикидка'}</td>
      </tr>`;
    })
    .join('\n');

  return `<!doctype html>
<meta charset="utf-8">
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
</style>
<h1>Steam Card Scout</h1>
<p class="meta">Обновлено: ${new Date(generatedAt).toLocaleString('ru-RU')} · игр: ${results.length} · регион UA, цены в гривне · курс 1 USD ≈ ${usdRate}₴</p>
<table>
  <thead><tr>
    <th>Игра</th><th>Цена</th><th>Скидка</th><th>Сет / дропов</th>
    <th>Карта (на руки)</th><th>Доход сразу</th><th>Окупаемость</th><th>С ожиданием</th><th>Худший случай</th><th></th>
  </tr></thead>
  <tbody>${rows}</tbody>
</table>
<p class="note">
  «Окупаемость» считается по максимальному <b>ордеру на покупку</b> — это деньги, которые получите сразу.
  «С ожиданием» — если выставить лот по нижней цене продажи и дождаться покупателя; разрыв бывает двукратным.<br>
  «Карта (на руки)» — цена после комиссии Steam. В гривне у комиссии минимум 1₴ на каждую из двух частей,
  поэтому 3₴ превращаются в 1₴, 4₴ — в 2₴, 5₴ — в 3₴.<br>
  «Доход с карт» = средняя цена карты × число дропов (половина сета). «Худший случай» — если выпадут самые дешёвые карты.<br>
  Строки «прикидка» посчитаны по долларовым ценам через курс и могут ошибаться; «точно» — реальные цены Маркета в гривне.<br>
  Фойлы не учитываются: падают редко, это бонус. Деньги приходят на кошелёк Steam, вывести их нельзя.
</p>`;
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
