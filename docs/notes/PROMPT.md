Build the first version of an interactive map of Brazil's electricity system, in Portuguese, English and Spanish. It is a new, standalone website.

The inspiration is https://hillol.de/stromatlas/ (Germany). Match its ambition: a full-screen map, live figures, a seven-day replay, and flows you can see moving. Do not copy its code, name, logo, layout details, texts or colours. Ours is about Brazil, so reservoirs take the central place that offshore wind has there.

Before writing code, read `CLAUDE.md`, everything in `docs/`, and look at `support/`. `docs/02_data_sources.md` matters most: it records traps in the data that produce wrong numbers without any error.

Then work through these steps. Commit after each one.

**1. Check the sources.** Run `node scripts/probe_sources.mjs`. Tell me in a few lines what works from this machine. A failing source does not stop the build: use `support/sample/` for it and show it as unavailable in the interface. Do not try to get around a block.

**2. Foundation and map.** Set up the project. Write the data layer (types, parsing, cleaning, tests) and run it against `support/sample/`. Then build the Overview tab: map with four regions, live generation mix, demand, flows between regions, and the replay timeline, in all three languages. Start the dev server, look at the page in a browser at desktop and phone width, fix what is wrong, then **stop and show me**.

**3. The other tabs.** Reservoirs, Exchanges, Market, Curtailment, as in `docs/01_product.md`.

**4. Data jobs.** Scripts that build the daily JSON files, and the scheduled GitHub Actions workflow, as in `docs/04_publishing.md`. Do not create a repository or publish anything until I say so.

**5. Finish.** Go through the acceptance list at the end of `docs/01_product.md` item by item and report the result of each, including any that fail. Write a short `README.md` covering how to run, update and publish.

Make ordinary technical choices yourself and note them in the README. Ask me only if a choice changes what visitors see or costs money. If a data source contradicts the documentation, trust the source, tell me, and correct the document.
