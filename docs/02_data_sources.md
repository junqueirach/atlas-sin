# Data sources

Status words used here:
- **Checked** — called on 28 Dec 2026, and the address, columns and values were seen.
- **Reported** — taken from other public projects, not checked. Verify before relying on it.

Always send attribution: "Dados: ONS (CC BY 4.0)" and so on.

## 1. ONS live feed — checked

`https://tr.ons.org.br/Content/GetBalancoEnergetico/null` — JSON, a reading every minute or so. Browser calls from another site worked, so the page can call it directly. Poll every 60 s, only while the tab is visible.

It feeds ONS's own public page but has no published documentation or stated licence, so it may change without notice. Validate the shape, and degrade gracefully.

```
Data                       "2026-12-28T11:46:00-03:00"
sudesteECentroOeste | sul | nordeste | norte
  geracao: total hidraulica termica eolica nuclear solar mmgd
           (SE only) itaipu50HzBrasil itaipu60Hz
  cargaVerificada  importacao  exportacao
internacional: argentina paraguai uruguai
intercambio:   internacional_sul sul_sudeste sudeste_nordeste
               sudeste_norteFic norte_norteFic norteFic_nordeste
```

**Meaning, checked on 330 readings**
- `total` is the sum of all its parts. It includes `mmgd` and both Itaipu fields, and hydro excludes Itaipu: add them.
- `cargaVerificada` includes demand met by `mmgd`.
- `total + importacao - exportacao = cargaVerificada` normally holds. In the Northeast it can be out by about 1 GW for hours on some days. The live value is still usable: do not reject for that alone.
- `solar` can be slightly negative at night (plant own use). Show 0, keep the raw value.

**Signs**
- `a_b` positive means a sends to b. `sul_sudeste: -4654` is Southeast to South.
- `internacional.*` positive is export from Brazil. `internacional_sul` has the opposite sign: positive is import into the South.
- `norteFic` is a fictitious node where three corridors meet: `sudeste_norteFic + norte_norteFic = norteFic_nordeste`. Draw it as a junction, near Colinas do Tocantins (about -48.5, -8.1). Do not call it a place. `norte_norteFic` is the North's net export.

**Glitches are real.** On 21 Dec 2026 at 14:30 the Northeast "exported" 113.9 GW (true value about 9). The same reading had false values above 100 GW in four of the six exchange fields, and in the South and Southeast totals, where they cancelled out and the balance still looked right. Generation and load were plausible. So check exchanges as one block:
- If any corridor exceeds 15 GW, any country 5 GW, or any region's balance is out by more than 3 GW, discard **all** exchange values of that reading and keep generation and load.
- If a region's generation or load exceeds SE 90, NE 50, S 45 or N 35 GW, or is negative, discard the whole reading.
- If one source in one region exceeds its own limit (table in `src/data/limits.ts`, at least 1.5 times the highest hour of 2026), discard the whole reading.
- Discard a reading older than the previous one.

**A second glitch, found while building.** On 24 Dec 2026 at 12:31 the feed gave the Southeast 8,836 MW of wind (about 45 in the readings before and after; highest hour of 2026: 262). It raised national generation by 8.8 GW and distorted the exchanges, with the Northeast balance out by 8.8 GW. The first version of these rules, with a 10 GW balance limit, let it through. So two readings among 330 are false, not one.

Highest good values that week: corridors 8.6 GW, SE generation 58 GW (the 62 noted earlier was the false reading above), NE 31, S 22, N 17. The limits leave ample room, and live in one place in the code.

Record drops in the console and in the update report. Never interpolate silently.

Other addresses on the same host:
- `Get/SituacaoDosReservatorios` — checked. 41 rows, daily value. `Subsistema`, `Bacia`, `Reservatorio`, `ReservatorioValorUtil` (%), `SubsistemaValorUtil` (%), `SubsistemaMax` (MWmês), `SINEARPorcentagem` (**a fraction**, 0.614). Serra da Mesa and Três Marias appear twice.
- `Get/Geracao_{SIN|Norte|Nordeste|SudesteECentroOeste|Sul}_{Eolica|Hidraulica|Solar|Termica|Mmgd|Nuclear}` — today's curve. Only `SIN_Eolica` was checked. Returns `{cols, rows:[{c:[{v:minute or index},{v:MW}]}]}`. Confirm what the first value means before using it.

