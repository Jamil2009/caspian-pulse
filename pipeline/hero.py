"""Pictures for the scroll-zoom on the first screen: from the whole Caspian down to Bilgah.

    python pipeline/hero.py

The planet first, then three real-colour layers in one map grid (UTM 39N), each sharper and
smaller than the last:
  globe     the Earth seen from orbit above the Caspian, from NASA's Blue Marble (MODIS)
  caspian   the whole sea, MODIS nadir-adjusted reflectance (MCD43A4), summer 2025, 750 m
  absheron  the Absheron peninsula, Sentinel-2, summer 2025, 50 m
  bilgah    the beach picture the site already shows (Sentinel-2, 10 m)
hero.json gives every layer's bounds in metres, so the site can zoom from one into the next
and keep Bilgah fixed under the camera.
"""

import json
import warnings
from pathlib import Path

import numpy as np
from PIL import Image
from pyproj import Transformer

from areas import AREAS
from composite import catalog, load, summer
from water import S2_BAD_SCL, s2_reflectance

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "public" / "hero"
RAW = ROOT / "out" / "hero"  # pictures before their edges are softened (not published)
CRS = "EPSG:32639"
CASPIAN = (46.2, 36.4, 55.8, 47.6)   # lon/lat box around the whole sea
ABSHERON = (49.2, 40.0, 50.75, 40.9)
# Same look as the beach pictures (rgb.py): reflectance 0..0.30, gamma 0.8.
LOW, HIGH, GAMMA = 0.0, 0.30, 0.8


def feather(img: Image.Image, oval: bool) -> Image.Image:
    """Soft transparent edges baked into the picture, so layers blend without CSS masks
    (masks on huge scaled images render in pieces in some browsers).
    oval: fade along an ellipse (the whole sea); otherwise along the four sides."""
    w, h = img.size
    y, x = np.mgrid[0:h, 0:w].astype("float32")
    if oval:
        r = np.hypot((x - w / 2) / (w / 2), (y - h / 2) / (h / 2))
        a = np.clip((1.0 - r) / 0.38, 0, 1)
    else:
        edge = 0.09
        fx = np.clip(np.minimum(x, w - 1 - x) / (w * edge), 0, 1)
        fy = np.clip(np.minimum(y, h - 1 - y) / (h * edge), 0, 1)
        a = fx * fy
    a = a * a * (3 - 2 * a)  # smoothstep
    out = img.convert("RGBA")
    out.putalpha(Image.fromarray((a * 255).astype("uint8")))
    return out


def clean_water(img: Image.Image) -> Image.Image:
    """MODIS's nadir model is poor over open water: the sea came out in purple-grey patches with
    sharp seams where the satellite's tiles and days meet. Inside the water, keep the large-scale
    colour (the turquoise shallows of the north) and settle the rest to one deep-sea tone; the
    land is untouched."""
    from scipy import ndimage

    x = np.asarray(img.convert("RGB")).astype("float32") / 255
    r, g, b = x[..., 0], x[..., 1], x[..., 2]
    lum = 0.3 * r + 0.59 * g + 0.11 * b
    # water: blue holds up against red and green (desert, forest and snow do not)
    water = (b >= 0.85 * r) & (b >= 0.6 * g) & (lum < 0.55)
    water = ndimage.binary_opening(water, iterations=2)
    lab, n = ndimage.label(water)
    if n:
        sizes = ndimage.sum(water, lab, range(1, n + 1))
        water = np.isin(lab, 1 + np.flatnonzero(sizes > 400))  # seas and big lakes only
    water = ndimage.binary_fill_holes(water)
    w = water.astype("float32")
    # colour of the water around each pixel, ignoring the land (normalised masked blur)
    sigma = 14
    den = ndimage.gaussian_filter(w, sigma) + 1e-6
    blur = np.dstack([ndimage.gaussian_filter(x[..., k] * w, sigma) / den for k in range(3)])
    shallow = np.clip((blur[..., 1] - blur[..., 0] - 0.03) / 0.10, 0, 1)
    shallow = shallow * shallow * (3 - 2 * shallow)
    deep = np.array([0.035, 0.105, 0.145], dtype="float32")
    sea = blur * shallow[..., None] + deep * (1 - shallow[..., None])
    edge = ndimage.gaussian_filter(w, 1.2)[..., None]  # soft coastline, no stair steps
    out = x * (1 - edge) + sea * edge
    print(f"  water cleaned on {water.mean():.0%} of the picture")
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype("uint8"))


