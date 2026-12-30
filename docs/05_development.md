# Development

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

## Technical choices

- Vite, TypeScript, Svelte 5, `d3-geo`. Map and charts are SVG; only the moving chevrons are on a canvas.
- The page and the jobs share `src/data`, so a figure is parsed and checked by the same code in both. Node runs the TypeScript scripts directly.
- The jobs read the Parquet files (`hyparquet`), 5 to 10 times smaller than the CSV.
- Impossible readings are discarded, never repaired. All limits are in `src/data/limits.ts`; the evidence is in `02_data_sources.md`.
- Main reservoirs are those with a maximum of 1,000 MW-months or more, from the bulk files, not from the live list.
- A service worker keeps the last page and data for when there is no network.
- Font: Source Sans 3 (SIL Open Font Licence), served by the site.

### Plants, ranges and downloads

- **Plants tab**: a sixth tab with its own file (22 KB compressed), fetched only when opened. Lines fall in five classes told apart by thickness and pattern, not colour, each with its own switch (`src/lib/voltages.ts`): 230, 345 and 440, 500 and 525, 765 kV, and direct current. The first two are off at first, to keep the map readable. ONS and EPE list nothing below 230 kV (EPE: one line of 132 kV).
- **Lines left out**: a line is not drawn when its ends are further apart than 1.5 times its length plus 25 km (150 km when the length is missing). The page shows the count.
- **Types of plant** (`src/lib/types.ts`): five colours stay and the fuels share the thermal one; nine colours at this size could not be told apart. **Substations** come in a file of their own (52 KB compressed), fetched when the layer is switched on. **Blackouts** (`outages.json`, 43 KB) hold events of 100 MW or more; smaller ones count in the totals by year.
- **Zoom** is written for this map (about 40 lines) instead of adding `d3-zoom`. At full view one finger scrolls the page; once zoomed in it moves the map.
- **Usual range**: hourly figures are averages, a live reading is a moment. The range for a live reading is taken between the two nearest hours, so that nothing jumps when the hour turns.
- **Downloads** are made in the browser, with no library.

### Start, install and share

- **The start files** run one Node script, `scripts/start.mjs`, for all systems. It serves the build, not the development server: lighter, and it never holds sample data.
- **Installable**: the build writes one app manifest per language, named from `src/site.config.ts`.
- **Finished months of curtailment** are kept in `scripts/seed` (55 KB, from the ONS files), so that a first start reads three months instead of five years: 30 MB instead of 260.
- **Finished month**: a month counts as closed only when its last half-hour is in the ONS files, which arrive about two days late. The month before is shown until then. Checked with real data for 1 to 5 January 2026.
- **Shared links** show a card with no live figure, because the networks keep a copy for weeks. The picture needs `SITE_URL`, which the GitHub workflow sets.
- **The version** is in `package.json` only; the About page shows it.