## 2. ONS bulk files — checked

Base: `https://ons-aws-prod-opendata.s3.amazonaws.com/dataset/`

**Browsers cannot read these from another site** (the calls failed from a test page), so they must be processed by the data jobs into small JSON files. CSV: `;` separator, `.` decimal, UTF-8. Parquet versions sit beside them and are far smaller. Folder names do not match the names on the ONS portal.

| Path under base | Content | Last data seen on 28 Dec 2026 |
|---|---|---|
| `balanco_energia_subsistema_ho/BALANCO_ENERGIA_SUBSISTEMA_{Y}` | Hourly generation, load, net exchange | 26 Dec 23:00 |
| `intercambio_nacional_ho/INTERCAMBIO_NACIONAL_{Y}` | Hourly corridor flow, actual and scheduled | 27 Dec 23:00 |
| `intercambio_internacional_ho/INTERCAMBIO_INTERNACIONAL_{Y}` | Hourly by country | 27 Dec 23:00 |
| `ear_subsistema_di/EAR_DIARIO_SUBSISTEMA_{Y}` | Stored energy, daily | 27 Dec |
| `ear_reservatorio_di/EAR_DIARIO_RESERVATORIOS_{Y}` | Stored energy by reservoir, each once, with its maximum. Names match `dados_hidrologicos_di` | 26 Dec |
| `ena_subsistema_di/ENA_DIARIO_SUBSISTEMA_{Y}` | Inflow energy, daily | 27 Dec |
| `ear_ree_di/EAR_DIARIO_REE_{Y}` | Stored energy by equivalent reservoir | 26 Dec |
| `dados_hidrologicos_di/DADOS_HIDROLOGICOS_RES_{Y}` | Each reservoir: level, volume, flows | 27 Dec |
| `cmo_tm/CMO_SEMIHORARIO_{Y}` | Marginal cost, half-hourly | 25 Dec 23:30 |
| `restricao_coff_eolica_tm/RESTRICAO_COFF_EOLICA_{Y}_{MM}` | Wind curtailment, half-hourly by plant group | 27 Dec 23:30 |
| `restricao_coff_fotovoltaica_tm/RESTRICAO_COFF_FOTOVOLTAICA_{Y}_{MM}` | Solar curtailment | 27 Dec 23:30 |
| `fator_capacidade_2_di/FATOR_CAPACIDADE-2_{Y}_{MM}` | Wind and solar groups with coordinates and capacity | December file present |
| `geracao_usina_2_ho/GERACAO_USINA-2_{Y}_{MM}` | Hourly generation by plant (58 MB a month as CSV) | 27 Dec 23:00 |
| `capacidade-geracao/CAPACIDADE_GERACAO` | Installed units (one file, no year) | 28 Dec |

On that day the files were rewritten around 13:35 UTC. ONS revises past data, so reload the whole current file each run, plus last month's for monthly files. In the first days of a year or month the new file may not exist: fall back to the previous one and join them.

**Columns**
- Balance: `id_subsistema` (`N`, `NE`, `SE`, `S`, and **`SIN`, the national total: do not add it to the others**), `din_instante`, `val_gerhidraulica`, `val_gertermica`, `val_gereolica`, `val_gersolar`, `val_carga`, `val_intercambio` (**positive is export**).
- Exchange: `din_instante`, `id_subsistema_origem`, `id_subsistema_destino`, `val_intercambiomwmed`, `val_intercambioprogmwmed`. Values in the sample were never negative: direction is given by which region is the origin, so the pair flips between hours.
- International: `nom_paisdestino`, `val_intercambiomwmed` (signed). Positive is export from Brazil, as in the live feed (Argentina, 162 hours, correlation 0.99). Uruguay was near zero, and Paraguay is not in the file for that week, so their sign is assumed to be the same.
- EAR: `ear_data`, `ear_max_subsistema`, `ear_verif_subsistema_mwmes`, `ear_verif_subsistema_percentual`. National % = sum of stored / sum of maximum.
- ENA: `ena_data`, `ena_bruta_regiao_mwmed`, `ena_bruta_regiao_percentualmlt`, and the same for `armazenavel`.
- CMO: `din_instante`, `val_cmo` (R$/MWh).
- Capacity factor: `nom_usina_conjunto`, `id_ons`, `nom_tipousina`, `val_latitudesecoletora`, `val_longitudesecoletora`, `val_capacidadeinstalada`.

