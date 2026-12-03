"""Measure how far and how fast the shoreline moved, transect by transect.

    python pipeline/measure.py bilgah shikhov

Reads the water pictures from composite.py, traces each period's shoreline, casts a
transect every 100 m and fits the retreat rate. Transects at piers, breakwaters and ports
(from OpenStreetMap) are marked "artificial"; ones whose rate disagrees sharply with their
neighbours are marked "uncertain". Both are left out of the statistics but kept on the map.
"""

import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from pyproj import Transformer
from shapely.geometry import LineString, shape
from shapely.ops import unary_union

from areas import AREAS, Area
from water import edge_threshold, sea_mask
from shoreline import (
    crossing,
    linear_rate,
    shoreline_px,
    smooth_line,
    to_pixel,
    to_world,
    transects,
)

OUT = Path(__file__).resolve().parent.parent / "out"
FALL_FROM = 1995  # the Caspian has been falling since the mid-1990s: rates use 1995 onward
ARTIFICIAL_BUFFER = 120.0  # metres around piers and breakwaters
# A transect whose rate differs from its neighbours' median by more than this (and by more
# than 3 standard errors) is "uncertain": a pier missing from the map, a boat ramp, a drain.
OUTLIER_M_YR = 2.0
NEIGHBOURS = 5  # on each side
# A "fixed" shore: the sea fell by metres but the waterline moved less than 10 m per metre of
# drop, i.e. a slope steeper than 10 %. Caspian sand beaches measure 20-100 m per metre, so
# this is a wall (no movement at all), a stone embankment (a few metres) or a rocky shore.
# Found this way at Bilgah's north shore and confirmed on the ground: concrete embankment.
FIXED_M_PER_M = 10.0
# Periods with too few clear images (Shikhov 1985: 5 scenes, 30 % of pixels never clear)
# draw false coastlines; they are left out.
MIN_CLEAR_OBS = 5
MAX_MISSING = 0.05
# 2030 scenarios: how fast the sea keeps falling after 2025 (m/year). The last 5 years of
# NASA's record average about 0.2 m/year; the scenarios bracket it.
SCENARIOS = {"slow": 0.10, "trend": 0.20, "fast": 0.30}
FORECAST_YEARS = 5
LEVELS = json.loads((Path(__file__).resolve().parent.parent / "data" / "levels.json").read_text())["epochs"]
OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]


def overpass(query: str) -> bytes:
    """Ask the public OpenStreetMap servers, retrying: they are often busy."""
    last: Exception | None = None
    for attempt in range(6):
        url = OVERPASS[attempt % len(OVERPASS)]
        req = urllib.request.Request(url, data=urllib.parse.urlencode({"data": query}).encode(),
                                     headers={"User-Agent": "xezer-shoreline-research/0.1"})
        try:
            body = urllib.request.urlopen(req, timeout=90).read()
            json.loads(body)["elements"]  # an error page is HTML, not JSON: retry
            return body
        except Exception as e:  # noqa: BLE001 - any network failure: try again
            last = e
            time.sleep(5 * (attempt + 1))
    raise RuntimeError(f"OpenStreetMap servers did not answer: {last}")


def load(area: Area):
    """Water pictures per (year, sensor), with the shoreline threshold.

    composite.py's Otsu cut gives a first-guess sea; the final threshold is the value at the
    steepest point of the land-to-sea profile (water.edge_threshold), which is the same
    physical edge for every satellite.
    """
    out = {}
    summary = json.loads((OUT / area.key / "summary.json").read_text())
    good = {(r["epoch"], r["sensor"]) for r in summary
            if r["median_clear_obs"] >= MIN_CLEAR_OBS and r["missing_share"] <= MAX_MISSING}
    for f in sorted((OUT / area.key).glob("*_*.npz")):
        epoch, sensor = f.stem.split("_")
        if (epoch, sensor) not in good:
            print(f"  {area.key}: skipping {epoch} {sensor} (too few clear images)")
            continue
        z = np.load(f)
        transform = tuple(float(v) for v in z["transform"])
        thr = edge_threshold(z["ndwi"], z["sea"], abs(transform[0]))
        out[(int(epoch), sensor)] = (z["ndwi"], sea_mask(z["ndwi"], thr), thr, transform)
    return out


