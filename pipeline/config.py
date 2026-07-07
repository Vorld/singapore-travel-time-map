"""All pipeline knobs. Nothing elsewhere in the pipeline hardcodes a parameter.

Values per IMPLEMENTATION.md §4. Changing resolution or the departure window
means editing this file and re-running the pipeline — nothing else.
"""

from datetime import date, time

# --- Grid ---
# Bounding box covering all of mainland Singapore + Sentosa (EPSG:4326).
# The grid is linear in lat/lng within this box; the web app replicates the
# same cell math from meta.json (IMPLEMENTATION.md §3).
GRID_MIN_LAT = 1.205
GRID_MIN_LNG = 103.60
GRID_MAX_LAT = 1.475
GRID_MAX_LNG = 104.05

CELL_SIZE_M = 100

# --- Departure sampling ---
DEPARTURE_DATE = date(2026, 7, 21)  # a plain mid-week Tuesday, no holidays
DEPARTURE_START = time(7, 30)
DEPARTURE_WINDOW_MINUTES = 30  # sampled every minute
PERCENTILE = 50

# --- Trip limits ---
MAX_TRIP_MINUTES = 150
# r5 applies the walk cap to ALL walking, including walk-only trips — a low
# value truncates the pure-walk area around home. Kept equal to the trip cap
# so it never binds; lower deliberately (and re-run) if we ever want to model
# a walk-tolerance limit.
MAX_WALK_MINUTES = MAX_TRIP_MINUTES
WALK_SPEED_KMH = 4.8

# --- GTFS bus runtime calibration ---
# DataMall first-bus timelines are early-morning schedules. Inflate bus
# in-vehicle hop times slightly so the GTFS better represents typical daytime
# traffic while leaving waits, transfers, rail, and walking unchanged.
BUS_RUNTIME_MULTIPLIER = 1.05

# --- Data contract (IMPLEMENTATION.md §3) ---
DATA_VERSION = 1
UNREACHABLE = 255
