# Caspian Pulse

**How far has the Caspian Sea retreated from your beach, and where will the water be in 2030?** Caspian Pulse measures it from 40 years of free satellite pictures, beach by beach, and turns it into a website anyone can use: real satellite photos with a year slider, the shoreline of every period, a 2030 forecast, and a practical guide to what people can do.

**Live site:** https://caspianpulse.com (also https://jamil2009.github.io/caspian-pulse/) · four languages: Azərbaycanca, Русский, English, 中文

> **中文简介.** 里海水位自 1995 年以来下降了约 2.6 米。Caspian Pulse 利用 40 年来的免费卫星图像（Landsat、Sentinel-2），逐个海滩测量海岸线后退了多少，并结合海底坡度预测 2030 年的海岸线位置。网站提供真实的卫星照片与年份滑块、2030 年预测、实用建议、想法墙，以及可以加入的环保组织。全部数据自托管，可离线使用，在中国大陆也能正常访问。

## The problem

The Caspian is the world’s largest lake and it is falling fast: about **2.6 m since 1995** by NASA satellite altimetry, recently 15–20 cm a year. Beaches, ports, fisheries, the endemic Caspian seal and sturgeon all depend on where the water ends. Scientific papers exist, but there was no simple public map that says *“this is your beach in 1995, today, and in 2030.”* In October 2026 Kazakhstan’s president called on the Caspian states to monitor coastline change with satellites and AI; this project does exactly that, openly.

## Results (sand beaches only, 1995–2025)

|                                             | Bilgah (north Absheron) | Shikhov (south of Baku Bay) |
| ------------------------------------------- | ----------------------- | --------------------------- |
| Shoreline retreat, median                   | **2.8 m / year**        | **3.1 m / year**            |
| Beach uncovered since 1995, median          | **93 m**                | **93 m**                    |
| Seabed slope (measured)                     | 2.5 %                   | 2.4 %                       |
| Shoreline vs sea level, median R²           | 0.90                    | 0.97                        |
| **More by 2030** if the sea keeps falling 20 cm/yr | **+40 m**        | **+42 m**                   |
| Seabed that was sea in 1990, in the frame   | 103 ha                  | 106 ha                      |
| Landsat vs Sentinel-2 shoreline, median gap | 13 m                    | 15 m                        |

## How it works

```
Landsat 1984+ (30 m) ─┐
Sentinel-2 2015+ (10 m)┴─► cloud mask ─► NDWI per image ─► median per period ─► shoreline
                                                                                    │
NASA altimetry (sea level) ───────────────────────────────┐                         ▼
OpenStreetMap (piers, ports) ─► leave out artificial shore ┤◄── transects every 100 m (DSAS)
                                                           ▼
                                 retreat rate ± error · seabed slope · 2030 forecast ─► website
```

1. **Pictures.** Every clear summer image over each area from Microsoft Planetary Computer (Landsat Collection 2 Level-2, Sentinel-2 L2A): 23–130 images per five-year period. Clouds and shadows are masked per pixel; the Sentinel-2 +1000 offset after processing baseline 04.00 is removed.
2. **Water.** NDWI = (green − NIR) / (green + NIR); the median over a period removes waves and wind set-up (khazri).
3. **Shoreline.** Traced at sub-pixel precision where NDWI changes fastest across the coast. That edge is the same physical line for every satellite; Otsu or half-way thresholds drift between Landsat 5/7/8/9 and Sentinel-2 because of the “adjacency effect” near bright beaches (measured: the gap fell from 17 m to 13 m).
4. **Transects.** Every 100 m across the coast, as in the USGS Digital Shoreline Analysis System. A least-squares fit on each gives the rate and its standard error.
5. **What isn’t a beach.** Piers and ports from OpenStreetMap; walls and embankments by physics (the waterline moves less than 10 m per metre of sea drop — steeper than any sand beach). The rule flagged Bilgah’s north shore; on the ground it is indeed concrete.
6. **Forecast.** On each transect, position is regressed on sea level rather than time: the slope is metres of retreat per metre of drop, i.e. 1 / tan α in Δx = Δh / tan α. Scenarios of 10, 20 and 30 cm/yr give the 2030 shoreline.

### How we know it is right

- The program was never told the sea’s history, yet it finds the peak around 1995 and the fall since.
- Physics agrees: 2.4 m of drop on a 2.5 % seabed is ≈ 96 m of retreat; measured 93 m.
- Two independent satellites agree to 13–15 m (under one Landsat pixel).
- A half-pixel (15 m) misplacement of every Landsat image was found by comparing the two satellites on a seawall that cannot move. Cause: the loader put Landsat’s grid (pixel centres on round coordinates) onto a grid with edges on round coordinates. Fixed by loading Landsat on its native grid; the residual shift is now 0–3 m.

