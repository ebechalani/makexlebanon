/**
 * The field map shop's pure logic (src/shop/cart.ts) and its catalogue (content/shop.ts): the
 * maps, the order's lines and totals, the order kept in the tab, the buyer's words, the WhatsApp
 * message and its link. README, "The field map shop (/shop)".
 *
 * Run with:  npm run test:shop
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { getCategory } from '../../content/seasons';
import { cardLines, mapName, mapTitle, shop, shopMap, shopMaps, shopProducts, shopText, toShopMap, type ShopProductId } from '../../content/shop';
import { site } from '../../content/site';
import {
  LONG_LINK,
  STORAGE_KEY,
  add,
  announce,
  atLimit,
  barShown,
  buyerErrors,
  cardFeedback,
  cleanBuyer,
  cleanLine,
  cleanNote,
  focusAfterRemove,
  formatDollars,
  isLongLink,
  isShopProductId,
  lineTotal,
  normalizeCart,
  orderMessage,
  parseCart,
  readSavedCart,
  remove,
  serializeCart,
  setFrames,
  setMaps,
  summary,
  totals,
  whatsappUrl,
  writeSavedCart,
  type Buyer,
  type Cart,
} from './cart';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fromRoot = (file: string): string => path.join(REPO_ROOT, file);

const IDS: ShopProductId[] = ['fire-cadet', 'fire-fighter', 'fire-rescue', 'fire-chief'];
const NO_BUYER: Buyer = { name: '', school: '', city: '', note: '' };
const PHONE = site.contact.phoneHref;
const chars = (...codePoints: number[]): string => String.fromCodePoint(...codePoints);

// The cases of the design (3.2): the example, the smallest message, and cleaning at work.
const EXAMPLE_CART: Cart = [
  { product: 'fire-cadet', maps: 2, frames: 0 },
  { product: 'fire-rescue', maps: 1, frames: 1 },
];
const EXAMPLE_BUYER: Buyer = { name: 'Rania Haddad', school: 'Al Amal School', city: 'Zahle', note: 'We need them before the regional training.' };
const SMALLEST_CART: Cart = [{ product: 'fire-chief', maps: 1, frames: 0 }];
const CLEANING_CART: Cart = [{ product: 'fire-fighter', maps: 3, frames: 3 }];
const CLEANING_BUYER: Buyer = {
  name: '  Karim \n\n Nassar\t',
  // (a right-to-left override before "Evil", a zero-width space after it)
  school: `${chars(0x202e)}Evil${chars(0x200b)} School `,
  city: 'Beirut\r\nAchrafieh',
  note: 'Line one\r\n\r\n\r\n\r\nLine two   with   spaces\nLine three',
};

// (the first line in the organiser's words: "duplicating or printing")
const AGREE_AND_CLOSE = [
  'I accept that the maps must not be copied or printed (all rights reserved).',
  'Please confirm my order, and tell me how to pay and how I can get the maps.',
];

const EXAMPLE_MESSAGE = [
  '*Field map order (Season 2027)*',
  'Hello MakeX Lebanon, I would like to order:',
  '',
  '1. Fire Cadet field map: 2 maps, no frame ($120)',
  '2. Fire Rescue field map: 1 map, 1 with a frame ($75)',
  '',
  '*Total: $195* (3 maps, 1 frame)',
  '',
  'Name: Rania Haddad',
  'School, academy or club: Al Amal School',
  'City or area: Zahle',
  'Note: We need them before the regional training.',
  '',
  ...AGREE_AND_CLOSE,
].join('\n');

const EXAMPLE_LINK =
  'https://wa.me/96178859898?text=*Field%20map%20order%20(Season%202027)*%0AHello%20MakeX%20Lebanon%2C%20I%20would%20like%20to%20order%3A%0A%0A1.%20Fire%20Cadet%20field%20map%3A%202%20maps%2C%20no%20frame%20(%24120)%0A2.%20Fire%20Rescue%20field%20map%3A%201%20map%2C%201%20with%20a%20frame%20(%2475)%0A%0A*Total%3A%20%24195*%20(3%20maps%2C%201%20frame)%0A%0AName%3A%20Rania%20Haddad%0ASchool%2C%20academy%20or%20club%3A%20Al%20Amal%20School%0ACity%20or%20area%3A%20Zahle%0ANote%3A%20We%20need%20them%20before%20the%20regional%20training.%0A%0AI%20accept%20that%20the%20maps%20must%20not%20be%20copied%20or%20printed%20(all%20rights%20reserved).%0APlease%20confirm%20my%20order%2C%20and%20tell%20me%20how%20to%20pay%20and%20how%20I%20can%20get%20the%20maps.';

const SMALLEST_MESSAGE = [
  '*Field map order (Season 2027)*',
  'Hello MakeX Lebanon, I would like to order:',
  '',
  '1. Fire Chief field map: 1 map, no frame ($60)',
  '',
  '*Total: $60* (1 map, no frame)',
  '',
  'Name: Karim',
  '',
  ...AGREE_AND_CLOSE,
].join('\n');

const CLEANING_MESSAGE = [
  '*Field map order (Season 2027)*',
  'Hello MakeX Lebanon, I would like to order:',
  '',
  '1. Fire Fighter field map: 3 maps, 3 with a frame ($225)',
  '',
  '*Total: $225* (3 maps, 3 frames)',
  '',
  'Name: Karim Nassar',
  'School, academy or club: Evil School',
  'City or area: Beirut Achrafieh',
  'Note:',
  'Line one',
  '',
  'Line two with spaces',
  'Line three',
  '',
  ...AGREE_AND_CLOSE,
].join('\n');

/** 4 lines of 99 maps, each with a frame: the largest order there can be. */
const WORST_CART: Cart = IDS.map((product) => ({ product, maps: shop.maxMaps, frames: shop.maxMaps }));

