"""Checkpoint helpers for resumable per-origin precomputation output."""

from collections.abc import Iterable
from pathlib import Path

from grid import Grid


def expected_cell_bytes(grid: Grid) -> int:
    """The exact size of one packed origin file."""
    return grid.rows * grid.cols


def cell_path(output_dir: Path, origin_id: int) -> Path:
    return output_dir / "cells" / f"{int(origin_id)}.bin"


def is_complete_cell(output_dir: Path, origin_id: int, expected_bytes: int) -> bool:
    path = cell_path(output_dir, origin_id)
    try:
        return path.stat().st_size == expected_bytes
    except FileNotFoundError:
        return False


def completed_origin_ids(
    output_dir: Path, origin_ids: Iterable[int], expected_bytes: int
) -> set[int]:
    return {
        int(origin_id)
        for origin_id in origin_ids
        if is_complete_cell(output_dir, int(origin_id), expected_bytes)
    }


def read_origin_ids(path: Path) -> list[int]:
    """Read newline- or comma-separated integer origin IDs."""
    ids: list[int] = []
    text = path.read_text().replace(",", "\n")
    for line_no, raw in enumerate(text.splitlines(), 1):
        value = raw.strip()
        if not value or value.startswith("#"):
            continue
        try:
            ids.append(int(value))
        except ValueError as exc:
            raise ValueError(f"{path}:{line_no}: invalid origin id {value!r}") from exc
    return ids
