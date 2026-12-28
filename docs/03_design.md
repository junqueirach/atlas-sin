# Design

**Idea: a hydrological chart.** Brazil's system is run around water. The site should feel like a well-made river atlas that happens to be live: calm, precise, light by default. The German reference is a dark control room with green glow; ours should not be mistaken for it.

- **Light theme first**, dark theme offered. Soft paper-grey land on a pale blue-grey sea, ink text, thin borders.
- **Water blue is the lead colour**, kept for hydro and storage. It is not used for buttons or decoration.
- Source colours stay the same everywhere: hydro blue, wind teal, solar amber, distributed generation a lighter amber with a hatch (it is an estimate), thermal brick, nuclear violet. Adjust values until they pass a colour-blindness check and 3:1 contrast against both backgrounds. Import and export differ by arrow and word, not by colour alone.
- **Typography.** One self-hosted family with an open licence, good tabular figures and full Portuguese and Spanish accents. Figures use tabular numerals so that they do not wobble during replay. Body text 15–16 px, nothing below 12 px.
- **Layout, desktop.** Map fills the window. Panel on the left (about 340 px), timeline along the bottom, tabs on top. Region labels must never sit on a flow line. Centre the map in the space the panel leaves free.
- **Layout, phone.** Map on top, panel as a sheet below, tabs scroll sideways, timeline reduced to play, a slider and the time.
- **Motion.** Flows are the one moving element. Tanks fill once when the tab opens. Replay runs a day in about 10 seconds. Respect "reduce motion", and stop when the tab is hidden.
- **Words.** Short and plain. Each technical term (EAR, ENA, PLD, CMO, MLT) shows its full name on first use and an explanation on tap or focus.
- **States.** Design loading, delayed, partly missing and offline from the start. "Delayed" appears beside the figure concerned.

Avoid: glowing neon, glass panels, a row of identical cards, gradients without meaning, 3D, emoji.

## Languages and numbers

`src/i18n/` holds flat keys in `pt.json`, `en.json` and `es.json`. Placeholders look like `{time}`. Add keys in all three at once.

- Number locales: `pt-BR`, `en-GB`, `es-AR` (decimal comma, as in most of South America). Prices are always `R$`.
- Spanish is neutral Latin American. Portuguese is Brazilian.
- Write "MW médios" (pt), "average MW" (en) and "MW medios" (es) where ONS uses MWmed.
- Spanish and Portuguese run longer than English: test the layout with them.