/** A storage of its own for each test, which counts what it was asked. */
function fakeStorage(initial: Record<string, string> = {}) {
  const items = new Map(Object.entries(initial));
  const calls = { getItem: 0, setItem: 0, removeItem: 0 };
  return {
    items,
    calls,
    getItem(key: string): string | null {
      calls.getItem += 1;
      return items.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      calls.setItem += 1;
      items.set(key, value);
    },
    removeItem(key: string): void {
      calls.removeItem += 1;
      items.delete(key);
    },
  };
}

// ---- 1. the catalogue

test('catalogue: four maps in the shop order, their facts taken from the Season 2027 categories, their pictures on disk', () => {
  const maps = shopMaps();
  assert.deepEqual(
    maps.map((map) => map.id),
    IDS,
  );
  assert.equal(new Set(shopProducts.map((product) => product.id)).size, shopProducts.length, 'ids are unique');
  assert.deepEqual(
    maps.map((map) => map.title),
    ['Fire Cadet field map', 'Fire Fighter field map', 'Fire Rescue field map', 'Fire Chief field map'],
  );
  for (const product of shopProducts) {
    const map = shopMap(product.id);
    const categories = product.categories.map((slug) => getCategory(String(shop.season), slug));
    for (const category of categories) assert.ok(category, `${product.id}: its category is in content/seasons.ts`);
    const names = categories.map((category) => category?.name ?? '');
    // the title, the alt text and the "for" line are built from the categories' names
    assert.equal(map.name, mapName(names));
    assert.equal(map.title, `${mapName(names)} field map`);
    assert.equal(map.alt, `The ${map.title}, seen from above`);
    assert.equal(map.forLine, names.length === 1 ? `For the ${names[0]} category.` : `One field for ${names.join(' and ')}.`);
    assert.deepEqual(map.categories, categories.map((category) => ({ name: category?.name, ageRange: category?.ageRange })));
    assert.deepEqual(map.ages, [...new Set(categories.map((category) => category?.ageRange))]);
    assert.deepEqual(map.platforms, [...new Set(categories.map((category) => category?.platform))]);
    assert.equal(map.picture, categories[0]?.simulator?.mat);
    assert.ok(map.picture.startsWith('/simulator/') && existsSync(fromRoot(path.join('public', map.picture))), `${map.picture} exists under public/`);
    // No size, game items or frame until the organiser confirms them: a wrong one would be a false claim about what
    // is sold (README, "Details to add when the organiser confirms them"). Adding a confirmed one changes this pin.
    for (const detail of ['size', 'includes', 'frameText']) {
      assert.ok(!(detail in product) && !(detail in map), `${product.id}: no ${detail} yet`);
    }
  }
  // Fire Rescue: one map for two categories, which share the Fire Rescue picture
  const rescue = shopMap('fire-rescue');
  assert.deepEqual(rescue.ages, ['10–12 years', '13–15 years']);
  assert.deepEqual(rescue.platforms, ['mBot2']);
  assert.equal(rescue.forLine, 'One field for Fire Rescue Junior and Fire Rescue Senior.');
  for (const slug of ['fire-rescue-junior', 'fire-rescue-senior']) assert.equal(getCategory('2027', slug)?.simulator?.mat, '/simulator/fire-rescue/mat.webp');
  assert.deepEqual(
    [shopMap('fire-cadet').ages, shopMap('fire-cadet').platforms, shopMap('fire-cadet').forLine],
    [['4–7 years'], ['mTiny'], 'For the Fire Cadet category.'],
  );
  // the prices, the limit and the season
  assert.deepEqual([shop.season, shop.mapPrice, shop.framePrice, shop.maxMaps], [2027, 60, 15, 99]);
  assert.equal(isShopProductId('fire-chief'), true);
  assert.equal(isShopProductId('fire-rescue-junior'), false);
  assert.equal(isShopProductId(undefined), false);
});

test('catalogue: a map name is the words its categories share at the start, else their names joined with "and"', () => {
  assert.equal(mapName(['Fire Cadet']), 'Fire Cadet');
  assert.equal(mapName(['Fire Rescue Junior', 'Fire Rescue Senior']), 'Fire Rescue');
  assert.equal(mapName(['Alpha', 'Beta']), 'Alpha and Beta');
  assert.equal(mapTitle(['Alpha', 'Beta']), 'Alpha and Beta field map');
  assert.equal(mapName(['Alpha', 'Beta', 'Gamma']), 'Alpha, Beta and Gamma');
  assert.equal(shopText.card.alt(mapTitle(['Alpha', 'Beta'])), 'The Alpha and Beta field map, seen from above');
  assert.equal(shopText.card.forLine(['Alpha', 'Beta']), 'One field for Alpha and Beta.');
});

test('catalogue: while a map has no size, game items or frame, its card says only what the organiser said', () => {
  const said = ['The printed map with its game items.', 'Frame (optional): $15 more per map.'];
  for (const map of shopMaps()) assert.deepEqual(cardLines(map), [map.forLine, ...said], map.id);
  assert.deepEqual(cardLines(shopMap('fire-rescue')), ['One field for Fire Rescue Junior and Fire Rescue Senior.', ...said]);
  // an empty text or list is no detail
  assert.deepEqual(cardLines({ forLine: 'For the Fire Cadet category.', size: '', includes: [], frameText: '' }), ['For the Fire Cadet category.', ...said]);
  assert.deepEqual([shopText.card.withItems, shopText.card.frameOptional], said);
});

