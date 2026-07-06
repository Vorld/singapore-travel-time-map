# One-time data extraction scripts

Populate `data/raw/` from primary sources (see `GTFS-SOURCES.md`). Already run
(2026-07-06); rerunnable but not expected to be — the raw data is committed
precisely so we never scrape again.

Run any script with `uv run --with requests,openpyxl python scripts/extract/<name>.py`.

| Script | Fetches | Notes |
|---|---|---|
| `extract_lta_map.py` | LTA train map station fragments | Skips already-downloaded files; 404s recorded in `MISSING.txt` |
| `extract_simplygo.py` | SimplyGo station-pair travel times | ~1,170 POSTs at 4/s: per-line terminus profiles, all adjacent pairs both ways, all pairs in LRT petals/branches, 150 random cross-line validation pairs |
| `extract_transfers.py` | Interchange transfer-time Google Sheet | Normalizes codes to the current network (CE→CC renames, CG rows dropped) — xlsx keeps the original |
| `extract_datamall_static.py` | DataMall geospatial zips | Keyless static downloads |
| `extract_datamall_bus.py` | DataMall bus APIs (BusStops/BusRoutes/BusServices) | Needs `DATAMALL_ACCOUNT_KEY` in `.env`; pages 500 records per call |
| `check_simplygo.py` | — (validation only) | Sanity gates on the extracted travel times: hop ranges, direction symmetry, profile monotonicity (info-level; see docstring) |
