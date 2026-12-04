'use client';

import { useEffect, type ReactNode } from 'react';
import { focusAfterJump } from './focus';

/**
 * A link to a part of the shop page (beside the "Season 2027 maps" heading, to the Season 2026 maps):
 * like "See your order", a plain #id link whose part's heading takes the focus once the browser has
 * jumped (focus.ts). Before hydration, and without JavaScript, it is a plain working link.
 */
export function JumpLink({ to, className, children }: { to: string; className: string; children: ReactNode }) {
  return (
    <a href={`#${to}`} onClick={() => focusAfterJump(`${to}-heading`)} className={className}>
      {children}
    </a>
  );
}

/**
 * Arriving at /shop#<to> through a link of another page (/kits, /season/2026, /contact): the router
 * has scrolled there but left the focus on the page, so the part's heading takes it, without
 * scrolling, unless the visitor has already moved the focus. A first visit or a reload is left to
 * the browser (the part is then :target; history.pushState, which the router uses, sets no target).
 * After a first visit the browser has set where Tab starts; after a reload Chromium does not always
 * set it, and the first Tab may start at the top of the page (as with #order).
 */
export function FocusOnArrival({ to }: { to: string }) {
  useEffect(() => {
    if (window.location.hash !== `#${to}`) return;
    // a first visit or a reload: the browser put the page here itself; leave the focus alone
    if (document.getElementById(to)?.matches(':target')) return;
    const active = document.activeElement;
    if (active && active !== document.body) return;
    document.getElementById(`${to}-heading`)?.focus({ preventScroll: true });
  }, [to]);
  return null;
}
