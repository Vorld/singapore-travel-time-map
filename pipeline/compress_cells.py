"""Precompress output/cells/*.bin before uploading to R2.

The staged files keep the public object names unchanged: 123.bin.gz is uploaded
as cells/123.bin with Content-Encoding: gzip.

    uv run python compress_cells.py
"""

from __future__ import annotations

import argparse
import gzip
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path

import upload_common as common

DEFAULT_COMPRESS_WORKERS = min(32, os.cpu_count() or 1)
PROGRESS_EVERY = 2000


@dataclass(frozen=True)
class CompressionSummary:
    file_count: int
    raw_bytes: int
    compressed_bytes: int
    stage_dir: Path


def gzip_target_path(stage_dir: Path, source_path: Path) -> Path:
    return common.staged_cells_dir(stage_dir) / f"{source_path.name}.gz"


def is_fresh(source_path: Path, target_path: Path) -> bool:
    try:
        source_stat = source_path.stat()
        target_stat = target_path.stat()
    except FileNotFoundError:
        return False
    return target_stat.st_size > 0 and target_stat.st_mtime_ns >= source_stat.st_mtime_ns


def compress_one(source_path: Path, target_path: Path, gzip_level: int, *, force: bool) -> None:
    target_path.parent.mkdir(parents=True, exist_ok=True)
    if not force and is_fresh(source_path, target_path):
        return

    temp_path = target_path.with_name(f"{target_path.name}.tmp")
    compressed = gzip.compress(source_path.read_bytes(), compresslevel=gzip_level, mtime=0)
    temp_path.write_bytes(compressed)
    temp_path.replace(target_path)


def remove_orphaned_gzips(stage_dir: Path, source_names: set[str]) -> int:
    removed = 0
    cells_dir = common.staged_cells_dir(stage_dir)
    if not cells_dir.exists():
        return removed

    for gz_path in cells_dir.glob("*.bin.gz"):
        source_name = gz_path.name.removesuffix(".gz")
        if source_name not in source_names:
            gz_path.unlink()
            removed += 1
    return removed


def build_manifest(stage_dir: Path, gzip_level: int, bins: list[Path]) -> common.CellManifest:
    records: list[common.CellRecord] = []
    for source_path in bins:
        gzip_path = gzip_target_path(stage_dir, source_path)
        source_stat = source_path.stat()
        gzip_stat = gzip_path.stat()
        records.append(
            common.CellRecord(
                name=source_path.name,
                source_size=source_stat.st_size,
                source_mtime_ns=source_stat.st_mtime_ns,
                gzip_name=gzip_path.name,
                gzip_size=gzip_stat.st_size,
                gzip_mtime_ns=gzip_stat.st_mtime_ns,
            )
        )

    raw_bytes = sum(record.source_size for record in records)
    compressed_bytes = sum(record.gzip_size for record in records)
    return common.CellManifest(
        version=common.MANIFEST_VERSION,
        gzip_level=gzip_level,
        file_count=len(records),
        raw_bytes=raw_bytes,
        compressed_bytes=compressed_bytes,
        files=records,
    )


def enforce_local_size_limit(compressed_bytes: int, max_bytes: int) -> None:
    if compressed_bytes <= max_bytes:
        return
    raise common.ArtifactError(
        "compressed dataset is "
        f"{common.format_bytes(compressed_bytes)}, exceeding UPLOAD_MAX_GB "
        f"({common.format_bytes(max_bytes)})"
    )


def prepare_cells(
    output_dir: Path,
    *,
    gzip_level: int,
    workers: int,
    force: bool,
    max_bytes: int,
) -> CompressionSummary:
    source_dir = common.source_cells_dir(output_dir)
    bins = sorted(source_dir.glob("*.bin"))
    if not bins:
        raise common.ArtifactError(f"nothing to compress in {source_dir}; run run.py first")

    stage_dir = common.staging_dir(output_dir, gzip_level)
    source_names = {path.name for path in bins}
    removed = remove_orphaned_gzips(stage_dir, source_names)
    if removed:
        print(f"removed {removed} stale staged gzip files", flush=True)

    def compress_path(source_path: Path) -> None:
        compress_one(source_path, gzip_target_path(stage_dir, source_path), gzip_level, force=force)

    print(
        f"compressing {len(bins)} cell files at gzip level {gzip_level} "
        f"with {workers} workers...",
        flush=True,
    )
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for index, _ in enumerate(pool.map(compress_path, bins), 1):
            if index % PROGRESS_EVERY == 0 or index == len(bins):
                print(f"  {index}/{len(bins)}", flush=True)

    manifest = build_manifest(stage_dir, gzip_level, bins)
    common.write_manifest(common.manifest_path(stage_dir), manifest)
    enforce_local_size_limit(manifest.compressed_bytes, max_bytes)
    return CompressionSummary(
        file_count=manifest.file_count,
        raw_bytes=manifest.raw_bytes,
        compressed_bytes=manifest.compressed_bytes,
        stage_dir=stage_dir,
    )


def print_summary(summary: CompressionSummary) -> None:
    ratio = summary.compressed_bytes / summary.raw_bytes if summary.raw_bytes else 0
    print(f"files: {summary.file_count}")
    print(f"raw size: {common.format_bytes(summary.raw_bytes)}")
    print(f"compressed size: {common.format_bytes(summary.compressed_bytes)}")
    print(f"compression ratio: {ratio:.3f}")
    print(f"staging path: {summary.stage_dir}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--env-file", type=Path, default=common.DEFAULT_ENV_FILE)
    parser.add_argument("--output-dir", type=Path, default=common.DEFAULT_OUTPUT_DIR)
    parser.add_argument("--force", action="store_true", help="recompress every cell file")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    try:
        common.load_env_file(args.env_file)
        gzip_level = common.env_int("UPLOAD_GZIP_LEVEL", 3)
        workers = common.env_int("UPLOAD_COMPRESS_WORKERS", DEFAULT_COMPRESS_WORKERS)
        summary = prepare_cells(
            args.output_dir,
            gzip_level=gzip_level,
            workers=workers,
            force=args.force,
            max_bytes=common.size_limit_bytes(),
        )
        print_summary(summary)
    except common.ArtifactError as exc:
        sys.exit(str(exc))


if __name__ == "__main__":
    main()