def to_image(rgb: np.ndarray) -> Image.Image:
    x = np.clip((rgb - LOW) / (HIGH - LOW), 0, 1) ** GAMMA
    x = np.nan_to_num(x, nan=0.0)
    return Image.fromarray((x * 255).astype("uint8"))


BLUE_MARBLE = RAW / "bluemarble.jpg"  # NASA Blue Marble Next Generation, 8192x4096, from GIBS
GLOBE_URL = ("https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap"
             "&VERSION=1.3.0&LAYERS=BlueMarble_NextGeneration&STYLES=&CRS=EPSG:4326"
             "&BBOX=-90,-180,90,180&WIDTH=8192&HEIGHT=4096&FORMAT=image/jpeg")
EARTH_R = 6_371_000.0
GLOBE_PX = 2048
GLOBE_MARGIN = 1.16  # picture is this many planet radii across each half (room for the air)


def globe_layer(lon0: float, lat0: float, target_xy: list[float]):
    """The Earth from far away, centred on Bilgah (orthographic view), with a thin glowing rim of
    air. Near the centre an orthographic view matches the map grid closely, so the camera can
    fly from this picture straight into the satellite layers."""
    from scipy import ndimage

    if not BLUE_MARBLE.exists():
        import urllib.request

        req = urllib.request.Request(GLOBE_URL, headers={"User-Agent": "static-site-build/1.0"})
        BLUE_MARBLE.write_bytes(urllib.request.urlopen(req, timeout=300).read())
    tex = np.asarray(Image.open(BLUE_MARBLE).convert("RGB")).astype("float32") / 255
    th, tw = tex.shape[:2]
    n = GLOBE_PX
    r = n / 2 / GLOBE_MARGIN
    yy, xx = np.mgrid[0:n, 0:n].astype("float64")
    x = (xx + 0.5 - n / 2) / r
    y = (n / 2 - yy - 0.5) / r
    rho = np.hypot(x, y)
    inside = rho < 1
    c = np.arcsin(np.clip(rho, 0, 1))
    phi0, lam0 = np.radians(lat0), np.radians(lon0)
    with np.errstate(invalid="ignore", divide="ignore"):
        lat = np.arcsin(np.cos(c) * np.sin(phi0) + np.where(rho > 0, y * np.sin(c) * np.cos(phi0) / rho, 0))
        lon = lam0 + np.arctan2(x * np.sin(c), rho * np.cos(c) * np.cos(phi0) - y * np.sin(c) * np.sin(phi0))
    lon = (np.degrees(lon) + 180) % 360 - 180
    lat = np.degrees(lat)
    col = (lon + 180) / 360 * tw - 0.5
    row = (90 - lat) / 180 * th - 0.5
    rgb = np.dstack([ndimage.map_coordinates(tex[..., k], [row, col], order=1, mode="wrap")
                     for k in range(3)])
    mu = np.cos(c)  # 1 at the centre, 0 at the edge
    # a little darker and bluer towards the edge, the way the air looks from orbit
    shade = (0.35 + 0.65 * mu ** 0.6)[..., None]
    haze = ((1 - mu) ** 2.2 * 0.55)[..., None]
    air = np.array([0.45, 0.68, 1.0])
    rgb = rgb * shade * (1 - haze) + air * haze
    # antialiased edge of the planet, then a soft glow of air outside it
    disk = np.clip((1 - rho) * r + 0.5, 0, 1)
    out_d = np.clip(rho - 1, 0, None)
    glow = np.exp(-out_d / 0.022) * 0.85 + np.exp(-out_d / 0.07) * 0.25
    glow = np.where(inside, 0, glow)
    a = np.clip(disk + glow * (1 - disk), 0, 1)
    colour = np.where(disk[..., None] > 0, rgb, air)
    colour = colour * disk[..., None] + air * (1 - disk[..., None])
    img = np.dstack([np.clip(colour, 0, 1), a])
    out = Image.fromarray((img * 255).astype("uint8"), "RGBA")
    half = n / 2 / r * EARTH_R  # metres from the centre to the picture's edge
    tx, ty = target_xy
    bounds = [tx - half, ty - half, tx + half, ty + half]
    return out, bounds


