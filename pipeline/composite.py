"""Build one water picture per area and epoch from the satellite archive.

    python pipeline/composite.py bilgah shikhov

For every epoch: find the summer images, mask clouds, compute NDWI per image, take the
median, pick the threshold with Otsu, keep the sea. Saves the arrays to out/<area>/ and a
preview with every epoch's shoreline drawn over the newest picture.
"""

import json
import sys
from datetime import datetime
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import planetary_computer
import pystac_client
from odc.stac import load
from skimage import measure

from areas import AREAS, EPOCHS, SUMMER, Area, Epoch
from water import (
    landsat_clear,
    landsat_reflectance,
    median_composite,
    ndwi,
    otsu,
    s2_clear,
    s2_reflectance,
    sea_mask,
)

OUT = Path(__file__).resolve().parent.parent / "out"
STAC = "https://planetarycomputer.microsoft.com/api/stac/v1"
MAX_CLOUD = 40  # per scene; clouds inside our small box are masked pixel by pixel anyway

catalog = pystac_client.Client.open(STAC, modifier=planetary_computer.sign_inplace)


def summer(items, max_days: int | None = None):
    """Summer images; with `max_days`, only those from the clearest days."""
    items = [it for it in items if SUMMER[0] <= it.datetime.month <= SUMMER[1]]
    if max_days is None:
        return items
    by_day: dict = {}
    for it in items:
        by_day.setdefault(it.datetime.date(), []).append(it)
    def cloud(day_items):
        return sum(i.properties.get("eo:cloud_cover", 100) for i in day_items) / len(day_items)
    days = sorted(by_day.values(), key=cloud)[:max_days]
    return [it for d in days for it in d]


def landsat_epoch(area: Area, epoch: Epoch):
    items = summer(
        catalog.search(
            collections=["landsat-c2-l2"],
            bbox=area.bbox,
            datetime=f"{epoch.start}/{epoch.end}",
            query={"eo:cloud_cover": {"lt": MAX_CLOUD}},
        ).items(),
        area.max_days,
    )
    # Landsat 7 after May 2003 has a broken scan-line corrector (stripes of no data); it is
    # fine inside a median as long as other satellites fill the gaps, so it is kept.
    if not items:
        return None
    # Landsat's own 30 m grid has pixel CENTRES on round numbers (edges at ...15 m). Loading
    # it onto a grid with EDGES on round numbers and nearest-pixel resampling slid every
    # image by half a pixel (15 m east, 15 m south): found by comparing with Sentinel-2 on a
    # concrete seawall. anchor="center" keeps the native grid; bilinear/average resampling
    # handles scenes from a neighbouring UTM zone. The cloud mask is a bit field: nearest only.
    native = area.landsat_res == 30
    ds = load(items, bands=["green", "nir08", "qa_pixel"], bbox=area.bbox, crs=area.crs,
              resolution=area.landsat_res, anchor="center" if native else "edge",
              resampling={"*": "bilinear" if native else "average", "qa_pixel": "nearest"},
              groupby="solar_day", fail_on_error=False)
    g = landsat_reflectance(ds["green"].values)
    n = landsat_reflectance(ds["nir08"].values)
    idx = ndwi(g, n)
    idx[~landsat_clear(ds["qa_pixel"].values)] = np.nan
    return idx, ds, len(items), sorted({it.properties["platform"] for it in items})


def s2_epoch(area: Area, epoch: Epoch):
    if area.s2_res is None or epoch.end < "2016":
        return None
    items = summer(
        catalog.search(
            collections=["sentinel-2-l2a"],
            bbox=area.bbox,
            datetime=f"{epoch.start}/{epoch.end}",
            query={"eo:cloud_cover": {"lt": MAX_CLOUD}},
        ).items()
    )
    if not items:
        return None
    ds = load(items, bands=["B03", "B08", "SCL"], bbox=area.bbox, crs=area.crs,
              resolution=area.s2_res, groupby="solar_day", fail_on_error=False)
    # The +1000 offset depends on the processing baseline of each image's day.
    baseline = {}
    for it in items:
        day = it.datetime.date()
        baseline[day] = float(it.properties.get("s2:processing_baseline", "0") or 0)
    idx = np.empty(ds["B03"].shape, dtype="float32")
    for t, ts in enumerate(ds.time.values):
        day = ts.astype("datetime64[D]").item()
        b = baseline.get(day, 4.0 if day.year >= 2022 else 0.0)
        g = s2_reflectance(ds["B03"].values[t], b)
        n = s2_reflectance(ds["B08"].values[t], b)
        idx[t] = ndwi(g, n)
    idx[~s2_clear(ds["SCL"].values)] = np.nan
    return idx, ds, len(items), ["sentinel-2"]


