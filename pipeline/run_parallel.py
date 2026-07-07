"""Launch multiple resumable run.py workers over disjoint origin shards."""

from __future__ import annotations

import argparse
import base64
import json
import os
import shlex
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path

import numpy as np

import config
import pack
import progress
from grid import make_grid

PIPELINE_DIR = Path(__file__).parent
DEFAULT_WORKERS = min(8, os.cpu_count() or 1)


@dataclass(frozen=True)
class MetaGrid:
    rows: int
    cols: int
    cell_size_m: int

    @property
    def expected_cell_bytes(self) -> int:
        return self.rows * self.cols


@dataclass(frozen=True)
class WorkerProcess:
    index: int
    process: subprocess.Popen
    log_path: Path


def positive_int(value: str) -> int:
    parsed = int(value)
    if parsed < 1:
        raise argparse.ArgumentTypeError("must be at least 1")
    return parsed


def load_valid_origin_ids(meta_path: Path) -> tuple[MetaGrid, list[int]]:
    meta = json.loads(meta_path.read_text())
    grid = MetaGrid(
        rows=int(meta["grid"]["rows"]),
        cols=int(meta["grid"]["cols"]),
        cell_size_m=int(meta["grid"]["cellSizeMeters"]),
    )
    bits = np.unpackbits(np.frombuffer(base64.b64decode(meta["cells"]), dtype=np.uint8))
    valid = bits[: grid.expected_cell_bytes].astype(bool)
    return grid, np.flatnonzero(valid).astype(int).tolist()


def expected_grid(cell_size_m: int) -> MetaGrid:
    grid = make_grid(cell_size_m)
    return MetaGrid(rows=grid.rows, cols=grid.cols, cell_size_m=grid.cell_size_m)


def validate_meta_grid(meta_grid: MetaGrid, requested_grid: MetaGrid, meta_path: Path) -> None:
    if meta_grid == requested_grid:
        return
    sys.exit(
        f"{meta_path} is for {meta_grid.cell_size_m}m "
        f"({meta_grid.rows}x{meta_grid.cols}), but this run expects "
        f"{requested_grid.cell_size_m}m ({requested_grid.rows}x{requested_grid.cols}). "
        "Use a matching --cell-size or move the existing output/ directory before "
        "starting a new dataset."
    )


def shard_origin_ids(origin_ids: list[int], workers: int) -> list[list[int]]:
    shards: list[list[int]] = [[] for _ in range(workers)]
    for index, origin_id in enumerate(origin_ids):
        shards[index % workers].append(origin_id)
    return [shard for shard in shards if shard]


def write_origin_ids(path: Path, origin_ids: list[int]) -> None:
    path.write_text("\n".join(str(origin_id) for origin_id in origin_ids) + "\n")


def ensure_meta(args: argparse.Namespace) -> Path:
    meta_path = pack.OUTPUT_DIR / "meta.json"
    if meta_path.exists():
        return meta_path
    if args.dry_run:
        sys.exit("output/meta.json is missing; run without --dry-run to prepare it")

    pack.OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    command = [
        sys.executable,
        "run.py",
        "--cell-size",
        str(args.cell_size),
        "--prepare-only",
        "--max-memory",
        args.max_memory_per_worker,
    ]
    print(f"preparing meta.json: {shlex.join(command)}", flush=True)
    subprocess.run(command, cwd=PIPELINE_DIR, check=True)
    return meta_path


def remaining_origin_ids(
    origin_ids: list[int], grid: MetaGrid, no_resume: bool
) -> tuple[list[int], int]:
    if no_resume:
        return origin_ids, 0

    complete = progress.completed_origin_ids(
        pack.OUTPUT_DIR,
        origin_ids,
        grid.expected_cell_bytes,
    )
    remaining = [origin_id for origin_id in origin_ids if origin_id not in complete]
    return remaining, len(complete)


