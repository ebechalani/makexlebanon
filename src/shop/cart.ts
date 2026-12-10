/**
 * The order of the field map shop, as pure functions: its lines and totals (a map at the organiser's
 * price has no amount, and no total counts it), the words that describe them, the order kept in the
 * browser tab (read with care: anything can be stored there), the buyer's details cleaned, and the
 * WhatsApp message with its link. Nothing here reads `window`: the store (order-store.ts) and the
 * islands hand in what they have. See "The field map shop (/shop)" in the README.
 */
import { shop, shopMap, shopProducts, shopText, type ShopProductId } from '@content/shop';

/** One line per map: so many maps, and so many of them with a frame (0 to maps). */
export type CartLine = { product: ShopProductId; maps: number; frames: number };
/** In the order of the shop, one line per map: at most as many lines as there are maps. */
export type Cart = readonly CartLine[];
export type Buyer = { name: string; school: string; city: string; note: string };

/** Where the tab keeps the order (sessionStorage). A new format takes a new key (…:v2); the old one is then ignored. */
export const STORAGE_KEY = 'makexlebanon:shop-order:v1';

/**
 * Above this many characters, a line under the Send link says what to do if the WhatsApp app does
 * not open on a computer: Chromium on Windows has long dropped links to an app (whatsapp://) over
 * 2,048 characters without a word, and WhatsApp's page hands on a link a few dozen characters longer.
 */
export const LONG_LINK = 1_900;

const ORDER: readonly string[] = shopProducts.map((product) => product.id);

/**
 * The season an order is saved with: the newest season on sale (2027), whatever the seasons of its
 * maps, which their ids tell apart. An order saved with another season is dropped when it is read:
 * once a new season is put first in shop.seasons, the orders saved before are dropped.
 */
const SAVED_SEASON = shop.seasons[0].year;

/** True when the value is the id of a map of the shop. */
export function isShopProductId(value: unknown): value is ShopProductId {
  return typeof value === 'string' && ORDER.includes(value);
}

const inShopOrder = (lines: CartLine[]): CartLine[] => lines.sort((a, b) => ORDER.indexOf(a.product) - ORDER.indexOf(b.product));
const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));

// Every function that changes nothing returns the very cart it was given, so that the store can skip
// the write and the re-render.

/** One map more (and one frame with it). At the limit nothing is added: `added` is false and the cart the same. */
export function add(cart: Cart, product: ShopProductId, frame: boolean): { cart: Cart; added: boolean } {
  if (!isShopProductId(product)) return { cart, added: false };
  const line = cart.find((candidate) => candidate.product === product);
  if (line && line.maps >= shop.maxMaps) return { cart, added: false };
  const next = line
    ? cart.map((candidate) => (candidate === line ? { ...line, maps: line.maps + 1, frames: line.frames + (frame ? 1 : 0) } : candidate))
    : inShopOrder([...cart, { product, maps: 1, frames: frame ? 1 : 0 }]);
  return { cart: next, added: true };
}

/** The number of maps of a line: whole, 1 to the limit; fewer maps than frames lowers the frames too. NaN changes nothing. */
export function setMaps(cart: Cart, product: ShopProductId, maps: number): Cart {
  const line = cart.find((candidate) => candidate.product === product);
  if (!line || !Number.isFinite(maps)) return cart;
  const next = clamp(Math.trunc(maps), 1, shop.maxMaps);
  const frames = Math.min(line.frames, next);
  if (next === line.maps && frames === line.frames) return cart;
  return cart.map((candidate) => (candidate === line ? { ...line, maps: next, frames } : candidate));
}

/** The number of frames of a line: whole, 0 to its maps. NaN changes nothing. */
export function setFrames(cart: Cart, product: ShopProductId, frames: number): Cart {
  const line = cart.find((candidate) => candidate.product === product);
  if (!line || !Number.isFinite(frames)) return cart;
  const next = clamp(Math.trunc(frames), 0, line.maps);
  if (next === line.frames) return cart;
  return cart.map((candidate) => (candidate === line ? { ...line, frames: next } : candidate));
}

/** The order without that map's line. */
export function remove(cart: Cart, product: ShopProductId): Cart {
  return cart.some((line) => line.product === product) ? cart.filter((line) => line.product !== product) : cart;
}

// ---- money and the words around it

/**
 * maps × the price of the map + frames × the frame price. null for a map at the organiser's price:
 * the organiser gives the price of the map and of its frames, so the line has no amount.
 */
