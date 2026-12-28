# Brazil grid atlas

A map of Brazil's interconnected power system in Portuguese, English and Spanish: live generation, reservoirs, flows, prices and curtailment. A static site with no server, cookies or trackers. Independent, not affiliated with ONS, CCEE, ANEEL or EPE.

"Atlas SIN" is a placeholder name. Name and address are set in `src/site.config.ts`.

## Run

Node.js 22.18 or newer.

```
npm install
npm run data        # builds public/data (first time: about 80 MB of downloads, several minutes)
npm run dev         # http://localhost:5173/pt/
```

If the live feed cannot be reached and there is no `public/data`, the development server shows a real sample week and says so. A build never contains it: `scripts/check_dist.mjs` fails if it does.

| Command | |
|---|---|
| `npm run probe` | checks every source from this computer |
| `npm run check`, `npm test` | types; data logic |
| `npm run build` | translation check, build, sample-data check |
| `npm run test:e2e` | browser tests on the build. First: `npx playwright install` |

## Update

- `npm run data` does everything; `node scripts/update.ts live` or `daily` does one part. Downloads are cached in `.cache/`. A failing source keeps its previous file and is recorded in `public/data/status.json`.
- **Spot price (PLD), by hand:** `npm run fetch:pld`, then commit `public/data/pld.json`. CCEE is reported to refuse cloud servers, so it is not part of the scheduled job. Without an update for two days, the page says so and leads with the marginal cost (CMO).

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
