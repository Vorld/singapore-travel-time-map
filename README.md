# Singapore Travel Time Map

**[www.traveltime.sg](https://www.traveltime.sg/)**

See how far you can get in Singapore by public transport and walking, from any starting
point, within a chosen amount of time.

Pick where you stay, drag the time slider, and the reachable area draws itself
on the map. Optionally focus the boundary on places between two travel times. Add more
starting points to find where two or more people can meet. Toggle the heatmap to see
travel times across the whole island at once; with multiple starts, each colour shows
the longest journey from any start. Every view is a shareable URL.

## Why I made this

I came across this [Transit Time Cartogram for the New York City Subway](https://castrio.me/nyc/) made by Anthony Castrio and *loved* it!

Playing around with it, I realised three things:

1) A place that looks far distance-wise may actually be convenient by public transport. 
2) A place that looks nearby may actually be inconvenient due to poor connectivity.
3) Nothing like it exists for Singapore today. The closest I found was [Isochronic Singapore](https://medium.com/@yinshanyang/isochronic-singapore-a-gentle-introduction-to-isochrone-maps-9cceebc72f60) from 2017, and its demo is long gone.  

A little bit of research later, I concluded that the data necessary for this project was out there and I decided to make it myself.

I hope this app gives you a way to:

1) See what's actually reachable from where you stay, in time rather than distance.
2) Evaluate how well-connected an address really is, and whether it will get you where you want to be in good time.
3) Find spots everyone can reach, so you and your friends can explore more places than just going to Bugis all the time.

## How it works

Travel times are **precomputed**, routing door-to-door journeys (transit + walking) from each pre-defined cell of Singapore to every other using a search algorithm called [RAPTOR](https://github.com/conveyal/r5). Each origin's results are packed into a tiny binary file and published as static objects. The web app is a static
site that fetches one ~30 KB file whenever a starting point is selected or repositioned
through search, a map tap, or geolocation.

The transit schedules used in this computation come from a [GTFS](https://gtfs.org/getting-started/what-is-gtfs/) feed I built from LTA and operator
primary data, maintained as its own open project:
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
npm run test    # Vitest logic and component tests
npm run build
```

The app reads its dataset from `VITE_DATA_BASE_URL`. For local dev, you may generate a dataset and copy
it into `web/public/data/`:

```sh
(cd traveltime-precomputation && uv run python run.py --cell-size 500)
mkdir -p web/public/data && cp -r traveltime-precomputation/output/* web/public/data/
```

Production sets `VITE_DATA_BASE_URL` to the R2 public URL.

The precomputation needs [uv](https://docs.astral.sh/uv/) and Java 21. Inputs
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

## Feedback

Something broken, or a travel time that doesn't match reality? [Open an
issue](../../issues/new/choose) — and paste the map URL from your address bar,
it captures exactly what you were looking at. See
[CONTRIBUTING.md](CONTRIBUTING.md) if you'd like to help with code.

You can always reach me by email too :P — [KulkarniVenugopal@outlook.com](mailto:KulkarniVenugopal@outlook.com)

## Data & attribution

- Map tiles and geocoding: [OneMap](https://www.onemap.gov.sg) © Singapore Land
  Authority — Singapore Open Data Licence
- Transit data: built from [LTA DataMall](https://datamall.lta.gov.sg) and other
  sources via
  [Vorld/singapore-gtfs](https://github.com/Vorld/singapore-gtfs)
- Walking network: © [OpenStreetMap](https://www.openstreetmap.org/copyright)
  contributors
- LTA Identity font: [IdentityFont](https://github.com/jglim/IdentityFont), a
  reconstruction by jglim of the typeface used in Singapore's public transport
  graphics

## License

Copyright © 2026 Kulkarni Venugopal Vasant.

Original software source code in this repository is licensed under the
[GNU Affero General Public License v3.0 only](LICENSE).

That license does **not** apply to:

- font files under `web/public/fonts/`;
- source inputs under `traveltime-precomputation/input/`; or
- third-party packages, services, map tiles, and data, which remain governed by
  their respective terms.

Travel times are modeled estimates for a typical weekday. This is an unofficial
project, not endorsed by LTA or any transport operator.