export function lineTotal(line: CartLine): number | null {
  const { price } = shopMap(line.product);
  return price === null ? null : line.maps * price + line.frames * shop.framePrice;
}

/** A line's amount in words: "$115"; "price from the organiser" for a map at the organiser's price. */
export function lineAmount(line: CartLine): string {
  const amount = lineTotal(line);
  return shopText.amount(amount ?? 0, amount === null);
}

/**
 * The maps and the frames of every line. `total` counts the priced lines only, their maps and their
 * frames; `organiserMaps` counts the maps at the organiser's price and `organiser` gives their names.
 */
export function totals(cart: Cart): { maps: number; frames: number; total: number; organiserMaps: number; organiser: string[] } {
  const sum = { maps: 0, frames: 0, total: 0, organiserMaps: 0, organiser: [] as string[] };
  for (const line of cart) {
    const amount = lineTotal(line);
    sum.maps += line.maps;
    sum.frames += line.frames;
    if (amount === null) {
      sum.organiserMaps += line.maps;
      sum.organiser.push(shopMap(line.product).name);
    } else {
      sum.total += amount;
    }
  }
  return sum;
}

/** The order's amount in words: "$195", "$115 + price from the organiser", "price from the organiser". */
export function orderAmount(cart: Cart): string {
  const { total, organiserMaps } = totals(cart);
  return shopText.amount(total, organiserMaps > 0);
}

/** The phone bar: for example "3 maps, 1 frame · $195", "1 map · $60", "2 maps · $50 + price from the organiser". */
export function summary(cart: Cart): string {
  const { maps, frames } = totals(cart);
  return shopText.bar.summary(maps, frames, orderAmount(cart));
}

/** A card's line: "In your order: 3 maps, 1 with a frame." - or nothing when the map is not in the order. */
export function cardFeedback(cart: Cart, product: ShopProductId): string {
  const line = cart.find((candidate) => candidate.product === product);
  return line ? shopText.card.feedback(line.maps, line.frames) : '';
}

/** True when the order holds as many of that map as one order can. */
export function atLimit(cart: Cart, product: ShopProductId): boolean {
  return (cart.find((line) => line.product === product)?.maps ?? 0) >= shop.maxMaps;
}

/** Where the focus goes after Remove: the next line's Remove, else the previous line's, else the heading of the order. */
export function focusAfterRemove(cartBefore: Cart, removed: ShopProductId): ShopProductId | 'heading' {
  const index = cartBefore.findIndex((line) => line.product === removed);
  if (index < 0) return 'heading';
  return cartBefore[index + 1]?.product ?? cartBefore[index - 1]?.product ?? 'heading';
}

/** The phone bar shows while the order has lines and "Your order" is still below the screen. */
export function barShown(hasLines: boolean, isIntersecting: boolean, top: number): boolean {
  return hasLines && !isIntersecting && top > 0;
}

// ---- the order kept in the tab

/**
 * An order from whatever was stored: anything that is not an order saved with the newest season on
 * sale (SAVED_SEASON) gives an empty one; unknown maps and lines whose numbers are not numbers are
 * dropped; numbers are made whole and kept within their limits; the same map twice is one line. The
 * lines can be maps of any season on sale: their ids tell them apart.
 */
export function normalizeCart(value: unknown): Cart {
  if (typeof value !== 'object' || value === null) return [];
  const { season, lines } = value as { season?: unknown; lines?: unknown };
  if (season !== SAVED_SEASON || !Array.isArray(lines)) return [];
  const merged = new Map<ShopProductId, CartLine>();
  for (const line of lines as unknown[]) {
    if (typeof line !== 'object' || line === null) continue;
    const { product, maps, frames } = line as { product?: unknown; maps?: unknown; frames?: unknown };
    if (!isShopProductId(product) || typeof maps !== 'number' || !Number.isFinite(maps) || typeof frames !== 'number' || !Number.isFinite(frames)) continue;
    // maps: whole, at least 1 (or the line is dropped), at most the limit; frames: whole, 0 to the maps
    const lineMaps = Math.min(shop.maxMaps, Math.trunc(maps));
    if (lineMaps < 1) continue;
    const lineFrames = clamp(Math.trunc(frames), 0, lineMaps);
    // (the same map twice: one line, maps added and capped at the limit, frames added and capped at the maps)
    const before = merged.get(product);
    const mergedMaps = Math.min(shop.maxMaps, lineMaps + (before?.maps ?? 0));
    merged.set(product, { product, maps: mergedMaps, frames: Math.min(mergedMaps, lineFrames + (before?.frames ?? 0)) });
  }
  return inShopOrder([...merged.values()]);
}