def median(stack: np.ndarray) -> np.ndarray:
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", RuntimeWarning)
        return np.nanmedian(stack, axis=0)


def bounds_of(ds) -> list[float]:
    b = ds.odc.geobox.boundingbox
    return [float(b.left), float(b.bottom), float(b.right), float(b.top)]


def caspian_layer():
    # The catalogue stores each sinusoidal MODIS tile as a lon/lat rectangle that misses its
    # slanted western edge, so the tiles covering the south-east of the sea (h23v04, h23v05)
    # only turn up when the search box reaches far east. load() still cuts to CASPIAN.
    search_box = (CASPIAN[0], CASPIAN[1], 70.0, CASPIAN[3])
    items = list(catalog.search(collections=["modis-43A4-061"], bbox=search_box,
                                datetime="2025-06-01/2025-09-15").items())
    items = [it for it in items if it.id.split(".")[2] in {"h21v04", "h21v05", "h22v04", "h22v05",
                                                            "h23v04", "h23v05"}]
    # Every 4th day: each product already merges 16 days, so this still covers every tile
    # several times (a tile that fails to load on one day is filled from the others).
    days = sorted({it.datetime.date() for it in items})[::4]
    items = [it for it in items if it.datetime.date() in days]
    print(f"caspian: {len(items)} MODIS tiles over {len(days)} days")
    bands = ["Nadir_Reflectance_Band1", "Nadir_Reflectance_Band4", "Nadir_Reflectance_Band3"]
    # nodata must be given: the catalogue does not declare MODIS's 32767 "no data", and without
    # it the empty corner of one tile overwrites its neighbour's pixels when a day is mosaicked.
    ds = load(items, bands=bands, bbox=CASPIAN, crs=CRS, resolution=750, nodata=32767,
              resampling="bilinear", groupby="solar_day", fail_on_error=False)
    rgb = []
    for b in bands:
        v = ds[b].values.astype("float32")
        v[(v == 32767) | (v <= 0)] = np.nan
        rgb.append(median(v * 0.0001))
    rgb = fill_gaps(np.dstack(rgb))
    return to_image(rgb), bounds_of(ds)


def fill_gaps(rgb: np.ndarray) -> np.ndarray:
    """Pixels no day could see (tile seams, salt flats the model skips): copy the nearest seen pixel."""
    from scipy import ndimage

    missing = np.isnan(rgb).any(axis=2)
    print(f"  filling {missing.mean():.2%} empty pixels")
    if missing.any():
        idx = ndimage.distance_transform_edt(missing, return_distances=False, return_indices=True)
        rgb = rgb[idx[0], idx[1]]
    return rgb


def absheron_layer():
    items = summer(catalog.search(collections=["sentinel-2-l2a"], bbox=ABSHERON,
                                  datetime="2025-05-01/2025-09-30",
                                  query={"eo:cloud_cover": {"lt": 10}}).items(), max_days=6)
    print(f"absheron: {len(items)} Sentinel-2 scenes")
    ds = load(items, bands=["B04", "B03", "B02", "SCL"], bbox=ABSHERON, crs=CRS, resolution=50,
              resampling={"*": "average", "SCL": "nearest"}, groupby="solar_day", fail_on_error=False)
    baseline = {it.datetime.date(): float(it.properties.get("s2:processing_baseline", "0") or 0)
                for it in items}
    clear = ~np.isin(ds["SCL"].values, S2_BAD_SCL)
    rgb = []
    for name in ("B04", "B03", "B02"):
        v = np.empty(ds[name].shape, dtype="float32")
        for t, ts in enumerate(ds.time.values):
            day = ts.astype("datetime64[D]").item()
            v[t] = s2_reflectance(ds[name].values[t], baseline.get(day, 4.0))
        v[~clear] = np.nan
        rgb.append(median(v))
    return to_image(np.dstack(rgb)), bounds_of(ds)


