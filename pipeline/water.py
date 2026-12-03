"""Water detection: the pure maths, with no network access, so it can be unit-tested.

    NDWI = (Green - NIR) / (Green + NIR)

Water absorbs almost all near-infrared light, land reflects it, so NDWI is above zero over
water and below zero over land. The exact cut-off depends on the light, the haze and the
sensor, so it is not fixed: Otsu's method picks the value that best splits the histogram
into two groups (sea and land).
"""

import warnings

import numpy as np
from scipy import ndimage
from skimage.filters import threshold_otsu

# Landsat Collection 2 surface reflectance: reflectance = DN * scale + offset.
LANDSAT_SCALE, LANDSAT_OFFSET = 2.75e-5, -0.2
# Landsat QA_PIXEL bits that make a pixel unusable: fill, dilated cloud, cloud, shadow, snow.
LANDSAT_BAD_BITS = (0, 1, 3, 4, 5)
# Sentinel-2 scene classification values that are not clear ground or water:
# no data, saturated, cloud shadow, cloud (medium, high), thin cirrus, snow.
S2_BAD_SCL = (0, 1, 3, 8, 9, 10, 11)


def ndwi(green: np.ndarray, nir: np.ndarray) -> np.ndarray:
    """NDWI per pixel; NaN where either band is missing or the sum is not positive."""
    g = green.astype("float32")
    n = nir.astype("float32")
    total = g + n
    out = np.full(g.shape, np.nan, dtype="float32")
    ok = np.isfinite(g) & np.isfinite(n) & (total > 0)
    out[ok] = (g[ok] - n[ok]) / total[ok]
    return out


def landsat_reflectance(dn: np.ndarray) -> np.ndarray:
    """Landsat Collection 2 Level-2 digital numbers to surface reflectance (0 = no data)."""
    r = dn.astype("float32") * LANDSAT_SCALE + LANDSAT_OFFSET
    r[dn == 0] = np.nan
    return r


def landsat_clear(qa: np.ndarray) -> np.ndarray:
    """True where the Landsat QA_PIXEL band says the pixel is clear."""
    bad = np.zeros(qa.shape, dtype=bool)
    for bit in LANDSAT_BAD_BITS:
        bad |= (qa.astype("uint16") >> bit) & 1 == 1
    return ~bad


def s2_reflectance(dn: np.ndarray, baseline: float) -> np.ndarray:
    """Sentinel-2 L2A digital numbers to reflectance.

    From processing baseline 04.00 (January 2022) ESA adds 1000 to every value, so it must be
    subtracted. Forgetting it shifts NDWI for every image after 2022 and would fake a trend.
    """
    offset = 1000.0 if baseline >= 4.0 else 0.0
    r = (dn.astype("float32") - offset) / 10000.0
    r[dn == 0] = np.nan
    return r


def s2_clear(scl: np.ndarray) -> np.ndarray:
    """True where the Sentinel-2 scene classification is clear ground or water."""
    return ~np.isin(scl, S2_BAD_SCL)


def median_composite(stack: np.ndarray, min_count: int = 3) -> tuple[np.ndarray, np.ndarray]:
    """Median over time (axis 0), ignoring NaN.

    Returns the composite and the number of clear observations per pixel. Pixels seen clear
    fewer than `min_count` times are left as NaN: one image is not enough to trust.
    """
    count = np.isfinite(stack).sum(axis=0)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)  # "All-NaN slice" where never clear
        med = np.nanmedian(stack, axis=0)
    med[count < min_count] = np.nan
    return med.astype("float32"), count


def otsu(values: np.ndarray) -> float:
    """Otsu threshold over the finite values."""
    v = values[np.isfinite(values)]
    if v.size < 100:
        raise ValueError("too few valid pixels to pick a threshold")
    return float(threshold_otsu(v, nbins=256))


def local_threshold(index: np.ndarray, sea: np.ndarray, width_px: int) -> float:
    """Otsu threshold from the pixels near the coast only (as CoastSat does).

    The whole picture also holds roofs, roads and fields, which pull the threshold away
    from the value that separates wet sand from water. A band of `width_px` on both sides
    of the first-guess sea edge holds just the two classes that meet at the shoreline.
    """
    from scipy import ndimage as ndi

    band = ndi.binary_dilation(sea, iterations=width_px) & ~ndi.binary_erosion(sea, iterations=width_px)
    return otsu(np.where(band, index, np.nan))


