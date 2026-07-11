# Singapore Travel Time Map

**[traveltime.venugopal.net](https://traveltime.venugopal.net/)** — see how far
you can get in Singapore by public transport and walking, from any starting
point, within a chosen amount of time.

Pick where you stay, drag the time slider, and the reachable area draws itself
on the map. Add more starting points to find where two people can meet. Toggle
the heatmap to see travel times to the whole island at once. Every view is a
shareable URL — no account, no install.

## How it works

Travel times are **precomputed, not calculated on demand**: an offline pipeline
routes door-to-door journeys (transit + walking, weekday morning) from every
~100 m cell of Singapore to every other, packs each origin's results into a
tiny binary file, and publishes them as static objects. The web app is a static
site that fetches one ~30 KB file per starting point and re-thresholds it in
memory — which is why dragging the slider is instant and there is no backend
at all.

The transit schedules come from our own GTFS feed, built from LTA and operator
primary data and maintained as its own open project:
[Vorld/singapore-gtfs](https://github.com/Vorld/singapore-gtfs) (all sources,
methods, assumptions, and validation gates are documented there).

- **Product requirements:** [PRD.md](PRD.md)
- **Technical design:** [IMPLEMENTATION.md](IMPLEMENTATION.md)

## Repository layout

- `web/` — the app (Vite + React + TypeScript, MapLibre + OneMap tiles), deployed to Vercel
- `pipeline/` — offline travel-time precomputation (Python + r5py), runs locally, uploads to Cloudflare R2
- `scripts/` — shared dev tooling

## Development

One-time setup after cloning:

```sh
git config core.hooksPath .githooks   # enforce conventional commits locally
```

Web app:

```sh
cd web
npm install
npm run dev     # local dev server
npm run lint
npm run test    # vitest unit tests (lib/)
npm run build
```

The app reads its dataset from `VITE_DATA_BASE_URL` (unset → `/data`, i.e.
files in `web/public/data/`). For local dev, generate a coarse dataset and copy
it in:

```sh
(cd pipeline && uv run python run.py --cell-size 500)   # ~20 min, all land origins
mkdir -p web/public/data && cp -r pipeline/output/* web/public/data/
```

Production (Vercel) sets `VITE_DATA_BASE_URL` to the R2 public URL.

Pipeline — requires [uv](https://docs.astral.sh/uv/) and Java 21; inputs
(gitignored) go in `pipeline/input/`:

- `singapore.osm.pbf` — [BBBike Singapore extract](https://download.bbbike.org/osm/bbbike/Singapore/)
- `singapore-gtfs.zip` — the pinned [singapore-gtfs release](https://github.com/Vorld/singapore-gtfs/releases):
  `gh release download v2026-07-06 -R Vorld/singapore-gtfs -p singapore-gtfs.zip -O pipeline/input/singapore-gtfs.zip`

```sh
cd pipeline
uv sync
uv run ruff check .
uv run pytest
```

Full-run and R2-publishing runbooks live in
[IMPLEMENTATION.md §4](IMPLEMENTATION.md).

## Data & attribution

- Map tiles and geocoding: [OneMap](https://www.onemap.gov.sg) © Singapore Land
  Authority — Singapore Open Data Licence
- Transit data: built from [LTA DataMall](https://datamall.lta.gov.sg) and
  operator sources via
  [Vorld/singapore-gtfs](https://github.com/Vorld/singapore-gtfs) — Singapore
  Open Data Licence attribution applies (full attributions in that repo's
  NOTICE)
- Walking network: © [OpenStreetMap](https://www.openstreetmap.org/copyright)
  contributors

Travel times are modeled estimates for a typical weekday; this is an unofficial
project, not endorsed by LTA or any transport operator.
