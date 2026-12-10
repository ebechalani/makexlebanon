'use client';

import { useEffect, useState } from 'react';
import { shopText } from '@content/shop';
import { barShown, summary } from './cart';
import { focusAfterJump } from './focus';
import { useOrder } from './order-store';

type OrderView = { isIntersecting: boolean; top: number };

/**
 * Below 1024 px: a bar fixed at the bottom of the screen with the order's summary ("3 maps, 1
 * frame · $195"; "2 maps · $50 + price from the organiser" with a map at the organiser's price)
 * and "See your order", while the order has lines and "Your order" is still below the screen. Never
 * shown without IntersectionObserver. The header (z-50) and its phone menu cover it; a rule in
 * globals.css keeps it from hiding the field that has the focus.
 */
export function PhoneBar() {
  const cart = useOrder();
  const [view, setView] = useState<OrderView | null>(null);

  useEffect(() => {
    const order = document.getElementById('order');
    if (!order || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setView({ isIntersecting: entry.isIntersecting, top: entry.boundingClientRect.top });
    });
    observer.observe(order);
    return () => observer.disconnect();
  }, []);

  const shown = view !== null && barShown(cart.length > 0, view.isIntersecting, view.top);

  return (
    <div
      data-shop-bar={shown ? 'shown' : 'hidden'}
      hidden={!shown}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-5 py-3 backdrop-blur lg:hidden"
    >
      <div className="mx-auto flex max-w-xl items-center justify-between gap-3">
        <p className="font-semibold tabular-nums text-ink-900">{cart.length > 0 ? summary(cart) : null}</p>
        <a
          href="#order"
          onClick={() => focusAfterJump('order-heading')}
          className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-brand-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-brand-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700"
        >
          {shopText.bar.seeOrder}
        </a>
      </div>
    </div>
  );
}
