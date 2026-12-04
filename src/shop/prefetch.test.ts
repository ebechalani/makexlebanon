/**
 * No link to /shop is fetched ahead of a click (README, "The field map shop (/shop)"). Next.js
 * fetches the page behind a link as soon as the link is in view, and for /shop that also loads the
 * shop's script on the page that shows the link (through the menu: on every page). So every link
 * to /shop, or to a part of it such as /shop#season-2026, has prefetch={false}: the menu, the phone
 * menu and the footer through `shopLink` (content/site.ts), the teaser through `Button`, /kits,
 * /season/2026, /contact, and the home page. The link to the Season 2026 maps on /shop itself is a
 * plain in-page link (#season-2026), not a Next link: it fetches nothing.
 *
 * Next.js writes nothing of `prefetch` into the page, so these tests draw the pages with a stand-in
 * for next/link that writes the prop down (data-prefetch). Whether the browser really fetches
 * nothing ahead is checked in a browser, on a build.
 *
 * Run with:  npm run test:shop
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement, type Context, type ReactElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { isNavGroup, nav, shopLink } from '../../content/site';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const fromRoot = (file: string): string => path.join(REPO_ROOT, file);
const require = createRequire(import.meta.url);

type Page = () => ReactElement;

// ---- a stand-in for next/link

/** The module the site's files import Link from: its `default` is the component they draw. */
const linkModule = require('next/link') as { default: unknown };

/** An <a> that writes down the prefetch it was given: "false", "true", or "auto" (none given). */
function LinkWithPrefetch({ href, prefetch, children, ...rest }: { href: string | { pathname?: string }; prefetch?: boolean | null; children?: ReactNode }) {
  const written = prefetch === undefined || prefetch === null ? 'auto' : String(prefetch);
  return createElement('a', { ...rest, href: typeof href === 'string' ? href : href.pathname, 'data-prefetch': written }, children);
}

/** Draws with the stand-in in place of next/link, then puts the real one back. */
async function withLinkStandIn<T>(draw: () => T | Promise<T>): Promise<T> {
  const real = linkModule.default;
  linkModule.default = LinkWithPrefetch;
  try {
    return await draw();
  } finally {
    linkModule.default = real;
  }
}

/** Every link of the markup: its address, what it says, and its prefetch. */
function linksOf(html: string): Array<{ href: string; text: string; prefetch: string | null }> {
  return [...html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map((match) => ({
    href: /\bhref="([^"]*)"/.exec(match[1])?.[1] ?? '',
    text: match[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim(),
    prefetch: /\bdata-prefetch="([^"]*)"/.exec(match[1])?.[1] ?? null,
  }));
}

/** The links to /shop (or to a part of it) of the markup, each with its prefetch; fails when there is none, or when the stand-in was not used. */
function shopLinksOf(html: string, where: string): Array<{ text: string; prefetch: string | null }> {
  const links = linksOf(html);
  assert.ok(links.some((link) => link.prefetch !== null), `${where}: drawn with the stand-in for next/link`);
  const toShop = links.filter((link) => link.href === '/shop' || link.href.startsWith('/shop#')).map(({ text, prefetch }) => ({ text, prefetch }));
  assert.ok(toShop.length > 0, `${where}: a link to /shop`);
  return toShop;
}

/** usePathname() reads the page's address from this context, which Next fills on the website. */
const { PathnameContext } = require('next/dist/shared/lib/hooks-client-context.shared-runtime') as { PathnameContext: Context<string | null> };

// ---- the data and the two components that take `prefetch`

test('data: shopLink is never fetched ahead, and it is the line of the Training dropdown; no other line of the menu changes', () => {
  assert.deepEqual(shopLink, { label: 'Field map shop', href: '/shop', prefetch: false });
  const training = nav.find((item) => item.label === 'Training');
  assert.ok(training?.children?.includes(shopLink), 'the very object, so the menu, the phone menu and the footer take its prefetch');
  // (every other link of the menu, at every level, is fetched ahead as before: none sets prefetch)
  const everyLink: object[] = nav.flatMap((item) => [item, ...(item.children ?? []).flatMap((child) => [child, ...(isNavGroup(child) ? child.children : [])])]);
  assert.deepEqual(
    everyLink.filter((link) => 'prefetch' in link),
    [shopLink],
  );
});

