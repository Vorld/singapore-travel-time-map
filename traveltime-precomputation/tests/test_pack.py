import json

import numpy as np
import pandas as pd

import config
import pack
from grid import make_grid


def test_pack_unpack_identity(tmp_path, monkeypatch):
    monkeypatch.setattr(pack, "OUTPUT_DIR", tmp_path)
    grid = make_grid(5000)  # tiny grid for speed
    n = grid.rows * grid.cols

    rng = np.random.default_rng(42)
    times = rng.integers(0, config.MAX_TRIP_MINUTES, n).astype(float)
    times[::7] = np.nan  # some unreachable cells
    matrix = pd.DataFrame({"from_id": 3, "to_id": np.arange(n), "travel_time": times})

    pack.pack_origin(grid, 3, matrix)
    output_path = tmp_path / "cells" / "3.bin"
    unpacked = np.frombuffer(output_path.read_bytes(), np.uint8)

    assert output_path.stat().st_size == n
    assert not list((tmp_path / "cells").glob("*.tmp"))
    assert len(unpacked) == n
    nan_mask = np.isnan(times)
    assert (unpacked[nan_mask] == config.UNREACHABLE).all()
    assert (unpacked[~nan_mask] == times[~nan_mask].round()).all()


def test_meta_grid_and_bitmap(tmp_path, monkeypatch):
    monkeypatch.setattr(pack, "OUTPUT_DIR", tmp_path)
    grid = make_grid(5000)
    n = grid.rows * grid.cols
    valid = np.zeros(n, dtype=bool)
    valid[[0, 5, n - 1]] = True

    pack.write_meta(grid, valid)
    meta = json.loads((tmp_path / "meta.json").read_text())

    assert meta["grid"]["rows"] == grid.rows
    assert meta["grid"]["cols"] == grid.cols
    import base64

    bits = np.unpackbits(np.frombuffer(base64.b64decode(meta["cells"]), np.uint8))[:n]
    assert (bits.astype(bool) == valid).all()


def test_read_meta_valid_roundtrip(tmp_path, monkeypatch):
    monkeypatch.setattr(pack, "OUTPUT_DIR", tmp_path)
    grid = make_grid(5000)
    n = grid.rows * grid.cols
    valid = np.zeros(n, dtype=bool)
    valid[[1, 4, n - 2]] = True

    pack.write_meta(grid, valid)
    assert (pack.read_meta_valid(grid) == valid).all()
