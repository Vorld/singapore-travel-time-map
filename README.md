# Singapore Travel Time Map

See where you can travel in Singapore within a chosen amount of time, by public transport and walking.

- **What we're building:** [PRD.md](PRD.md)
- **How it's built:** [IMPLEMENTATION.md](IMPLEMENTATION.md)

## Layout

- `web/` — static frontend (Vite + React + TypeScript), deployed to Vercel
- `pipeline/` — offline travel-time precomputation (Python + r5py), runs locally, uploads to R2
- `scripts/` — shared dev tooling

## One-time setup after cloning

```sh
git config core.hooksPath .githooks   # enforce conventional commits locally
```

## Web app

```sh
cd web
npm install
npm run dev     # local dev server
npm run lint
npm run build
```

## Pipeline

Requires [uv](https://docs.astral.sh/uv/) (Python) and Java 21 for r5 (a local JDK in
`pipeline/.jdk/` works — set `JAVA_HOME` to it before running).

```sh
cd pipeline
uv sync
uv run ruff check .
uv run pytest
```

Inputs (gitignored, ~360 MB total) go in `pipeline/input/`:

- `singapore.osm.pbf` — [BBBike Singapore extract](https://download.bbbike.org/osm/bbbike/Singapore/)
- `singapore-gtfs.zip` — [singapore-gtfs-2026](https://github.com/thecrapone/singapore-gtfs-2026)
  (generated from LTA DataMall; regenerable with their scripts + a DataMall key)

```sh
uv run python run.py --cell-size 500 --spike-origins   # M1 spike (minutes)
uv run python run.py                                   # full run (hours)
uv run python viz.py <originCellId>                    # eyeball map -> output/spike-<id>.html
```