test('Button: passes prefetch to its link, and gives none when it has none', async () => {
  const { Button } = await import('../components/ui');
  const html = await withLinkStandIn(() =>
    renderToStaticMarkup(
      createElement('div', null, createElement(Button, { href: '/shop', prefetch: false, children: 'Off' }), createElement(Button, { href: '/kits', children: 'Default' })),
    ),
  );
  assert.deepEqual(
    linksOf(html).map(({ href, text, prefetch }) => [href, text, prefetch]),
    [
      ['/shop', 'Off', 'false'],
      ['/kits', 'Default', 'auto'],
    ],
  );
});

// ---- the pages

test('the menu on a computer: "Field map shop" in the Training dropdown is never fetched ahead; the other lines are as before', async () => {
  const { Header } = await import('../components/Header');
  const html = await withLinkStandIn(() => renderToStaticMarkup(createElement(PathnameContext.Provider, { value: '/kits' }, createElement(Header))));
  assert.deepEqual(shopLinksOf(html, 'the menu'), [{ text: 'Field map shop', prefetch: 'false' }]);
  const links = linksOf(html);
  for (const href of ['/training', '/workshops', '/kits', '/contact']) {
    assert.ok(links.some((link) => link.href === href && link.prefetch === 'auto'), `${href} is fetched ahead as before`);
  }
});

test('the footer: "Field map shop", after Training, is never fetched ahead; the other lines are as before', async () => {
  const { Footer } = await import('../components/Footer');
  const html = await withLinkStandIn(() => renderToStaticMarkup(createElement(Footer)));
  assert.deepEqual(shopLinksOf(html, 'the footer'), [{ text: 'Field map shop', prefetch: 'false' }]);
  assert.ok(linksOf(html).some((link) => link.href === '/training' && link.prefetch === 'auto'));
});

test('/kits, /season/2027 (the teaser) and /contact: their links to /shop and to the Season 2026 maps are never fetched ahead', async () => {
  const { default: KitsPage } = (await import('../app/kits/page')) as { default: Page };
  const { ShopMapsTeaser } = await import('./ShopMapsTeaser');
  const { default: ContactPage } = (await import('../app/contact/page')) as { default: Page };
  const [kits, teaser, contact] = await withLinkStandIn(() => [
    renderToStaticMarkup(createElement(KitsPage)),
    // (the block of /season/2027 is this teaser: the season page itself also reads the photo folders)
    renderToStaticMarkup(createElement(ShopMapsTeaser, { eyebrow: 'Season 2027' })),
    renderToStaticMarkup(createElement(ContactPage)),
  ]);
  const both = [
    { text: 'Go to the field map shop', prefetch: 'false' },
    { text: 'Order a Season 2026 map', prefetch: 'false' },
  ];
  assert.deepEqual(shopLinksOf(kits, '/kits'), both);
  assert.deepEqual(shopLinksOf(teaser, 'the teaser'), [{ text: 'Go to the field map shop', prefetch: 'false' }]);
  assert.deepEqual(shopLinksOf(contact, '/contact'), both);
  const seasonPage = readFileSync(fromRoot('src/app/season/[year]/page.tsx'), 'utf8');
  assert.match(seasonPage, /<ShopMapsTeaser\b/, 'the season page draws the teaser');
});

test('the home page: its button and the link in its closing sentence are never fetched ahead', () => {
  // (read, not drawn: the home page reads the photo folders)
  const home = readFileSync(fromRoot('src/app/page.tsx'), 'utf8').replace(/\s+/g, ' ');
  const tags = [...home.matchAll(/<(?:Link|Button)\b[^>]*\bhref="\/shop"[^>]*>/g)].map((match) => match[0]);
  assert.equal(tags.length, 2, tags.join('\n'));
  for (const tag of tags) assert.ok(tag.includes('prefetch={false}'), tag);
});

