# Notes for the next version

Asked for by the owner on 30 Dec 2026. Nothing here is built yet. Sources marked "to check" have not been opened: before use, confirm that they exist as described, what their licence allows and how old they are.

## 1. Resource map

**Wish:** a map of the natural resource, with a filter for solar, wind, hydro and others if available.

Confirmed by the owner: the natural potential, as a project developer would check it, not what is built (the plants tab already filters that). For both sites, Atlas SIN and Netzatlas, where data exist. Order: solar and wind first; hydro and perhaps biomass later, because they are harder.

- For developers: click a place to read its value, with the lines and substations nearby.

- One resource at a time as a shaded map with its own scale and unit (solar kWh/m² a year, wind speed in m/s at a stated height). Never one shared colour scale for unlike quantities.
- Useful extra: the plants of the same type on top, so that one sees where the resource is used and where it is not.
- Solar, to check: Global Solar Atlas; the Brazilian solar atlas by INPE.
- Wind, to check: Global Wind Atlas; the Brazilian wind atlas by CEPEL.
- Hydro has no continuous surface. Options: potential by river basin (Eletrobras SIPOT and EPE, to check), or the inflow by basin from ONS, which is a flow of the day and not a potential. The label must say which.
- Others, to check: biomass (EPE). Leave a resource out when no source with a clear licence is found, and say so.
- These are long-term averages: show the period they cover, not a "last updated" date.
- Weight: grids are heavy. Reduce them in a job to a small picture or coarse cells per resource, fetched only when chosen.

## 2. Reservoirs one by one

For both sites if data exist. In Switzerland only levels by region are open today.

**Wish:** today the level is shown by region. Let the visitor choose a single reservoir from the list the site already has.

- Now: `reservoirs.json` has 34 main reservoirs (1,000 MW-months or more) with the latest useful volume only. History is kept for regions only.
- Needed: daily history for each, from files the job already reads: `ear_reservatorio_di` (stored energy) and `dados_hidrologicos_di` (useful volume, level, flows). The names match in both.
- View: a row in the list, or a dam on the map, opens the reservoir: level now, this year against earlier years, basin, region, inflow and outflow. The address keeps the choice, as for plants. A way back to the region.
- Useful volume (%) and stored energy (%) are different quantities. Choose one for the chart and name it.
- Keep each reservoir in a file of its own, or all in one file fetched on demand: 34 series of six years do not belong in the first download.
- Impossible readings and gaps: apply `src/data/limits.ts`, leave a gap, never fill it.
- Run-of-river plants hold almost no storage: keep them out of this view, or say so.
- Smaller reservoirs, below 1,000 MW-months, could be found by search.
