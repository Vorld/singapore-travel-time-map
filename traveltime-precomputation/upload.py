"""Upload precompressed output cells to the Cloudflare R2 bucket.

Requires R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET.
Values are loaded from ../.env by default, with exported environment variables
taking precedence. Run compress_cells.py first to prepare gzipped cells.

    uv run python compress_cells.py
    uv run python upload.py
"""

from __future__ import annotations

import argparse
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from pathlib import Path

import boto3
from botocore.config import Config

import config
import upload_common as common

IMMUTABLE = "public, max-age=31536000, immutable"
SHORT = "public, max-age=300"
DEFAULT_UPLOAD_WORKERS = 64
PROGRESS_EVERY = 2000


@dataclass(frozen=True)
class StagedDataset:
    stage_dir: Path
    manifest: common.CellManifest
    records: list[common.CellRecord]


def load_staged_dataset(output_dir: Path, gzip_level: int) -> StagedDataset:
    stage_dir = common.staging_dir(output_dir, gzip_level)
    manifest_file = common.manifest_path(stage_dir)
    try:
        manifest = common.load_manifest(manifest_file)
    except common.ArtifactError as exc:
        raise common.ArtifactError(f"{exc}; run compress_cells.py first") from exc

    validate_manifest(output_dir, stage_dir, manifest, gzip_level)
    return StagedDataset(stage_dir=stage_dir, manifest=manifest, records=manifest.files)


def validate_manifest(
    output_dir: Path,
    stage_dir: Path,
    manifest: common.CellManifest,
    gzip_level: int,
) -> None:
    if manifest.version != common.MANIFEST_VERSION:
        raise common.ArtifactError(
            f"{common.manifest_path(stage_dir)} uses unsupported version {manifest.version}"
        )
    if manifest.gzip_level != gzip_level:
        raise common.ArtifactError(
            f"{common.manifest_path(stage_dir)} is for gzip level {manifest.gzip_level}, "
            f"but UPLOAD_GZIP_LEVEL is {gzip_level}"
        )

    source_dir = common.source_cells_dir(output_dir)
    source_names = {path.name for path in source_dir.glob("*.bin")}
    record_names = {record.name for record in manifest.files}
    if not source_names:
        raise common.ArtifactError(f"nothing to upload in {source_dir}; run run.py first")
    if len(record_names) != len(manifest.files):
        raise common.ArtifactError(f"{common.manifest_path(stage_dir)} contains duplicate cell records")
    if source_names != record_names:
        raise common.ArtifactError(
            f"{common.manifest_path(stage_dir)} is stale; run compress_cells.py again"
        )

    raw_bytes = 0
    compressed_bytes = 0
    for record in manifest.files:
        validate_record(source_dir, common.staged_cells_dir(stage_dir), record)
        raw_bytes += record.source_size
        compressed_bytes += record.gzip_size

    if manifest.file_count != len(manifest.files):
        raise common.ArtifactError(f"{common.manifest_path(stage_dir)} has an incorrect file count")
    if manifest.raw_bytes != raw_bytes or manifest.compressed_bytes != compressed_bytes:
        raise common.ArtifactError(f"{common.manifest_path(stage_dir)} has stale byte totals")


def validate_record(source_dir: Path, staged_cells_dir: Path, record: common.CellRecord) -> None:
    if record.gzip_name != f"{record.name}.gz":
        raise common.ArtifactError(f"invalid staged gzip name for {record.name}: {record.gzip_name}")

    source_path = source_dir / record.name
    gzip_path = staged_cells_dir / record.gzip_name
    try:
        source_stat = source_path.stat()
        gzip_stat = gzip_path.stat()
    except FileNotFoundError as exc:
        raise common.ArtifactError("staged cells are incomplete; run compress_cells.py again") from exc

    if (
        source_stat.st_size != record.source_size
        or source_stat.st_mtime_ns != record.source_mtime_ns
    ):
        raise common.ArtifactError(f"{source_path} changed after compression; run compress_cells.py again")
    if gzip_stat.st_size <= 0:
        raise common.ArtifactError(f"{gzip_path} is empty; run compress_cells.py again")
    if gzip_stat.st_size != record.gzip_size or gzip_stat.st_mtime_ns != record.gzip_mtime_ns:
        raise common.ArtifactError(f"{gzip_path} changed after compression; run compress_cells.py again")


def cell_object_key(prefix: str, record: common.CellRecord) -> str:
    return f"{prefix}/cells/{record.name}"


def projected_bucket_bytes(
    existing_total_bytes: int,
    current_prefix_bytes: int,
    staged_bytes: int,
    meta_bytes: int,
) -> int:
    return existing_total_bytes - current_prefix_bytes + staged_bytes + meta_bytes


