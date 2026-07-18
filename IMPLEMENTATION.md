# Technical Design

# Singapore Travel Time Map

## 1. Architecture Overview

The system has two halves that share only a data contract (§3):

```
OFFLINE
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

ONLINE
────────────────────────────────────────────────────────────────
Vercel serves the web app (Vite + React + TS, MapLibre + OneMap tiles)
        │
        ▼
user selects 1–4 starts → snap each to a valid cell → fetch one .bin per start
        │
        ▼
cache fields in memory → derive reach (shared for multiple starts) or a heatmap
        │
        ▼
slider re-thresholds cached data → marching squares → boundary polygon
```

**There is no backend.** This is a deliberate design choice as it means that 
* No server computes anything at request time 
* The web app is static files and the travel-time data is static files. 

This is what makes the product cheap (free hosting), fast (the slider never reruns
routing or fetches another origin), and trivially shareable (all durable result state
fits in a URL).

---

## 2. Repo Layout

One repository, two independent projects plus docs:

```
singapore-travel-time-map/
├── PRD.md                     ← the product spec, nothing technical
├── IMPLEMENTATION.md          ← this file
├── README.md
├── .gitignore
├── .github/workflows/
│   ├── ci.yml                 ← lint + test + build on every PR, main, and beta
│   └── promotion-gate.yml     ← allows only beta to open a releasable PR to main
│
├── traveltime-precomputation/ ← Python 3.12, runs locally, never deployed
│   ├── pyproject.toml
│   ├── config.py              ← set constants here
│   ├── grid.py                ← builds the grid and clips it to land
│   ├── network.py             ← wrapper around r5py
│   ├── matrix.py              ← computes the travel-time matrix
│   ├── pack.py                ← packs results into per-origin .bin files + meta.json
│   ├── compress_cells.py      ← gzips the cells ready for upload
│   ├── upload.py              ← publishes everything to R2
│   ├── upload_common.py       ← shared upload helpers
│   ├── run.py                 ← runs the whole thing, start to finish
│   ├── input/                 ← downloaded inputs (gitignored)
│   └── output/                ← the computed dataset (gitignored)
│
└── web/                       ← Vite + React + TypeScript
    ├── package.json
    ├── README.md              ← web architecture and development notes
    ├── vercel.json            ← beta-only crawler response header
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx            ← composes state, hooks, and UI
        ├── components/        ← rendering and user-event adapters
        │   ├── AdvancedOptions.tsx          ← composes advanced-option UI
        │   ├── AdvancedOptionsContainer.tsx ← responsive sheet/drawer and focus behavior
        │   ├── AdvancedOptionsControls.tsx  ← advanced-option form controls
        │   ├── EmptyState.tsx
        │   ├── ErrorState.tsx
        │   ├── MapView.tsx    ← MapLibre layers, sources, and markers
        │   ├── SearchBox.tsx
        │   ├── StartsRail.tsx
        │   ├── StatusNotices.tsx
        │   └── TimeSlider.tsx
        ├── hooks/             ← browser effects and async workflows
        │   ├── useAnimatedTravelTimeSelection.ts ← retargetable boundary motion
        │   ├── useAppBootstrap.ts
        │   ├── useMobileSheetGesture.ts ← pointer interaction for the mobile sheet
        │   ├── usePlaceSearch.ts
        │   ├── useStartActions.ts
        │   ├── useTravelGeometry.ts
        │   └── useUrlSync.ts
        └── lib/               ← framework-free state, domain logic, and clients
            ├── advancedOptions.ts ← advanced-option state and transitions
            ├── appState.ts    ← app reducer and state transitions
            ├── starts.ts      ← shared start model and loading helpers
            ├── grid.ts        ← coordinate-to-cell math
            ├── data.ts        ← fetches and decodes the dataset
            ├── contour.ts     ← turns travel times into boundary polygons
            ├── heatmap.ts     ← builds cumulative travel-time bands
            ├── multistart.ts  ← combines multiple travel-time fields
            ├── startShapes.ts ← shared rail and map-marker shapes
            ├── timeSelection.ts ← boundary predicates, range bounds, and masks
            ├── travelTimeColors.ts ← shared colour anchors and interpolation
            ├── url.ts         ← parses and serializes shareable state
            └── onemap.ts      ← OneMap search client
```