def bilgah_bounds() -> list[float]:
    """The beach picture covers the area's lon/lat box, loaded on the UTM grid."""
    lon0, lat0, lon1, lat1 = AREAS["bilgah"].bbox
    tr = Transformer.from_crs("EPSG:4326", CRS, always_xy=True)
    xs, ys = zip(*(tr.transform(x, y) for x in (lon0, lon1) for y in (lat0, lat1)))
    return [min(xs), min(ys), max(xs), max(ys)]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    RAW.mkdir(parents=True, exist_ok=True)
    layers = []
    import sys

    only = set(sys.argv[1:])  # e.g. "caspian" to rebuild just one layer
    for key, fn in (("caspian", caspian_layer), ("absheron", absheron_layer)):
        if only and key not in only:
            prev = json.loads((OUT / "hero.json").read_text())
            layers.append(next(lay for lay in prev["layers"] if lay["key"] == key))
            continue
        img, b = fn()
        img.save(RAW / f"{key}.png")  # kept, so the edges can be redone without downloading
        layers.append({"key": key, "src": f"hero/{key}.webp", "bounds": b,
                       "w": img.width, "h": img.height})
    for lay in layers:
        raw = Image.open(RAW / f"{lay['key']}.png")
        if lay["key"] == "caspian":
            raw = clean_water(raw)
        soft = feather(raw, oval=lay["key"] == "caspian")
        soft.save(OUT / f"{lay['key']}.webp", quality=84, method=6)
        print(lay["key"], raw.size, (OUT / f"{lay['key']}.webp").stat().st_size // 1024, "KB")
        if raw.width > 1400:
            # phones: a 5-megapixel picture costs ~20 MB of graphics memory and stutters
            small = soft.resize((1400, round(raw.height * 1400 / raw.width)), Image.LANCZOS)
            small.save(OUT / f"{lay['key']}-sm.webp", quality=84, method=6)
            lay["small"] = f"hero/{lay['key']}-sm.webp"
    bil = Image.open(ROOT / "site" / "public" / "data" / "bilgah" / "2025.webp")
    feather(bil, oval=False).save(OUT / "bilgah.webp", quality=88, method=6)
    layers.append({"key": "bilgah", "src": "hero/bilgah.webp", "bounds": bilgah_bounds(),
                   "w": bil.width, "h": bil.height})
    b = layers[-1]["bounds"]
    target = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2]
    lon, lat = Transformer.from_crs(CRS, "EPSG:4326", always_xy=True).transform(*target)
    # targetLonLat: for the latitude/longitude readout while the camera moves
    hero = {"crs": CRS, "target": target, "targetLonLat": [lon, lat], "layers": layers}
    globe, gb = globe_layer(lon, lat, target)
    globe.save(OUT / "globe.webp", quality=86, method=6)
    globe.resize((1024, 1024), Image.LANCZOS).save(OUT / "globe-sm.webp", quality=86, method=6)
    print("globe", (OUT / "globe.webp").stat().st_size // 1024, "KB")
    hero["layers"].insert(0, {"key": "globe", "src": "hero/globe.webp",
                              "small": "hero/globe-sm.webp", "bounds": gb,
                              "w": GLOBE_PX, "h": GLOBE_PX})
    (OUT / "hero.json").write_text(json.dumps(hero, indent=1))
    print("wrote", OUT / "hero.json")


if __name__ == "__main__":
    main()
