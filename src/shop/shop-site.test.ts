/**
 * The field map shop on the website: the /shop page as the server sends it (the Season 2027 maps,
 * then the Season 2026 maps: Football at its own price, Code Courier and Signal Rise at the
 * organiser's price and so without any amount), the footer line, the blocks and links on /kits,
 * /season/2027, /season/2026, /contact and the home page, and rules about the sources (a static
 * page, no short WhatsApp link, the simulators never import the shop, the store only in client
 * islands, no price written out of the data). The menu and the sitemap are pinned in
 * src/simulator/ui/site-section.test.ts.
 *
 * Run with:  npm run test:shop
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { getSeason } from '../../content/seasons';
import { shopMap, shopMaps, toShopMap, type ShopMap } from '../../content/shop';
import { site } from '../../content/site';
import { Footer } from '../components/Footer';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fromRoot = (file: string): string => path.join(REPO_ROOT, file);

type Page = () => ReactElement;
type SeasonPageType = (props: { params: Promise<{ year: string }> }) => Promise<ReactElement>;

const count = (text: string, part: string): number => text.split(part).length - 1;
/** The opening tag of the first link to that address, with its text. */
const linkTo = (html: string, href: string): { tag: string; text: string } | null => {
  const match = new RegExp(`(<a [^>]*href="${href.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}"[^>]*>)([^<]*)`).exec(html);
  return match ? { tag: match[1], text: match[2] } : null;
};

async function shopPageHtml(): Promise<string> {
  const { default: ShopPage } = (await import('../app/shop/page')) as { default: Page };
  return renderToStaticMarkup(createElement(ShopPage));
}

/** The source files under a folder, never entering the folders that hold codes or private pictures. */
function sourceFiles(folder: string): string[] {
  const skipped = new Set(['member-codes', 'advanced-codes', 'codes', 'adv', 'private-gallery', 'node_modules']);
  const files: string[] = [];
  const walk = (relative: string): void => {
    for (const entry of readdirSync(fromRoot(relative), { withFileTypes: true })) {
      const name = `${relative}/${entry.name}`;
      if (entry.isDirectory()) {
        if (!skipped.has(entry.name) && !entry.name.startsWith('.')) walk(name);
      } else if (/\.(?:ts|tsx|mts|js|jsx|mjs)$/.test(entry.name) && !entry.name.includes('codes')) {
        files.push(name);
      }
    }
  };
  walk(folder);
  return files;
}

const TEST_FILE = /\.test\.[a-z]+$/;
/** What a file imports: the strings after `from` and in `import(...)`. */
const importsOf = (text: string): string[] => [...text.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|^import\s+)['"]([^'"]+)['"]/gm)].map((match) => match[1]);
/** The code without its comments (roughly: enough to tell a use from a mention). */
const withoutComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

