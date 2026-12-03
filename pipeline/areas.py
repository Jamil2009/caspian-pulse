"""Places we measure, and the time windows we compare."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Area:
    key: str
    name: str
    # lon_min, lat_min, lon_max, lat_max (WGS84)
    bbox: tuple[float, float, float, float]
    # Metric grid to work in: UTM zone 39N covers the whole Azerbaijani coast and the north-east Caspian.
    crs: str = "EPSG:32639"
    # Pixel size in metres. Beaches use the sensors' full detail; the north Caspian overview
    # covers ~250 x 200 km, so it is read at 200 m (still far finer than the kilometres the
    # shore has moved there).
    landsat_res: int = 30
    s2_res: int | None = 10  # None: skip Sentinel-2
    # Measuring lines: every `spacing_m`, reaching `half_length_m` to each side of the coast.
    # Beaches move tens of metres; the north Caspian kilometres.
    spacing_m: float = 100.0
    half_length_m: float = 600.0
    # Piers and ports from OpenStreetMap (beaches only: the overview is too big to query).
    use_osm: bool = True
    # Most days merged per period (None: all). The overview covers ~1.4 million pixels per
    # image, so a period with 200 days would need over 1 GB; the clearest 60 are plenty.
    max_days: int | None = None


AREAS = {
    a.key: a
    for a in [
        Area("bilgah", "Bilgah", (49.98, 40.55, 50.10, 40.61)),
        Area("shikhov", "Shikhov", (49.74, 40.26, 49.85, 40.34)),
        Area("north", "North-east Caspian (Atyrau to Komsomolets Bay)",
             (50.5, 45.3, 53.8, 47.2), landsat_res=200, s2_res=None,
             spacing_m=2000.0, half_length_m=30000.0, use_osm=False, max_days=60),
    ]
}


@dataclass(frozen=True)
class Epoch:
    """One point in the time series: summer images from a few years, merged into one picture.

    Several years are merged because a single summer often has only one or two clear Landsat
    images (the 1980s and 1990s especially), and the wind (khazri) moves the waterline from day
    to day. The median of many images gives the typical shoreline of that period.
    """

    label: str
    start: str
    end: str


SUMMER = (5, 9)  # May to September: calm sea, few clouds, no ice in the north

# Every 5 years. Each window spans 3 summers (the newest, 2): enough clear images even in the
# 1980s. Seven points from 1995 on give the retreat rate a real error estimate.
EPOCHS = [
    Epoch("1985", "1984-01-01", "1986-12-31"),
    Epoch("1990", "1989-01-01", "1991-12-31"),
    Epoch("1995", "1994-01-01", "1996-12-31"),
    Epoch("2000", "1999-01-01", "2001-12-31"),
    Epoch("2005", "2004-01-01", "2006-12-31"),
    Epoch("2010", "2009-01-01", "2011-12-31"),
    Epoch("2015", "2014-01-01", "2016-12-31"),
    Epoch("2020", "2019-01-01", "2021-12-31"),
    Epoch("2025", "2024-01-01", "2025-12-31"),
]
