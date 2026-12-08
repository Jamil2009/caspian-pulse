import { useEffect } from 'react';

/** Blocks of the page below the first screen that rise into place the first time they are seen. */
const SELECTOR = [
  '.shore .section-title',
  '.picker',
  '.beach__head',
  '.beach__stats > div',
  '.frame',
  '.hero--level .section-title',
  '.pulse',
  '.callout',
  '.help .section-title',
  '.help .section-lead',
  '.why',
  '.tips__head',
  '.tips__grid > *',
  '.orgs__lead',
  '.orgs__grid > *',
].join(',');

/**
 * Adds "reveal" to those blocks and "is-in" once their top comes into view (or is passed: a
 * fast jump to #help must not leave blocks above it hidden); siblings get a small stagger.
 * Blocks that appear later (data arriving, a language switch) are picked up too.
 * Nothing happens for people who asked for less motion.
 */
export function useReveal(active: boolean) {
  useEffect(() => {
    if (!active || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const main = document.querySelector('main');
    if (!main) return;
    // blocks still to show, with their top on the page; measured when blocks appear or the
    // window changes size, so scrolling itself never asks the browser for a fresh layout
    let waiting: { el: HTMLElement; top: number }[] = [];
    const line = () => window.innerHeight * 0.9;

    const check = () => {
      frame = 0;
      if (!waiting.length) return;
      const y = window.scrollY + line();
      waiting = waiting.filter((w) => {
        if (!w.el.isConnected) return false;
        if (w.top > y) return true;
        w.el.classList.add('is-in');
        return false;
      });
    };
    const measure = () => {
      for (const w of waiting) w.top = w.el.getBoundingClientRect().top + window.scrollY;
    };
    const scan = () => {
      const y = line();
      for (const el of main.querySelectorAll<HTMLElement>(SELECTOR)) {
        // (a block marked by an earlier run of this effect but not shown yet is taken over)
        if (el.classList.contains('is-in') || waiting.some((w) => w.el === el)) continue;
        const top = el.getBoundingClientRect().top;
        // already on screen or above it: shown at once, no flash
        if (top < y) {
          el.classList.add('reveal', 'is-in');
          continue;
        }
        const i = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
        el.style.setProperty('--reveal-delay', `${(i % 4) * 90}ms`);
        el.classList.add('reveal');
        waiting.push({ el, top: top + window.scrollY });
      }
      measure(); // new blocks can push the others down
    };
    let frame = 0;
    const request = () => {
      if (!frame) frame = requestAnimationFrame(check);
    };
    scan();
    const mo = new MutationObserver(() => {
      scan();
      request();
    });
    const resized = () => {
      measure();
      request();
    };
    mo.observe(main, { childList: true, subtree: true });
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', resized);
    return () => {
      mo.disconnect();
      window.removeEventListener('scroll', request);
      window.removeEventListener('resize', resized);
      cancelAnimationFrame(frame);
    };
  }, [active]);
}
