# Technical Design

# Singapore Travel Time Map

Companion to [PRD.md](PRD.md). The PRD defines *what* we build; this document defines *how*.

Guiding principles, in priority order:

1. **KISS** — no extra features, no speculative abstractions. The best version of this product is the one that wires cleanly and reads easily.
2. **Separation of concerns** — each module does one thing; the pipeline and the web app share nothing except a data contract.
3. **DRY / SOLID** — constants and schemas defined once; small files, single responsibilities, dependencies point one way.

---

## 1. Architecture Overview

The system has two halves that never run at the same time and share only a data contract (§3):

```
OFFLINE (run occasionally, on your machine)
────────────────────────────────────────────────────────────────
GTFS feed release (singapore-gtfs) ───┐   (external repo: sources, method, gates)
                                      ├─► r5py builds multimodal network
BBBike OSM .pbf (walking paths) ──────┘        │
                                               ▼
                    square grid over Singapore, ~N×N cells
                                               │
                                               ▼
              travel-time matrix: every cell → every cell
                (RAPTOR, weekday 07:30–08:30, median)
                                               │
                                               ▼
        pack: one small .bin per origin cell + one meta.json
                                               │
                                               ▼
                    upload to Cloudflare R2  (/v1/…)

ONLINE (static site, no backend)
────────────────────────────────────────────────────────────────
Vercel serves the web app (Vite + React + TS, MapLibre + OneMap tiles)
        │
        ▼
user picks home → snap to nearest cell → fetch that cell's .bin from R2
        │
        ▼
slider re-thresholds the in-memory grid → marching squares → boundary polygon
```

**The core invariant: there is no backend.** No server computes anything at request time. The web app is static files; the travel-time data is static files. This is what makes the product cheap (free hosting), fast (the slider never hits the network), and trivially shareable (all state fits in a URL).

Anything that would break this invariant — an API route, a database, server-side rendering — is out of scope by definition.

---

## 2. Repo Layout

One repository, two independent projects plus docs:

