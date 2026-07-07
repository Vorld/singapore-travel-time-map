"""Pack matrix results into the data contract: per-origin .bin + meta.json.

Format per IMPLEMENTATION.md §3: cells/{cellId}.bin is rows*cols raw bytes,
byte i = median minutes to cell i, 255 = unreachable. meta.json carries the
grid definition and a land-cell bitmap so the client can snap without
failed fetches.
"""

import base64
import datetime
import json
import os
from pathlib import Path

import numpy as np
import pandas as pd

import config
from grid import Grid
from progress import expected_cell_bytes

OUTPUT_DIR = Path(__file__).parent / "output"


def _write_bytes_atomic(path: Path, data: bytes) -> None:
    tmp = path.with_name(f".{path.name}.{os.getpid()}.tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def pack_origin(grid: Grid, origin_id: int, matrix: pd.DataFrame) -> None:
    rows = matrix[matrix["from_id"] == origin_id]
    minutes = np.full(grid.rows * grid.cols, config.UNREACHABLE, dtype=np.uint8)
    reachable = rows.dropna(subset=["travel_time"])
    values = reachable["travel_time"].to_numpy().round().clip(0, config.UNREACHABLE - 1)
    minutes[reachable["to_id"].to_numpy(dtype=np.int64)] = values.astype(np.uint8)

    cells_dir = OUTPUT_DIR / "cells"
    cells_dir.mkdir(parents=True, exist_ok=True)
    data = minutes.tobytes()
    assert len(data) == expected_cell_bytes(grid)
    _write_bytes_atomic(cells_dir / f"{int(origin_id)}.bin", data)


def read_meta_valid(grid: Grid) -> np.ndarray:
    """Land-cell mask from output/meta.json, inverse of write_meta's bitmap."""
    meta_path = OUTPUT_DIR / "meta.json"
    if not meta_path.exists():
        raise FileNotFoundError(f"{meta_path} missing — run run.py --prepare-only first")
    meta = json.loads(meta_path.read_text())
    bits = np.unpackbits(np.frombuffer(base64.b64decode(meta["cells"]), dtype=np.uint8))
    return bits[: grid.rows * grid.cols].astype(bool)


def write_meta(grid: Grid, valid_cells: np.ndarray) -> None:
    """valid_cells: bool array, True where the cell is land/served (has data)."""
    bitmap = np.packbits(valid_cells.astype(np.uint8))
    meta = {
        "version": config.DATA_VERSION,
        "generatedAt": datetime.datetime.now(datetime.UTC).isoformat(timespec="seconds"),
        "grid": {
            "minLat": grid.min_lat,
            "minLng": grid.min_lng,
            "maxLat": grid.max_lat,
            "maxLng": grid.max_lng,
            "rows": grid.rows,
            "cols": grid.cols,
            "cellSizeMeters": grid.cell_size_m,
        },
        "cells": base64.b64encode(bitmap.tobytes()).decode(),
        "params": {
            "departureWindow": (
                f"weekday {config.DEPARTURE_START:%H:%M} "
                f"+{config.DEPARTURE_WINDOW_MINUTES}min"
            ),
            "percentile": config.PERCENTILE,
            "maxWalkMinutes": config.MAX_WALK_MINUTES,
            "walkSpeedKmh": config.WALK_SPEED_KMH,
            "busRuntimeMultiplier": config.BUS_RUNTIME_MULTIPLIER,
        },
    }
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    (OUTPUT_DIR / "meta.json").write_text(json.dumps(meta, indent=2))
