"""Throwaway M1 eyeball-test map: renders one origin's .bin over OneMap tiles.

Usage: uv run python viz.py <originCellId>   →   output/spike-<id>.html
Open the HTML in a browser (uses Leaflet from CDN; needs internet).
"""

import json
import sys
from pathlib import Path

import numpy as np

OUTPUT_DIR = Path(__file__).parent / "output"

# minutes-bucket upper bounds and fill colors (dark = close)
BUCKETS = [(15, "#08306b"), (30, "#2171b5"), (45, "#6baed6"), (60, "#c6dbef"), (90, "#f7fbff")]

PAGE = """<!doctype html>
<html><head><meta charset="utf-8"><title>spike {origin}</title>
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#map{{height:100%;margin:0}}</style></head>
<body><div id="map"></div><script>
const meta = {meta};
const cells = {cells};  // [cellId, minutes]
const map = L.map('map', {{preferCanvas: true}}).setView([1.3521, 103.8198], 12);
L.tileLayer('https://www.onemap.gov.sg/maps/tiles/Default/{{z}}/{{x}}/{{y}}.png', {{
  attribution: 'OneMap © Singapore Land Authority', maxZoom: 18
}}).addTo(map);
const g = meta.grid;
const latStep = (g.maxLat - g.minLat) / g.rows, lngStep = (g.maxLng - g.minLng) / g.cols;
const buckets = {buckets};
for (const [id, min] of cells) {{
  const row = Math.floor(id / g.cols), col = id % g.cols;
  const color = buckets.find(([limit]) => min <= limit)[1];
  L.rectangle([[g.minLat + row * latStep, g.minLng + col * lngStep],
               [g.minLat + (row + 1) * latStep, g.minLng + (col + 1) * lngStep]],
              {{stroke: false, fillColor: color, fillOpacity: 0.55}}).addTo(map);
}}
const [orow, ocol] = [Math.floor({origin} / g.cols), {origin} % g.cols];
L.marker([g.minLat + (orow + 0.5) * latStep, g.minLng + (ocol + 0.5) * lngStep]).addTo(map);
</script></body></html>
"""


def main(origin_id: int) -> None:
    meta = json.loads((OUTPUT_DIR / "meta.json").read_text())
    minutes = np.frombuffer((OUTPUT_DIR / "cells" / f"{origin_id}.bin").read_bytes(), np.uint8)
    max_shown = BUCKETS[-1][0]
    shown = [(int(i), int(m)) for i, m in enumerate(minutes) if m <= max_shown]
    html = PAGE.format(
        origin=origin_id, meta=json.dumps(meta), cells=json.dumps(shown), buckets=json.dumps(BUCKETS)
    )
    out = OUTPUT_DIR / f"spike-{origin_id}.html"
    out.write_text(html)
    print(f"wrote {out} ({len(shown)} cells ≤{max_shown}min)")


if __name__ == "__main__":
    main(int(sys.argv[1]))
