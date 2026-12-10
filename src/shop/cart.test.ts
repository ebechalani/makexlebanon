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
import { getCategory, getSeason } from '../../content/seasons';
import {
  cardLines,
  checkShopData,
  dollars,
  mapName,
  mapTitle,
  olderSeasons,
  shop,
  shopMap,
  shopMaps,
  shopProducts,
  shopText,
  toShopMap,
  type ShopProductId,
  type ShopSeasonYear,
} from '../../content/shop';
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
  isLongLink,
  isShopProductId,
  lineAmount,
  lineTotal,
  normalizeCart,
  orderAmount,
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

/** The four maps of Season 2027, in the shop order. */
const IDS_2027: ShopProductId[] = ['fire-cadet', 'fire-fighter', 'fire-rescue', 'fire-chief'];
/** The six maps of Season 2026, in the shop order (after the 2027 maps). */
const IDS_2026: ShopProductId[] = ['2026-sportswonderland', '2026-smart-logistics', '2026-locker-room', '2026-football', '2026-code-courier', '2026-signal-rise'];
/** Every map of the shop, in its order: ten. */
const IDS: ShopProductId[] = shopProducts.map((product) => product.id);
const NO_BUYER: Buyer = { name: '', school: '', city: '', note: '' };
const PHONE = site.contact.phoneHref;
const chars = (...codePoints: number[]): string => String.fromCodePoint(...codePoints);

// The cases of the design: the example, the smallest message, cleaning at work (Season 2027 maps only), an order of
// Season 2026 maps only, and an order of both seasons with frames and a note of two lines; then the cases of the
// prices of 2026-12-09: Football alone at its own price, a map at the organiser's price among priced maps (the mixed
// order), and an order of nothing but maps at the organiser's price.
const EXAMPLE_CART: Cart = [
  { product: 'fire-cadet', maps: 2, frames: 0 },
  { product: 'fire-rescue', maps: 1, frames: 1 },
];
const EXAMPLE_BUYER: Buyer = { name: 'Rania Haddad', school: 'Al Amal School', city: 'Zahle', note: 'We need them before the regional training.' };
const SMALLEST_CART: Cart = [{ product: 'fire-chief', maps: 1, frames: 0 }];
const CLEANING_CART: Cart = [{ product: 'fire-fighter', maps: 3, frames: 3 }];
const SEASON_2026_CART: Cart = [
  { product: '2026-smart-logistics', maps: 2, frames: 0 },
  { product: '2026-locker-room', maps: 1, frames: 1 },
];
const SEASON_2026_BUYER: Buyer = { name: 'Nour Saad', school: 'Tripoli Robotics Club', city: 'Tripoli', note: '' };
// (a Season 2027 map, a Season 2026 map at the price of its season, Football with a frame, Code Courier with a frame)
const MIXED_CART: Cart = [
  { product: 'fire-fighter', maps: 1, frames: 1 },
  { product: '2026-sportswonderland', maps: 3, frames: 2 },
  { product: '2026-football', maps: 2, frames: 1 },
  { product: '2026-code-courier', maps: 2, frames: 1 },
];
const FOOTBALL_CART: Cart = [{ product: '2026-football', maps: 2, frames: 1 }];
const ORGANISER_CART: Cart = [
  { product: '2026-code-courier', maps: 1, frames: 1 },
  { product: '2026-signal-rise', maps: 1, frames: 0 },
];
const MIXED_BUYER: Buyer = { name: 'Rania Haddad', school: 'Al Amal School', city: 'Zahle', note: 'We need them by 15 January.\nWe can pick them up in Beirut.' };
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

// (one season: the season in the header, no heading over the lines)
const SEASON_2026_MESSAGE = [
  '*Field map order (Season 2026)*',
  'Hello MakeX Lebanon, I would like to order:',
  '',
  '1. Smart Logistics field map: 2 maps, no frame ($70)',
  '2. Locker Room field map: 1 map, 1 with a frame ($50)',
  '',
  '*Total: $120* (3 maps, 1 frame)',
  '',
  'Name: Nour Saad',
  'School, academy or club: Tripoli Robotics Club',
  'City or area: Tripoli',
  '',
  ...AGREE_AND_CLOSE,
].join('\n');

// (two seasons: both in the header, a heading over each season's lines, one numbering for the whole order; the line
// of Code Courier has no amount, and the total counts the three other lines and says how many maps it leaves out)
const MIXED_MESSAGE = [
  '*Field map order (Seasons 2027 and 2026)*',
  'Hello MakeX Lebanon, I would like to order:',
  '',
  'Season 2027:',
  '1. Fire Fighter field map: 1 map, 1 with a frame ($75)',
  '',
  'Season 2026:',
  '2. SportsWonderland field map: 3 maps, 2 with a frame ($135)',
  '3. Football field map: 2 maps, 1 with a frame ($115)',
  '4. Code Courier field map: 2 maps, 1 with a frame (price from the organiser)',
  '',
  '*Total: $325 + price from the organiser for 2 maps* (8 maps, 5 frames)',
  '',
  'Name: Rania Haddad',
  'School, academy or club: Al Amal School',
  'City or area: Zahle',
  'Note:',
  'We need them by 15 January.',
  'We can pick them up in Beirut.',
  '',
  ...AGREE_AND_CLOSE,
].join('\n');

// (Football alone: $50 per map, its own price, and $15 for its frame)
const FOOTBALL_MESSAGE = [
  '*Field map order (Season 2026)*',
  'Hello MakeX Lebanon, I would like to order:',
  '',
  '1. Football field map: 2 maps, 1 with a frame ($115)',
  '',
  '*Total: $115* (2 maps, 1 frame)',
  '',
  'Name: Nour Saad',
  'School, academy or club: Tripoli Robotics Club',
  'City or area: Tripoli',
  '',
  ...AGREE_AND_CLOSE,
].join('\n');

// (only maps at the organiser's price: no amount anywhere in the message)
const ORGANISER_MESSAGE = [
  '*Field map order (Season 2026)*',
  'Hello MakeX Lebanon, I would like to order:',
  '',
  '1. Code Courier field map: 1 map, 1 with a frame (price from the organiser)',
  '2. Signal Rise field map: 1 map, no frame (price from the organiser)',
  '',
  '*Total: price from the organiser* (2 maps, 1 frame)',
  '',
  'Name: Nour Saad',
  'School, academy or club: Tripoli Robotics Club',
  'City or area: Tripoli',
  '',
  ...AGREE_AND_CLOSE,
].join('\n');

/** The order kept in a tab by the shop as it was before the Season 2026 maps (this morning's live shop). */
const STORED_BEFORE = '{"season":2027,"lines":[{"product":"fire-cadet","maps":2,"frames":0},{"product":"fire-rescue","maps":1,"frames":1}]}';
/** The order of both seasons, as the tab keeps it: the newest season on sale, whatever the seasons of the lines. */
const STORED_MIXED =
  '{"season":2027,"lines":[{"product":"fire-fighter","maps":1,"frames":1},{"product":"2026-sportswonderland","maps":3,"frames":2},{"product":"2026-football","maps":2,"frames":1},{"product":"2026-code-courier","maps":2,"frames":1}]}';
/**
 * An order kept in a tab by the shop as it was before the prices of 2026-12-09 (every Season 2026 map at $35): the
 * stored text holds no price, so it is the text the shop writes today.
 */
const STORED_BEFORE_PRICES =
  '{"season":2027,"lines":[{"product":"2026-locker-room","maps":1,"frames":0},{"product":"2026-football","maps":1,"frames":1},{"product":"2026-code-courier","maps":2,"frames":1},{"product":"2026-signal-rise","maps":1,"frames":0}]}';

/** 10 lines of 99 maps, each with a frame: the largest order there can be. */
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

