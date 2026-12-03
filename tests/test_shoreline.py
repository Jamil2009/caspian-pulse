import sys
from pathlib import Path

import numpy as np
import pytest
from shapely.geometry import LineString

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))

from shoreline import (  # noqa: E402
    crossing,
    linear_rate,
    shoreline_px,
    smooth_line,
    to_pixel,
    to_world,
    transects,
)

# 30 m pixels, top-left corner at (1000, 5000)
T = (30.0, 0.0, 1000.0, 0.0, -30.0, 5000.0)


def coast(sea_from_col: float, shape=(40, 60)) -> tuple[np.ndarray, np.ndarray]:
    """NDWI ramp: land -0.5 on the left, sea +0.5 on the right, crossing 0 at `sea_from_col`."""
    cols = np.arange(shape[1])
    row = np.clip((cols - sea_from_col) * 0.5, -0.5, 0.5)
    ndwi = np.tile(row, (shape[0], 1)).astype("float32")
    return ndwi, ndwi > 0


def test_shoreline_is_found_between_pixels():
    ndwi, sea = coast(20.3)
    pieces = shoreline_px(ndwi, sea, 0.0)
    assert len(pieces) == 1
    assert np.median(pieces[0][:, 1]) == pytest.approx(20.3, abs=0.01)


def test_shoreline_ignores_the_picture_frame():
    ndwi, sea = coast(20.0)
    for p in shoreline_px(ndwi, sea, 0.0):
        assert p[:, 1].min() > 5  # no piece runs along the right edge of the picture


def test_pixel_world_round_trip():
    rc = np.array([[0.0, 0.0], [10.25, 3.5]])
    xy = to_world(rc, T)
    assert xy[0].tolist() == [1015.0, 4985.0]  # centre of the top-left pixel
    assert np.allclose(to_pixel(xy, T), rc)


def test_smoothing_keeps_a_straight_line_straight():
    xy = np.column_stack([np.linspace(0, 3000, 301), np.zeros(301)])
    xy[::2, 1] += 15  # pixel staircase
    sm = smooth_line(xy, 300.0)
    assert np.abs(sm[:, 1] - 7.5).max() < 1.0


def test_transects_point_out_to_sea_and_measure_the_distance():
    base = np.column_stack([np.zeros(101), np.linspace(0, 1000, 101)])  # coast along x = 0

    def is_sea(x, y):
        return x > 0  # sea to the east

    ts = transects(base, 100.0, 300.0, is_sea)
    assert len(ts) == 10
    assert all(t.normal[0] == pytest.approx(1.0) for t in ts)
    newer = [LineString([(40, -50), (40, 1050)])]  # shoreline 40 m out to sea
    assert crossing(ts[3], newer) == pytest.approx(40.0)


def test_transect_dropped_where_both_sides_are_land():
    base = np.column_stack([np.zeros(11), np.linspace(0, 1000, 11)])
    assert transects(base, 100.0, 300.0, lambda x, y: False) == []


def test_linear_rate_recovers_the_trend():
    years = np.array([1995, 2000, 2005, 2010, 2015, 2020, 2025])
    pos = 2.0 * (years - 1995) + np.array([1, -1, 0.5, -0.5, 0, 1, -1])
    r = linear_rate(years, pos)
    assert r.rate == pytest.approx(2.0, abs=0.1)
    assert r.r2 > 0.98
    assert 0 < r.se < 0.2
    assert r.net == pytest.approx(pos[-1] - pos[0])


def test_linear_rate_needs_three_points():
    assert linear_rate(np.array([2000, 2010, 2020]), np.array([0, np.nan, 5])) is None


def test_level_response_gives_the_seabed_slope_and_forecast():
    # A beach with a 1 % seabed slope: every metre the sea drops, the shore moves 100 m out.
    levels = np.array([-26.0, -26.35, -26.26, -26.61, -27.15, -27.57, -28.42])
    positions = -100.0 * (levels + 26.0)
    r = linear_rate(levels, positions)
    m_per_m = -r.rate
    assert m_per_m == pytest.approx(100.0)
    # 5 more years at 0.2 m/year: 1 m lower, 100 m further out
    assert r.predict(-28.42 - 1.0) - r.predict(-28.42) == pytest.approx(100.0)
