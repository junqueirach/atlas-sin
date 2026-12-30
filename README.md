# Atlas SIN

[Português](#português) · [Version and changes](CHANGELOG.md)

A map of Brazil's interconnected power system (SIN) in Portuguese, English and Spanish: live generation, reservoirs, flows, prices and curtailment. It runs in the browser, with no account, cookies or trackers. Independent, not affiliated with ONS, CCEE, ANEEL or EPE.

![Overview: generation by source and flows between regions](docs/images/overview.png)

| Tab | What it answers |
|---|---|
| Overview | What is powering Brazil now, and where is it going? Seven-day replay, plan for the day, comparison with the past year |
| Reservoirs | How much water is stored, by region and against past years |
| Exchanges | Flows between regions and with neighbouring countries |
| Market | Spot price (PLD) and marginal cost (CMO) |
| Curtailment | Wind and solar energy not generated, by region and reason, since 2021 |
| Plants and grid | Plants, transmission lines, and energy left unused |

| | |
|---|---|
| ![Reservoirs](docs/images/reservoirs.png) | ![Plants and grid](docs/images/plants.png) |

## Use it on your computer

1. Install [Node.js](https://nodejs.org), version 22.18 or newer.
2. Download this project (**Code**, **Download ZIP**) and unpack it.
3. Start it:
   - **Windows:** double-click `start-site.bat`. Windows may warn about a downloaded file: "More info", then "Run anyway".
   - **Mac or Linux:** open a terminal in the folder and run `sh start-site.command`.

The first start installs what is missing and offers to download the data: about 30 MB, a few minutes. Later starts take seconds, and offer an update when the data are more than 20 hours old. The site opens at http://localhost:5173 in the language of your browser. Keep the window open while you use it.

In Chrome or Edge, the install button in the address bar gives the site its own window and icon. The start file must still be running.

## Português

O Atlas SIN é um mapa do Sistema Interligado Nacional: geração ao vivo, reservatórios, intercâmbios, preços e cortes de geração. Projeto independente, sem vínculo com ONS, CCEE, ANEEL ou EPE.

1. Instale o [Node.js](https://nodejs.org), versão 22.18 ou mais nova.
2. Baixe este projeto (**Code**, **Download ZIP**) e descompacte.
3. No Windows, dê dois cliques em `start-site.bat`. No Mac ou Linux, abra um terminal na pasta e rode `sh start-site.command`.

Na primeira vez, o programa instala o que falta e oferece baixar os dados: cerca de 30 MB, alguns minutos. Tecle Enter para aceitar. O site abre no navegador, em http://localhost:5173. Deixe a janela aberta durante o uso.

## Work on the code

```
npm install
npm run data        # builds public/data
npm run dev         # http://localhost:5173/pt/, reloads as you edit
```

If the live feed cannot be reached and there is no `public/data`, the development server shows a real sample week and says so. A build never contains it: `scripts/check_dist.mjs` fails if it does.

| Command | |
|---|---|
| `npm start` | what the start files run |
| `npm run seed` | before a release: adds newly finished months to `scripts/seed` |
| `npm run card` | redraws the pictures shown when a link is shared (`public/card-*.png`) |
| `npm run publish:pld` | for the owner: fetches the spot price and sends it to GitHub |
| `npm run probe` | checks every source from this computer |
| `npm run check`, `npm test` | types; data logic |
| `npm run build` | translation check, build, sample-data check |
| `npm run test:e2e` | browser tests on the build. First: `npx playwright install` |

| Folder | |
|---|---|
| `src/` | the site: components, data logic, texts in three languages, map outlines |
| `pt/`, `en/`, `es/` | the entry page of each language |
| `scripts/` | start, data jobs, checks |
| `public/` | files served as they are; `public/data` is made by the jobs |
| `tests/` | unit and browser tests, with their sample data |
| `docs/` | product, data sources, design, publishing |

### Data jobs

- `npm run data` does everything; `node scripts/update.ts live` or `daily` does one part. Downloads are cached in `.cache/`. A failing source keeps its previous file and is recorded in `public/data/status.json`.
- **Spot price (PLD):** `npm run fetch:pld`. The start files run it with each update. CCEE is reported to refuse cloud servers, so it is not part of the scheduled job: for a published site, the owner runs `scripts/publish-price.bat` (see `docs/04_publishing.md`). Without an update for two days, the page says so and leads with the marginal cost (CMO).

## Publish (GitHub Pages)

1. Create a public repository and push. Commits carry your name and email, which become public.
2. Settings, Pages, Source: **GitHub Actions**.
3. Actions, "Update data and publish", **Run workflow**. Read the log of "Update data": it shows whether ONS answers GitHub's servers. If it refuses, run the same scripts on a computer of yours on a schedule and publish from there.

After that it runs every 30 minutes, with the daily files at 15:20 UTC. GitHub stops schedules after 60 days without activity in the repository. For another host or a domain of its own, set `BASE_PATH` and `SITE_URL` when building.

## Technical choices

- Vite, TypeScript, Svelte 5, `d3-geo`. Map and charts are SVG; only the moving chevrons are on a canvas.
- The page and the jobs share `src/data`, so a figure is parsed and checked by the same code in both. Node runs the TypeScript scripts directly.
- The jobs read the Parquet files (`hyparquet`), 5 to 10 times smaller than the CSV.
- Impossible readings are discarded, never repaired. All limits are in `src/data/limits.ts`; the evidence is in `docs/02_data_sources.md`.
- Main reservoirs are those with a maximum of 1,000 MW-months or more, from the bulk files, not from the live list.
- A service worker keeps the last page and data for when there is no network.
- Font: Source Sans 3 (SIL Open Font Licence), served by the site.

### Second version

- **Plants tab**: a sixth tab with its own file (22 KB compressed), fetched only when opened. Lines fall in three classes told apart by width and dash, not colour: 230 to 440 kV, 500 to 765 kV, direct current. The first class is hidden on phones until the map is zoomed in.
- **Lines left out**: a line is not drawn when its ends are further apart than 1.5 times its length plus 25 km (150 km when the length is missing). The page shows the count.
- **Zoom** is written for this map (about 40 lines) instead of adding `d3-zoom`. At full view one finger scrolls the page; once zoomed in it moves the map.
- **Usual range**: hourly figures are averages, a live reading is a moment. The range for a live reading is taken between the two nearest hours, so that nothing jumps when the hour turns.
- **Downloads** are made in the browser, with no library.

### Version 0.1.0

- **The start files** run one Node script, `scripts/start.mjs`, for all systems. It serves the build, not the development server: lighter, and it never holds sample data.
- **Installable**: the build writes one app manifest per language, named from `src/site.config.ts`.
- **Finished months of curtailment** are kept in `scripts/seed` (55 KB, from the ONS files), so that a first start reads three months instead of five years: 30 MB instead of 260.
- **Finished month**: a month counts as closed only when its last half-hour is in the ONS files, which arrive about two days late. The month before is shown until then. Checked with real data for 1 to 5 January 2026.
- **Shared links** show a card with no live figure, because the networks keep a copy for weeks. The picture needs `SITE_URL`, which the GitHub workflow sets.
- **The version** is in `package.json` only; the About page shows it.

## Licence

The code is under the [MIT licence](LICENSE), by Luiz Junqueira ([LinkedIn](https://www.linkedin.com/in/luizjunqueira/), junqueira.ch@gmail.com).

**The licence does not cover the data**, neither what the jobs download nor what is in this repository (`public/data/pld.json`, `scripts/seed/`, `tests/support/`). They belong to their sources:

| Source | Terms |
|---|---|
| ONS Dados Abertos | CC BY 4.0 |
| ONS live balance | no licence stated |
| CCEE Dados Abertos | CC BY 4.0 |
| EPE map | for reference; EPE confirmed the reuse to the author (December 2026) |
| Natural Earth | public domain |

The font, Source Sans 3, is under the SIL Open Font Licence.
