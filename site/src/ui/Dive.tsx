import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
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
  /** a lighter copy for phones (big pictures cost a lot of graphics memory there) */
  small?: string;
  bounds: [number, number, number, number];
  w: number;
  h: number;
}
interface HeroData {
  target: [number, number];
  /** the same point in degrees, for the coordinates readout */
  targetLonLat?: [number, number];
  layers: Layer[];
  video?: {
    webm: string;
    /** sharper copy for big screens */
    webm1440?: string;
    mp4: string;
    portrait: string;
    portraitWebm?: string;
  } | null;
  poster?: string | null;
  posterPortrait?: string | null;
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

/** Chapters of the journey: where each starts (for the rail) and where a click takes you. */
const STEPS = [
  { from: 0, go: 0 },
  { from: 0.17, go: 0.3 },
  { from: 0.5, go: 0.68 },
  { from: 0.84, go: 0.95 },
] as const;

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
  const [phone] = useState(() => window.matchMedia('(max-width: 820px)').matches);
  const [portrait] = useState(() => window.matchMedia('(orientation: portrait)').matches);
  // a big or very sharp wide screen gets the 1440p loop (phones never: data and memory)
  // iPhone, iPad and Safari on a Mac (all iOS browsers are Safari inside)
  const [apple] = useState(() => {
    const ua = navigator.userAgent;
    return (
      /iPhone|iPad|iPod/.test(ua) ||
      (/Macintosh/.test(ua) && !/Chrome|Chromium|Firefox|Edg/.test(ua))
    );
  });
  const [big] = useState(
    () => !phone && Math.max(screen.width, screen.height) * window.devicePixelRatio > 2200,
  );

  useEffect(() => {
    // the top bar starts see-through over this screen (the scroll code keeps it right after)
    document.documentElement.dataset.dive = 'on';
    // no-cache: always ask whether a newer file exists (GitHub Pages lets browsers keep files
    // for 10 minutes, which hid a newly added video from returning visitors)
    fetch(`${base}hero/hero.json`, { cache: 'no-cache' })
      .then((r) => (r.ok ? (r.json() as Promise<HeroData>) : null))
      .then(setData)
      .catch(() => undefined);
    return () => {
      delete document.documentElement.dataset.dive;
    };
  }, []);

