# Raw extracted data — do not re-scrape

One-time extraction of every primary source needed for the rail half of our
GTFS feed, pulled 2026-07-06 by the scripts in `scripts/extract/`. The feed
builder works exclusively from these files and never touches the network.
Full source documentation and method decisions: `GTFS-SOURCES.md` (repo root).

| Folder | Source | Contents |
|---|---|---|
| `lta-map/` | lta.gov.sg train map fragments | `index.xml` + 182 per-station HTML files: per-direction first/last train, peak & off-peak headways, peak periods. `MISSING.txt`: DT36 listed in index but unopened (404) |
| `simplygo/` | travelguide.simplygo.com.sg fare/time lookup | `stations.csv` (numeric ID ↔ name ↔ station codes), `travel_times.csv` (1,171 station-pair times, whole minutes), `raw_html.tar.gz` (every response, re-parseable offline) |
| `transfers/` | Public Google Sheet of measured interchange walk times (see GTFS-SOURCES.md for link) | `transfer_times.xlsx` (original), `timing.csv` (70 directional rows, **normalized**: CE1/CE2→CC34/CC33, Tanah Merah CG-platform rows dropped), `remarks.txt` (34 platform-level notes) |
| `datamall-static/` | LTA DataMall static datasets (keyless) | Train station, station exit, station codes/Chinese names, bus stop location shapefiles |
| `datamall-bus/` | LTA DataMall APIs (key in `.env`), dumped 2026-07-06 | `BusStops.csv` (5,205), `BusRoutes.csv` (26,799 rows with cumulative `Distance` per stop), `BusServices.csv` (796, with per-band frequency ranges). Referential integrity verified: all route stops exist in BusStops, all services present in both files |

This folder is complete — every input the GTFS builder needs is here.