test('catalogue: ten maps in the shop order, their facts taken from the categories of their season, their prices (of their season, their own, or from the organiser), their pictures on disk', () => {
  const maps = shopMaps();
  assert.deepEqual(
    maps.map((map) => map.id),
    [...IDS_2027, ...IDS_2026],
  );
  assert.deepEqual(IDS, [...IDS_2027, ...IDS_2026]);
  assert.equal(new Set(shopProducts.map((product) => product.id)).size, shopProducts.length, 'ids are unique');
  assert.deepEqual(
    maps.map((map) => map.title),
    [
      'Fire Cadet field map',
      'Fire Fighter field map',
      'Fire Rescue field map',
      'Fire Chief field map',
      'SportsWonderland field map',
      'Smart Logistics field map',
      'Locker Room field map',
      'Football field map',
      'Code Courier field map',
      'Signal Rise field map',
    ],
  );
  for (const product of shopProducts) {
    const map = shopMap(product.id);
    const categories = product.categories.map((slug) => getCategory(String(product.season), slug));
    for (const category of categories) assert.ok(category, `${product.id}: its category is in content/seasons.ts`);
    const names = categories.map((category) => category?.name ?? '');
    // the name is the product's short name, else it is built from the categories' names; the title, the "for" line too
    const name = 'name' in product ? product.name : mapName(names);
    assert.equal(map.name, name);
    assert.equal(map.title, `${name} field map`);
    assert.equal(map.forLine, names.length === 1 ? `For the ${names[0]} category.` : `One field for ${names.join(' and ')}.`);
    assert.deepEqual(map.categories, categories.map((category) => ({ name: category?.name, ageRange: category?.ageRange })));
    assert.deepEqual(map.ages, [...new Set(categories.map((category) => category?.ageRange))]);
    // (a category with no platform gives none: Code Courier and Signal Rise)
    assert.deepEqual(map.platforms, [...new Set(categories.flatMap((category) => (category?.platform ? [category.platform] : [])))]);
    // the season and the price of the map: no price at all (null, never 0) when the organiser gives it, else its
    // own price, else its season's
    assert.equal(map.season, product.season);
    const seasonPrice = shop.seasons.find((season) => season.year === product.season)?.mapPrice;
    assert.equal(map.price, 'priceFromOrganiser' in product ? null : 'price' in product ? product.price : seasonPrice, `${product.id}: its price`);
    // the picture: the mat of its categories for 'mat', with its alt text; none for the 2026 maps (and so no watermark)
    if ('picture' in product && product.picture === 'mat') {
      assert.deepEqual(map.picture, { src: categories[0]?.simulator?.mat, alt: `The ${map.title}, seen from above` });
    } else {
      assert.equal(map.picture, undefined, `${product.id}: no picture`);
    }
    // every picture is a file under public/, whatever its kind
    if (map.picture) assert.ok(map.picture.src.startsWith('/') && existsSync(fromRoot(path.join('public', map.picture.src))), `${map.picture.src} exists under public/`);
    // No size, game items or frame until the organiser confirms them: a wrong one would be a false claim about what
    // is sold (README, "Details to add when the organiser confirms them"). Adding a confirmed one changes this pin.
    for (const detail of ['size', 'includes', 'frameText']) {
      assert.ok(!(detail in product) && !(detail in map), `${product.id}: no ${detail} yet`);
    }
  }
  assert.deepEqual(
    maps.filter((map) => map.picture).map((map) => map.id),
    IDS_2027,
    'the four 2027 maps have a picture; the six 2026 maps have none',
  );
  assert.ok(shopMap('fire-cadet').picture?.src.startsWith('/simulator/'));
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
  // the seasons on sale with their prices, the frame, the limit
  assert.deepEqual(shop.seasons, [
    { year: 2027, mapPrice: 60 },
    { year: 2026, mapPrice: 35 },
  ]);
  assert.deepEqual([shop.framePrice, shop.maxMaps], [15, 99]);
  // Football at $50 and the organiser's price for Code Courier and Signal Rise (the organiser, 2026-12-09): the only
  // map with a price of its own, and the only two with no price
  assert.deepEqual(
    maps.map((map) => map.price),
    [60, 60, 60, 60, 35, 35, 35, 50, null, null],
  );
  assert.deepEqual(
    shopProducts.flatMap((product) => ('price' in product ? [[product.id, product.price]] : [])),
    [['2026-football', 50]],
  );
  assert.deepEqual(
    shopProducts.flatMap((product) => ('priceFromOrganiser' in product ? [product.id] : [])),
    ['2026-code-courier', '2026-signal-rise'],
  );
  // a map without a price is one line of data: with a price in its place, or with neither, the map has a price again
  const codeCourier = { id: '2026-code-courier', season: 2026, categories: ['code-courier'], name: 'Code Courier' } as const;
  assert.equal(toShopMap({ ...codeCourier, priceFromOrganiser: true }).price, null);
  assert.equal(toShopMap({ ...codeCourier, price: 40 }).price, 40);
  assert.equal(toShopMap(codeCourier).price, 35, 'the price of its season');
  assert.equal(isShopProductId('fire-chief'), true);
  assert.equal(isShopProductId('2026-locker-room'), true);
  assert.equal(isShopProductId('locker-room'), false, 'a 2026 map is named by its season and its category');
  assert.equal(isShopProductId('fire-rescue-junior'), false);
  assert.equal(isShopProductId(undefined), false);
});

test('catalogue: the Season 2026 maps are the season categories with a map, in their order, each with a short plain ASCII name', () => {
  // the maps of every older season on sale are the categories that /kits and /season/<year> list (hasMap), in
  // their order, with the ids <year>-<category slug>
  assert.deepEqual(
    olderSeasons.map((season) => season.year),
    [2026],
  );
  for (const season of olderSeasons) {
    const withMap = (getSeason(String(season.year))?.categories ?? []).filter((category) => category.hasMap).map((category) => category.slug);
    assert.ok(withMap.length > 0, `Season ${season.year} has categories with a map`);
    const products = shopProducts.filter((product) => product.season === season.year);
    assert.deepEqual(
      products.map((product) => product.categories),
      withMap.map((slug) => [slug]),
      `Season ${season.year}: one map for each category with hasMap, in their order`,
    );
    assert.deepEqual(
      products.map((product) => product.id),
      withMap.map((slug) => `${season.year}-${slug}`),
    );
  }
  // the title, the line "For the ... category." (with the full name and its dash) and the badges of each map
  assert.deepEqual(
    IDS_2026.map((id) => {
      const map = shopMap(id);
      return [map.title, map.forLine, [...map.ages, ...map.platforms].join(', ')];
    }),
    [
      ['SportsWonderland field map', 'For the Capelli SportsWonderland category.', '4–7 years, mTiny'],
      ['Smart Logistics field map', 'For the Capelli Inspire — Smart Logistics category.', '8–12 years, mBot2'],
      ['Locker Room field map', 'For the Capelli Starter — Locker Room category.', '13–15 years, mBot2'],
      ['Football field map', 'For the Capelli Sport — Football category.', '8–12 years, mBot2'],
      ['Code Courier field map', 'For the MakeX Inspire — Code Courier category.', '8–12 years'],
      ['Signal Rise field map', 'For the MakeX Starter — Signal Rise category.', '10–13 years'],
    ],
  );
  // (the dash of the category names: U+2014 with a space on each side)
  assert.ok(shopMap('2026-locker-room').forLine.includes(` ${String.fromCodePoint(0x2014)} `));
  for (const map of shopMaps()) assert.match(map.title, /^[ -~]+$/, `${map.id}: a plain ASCII title`);
  // no map is marked apart: MakeX Lebanon made every map of the shop, Code Courier and Signal Rise included, and owns
  // them (the organiser, 2026-12-04), so one notice covers them all (the test "rights" below)
  for (const product of shopProducts) assert.ok(!('worldSeason' in product), `${product.id}: no worldSeason`);
  for (const map of shopMaps()) assert.ok(!('worldSeason' in map), `${map.id}: no worldSeason`);
});