```
singapore-travel-time-map/
├── PRD.md                     ← product requirements (non-technical)
├── IMPLEMENTATION.md          ← this file: the technical design
├── README.md                  ← project front door for visitors
├── .gitignore                 ← excludes pipeline/input/, pipeline/output/, web env files
├── .github/workflows/ci.yml   ← typecheck + lint + build (web), lint (pipeline)
│
├── pipeline/                  ← Python 3.12, managed with uv. Never deployed.
│   ├── pyproject.toml
│   ├── config.py              ← ALL knobs live here (grid size, departure window, …)
│   ├── grid.py                ← build square grid, clip to land, cell↔coordinate math
│   ├── network.py             ← thin r5py wrapper: inputs in, TransportNetwork out
│   ├── matrix.py              ← run the travel-time matrix for a set of origins
│   ├── pack.py                ← matrix rows → per-origin .bin files + meta.json
│   ├── compress_cells.py      ← gzip output/cells/ into a staged upload set
│   ├── upload.py              ← publish staged gzip cells + meta.json to R2
│   ├── upload_common.py       ← .env, manifest, and size-limit helpers
│   ├── run.py                 ← orchestrator: grid → network → matrix → pack
│   ├── input/                 ← downloaded .pbf + GTFS feed release (gitignored)
│   └── output/                ← raw .bin cells, staged gzip cells, meta.json (gitignored)
│
└── web/                       ← Vite + React + TypeScript. Deployed to Vercel.
    ├── package.json
    ├── index.html
    └── src/
        ├── main.tsx
        ├── App.tsx            ← wiring only: state + composition, no logic
        ├── lib/               ← pure logic, no React, unit-testable
        │   ├── grid.ts        ← coordinate↔cell math (driven by meta.json)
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

Rules that keep this honest:

- `lib/` never imports from `components/`; `components/` never fetch — data flows in as props. `App.tsx` is the only place they meet.
- No file should need scrolling to understand. If one does, it's doing two jobs — split it.
- The pipeline and web app **never import each other's code**. Their only shared knowledge is the data contract below, and the web side learns everything variable from `meta.json` at runtime.

---

## 3. Data Contract (the seam between pipeline and web)

Everything the pipeline publishes lives under a versioned prefix in R2:

```
https://<data-host>/v1/meta.json
https://<data-host>/v1/cells/{cellId}.bin
```

Bump `/v1/` → `/v2/` only if the format changes incompatibly; a data refresh with the same format overwrites in place (files are content-identical in shape, and clients always read `meta.json` first).

### 3.1 `meta.json`

Written once per pipeline run. The web app reads this first and derives *all* grid math from it — grid constants are defined here and nowhere else (DRY across the language boundary).

```json
{
  "version": 1,
  "generatedAt": "2026-07-20T04:00:00Z",
  "grid": {
    "minLat": 1.205, "minLng": 103.60,
    "maxLat": 1.475, "maxLng": 104.05,
    "cols": 312, "rows": 187,
    "cellSizeMeters": 160
  },
  "cells": "<base64 bitmap: 1 bit per cell, 1 = land cell with data>",
  "params": {
    "departureWindow": "weekday 07:30–08:30",
    "percentile": 50,
    "maxWalkMinutes": 15,
    "walkSpeedKmh": 4.8
  }
}
```

- `cellId = row * cols + col` (row-major, row 0 = south, col 0 = west).
- The `cells` bitmap tells the client which cells exist (sea/off-island cells have no `.bin`), so snapping can find the nearest *valid* cell without a failed fetch.

### 3.2 `cells/{cellId}.bin`

A raw byte array, length = `rows × cols`. Byte at index `i` = median travel time in **minutes** from this origin cell to destination cell `i`.

- `0–254` = minutes (values above 180 are clamped during packing; nothing in the UI needs them)
- `255` = unreachable / not a land cell

No header. The logical file format is still raw bytes, but objects are uploaded pre-gzipped
with `Content-Encoding: gzip` under the same `.bin` keys. Browsers decompress
transparently, so decode in the browser is still `new Uint8Array(await res.arrayBuffer())`.
That's the entire format.

---

## 4. Pipeline Spec

### Inputs (downloaded into `pipeline/input/`, gitignored, pinned by URL + date in `config.py`)

| Input | Source | Notes |
|---|---|---|
| Walking network | [BBBike Singapore extract](https://download.bbbike.org/osm/bbbike/Singapore/) (`Singapore.osm.pbf`, ~37 MB, refreshed weekly) | Pre-cropped to Singapore — no `osmium` step. Fallback if BBBike disappears: Geofabrik `malaysia-singapore-brunei` + crop |
| Transit schedules | [Vorld/singapore-gtfs](https://github.com/Vorld/singapore-gtfs) release asset, pinned by tag | Our own feed, built from LTA/operator primary data (the community feed we started with proved structurally broken). Sources, method, and validation gates are documented in that repo. Contract here is just the file `pipeline/input/singapore-gtfs.zip` |
| Land boundary | OneMap / data.gov.sg Singapore boundary polygon | Used by `grid.py` to clip cells to land |

### GTFS feed (external — [Vorld/singapore-gtfs](https://github.com/Vorld/singapore-gtfs))

The feed is built, tested, and released by its own repository; this pipeline only consumes
the release asset. Download the **pinned** tag — new feed versions are adopted deliberately,
never via `latest`:

```sh
gh release download v2026-07-06 -R Vorld/singapore-gtfs \
  -p singapore-gtfs.zip -O pipeline/input/singapore-gtfs.zip
