# Technical Design

# Singapore Travel Time Map

## 1. Architecture Overview

The system has two halves that share only a data contract (§3):

```
OFFLINE (run occasionally, on your machine)
────────────────────────────────────────────────────────────────
GTFS feed release (singapore-gtfs) ───┐   (separate repo)
                                      ├─► r5py builds multimodal network
BBBike OSM .pbf (walking paths) ──────┘        │
                                               ▼
                    square grid over Singapore, ~N×N cells
                                               │
                                               ▼
              travel-time matrix: every cell → every cell
                                            (RAPTOR)
                                               │
                                               ▼
        pack: one small .bin per origin cell + one meta.json
                                               │
                                               ▼
                    upload to Cloudflare R2  (/v1/…)

ONLINE (static site)
────────────────────────────────────────────────────────────────
Vercel serves the web app (Vite + React + TS, MapLibre + OneMap tiles)
        │
        ▼
user picks home → snap to nearest cell → fetch that cell's .bin from R2
        │
        ▼
slider re-thresholds the in-memory grid → marching squares → boundary polygon
```

**There is no backend.** This is a deliberate design choice as it means that 
* No server computes anything at request time 
* The web app is static files and the travel-time data is static files. 

This is what makes the product cheap (free hosting), fast (the slider never needs to recalculate or fetch), and trivially shareable (allV state fits in a URL).

---

## 2. Repo Layout

One repository, two independent projects plus docs:

```
singapore-travel-time-map/
├── PRD.md                     ← product requirements (non-technical)
├── IMPLEMENTATION.md          ← this file: the technical design
├── README.md                  
├── .gitignore                 
├── .github/workflows/ci.yml   
│
├── traveltime-precomputation/                  ← Python 3.12, managed with uv. Never deployed.
│   ├── pyproject.toml
│   ├── config.py              ← ALL constants live here (grid size, departure window, …)
│   ├── grid.py                ← build square grid, clip to land, cell↔coordinate math
│   ├── network.py             ← r5py wrapper, inputs in, TransportNetwork out
│   ├── matrix.py              ← run the travel-time matrix for a set of origins
│   ├── pack.py                ← matrix rows → per-origin .bin files + meta.json
│   ├── compress_cells.py      ← gzip output/cells/ into a staged upload set
│   ├── upload.py              ← publish staged gzip cells + meta.json to R2
│   ├── upload_common.py       ← .env, manifest, and size-limit helpers
│   ├── run.py                 ← orchestrator: grid → network → matrix → pack
│   ├── input/                 ← downloaded .pbf + GTFS feed release (gitignored)
│   └── output/                ← computed raw .bin cells, staged gzip cells, meta.json (gitignored)
│
└── web/                       ← Vite + React + TypeScript.
    ├── package.json
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx            ← root
        ├── lib/               ← non-React, unit-testable components
        │   ├── grid.ts        ← coordinate↔cell math (based on meta.json)
        │   ├── data.ts        ← fetch + decode meta.json and .bin files
        │   ├── contour.ts     ← travel-time grid + threshold → GeoJSON polygon
        │   ├── url.ts         ← app state ↔ URL params (share links)
        │   └── onemap.ts      ← OneMap search / reverse-geocode client
        └── components/        ← presentation, one file per concern
            ├── MapView.tsx    ← MapLibre map, OneMap tiles, marker, boundary layer
            ├── TimeSlider.tsx
            ├── SearchBox.tsx
            ├── SharePanel.tsx
            ├── EmptyState.tsx
            └── ErrorState.tsx
```

Rules:

- `lib/` never imports from `components/` and `components/` never fetch. `App.tsx` is where they must be composed.
- The precomputation and the web app **never import each other's code**. Their only shared knowledge is the data contract below, and the web side learns everything variable from `meta.json` at runtime.

---

## 3. Data Contract

Precomputated data is published under a versioned prefix in R2:

