from pathlib import Path

import progress
from grid import make_grid


def test_completed_origin_ids_requires_exact_size(tmp_path):
    grid = make_grid(5000)
    expected = progress.expected_cell_bytes(grid)
    cells = tmp_path / "cells"
    cells.mkdir()
    (cells / "1.bin").write_bytes(b"x" * expected)
    (cells / "2.bin").write_bytes(b"x" * (expected - 1))

    assert progress.completed_origin_ids(tmp_path, [1, 2, 3], expected) == {1}


def test_read_origin_ids_accepts_lines_commas_and_comments(tmp_path):
    path = tmp_path / "ids.txt"
    path.write_text("1\n2,3\n\n# skip\n4\n")

    assert progress.read_origin_ids(path) == [1, 2, 3, 4]


def test_read_origin_ids_reports_bad_values(tmp_path):
    path = tmp_path / "ids.txt"
    path.write_text("1\nbad\n")

    try:
        progress.read_origin_ids(path)
    except ValueError as exc:
        assert f"{Path(path)}:2" in str(exc)
    else:
        raise AssertionError("expected invalid origin id to raise")