/**
 * {"season":2027,"lines":[{"product":"fire-cadet","maps":2,"frames":0}]}: the newest season on sale
 * (SAVED_SEASON), whatever the seasons of the lines, and for each map how many maps and frames (never
 * a price or a title).
 */
export function serializeCart(cart: Cart): string {
  return JSON.stringify({ season: SAVED_SEASON, lines: cart.map(({ product, maps, frames }) => ({ product, maps, frames })) });
}

/** The order in a stored text. Never throws: what cannot be read is an empty order. */
export function parseCart(text: string | null): Cart {
  if (text === null) return [];
  try {
    return normalizeCart(JSON.parse(text));
  } catch {
    return [];
  }
}

/** The order kept in the tab. Never throws (storage can be blocked, and then its methods throw). */
export function readSavedCart(storage: Pick<Storage, 'getItem'> | undefined): Cart {
  try {
    return parseCart(storage?.getItem(STORAGE_KEY) ?? null);
  } catch {
    return [];
  }
}

/**
 * Keeps the order in the tab: an empty order takes the key away, and nothing is written when the tab
 * already holds that order (or no order at all, for an empty one). Never throws (full, blocked or
 * private storage: the page works and simply does not remember).
 */
export function writeSavedCart(cart: Cart, storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined): void {
  if (!storage) return;
  try {
    if (cart.length === 0) {
      if (storage.getItem(STORAGE_KEY) !== null) storage.removeItem(STORAGE_KEY);
      return;
    }
    const text = serializeCart(cart);
    if (storage.getItem(STORAGE_KEY) !== text) storage.setItem(STORAGE_KEY, text);
  } catch {
    // (nothing to do: the order stays on the page)
  }
}

// ---- the buyer's words

/**
 * The "invisible" characters taken out of the buyer's words: C0 controls but tab, line feed and
 * carriage return; DEL and C1; the soft hyphen; U+180E; the zero-width space; the bidi embeddings and
 * overrides; U+2060 to U+2064; the bidi isolates; the byte order mark. The joiners U+200C and U+200D
 * (emoji, Arabic, Persian) and the marks U+200E, U+200F and U+061C stay. The class is built from
 * these numbers so that none of the characters is ever written in this file: a literal U+2028 in a
 * regular expression breaks the parser, and an editor can turn an escape into the character itself.
 */
const INVISIBLE_RANGES: ReadonlyArray<readonly [number, number]> = [
  [0x0000, 0x0008],
  [0x000b, 0x000c],
  [0x000e, 0x001f],
  [0x007f, 0x009f],
  [0x00ad, 0x00ad],
  [0x180e, 0x180e],
  [0x200b, 0x200b],
  [0x202a, 0x202e],
  [0x2060, 0x2064],
  [0x2066, 0x2069],
  [0xfeff, 0xfeff],
];
const hex4 = (codePoint: number): string => codePoint.toString(16).padStart(4, '0');
const INVISIBLE = new RegExp(`[${INVISIBLE_RANGES.map(([from, to]) => `\\u${hex4(from)}-\\u${hex4(to)}`).join('')}]`, 'g');
const LINE_SEPARATOR = String.fromCodePoint(0x2028);
const PARAGRAPH_SEPARATOR = String.fromCodePoint(0x2029);

/** At most `max` characters (code points: a pair of surrogates is never split), the end trimmed again. */
function cutTo(text: string, max: number): string {
  const points = Array.from(text);
  return points.length <= max ? text : points.slice(0, max).join('').trimEnd();
}

/** A one-line field (name, school, city): NFC, line breaks as spaces, no invisible characters, one space for any run of blanks, trimmed, cut. */
export function cleanLine(text: string, max: number): string {
  const line = text
    .normalize('NFC')
    .replace(/[\r\n]/g, ' ')
    .split(LINE_SEPARATOR)
    .join(' ')
    .split(PARAGRAPH_SEPARATOR)
    .join(' ')
    .replace(INVISIBLE, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cutTo(line, max);
}

/** The note: NFC, every kind of line break a line feed, no invisible characters, each line's blanks as one space, at most one blank line, trimmed, cut. */
export function cleanNote(text: string, max: number): string {
  const lines = text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .split(LINE_SEPARATOR)
    .join('\n')
    .split(PARAGRAPH_SEPARATOR)
    .join('\n')
    .replace(INVISIBLE, '')
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim());
  return cutTo(lines.join('\n').replace(/\n{3,}/g, '\n\n').trim(), max).trim();
}

