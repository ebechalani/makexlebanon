/**
 * The field map shop (/shop): the maps on sale, their prices, and every word the shop shows or writes
 * into the WhatsApp message. Plain data. Names, titles, ages, platforms and pictures come from the
 * season's categories (content/seasons.ts), so they cannot drift apart.
 *
 * It imports content/seasons.ts only. Where a text needs the site's name or phone number, the page
 * hands it in (as the footer does), so this file does not import content/site.ts.
 * See "The field map shop (/shop)" in the README.
 */
import { getCategory } from './seasons';

export const shop = {
  /** The season whose maps are on sale (its categories give names, ages, platforms and pictures). */
  season: 2027,
  /** Whole US dollars. */
  mapPrice: 60,
  framePrice: 15,
  /** The most maps of one map in one order (and so the most frames). */
  maxMaps: 99,
  /** In characters (code points) after cleaning; the fields use the same numbers as maxLength. */
  limits: { name: 60, school: 80, city: 40, note: 160 },
  minNameLength: 2,
} as const;

/**
 * A map on sale, as written below: what the categories of the season do not say. The size, the
 * game items and the frame are set only once the organiser has confirmed them: until then the card
 * says only what the organiser said (cardLines).
 */
export type ShopProduct = {
  /** Stable: an order kept in a visitor's browser tab names its maps by it. */
  id: string;
  /** The slugs of the categories of `shop.season` that play this map (one map can serve several). */
  categories: readonly string[];
  /** The printed size: '1.25 × 1.25 m' gives the line "Printed map, 1.25 × 1.25 m". Not set: no size line. */
  size?: string;
  /** The game items that come with the map: the line "Includes: …". Not set: "The printed map with its game items." */
  includes?: readonly string[];
  /** What the frame of this map is: the line "Frame (optional, $15 more per map): …". Not set: "Frame (optional): $15 more per map." */
  frameText?: string;
};

/**
 * The maps on sale, in the order of the shop. Never rename an id: orders kept in visitors' browser
 * tabs name their maps by it (a new season's maps get new ids).
 *
 * No map has a `size`, `includes` or `frameText` yet: the organiser has not confirmed them, and a
 * wrong size, list of items or frame would be a false claim about what is sold. When the organiser
 * confirms one, write it on the map below; its card then shows it (README, "Details to add when the
 * organiser confirms them"). The drafts that follow are NOT confirmed and must not be put on the
 * cards as they are:
 *
 * - size: '1.25 × 1.25 m' for fire-cadet, fire-fighter and fire-rescue, '1.5 × 1.5 m' for
 *   fire-chief (the print files named in each game's field.ts);
 * - includes (the items of the rules the simulators follow):
 *   - fire-cadet: 'the fire', '4 rescue items (water, cat, person, equipment)', '3 obstacles (Road
 *     Closed, Fallen Tree, Broken Vehicle)';
 *   - fire-fighter: '5 cubes (4 red, 1 yellow)', '5 letter towers (M, A, K, E, X)';
 *   - fire-rescue: '4 water towers', '4 buckets', '4 people', '4 rescue towers';
 *   - fire-chief: 'the wooden wall panels of the maze', 'the red fire target' (a guess: are the
 *     outer walls game items, or the frame?);
 * - frameText, for every map: 'the wooden border that goes around the map.'
 */
export const shopProducts = [
  { id: 'fire-cadet', categories: ['fire-cadet'] },
  { id: 'fire-fighter', categories: ['fire-fighter'] },
  // (one field for both Fire Rescue categories: Junior and Senior play the same map)
  { id: 'fire-rescue', categories: ['fire-rescue-junior', 'fire-rescue-senior'] },
  { id: 'fire-chief', categories: ['fire-chief'] },
] as const satisfies readonly ShopProduct[];

export type ShopProductId = (typeof shopProducts)[number]['id'];

/** A map as the shop shows it: the product above with its categories' facts. */
export type ShopMap = {
  id: ShopProductId;
  /** 'Fire Rescue': mapName() of its categories' names */
  name: string;
  /** `${name} field map` */
  title: string;
  /** the categories' simulator.mat (one picture: the categories of one map share it) */
  picture: string;
  /** `The ${title}, seen from above` */
  alt: string;
  /** 'For the Fire Cadet category.' | 'One field for Fire Rescue Junior and Fire Rescue Senior.' */
  forLine: string;
  /** ['10–12 years', '13–15 years'] */
  ages: string[];
  /** ['mBot2'] */
  platforms: string[];
  /** no href: the season page's test counts the links to the category pages */
  categories: Array<{ name: string; ageRange: string }>;
  /** the product's, once the organiser has confirmed it (ShopProduct) */
  size?: string;
  includes?: readonly string[];
  frameText?: string;
};

