import pytest

from gtfs import headways, rail_times, topology


def test_every_pattern_hop_has_a_time():
    for pattern in topology.patterns():
        times = rail_times.hop_minutes(pattern)
        assert len(times) == len(topology.hops(pattern))
        assert all(0.75 <= t <= 8 for t in times), (pattern.route_id, times)


def test_known_hop_times():
    ns = next(p for p in topology.patterns() if p.route_id == "NS")
    hops = dict(zip(topology.hops(ns), rail_times.hop_minutes(ns)))
    assert hops[("NS1", "NS2")] == pytest.approx(3, abs=1)  # Jurong East-Bukit Batok


def test_cc_loop_closes_through_bayfront():
    cc = next(p for p in topology.patterns() if p.route_id == "CC")
    assert cc.codes[0] == "CC4" and cc.codes[-1] == "CC34" and cc.circular
    closing = topology.hops(cc)[-1]
    assert closing == ("CC34", "CC4")
    assert rail_times.hop_minutes(cc)[-1] <= 3  # measured via the DT15-DT16 pair


def test_lrt_rates_are_plausible():
    for pattern in topology.patterns():
        if pattern.route_id in ("BP", "BPL", "SKE", "SKW", "PGE", "PGW"):
            rate = rail_times.hop_minutes(pattern)[0]
            assert 0.75 <= rate <= 2.0, (pattern.route_id, rate)


def test_headways_cover_every_route():
    h = headways.headway_minutes()
    assert {p.route_id for p in topology.patterns()} <= h.keys()
    assert all(2 <= v <= 25 for v in h.values()), h
    assert h["BPL"] > h["BP"]  # the BP ring is published sparser than the stem


def test_ns15_hops_split_the_measured_through_time():
    ns = next(p for p in topology.patterns() if p.route_id == "NS")
    hops = dict(zip(topology.hops(ns), rail_times.hop_minutes(ns)))
    assert hops[("NS14", "NS15")] + hops[("NS15", "NS16")] == pytest.approx(10)
    assert hops[("NS14", "NS15")] > hops[("NS15", "NS16")]  # Khatib gap is longer