test('catalogue: once the organiser confirms a size, the game items or the frame, the map carries it and its card says it', () => {
  // (the drafts kept in content/shop.ts, as an example: they are not confirmed)
  const confirmed = toShopMap({
    id: 'fire-cadet',
    categories: ['fire-cadet'],
    size: '1.25 × 1.25 m',
    includes: ['the fire', '4 rescue items (water, cat, person, equipment)', '3 obstacles (Road Closed, Fallen Tree, Broken Vehicle)'],
    frameText: 'the wooden border that goes around the map.',
  });
  assert.equal(confirmed.title, 'Fire Cadet field map', 'the rest comes from the category, as for every map');
  assert.deepEqual(cardLines(confirmed), [
    'For the Fire Cadet category.',
    'Printed map, 1.25 × 1.25 m',
    'Includes: the fire, 4 rescue items (water, cat, person, equipment) and 3 obstacles (Road Closed, Fallen Tree, Broken Vehicle).',
    'Frame (optional, $15 more per map): the wooden border that goes around the map.',
  ]);
  // one detail at a time: the others keep the organiser's words
  const forLine = 'For the Fire Chief category.';
  assert.deepEqual(cardLines({ forLine, size: '1.5 × 1.5 m' }), [forLine, 'Printed map, 1.5 × 1.5 m', 'The printed map with its game items.', 'Frame (optional): $15 more per map.']);
  assert.deepEqual(cardLines({ forLine, includes: ['4 buckets', '4 people'] }), [forLine, 'Includes: 4 buckets and 4 people.', 'Frame (optional): $15 more per map.']);
  assert.deepEqual(cardLines({ forLine, frameText: 'a wooden border.' }), [forLine, 'The printed map with its game items.', 'Frame (optional, $15 more per map): a wooden border.']);
  // a detail that is not set is not on the map at all
  const sizeOnly = toShopMap({ id: 'fire-chief', categories: ['fire-chief'], size: '1.5 × 1.5 m' });
  assert.deepEqual([sizeOnly.size, 'includes' in sizeOnly, 'frameText' in sizeOnly], ['1.5 × 1.5 m', false, false]);
});

test('catalogue: the price line, the buttons and the description, with "per map" prices', () => {
  // (the card keeps "$75 with a frame" on one line: ShopCard)
  assert.deepEqual([shopText.card.price, shopText.card.priceWithFrame], ['$60 per map', '$75 with a frame']);
  assert.deepEqual([shopText.card.add, shopText.card.addWithFrame], ['Add map $60', 'Add map with frame $75']);
  assert.equal(shopText.card.addLabel('Fire Cadet field map'), 'Add map $60: Fire Cadet field map, no frame');
  assert.equal(shopText.card.addWithFrameLabel('Fire Cadet field map'), 'Add map with frame $75: Fire Cadet field map');
  assert.equal(
    shopText.page.description(shopMaps().map((map) => map.name)),
    'Order the printed field maps of four Season 2027 missions (Fire Cadet, Fire Fighter, Fire Rescue and Fire Chief): $60 per map with the game items, $15 more per map with a frame. Send your order on WhatsApp.',
  );
});

// ---- 2. and 3. the lines

test('add: a new line has 1 map and 0 or 1 frame; the same map adds to its line; lines stay in the shop order; at 99 nothing changes', () => {
  const first = add([], 'fire-chief', false);
  assert.deepEqual(first, { cart: [{ product: 'fire-chief', maps: 1, frames: 0 }], added: true });
  const second = add(first.cart, 'fire-cadet', true);
  assert.deepEqual(second.cart, [
    { product: 'fire-cadet', maps: 1, frames: 1 },
    { product: 'fire-chief', maps: 1, frames: 0 },
  ]);
  assert.deepEqual(add(second.cart, 'fire-chief', true).cart, [
    { product: 'fire-cadet', maps: 1, frames: 1 },
    { product: 'fire-chief', maps: 2, frames: 1 },
  ]);
  assert.deepEqual(add(second.cart, 'fire-cadet', false).cart, [
    { product: 'fire-cadet', maps: 2, frames: 1 },
    { product: 'fire-chief', maps: 1, frames: 0 },
  ]);
  // the cart given is never changed
  assert.deepEqual(first.cart, [{ product: 'fire-chief', maps: 1, frames: 0 }]);
  // at the limit: not added, the very same cart
  const full: Cart = [{ product: 'fire-rescue', maps: 99, frames: 3 }];
  for (const frame of [false, true]) {
    const result = add(full, 'fire-rescue', frame);
    assert.equal(result.added, false);
    assert.equal(result.cart, full);
  }
  assert.equal(add(full, 'fire-cadet', false).added, true, 'the limit is per map');
  // an unknown id (from an old page, say) adds nothing
  const unknown = add(full, 'fire-dragon' as ShopProductId, false);
  assert.deepEqual([unknown.added, unknown.cart === full], [false, true]);
});