### Trap: hourly and live files classify sources differently

Same hour, 23 Dec 2026 12:00, Southeast/Centre-West, MW:

| | Live | Hourly file |
|---|---|---|
| Solar | 8,948, plus 21,784 distributed | 30,510 |
| Thermal | 3,674, plus 1,993 nuclear | 5,551 |
| Hydro | 14,998, plus 5,394 Itaipu | 20,765 |

So in the hourly file **solar includes distributed generation, and thermal includes nuclear**. When the replay uses hourly data, merge the live categories the same way ("solar, incl. distributed", "thermal, incl. nuclear") so that nothing appears to jump. Never fill the split by assumption.

Hourly against live load, 329 half-hours of 20-26 Dec 2026: the averages agree within 0.2 GW in N, NE and SE, with two exceptions.
- **25 Dec**: the hourly file **leaves out distributed generation for the whole day**, from solar and from load alike. At noon it had 3.2 GW of solar and 36 GW of load, where the live feed had 46 (42 of it distributed) and 85. No other day of 2026 looks like it: its solar was 17% of the median of the days around it, and the next lowest day had 53%. The jobs withhold any day below 35% (`daysWithoutDistributed` in `src/data/bulk.ts`) and the page says why.
- **South, while exporting to Argentina**: hourly load is higher and hourly net export lower, by about 0.8 GW on average for an export of 1.5 GW. So hourly load takes in part of the international exchange, not all of it. No correction is applied.

Prefer the live series for demand.

### Trap: curtailment

- `val_geracaonaorealizadaapurada` (energy not generated) is filled only in half-hours that have a reason code, and is blank otherwise. In the samples read (10 or 11 plant groups each, wind November and December, solar December) the two matched exactly, up to 27 Dec. So **blank with no reason means no curtailment, blank with a reason means missing**: count the second case and show it.
- Checked on all plant groups, November and December 2026 (650,000 rows): no reason without a value, no value without a reason, no duplicates.
- `val_geracaolimitada` is the limit ONS imposed, not the energy lost.
- Unit: average MW over half an hour. Energy in MWh = value × 0.5.
- The field is **also filled for earlier years** (checked: wind January 2023, December 2024, January, June and December 2025; solar December 2024 and January 2025). An earlier version of this document said it began in January 2026. ONS publishes monthly files from October 2021 for wind and April 2024 for solar (none before: HTTP 404), and the site shows them all. Totals before April 2024 are wind only and marked as such.
- **Two official figures.** By the ONS data dictionary, `val_geracaonaorealizadaapurada` (GNRa) is the estimate of energy not generated: reference generation less actual. `val_geracaonaorealizadaapuradafinal` (GNRaf) caps the reference at the plant's availability, applies a tolerance, and goes to CCEE for compensation. GNRaf is lower: November 2026, 2.81 TWh against 3.15. The site uses GNRa and says so. Never mix them.
- `cod_razaorestricao`: `REL` external electrical unavailability, `CNF` reliability, `ENE` energy reasons (more supply than demand can take), `PAR` limit in the plant's access terms.
- Use the group files listed above. The `_detail_` files hold the same energy by plant: adding both would double it.
- State is the plant's location, region is the electrical one, and they can differ: a hydro plant in Tocantins is listed under `SE`.

## 3. CCEE spot price (PLD) — checked 28 Dec 2026

