import os

import pytest

import compress_cells
import upload
import upload_common


def write_dataset(output_dir):
    cells_dir = output_dir / "cells"
    cells_dir.mkdir()
    (cells_dir / "1.bin").write_bytes(b"aaaa")
    (cells_dir / "2.bin").write_bytes(b"bbbb")
    (output_dir / "meta.json").write_text("{}\n")


def compress_dataset(output_dir):
    return compress_cells.prepare_cells(
        output_dir,
        gzip_level=1,
        workers=1,
        force=False,
        max_bytes=1_000_000,
    )


def test_load_staged_dataset_validates_manifest_and_maps_object_keys(tmp_path):
    write_dataset(tmp_path)
    compress_dataset(tmp_path)

    dataset = upload.load_staged_dataset(tmp_path, gzip_level=1)

    assert dataset.manifest.file_count == 2
    assert [upload.cell_object_key("v1", record) for record in dataset.records] == [
        "v1/cells/1.bin",
        "v1/cells/2.bin",
    ]


def test_load_staged_dataset_requires_manifest(tmp_path):
    write_dataset(tmp_path)

    with pytest.raises(upload_common.ArtifactError, match="run compress_cells.py first"):
        upload.load_staged_dataset(tmp_path, gzip_level=1)


def test_load_staged_dataset_rejects_stale_source(tmp_path):
    write_dataset(tmp_path)
    compress_dataset(tmp_path)
    source_path = tmp_path / "cells" / "1.bin"
    gzip_path = tmp_path / "cells-gz-l1" / "cells" / "1.bin.gz"
    old_gzip_mtime_ns = gzip_path.stat().st_mtime_ns
    source_path.write_bytes(b"cccc")
    os.utime(source_path, ns=(old_gzip_mtime_ns + 1_000_000_000,) * 2)

    with pytest.raises(upload_common.ArtifactError, match="changed after compression"):
        upload.load_staged_dataset(tmp_path, gzip_level=1)


def test_projected_bucket_size_replaces_current_prefix():
    assert upload.projected_bucket_bytes(
        existing_total_bytes=100,
        current_prefix_bytes=30,
        staged_bytes=20,
        meta_bytes=1,
    ) == 91


def test_enforce_projected_limit_can_abort_or_allow_override():
    with pytest.raises(upload_common.ArtifactError, match="UPLOAD_ALLOW_OVER_LIMIT"):
        upload.enforce_projected_limit(11, 10, allow_over_limit=False)

    upload.enforce_projected_limit(11, 10, allow_over_limit=True)