def midpoint_threshold(index: np.ndarray, sea: np.ndarray, near_px: int, far_px: int) -> float:
    """Half-way between the sea's and the land's typical index right at the coast.

    A pixel that is half water, half sand sits about half-way between the two, so this
    value marks where the waterline crosses the pixel, whatever the satellite. Otsu's cut
    depends on how many sea and land pixels there are and on the sensor's response; the
    midpoint uses each satellite's own water and sand values, so Landsat 5, 7, 8, 9 and
    Sentinel-2 all trace the same physical line. Pixels 0..near_px from the edge are mixed
    and skipped; near_px..far_px on each side give the pure values.
    """
    from scipy import ndimage as ndi

    def ring(mask: np.ndarray) -> np.ndarray:
        far = ndi.binary_erosion(mask, iterations=far_px)
        near = ndi.binary_erosion(mask, iterations=near_px)
        return near & ~far

    water = index[ring(sea) & np.isfinite(index)]
    land = index[ring(~sea) & np.isfinite(index)]
    if water.size < 50 or land.size < 50:
        return otsu(index)
    return float((np.median(water) + np.median(land)) / 2)


def edge_threshold(index: np.ndarray, sea: np.ndarray, px_m: float, reach_m: float = 150.0) -> float:
    """The index value where it changes fastest across the coast: the edge itself.

    Near a bright beach, light scattered in the air raises near-infrared over the first
    hundreds of metres of water (the "adjacency effect"), more for some satellites than
    others. Any rule built on the open-water value (Otsu, half-way) then drifts with the
    sensor. The steepest point of the land-to-sea profile does not: it is where the
    waterline is. Profiles are taken along the gradient of a smoothed sea mask, every pixel
    of the first-guess coast, and the value at the median steepest point is returned.
    """
    from scipy import ndimage as ndi

    idx = np.nan_to_num(index, nan=0.0)
    # Distance to the first-guess edge in metres: negative on land, positive at sea.
    d_sea = ndi.distance_transform_edt(sea) * px_m
    d_land = ndi.distance_transform_edt(~sea) * px_m
    signed = np.where(sea, d_sea - px_m / 2, -(d_land - px_m / 2))
    near = np.abs(signed) <= reach_m
    bins = np.arange(-reach_m, reach_m + px_m, px_m / 2)
    which = np.digitize(signed[near], bins)
    vals = idx[near]
    prof = np.array([np.median(vals[which == k]) if np.any(which == k) else np.nan
                     for k in range(1, len(bins))])
    ok = np.isfinite(prof)
    if ok.sum() < 5:
        return otsu(index)
    centres = (bins[:-1] + bins[1:]) / 2
    prof = np.interp(centres, centres[ok], prof[ok])
    grad = np.gradient(prof)
    k = int(np.argmax(grad))
    return float(prof[k])


def sea_mask(index: np.ndarray, threshold: float, min_hole_px: int = 50) -> np.ndarray:
    """The open sea: the largest connected body of water.

    Lakes, pools and salt pans inland are dropped (they are not the Caspian). Small holes
    inside the sea (boats, oil platforms, piers) are filled so they do not create fake coast.
    Missing pixels count as land; the caller reports how many there were.
    """
    water = np.nan_to_num(index, nan=-1.0) > threshold
    labels, n = ndimage.label(water)
    if n == 0:
        return np.zeros(index.shape, dtype=bool)
    sizes = ndimage.sum(water, labels, index=np.arange(1, n + 1))
    sea = labels == (int(np.argmax(sizes)) + 1)

    land = ~sea
    holes, nh = ndimage.label(land)
    if nh:
        ids = np.arange(1, nh + 1)
        hole_sizes = ndimage.sum(land, holes, index=ids)
        # Share of each "land" patch that is really missing data (too few clear images, as in
        # the 1980s): such patches inside the sea are gaps, not islands.
        missing = ndimage.sum(np.isnan(index), holes, index=ids) / np.maximum(hole_sizes, 1)
        # Small patches are filled only if the sea encloses them (they do not touch the
        # picture's edge); patches that are almost all missing data are gaps even at the edge.
        edge = np.unique(np.r_[holes[0], holes[-1], holes[:, 0], holes[:, -1]])
        inside = ~np.isin(ids, edge)
        fill = ids[(inside & ((hole_sizes < min_hole_px) | (missing > 0.5))) | (missing > 0.8)]
        sea |= np.isin(holes, fill)
    return sea
