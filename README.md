# THE WORLD — Thursday, 26 November 2026

[![make.fun · news-image-20261126](https://make.fun/badge/news-image-20261126.svg)](https://make.fun/bounty/news-image-20261126?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261126)
[![rank](https://make.fun/badge/news-image-20261126/fahroz1/news-image-20261126/rank.svg)](https://make.fun/bounty/news-image-20261126/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261126)
[![reward](https://make.fun/badge/news-image-20261126/fahroz1/news-image-20261126/reward.svg)](https://make.fun/bounty/news-image-20261126?utm_source=github&utm_medium=readme&utm_campaign=news-image-20261126)

A one-page classic newspaper front page summing up the world's news of
Thursday, 26 November 2026. The page is drawn entirely by code: its own
pixel rasterizer, its own bitmap font, and its own PNG encoder — Node
standard library only, no network, no external assets, fully
deterministic (seed 20261126).

The seven stories of the day:

- **Strait of Hormuz** — Mines blast two tankers; a supertanker carrying more than 2 million barrels of crude burns.
- **Kuwait** — A drone strike on an air-defence station kills two Italian technicians.
- **European Union** — The Brussels budget summit ends in deadlock over the 2028–2034 budget and a €45bn loan for Ukraine.
- **Congo** — The Ebola outbreak passes 12,000 confirmed cases, the fastest-growing Ebola outbreak on record.
- **United States** — The Trump administration proposes new tariffs on its 14 largest trading partners.
- **South Korea** — The Bank of Korea raises its key rate to 3.25%, the third rise since July.
- **Bangkok** — An explosion at the Bangchak oil refinery injures at least 9 people and halts the plant.

All facts are taken from wire reports of the day (Reuters, Associated
Press, NPR, Bank of Korea). Nothing is invented.

## Run

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This writes `entry.png` (1024×1024, under 1 MiB) into `out/`.