def lines_for(ndwi, sea, thr, t) -> list[LineString]:
    return [LineString(to_world(p, t)) for p in shoreline_px(ndwi, sea, thr)]


def osm_structures(area: Area, to_utm: Transformer):
    """Piers, breakwaters, groynes and ports from OpenStreetMap (cached)."""
    cache = OUT / area.key / "osm.json"
    if not cache.exists():
        w, s, e, n = area.bbox
        q = (f'[out:json][timeout:60];('
             f'way["man_made"~"pier|breakwater|groyne|quay|embankment"]({s},{w},{n},{e});'
             f'way["landuse"~"port|harbour|industrial"]({s},{w},{n},{e});'
             f'way["leisure"="marina"]({s},{w},{n},{e}););out geom;')
        cache.write_bytes(overpass(q))
    geoms = []
    for el in json.loads(cache.read_text())["elements"]:
        pts = [to_utm.transform(p["lon"], p["lat"]) for p in el.get("geometry", [])]
        if len(pts) >= 2:
            geoms.append(LineString(pts))
    return unary_union(geoms).buffer(ARTIFICIAL_BUFFER) if geoms else None


def process(area: Area) -> dict:
    data = load(area)
    to_utm = Transformer.from_crs("EPSG:4326", area.crs, always_xy=True)
    to_wgs = Transformer.from_crs(area.crs, "EPSG:4326", always_xy=True)

    years = sorted(y for (y, s) in data if s == "landsat")
    shores = {y: lines_for(*data[(y, "landsat")]) for y in years}
    newest = max(years)
    ref_key = (newest, "s2") if (newest, "s2") in data else (newest, "landsat")
    ref_ndwi, ref_sea, ref_thr, ref_t = data[ref_key]
    ref_lines = lines_for(ref_ndwi, ref_sea, ref_thr, ref_t)

    def is_sea(x: float, y: float) -> bool:
        r, c = to_pixel(np.array([[x, y]]), ref_t)[0]
        r, c = int(round(r)), int(round(c))
        h, w = ref_sea.shape
        return 0 <= r < h and 0 <= c < w and bool(ref_sea[r, c])

    # Baseline: the newest detailed shoreline, smoothed over 500 m so transects are not
    # twisted by every small bump.
    smooth_m = 5 * area.spacing_m
    base_pieces = [smooth_line(np.asarray(l.coords), smooth_m) for l in ref_lines if l.length > 10 * area.spacing_m]
    ts = [t for piece in base_pieces for t in transects(piece, area.spacing_m, area.half_length_m, is_sea)]
    # Around sharp headlands neighbouring transects fan out and cross; a crossing transect
    # would measure the same stretch of coast twice from different angles, so it is dropped.
    keep = []
    for t in ts:
        if not any(t.line.intersects(k.line) for k in keep[-3:]):
            keep.append(t)
    ts = keep
    for i, t in enumerate(ts):
        t.id = i

    structures = osm_structures(area, to_utm) if area.use_osm else None
    pos = np.array([[crossing(t, shores[y]) for y in years] for t in ts], dtype=float)
    s2_check = None
    if (newest, "s2") in data:
        s2 = ref_lines
        s2_pos = np.array([crossing(t, s2) for t in ts], dtype=float)
        s2_check = s2_pos - pos[:, years.index(newest)]

    yr = np.array(years)
    fall = yr >= FALL_FROM
    fits = [linear_rate(yr[fall], pos[i][fall]) for i in range(len(ts))]
    # Shoreline against sea level instead of against time: the slope is how many metres the
    # shore moves for each metre the sea drops, i.e. 1 / tan(seabed slope). It turns the
    # physics of the plan (dx = dh / tan a) into numbers measured on each transect.
    lv_years = [y for y in yr[fall] if str(y) in LEVELS]
    lv = np.array([LEVELS[str(y)]["level_m"] for y in lv_years])
    lv_idx = [years.index(y) for y in lv_years]
    responses = [linear_rate(lv, pos[i][lv_idx]) for i in range(len(ts))]
    h_now = LEVELS[str(newest)]["level_m"]
    forecast_pts: dict[str, list] = {k: [] for k in SCENARIOS}
    features, rates = [], []
    for i, t in enumerate(ts):
        p = pos[i]
        flag = "natural"
        if structures is not None and t.line.intersects(structures):
            flag = "artificial"
        r = fits[i]
        if r is None:
            flag = "no_data"
        elif flag == "natural":
            near = [fits[j].rate for j in range(max(0, i - NEIGHBOURS), min(len(ts), i + NEIGHBOURS + 1))
                    if j != i and fits[j] is not None]
            if len(near) >= 3:
                dev = abs(r.rate - float(np.median(near)))
                if dev > OUTLIER_M_YR and dev > 3 * r.se:
                    flag = "uncertain"
        resp = responses[i]
        m_per_m = None if resp is None else -resp.rate  # metres seaward per metre of drop
        if flag in ("natural", "uncertain") and m_per_m is not None and m_per_m < FIXED_M_PER_M:
            flag = "fixed"
        fc = {}
        if flag == "natural":
            rates.append(r)
            if resp is not None and m_per_m is not None and m_per_m > 0:
                for name, v in SCENARIOS.items():
                    d = resp.predict(h_now - v * FORECAST_YEARS)
                    fc[name] = round(d - resp.predict(h_now), 1)  # metres further than today
                    x = t.origin[0] + t.normal[0] * d
                    y = t.origin[1] + t.normal[1] * d
                    forecast_pts[name].append((t.id, x, y))
        lon_lat = [to_wgs.transform(x, y) for x, y in t.line.coords]
        features.append({
            "type": "Feature",
            "geometry": {"type": "LineString", "coordinates": [[round(a, 6), round(b, 6)] for a, b in lon_lat]},
            "properties": {
                "id": t.id, "kind": flag,
                "rate_m_yr": None if r is None else round(r.rate, 2),
                "se_m_yr": None if r is None else round(r.se, 2),
                "r2": None if r is None else round(r.r2, 3),
                "net_m": None if r is None else round(r.net, 1),
                "m_per_m_drop": None if m_per_m is None else round(m_per_m, 1),
                "level_r2": None if resp is None else round(resp.r2, 3),
                "forecast_2030_m": fc,
                "positions": {str(y): (None if not np.isfinite(v) else round(float(v), 1)) for y, v in zip(years, p)},
            },
        })
    folder = OUT / area.key
    (folder / "transects.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": features}))

    shore_features = []
    for y in years:
        for l in shores[y]:
            coords = [[round(a, 6), round(b, 6)] for a, b in (to_wgs.transform(x, yy) for x, yy in l.coords)]
            shore_features.append({"type": "Feature", "geometry": {"type": "LineString", "coordinates": coords},
                                   "properties": {"year": y, "sensor": "landsat"}})
    (folder / "shorelines.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": shore_features}))

    # The 2030 shoreline: forecast points joined along the coast, broken wherever a transect
    # is missing (artificial shore, no data), so no line jumps across a port.
    fc_features = []
    for name, pts in forecast_pts.items():
        run: list = []
        for k, (tid, x, y) in enumerate(pts):
            if run and tid - pts[k - 1][0] > 1:
                if len(run) >= 2:
                    fc_features.append((name, run))
                run = []
            run.append(to_wgs.transform(x, y))
        if len(run) >= 2:
            fc_features.append((name, run))
    (folder / "forecast.geojson").write_text(json.dumps({"type": "FeatureCollection", "features": [
        {"type": "Feature", "properties": {"scenario": n, "fall_m_yr": SCENARIOS[n], "year": 2025 + FORECAST_YEARS},
         "geometry": {"type": "LineString", "coordinates": [[round(a, 6), round(b, 6)] for a, b in run]}}
        for n, run in fc_features]}))

    rr = np.array([r.rate for r in rates])
    net = np.array([r.net for r in rates])
    kinds = [f["properties"]["kind"] for f in features]
    stats = {
        "area": area.key,
        "transects": len(ts),
        "natural": kinds.count("natural"),
        "artificial": kinds.count("artificial"),
        "no_data": kinds.count("no_data"),
        "uncertain": kinds.count("uncertain"),
        "fixed": kinds.count("fixed"),
        "period": f"{yr[fall].min()}-{yr[fall].max()}",
        "rate_median_m_yr": round(float(np.median(rr)), 2) if rr.size else None,
        "rate_p10_p90": [round(float(np.percentile(rr, 10)), 2), round(float(np.percentile(rr, 90)), 2)] if rr.size else None,
        "net_median_m": round(float(np.median(net)), 1) if net.size else None,
        "net_max_m": round(float(np.max(net)), 1) if net.size else None,
        "r2_median": round(float(np.median([r.r2 for r in rates])), 3) if rates else None,
        "se_median_m_yr": round(float(np.median([r.se for r in rates])), 2) if rates else None,
    }
    nat_props = [f["properties"] for f in features if f["properties"]["kind"] == "natural"]
    mpm = np.array([p["m_per_m_drop"] for p in nat_props if p["m_per_m_drop"] is not None])
    if mpm.size:
        stats["m_per_m_drop_median"] = round(float(np.median(mpm)), 1)
        stats["seabed_slope_median_pct"] = round(100 / float(np.median(mpm)), 2) if np.median(mpm) > 0 else None
        stats["level_r2_median"] = round(float(np.median([p["level_r2"] for p in nat_props if p["level_r2"] is not None])), 3)
        stats["forecast_2030_median_m"] = {
            n: round(float(np.median([p["forecast_2030_m"][n] for p in nat_props if n in p["forecast_2030_m"]])), 1)
            for n in SCENARIOS}
    if s2_check is not None:
        nat = np.array([k == "natural" for k in kinds])
        d = s2_check[nat & np.isfinite(s2_check)]
        stats["landsat_vs_s2_newest"] = {
            "median_m": round(float(np.median(d)), 1),
            "mean_abs_m": round(float(np.mean(np.abs(d))), 1),
            "n": int(d.size),
        }
    (folder / "stats.json").write_text(json.dumps(stats, indent=2))
    figure(area, folder, ts, features, shores, years)
    return stats


