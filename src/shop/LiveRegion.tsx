'use client';

import { useEffect, useRef } from 'react';

/** The status region on the page, once it is there. */
let region: HTMLElement | null = null;
let pending = 0;

/**
 * Says something to a screen reader, politely. The region is emptied first and the text set on the
 * next frame, so a message that repeats word for word is read again. Nothing happens before the
 * region is on the page.
 */
export function say(text: string): void {
  const element = region;
  if (!element) return;
  element.textContent = '';
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(() => {
    element.textContent = text;
  });
}

/**
 * The shop's one status region. It is in the server's HTML, so screen readers know it before the
 * first message; nothing is said when the page loads.
 */
export function LiveRegion() {
  const ref = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const element = ref.current;
    region = element;
    return () => {
      if (region === element) region = null;
    };
  }, []);
  return <p ref={ref} role="status" data-shop-live="" className="sr-only" />;
}
