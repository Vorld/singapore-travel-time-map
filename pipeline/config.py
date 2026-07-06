"""All pipeline knobs. Nothing elsewhere in the pipeline hardcodes a parameter.

Values per IMPLEMENTATION.md §4. Changing resolution or the departure window
means editing this file and re-running the pipeline — nothing else.
"""

from datetime import date, time

# --- Grid ---
CELL_SIZE_M = 160

# --- Departure sampling ---
DEPARTURE_DATE = date(2026, 7, 21)  # a plain mid-week Tuesday, no holidays
DEPARTURE_START = time(7, 30)
DEPARTURE_WINDOW_MINUTES = 60  # sampled every minute
PERCENTILE = 50

# --- Trip limits ---
MAX_TRIP_MINUTES = 180
MAX_WALK_MINUTES = 15
WALK_SPEED_KMH = 4.8

# --- Data contract (IMPLEMENTATION.md §3) ---
DATA_VERSION = 1
UNREACHABLE = 255
