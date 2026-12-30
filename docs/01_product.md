# Product

One full-screen page with a map, seven tabs, a side panel and a timeline. The tab, region, time and language are held in the URL, so any view can be shared.

Languages: `/pt/`, `/en/`, `/es/`. The root redirects by browser language and falls back to Portuguese. Each page has its own title, description and `hreflang` links. Switching language keeps the current view.

## Overview (default)

The question it answers: *what is powering Brazil right now, and where is it going?*

- Map: four ONS regions, state borders fainter, neighbouring countries as context. Each region carries its generation and its balance (exporting or importing).
- Animated flows between regions. Width follows MW, direction follows the sign, and speed is constant so that it is not read as data.
- Panel: demand, total generation, renewable share, and generation by source with bars. Selecting a region filters the panel.
- Sources: hydro (Itaipu included), wind, solar plants, distributed generation, thermal, nuclear.
- Distributed generation (MMGD) is an ONS **estimate**, and is marked as such wherever it appears.
- Timeline: seven days with play, pause, step and "live". It redraws map and panel together.

- Plan for today (ONS, DESSEM) with the demand read so far. Only demand is compared: the plan's "renewable" also holds biomass and small hydro.
- Is this unusual? Each figure against the same hour of the day over the past year.
- Evening ramp: demand minus wind and solar for the last complete day, and its average rise by month. From the hourly file only.
- Every tab carries one "what changed" sentence. Both sides of a comparison come from the same source.

## Reservoirs (the signature view)

The question: *how much water is in the bank?*

- Each region fills like a tank to its stored energy (EAR, % of maximum). The national figure is shown large.
- **Weighting must be visible.** Southeast/Centre-West holds about 70% of national storage capacity, so tank area follows capacity, not land area.
- Inflow (ENA) as % of the long-term average (MLT), with 100% marked.
- Stored energy across the current year against the previous years available, one line per year.
- List of main reservoirs by basin with useful volume, sortable. Some reservoirs appear twice in the source, once per region they serve: show each once.

## Exchanges

- The four corridors with MW and direction now, and each corridor's seven-day line.
- Scheduled against actual exchange (hourly file).
- Trade with Argentina, Paraguay and Uruguay. Itaipu is Brazilian generation in this data, not an import: say so in a note.

## Market

- Hourly PLD (spot price) for the four submarkets, with the latest date available. In R$/MWh.
- Semi-hourly CMO (ONS marginal cost) as a separate series, never presented as the price.
- Price spread between submarkets, beside the corridor flow for the same hours.
- Price and its cause: solar output, energy not generated, PLD and CMO on the average day, over exactly the same hours.
- If PLD is stale, show the last date prominently and lead with CMO.

## Curtailment

The question: *how much wind and solar was available but not used, where and why?*

- Energy not generated, by day, for wind and solar, split by region and by reason (REL, CNF, ENE, PAR) in plain words.
- By month and by year from October 2021 (wind) and April 2024 (solar). Totals before solar begins are marked as wind only.
- Heat map of the hour of day against the month, in average power not generated.
- Curtailed share = energy not generated / (energy generated + energy not generated), over the same plants and periods.
- Ranking of plant groups for the last closed month.
- A note that these are volumes, not compensation owed.

## Plants and grid

A tab of its own, with zoom (wheel, pinch, buttons). Dams, wind and solar groups, thermal and nuclear plants, and lines of 230 kV and above. Circles show installed capacity, or the energy lost in the last closed month: turbinable spill for hydro, curtailment for wind and solar. The two are never added: ONS estimates them by different methods. Lines are straight between substations and say so. Each voltage and each type of plant has its own switch; thermal plants go by main fuel and share one colour. Thermal plants without a known location are counted on the page.

**Substations** are a layer of their own, off at first, for the voltages switched on. A click, or the search, opens one: voltages, transformers, voltage control, circuits with their limits, plants within 3 km. The card says that load, voltage and status have no data.

## Blackouts

The interruptions ONS records after the event, since 2007. The states affected turn red, more strongly the more load was lost; the map carries the date and the words "past event". Never paint a substation or line: ONS does not name them. The mean times until supply was back are per company; they are shown as a range, never averaged or animated. Totals are sums of the ONS records and are labelled so.

A live warning (a sudden drop in national load) was left for later: it needs testing on past data first.

## Downloads

Every chart can be saved as a table (CSV) or a picture (PNG), with source and period inside. In Portuguese and Spanish the table uses a semicolon and a decimal comma, as spreadsheets there expect.

## About (dialog)

Sources with links and licences, what each term means, known limits, last update of each dataset. State that the site is independent and not affiliated with ONS, CCEE, ANEEL or EPE.

## Out of scope for this version

Individual plant map, transmission line geometry, forecasts, user accounts, tariffs. Keep the data layer open to a plant layer, which comes next.

## Acceptance list

1. Overview shows a live ONS reading less than 15 minutes old, or clearly says it is delayed.
2. For the sample reading `tests/support/sample/live_midday_raw.json`: national demand 107.4 GW, generation 109.6 GW, distributed generation 42.2 GW.
3. The false 113.9 GW export in `live_glitch_raw.json` is never displayed. Its flows are a gap in the replay, while generation and demand stay.
4. In that midday reading, arrows run Northeast to Southeast, Northeast to North, North to Southeast, and Southeast to South; and Brazil exports to Argentina.
5. National storage is the capacity-weighted figure, not the mean of four percentages (27 Dec 2026: 61.4%, against a simple mean of 61.9%).
6. With the network off, the page shows its last data and a notice, not a blank screen.
7. No untranslated text in any language, and numbers follow the language's format.
8. Usable by keyboard. With "reduce motion" set, flows are static arrows.
9. Works at 390 px width without horizontal scrolling.
10. First load under 500 KB compressed, excluding the reservoir history.
11. Chrome, Firefox and Safari engines pass the smoke test.
