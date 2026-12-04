'use client';

import { useEffect } from 'react';

/**
 * A click on a link from another page to a part of the shop (/shop#season-2026: "Order a Season 2026
 * map" on /kits, /season/2026 and /contact) first stops the page's smooth scroll where it is, before
 * the router runs. Tab scrolls smoothly to the link it focuses (html has scroll-behavior: smooth), and
 * Next.js 16 does not stop that scroll when it moves to the new page: Enter pressed while it still ran
 * let it carry on in the shop after the router had scrolled to the part, and the part's heading could
 * end under the sticky header (README, "The Season 2026 part and the focus").
 *
 * A click that opens a new tab or window is left alone, as the router leaves it to the browser. The
 * jump link of /shop ("See the Season 2026 maps", a plain #id link) keeps its smooth jump. Drawn once,
 * in the root layout: it imports nothing of the shop, so the shop's script stays on the shop.
 */
export function StopScrollOnShopLinks() {
  useEffect(() => {
    const stop = (event: MouseEvent) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest('a[href^="/shop#"]')) {
        window.scrollTo({ top: window.scrollY, behavior: 'instant' });
      }
    };
    // (in the capture phase, on the window: before React's own listener, where a Next.js link runs its router)
    window.addEventListener('click', stop, true);
    return () => window.removeEventListener('click', stop, true);
  }, []);
  return null;
}
