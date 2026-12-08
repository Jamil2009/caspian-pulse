import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { useI18n } from '../i18n/context';
import { newLandUrl, pictureUrl } from '../data/load';
import type { AreaData, Line, Scenario, Transect } from '../data/types';

const SCENARIOS: Scenario[] = ['slow', 'trend', 'fast'];
const PLAY_MS = 900;

const toPath = (lines: readonly Line[] | undefined): string =>
  (lines ?? []).map((l) => l.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')).join('');

/** Retreat rate (m/yr) to a colour from sand to deep red. */
function rateColour(rate: number): string {
  const k = Math.max(0, Math.min(1, rate / 8));
  const hue = 40 - 32 * k;
  const light = 70 - 28 * k;
  return `hsl(${hue.toFixed(0)} 85% ${light.toFixed(0)}%)`;
}

function TransectLine({ tr }: { tr: Transect }) {
  const cls =
    tr.kind === 'natural'
      ? 'tr'
      : tr.kind === 'fixed'
        ? 'tr tr--fixed'
        : tr.kind === 'artificial'
          ? 'tr tr--artificial'
          : 'tr tr--other';
  return (
    <line
      className={cls}
      x1={tr.a[0]}
      y1={tr.a[1]}
      x2={tr.b[0]}
      y2={tr.b[1]}
      style={
        tr.kind === 'natural' && tr.rate !== null ? { stroke: rateColour(tr.rate) } : undefined
      }
    />
  );
}

export function BeachView({ data, name, place }: { data: AreaData; name: string; place: string }) {
  const { t, num } = useI18n();
  const years = data.image.years;
  const lineYears = useMemo(
    () =>
      Object.keys(data.shorelines)
        .map(Number)
        .sort((a, b) => a - b),
    [data],
  );
  const [index, setIndex] = useState(years.length - 1);
  const [playing, setPlaying] = useState(false);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [showTransects, setShowTransects] = useState(false);
  const [showNewLand, setShowNewLand] = useState(true);
  // "then and now": the first comparison year on the left, the newest on the right of a line
  // you drag across the picture; opens in this mode, the year-by-year player is one tap away
  const [compare, setCompare] = useState(true);
  const [split, setSplit] = useState(50); // % from the left
  const frameRef = useRef<HTMLDivElement>(null);
  const dragging = useRef(false);
  const year = years[index] ?? years[years.length - 1] ?? 0;
  const lineYear = [...lineYears].reverse().find((y) => y <= year);
  const newLand = data.uncovered;
  // The comparison coast: the sea's peak (1995) when available, so the line, the yellow
  // area and the numbers all start from the same year.
  const firstLineYear = newLand && lineYears.includes(newLand.from) ? newLand.from : lineYears[0];
  const layerYears = newLand ? Object.keys(newLand.hectares).map(Number) : [];
  const layerYear = [...layerYears].sort((a, b) => b - a).find((y) => y <= year);
  const hectares = layerYear !== undefined ? (newLand?.hectares[String(layerYear)] ?? 0) : 0;
  const nowYear = years[years.length - 1] ?? 0;
  const thenYear =
    firstLineYear !== undefined && years.includes(firstLineYear) ? firstLineYear : (years[0] ?? 0);
  const canCompare = years.length > 1 && thenYear !== nowYear;
  const comparing = compare && canCompare;
  const moveSplit = (e: PointerEvent<HTMLDivElement>) => {
    const box = frameRef.current?.getBoundingClientRect();
    if (!box) return;
    setSplit(Math.min(100, Math.max(0, ((e.clientX - box.left) / box.width) * 100)));
  };

  // Preload every year's picture so the slider never flashes.
  useEffect(() => {
    for (const y of years) {
      const img = new Image();
      img.src = pictureUrl(data.key, y);
    }
    for (const y of Object.keys(data.uncovered?.hectares ?? {})) {
      const img = new Image();
      img.src = newLandUrl(data.key, Number(y));
    }
  }, [data.key, data.uncovered, years]);

  useEffect(() => {
    if (!playing) return;
    const id = window.setInterval(() => {
      setIndex((i) => {
        if (i >= years.length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, PLAY_MS);
    return () => {
      window.clearInterval(id);
    };
  }, [playing, years.length]);

  const s = data.stats;
  const { width: w, height: h } = data.image;
  const fine = data.image.pixelM <= 10;
  const sensor =
    fine && year >= 2019
      ? 'Sentinel-2, 10 m'
      : `Landsat, ${String(fine ? 30 : data.image.pixelM)} m`;
  // Kilometres once distances pass 1 km (the north Caspian), metres on beaches.
  const dist = (m: number) =>
    Math.abs(m) >= 1000
      ? { v: num(m / 1000, 1), u: t.units.km }
      : { v: num(m, Math.abs(m) < 10 ? 1 : 0), u: t.units.m };
  const slopeDigits = (pct: number) => (pct < 0.05 ? 3 : pct < 0.5 ? 2 : 1);
  const rate = s.rate_median_m_yr !== null ? dist(s.rate_median_m_yr) : null;
  const net = s.net_median_m !== null ? dist(s.net_median_m) : null;
  const ahead = s.forecast_2030_median_m ? dist(s.forecast_2030_median_m.trend) : null;
  const overview = data.image.pixelM > 30;
  const fromYear = Number(s.period.split('-')[0]);

  return (
    <article className="beach" aria-labelledby={`beach-${data.key}`}>
      <header className="beach__head">
        <div>
          <h2 id={`beach-${data.key}`} className="beach__name">
            {name}
          </h2>
          <p className="beach__place">{place}</p>
        </div>
        <dl className="beach__stats">
          {rate && (
            <div>
              <dt>{t.beach.stat.rate}</dt>
              <dd>
                {rate.v} <small>{rate.u}</small>
              </dd>
            </div>
          )}
          {net && (
            <div>
              <dt>{overview ? t.beach.stat.netCoast(fromYear) : t.beach.stat.net(fromYear)}</dt>
              <dd>
                {net.v} <small>{net.u}</small>
              </dd>
            </div>
          )}
          {ahead && (
            <div className="beach__stat--forecast">
              <dt>{t.beach.stat.forecast(2030)}</dt>
              <dd>
                +{ahead.v} <small>{ahead.u}</small>
              </dd>
            </div>
          )}
          {s.seabed_slope_median_pct != null && (
            <div>
              <dt>{t.beach.stat.slope}</dt>
              <dd>
                {num(s.seabed_slope_median_pct, slopeDigits(s.seabed_slope_median_pct))}{' '}
                <small>%</small>
              </dd>
            </div>
          )}
        </dl>
      </header>

      {canCompare && (
        <div className="mode" role="group" aria-label={name}>
          <button
            type="button"
            className={comparing ? 'mode__btn is-on' : 'mode__btn'}
            aria-pressed={comparing}
            onClick={() => {
              setCompare(true);
              setPlaying(false);
            }}
          >
            {t.beach.modeCompare}
            <span className="mode__years">
              {' '}
              · {thenYear}–{nowYear}
            </span>
          </button>
          <button
            type="button"
            className={comparing ? 'mode__btn' : 'mode__btn is-on'}
            aria-pressed={!comparing}
            onClick={() => {
              setCompare(false);
            }}
          >
            {t.beach.modeTimeline}
          </button>
        </div>
      )}

      <div
        ref={frameRef}
        className={comparing ? 'frame frame--compare' : 'frame'}
        onPointerDown={(e) => {
          if (!comparing) return;
          dragging.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          moveSplit(e);
        }}
        onPointerMove={(e) => {
          if (dragging.current) moveSplit(e);
        }}
        onPointerUp={() => {
          dragging.current = false;
        }}
        onPointerCancel={() => {
          dragging.current = false;
        }}
        style={{
          aspectRatio: `${w} / ${h}`,
          width: `min(100%, calc(76svh * ${(w / h).toFixed(4)}))`,
        }}
      >
        {years.map((y) => {
          // compare: "then" fills the frame, "now" is shown right of the line only
          const on = comparing ? y === thenYear || y === nowYear : y === year;
          return (
            <img
              key={y}
              className="frame__pic"
              src={pictureUrl(data.key, y)}
              alt={on ? t.beach.picture(y, sensor) : ''}
              aria-hidden={!on}
              style={{
                opacity: on ? 1 : 0,
                clipPath:
                  comparing && y === nowYear && y !== thenYear
                    ? `inset(0 0 0 ${split.toFixed(2)}%)`
                    : undefined,
                zIndex: comparing && y === nowYear ? 1 : undefined,
              }}
              width={w}
              height={h}
              decoding="async"
            />
          );
        })}
        {showNewLand &&
          !comparing &&
          layerYears.map((y) => (
            <img
              key={`nl-${y}`}
              className="frame__pic frame__layer"
              src={newLandUrl(data.key, y)}
              alt=""
              aria-hidden="true"
              style={{ opacity: y === layerYear && hectares > 0 ? 1 : 0 }}
              width={w}
              height={h}
              decoding="async"
            />
          ))}
        <svg className="frame__overlay" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
          {showTransects && data.transects.map((tr) => <TransectLine key={tr.id} tr={tr} />)}
          {firstLineYear !== undefined && firstLineYear !== lineYear && (
            <path
              className="coast coast--then"
              d={toPath(data.shorelines[String(firstLineYear)])}
            />
          )}
          {lineYear !== undefined && (
            <path className="coast coast--now" d={toPath(data.shorelines[String(lineYear)])} />
          )}
          {scenario && !comparing && (
            <path className="coast coast--forecast" d={toPath(data.forecast[scenario])} />
          )}
        </svg>
        {comparing ? (
          <>
            <div className="frame__year">{thenYear}</div>
            <div className="frame__year frame__year--right">{nowYear}</div>
            <div
              className="compare__handle"
              style={{ left: `${split.toFixed(2)}%` }}
              role="slider"
              tabIndex={0}
              aria-label={t.beach.compareLabel(thenYear, nowYear)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(split)}
              onKeyDown={(e) => {
                const k = e.key === 'ArrowLeft' ? -4 : e.key === 'ArrowRight' ? 4 : 0;
                if (!k) return;
                e.preventDefault();
                setSplit((v) => Math.min(100, Math.max(0, v + k)));
              }}
            >
              <span className="compare__knob" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                  <path d="M9 6l-6 6 6 6M15 6l6 6-6 6" />
                </svg>
              </span>
            </div>
            <div className="compare__hint" aria-hidden="true">
              {t.beach.compareHint}
            </div>
          </>
        ) : (
          <div className="frame__year" aria-live="polite">
            {year}
          </div>
        )}
      </div>

      <div className="controls" hidden={comparing}>
        <button
          type="button"
          className="btn btn--round"
          onClick={() => {
            if (!playing && index >= years.length - 1) setIndex(0);
            setPlaying((p) => !p);
          }}
          aria-label={playing ? t.beach.pause : t.beach.play}
        >
          {playing ? (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M7 5h3v14H7zM14 5h3v14h-3z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M8 5l11 7-11 7z" />
            </svg>
          )}
        </button>
        <div className="slider">
          <input
            type="range"
            min={0}
            max={years.length - 1}
            step={1}
            value={index}
            onChange={(e) => {
              setPlaying(false);
              setIndex(Number(e.target.value));
            }}
            aria-label={t.beach.year}
            aria-valuetext={String(year)}
          />
          <div className="slider__ticks" aria-hidden="true">
            {years.map((y, i) => (
              <span key={y} className={i === index ? 'is-on' : undefined}>
                {y}
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="options">
        {!overview && !comparing && (
          <fieldset className="seg">
            <legend>{t.beach.scenarioLabel}</legend>
            <button
              type="button"
              className={scenario === null ? 'seg__btn is-on' : 'seg__btn'}
              aria-pressed={scenario === null}
              onClick={() => {
                setScenario(null);
              }}
            >
              —
            </button>
            {SCENARIOS.map((k) => (
              <button
                key={k}
                type="button"
                className={scenario === k ? 'seg__btn is-on' : 'seg__btn'}
                aria-pressed={scenario === k}
                onClick={() => {
                  setScenario(k);
                  setIndex(years.length - 1);
                }}
              >
                {t.beach.scenario[k]}
              </button>
            ))}
          </fieldset>
        )}
        {newLand && !comparing && (
          <label className="switch">
            <input
              type="checkbox"
              checked={showNewLand}
              onChange={(e) => {
                setShowNewLand(e.target.checked);
              }}
            />
            <span>{t.beach.showNewLand}</span>
          </label>
        )}
        {!overview && (
          <label className="switch">
            <input
              type="checkbox"
              checked={showTransects}
              onChange={(e) => {
                setShowTransects(e.target.checked);
              }}
            />
            <span>{t.beach.measurements}</span>
          </label>
        )}
      </div>

      <ul className="legend">
        {firstLineYear !== undefined && (
          <li>
            <i className="key key--then" /> {t.beach.coastThen(firstLineYear)}
          </li>
        )}
        {lineYear !== undefined && (
          <li>
            <i className="key key--now" /> {t.beach.coastNow(lineYear)}
          </li>
        )}
        {showNewLand && newLand && hectares > 0 && !comparing && (
          <li>
            <i className="key key--newland" />{' '}
            {t.beach.newLand(
              hectares >= 10_000
                ? `${num(hectares / 100)} ${t.units.km2}`
                : `${num(hectares)} ${t.units.ha}`,
              newLand.from,
            )}
          </li>
        )}
        {scenario && !comparing && (
          <li>
            <i className="key key--forecast" /> {t.beach.forecast} · {t.beach.scenario[scenario]}
          </li>
        )}
        {showTransects && (
          <>
            <li>
              <i className="key key--rate" /> {t.beach.legendRate} (0 → 8)
            </li>
            <li>
              <i className="key key--fixed" /> {t.beach.legendFixed}
            </li>
            <li>
              <i className="key key--artificial" /> {t.beach.legendArtificial}
            </li>
          </>
        )}
      </ul>

      <p className="beach__honest">
        {overview
          ? t.beach.honestOverview(data.image.pixelM, s.natural)
          : t.beach.honest(Math.round(Math.abs(s.landsat_vs_s2_newest?.median_m ?? 0)), s.natural)}
        {newLand ? ` ${t.beach.newLandNote}` : ''}
      </p>
    </article>
  );
}