```
https://<data-host>/v1/meta.json
https://<data-host>/v1/cells/{cellId}.bin
```

Bump `/v1/` → `/v2/` if the format changes incompatibly. A data refresh with the same format overwrites in place (files are content-identical in shape, and clients always read `meta.json` first).

### 3.1 `meta.json`

Written once per precomputation run. The web app reads this first and derives *all* grid math from it. Grid constants are defined here and nowhere else.

```json
{
  "version": 1,
  "generatedAt": "2026-07-20T04:00:00Z",
  "grid": {
    "minLat": 1.205, "minLng": 103.60,
    "maxLat": 1.475, "maxLng": 104.05,
    "cols": 501, "rows": 299,
    "cellSizeMeters": 100
  },
  "cells": "<base64 bitmap: 1 bit per cell, 1 = land cell with data>",
  "params": {
    "departureWindow": "weekday 07:30 +30min",
    "percentile": 50,
    "maxWalkMinutes": 150,
    "walkSpeedKmh": 4.8
  }
}
```

- `cellId = row * cols + col` (row-major, row 0 = south, col 0 = west).
- The `cells` bitmap tells the client which cells exist (sea/off-island cells have no `.bin`), so snapping can find the nearest *valid* cell without a failed fetch.

### 3.2 `cells/{cellId}.bin`

A raw byte array, length = `rows × cols`. Byte at index `i` = median travel time in **minutes** from this origin cell to destination cell `i`.

- `0–254` = minutes (values above 150 are clamped during packing; nothing in the UI needs them)
- `255` = unreachable / not a land cell

The logical file format is in raw bytes, but objects are uploaded pre-gzipped
with `Content-Encoding: gzip` under the same `.bin` keys. Browsers decompress the gzip, so decode in the browser is still `new Uint8Array(await res.arrayBuffer())`.
That's the entire format.

---

## 4. Precomputation

### Inputs 

