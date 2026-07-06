"""Build the r5 multimodal network from the raw inputs."""

from pathlib import Path

INPUT_DIR = Path(__file__).parent / "input"
OSM_PBF = INPUT_DIR / "singapore.osm.pbf"
GTFS_ZIP = INPUT_DIR / "singapore-gtfs.zip"


def build_network():
    # Imported lazily: importing r5py starts the JVM.
    from r5py import TransportNetwork

    for path in (OSM_PBF, GTFS_ZIP):
        if not path.exists():
            raise FileNotFoundError(f"Missing input {path} — see README for download sources")
    return TransportNetwork(str(OSM_PBF), [str(GTFS_ZIP)])