test('catalogue: the data checks refuse broken data, each case with the message of the rule it breaks, and pass the real data', () => {
  const seasons = [
    { year: 2027, mapPrice: 60 },
    { year: 2026, mapPrice: 35 },
  ];
  const products = [
    { id: 'a', season: 2027 },
    { id: 'b', season: 2026 },
  ];
  /** "Field map shop: <problem> (content/shop.ts).", with the problem of the rule that refuses the case */
  const refused = (problem: RegExp): RegExp => new RegExp(`^Field map shop: .*${problem.source}.* \\(content/shop\\.ts\\)\\.$`);
  assert.doesNotThrow(() => checkShopData(seasons, 15, products));
  assert.doesNotThrow(() => checkShopData(shop.seasons, shop.framePrice, shopProducts), 'the real data');
  // Each case breaks one rule, and must be refused with that rule's message: with the rule weakened or removed, the
  // case passes or another rule refuses it, and the test fails.
  const cases: Array<[string, () => void, RegExp]> = [
    ['no season', () => checkShopData([], 15, []), /no season is on sale/],
    ['a map price of 0', () => checkShopData([{ year: 2027, mapPrice: 0 }], 15, [products[0]]), /the map price 0 of Season 2027 is not a whole number of dollars above 0/],
    ['a map price of 35.5', () => checkShopData([seasons[0], { year: 2026, mapPrice: 35.5 }], 15, products), /the map price 35\.5 of Season 2026 is not a whole number of dollars above 0/],
    ['a frame price of 0', () => checkShopData(seasons, 0, products), /the frame price 0 is not a whole number of dollars above 0/],
    // (the maps in the order of these seasons: only the order of the seasons is wrong)
    ['the seasons oldest first', () => checkShopData([{ year: 2026, mapPrice: 60 }, { year: 2027, mapPrice: 35 }], 15, [products[1], products[0]]), /the seasons must be newest first, each once/],
    // (and every map of a season on sale)
    ['one season twice', () => checkShopData([seasons[0], { year: 2027, mapPrice: 35 }], 15, [products[0]]), /the seasons must be newest first, each once/],
    ['an older season at the price of the newest', () => checkShopData([seasons[0], { year: 2026, mapPrice: 60 }], 15, products), /Season 2026 is an older season: its map price must be below the map price of Season 2027/],
    ['an older season above the price of the newest', () => checkShopData([seasons[0], { year: 2026, mapPrice: 70 }], 15, products), /Season 2026 is an older season: its map price must be below the map price of Season 2027/],
    ['a season with no map', () => checkShopData(seasons, 15, [products[0]]), /Season 2026 has no map/],
    ['an id used twice', () => checkShopData(seasons, 15, [...products, { id: 'a', season: 2026 }]), /the id "a" is used twice/],
    ['a map of a season not on sale', () => checkShopData(seasons, 15, [...products, { id: 'c', season: 2025 }]), /the map "c" is of Season 2025, which is not in shop\.seasons/],
    // (the cart, the order panel and the message keep the order of the maps: the newest season first, as the page)
    ['the maps of an older season first', () => checkShopData(seasons, 15, [products[1], products[0]]), /the map "a" comes after maps of an older season: list the maps of each season together, the newest season first/],
    // a map has a price of its own or the organiser gives its price, never both; its own price is whole dollars above 0
    ['a price and the organiser\'s price on one map', () => checkShopData(seasons, 15, [products[0], { ...products[1], price: 50, priceFromOrganiser: true }]), /the map "b" has a price and priceFromOrganiser: it can have only one of the two/],
    ['a price of 0 on a map', () => checkShopData(seasons, 15, [products[0], { ...products[1], price: 0 }]), /the price 0 of the map "b" is not a whole number of dollars above 0/],
    ['a price of 49.5 on a map', () => checkShopData(seasons, 15, [products[0], { ...products[1], price: 49.5 }]), /the price 49\.5 of the map "b" is not a whole number of dollars above 0/],
    ['a price below 0 on a map', () => checkShopData(seasons, 15, [{ ...products[0], price: -5 }, products[1]]), /the price -5 of the map "a" is not a whole number of dollars above 0/],
  ];
  // (and what they let through: a price of its own, the organiser's price, each on one map)
  assert.doesNotThrow(() => checkShopData(seasons, 15, [products[0], { ...products[1], price: 50 }, { id: 'c', season: 2026, priceFromOrganiser: true }]));
  for (const [label, check, problem] of cases) assert.throws(check, { message: refused(problem) }, label);

  // a map: its category, its season, its short name, its title and its picture
  const lockerRoom = { id: '2026-locker-room', season: 2026, categories: ['locker-room'], name: 'Locker Room' } as const;
  assert.equal(toShopMap(lockerRoom).title, 'Locker Room field map');
  const notTheEnd = (name: string, id: string): RegExp => new RegExp(`the name "${name}" of the map "${id}" must be the end of its category name`);
  const maps: Array<[string, () => unknown, RegExp]> = [
    ['an unknown category', () => toShopMap({ ...lockerRoom, categories: ['locker-rooms'] }), /the map "2026-locker-room" names the category "locker-rooms", which Season 2026 does not have/],
    ['a season not on sale', () => toShopMap({ ...lockerRoom, season: 2025 as ShopSeasonYear }), /the map "2026-locker-room" is of Season 2025, which is not in shop\.seasons/],
    ['the name "Room"', () => toShopMap({ ...lockerRoom, name: 'Room' }), notTheEnd('Room', '2026-locker-room')],
    ['the name "ball"', () => toShopMap({ id: '2026-football', season: 2026, categories: ['football'], name: 'ball' }), notTheEnd('ball', '2026-football')],
    ['the name "Wonderland"', () => toShopMap({ id: '2026-sportswonderland', season: 2026, categories: ['sportswonderland'], name: 'Wonderland' }), notTheEnd('Wonderland', '2026-sportswonderland')],
    ['the name "Lockers"', () => toShopMap({ ...lockerRoom, name: 'Lockers' }), notTheEnd('Lockers', '2026-locker-room')],
    // (Junior is the end of the name Fire Rescue Junior: only the rule of one category refuses it)
    ['a name on a map of two categories', () => toShopMap({ id: 'fire-rescue', season: 2027, categories: ['fire-rescue-junior', 'fire-rescue-senior'], name: 'Junior' }), /the map "fire-rescue" has a name, so it must have exactly one category/],
    // (its title would be "Capelli Starter — Locker Room field map": not plain ASCII)
    ['a 2026 map with no name', () => toShopMap({ id: '2026-locker-room', season: 2026, categories: ['locker-room'] }), /the title "Capelli Starter — Locker Room field map" is not plain ASCII/],
    ['the picture of the mat, for a category with no mat', () => toShopMap({ id: '2026-football', season: 2026, categories: ['football'], name: 'Football', picture: 'mat' }), /the categories of the map "2026-football" must share one picture/],
  ];
  for (const [label, make, problem] of maps) assert.throws(make, { message: refused(problem) }, label);
  // a picture given as a path is used as it is; Locker Room has a mat on the site (README, "A picture for a Season 2026 map")
  assert.deepEqual(toShopMap({ ...lockerRoom, picture: 'mat' }).picture, { src: '/simulator/locker-room/mat.webp', alt: 'The Locker Room field map, seen from above' });
  assert.deepEqual(toShopMap({ ...lockerRoom, picture: '/shop/locker-room.webp' }).picture, { src: '/shop/locker-room.webp', alt: 'The Locker Room field map, seen from above' });
  // Code Courier and Signal Rise take a picture as every map does: they are MakeX Lebanon's maps too (the organiser, 2026-12-04)
  assert.deepEqual(
    toShopMap({ id: '2026-code-courier', season: 2026, categories: ['code-courier'], name: 'Code Courier', picture: '/shop/code-courier.webp' }).picture,
    { src: '/shop/code-courier.webp', alt: 'The Code Courier field map, seen from above' },
  );
  assert.deepEqual(
    toShopMap({ id: '2026-signal-rise', season: 2026, categories: ['signal-rise'], name: 'Signal Rise', picture: '/shop/signal-rise.webp' }).picture,
    { src: '/shop/signal-rise.webp', alt: 'The Signal Rise field map, seen from above' },
  );
  assert.doesNotThrow(() => shopMaps());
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

test('catalogue: while a map has no size, game items or frame, its card says only what the organiser said; no frame price on a map at the organiser\'s price', () => {
  const said = ['The printed map with its game items.', 'Frame (optional): $15 more per map.'];
  const saidOrganiser = ['The printed map with its game items.', 'Frame (optional): MakeX Lebanon (the organiser) gives you the price of the map and of its frame.'];
  for (const map of shopMaps()) assert.deepEqual(cardLines(map, site.name), [map.forLine, ...(map.price === null ? saidOrganiser : said)], map.id);
  assert.deepEqual(cardLines(shopMap('fire-rescue'), site.name), ['One field for Fire Rescue Junior and Fire Rescue Senior.', ...said]);
  assert.deepEqual(cardLines(shopMap('2026-football'), site.name), ['For the Capelli Sport — Football category.', ...said]);
  assert.deepEqual(cardLines(shopMap('2026-code-courier'), site.name), ['For the MakeX Inspire — Code Courier category.', ...saidOrganiser]);
  assert.deepEqual(cardLines(shopMap('2026-signal-rise'), site.name), ['For the MakeX Starter — Signal Rise category.', ...saidOrganiser]);
  // an empty text or list is no detail
  assert.deepEqual(cardLines({ forLine: 'For the Fire Cadet category.', price: 60, size: '', includes: [], frameText: '' }, site.name), ['For the Fire Cadet category.', ...said]);
  assert.deepEqual([shopText.card.withItems, shopText.card.frameOptional(60, site.name), shopText.card.frameOptional(50, site.name)], [said[0], said[1], said[1]]);
  assert.deepEqual([shopText.card.withItems, shopText.card.frameOptional(null, site.name)], saidOrganiser);
  // no card line of a map at the organiser's price holds an amount, with a confirmed frame text either
  for (const id of ['2026-code-courier', '2026-signal-rise'] as const) assert.ok(!cardLines(shopMap(id), site.name).join(' ').includes('$'), id);
  assert.deepEqual(cardLines({ forLine: 'For the MakeX Inspire — Code Courier category.', price: null, frameText: 'a wooden border.' }, site.name), [
    'For the MakeX Inspire — Code Courier category.',
    'The printed map with its game items.',
    'Frame (optional, price from the organiser): a wooden border.',
  ]);
});

test('catalogue: once the organiser confirms a size, the game items or the frame, the map carries it and its card says it', () => {
  // (the drafts kept in content/shop.ts, as an example: they are not confirmed)
  const confirmed = toShopMap({
    id: 'fire-cadet',
    season: 2027,
    categories: ['fire-cadet'],
    picture: 'mat',
    size: '1.25 × 1.25 m',
    includes: ['the fire', '4 rescue items (water, cat, person, equipment)', '3 obstacles (Road Closed, Fallen Tree, Broken Vehicle)'],
    frameText: 'the wooden border that goes around the map.',
  });
  assert.equal(confirmed.title, 'Fire Cadet field map', 'the rest comes from the category, as for every map');
  assert.deepEqual(cardLines(confirmed, site.name), [
    'For the Fire Cadet category.',
    'Printed map, 1.25 × 1.25 m',
    'Includes: the fire, 4 rescue items (water, cat, person, equipment) and 3 obstacles (Road Closed, Fallen Tree, Broken Vehicle).',
    'Frame (optional, $15 more per map): the wooden border that goes around the map.',
  ]);
  // one detail at a time: the others keep the organiser's words
  const forLine = 'For the Fire Chief category.';
  assert.deepEqual(cardLines({ forLine, price: 60, size: '1.5 × 1.5 m' }, site.name), [forLine, 'Printed map, 1.5 × 1.5 m', 'The printed map with its game items.', 'Frame (optional): $15 more per map.']);
  assert.deepEqual(cardLines({ forLine, price: 60, includes: ['4 buckets', '4 people'] }, site.name), [forLine, 'Includes: 4 buckets and 4 people.', 'Frame (optional): $15 more per map.']);
  assert.deepEqual(cardLines({ forLine, price: 60, frameText: 'a wooden border.' }, site.name), [forLine, 'The printed map with its game items.', 'Frame (optional, $15 more per map): a wooden border.']);
  // a detail that is not set is not on the map at all
  const sizeOnly = toShopMap({ id: 'fire-chief', season: 2027, categories: ['fire-chief'], picture: 'mat', size: '1.5 × 1.5 m' });
  assert.deepEqual([sizeOnly.size, 'includes' in sizeOnly, 'frameText' in sizeOnly], ['1.5 × 1.5 m', false, false]);
});

test('catalogue: the price line and the buttons, with the price of each map, and no amount for a map at the organiser\'s price', () => {
  // (the card keeps "$75 with a frame" on one line: ShopCard)
  assert.deepEqual([shopText.card.price(60), shopText.card.priceWithFrame(60)], ['$60 per map', '$75 with a frame']);
  assert.deepEqual([shopText.card.price(35), shopText.card.priceWithFrame(35)], ['$35 per map', '$50 with a frame']);
  assert.deepEqual([shopText.card.add(60), shopText.card.addWithFrame(60)], ['Add map $60', 'Add map with frame $75']);
  assert.deepEqual([shopText.card.add(35), shopText.card.addWithFrame(35)], ['Add map $35', 'Add map with frame $50']);
  assert.equal(shopText.card.addLabel(60, 'Fire Cadet field map'), 'Add map $60: Fire Cadet field map, no frame');
  assert.equal(shopText.card.addWithFrameLabel(60, 'Fire Cadet field map'), 'Add map with frame $75: Fire Cadet field map');
  assert.equal(shopText.card.addLabel(35, 'Locker Room field map'), 'Add map $35: Locker Room field map, no frame');
  assert.equal(shopText.card.addWithFrameLabel(35, 'Locker Room field map'), 'Add map with frame $50: Locker Room field map');
  // Football, at its own price
  assert.deepEqual([shopText.card.price(50), shopText.card.priceWithFrame(50)], ['$50 per map', '$65 with a frame']);
  assert.deepEqual([shopText.card.add(50), shopText.card.addWithFrame(50)], ['Add map $50', 'Add map with frame $65']);
  assert.equal(shopText.card.addLabel(50, 'Football field map'), 'Add map $50: Football field map, no frame');
  assert.equal(shopText.card.addWithFrameLabel(50, 'Football field map'), 'Add map with frame $65: Football field map');
  // a map at the organiser's price: the organiser's words where the price stands, buttons without an amount, and
  // labels that name the map and say whose price it is
  assert.equal(shopText.card.price(null), 'Price from the organiser');
  assert.deepEqual([shopText.card.add(null), shopText.card.addWithFrame(null)], ['Add map', 'Add map with frame']);
  assert.equal(shopText.card.addLabel(null, 'Code Courier field map'), 'Add map: Code Courier field map, no frame, price from the organiser');
  assert.equal(shopText.card.addWithFrameLabel(null, 'Signal Rise field map'), 'Add map with frame: Signal Rise field map, price from the organiser');
  // every map's buttons name its own price, and none when the organiser gives it
  assert.deepEqual(
    shopMaps().map((map) => [shopText.card.price(map.price), shopText.card.add(map.price), shopText.card.addWithFrame(map.price)].join(' | ')),
    [
      ...IDS_2027.map(() => '$60 per map | Add map $60 | Add map with frame $75'),
      ...['SportsWonderland', 'Smart Logistics', 'Locker Room'].map(() => '$35 per map | Add map $35 | Add map with frame $50'),
      '$50 per map | Add map $50 | Add map with frame $65',
      'Price from the organiser | Add map | Add map with frame',
      'Price from the organiser | Add map | Add map with frame',
    ],
  );
  for (const map of shopMaps().filter((candidate) => candidate.price === null)) {
    const texts = [shopText.card.price(map.price), shopText.card.add(map.price), shopText.card.addWithFrame(map.price), shopText.card.addLabel(map.price, map.title), shopText.card.addWithFrameLabel(map.price, map.title)];
    assert.ok(!/[$\d]/.test(texts.join(' ')), `${map.id}: ${texts.join(' | ')}`);
  }
  assert.equal(shopText.prices(35), '$35 per map with the game items, $15 more per map with a frame');
});

test('catalogue: the sentences about the prices of a season are built from its maps: one price, several prices, and the maps at the organiser\'s price', () => {
  const [season2027, season2026] = shop.seasons;
  // Season 2027, one price: its sentences are as they were
  assert.equal(shopText.older.lead(season2027), 'The printed field maps of four Season 2027 missions: $60 per map with the game items, $15 more per map with a frame.');
  assert.equal(
    shopText.teaser.lead,
    'The printed field maps of four Season 2027 missions: $60 per map with the game items, $15 more per map with a frame. Order them in our field map shop and send your order on WhatsApp.',
  );
  assert.equal(shopText.teaser.title, 'Season 2027 field maps');
  assert.equal(shopText.page.mapsHeading, 'Season 2027 maps');
  // Season 2026, two prices and two maps at the organiser's price: no "reduced price", no one price for its six maps
  assert.equal(shopText.older.heading(season2026), 'Season 2026 maps');
  assert.equal(
    shopText.older.lead(season2026),
    'The printed field maps of six Season 2026 missions, each with its game items. SportsWonderland, Smart Logistics and Locker Room: $35 per map. Football: $50 per map. For these four maps, a frame is $15 more per map. Code Courier and Signal Rise: price from the organiser, with or without a frame.',
  );
  assert.equal(
    shopText.older.pages(season2026),
    'The six Season 2026 field maps are in our field map shop. The organiser gives the price of the Code Courier and Signal Rise maps, with or without a frame. The other four cost $35 or $50 per map with the game items, and $15 more per map with a frame.',
  );
  assert.equal(
    shopText.contact,
    'Our field map shop sells the Season 2027 field maps at $60 per map and the six Season 2026 field maps. Four of the Season 2026 maps cost $35 or $50 per map. For the Season 2027 maps and these four Season 2026 maps, a frame is $15 more per map. The organiser gives the price of the Code Courier and Signal Rise maps, with or without a frame. Each map comes with its game items. For an older map, email or call us.',
  );
  // the metadata description: each season with its number of maps (ten names would be far too long), and its price
  // only when it has one price; no frame price, since the organiser gives the price of a frame on two maps
  assert.equal(
    shopText.page.description,
    'Order the printed field maps of four Season 2027 missions at $60 per map and six Season 2026 missions, each with its game items, with or without a frame. Send your order on WhatsApp.',
  );
  // the first step of the page, for the same reason
  assert.deepEqual(shopText.page.steps, [
    'Add the maps you need, each with its game items, with or without a frame.',
    'Send your order on WhatsApp.',
    'We confirm it, tell you how to pay and agree delivery or pick-up. You do not pay on this website.',
  ]);
  // no sentence about the six Season 2026 maps, or about all ten, says "reduced price" or gives one price for all six
  for (const text of [shopText.older.heading(season2026), shopText.older.lead(season2026), shopText.older.pages(season2026), shopText.contact, shopText.page.description, ...shopText.page.steps]) {
    assert.ok(!/reduced|from \$|the Season 2026 field maps at|six Season 2026 (?:field maps|missions) at/.test(text), text);
  }
  // no sentence gives a frame price that seems to cover the maps at the organiser's price: it names the maps it is for
  for (const text of [shopText.older.lead(season2026), shopText.older.pages(season2026), shopText.contact]) {
    assert.ok(!/(?:^|\. )A frame is \$15/.test(text), text);
    assert.ok(text.indexOf('$15') < 0 || text.indexOf('Code Courier') < 0 || /these (?:four|five) |The other four cost/.test(text), text);
  }
});

test('catalogue: the sentences follow the prices of the maps: one price again, a price for one of the two maps, a price for both', () => {
  const season2026 = shop.seasons[1];
  /** The sentences while the maps have these prices: the prices are set on the maps as the shop made them, and put back. */
  const withPrices = (prices: Partial<Record<ShopProductId, number | null>>, check: () => void): void => {
    const before = shopMaps().map((map) => map.price);
    try {
      for (const map of shopMaps()) if (map.id in prices) map.price = prices[map.id] ?? null;
      check();
    } finally {
      shopMaps().forEach((map, index) => (map.price = before[index]));
    }
  };
  // the six Season 2026 maps at the price of their season again: every sentence is the one of before 2026-12-09
  withPrices({ '2026-football': 35, '2026-code-courier': 35, '2026-signal-rise': 35 }, () => {
    assert.equal(shopText.older.heading(season2026), 'Season 2026 maps at a reduced price');
    assert.equal(shopText.older.lead(season2026), 'The printed field maps of six Season 2026 missions: $35 per map with the game items, $15 more per map with a frame.');
    assert.equal(shopText.older.pages(season2026), 'The six Season 2026 field maps are in our field map shop at a reduced price: $35 per map with the game items, $15 more per map with a frame.');
    assert.equal(
      shopText.contact,
      'Our field map shop sells the Season 2027 field maps at $60 per map and the Season 2026 field maps at a reduced price of $35 per map. Each map comes with its game items, and a frame is $15 more per map. For an older map, email or call us.',
    );
    assert.equal(
      shopText.page.description,
      'Order the printed field maps of four Season 2027 missions at $60 per map and six Season 2026 missions at $35 per map, each with its game items. A frame is $15 more per map. Send your order on WhatsApp.',
    );
    assert.equal(shopText.page.steps[0], 'Add the maps you need, each with its game items. A frame is $15 more per map.');
  });
  // a price for both maps, Football still at its own: two prices, and no word about the organiser; every map has a
  // frame price again, so the sentences about all the maps give it
  withPrices({ '2026-code-courier': 35, '2026-signal-rise': 35 }, () => {
    assert.equal(shopText.older.heading(season2026), 'Season 2026 maps');
    assert.equal(
      shopText.older.lead(season2026),
      'The printed field maps of six Season 2026 missions, each with its game items. SportsWonderland, Smart Logistics, Locker Room, Code Courier and Signal Rise: $35 per map. Football: $50 per map. A frame is $15 more per map.',
    );
    assert.equal(shopText.older.pages(season2026), 'The six Season 2026 field maps are in our field map shop: $35 or $50 per map with the game items, $15 more per map with a frame.');
    assert.equal(
      shopText.contact,
      'Our field map shop sells the Season 2027 field maps at $60 per map and the Season 2026 field maps at $35 or $50 per map. Each map comes with its game items, and a frame is $15 more per map. For an older map, email or call us.',
    );
    assert.equal(
      shopText.page.description,
      'Order the printed field maps of four Season 2027 missions at $60 per map and six Season 2026 missions, each with its game items. A frame is $15 more per map. Send your order on WhatsApp.',
    );
    assert.equal(shopText.page.steps[0], 'Add the maps you need, each with its game items. A frame is $15 more per map.');
  });
  // a price for Code Courier only: it joins the maps with a price, lowest price first, and Signal Rise stays alone at
  // the organiser's price
  withPrices({ '2026-code-courier': 40 }, () => {
    assert.equal(
      shopText.older.lead(season2026),
      'The printed field maps of six Season 2026 missions, each with its game items. SportsWonderland, Smart Logistics and Locker Room: $35 per map. Code Courier: $40 per map. Football: $50 per map. For these five maps, a frame is $15 more per map. Signal Rise: price from the organiser, with or without a frame.',
    );
    assert.equal(
      shopText.older.pages(season2026),
      'The six Season 2026 field maps are in our field map shop. The organiser gives the price of the Signal Rise map, with or without a frame. The other five cost $35, $40 or $50 per map with the game items, and $15 more per map with a frame.',
    );
    assert.equal(
      shopText.contact,
      'Our field map shop sells the Season 2027 field maps at $60 per map and the six Season 2026 field maps. Five of the Season 2026 maps cost $35, $40 or $50 per map. For the Season 2027 maps and these five Season 2026 maps, a frame is $15 more per map. The organiser gives the price of the Signal Rise map, with or without a frame. Each map comes with its game items. For an older map, email or call us.',
    );
    assert.equal(shopText.page.steps[0], 'Add the maps you need, each with its game items, with or without a frame.');
  });
  // (and the prices are back)
  assert.deepEqual(
    shopMaps().map((map) => map.price),
    [60, 60, 60, 60, 35, 35, 35, 50, null, null],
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

test('money: a line is maps × the price of its map plus frames × $15, and has no amount at the organiser\'s price; the total counts the priced lines; whole dollars with a thousands comma', () => {
  assert.equal(lineTotal({ product: 'fire-cadet', maps: 2, frames: 1 }), 135);
  assert.equal(lineTotal({ product: '2026-locker-room', maps: 2, frames: 1 }), 85);
  // Football: $50 per map, and $15 for its frame
  assert.equal(lineTotal({ product: '2026-football', maps: 1, frames: 0 }), 50);
  assert.equal(lineTotal({ product: '2026-football', maps: 2, frames: 1 }), 115);
  // Code Courier and Signal Rise: no amount (never 0), with or without a frame
  assert.equal(lineTotal({ product: '2026-code-courier', maps: 1, frames: 0 }), null);
  assert.equal(lineTotal({ product: '2026-signal-rise', maps: 3, frames: 3 }), null);
  assert.deepEqual(
    [{ product: '2026-football', maps: 2, frames: 1 } as const, { product: '2026-code-courier', maps: 2, frames: 1 } as const, { product: '2026-signal-rise', maps: 1, frames: 0 } as const].map(lineAmount),
    ['$115', 'price from the organiser', 'price from the organiser'],
  );
  const none = { organiserMaps: 0, organiser: [] };
  assert.deepEqual(totals(EXAMPLE_CART), { maps: 3, frames: 1, total: 195, ...none });
  assert.deepEqual(totals(SEASON_2026_CART), { maps: 3, frames: 1, total: 120, ...none });
  assert.deepEqual(totals(FOOTBALL_CART), { maps: 2, frames: 1, total: 115, ...none });
  assert.deepEqual(totals([]), { maps: 0, frames: 0, total: 0, ...none });
  // the three cases of a total. The counts count every line; the total counts the priced lines only (their maps and
  // their frames), and the maps at the organiser's price are counted and named apart
  assert.deepEqual(totals(MIXED_CART), { maps: 8, frames: 5, total: 325, organiserMaps: 2, organiser: ['Code Courier'] });
  assert.deepEqual(totals(ORGANISER_CART), { maps: 2, frames: 1, total: 0, organiserMaps: 2, organiser: ['Code Courier', 'Signal Rise'] });
  assert.deepEqual([FOOTBALL_CART, MIXED_CART, ORGANISER_CART].map(orderAmount), ['$115', '$325 + price from the organiser', 'price from the organiser']);
  assert.deepEqual([shopText.amount(195, false), shopText.amount(115, true), shopText.amount(0, true)], ['$195', '$115 + price from the organiser', 'price from the organiser']);
  // where an amount stands by itself, on a line of the order and in the total, it begins with a capital
  assert.deepEqual(['$115', '$325 + price from the organiser', 'price from the organiser'].map(shopText.order.amount), ['$115', '$325 + price from the organiser', 'Price from the organiser']);
  // the sentence under the total names the maps at the organiser's price, one or several
  assert.equal(shopText.order.fromOrganiser(totals(MIXED_CART).organiser, site.name), 'On WhatsApp, MakeX Lebanon (the organiser) gives you the price of the Code Courier map, with or without a frame. This price is not in the total.');
  assert.equal(
    shopText.order.fromOrganiser(totals(ORGANISER_CART).organiser, site.name),
    'On WhatsApp, MakeX Lebanon (the organiser) gives you the price of the Code Courier and Signal Rise maps, with or without a frame. These prices are not in the total.',
  );
  // ten lines of 99 maps, each with a frame: 4 × 99 × $75 + 3 × 99 × $50 + 99 × $65, and 2 × 99 maps at the organiser's price
  assert.deepEqual(totals(WORST_CART), { maps: 990, frames: 990, total: 50_985, organiserMaps: 198, organiser: ['Code Courier', 'Signal Rise'] });
  assert.equal(dollars(60), '$60');
  assert.equal(dollars(1500), '$1,500');
  assert.equal(dollars(50985), '$50,985');
  assert.equal(summary(SMALLEST_CART), '1 map · $60');
  assert.equal(summary([{ product: 'fire-cadet', maps: 3, frames: 0 }]), '3 maps · $180');
  assert.equal(summary(EXAMPLE_CART), '3 maps, 1 frame · $195');
  assert.equal(summary([{ product: 'fire-cadet', maps: 3, frames: 2 }]), '3 maps, 2 frames · $210');
  assert.equal(
    summary([
      { product: 'fire-cadet', maps: 2, frames: 0 },
      { product: '2026-locker-room', maps: 1, frames: 1 },
    ]),
    '3 maps, 1 frame · $170',
  );
  // the phone bar in the three cases
  assert.equal(summary(FOOTBALL_CART), '2 maps, 1 frame · $115');
  assert.equal(summary(MIXED_CART), '8 maps, 5 frames · $325 + price from the organiser');
  assert.equal(summary(ORGANISER_CART), '2 maps, 1 frame · price from the organiser');
  assert.equal(summary([{ product: '2026-signal-rise', maps: 1, frames: 0 }]), '1 map · price from the organiser');
});

// ---- 5. the helpers of the islands

test('helpers: the card line, the limit, the focus after Remove, the phone bar', () => {
  assert.equal(cardFeedback(EXAMPLE_CART, 'fire-chief'), '');
  assert.equal(cardFeedback(EXAMPLE_CART, 'fire-cadet'), 'In your order: 2 maps, no frame.');
  assert.equal(cardFeedback(EXAMPLE_CART, 'fire-rescue'), 'In your order: 1 map, 1 with a frame.');
  assert.equal(cardFeedback([{ product: 'fire-cadet', maps: 3, frames: 1 }], 'fire-cadet'), 'In your order: 3 maps, 1 with a frame.');
  assert.equal(cardFeedback([{ product: 'fire-cadet', maps: 1, frames: 0 }], 'fire-cadet'), 'In your order: 1 map, no frame.');
  assert.equal(cardFeedback(SEASON_2026_CART, '2026-smart-logistics'), 'In your order: 2 maps, no frame.');
  assert.equal(cardFeedback(SEASON_2026_CART, '2026-locker-room'), 'In your order: 1 map, 1 with a frame.');
  assert.equal(cardFeedback(SEASON_2026_CART, '2026-football'), '');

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
  // across the two seasons, as across any two lines
  const twoSeasons: Cart = [
    { product: 'fire-chief', maps: 1, frames: 0 },
    { product: '2026-locker-room', maps: 1, frames: 1 },
  ];
  assert.equal(focusAfterRemove(twoSeasons, 'fire-chief'), '2026-locker-room');
  assert.equal(focusAfterRemove(twoSeasons, '2026-locker-room'), 'fire-chief');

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
  // a map of Season 2026, alone and with a map of Season 2027: each line at the price of its season
  assert.equal(announce.added([{ product: '2026-locker-room', maps: 1, frames: 0 }], '2026-locker-room', false), 'Added: 1 Locker Room field map. Your order: 1 map, $35.');
  assert.equal(
    announce.added([{ product: 'fire-cadet', maps: 2, frames: 0 }, { product: '2026-locker-room', maps: 1, frames: 1 }], '2026-locker-room', true),
    'Added: 1 Locker Room field map with a frame. Your order: 3 maps, 1 frame, $170.',
  );
  assert.equal(
    announce.line([{ product: 'fire-cadet', maps: 2, frames: 0 }, { product: '2026-locker-room', maps: 2, frames: 1 }], '2026-locker-room'),
    'Locker Room field map: 2 maps, 1 with a frame. Your order: 4 maps, 1 frame, $205.',
  );
  assert.equal(announce.removed([{ product: '2026-locker-room', maps: 1, frames: 1 }], 'fire-cadet'), 'Removed: Fire Cadet field map. Your order: 1 map, 1 frame, $50.');
  // the three cases of the amount: priced maps only (Football at its own price), priced maps and maps at the
  // organiser's price, and maps at the organiser's price only
  assert.equal(announce.added([{ product: '2026-football', maps: 1, frames: 1 }], '2026-football', true), 'Added: 1 Football field map with a frame. Your order: 1 map, 1 frame, $65.');
  assert.equal(
    announce.added([{ product: '2026-football', maps: 1, frames: 1 }, { product: '2026-code-courier', maps: 1, frames: 0 }], '2026-code-courier', false),
    'Added: 1 Code Courier field map. Your order: 2 maps, 1 frame, $65 + price from the organiser.',
  );
  assert.equal(announce.added([{ product: '2026-code-courier', maps: 1, frames: 1 }], '2026-code-courier', true), 'Added: 1 Code Courier field map with a frame. Your order: 1 map, 1 frame, price from the organiser.');
  assert.equal(announce.line(MIXED_CART, '2026-code-courier'), 'Code Courier field map: 2 maps, 1 with a frame. Your order: 8 maps, 5 frames, $325 + price from the organiser.');
  assert.equal(announce.line(ORGANISER_CART, '2026-signal-rise'), 'Signal Rise field map: 1 map, no frame. Your order: 2 maps, 1 frame, price from the organiser.');
  assert.equal(announce.removed(ORGANISER_CART, '2026-football'), 'Removed: Football field map. Your order: 2 maps, 1 frame, price from the organiser.');
  assert.equal(announce.removed(FOOTBALL_CART, '2026-code-courier'), 'Removed: Code Courier field map. Your order: 2 maps, 1 frame, $115.');
  assert.equal(announce.limit(), 'You can add up to 99 of this map.');
  assert.equal(announce.emptied(), 'Your order is empty.');
  assert.equal(shopText.card.limit, 'You can add up to 99 of this map. Need more? Write how many in the note.');
});

// ---- 6. the order kept in the tab

test('storage: the stored text, and back', () => {
  const two: Cart = [{ product: 'fire-cadet', maps: 2, frames: 0 }];
  assert.equal(STORAGE_KEY, 'makexlebanon:shop-order:v1');
  assert.equal(serializeCart(two), '{"season":2027,"lines":[{"product":"fire-cadet","maps":2,"frames":0}]}');
  for (const cart of [two, EXAMPLE_CART, SEASON_2026_CART, MIXED_CART, FOOTBALL_CART, ORGANISER_CART, WORST_CART, [] as Cart]) assert.deepEqual(parseCart(serializeCart(cart)), cart);
  assert.deepEqual(parseCart(null), []);
  // an order kept in a tab by the shop of this morning (Season 2027 maps only) loads as it was, and is written back
  // byte for byte: the same maps at the same prices
  assert.deepEqual(parseCart(STORED_BEFORE), EXAMPLE_CART);
  assert.equal(serializeCart(parseCart(STORED_BEFORE)), STORED_BEFORE);
  // an order of both seasons is saved with the newest season on sale (its lines name their maps by id)
  assert.equal(serializeCart(MIXED_CART), STORED_MIXED);
  assert.deepEqual(parseCart(STORED_MIXED), MIXED_CART);
  // an order kept in a tab from before the prices of 2026-12-09 loads with every line, and is written back byte for
  // byte: no price was ever stored, and none is now (nor the organiser's words)
  const before = parseCart(STORED_BEFORE_PRICES);
  assert.deepEqual(before, [
    { product: '2026-locker-room', maps: 1, frames: 0 },
    { product: '2026-football', maps: 1, frames: 1 },
    { product: '2026-code-courier', maps: 2, frames: 1 },
    { product: '2026-signal-rise', maps: 1, frames: 0 },
  ]);
  assert.equal(serializeCart(before), STORED_BEFORE_PRICES);
  // it shows today's prices: Football at $50, and no amount for Code Courier and Signal Rise ($35 + $65, where the
  // shop of before showed $205: $35, $50, $70 + $15 and $35)
  assert.deepEqual(before.map(lineAmount), ['$35', '$65', 'price from the organiser', 'price from the organiser']);
  assert.equal(orderAmount(before), '$100 + price from the organiser');
  for (const cart of [MIXED_CART, ORGANISER_CART, WORST_CART]) assert.ok(!/price|organiser|\$/.test(serializeCart(cart)), serializeCart(cart));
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
  // lines of both seasons: in the shop order, the Season 2027 maps first
  assert.deepEqual(
    parseCart(stored([{ product: '2026-locker-room', maps: 1, frames: 1 }, { product: 'fire-cadet', maps: 2, frames: 0 }])),
    [
      { product: 'fire-cadet', maps: 2, frames: 0 },
      { product: '2026-locker-room', maps: 1, frames: 1 },
    ],
  );
  // a Season 2026 map is named by its season and its category: a bare category slug is an unknown map
  assert.deepEqual(parseCart(stored([{ product: 'locker-room', maps: 1, frames: 0 }, valid])), [valid]);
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

test('message: the seven golden messages, character for character, with the season of every map and the line that accepts the rights', () => {
  assert.equal(orderMessage(EXAMPLE_CART, EXAMPLE_BUYER), EXAMPLE_MESSAGE);
  assert.equal(orderMessage(SMALLEST_CART, { ...NO_BUYER, name: 'Karim' }), SMALLEST_MESSAGE);
  assert.equal(orderMessage(CLEANING_CART, CLEANING_BUYER), CLEANING_MESSAGE);
  assert.equal(orderMessage(SEASON_2026_CART, SEASON_2026_BUYER), SEASON_2026_MESSAGE);
  assert.equal(orderMessage(MIXED_CART, MIXED_BUYER), MIXED_MESSAGE);
  assert.equal(orderMessage(FOOTBALL_CART, SEASON_2026_BUYER), FOOTBALL_MESSAGE);
  assert.equal(orderMessage(ORGANISER_CART, SEASON_2026_BUYER), ORGANISER_MESSAGE);
  const golden = [EXAMPLE_MESSAGE, SMALLEST_MESSAGE, CLEANING_MESSAGE, SEASON_2026_MESSAGE, MIXED_MESSAGE, FOOTBALL_MESSAGE, ORGANISER_MESSAGE];
  assert.deepEqual(
    golden.map((message) => message.length),
    [494, 321, 456, 455, 729, 401, 513],
  );
  // the total line in its three cases: an amount; an amount and the number of maps it leaves out; the organiser's words alone
  assert.deepEqual(
    [FOOTBALL_MESSAGE, MIXED_MESSAGE, ORGANISER_MESSAGE].map((message) => message.split('\n').find((line) => line.startsWith('*Total'))),
    ['*Total: $115* (2 maps, 1 frame)', '*Total: $325 + price from the organiser for 2 maps* (8 maps, 5 frames)', '*Total: price from the organiser* (2 maps, 1 frame)'],
  );
  assert.equal(shopText.message.total(115, 1, 3, 1), '*Total: $115 + price from the organiser for 1 map* (3 maps, 1 frame)');
  // no line of Code Courier or Signal Rise holds an amount, and a message of these maps alone holds none at all
  for (const message of golden) for (const line of message.split('\n')) assert.ok(!/(?:Code Courier|Signal Rise).*\$/.test(line), line);
  assert.ok(!ORGANISER_MESSAGE.includes('$'), ORGANISER_MESSAGE);
  // the agreement line comes right before the closing sentence, at the end of every message
  for (const message of golden) assert.ok(message.endsWith(`\n\n${AGREE_AND_CLOSE.join('\n')}`));
  assert.deepEqual([shopText.message.agree, shopText.message.close], AGREE_AND_CLOSE);
  // no size and no game items in the message: only the maps, the frames and the amounts
  for (const message of golden) assert.ok(!/ × |Includes|game items/.test(message));
  // the header names the seasons of the order's maps, newest first; an order with no line (never sent) names none
  assert.equal(shopText.message.header([]), '*Field map order*');
  assert.equal(shopText.message.header([2026]), '*Field map order (Season 2026)*');
  assert.equal(shopText.message.header([2027, 2026]), '*Field map order (Seasons 2027 and 2026)*');
  assert.equal(orderMessage([], { ...NO_BUYER, name: 'Karim' }).split('\n')[0], '*Field map order*');
  // a heading over each season's lines only in an order of two seasons; one numbering for the whole order
  for (const message of [EXAMPLE_MESSAGE, SMALLEST_MESSAGE, CLEANING_MESSAGE, SEASON_2026_MESSAGE, FOOTBALL_MESSAGE, ORGANISER_MESSAGE]) assert.ok(!/^Season \d{4}:$/m.test(message));
  assert.deepEqual(MIXED_MESSAGE.match(/^Season \d{4}:$/gm), ['Season 2027:', 'Season 2026:']);
  assert.deepEqual(MIXED_MESSAGE.match(/^\d+\. /gm), ['1. ', '2. ', '3. ', '4. ']);
});

test('rights: one notice for all ten maps, MakeX Lebanon\'s; the notice, the line by Send and the line of the message say "copied or printed", in the organiser\'s terms', () => {
  assert.equal(shopText.rightsHeading, 'All rights reserved');
  // the notice as the page makes it (the year of the build and the site's name): MakeX Lebanon made every map of the
  // shop, Code Courier and Signal Rise included, and owns them (the organiser, 2026-12-04)
  assert.ok(readFileSync(fromRoot('src/app/shop/page.tsx'), 'utf8').includes('{shopText.rightsNotice(year, site.name)}'), 'the call of the page');
  assert.equal(site.name, 'MakeX Lebanon');
  const notice = shopText.rightsNotice(2026, site.name);
  assert.equal(
    notice,
    '© 2026 MakeX Lebanon. The field maps are protected by copyright. Copying, reproducing or printing a map, in whole or in part, is not allowed without written permission from MakeX Lebanon.',
  );
  // one owner for every map: the notice takes the year and the owner only, its © and its permission name MakeX Lebanon
  // alone, and it names no map, no other owner and no world season
  assert.equal(shopText.rightsNotice.length, 2, 'the year and the owner only');
  assert.deepEqual(notice.match(/©[^.]*\.|permission from[^.]*\./g), ['© 2026 MakeX Lebanon.', 'permission from MakeX Lebanon.']);
  for (const word of ['world season', 'world-season', 'owner', 'Makeblock', 'official', 'MakeX Inspire', 'MakeX Starter']) {
    assert.ok(!notice.toLowerCase().includes(word.toLowerCase()), `the notice says "${word}"`);
  }
  for (const map of shopMaps()) assert.ok(!notice.includes(map.name), `the notice names ${map.name}`);
  assert.equal(shopText.send.accept, 'By sending your order, you accept that the maps must not be copied or printed.');
  assert.equal(shopText.message.agree, 'I accept that the maps must not be copied or printed (all rights reserved).');
  assert.equal(shopText.card.watermark('MakeX Lebanon'), '© MakeX Lebanon');
  for (const text of [notice, shopText.send.accept, shopText.message.agree]) assert.ok(!/reprint/i.test(text), text);
});

test('message: pure ASCII but for the buyer\'s own words', () => {
  const message = orderMessage(
    IDS.map((product) => ({ product, maps: 2, frames: 1 })),
    { ...NO_BUYER, name: 'Al' },
  );
  for (const character of message) assert.ok(character.codePointAt(0)! < 0x80, `U+${character.codePointAt(0)!.toString(16)} in the message`);
  // 4 × (2 × $60 + $15) + 3 × (2 × $35 + $15) + (2 × $50 + $15), and 2 × 2 maps at the organiser's price
  assert.ok(message.includes('\n*Total: $910 + price from the organiser for 4 maps* (20 maps, 10 frames)\n'), message);
});

test('link: wa.me with the number of site.contact.phoneHref and the message encoded; never the short link', () => {
  assert.equal(PHONE, '+96178859898');
  for (const message of [
    EXAMPLE_MESSAGE,
    SMALLEST_MESSAGE,
    CLEANING_MESSAGE,
    SEASON_2026_MESSAGE,
    MIXED_MESSAGE,
    orderMessage(FOOTBALL_CART, SEASON_2026_BUYER),
    orderMessage(ORGANISER_CART, SEASON_2026_BUYER),
    orderMessage(EXAMPLE_CART, { ...EXAMPLE_BUYER, note: 'رانيا\n& + = ? # % 🙂' }),
  ]) {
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
  // the orders of Season 2026 maps, and of both seasons
  const season2026 = whatsappUrl(PHONE, SEASON_2026_MESSAGE);
  const mixed = whatsappUrl(PHONE, orderMessage(MIXED_CART, MIXED_BUYER));
  assert.deepEqual([season2026.length, mixed.length], [696, 1_100]);
  // (the + of a total with a map at the organiser's price is %2B in the link, or WhatsApp would read a space)
  assert.ok(mixed.includes('*Total%3A%20%24325%20%2B%20price%20from%20the%20organiser%20for%202%20maps*'), mixed);
  assert.deepEqual([FOOTBALL_CART, ORGANISER_CART].map((cart) => whatsappUrl(PHONE, orderMessage(cart, SEASON_2026_BUYER)).length), [614, 766]);
  assert.ok(
    mixed.startsWith(
      'https://wa.me/96178859898?text=*Field%20map%20order%20(Seasons%202027%20and%202026)*%0AHello%20MakeX%20Lebanon%2C%20I%20would%20like%20to%20order%3A%0A%0ASeason%202027%3A%0A1.%20Fire%20Fighter%20field',
    ),
    mixed.slice(0, 220),
  );
});

test('bounds: the largest orders stay within 1,400 characters and 5,700 link characters; long links are told apart', () => {
  const fill = (character: string, count: number): string => character.repeat(count);
  const fullOf = (make: (count: number) => string): Buyer => ({
    name: make(shop.limits.name),
    school: make(shop.limits.school),
    city: make(shop.limits.city),
    note: make(shop.limits.note),
  });
  const full = (character: string): Buyer => fullOf((count) => fill(character, count));
  // ('word ' repeated and cut to the limit; Arabic with a space every sixth letter, as in the design)
  const words = (count: number): string => Array.from({ length: count }, (_, i) => 'word '[i % 5]).join('');
  const arabic = (count: number): string => Array.from({ length: count }, (_, i) => (i % 6 === 5 ? ' ' : 'ب')).join('');
  const link = (cart: Cart, buyer: Buyer): string => whatsappUrl(PHONE, orderMessage(cart, buyer));
  const cases: Array<[string, Buyer]> = [
    ['a name only', { ...NO_BUYER, name: 'Al' }],
    ['ASCII', full('W')],
    ['words', fullOf(words)],
    ['commas', full(',')],
    ['Arabic with spaces', fullOf(arabic)],
    ['Arabic', full('ب')],
    ['emoji', full(chars(0x1f642))],
    ['a note of short lines', { name: fill('W', 60), school: fill('W', 80), city: fill('W', 40), note: 'ab\n'.repeat(80) }],
  ];
  // ten lines of 99 maps, each with a frame: the largest order there can be
  const links = new Map<string, number>();
  for (const [label, buyer] of cases) {
    const message = orderMessage(WORST_CART, buyer);
    const href = whatsappUrl(PHONE, message);
    assert.ok(Array.from(message).length <= 1_400, `${label}: ${Array.from(message).length} characters`);
    assert.ok(href.length <= 5_700, `${label}: a link of ${href.length}`);
    assert.ok(message.includes('\n*Total: $50,985 + price from the organiser for 198 maps* (990 maps, 990 frames)\n'), label);
    links.set(label, href.length);
  }
  // (the words of the two lines at the organiser's price and of the total make this order's message 78 characters
  // longer, and its link 98, than when every map had a price)
  assert.equal(links.get('a name only'), 1_513);
  assert.equal(isLongLink(link(WORST_CART, { ...NO_BUYER, name: 'Al' })), false);
  // every field full of W: the longest message, and with this order its link is just long
  assert.equal(Array.from(orderMessage(WORST_CART, full('W'))).length, 1_386);
  assert.equal(links.get('ASCII'), 1_929);
  assert.equal(isLongLink(link(WORST_CART, full('W'))), true);
  // with ten lines, plain ASCII details make a link long: words, or punctuation (a comma is %2C)
  assert.equal(links.get('words'), 2_053);
  assert.equal(isLongLink(link(WORST_CART, fullOf(words))), true);
  assert.equal(links.get('commas'), 2_609);
  assert.equal(isLongLink(link(WORST_CART, full(','))), true);
  assert.equal(links.get('a note of short lines'), 2_035);
  // emoji give the largest link
  assert.equal(links.get('emoji'), 5_669);
  assert.equal(Math.max(...links.values()), 5_669);
  // ten lines of 1 map each
  const tenLines: Cart = IDS.map((product) => ({ product, maps: 1, frames: 0 }));
  assert.equal(link(tenLines, full('W')).length, 1_749);
  assert.equal(isLongLink(link(tenLines, full('W'))), false);
  assert.equal(link(tenLines, fullOf(words)).length, 1_873);
  assert.equal(isLongLink(link(tenLines, fullOf(words))), false);
  assert.equal(isLongLink(link(tenLines, full(','))), true);
  // against LONG_LINK, with the four Season 2027 maps as before
  assert.equal(LONG_LINK, 1_900);
  const fourLines: Cart = IDS_2027.map((product) => ({ product, maps: 3, frames: 2 }));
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
