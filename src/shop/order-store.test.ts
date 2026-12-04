/**
 * The order of the field map shop as an external store (src/shop/order-store.ts): it starts from
 * the tab's storage whatever the timing, writes at once, tells its listeners, reads storage again
 * after the back/forward cache and after the last island has gone, and works without storage.
 *
 * Run with:  npm run test:shop
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STORAGE_KEY, serializeCart, type Cart } from './cart';
import { createOrderStore, orderStore } from './order-store';

/** A storage that counts its writes. */
function fakeStorage(initial?: Cart) {
  const items = new Map<string, string>(initial ? [[STORAGE_KEY, serializeCart(initial)]] : []);
  const writes = { set: 0, remove: 0 };
  const storage = {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    key: (index: number) => [...items.keys()][index] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      writes.set += 1;
      items.set(key, value);
    },
    removeItem: (key: string) => {
      writes.remove += 1;
      items.delete(key);
    },
  } satisfies Storage;
  return { storage, items, writes };
}

const TWO_CADETS: Cart = [{ product: 'fire-cadet', maps: 2, frames: 0 }];
const pageShow = (persisted: boolean): Event => Object.assign(new Event('pageshow'), { persisted });

test('update() before any island has subscribed starts from the stored order and adds to it', () => {
  const { storage, items } = fakeStorage(TWO_CADETS);
  const store = createOrderStore(() => storage, new EventTarget());
  store.update((cart) => [...cart, { product: 'fire-chief', maps: 1, frames: 1 }]);
  assert.deepEqual(store.getSnapshot(), [...TWO_CADETS, { product: 'fire-chief', maps: 1, frames: 1 }]);
  assert.equal(items.get(STORAGE_KEY), serializeCart(store.getSnapshot()));
});

test('update() writes at once and tells the listeners; a change that returns the same cart neither writes nor tells', () => {
  const { storage, items, writes } = fakeStorage();
  const store = createOrderStore(() => storage, new EventTarget());
  let told = 0;
  const unsubscribe = store.subscribe(() => {
    told += 1;
  });
  store.update(() => TWO_CADETS);
  assert.deepEqual([told, writes.set, items.get(STORAGE_KEY)], [1, 1, serializeCart(TWO_CADETS)]);
  store.update((cart) => cart);
  assert.deepEqual([told, writes.set], [1, 1]);
  store.update(() => []);
  assert.deepEqual([told, writes.remove, items.has(STORAGE_KEY)], [2, 1, false]);
  unsubscribe();
});

test('getSnapshot() gives the same object until something changes; getServerSnapshot() is always the same empty order', () => {
  const { storage } = fakeStorage(TWO_CADETS);
  const store = createOrderStore(() => storage, new EventTarget());
  const unsubscribe = store.subscribe(() => {});
  const first = store.getSnapshot();
  assert.equal(store.getSnapshot(), first);
  assert.deepEqual(first, TWO_CADETS);
  store.update((cart) => cart.map((line) => ({ ...line, maps: line.maps + 1 })));
  assert.notEqual(store.getSnapshot(), first);
  assert.equal(store.getServerSnapshot(), store.getServerSnapshot());
  assert.deepEqual(store.getServerSnapshot(), []);
  unsubscribe();
});

test('reading a damaged or out-of-date order puts the cleaned one in its place, and writes nothing when it was clean', () => {
  const damaged = fakeStorage();
  damaged.items.set(STORAGE_KEY, JSON.stringify({ season: 2027, lines: [{ product: 'fire-cadet', maps: 2.5, frames: 9 }, { product: 'gone', maps: 1, frames: 0 }] }));
  const store = createOrderStore(() => damaged.storage, new EventTarget());
  assert.deepEqual(store.getSnapshot(), [{ product: 'fire-cadet', maps: 2, frames: 2 }]);
  assert.equal(damaged.items.get(STORAGE_KEY), serializeCart([{ product: 'fire-cadet', maps: 2, frames: 2 }]));

  const old = fakeStorage();
  old.items.set(STORAGE_KEY, JSON.stringify({ season: 2026, lines: [{ product: 'fire-cadet', maps: 1, frames: 0 }] }));
  assert.deepEqual(createOrderStore(() => old.storage, new EventTarget()).getSnapshot(), []);
  assert.equal(old.items.has(STORAGE_KEY), false, 'last season\'s order is taken away');

  const clean = fakeStorage(TWO_CADETS);
  createOrderStore(() => clean.storage, new EventTarget()).getSnapshot();
  assert.deepEqual(clean.writes, { set: 0, remove: 0 });
});

test('an order kept by the shop before the Season 2026 maps loads as it was, and writes nothing', () => {
  // (the text of this morning's live shop, letter for letter: the same maps, at the same prices)
  const before = fakeStorage();
  before.items.set(STORAGE_KEY, '{"season":2027,"lines":[{"product":"fire-cadet","maps":2,"frames":0},{"product":"fire-rescue","maps":1,"frames":1}]}');
  assert.deepEqual(createOrderStore(() => before.storage, new EventTarget()).getSnapshot(), [
    { product: 'fire-cadet', maps: 2, frames: 0 },
    { product: 'fire-rescue', maps: 1, frames: 1 },
  ]);
  assert.deepEqual(before.writes, { set: 0, remove: 0 });
});

