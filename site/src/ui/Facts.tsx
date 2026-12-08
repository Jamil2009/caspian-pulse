import { useEffect, useRef } from 'react';
import { useI18n } from '../i18n/context';

/**
 * The story in four numbers, right after the flight: how far the sea fell, how far it left one
 * beach, how far it may go by 2030, and how long the satellites have watched. Each number counts
 * up from zero the first time it scrolls into view (shown at once for people who asked for less
 * motion).
 */

interface Fact {
  value: number;
  digits: number;
  /** text before the number, e.g. a minus or plus sign */
  sign?: string;
  unit: string;
  label: string;
  hot?: boolean;
}

export function Facts({
  drop,
  beachNet,
  ahead,
}: {
  drop: number | null;
  beachNet: number | null;
  ahead: number | null;
}) {
  const { t, num } = useI18n();
  const f = t.facts;
  const root = useRef<HTMLElement>(null);

  const facts: Fact[] = [];
  if (drop !== null)
    facts.push({ value: drop, digits: 1, sign: '−', unit: t.units.m, label: f.level });
  if (beachNet !== null)
    facts.push({ value: beachNet, digits: 0, unit: t.units.m, label: f.beach });
  if (ahead !== null)
    facts.push({ value: ahead, digits: 0, sign: '+', unit: t.units.m, label: f.ahead, hot: true });
  facts.push({ value: 40, digits: 0, unit: '', label: f.years });

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const outs = [...el.querySelectorAll<HTMLElement>('[data-to]')];
    const show = (k: number) => {
      for (const o of outs) {
        const to = Number(o.dataset.to);
        o.textContent = num(to * k, Number(o.dataset.digits));
      }
    };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      show(1);
      return;
    }
    show(0);
    let started = false;
    let frame = 0;
    const run = () => {
      const t0 = performance.now();
      const tick = (now: number) => {
        const k = Math.min(1, (now - t0) / 1600);
        show(1 - Math.pow(1 - k, 3)); // fast start, gentle landing
        if (k < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    };
    const check = () => {
      if (started) return;
      if (el.getBoundingClientRect().top < window.innerHeight * 0.85) {
        started = true;
        window.removeEventListener('scroll', check);
        run();
      }
    };
    window.addEventListener('scroll', check, { passive: true });
    check();
    return () => {
      window.removeEventListener('scroll', check);
      cancelAnimationFrame(frame);
    };
  }, [num, drop, beachNet, ahead]);

  return (
    <section ref={root} className="facts" aria-label={f.title}>
      <ul className="facts__list">
        {facts.map((x) => (
          <li key={x.label} className={x.hot ? 'facts__item facts__item--hot' : 'facts__item'}>
            <p className="facts__num">
              {x.sign}
              <span data-to={x.value} data-digits={x.digits}>
                {num(x.value, x.digits)}
              </span>
              {x.unit && <small> {x.unit}</small>}
            </p>
            <p className="facts__label">{x.label}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
