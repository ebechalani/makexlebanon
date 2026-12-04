'use client';

import { shopText, type ShopProductId } from '@content/shop';
import { atLimit, cardFeedback } from './cart';
import { focusAfterJump } from './focus';
import { useHydrated, useOrder } from './order-store';

/**
 * A card's line under its buttons: how many of the map are in the order ("In your order: 3 maps, 1
 * with a frame."), the limit when it is reached, and below 1024 px a link to "Your order". Always
 * there and at least 2.5rem tall, so that nothing below moves when it fills; empty until the page has
 * hydrated (no flash for a returning buyer).
 */
export function CardFeedback({ product }: { product: ShopProductId }) {
  const cart = useOrder();
  const hydrated = useHydrated();
  const text = hydrated ? cardFeedback(cart, product) : '';
  const limit = text !== '' && atLimit(cart, product);

  return (
    <div data-shop-feedback="" className="mt-3 min-h-10 text-sm leading-relaxed text-ink-600">
      {text ? (
        <p>
          {text}
          {limit ? ` ${shopText.card.limit}` : null}
        </p>
      ) : null}
      {text ? (
        <a
          href="#order"
          onClick={() => focusAfterJump('order-heading')}
          className="inline-flex min-h-11 items-center font-semibold text-brand-700 underline underline-offset-4 hover:no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 lg:hidden"
        >
          {shopText.card.seeOrder}
        </a>
      ) : null}
    </div>
  );
}
