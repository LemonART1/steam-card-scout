[Русская версия](README.ru.md)

# Steam Card Scout

A command-line tool that finds Steam games where trading card drops give back a noticeable part of the price. It calculates in hryvnia for the UA region and produces an HTML report.

![Steam Card Scout report screenshot](docs/screenshot.png)

## Interface language

The command line and the HTML report default to English. The `--lang ru` flag selects Russian for a run, and the `EN / RU` switcher in the report header changes the language right in the browser and remembers the choice. Old `data/report.json` files without a language field keep working, new reports write the current language into the `lang` field.

## Why the calculation is not trivial

- **Fee.** Steam takes at least one minimum currency unit on each of the two fee parts. In hryvnia that is a whole hryvnia, so cheap cards lose far more value than in dollars.
- **Order, not listing.** Payoff is calculated from the highest buy order: that is money today. The listing price is shown separately as the "with waiting" variant.
- **Two stages.** First a quick estimate from dollar prices (1 request per game), then an exact check of the best candidates in hryvnia (1 request per card). That keeps the tool inside Steam limits.
- **Half a set.** Only half the cards drop, rounded up: 3 of 5 cards drop.

## Run

You need Node.js 18 or newer. No dependencies.

```bash
node src/scan.mjs --pages 2 --limit 60 --verify 15 --delay 2500
```

| Flag | What it does | Default |
|---|---|---|
| `--pages` | Store pages to browse (100 games each) | 3 |
| `--limit` | Maximum games to check | 250 |
| `--verify` | Best candidates to verify exactly | 25 |
| `--delay` | Pause between Market requests, ms | 1800 |
| `--sort` | `Price_ASC`, `Discount_DESC`, `Reviews_DESC`, `Released_DESC` | `Price_ASC` |
| `--rate` | USD to UAH rate by hand | auto-detected |
| `--set` | Only sets of the given size | all |
| `--all` | Not only discounted games | off |
| `--lang` | Interface and report language: `en` or `ru` | `en` |

Result: `data/report.json` and `data/report.html`.

Additionally:

- `src/verify-more.mjs` re-verifies games filtered out by the rough estimate.

## Things to keep in mind

- Money stays in the Steam wallet and cannot be withdrawn.
- Cards drop only while the game is running.
- The Market is available to accounts that spent at least $5.
- Steam limits request frequency: with `--delay` below 2000 ms, pauses from 429 errors are possible.

The project is not affiliated with Valve. The tool only reads open Steam pages and never buys or sells anything.
