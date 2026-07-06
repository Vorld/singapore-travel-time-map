"""Route the 150 held-out SimplyGo validation pairs through r5 and compare.

Usage (needs the project JDK 21 on PATH):
    uv run python -m gtfs.validate_r5

The sample pairs were scraped for exactly this purpose and are never used in
the build (GTFS-SOURCES.md). r5 times include initial wait (~half headway)
and street access walks, which SimplyGo's platform-to-platform estimates
don't, so r5 is expected to sit a few minutes above SimplyGo.
"""

import datetime

import geopandas as gpd
from shapely.geometry import Point

import config
from gtfs import concordance, raw
from network import build_network


def sample_pairs() -> list[tuple[str, str, int]]:
    by_sid = {s.simplygo_id: s for s in concordance.stations() if s.simplygo_id}
    pairs = []
    for row in raw.read_csv_rows(raw.SIMPLYGO_TIMES):
        if row["kind"] == "validation-sample":
            a, b = by_sid.get(row["from_id"]), by_sid.get(row["to_id"])
            if a and b:
                pairs.append((a.parent_id, b.parent_id, int(row["minutes"])))
    return pairs


def main():
    from r5py import TransportMode, TravelTimeMatrix

    pairs = sample_pairs()
    involved = sorted({p for a, b, _ in pairs for p in (a, b)})
    stations = {s.parent_id: s for s in concordance.stations()}
    points = gpd.GeoDataFrame(
        {"id": involved},
        geometry=[Point(stations[i].lon, stations[i].lat) for i in involved],
        crs=4326,
    )

    matrix = TravelTimeMatrix(
        build_network(),
        origins=points,
        destinations=points,
        departure=datetime.datetime.combine(config.DEPARTURE_DATE, datetime.time(8, 0)),
        transport_modes=[TransportMode.TRANSIT, TransportMode.WALK],
    )
    lookup = {(r.from_id, r.to_id): r.travel_time for r in matrix.itertuples()}

    deltas = []
    for a, b, simplygo in pairs:
        r5 = lookup.get((a, b))
        if r5 is None or r5 != r5:  # unreachable / NaN
            print(f"UNREACHABLE: {a} -> {b} (SimplyGo says {simplygo})")
            continue
        deltas.append((r5 - simplygo, a, b, simplygo, r5))

    deltas.sort()
    diffs = [d for d, *_ in deltas]
    n = len(diffs)
    print(f"\n{n} pairs routed; delta = r5 - SimplyGo (minutes)")
    print(f"median {diffs[n // 2]:+.0f}, p10 {diffs[n // 10]:+.0f}, p90 {diffs[9 * n // 10]:+.0f}")
    print("\nworst 5 (r5 too slow):")
    for d, a, b, sg, r5 in deltas[-5:]:
        print(f"  {a} -> {b}: SimplyGo {sg}, r5 {r5} ({d:+.0f})")
    print("worst 5 (r5 too fast):")
    for d, a, b, sg, r5 in deltas[:5]:
        print(f"  {a} -> {b}: SimplyGo {sg}, r5 {r5} ({d:+.0f})")


if __name__ == "__main__":
    main()
