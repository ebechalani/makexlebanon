/**
 * The field map shop (/shop): the maps on sale, their prices, and every word the shop shows or writes
 * into the WhatsApp message. Plain data. Names, titles, ages, platforms and pictures come from the
 * categories of each map's season (content/seasons.ts), so they cannot drift apart.
 *
 * It imports content/seasons.ts only. Where a text needs the site's name or phone number, the page
 * hands it in (as the footer does), so this file does not import content/site.ts.
 * See "The field map shop (/shop)" in the README.
 */
import { getCategory } from './seasons';

/** A season whose maps are on sale. */
export type ShopSeason = {
  /** Its year in content/seasons.ts: its categories give the maps' names, ages, platforms and pictures. */
  year: number;
  /**
   * One map with its game items, in whole US dollars: the price of every map of the season but a map
   * with a price of its own, or at the organiser's price (ShopProduct).
   */
  mapPrice: number;
};

export const shop = {
  /**
   * The seasons on sale, newest first. The first is the season of the shop: the teaser of /kits and
   * /season/<year>, and the season an order is saved with. The others are the older seasons, each in
   * its own part of /shop; their map price is below the first one's (checkShopData).
   */
  seasons: [
    { year: 2027, mapPrice: 60 },
    { year: 2026, mapPrice: 35 },
  ],
  /** Whole US dollars, for a map of any season. */
  framePrice: 15,
  /** The most maps of one map in one order (and so the most frames). */
  maxMaps: 99,
  /** In characters (code points) after cleaning; the fields use the same numbers as maxLength. */
  limits: { name: 60, school: 80, city: 40, note: 160 },
  minNameLength: 2,
} as const satisfies {
  seasons: readonly ShopSeason[];
  framePrice: number;
  maxMaps: number;
  limits: Record<'name' | 'school' | 'city' | 'note', number>;
  minNameLength: number;
};

/** 2027 | 2026 */
export type ShopSeasonYear = (typeof shop.seasons)[number]['year'];

/** The season on sale with that year, if there is one. */
export const shopSeason = (year: number): ShopSeason | undefined => shop.seasons.find((season) => season.year === year);
/** The older seasons on sale: every season but the newest. */
export const olderSeasons: readonly ShopSeason[] = shop.seasons.slice(1);
/** The older season on sale with that year, if there is one. */
export const olderSeason = (year: number): ShopSeason | undefined => olderSeasons.find((season) => season.year === year);
/** The part of /shop of an older season: 'season-2026'. Its heading is 'season-2026-heading'. */
export const shopSectionId = (year: number): string => `season-${year}`;
/** '/shop#season-2026': the address of /kits, /season/2026 and /contact (prefetch off). */
export const shopSectionHref = (year: number): string => `/shop#${shopSectionId(year)}`;

/**
 * A map on sale, as written below: what the categories of its season do not say. The size, the
 * game items and the frame are set only once the organiser has confirmed them: until then the card
 * says only what the organiser said (cardLines).
 */
export type ShopProduct = {
  /** Stable: an order kept in a visitor's browser tab names its maps by it. */
  id: string;
  /** The season it is sold in: one of shop.seasons. */
  season: ShopSeasonYear;
  /** The slugs of the categories of its season that play this map (one map can serve several). */
  categories: readonly string[];
  /**
   * A short name, for a map of one category: plain ASCII, the end of the category's name: the text
   * after its dash ('Locker Room' for 'Capelli Starter — Locker Room'), else its last whole words
   * ('SportsWonderland' for 'Capelli SportsWonderland'). toShopMap checks it. A category whose name
   * has a dash needs one, because the message is plain ASCII. Not set: mapName() of the names.
   */
  name?: string;
  /**
   * Its own price with its game items, in whole US dollars, in place of the map price of its season
   * (Football: 50). Not set: the map price of its season.
   */
  price?: number;
  /**
   * true: the organiser gives the price of this map, and of a frame for it, on WhatsApp. The shop
   * then shows no amount for it anywhere ("Price from the organiser" stands where a price would) and
   * the total of an order leaves it out. Never together with `price` (checkShopData). To give the
   * map a price, put `price` in its place; without either, the map has the price of its season.
   */
  priceFromOrganiser?: true;
  /** 'mat': the simulator.mat its categories share; '/shop/<file>': a file under public/. Not set: no picture and no watermark. */
  picture?: 'mat' | `/${string}`;
  /** The printed size: '1.25 × 1.25 m' gives the line "Printed map, 1.25 × 1.25 m". Not set: no size line. */
  size?: string;
  /** The game items that come with the map: the line "Includes: …". Not set: "The printed map with its game items." */
  includes?: readonly string[];
  /** What the frame of this map is: the line "Frame (optional, $15 more per map): …". Not set: "Frame (optional): $15 more per map." */
  frameText?: string;
};

