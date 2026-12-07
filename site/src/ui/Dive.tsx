import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n } from '../i18n/context';

/**
 * The first screen: a camera that dives from the whole Caspian (seen from space) down to the
 * beach at Bilgah as you scroll, then hands over to the shore map below.
 *
 * Three real satellite pictures share one map grid (UTM 39N, metres); hero.json gives each
 * one's bounds. The camera is a centre point and a size of one screen pixel in metres; every
 * frame each picture is placed with a single CSS transform, and the sharper pictures fade in
 * as the camera gets close enough for them. Optional: a video of waves over the title.
 */

interface Layer {
  key: string;
  src: string;
  bounds: [number, number, number, number];
  w: number;
  h: number;
}
interface HeroData {
  target: [number, number];
  layers: Layer[];
  video?: { webm: string; mp4: string; small: string } | null;
  poster?: string | null;
}

const base = import.meta.env.BASE_URL;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 0 → 1 → 0 across [a, b, c, d]: fade in from a to b, hold, fade out from c to d. */
const window4 = (a: number, b: number, c: number, d: number, v: number) =>
  Math.min(smooth(a, b, v), 1 - smooth(c, d, v));

interface Props {
  kicker: string;
  title: string;
  lead: ReactNode;
  cta: string;
  bilgahNet: number | null;
}