test('footer: "Field map shop" comes right after "Training"', () => {
  const html = renderToStaticMarkup(createElement(Footer));
  const explore = /<nav aria-label="Footer">([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? '';
  const links = [...explore.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((match) => [match[2], match[1]]);
  const training = links.findIndex(([label]) => label === 'Training');
  assert.ok(training >= 0, 'Training is in the footer');
  assert.deepEqual(links[training + 1], ['Field map shop', '/shop']);
  assert.equal(links.filter(([, href]) => href === '/shop').length, 1);
});

test('/shop: the hero and its steps, the Season 2027 maps and the link to the Season 2026 maps, ten cards with all they say, the notice, the shell of "Your order" and the status region', async () => {
  const html = await shopPageHtml();
  const at = (part: string): number => html.indexOf(part);
  assert.match(html, /<h1[^>]*>Field map shop<\/h1>/);
  assert.ok(html.includes('>Seasons 2027 and 2026</p>'), 'the eyebrow');
  assert.ok(html.includes('Printed field maps of Seasons 2027 and 2026. Prices in US dollars.'), 'the lead');
  assert.ok(html.includes('<h2 class="sr-only">How to order</h2>'));
  // (the first step gives no frame price: the organiser gives the price of a frame on two of the maps)
  for (const step of [
    'Add the maps you need, each with its game items, with or without a frame.',
    'Send your order on WhatsApp.',
    'We confirm it, tell you how to pay and agree delivery or pick-up. You do not pay on this website.',
  ]) {
    assert.ok(html.includes(`<span>${step}</span>`), step);
  }
  // (no link in the hero: it would push the Season 2027 maps down)
  assert.ok(!html.slice(0, at('aria-labelledby="maps-heading"')).includes('#season-2026'), 'no link in the hero');

  // the Season 2027 maps, with the link to the Season 2026 maps on the line of their heading
  assert.ok(html.includes('<section aria-labelledby="maps-heading">'));
  assert.ok(html.includes('<h2 id="maps-heading" class="text-2xl text-ink-900 sm:text-3xl">Season 2027 maps</h2>'));
  const jump = at('<a href="#season-2026" class="inline-flex min-h-11 ');
  assert.ok(jump > at('id="maps-heading"') && jump < at('data-shop-card='), 'the link comes after the heading and before the first card');
  assert.match(html, /<a href="#season-2026" class="inline-flex min-h-11 [^"]*">See the Season 2026 maps<svg/);
  // (its focus outline is the shop's, as on the Add buttons next to it: brand-700 is 5.99:1 on the white page, where
  // the site's global outline, brand-500, is 2.76:1, below the 3:1 a focus outline needs)
  const jumpClasses = /<a href="#season-2026" class="([^"]*)">See the Season 2026 maps<svg/.exec(html)?.[1].split(' ') ?? [];
  for (const name of ['focus-visible:outline-2', 'focus-visible:outline-offset-2', 'focus-visible:outline-brand-700']) {
    assert.ok(jumpClasses.includes(name), `the link to the Season 2026 maps has ${name}`);
  }
  assert.ok(html.includes('<ul aria-labelledby="maps-heading"'));

  // the cards, in the shop order
  const titles = [...html.matchAll(/<h3[^>]*>([^<]+)<\/h3>/g)].map((match) => match[1]);
  assert.deepEqual(titles, [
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
  ]);
  assert.deepEqual(
    [...html.matchAll(/data-shop-card="([a-z0-9-]+)"/g)].map((match) => match[1]),
    shopMaps().map((map) => map.id),
  );
  // what the organiser said, and nothing unconfirmed: no size, no list of game items, no description of the frame
  assert.equal(count(html, '<p>The printed map with its game items.</p>'), 10);
  assert.equal(count(html, '<p>Frame (optional): $15 more per map.</p>'), 8);
  assert.equal(count(html, '<p>Frame (optional): MakeX Lebanon (the organiser) gives you the price of the map and of its frame.</p>'), 2);
  for (const unconfirmed of ['Printed map,', 'Includes:', ' × ', 'wooden', 'Frame (optional, ']) assert.ok(!html.includes(unconfirmed), unconfirmed);
  // the price line of each map: "... with a frame" never breaks across two lines; Football has its own price, and
  // the line of a map at the organiser's price is the organiser's words alone
  assert.equal(count(html, '>$60 per map</span><span class="text-base font-normal text-ink-600"> · <span class="whitespace-nowrap">$75 with a frame</span></span>'), 4);
  assert.equal(count(html, '>$35 per map</span><span class="text-base font-normal text-ink-600"> · <span class="whitespace-nowrap">$50 with a frame</span></span>'), 3);
  assert.equal(count(html, '>$50 per map</span><span class="text-base font-normal text-ink-600"> · <span class="whitespace-nowrap">$65 with a frame</span></span>'), 1);
  assert.equal(count(html, '<p><span class="text-lg font-semibold text-ink-900">Price from the organiser</span></p>'), 2);
  assert.equal(count(html, ' per map</span>'), 8, 'eight maps with a price');
  assert.equal(count(html, '>Add map $60</button>'), 4);
  assert.equal(count(html, '>Add map with frame $75</button>'), 4);
  assert.equal(count(html, '>Add map $35</button>'), 3);
  assert.equal(count(html, '>Add map with frame $50</button>'), 3);
  assert.equal(count(html, '>Add map $50</button>'), 1);
  assert.equal(count(html, '>Add map with frame $65</button>'), 1);
  assert.equal(count(html, '>Add map</button>'), 2);
  assert.equal(count(html, '>Add map with frame</button>'), 2);
  assert.ok(html.includes('aria-label="Add map $60: Fire Rescue field map, no frame"'));
  assert.ok(html.includes('aria-label="Add map with frame $75: Fire Chief field map"'));
  assert.ok(html.includes('aria-label="Add map $35: Locker Room field map, no frame"'));
  assert.ok(html.includes('aria-label="Add map with frame $50: Locker Room field map"'));
  assert.ok(html.includes('aria-label="Add map $50: Football field map, no frame"'));
  assert.ok(html.includes('aria-label="Add map with frame $65: Football field map"'));
  assert.ok(html.includes('aria-label="Add map: Code Courier field map, no frame, price from the organiser"'));
  assert.ok(html.includes('aria-label="Add map with frame: Signal Rise field map, price from the organiser"'));
  assert.ok(html.includes('<p>One field for Fire Rescue Junior and Fire Rescue Senior.</p>'));
  assert.equal(count(html, 'data-shop-feedback=""'), 10);

  // the pictures of the Season 2027 maps: their alt texts, lazy, never preloaded; the watermark over each, hidden from screen readers
  const images = [...html.matchAll(/<img [^>]*>/g)].map((match) => match[0]);
  assert.equal(images.length, 4);
  const alts = shopMaps().flatMap((map) => (map.picture ? [map.picture.alt] : []));
  assert.equal(alts.length, 4);
  for (const alt of alts) assert.ok(images.some((image) => image.includes(`alt="${alt}"`)), alt);
  for (const image of images) {
    assert.ok(image.includes('loading="lazy"'), 'lazy');
    assert.ok(image.includes('draggable="false"'));
    assert.ok(image.includes('sizes="20rem"'));
  }
  assert.ok(!/fetchpriority/i.test(html), 'no picture is preloaded');
  assert.ok(!/oncontextmenu|onContextMenu/i.test(html), 'no right-click blocking');
  assert.equal(count(html, `<span aria-hidden="true" class="pointer-events-none absolute inset-0`), 4);
  // the watermark in two tones, so that it shows on every mat: a light fill, with a thin dark halo that shows on white
  const marks = [...html.matchAll(/<span data-shop-watermark="" class="([^"]*)">© MakeX Lebanon<\/span>/g)].map((match) => match[1].split(' '));
  assert.equal(marks.length, 4);
  for (const classes of marks) {
    assert.ok(classes.some((name) => /^text-white\/\d+$/.test(name)), 'a light fill');
    const halo = classes.find((name) => name.startsWith('[text-shadow:'));
    assert.ok(halo && /rgb\(5_8_15\//.test(halo), `a dark halo (ink-950): ${halo}`);
  }

  // the part of the Season 2026 maps: its anchor, its heading (focused on arrival), its lead and its list
  assert.ok(
    html.includes(
      '<section id="season-2026" aria-labelledby="season-2026-heading" data-shop-season="2026" class="mt-12 border-t border-slate-200 pt-10">' +
        '<h2 id="season-2026-heading" tabindex="-1" class="text-2xl text-ink-900 sm:text-3xl">Season 2026 maps</h2>' +
        '<p class="mt-3 text-base leading-relaxed text-ink-600 text-pretty">The printed field maps of six Season 2026 missions, each with its game items. SportsWonderland, Smart Logistics and Locker Room: $35 per map. Football: $50 per map. For these four maps, a frame is $15 more per map. Code Courier and Signal Rise: price from the organiser, with or without a frame.</p>' +
        '<ul aria-labelledby="season-2026-heading"',
    ),
    'the part of the Season 2026 maps',
  );
  // after the Season 2027 maps, before the notice and "Your order"
  assert.ok(at('aria-labelledby="maps-heading"') < at('id="season-2026"'));
  assert.ok(at('id="season-2026"') < at('rights-heading'));
  assert.ok(at('rights-heading') < at('id="order"'));
  const part = html.slice(at('id="season-2026"'), at('rights-heading'));
  assert.deepEqual(
    [...part.matchAll(/data-shop-card="([a-z0-9-]+)"/g)].map((match) => match[1]),
    ['2026-sportswonderland', '2026-smart-logistics', '2026-locker-room', '2026-football', '2026-code-courier', '2026-signal-rise'],
  );
  for (const forLine of [
    'For the Capelli SportsWonderland category.',
    'For the Capelli Inspire — Smart Logistics category.',
    'For the Capelli Starter — Locker Room category.',
    'For the Capelli Sport — Football category.',
    'For the MakeX Inspire — Code Courier category.',
    'For the MakeX Starter — Signal Rise category.',
  ]) {
    assert.ok(part.includes(`<p>${forLine}</p>`), forLine);
  }
  // no picture and so no watermark; no word that would make the maps sound second-hand, damaged or limited
  for (const absent of ['<img', 'data-shop-watermark', '©']) assert.ok(!part.includes(absent), absent);
  const words = part.replace(/<[^>]+>/g, ' ');
  for (const word of ['second-hand', 'used', 'damaged', 'limited', 'stock', 'last', 'clearance', 'sale']) {
    assert.ok(!new RegExp(`\\b${word}\\b`, 'i').test(words), word);
  }
  for (const unconfirmed of ['Printed map,', 'Includes:', ' × ', 'wooden', 'Frame (optional, ']) assert.ok(!words.includes(unconfirmed), unconfirmed);

  // The prices of 2026-12-09, card by card (a card is its <li>, to the next card or the end of the list): every
  // amount a card shows, visible or in a label. Football: $50 and $65. Code Courier and Signal Rise: none at all,
  // no "$" and no digit, the organiser's words in the place of the price and in the labels of both buttons.
  const cardOf = (id: string): string => new RegExp(`<li data-shop-card="${id}"[\\s\\S]*?</li>`).exec(html)?.[0] ?? '';
  const amountsOf = (id: string): string[] => [...new Set(cardOf(id).match(/\$[\d,]+/g) ?? [])].sort();
  assert.deepEqual(amountsOf('fire-cadet'), ['$15', '$60', '$75']);
  for (const id of ['2026-sportswonderland', '2026-smart-logistics', '2026-locker-room']) assert.deepEqual(amountsOf(id), ['$15', '$35', '$50'], id);
  assert.deepEqual(amountsOf('2026-football'), ['$15', '$50', '$65']);
  assert.ok(cardOf('2026-football').includes('>$50 per map</span>') && cardOf('2026-football').includes('>$65 with a frame</span>'));
  for (const [id, title, ages] of [
    ['2026-code-courier', 'Code Courier field map', '8–12 years'],
    ['2026-signal-rise', 'Signal Rise field map', '10–13 years'],
  ]) {
    const card = cardOf(id);
    assert.ok(card.includes(`>${title}</h3>`), `${id}: its card`);
    assert.ok(!card.includes('$'), `${id}: no "$" in its card`);
    // (no number in its words or in its labels, but the ages of its badge)
    const said = [card.replace(/<[^>]+>/g, ' '), ...[...card.matchAll(/aria-label="([^"]*)"/g)].map((match) => match[1])].join(' ');
    assert.ok(said.includes(ages) && !/\d/.test(said.replace(ages, '')), `${id}: no number in its card: ${said}`);
    assert.ok(!/per map|with a frame/.test(said), `${id}: no price words`);
    assert.equal(count(card, 'rice from the organiser'), 3, `${id}: where the price stands, and in the labels of both buttons`);
    assert.ok(card.includes(`aria-label="Add map: ${title}, no frame, price from the organiser"`) && card.includes('>Add map</button>'), `${id}: Add map`);
    assert.ok(card.includes(`aria-label="Add map with frame: ${title}, price from the organiser"`) && card.includes('>Add map with frame</button>'), `${id}: Add map with frame`);
    assert.ok(card.includes('<p>Frame (optional): MakeX Lebanon (the organiser) gives you the price of the map and of its frame.</p>'), `${id}: the frame line`);
  }
  // no sentence of the page says "reduced price", gives one price for the six Season 2026 maps or a frame price for every map
  const pageWords = html.replace(/<[^>]+>/g, ' ');
  for (const absent of [/reduced/i, /from \$/, /Season 2026 missions: \$/, /A frame is \$15 more per map\.(?! Code Courier and Signal Rise: price from the organiser)/]) {
    assert.ok(!absent.test(pageWords), String(absent));
  }

  // the notice, under the maps and before "Your order", in the organiser's terms (copying or printing): one notice for
  // all ten maps, which MakeX Lebanon made and owns, Code Courier and Signal Rise included (the organiser, 2026-12-04)
  assert.match(html, /<h2 id="rights-heading"[^>]*>All rights reserved<\/h2>/);
  const rights = /<section aria-labelledby="rights-heading"[^>]*>([\s\S]*?)<\/section>/.exec(html)?.[1] ?? '';
  assert.deepEqual(
    rights.split(/<[^>]+>/).filter(Boolean),
    [
      'All rights reserved',
      `© ${new Date().getFullYear()} MakeX Lebanon. The field maps are protected by copyright. Copying, reproducing or printing a map, in whole or in part, is not allowed without written permission from MakeX Lebanon.`,
    ],
    'the heading and the notice, word for word, and nothing more',
  );
  // no other owner and no world season anywhere on the page; no © but the notice's and the watermarks'
  for (const absent of [/world.?season/i, /\bowner/i, /makeblock/i]) assert.ok(!absent.test(html), String(absent));
  assert.equal(count(html, '©'), 1 + marks.length, 'the © of the notice and of each watermark');
  assert.ok(html.indexOf('id="rights-heading"') < html.indexOf('id="order"'));

  // the shell of "Your order": its heading, the text without JavaScript (a tel: link, no wa.me), and nothing more yet
  assert.match(html, /<section id="order" aria-labelledby="order-heading" data-shop-order=""/);
  assert.match(html, /<h2 id="order-heading" tabindex="-1"[^>]*>Your order<\/h2>/);
  assert.ok(
    html.includes('This order form needs JavaScript. You can also order by phone or WhatsApp on <a href="tel:+96178859898"'),
    'the text without JavaScript',
  );
  assert.match(html, /<p role="status" data-shop-live="" class="sr-only"><\/p>/);
  assert.match(html, /<div data-shop-bar="hidden" hidden=""/);
  // what appears only in the browser, and what is gone
  for (const absent of ['wa.me', 'Your order is empty.', 'Your details', 'How ordering works', 'revealed soon', 'data-shop-lines', 'Choose your maps']) {
    assert.ok(!html.includes(absent), absent);
  }
});

test('a card: what the organiser said while a detail is not confirmed, the confirmed size, game items and frame once they are', async () => {
  const { ShopCard } = await import('./ShopCard');
  const draw = (map: ShopMap): string => {
    const html = renderToStaticMarkup(createElement('ul', null, createElement(ShopCard, { map })));
    // (the lines between the badges and the price)
    const lines = /<div class="mt-3 space-y-2 [^"]*">([\s\S]*?)<\/div>/.exec(html)?.[1] ?? '';
    return [...lines.matchAll(/<p>([^<]*)<\/p>/g)].map((match) => match[1]).join(' | ');
  };
  assert.equal(draw(shopMap('fire-fighter')), 'For the Fire Fighter category. | The printed map with its game items. | Frame (optional): $15 more per map.');
  const confirmed = toShopMap({
    id: 'fire-fighter',
    season: 2027,
    categories: ['fire-fighter'],
    picture: 'mat',
    size: '1.25 × 1.25 m',
    includes: ['5 cubes (4 red, 1 yellow)', '5 letter towers (M, A, K, E, X)'],
    frameText: 'the wooden border that goes around the map.',
  });
  assert.equal(
    draw(confirmed),
    'For the Fire Fighter category. | Printed map, 1.25 × 1.25 m | Includes: 5 cubes (4 red, 1 yellow) and 5 letter towers (M, A, K, E, X). | Frame (optional, $15 more per map): the wooden border that goes around the map.',
  );
  assert.equal(
    draw(toShopMap({ id: 'fire-chief', season: 2027, categories: ['fire-chief'], picture: 'mat', size: '1.5 × 1.5 m' })),
    'For the Fire Chief category. | Printed map, 1.5 × 1.5 m | The printed map with its game items. | Frame (optional): $15 more per map.',
  );
  // a Season 2026 card: no picture block and so no watermark; the price of its season
  assert.equal(draw(shopMap('2026-locker-room')), 'For the Capelli Starter — Locker Room category. | The printed map with its game items. | Frame (optional): $15 more per map.');
  const lockerRoom = renderToStaticMarkup(createElement('ul', null, createElement(ShopCard, { map: shopMap('2026-locker-room') })));
  for (const absent of ['<img', 'data-shop-watermark', '©']) assert.ok(!lockerRoom.includes(absent), absent);
  assert.ok(lockerRoom.includes('>$35 per map</span><span class="text-base font-normal text-ink-600"> · <span class="whitespace-nowrap">$50 with a frame</span></span>'));
  assert.ok(lockerRoom.includes('>Add map $35</button>') && lockerRoom.includes('>Add map with frame $50</button>'));
  // Football: its own price; a map at the organiser's price: the organiser's words, no second half of the price line
  // and no amount in any line
  const football = renderToStaticMarkup(createElement('ul', null, createElement(ShopCard, { map: shopMap('2026-football') })));
  assert.ok(football.includes('>$50 per map</span><span class="text-base font-normal text-ink-600"> · <span class="whitespace-nowrap">$65 with a frame</span></span>'));
  assert.ok(football.includes('>Add map $50</button>') && football.includes('>Add map with frame $65</button>'));
  assert.equal(draw(shopMap('2026-signal-rise')), 'For the MakeX Starter — Signal Rise category. | The printed map with its game items. | Frame (optional): MakeX Lebanon (the organiser) gives you the price of the map and of its frame.');
  const signalRise = renderToStaticMarkup(createElement('ul', null, createElement(ShopCard, { map: shopMap('2026-signal-rise') })));
  assert.ok(signalRise.includes('<p><span class="text-lg font-semibold text-ink-900">Price from the organiser</span></p>'), 'the price line');
  assert.ok(signalRise.includes('>Add map</button>') && signalRise.includes('>Add map with frame</button>'));
  for (const absent of ['$', ' · ', 'per map', 'whitespace-nowrap']) assert.ok(!signalRise.includes(absent), absent);
  // the same map with a price again (one line of data): its card is a priced card
  const priced = renderToStaticMarkup(
    createElement('ul', null, createElement(ShopCard, { map: toShopMap({ id: '2026-signal-rise', season: 2026, categories: ['signal-rise'], name: 'Signal Rise', price: 40 }) })),
  );
  // (its buttons take the map from the data by its id, so they are not looked at here)
  assert.ok(priced.includes('>$40 per map</span><span class="text-base font-normal text-ink-600"> · <span class="whitespace-nowrap">$55 with a frame</span></span>'));
  assert.ok(priced.includes('<p>Frame (optional): $15 more per map.</p>') && !priced.includes('<p>Frame (optional): the organiser'));
});

test('/shop: metadata with its own title, description, address and share card', async () => {
  const { metadata } = (await import('../app/shop/page')) as {
    metadata: { title: string; description: string; alternates: { canonical: string }; openGraph: { url: string; images: Array<{ url: string }> }; twitter: { images: Array<{ url: string }> } };
  };
  assert.equal(metadata.title, 'Field map shop');
  assert.equal(
    metadata.description,
    'Order the printed field maps of four Season 2027 missions at $60 per map and six Season 2026 missions, each with its game items, with or without a frame. Send your order on WhatsApp.',
  );
  // the same words on the share cards; no price for the six Season 2026 maps, and no frame price for every map
  const { openGraph, twitter } = metadata as unknown as { openGraph: { description: string }; twitter: { description: string } };
  assert.deepEqual([openGraph.description, twitter.description], [metadata.description, metadata.description]);
  assert.deepEqual(metadata.description.match(/\$\d+/g), ['$60']);
  assert.equal(metadata.alternates.canonical, '/shop');
  assert.equal(metadata.openGraph.url, '/shop');
  assert.equal(metadata.openGraph.images[0]?.url, '/opengraph-image');
  assert.equal(metadata.twitter.images[0]?.url, '/opengraph-image');
});

test('/kits: the Season 2027 maps first, then the categories, then the Season 2026 maps with the way to their part of the shop', async () => {
  const { default: KitsPage } = (await import('../app/kits/page')) as { default: Page };
  const html = renderToStaticMarkup(createElement(KitsPage));
  const teaser = html.indexOf('>Season 2027 field maps</h2>');
  assert.ok(teaser > 0 && teaser < html.indexOf('>What each category involves</h2>'), 'the block of the shop comes first');
  assert.ok(html.includes('The printed field maps of four Season 2027 missions: $60 per map with the game items, $15 more per map with a frame. Order them in our field map shop and send your order on WhatsApp.'));
  const shopLink = linkTo(html, '/shop');
  assert.equal(shopLink?.text, 'Go to the field map shop');
  assert.ok(shopLink?.tag.includes('bg-white text-ink-900'), 'the secondary button (not white on brand-500)');
  // the Season 2026 maps: what they cost (the four with a price, and the two at the organiser's price), one row per
  // map of the season (the shop sells the same six), and their part of the shop
  assert.ok(html.includes('>Season 2026 field maps</h2>'));
  assert.ok(
    html.includes(
      '>The six Season 2026 field maps are in our field map shop. The organiser gives the price of the Code Courier and Signal Rise maps, with or without a frame. The other four cost $35 or $50 per map with the game items, and $15 more per map with a frame.</p>',
    ),
  );
  assert.ok(!/reduced|: \$35 per map/.test(html), 'no reduced price, and no one price for the six maps');
  const maps = getSeason('2026')?.categories.filter((category) => category.hasMap) ?? [];
  assert.equal(maps.length, 6);
  assert.equal(count(html, '<td class="py-4 pr-4 font-medium text-ink-800">'), maps.length);
  const order = linkTo(html, '/shop#season-2026');
  assert.equal(order?.text, 'Order a Season 2026 map');
  assert.ok(order?.tag.includes('bg-brand-700'), 'white on brand-700 (not on brand-500)');
  assert.ok(!order?.tag.includes('target='), 'in the same tab');
  // no WhatsApp enquiry any more: the shop takes the order
  assert.ok(!html.includes('wa.me'), 'no WhatsApp link');
  assert.ok(!html.includes('Ask about'));
  assert.ok(html.includes('>Contact the organisers</a>'));
  assert.ok(!html.includes(site.contact.whatsapp), 'not the short link');
  assert.ok(!html.includes('Order on WhatsApp'));
  assert.ok(!html.includes('>Official field maps<'));
  // (the section comes from the older seasons on sale, not from the current season of content/seasons.ts)
  assert.ok(!withoutComments(readFileSync(fromRoot('src/app/kits/page.tsx'), 'utf8')).includes('currentSeason'));
});

test('/season/2027 shows the block of the shop (plain category lines, no links to category pages); /season/2026 keeps its list, which leads to its part of the shop', async () => {
  const { default: SeasonPage } = (await import('../app/season/[year]/page')) as { default: SeasonPageType };
  const html = renderToStaticMarkup(await SeasonPage({ params: Promise.resolve({ year: '2027' }) }));
  assert.ok(html.includes('>Season 2027 field maps</h2>'), 'the block');
  assert.equal(linkTo(html, '/shop')?.text, 'Go to the field map shop');
  assert.equal(linkTo(html, '/shop#season-2026'), null);
  assert.ok(!html.includes('Enquire about field maps'), 'no enquiry');
  assert.ok(!html.includes('>Official field maps<'), 'no table');
  const block = /<ul class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">([\s\S]*?)<\/ul>/.exec(html)?.[1] ?? '';
  assert.equal(count(block, 'data-shop-teaser='), 4);
  assert.ok(block.includes('<p>Fire Rescue Junior, 10–12 years</p>') && block.includes('<p>Fire Rescue Senior, 13–15 years</p>'), 'one line per category');
  assert.ok(!block.includes('<a '), 'no link in the block');
  // the introduction (the page's lead) says where the maps are, and where the beta version of the rules is
  const lead =
    'The categories are announced below. Their field maps are in our field map shop. ' +
    'The beta version of their rules is on each category page; the rules may still change.';
  assert.ok(getSeason('2027')?.intro.endsWith(lead));
  assert.ok(html.includes(lead), 'the lead');
  assert.ok(!html.includes('revealed soon'), 'no "revealed soon"');
  assert.ok(!html.includes('the rules will follow'), 'no "the rules will follow"');
  // the comment above the sentence says what it was - both times - and makes it no launch condition (no TO CONFIRM)
  const seasons = readFileSync(fromRoot('content/seasons.ts'), 'utf8');
  const sentence = seasons.indexOf("'The categories are announced below. Their field maps are in our field map shop. ' +");
  const comment = seasons.slice(seasons.lastIndexOf("' +", sentence), sentence);
  assert.ok(sentence > 0 && comment.includes('missions, fields and rules will be revealed soon'), comment);
  assert.ok(comment.replace(/\s+\/\/\s*/g, ' ').includes('"...; the rules will follow." until the beta version of the rules was published, on 9 December 2026'), comment);
  assert.ok(!comment.includes('TO CONFIRM'), comment);
  // (the sentence is said once: no other line of the file says the rules will follow)
  assert.equal(count(seasons, 'will follow'), 1);

  const past = renderToStaticMarkup(await SeasonPage({ params: Promise.resolve({ year: '2026' }) }));
  assert.ok(past.includes('>Official field maps</h2>'), 'the 2026 list');
  const rows = /<tbody>([\s\S]*?)<\/tbody>/.exec(past)?.[1] ?? '';
  assert.equal(count(rows, '<tr '), 6);
  assert.ok(
    past.includes(
      '>The six Season 2026 field maps are in our field map shop. The organiser gives the price of the Code Courier and Signal Rise maps, with or without a frame. The other four cost $35 or $50 per map with the game items, and $15 more per map with a frame.</p>',
    ),
  );
  assert.ok(!/reduced|: \$35 per map/.test(past), 'no reduced price, and no one price for the six maps');
  const order = linkTo(past, '/shop#season-2026');
  assert.equal(order?.text, 'Order a Season 2026 map');
  assert.ok(order?.tag.includes('bg-white text-ink-900'), 'the secondary button');
  assert.ok(!past.includes('Enquire about field maps'), 'the shop, not an enquiry');
  assert.ok(!past.includes('Season 2027 field maps'));
});

test('/contact and the home page lead to the shop', async () => {
  const { default: ContactPage } = (await import('../app/contact/page')) as { default: Page };
  const contact = renderToStaticMarkup(createElement(ContactPage));
  assert.ok(contact.includes('<h3 class="text-base text-ink-900">Order official field maps</h3>'));
  assert.ok(
    contact.includes(
      '>Our field map shop sells the Season 2027 field maps at $60 per map and the six Season 2026 field maps. Four of the Season 2026 maps cost $35 or $50 per map. For the Season 2027 maps and these four Season 2026 maps, a frame is $15 more per map. The organiser gives the price of the Code Courier and Signal Rise maps, with or without a frame. Each map comes with its game items. For an older map, email or call us.</p>',
    ),
  );
  assert.ok(!/reduced|the Season 2026 field maps at/.test(contact), 'no reduced price, and no one price for the six maps');
  assert.match(contact, /<a [^>]*href="\/shop"[^>]*>Go to the field map shop<svg/);
  assert.match(contact, /<a [^>]*href="\/shop#season-2026"[^>]*>Order a Season 2026 map<svg/);

  const home = readFileSync(fromRoot('src/app/page.tsx'), 'utf8').replace(/\s+/g, ' ');
  // (both never fetched ahead: prefetch.test.ts)
  const closing =
    /Get in touch to learn how your school can take part, or to arrange mentor training\. The official field maps are in our\{' '\} (?:\{\/\*[^]*?\*\/\} )?<Link href="\/shop" prefetch=\{false\} className="([^"]*)" ?> field map shop <\/Link> \./.exec(home);
  assert.ok(closing, 'the closing sentence links to the shop');
  assert.ok(closing[1].includes('underline') && closing[1].includes('focus-visible:outline-white'), closing[1]);
  assert.ok(home.includes('One city. One alarm. Five ways to answer the call. The field maps are on sale, and the beta version of the rules is out. Meet the categories.'));
  assert.match(home, /<Button href="\/shop" variant="ghost" prefetch=\{false\}> Field map shop <\/Button>/);
  assert.ok(!home.includes('revealed soon'));
  // the comment that says what the sentence was - both times - with no launch condition left in it
  assert.ok(home.includes('until the field map shop opened, this said that the missions, fields and rules were still to come'));
  assert.ok(home.includes('then, until the beta version of the rules was published on 9 December 2026, that the rules would follow'));
  // (no page text says any more that the rules are to come)
  assert.ok(!/rules will follow|rules are to come|For now, meet/.test(home));
  assert.ok(!/TO CONFIRM[^*]*field map/i.test(home), 'no launch condition');
});

test('sources: /shop is static; no page uses the short WhatsApp link; the simulators never import the shop; the store only in client islands', () => {
  const page = readFileSync(fromRoot('src/app/shop/page.tsx'), 'utf8');
  for (const dynamic of ['export const dynamic', 'cookies(', 'headers(', 'searchParams', 'connection(']) assert.ok(!page.includes(dynamic), dynamic);

  const files = sourceFiles('src');
  assert.ok(files.includes('src/app/shop/page.tsx') && files.includes('src/shop/cart.ts') && files.some((file) => file.startsWith('src/simulator/')));
  const texts = new Map(files.map((file) => [file, readFileSync(fromRoot(file), 'utf8')]));

  const shortLink = files.filter((file) => !TEST_FILE.test(file) && /\bcontact\.whatsapp\b/.test(withoutComments(texts.get(file) ?? '')));
  assert.deepEqual(shortLink, [], 'files that use site.contact.whatsapp');

  const shopImport = /(?:^|\/)content\/shop$|^@content\/shop$|(?:^|\/)shop\/|^@\/shop\//;
  const simulatorImports = files.filter((file) => file.startsWith('src/simulator/') && importsOf(texts.get(file) ?? '').some((specifier) => shopImport.test(specifier)));
  assert.deepEqual(simulatorImports, [], 'simulator files that import the shop');

  const storeUsers = files.filter((file) => !TEST_FILE.test(file) && importsOf(texts.get(file) ?? '').some((specifier) => /(?:^|\/)order-store$/.test(specifier)));
  assert.deepEqual(
    storeUsers.sort(),
    ['src/shop/AddButtons.tsx', 'src/shop/CardFeedback.tsx', 'src/shop/OrderDetails.tsx', 'src/shop/OrderLines.tsx', 'src/shop/PhoneBar.tsx'],
  );
  for (const file of storeUsers) assert.ok((texts.get(file) ?? '').startsWith("'use client';"), `${file} begins with 'use client'`);
  // the jump link and the focus on arrival: a client island that does not use the store
  assert.ok((texts.get('src/shop/JumpLink.tsx') ?? '').startsWith("'use client';"), "src/shop/JumpLink.tsx begins with 'use client'");
  for (const file of ['src/shop/ShopCard.tsx', 'src/shop/ShopMapsTeaser.tsx', 'src/shop/cart.ts', 'src/shop/order-store.ts']) {
    assert.ok(!(texts.get(file) ?? '').startsWith("'use client'"), `${file} is not a client island`);
  }

  // no price written out in the code: every price comes from the data of content/shop.ts
  const priced = [
    'content/shop.ts',
    ...files.filter((file) => file.startsWith('src/shop/') && !TEST_FILE.test(file)),
    'src/app/shop/page.tsx',
    'src/app/kits/page.tsx',
    'src/app/season/[year]/page.tsx',
    'src/app/contact/page.tsx',
  ];
  assert.ok(priced.includes('src/shop/cart.ts') && priced.includes('src/shop/JumpLink.tsx'));
  for (const file of priced) {
    const code = withoutComments(texts.get(file) ?? readFileSync(fromRoot(file), 'utf8'));
    assert.equal(/\$\d/.exec(code)?.[0], undefined, `${file}: a price written out`);
  }
});

test('sources: the root layout draws, once, the island that stops the smooth scroll on a link to a part of the shop; it imports React only', () => {
  // (what it stops shows only in a real browser: measured in Chromium at 1440 x 900 and 390 x 844; the island's
  // behaviour is tested in islands.test.ts)
  const layout = readFileSync(fromRoot('src/app/layout.tsx'), 'utf8');
  assert.ok(importsOf(layout).includes('@/shop/StopScrollOnShopLinks'), 'the layout imports it');
  assert.equal(count(withoutComments(layout), '<StopScrollOnShopLinks />'), 1, 'the layout draws it once');
  const island = readFileSync(fromRoot('src/shop/StopScrollOnShopLinks.tsx'), 'utf8');
  assert.ok(island.startsWith("'use client';"), 'a client island');
  // (it is on every page of the site: the shop's data, its store and its script stay on the shop)
  assert.deepEqual(importsOf(island), ['react']);
});

test('globals.css: "Your order" stays in view from 1024 x 576; on /shop the field with the focus stays below the sticky header', () => {
  // (what these rules do shows only in a real browser: measured in Chromium at 1280 x 595, 1366 x 613, 390 x 844,
  // 1024 x 768 and 1440 x 900; a window of 1280 x 595 is a laptop at 150 % scaling)
  const css = readFileSync(fromRoot('src/app/globals.css'), 'utf8');
  assert.match(css, /@media \(width >= 64rem\) and \(height >= 36rem\) \{\s*\[data-shop-order\] \{\s*position: sticky;/);
  assert.match(css, /\bhtml:has\(\[data-shop-order\]\) \{\s*scroll-padding-top: 6rem;\s*\}/);
  // (the jumps to #order and #details take their room from that padding alone: the margin of :target would add to it)
  assert.match(css, /\bhtml:has\(\[data-shop-order\]\) :target \{\s*scroll-margin-top: 0;\s*\}/);
});
