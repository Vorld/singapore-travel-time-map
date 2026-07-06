"""Square grid over the Singapore bounding box.

The grid is linear in lat/lng: cell (row, col) spans equal degree steps, sized
so a step is ~CELL_SIZE_M metres. Singapore is small and near the equator, so
the metre error across the box is negligible. The web app rebuilds the same
mapping from meta.json alone.

cellId = row * cols + col; row 0 = south, col 0 = west.
"""

import math
from dataclasses import dataclass

import geopandas as gpd
from shapely.geometry import Point

import config

_M_PER_DEG_LAT = 110_574
_M_PER_DEG_LNG = 111_320 * math.cos(math.radians((config.GRID_MIN_LAT + config.GRID_MAX_LAT) / 2))


@dataclass(frozen=True)
class Grid:
    min_lat: float
    min_lng: float
    max_lat: float
    max_lng: float
    rows: int
    cols: int
    cell_size_m: int

    @property
    def lat_step(self) -> float:
        return (self.max_lat - self.min_lat) / self.rows

    @property
    def lng_step(self) -> float:
        return (self.max_lng - self.min_lng) / self.cols

    def centroid(self, cell_id: int) -> tuple[float, float]:
        row, col = divmod(cell_id, self.cols)
        return (
            self.min_lat + (row + 0.5) * self.lat_step,
            self.min_lng + (col + 0.5) * self.lng_step,
        )

    def cell_id_at(self, lat: float, lng: float) -> int:
        """Cell containing the point. Raises ValueError outside the box."""
        if not (self.min_lat <= lat < self.max_lat and self.min_lng <= lng < self.max_lng):
            raise ValueError(f"({lat}, {lng}) outside grid bounds")
        row = int((lat - self.min_lat) / self.lat_step)
        col = int((lng - self.min_lng) / self.lng_step)
        return row * self.cols + col


def make_grid(cell_size_m: int = config.CELL_SIZE_M) -> Grid:
    height_m = (config.GRID_MAX_LAT - config.GRID_MIN_LAT) * _M_PER_DEG_LAT
    width_m = (config.GRID_MAX_LNG - config.GRID_MIN_LNG) * _M_PER_DEG_LNG
    return Grid(
        min_lat=config.GRID_MIN_LAT,
        min_lng=config.GRID_MIN_LNG,
        max_lat=config.GRID_MAX_LAT,
        max_lng=config.GRID_MAX_LNG,
        rows=round(height_m / cell_size_m),
        cols=round(width_m / cell_size_m),
        cell_size_m=cell_size_m,
    )


def centroids_gdf(grid: Grid) -> gpd.GeoDataFrame:
    """All cell centroids as a GeoDataFrame with an `id` column, for r5py."""
    ids = range(grid.rows * grid.cols)
    points = [Point(lng, lat) for lat, lng in (grid.centroid(i) for i in ids)]
    return gpd.GeoDataFrame({"id": list(ids)}, geometry=points, crs="EPSG:4326")