```

**The feed is taken as ground truth.** All schedule validation — structural gates, the
MobilityData validator, model tests against measured journey times — happens in the feed
repo before a release is cut; this pipeline does not re-validate it. When adopting a new
release, update the pinned tag above and eyeball an M1 spike from a familiar origin
before committing to a full matrix run.

### Parameters (all in `config.py`, nowhere else)

| Knob | v1 value | Why |
|---|---|---|
| `CELL_SIZE_M` | 160 | ~32k land cells; snapping error ≈ a 1-minute walk |
| `DEPARTURE_DATE` | a plain mid-week Tuesday | Avoid holidays/school breaks |
| `DEPARTURE_WINDOW` | 07:30–08:30, sampled every minute | Matches the commute mental model of PRD target users |
| `PERCENTILE` | 50 (median) | "Typically reachable" |
| `MAX_TRIP_MINUTES` | 180 | Cap; beyond this stored as unreachable-adjacent clamp |
| `WALK_SPEED_KMH` / `MAX_WALK_MIN` | 4.8 / 15 | Conventional defaults |

### Flow (`run.py`)

1. `grid.py` — build the square grid over the bounding box, clip to the land polygon, emit cell centroids as a GeoDataFrame + the land bitmap.
2. `network.py` — `TransportNetwork(pbf, [gtfs_zip])`. One function; exists so `matrix.py` never touches file paths.
3. `matrix.py` — `TravelTimeMatrix(network, origins, destinations, …)` with TRANSIT+WALK, the departure window, and the percentile. r5py parallelizes across cores. Supports running a *subset* of origins (used for the spike, and for resuming an interrupted full run in batches).
4. `pack.py` — pivot the long-format result into one `bytes(rows×cols)` per origin; write `.bin` files + `meta.json`.
5. `compress_cells.py` — pre-gzip `output/cells/*.bin` into `output/cells-gz-l{UPLOAD_GZIP_LEVEL}/`, write `manifest.json`, print raw/compressed totals, and enforce `UPLOAD_MAX_GB`.
6. `upload.py` — validate the staged manifest, estimate post-upload R2 bucket size, upload cells with `cache-control: public, max-age=31536000, immutable`, then upload `meta.json` last with a short max-age.

### Expected cost

~32k origins × ~60 departure samples is an overnight-to-weekend job on a strong multicore desktop, or a few hours on a rented 32–64-core box (tens of dollars). It's embarrassingly parallel across origins and resumable in batches, so resolution is purely a time/money knob. Re-run cadence: whenever LTA route changes are significant — realistically every few months; the product tolerates staleness (PRD excludes real-time data).

### Runbook — full dataset run

Requires uv and Java 21 (a local JDK in `pipeline/.jdk/` works):

```sh
cd pipeline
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

One-time Cloudflare setup: create an R2 bucket; under **R2 → Manage API Tokens** create a
token with *Object Read & Write* on that bucket; enable public access (custom domain
proxied through Cloudflare is best; the `r2.dev` URL works to start); add a CORS policy
allowing `GET` from the app origins. Credentials and upload knobs live in the repo-root
`.env` (exported environment variables take precedence for one-off overrides):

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
cd pipeline
uv run python compress_cells.py   # gzip output/cells/ into output/cells-gz-l3/, print total size
uv run python upload.py           # upload staged cells first, then meta.json last
```

`compress_cells.py` is safe to rerun: it skips fresh staged files, prunes staged files for
deleted source cells, writes a manifest, and aborts past `UPLOAD_MAX_GB` (`--force`
recompresses everything). `upload.py` refuses stale manifests, keeps public object names as
`v1/cells/{cellId}.bin` while uploading gzip bytes with `Content-Encoding: gzip`, and
uploads `meta.json` last with a short max-age.

---

## 5. Frontend Spec

Maps 1:1 to PRD §11 screens. All user-facing copy follows PRD §10 — "reachable area", "travel time", "where do you stay?", never "isochrone".

### State (the whole app state, owned by `App.tsx`)

```ts
{ home: {lat, lng} | null, minutes: 15|30|45|60|75|90, status: idle|loading|ready|error }
```

`url.ts` serializes exactly `?lat=&lng=&t=` — that URL **is** the share link (PRD §12: recipient sees the same view, no account). On load, if params are present, hydrate and render immediately.

### Flow

1. **Empty state** — map of Singapore + a one-line explanation and search box (PRD §11.2).
2. **Set home** by any of: OneMap search (addresses + 6-digit postal codes, via `onemap.ts`), tap on map, or browser geolocation. All three produce `{lat,lng}` — one code path after that (SOLID: input methods are interchangeable providers of the same value).
3. `grid.ts` snaps `{lat,lng}` to the nearest land cell using `meta.json`; `data.ts` fetches `cells/{cellId}.bin` (~30 KB) and keeps the `Uint8Array` in memory.
4. `contour.ts` thresholds the array at `minutes` and runs marching squares (`d3-contour`) → GeoJSON polygon → `MapView` renders it as a filled layer with a visible outline. Light smoothing only; honest boundaries over pretty ones.
5. **Slider change** re-runs step 4 from memory — no fetch, instant (PRD §13 fast interaction). **Home change** re-runs step 3–4 (one new 30 KB fetch).
6. **Error state** (PRD §11.4) when: point snaps nowhere within a sane radius (e.g. clicked the sea), fetch fails, or cell is unreachable-only. Copy per PRD.

### Map

- MapLibre GL with OneMap raster tiles (free, Singapore Open Data Licence, attribution required per OneMap terms).
- Home marker + boundary layer are the only overlays. Controls: search box (top), time slider (bottom, thumb-reachable), share button. Nothing else — the map is the product (PRD §15.2).
- Mobile-first layout; the slider is the primary control and stays visible.

---

## 6. Hosting & Deployment

| Piece | Where | Cost |
|---|---|---|
| Web app | Vercel Hobby — auto-deploy `main` to production, preview deploy per PR | Free |
| Grid data (~0.5–1 GB) | Cloudflare R2, public bucket, CORS `GET` from app origins | Free tier: 10 GB storage, **zero egress fees** |
| Data uploads | `pipeline/compress_cells.py`, then `pipeline/upload.py` from your machine | Free |

The web app reads the data base URL from `VITE_DATA_BASE_URL` (Vercel env var), so previews and production can point at the same `/v1/` data, and a future `/v2/` cutover is a one-variable change.

**Flags you asked to keep on record:**

1. **Vercel works precisely because the data never touches it.** Bundling ~1 GB into a Vercel deployment would blow Hobby-tier deployment limits and slow every deploy. The R2 split is load-bearing — keep it.
2. **The Python/Java pipeline never deploys anywhere.** It needs Java 21 + Python 3.12 on your machine and Vercel never sees it. There is no "run Python on Vercel" problem because nothing ever asks Vercel to run Python.
3. **Data artifacts stay out of git.** `pipeline/input/` and `pipeline/output/` are gitignored; reproducibility comes from pinned inputs + `config.py`, not committed binaries.
4. Vercel Hobby is licensed for **non-commercial** use — fine for this product as scoped in the PRD. Revisit only if it ever monetizes.

---

## 7. Engineering Workflow

Lightweight, solo-dev shaped:

- **Issue → branch → PR → merge to `main`.** Issues are milestone-sized (see §8), not micro-tasks. One concern per PR; small diffs.
- **CI on every PR** (GitHub Actions): `web/` — `tsc --noEmit`, `eslint`, `vite build`; `pipeline/` — `ruff check`. Vercel posts a preview URL on each PR.
- **Every PR is reviewed by Venu before merge.** Green CI is necessary but not sufficient — no auto-merge, and no one merges on his behalf. He reviews the diff and the Vercel preview, then merges himself (merge commit or rebase, never squash — §7 commits).
- `main` is always deployable; production deploys automatically on merge.

### Commits: strict Conventional Commits, small and frequent

Issues and PRs are coarse; **commits are the fine-grained history.** Commit at every self-contained step — a module that compiles, a test that passes, a config added — not once per PR.

- **Format (enforced):** `type(scope): imperative summary` per [Conventional Commits 1.0.0](https://www.conventionalcommits.org).
  - Types: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `ci`, `perf`.
  - Scopes match the repo layout: `pipeline`, `web`, `data`, `ci`, `docs` — e.g. `feat(web): snap tapped point to nearest land cell`, `feat(pipeline): pack matrix batches into per-origin .bin files`.
  - Breaking data-contract changes (anything that would bump `/v1/`) use `!`: `feat(data)!: add header block to .bin format`.
- **Enforcement, kept lightweight:** a `commit-msg` hook via a small validator (e.g. `commitlint` with the conventional config) wired up in M0, plus the same check in CI over the PR's commits. No emoji, no `wip`, no `misc fixes` — if a commit is hard to name with one type and scope, it's two commits.
- **Small means:** each commit builds/lints on its own and does one nameable thing. **Merge PRs with a merge commit or rebase — no squash**, otherwise the small-commit history is destroyed at the moment it becomes permanent.

---

## 8. Milestones (initial issue list)

Each milestone = one GitHub issue, done in order. M1 gates everything: it validates data quality before any large spend of compute or frontend effort.

- **M0 — Bootstrap.** `git init`, GitHub repo, monorepo scaffold (`pipeline/` via uv, `web/` via `create-vite`), `.gitignore`, CI workflow, commit-msg hook + CI check for Conventional Commits (§7), Vercel project connected. Deploys a placeholder page.
- **M1 — Pipeline spike (the go/no-go).** Coarse grid (~500 m), a handful of origins including your own home, end-to-end through `pack.py`. Render the 45-min result on any throwaway map and eyeball it against lived experience — especially around major interchanges (Jurong East, Dhoby Ghaut), where GTFS stop placement can make transfers look too fast. Fix data issues (e.g. `transfers.txt` minimums) *here*, cheaply.
- **M2 — Full data run.** Target resolution (`CELL_SIZE_M = 160`), full matrix in resumable batches, pack, precompress, R2 bucket setup, upload. Output: live `meta.json` + `cells/*.bin` on R2.
- **M3 — Core map experience.** MapView with OneMap tiles, tap-to-select home, snap + fetch + decode, time slider, boundary rendering. This is the PRD's core loop working end-to-end against real R2 data.
- **M4 — Location inputs + states.** OneMap search box (address/postal code), browser geolocation, empty state, error state, all PRD §10 copy.
- **M5 — Share + mobile polish.** URL state hydration, share button (copy link / native share sheet), mobile layout pass, walkthrough of PRD §16 success criteria.
- **M6 — Own GTFS feed.** The community feed proved structurally broken, invalidating M1/M2 outputs. Built our own feed from primary data, passed the structural gates, then re-ran the M1 eyeball spike and the M2 full matrix on it. The builder has since been extracted to [Vorld/singapore-gtfs](https://github.com/Vorld/singapore-gtfs) (§4); this repo consumes its releases.

Deferred by design (PRD §6): heatmap mode (the `.bin` grid already contains it — render with a color ramp later), comparison mode, everything else on the out-of-scope list.

---

## 9. Verification

- **Pipeline unit checks:** `grid.py` coordinate↔cell round-trip; `pack.py` pack→unpack identity; a known short trip (e.g. two adjacent MRT stations) lands in a plausible minute range.
- **M1 eyeball test** (the important one): does the 45-minute area from your own home match reality? Too generous → transfer times too optimistic; holes/artifacts → stop-linking or land-clipping bugs.
- **Web smoke test (manual, per PR preview):** select a known origin → boundary appears; drag slider → boundary grows/shrinks instantly with no network requests (check devtools); open the share URL in a private window → identical view; click the sea → error state with PRD copy.
- **`lib/` unit tests** (vitest): `grid.ts` snapping (including nearest-*land*-cell), `url.ts` round-trip, `contour.ts` on a tiny synthetic grid.
- **Final pass:** walk PRD §16 success criteria one by one on a phone.
