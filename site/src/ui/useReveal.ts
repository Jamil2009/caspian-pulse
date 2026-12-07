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
    let waiting: HTMLElement[] = [];
    const line = () => window.innerHeight * 0.9;

    const check = () => {
      frame = 0;
      if (!waiting.length) return;
      const y = line();
      waiting = waiting.filter((el) => {
        if (!el.isConnected) return false;
        if (el.getBoundingClientRect().top > y) return true;
        el.classList.add('is-in');
        return false;
      });
    };
    const scan = () => {
      const y = line();
      for (const el of main.querySelectorAll<HTMLElement>(SELECTOR)) {
        // (a block marked by an earlier run of this effect but not shown yet is taken over)
        if (el.classList.contains('is-in') || waiting.includes(el)) continue;
        // already on screen or above it: shown at once, no flash
        if (el.getBoundingClientRect().top < y) {
          el.classList.add('reveal', 'is-in');
          continue;
        }
        const i = el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
        el.style.setProperty('--reveal-delay', `${(i % 4) * 90}ms`);
        el.classList.add('reveal');
        waiting.push(el);
      }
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
    mo.observe(main, { childList: true, subtree: true });
    window.addEventListener('scroll', request, { passive: true });
    window.addEventListener('resize', request);
    return () => {
      mo.disconnect();
      window.removeEventListener('scroll', request);
      window.removeEventListener('resize', request);
      cancelAnimationFrame(frame);
    };
  }, [active]);
}
