import pytest

from grid import make_grid


def test_cell_id_round_trip():
    grid = make_grid(500)
    for cell_id in [0, 1, grid.cols, grid.rows * grid.cols - 1, 12345 % (grid.rows * grid.cols)]:
        lat, lng = grid.centroid(cell_id)
        assert grid.cell_id_at(lat, lng) == cell_id


def test_cell_size_close_to_requested():
    grid = make_grid(500)
    lat_m = grid.lat_step * 110_574
    assert lat_m == pytest.approx(500, rel=0.05)


def test_outside_bounds_raises():
    grid = make_grid(500)
    with pytest.raises(ValueError):
        grid.cell_id_at(0.0, 100.0)  # Sumatra, not Singapore
