import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "pipeline"))

from water import (  # noqa: E402
    landsat_clear,
    landsat_reflectance,
    median_composite,
    ndwi,
    otsu,
    s2_clear,
    s2_reflectance,
    sea_mask,
)


def test_ndwi_is_positive_on_water_and_negative_on_land():
    green = np.array([0.08, 0.10])
    nir = np.array([0.01, 0.30])  # water absorbs near-infrared, land reflects it
    out = ndwi(green, nir)
    assert out[0] > 0.7
    assert out[1] == pytest.approx(-0.5)


def test_ndwi_marks_missing_pixels_as_nan():
    out = ndwi(np.array([np.nan, 0.0]), np.array([0.1, 0.0]))
    assert np.isnan(out).all()


def test_landsat_scale_and_fill():
    r = landsat_reflectance(np.array([0, 7273 + 10000], dtype="uint16"))
    assert np.isnan(r[0])
    assert r[1] == pytest.approx((7273 + 10000) * 2.75e-5 - 0.2)


def test_landsat_qa_bits():
    clear, cloud, shadow, fill = 0b1000000, 1 << 3, 1 << 4, 1
    assert landsat_clear(np.array([clear, cloud, shadow, fill])).tolist() == [True, False, False, False]


def test_sentinel2_offset_after_baseline_4():
    # The same surface: 1500 before 2022, 2500 after ESA's +1000 offset. Both mean 0.15.
    assert s2_reflectance(np.array([1500]), 3.0)[0] == pytest.approx(0.15)
    assert s2_reflectance(np.array([2500]), 4.0)[0] == pytest.approx(0.15)


def test_sentinel2_scene_classes():
    vegetation, water, cloud, shadow = 4, 6, 9, 3
    assert s2_clear(np.array([vegetation, water, cloud, shadow])).tolist() == [True, True, False, False]


def test_median_needs_enough_clear_observations():
    stack = np.array([[1.0, 1.0], [2.0, np.nan], [3.0, np.nan]])
    med, count = median_composite(stack, min_count=2)
    assert med[0] == 2.0
    assert np.isnan(med[1])
    assert count.tolist() == [3, 1]


def test_otsu_splits_sea_from_land():
    rng = np.random.default_rng(0)
    values = np.concatenate([rng.normal(-0.4, 0.05, 5000), rng.normal(0.5, 0.05, 5000)])
    assert -0.3 < otsu(values) < 0.4


def test_sea_mask_keeps_the_sea_drops_lakes_and_fills_boats():
    idx = np.full((40, 40), -0.5, dtype="float32")
    idx[:, 20:] = 0.6  # the sea, right half
    idx[22, 30] = -0.5  # a boat: one land pixel inside the sea
    idx[5:8, 5:8] = 0.6  # an inland pond
    sea = sea_mask(idx, 0.0, min_hole_px=5)
    assert sea[:, 20:].all()  # sea kept, boat filled
    assert not sea[5:8, 5:8].any()  # pond dropped
    assert not sea[:, :20].any()


def test_edge_threshold_finds_the_steep_edge_not_the_far_water():
    from water import edge_threshold

    # Land at -0.3, a sharp edge to 0.3, then the water keeps brightening offshore (to 0.7),
    # as near a bright beach. The edge value is ~0, not half-way to the far water (0.2).
    cols = np.arange(80)
    row = np.where(cols < 40, -0.3, 0.3 + (cols - 40) * 0.01)
    row[39], row[40] = -0.15, 0.15
    idx = np.tile(row, (30, 1)).astype("float32")
    t = edge_threshold(idx, idx > 0, px_m=10.0)
    assert -0.16 <= t <= 0.16


def test_sea_mask_treats_missing_data_inside_the_sea_as_sea():
    idx = np.full((40, 40), -0.5, dtype="float32")
    idx[:, 15:] = 0.6
    idx[10:25, 25:35] = np.nan  # a big patch with no clear images, out at sea
    sea = sea_mask(idx, 0.0, min_hole_px=5)
    assert sea[10:25, 25:35].all()
    assert not sea[:, :15].any()