test('setMaps: whole numbers from 1 to 99; NaN changes nothing; fewer maps than frames lowers the frames', () => {
  const cart: Cart = [{ product: 'fire-chief', maps: 3, frames: 2 }];
  assert.deepEqual(setMaps(cart, 'fire-chief', 5), [{ product: 'fire-chief', maps: 5, frames: 2 }]);
  assert.deepEqual(setMaps(cart, 'fire-chief', 2.7), [{ product: 'fire-chief', maps: 2, frames: 2 }]);
  assert.deepEqual(setMaps(cart, 'fire-chief', 1), [{ product: 'fire-chief', maps: 1, frames: 1 }]);
  assert.deepEqual(setMaps(cart, 'fire-chief', 0), [{ product: 'fire-chief', maps: 1, frames: 1 }]);
  assert.deepEqual(setMaps(cart, 'fire-chief', -4), [{ product: 'fire-chief', maps: 1, frames: 1 }]);
  assert.deepEqual(setMaps(cart, 'fire-chief', 150), [{ product: 'fire-chief', maps: 99, frames: 2 }]);
  // nothing to change: the very same cart
  for (const maps of [Number.NaN, Number.POSITIVE_INFINITY, 3, 3.4]) assert.equal(setMaps(cart, 'fire-chief', maps), cart, String(maps));
  assert.equal(setMaps(cart, 'fire-cadet', 2), cart, 'a map that is not in the order');
});

test('setFrames: whole numbers from 0 to the maps; NaN changes nothing. remove: takes the line away', () => {
  const cart: Cart = [
    { product: 'fire-cadet', maps: 2, frames: 0 },
    { product: 'fire-chief', maps: 3, frames: 2 },
  ];
  assert.deepEqual(setFrames(cart, 'fire-chief', 9)[1], { product: 'fire-chief', maps: 3, frames: 3 });
  assert.deepEqual(setFrames(cart, 'fire-chief', -1)[1], { product: 'fire-chief', maps: 3, frames: 0 });
  assert.deepEqual(setFrames(cart, 'fire-chief', 1.9)[1], { product: 'fire-chief', maps: 3, frames: 1 });
  assert.equal(setFrames(cart, 'fire-cadet', 0), cart);
  assert.equal(setFrames(cart, 'fire-chief', Number.NaN), cart);
  assert.equal(setFrames(cart, 'fire-rescue', 1), cart);
  assert.deepEqual(remove(cart, 'fire-cadet'), [{ product: 'fire-chief', maps: 3, frames: 2 }]);
  assert.deepEqual(remove(remove(cart, 'fire-cadet'), 'fire-chief'), []);
  assert.equal(remove(cart, 'fire-rescue'), cart);
});

// ---- 4. money

test('money: a line is maps × $60 plus frames × $15; whole dollars with a thousands comma', () => {
  assert.equal(lineTotal({ product: 'fire-cadet', maps: 2, frames: 1 }), 135);
  assert.deepEqual(totals(EXAMPLE_CART), { maps: 3, frames: 1, total: 195 });
  assert.deepEqual(totals([]), { maps: 0, frames: 0, total: 0 });
  assert.deepEqual(totals(WORST_CART), { maps: 396, frames: 396, total: 29_700 });
  assert.equal(formatDollars(60), '$60');
  assert.equal(formatDollars(1500), '$1,500');
  assert.equal(formatDollars(29700), '$29,700');
  assert.equal(summary(SMALLEST_CART), '1 map · $60');
  assert.equal(summary([{ product: 'fire-cadet', maps: 3, frames: 0 }]), '3 maps · $180');
  assert.equal(summary(EXAMPLE_CART), '3 maps, 1 frame · $195');
  assert.equal(summary([{ product: 'fire-cadet', maps: 3, frames: 2 }]), '3 maps, 2 frames · $210');
});

// ---- 5. the helpers of the islands

test('helpers: the card line, the limit, the focus after Remove, the phone bar', () => {
  assert.equal(cardFeedback(EXAMPLE_CART, 'fire-chief'), '');
  assert.equal(cardFeedback(EXAMPLE_CART, 'fire-cadet'), 'In your order: 2 maps, no frame.');
  assert.equal(cardFeedback(EXAMPLE_CART, 'fire-rescue'), 'In your order: 1 map, 1 with a frame.');
  assert.equal(cardFeedback([{ product: 'fire-cadet', maps: 3, frames: 1 }], 'fire-cadet'), 'In your order: 3 maps, 1 with a frame.');
  assert.equal(cardFeedback([{ product: 'fire-cadet', maps: 1, frames: 0 }], 'fire-cadet'), 'In your order: 1 map, no frame.');

  assert.equal(atLimit([{ product: 'fire-cadet', maps: 99, frames: 0 }], 'fire-cadet'), true);
  assert.equal(atLimit([{ product: 'fire-cadet', maps: 98, frames: 0 }], 'fire-cadet'), false);
  assert.equal(atLimit([{ product: 'fire-cadet', maps: 99, frames: 0 }], 'fire-chief'), false);

  const three: Cart = [
    { product: 'fire-cadet', maps: 1, frames: 0 },
    { product: 'fire-rescue', maps: 1, frames: 0 },
    { product: 'fire-chief', maps: 1, frames: 0 },
  ];
  assert.equal(focusAfterRemove(three, 'fire-rescue'), 'fire-chief', 'the next line');
  assert.equal(focusAfterRemove(three, 'fire-chief'), 'fire-rescue', 'else the previous one');
  assert.equal(focusAfterRemove(SMALLEST_CART, 'fire-chief'), 'heading', 'else the heading');
  assert.equal(focusAfterRemove(SMALLEST_CART, 'fire-cadet'), 'heading');

  assert.equal(barShown(true, false, 640), true);
  assert.equal(barShown(false, false, 640), false, 'an empty order');
  assert.equal(barShown(true, true, 640), false, '"Your order" is in view');
  assert.equal(barShown(true, false, -900), false, '"Your order" is above the screen');
  assert.equal(barShown(true, false, 0), false);
});

