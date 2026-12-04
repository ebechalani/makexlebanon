/**
 * The field map shop on the website: the /shop page as the server sends it, the footer line, the
 * blocks and links on /kits, /season/2027, /contact and the home page, and rules about the sources
 * (a static page, no short WhatsApp link, the simulators never import the shop, the store only in
 * client islands). The menu and the sitemap are pinned in src/simulator/ui/site-section.test.ts.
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
import { currentSeason, getSeason } from '../../content/seasons';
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

test('/shop: the hero and its steps, four cards with all they say, the notice, the shell of "Your order" and the status region', async () => {
  const html = await shopPageHtml();
  assert.match(html, /<h1[^>]*>Field map shop<\/h1>/);
  assert.ok(html.includes('>Season 2027</p>'), 'the eyebrow');
  assert.ok(html.includes('Printed field maps for four Season 2027 missions. Prices in US dollars.'), 'the lead');
  assert.ok(html.includes('<h2 class="sr-only">How to order</h2>'));
  for (const step of [
    'Add the maps you need: $60 per map with its game items, $15 more per map for a frame.',
    'Send your order on WhatsApp.',
    'We confirm it, tell you how to pay and agree delivery or pick-up. You do not pay on this website.',
  ]) {
    assert.ok(html.includes(`<span>${step}</span>`), step);
  }
  assert.match(html, /<h2 id="maps-heading"[^>]*>Choose your maps<\/h2>/);
  assert.ok(html.includes('<ul aria-labelledby="maps-heading"'));

  // the cards, in the shop order
  const titles = [...html.matchAll(/<h3[^>]*>([^<]+)<\/h3>/g)].map((match) => match[1]);
  assert.deepEqual(titles, ['Fire Cadet field map', 'Fire Fighter field map', 'Fire Rescue field map', 'Fire Chief field map']);
  assert.deepEqual(
    [...html.matchAll(/data-shop-card="([a-z-]+)"/g)].map((match) => match[1]),
    shopMaps().map((map) => map.id),
  );
  // what the organiser said, and nothing unconfirmed: no size, no list of game items, no description of the frame
  assert.equal(count(html, '<p>The printed map with its game items.</p>'), 4);
  assert.equal(count(html, '<p>Frame (optional): $15 more per map.</p>'), 4);
  for (const unconfirmed of ['Printed map,', 'Includes:', ' × ', 'wooden', 'Frame (optional, ']) assert.ok(!html.includes(unconfirmed), unconfirmed);
  // the price line: "$75 with a frame" never breaks across two lines
  assert.equal(count(html, '>$60 per map</span><span class="text-base font-normal text-ink-600"> · <span class="whitespace-nowrap">$75 with a frame</span></span>'), 4);
  assert.equal(count(html, '>Add map $60</button>'), 4);
  assert.equal(count(html, '>Add map with frame $75</button>'), 4);
  assert.ok(html.includes('aria-label="Add map $60: Fire Rescue field map, no frame"'));
  assert.ok(html.includes('aria-label="Add map with frame $75: Fire Chief field map"'));
  assert.ok(html.includes('<p>One field for Fire Rescue Junior and Fire Rescue Senior.</p>'));
  assert.equal(count(html, 'data-shop-feedback=""'), 4);

  // the pictures: their alt texts, lazy, never preloaded; the watermark over each, hidden from screen readers
  const images = [...html.matchAll(/<img [^>]*>/g)].map((match) => match[0]);
  assert.equal(images.length, 4);
  for (const map of shopMaps()) assert.ok(images.some((image) => image.includes(`alt="${map.alt}"`)), map.alt);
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

  // the notice, under the maps and before "Your order", in the organiser's terms (copying or printing)
  assert.match(html, /<h2 id="rights-heading"[^>]*>All rights reserved<\/h2>/);
  assert.ok(
    html.includes(
      `© ${new Date().getFullYear()} MakeX Lebanon. The field maps are protected by copyright. Copying, reproducing or printing a map, in whole or in part, is not allowed without written permission from MakeX Lebanon.`,
    ),
    'the notice',
  );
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
  for (const absent of ['wa.me', 'Your order is empty.', 'Your details', 'How ordering works', 'revealed soon', 'data-shop-lines']) {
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
    categories: ['fire-fighter'],
    size: '1.25 × 1.25 m',
    includes: ['5 cubes (4 red, 1 yellow)', '5 letter towers (M, A, K, E, X)'],
    frameText: 'the wooden border that goes around the map.',
  });
  assert.equal(
    draw(confirmed),
    'For the Fire Fighter category. | Printed map, 1.25 × 1.25 m | Includes: 5 cubes (4 red, 1 yellow) and 5 letter towers (M, A, K, E, X). | Frame (optional, $15 more per map): the wooden border that goes around the map.',
  );
  assert.equal(draw(toShopMap({ id: 'fire-chief', categories: ['fire-chief'], size: '1.5 × 1.5 m' })), 'For the Fire Chief category. | Printed map, 1.5 × 1.5 m | The printed map with its game items. | Frame (optional): $15 more per map.');
});

test('/shop: metadata with its own title, description, address and share card', async () => {
  const { metadata } = (await import('../app/shop/page')) as {
    metadata: { title: string; description: string; alternates: { canonical: string }; openGraph: { url: string; images: Array<{ url: string }> }; twitter: { images: Array<{ url: string }> } };
  };
  assert.equal(metadata.title, 'Field map shop');
  assert.equal(
    metadata.description,
    'Order the printed field maps of four Season 2027 missions (Fire Cadet, Fire Fighter, Fire Rescue and Fire Chief): $60 per map with the game items, $15 more per map with a frame. Send your order on WhatsApp.',
  );
  assert.equal(metadata.alternates.canonical, '/shop');
  assert.equal(metadata.openGraph.url, '/shop');
  assert.equal(metadata.openGraph.images[0]?.url, '/opengraph-image');
  assert.equal(metadata.twitter.images[0]?.url, '/opengraph-image');
});

test('/kits: the Season 2027 maps first, then the categories, then the Season 2026 maps with a WhatsApp enquiry', async () => {
  const { default: KitsPage } = (await import('../app/kits/page')) as { default: Page };
  const html = renderToStaticMarkup(createElement(KitsPage));
  const teaser = html.indexOf('>Season 2027 field maps</h2>');
  assert.ok(teaser > 0 && teaser < html.indexOf('>What each category involves</h2>'), 'the block of the shop comes first');
  assert.ok(html.includes('The printed field maps of four Season 2027 missions: $60 per map with the game items, $15 more per map with a frame. Order them in our field map shop and send your order on WhatsApp.'));
  const shopLink = linkTo(html, '/shop');
  assert.equal(shopLink?.text, 'Go to the field map shop');
  assert.ok(shopLink?.tag.includes('bg-white text-ink-900'), 'the secondary button (not white on brand-500)');
  // the 2026 list, renamed, with one row per map of that season
  assert.equal(currentSeason.year, 2026);
  assert.ok(html.includes('>Season 2026 field maps</h2>'));
  assert.ok(html.includes('Printed competition mats of the 2026 season, sold to participating schools and academies.'));
  const maps = currentSeason.categories.filter((category) => category.hasMap);
  assert.ok(maps.length > 0);
  assert.equal(count(html, '<td class="py-4 pr-4 font-medium text-ink-800">'), maps.length);
  // the enquiry: its text written in, on the click-to-chat link of the phone number
  const enquiry = linkTo(html, 'https://wa.me/96178859898?text=Hello%20MakeX%20Lebanon%2C%20I%20would%20like%20to%20ask%20about%20a%20Season%202026%20field%20map.');
  assert.equal(enquiry?.text, 'Ask about a 2026 map on WhatsApp');
  assert.ok(enquiry?.tag.includes('bg-brand-700') && enquiry.tag.includes('target="_blank"') && enquiry.tag.includes('rel="noopener noreferrer"'));
  assert.ok(!html.includes(site.contact.whatsapp) && !html.includes('wa.me/message'), 'not the short link');
  assert.ok(!html.includes('Order on WhatsApp'));
  assert.ok(!html.includes('>Official field maps<'));
});

test('/season/2027 shows the block of the shop (plain category lines, no links to category pages); /season/2026 keeps its list', async () => {
  const { default: SeasonPage } = (await import('../app/season/[year]/page')) as { default: SeasonPageType };
  const html = renderToStaticMarkup(await SeasonPage({ params: Promise.resolve({ year: '2027' }) }));
  assert.ok(html.includes('>Season 2027 field maps</h2>'), 'the block');
  assert.equal(linkTo(html, '/shop')?.text, 'Go to the field map shop');
  assert.ok(!html.includes('Enquire about field maps'), 'no enquiry');
  assert.ok(!html.includes('>Official field maps<'), 'no table');
  const block = /<ul class="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">([\s\S]*?)<\/ul>/.exec(html)?.[1] ?? '';
  assert.equal(count(block, 'data-shop-teaser='), 4);
  assert.ok(block.includes('<p>Fire Rescue Junior, 10–12 years</p>') && block.includes('<p>Fire Rescue Senior, 13–15 years</p>'), 'one line per category');
  assert.ok(!block.includes('<a '), 'no link in the block');
  // the introduction (the page's lead) says where the maps are
  assert.ok(getSeason('2027')?.intro.endsWith('The categories are announced below. Their field maps are in our field map shop; the rules will follow.'));
  assert.ok(html.includes('Their field maps are in our field map shop; the rules will follow.'), 'the lead');
  assert.ok(!html.includes('revealed soon'), 'no "revealed soon"');
  // the comment above the sentence says what it was, and makes it no launch condition (no TO CONFIRM)
  const seasons = readFileSync(fromRoot('content/seasons.ts'), 'utf8');
  const sentence = seasons.indexOf("'The categories are announced below. Their field maps are in our field map shop; the rules will follow.'");
  const comment = seasons.slice(seasons.lastIndexOf("' +", sentence), sentence);
  assert.ok(sentence > 0 && comment.includes('missions, fields and rules will be revealed soon'), comment);
  assert.ok(!comment.includes('TO CONFIRM'), comment);

  const past = renderToStaticMarkup(await SeasonPage({ params: Promise.resolve({ year: '2026' }) }));
  assert.ok(past.includes('>Official field maps</h2>') && past.includes('Enquire about field maps'), 'the 2026 list');
  const rows = /<tbody>([\s\S]*?)<\/tbody>/.exec(past)?.[1] ?? '';
  assert.equal(count(rows, '<tr '), 6);
  assert.ok(!past.includes('Season 2027 field maps'));
});

test('/contact and the home page lead to the shop', async () => {
  const { default: ContactPage } = (await import('../app/contact/page')) as { default: Page };
  const contact = renderToStaticMarkup(createElement(ContactPage));
  assert.ok(contact.includes('<h3 class="text-base text-ink-900">Order official field maps</h3>'));
  assert.ok(
    contact.includes('The Season 2027 field maps are in our field map shop: $60 per map with the game items, $15 more per map with a frame. For an older map, email or call us.'),
  );
  assert.match(contact, /<a [^>]*href="\/shop"[^>]*>Go to the field map shop<svg/);

  const home = readFileSync(fromRoot('src/app/page.tsx'), 'utf8').replace(/\s+/g, ' ');
  // (both never fetched ahead: prefetch.test.ts)
  const closing =
    /Get in touch to learn how your school can take part, or to arrange mentor training\. The official field maps are in our\{' '\} (?:\{\/\*[^]*?\*\/\} )?<Link href="\/shop" prefetch=\{false\} className="([^"]*)" ?> field map shop <\/Link> \./.exec(home);
  assert.ok(closing, 'the closing sentence links to the shop');
  assert.ok(closing[1].includes('underline') && closing[1].includes('focus-visible:outline-white'), closing[1]);
  assert.ok(home.includes('One city. One alarm. Five ways to answer the call. The field maps are on sale; the rules will follow. For now, meet the categories.'));
  assert.match(home, /<Button href="\/shop" variant="ghost" prefetch=\{false\}> Field map shop <\/Button>/);
  assert.ok(!home.includes('revealed soon'));
  // the comment that says what the sentence was, with no launch condition left in it
  assert.ok(home.includes('until the field map shop opened, this said that the missions, fields and rules were still to come'));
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
  for (const file of ['src/shop/ShopCard.tsx', 'src/shop/ShopMapsTeaser.tsx', 'src/shop/cart.ts', 'src/shop/order-store.ts']) {
    assert.ok(!(texts.get(file) ?? '').startsWith("'use client'"), `${file} is not a client island`);
  }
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
