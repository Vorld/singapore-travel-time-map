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
npm run test    # vitest unit tests (lib/)
npm run build
```

The app reads the dataset from `VITE_DATA_BASE_URL` (unset → `/data`, i.e. files in
`web/public/data/`). For local dev, generate a coarse dataset and copy it in:

```sh
(cd pipeline && uv run python run.py --cell-size 500)   # ~20 min, all land origins
mkdir -p web/public/data && cp -r pipeline/output/* web/public/data/
```

Production (Vercel) sets `VITE_DATA_BASE_URL` to the R2 public URL, e.g.
`https://<bucket-host>/v1`.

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

### The full M2 run (manual, multi-hour)

```sh
cd pipeline
export JAVA_HOME="$(ls -d "$PWD"/.jdk/jdk-21*)"; export PATH="$JAVA_HOME/bin:$PATH"

rm -rf output/cells        # clear 500m spike files — the full run is a new dataset
uv run python run.py --max-origins 96   # ~2 min benchmark; multiply per-origin time by ~290
uv run python run.py                    # full run; resumable — just rerun if interrupted
```

The run prints progress + ETA per 500-origin batch. Laptop lid open, plugged in.

To resume faster with multiple workers, stop any existing `run.py` process first, but do
not delete `output/cells`. The parallel runner skips every completed origin file and
only shards the remaining work:

```sh
uv run python run_parallel.py --workers 8 --max-memory-per-worker 3G --dry-run
uv run python run_parallel.py --workers 8 --max-memory-per-worker 3G
```

Each worker writes to the same `output/cells/{originId}.bin` checkpoint format. Logs go
to `output/logs/parallel-worker-*.log`, and rerunning the command resumes safely.

### Upload to R2 (once, after the run)

One-time Cloudflare setup: create an R2 bucket, then under **R2 → Manage API Tokens**
create a token with *Object Read & Write* on that bucket. Enable public access for the
bucket (custom domain proxied through Cloudflare is best; the `r2.dev` dev URL works to
start) and add a CORS policy allowing `GET` from your app origins.

```sh
export R2_ACCOUNT_ID=… R2_ACCESS_KEY_ID=… R2_SECRET_ACCESS_KEY=… R2_BUCKET=…
uv run python upload.py   # cells/*.bin first, meta.json last (atomic-ish cutover)
```