test('an order of both seasons loads in the shop order (the Season 2027 maps first), and is written back once in that order', () => {
  const mixed = fakeStorage();
  mixed.items.set(
    STORAGE_KEY,
    JSON.stringify({
      season: 2027,
      lines: [
        { product: '2026-locker-room', maps: 1, frames: 1 },
        { product: 'fire-cadet', maps: 2, frames: 0 },
      ],
    }),
  );
  const store = createOrderStore(() => mixed.storage, new EventTarget());
  const inShopOrder: Cart = [
    { product: 'fire-cadet', maps: 2, frames: 0 },
    { product: '2026-locker-room', maps: 1, frames: 1 },
  ];
  assert.deepEqual(store.getSnapshot(), inShopOrder);
  assert.equal(mixed.writes.set, 1);
  assert.equal(mixed.items.get(STORAGE_KEY), serializeCart(inShopOrder));
  store.getSnapshot();
  assert.equal(mixed.writes.set, 1, 'once');
});

test('a page shown again from the back/forward cache reads storage again; any other pageshow does nothing', () => {
  const { storage, items } = fakeStorage(TWO_CADETS);
  const events = new EventTarget();
  const store = createOrderStore(() => storage, events);
  let told = 0;
  const unsubscribe = store.subscribe(() => {
    told += 1;
  });
  const before = store.getSnapshot();
  // (another page of the site changed the tab's order meanwhile)
  items.set(STORAGE_KEY, serializeCart([{ product: 'fire-rescue', maps: 1, frames: 1 }]));
  events.dispatchEvent(pageShow(false));
  assert.deepEqual([told, store.getSnapshot()], [0, before]);
  events.dispatchEvent(pageShow(true));
  assert.equal(told, 1);
  assert.deepEqual(store.getSnapshot(), [{ product: 'fire-rescue', maps: 1, frames: 1 }]);
  unsubscribe();
  // once nobody listens, the store listens to pageshow no more
  events.dispatchEvent(pageShow(true));
  assert.equal(told, 1);
});

test('the last unsubscribe drops what was read: the next page view reads the tab\'s storage again', () => {
  const { storage, items } = fakeStorage(TWO_CADETS);
  const store = createOrderStore(() => storage, new EventTarget());
  const first = store.subscribe(() => {});
  const second = store.subscribe(() => {});
  assert.deepEqual(store.getSnapshot(), TWO_CADETS);
  items.set(STORAGE_KEY, serializeCart([{ product: 'fire-chief', maps: 4, frames: 0 }]));
  first();
  assert.deepEqual(store.getSnapshot(), TWO_CADETS, 'an island is still on the page');
  second();
  const again = store.subscribe(() => {});
  assert.deepEqual(store.getSnapshot(), [{ product: 'fire-chief', maps: 4, frames: 0 }]);
  again();
});

test('without storage (blocked site data) the store works and remembers nothing', () => {
  const store = createOrderStore(() => undefined, undefined);
  let told = 0;
  const unsubscribe = store.subscribe(() => {
    told += 1;
  });
  assert.deepEqual(store.getSnapshot(), []);
  store.update(() => TWO_CADETS);
  assert.deepEqual([told, store.getSnapshot()], [1, TWO_CADETS]);
  unsubscribe();
  const again = store.subscribe(() => {});
  assert.deepEqual(store.getSnapshot(), [], 'nothing was kept');
  again();
  // and a storage that throws at every call
  const throwing = {
    getItem: () => {
      throw new Error('SecurityError');
    },
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {
      throw new Error('SecurityError');
    },
  } as unknown as Storage;
  const fragile = createOrderStore(() => throwing, new EventTarget());
  assert.doesNotThrow(() => fragile.update((cart) => [...cart, { product: 'fire-cadet', maps: 1, frames: 0 }]));
  assert.deepEqual(fragile.getSnapshot(), [{ product: 'fire-cadet', maps: 1, frames: 0 }]);
});

test('blocked site data in a browser (reading window.sessionStorage throws): the shop store works and remembers nothing', () => {
  // (the store of the page itself, which reads the tab's storage only when it is first read: here, with a window
  // whose sessionStorage throws as Chrome and Safari do when site data is blocked)
  const before = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const blocked = Object.defineProperty({}, 'sessionStorage', {
    get() {
      throw new DOMException('Access is denied for this document.', 'SecurityError');
    },
  });
  Object.defineProperty(globalThis, 'window', { value: blocked, configurable: true, writable: true });
  try {
    const first = orderStore.subscribe(() => {});
    assert.deepEqual(orderStore.getSnapshot(), []);
    orderStore.update((cart) => [...cart, ...TWO_CADETS]);
    assert.deepEqual(orderStore.getSnapshot(), TWO_CADETS);
    first();
    const again = orderStore.subscribe(() => {});
    assert.deepEqual(orderStore.getSnapshot(), [], 'nothing was kept');
    again();
  } finally {
    if (before) Object.defineProperty(globalThis, 'window', before);
    else delete (globalThis as Record<string, unknown>).window;
  }
});
