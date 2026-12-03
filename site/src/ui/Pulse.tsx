import { useMemo, useSyncExternalStore } from 'react';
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
  const peak = pts.reduce((m, p) => (p[1] > m[1] ? p : m), first);

  return (
    <figure className="pulse" aria-labelledby="pulse-cap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.hero.chartLabel}>
        {ticks(first[0], last[0], W < 600 ? 3 : 4).map((yr) => (
          <g key={yr}>
            <line className="pulse__grid" x1={x(yr)} x2={x(yr)} y1={PAD.t - 10} y2={H - PAD.b} />
            <text className="pulse__tick" x={x(yr)} y={H - 10} textAnchor="middle">
              {yr}
            </text>
          </g>
        ))}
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
      </svg>
      <figcaption id="pulse-cap">{t.hero.chartNote}</figcaption>
    </figure>
  );
}
