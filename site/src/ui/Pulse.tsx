import { useMemo, useState, useSyncExternalStore, type PointerEvent } from 'react';
import { useI18n } from '../i18n/context';
import { extent, linePath, linear, ticks } from '../lib/chart';
import type { Levels } from '../data/types';

/** Wide layout for desktops; on phones a narrower box, so the text is not scaled to dust. */
const WIDE = { W: 1200, H: 300, PAD: { l: 8, r: 120, t: 28, b: 34 } };
const NARROW = { W: 420, H: 260, PAD: { l: 6, r: 96, t: 28, b: 34 } };
const PHONE = '(max-width: 640px)';

function useNarrow(): boolean {
  return useSyncExternalStore(
    (notify) => {
      const mq = window.matchMedia(PHONE);
      mq.addEventListener('change', notify);
      return () => {
        mq.removeEventListener('change', notify);
      };
    },
    () => window.matchMedia(PHONE).matches,
  );
}

/** The Caspian's level, year by year: the "pulse" of the sea, drawn like a heart trace. */
export function Pulse({ levels }: { levels: Levels }) {
  const { t, num } = useI18n();
  const { W, H, PAD } = useNarrow() ? NARROW : WIDE;
  // the year under the finger or mouse, if any
  const [hover, setHover] = useState<number | null>(null);
  const pts = useMemo(
    () =>
      Object.entries(levels.yearly)
        .map(([y, v]) => [Number(y), v] as const)
        .sort((a, b) => a[0] - b[0]),
    [levels],
  );
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (!first || !last) return null;

  const x = linear([first[0], last[0]], [PAD.l, W - PAD.r]);
  const y = linear(
    extent(
      pts.map((p) => p[1]),
      0.12,
    ),
    [H - PAD.b, PAD.t],
  );
  const path = linePath(pts.map(([a, b]) => [x(a), y(b)]));
  // soft sea-coloured area under the line
  const area = `${path}L${x(last[0])} ${H - PAD.b}L${x(first[0])} ${H - PAD.b}Z`;
  const peak = pts.reduce((m, p) => (p[1] > m[1] ? p : m), first);
  const pick = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const vx = ((e.clientX - box.left) / box.width) * W;
    let best = 0;
    pts.forEach((p, i) => {
      if (Math.abs(x(p[0]) - vx) < Math.abs(x(pts[best]?.[0] ?? 0) - vx)) best = i;
    });
    setHover(best);
  };
  const hp = hover !== null ? pts[hover] : undefined;
  const flip = hp ? x(hp[0]) > W - PAD.r - 150 : false;

  return (
    <figure className="pulse" aria-labelledby="pulse-cap">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t.hero.chartLabel}
        onPointerMove={pick}
        onPointerDown={pick}
        onPointerLeave={() => {
          setHover(null);
        }}
      >
        <defs>
          <linearGradient id="pulse-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--sea)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--sea)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks(first[0], last[0], W < 600 ? 3 : 4).map((yr) => (
          <g key={yr}>
            <line className="pulse__grid" x1={x(yr)} x2={x(yr)} y1={PAD.t - 10} y2={H - PAD.b} />
            <text className="pulse__tick" x={x(yr)} y={H - 10} textAnchor="middle">
              {yr}
            </text>
          </g>
        ))}
        <path className="pulse__area" d={area} fill="url(#pulse-fill)" />
        <path className="pulse__line" d={path} pathLength={1} />
        <circle className="pulse__dot pulse__dot--peak" cx={x(peak[0])} cy={y(peak[1])} r={5} />
        <text
          className="pulse__label"
          x={x(peak[0]) < W * 0.15 ? x(peak[0]) - 6 : x(peak[0])}
          y={y(peak[1]) - 14}
          textAnchor={x(peak[0]) < W * 0.15 ? 'start' : 'middle'}
        >
          {num(peak[1], 1)} {t.units.m} · {peak[0]}
        </text>
        <circle className="pulse__dot pulse__dot--now" cx={x(last[0])} cy={y(last[1])} r={7} />
        <circle className="pulse__ring" cx={x(last[0])} cy={y(last[1])} r={7} />
        <text className="pulse__label pulse__label--now" x={x(last[0]) + 16} y={y(last[1]) + 5}>
          {num(last[1], 1)} {t.units.m}
        </text>
        <text className="pulse__sub" x={x(last[0]) + 16} y={y(last[1]) + 24}>
          {t.hero.now} · {last[0]}
        </text>
        {hp && (
          <g className="pulse__hover" aria-hidden="true">
            <line x1={x(hp[0])} x2={x(hp[0])} y1={PAD.t - 10} y2={H - PAD.b} />
            <circle cx={x(hp[0])} cy={y(hp[1])} r={6} />
            <text
              x={x(hp[0]) + (flip ? -12 : 12)}
              y={PAD.t + 4}
              textAnchor={flip ? 'end' : 'start'}
            >
              <tspan className="pulse__hover-year">{hp[0]}</tspan>
              <tspan dx="10">
                {num(hp[1], 2)} {t.units.m}
              </tspan>
            </text>
          </g>
        )}
      </svg>
      <figcaption id="pulse-cap">
        {t.hero.chartNote} <span className="pulse__hint">{t.hero.chartHint}</span>
      </figcaption>
    </figure>
  );
}