def terminate_workers(workers: list[WorkerProcess]) -> None:
    for worker in workers:
        if worker.process.poll() is None:
            worker.process.terminate()
    for worker in workers:
        if worker.process.poll() is None:
            try:
                worker.process.wait(timeout=10)
            except subprocess.TimeoutExpired:
                worker.process.kill()


def run_workers(args: argparse.Namespace, grid: MetaGrid, shards: list[list[int]]) -> None:
    pack.OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    log_dir = pack.OUTPUT_DIR / "logs"
    log_dir.mkdir(parents=True, exist_ok=True)

    workers: list[WorkerProcess] = []
    log_files = []
    with tempfile.TemporaryDirectory(prefix="shards-", dir=pack.OUTPUT_DIR) as temp_dir_name:
        temp_dir = Path(temp_dir_name)
        for index, shard in enumerate(shards, 1):
            shard_path = temp_dir / f"worker-{index}.txt"
            write_origin_ids(shard_path, shard)
            log_path = log_dir / f"parallel-worker-{index}.log"
            command = [
                sys.executable,
                "run.py",
                "--cell-size",
                str(grid.cell_size_m),
                "--origin-ids-file",
                str(shard_path),
                "--batch-size",
                str(args.batch_size),
                "--max-memory",
                args.max_memory_per_worker,
            ]
            if args.no_resume:
                command.append("--no-resume")

            log_file = log_path.open("w")
            log_files.append(log_file)
            log_file.write(f"$ {shlex.join(command)}\n")
            log_file.flush()
            process = subprocess.Popen(
                command,
                cwd=PIPELINE_DIR,
                stdout=log_file,
                stderr=subprocess.STDOUT,
            )
            workers.append(WorkerProcess(index=index, process=process, log_path=log_path))
            print(f"worker {index}: {len(shard)} origins -> {log_path}", flush=True)

        running = {worker.process.pid: worker for worker in workers}
        try:
            while running:
                for pid, worker in list(running.items()):
                    return_code = worker.process.poll()
                    if return_code is None:
                        continue
                    del running[pid]
                    if return_code != 0:
                        terminate_workers(workers)
                        sys.exit(
                            f"worker {worker.index} failed with exit {return_code}; "
                            f"see {worker.log_path}"
                        )
                    print(f"worker {worker.index}: complete", flush=True)
                if running:
                    time.sleep(2)
        except KeyboardInterrupt:
            terminate_workers(workers)
            raise
        finally:
            for log_file in log_files:
                log_file.close()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--workers", type=positive_int, default=DEFAULT_WORKERS)
    parser.add_argument("--max-memory-per-worker", default="3G")
    parser.add_argument("--batch-size", type=positive_int, default=500)
    parser.add_argument("--cell-size", type=positive_int, default=config.CELL_SIZE_M)
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument(
        "--no-resume",
        action="store_true",
        help="recompute all land origins instead of skipping complete .bin files",
    )
    args = parser.parse_args()

    meta_path = ensure_meta(args)
    requested_grid = expected_grid(args.cell_size)
    grid, land_origin_ids = load_valid_origin_ids(meta_path)
    validate_meta_grid(grid, requested_grid, meta_path)
    remaining, completed_count = remaining_origin_ids(land_origin_ids, grid, args.no_resume)
    shards = shard_origin_ids(remaining, args.workers)

    print(
        f"meta grid: {grid.rows}x{grid.cols} @ {grid.cell_size_m}m; "
        f"{len(land_origin_ids)} land origins",
        flush=True,
    )
    if args.no_resume:
        print(f"resume disabled: {len(remaining)} origins to compute", flush=True)
    else:
        print(
            f"resume: {completed_count} complete, {len(remaining)} remaining",
            flush=True,
        )

    if not remaining:
        print("done: no missing origins", flush=True)
        return

    print(f"shards: {[len(shard) for shard in shards]}", flush=True)
    if args.dry_run:
        return

    run_workers(args, grid, shards)
    print("done: parallel workers finished", flush=True)


if __name__ == "__main__":
    main()