Dataset `pld_horario` at `https://dadosabertos.ccee.org.br`, a CKAN portal: `/api/3/action/package_show?id=pld_horario` lists one resource a year, `/api/3/action/datastore_search?resource_id=…` reads it. Columns reported: `MES_REFERENCIA` (YYYYMM), `SUBMERCADO`, `DIA`, `HORA` (0–23), `PLD_HORA` (R$/MWh). Licence reported as CC BY 4.0.

- The portal is reported to refuse cloud servers, GitHub Actions included, with error 403. Do not disguise the client. Fetch with `npm run fetch:pld` from the owner's computer and commit the small result. If that is refused too, use the normal download on the dataset page.
- Timing, checked: `pld_horario` for 2026 held every hour up to 28 Dec, the day of the check. `pld_horario_submercado` stopped at 31 Oct. Use `pld_horario`. `DIA` is text without padding, and rows run from newest to oldest.
- From the owner's computer the portal answered a Node script that names itself, and refused plain `curl` with a block page. The page comes as HTML: treat any answer that is not JSON as a refusal, and report it.
- Submarket names vary (`SUDESTE`, `SUDESTE/CENTRO-OESTE`). Normalise.
- `tests/support/sample/pld_hourly_2026-07.csv` has July 2026 (`hora,N,NE,S,SE`) for building the chart. It does not match the December sample week: never plot them together.

## 4. Maps

- `tests/support/geo/` — ready to use, from Natural Earth (public domain), simplified. `states.geojson` (`uf`, `name`, `subsystem`), `subsystems.geojson` (`id`, `label_lon_lat`), `neighbours.geojson` (names in three languages, clipped at 40° S: keep the frame north of that). The original lacked French Guiana, which showed as sea: added in `src/geo/neighbours.json` from Natural Earth 1:50m map units. Regions are drawn by state. The electrical boundary does not follow state borders everywhere, which belongs in the About text.
- Transmission lines and plants (done since, see EPE below): EPE WebMap (`https://gisepeprd2.epe.gov.br/WebMapEPE/`) and ANEEL SIGA (resource `2f65a1b0-19b8-4360-8238-b34ab4693d55` on `dadosabertos.aneel.gov.br`). Reported: check republication terms and geometry first.

## 5. Sample data

`tests/support/sample/week_2026-12-20_26.json`: 330 real readings, about every 30 minutes, with 6 slots missing and the glitch left in. In MW, already reduced to our region ids; here `hydro` includes Itaipu and `dg` is distributed generation. In `flow`, `Nfic` is the fictitious node. `live_*_raw.json` are untouched originals.

## Where the facts came from

ONS files and feed read directly. Public projects read for context: `intermittentnrg/intermittent-ons-sns-sqs` (archive of the live feed), `cylindratis/luz`, `pcwaguilera/curtailment-ons`, `caissonpoint/ons-dashboard`, `Gusb1904/MVP2---Engenharia-de-Dados`, and `electricitymaps/electricitymaps-contrib` (issues 8667 and 9045, parser `ONS.py`).

## Checked for the second version (29 Dec 2026)