test('helpers: what the status region says', () => {
  const cart: Cart = [{ product: 'fire-cadet', maps: 3, frames: 0 }];
  assert.equal(announce.added(cart, 'fire-cadet', false), 'Added: 1 Fire Cadet field map. Your order: 3 maps, $180.');
  assert.equal(
    announce.added([{ product: 'fire-cadet', maps: 2, frames: 0 }, { product: 'fire-rescue', maps: 1, frames: 1 }], 'fire-rescue', true),
    'Added: 1 Fire Rescue field map with a frame. Your order: 3 maps, 1 frame, $195.',
  );
  assert.equal(
    announce.line([{ product: 'fire-cadet', maps: 3, frames: 1 }, { product: 'fire-chief', maps: 1, frames: 0 }], 'fire-cadet'),
    'Fire Cadet field map: 3 maps, 1 with a frame. Your order: 4 maps, 1 frame, $255.',
  );
  assert.equal(
    announce.line(setMaps([{ product: 'fire-cadet', maps: 3, frames: 3 }], 'fire-cadet', 2), 'fire-cadet'),
    'Fire Cadet field map: 2 maps, 2 with a frame. Your order: 2 maps, 2 frames, $150.',
  );
  assert.equal(announce.removed([{ product: 'fire-rescue', maps: 1, frames: 1 }], 'fire-cadet'), 'Removed: Fire Cadet field map. Your order: 1 map, 1 frame, $75.');
  assert.equal(announce.removed([], 'fire-cadet'), 'Removed: Fire Cadet field map. Your order is empty.');
  assert.equal(announce.limit(), 'You can add up to 99 of this map.');
  assert.equal(announce.emptied(), 'Your order is empty.');
  assert.equal(shopText.card.limit, 'You can add up to 99 of this map. Need more? Write how many in the note.');
});

// ---- 6. the order kept in the tab

test('storage: the stored text, and back', () => {
  const two: Cart = [{ product: 'fire-cadet', maps: 2, frames: 0 }];
  assert.equal(STORAGE_KEY, 'makexlebanon:shop-order:v1');
  assert.equal(serializeCart(two), '{"season":2027,"lines":[{"product":"fire-cadet","maps":2,"frames":0}]}');
  for (const cart of [two, EXAMPLE_CART, WORST_CART, [] as Cart]) assert.deepEqual(parseCart(serializeCart(cart)), cart);
  assert.deepEqual(parseCart(null), []);
});

test('storage: anything else that can be stored gives an empty order, or loses what is wrong in it', () => {
  const stored = (lines: unknown, season: unknown = 2027) => JSON.stringify({ season, lines });
  const valid = { product: 'fire-chief', maps: 2, frames: 1 };
  // not an order at all
  for (const text of ['', 'not json', '{', 'null', '42', '"text"', 'true', '[]', '{}', stored('lines'), stored({ 0: valid }), stored(null)]) {
    assert.deepEqual(parseCart(text), [], text);
  }
  // another season's order (or a season written as text): next season's maps never inherit it
  assert.deepEqual(parseCart(stored([valid], 2026)), []);
  assert.deepEqual(parseCart(stored([valid], '2027')), []);
  assert.deepEqual(parseCart(JSON.stringify({ lines: [valid] })), []);
  // unknown maps, and lines that are not objects, are dropped
  assert.deepEqual(parseCart(stored([{ product: 'fire-dragon', maps: 1, frames: 0 }, valid, null, 7, 'fire-cadet'])), [valid]);
  // numbers that are not numbers: the line is dropped
  for (const line of [
    { product: 'fire-cadet', maps: '3', frames: 0 },
    { product: 'fire-cadet', maps: null, frames: 0 },
    { product: 'fire-cadet', frames: 0 },
    { product: 'fire-cadet', maps: 3, frames: '1' },
    { product: 'fire-cadet', maps: 3 },
  ]) {
    assert.deepEqual(parseCart(stored([line, valid])), [valid], JSON.stringify(line));
  }
  assert.deepEqual(normalizeCart({ season: 2027, lines: [{ product: 'fire-cadet', maps: Number.NaN, frames: 0 }, valid] }), [valid]);
  assert.deepEqual(normalizeCart({ season: 2027, lines: [{ product: 'fire-cadet', maps: 2, frames: Number.POSITIVE_INFINITY }, valid] }), [valid]);
  // maps: made whole; below 1 the line is dropped; above 99 it is 99
  assert.deepEqual(parseCart(stored([{ product: 'fire-cadet', maps: 2.7, frames: 0 }])), [{ product: 'fire-cadet', maps: 2, frames: 0 }]);
  for (const maps of [0, 0.5, -3]) assert.deepEqual(parseCart(stored([{ product: 'fire-cadet', maps, frames: 0 }])), [], String(maps));
  assert.deepEqual(parseCart(stored([{ product: 'fire-cadet', maps: 150, frames: 0 }])), [{ product: 'fire-cadet', maps: 99, frames: 0 }]);
  // frames: made whole, 0 to the maps
  assert.deepEqual(parseCart(stored([{ product: 'fire-cadet', maps: 3, frames: 5 }])), [{ product: 'fire-cadet', maps: 3, frames: 3 }]);
  assert.deepEqual(parseCart(stored([{ product: 'fire-cadet', maps: 3, frames: -1 }])), [{ product: 'fire-cadet', maps: 3, frames: 0 }]);
  assert.deepEqual(parseCart(stored([{ product: 'fire-cadet', maps: 3, frames: 1.9 }])), [{ product: 'fire-cadet', maps: 3, frames: 1 }]);
  // the same map twice: one line (maps added and kept to 99, frames added and kept to the maps), in the shop order
  assert.deepEqual(
    parseCart(stored([valid, { product: 'fire-cadet', maps: 60, frames: 10 }, { product: 'fire-cadet', maps: 60, frames: 55 }])),
    [
      { product: 'fire-cadet', maps: 99, frames: 65 },
      { product: 'fire-chief', maps: 2, frames: 1 },
    ],
  );
  assert.deepEqual(
    parseCart(stored([{ product: 'fire-cadet', maps: 50, frames: 50 }, { product: 'fire-cadet', maps: 60, frames: 95 }])),
    [{ product: 'fire-cadet', maps: 99, frames: 99 }],
    '(each line\'s frames are kept to its own maps first: 50 + 60, then to the 99 maps)',
  );
  assert.deepEqual(
    parseCart(stored([{ product: 'fire-cadet', maps: 2, frames: 1 }, { product: 'fire-cadet', maps: 1, frames: 0 }])),
    [{ product: 'fire-cadet', maps: 3, frames: 1 }],
  );
});

