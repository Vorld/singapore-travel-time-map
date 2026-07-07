"""Sync output/ to the Cloudflare R2 bucket (IMPLEMENTATION.md §3, §6).

Requires env vars: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET
Uploads under v{DATA_VERSION}/: cells/*.bin immutable, meta.json short-lived.
Bins are stored gzipped with Content-Encoding: gzip (~150 KB → ~40 KB; the sea
cells are long 255-runs) — browsers decompress transparently, so the client
still sees rows*cols raw bytes.

    uv run python upload.py
"""

import gzip
import os
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import boto3

import config

OUTPUT_DIR = Path(__file__).parent / "output"
IMMUTABLE = "public, max-age=31536000, immutable"
SHORT = "public, max-age=300"


def main() -> None:
    account = os.environ["R2_ACCOUNT_ID"]
    bucket = os.environ["R2_BUCKET"]
    s3 = boto3.client(
        "s3",
        endpoint_url=f"https://{account}.r2.cloudflarestorage.com",
        aws_access_key_id=os.environ["R2_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["R2_SECRET_ACCESS_KEY"],
    )
    prefix = f"v{config.DATA_VERSION}"

    bins = sorted((OUTPUT_DIR / "cells").glob("*.bin"))
    if not bins:
        sys.exit("nothing to upload — run run.py first")

    def put_bin(path: Path) -> None:
        s3.put_object(
            Bucket=bucket,
            Key=f"{prefix}/cells/{path.name}",
            Body=gzip.compress(path.read_bytes()),
            ContentType="application/octet-stream",
            ContentEncoding="gzip",
            CacheControl=IMMUTABLE,
        )

    print(f"uploading {len(bins)} cell files to {bucket}/{prefix}/ …")
    with ThreadPoolExecutor(max_workers=16) as pool:
        for i, _ in enumerate(pool.map(put_bin, bins), 1):
            if i % 2000 == 0 or i == len(bins):
                print(f"  {i}/{len(bins)}", flush=True)

    # meta.json last: clients only see the new dataset once every .bin is in place.
    s3.upload_file(
        str(OUTPUT_DIR / "meta.json"),
        bucket,
        f"{prefix}/meta.json",
        ExtraArgs={"ContentType": "application/json", "CacheControl": SHORT},
    )
    print(f"done: {prefix}/meta.json + {len(bins)} bins")


if __name__ == "__main__":
    main()
