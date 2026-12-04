"""Pack everything the website needs into site/public/data/.

    python pipeline/export.py bilgah shikhov

Per area: real-colour pictures per period (WebP) and one data.json with the shorelines,
transects, 2030 forecast lines and statistics, all in the pictures' pixel coordinates, so
the site draws them straight over the images with no map library and no outside tiles
(works offline and in mainland China). Plus levels.json: the Caspian level per year.
"""

import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Transformer
from shapely.geometry import LineString

from areas import AREAS, Area

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "out"
SITE = ROOT / "site" / "public" / "data"


def reference_grid(area: Area):
    """The finest grid of the newest period: the frame every picture and line is placed in."""
    best = None
    for f in (OUT / area.key).glob("*_*.npz"):
        z = np.load(f)
        t = tuple(float(v) for v in z["transform"])
        if best is None or abs(t[0]) < abs(best[0][0]) or (abs(t[0]) == abs(best[0][0]) and f.stem > best[2]):
            best = (t, z["ndwi"].shape, f.stem)
    assert best is not None, f"no composites for {area.key}"
    return best[0], best[1]


def project(coords, to_utm: Transformer, t) -> list[list[float]]:
    a, _, c, _, e, f = t
    out = []
    for lon, lat in coords:
        x, y = to_utm.transform(lon, lat)
        out.append([round((x - c) / a, 1), round((y - f) / e, 1)])
    return out


def simplify(points: list[list[float]], tol: float = 0.4) -> list[list[float]]:
    """Douglas-Peucker simplification in picture pixels: the line keeps its shape within `tol`."""
    if len(points) < 3:
        return points
    line = LineString(points).simplify(tol, preserve_topology=False)
    return [[round(x, 1), round(y, 1)] for x, y in line.coords]


def shore_tolerance(area: Area) -> tuple[float, float]:
    """(simplify tolerance, shortest piece kept), in pixels. The overview's coast has
    thousands of islets and reed patches; at 200 m per pixel the ones shorter than ~2 km
    add weight without adding meaning."""
    return (1.0, 10.0) if area.s2_res is None else (0.4, 0.0)


def uncovered_layers(area: Area, folder: Path, size: tuple[int, int]) -> dict:
    """For every period: the seabed that was sea in the first good period and is land now.

    Landsat only, so every year is compared on the same sensor and grid. Each layer is a
    transparent PNG in the picture frame; its area is given in hectares. It counts all new
    land, including land filled in by construction, which is why the site calls it "land
    that was sea", not "retreat".
    """
    from measure import load  # same thresholds and gap rules as the measurements

    data = load(area)
    years = sorted(y for (y, s) in data if s == "landsat")
    if not years:
        return {}
    # Counted from the sea's peak (1995), like every other number on the site.
    from measure import FALL_FROM

    first = FALL_FROM if FALL_FROM in years else years[0]
    base_sea = data[(first, "landsat")][1]
    px_m = abs(data[(first, "landsat")][3][0])
    colour = np.array([255, 208, 63], dtype=np.uint8)  # the site's forecast yellow
    out = {"from": first, "hectares": {}}
    for old in folder.glob("new-land-*.png"):  # layers from an earlier export
        old.unlink()
    for y in [y for y in years if y > first]:
        sea = data[(y, "landsat")][1]
        if sea.shape != base_sea.shape:
            continue
        new_land = base_sea & ~sea
        out["hectares"][str(y)] = round(float(new_land.sum()) * px_m * px_m / 10_000, 1)
        # Smooth the 30 m pixel steps when enlarging to the picture frame.
        m = Image.fromarray((new_land * 255).astype(np.uint8)).resize(size, Image.Resampling.BILINEAR)
        alpha = (np.asarray(m) > 127).astype(np.uint8) * 150
        rgba = np.dstack([np.broadcast_to(colour, (*alpha.shape, 3)), alpha])
        Image.fromarray(rgba, "RGBA").save(folder / f"new-land-{y}.png", optimize=True)
    return out


def process(area: Area) -> dict:
    t, shape = reference_grid(area)
    h, w = shape
    to_utm = Transformer.from_crs("EPSG:4326", area.crs, always_xy=True)
    folder = SITE / area.key
    folder.mkdir(parents=True, exist_ok=True)

    # Pictures: resized to the reference frame, saved as WebP.
    years = []
    for png in sorted((OUT / area.key / "rgb").glob("*.png")):
        img = Image.open(png).convert("RGB")
        if img.size != (w, h):
            img = img.resize((w, h), Image.Resampling.BICUBIC)
        img.save(folder / f"{png.stem}.webp", quality=82, method=6)
        years.append(int(png.stem))

    uncovered = uncovered_layers(area, folder, (w, h))

    shores_gj = json.loads((OUT / area.key / "shorelines.geojson").read_text())
    shorelines: dict[str, list] = {}
    tol, shortest = shore_tolerance(area)
    for feat in shores_gj["features"]:
        y = str(feat["properties"]["year"])
        pts = project(feat["geometry"]["coordinates"], to_utm, t)
        if shortest and LineString(pts).length < shortest:
            continue
        shorelines.setdefault(y, []).append(simplify(pts, tol))

    tr_gj = json.loads((OUT / area.key / "transects.geojson").read_text())
    transects = []
    for feat in tr_gj["features"]:
        p = feat["properties"]
        a_pt, b_pt = project(feat["geometry"]["coordinates"], to_utm, t)
        transects.append({
            "id": p["id"], "kind": p["kind"], "a": a_pt, "b": b_pt,
            "rate": p["rate_m_yr"], "se": p["se_m_yr"], "net": p["net_m"],
            "mPerM": p["m_per_m_drop"], "forecast": p["forecast_2030_m"], "positions": p["positions"],
        })

    fc_gj = json.loads((OUT / area.key / "forecast.geojson").read_text())
    forecast: dict[str, list] = {}
    for feat in fc_gj["features"]:
        forecast.setdefault(feat["properties"]["scenario"], []).append(
            simplify(project(feat["geometry"]["coordinates"], to_utm, t)))

    stats = json.loads((OUT / area.key / "stats.json").read_text())
    data = {
        "key": area.key,
        "bbox": area.bbox,
        "image": {"width": w, "height": h, "pixelM": abs(t[0]), "years": years},
        "shorelines": shorelines,
        "transects": transects,
        "forecast": forecast,
        "stats": stats,
        "uncovered": uncovered,
    }
    (folder / "data.json").write_text(json.dumps(data, separators=(",", ":")))
    return {"key": area.key, "years": years, "size": (w, h),
            "kb": round((folder / "data.json").stat().st_size / 1024, 1)}


def levels() -> None:
    lv = json.loads((ROOT / "data" / "levels.json").read_text())
    out = {"source": lv["source"], "datum": lv["datum"],
           "yearly": lv["yearly"], "epochs": {k: v["level_m"] for k, v in lv["epochs"].items()}}
    (SITE / "levels.json").write_text(json.dumps(out, separators=(",", ":")))


if __name__ == "__main__":
    SITE.mkdir(parents=True, exist_ok=True)
    levels()
    for key in sys.argv[1:] or ["bilgah", "shikhov"]:
        print(process(AREAS[key]))