test('storage: reading and writing never throw; an empty order takes the key away; an unchanged one writes nothing', () => {
  // a storage whose getItem throws (blocked site data)
  const throwing = {
    getItem(): string | null {
      throw new Error('SecurityError');
    },
  };
  assert.deepEqual(readSavedCart(throwing), []);
  assert.deepEqual(readSavedCart(undefined), []);
  // a full storage
  const full = {
    getItem: (): string | null => null,
    setItem(): void {
      throw Object.assign(new Error('The quota has been exceeded.'), { name: 'QuotaExceededError' });
    },
    removeItem(): void {
      throw new Error('SecurityError');
    },
  };
  assert.doesNotThrow(() => writeSavedCart(EXAMPLE_CART, full));
  assert.doesNotThrow(() => writeSavedCart([], full));
  assert.doesNotThrow(() => writeSavedCart(EXAMPLE_CART, undefined));

  const storage = fakeStorage();
  writeSavedCart(EXAMPLE_CART, storage);
  assert.equal(storage.items.get(STORAGE_KEY), serializeCart(EXAMPLE_CART));
  assert.deepEqual(readSavedCart(storage), EXAMPLE_CART);
  assert.equal(storage.calls.setItem, 1);
  writeSavedCart([...EXAMPLE_CART], storage);
  assert.equal(storage.calls.setItem, 1, 'the same order is not written again');
  writeSavedCart([], storage);
  assert.equal(storage.calls.removeItem, 1);
  assert.equal(storage.items.has(STORAGE_KEY), false);
  writeSavedCart([], storage);
  assert.equal(storage.calls.removeItem, 1, 'no order, nothing to take away');
});

// ---- 7. and 8. the buyer's words

test('cleaning: line breaks, tabs and runs of spaces become one space; the end is trimmed', () => {
  assert.equal(cleanLine('  Karim \n\n Nassar\t', 60), 'Karim Nassar');
  assert.equal(cleanLine('Beirut\r\nAchrafieh', 40), 'Beirut Achrafieh');
  assert.equal(cleanLine(`a${chars(0x2028)}b${chars(0x2029)}c`, 60), 'a b c');
  // no-break and thin spaces are spaces too
  assert.equal(cleanLine(`Al${chars(0x00a0)}Amal${chars(0x2009, 0x2009)}School`, 80), 'Al Amal School');
  assert.equal(cleanLine('   ', 60), '');
});

test('cleaning: every invisible character of the design is taken out; joiners, Arabic and the direction marks stay', () => {
  const invisible = [
    ...Array.from({ length: 9 }, (_, i) => i), // U+0000-U+0008
    0x0b,
    0x0c,
    ...Array.from({ length: 0x1f - 0x0e + 1 }, (_, i) => 0x0e + i),
    ...Array.from({ length: 0x9f - 0x7f + 1 }, (_, i) => 0x7f + i),
    0xad,
    0x180e,
    0x200b,
    ...[0x202a, 0x202b, 0x202c, 0x202d, 0x202e],
    ...[0x2060, 0x2061, 0x2062, 0x2063, 0x2064],
    ...[0x2066, 0x2067, 0x2068, 0x2069],
    0xfeff,
  ];
  for (const codePoint of invisible) {
    const hex = `U+${codePoint.toString(16).toUpperCase().padStart(4, '0')}`;
    assert.equal(cleanLine(`a${chars(codePoint)}b`, 60), 'ab', `${hex} in a line`);
    assert.equal(cleanNote(`a${chars(codePoint)}b`, 160), 'ab', `${hex} in the note`);
  }
  // an emoji sequence held together by U+200D, the joiner U+200C, Arabic, and the marks U+200E, U+200F, U+061C
  const family = chars(0x1f468, 0x200d, 0x1f469, 0x200d, 0x1f467);
  const kept = [family, `a${chars(0x200c)}b`, 'رانيا حداد', `a${chars(0x200e)}b`, `a${chars(0x200f)}b`, `a${chars(0x061c)}b`];
  for (const text of kept) {
    assert.equal(cleanLine(text, 60), text);
    assert.equal(cleanNote(text, 160), text);
  }
  // NFC: "e" and a combining acute accent become one "é"
  assert.equal(cleanLine('Zéna', 60), 'Zéna');
  // the limit counts characters: a pair of surrogates is never split
  assert.equal(cleanLine(`ab${chars(0x1f642, 0x1f642)}`, 3), `ab${chars(0x1f642)}`);
  assert.equal(cleanLine('abc   def', 4), 'abc', 'cut, then trimmed again');
});

