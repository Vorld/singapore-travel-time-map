"""Shared helpers for compressed cell publishing."""

from __future__ import annotations

import os
from collections.abc import MutableMapping
from dataclasses import asdict, dataclass
import json
from pathlib import Path

PIPELINE_DIR = Path(__file__).parent
DEFAULT_OUTPUT_DIR = PIPELINE_DIR / "output"
DEFAULT_ENV_FILE = PIPELINE_DIR.parent / ".env"
BYTES_PER_GB = 1_000_000_000
MANIFEST_VERSION = 1


class ArtifactError(RuntimeError):
    """Raised for staged output artifact failures."""


def load_env_file(
    path: Path = DEFAULT_ENV_FILE,
    environ: MutableMapping[str, str] | None = None,
) -> None:
    """Load KEY=VALUE pairs without overriding existing environment variables."""
    env = os.environ if environ is None else environ
    if not path.exists():
        return

    for line_no, raw in enumerate(path.read_text().splitlines(), 1):
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[len("export ") :].strip()
        if "=" not in line:
            raise ArtifactError(f"{path}:{line_no}: expected KEY=VALUE")

        key, value = line.split("=", 1)
        key = key.strip()
        value = _strip_env_value(value.strip())
        if not key:
            raise ArtifactError(f"{path}:{line_no}: empty variable name")
        env.setdefault(key, value)


def _strip_env_value(value: str) -> str:
    if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
        return value[1:-1]
    return value


def env_int(name: str, default: int, *, minimum: int = 1) -> int:
    raw = os.environ.get(name)
    if raw is None or raw == "":
        return default
    try:
        value = int(raw)
    except ValueError as exc:
        raise ArtifactError(f"{name} must be an integer") from exc
    if value < minimum:
        raise ArtifactError(f"{name} must be at least {minimum}")
    return value


def env_float(name: str, default: float, *, minimum: float = 0.0) -> float:
    raw = os.environ.get(name)
    if raw is None or raw == "":
        return default
    try:
        value = float(raw)
    except ValueError as exc:
        raise ArtifactError(f"{name} must be a number") from exc
    if value <= minimum:
        raise ArtifactError(f"{name} must be greater than {minimum:g}")
    return value


def env_bool(name: str, default: bool = False) -> bool:
    raw = os.environ.get(name)
    if raw is None or raw == "":
        return default
    value = raw.strip().lower()
    if value in {"1", "true", "yes", "on"}:
        return True
    if value in {"0", "false", "no", "off"}:
        return False
    raise ArtifactError(f"{name} must be 0/1, true/false, yes/no, or on/off")


def size_limit_bytes() -> int:
    return int(env_float("UPLOAD_MAX_GB", 10.0) * BYTES_PER_GB)


def format_bytes(size: int) -> str:
    units = ("B", "KiB", "MiB", "GiB")
    value = float(size)
    for unit in units:
        if value < 1024 or unit == units[-1]:
            if unit == "B":
                return f"{size} B"
            return f"{value:.2f} {unit}"
        value /= 1024


def staging_dir(output_dir: Path, gzip_level: int) -> Path:
    return output_dir / f"cells-gz-l{gzip_level}"


def source_cells_dir(output_dir: Path) -> Path:
    return output_dir / "cells"


def staged_cells_dir(stage_dir: Path) -> Path:
    return stage_dir / "cells"


def manifest_path(stage_dir: Path) -> Path:
    return stage_dir / "manifest.json"


@dataclass(frozen=True)
class CellRecord:
    name: str
    source_size: int
    source_mtime_ns: int
    gzip_name: str
    gzip_size: int
    gzip_mtime_ns: int


@dataclass(frozen=True)
class CellManifest:
    version: int
    gzip_level: int
    file_count: int
    raw_bytes: int
    compressed_bytes: int
    files: list[CellRecord]


def write_manifest(path: Path, manifest: CellManifest) -> None:
    payload = asdict(manifest)
    path.write_text(json.dumps(payload, indent=2, sort_keys=True) + "\n")


def load_manifest(path: Path) -> CellManifest:
    try:
        payload = json.loads(path.read_text())
    except FileNotFoundError as exc:
        raise ArtifactError(f"{path} is missing") from exc
    except json.JSONDecodeError as exc:
        raise ArtifactError(f"{path} is not valid JSON") from exc

    try:
        files = [CellRecord(**record) for record in payload["files"]]
        return CellManifest(
            version=int(payload["version"]),
            gzip_level=int(payload["gzip_level"]),
            file_count=int(payload["file_count"]),
            raw_bytes=int(payload["raw_bytes"]),
            compressed_bytes=int(payload["compressed_bytes"]),
            files=files,
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise ArtifactError(f"{path} has an invalid manifest shape") from exc
