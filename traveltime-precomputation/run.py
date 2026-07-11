"""Pipeline orchestrator: grid → network → matrix (batched) → pack.

Full run (resumable — rerun to continue after an interruption):
    uv run python run.py
Benchmark (first 96 origins, then extrapolates; the full run resumes past them):
    uv run python run.py --max-origins 96
M1 spike:
    uv run python run.py --cell-size 500 --spike-origins
"""

import argparse
import sys
import time
from pathlib import Path

import numpy as np

import config
import pack
import progress
from grid import centroids_gdf, make_grid
from matrix import compute_matrix
from network import build_network

# Well-known spots spread across the island (name: lat, lng). Used as the M1
# spike origins, and to derive the land mask for full runs.
SPIKE_ORIGINS = {
    "raffles-place": (1.2840, 103.8515),
    "orchard": (1.3040, 103.8320),
    "jurong-east": (1.3330, 103.7422),
    "bedok": (1.3240, 103.9300),
    "punggol": (1.4053, 103.9024),
    "woodlands": (1.4370, 103.7865),
}

BATCH_SIZE = 500


def land_mask(network, grid, destinations) -> np.ndarray:
    """True for cells reachable from any spike origin within MAX_TRIP_MINUTES.

    This is the product's definition of a valid cell: on the street/transit
    network and connected to the rest of Singapore. Sea cells and offshore
    islands without transit (e.g. Pulau Ubin) drop out; they would otherwise
    waste ~half the compute and storage on empty results.
    """
    origin_ids = [grid.cell_id_at(lat, lng) for lat, lng in SPIKE_ORIGINS.values()]
    origins = destinations[destinations["id"].isin(origin_ids)]
    result = compute_matrix(network, origins, destinations)
    valid = np.zeros(grid.rows * grid.cols, dtype=bool)
    reached = result.dropna(subset=["travel_time"])
    valid[np.unique(reached["to_id"].to_numpy(dtype=np.int64))] = True
    return valid


def remaining_origins(origins, grid, no_resume: bool):
    if no_resume:
        return origins

    done_ids = progress.completed_origin_ids(
        pack.OUTPUT_DIR,
        origins["id"],
        progress.expected_cell_bytes(grid),
    )
    if done_ids:
        origins = origins[~origins["id"].isin(done_ids)]
        print(f"resume: {len(done_ids)} complete origins already packed, {len(origins)} to go")
    return origins


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--cell-size", type=int, default=config.CELL_SIZE_M)
    parser.add_argument(
        "--spike-origins",
        action="store_true",
        help=f"only the {len(SPIKE_ORIGINS)} well-known origins instead of every land cell",
    )
    parser.add_argument("--max-origins", type=int, help="stop after N origins (benchmarking)")
    parser.add_argument(
        "--no-resume", action="store_true", help="recompute origins that already have a .bin"
    )
    parser.add_argument("--origin-ids-file", type=Path, help="process only these origin IDs")
    parser.add_argument("--batch-size", type=int, default=BATCH_SIZE)
    parser.add_argument(
        "--prepare-only",
        action="store_true",
        help="derive/write meta.json, then exit without packing origins",
    )
    parser.add_argument(
        "--max-memory",
        help="JVM heap limit parsed by r5py, e.g. 3G or 80%%",
    )
    args = parser.parse_args()
    if args.batch_size < 1:
        parser.error("--batch-size must be at least 1")
    if args.prepare_only and args.origin_ids_file:
        parser.error("--prepare-only cannot be combined with --origin-ids-file")
    if args.prepare_only and args.spike_origins:
        parser.error("--prepare-only cannot be combined with --spike-origins")

    grid = make_grid(args.cell_size)
    destinations = centroids_gdf(grid)
    print(f"grid: {grid.rows}x{grid.cols} = {len(destinations)} cells @ {grid.cell_size_m}m")

    worker_mode = args.origin_ids_file is not None
    if worker_mode:
        origin_ids = progress.read_origin_ids(args.origin_ids_file)
        requested_ids = set(origin_ids)
        origins = destinations[destinations["id"].isin(requested_ids)]
        missing_ids = requested_ids - set(origins["id"])
        if missing_ids:
            sample = ", ".join(str(i) for i in sorted(missing_ids)[:5])
            sys.exit(f"origin IDs outside grid: {sample}")
        print(f"origin shard: {len(requested_ids)} requested IDs")
        valid = pack.read_meta_valid(grid)  # run_parallel prepares meta.json up front
    else:
        print("building network (parses OSM + GTFS, takes a few minutes)…", flush=True)
        network = build_network()
        if args.spike_origins:
            origin_ids = [grid.cell_id_at(lat, lng) for lat, lng in SPIKE_ORIGINS.values()]
            for name, cell_id in zip(SPIKE_ORIGINS, origin_ids):
                print(f"  origin {name} -> cell {cell_id}")
            valid = None  # derived from results below
        else:
            print("deriving land mask…", flush=True)
            valid = land_mask(network, grid, destinations)
            origin_ids = np.flatnonzero(valid).tolist()
            print(f"  {len(origin_ids)} land cells of {len(destinations)}")
            pack.write_meta(grid, valid)  # written up front so partial output is usable
            if args.prepare_only:
                print("prepared: output/meta.json")
                return
        origins = destinations[destinations["id"].isin(origin_ids)]

    origins = remaining_origins(origins, grid, args.no_resume)
    if args.max_origins:
        origins = origins.head(args.max_origins)
    if origins.empty:
        print("done: no missing origins")
        return

    if worker_mode:
        print("building network (parses OSM + GTFS, takes a few minutes)…", flush=True)
        network = build_network()

    # Route only to land cells (~half the grid is sea, and r5's propagation
    # cost scales with destination count). pack_origin fills unrouted cells
    # with UNREACHABLE, so the .bin output is unchanged. Spike runs have no
    # mask yet and keep the full grid.
    route_destinations = destinations if valid is None else destinations[valid]

    spike_valid = np.zeros(grid.rows * grid.cols, dtype=bool)
    started = time.time()
    for batch_start in range(0, len(origins), args.batch_size):
        batch = origins.iloc[batch_start : batch_start + args.batch_size]
        result = compute_matrix(network, batch, route_destinations)
        reached = result.dropna(subset=["travel_time"])
        spike_valid[np.unique(reached["to_id"].to_numpy(dtype=np.int64))] = True
        for origin_id in batch["id"]:
            pack.pack_origin(grid, origin_id, result)
        done = batch_start + len(batch)
        elapsed = time.time() - started
        eta = elapsed / done * (len(origins) - done)
        print(
            f"  {done}/{len(origins)} origins packed "
            f"({elapsed / 60:.1f} min elapsed, ~{eta / 60:.0f} min left)",
            flush=True,
        )

    if worker_mode:
        print(f"done: cells/*.bin ({len(origins)} new)")
    else:
        pack.write_meta(grid, valid if valid is not None else spike_valid)
        print(f"done: output/meta.json + cells/*.bin ({len(origins)} new)")


if __name__ == "__main__":
    sys.exit(main())