/** "$60", "$1,500", "$29,700" */
export const dollars = (amount: number): string => `$${amount.toLocaleString('en-US')}`;

/** "A", "A and B", "A, B and C" */
export function andList(items: readonly string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : items.join('');
}

/** "four" (up to ten; a larger number stays in digits) */
function numberWord(count: number): string {
  return ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][count] ?? String(count);
}

/**
 * The name of a map from its categories' names: one category gives its name; several give the
 * words their names share at the start ("Fire Rescue Junior" + "Fire Rescue Senior" = "Fire
 * Rescue"), or, when they share none, the names joined with "and".
 */
export function mapName(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  const words = names.map((name) => name.split(' '));
  const shared: string[] = [];
  for (let i = 0; i < words[0].length && words.every((word) => word[i] === words[0][i]); i++) shared.push(words[0][i]);
  return shared.length > 0 ? shared.join(' ') : andList(names);
}

/** The title of a map from its categories' names: "Fire Rescue field map". */
export const mapTitle = (names: readonly string[]): string => `${mapName(names)} field map`;

// ---------------------------------------------------------------------------------------------
// The words. Prices, counts and the season are worked in from the data above, so a price change
// in `shop` reaches every text. The copy has no apostrophes and no quotation marks.
// ---------------------------------------------------------------------------------------------

const MAP_PRICE = dollars(shop.mapPrice);
const FRAME_PRICE = dollars(shop.framePrice);
const WITH_FRAME_PRICE = dollars(shop.mapPrice + shop.framePrice);
const PRICES = `${MAP_PRICE} per map with the game items, ${FRAME_PRICE} more per map with a frame`;
const MAP_COUNT = numberWord(shopProducts.length);

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** "1 map", "3 maps" */
const mapsWords = (n: number): string => count(n, 'map', 'maps');
/** "no frame", "1 frame", "3 frames" */
const framesWords = (n: number): string => (n === 0 ? 'no frame' : count(n, 'frame', 'frames'));
/** the frames of one line: "no frame", "1 with a frame", "3 with a frame" */
const lineFramesWords = (n: number): string => (n === 0 ? 'no frame' : `${n} with a frame`);

