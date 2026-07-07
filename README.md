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
- `singapore-gtfs.zip` — built by our GTFS builder from the primary data in
  `data/raw/` (sources, method, and validation gates: `GTFS-SOURCES.md`)

```sh
uv run python run.py --cell-size 500 --spike-origins   # M1 spike (minutes)
uv run python run.py                                   # full run (hours)
uv run python viz.py <originCellId>                    # eyeball map -> output/spike-<id>.html
```

### The full M2 run (manual, multi-hour)

```sh
cd pipeline
export JAVA_HOME="$(ls -d "$PWD"/.jdk/jdk-21*)"; export PATH="$JAVA_HOME/bin:$PATH"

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

### Compress and upload to R2 (once, after the run)

One-time Cloudflare setup: create an R2 bucket, then under **R2 → Manage API Tokens**
create a token with *Object Read & Write* on that bucket. Enable public access for the
bucket (custom domain proxied through Cloudflare is best; the `r2.dev` dev URL works to
start) and add a CORS policy allowing `GET` from your app origins.

Put credentials and upload knobs in the repo-root `.env` file. Exported environment
variables still take precedence if you need a one-off override.

```sh
cd pipeline
uv run python compress_cells.py   # gzip output/cells/ into output/cells-gz-l3/, print total size
uv run python upload.py           # upload staged cells first, then meta.json last
```

Useful `.env` values:

```dotenv
R2_ACCOUNT_ID=...
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
R2_BUCKET=...

UPLOAD_GZIP_LEVEL=3
UPLOAD_COMPRESS_WORKERS=32
UPLOAD_WORKERS=64
UPLOAD_MAX_GB=10
UPLOAD_ALLOW_OVER_LIMIT=0
```

`compress_cells.py` is safe to rerun. It skips fresh staged gzip files, removes staged
files for deleted source cells, writes a manifest, and aborts if the compressed dataset
exceeds `UPLOAD_MAX_GB`. Use `uv run python compress_cells.py --force` to recompress
everything.

`upload.py` requires a fresh compression manifest and refuses to upload if the staged
files are stale. It keeps the public object names as `v1/cells/{cellId}.bin` while
uploading gzip bytes with `Content-Encoding: gzip`, so the web app still fetches `.bin`
files and receives decompressed raw bytes.
