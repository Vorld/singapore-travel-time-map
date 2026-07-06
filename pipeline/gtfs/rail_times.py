"""Rail hop times from the SimplyGo measurements (GTFS-SOURCES.md §3).

MRT hops come straight from measured adjacent-pair times (keyed by station,
so a hop measured on one line — e.g. Promenade-Bayfront on DT — also serves
the CC loop over the same stations). Whole-minute rounding means a sub-minute
hop can read 0; those are floored. LRT hops are fitted from the multi-hop
all-pair measurements because single LRT hops round too coarsely.
"""

import math
from functools import cache
from statistics import median

from gtfs import concordance, raw, topology

MIN_HOP_MINUTES = 0.75  # a 0-min reading is a sub-minute hop, not teleportation
LRT_PREFIXES = ("BP", "SE", "SW", "PE", "PW", "STC", "PTC")


def _km(code_a: str, code_b: str) -> float:
    by_code = concordance.by_code()
    a, b = by_code[code_a], by_code[code_b]
    dlat = math.radians(b.lat - a.lat)
    dlon = math.radians(b.lon - a.lon) * math.cos(math.radians((a.lat + b.lat) / 2))
    return 6371 * math.hypot(dlat, dlon)


@cache
def _measured() -> dict[tuple[str, str], float]:
    """(parent_id_from, parent_id_to) -> minutes, averaged over directions."""
    by_code = concordance.by_code()
    sums: dict[tuple[str, str], list[float]] = {}
    for row in raw.read_csv_rows(raw.SIMPLYGO_TIMES):
        try:
            a = by_code[row["from_codes"].split("/")[0]].parent_id
            b = by_code[row["to_codes"].split("/")[0]].parent_id
        except KeyError:
            continue  # scrape artifact row
        key = (a, b) if a <= b else (b, a)
        sums.setdefault(key, []).append(float(row["minutes"]))
    return {key: sum(v) / len(v) for key, v in sums.items()}


def _pair_minutes(code_a: str, code_b: str) -> float | None:
    by_code = concordance.by_code()
    a, b = by_code[code_a].parent_id, by_code[code_b].parent_id
    return _measured().get((a, b) if a <= b else (b, a))


@cache
def _lrt_rate(pattern: topology.Pattern) -> float:
    """Minutes per hop for an LRT pattern, fitted from multi-hop pairs."""
    codes = pattern.codes
    n = len(codes)
    index = {c: i for i, c in enumerate(codes)}
    rates = []
    for i, a in enumerate(codes):
        for b in codes[i + 1 :]:
            gap = index[b] - index[a]
            hop_count = min(gap, n - gap) if pattern.circular else gap
            minutes = _pair_minutes(a, b)
            if minutes and hop_count >= 2:
                rates.append(minutes / hop_count)
    if not rates:
        raise ValueError(f"no multi-hop measurements for {pattern.route_id}")
    return max(MIN_HOP_MINUTES, min(2.0, median(rates)))


def hop_minutes(pattern: topology.Pattern) -> list[float]:
    """Run time for each hop of the pattern, aligned with topology.hops()."""
    if pattern.codes[0].startswith(LRT_PREFIXES):
        return [_lrt_rate(pattern)] * len(topology.hops(pattern))

    pairs = topology.hops(pattern)
    result: list[float | None] = [None] * len(pairs)
    for i, (a, b) in enumerate(pairs):
        minutes = _pair_minutes(a, b)
        if minutes is not None:
            result[i] = max(MIN_HOP_MINUTES, minutes)

    # A station SimplyGo omits (e.g. NS15) leaves two consecutive unmeasured
    # hops; split the measured through-time across them by distance ratio.
    for i, value in enumerate(result):
        if value is None and i + 1 < len(result) and result[i + 1] is None:
            a, b = pairs[i]
            _, c = pairs[i + 1]
            through = _pair_minutes(a, c)
            if through is not None:
                share = _km(a, b) / (_km(a, b) + _km(b, c))
                result[i] = max(MIN_HOP_MINUTES, through * share)
                result[i + 1] = max(MIN_HOP_MINUTES, through * (1 - share))

    for i, value in enumerate(result):
        if value is None:
            raise ValueError(f"no measured time for hop {pairs[i]} ({pattern.route_id})")
    return result