/**
 * The maps on sale, in the order of the shop: each season's maps together, the newest season first
 * (checkShopData), as the page shows them; the order panel and the message keep this order. Never
 * rename an id: orders kept in visitors' browser tabs name their maps by it (a new season's maps get
 * new ids).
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
 *
 * None of the sizes, game items and frames of the 2026 maps is confirmed either. Their drafts, NOT
 * confirmed:
 *
 * - 2026-locker-room: size '1.235 × 1.235 m' (the print file named in its field.ts); includes (the
 *   items of the rules its simulator follows): 'the Team Box', '2 team cubes (red, green)', '3 tokens
 *   (red, green, blue)', 'the stadium gate';
 * - 2026-signal-rise: its rules guide ("Arena") makes the arena of a map and a frame, the frame
 *   2335 × 2335 mm inside (2365 × 2350 mm outside): is the frame of the shop that frame?
 *
 * The other four 2026 maps have no draft (take none from Warehouse Sort: it is not Smart Logistics).
 */
export const shopProducts = [
  { id: 'fire-cadet', season: 2027, categories: ['fire-cadet'], picture: 'mat' },
  { id: 'fire-fighter', season: 2027, categories: ['fire-fighter'], picture: 'mat' },
  // (one field for both Fire Rescue categories: Junior and Senior play the same map)
  { id: 'fire-rescue', season: 2027, categories: ['fire-rescue-junior', 'fire-rescue-senior'], picture: 'mat' },
  { id: 'fire-chief', season: 2027, categories: ['fire-chief'], picture: 'mat' },
  // Season 2026: its six categories with hasMap, in their order. No pictures (README, "A picture
  // for a Season 2026 map"). Football has a price of its own, and the organiser gives the price of
  // Code Courier and Signal Rise (the organiser, 2026-12-09; README, "How the prices work").
  { id: '2026-sportswonderland', season: 2026, categories: ['sportswonderland'], name: 'SportsWonderland' },
  { id: '2026-smart-logistics', season: 2026, categories: ['smart-logistics'], name: 'Smart Logistics' },
  { id: '2026-locker-room', season: 2026, categories: ['locker-room'], name: 'Locker Room' },
  { id: '2026-football', season: 2026, categories: ['football'], name: 'Football', price: 50 },
  { id: '2026-code-courier', season: 2026, categories: ['code-courier'], name: 'Code Courier', priceFromOrganiser: true },
  { id: '2026-signal-rise', season: 2026, categories: ['signal-rise'], name: 'Signal Rise', priceFromOrganiser: true },
] as const satisfies readonly ShopProduct[];

export type ShopProductId = (typeof shopProducts)[number]['id'];

