export const STRINGS = {
  en: {
    detectingRate: "Detecting the USD->UAH rate from Market prices...",
    rateIs: "Rate: 1 USD ~ {rate} UAH\n",
    collecting: "Collecting games with cards ({mode}, sort {sort})...",
    specialsMode: "on sale",
    allMode: "all",
    totalFound: "Total in results: {count}",
    pageCollected: "  page {page}: collected {count}",
    stage1: "\nStage 1: rough estimate for {count} games...\n",
    mismatch: "[{i}/{total}] MISMATCH: store \"{title}\" (appid {appid}), cards say \"{cardGame}\" - skipping",
    outsideFilter: "[{i}/{total}] {title} set {size} - outside filter",
    nameCheckSummary: "\nCard name check: skipped mismatches - {count}",
    stage2: "\nStage 2: exact UAH prices for the top {count}...\n",
    inPlus: "  <<< IN PROFIT",
    closeTo: "  <-- close",
    doneLine: "\nDone. Games with cards: {rows}, verified exactly: {verified}",
    paysFull: "Fully payoff: {count}",
    paysAlmost: "Almost payoff (60%+): {count}",
    reportPathLine: "Report: data/{out}.html",
    breakdownTitle: "\nSet size breakdown (from rough estimates):",
    breakdownHeader: "  set  drops  games   avg card   avg payoff",
    alreadyChecked: "Already verified: {done}. To verify: {count} (rough estimate >= {minrough}, listings >= {minlots})\n",
    noOrders: "[{i}/{total}] {title} no orders",
    verifyDone: "\nDone. Verified: {verified}, of them 90%+ at once: {count}. Report: data/{out}.html",
    retryWait: "  {status}, waiting {seconds}s...",
    retry429Page: "  429 on the card page, waiting 60s...",
    httpOnUrl: "{status} at {url}",
    notJson: "Non-JSON response from {url}: {text}",
    invalidLang: "--lang takes en or ru.",
    helpScan: `steam-card-scout 1.0.0

Usage:
  node src/scan.mjs [options]
  node src/verify-more.mjs [options]

Scan options:
  --pages <n>       Store pages to browse (100 games each), 3 by default
  --limit <n>       Maximum games to check, 250 by default
  --verify <n>      Best candidates to verify exactly, 25 by default
  --delay <ms>      Pause between Market requests, 1800 by default
  --sort <mode>     Price_ASC, Discount_DESC, Reviews_DESC, Released_DESC
  --rate <number>   USD to UAH rate by hand, auto-detected by default
  --set <n>         Only sets of this size
  --minset/--maxset Set size range
  --minrough <0..1> Minimum rough ratio for exact verification
  --maxprice <UAH>  Maximum game price in UAH
  --startpage <n>   Catalog page to start from
  --adultonly       Adult-only games from the hidden part of the catalog
  --all             Not only discounted games
  --out <name>      Report name in data/, report by default
  --lang en|ru      Interface language, English by default
  --help            This help

Examples:
  node src/scan.mjs --pages 2 --limit 60 --verify 15 --delay 2500
  node src/scan.mjs --adultonly --startpage 8 --out report-adult`,
    helpVerifyMore: `steam-card-scout 1.0.0

Usage:
  node src/verify-more.mjs [options]

Options:
  --from <names>    Source reports in data/, comma separated, report,report-2 by default
  --minrough <0..1> Minimum rough ratio to recheck, 0.85 by default
  --minlots <n>     Minimum listings on the thinnest card, 8 by default
  --limit <n>       Maximum games to verify, 80 by default
  --delay <ms>      Pause between Market requests, 2000 by default
  --out <name>      Report name in data/, report-3 by default
  --lang en|ru      Interface language, English by default
  --help            This help

Example:
  node src/verify-more.mjs --from report,report-2 --minrough 0.85 --minlots 8 --limit 80 --out report-3`,
    warnWideSpread: "wide spread",
    warnWideSpreadTitle: "orders are far below listings, selling fast pays noticeably less",
    warnThinMarket: "thin market",
    warnThinMarketTitle: "few listings on the Market",
    tagExact: "exact",
    tagRough: "rough",
    reportMeta: "Updated: {date} - games: {count} - UA region, prices in hryvnia - rate 1 USD ~ {rate} UAH",
    thGame: "Game",
    thPrice: "Price",
    thDiscount: "Discount",
    thSet: "Set / drops",
    thCard: "Card (net)",
    thInstant: "Sell now",
    thPayoff: "Payoff",
    thPatient: "With waiting",
    thWorst: "Worst case",
    note1: "\"Payoff\" is calculated from the highest buy order, which is money you get right away.",
    note2: "\"With waiting\" means listing at the lowest sell price and waiting for a buyer; the gap can be twofold.",
    note3: "\"Card (net)\" is the price after the Steam fee. In hryvnia the fee minimum is 1 UAH on each of its two parts, so 3 UAH becomes 1 UAH, 4 UAH becomes 2 UAH, and 5 UAH becomes 3 UAH.",
    note4: "\"Card income\" = average card price x drops (half the set). \"Worst case\" means the cheapest cards drop.",
    note5: "\"Rough\" rows are calculated from dollar prices through the rate and can be wrong; \"exact\" rows are real Market prices in hryvnia.",
    note6: "Foils are not counted: they drop rarely, they are a bonus. Money lands in the Steam wallet and cannot be withdrawn.",
  },
  ru: {
    detectingRate: "Определяю курс USD->UAH по ценам Маркета...",
    rateIs: "Курс: 1 USD ~ {rate} UAH\n",
    collecting: "Собираю игры с карточками ({mode}, сортировка {sort})...",
    specialsMode: "со скидкой",
    allMode: "все",
    totalFound: "Всего в выдаче: {count}",
    pageCollected: "  страница {page}: набрано {count}",
    stage1: "\nЭтап 1: прикидка по {count} играм...\n",
    mismatch: "[{i}/{total}] НЕ СОВПАДАЕТ: магазин \"{title}\" (appid {appid}), на карточках \"{cardGame}\" - пропуск",
    outsideFilter: "[{i}/{total}] {title} сет {size} - вне фильтра",
    nameCheckSummary: "\nСверка названий с карточками: пропущено несовпадений - {count}",
    stage2: "\nЭтап 2: точные цены в гривне для топ-{count}...\n",
    inPlus: "  <<< В ПЛЮС",
    closeTo: "  <-- близко",
    doneLine: "\nГотово. Игр с карточками: {rows}, проверено точно: {verified}",
    paysFull: "Окупают полностью: {count}",
    paysAlmost: "Почти окупают (60%+): {count}",
    reportPathLine: "Отчёт: data/{out}.html",
    breakdownTitle: "\nРазбивка по размеру сета (по данным прикидки):",
    breakdownHeader: "  сет  дропов  игр   средняя карта   средняя окупаемость",
    alreadyChecked: "Уже проверено: {done}. К проверке: {count} (грубая оценка >= {minrough}, лотов >= {minlots})\n",
    noOrders: "[{i}/{total}] {title} нет ордеров",
    verifyDone: "\nГотово. Проверено: {verified}, из них 90%+ сразу: {count}. Отчёт: data/{out}.html",
    retryWait: "  {status}, жду {seconds}с...",
    retry429Page: "  429 на странице карты, жду 60с...",
    httpOnUrl: "{status} на {url}",
    notJson: "Не JSON в ответе на {url}: {text}",
    invalidLang: "--lang принимает en или ru.",
    helpScan: `steam-card-scout 1.0.0

Использование:
  node src/scan.mjs [параметры]
  node src/verify-more.mjs [параметры]

Параметры scan:
  --pages <n>       Страниц магазина (по 100 игр), по умолчанию 3
  --limit <n>       Максимум игр для проверки, по умолчанию 250
  --verify <n>      Лучших кандидатов для точной проверки, по умолчанию 25
  --delay <мс>      Пауза между запросами к Маркету, по умолчанию 1800
  --sort <режим>    Price_ASC, Discount_DESC, Reviews_DESC, Released_DESC
  --rate <число>    Курс USD к UAH вручную, по умолчанию определяется сам
  --set <n>         Только сеты указанного размера
  --minset/--maxset Диапазон размера сета
  --minrough <0..1> Минимальная грубая оценка для точной проверки
  --maxprice <UAH>  Потолок цены игры в гривне
  --startpage <n>   Страница каталога, с которой начинать
  --adultonly       Игры Adult Only Sexual Content из скрытой части каталога
  --all             Не только игры со скидкой
  --out <имя>       Имя отчета в data/, по умолчанию report
  --lang en|ru      Язык интерфейса, по умолчанию английский
  --help            Эта справка

Примеры:
  node src/scan.mjs --pages 2 --limit 60 --verify 15 --delay 2500
  node src/scan.mjs --adultonly --startpage 8 --out report-adult`,
    helpVerifyMore: `steam-card-scout 1.0.0

Использование:
  node src/verify-more.mjs [параметры]

Параметры:
  --from <имена>     Исходные отчеты в data/ через запятую, по умолчанию report,report-2
  --minrough <0..1> Минимальная грубая оценка для перепроверки, по умолчанию 0.85
  --minlots <n>       Минимум лотов у самой тонкой карты, по умолчанию 8
  --limit <n>         Максимум игр для проверки, по умолчанию 80
  --delay <мс>        Пауза между запросами к Маркету, по умолчанию 2000
  --out <имя>         Имя отчета в data/, по умолчанию report-3
  --lang en|ru      Язык интерфейса, по умолчанию английский
  --help            Эта справка

Пример:
  node src/verify-more.mjs --from report,report-2 --minrough 0.85 --minlots 8 --limit 80 --out report-3`,
    warnWideSpread: "широкий спред",
    warnWideSpreadTitle: "ордера сильно ниже лотов, быстрая продажа даст заметно меньше",
    warnThinMarket: "тонкий рынок",
    warnThinMarketTitle: "мало лотов на Маркете",
    tagExact: "точно",
    tagRough: "прикидка",
    reportMeta: "Обновлено: {date} - игр: {count} - регион UA, цены в гривне - курс 1 USD ~ {rate} UAH",
    thGame: "Игра",
    thPrice: "Цена",
    thDiscount: "Скидка",
    thSet: "Сет / дропов",
    thCard: "Карта (на руки)",
    thInstant: "Доход сразу",
    thPayoff: "Окупаемость",
    thPatient: "С ожиданием",
    thWorst: "Худший случай",
    note1: "«Окупаемость» считается по максимальному ордеру на покупку, это деньги, которые получите сразу.",
    note2: "«С ожиданием» это если выставить лот по нижней цене продажи и дождаться покупателя; разрыв бывает двукратным.",
    note3: "«Карта (на руки)» это цена после комиссии Steam. В гривне у комиссии минимум 1₴ на каждую из двух частей, поэтому 3₴ превращаются в 1₴, 4₴ в 2₴, 5₴ в 3₴.",
    note4: "«Доход с карт» = средняя цена карты × число дропов (половина сета). «Худший случай» это если выпадут самые дешёвые карты.",
    note5: "Строки «прикидка» посчитаны по долларовым ценам через курс и могут ошибаться; «точно» это реальные цены Маркета в гривне.",
    note6: "Фойлы не учитываются: падают редко, это бонус. Деньги приходят на кошелёк Steam, вывести их нельзя.",
  },
};

let current = "en";
export const STR = { ...STRINGS[current] };

export function getLanguage() {
  return current;
}

export function setLanguage(lang) {
  if (!STRINGS[lang]) throw new Error(`unsupported language: ${lang}`);
  current = lang;
  for (const key of Object.keys(STR)) delete STR[key];
  Object.assign(STR, STRINGS[lang]);
  return current;
}

export function formatString(template, values = {}) {
  return String(template).replace(/\{(\w+)\}/g, (all, name) => (values[name] ?? all));
}
