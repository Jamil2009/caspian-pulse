"""From water pictures to measured shoreline movement. Pure geometry, unit-tested.

1. Shoreline: the line where NDWI crosses the threshold, traced between pixels (sub-pixel),
   only along the open sea.
2. Transects: lines perpendicular to the coast every 100 m, like the U.S. Geological Survey's
   Digital Shoreline Analysis System (DSAS).
3. On each transect: where each year's shoreline crosses it, then a straight-line fit of
   position against year. The slope is the retreat rate in metres per year, with its
   standard error.
"""

from dataclasses import dataclass

import numpy as np
from scipy import ndimage
from shapely.geometry import LineString, MultiPoint, Point
from skimage import measure

Affine6 = tuple[float, float, float, float, float, float]  # a, b, c, d, e, f (GDAL order)


def shoreline_px(ndwi: np.ndarray, sea: np.ndarray, threshold: float, margin: int = 2,
                 min_points: int = 20) -> list[np.ndarray]:
    """Sub-pixel shoreline of the open sea as (row, col) point arrays.

    Only pixels within `margin` of the sea mask take part, so inland lakes never produce a
    line. Pieces running along the edge of the picture are cut away: there the line follows
    the frame, not the coast.
    """
    near = ndimage.binary_dilation(sea, iterations=margin)
    field = np.where(near, np.nan_to_num(ndwi, nan=-1.0), -1.0)
    field[sea & np.isnan(ndwi)] = 1.0
    h, w = field.shape
    pieces: list[np.ndarray] = []
    for c in measure.find_contours(field, threshold):
        inside = (c[:, 0] > 1) & (c[:, 0] < h - 2) & (c[:, 1] > 1) & (c[:, 1] < w - 2)
        # split where the contour touches the frame
        idx = np.flatnonzero(np.diff(np.r_[0, inside.astype(int), 0]))
        for start, stop in zip(idx[::2], idx[1::2]):
            if stop - start >= min_points:
                pieces.append(c[start:stop])
    return pieces


def to_world(rc: np.ndarray, t: Affine6) -> np.ndarray:
    """(row, col) pixel positions to map x, y (metres), through pixel centres."""
    a, b, c, d, e, f = t
    col = rc[:, 1] + 0.5
    row = rc[:, 0] + 0.5
    return np.column_stack([a * col + b * row + c, d * col + e * row + f])


def to_pixel(xy: np.ndarray, t: Affine6) -> np.ndarray:
    """Map x, y to fractional (row, col) for an axis-aligned grid."""
    a, _, c, _, e, f = t
    return np.column_stack([(xy[:, 1] - f) / e - 0.5, (xy[:, 0] - c) / a - 0.5])


def smooth_line(xy: np.ndarray, window_m: float) -> np.ndarray:
    """Moving average along the line: removes the pixel staircase, keeps the coast's shape."""
    seg = np.hypot(*np.diff(xy, axis=0).T)
    s = np.r_[0, np.cumsum(seg)]
    if s[-1] < window_m * 2:
        return xy
    step = 10.0
    grid = np.arange(0, s[-1], step)
    x = np.interp(grid, s, xy[:, 0])
    y = np.interp(grid, s, xy[:, 1])
    k = max(1, int(window_m / step))
    kernel = np.ones(k)
    # Near the ends the window just gets shorter (divide by how many points it really
    # covered); repeating the end point instead would drag the line sideways there.
    count = np.convolve(np.ones_like(x), kernel, mode="same")
    xs = np.convolve(x, kernel, mode="same") / count
    ys = np.convolve(y, kernel, mode="same") / count
    return np.column_stack([xs, ys])


@dataclass
class Transect:
    id: int
    origin: tuple[float, float]  # on the baseline
    normal: tuple[float, float]  # unit vector pointing out to sea
    half_length: float

    @property
    def line(self) -> LineString:
        ox, oy = self.origin
        nx, ny = self.normal
        L = self.half_length
        return LineString([(ox - nx * L, oy - ny * L), (ox + nx * L, oy + ny * L)])


def transects(baseline: np.ndarray, spacing: float, half_length: float, is_sea) -> list[Transect]:
    """Perpendiculars to the baseline every `spacing` metres.

    `is_sea(x, y) -> bool` decides which side is the sea, so every normal points seaward.
    """
    line = LineString(baseline)
    out: list[Transect] = []
    for i, d in enumerate(np.arange(spacing / 2, line.length, spacing)):
        p = line.interpolate(d)
        a = line.interpolate(max(d - 25, 0))
        b = line.interpolate(min(d + 25, line.length))
        tx, ty = b.x - a.x, b.y - a.y
        n = np.hypot(tx, ty)
        if n == 0:
            continue
        nx, ny = -ty / n, tx / n
        probe = 0.5 * half_length
        sea_plus = is_sea(p.x + nx * probe, p.y + ny * probe)
        sea_minus = is_sea(p.x - nx * probe, p.y - ny * probe)
        if sea_plus == sea_minus:
            continue  # both sides land or both sea: a pier, a spit or the frame; not usable
        if sea_minus:
            nx, ny = -nx, -ny
        out.append(Transect(i, (p.x, p.y), (nx, ny), half_length))
    return out


def crossing(t: Transect, shore: list[LineString]) -> float | None:
    """Signed distance (m, positive = seaward) from the baseline to the shoreline on this transect.

    If the line crosses several times (a small bay, a pier), the crossing nearest the
    baseline is used.
    """
    best: float | None = None
    for s in shore:
        hit = t.line.intersection(s)
        if hit.is_empty:
            continue
        pts = [hit] if isinstance(hit, Point) else list(getattr(hit, "geoms", []))
        if isinstance(hit, MultiPoint):
            pts = list(hit.geoms)
        for p in pts:
            if not isinstance(p, Point):
                continue
            d = (p.x - t.origin[0]) * t.normal[0] + (p.y - t.origin[1]) * t.normal[1]
            if best is None or abs(d) < abs(best):
                best = d
    return best


@dataclass
class Rate:
    rate: float  # m/year, positive = shoreline moved seaward (the sea retreated)
    se: float  # standard error of the rate
    r2: float
    n: int
    net: float  # metres moved between the first and last year
    x_mean: float = 0.0
    y_mean: float = 0.0

    def predict(self, x: float) -> float:
        """Position on the fitted line at x (a year, or a sea level)."""
        return self.y_mean + self.rate * (x - self.x_mean)


def linear_rate(years: np.ndarray, positions: np.ndarray) -> Rate | None:
    """Least-squares slope of position over time (DSAS "linear regression rate")."""
    ok = np.isfinite(positions)
    x, y = years[ok].astype(float), positions[ok].astype(float)
    if x.size < 3:
        return None
    xm = x - x.mean()
    slope = float((xm * (y - y.mean())).sum() / (xm**2).sum())
    resid = y - (y.mean() + slope * xm)
    ss_tot = float(((y - y.mean()) ** 2).sum())
    r2 = 1 - float((resid**2).sum()) / ss_tot if ss_tot > 0 else 1.0
    se = float(np.sqrt((resid**2).sum() / (x.size - 2) / (xm**2).sum()))
    order = np.argsort(x)
    return Rate(slope, se, r2, int(x.size), float(y[order[-1]] - y[order[0]]), float(x.mean()), float(y.mean()))
