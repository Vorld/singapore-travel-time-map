import base64
import json
from pathlib import Path

import numpy as np
import pytest

import run_parallel


def write_meta(path, rows, cols, valid_ids):
    valid = np.zeros(rows * cols, dtype=np.uint8)
    valid[valid_ids] = 1
    meta = {
        "grid": {
            "rows": rows,
            "cols": cols,
            "cellSizeMeters": 160,
        },
        "cells": base64.b64encode(np.packbits(valid).tobytes()).decode(),
    }
    path.write_text(json.dumps(meta))


def test_load_valid_origin_ids_from_meta(tmp_path):
    meta_path = tmp_path / "meta.json"
    write_meta(meta_path, rows=2, cols=4, valid_ids=[0, 3, 7])

    grid, origin_ids = run_parallel.load_valid_origin_ids(meta_path)

    assert grid.rows == 2
    assert grid.cols == 4
    assert grid.cell_size_m == 160
    assert origin_ids == [0, 3, 7]


def test_shard_origin_ids_round_robin_without_duplicates():
    shards = run_parallel.shard_origin_ids([10, 11, 12, 13, 14], workers=3)

    assert shards == [[10, 13], [11, 14], [12]]
    assert sorted(origin_id for shard in shards for origin_id in shard) == [10, 11, 12, 13, 14]


def test_remaining_origin_ids_skips_only_complete_files(tmp_path, monkeypatch):
    monkeypatch.setattr(run_parallel.pack, "OUTPUT_DIR", tmp_path)
    cells = tmp_path / "cells"
    cells.mkdir()
    grid = run_parallel.MetaGrid(rows=2, cols=3, cell_size_m=160)
    (cells / "1.bin").write_bytes(b"x" * grid.expected_cell_bytes)
    (cells / "2.bin").write_bytes(b"x" * (grid.expected_cell_bytes - 1))

    remaining, completed_count = run_parallel.remaining_origin_ids([1, 2, 3], grid, False)

    assert completed_count == 1
    assert remaining == [2, 3]


def test_validate_meta_grid_exits_on_mismatch():
    meta_grid = run_parallel.MetaGrid(rows=187, cols=313, cell_size_m=160)
    requested_grid = run_parallel.MetaGrid(rows=249, cols=417, cell_size_m=120)

    with pytest.raises(SystemExit) as exc:
        run_parallel.validate_meta_grid(meta_grid, requested_grid, Path("output/meta.json"))

    assert "output/meta.json is for 160m" in str(exc.value)
    assert "expects 120m" in str(exc.value)
