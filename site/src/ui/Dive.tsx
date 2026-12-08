import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { useI18n } from '../i18n/context';

/**
 * The first screen: the Earth seen from far out in space; scrolling flies the camera in, to the
 * whole Caspian, then Absheron, then the beach at Bilgah, and hands over to the shore map below.
 *
 * The planet (NASA Blue Marble, centred on Bilgah) and three real satellite pictures share one
 * map grid (UTM 39N, metres); hero.json gives each one's bounds. The camera is a centre point
 * and a size of one screen pixel in metres; every frame the visible part of each picture is
 * drawn on one canvas, and the sharper pictures fade in as the camera gets close enough.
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
}

const base = import.meta.env.BASE_URL;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (a: number, b: number, v: number) => {
  const t = b === a ? (v >= a ? 1 : 0) : clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** 0 → 1 → 0 across [a, b, c, d]: fade in from a to b, hold, fade out from c to d. */
const window4 = (a: number, b: number, c: number, d: number, v: number) =>
  Math.min(smooth(a, b, v), 1 - smooth(c, d, v));

/** How many planet radii the globe picture spans from its centre to its edge (pipeline/hero.py). */
const GLOBE_MARGIN = 1.16;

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

  useEffect(() => {
    // the top bar starts see-through over this screen (the scroll code keeps it right after)
    document.documentElement.dataset.dive = 'on';
    // no-cache: always ask whether a newer file exists (GitHub Pages lets browsers keep files
    // for 10 minutes, which hid newly published pictures from returning visitors)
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
    const imgs = [...st.querySelectorAll<HTMLImageElement>('.dive__src')];
    const canvas = st.querySelector<HTMLCanvasElement>('.dive__canvas');
    const ctx = canvas?.getContext('2d', { alpha: true }) ?? null;
    /*
     * Each picture is kept in a few sizes (full, half, quarter, ...): every frame the smallest
     * one that still covers the screen is drawn, with the plain fast filter. (Shrinking the big
     * planet picture with the slow high-quality filter every frame cost frames.)
     */
    interface Src {
      el: CanvasImageSource;
      w: number;
      h: number;
    }
    const sizes: Src[][] = imgs.map(() => []);
    let ready = 0; // grows as sizes are prepared, so the next frame redraws
    let lastKey = '';
    const marker = st.querySelector<HTMLElement>('.dive__marker');
    const parts = [...st.querySelectorAll<HTMLElement>('[data-show]')];
    const space = st.querySelector<HTMLElement>('.dive__space');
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
    const globeL = data.layers.find((l) => l.key === 'globe');
    const seaL = data.layers.find((l) => l.key === 'caspian');
    const last = data.layers.at(-1);
    if (!globeL || !seaL || !last) return;
    const [tx, ty] = data.target;
    let frame = 0;
    let alive = true;

    const draw = () => {
      frame = 0;
      const W = st.clientWidth;
      const H = st.clientHeight;
      const span = sec.offsetHeight - H;
      const secTop = sec.getBoundingClientRect().top;
      const p = still ? 0 : clamp01(-secTop / Math.max(1, span));
      // nothing moved since the last frame (scroll events also fire at the same place): skip
      const key = `${W}x${H}:${p.toFixed(5)}:${ready}`;
      if (key === lastKey) return;
      lastKey = key;

      /*
       * One journey in three parts, all on a log scale of "metres per screen pixel":
       *   approach (p 0 → 0.27)    from the whole planet in to the whole sea
       *   hold     (p 0.27 → 0.34) the whole sea beside its caption
       *   dive     (p 0.34 → 0.92) down to Bilgah
       */
      const [a0, b0, a1, b1] = seaL.bounds;
      // whole sea inside the screen with a little room around it (its edges fade out)
      const mppSea = Math.max((a1 - a0) / W, (b1 - b0) / H) * 1.06;
      const [c0, d0, c1, d1] = last.bounds;
      // a little closer than "just covers", so the soft edges of the beach picture stay off-screen
      const mppBeach = Math.min((c1 - c0) / W, (d1 - d0) / H) * 0.86;
      const mppLow = mppBeach * 1.4;
      // the planet: a small world beside the title (right of it on wide screens, below it on tall)
      const earthR = (globeL.bounds[2] - globeL.bounds[0]) / 2 / GLOBE_MARGIN;
      const wide = W > H;
      const mppGlobe = (2 * earthR) / Math.min(H * (wide ? 0.62 : 0.5), W * (wide ? 0.38 : 0.84));
      // Bilgah is the planet's centre; where it sits on screen, in pixels from the centre (up +)
      const gx = wide ? W * 0.25 : 0;
      const gy = wide ? 0 : -H * 0.17;
      // the whole sea sits beside its caption card: to the right on wide screens, and a little
      // higher on tall ones (the card is at the bottom there)
      const dx = wide ? W * 0.22 : 0;
      const dy = wide ? 0 : -H * 0.1;
      const seaX = (a0 + a1) / 2 - dx * mppSea;
      const seaY = (b0 + b1) / 2 + dy * mppSea;
      const sx0 = (tx - seaX) / mppSea;
      const sy0 = (ty - seaY) / mppSea;
      const lerpLog = (from: number, to: number, k: number) =>
        Math.exp(Math.log(from) + (Math.log(to) - Math.log(from)) * k);
      const lerp = (from: number, to: number, k: number) => from + (to - from) * k;

      let mpp: number;
      let offX: number;
      let offY: number;
      if (p < 0.34) {
        const u = smooth(0.015, 0.27, p);
        mpp = lerpLog(mppGlobe, mppSea, u);
        offX = lerp(gx, sx0, u);
        offY = lerp(gy, sy0, u);
      } else {
        const z = smooth(0.34, 0.92, p);
        mpp = lerpLog(mppSea, mppBeach, z);
        const away = 1 - smooth(0, 0.6, z);
        offX = sx0 * away;
        offY = sy0 * away;
      }
      const cx = tx - offX * mpp;
      const cy = ty - offY * mpp;

      // Where each picture lands, and how visible it is. A picture fully hidden (transparent,
      // or covered edge to edge by an opaque sharper one) is not drawn at all: on phones every
      // extra big layer the GPU blends costs frames.
      const placed = data.layers.map((lay) => {
        const [x0, y0, x1, y1] = lay.bounds;
        const left = (x0 - cx) / mpp + W / 2;
        const top = (cy - y1) / mpp + H / 2;
        const w = (x1 - x0) / mpp;
        const h = (y1 - y0) / mpp;
        // a sharper picture appears once the camera is close enough to need it
        const native = (x1 - x0) / lay.w;
        const alpha =
          lay.key === 'globe'
            ? 1
            : lay.key === 'caspian'
              ? // the whole-sea picture takes over from the planet on the way in
                clamp01(Math.log((mppSea * 2.4) / mpp) / Math.log(2.4))
              : clamp01(Math.log((native * 3.5) / mpp) / Math.log(2.5));
        // its soft edges are 9% wide: "covers" means the solid middle spans the whole screen
        const covers =
          alpha >= 0.999 &&
          left + w * 0.1 <= 0 &&
          top + h * 0.1 <= 0 &&
          left + w * 0.9 >= W &&
          top + h * 0.9 >= H;
        return { left, top, sx: w / lay.w, sy: h / lay.h, alpha, covers };
      });
      /*
       * The map is drawn on one canvas: of each picture only the part on screen, at screen size.
       * (As separate layers the browser had to keep huge stretched pictures in graphics memory;
       * an iPhone ran out of it and stuttered, with black patches and lines.)
       */
      if (canvas && ctx) {
        // device pixels per CSS pixel: at most 2 on phones and 1.5 on big screens, where more
        // would multiply the pixels drawn every frame for detail the pictures do not have
        const dpr = Math.min(window.devicePixelRatio || 1, W * H > 900_000 ? 1.5 : 2);
        const cw = Math.round(W * dpr);
        const ch = Math.round(H * dpr);
        if (canvas.width !== cw || canvas.height !== ch) {
          canvas.width = cw;
          canvas.height = ch;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        placed.forEach((pl, i) => {
          const img = imgs[i];
          if (!img?.complete || !img.naturalWidth) return;
          if (pl.alpha < 0.005 || placed.slice(i + 1).some((up) => up.covers)) return;
          const w = pl.sx * (data.layers[i]?.w ?? 1);
          const h = pl.sy * (data.layers[i]?.h ?? 1);
          const list = sizes[i] ?? [];
          const src = list.find((z) => z.w >= w * dpr) ??
            list.at(-1) ?? { el: img, w: img.naturalWidth, h: img.naturalHeight };
          const x0 = Math.max(pl.left, 0);
          const y0 = Math.max(pl.top, 0);
          const x1 = Math.min(pl.left + w, W);
          const y1 = Math.min(pl.top + h, H);
          if (x1 <= x0 || y1 <= y0) return;
          const kx = src.w / w;
          const ky = src.h / h;
          ctx.globalAlpha = pl.alpha;
          ctx.drawImage(
            src.el,
            (x0 - pl.left) * kx,
            (y0 - pl.top) * ky,
            (x1 - x0) * kx,
            (y1 - y0) * ky,
            x0,
            y0,
            x1 - x0,
            y1 - y0,
          );
        });
        ctx.globalAlpha = 1;
      }
      // stars: only high up (0 low over the coast, 1 in space)
      const high = clamp01(Math.log(mpp / mppLow) / Math.log(mppSea / mppLow));
      const sky = still ? 1 : smooth(0.4, 0.95, high);
      if (space) {
        space.style.opacity = sky.toFixed(3);
        space.style.visibility = sky < 0.005 ? 'hidden' : 'visible';
      }

      // readout: height of a camera that sees this much ground across the screen, and where it is
      if (hud && altOut && posOut && data.targetLonLat) {
        const km = (W * mpp * 0.87) / 1000;
        const a = `${num(km, km < 10 ? 1 : 0)} ${d.km}`;
        // the camera's ground point; flat-earth arithmetic is only right close up, so from far
        // out (planet and approach) the camera is said to be above Bilgah, where it is heading
        const near = mpp <= mppSea;
        const lat = near ? lat0 + (cy - ty) / 111320 : lat0;
        const lon = near ? lon0 + (cx - tx) / (111320 * Math.cos((lat0 * Math.PI) / 180)) : lon0;
        const pos = `${Math.abs(lat).toFixed(2)}° ${lat < 0 ? 'S' : 'N'}  ${Math.abs(lon).toFixed(2)}° ${lon < 0 ? 'W' : 'E'}`;
        if (a !== altText) altOut.textContent = altText = a;
        if (pos !== posText) posOut.textContent = posText = pos;
        // wide screens show it from the start (beside the title); tall ones once the title is gone
        const o = still ? 0 : window4(wide ? -1 : 0.1, wide ? -0.5 : 0.17, 0.95, 0.99, p);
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
        // Bilgah is marked on the planet from the start: where the flight is going
        marker.style.opacity = window4(-1, -0.5, 0.42, 0.52, p).toFixed(3);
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
    // Decode every picture ahead (as a bitmap ready for drawing) and make its smaller sizes,
    // so no frame mid-flight has to prepare anything.
    const prepare = async (im: HTMLImageElement, i: number) => {
      await im.decode();
      const full: CanvasImageSource =
        typeof createImageBitmap === 'function' ? await createImageBitmap(im) : im;
      const list: Src[] = [{ el: full, w: im.naturalWidth, h: im.naturalHeight }];
      let prev = list[0];
      while (prev && prev.w > 700) {
        const c = document.createElement('canvas');
        c.width = Math.round(prev.w / 2);
        c.height = Math.round(prev.h / 2);
        const g = c.getContext('2d');
        if (!g) break;
        g.imageSmoothingQuality = 'high';
        g.drawImage(prev.el, 0, 0, c.width, c.height);
        prev = { el: c, w: c.width, h: c.height };
        list.unshift(prev);
      }
      if (!alive) return;
      sizes[i] = list; // smallest first
      ready += 1;
      request();
    };
    imgs.forEach((im, i) => {
      prepare(im, i).catch(() => undefined);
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
  const steps = [d.earth, d.sea, d.absheron.title, t.areas.bilgah.name];

  return (
    <section
      ref={section}
      className={still ? 'dive dive--still' : 'dive'}
      aria-labelledby="dive-title"
    >
      <div ref={stage} className="dive__stage">
        <div className="dive__space" aria-hidden="true" />
        <div className="dive__map" aria-hidden="true">
          <canvas className="dive__canvas" />
          {/* sources for the canvas, never shown themselves */}
          {data?.layers.map((lay, i) => (
            <img
              key={lay.key}
              className="dive__src"
              src={`${base}${phone && lay.small ? lay.small : lay.src}`}
              width={lay.w}
              height={lay.h}
              alt=""
              decoding="async"
              fetchPriority={i === 0 ? 'high' : 'low'}
            />
          ))}
          <span className="dive__marker">
            <span>{t.areas.bilgah.name}</span>
          </span>
        </div>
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
            <div className="dive__card dive__card--end" data-show="0.86,0.92,0.97,0.995">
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