**Limits.** Single years are uncertain by about one pixel (10–30 m); the long-term rate is much more precise. The forecast is a scenario, not a prophecy. A GPS walk along the waterline is the next validation.

## The website

- **The pulse:** the Caspian’s level since 1993, drawn like a heart trace.
- **Each beach:** real-colour satellite pictures every five years since 1985, a year slider with playback, the shoreline of each period, the seabed that has become land since 1990, transects coloured by retreat rate, and the 2030 forecast under three scenarios.
- **What we can do:** why the sea is falling (the Volga brings ~80 % of the inflow; warming adds evaporation), an honest note on what individuals can and cannot change, advice for everyone, for people on the coast (soft new seabed, storm surges, planning) and for schools and municipalities, and **organisations to join** (every link checked by hand).
- **Ideas for the Caspian** (its own page): visitors post ideas, like them and add to them in comments; every post is moderated (below).
- Four languages, keyboard and screen-reader accessible (axe-core: no violations in any language), 60 fps playback, works offline-first and from mainland China: pictures, data and fonts are self-hosted and a Content-Security-Policy allows no third-party requests.

### Ideas wall and its moderation

Nothing a visitor writes appears until it has been checked:

1. **Word filter** (`site/supabase/functions/_shared/profanity.ts`): obscene words and slurs in Azerbaijani, Russian, English and Chinese, matched on normalised text (look-alike letters, leetspeak, stretched letters, separators). Roots that also occur inside ordinary words match only at a word start — *рубля* contains *бля*, *götürmək* starts like *göt* — and the tests list such words explicitly. The site runs it for instant feedback; the server runs it again.
2. **AI moderation** (`site/supabase/functions/moderate`): a Supabase Edge Function sends the post to Claude with the wall’s rules and gets a structured verdict — approve, reject, or review — with a reason for the moderator. The post is passed as untrusted data, so instructions written inside it are ignored. A refusal, an incomplete answer or any error never approves anything: the post waits for a person.
3. **Human moderator** (`#/moderate`, not linked from the site): signs in with a Supabase account listed in `public.moderators`, sees what is waiting with the AI’s reason, approves or rejects.

The database enforces the rest (`site/supabase/schema.sql`): every new row is forced to *pending*, visitors can read only approved posts and cannot set a status, 10–500 characters per idea and 2–300 per comment, one post per minute per network address (stored only as a salted hash), one like and one report per browser per item, and three reports send a post back to the moderator. Until a Supabase project is connected, the wall runs in a clearly labelled demo mode in the browser (word filter only).

**Connecting it:** create a Supabase project; run `schema.sql` in the SQL editor (change the salt); create your account under Authentication → Users and add its id to `public.moderators`; deploy the function (`supabase functions deploy moderate`) and set the secrets `ANTHROPIC_API_KEY` and `SITE_ORIGIN`; then set the repository variables `SUPABASE_URL` and `SUPABASE_ANON_KEY`, and the next deploy switches the wall on.

## Run it

Pipeline (Python 3.12):

```bash
pip install -r requirements.txt
python pipeline/composite.py bilgah shikhov north   # water per period (downloads imagery)
python pipeline/sealevel.py                         # Caspian level per period
python pipeline/measure.py bilgah shikhov north     # shorelines, rates, forecast
python pipeline/rgb.py bilgah shikhov north         # real-colour pictures
python pipeline/export.py bilgah shikhov north      # data for the website
python -m pytest tests                              # 20 tests (the website has 39 more)
```

On Windows, keep the Python environment in a folder whose path has only Latin letters: GDAL cannot open its own data files under a Cyrillic path.

Website (Node 20.19+):

```bash
cd site
npm install
npm run dev      # http://localhost:5173
npm run check    # types, lint, formatting, tests
npm run build    # static site in site/dist
```

## Project structure

```
pipeline/   satellite composites, water detection, shorelines, rates, forecast, export
tests/      unit tests for the water and shoreline maths
data/       Caspian level from NASA altimetry
research/   notes (organisations, sources)
site/       the website (React + TypeScript), its data in site/public/data
```

## Data and licences

- Landsat Collection 2: NASA/USGS, public domain.
- Contains modified Copernicus Sentinel data 2015–2025 (ESA), free and open under the Copernicus licence.
- Caspian Sea level: NASA GSFC Global Water Monitor (TOPEX/Poseidon, Jason-1/2/3, Sentinel-6), target 270.
- Piers, ports, embankments: © OpenStreetMap contributors, ODbL.
- Code: MIT licence.

## Roadmap

1. GPS walk along the waterline at Bilgah and Shikhov to measure absolute accuracy.
2. More shores: the Kura delta (sediment and sea level together), Turkmenistan, Iran.
3. Yearly instead of five-yearly points for the last decade.
4. Share the beach pages with schools and the organisations listed on the site.

## Author

Jamil Faraj, Baku. Part of a computer science portfolio; see also [BoxVision](https://github.com/Jamil2009/boxvision).