test('the phone menu: "Field map shop" is never fetched ahead', async (t) => {
  const removeDom = withDom();
  if (!removeDom) {
    t.skip('jsdom is not installed');
    return;
  }
  try {
    await withLinkStandIn(async () => {
      // (imported once the document is there, as in the browser)
      const { act } = await import('react');
      const { createRoot } = await import('react-dom/client');
      const { Header } = await import('../components/Header');
      const root = createRoot(document.getElementById('root') as HTMLElement);
      await act(async () => root.render(createElement(PathnameContext.Provider, { value: '/kits' }, createElement(Header))));
      assert.equal(document.getElementById('mobile-nav'), null, 'closed');
      const toggle = document.querySelector<HTMLButtonElement>('button[aria-controls="mobile-nav"]');
      assert.ok(toggle, 'the button that opens the phone menu');
      await act(async () => toggle.click());
      const menu = document.getElementById('mobile-nav');
      assert.ok(menu, 'open');
      const html = menu.outerHTML;
      assert.deepEqual(shopLinksOf(html, 'the phone menu'), [{ text: 'Field map shop', prefetch: 'false' }]);
      assert.ok(linksOf(html).some((link) => link.href === '/kits' && link.prefetch === 'auto'), 'the line before it is as before');
      await act(async () => root.unmount());
    });
  } finally {
    removeDom();
  }
});

test('sources: every link to /shop, or to a part of it, written in a page or a component says prefetch={false}', () => {
  const files: string[] = [];
  const walk = (relative: string): void => {
    for (const entry of readdirSync(fromRoot(relative), { withFileTypes: true })) {
      const name = `${relative}/${entry.name}`;
      // (never into the simulators, nor the folders that hold codes)
      if (entry.isDirectory()) {
        if (!['simulator', 'member-codes', 'advanced-codes', 'codes', 'adv'].includes(entry.name)) walk(name);
      } else if (entry.name.endsWith('.tsx') && !entry.name.includes('.test.')) {
        files.push(name);
      }
    }
  };
  walk('src');
  const tags = files.flatMap((file) =>
    [
      ...readFileSync(fromRoot(file), 'utf8')
        .replace(/\s+/g, ' ')
        .matchAll(/<(?:Link|Button)\b[^>]*\bhref=(?:"\/shop[^"]*"|\{shopLink\.href\}|\{shopSectionHref\([^)]*\)\})[^>]*>/g),
    ].map((match) => `${file}: ${match[0]}`),
  );
  // the home page's two, the teaser's, and the links of /kits and /season/2026 to the Season 2026 maps (the menu, the
  // footer and /contact take shopLink's)
  assert.equal(tags.length, 5, tags.join('\n'));
  for (const tag of tags) assert.ok(tag.includes('prefetch={false}'), tag);
  assert.deepEqual(
    tags
      .filter((tag) => tag.includes('shopSectionHref('))
      .map((tag) => tag.slice(0, tag.indexOf(':')))
      .sort(),
    ['src/app/kits/page.tsx', 'src/app/season/[year]/page.tsx'],
  );
  // the link to the Season 2026 maps on /shop itself: a plain in-page link, never a Next link
  const jumpLink = readFileSync(fromRoot('src/shop/JumpLink.tsx'), 'utf8');
  assert.ok(!jumpLink.includes('next/link') && jumpLink.includes('<a href={`#${to}`}'), 'JumpLink draws a plain <a>');
});

/**
 * Give Node the few browser globals React needs to draw into a document. Returns the function that
 * takes them away again, or null without jsdom (it comes with blockly; nothing adds it to package.json).
 */
function withDom(): (() => void) | null {
  let JSDOM: new (html: string, options?: object) => { window: Record<string, unknown> & { close(): void } };
  try {
    ({ JSDOM } = require('jsdom') as { JSDOM: typeof JSDOM });
  } catch {
    return null;
  }
  const dom = new JSDOM('<!DOCTYPE html><div id="root"></div>', { pretendToBeVisual: true, url: 'http://localhost/kits' });
  const names = ['self', 'window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent',
    'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'IS_REACT_ACT_ENVIRONMENT']; // prettier-ignore
  const before = names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)] as const);
  for (const name of names) {
    const value = name === 'window' || name === 'self' ? dom.window : name === 'IS_REACT_ACT_ENVIRONMENT' ? true : dom.window[name];
    if (value !== undefined) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  return () => {
    for (const [name, descriptor] of before) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else delete (globalThis as Record<string, unknown>)[name];
    }
    dom.window.close();
  };
}