Rules:

- `lib/` does not depend on React or `components/`. Reducer transitions and geometry stay testable without rendering the app.
- `hooks/` own effects and async browser workflows. `components/` render state and report user intent; `App.tsx` only composes those pieces.
- The precomputation and the web app **never import each other's code**. Their only shared knowledge is the data contract below, and the web side learns everything variable from `meta.json` at runtime.

---

## 3. Data Contract

Precomputed data is published under a versioned prefix in R2:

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

- `0–254` = minutes (the current v1 computation runs through 150 minutes, which is
  also the optional extended UI ceiling)
- `255` = unreachable / not a land cell

The format is raw bytes. Objects are uploaded pre-gzipped (`Content-Encoding: gzip`)
under the same `.bin` keys and browsers decompress them transparently, so decode in
the browser is still `new Uint8Array(await res.arrayBuffer())`. That's the entire format.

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

uv run python run.py --cell-size 500 --spike-origins   
uv run python run.py --max-origins 96   # eyeball the output here before the next step
uv run python run.py                    
uv run python viz.py <originCellId>     
```

The above run prints progress + ETA per 500-origin batch. To resume faster with multiple
workers, stop any existing `run.py` first but do **not** delete `output/cells`. The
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
4. Add a CORS policy allowing `GET` from your app's origins.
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
interface AdvancedOptionsValue {
  intervalMinutes: 1 | 5 | 15
  selectionMode: 'within' | 'between'
  minimumMinutes: number
  showAreaPercentage: boolean
}

interface AppState {
  starts: Start[]              // 0–4 loaded origins
  focusedIndex: number         // start replaced by the next map/search selection
  placingIndex: number | null  // empty rail slot waiting for a selection
  loadingStartIndex: number | null
  minutes: number              // upper bound in Between mode
  view: 'reach' | 'heatmap'
  status: 'idle' | 'loading' | 'ready' | 'error'
  error: string
  advancedOptions: AdvancedOptionsValue
}
```

`appState.ts` owns transitions through a reducer and delegates ordinary nested
advanced-option transitions to `advancedOptions.ts`. It also enforces the cross-state
range, scale-maximum, and interval invariants because those settings and the lower
bound are nested while `minutes` remains the primary upper bound. `timeSelection.ts`
owns the framework-free interval grids on the default 90-minute or extended
150-minute scale, nearest-step normalization, Between constraints, and the canonical
selection mask used by geometry and the matching-cell count used by area percentage.
One- and five-minute grids start at zero; the 15-minute grid starts at 15 on both
scales. Dataset
metadata and URL-hydration progress are local to `useAppBootstrap`;
`useAnimatedTravelTimeSelection` continuously follows the latest whole-minute bounds
without restarting on every slider event, while `useTravelGeometry` derives map
geometry from those animated bounds rather than storing geometry in app state.

`url.ts` serializes the canonical share link as `?s=<cellId,...>&t=<minutes>`. Between
mode adds `&from=<lowerMinutes>`; non-default intervals add `&step=1` or `&step=5`;
the non-default scale adds `&range=150`; area-percentage visibility adds `&area=1`;
Heatmap mode adds `&view=heat`. Bounds must be on the declared interval and scale. A valid
`from` below `t` restores Between mode, while missing or invalid `from` keeps the
backward-compatible Within default. Missing or invalid `step` keeps the legacy
15-minute grid. The parser still accepts the older `lat`/`lng` and `starts` inputs.
`useUrlSync` updates the address bar only after bootstrap has finished, so loading
an existing link cannot overwrite it with empty state.

### Flow

1. `useAppBootstrap` fetches `meta.json`, parses any shared URL, and loads its start cells.
2. **Empty state** — map of Singapore + explanation card + search box (PRD §11.2).
3. **Select a start** through OneMap search, a map tap, or browser geolocation. All
   three reach the same `selectStart` action in `useStartActions`.