test('cleaning: the note keeps its lines, with at most one blank line', () => {
  assert.equal(cleanNote(CLEANING_BUYER.note, 160), 'Line one\n\nLine two with spaces\nLine three');
  assert.equal(cleanNote(`one\rtwo${chars(0x2028)}three${chars(0x2029)}four`, 160), 'one\ntwo\nthree\nfour');
  assert.equal(cleanNote('\n\n  first  \t line  \n\n\n\n\n second\n\n', 160), 'first line\n\nsecond');
  assert.equal(cleanNote('x'.repeat(200), 160), 'x'.repeat(160));
  assert.equal(cleanNote(`${'x'.repeat(158)}\n\nmore`, 160), 'x'.repeat(158), 'cut, then trimmed again');
  assert.deepEqual(cleanBuyer(CLEANING_BUYER), {
    name: 'Karim Nassar',
    school: 'Evil School',
    city: 'Beirut Achrafieh',
    note: 'Line one\n\nLine two with spaces\nLine three',
  });
  // the limits of the fields
  const long = cleanBuyer({ name: 'n'.repeat(99), school: 's'.repeat(99), city: 'c'.repeat(99), note: 'w'.repeat(999) });
  assert.deepEqual([long.name.length, long.school.length, long.city.length, long.note.length], [60, 80, 40, 160]);
});

test('validation: the cleaned name needs two characters; nothing else is ever an error', () => {
  for (const name of ['', 'A', '   ', ` A ${chars(0x200b)}`, chars(0x200b, 0x200b)]) {
    assert.deepEqual(buyerErrors({ ...NO_BUYER, name }), { name: 'Enter your name (at least 2 letters).' }, JSON.stringify(name));
  }
  assert.deepEqual(buyerErrors({ ...NO_BUYER, name: 'Al' }), {});
  assert.deepEqual(buyerErrors({ ...NO_BUYER, name: 'رن' }), {});
  assert.deepEqual(buyerErrors({ name: 'Karim', school: chars(0x202e), city: '\n', note: 'x'.repeat(999) }), {});
});

// ---- 9. to 12. the message and its link

test('message: the three golden messages, character for character, with the line that accepts the rights', () => {
  assert.equal(orderMessage(EXAMPLE_CART, EXAMPLE_BUYER), EXAMPLE_MESSAGE);
  assert.equal(orderMessage(SMALLEST_CART, { ...NO_BUYER, name: 'Karim' }), SMALLEST_MESSAGE);
  assert.equal(orderMessage(CLEANING_CART, CLEANING_BUYER), CLEANING_MESSAGE);
  assert.deepEqual([EXAMPLE_MESSAGE.length, SMALLEST_MESSAGE.length, CLEANING_MESSAGE.length], [494, 321, 456]);
  // the agreement line comes right before the closing sentence
  assert.ok(EXAMPLE_MESSAGE.endsWith(`\n\n${AGREE_AND_CLOSE.join('\n')}`));
  assert.deepEqual([shopText.message.agree, shopText.message.close], AGREE_AND_CLOSE);
  // no size and no game items in the message: only the maps, the frames and the amounts
  for (const message of [EXAMPLE_MESSAGE, SMALLEST_MESSAGE, CLEANING_MESSAGE]) assert.ok(!/ × |Includes|game items/.test(message));
});

test('rights: the notice, the line by Send and the line of the message say "copied or printed", in the organiser\'s terms', () => {
  assert.equal(shopText.rightsHeading, 'All rights reserved');
  assert.equal(
    shopText.rightsNotice(2026, 'MakeX Lebanon'),
    '© 2026 MakeX Lebanon. The field maps are protected by copyright. Copying, reproducing or printing a map, in whole or in part, is not allowed without written permission from MakeX Lebanon.',
  );
  assert.equal(shopText.send.accept, 'By sending your order, you accept that the maps must not be copied or printed.');
  assert.equal(shopText.message.agree, 'I accept that the maps must not be copied or printed (all rights reserved).');
  assert.equal(shopText.card.watermark('MakeX Lebanon'), '© MakeX Lebanon');
  for (const text of [shopText.rightsNotice(2026, 'MakeX Lebanon'), shopText.send.accept, shopText.message.agree]) assert.ok(!/reprint/i.test(text), text);
});

test('message: pure ASCII but for the buyer\'s own words', () => {
  const message = orderMessage(
    IDS.map((product) => ({ product, maps: 2, frames: 1 })),
    { ...NO_BUYER, name: 'Al' },
  );
  for (const character of message) assert.ok(character.codePointAt(0)! < 0x80, `U+${character.codePointAt(0)!.toString(16)} in the message`);
  assert.match(message, /\*Total: \$540\* \(8 maps, 4 frames\)/);
});

