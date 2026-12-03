import { useEffect, useSyncExternalStore } from 'react';

export type Route = 'home' | 'ideas' | 'moderate';

/** Pages live behind "#/…" so the static site needs no server routing; "#shore" etc. are anchors. */
function current(): Route {
  const h = window.location.hash;
  if (h.startsWith('#/ideas')) return 'ideas';
  if (h.startsWith('#/moderate')) return 'moderate';
  return 'home';
}

function subscribe(notify: () => void): () => void {
  window.addEventListener('hashchange', notify);
  return () => {
    window.removeEventListener('hashchange', notify);
  };
}

export function useRoute(): Route {
  const route = useSyncExternalStore(subscribe, current);
  // A new page starts at the top; an anchor on the main page scrolls to its section once
  // the page has rendered.
  useEffect(() => {
    const h = window.location.hash;
    if (route === 'home' && h.length > 1 && !h.startsWith('#/')) {
      document.getElementById(h.slice(1))?.scrollIntoView();
    } else {
      window.scrollTo({ top: 0 });
    }
  }, [route]);
  return route;
}
