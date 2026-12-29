# Start here

1. Open a terminal in this folder and start Claude Code: `claude`
2. Paste the whole of `docs/notes/PROMPT.md` as your first message.
3. It first checks the data sources from your computer, then builds in five steps. It pauses once, after step 2, so you can look at the map.

You need Node.js 22.18 or newer (`node -v`) and Git. A GitHub account is only needed when you publish.

| File | What it is |
|---|---|
| `docs/notes/PROMPT.md` | The message to paste |
| `CLAUDE.md` | Standing rules, which Claude Code reads by itself in every session |
| `docs/01_product.md` | What the site shows, tab by tab |
| `docs/02_data_sources.md` | Data addresses, columns and known traps |
| `docs/03_design.md` | Look and behaviour |
| `docs/04_publishing.md` | Hosting and scheduled updates |
| `src/i18n/*.json` | Portuguese, English and Spanish texts |
| `tests/support/geo/` | Map outlines: states, four ONS regions, neighbours |
| `tests/support/sample/` | A real week of ONS readings, to build and test offline |
| `scripts/probe_sources.mjs` | Checks every data source from your computer |

Decisions left to you, none of which block the build:
- **Name.** "Atlas SIN", chosen by the owner. It sits in one config file.
- **Domain.** The first version can go live on a free address.
- **Price data.** See "CCEE" in `docs/02_data_sources.md`: it may need a refresh from your own computer.