def figure(area, folder, ts, features, shores, years):
    fig, ax = plt.subplots(figsize=(12, 8), dpi=110)
    colors = plt.cm.plasma(np.linspace(0, 0.9, len(years)))
    for c, y in zip(colors, years):
        for i, l in enumerate(shores[y]):
            x, yy = l.xy
            ax.plot(x, yy, color=c, lw=0.9, label=str(y) if i == 0 else None)
    cmap = plt.cm.RdYlBu_r
    for t, f in zip(ts, features):
        p = f["properties"]
        x, y = t.line.xy
        if p["kind"] == "natural":
            ax.plot(x, y, color=cmap(np.clip(p["rate_m_yr"] / 8.0, 0, 1)), lw=1.4)
        elif p["kind"] == "fixed":
            ax.plot(x, y, color="0.35", lw=1.2, ls="--")
        else:
            ax.plot(x, y, color="0.7", lw=0.8, ls=":")
    sm = plt.cm.ScalarMappable(cmap=cmap, norm=plt.Normalize(0, 8))
    fig.colorbar(sm, ax=ax, shrink=0.6, label="shoreline moved seaward, m/year (1995-2025)")
    ax.set_title(f"{area.name}: transects every {area.spacing_m:.0f} m (dashed = wall or embankment, dotted = artificial or uncertain; both left out)")
    ax.set_aspect("equal")
    ax.legend(loc="lower left", fontsize=8)
    ax.set_axis_off()
    fig.tight_layout()
    fig.savefig(folder / "rates.png")
    plt.close(fig)


if __name__ == "__main__":
    for key in sys.argv[1:] or ["bilgah", "shikhov"]:
        print(json.dumps(process(AREAS[key]), indent=1))