/** A map as the shop shows it: the product above with its categories' facts. */
export type ShopMap = {
  id: ShopProductId;
  /** its season: the part of the page it is in, the message's header and headings */
  season: ShopSeasonYear;
  /**
   * one map with its game items, in whole US dollars: the product's own price, else its season's
   * mapPrice. null: the organiser gives the price, and no amount is shown or counted (never 0)
   */
  price: number | null;
  /** 'Fire Rescue', 'Locker Room': the product's name, else mapName() of its categories' names */
  name: string;
  /** `${name} field map`, plain ASCII */
  title: string;
  /** not set: the card has no picture block and no watermark */
  picture?: { src: string; alt: string };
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

/** "$60", "$1,500", "$59,400" */
export const dollars = (amount: number): string => `$${amount.toLocaleString('en-US')}`;

/** "A", "A and B", "A, B and C" (or with another word before the last) */
export function andList(items: readonly string[], word = 'and'): string {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} ${word} ${items[items.length - 1]}` : items.join('');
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
// The words. Prices, counts and the seasons are worked in from the data above, so a price change
// in `shop` or on a map reaches every text. The copy has no apostrophes and no quotation marks.
// ---------------------------------------------------------------------------------------------

const FRAME_PRICE = dollars(shop.framePrice);
/** The season of the shop: its maps are the teaser's. */
const NEWEST = shop.seasons[0];
const YEARS = shop.seasons.map((season) => season.year);
/** What stands where a price would, for a map at the organiser's price (the organiser: "put it as the organiser"). */
const FROM_ORGANISER = 'price from the organiser';
const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
/**
 * An amount in words. The one place that words it: a card, a line of the order, the total, the
 * phone bar, the status region and the message all take it from here. `priced` is what the priced
 * maps and their frames come to; `fromOrganiser` says that there are also maps at the organiser's
 * price, which no amount counts: "$195", "$115 + price from the organiser", "price from the organiser".
 */
const amountWords = (priced: number, fromOrganiser: boolean): string =>
  !fromOrganiser ? dollars(priced) : priced > 0 ? `${dollars(priced)} + ${FROM_ORGANISER}` : FROM_ORGANISER;
/** "$35 per map with the game items, $15 more per map with a frame"; `amounts` is "$35", or "$35 or $50" */
const prices = (amounts: string): string => `${amounts} per map with the game items, ${FRAME_PRICE} more per map with a frame`;
/** "Add map $50", "Add map with frame $65"; at the organiser's price "Add map", "Add map with frame" */
const addWords = (price: number | null, frame: boolean): string =>
  `Add map${frame ? ' with frame' : ''}${price === null ? '' : ` ${dollars(price + (frame ? shop.framePrice : 0))}`}`;
/** "four": the maps of one season (never of the whole shop) */
const countOf = (year: number): string => numberWord(shopProducts.filter((product) => product.season === year).length);
/** "Season 2026", "Seasons 2027 and 2026" */
const seasonsWords = (years: readonly number[]): string => `${years.length > 1 ? 'Seasons' : 'Season'} ${andList(years.map(String))}`;

/**
 * What the maps of one season cost. Read from the maps, so only when a text is asked for, never
 * while this file loads: the maps are made further down, with these words.
 */
function seasonPrices(season: ShopSeason) {
  const maps = seasonMaps(season.year);
  const priced = maps.flatMap((map) => (map.price === null ? [] : [{ name: map.name, price: map.price }]));
  const amounts = [...new Set(priced.map((map) => map.price))].sort((a, b) => a - b);
  return {
    /** true: every map has the map price of its season, and the sentences give that one price */
    onePrice: priced.length === maps.length && amounts.every((amount) => amount === season.mapPrice),
    /** the prices of its maps, lowest first, each with the names of its maps */
    groups: amounts.map((price) => ({ price, names: priced.filter((map) => map.price === price).map((map) => map.name) })),
    /** "$35 or $50" */
    amounts: andList(amounts.map((amount) => dollars(amount)), 'or'),
    /** how many of its maps have a price */
    priced: priced.length,
    /** the names of its maps at the organiser's price */
    organiser: maps.filter((map) => map.price === null).map((map) => map.name),
  };
}
/** True when the organiser gives the price of a map of the shop: no sentence then gives one frame price for every map. */
const someFromOrganiser = (): boolean => shopMaps().some((map) => map.price === null);
/** "these four maps", "this map", "these four Season 2026 maps": the maps with a price, just named */
const theseMaps = (n: number, season = ''): string => (n === 1 ? `this ${season}map` : `these ${numberWord(n)} ${season}maps`);
/** "MakeX Lebanon (the organiser) gives you": names the organiser once where a sentence explains "Price from the organiser" */
const byOrganiser = (owner: string): string => `${owner} (the organiser) gives you`;
/** "the price of the Code Courier and Signal Rise maps, with or without a frame": what the organiser gives */
const organiserPrice = (names: readonly string[]): string =>
  `the price of the ${andList(names)} ${names.length === 1 ? 'map' : 'maps'}, with or without a frame`;
/**
 * The lead of a season's maps (its part of /shop; the teaser). One price: "The printed field maps
 * of four Season 2027 missions: $60 per map with the game items, $15 more per map with a frame."
 * Else the maps by price, lowest first, then the maps at the organiser's price.
 */
function seasonLead(season: ShopSeason): string {
  const start = `The printed field maps of ${countOf(season.year)} Season ${season.year} missions`;
  const { onePrice, groups, priced, organiser } = seasonPrices(season);
  if (onePrice) return `${start}: ${prices(dollars(season.mapPrice))}.`;
  return [
    `${start}, each with its game items.`,
    ...groups.map((group) => `${andList(group.names)}: ${dollars(group.price)} per map.`),
    // (while maps are at the organiser's price, the frame sentence names the maps it is for)
    ...(groups.length > 0 ? [`${organiser.length > 0 ? `For ${theseMaps(priced)}, a` : 'A'} frame is ${FRAME_PRICE} more per map.`] : []),
    ...(organiser.length > 0 ? [`${andList(organiser)}: ${FROM_ORGANISER}, with or without a frame.`] : []),
  ].join(' ');
}

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;
/** "1 map", "3 maps" */
const mapsWords = (n: number): string => count(n, 'map', 'maps');
/** "no frame", "1 frame", "3 frames" */
const framesWords = (n: number): string => (n === 0 ? 'no frame' : count(n, 'frame', 'frames'));
/** the frames of one line: "no frame", "1 with a frame", "3 with a frame" */
const lineFramesWords = (n: number): string => (n === 0 ? 'no frame' : `${n} with a frame`);

/**
 * Every word of the shop: the page, the cards, the order, the form, the message, the teaser of /kits
 * and /season/2027, the sentences and links of /kits, /season/2026 and /contact about the 2026 maps,
 * and the field-map card of /contact.
 */
export const shopText = {
  /** "$60 per map with the game items, $15 more per map with a frame": the prices of a season with one price */
  prices: (mapPrice: number): string => prices(dollars(mapPrice)),
  /** an amount in words (amountWords): "$195", "$115 + price from the organiser", "price from the organiser" */
  amount: amountWords,

  // (the texts written as `get` are read from the maps: seasonPrices)
  page: {
    title: 'Field map shop',
    /**
     * the metadata description: each season with its number of maps, and its price when it has one
     * price (ten names would be far too long); no frame price while the organiser gives a price
     */
    get description(): string {
      const seasons = shop.seasons.map(
        (season) => `${countOf(season.year)} Season ${season.year} missions${seasonPrices(season).onePrice ? ` at ${dollars(season.mapPrice)} per map` : ''}`,
      );
      const frame = someFromOrganiser() ? ', with or without a frame.' : `. A frame is ${FRAME_PRICE} more per map.`;
      return `Order the printed field maps of ${andList(seasons)}, each with its game items${frame} Send your order on WhatsApp.`;
    },
    eyebrow: seasonsWords(YEARS),
    lead: `Printed field maps of ${seasonsWords(YEARS)}. Prices in US dollars.`,
    stepsHeading: 'How to order',
    get steps(): string[] {
      return [
        someFromOrganiser()
          ? 'Add the maps you need, each with its game items, with or without a frame.'
          : `Add the maps you need, each with its game items. A frame is ${FRAME_PRICE} more per map.`,
        'Send your order on WhatsApp.',
        'We confirm it, tell you how to pay and agree delivery or pick-up. You do not pay on this website.',
      ];
    },
    /** the heading of the newest season's maps (each part of the page names its season) */
    mapsHeading: `Season ${NEWEST.year} maps`,
  },

  /** The part of /shop of an older season, and the links to it. */
  older: {
    /** "at a reduced price" only while every map of the season has its one price, below the newest season's (checkShopData) */
    heading: (season: ShopSeason): string => `Season ${season.year} maps${seasonPrices(season).onePrice ? ' at a reduced price' : ''}`,
    /** the link beside the heading of the newest season's maps */
    jump: (year: number): string => `See the Season ${year} maps`,
    lead: seasonLead,
    /** the lead of its /kits section and of "Official field maps" on /season/<year> */
    pages: (season: ShopSeason): string => {
      const start = `The ${countOf(season.year)} Season ${season.year} field maps are in our field map shop`;
      const { onePrice, amounts, priced, organiser } = seasonPrices(season);
      if (onePrice) return `${start} at a reduced price: ${prices(dollars(season.mapPrice))}.`;
      if (organiser.length === 0) return `${start}: ${prices(amounts)}.`;
      // (the maps at the organiser's price first, so that the prices and the frame are those of the other maps)
      return [
        `${start}.`,
        `The organiser gives ${organiserPrice(organiser)}.`,
        ...(priced > 0
          ? [`${priced === 1 ? 'The other map costs' : `The other ${numberWord(priced)} cost`} ${amounts} per map with the game items, and ${FRAME_PRICE} more per map with a frame.`]
          : []),
      ].join(' ');
    },
    link: (year: number): string => `Order a Season ${year} map`,
  },

  card: {
    alt: (title: string): string => `The ${title}, seen from above`,
    forLine: (names: readonly string[]): string =>
      names.length === 1 ? `For the ${names[0]} category.` : `One field for ${andList(names)}.`,
    size: (size: string): string => `Printed map, ${size}`,
    includes: (items: readonly string[]): string => `Includes: ${andList(items)}.`,
    /** while a map has no `includes`: what the organiser said ("60$ per map including items"; the same for the 2026 maps) */
    withItems: 'The printed map with its game items.',
    // (the texts below take the map's price; null is a map at the organiser's price: they then give no amount)
    frame: (text: string, price: number | null): string => `Frame (optional, ${price === null ? FROM_ORGANISER : `${FRAME_PRICE} more per map`}): ${text}`,
    /** while a map has no `frameText`: what the organiser said ("Frame separate +15$", for the 2026 maps too) */
    // (`owner`: the site's name, which names the organiser: the shop's other texts say "we")
    frameOptional: (price: number | null, owner: string): string =>
      price === null ? `Frame (optional): ${byOrganiser(owner)} the price of the map and of its frame.` : `Frame (optional): ${FRAME_PRICE} more per map.`,
    /** "$60 per map"; "Price from the organiser" */
    price: (price: number | null): string => (price === null ? capital(amountWords(0, true)) : `${dollars(price)} per map`),
    /** after the price and a separator ("$60 per map · $75 with a frame"); never broken across two lines; not for a map at the organiser's price */
    priceWithFrame: (price: number): string => `${dollars(price + shop.framePrice)} with a frame`,
    add: (price: number | null): string => addWords(price, false),
    addWithFrame: (price: number | null): string => addWords(price, true),
    /** the accessible names start with the visible words and name the map */
    addLabel: (price: number | null, title: string): string => `${addWords(price, false)}: ${title}, no frame${price === null ? `, ${FROM_ORGANISER}` : ''}`,
    addWithFrameLabel: (price: number | null, title: string): string => `${addWords(price, true)}: ${title}${price === null ? `, ${FROM_ORGANISER}` : ''}`,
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
    /** (not on a line at the organiser's price) */
    frameEach: `(+${FRAME_PRICE} each)`,
    /** an amount that stands by itself (a line, the total) begins with a capital: "Price from the organiser" */
    amount: capital,
    /** under the total, while the order has maps at the organiser's price: their names; `owner`: the site's name */
    fromOrganiser: (names: readonly string[], owner: string): string =>
      `On WhatsApp, ${byOrganiser(owner)} ${organiserPrice(names)}. ${names.length === 1 ? 'This price is' : 'These prices are'} not in the total.`,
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
    /** for example "3 maps, 1 frame · $195", "1 map · $60", "2 maps · $50 + price from the organiser" (`amount`: amountWords) */
    summary: (maps: number, frames: number, amount: string): string => `${mapsWords(maps)}${frames > 0 ? `, ${framesWords(frames)}` : ''} · ${amount}`,
    seeOrder: 'See your order',
  },

  /** What the status region says (for a screen reader). */
  live: {
    /** for example "3 maps, $180", "3 maps, 1 frame, $195", "1 map, price from the organiser" (`amount`: amountWords) */
    order: (maps: number, frames: number, amount: string): string => `${mapsWords(maps)}${frames > 0 ? `, ${framesWords(frames)}` : ''}, ${amount}`,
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
    /** the seasons of the order's maps, newest first: "*Field map order (Season 2026)*", "*Field map order (Seasons 2027 and 2026)*" */
    header: (seasons: readonly number[]): string => (seasons.length === 0 ? '*Field map order*' : `*Field map order (${seasonsWords(seasons)})*`),
    /** over the lines of one season, in an order of two seasons */
    season: (year: number): string => `Season ${year}:`,
    hello: 'Hello MakeX Lebanon, I would like to order:',
    /** `amount`: amountWords of the line ("$115", "price from the organiser") */
    line: (n: number, title: string, maps: number, frames: number, amount: string): string =>
      `${n}. ${title}: ${mapsWords(maps)}, ${lineFramesWords(frames)} (${amount})`,
    /**
     * `priced`: what the priced lines come to; `organiserMaps`: how many maps are at the organiser's
     * price, said when the total holds an amount too ("*Total: $115 + price from the organiser for 2 maps*")
     */
    total: (priced: number, organiserMaps: number, maps: number, frames: number): string =>
      `*Total: ${amountWords(priced, organiserMaps > 0)}${priced > 0 && organiserMaps > 0 ? ` for ${mapsWords(organiserMaps)}` : ''}* (${mapsWords(maps)}, ${framesWords(frames)})`,
    name: 'Name:',
    school: 'School, academy or club:',
    city: 'City or area:',
    note: 'Note:',
    agree: 'I accept that the maps must not be copied or printed (all rights reserved).',
    close: 'Please confirm my order, and tell me how to pay and how I can get the maps.',
  },

  /**
   * The field-map card of /contact: each season with its price or its prices. A season with maps at
   * the organiser's price is named with all its maps, then a sentence says how many of them have a
   * price; then the frame, the maps at the organiser's price and the game items.
   */
  get contact(): string {
    const seasons = shop.seasons.map((season) => ({ season, ...seasonPrices(season) }));
    const sells = seasons.map(({ season, onePrice, amounts, organiser }, index) =>
      onePrice
        ? `the Season ${season.year} field maps at ${index === 0 ? '' : 'a reduced price of '}${dollars(season.mapPrice)} per map`
        : organiser.length === 0
          ? `the Season ${season.year} field maps at ${amounts} per map`
          : `the ${countOf(season.year)} Season ${season.year} field maps`,
    );
    // ("Four of the Season 2026 maps cost $35 or $50 per map.": never one price for maps the organiser prices;
    // then the frame, for the maps with a price only: "For the Season 2027 maps and these four Season 2026 maps")
    const counted = seasons.flatMap(({ season, amounts, priced, organiser }) =>
      organiser.length > 0 && priced > 0 ? [`${capital(numberWord(priced))} of the Season ${season.year} maps ${priced === 1 ? 'costs' : 'cost'} ${amounts} per map.`] : [],
    );
    const organiser = seasons.flatMap((season) => season.organiser);
    const frame = `a frame is ${FRAME_PRICE} more per map`;
    const framed = seasons.flatMap(({ season, priced, organiser }) =>
      priced === 0 ? [] : [organiser.length === 0 ? `the Season ${season.year} maps` : theseMaps(priced, `Season ${season.year} `)],
    );
    const rest =
      organiser.length === 0
        ? [`Each map comes with its game items, and ${frame}.`]
        : [...counted, ...(framed.length > 0 ? [`For ${andList(framed)}, ${frame}.`] : []), `The organiser gives ${organiserPrice(organiser)}.`, 'Each map comes with its game items.'];
    return [`Our field map shop sells ${andList(sells)}.`, ...rest, 'For an older map, email or call us.'].join(' ');
  },

  /** The block of /kits and /season/2027 (src/shop/ShopMapsTeaser.tsx), about the newest season's maps; its eyebrow is the page's. */
  teaser: {
    title: `Season ${NEWEST.year} field maps`,
    get lead(): string {
      return `${seasonLead(NEWEST)} Order them in our field map shop and send your order on WhatsApp.`;
    },
    /** one plain line per category (never a link) */
    category: (name: string, ageRange: string): string => `${name}, ${ageRange}`,
    button: 'Go to the field map shop',
  },
} as const;

/**
 * What a card says about its map, line by line: what the map is for, then its size, its game items
 * and its frame, each as far as the organiser has confirmed it. A detail that is not set gives only
 * what the organiser said: no size line, "The printed map with its game items." and "Frame
 * (optional): $15 more per map.". The frame line of a map at the organiser's price gives no amount.
 */
export function cardLines(map: Pick<ShopMap, 'forLine' | 'price' | 'size' | 'includes' | 'frameText'>, owner: string): string[] {
  return [
    map.forLine,
    ...(map.size ? [shopText.card.size(map.size)] : []),
    map.includes && map.includes.length > 0 ? shopText.card.includes(map.includes) : shopText.card.withItems,
    map.frameText ? shopText.card.frame(map.frameText, map.price) : shopText.card.frameOptional(map.price, owner),
  ];
}

/** A broken entry of the data: the build (/shop is prerendered) and the tests fail, never a visitor's page. */
function shopDataError(problem: string): never {
  throw new Error(`Field map shop: ${problem} (content/shop.ts).`);
}

/** Printable ASCII, from the space to the tilde: what the message is written in. */
const ASCII = /^[ -~]+$/;

/**
 * A map with its categories' facts. Throws when its season is not on sale, when a category is
 * missing, when its short name is not the end of its category's name in plain ASCII, when its title
 * is not plain ASCII, or when its picture is wrong: that fails the build (the page is prerendered)
 * and the tests, never a visitor's page.
 */
export function toShopMap(product: ShopProduct & { id: ShopProductId }): ShopMap {
  const season = shopSeason(product.season) ?? shopDataError(`the map "${product.id}" is of Season ${product.season}, which is not in shop.seasons`);
  const categories = product.categories.map(
    (slug) =>
      getCategory(String(season.year), slug) ??
      shopDataError(`the map "${product.id}" names the category "${slug}", which Season ${season.year} does not have in content/seasons.ts`),
  );
  const names = categories.map((category) => category.name);
  let name = mapName(names);
  if (product.name !== undefined) {
    if (categories.length !== 1) shopDataError(`the map "${product.id}" has a name, so it must have exactly one category`);
    const full = names[0];
    const dash = full.lastIndexOf(' — ');
    // after the last dash, the whole rest; with no dash, the whole name or its last whole words
    const fits = dash >= 0 ? product.name === full.slice(dash + 3) : full === product.name || full.endsWith(` ${product.name}`);
    if (!fits || !ASCII.test(product.name)) {
      shopDataError(`the name "${product.name}" of the map "${product.id}" must be the end of its category name "${full}" (after its dash, if it has one), in plain ASCII`);
    }
    name = product.name;
  }
  const title = mapTitle([name]); // `${name} field map`
  if (!ASCII.test(title)) shopDataError(`the title "${title}" is not plain ASCII: give the map a short name (the message is plain ASCII)`);
  let picture: ShopMap['picture'];
  if (product.picture !== undefined) {
    let src: string = product.picture;
    if (product.picture === 'mat') {
      const mats = [...new Set(categories.map((category) => category.simulator?.mat))];
      const mat = mats[0];
      if (mats.length !== 1 || !mat) shopDataError(`the categories of the map "${product.id}" must share one picture (their simulator.mat in content/seasons.ts)`);
      src = mat;
    }
    picture = { src, alt: shopText.card.alt(title) };
  }
  return {
    id: product.id,
    season: product.season,
    price: product.priceFromOrganiser ? null : (product.price ?? season.mapPrice),
    name,
    title,
    ...(picture ? { picture } : {}),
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

/**
 * The checks of the data above that the types cannot make. shopMaps() runs them on the data; the
 * tests run them on broken data. A failure throws "Field map shop: <problem> (content/shop.ts).".
 */
export function checkShopData(
  seasons: readonly ShopSeason[],
  framePrice: number,
  products: ReadonlyArray<{ id: string; season: number; price?: number; priceFromOrganiser?: boolean }>,
): void {
  const whole = (amount: number): boolean => Number.isInteger(amount) && amount > 0;
  if (seasons.length === 0) shopDataError('no season is on sale');
  if (!whole(framePrice)) shopDataError(`the frame price ${framePrice} is not a whole number of dollars above 0`);
  seasons.forEach((season, index) => {
    if (!whole(season.mapPrice)) shopDataError(`the map price ${season.mapPrice} of Season ${season.year} is not a whole number of dollars above 0`);
    if (index > 0 && season.year >= seasons[index - 1].year) shopDataError('the seasons must be newest first, each once');
    if (index > 0 && season.mapPrice >= seasons[0].mapPrice) {
      shopDataError(`Season ${season.year} is an older season: its map price must be below the map price of Season ${seasons[0].year}`);
    }
    if (!products.some((product) => product.season === season.year)) shopDataError(`Season ${season.year} has no map`);
  });
  const ids = new Set<string>();
  // (the place in `seasons` of the season of the map before: the cart, the order panel and the message keep the order
  // of the maps, so each season's maps come together, the newest season first, as on the page)
  let previous = 0;
  for (const product of products) {
    if (ids.has(product.id)) shopDataError(`the id "${product.id}" is used twice`);
    ids.add(product.id);
    const index = seasons.findIndex((season) => season.year === product.season);
    if (index < 0) shopDataError(`the map "${product.id}" is of Season ${product.season}, which is not in shop.seasons`);
    if (index < previous) shopDataError(`the map "${product.id}" comes after maps of an older season: list the maps of each season together, the newest season first`);
    previous = index;
    // (a map has its own price, or the organiser gives its price, or neither: never both)
    if (product.priceFromOrganiser && product.price !== undefined) shopDataError(`the map "${product.id}" has a price and priceFromOrganiser: it can have only one of the two`);
    if (product.price !== undefined && !whole(product.price)) shopDataError(`the price ${product.price} of the map "${product.id}" is not a whole number of dollars above 0`);
  }
}

let maps: ShopMap[] | null = null;

/** The maps with their categories' facts, in the order of shopProducts, once the data is checked. */
export function shopMaps(): ShopMap[] {
  if (maps) return maps;
  checkShopData(shop.seasons, shop.framePrice, shopProducts);
  const made = shopProducts.map((product: ShopProduct & { id: ShopProductId }) => toShopMap(product));
  const titles = made.map((map) => map.title);
  const twice = titles.find((title, index) => titles.indexOf(title) !== index);
  if (twice) shopDataError(`two maps have the title "${twice}"`);
  return (maps = made);
}

/** One map of the shop, by its id. */
export function shopMap(id: ShopProductId): ShopMap {
  const map = shopMaps().find((candidate) => candidate.id === id);
  if (!map) throw new Error(`Field map shop: no map "${id}".`);
  return map;
}

/** The maps of one season, in the shop order. */
export const seasonMaps = (year: number): ShopMap[] => shopMaps().filter((map) => map.season === year);
