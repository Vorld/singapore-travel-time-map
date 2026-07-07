import gzip
import json
import os

import pytest

import compress_cells
import upload_common


def write_cells(output_dir, payloads):
    cells_dir = output_dir / "cells"
    cells_dir.mkdir()
    for name, payload in payloads.items():
        (cells_dir / name).write_bytes(payload)


def test_prepare_cells_creates_gzip_stage_and_manifest(tmp_path):
    write_cells(tmp_path, {"1.bin": b"aaaa", "2.bin": b"bbbb"})

    summary = compress_cells.prepare_cells(
        tmp_path,
        gzip_level=1,
        workers=1,
        force=False,
        max_bytes=1_000_000,
    )

    stage_dir = tmp_path / "cells-gz-l1"
    assert summary.file_count == 2
    assert summary.raw_bytes == 8
    assert summary.stage_dir == stage_dir
    assert gzip.decompress((stage_dir / "cells" / "1.bin.gz").read_bytes()) == b"aaaa"
    manifest = json.loads((stage_dir / "manifest.json").read_text())
    assert manifest["gzip_level"] == 1
    assert manifest["file_count"] == 2
    assert {record["name"] for record in manifest["files"]} == {"1.bin", "2.bin"}


def test_prepare_cells_skips_fresh_gzips_and_removes_orphans(tmp_path):
    write_cells(tmp_path, {"1.bin": b"aaaa"})
    compress_cells.prepare_cells(
        tmp_path,
        gzip_level=1,
        workers=1,
        force=False,
        max_bytes=1_000_000,
    )
    stage_dir = tmp_path / "cells-gz-l1"
    gzip_path = stage_dir / "cells" / "1.bin.gz"
    old_mtime_ns = gzip_path.stat().st_mtime_ns
    orphan_path = stage_dir / "cells" / "2.bin.gz"
    orphan_path.write_bytes(b"orphan")

    compress_cells.prepare_cells(
        tmp_path,
        gzip_level=1,
        workers=1,
        force=False,
        max_bytes=1_000_000,
    )

    assert gzip_path.stat().st_mtime_ns == old_mtime_ns
    assert not orphan_path.exists()


def test_prepare_cells_recompresses_stale_gzips(tmp_path):
    write_cells(tmp_path, {"1.bin": b"aaaa"})
    compress_cells.prepare_cells(
        tmp_path,
        gzip_level=1,
        workers=1,
        force=False,
        max_bytes=1_000_000,
    )
    source_path = tmp_path / "cells" / "1.bin"
    gzip_path = tmp_path / "cells-gz-l1" / "cells" / "1.bin.gz"
    old_gzip_mtime_ns = gzip_path.stat().st_mtime_ns
    source_path.write_bytes(b"cccc")
    os.utime(source_path, ns=(old_gzip_mtime_ns + 1_000_000_000,) * 2)

    compress_cells.prepare_cells(
        tmp_path,
        gzip_level=1,
        workers=1,
        force=False,
        max_bytes=1_000_000,
    )

    assert gzip.decompress(gzip_path.read_bytes()) == b"cccc"


def test_prepare_cells_enforces_size_limit(tmp_path):
    write_cells(tmp_path, {"1.bin": b"aaaa"})

    with pytest.raises(upload_common.ArtifactError, match="exceeding UPLOAD_MAX_GB"):
        compress_cells.prepare_cells(
            tmp_path,
            gzip_level=1,
            workers=1,
            force=False,
            max_bytes=1,
        )