def enforce_projected_limit(projected_bytes: int, max_bytes: int, *, allow_over_limit: bool) -> None:
    if allow_over_limit or projected_bytes <= max_bytes:
        return
    raise common.ArtifactError(
        "projected R2 bucket size is "
        f"{common.format_bytes(projected_bytes)}, exceeding UPLOAD_MAX_GB "
        f"({common.format_bytes(max_bytes)}). Set UPLOAD_ALLOW_OVER_LIMIT=1 to override."
    )


def bucket_usage_bytes(s3, bucket: str, current_prefix: str) -> tuple[int, int]:
    total_bytes = 0
    current_prefix_bytes = 0
    paginator = s3.get_paginator("list_objects_v2")
    for page in paginator.paginate(Bucket=bucket):
        for obj in page.get("Contents", []):
            size = int(obj["Size"])
            total_bytes += size
            if str(obj["Key"]).startswith(current_prefix):
                current_prefix_bytes += size
    return total_bytes, current_prefix_bytes


def make_s3_client(account: str, upload_workers: int):
    return boto3.client(
        "s3",
        endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
        config=Config(
            max_pool_connections=upload_workers,
            retries={"mode": "standard", "max_attempts": 8},
        ),
    )


def preflight_bucket_limit(
    s3,
    bucket: str,
    prefix: str,
    dataset: StagedDataset,
    meta_path: Path,
    max_bytes: int,
    *,
    allow_over_limit: bool,
) -> None:
    existing_total, current_prefix_bytes = bucket_usage_bytes(s3, bucket, f"{prefix}/")
    projected_bytes = projected_bucket_bytes(
        existing_total,
        current_prefix_bytes,
        dataset.manifest.compressed_bytes,
        meta_path.stat().st_size,
    )
    print(
        "projected R2 bucket size after upload: "
        f"{common.format_bytes(projected_bytes)} "
        f"(existing {common.format_bytes(existing_total)}, "
        f"replacing {common.format_bytes(current_prefix_bytes)})",
        flush=True,
    )
    enforce_projected_limit(projected_bytes, max_bytes, allow_over_limit=allow_over_limit)


def upload_cells(s3, bucket: str, prefix: str, dataset: StagedDataset, upload_workers: int) -> None:
    staged_cells_dir = common.staged_cells_dir(dataset.stage_dir)

    def put_cell(record: common.CellRecord) -> None:
        gzip_path = staged_cells_dir / record.gzip_name
        s3.put_object(
            Bucket=bucket,
            Key=cell_object_key(prefix, record),
            Body=gzip_path.read_bytes(),
            ContentType="application/octet-stream",
            ContentEncoding="gzip",
            CacheControl=IMMUTABLE,
        )

    print(
        f"uploading {len(dataset.records)} precompressed cell files "
        f"({common.format_bytes(dataset.manifest.compressed_bytes)}) to {bucket}/{prefix}/...",
        flush=True,
    )
    with ThreadPoolExecutor(max_workers=upload_workers) as pool:
        for index, _ in enumerate(pool.map(put_cell, dataset.records), 1):
            if index % PROGRESS_EVERY == 0 or index == len(dataset.records):
                print(f"  {index}/{len(dataset.records)}", flush=True)


def upload_meta(s3, bucket: str, prefix: str, meta_path: Path) -> None:
    # meta.json last: clients only see the new dataset once every .bin is in place.
    s3.upload_file(
        str(meta_path),
        bucket,
        f"{prefix}/meta.json",
        ExtraArgs={"ContentType": "application/json", "CacheControl": SHORT},
    )


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--env-file", type=Path, default=common.DEFAULT_ENV_FILE)
    parser.add_argument("--output-dir", type=Path, default=common.DEFAULT_OUTPUT_DIR)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    try:
        common.load_env_file(args.env_file)
        account = os.environ["R2_ACCOUNT_ID"]
        bucket = os.environ["R2_BUCKET"]
        gzip_level = common.env_int("UPLOAD_GZIP_LEVEL", 3)
        upload_workers = common.env_int("UPLOAD_WORKERS", DEFAULT_UPLOAD_WORKERS)
        max_bytes = common.size_limit_bytes()
        allow_over_limit = common.env_bool("UPLOAD_ALLOW_OVER_LIMIT", False)

        dataset = load_staged_dataset(args.output_dir, gzip_level)
        meta_path = args.output_dir / "meta.json"
        if not meta_path.exists():
            raise common.ArtifactError(f"{meta_path} is missing; run run.py first")

        prefix = f"v{config.DATA_VERSION}"
        s3 = make_s3_client(account, upload_workers)
        preflight_bucket_limit(
            s3,
            bucket,
            prefix,
            dataset,
            meta_path,
            max_bytes,
            allow_over_limit=allow_over_limit,
        )
        upload_cells(s3, bucket, prefix, dataset, upload_workers)
        upload_meta(s3, bucket, prefix, meta_path)
        print(f"done: {prefix}/meta.json + {len(dataset.records)} bins")
    except KeyError as exc:
        sys.exit(f"missing required environment variable: {exc.args[0]}")
    except common.ArtifactError as exc:
        sys.exit(str(exc))


if __name__ == "__main__":
    main()
