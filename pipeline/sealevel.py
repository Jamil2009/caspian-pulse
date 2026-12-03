"""Caspian Sea level for each period, from satellite radar altimetry.

Source: NASA GSFC Global Water Monitor, target 270 (Caspian Sea): TOPEX/Poseidon, Jason-1/2/3
and Sentinel-6A, one value every ~10 days since 1992. Saved as data/caspian_level_nasa_gwm.txt.
Heights are converted by NASA to mean sea level (EGM2008 geoid); only changes matter here.

Each period gets the mean level over the same summers as its satellite pictures, so the
shoreline and the level describe the same days as closely as possible.

    python pipeline/sealevel.py    -> data/levels.json
"""

import json
from datetime import date
from pathlib import Path

import numpy as np

from areas import EPOCHS, SUMMER

ROOT = Path(__file__).resolve().parent.parent
SOURCE = ROOT / "data" / "caspian_level_nasa_gwm.txt"
MISSIONS = ("TOPEX", "POSDN", "JASN1", "JASN2", "JASN3", "SEN6A")


def read(path: Path = SOURCE) -> list[tuple[date, float]]:
    """(date, level in metres above mean sea level) for every valid satellite pass."""
    out = []
    for line in path.read_text().splitlines():
        parts = line.split()
        if not parts or parts[0] not in MISSIONS:
            continue
        ymd = parts[2]
        level = float(parts[-2])  # orthometric height (EGM2008), last-but-one column
        if abs(level) > 100:  # 999.99 = missing
            continue
        out.append((date(int(ymd[:4]), int(ymd[4:6]), int(ymd[6:])), level))
    return out


def epoch_levels(series: list[tuple[date, float]]) -> dict[str, dict]:
    out = {}
    for e in EPOCHS:
        start, end = date.fromisoformat(e.start), date.fromisoformat(e.end)
        v = [h for d, h in series if start <= d <= end and SUMMER[0] <= d.month <= SUMMER[1]]
        if len(v) >= 5:
            out[e.label] = {"level_m": round(float(np.mean(v)), 3), "sd_m": round(float(np.std(v)), 3), "n": len(v)}
    return out


def yearly(series: list[tuple[date, float]]) -> dict[int, float]:
    years: dict[int, list[float]] = {}
    for d, h in series:
        years.setdefault(d.year, []).append(h)
    return {y: round(float(np.mean(v)), 3) for y, v in sorted(years.items()) if len(v) >= 20}


if __name__ == "__main__":
    s = read()
    result = {"source": "NASA GSFC Global Water Monitor, lake 270 (Caspian Sea)",
              "datum": "EGM2008 mean sea level, metres", "epochs": epoch_levels(s), "yearly": yearly(s)}
    (ROOT / "data" / "levels.json").write_text(json.dumps(result, indent=1))
    print(json.dumps(result["epochs"], indent=1))
    ys = result["yearly"]
    last = sorted(ys)[-6:]
    print("yearly (last 6):", {y: ys[y] for y in last})
    k = sorted(ys)
    fit = np.polyfit([y for y in k if y >= 2016], [ys[y] for y in k if y >= 2016], 1)
    print(f"trend 2016-{k[-1]}: {fit[0] * 100:.1f} cm/year")
