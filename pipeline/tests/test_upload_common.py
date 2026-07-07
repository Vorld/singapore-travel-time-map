import os

import pytest

import upload_common


def test_load_env_file_uses_file_without_overriding_existing_values(tmp_path):
    env_path = tmp_path / ".env"
    env_path.write_text(
        "\n".join(
            [
                "# comment",
                "R2_BUCKET=from-file",
                "export UPLOAD_GZIP_LEVEL=3",
                "QUOTED='has spaces'",
                "",
            ]
        )
    )
    environ = {"R2_BUCKET": "from-env"}

    upload_common.load_env_file(env_path, environ)

    assert environ["R2_BUCKET"] == "from-env"
    assert environ["UPLOAD_GZIP_LEVEL"] == "3"
    assert environ["QUOTED"] == "has spaces"


def test_load_env_file_rejects_non_assignment(tmp_path):
    env_path = tmp_path / ".env"
    env_path.write_text("not an assignment\n")

    with pytest.raises(upload_common.ArtifactError, match="expected KEY=VALUE"):
        upload_common.load_env_file(env_path, {})


def test_env_bool_accepts_common_forms(monkeypatch):
    monkeypatch.setenv("UPLOAD_ALLOW_OVER_LIMIT", "yes")
    assert upload_common.env_bool("UPLOAD_ALLOW_OVER_LIMIT") is True

    monkeypatch.setenv("UPLOAD_ALLOW_OVER_LIMIT", "0")
    assert upload_common.env_bool("UPLOAD_ALLOW_OVER_LIMIT") is False


def test_env_helpers_report_bad_values(monkeypatch):
    monkeypatch.setenv("UPLOAD_WORKERS", "none")
    with pytest.raises(upload_common.ArtifactError, match="must be an integer"):
        upload_common.env_int("UPLOAD_WORKERS", 64)

    monkeypatch.setenv("UPLOAD_MAX_GB", "0")
    with pytest.raises(upload_common.ArtifactError, match="greater than 0"):
        upload_common.size_limit_bytes()


def test_load_env_file_missing_path_is_noop(tmp_path):
    environ = dict(os.environ)

    upload_common.load_env_file(tmp_path / "missing.env", environ)

    assert environ == dict(os.environ)
