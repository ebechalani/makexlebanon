/**
 * The order of the field map shop as an external store, read by every island with
 * useSyncExternalStore: the order is not React state. It is kept in the tab's sessionStorage
 * (cart.ts, STORAGE_KEY): it survives a reload, other pages of the site and the trip to WhatsApp and
 * back, and it is gone when the tab is closed. Imported only by the shop's client islands.
 */
import { useSyncExternalStore } from 'react';
import { readSavedCart, writeSavedCart, type Cart } from './cart';

type Events = Pick<EventTarget, 'addEventListener' | 'removeEventListener'>;

/** (The storage and the events are handed in, for the tests.) */
export function createOrderStore(getStorage: () => Storage | undefined, events: Events | undefined) {
  const EMPTY: Cart = [];
  /** null: not read yet */
  let cart: Cart | null = null;
  const listeners = new Set<() => void>();
  const read = (): Cart => {
    if (cart === null) {
      const storage = getStorage();
      cart = readSavedCart(storage);
      // (what the tab holds becomes the cleaned order at once: a damaged or out-of-date value is
      // replaced, or taken away when nothing of it is left; an unchanged one is not written)
      writeSavedCart(cart, storage);
    }
    return cart;
  };
  const notify = (): void => listeners.forEach((listener) => listener());
  // A page restored from the back/forward cache may show an older order than the tab's storage holds.
  const onPageShow = (event: Event): void => {
    if ((event as PageTransitionEvent).persisted) {
      cart = null;
      notify();
    }
  };
  return {
    subscribe(listener: () => void): () => void {
      if (listeners.size === 0) events?.addEventListener('pageshow', onPageShow);
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          events?.removeEventListener('pageshow', onPageShow);
          cart = null; // the next page view reads the tab's storage again
        }
      };
    },
    getSnapshot: read,
    getServerSnapshot: (): Cart => EMPTY,
    /**
     * Every change starts from the stored order, whatever the timing: a tap during hydration, or
     * after it but before React's effects ran, is applied on top of the stored order and never
     * replaced by it. A change that returns the same cart writes nothing and tells nobody.
     */
    update(change: (current: Cart) => Cart): void {
      const next = change(read());
      if (next === cart) return;
      cart = next;
      writeSavedCart(next, getStorage());
      notify();
    },
  };
}

/** The property itself throws when site data is blocked. */
function safeStorage(): Storage | undefined {
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

export const orderStore = createOrderStore(safeStorage, typeof window === 'undefined' ? undefined : window);

/** The order: empty on the server and while the page hydrates, then the tab's. */
export const useOrder = (): Cart => useSyncExternalStore(orderStore.subscribe, orderStore.getSnapshot, orderStore.getServerSnapshot);

const noSubscription = () => () => {};
/** False on the server and while the page hydrates, then true: for what must not flash (the empty order, a card's line). */
export const useHydrated = (): boolean => useSyncExternalStore(noSubscription, () => true, () => false);