export function Dive({ kicker, title, lead, cta, bilgahNet }: Props) {
  const { t, num } = useI18n();
  const d = t.dive;
  const section = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<HeroData | null>(null);
  const [still] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    // no-cache: always ask whether a newer file exists (GitHub Pages lets browsers keep files
    // for 10 minutes, which hid a newly added video from returning visitors)
    fetch(`${base}hero/hero.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? (r.json() as Promise<HeroData>) : null))
      .then(setData)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const sec = section.current;
    const st = stage.current;
    if (!data || !sec || !st) return;
    const imgs = [...st.querySelectorAll<HTMLImageElement>('.dive__layer')];
    const marker = st.querySelector<HTMLElement>('.dive__marker');
    const parts = [...st.querySelectorAll<HTMLElement>('[data-show]')];
    const video = st.querySelector<HTMLElement>('.dive__video');
    const first = data.layers[0];
    const last = data.layers.at(-1);
    if (!first || !last) return;
    const [tx, ty] = data.target;
    let frame = 0;

    const draw = () => {
      frame = 0;
      const W = st.clientWidth;
      const H = st.clientHeight;
      const span = sec.offsetHeight - H;
      const p = still ? 0 : clamp01(-sec.getBoundingClientRect().top / Math.max(1, span));

      /*
       * One journey in three parts, all on a log scale of "metres per screen pixel":
       *   rise  (p 0 → 0.26)    low over the coast, under the waves video, up to space
       *   hold  (p 0.26 → 0.34) the whole sea beside the caption
       *   dive  (p 0.34 → 0.92) down to Bilgah
       * The waves video is the closest layer of the same camera: it shrinks exactly as fast
       * as the satellite under it, so the two read as one motion.
       */
      const [a0, b0, a1, b1] = first.bounds;
      // whole picture inside the screen with a little room around it (its edges fade out)
      const mppSea = Math.max((a1 - a0) / W, (b1 - b0) / H) * 1.06;
      const [c0, d0, c1, d1] = last.bounds;
      // a little closer than "just covers", so the soft edges of the beach picture stay off-screen
      const mppBeach = Math.min((c1 - c0) / W, (d1 - d0) / H) * 0.86;
      const mppLow = mppBeach * 1.4;
      // the whole sea sits beside its caption card: to the right on wide screens, and a little
      // higher on tall ones (the card is at the bottom there)
      const dx = W > H ? W * 0.22 : 0;
      const dy = W > H ? 0 : -H * 0.1;
      const seaX = (a0 + a1) / 2 - dx * mppSea;
      const seaY = (b0 + b1) / 2 + dy * mppSea;
      // Bilgah's offset from the screen centre when the whole sea is shown, in pixels
      const sx0 = (tx - seaX) / mppSea;
      const sy0 = (ty - seaY) / mppSea;
      const lerpLog = (from: number, to: number, k: number) =>
        Math.exp(Math.log(from) + (Math.log(to) - Math.log(from)) * k);

      let mpp: number;
      let away: number; // 0: Bilgah at the screen centre, 1: at its place in the whole-sea view
      if (p < 0.34) {
        const r = smooth(0.02, 0.26, p);
        const u = r * r; // start the climb gently, the way a camera lifts off
        mpp = lerpLog(mppLow, mppSea, u);
        away = smooth(0.35, 1, u);
      } else {
        const z = smooth(0.34, 0.92, p);
        mpp = lerpLog(mppSea, mppBeach, z);
        away = 1 - smooth(0, 0.6, z);
      }
      const cx = tx - sx0 * away * mpp;
      const cy = ty - sy0 * away * mpp;

      data.layers.forEach((lay, i) => {
        const img = imgs[i];
        if (!img) return;
        const [x0, y0, x1, y1] = lay.bounds;
        const left = (x0 - cx) / mpp + W / 2;
        const top = (cy - y1) / mpp + H / 2;
        const sx = (x1 - x0) / mpp / lay.w;
        const sy = (y1 - y0) / mpp / lay.h;
        img.style.transform = `translate3d(${left.toFixed(1)}px,${top.toFixed(1)}px,0) scale(${sx.toFixed(5)},${sy.toFixed(5)})`;
        if (i > 0) {
          // a sharper picture appears once the camera is close enough to need it
          const native = (x1 - x0) / lay.w;
          img.style.opacity = clamp01(Math.log((native * 3.5) / mpp) / Math.log(2.5)).toFixed(3);
        }
      });

      if (marker) {
        marker.style.transform = `translate3d(${((tx - cx) / mpp + W / 2).toFixed(1)}px,${((cy - ty) / mpp + H / 2).toFixed(1)}px,0)`;
        marker.style.opacity = window4(0.16, 0.24, 0.42, 0.52, p).toFixed(3);
      }
      if (video) {
        // the video is the nearest layer: it shrinks with the camera, rounds into a porthole
        // and dissolves into the satellite picture beneath it
        const s = Math.min(1, mppLow / mpp);
        video.style.transform = `scale(${s.toFixed(4)})`;
        video.style.borderRadius = `${((1 - s) * 60).toFixed(1)}%`;
        video.style.opacity = still ? '1' : (1 - smooth(0.82, 0.45, s)).toFixed(3);
      }
      for (const el of parts) {
        const [a, b, c, e] = (el.dataset.show ?? '0,0,1,1').split(',').map(Number) as [
          number,
          number,
          number,
          number,
        ];
        const o = still ? (a === 0 ? 1 : 0) : window4(a, b, c, e, p);
        el.style.opacity = o.toFixed(3);
        el.style.transform = `translate3d(0,${((1 - o) * 24).toFixed(1)}px,0)`;
        el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      }
    };
    const request = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    draw();
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    return () => {
      window.removeEventListener('scroll', request);
      window.removeEventListener('resize', request);
      cancelAnimationFrame(frame);
    };
  }, [data, still]);

  return (
    <section
      ref={section}
      className={still ? 'dive dive--still' : 'dive'}
      aria-labelledby="dive-title"
    >
      <div ref={stage} className="dive__stage">
        <div className="dive__map" aria-hidden="true">
          {data?.layers.map((lay, i) => (
            <img
              key={lay.key}
              className={`dive__layer dive__layer--${lay.key}`}
              src={`${base}${lay.src}`}
              width={lay.w}
              height={lay.h}
              alt=""
              decoding="async"
              fetchPriority={i === 0 ? 'high' : 'low'}
              style={i > 0 ? { opacity: 0 } : undefined}
            />
          ))}
          <span className="dive__marker">
            <span>{t.areas.bilgah.name}</span>
          </span>
        </div>
        {data?.video &&
          (still ? (
            // no moving picture for people who asked for less motion: the first frame only
            data.poster && (
              <img
                className="dive__video"
                src={`${base}${data.poster}`}
                alt=""
                aria-hidden="true"
              />
            )
          ) : (
            <video
              className="dive__video"
              poster={data.poster ? `${base}${data.poster}` : undefined}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              aria-hidden="true"
            >
              {/* phones get a 2 MB 540p loop; larger screens 1080p, WebM (smaller) before MP4 */}
              <source
                media="(max-width: 820px)"
                src={`${base}${data.video.small}`}
                type="video/mp4"
              />
              <source src={`${base}${data.video.webm}`} type="video/webm" />
              <source src={`${base}${data.video.mp4}`} type="video/mp4" />
            </video>
          ))}
        <div className="dive__shade" aria-hidden="true" />

        <div className="dive__intro" data-show="0,0,0.04,0.11">
          <p className="dive__kicker">{kicker}</p>
          <h1 id="dive-title" className="dive__title">
            {title}
          </h1>
          <p className="dive__lead">{lead}</p>
          {still ? (
            <a className="btn btn--sun" href="#shore">
              {cta}
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 4v15M6 13l6 6 6-6" />
              </svg>
            </a>
          ) : (
            <p className="dive__hint">
              {d.hint}
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 4v15M6 13l6 6 6-6" />
              </svg>
            </p>
          )}
        </div>

        {!still && (
          <>
            <div className="dive__card" data-show="0.22,0.27,0.37,0.43">
              <h2>{d.space.title}</h2>
              <p>{d.space.body}</p>
            </div>
            <div className="dive__card" data-show="0.57,0.63,0.73,0.79">
              <h2>{d.absheron.title}</h2>
              <p>{d.absheron.body}</p>
            </div>
            <div className="dive__card dive__card--end" data-show="0.86,0.92,1.1,1.2">
              <h2>{t.areas.bilgah.name}</h2>
              {bilgahNet !== null && <p>{d.bilgah(`${num(bilgahNet, 0)} ${t.units.m}`)}</p>}
              <a className="btn btn--sun" href="#shore">
                {cta}
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12 4v15M6 13l6 6 6-6" />
                </svg>
              </a>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
