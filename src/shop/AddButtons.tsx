'use client';

import { shopMap, shopText, type ShopProductId } from '@content/shop';
import { add, announce, atLimit } from './cart';
import { say } from './LiveRegion';
import { orderStore, useOrder } from './order-store';

const BUTTON =
  'inline-flex min-h-11 w-full items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition-colors ' +
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700 aria-disabled:cursor-not-allowed aria-disabled:opacity-60';

/**
 * The two buttons of a card: one click adds one map ("Add map $60") or one map with a frame ("Add map
 * with frame $75"), at once. The focus stays on the button, so it can be pressed again. At the limit
 * both are aria-disabled (not disabled: they keep their place in the tab order) and a click only says so.
 */
export function AddButtons({ product }: { product: ShopProductId }) {
  const cart = useOrder();
  const limit = atLimit(cart, product);
  const { title } = shopMap(product);

  const onAdd = (frame: boolean) => {
    // (the stored order decides, not the one drawn: a tap during hydration is never lost)
    let added = false;
    orderStore.update((current) => {
      const result = add(current, product, frame);
      added = result.added;
      return result.cart;
    });
    say(added ? announce.added(orderStore.getSnapshot(), product, frame) : announce.limit());
  };

  return (
    <div className="mt-5 flex flex-col gap-2">
      <button
        type="button"
        aria-disabled={limit ? 'true' : undefined}
        aria-label={shopText.card.addLabel(title)}
        onClick={() => onAdd(false)}
        className={`${BUTTON} bg-brand-700 text-white hover:bg-brand-800`}
      >
        {shopText.card.add}
      </button>
      <button
        type="button"
        aria-disabled={limit ? 'true' : undefined}
        aria-label={shopText.card.addWithFrameLabel(title)}
        onClick={() => onAdd(true)}
        className={`${BUTTON} bg-white text-brand-700 ring-1 ring-inset ring-brand-700 hover:bg-brand-50`}
      >
        {shopText.card.addWithFrame}
      </button>
    </div>
  );
}
