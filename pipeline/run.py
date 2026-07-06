"""Pipeline orchestrator: grid → network → matrix (batched) → pack.

Full run:      uv run python run.py
M1 spike:      uv run python run.py --cell-size 500 --spike-origins
"""

import argparse
import sys
import time

import numpy as np

import config
import pack
from grid import centroids_gdf, make_grid
from matrix import compute_matrix
from network import build_network

# Well-known spots for the M1 eyeball test (name: lat, lng).
SPIKE_ORIGINS = {
    "raffles-place": (1.2840, 103.8515),
    "orchard": (1.3040, 103.8320),
    "jurong-east": (1.3330, 103.7422),
    "bedok": (1.3240, 103.9300),
    "punggol": (1.4053, 103.9024),
    "woodlands": (1.4370, 103.7865),
}

BATCH_SIZE = 500


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--cell-size", type=int, default=config.CELL_SIZE_M)
    parser.add_argument(
        "--spike-origins",
        action="store_true",
        help=f"only the {len(SPIKE_ORIGINS)} well-known origins instead of every cell",
    )
    args = parser.parse_args()

    grid = make_grid(args.cell_size)
    destinations = centroids_gdf(grid)
    print(f"grid: {grid.rows}x{grid.cols} = {len(destinations)} cells @ {grid.cell_size_m}m")

    if args.spike_origins:
        origin_ids = [grid.cell_id_at(lat, lng) for lat, lng in SPIKE_ORIGINS.values()]
        for name, cell_id in zip(SPIKE_ORIGINS, origin_ids):
            print(f"  origin {name} -> cell {cell_id}")
    else:
        origin_ids = list(range(grid.rows * grid.cols))
    origins = destinations[destinations["id"].isin(origin_ids)]

    print("building network (first run parses OSM + GTFS, takes a few minutes)…")
    network = build_network()

    valid = np.zeros(grid.rows * grid.cols, dtype=bool)
    started = time.time()
    for batch_start in range(0, len(origins), BATCH_SIZE):
        batch = origins.iloc[batch_start : batch_start + BATCH_SIZE]
        result = compute_matrix(network, batch, destinations)
        reachable = result.dropna(subset=["travel_time"])
        valid[np.unique(reachable["to_id"].to_numpy(dtype=np.int64))] = True
        for origin_id in batch["id"]:
            pack.pack_origin(grid, origin_id, result)
        done = batch_start + len(batch)
        elapsed = time.time() - started
        print(f"  {done}/{len(origins)} origins packed ({elapsed:.0f}s elapsed)", flush=True)

    pack.write_meta(grid, valid)
    print(f"done: output/meta.json + {len(origins)} files in output/cells/")


if __name__ == "__main__":
    sys.exit(main())
