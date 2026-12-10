'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import { shop, shopMap, shopText, type ShopProductId } from '@content/shop';
import { ArrowIcon } from '@/components/ui';
import { announce, focusAfterRemove, lineAmount, orderAmount, remove, setFrames, setMaps, totals, type Cart, type CartLine } from './cart';
import { focusAfterJump } from './focus';
import { say } from './LiveRegion';
import { orderStore, useHydrated, useOrder } from './order-store';

const FOCUS = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700';

/** A "−" or "+" of a line: 44 × 44 px. At a bound it is aria-disabled, so it keeps the focus. */
function StepButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={disabled ? 'true' : undefined}
      onClick={onClick}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white text-lg font-semibold text-brand-700 ring-1 ring-inset ring-slate-300 transition-colors hover:bg-brand-50 aria-disabled:cursor-not-allowed aria-disabled:text-ink-300 aria-disabled:hover:bg-white ${FOCUS}`}
    >
      <span aria-hidden="true">{children}</span>
    </button>
  );
}

/**
 * Changes one line of the stored order and says what it holds now. Nothing is said when nothing
 * changed (a "−" or "+" at its bound).
 */
function changeLine(product: ShopProductId, change: (cart: Cart, line: CartLine) => Cart) {
  const before = orderStore.getSnapshot();
  orderStore.update((current) => {
    const line = current.find((candidate) => candidate.product === product);
    return line ? change(current, line) : current;
  });
  const after = orderStore.getSnapshot();
  if (after !== before) say(announce.line(after, product));
}

/**
 * Inside "Your order" (section#order, drawn by the page): the empty order, or its lines, the totals,
 * the note and "Continue: your details". A fragment, so that these are the section's own children
 * (the rule in globals.css that keeps "Your order" in view on a computer). Nothing before the page
 * has hydrated: no "empty" message flashes at a returning buyer.
 *
 * A line of a map at the organiser's price shows "Price from the organiser" where its amount would
 * stand, and no frame price. The total counts the other lines, and a sentence under it names the
 * maps it leaves out, and names the organiser (`owner`: the site's name, handed in by the page).
 */
export function OrderLines({ owner }: { owner: string }) {
  const cart = useOrder();
  const hydrated = useHydrated();
  const removeButtons = useRef(new Map<ShopProductId, HTMLButtonElement>());
  const pendingFocus = useRef<ShopProductId | 'heading' | null>(null);

  // after Remove, once the lines are drawn again: the next line's Remove, else the previous one's, else the heading
  useEffect(() => {
    const target = pendingFocus.current;
    if (target === null) return;
    pendingFocus.current = null;
    (target === 'heading' ? document.getElementById('order-heading') : removeButtons.current.get(target))?.focus();
  });

  if (!hydrated) return null;

  if (cart.length === 0) {
    return (
      <div data-shop-empty="" className="mt-3 text-sm leading-relaxed text-ink-600">
        <p>{shopText.order.empty}</p>
        <p>{shopText.order.emptyHint}</p>
      </div>
    );
  }

  const onRemove = (product: ShopProductId) => {
    // (set before the change: the lines are drawn again as soon as the store tells React)
    pendingFocus.current = focusAfterRemove(orderStore.getSnapshot(), product);
    orderStore.update((current) => remove(current, product));
    say(announce.removed(orderStore.getSnapshot(), product));
  };

  const onMoreMaps = (product: ShopProductId) => {
    const line = orderStore.getSnapshot().find((candidate) => candidate.product === product);
    if (line && line.maps >= shop.maxMaps) {
      say(announce.limit());
      return;
    }
    changeLine(product, (current, line) => setMaps(current, product, line.maps + 1));
  };

  const sums = totals(cart);
  const words = shopText.order;

  return (
    <>
      <ul data-shop-lines="" className="mt-3 divide-y divide-slate-200">
        {cart.map((line) => {
          const { title, price } = shopMap(line.product);
          return (
            <li key={line.product} data-shop-line={line.product} className="py-4">
              {/* (the words of a line at the organiser's price go under the title when both do not fit on one line) */}
              <div className={`flex items-baseline justify-between gap-x-3 ${price === null ? 'flex-wrap' : ''}`}>
                <span className="font-semibold text-ink-900">{title}</span>
                <span className="font-semibold tabular-nums text-ink-900">{words.amount(lineAmount(line))}</span>
              </div>
              {/* (wraps: in a window of 320 px, Remove goes under the steppers instead of widening the page) */}
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <div role="group" aria-label={words.mapsGroup(title)} className="flex items-center gap-1">
                  <span aria-hidden="true" className="w-14 text-sm text-ink-600">
                    {words.maps}
                  </span>
                  <StepButton
                    label={words.mapLess(title)}
                    disabled={line.maps <= 1}
                    onClick={() => changeLine(line.product, (current, stored) => setMaps(current, line.product, stored.maps - 1))}
                  >
                    −
                  </StepButton>
                  <span className="w-8 text-center tabular-nums text-ink-900">{line.maps}</span>
                  <StepButton label={words.mapMore(title)} disabled={line.maps >= shop.maxMaps} onClick={() => onMoreMaps(line.product)}>
                    +
                  </StepButton>
                </div>
                <button
                  type="button"
                  ref={(element) => {
                    if (element) removeButtons.current.set(line.product, element);
                    else removeButtons.current.delete(line.product);
                  }}
                  onClick={() => onRemove(line.product)}
                  className={`min-h-11 rounded-md px-2 text-sm font-semibold text-brand-700 underline-offset-4 hover:underline ${FOCUS}`}
                >
                  {words.remove}
                  <span className="sr-only"> {title}</span>
                </button>
              </div>
              <div role="group" aria-label={words.framesGroup(title)} className="mt-1 flex items-center gap-1">
                <span aria-hidden="true" className="w-14 text-sm text-ink-600">
                  {words.frames}
                </span>
                <StepButton
                  label={words.frameLess(title)}
                  disabled={line.frames <= 0}
                  onClick={() => changeLine(line.product, (current, stored) => setFrames(current, line.product, stored.frames - 1))}
                >
                  −
                </StepButton>
                <span className="w-8 text-center tabular-nums text-ink-900">{line.frames}</span>
                <StepButton
                  label={words.frameMore(title)}
                  disabled={line.frames >= line.maps}
                  onClick={() => changeLine(line.product, (current, stored) => setFrames(current, line.product, stored.frames + 1))}
                >
                  +
                </StepButton>
                {price === null ? null : <span className="ml-1 text-sm text-ink-500">{words.frameEach}</span>}
              </div>
            </li>
          );
        })}
      </ul>

      <dl className="mt-2 grid grid-cols-3 gap-3 border-t border-slate-200 pt-4">
        <div>
          <dt className="text-sm text-ink-500">{words.maps}</dt>
          <dd className="text-lg font-semibold tabular-nums text-ink-900">{sums.maps}</dd>
        </div>
        <div>
          <dt className="text-sm text-ink-500">{words.frames}</dt>
          <dd className="text-lg font-semibold tabular-nums text-ink-900">{sums.frames}</dd>
        </div>
        {/* (a total with words in it takes a row of its own, under the maps and the frames) */}
        <div className={sums.organiser.length > 0 ? 'col-span-3' : undefined}>
          <dt className="text-sm text-ink-500">{words.total}</dt>
          <dd className="text-lg font-bold tabular-nums text-ink-900">{words.amount(orderAmount(cart))}</dd>
        </div>
      </dl>
      {sums.organiser.length > 0 ? (
        <p data-shop-organiser="" className="mt-3 text-sm leading-relaxed text-ink-600">
          {words.fromOrganiser(sums.organiser, owner)}
        </p>
      ) : null}

      <p className="mt-3 text-sm leading-relaxed text-ink-500">{words.note}</p>

      <a
        href="#details"
        onClick={() => focusAfterJump('details-heading')}
        className={`mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-700 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-brand-800 ${FOCUS}`}
      >
        {words.continue}
        <ArrowIcon />
      </a>
    </>
  );
}