4. `grid.ts` snaps coordinates to the nearest valid cell, then `data.ts` fetches
   `cells/{cellId}.bin` (~30 KB). Each loaded `Start` keeps that `Uint8Array` in memory.
5. `useTravelGeometry` gives all origin fields to `timeSelection.ts` for Boundary
   Mode. Within requires every field to be at most the upper bound; Between requires
   every field to satisfy `lower < time <= upper`. It separately combines fields by
   maximum for the unchanged Heatmap calculation and builds bands through `heatmap.ts`.
   Boundary thresholds pass through one non-overshooting animation follower whose
   target can change during a drag. The same canonical mask pass returns its matched
   cell count, which `useTravelGeometry` divides by the metadata's valid-cell count for
   the optional area percentage; exact no-result feedback uses the same predicate
   without constructing a second contour.
6. `MapView` translates that geometry into MapLibre sources, layers, and shape-coded
   markers. The slider uses actual minute values on the selected interval grid,
   including true zero on the one- and five-minute grids, and can extend its upper
   endpoint from 90 to 150 without changing its lower endpoint. Fine grids retain
   labelled 15-minute landmarks and share unlabelled 5-minute ticks; the 15-minute
   grid retains station marks only. Boundary colours above 90 remain the heatmap's
   90+ brown. When enabled in Boundary Mode, a secondary pill before the time value
   shows the area percentage. Slider changes recompute from memory; selecting or
   replacing a start is the only action that fetches another origin file.
7. `useUrlSync` serializes successful state changes. `StatusNotices` renders loading,
   placement, no-overlap, and error feedback.

### Map

- MapLibre GL with OneMap raster tiles (free, Singapore Open Data Licence, attribution required per OneMap terms).
- Shape-coded start markers sit above the active travel-time geometry. Reach mode shows
  one boundary (the shared reachable area for multiple starts). Heatmap mode shows
  coloured bands and an outer frontier; for multiple starts, bands use the maximum
  travel time at each destination so the colour represents the time everyone needs.
- Controls: search box (top), an interval-aware one-handle Within slider or two-handle
  Between slider (bottom, thumb-reachable), a static legend in Heatmap Mode, and the
  start rail.

---

## 6. Web Deployment and Release Flow

Vercel deploys the `web/` directory from three Git stages:

| Stage | Git ref | URL | Purpose |
|---|---|---|---|
| Feature preview | any non-production feature branch | Vercel-generated URL | Review one change before integration |
| Beta | `beta` | `https://beta.traveltime.sg` | Public staging against production data |
| Production | `main` | `https://www.traveltime.sg` | Public stable release |

`main` remains Vercel's Production branch. The beta domain is assigned to the
`beta` Preview branch and uses a branch-scoped Preview value of
`VITE_DATA_BASE_URL` equal to Production. The R2 CORS policy therefore allows
`GET` from both public app origins. Because Vercel does not automatically add a
crawler header to a custom Preview domain, `web/vercel.json` sends
`X-Robots-Tag: noindex, nofollow` only on `beta.traveltime.sg`.

### Runbook — release a web change

1. Branch from `beta`, then open the feature PR back into `beta`.
2. Merge only after the `web`, `traveltime-precomputation`, and `commits` checks
   pass and the feature's Vercel preview works.
3. Verify the merged result at `beta.traveltime.sg`: load desktop and mobile,
   select a location, change travel time, restore a shared URL, exercise the
   changed behavior, and check the browser console/network panel.
4. Open a PR from the repository's `beta` branch to `main`. The required
   `promotion-gate` check rejects every other source branch, including a branch
   named `beta` in a fork.
5. Merge the release PR with a merge commit. Vercel then deploys `main` to the
   production domain.

For an urgent availability problem, roll Vercel back to the last healthy
Production deployment, then make the durable revert or fix through the same
feature → `beta` → `main` path. Never fix only `main`, because that leaves beta
without the production change.