def process(area: Area) -> None:
    folder = OUT / area.key
    folder.mkdir(parents=True, exist_ok=True)
    summary = []
    lines = {}
    background, bg_px = None, None
    for epoch in EPOCHS:
        for sensor, fn in (("landsat", landsat_epoch), ("s2", s2_epoch)):
            px = area.landsat_res if sensor == "landsat" else area.s2_res
            stem = f"{epoch.label}_{sensor}"
            # Resume: a period already built (picture + its summary row) is not downloaded again.
            if (folder / f"{stem}.npz").exists() and (folder / f"{stem}.json").exists():
                row = json.loads((folder / f"{stem}.json").read_text())
                z = np.load(folder / f"{stem}.npz")
                summary.append(row)
                lines[(epoch.label, sensor)] = (measure.find_contours(z["sea"].astype(float), 0.5), px)
                if bg_px is None or px <= bg_px:
                    background, bg_px = z["ndwi"], px
                continue
            got = fn(area, epoch)
            if got is None:
                continue
            stack, ds, n_items, platforms = got
            comp, count = median_composite(stack)
            try:
                t = otsu(comp)
            except ValueError:
                # Too few clear pixels (e.g. 2009-2011 over the north Caspian, when Landsat 5
                # was failing and Landsat 7 had stripes): leave the period out.
                print(area.key, epoch.label, sensor, "skipped: too few clear pixels")
                continue
            sea = sea_mask(comp, t)
            transform = ds.odc.geobox.affine
            np.savez_compressed(folder / f"{stem}.npz", ndwi=comp, count=count,
                                sea=sea, transform=np.array(transform)[:6])
            row = {
                "epoch": epoch.label, "sensor": sensor, "platforms": platforms,
                "scenes": n_items, "days": int(stack.shape[0]),
                "median_clear_obs": float(np.median(count)), "threshold": round(t, 3),
                "missing_share": round(float(np.isnan(comp).mean()), 4),
                "sea_km2": round(float(sea.sum()) * px * px / 1e6, 3),
            }
            summary.append(row)
            (folder / f"{stem}.json").write_text(json.dumps(row))
            print(area.key, row)
            lines[(epoch.label, sensor)] = (measure.find_contours(sea.astype(float), 0.5), px)
            # Background: the newest picture at the finest pixel size available.
            if bg_px is None or px <= bg_px:
                background, bg_px = comp, px
            del stack, ds
    (folder / "summary.json").write_text(json.dumps(summary, indent=2))
    preview(area, folder, background, bg_px, lines)


def preview(area, folder, background, bg_px, lines):
    fig, ax = plt.subplots(figsize=(12, 8), dpi=110)
    ax.imshow(background, cmap="Greys_r", vmin=-0.6, vmax=0.4)
    colors = plt.cm.plasma(np.linspace(0, 0.9, len(EPOCHS)))
    for (label, sensor), (contours, px) in lines.items():
        if sensor == "s2" and label != EPOCHS[-1].label:
            continue  # keep the picture readable: Landsat lines + the newest 10 m line
        c = colors[[e.label for e in EPOCHS].index(label)]
        scale = px / bg_px  # draw on the background's grid
        name = f"{label} ({'Landsat' if sensor == 'landsat' else 'Sentinel-2'} {px} m)"
        for cnt in contours:
            if len(cnt) < 30:
                continue
            ax.plot(cnt[:, 1] * scale + (scale - 1) / 2, cnt[:, 0] * scale + (scale - 1) / 2,
                    color=c, lw=1.6 if sensor == "s2" else 1.1,
                    ls="-" if sensor == "landsat" else "--", label=name)
            name = None
    ax.set_title(f"{area.name}: shoreline by period (background: newest NDWI, {bg_px} m)")
    ax.legend(loc="lower left", fontsize=9)
    ax.set_axis_off()
    fig.tight_layout()
    fig.savefig(folder / "shorelines.png")
    plt.close(fig)


if __name__ == "__main__":
    for key in sys.argv[1:] or list(AREAS):
        process(AREAS[key])
