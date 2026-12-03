"""Real-colour satellite pictures of each area for every period, for the website.

    python pipeline/rgb.py bilgah shikhov

Same summers and cloud masks as composite.py, but red, green and blue bands, so the slider on
the site shows what the satellites actually saw. Sentinel-2 (10 m) is used where it exists
(2020, 2025), Landsat (30 m) before. One stretch is used for every year and sensor, so a
change in colour between years is a change on the ground, not in processing.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image

from areas import AREAS, EPOCHS, Area
from composite import MAX_CLOUD, catalog, load, summer
from water import S2_BAD_SCL, landsat_clear, landsat_reflectance, s2_reflectance

OUT = Path(__file__).resolve().parent.parent / "out"
# Reflectance shown as black and white; gamma lifts the dark land without washing out the sea.
LOW, HIGH, GAMMA = 0.0, 0.30, 0.8


def to_png(rgb: np.ndarray, path: Path) -> None:
    x = np.clip((rgb - LOW) / (HIGH - LOW), 0, 1) ** GAMMA
    x = np.nan_to_num(x, nan=0.0)
    Image.fromarray((x * 255).astype("uint8")).save(path, optimize=True)


def median_rgb(stack: dict[str, np.ndarray]) -> np.ndarray:
    import warnings

    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        return np.dstack([np.nanmedian(stack[b], axis=0) for b in ("r", "g", "b")])


def landsat_rgb(area: Area, start: str, end: str):
    items = summer(catalog.search(collections=["landsat-c2-l2"], bbox=area.bbox, datetime=f"{start}/{end}",
                                  query={"eo:cloud_cover": {"lt": MAX_CLOUD}}).items(), area.max_days)
    if not items:
        return None
    native = area.landsat_res == 30
    ds = load(items, bands=["red", "green", "blue", "qa_pixel"], bbox=area.bbox, crs=area.crs,
              resolution=area.landsat_res, anchor="center" if native else "edge",
              resampling={"*": "bilinear" if native else "average", "qa_pixel": "nearest"},
              groupby="solar_day", fail_on_error=False)
    clear = landsat_clear(ds["qa_pixel"].values)
    out = {}
    for b, name in (("r", "red"), ("g", "green"), ("b", "blue")):
        v = landsat_reflectance(ds[name].values)
        v[~clear] = np.nan
        out[b] = v
    return median_rgb(out)


def s2_rgb(area: Area, start: str, end: str):
    items = summer(catalog.search(collections=["sentinel-2-l2a"], bbox=area.bbox, datetime=f"{start}/{end}",
                                  query={"eo:cloud_cover": {"lt": MAX_CLOUD}}).items())
    if not items:
        return None
    ds = load(items, bands=["B04", "B03", "B02", "SCL"], bbox=area.bbox, crs=area.crs,
              resolution=area.s2_res, groupby="solar_day", fail_on_error=False)
    baseline = {it.datetime.date(): float(it.properties.get("s2:processing_baseline", "0") or 0) for it in items}
    clear = ~np.isin(ds["SCL"].values, S2_BAD_SCL)
    out = {k: np.empty(ds["B04"].shape, dtype="float32") for k in ("r", "g", "b")}
    for t, ts in enumerate(ds.time.values):
        day = ts.astype("datetime64[D]").item()
        bl = baseline.get(day, 4.0 if day.year >= 2022 else 0.0)
        for k, name in (("r", "B04"), ("g", "B03"), ("b", "B02")):
            out[k][t] = s2_reflectance(ds[name].values[t], bl)
    for k in out:
        out[k][~clear] = np.nan
    return median_rgb(out)


def process(area: Area) -> None:
    folder = OUT / area.key / "rgb"
    folder.mkdir(parents=True, exist_ok=True)
    for e in EPOCHS:
        use_s2 = area.s2_res is not None and e.start >= "2019"
        path = folder / f"{e.label}.png"
        if path.exists():
            continue
        rgb = s2_rgb(area, e.start, e.end) if use_s2 else landsat_rgb(area, e.start, e.end)
        if rgb is None:
            print(area.key, e.label, "no images")
            continue
        to_png(rgb, path)
        print(area.key, e.label, "s2" if use_s2 else "landsat", rgb.shape)


if __name__ == "__main__":
    for key in sys.argv[1:] or ["bilgah", "shikhov"]:
        process(AREAS[key])