| Input | Source | Notes |
|---|---|---|
| Walking network | [BBBike Singapore extract](https://download.bbbike.org/osm/bbbike/Singapore/) (`Singapore.osm.pbf`, ~37 MB) | Pre-cropped to Singapore.
| Transit schedules | [Vorld/singapore-gtfs](https://github.com/Vorld/singapore-gtfs) release | Built this GTFS feed from LTA/operator primary data as other available sources weren't of high enough quality. Sources, method, and validation gates are documented in that repo. |
| Land boundary | OneMap / data.gov.sg Singapore boundary polygon | Used by `grid.py` to clip cells to land |

### GTFS feed (external — [Vorld/singapore-gtfs](https://github.com/Vorld/singapore-gtfs))

The feed is built, tested, and released by its own repository. The precomputation only consumes
the latest release asset:

```sh
gh release download -R Vorld/singapore-gtfs \
  -p singapore-gtfs.zip -O traveltime-precomputation/input/singapore-gtfs.zip
```

### Flow (`run.py`)

1. `grid.py` — build the square grid over the bounding box, clip to the land polygon, emit cell centroids as a GeoDataFrame + the land bitmap.
2. `network.py` — `TransportNetwork(pbf, [gtfs_zip])`.
3. `matrix.py` — `TravelTimeMatrix(network, origins, destinations, …)` with TRANSIT+WALK, the departure window, and the percentile. r5py parallelizes across cores. Supports running a *subset* of origins.
4. `pack.py` — pack the results into one `bytes(rows×cols)` per origin. Write `.bin` files + `meta.json`.
5. `compress_cells.py` — pre-gzip `output/cells/*.bin` into `output/cells-gz-l{UPLOAD_GZIP_LEVEL}/`, write `manifest.json`, print raw/compressed totals, and enforce `UPLOAD_MAX_GB`.
6. `upload.py` — validate the staged manifest, estimate post-upload R2 bucket size, upload cells with `cache-control: public, max-age=31536000, immutable`, then upload `meta.json` last with a short max-age.

### Runbook — full dataset run

Requires uv and Java 21 (a local JDK in `traveltime-precomputation/.jdk/` works):

```sh
cd traveltime-precomputation
export JAVA_HOME="$(ls -d "$PWD"/.jdk/jdk-21*)"; export PATH="$JAVA_HOME/bin:$PATH"

uv run python run.py --cell-size 500 --spike-origins   # M1 spike (minutes)
uv run python run.py --max-origins 96   # ~2 min benchmark; multiply per-origin time by ~290
uv run python run.py                    # full run (hours); resumable — just rerun if interrupted
uv run python viz.py <originCellId>     # eyeball map -> output/spike-<id>.html
```

The run prints progress + ETA per 500-origin batch. To resume faster with multiple
workers, stop any existing `run.py` first but do **not** delete `output/cells` — the
parallel runner skips completed origin files and only shards the remaining work:

```sh
uv run python run_parallel.py --workers 8 --max-memory-per-worker 3G --dry-run
uv run python run_parallel.py --workers 8 --max-memory-per-worker 3G
```

Each worker writes to the same `output/cells/{originId}.bin` checkpoint format; logs go to
`output/logs/parallel-worker-*.log`, and rerunning resumes safely.

### Runbook — publish to R2

1. Create an R2 bucket on Cloudflare
2. Under **R2 → Manage API Tokens** create a token with *Object Read & Write* on that bucket
3. Enable public access (preferably through custom domain for performance)
4. Add a CORS policy allowing `GET` from your apps origins. 
5. Add the credentials and set the upload constants in the repo-root `.env`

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

```sh
cd traveltime-precomputation
uv run python compress_cells.py   # gzip output/cells/ into output/cells-gz-l3/, print total size
uv run python upload.py           # upload staged cells first, then meta.json last
```

`compress_cells.py` is safe to rerun. It skips fresh staged files, prunes staged files for
deleted source cells, writes a manifest, and aborts past `UPLOAD_MAX_GB` (`--force`
recompresses everything). 

`upload.py` refuses stale manifests, keeps public object names as
`v1/cells/{cellId}.bin` while uploading gzip bytes with `Content-Encoding: gzip`, and
uploads `meta.json` last with a short max-age.

---

## 5. Frontend Spec

### State 

```ts
{ home: {lat, lng} | null, minutes: 15|30|45|60|75|90, status: idle|loading|ready|error }
```

`url.ts` serializes exactly `?lat=&lng=&t=`. This URL serves as the share link (PRD §12: recipient sees the same view). On load, if params are present, hydrate and render immediately.

### Flow

1. **Empty state** — map of Singapore + explanation card + search box (PRD §11.2).
2. **Set home** by any of: OneMap search (addresses + 6-digit postal codes, via `onemap.ts`), tap on map, or browser geolocation. All three produce `{lat,lng}` — one code path after that.
3. `grid.ts` snaps `{lat,lng}` to the nearest land cell using `meta.json`, `data.ts` fetches `cells/{cellId}.bin` (~30 KB) and keeps the `Uint8Array` in memory.
4. `contour.ts` thresholds the array at `minutes` and runs marching squares (`d3-contour`) → GeoJSON polygon → `MapView` renders it as a filled layer with a visible outline. 
5. **Slider change** re-runs step 4 from memory without any fetching (PRD §13 fast interaction). **Home change** re-runs step 3–4 (one new 30 KB fetch).
6. **Error state** (PRD §11.4) when: point snaps nowhere within a sane radius (e.g. clicked the sea), fetch fails, or cell is unreachable-only.

### Map

- MapLibre GL with OneMap raster tiles (free, Singapore Open Data Licence, attribution required per OneMap terms).
- Home marker + boundary layer are overlays. Controls: search box (top), time slider (bottom, thumb-reachable), multipoint rail.
---
