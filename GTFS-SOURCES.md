# Building our own Singapore GTFS — sources, data, and gaps

**Status:** built and validated. `pipeline/gtfs/` turns `data/raw/` into
`pipeline/input/singapore-gtfs.zip` (`uv run python -m gtfs.build`); all structural gates
pass, r5 loads the feed, and routing the 150 held-out SimplyGo pairs lands at median +4 min
vs SimplyGo (p10 +0, p90 +7 — the offset is r5's honest initial wait + street access).
Sources below were verified live on 2026-07-06 unless noted.

## Why

The community feed we started with (`thecrapone/singapore-gtfs-2026`) is structurally broken:
interchange stations exist in `stops.txt` but appear in **zero** `stop_times.txt` rows (no train
ever stops at Jurong East, Dhoby Ghaut, City Hall, Raffles Place, Bishan, …), so rail-to-rail
transfers are impossible in the routed network. All three LRT systems have routes but no trips.
There is no `transfers.txt`. Schedules are synthetic (flat 3 min between every station pair,
flat ~6 min headway). Any isochrone computed from it systematically understates reach around
MRT hubs and is not trustworthy.

**Decision:** build our own feed directly from primary data (LTA, operators, government sources).
No intermediate GitHub projects — every field must trace to an official source or an explicitly
documented model/assumption of ours. Hand-curated data is acceptable when it is vendored into
this repo and documented row-by-row.

## What a complete feed needs

Files r5 (our router) consumes, and where each comes from:

| GTFS file | Required? | Source / method | Status |
|---|---|---|---|
| `agency.txt` | yes | Static, written by us (LTA, SMRT, SBST + bus operators) | trivial |
| `stops.txt` (rail) | yes | DataMall *Train Station* shapefile (coords) + *Train Station Codes* XLS. Interchanges modeled as `parent_station` + one child stop per line | ready |
| `stops.txt` (bus) | yes | DataMall `BusStops` API (code, name, lat/lon) | ready |
| `routes.txt` (rail) | yes | Static line list (10 MRT/LRT lines), written by us | trivial |
| `routes.txt` (bus) | yes | DataMall `BusServices` API | ready |
| `trips.txt` + `frequencies.txt` | yes | Synthesized from headways (LTA map fragments); fixed 05:30–23:30 span. **Decision (Venu):** average headways are good enough; peak/off-peak averaged out | ready |
| `stop_times.txt` (rail) | yes | Inter-station run times from SimplyGo profiles + adjacent pairs, sanity-checked (sole source — see §3) | ready, needs build |
| `stop_times.txt` (bus) | yes | **Modeled**: cumulative distances from DataMall `BusRoutes` + a speed model of ours | gap — see below |
| `calendar.txt` | yes | Weekday / Sat / Sun-PH day types straight from the LTA map tables | trivial |
| `transfers.txt` | for correct interchanges | Vendored transfer-time sheet (below) + our fill-ins | ready, needs vetting |
| `feed_info.txt` | recommended | Static, ours | trivial |
| `shapes.txt` | no (r5 ignores for routing) | Skip for now; DataMall rail geometry exists if ever wanted | skipped |
| `pathways.txt` / `levels.txt` | no (r5 doesn't use) | Skipped — `transfers.txt` carries the interchange cost | skipped |

## Verified sources

### 1. LTA DataMall (API key required) — bus network + rail geometry

- **`BusStops`, `BusRoutes`, `BusServices` APIs** — all bus stops with coordinates; per-service
  stop sequence with cumulative distance and per-stop first/last bus; per-service frequency
  ranges for four time bands (AM/PM peak, AM/PM off-peak). API User Guide v6.8 (Apr 2026).
- **Static datasets** (no key): *Train Station* shapefile (Mar 2026), *Train Station Exit Point*
  shapefile (Jul 2026), *Train Station Codes and Chinese Names* XLS, *Train Line Codes* XLSX.
  https://datamall.lta.gov.sg/content/datamall/en/static-data.html

### 2. LTA train map fragments — frequencies, first/last train, peak periods (all lines)

The map at `lta.gov.sg/content/ltagov/en/map/train.html` is a JS shell over **static HTML
fragments** — no browser automation needed:

- Index: `https://www.lta.gov.sg/map/mrt/index.xml` — 183 stations; interchanges use combined
  codes (`EW24-NS1`).
- Per station: `https://www.lta.gov.sg/map/mrt/{LINE}/{CODE}.html` — for **each direction**:
  first train (Mon–Fri / Sat / Sun-PH), last train, peak & off-peak frequency, and the peak
  period definitions.

Covers every MRT and LRT line uniformly, including SBST-operated ones — so we never need to
scrape SBS Transit's site (much of their data is images anyway).

### 3. SimplyGo travel guide — official station-to-station travel times (all lines incl. LRT)

`POST https://travelguide.simplygo.com.sg/MRT/PartialFareSearch` with form fields
`BoardingStation=<id>&AlightingStation=<id>` returns HTML containing fares and
**"Estimated Travel Time"** in whole minutes. The numeric station IDs come from the `<select>`
options at `https://travelguide.simplygo.com.sg/MRT` (184 stations, includes all 39 LRT stops).

Verified examples: Hougang→Kovan = 2 min; Bukit Panjang→Fajar (LRT) = 4 min;
Admiralty→Aljunied = 42 min.

**Method for run times** (revised after extraction): **adjacent pairs are the primary hop
source** — all ~460 came back complete and direction-symmetric within 1 min. Terminus
profiles turned out unusable as a derivation source because SimplyGo's router legitimately
switches to faster parallel lines for far pairs (and CC is now a closed loop, so its profiles
wrap); they serve only as cross-checks on monotonic segments. Whole-minute rounding: hops
range 0–8 min (0 = sub-minute, e.g. Little India→Rochor; 7 = genuine long gaps like
Expo→Changi Airport); the builder should floor 0-min hops at ~45 s. Checks live in
`scripts/extract/check_simplygo.py`.

**Decision (Venu, 2026-07-06):** SimplyGo is the *sole* source for rail run times.
First-train differencing is dropped (first trains launch from multiple points along a line,
making it fiddly). Sanity checks replace it: profiles monotonically increasing along each
line, per-hop times within 1–4 min (MRT) / 1–2 min (LRT), and line end-to-end totals matching
the handful of published journey times. Service span is fixed at 05:30–23:30 for all lines —
with averaged frequencies, exact first/last times don't affect a typical-daytime isochrone
(the archived LTA fragments hold the real spans if ever needed).

### 4. Interchange transfer times — vendored community measurements

Google Sheet found by Venu (public):
`https://docs.google.com/spreadsheets/d/1e-Tuf6rHBFsgsuFN7XqbFL8ec_vdRjQw`
(`/export?format=xlsx` works headlessly).

- **"Timing" sheet:** 72 directional rows — station, from-line/code, to-line/code, transfer
  time in seconds. E.g. Jurong East NS↔EW cross-platform 10 s; Woodlands NSL→TEL 260 s.
- **"Extra remarks" sheet:** platform-level nuance (City Hall same-level 10 s vs cross-level
  50 s; Bishan per-platform splits).

This is measured field data, not official — consistent with our primary-data rule only if we
**vendor it as a CSV in this repo** with attribution and treat it as our own curated table.
Vendored as `data/raw/transfers/timing.csv` (70 rows), **normalized at extraction** so the
builder sees only current codes: CE1/CE2 → CC34/CC33 (Circle Line loop-closure renumbering),
and the two Tanah Merah "CG" rows dropped (10 s cross-platform to the Changi branch, which
shares stop EW4 in our feed — the transfer is implicit). Every remaining code verified
against the current network. Marina Bay and Bayfront have full directed-pair coverage.

**Decision (Venu, 2026-07-06):** no buffer — the measured walk times go into
`transfers.txt` `min_transfer_time` as-is; the data is taken to be high quality.

## Gaps and modeling we own

1. **Bus run times** — nobody publishes bus timetables in Singapore, but `BusRoutes` carries
   per-stop **first-bus times**, and the first departure is a single vehicle passing every
   stop — so differencing along the route gives *measured* scheduled run times (the
   first-train trick, valid here because one bus starts at one terminal).
   - **Primary:** use the `WD_FirstBus` cumulative timeline directly as the trip's relative
     `stop_times` (464/783 route-directions have fully monotonic chains; segments of the
     rest are recoverable by breaking at decreases, which mark short-working trips).
   - **Fallback** for broken segments/missing times: a distance-dependent speed curve fitted
     from the ~24k measured hops (median 15 km/h for ≤1 km hops, 31 km/h for >3 km hops —
     express/highway stretches are captured automatically, no service classification needed).
   - No flat-speed assumption anywhere. Caveat: first buses run ~05:00, so these times are
     free-flow schedules (with LTA's built-in padding); if daytime isochrones look too
     generous along bus corridors, a peak slowdown factor is the knob — but start without.
   Waiting cost comes separately from averaged `BusServices` headways.
2. **Whole-minute granularity** on SimplyGo times — mitigated by cumulative-profile scraping.
3. **Station ID concordance** — we must build one mapping table joining LTA station codes
   (`NS1`), combined map codes (`EW24-NS1`), SimplyGo numeric IDs (`306`), and shapefile
   station names. Small, but everything keys off it.
4. **Public holidays** — dropped (decision, 2026-07-06). Sun/PH share a schedule and the map
   targets a typical weekday; no `calendar_dates.txt`.
5. **Scrape once, never again** — all raw responses are committed under `data/raw/` (below);
   the feed builder works exclusively from those files and never touches the network.

## Extracted data (`data/raw/`)

Extraction scripts live in `scripts/extract/` (one per source, rerunnable but not expected to
be rerun). Extracted 2026-07-06:

| Path | Contents |
|---|---|
| `lta-map/index.xml` + `{LINE}/{CODE}.html` | 182 raw station fragments (first/last train, frequencies, peak periods). `MISSING.txt`: DT36 listed in the index but 404s (unopened DTL extension) |
| `simplygo/stations.csv` | SimplyGo numeric ID ↔ station name ↔ station codes (the concordance seed) |
| `simplygo/travel_times.csv` | Station-pair travel times (1,175): per-line terminus profiles from both ends, all adjacent pairs both directions, all pairs within LRT petals/branches, + 150 random cross-line validation pairs |
| `simplygo/raw_html.tar.gz` | Every raw response, re-parseable without re-scraping |
| `transfers/transfer_times.xlsx` + `timing.csv` + `remarks.txt` | Vendored interchange transfer sheet (70 directional rows after normalization + 34 remarks); xlsx preserves the original |
| `datamall-static/*.zip` | Train Station, Train Station Exit, Station Codes/Chinese Names, Bus Stop Location shapefiles (keyless downloads) |
| `datamall-bus/*.csv` | Full `BusStops` (5,205), `BusRoutes` (26,799), `BusServices` (796) API dumps; referential integrity verified |

Extraction is **complete** — the builder needs nothing further from the network.

## Validation gates (the checks the old feed would have failed)

Run on every generated feed, in CI:

1. MobilityData `gtfs-validator` — zero errors.
2. **Every stop in `stops.txt` is served** by ≥1 trip (the old feed had 71 unserved rail stops).
3. **Every route has trips** (old feed: all 3 LRT lines had none).
4. **Every interchange is crossable**: for each multi-line station, a rail→rail transfer exists
   in `transfers.txt` and both child stops are served.
5. Spot-check journey times end-to-end against SimplyGo for ~20 known pairs (±20%).
6. Eyeball test (M1): 45-min isochrone from home matches lived experience, especially around
   Jurong East and Dhoby Ghaut.