test('link: wa.me with the number of site.contact.phoneHref and the message encoded; never the short link', () => {
  assert.equal(PHONE, '+96178859898');
  for (const message of [EXAMPLE_MESSAGE, SMALLEST_MESSAGE, CLEANING_MESSAGE, orderMessage(EXAMPLE_CART, { ...EXAMPLE_BUYER, note: 'رانيا\n& + = ? # % 🙂' })]) {
    const href = whatsappUrl(PHONE, message);
    assert.ok(href.startsWith('https://wa.me/96178859898?text='), href.slice(0, 40));
    assert.ok(href.startsWith(`https://wa.me/${PHONE.replace(/\D/g, '')}?text=`));
    assert.equal(new URL(href).searchParams.get('text'), message);
    assert.ok(!href.includes('wa.me/message'));
    assert.ok(!href.includes(site.contact.whatsapp));
  }
  const href = whatsappUrl(PHONE, EXAMPLE_MESSAGE);
  assert.equal(href, EXAMPLE_LINK);
  assert.equal(href.length, 753);
  assert.ok(href.includes('?text=*Field%20map%20order'), 'the * of the bold is kept');
  assert.ok(href.includes('%0AHello'), 'a line feed is %0A');
  assert.ok(href.includes('%0A%0AI%20accept%20that%20the%20maps%20must%20not%20be%20copied%20or%20printed%20(all%20rights%20reserved).%0APlease'));
  assert.equal(whatsappUrl(PHONE, SMALLEST_MESSAGE).length, 502);
  assert.equal(whatsappUrl(PHONE, CLEANING_MESSAGE).length, 693);
});

test('bounds: the largest orders stay within 950 characters and 5,500 link characters; long links are told apart', () => {
  const fill = (character: string, count: number): string => character.repeat(count);
  const full = (character: string): Buyer => ({
    name: fill(character, shop.limits.name),
    school: fill(character, shop.limits.school),
    city: fill(character, shop.limits.city),
    note: fill(character, shop.limits.note),
  });
  const cases: Array<[string, Buyer]> = [
    ['ASCII', full('W')],
    ['Arabic', full('ب')],
    ['emoji', full(chars(0x1f642))],
    ['a note of short lines', { name: fill('W', 60), school: fill('W', 80), city: fill('W', 40), note: 'ab\n'.repeat(80) }],
  ];
  for (const [label, buyer] of cases) {
    const message = orderMessage(WORST_CART, buyer);
    const href = whatsappUrl(PHONE, message);
    assert.ok(Array.from(message).length <= 950, `${label}: ${Array.from(message).length} characters`);
    assert.ok(href.length <= 5_500, `${label}: a link of ${href.length}`);
    assert.match(message, /\*Total: \$29,700\* \(396 maps, 396 frames\)/);
  }
  assert.equal(Array.from(orderMessage(WORST_CART, full('W'))).length, 905);
  // against LONG_LINK (Arabic with a space every sixth letter, as in the design)
  assert.equal(LONG_LINK, 1_900);
  const arabic = (count: number): string => Array.from({ length: count }, (_, i) => (i % 6 === 5 ? ' ' : 'ب')).join('');
  const fourLines: Cart = IDS.map((product) => ({ product, maps: 3, frames: 2 }));
  const link = (cart: Cart, buyer: Buyer): string => whatsappUrl(PHONE, orderMessage(cart, buyer));
  assert.equal(isLongLink(EXAMPLE_LINK), false);
  assert.equal(isLongLink(link(EXAMPLE_CART, { name: arabic(10), school: arabic(15), city: arabic(5), note: arabic(100) })), false);
  assert.equal(isLongLink(link(EXAMPLE_CART, { name: arabic(10), school: arabic(15), city: arabic(5), note: arabic(160) })), false);
  assert.equal(isLongLink(link(fourLines, { name: arabic(10), school: arabic(15), city: arabic(5), note: arabic(100) })), false);
  const long = link(fourLines, { name: arabic(20), school: arabic(30), city: arabic(10), note: arabic(160) });
  assert.equal(long.length, 2_060);
  assert.equal(isLongLink(long), true);
  assert.equal(isLongLink('x'.repeat(1_900)), false);
  assert.equal(isLongLink('x'.repeat(1_901)), true);
});

// ---- 13. the sources

test('sources: content/shop.ts and src/shop hold none of the invisible characters, nor U+2028 or U+2029', () => {
  const forbidden = new RegExp(
    `[${[
      [0x0000, 0x0008],
      [0x000b, 0x000c],
      [0x000e, 0x001f],
      [0x007f, 0x009f],
      [0x00ad, 0x00ad],
      [0x180e, 0x180e],
      [0x200b, 0x200b],
      [0x2028, 0x2029],
      [0x202a, 0x202e],
      [0x2060, 0x2064],
      [0x2066, 0x2069],
      [0xfeff, 0xfeff],
    ]
      .map(([from, to]) => `\\u${from.toString(16).padStart(4, '0')}-\\u${to.toString(16).padStart(4, '0')}`)
      .join('')}]`,
    'u',
  );
  const files = ['content/shop.ts', ...readdirSync(fromRoot('src/shop')).map((name) => `src/shop/${name}`)];
  for (const file of ['src/shop/cart.ts', 'src/shop/cart.test.ts', 'src/shop/OrderDetails.tsx']) assert.ok(files.includes(file), file);
  for (const file of files) {
    const text = readFileSync(fromRoot(file), 'utf8');
    const found = forbidden.exec(text);
    assert.equal(found, null, `${file}: U+${found?.[0].codePointAt(0)?.toString(16)} at ${found?.index}`);
  }
});