export function cleanBuyer(buyer: Buyer): Buyer {
  return {
    name: cleanLine(buyer.name, shop.limits.name),
    school: cleanLine(buyer.school, shop.limits.school),
    city: cleanLine(buyer.city, shop.limits.city),
    note: cleanNote(buyer.note, shop.limits.note),
  };
}

/** The one rule: a name of at least two characters once cleaned. The other fields are never errors. */
export function buyerErrors(buyer: Buyer): Partial<Record<keyof Buyer, string>> {
  return Array.from(cleanLine(buyer.name, shop.limits.name)).length < shop.minNameLength ? { name: shopText.details.nameError } : {};
}

// ---- the message and its link

/**
 * The WhatsApp message of an order (README, "The field map shop (/shop)"). Its header names the
 * season of the order, or its seasons. In an order of two seasons, each season's lines come under a
 * heading ("Season 2026:"), the second after a blank line, with one numbering for the whole order.
 * A line at the organiser's price says so in place of its amount, and the total counts the others.
 */
export function orderMessage(cart: Cart, buyer: Buyer): string {
  const words = shopText.message;
  const { maps, frames, total, organiserMaps } = totals(cart);
  const { name, school, city, note } = cleanBuyer(buyer);
  // the seasons of the order, newest first (the cart keeps the shop order)
  const seasons = [...new Set(cart.map((line) => shopMap(line.product).season))];
  const lines = cart.flatMap((line, index) => {
    const map = shopMap(line.product);
    const text = words.line(index + 1, map.title, line.maps, line.frames, lineAmount(line));
    // in an order of two seasons, each season's lines come under its heading, the second after a blank line
    const first = index === 0 || shopMap(cart[index - 1].product).season !== map.season;
    return seasons.length > 1 && first ? [...(index > 0 ? [''] : []), words.season(map.season), text] : [text];
  });
  return [
    words.header(seasons),
    words.hello,
    '',
    ...lines,
    '',
    words.total(total, organiserMaps, maps, frames),
    '',
    `${words.name} ${name}`,
    ...(school ? [`${words.school} ${school}`] : []),
    ...(city ? [`${words.city} ${city}`] : []),
    // (a note of several lines goes on the lines under "Note:")
    ...(note ? (note.includes('\n') ? [words.note, note] : [`${words.note} ${note}`]) : []),
    '',
    words.agree,
    words.close,
  ].join('\n');
}

/**
 * The click-to-chat link with the message written in it: the number with nothing but its digits
 * (+961 78 859 898 is 96178859898), the text encoded. Never the short link site.contact.whatsapp
 * (wa.me/message/...): it cannot carry a text.
 */
export function whatsappUrl(phoneHref: string, message: string): string {
  return `https://wa.me/${phoneHref.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`;
}

export function isLongLink(href: string): boolean {
  return href.length > LONG_LINK;
}

// ---- what the status region says (each takes the order after the change)

function orderWords(cart: Cart): string | null {
  if (cart.length === 0) return null;
  const { maps, frames } = totals(cart);
  return shopText.live.order(maps, frames, orderAmount(cart));
}

export const announce = {
  /** "Added: 1 Fire Cadet field map. Your order: 3 maps, $180." */
  added: (cart: Cart, product: ShopProductId, frame: boolean): string => shopText.live.added(shopMap(product).title, frame, orderWords(cart) ?? ''),
  /** "Fire Cadet field map: 3 maps, 1 with a frame. Your order: 4 maps, 1 frame, $255." */
  line: (cart: Cart, product: ShopProductId): string => {
    const line = cart.find((candidate) => candidate.product === product);
    return shopText.live.line(shopMap(product).title, line?.maps ?? 0, line?.frames ?? 0, orderWords(cart) ?? '');
  },
  /** "Removed: Fire Cadet field map. Your order: 1 map, 1 frame, $75." / "… Your order is empty." */
  removed: (cart: Cart, product: ShopProductId): string => shopText.live.removed(shopMap(product).title, orderWords(cart)),
  emptied: (): string => shopText.live.emptied,
  limit: (): string => shopText.live.limit,
};
