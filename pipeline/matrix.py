"""Run the one-to-many travel time matrix for a set of origin cells."""

import datetime

import geopandas as gpd
import pandas as pd

import config


def compute_matrix(network, origins: gpd.GeoDataFrame, destinations: gpd.GeoDataFrame) -> pd.DataFrame:
    """Median transit+walk travel times over the departure window.

    Returns a DataFrame with columns from_id, to_id, travel_time (minutes,
    NaN where unreachable within MAX_TRIP_MINUTES).
    """
    from r5py import TransportMode, TravelTimeMatrix

    departure = datetime.datetime.combine(config.DEPARTURE_DATE, config.DEPARTURE_START)
    return TravelTimeMatrix(
        network,
        origins=origins,
        destinations=destinations,
        departure=departure,
        departure_time_window=datetime.timedelta(minutes=config.DEPARTURE_WINDOW_MINUTES),
        percentiles=[config.PERCENTILE],
        transport_modes=[TransportMode.TRANSIT, TransportMode.WALK],
        max_time=datetime.timedelta(minutes=config.MAX_TRIP_MINUTES),
        # No max_time_walking: r5 applies it to direct walks too, which would
        # truncate the pure-walk area around the origin (not just stop access).
        speed_walking=config.WALK_SPEED_KMH,
    )