/** Every word of the shop: the page, the cards, the order, the form, the message, and the teaser of /kits and /season/2027. */
export const shopText = {
  maps: mapsWords,
  frames: framesWords,
  lineFrames: lineFramesWords,
  /** "$60 per map with the game items, $15 more per map with a frame" (the description, the teaser, /contact) */
  prices: PRICES,

  page: {
    title: 'Field map shop',
    /** the metadata description, with the maps' names */
    description: (names: readonly string[]): string =>
      `Order the printed field maps of the ${numberWord(names.length)} Season ${shop.season} missions (${andList(names)}): ${PRICES}. Send your order on WhatsApp.`,
    eyebrow: `Season ${shop.season}`,
    lead: `Printed field maps for the ${MAP_COUNT} Season ${shop.season} missions. Prices in US dollars.`,
    stepsHeading: 'How to order',
    steps: [
      `Add the maps you need: ${MAP_PRICE} per map with its game items, ${FRAME_PRICE} more per map for a frame.`,
      'Send your order on WhatsApp.',
      'We confirm it, tell you how to pay and agree delivery or pick-up. You do not pay on this website.',
    ],
    mapsHeading: 'Choose your maps',
  },

  card: {
    alt: (title: string): string => `The ${title}, seen from above`,
    forLine: (names: readonly string[]): string =>
      names.length === 1 ? `For the ${names[0]} category.` : `One field for ${andList(names)}.`,
    size: (size: string): string => `Printed map, ${size}`,
    includes: (items: readonly string[]): string => `Includes: ${andList(items)}.`,
    /** while a map has no `includes`: what the organiser said ("60$ per map including items") */
    withItems: 'The printed map with its game items.',
    frame: (text: string): string => `Frame (optional, ${FRAME_PRICE} more per map): ${text}`,
    /** while a map has no `frameText`: what the organiser said ("Frame separate +15$") */
    frameOptional: `Frame (optional): ${FRAME_PRICE} more per map.`,
    price: `${MAP_PRICE} per map`,
    /** after the price and a separator ("$60 per map · $75 with a frame"); never broken across two lines */
    priceWithFrame: `${WITH_FRAME_PRICE} with a frame`,
    add: `Add map ${MAP_PRICE}`,
    addWithFrame: `Add map with frame ${WITH_FRAME_PRICE}`,
    /** the accessible names start with the visible words and name the map */
    addLabel: (title: string): string => `Add map ${MAP_PRICE}: ${title}, no frame`,
    addWithFrameLabel: (title: string): string => `Add map with frame ${WITH_FRAME_PRICE}: ${title}`,
    watermark: (owner: string): string => `© ${owner}`,
    feedback: (maps: number, frames: number): string => `In your order: ${mapsWords(maps)}, ${lineFramesWords(frames)}.`,
    seeOrder: 'See your order',
    limit: `You can add up to ${shop.maxMaps} of this map. Need more? Write how many in the note.`,
  },

  rightsHeading: 'All rights reserved',
  /** The notice under the maps, in the organiser's terms (copying or printing): the year and the owner as the footer has them. */
  rightsNotice: (year: number, owner: string): string =>
    `© ${year} ${owner}. The field maps are protected by copyright. Copying, reproducing or printing a map, in whole or in part, is not allowed without written permission from ${owner}.`,

  order: {
    heading: 'Your order',
    /** followed by the phone number, as a link, and a full stop */
    noscript: 'This order form needs JavaScript. You can also order by phone or WhatsApp on',
    empty: 'Your order is empty.',
    emptyHint: 'Add a field map to start your order.',
    maps: 'Maps',
    frames: 'Frames',
    frameEach: `(+${FRAME_PRICE} each)`,
    mapsGroup: (title: string): string => `Maps: ${title}`,
    framesGroup: (title: string): string => `Frames: ${title}`,
    mapLess: (title: string): string => `One map less: ${title}`,
    mapMore: (title: string): string => `One map more: ${title}`,
    frameLess: (title: string): string => `One frame less: ${title}`,
    frameMore: (title: string): string => `One frame more: ${title}`,
    remove: 'Remove',
    total: 'Total',
    note: 'Prices in US dollars (USD). You do not pay on this website. We confirm your order on WhatsApp, then tell you how to pay and agree delivery or pick-up with you.',
    continue: 'Continue: your details',
  },

  details: {
    heading: 'Your details',
    intro: 'They go into your WhatsApp message, so we know who is ordering.',
    name: 'Your name',
    school: 'School, academy or club (optional)',
    city: 'City or area (optional)',
    cityHint: 'Helps us agree delivery or pick-up.',
    note: 'Note (optional)',
    noteHint: 'For example, the date you need the maps by.',
    counter: (used: number, max: number): string => `${used} / ${max}`,
    nameError: `Enter your name (at least ${shop.minNameLength} letters).`,
  },

  send: {
    accept: 'By sending your order, you accept that the maps must not be copied or printed.',
    link: 'Send the order on WhatsApp',
    hint: 'Opens WhatsApp with your order written in it. Nothing reaches us until you press Send there.',
    /** the control that shows the message, and the same control while the message shows */
    preview: 'Show the WhatsApp message',
    previewHide: 'Hide the WhatsApp message',
    /** over the message: its first line and its total are written between two * (WhatsApp shows them in bold) */
    previewBold: 'In WhatsApp, the words between two * signs show in bold.',
    /** (from 1024 px) followed by the phone number, as a link, and a full stop */
    help: 'No WhatsApp on this computer? Open this page on your phone and add the maps there, or call us on',
  },
  /** Under the Send link when the link is long (cart.ts, isLongLink): see the README. */
  longMessage:
    'Your message is long. On a computer, if the WhatsApp app does not open, choose WhatsApp Web on the WhatsApp page, or make your note shorter.',

  sent: {
    heading: 'Last step: press Send in WhatsApp',
    only: 'Your order reaches us only when you press Send in WhatsApp.',
    reply: 'Sent? We will reply on WhatsApp to confirm your order.',
    /** followed by the phone number, as a link, and a full stop */
    notOpened: 'WhatsApp did not open? Open it again with the button below, or call us on',
    again: 'Open WhatsApp again',
    restart: 'Start a new order',
  },

  bar: {
    /** "3 maps, 1 frame · $195", "1 map · $60" */
    summary: (maps: number, frames: number, total: number): string =>
      `${mapsWords(maps)}${frames > 0 ? `, ${framesWords(frames)}` : ''} · ${dollars(total)}`,
    seeOrder: 'See your order',
  },

  /** What the status region says (for a screen reader). */
  live: {
    /** "3 maps, $180", "3 maps, 1 frame, $195" */
    order: (maps: number, frames: number, total: number): string =>
      `${mapsWords(maps)}${frames > 0 ? `, ${framesWords(frames)}` : ''}, ${dollars(total)}`,
    added: (title: string, frame: boolean, order: string): string => `Added: 1 ${title}${frame ? ' with a frame' : ''}. Your order: ${order}.`,
    line: (title: string, maps: number, frames: number, order: string): string =>
      `${title}: ${mapsWords(maps)}, ${lineFramesWords(frames)}. Your order: ${order}.`,
    /** `order` is null once the order is empty */
    removed: (title: string, order: string | null): string =>
      order === null ? `Removed: ${title}. Your order is empty.` : `Removed: ${title}. Your order: ${order}.`,
    emptied: 'Your order is empty.',
    limit: `You can add up to ${shop.maxMaps} of this map.`,
  },

  /**
   * The WhatsApp message (cart.ts, orderMessage). Pure ASCII but for the buyer's own words: the
   * organiser reads it in a chat. The line `agree` comes before the closing sentence, so the
   * organiser keeps a record that the buyer accepted the rule.
   */
  message: {
    header: (season: number): string => `*Field map order (Season ${season})*`,
    hello: 'Hello MakeX Lebanon, I would like to order:',
    line: (n: number, title: string, maps: number, frames: number, amount: string): string =>
      `${n}. ${title}: ${mapsWords(maps)}, ${lineFramesWords(frames)} (${amount})`,
    total: (amount: string, maps: number, frames: number): string => `*Total: ${amount}* (${mapsWords(maps)}, ${framesWords(frames)})`,
    name: 'Name:',
    school: 'School, academy or club:',
    city: 'City or area:',
    note: 'Note:',
    agree: 'I accept that the maps must not be copied or printed (all rights reserved).',
    close: 'Please confirm my order, and tell me how to pay and how I can get the maps.',
  },

  /** The block of /kits and /season/2027 (src/shop/ShopMapsTeaser.tsx); its eyebrow is the page's. */
  teaser: {
    title: `Season ${shop.season} field maps`,
    lead: `The printed field maps of the ${MAP_COUNT} Season ${shop.season} missions: ${PRICES}. Order them in our field map shop and send your order on WhatsApp.`,
    /** one plain line per category (never a link) */
    category: (name: string, ageRange: string): string => `${name}, ${ageRange}`,
    button: 'Go to the field map shop',
  },

  /** The message of the WhatsApp enquiry about an older season's map, on /kits. */
  kitsEnquiry: (season: number): string => `Hello MakeX Lebanon, I would like to ask about a Season ${season} field map.`,
} as const;