- **Live against hourly, 139 hours of 20 to 26 Dec** (25th left out): means agree within 1% for load, hydro, wind and solar, and 3% for thermal, once nuclear and distributed generation are merged as in the hourly file. So a live value can be placed in the past year's range.
- **Plan (`balanco_dessem_geral/BALANCO_DESSEM_GERAL_YYYY_MM_DD`)**: 192 rows, 48 half-hours by 4 regions, one file a day. Its demand includes distributed generation, like the live load. Its "renewable" is about 5 to 7 GW above wind plus solar: it also holds biomass and small hydro. Do not compare it with wind plus solar.
- `INTERCAMBIO_NACIONAL_2025` has no `val_intercambioprogmwmed` column; the 2026 file does.
- For the plant map: `subestacao` (1,685 rows with latitude and longitude), `linha-transmissao` (2,353 lines, end substations by name), `fator-capacidade-2` (coordinates of wind and solar groups), `energia-vertida-turbinavel` (hourly spill by hydro plant, files from 2015).
- **Plant map, as checked**: all wind and solar groups in the curtailment files have coordinates (5 of 239 only for the grid connection, not the collector), and their capacity agrees with `capacidade-geracao` (solar 22.55 GW in both; wind 34.93 against 34.72). Dams join to capacity by the six-digit number inside the CEG code: 107.9 of 109.7 GW. `RESERVATORIOS` repeats Itaipu and Paulo Afonso, one row for each code: take each name once. "P. AFONSO 1,2,3" carries the code of the first plant alone.
- **Turbinable spill** is the smaller of the water spilled and the spare turbine capacity, in average MW for the hour. At Itaipu it equalled the spare capacity in 99% of hours with spill in November 2026. Itaipu is the whole plant, both halves.
- **Lines**: of 1,878 circuits in service, 31 are not drawn: an end without a place (Paraguayan side of Itaipu, among others), or ends far further apart than the line is long (one of 90 m would run 2,435 km).

## Substations, fuels and interruptions (checked 30 Dec 2026)

- **No operating data per substation.** The catalogue (93 datasets) has none: no load, voltage or on/off status, live or later.
- `subestacao`: 1,685 rows are the voltage levels of 911 substations, each with one place and one owner. Lines, transformers and reactive equipment join by state and name; only 19 line ends do not.
- `capacidade-transformacao`: nominal MVA. 252 of 2,086 rows are no longer in service. It covers part of the substations: no row means "not in the list".
- `equipamento-controle-reativo` (path `equipamento_controle_reativo/EQP_CONTROLE_REATIVO`): synchronous and static compensators have no nominal value, but a lower and an upper limit.
- `linha-transmissao`: the limits (`val_capacoper…`) are in amperes, by the data dictionary. The page shows the long-term one with its limiting factor. 230 lines have none.
- **Fuels** (`nom_combustivel`): "RESÍDUO CICLO COMBINADO" is the steam side of a combined cycle, not waste, so the plant's other units decide. "RESÍDUOS INDUSTRIAIS" is mostly pulp mills and steelworks. Ten solar plants carry "EÓLICA" as fuel: go by the plant type.
- `interrupcao_carga`: 8,426 rows, 6,925 events since 2007, one row per company and state, sometimes two. State and company only, never the equipment. It covers forced outages in the grid ONS operates and, when distribution alone failed, by the notes those above 100 MW for 10 minutes or more. The file does not keep to that: 758 of its 975 distribution-only events are smaller. ONS may revise it.
- **Its times are the time on the clock, summer time included** (until 2019). The blackout of 10 November 2009 is 22:13 in the file: `-02:00`, not `-03:00`.
- Sums by event may differ from reports: 15 August 2023 adds up to 23.6 GW.

## EPE Webmap: location of thermal and nuclear plants (checked 29 Dec 2026)

- ONS files give no location for these plants. ANEEL's register would, but `dadosabertos.aneel.gov.br` and `sigel.aneel.gov.br` did not answer from this computer (connection timed out). Worth another try from elsewhere.
- Source used: `https://gisepeprd2.epe.gov.br/arcgis/rest/services/SMA/Webmap_EPE_Sistema_Eletrico_Existente/MapServer`, layers 5 (biomass), 6 (fossil) and 7 (nuclear), the ones EPE's public map draws. No key needed. The sister service `WFS_Webmap_EPE` returns no geometry.
- Join by the six-digit number inside the CEG code: 143 of 167 plants, 29.0 of 35.2 GW. Largest missing: GNA II, GNA I, Porto do Pecém I, Novo Tempo Barcarena. Capacity always comes from ONS, never from EPE, which differs for eight plants.
- Eight plants fall just outside their state's simplified outline: all on the coast or afloat.
- **Terms**: EPE says the data are for reference only and that accuracy should be confirmed with the operators; it invites sharing. The map states no licence; EPE confirmed the reuse to the owner in December 2026. The page credits EPE and repeats the caveat.
- When EPE does not answer, the job keeps the locations it already has.
