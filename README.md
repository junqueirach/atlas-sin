# Atlas SIN

**English** · [Português](README.pt-BR.md)

**Brazil's power system, live, on one map.** Generation, reservoirs, flows, prices, curtailment and past blackouts, from public data.

### [Open the site →](https://junqueirach.github.io/atlas-sin/en/)

Nothing to install, no account, no cookies, no trackers. In Portuguese, English and Spanish, on computer and phone. For Switzerland there is a sister site, [Netzatlas](https://github.com/junqueirach/netzatlas).

[![Update](https://github.com/junqueirach/atlas-sin/actions/workflows/update.yml/badge.svg)](https://github.com/junqueirach/atlas-sin/actions/workflows/update.yml)

[![Overview: generation by source and flows between regions](docs/images/overview-en.png)](https://junqueirach.github.io/atlas-sin/en/)

*Taken on 30 December 2026, while the ONS live feed was late: the page says so at the top.*

## What you can find out

| Tab | The question it answers |
|---|---|
| [Overview](https://junqueirach.github.io/atlas-sin/en/) | What is powering Brazil now, and where is it going? Is that unusual for this hour? |
| [Reservoirs](https://junqueirach.github.io/atlas-sin/en/?tab=reservoirs) | How much water is stored, by region and against past years? |
| [Exchanges](https://junqueirach.github.io/atlas-sin/en/?tab=exchanges) | How much power moves between regions, and to and from neighbouring countries? |
| [Market](https://junqueirach.github.io/atlas-sin/en/?tab=market) | What does energy cost (PLD and CMO), and what explains it? |
| [Curtailment](https://junqueirach.github.io/atlas-sin/en/?tab=curtailment) | How much wind and solar energy is not used, where, when and why? Since 2021 |
| [Plants and grid](https://junqueirach.github.io/atlas-sin/en/?tab=plants) | Where are the plants, substations and transmission lines, and which plants could have generated more? |
| [Blackouts](https://junqueirach.github.io/atlas-sin/en/?tab=outages) | Which states lost supply, how much and for how long? Since 2007 |

| Reservoirs | Curtailment |
|---|---|
| ![Reservoirs tab](docs/images/reservoirs-en.png) | ![Curtailment tab](docs/images/curtailment-en.png) |
| **Plants and grid** | **Blackouts** |
| ![Plants and grid tab](docs/images/plants-en.png) | ![Blackouts tab](docs/images/outages-en.png) |

## Tips

- **Click a region** on the map to see its own figures.
- **Switch layers** in Plants and grid: each voltage, each type of plant, and the substations.
- **Search by name** in Plants and grid finds any power plant or substation.
- **Press play** on the timeline (Overview and Exchanges) to watch the last seven days.
- **Copy link** shares the view: tab, region, time, and the layers or event chosen.
- **Download**, under most charts, saves the figures as a table (CSV) or the chart as an image.
- **The question marks** explain the terms: EAR, ENA, PLD, CMO.
- **Dark theme** and language are at the top right.

## How fresh are the figures?

| Data | Source | Usual delay |
|---|---|---|
| Live generation, demand and flows | ONS | minutes |
| Plan for the day | ONS | published the day before |
| Reservoirs, exchanges, curtailment | ONS | about two days |
| Marginal cost (CMO) | ONS | up to today |
| Substations, lines, plants in service | ONS | one day |
| Supply interruptions | ONS | one to a few days after the event |
| Spot price (PLD) | CCEE | updated by hand; the page says when it is old |
| Location of thermal and nuclear plants | EPE | changes rarely |

Every panel shows the time of its own data. When something is missing, the page says "no data" and why. It never fills the gap with a guess. ONS revises past figures, so they can change.

## Run it on your computer

Only needed if you want your own copy. Most people can just [open the site](https://junqueirach.github.io/atlas-sin/en/).

1. Install [Node.js](https://nodejs.org), version 22.18 or newer.
2. [Download the project](https://github.com/junqueirach/atlas-sin/archive/refs/heads/main.zip) and unpack it.
3. Start it:
   - **Windows:** double-click `start-site.bat`. If Windows warns about a downloaded file, choose "More info", then "Run anyway".
   - **Mac or Linux:** open a terminal in the folder and run `sh start-site.command`.
4. Press Enter when it offers to download the data (about 30 MB, a few minutes).

The site opens at http://localhost:5173. Keep the window open while you use it. In Chrome or Edge, the install button in the address bar gives it its own window and icon.

<details>
<summary>Something went wrong?</summary>

| You see | What to do |
|---|---|
| "Node.js was not found" | Install it from [nodejs.org](https://nodejs.org), then start again |
| "Another program is using port 5173" | Close that program, or an older window of this one |
| "Some data files are missing" | The connection dropped, or a new version needs more files. Press Enter to fetch only what is missing |
| "Data delayed" on the page | ONS's live feed is late. The page tries again by itself |

Still stuck? [Report the problem](https://github.com/junqueirach/atlas-sin/issues) with the text shown in the window.

</details>

## Questions, errors and ideas

[Open an issue](https://github.com/junqueirach/atlas-sin/issues), in English, Portuguese or Spanish. For a figure that looks wrong, include the link from "Copy link" and what you expected.

To work on the code, start with [Development](docs/05_development.md). The other documents cover the [product](docs/01_product.md), the [data sources and their traps](docs/02_data_sources.md), the [design](docs/03_design.md) and [publishing](docs/04_publishing.md). [What changed](CHANGELOG.md) lists each version. Ideas for the next one are in [these notes](docs/06_next_version.md).

## Licence and credits

Made by **Luiz Junqueira** · [LinkedIn](https://www.linkedin.com/in/luizjunqueira/) · junqueira.ch@gmail.com

The code is under the [MIT licence](LICENSE): use it, change it, keep the credit. **The licence does not cover the data**, which belong to their sources, including the files kept here (`public/data/pld.json`, `scripts/seed/`, `tests/support/`):

| Source | Terms |
|---|---|
| [ONS Dados Abertos](https://dados.ons.org.br/) | CC BY 4.0 |
| [ONS](https://www.ons.org.br/) live balance | no licence stated |
| [CCEE Dados Abertos](https://dadosabertos.ccee.org.br/dataset/pld_horario) | CC BY 4.0 |
| [EPE Webmap](https://gisepeprd2.epe.gov.br/WebMapEPE/) | for reference only; EPE confirmed the reuse to the author (December 2026) |
| [Natural Earth](https://www.naturalearthdata.com/) | public domain |

The font, Source Sans 3, is under the SIL Open Font License.

Independent project, not affiliated with ONS, CCEE, ANEEL or EPE.
