import { useEffect, useState } from 'react';
import { DICTS, useI18n, type Locale } from '../i18n/context';
import { loadArea, loadLevels } from '../data/load';
import type { AreaData, Levels } from '../data/types';
import { BeachView } from './BeachView';
import { Dive } from './Dive';
import { Facts } from './Facts';
import { Help } from './Help';
import { IdeasCallout, IdeasPage } from './IdeasPage';
import { ModeratePage } from './ModeratePage';
import { Pulse } from './Pulse';
import { useReveal } from './useReveal';
import { useRoute, type Route } from './useRoute';

type AreaKey = 'bilgah' | 'shikhov' | 'north';
const AREAS: AreaKey[] = ['bilgah', 'shikhov', 'north'];

function Header({ route }: { route: Route }) {
  const { t, locale, setLocale } = useI18n();
  return (
    <header className="top">
      <a className="brand" href="#top" aria-label="Caspian Pulse">
        <svg viewBox="0 0 32 32" aria-hidden="true">
          <path d="M3 14h6l2.5-5 4 14 3-9H29" />
          <path className="brand__wave" d="M3 25c3-2 5-2 8 0s5 2 8 0 5-2 8 0" />
        </svg>
        Caspian Pulse
      </a>
      <nav className="top__nav" aria-label="Sections">
        <a href="#shore">{t.nav.map}</a>
        <a href="#/ideas" aria-current={route === 'ideas' ? 'page' : undefined}>
          {t.nav.ideas}
        </a>
        <a href="#help">{t.nav.help}</a>
      </nav>
      <label className="lang">
        <span className="sr-only">Language</span>
        <select
          value={locale}
          onChange={(e) => {
            setLocale(e.target.value as Locale);
          }}
        >
          {(Object.keys(DICTS) as Locale[]).map((l) => (
            <option key={l} value={l}>
              {DICTS[l].langName}
            </option>
          ))}
        </select>
      </label>
    </header>
  );
}

export function App() {
  const { t, num } = useI18n();
  const [levels, setLevels] = useState<Levels | null>(null);
  const [areaKey, setAreaKey] = useState<AreaKey>('bilgah');
  const [areas, setAreas] = useState<Partial<Record<AreaKey, AreaData>>>({});
  // Areas whose data is published; the rest show as "processing".
  const [ready, setReady] = useState<Partial<Record<AreaKey, boolean>>>({});

  useEffect(() => {
    void loadLevels().then(setLevels);
  }, []);

  useEffect(() => {
    for (const k of AREAS) {
      loadArea(k)
        .then((d) => {
          setAreas((a) => ({ ...a, [k]: d }));
          setReady((r) => ({ ...r, [k]: true }));
        })
        .catch(() => {
          setReady((r) => ({ ...r, [k]: false }));
        });
    }
  }, []);

  const peakYear = levels
    ? Object.entries(levels.yearly).reduce((m, e) => (e[1] > m[1] ? e : m))[0]
    : null;
  const drop =
    levels && peakYear
      ? (levels.yearly[peakYear] ?? 0) - (Object.values(levels.yearly).at(-1) ?? 0)
      : null;
  const area = areas[areaKey];

  const route = useRoute();
  useReveal(route === 'home');

  if (route !== 'home') {
    return (
      <>
        <Header route={route} />
        <main id="top" className="page">
          {route === 'ideas' ? <IdeasPage /> : <ModeratePage />}
        </main>
        <footer className="foot">
          <p>{t.footer.made}</p>
          <p>{t.footer.data}</p>
          <p>
            {t.footer.media}{' '}
            <a
              href="https://visibleearth.nasa.gov/collection/1484/blue-marble"
              target="_blank"
              rel="noopener noreferrer"
            >
              NASA Visible Earth
            </a>
          </p>
        </footer>
      </>
    );
  }

  return (
    <>
      <Header route={route} />
      <main id="top">
        <Dive
          kicker={t.hero.kicker}
          title={t.hero.title}
          lead={
            drop !== null && peakYear
              ? t.hero.lead(`${num(drop, 1)} ${t.units.m}`, Number(peakYear))
              : ' '
          }
          cta={t.hero.cta}
          bilgahNet={areas.bilgah?.stats.net_median_m ?? null}
        />

        <Facts
          drop={drop}
          beachNet={areas.bilgah?.stats.net_median_m ?? null}
          ahead={areas.bilgah?.stats.forecast_2030_median_m?.trend ?? null}
        />

        <section className="shore" id="shore" aria-labelledby="shore-title">
          <h2 id="shore-title" className="section-title" data-num="01">
            {t.areas.title}
          </h2>
          <div className="picker" role="group" aria-label={t.areas.title}>
            {AREAS.map((k) =>
              ready[k] === false ? (
                <div key={k} className="picker__card is-soon" aria-disabled="true">
                  <strong>{t.areas[k].name}</strong>
                  <span>{t.areas[k].place}</span>
                  <em>{t.areas.soon}</em>
                </div>
              ) : (
                <button
                  key={k}
                  type="button"
                  aria-pressed={areaKey === k}
                  className={areaKey === k ? 'picker__card is-on' : 'picker__card'}
                  disabled={!ready[k]}
                  onClick={() => {
                    setAreaKey(k);
                  }}
                >
                  <strong>{t.areas[k].name}</strong>
                  <span>{t.areas[k].place}</span>
                </button>
              ),
            )}
          </div>
          {area && (
            <BeachView data={area} name={t.areas[areaKey].name} place={t.areas[areaKey].place} />
          )}
        </section>
        {levels && (
          <section className="hero hero--level" aria-labelledby="level-title">
            <h2 id="level-title" className="section-title" data-num="02">
              {t.hero.chartLabel}
            </h2>
            <Pulse levels={levels} />
          </section>
        )}
        <IdeasCallout />
        <Help />
      </main>
      <footer className="foot">
        <p>{t.footer.made}</p>
        <p>{t.footer.data}</p>
        <p>
          {t.footer.media}{' '}
          <a
            href="https://visibleearth.nasa.gov/collection/1484/blue-marble"
            target="_blank"
            rel="noopener noreferrer"
          >
            NASA Visible Earth
          </a>
        </p>
      </footer>
    </>
  );
}