  useEffect(() => {
    const sec = section.current;
    const st = stage.current;
    if (!data || !sec || !st) return;
    const imgs = [...st.querySelectorAll<HTMLImageElement>('.dive__layer')];
    const marker = st.querySelector<HTMLElement>('.dive__marker');
    const parts = [...st.querySelectorAll<HTMLElement>('[data-show]')];
    const video = st.querySelector<HTMLElement>('.dive__video');
    const space = st.querySelector<HTMLElement>('.dive__space');
    const glow = st.querySelector<HTMLElement>('.dive__glow');
    const hud = st.querySelector<HTMLElement>('.dive__hud');
    const altOut = st.querySelector<HTMLElement>('.dive__alt');
    const posOut = st.querySelector<HTMLElement>('.dive__pos');
    const rail = [...st.querySelectorAll<HTMLElement>('.dive__rail li')];
    const railFill = st.querySelector<HTMLElement>('.dive__rail-fill');
    const end = st.querySelector<HTMLElement>('.dive__end');
    const root = document.documentElement;
    const [lon0, lat0] = data.targetLonLat ?? [0, 0];
    let step = -1;
    let altText = '';
    let posText = '';
    const first = data.layers[0];
    const last = data.layers.at(-1);
    if (!first || !last) return;
    const [tx, ty] = data.target;
    let frame = 0;
    // Warm-up: right after loading, while the waves still cover everything, every picture is
    // drawn once (at 1% opacity, unseen under the video), so the phone decodes and uploads them
    // now and not in the middle of the transition.
    let warm = true;
    let videoGone = false;
    let alive = true;

    const draw = () => {
      frame = 0;
      const W = st.clientWidth;
      const H = st.clientHeight;
      const span = sec.offsetHeight - H;
      const secTop = sec.getBoundingClientRect().top;
      const p = still ? 0 : clamp01(-secTop / Math.max(1, span));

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

      // Where each picture lands, and how visible it is. A picture fully hidden (transparent,
      // or covered edge to edge by an opaque sharper one) is not drawn at all: on phones every
      // extra big layer the GPU blends costs frames.
      const placed = data.layers.map((lay, i) => {
        const [x0, y0, x1, y1] = lay.bounds;
        const left = (x0 - cx) / mpp + W / 2;
        const top = (cy - y1) / mpp + H / 2;
        const w = (x1 - x0) / mpp;
        const h = (y1 - y0) / mpp;
        // a sharper picture appears once the camera is close enough to need it
        const native = (x1 - x0) / lay.w;
        const alpha = i === 0 ? 1 : clamp01(Math.log((native * 3.5) / mpp) / Math.log(2.5));
        // its soft edges are 9% wide: "covers" means the solid middle spans the whole screen
        const covers =
          alpha >= 0.999 &&
          left + w * 0.1 <= 0 &&
          top + h * 0.1 <= 0 &&
          left + w * 0.9 >= W &&
          top + h * 0.9 >= H;
        return { left, top, sx: w / lay.w, sy: h / lay.h, alpha, covers };
      });
      // The video belongs to the rise only. (The dive ends lower than the rise starts, so judging
      // by height alone brought the waves back over Bilgah at the end.)
      const videoScale = p < 0.34 ? Math.min(1, mppLow / mpp) : 0;
      placed.forEach((pl, i) => {
        const img = imgs[i];
        if (!img) return;
        const hidden = !warm && (pl.alpha < 0.005 || placed.slice(i + 1).some((up) => up.covers));
        img.style.transform = `translate3d(${pl.left.toFixed(1)}px,${pl.top.toFixed(1)}px,0) scale(${pl.sx.toFixed(5)},${pl.sy.toFixed(5)})`;
        // Hidden by opacity, never by visibility: the browser then keeps the decoded picture on
        // the graphics card instead of rebuilding it the moment it is needed again (that rebuild
        // was the big stutter on phones where the waves give way to the satellite view).
        const a = hidden ? 0 : i === 0 ? 1 : warm ? Math.max(pl.alpha, 0.01) : pl.alpha;
        img.style.opacity = a.toFixed(3);
        // ...but a hidden picture blown up far past its own pixels (the whole sea at the end of
        // the dive is ~100x) is taken out completely: kept, it filled an iPhone's graphics
        // memory and showed as black patches and lines over Bilgah. It is not needed again
        // before the camera is much higher.
        img.style.visibility = hidden && pl.sx > 12 ? 'hidden' : 'visible';
        // the glow of the air around the whole sea travels with its picture
        if (i === 0 && glow) glow.style.transform = img.style.transform;
      });
      // stars and the glow of the atmosphere: only high up (0 low over the coast, 1 in space)
      const high = clamp01(Math.log(mpp / mppLow) / Math.log(mppSea / mppLow));
      const sky = still ? 0 : smooth(0.4, 0.95, high);
      for (const el of [space, glow]) {
        if (!el) continue;
        el.style.opacity = (warm ? Math.max(sky, 0.01) : sky).toFixed(3);
        // low down the glow is blown up hundreds of times: out of the graphics memory then
        el.style.visibility = !warm && sky < 0.005 ? 'hidden' : 'visible';
      }

      // readout: height of a camera that sees this much ground across the screen, and where it is
      if (hud && altOut && posOut && data.targetLonLat) {
        const km = (W * mpp * 0.87) / 1000;
        const a = `${num(km, km < 10 ? 1 : 0)} ${d.km}`;
        const lat = lat0 + (cy - ty) / 111320;
        const lon = lon0 + (cx - tx) / (111320 * Math.cos((lat0 * Math.PI) / 180));
        const pos = `${lat.toFixed(2)}° N  ${lon.toFixed(2)}° E`;
        if (a !== altText) altOut.textContent = altText = a;
        if (pos !== posText) posOut.textContent = posText = pos;
        const o = still ? 0 : window4(0.1, 0.17, 0.95, 0.99, p);
        hud.style.opacity = o.toFixed(3);
        hud.style.visibility = o < 0.01 ? 'hidden' : 'visible';
      }
      if (rail.length) {
        const now = STEPS.reduce((k, s, i) => (p >= s.from ? i : k), 0);
        if (now !== step) {
          rail.forEach((li, i) => li.classList.toggle('is-on', i === now));
          rail.forEach((li, i) => li.classList.toggle('is-past', i < now));
          step = now;
        }
        if (railFill) railFill.style.transform = `scaleY(${p.toFixed(4)})`;
      }
      // the last moment fades the beach into the page, so the stage leaves without a hard edge
      const fade = still ? 0 : smooth(0.955, 0.995, p);
      if (end) {
        end.style.opacity = fade.toFixed(3);
        end.style.visibility = fade < 0.005 ? 'hidden' : 'visible';
      }
      // the top bar goes see-through and light while it is over the dark first screen
      const over = secTop + sec.offsetHeight > 80 && fade < 0.5 ? 'on' : 'off';
      if (root.dataset.dive !== over) root.dataset.dive = over;

      if (marker) {
        marker.style.transform = `translate3d(${((tx - cx) / mpp + W / 2).toFixed(1)}px,${((cy - ty) / mpp + H / 2).toFixed(1)}px,0)`;
        marker.style.opacity = window4(0.16, 0.24, 0.42, 0.52, p).toFixed(3);
      }
      if (video) {
        // Full screen the whole time (shrinking it showed its rectangular edges): it simply
        // dissolves into the satellite picture as the camera starts to climb, and stops
        // decoding once gone, so phones spend nothing on it during the flight.
        const o = still ? 1 : smooth(0.55, 0.95, videoScale);
        video.style.opacity = o.toFixed(3);
        video.style.visibility = o < 0.005 ? 'hidden' : 'visible';
        if (video instanceof HTMLVideoElement) {
          // only on the change, not every frame (a phone that refuses autoplay, e.g. in power
          // saving mode, would otherwise be asked again 60 times a second)
          const gone = o < 0.005;
          if (gone !== videoGone) {
            videoGone = gone;
            if (gone) video.pause();
            else video.play().catch(() => undefined);
          }
        }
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
    void Promise.all(imgs.map((im) => im.decode().catch(() => undefined))).then(() => {
      if (!alive) return;
      request();
      window.setTimeout(() => {
        warm = false;
        if (alive) request();
      }, 1500);
    });
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    return () => {
      window.removeEventListener('scroll', request);
      window.removeEventListener('resize', request);
      alive = false;
      cancelAnimationFrame(frame);
      delete root.dataset.dive;
    };
  }, [data, still, num, d]);

  const go = (k: number) => {
    const sec = section.current;
    if (!sec) return;
    const span = sec.offsetHeight - window.innerHeight;
    window.scrollTo({ top: sec.offsetTop + span * k, behavior: still ? 'auto' : 'smooth' });
  };
  const steps = [d.waves, d.sea, d.absheron.title, t.areas.bilgah.name];

  return (
    <section
      ref={section}
      className={still ? 'dive dive--still' : 'dive'}
      aria-labelledby="dive-title"
    >
      <div ref={stage} className="dive__stage">
        <div className="dive__space" aria-hidden="true" />
        <div className="dive__map" aria-hidden="true">
          {data?.layers[0] && (
            <div
              className="dive__glow"
              style={{ width: data.layers[0].w, height: data.layers[0].h }}
            />
          )}
          {data?.layers.map((lay, i) => (
            <img
              key={lay.key}
              className={`dive__layer dive__layer--${lay.key}`}
              src={`${base}${phone && lay.small ? lay.small : lay.src}`}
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
            (portrait ? data.posterPortrait : data.poster) && (
              <img
                className="dive__video"
                src={`${base}${portrait ? data.posterPortrait : data.poster}`}
                alt=""
                aria-hidden="true"
              />
            )
          ) : (
            <video
              className="dive__video"
              poster={`${base}${portrait ? data.posterPortrait : data.poster}`}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              aria-hidden="true"
            >
              {/* Tall screens get the loop turned 90° (shot straight down, it has no "up"), so
                  it fills a phone at full resolution instead of blowing up a thin slice of a
                  wide frame. Phones and Apple devices get H.264 MP4 only: every phone decodes
                  it in hardware, while iPhones decode WebM (VP9) in software, which made the
                  whole first screen stutter. Other wide screens: WebM (smaller) before MP4. */}
              {portrait ? (
                <source src={`${base}${data.video.portrait}`} type="video/mp4" />
              ) : apple ? (
                <source src={`${base}${data.video.mp4}`} type="video/mp4" />
              ) : (
                <>
                  {big && data.video.webm1440 && (
                    <source src={`${base}${data.video.webm1440}`} type="video/webm" />
                  )}
                  <source src={`${base}${data.video.webm}`} type="video/webm" />
                  <source src={`${base}${data.video.mp4}`} type="video/mp4" />
                </>
              )}
            </video>
          ))}
        <div className="dive__shade" aria-hidden="true" />
        <div className="dive__end" aria-hidden="true" />

        <div className="dive__intro" data-show="0,0,0.04,0.11">
          <p className="dive__kicker">{kicker}</p>
          <h1 id="dive-title" className="dive__title">
            {title.split(' ').map((w, i) => (
              <span key={i}>
                {i > 0 && ' '}
                <span className="dive__word" style={{ '--i': i } as CSSProperties}>
                  {w}
                </span>
              </span>
            ))}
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
            <div className="dive__hud" aria-hidden="true">
              <span className="dive__hud-label">{d.alt}</span>
              <span className="dive__alt" />
              <span className="dive__pos" />
            </div>
            <nav className="dive__rail" aria-label={title}>
              <span className="dive__rail-track" aria-hidden="true">
                <span className="dive__rail-fill" />
              </span>
              <ol>
                {steps.map((s, i) => (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => {
                        go(STEPS[i]?.go ?? 0);
                      }}
                    >
                      <span>{s}</span>
                    </button>
                  </li>
                ))}
              </ol>
              <a className="dive__skip" href="#shore">
                {d.skip}
              </a>
            </nav>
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