/**
 * What a card says about its map, line by line: what the map is for, then its size, its game items
 * and its frame, each as far as the organiser has confirmed it. A detail that is not set gives only
 * what the organiser said: no size line, "The printed map with its game items." and "Frame
 * (optional): $15 more per map.".
 */
export function cardLines(map: Pick<ShopMap, 'forLine' | 'size' | 'includes' | 'frameText'>): string[] {
  return [
    map.forLine,
    ...(map.size ? [shopText.card.size(map.size)] : []),
    map.includes && map.includes.length > 0 ? shopText.card.includes(map.includes) : shopText.card.withItems,
    map.frameText ? shopText.card.frame(map.frameText) : shopText.card.frameOptional,
  ];
}

/**
 * A map with its categories' facts. Throws when a category, its picture or a shared picture is
 * missing, which fails the build (the page is prerendered) and the tests, never a visitor's page.
 */
export function toShopMap(product: ShopProduct & { id: ShopProductId }): ShopMap {
  const season = String(shop.season);
  const categories = product.categories.map((slug) => {
    const category = getCategory(season, slug);
    if (!category) throw new Error(`Field map shop: the map "${product.id}" names the category "${slug}", which Season ${season} does not have (content/seasons.ts).`);
    return category;
  });
  const pictures = [...new Set(categories.map((category) => category.simulator?.mat))];
  const picture = pictures[0];
  if (pictures.length !== 1 || !picture) {
    throw new Error(`Field map shop: the categories of the map "${product.id}" must share one picture (their simulator.mat in content/seasons.ts).`);
  }
  const names = categories.map((category) => category.name);
  const title = mapTitle(names);
  return {
    id: product.id,
    name: mapName(names),
    title,
    picture,
    alt: shopText.card.alt(title),
    forLine: shopText.card.forLine(names),
    ages: [...new Set(categories.map((category) => category.ageRange))],
    platforms: [...new Set(categories.flatMap((category) => (category.platform ? [category.platform] : [])))],
    categories: categories.map((category) => ({ name: category.name, ageRange: category.ageRange })),
    // (only what is set: a confirmed detail)
    ...(product.size ? { size: product.size } : {}),
    ...(product.includes ? { includes: product.includes } : {}),
    ...(product.frameText ? { frameText: product.frameText } : {}),
  };
}

let maps: ShopMap[] | null = null;

/** The maps with their categories' facts, in the order of `shopProducts` (toShopMap). */
export function shopMaps(): ShopMap[] {
  return (maps ??= shopProducts.map((product: ShopProduct & { id: ShopProductId }) => toShopMap(product)));
}

/** One map of the shop, by its id. */
export function shopMap(id: ShopProductId): ShopMap {
  const map = shopMaps().find((candidate) => candidate.id === id);
  if (!map) throw new Error(`Field map shop: no map "${id}".`);
  return map;
}
