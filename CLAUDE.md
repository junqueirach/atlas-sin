# Brazil grid atlas

Public, static, trilingual website showing Brazil's interconnected power system (SIN). Audience: energy professionals and investors, plus curious people. Product: `docs/01_product.md`. Data: `docs/02_data_sources.md`.

## Rules that must hold

- **Never invent a number.** Missing data shows as "no data", with the reason. Sample data never appears in a production build.
- **Every figure carries its source and its time.** Data arrives at different speeds (minutes, days, months), so each panel shows its own reference time.
- **Do not blend unlike data in silence.** Live and hourly ONS data classify solar and thermal differently. PLD (price) and CMO (marginal cost) are different quantities.
- **No bypassing.** If a source blocks access, report it. No browser impersonation, proxies or scraping round a refusal.
- **All visible text comes from `src/i18n/*.json`.** A key missing in one language fails the build. Portuguese is the reference.
- **Site name and URL live in one config file.** The name is "Atlas SIN". Do not use "StromAtlas".
- **Reference projects on GitHub have no licence file.** Use them to learn facts about the data, never copy their code.
- No analytics, cookies, external fonts or external scripts. No secrets: every source is public.

## Stack

Vite, TypeScript (strict), Svelte 5, `d3-geo` for the projection, plain CSS with custom properties. Map in SVG, with a canvas layer for moving particles. Vitest for data logic, Playwright for one smoke test per language. Data jobs are Node scripts, so there is one language in the repository. Change this only with a reason, written in `docs/05_development.md`. The README has an English and a Portuguese version (`README.pt-BR.md`): change both.

## Conventions

- Internal units: MW for power, MWh for energy. Format only at display.
- Internal region ids: `N`, `NE`, `SE`, `S`. `SE` means Southeast/Centre-West.
- Store times as ISO 8601 with `-03:00`. ONS bulk files have no offset: they are Brasília time. Display in `America/Sao_Paulo`, labelled, whatever the visitor's own time zone.
- Trim every string from ONS CSV files: ids come padded (`"N  "`).
- Internal flow sign: positive means from the first region named to the second.
- Code and comments in English.
- The version is in `package.json` only, and the About page shows it. For a release: `npm run data`, `npm run seed`, `npm run card`, `npm version` and an entry in `CHANGELOG.md`.

## Definition of done for any change

Type check, unit tests and build pass, and the page has been looked at in a browser at 1440 px and 390 px in the affected languages.
