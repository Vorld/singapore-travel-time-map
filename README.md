# Singapore Travel Time Map

**[traveltime.venugopal.net](https://traveltime.venugopal.net/)**

See how far you can get in Singapore by public transport and walking, from any starting
point, within a chosen amount of time.

Pick where you stay, drag the time slider, and the reachable area draws itself
on the map. Add more starting points to find where two or more people can meet. Toggle
the heatmap to see travel times across the whole island at once. Every view is a
shareable URL.

## Why I made this

I cam across

## How it works

Travel times are **precomputed**, routing door-to-door journeys (transit + walking) from each pre-defined cell of Singapore to every other using a search algorithm known as ___. Each origin's results are packed into a tiny binary file, and published as static objects. The web app is a static
site that fetches this one ~30 KB file each time the user clicks a starting point. 

The transit schedules used for computing this information come from a [GTFS](https://gtfs.org/getting-started/what-is-gtfs/) feed I built from LTA and operator
primary data and is maintained as its own open project:
[Vorld/singapore-gtfs](https://github.com/Vorld/singapore-gtfs) (all sources,
methods, and assumptions are documented there).

- **Product requirements:** [PRD.md](PRD.md)
- **Technical design:** [IMPLEMENTATION.md](IMPLEMENTATION.md)

## Repository layout

- `web/` — the app (Vite + React + TypeScript, MapLibre + OneMap tiles)
- `traveltime-precomputation/` — travel-time precomputation using Python + r5py, runs locally, with tooling to upload to Cloudflare R2
- `scripts/` — dev stuff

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

The app reads its dataset from `VITE_DATA_BASE_URL`. For local dev, you may generate a dataset and copy
it into `web/public/data/`:

```sh
(cd traveltime-precomputation && uv run python run.py --cell-size 500) 
mkdir -p web/public/data && cp -r traveltime-precomputation/output/* web/public/data/
```

Production sets `VITE_DATA_BASE_URL` to the R2 public URL.

Precomputation — requires [uv](https://docs.astral.sh/uv/) and Java 21; inputs
(gitignored) go in `traveltime-precomputation/input/`:

- `singapore.osm.pbf` — [BBBike Singapore extract](https://download.bbbike.org/osm/bbbike/Singapore/)
- `singapore-gtfs.zip` — the latest [singapore-gtfs release](https://github.com/Vorld/singapore-gtfs/releases):
  `gh release download -R Vorld/singapore-gtfs -p singapore-gtfs.zip -O traveltime-precomputation/input/singapore-gtfs.zip`

```sh
cd traveltime-precomputation
uv sync
uv run ruff check .
uv run pytest
```

Full-run and R2-publishing runbooks can be found in
[IMPLEMENTATION.md §4](IMPLEMENTATION.md).

## Data & attribution

- Map tiles and geocoding: [OneMap](https://www.onemap.gov.sg) © Singapore Land
  Authority — Singapore Open Data Licence
- Transit data: built from [LTA DataMall](https://datamall.lta.gov.sg) and other
  sources via
  [Vorld/singapore-gtfs](https://github.com/Vorld/singapore-gtfs)
- Walking network: © [OpenStreetMap](https://www.openstreetmap.org/copyright)
  contributors

Travel times are modeled estimates for a typical weekday. This is an unofficial
project, not endorsed by LTA or any transport operator. 