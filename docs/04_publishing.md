# Data jobs and publishing

The site is static. The live feed is read by the visitor's browser; everything else comes from JSON files made by scheduled jobs.

| File in `public/data/` | Made from | Refresh |
|---|---|---|
| `archive.json` | live feed snapshots, with gaps filled from hourly files | every 30 min |
| `reservoirs.json` | EAR and ENA by region, reservoir list | daily |
| `exchanges.json` | national and international hourly files, 7 days | daily |
| `cmo.json` | CMO, 30 days | daily |
| `curtailment.json` | wind and solar groups, daily by region and reason | daily |
| `pld.json` | CCEE, by hand (`npm run fetch:pld`) | when run |
| `status.json` | for each dataset: last data time, last try, result, readings dropped | every run |

Rules for the jobs:
- Validate, write to a temporary file, then replace. If a source fails, keep the previous file and record the failure in `status.json`. One failing source must not stop the others.
- Daily run at 15:20 UTC, since ONS files were seen being rewritten between 13:35 and 15:10 UTC.
- Stream the large CSV files, or read the Parquet versions. Do not load 58 MB into memory as text.
- `archive.json` holds 7 days at 30-minute steps and marks each row `live` or `hourly`. Start each run from the version already published on the site, not from Git, so that the repository does not grow with every run.

**GitHub Actions and GitHub Pages** are the default: free for a public repository, and no server to look after. Scheduled runs can start late and stop after 60 days without repository activity, so the page must work with an old archive: it reads the live feed itself and shows the gap. Make the base path configurable, so that a custom domain or another host works without code changes.

ONS may refuse GitHub's servers, as CCEE reportedly does. Test it in the first workflow run. If it does, tell the owner. The alternative is to run the same scripts on a schedule on a computer or home server of theirs and push the result.

Do not create the repository, enable Pages or buy a domain without being asked.
