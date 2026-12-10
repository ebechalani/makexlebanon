/**
 * The Simulator section of the website: the menu item and its dropdown, the one page /simulator with a part per
 * season, the pages of the games under /simulator/<game>, the title row above each game, the
 * old addresses under Training that send visitors on, the sitemap, and the Training page's card
 * that leads to the section.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createElement } from 'react';
import { renderToStaticMarkup, renderToString } from 'react-dom/server';
import ts from 'typescript';
import {
  getCategory,
  getSeason,
  missionSimulators,
  seasons,
  simulatorSeasons,
  simulatorTrack,
  trainingTracks,
  type MissionSimulator,
  type Season,
} from '../../../content/seasons';
import { isNavGroup, nav, simulatorMenu, site, type NavChild } from '../../../content/site';
import { simulatorCategories, standaloneCategories, type StandaloneCategory } from '../../../content/standalone';
import { SAMPLE_CATALOG as DRONE_CATALOG } from '../drone/sample-catalog';
import { fireFighterGame } from '../fire-fighter/game';
import { SAMPLE_CATALOG as FIGHTER_CATALOG } from '../fire-fighter/sample-catalog';
import { SAMPLE_CATALOG as FETE_CATALOG } from '../robot-en-fete/sample-catalog';
import { logistiqueGame } from '../logistique-intelligente/game';
import { SAMPLE_CATALOG as LOGISTIQUE_CATALOG } from '../logistique-intelligente/sample-catalog';
import { fireRescueGame } from '../fire-rescue/game';
import { GAME_OF_AN_UNNAMED_ANSWER } from './member-unlock';
import { TitleBar } from './TitleBar';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const fromRoot = (file: string): string => path.join(REPO_ROOT, file);

/** The old address of the list and of the three games of before, under Training. (Locker Room came later and never had one.) */
const OLD = '/training/simulator';

/** Every simulator in content/seasons.ts: of a category, or of a mission. */
const SIMULATOR_HREFS = [
  ...seasons.flatMap((season) => season.categories.flatMap((category) => (category.simulator ? [category.simulator] : []))),
  ...missionSimulators,
].map((simulator) => ({ href: simulator.href, mat: simulator.mat }));

test('menu: "Simulator" links to /simulator, between Training and Videos; Training no longer lists the simulators', () => {
  const labels = nav.map((item) => item.label);
  assert.deepEqual(labels, ['Home', 'Seasons', 'Competitions', 'Gallery', 'Training', 'Simulator', 'Videos', 'Contact']);
  const simulator = nav.find((item) => item.label === 'Simulator');
  assert.equal(simulator?.href, '/simulator');
  const training = nav.find((item) => item.label === 'Training');
  // (and the field map shop, which has no item of its own: README, "If you change the site header")
  assert.deepEqual(
    training?.children?.map((child) => child.href),
    ['/training', '/workshops', '/kits', '/shop'],
  );
  // (no line of the menu leads to a simulator but "Simulator" and its dropdown)
  for (const item of nav) {
    if (item === simulator) continue;
    for (const link of [item, ...(item.children ?? [])]) {
      assert.ok(!link.href.startsWith('/simulator') && !/simulator/i.test(link.label), link.label);
    }
  }
});

/** The Simulator page, drawn as the server sends it. */
async function simulatorPageHtml(): Promise<string> {
  const { default: SimulatorPage } = (await import('../../app/simulator/page')) as { default: () => Parameters<typeof renderToStaticMarkup>[0] };
  return renderToStaticMarkup(createElement(SimulatorPage));
}

/** Every link of a dropdown, in the order of the menu: a group's row, then its lines. */
function linksOf(children: NavChild[]): Array<{ label: string; href: string }> {
  return children.flatMap((child) => (isNavGroup(child) ? [{ label: child.label, href: child.href }, ...child.children] : [child]));
}

test('menu: the dropdown of "Simulator" is the Simulator page, then a group per part of that page, in its order - Season 2027, Season 2026, Robot en fête 2027 - each with its simulators by their name', () => {
  const simulator = nav.find((item) => item.label === 'Simulator');
  assert.deepEqual(simulator?.children, [
    { label: 'All simulators', href: '/simulator' },
    {
      label: 'Season 2027',
      href: '/simulator#season-2027',
      description: '6 simulators',
      children: [
        { label: 'Fire Cadet', href: '/simulator/fire-cadet' },
        { label: 'Fire Fighter', href: '/simulator/fire-fighter' },
        { label: 'Fire Rescue Junior', href: '/simulator/fire-rescue-junior' },
        { label: 'Fire Rescue Senior', href: '/simulator/fire-rescue-senior' },
        { label: 'Fire Chief', href: '/simulator/fire-chief' },
        { label: 'Drone', href: '/simulator/drone' },
      ],
    },
    {
      label: 'Season 2026',
      href: '/simulator#season-2026',
      description: '2 simulators',
      children: [
        { label: 'Locker Room', href: '/simulator/locker-room' },
        { label: 'Warehouse Sort', href: '/simulator/warehouse-sort' },
      ],
    },
    // (after the seasons, the category of its own, content/standalone.ts: its name and its simulators', all French, and it says so;
    // what the row holds, for a screen reader, is in the menu's English)
    {
      label: 'Robot en fête 2027',
      href: '/simulator#category-robot-en-fete',
      lang: 'fr',
      description: '2 simulators',
      children: [
        { label: 'Tri d’entrepôt', href: '/simulator/tri-entrepot' },
        { label: 'Logistique intelligente', href: '/simulator/logistique-intelligente' },
      ],
    },
  ]);
  // the same parts as /simulator, in the same order, and in each the same simulators as its cards, in the same order:
  // the seasons' first, the newest first, then the categories of their own
  const groups = (simulator?.children ?? []).filter(isNavGroup);
  assert.deepEqual(
    groups.map((group) => [group.label, group.children.map((link) => link.href)]),
    [
      ...simulatorSeasons().map((section) => [`Season ${section.year}`, section.simulators.map((card) => card.href)]),
      ...standaloneCategories.map((category) => [category.name, category.simulators.map((card) => card.href)]),
    ],
  );
  const years = groups.flatMap((group) => /^Season (\d+)$/.exec(group.label)?.[1] ?? []).map(Number);
  assert.deepEqual(years, [2027, 2026]);
  assert.deepEqual(years, [...years].sort((a, b) => b - a), 'the newest season first');
  // (built from the season data, not typed by hand)
  assert.deepEqual(simulator?.children, simulatorMenu());
  // "All simulators" first, and only there: every other line is a group; a line of a group is the simulator's name
  // alone, without its season or its category (the group says it)
  assert.deepEqual(simulator?.children?.[0], { label: 'All simulators', href: '/simulator' });
  assert.equal(groups.length, (simulator?.children?.length ?? 0) - 1);
  for (const group of groups) {
    for (const link of group.children) assert.ok(!/ — |Season|Robot en fête/.test(link.label), link.label);
  }
  // only the French group has a language of its own
  assert.deepEqual(groups.filter((group) => 'lang' in group).map((group) => [group.label, group.lang]), [['Robot en fête 2027', 'fr']]);
  // each group says how many simulators it holds (its row's description, for a screen reader)
  for (const group of groups) assert.equal(group.description, `${group.children.length} simulator${group.children.length === 1 ? '' : 's'}`, group.label);
  // (the dropdown of "Simulator" is now as wide as the others: no line of it is long any more)
  assert.ok(!('childrenOnOneLine' in (simulator ?? {})));
});

test('menu: each group of the Simulator dropdown leads to its part of the Simulator page - an id of that page, in the order of its parts', async () => {
  const html = await simulatorPageHtml();
  // the parts of the page, by the id of their heading, in their order (the box about the codes above them is no part:
  // no group leads to it)
  const headings = [...html.matchAll(/<h2 id="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(headings[0], 'simulator-code-heading');
  const ids = headings.slice(1);
  assert.deepEqual(ids, ['season-2027', 'season-2026', 'category-robot-en-fete']);
  const groups = simulatorMenu().filter(isNavGroup);
  assert.deepEqual(
    groups.map((group) => group.href),
    ids.map((id) => `/simulator#${id}`),
  );
  for (const group of groups) {
    const id = group.href.split('#')[1];
    // the heading of the part is the group's name, and the part holds the cards of the group's simulators
    const heading = new RegExp(`<h2 id="${id}" class="[^"]*">([^<]+)</h2>`).exec(html);
    assert.equal(heading?.[1], group.label, id);
    const part = html.slice(html.indexOf(`<section aria-labelledby="${id}"`), html.indexOf('</section>', html.indexOf(`id="${id}"`)));
    assert.deepEqual([...part.matchAll(/<a aria-label="[^"]*"[^>]*href="([^"]+)"/g)].map((match) => match[1]), group.children.map((link) => link.href), id);
    // (the heading keeps the height of the sticky header above it, when the page scrolls to it)
    assert.match(heading?.[0] ?? '', /class="scroll-mt-24 /);
  }
});

test('menu: a simulator, a season or a category added later appears in the dropdown by itself, in its place; one without a simulator has no group, and no part on the Simulator page either', () => {
  const withSummary = { summary: 'Two sentences.', mat: '/simulator/new/mat.webp' };
  const added: Season[] = seasons.map((season) =>
    season.year === 2025
      ? { ...season, categories: season.categories.map((category, i) => (i === 0 ? { ...category, simulator: { href: '/simulator/new', ...withSummary } } : category)) }
      : season,
  );
  const first2025 = seasons.find((season) => season.year === 2025)?.categories[0].name;
  assert.ok(first2025);
  const missions: MissionSimulator[] = [
    ...missionSimulators,
    { name: 'Later Mission', season: 2027, label: 'Level', event: 'Local event', href: '/simulator/later', ...withSummary },
  ];
  const season2027 = {
    label: 'Season 2027',
    href: '/simulator#season-2027',
    description: '6 simulators',
    children: [
      { label: 'Fire Cadet', href: '/simulator/fire-cadet' },
      { label: 'Fire Fighter', href: '/simulator/fire-fighter' },
      { label: 'Fire Rescue Junior', href: '/simulator/fire-rescue-junior' },
      { label: 'Fire Rescue Senior', href: '/simulator/fire-rescue-senior' },
      { label: 'Fire Chief', href: '/simulator/fire-chief' },
      { label: 'Drone', href: '/simulator/drone' },
    ],
  };
  const season2026 = {
    label: 'Season 2026',
    href: '/simulator#season-2026',
    description: '2 simulators',
    children: [
      { label: 'Locker Room', href: '/simulator/locker-room' },
      { label: 'Warehouse Sort', href: '/simulator/warehouse-sort' },
    ],
  };
  const robotEnFete = {
    label: 'Robot en fête 2027',
    href: '/simulator#category-robot-en-fete',
    lang: 'fr',
    description: '2 simulators',
    children: [
      { label: 'Tri d’entrepôt', href: '/simulator/tri-entrepot' },
      { label: 'Logistique intelligente', href: '/simulator/logistique-intelligente' },
    ],
  };
  // a simulator of an older season gets a group of its own, after the newer ones; a mission added to a season, its line at the end of its group
  assert.deepEqual(simulatorMenu(simulatorSeasons(added, missions)), [
    { label: 'All simulators', href: '/simulator' },
    { ...season2027, description: '7 simulators', children: [...season2027.children, { label: 'Later Mission', href: '/simulator/later' }] },
    season2026,
    { label: 'Season 2025', href: '/simulator#season-2025', description: '1 simulator', children: [{ label: first2025, href: '/simulator/new' }] },
    // (the category of its own stays at the end, after every season)
    robotEnFete,
  ]);
  // a newer season with a simulator comes first
  const template = seasons.find((season) => season.year === 2027);
  assert.ok(template);
  const season2028: Season = {
    ...template,
    year: 2028,
    slug: '2028',
    categories: [{ ...template.categories[0], slug: 'next-one', name: 'Next One', simulator: { href: '/simulator/next-one', ...withSummary } }],
  };
  assert.deepEqual(simulatorMenu(simulatorSeasons([...seasons, season2028], missionSimulators)).slice(0, 3), [
    { label: 'All simulators', href: '/simulator' },
    { label: 'Season 2028', href: '/simulator#season-2028', description: '1 simulator', children: [{ label: 'Next One', href: '/simulator/next-one' }] },
    season2027,
  ]);
  // no simulator at all: only the Simulator page; no season but the category of its own: its group alone
  assert.deepEqual(simulatorMenu([], []), [{ label: 'All simulators', href: '/simulator' }]);
  assert.deepEqual(simulatorMenu([]), [{ label: 'All simulators', href: '/simulator' }, robotEnFete]);
  // a third simulator of the category gets its line after the other two, by itself (as « Logistique intelligente » got its
  // own after « Tri d’entrepôt »)
  const [fete] = standaloneCategories;
  const later = { ...fete.simulators[0], name: 'Plus tard', href: '/simulator/plus-tard' };
  assert.deepEqual(simulatorMenu([], [{ ...fete, simulators: [...fete.simulators, later] }]), [
    { label: 'All simulators', href: '/simulator' },
    { ...robotEnFete, description: '3 simulators', children: [...robotEnFete.children, { label: 'Plus tard', href: '/simulator/plus-tard' }] },
  ]);
  // ... and one simulator alone says so in the singular
  assert.deepEqual(simulatorMenu([], [{ ...fete, simulators: [fete.simulators[0]] }]), [
    { label: 'All simulators', href: '/simulator' },
    { ...robotEnFete, description: '1 simulator', children: [robotEnFete.children[0]] },
  ]);
  // a second category of its own gets its group after the first; a category without a simulator gets none
  const other: StandaloneCategory = { ...fete, slug: 'autre-fete', name: 'Autre fête', simulators: [later] };
  const empty: StandaloneCategory = { ...fete, slug: 'vide', name: 'Vide', simulators: [] };
  assert.deepEqual(simulatorMenu(simulatorSeasons(), [...standaloneCategories, empty, other]).slice(3), [
    robotEnFete,
    { label: 'Autre fête', href: '/simulator#category-autre-fete', lang: 'fr', description: '1 simulator', children: [{ label: 'Plus tard', href: '/simulator/plus-tard' }] },
  ]);
  // ... by the same rule as the Simulator page, which has no part for it either (simulatorCategories(), content/standalone.ts)
  assert.deepEqual(simulatorCategories([...standaloneCategories, empty, other]).map((category) => category.slug), ['robot-en-fete', 'autre-fete']);
  assert.deepEqual(simulatorCategories(), standaloneCategories);
  const page = readFileSync(fromRoot('src/app/simulator/page.tsx'), 'utf8');
  assert.match(page, /\{simulatorCategories\(\)\.map\(\(category\) => \(\s*<section key=\{category\.slug\}/);
  assert.ok(!page.includes('standaloneCategories'), 'the page takes its categories from simulatorCategories() only');
  assert.match(readFileSync(fromRoot('content/site.ts'), 'utf8'), /\.\.\.simulatorCategories\(standalone\)\.map\(/);
});

test('menu: a category with a long name can give the dropdown a shorter one (menuName); the Simulator page keeps the full name', () => {
  const locker = simulatorSeasons()
    .flatMap((section) => section.simulators)
    .find((card) => card.href === '/simulator/locker-room');
  assert.equal(locker?.name, 'Capelli Starter — Locker Room');
  assert.equal(locker?.menuName, 'Locker Room');
  // only Locker Room has one: the other cards carry no menuName at all
  assert.deepEqual(
    simulatorSeasons()
      .flatMap((section) => section.simulators)
      .filter((card) => 'menuName' in card)
      .map((card) => card.href),
    ['/simulator/locker-room'],
  );
  // in the menu: "Locker Room" in the group of Season 2026; every other line is the simulator's name as the page shows it
  const lines = simulatorMenu()
    .filter(isNavGroup)
    .flatMap((group) => group.children);
  assert.deepEqual(lines.find((link) => link.href === '/simulator/locker-room'), { label: 'Locker Room', href: '/simulator/locker-room' });
  const names = new Map([
    ...simulatorSeasons().flatMap((section) => section.simulators.map((card) => [card.href, card.menuName ?? card.name] as const)),
    ...standaloneCategories.flatMap((category) => category.simulators.map((card) => [card.href, card.name] as const)),
  ]);
  for (const link of lines) assert.equal(link.label, names.get(link.href), link.href);
});

test('menu: every line of the Simulator dropdown opens a page of the website (a group: its part of the Simulator page)', async () => {
  const simulator = nav.find((item) => item.label === 'Simulator');
  assert.ok(simulator?.children?.length);
  const html = await simulatorPageHtml();
  const links = linksOf(simulator.children);
  // ("All simulators", three group rows, and their 6 + 2 + 2 simulators)
  assert.equal(links.length, 14);
  for (const { href } of links) {
    const [address, id] = href.split('#');
    const page = `src/app${address}/page.tsx`;
    assert.ok(existsSync(fromRoot(page)), `${href}: ${page}`);
    if (id !== undefined) {
      assert.equal(address, '/simulator', href);
      assert.ok(html.includes(` id="${id}"`), `${href}: an id of the Simulator page`);
    }
  }
});

test('README: the Simulator menu and the Simulator page as they are - a group per part of the page, the newest season first; no line "<name> — Season <year>" any more', () => {
  const readme = readFileSync(fromRoot('README.md'), 'utf8').replace(/\s+/g, ' ');
  for (const part of [
    'with one part per season, the newest first — "Season 2027", then "Season 2026"',
    'then one **group** per part of the page, in its order — "Season 2027", "Season 2026", then "Robot en fête 2027" — each holding its simulators by their name only',
    'below 1536 px the list opens to the **left** of the dropdown',
    'a button per group (`aria-expanded`, `aria-controls`, a chevron)',
    'The row is a link too, to its part of the Simulator page (`/simulator#season-2027`',
    '("Seasons 2027 · 2026")',
    // the page's description is written by hand: it does not follow the data
    "the menu and the Training card take this order from it; the page's description, written by hand in `src/app/simulator/page.tsx`, lists them in the same order and must be edited when a simulator is added",
    // a category without a simulator: no part and no group (one rule, simulatorCategories())
    'if it has a simulator: `simulatorCategories()`, which the menu takes too, so a category without one has neither a part nor a group',
    'Each group also says how many simulators it holds ("6 simulators")',
    // the computer: the aim, the keyboard both ways, Escape, and the dropdown that closes once clicked
    "the group's **aim**, a see-through triangle from where the pointer last was on the row to the edge of the list",
    'and Shift+Tab goes back the same way, through the lines of the group above',
    'Escape, with the focus or the pointer on the item, closes the dropdown',
    'this dropdown closes at once: it stays closed until the pointer leaves the item',
    'a small chevron (pointing right, as in the menus of a computer; none on a screen without hover)',
  ]) {
    assert.ok(readme.includes(part), part);
  }
  for (const old of ["the menu, the Training card and the page's description follow it", 'and the chevron points to that side']) assert.ok(!readme.includes(old), old);
  // (the lines of the dropdown of before, and its width)
  assert.ok(!/ — Season 20\d\d"/.test(readme), 'no line "<name> — Season <year>"');
  for (const old of ['max-w-sm', '"Season 2026", then "Season 2027"', 'childrenOnOneLine', 'menuLabel']) assert.ok(!readme.includes(old), old);
});

test('menu: the other items and their dropdowns are as before (Training also leads to the field map shop)', () => {
  assert.deepEqual(
    nav.filter((item) => item.label !== 'Simulator'),
    [
      { label: 'Home', href: '/' },
      {
        label: 'Seasons',
        href: '/season/2026',
        children: [
          { label: 'Season 2027 — Fire Rescue ✨', href: '/season/2027' },
          { label: 'Season 2026 — Capelli Sport', href: '/season/2026' },
        ],
      },
      {
        label: 'Competitions',
        href: '/competitions',
        children: [
          { label: 'National', href: '/competitions/national' },
          { label: 'International', href: '/competitions/international' },
        ],
      },
      { label: 'Gallery', href: '/gallery' },
      {
        label: 'Training',
        href: '/training',
        children: [
          { label: 'Training & hints', href: '/training' },
          { label: 'Workshops & events', href: '/workshops' },
          { label: 'Competition kits', href: '/kits' },
          // (never fetched ahead: src/shop/prefetch.test.ts)
          { label: 'Field map shop', href: '/shop', prefetch: false },
        ],
      },
      { label: 'Videos', href: '/media' },
      { label: 'Contact', href: '/contact' },
    ],
  );
});

test('menu: content/seasons.ts imports nothing, so content/site.ts can take the simulators from it without an import cycle', () => {
  // (the menu is drawn by a client component: what content/site.ts imports goes to every visitor's
  // browser, so it takes plain data only. preProcessFile lists imports, re-exports, require() and import().)
  const importsOf = (file: string): string[] =>
    ts.preProcessFile(readFileSync(fromRoot(file), 'utf8'), true, true).importedFiles.map((imported) => imported.fileName);
  assert.deepEqual(importsOf('content/seasons.ts'), []);
  // (and the categories of their own, outside every season, are plain data too: content/seasons.ts does not know them)
  assert.deepEqual(importsOf('content/standalone.ts'), []);
  assert.deepEqual(importsOf('content/site.ts'), ['./seasons', './standalone']);
});

/**
 * Give Node the few browser globals React needs to draw into a document. Returns the function that
 * takes them away again (the other tests of this file run without them), or null without jsdom.
 */
function withDom(): (() => void) | null {
  let JSDOM: new (html: string, options?: object) => { window: Record<string, unknown> & { close(): void } };
  try {
    ({ JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: typeof JSDOM });
  } catch {
    return null;
  }
  const dom = new JSDOM('<!DOCTYPE html><div id="root"></div>', { pretendToBeVisual: true, url: 'http://localhost/contact' });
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

/** Draws the Header into the document of withDom(), at the given address; returns how to draw it again elsewhere, and to take it away. */
async function drawHeader(pathname: string): Promise<{ moveTo: (pathname: string) => Promise<void>; remove: () => Promise<void> }> {
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  // (usePathname() reads the page's address from this context, which Next fills on the website)
  const { PathnameContext } = createRequire(import.meta.url)('next/dist/shared/lib/hooks-client-context.shared-runtime') as {
    PathnameContext: import('react').Context<string | null>;
  };
  const { Header } = await import('../../components/Header');
  const root = createRoot(document.getElementById('root') as HTMLElement);
  // (a link here would lead jsdom to a page it cannot open: the click only does what the menu does)
  const stay = (event: Event) => event.preventDefault();
  window.addEventListener('click', stay);
  const moveTo = (to: string) => act(async () => root.render(createElement(PathnameContext.Provider, { value: to }, createElement(Header))));
  await moveTo(pathname);
  return {
    moveTo,
    remove: async () => {
      window.removeEventListener('click', stay);
      await act(async () => root.unmount());
    },
  };
}

/** What has the focus, in words: a failed assert.equal on the elements themselves would print all of jsdom. */
function focused(): string {
  const element = document.activeElement;
  return element === document.body ? 'the page' : `${element?.tagName} ${element?.textContent}`;
}

test('menu on a computer: a line picked in a dropdown lets go of the focus, so the list does not stay open over the new page - a group\'s row and its lines too', async (t) => {
  const removeDom = withDom();
  if (!removeDom) {
    t.skip('jsdom is not installed');
    return;
  }
  const { act } = await import('react');
  const header = await drawHeader('/contact');
  try {
    const groups = [...document.querySelectorAll('nav[aria-label="Main"] > div.group')];
    const groupOf = (label: string): Element => {
      const group = groups.find((g) => g.querySelector(':scope > a')?.textContent === label);
      assert.ok(group, label);
      return group;
    };
    // (a list shows on :focus-within of its menu item - and a group's list on :focus-within of its group - that is while
    // the focus is inside it; asked this way because jsdom's own :focus-within still matches after the focus has gone)
    const open = (element: Element): boolean => element.contains(document.activeElement);
    let lines = 0;
    for (const item of nav.filter((navItem) => navItem.children)) {
      const group = groupOf(item.label);
      const links = [...group.querySelectorAll<HTMLAnchorElement>(':scope > div a')];
      // every line in the order of the menu, a group's row followed by its lines: the order of the Tab key
      assert.deepEqual(
        links.map((link) => link.textContent),
        linksOf(item.children ?? []).map((child) => child.label),
      );
      for (const link of links) {
        // the list shows while one of its lines has the focus (that is how the keyboard opens it) - a group's list
        // while its row or one of its lines has it ...
        link.focus();
        assert.equal(focused(), `A ${link.textContent}`);
        assert.ok(open(group), `${item.label} / ${link.textContent}: open on focus`);
        const sub = link.closest('li.group\\/sub');
        if (sub) assert.ok(open(sub), `${item.label} / ${link.textContent}: its group's list open on focus`);
        // ... and a click on the line (or Enter, which is a click too) lets go of it: Next changes the
        // page without a reload, so a line that kept the focus would keep the list open over the new
        // page, where on a game it covers the Start button and a click there opened another game
        await act(async () => link.click());
        assert.equal(focused(), 'the page', `${item.label} / ${link.textContent}: focus let go`);
        assert.ok(!open(group), `${item.label} / ${link.textContent}: closed once the mouse leaves`);
        lines += 1;
      }
    }
    // (the Simulator dropdown: "All simulators", three rows of groups and their ten simulators)
    assert.equal(lines, nav.reduce((sum, item) => sum + linksOf(item.children ?? []).length, 0));
    assert.equal(linksOf(nav.find((item) => item.label === 'Simulator')?.children ?? []).length, 14);
    // the menu item itself keeps the focus after a click: on a touch screen, which has no hover, a tap on
    // "Simulator" opens the Simulator page and shows its list, from which a game is then picked
    const simulator = groupOf('Simulator').querySelector<HTMLAnchorElement>(':scope > a');
    assert.ok(simulator);
    simulator.focus();
    await act(async () => simulator.click());
    assert.equal(focused(), 'A Simulator');
    assert.ok(open(groupOf('Simulator')));

    // the width of the lists: the usual 14rem (w-56), Simulator's too, and the lists of its groups
    const widthOf = (element: Element | null): string[] => (element?.className ?? '').split(/\s+/).filter((name) => /^(min-|max-)?w-/.test(name));
    for (const label of ['Seasons', 'Competitions', 'Training', 'Simulator']) assert.deepEqual(widthOf(groupOf(label).querySelector(':scope > div')), ['w-56'], label);
    const flyouts = [...groupOf('Simulator').querySelectorAll('li.group\\/sub > div')];
    assert.equal(flyouts.length, 3);
    for (const flyout of flyouts) assert.deepEqual(widthOf(flyout), ['w-56']);
  } finally {
    await header.remove();
    removeDom();
  }
});

test('menu on a computer: the Simulator dropdown closes as soon as one of its links is clicked, and on Escape, until the pointer leaves the item or the focus does; the other dropdowns are as before', async (t) => {
  const removeDom = withDom();
  if (!removeDom) {
    t.skip('jsdom is not installed');
    return;
  }
  const { act } = await import('react');
  const header = await drawHeader('/contact');
  try {
    const items = [...document.querySelectorAll('nav[aria-label="Main"] > div.group')];
    const itemOf = (label: string): Element => {
      const item = items.find((candidate) => candidate.querySelector(':scope > a')?.textContent === label);
      assert.ok(item, label);
      return item;
    };
    const topOf = (label: string): HTMLAnchorElement => {
      const link = itemOf(label).querySelector<HTMLAnchorElement>(':scope > a');
      assert.ok(link, label);
      return link;
    };
    // (closed: display none, class "hidden", on the box of the dropdown; a dropdown that is not closed shows by CSS, on
    // hover or focus, as always)
    const closed = (label: string): boolean => itemOf(label).querySelector(':scope > div')?.classList.contains('hidden') ?? false;
    // the pointer goes from one element to another, as a browser tells it (React draws mouseenter and mouseleave from these)
    const pointer = (from: Element, to: Element) =>
      act(async () => {
        from.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: to }));
        to.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, relatedTarget: from }));
      });
    const away = document.body;
    // (in act: the focus that comes or goes changes what the item shows)
    const focusOn = (element: HTMLElement) => act(async () => element.focus());
    const simulator = itemOf('Simulator');
    const links = [...simulator.querySelectorAll<HTMLAnchorElement>(':scope > div a')];
    // ("All simulators", three rows of groups and their ten simulators)
    assert.equal(links.length, 14);
    for (const link of links) {
      // the pointer comes onto the item, then onto the line (or the row), and clicks it: the dropdown closes at once,
      // and the focus is let go (from 1024 to 1279 px its lists lie over a game's Start, Stop and Pause buttons)
      await pointer(topOf('Videos'), topOf('Simulator'));
      await pointer(topOf('Simulator'), link);
      assert.equal(closed('Simulator'), false, link.textContent ?? '');
      await focusOn(link);
      await act(async () => link.click());
      assert.equal(focused(), 'the page', link.textContent ?? '');
      assert.ok(closed('Simulator'), `${link.textContent}: closed once clicked`);
      // ... and it stays so on the new page, while the pointer has not moved; once it leaves the item, the dropdown
      // is no longer closed (and, without hover or focus, not shown)
      await header.moveTo(link.getAttribute('href')?.split('#')[0] ?? '/');
      assert.ok(closed('Simulator'), `${link.textContent}: still closed on the new page`);
      await pointer(link, away);
      assert.equal(closed('Simulator'), false, `${link.textContent}: open again once the pointer has left`);
      await header.moveTo('/contact');
    }
    // a click on "Simulator" itself does not close it: on a touch screen its dropdown then shows (focus), to pick a game
    await pointer(topOf('Videos'), topOf('Simulator'));
    await focusOn(topOf('Simulator'));
    await act(async () => topOf('Simulator').click());
    assert.equal(closed('Simulator'), false);
    await pointer(topOf('Simulator'), away);

    // a keyboard user who presses Enter on a line, the pointer elsewhere: closed, until the pointer comes onto the item
    // or the focus into it (so that the next hover shows it)
    const fireChief = simulator.querySelector<HTMLAnchorElement>('a[href="/simulator/fire-chief"]');
    assert.ok(fireChief);
    await focusOn(fireChief);
    await act(async () => fireChief.click());
    assert.ok(closed('Simulator'));
    await pointer(away, topOf('Simulator'));
    assert.equal(closed('Simulator'), false, 'open again when the pointer comes onto the item');
    await pointer(topOf('Simulator'), away);
    await focusOn(fireChief);
    await act(async () => fireChief.click());
    assert.ok(closed('Simulator'));
    await focusOn(topOf('Simulator'));
    assert.equal(closed('Simulator'), false, 'open again when the focus comes into the item');

    // Escape with the focus in it: the focus goes back to "Simulator", and the dropdown closes (WCAG 1.4.13) ...
    const escape = () => act(async () => void (document.activeElement ?? document.body).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })));
    const junior = simulator.querySelector<HTMLAnchorElement>('a[href="/simulator/fire-rescue-junior"]');
    assert.ok(junior);
    await focusOn(junior);
    await escape();
    assert.equal(focused(), 'A Simulator');
    assert.ok(closed('Simulator'), 'closed on Escape');
    // ... until the focus leaves the item (Tab: the next item)
    await focusOn(topOf('Videos'));
    assert.equal(closed('Simulator'), false, 'open again once the focus has left');
    // Escape on the link of the item: closed, the focus stays there
    await focusOn(topOf('Simulator'));
    await escape();
    assert.equal(focused(), 'A Simulator');
    assert.ok(closed('Simulator'));
    await focusOn(topOf('Videos'));
    assert.equal(closed('Simulator'), false);
    // Escape with neither the focus nor the pointer on the item does nothing
    await escape();
    assert.equal(focused(), 'A Videos');
    assert.equal(closed('Simulator'), false);

    // the other dropdowns are as before: a click on a line lets go of the focus (the test above) but closes nothing
    // of its own, and Escape does nothing to them
    for (const label of ['Seasons', 'Competitions', 'Training']) {
      for (const link of itemOf(label).querySelectorAll<HTMLAnchorElement>(':scope > div a')) {
        await focusOn(link);
        await escape();
        assert.equal(focused(), `A ${link.textContent}`, `${label}: Escape`);
        await act(async () => link.click());
        assert.equal(closed(label), false, `${label} / ${link.textContent}`);
        assert.equal(itemOf(label).querySelector(':scope > div')?.className, itemOf('Seasons').querySelector(':scope > div')?.className);
      }
    }
  } finally {
    await header.remove();
    removeDom();
  }
});

test('menu on a computer: the aim of a group - a see-through triangle from the pointer on its row to the edge of its list - follows the pointer on the row, goes when the pointer leaves the group or rests on it, and passes a click on to what lies under it', async (t) => {
  const removeDom = withDom();
  if (!removeDom) {
    t.skip('jsdom is not installed');
    return;
  }
  const { act } = await import('react');
  const header = await drawHeader('/contact');
  try {
    const groups = [...document.querySelectorAll('nav[aria-label="Main"] li.group\\/sub')];
    assert.equal(groups.length, 3);
    const [season2027] = groups;
    const row = season2027.querySelector<HTMLAnchorElement>(':scope > a');
    const aim = season2027.querySelector<HTMLSpanElement>(':scope > div > span[aria-hidden="true"]');
    const list = season2027.querySelector<HTMLUListElement>(':scope > div > ul');
    assert.ok(row && aim && list);
    // where the boxes are at 1440 px (jsdom lays nothing out): the aim over the dropdown, the list to its left
    const box = (left: number, top: number, width: number, height: number) => () =>
      ({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) }) as DOMRect;
    aim.getBoundingClientRect = box(865, 98, 224, 192);
    list.getBoundingClientRect = box(641, 98, 220, 192);
    const move = (target: Element, x: number, y: number) =>
      act(async () => void target.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, clientX: x, clientY: y })));
    const wait = (ms: number) => act(() => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    // nothing until the pointer moves on the row (the class clips it all away)
    assert.equal(aim.style.clipPath, '');
    // on the row: from the pointer to the list's edge, its top and its bottom (the triangle's left side here)
    await move(row, 1015, 122);
    assert.equal(aim.style.clipPath, 'polygon(150px 24px, 0px 0, 0px 100%)');
    await move(row, 900, 120);
    assert.equal(aim.style.clipPath, 'polygon(35px 22px, 0px 0, 0px 100%)');
    // from 1536 px the list opens to the right of the dropdown: its edge is the triangle's right side
    list.getBoundingClientRect = box(1093, 98, 220, 192);
    await move(row, 900, 120);
    assert.equal(aim.style.clipPath, 'polygon(35px 22px, 224px 0, 224px 100%)');
    // on its way across the aim the pointer does not move it (only the row does), and keeps it while it moves ...
    await move(aim, 950, 160);
    await wait(200);
    await move(aim, 1000, 200);
    await wait(200);
    assert.equal(aim.style.clipPath, 'polygon(35px 22px, 224px 0, 224px 100%)');
    // ... but the pointer that rests on it for 300 ms has it taken away (it wants the row below, under the aim)
    await wait(150);
    assert.equal(aim.style.clipPath, '');
    // in the list, the pointer can rest
    await move(row, 900, 120);
    const fireChief = list.querySelector('a[href="/simulator/fire-chief"]');
    assert.ok(fireChief);
    await move(aim, 1000, 200);
    await move(fireChief, 1200, 270);
    await wait(350);
    assert.equal(aim.style.clipPath, 'polygon(35px 22px, 224px 0, 224px 100%)');
    // the pointer leaves the group: gone at once
    await act(async () => void fireChief.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: document.body })));
    assert.equal(aim.style.clipPath, '');
    // a click on the aim is not lost: it goes to what lies under it (here the row of Season 2026), with the aim taken
    // away first, and the dropdown closes as after any click on a row
    await move(row, 900, 120);
    const season2026Row = groups[1].querySelector<HTMLAnchorElement>(':scope > a');
    assert.ok(season2026Row);
    const clicked: string[] = [];
    season2026Row.addEventListener('click', () => clicked.push(aim.style.clipPath === '' ? 'aim away' : 'aim still there'));
    const asked: number[][] = [];
    // (jsdom lays nothing out: what lies there is the chevron of the row of Season 2026)
    const elementFromPoint = (x: number, y: number) => {
      asked.push([x, y]);
      return season2026Row.querySelector('svg');
    };
    Object.defineProperty(document, 'elementFromPoint', { value: elementFromPoint, configurable: true });
    try {
      await act(async () => void aim.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 950, clientY: 160 })));
    } finally {
      delete (document as { elementFromPoint?: unknown }).elementFromPoint;
    }
    assert.deepEqual(asked, [[950, 160]]);
    assert.deepEqual(clicked, ['aim away']);
    assert.ok(document.querySelector('nav[aria-label="Main"] li.group\\/sub')?.closest('ul')?.parentElement?.classList.contains('hidden'), 'closed, as after a click on the row');
    // each group has its own
    const aims = groups.map((group) => group.querySelector(':scope > div > span[aria-hidden="true"]'));
    assert.equal(new Set(aims).size, 3);
    assert.ok(aims.every(Boolean));
  } finally {
    await header.remove();
    removeDom();
  }
});

test('menu on a computer: the Simulator dropdown shows "All simulators" and a row per group, each with a chevron and, beside it, its list, named after it', async () => {
  const { Header } = await import('../../components/Header');
  const { PathnameContext } = createRequire(import.meta.url)('next/dist/shared/lib/hooks-client-context.shared-runtime') as {
    PathnameContext: import('react').Context<string | null>;
  };
  const html = renderToStaticMarkup(createElement(PathnameContext.Provider, { value: '/contact' }, createElement(Header)));
  const desktop = /<nav aria-label="Main" class="hidden [^"]*lg:flex">[^]*?<\/nav>/.exec(html)?.[0] ?? '';
  assert.ok(desktop, 'the menu of a computer');
  const items = desktop.split('<div class="group relative">').slice(1);
  const itemOf = (label: string): string => items.find((item) => item.includes(`>${label}</a>`)) ?? '';
  const simulator = itemOf('Simulator');
  assert.ok(simulator);
  // the dropdown: the same box as the others, but its list does not cut what stands out of it (the lists of the groups)
  assert.ok(
    simulator.includes(
      '<div class="invisible absolute left-0 top-full pt-2 opacity-0 transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 w-56"><ul class="rounded-lg bg-white py-1.5 shadow-xl ring-1 ring-black/5"><li><a class="block px-4 py-2 text-sm text-ink-700 hover:bg-brand-50 hover:text-brand-700" href="/simulator">All simulators</a></li>',
    ),
    simulator,
  );
  const groups = [
    ...simulator.matchAll(
      /<li class="([^"]+)"( lang="fr")?>(<a [^>]*>)([^<]+)(<svg [^]*?<\/svg>)<\/a>(<span [^>]*>)([^<]*)<\/span><div class="([^"]+)">(<span [^>]*><\/span>)<ul aria-label="([^"]+)" class="[^"]+">([^]*?)<\/ul><\/div><\/li>/g,
    ),
  ];
  assert.deepEqual(
    groups.map((group) => [group[4], group[2] ?? null, /href="([^"]+)"/.exec(group[3])?.[1], group[10]]),
    [
      ['Season 2027', null, '/simulator#season-2027', 'Season 2027'],
      ['Season 2026', null, '/simulator#season-2026', 'Season 2026'],
      // the French group and everything in it say lang="fr": its row (a link) and its list
      ['Robot en fête 2027', ' lang="fr"', '/simulator#category-robot-en-fete', 'Robot en fête 2027'],
    ],
  );
  for (const group of groups) {
    const [, item, lang, row, label, chevron, description, descriptionText, flyout, aim, , lines] = group;
    const menuGroup = simulatorMenu().filter(isNavGroup).find((candidate) => candidate.label === label);
    assert.ok(menuGroup, label);
    // the group with the focus is drawn over the one under the pointer, and that one over the others: a list shown by
    // the keyboard is not hidden under one shown by the mouse resting on a row below, and the aim (below) lies over
    // the rows below its own
    assert.equal(item, 'group/sub relative hover:z-10 focus-within:z-20', label);
    // the row: a link that keeps the look of the others, lit while its group is open (hover or focus); and a chevron,
    // hidden from screen readers, that points right, wherever the list opens (as in the menus of a computer), and is
    // not there on a screen without hover, where a tap on the row leads to its part of the page and shows no list
    assert.match(row, /^<a [^>]*class="flex items-center justify-between gap-3 px-4 py-2 text-sm text-ink-700 hover:bg-brand-50 hover:text-brand-700 group-hover\/sub:bg-brand-50 group-hover\/sub:text-brand-700 group-focus-within\/sub:bg-brand-50 group-focus-within\/sub:text-brand-700"/, label);
    assert.match(chevron, /^<svg aria-hidden="true" [^>]*class="h-3\.5 w-3\.5 shrink-0 \[@media\(hover:none\)\]:hidden">/, label);
    assert.ok(!/rotate/.test(chevron), `${label}: the chevron is not turned`);
    // a screen reader hears what the row holds ("Season 2027, link, 5 simulators"): a description, hidden, in the
    // menu's English (also in the French group)
    const describedBy = /aria-describedby="([^"]+)"/.exec(row)?.[1];
    assert.ok(describedBy, `${label}: aria-describedby`);
    assert.equal(description, `<span id="${describedBy}" hidden=""${lang ? ' lang="en"' : ''}>`, label);
    assert.equal(descriptionText, menuGroup.description, label);
    const classes = flyout.split(/\s+/);
    // shown on hover of its group or focus inside it (CSS only), beside the row: to the left of the dropdown below
    // 1536 px, to its right from there; it touches the row, and its padding is the gap one sees (no margin: no strip
    // where the pointer would leave the group on its way to the list)
    for (const name of ['absolute', '-top-1.5', 'right-full', 'pr-1', '2xl:right-auto', '2xl:left-full', '2xl:pl-1', '2xl:pr-0']) assert.ok(classes.includes(name), `${label}: ${name}`);
    assert.ok(!classes.some((name) => /^(\w+:)*-?m[trblxy]?-/.test(name)), `${label}: no margin`);
    // hidden, it is see-through and lets the pointer through, but has no visibility of its own: it hides with the
    // dropdown, and while the dropdown is open the keyboard reaches its lines (Shift+Tab from the row below)
    for (const name of ['opacity-0', 'pointer-events-none', 'group-hover/sub:opacity-100', 'group-hover/sub:pointer-events-auto', 'group-focus-within/sub:opacity-100', 'group-focus-within/sub:pointer-events-auto']) {
      assert.ok(classes.includes(name), `${label}: ${name}`);
    }
    assert.ok(!classes.some((name) => /(^|:)(invisible|visible)$/.test(name)), `${label}: no visibility of its own`);
    // hover intent: shown and hidden 150 ms late while the pointer is in the dropdown, both how it looks and whether
    // it takes the pointer (pointer-events, a discrete transition); at once for the focus
    for (const name of ['transition-[opacity,pointer-events]', 'transition-discrete', 'duration-0', 'group-hover:group-not-focus-within/sub:delay-150']) assert.ok(classes.includes(name), `${label}: ${name}`);
    // the aim: a box over the dropdown, beside the list (to its right below 1536 px, to its left from there), empty
    // until the pointer moves on the row (a clip-path of nothing), hidden from screen readers
    assert.equal(aim, '<span aria-hidden="true" class="absolute inset-y-0 left-full w-full [clip-path:inset(50%)] 2xl:left-auto 2xl:right-full"></span>', label);
    // its lines: links like those of the other dropdowns, each its simulator's name
    assert.equal(
      lines,
      menuGroup.children.map((link) => `<li><a class="block px-4 py-2 text-sm text-ink-700 hover:bg-brand-50 hover:text-brand-700" href="${link.href}">${link.label}</a></li>`).join(''),
    );
  }
  // (each description has its own id)
  assert.equal(new Set(groups.map((group) => /aria-describedby="([^"]+)"/.exec(group[3])?.[1])).size, 3);
  // the Simulator dropdown is "All simulators" and the three groups, nothing else (6 + 2 + 2 lines)
  assert.equal(simulator.match(/<li/g)?.length, 1 + 3 + 10);
  // the other dropdowns keep their markup exactly: same box, same list (overflow-hidden), same lines, no group
  const line = (label: string, href: string) => `<li><a class="block px-4 py-2 text-sm text-ink-700 hover:bg-brand-50 hover:text-brand-700" href="${href}">${label}</a></li>`;
  const box = (lines: string) =>
    `<div class="invisible absolute left-0 top-full pt-2 opacity-0 transition-opacity group-focus-within:visible group-focus-within:opacity-100 group-hover:visible group-hover:opacity-100 w-56"><ul class="overflow-hidden rounded-lg bg-white py-1.5 shadow-xl ring-1 ring-black/5">${lines}</ul></div></div>`;
  assert.ok(itemOf('Seasons').endsWith(box(line('Season 2027 — Fire Rescue ✨', '/season/2027') + line('Season 2026 — Capelli Sport', '/season/2026'))), itemOf('Seasons'));
  assert.ok(itemOf('Competitions').endsWith(box(line('National', '/competitions/national') + line('International', '/competitions/international'))));
  assert.ok(
    itemOf('Training').endsWith(
      box(line('Training &amp; hints', '/training') + line('Workshops &amp; events', '/workshops') + line('Competition kits', '/kits') + line('Field map shop', '/shop')),
    ),
  );
  for (const label of ['Seasons', 'Competitions', 'Training']) assert.ok(!itemOf(label).includes('group/sub'), label);
});

test('menu on a phone: under "Simulator", "All simulators" and a button per group that shows its simulators below it - closed, but the group of the page one is on', async (t) => {
  const removeDom = withDom();
  if (!removeDom) {
    t.skip('jsdom is not installed');
    return;
  }
  const { act } = await import('react');
  const header = await drawHeader('/simulator/locker-room');
  try {
    const toggle = (): HTMLButtonElement => {
      const button = document.querySelector<HTMLButtonElement>('button[aria-controls="mobile-nav"]');
      assert.ok(button, 'the button of the menu');
      return button;
    };
    const openMenu = async (): Promise<Element> => {
      await act(async () => toggle().click());
      const menu = document.getElementById('mobile-nav');
      assert.ok(menu, 'the menu of a phone is open');
      return menu;
    };
    const simulatorItem = (menu: Element): Element => {
      const item = [...menu.querySelectorAll(':scope ul > li')].find((li) => li.querySelector(':scope > a')?.textContent === 'Simulator');
      assert.ok(item, 'Simulator in the menu of a phone');
      return item;
    };
    /** Each group of the Simulator item: its name, whether it is open, whether its list shows, and its lines. */
    const groupsOf = (item: Element) =>
      [...item.querySelectorAll<HTMLButtonElement>(':scope > ul > li > button')].map((button) => {
        const list = document.getElementById(button.getAttribute('aria-controls') ?? '');
        assert.ok(list, `${button.textContent}: the list it controls`);
        assert.equal(list.parentElement, button.parentElement, `${button.textContent}: its list right under it`);
        return {
          button,
          name: button.textContent,
          expanded: button.getAttribute('aria-expanded'),
          shown: !list.hidden,
          lang: button.closest('li')?.getAttribute('lang') ?? null,
          lines: [...list.querySelectorAll('a')].map((link) => [link.textContent, link.getAttribute('href')]),
        };
      });

    let menu = await openMenu();
    let item = simulatorItem(menu);
    // "All simulators" first, a link; then the groups, buttons (with a chevron hidden from screen readers), in the order of the page
    assert.deepEqual(
      [...item.querySelectorAll(':scope > ul > li > :first-child')].map((element) => `${element.tagName} ${element.textContent}`),
      ['A All simulators', 'BUTTON Season 2027', 'BUTTON Season 2026', 'BUTTON Robot en fête 2027'],
    );
    for (const button of item.querySelectorAll(':scope > ul > li > button')) {
      assert.equal(button.getAttribute('type'), 'button');
      assert.equal(button.querySelector('svg')?.getAttribute('aria-hidden'), 'true');
    }
    // on the page of Locker Room, its group (Season 2026) starts open; the others are closed
    assert.deepEqual(
      groupsOf(item).map(({ name, expanded, shown, lang }) => [name, expanded, shown, lang]),
      [
        ['Season 2027', 'false', false, null],
        ['Season 2026', 'true', true, null],
        ['Robot en fête 2027', 'false', false, 'fr'],
      ],
    );
    // each holds the simulators of its group, by their name, as the dropdown of a computer
    assert.deepEqual(
      groupsOf(item).map(({ name, lines }) => [name, lines]),
      simulatorMenu()
        .filter(isNavGroup)
        .map((group) => [group.label, group.children.map((link) => [link.label, link.href])]),
    );
    // a tap opens a group (its chevron turns down), a second tap closes it
    const [season2027] = groupsOf(item);
    await act(async () => season2027.button.click());
    assert.deepEqual(groupsOf(item).map(({ expanded, shown }) => [expanded, shown]), [['true', true], ['true', true], ['false', false]]);
    assert.match(season2027.button.querySelector('svg')?.getAttribute('class') ?? '', /\brotate-90\b/);
    await act(async () => season2027.button.click());
    assert.deepEqual(groupsOf(item).map(({ expanded }) => expanded), ['false', 'true', 'false']);
    // a tap on a simulator opens its page, and the menu closes with the page (as every link of the menu does)
    await act(async () => groupsOf(item)[2].button.click());
    const tri = item.querySelector<HTMLAnchorElement>('a[href="/simulator/tri-entrepot"]');
    assert.ok(tri);
    await act(async () => tri.click());
    await header.moveTo('/simulator/tri-entrepot');
    assert.equal(document.getElementById('mobile-nav'), null, 'the menu is closed');
    // opened again on that page: all the groups closed but Robot en fête 2027, which holds it
    menu = await openMenu();
    item = simulatorItem(menu);
    assert.deepEqual(groupsOf(item).map(({ name, expanded }) => [name, expanded]), [['Season 2027', 'false'], ['Season 2026', 'false'], ['Robot en fête 2027', 'true']]);
    // its second line, « Logistique intelligente », opens its own page the same way, and that page opens the same group
    const logistique = item.querySelector<HTMLAnchorElement>('a[href="/simulator/logistique-intelligente"]');
    assert.ok(logistique);
    assert.equal(logistique.textContent, 'Logistique intelligente');
    await act(async () => logistique.click());
    await header.moveTo('/simulator/logistique-intelligente');
    assert.equal(document.getElementById('mobile-nav'), null, 'the menu is closed');
    menu = await openMenu();
    item = simulatorItem(menu);
    assert.deepEqual(groupsOf(item).map(({ name, expanded }) => [name, expanded]), [['Season 2027', 'false'], ['Season 2026', 'false'], ['Robot en fête 2027', 'true']]);
    assert.deepEqual(groupsOf(item)[2].lines, [
      ['Tri d’entrepôt', '/simulator/tri-entrepot'],
      ['Logistique intelligente', '/simulator/logistique-intelligente'],
    ]);
    // ... and on a page of no simulator, all closed
    await act(async () => toggle().click());
    await header.moveTo('/contact');
    item = simulatorItem(await openMenu());
    assert.deepEqual(groupsOf(item).map(({ expanded }) => expanded), ['false', 'false', 'false']);
    // the other items keep their lines as before: links only, no button
    const others = [...document.querySelectorAll('#mobile-nav > div > ul > li')].filter((li) => li.querySelector(':scope > ul') && li !== item);
    assert.deepEqual(
      others.map((li) => [li.querySelector(':scope > a')?.textContent, [...li.querySelectorAll(':scope > ul > li > *')].map((element) => element.outerHTML)]),
      nav
        .filter((navItem) => navItem.children && navItem.label !== 'Simulator')
        .map((navItem) => [navItem.label, (navItem.children ?? []).map((child) => `<a class="block px-3 py-2 text-sm text-white/65" href="${child.href}">${child.label.replace(/&/g, '&amp;')}</a>`)]),
    );
  } finally {
    await header.remove();
    removeDom();
  }
});

/**
 * The two Fire Rescue categories play the Fire Rescue field: their cards show the picture the
 * Fire Rescue game itself shows, in public/simulator/fire-rescue/ (the folder of the page of
 * before the split, whose address now leads to Senior). No copy of it lies next to their pages.
 */
const SHARED_MAT: Readonly<Record<string, string>> = {
  '/simulator/fire-rescue-junior': '/simulator/fire-rescue/mat.webp',
  '/simulator/fire-rescue-senior': '/simulator/fire-rescue/mat.webp',
};

test('pages: every simulator is /simulator/<game>, with its page folder, its address in the page, and its mat picture in public/simulator/<game>/ (Fire Rescue Junior and Senior: the one of Fire Rescue)', async () => {
  assert.deepEqual(
    SIMULATOR_HREFS.map((simulator) => simulator.href).sort(),
    [
      '/simulator/drone',
      '/simulator/fire-cadet',
      '/simulator/fire-chief',
      '/simulator/fire-fighter',
      '/simulator/fire-rescue-junior',
      '/simulator/fire-rescue-senior',
      '/simulator/locker-room',
      '/simulator/warehouse-sort',
    ],
  );
  for (const { href, mat } of SIMULATOR_HREFS) {
    const game = /^\/simulator\/([a-z0-9-]+)$/.exec(href)?.[1];
    assert.ok(game, href);
    const page = `src/app/simulator/${game}/page.tsx`;
    assert.ok(existsSync(fromRoot(page)), page);
    // the page's own address: canonical and share data
    const { metadata } = (await import(`../../app/simulator/${game}/page`)) as { metadata: { alternates?: { canonical?: string }; openGraph?: { url?: string } } };
    assert.equal(metadata.alternates?.canonical, href, page);
    assert.equal(metadata.openGraph?.url, href, page);
    // the picture keeps its address next to the page of its game: a file in public/simulator/<game>/, and no
    // file where the page is. The two Fire Rescue categories share the one of the Fire Rescue game (SHARED_MAT).
    assert.equal(mat, SHARED_MAT[href] ?? `/simulator/${game}/mat.webp`);
    assert.ok(statSync(fromRoot(`public${mat}`)).isFile(), mat);
    if (SHARED_MAT[href]) assert.ok(!existsSync(fromRoot(`public/simulator/${game}`)), `nothing in public/ at the address of ${href}`);
    else assert.ok(statSync(fromRoot(`public/simulator/${game}`)).isDirectory(), `public/simulator/${game} is a folder, not a file that would hide the page`);
  }
  // (the shared picture is the one the Fire Rescue game shows on its stage)
  assert.equal(fireRescueGame.mat.imageUrl, '/simulator/fire-rescue/mat.webp');
  // one page and the pages of the games, nothing else: no page per season
  const folders = readdirSync(fromRoot('src/app/simulator'), { withFileTypes: true });
  assert.deepEqual(
    folders.map((entry) => (entry.isDirectory() ? `${entry.name}/` : entry.name)).sort(),
    ['drone/', 'fire-cadet/', 'fire-chief/', 'fire-fighter/', 'fire-rescue-junior/', 'fire-rescue-senior/', 'locker-room/', 'logistique-intelligente/', 'page.tsx', 'tri-entrepot/', 'warehouse-sort/'],
  );
  assert.ok(!existsSync(fromRoot('src/app/training/simulator')), 'the old folder is gone');
  assert.ok(!existsSync(fromRoot('src/app/simulator/fire-rescue')), 'the page of before the split is gone: its address is a redirect');
});

test('Simulator page: eight simulators - Season 2027 (Fire Cadet, Fire Fighter, Fire Rescue Junior, Fire Rescue Senior, Fire Chief, Drone), then Season 2026 (Locker Room, Warehouse Sort): the newest season first', () => {
  assert.deepEqual(
    simulatorSeasons().map((section) => [section.year, section.simulators.map((simulator) => simulator.name)]),
    [
      [2027, ['Fire Cadet', 'Fire Fighter', 'Fire Rescue Junior', 'Fire Rescue Senior', 'Fire Chief', 'Drone']],
      [2026, ['Capelli Starter — Locker Room', 'Warehouse Sort']],
    ],
  );
  assert.equal(simulatorSeasons().flatMap((section) => section.simulators).length, 8);
  const [season2027, season2026] = simulatorSeasons();
  // (the category first, with its age group, its season and its "About" link; then the mission of the local event)
  assert.deepEqual(season2026.simulators.map((card) => [card.href, card.labels, card.about]), [
    ['/simulator/locker-room', ['13–15 years', 'Season 2026'], '/season/2026/locker-room'],
    ['/simulator/warehouse-sort', ['MakeX Inspire · Beginner', 'Local event'], undefined],
  ]);
  // (Fire Cadet first: the first category of Season 2027 in content/seasons.ts; Fire Fighter, the second, next; the
  // Drone, a mission entry of Season 2027, after the categories - with its two labels, and no "About" link)
  assert.deepEqual(season2027.simulators.map((card) => [card.href, card.labels, card.about]), [
    ['/simulator/fire-cadet', ['4–7 years', 'Season 2027'], '/season/2027/fire-cadet'],
    ['/simulator/fire-fighter', ['8–10 years', 'Season 2027'], '/season/2027/fire-fighter'],
    ['/simulator/fire-rescue-junior', ['10–12 years', 'Season 2027'], '/season/2027/fire-rescue-junior'],
    ['/simulator/fire-rescue-senior', ['13–15 years', 'Season 2027'], '/season/2027/fire-rescue-senior'],
    ['/simulator/fire-chief', ['14–17 years', 'Season 2027'], '/season/2027/fire-chief'],
    ['/simulator/drone', ['All ages', 'Season 2027'], undefined],
  ]);
});

test('Fire Cadet: the first category of Season 2027 has a simulator (the mTiny), no shorter menu name, and one download - the beta version of its rules', async () => {
  const season2027 = seasons.find((season) => season.year === 2027);
  const cadet = season2027?.categories.find((category) => category.slug === 'fire-cadet');
  assert.ok(cadet);
  assert.equal(season2027?.categories[0], cadet);
  assert.deepEqual([cadet.name, cadet.ageRange, cadet.platform], ['Fire Cadet', '4–7 years', 'mTiny']);
  assert.deepEqual(cadet.simulator, {
    href: '/simulator/fire-cadet',
    summary:
      'Lay a row of mTiny coding cards, or drive the robot with taps on the arrow cards, and watch it rescue ' +
      'Fire City on the competition map. It runs in the browser: no robot and no installation needed.',
    mat: '/simulator/fire-cadet/mat.webp',
  });
  // the beta version of the rules is its one download (all five: the test "Season 2027 rules" below), and the
  // printed map is sold in the field map shop (content/shop.ts), not through `hasMap`
  assert.deepEqual(cadet.downloads, [
    { label: 'Fire Cadet Rules (beta version)', href: '/downloads/2027-fire-cadet-rules.pdf', kind: 'rules' },
  ]);
  assert.equal(cadet.hasMap, undefined);
  // the mTiny has no line sensor: the mat has one picture only, the one that is shown
  assert.deepEqual(readdirSync(fromRoot('public/simulator/fire-cadet')), ['mat.webp']);
  // the page names the robot in its title
  const { metadata } = (await import('../../app/simulator/fire-cadet/page')) as { metadata: { title?: string } };
  assert.equal(metadata.title, 'mTiny simulator — Fire Cadet');
});

test('Fire Fighter: the second category of Season 2027 has a simulator (the mBot2), no shorter menu name, and one download - the beta version of its rules, with a note', async () => {
  const season2027 = seasons.find((season) => season.year === 2027);
  const fighter = season2027?.categories.find((category) => category.slug === 'fire-fighter');
  assert.ok(fighter);
  assert.equal(season2027?.categories[1], fighter);
  // the ages are the rules' (8–10), as the organiser said; the teaser stays as it was
  assert.deepEqual([fighter.name, fighter.ageRange, fighter.platform], ['Fire Fighter', '8–10 years', 'mBot2']);
  assert.equal(fighter.summary, 'The robot rolls out on its own. Same city — higher stakes.');
  // (no menuName: "Fire Fighter" is short)
  assert.deepEqual(fighter.simulator, {
    href: '/simulator/fire-fighter',
    summary:
      'Build a program with mBlock-style blocks and watch the mBot2 carry the cubes to the letter towers on ' +
      'the Fire Fighter mat — four red cubes to M, A, K and E, the yellow one to X — scored as the rules ' +
      'propose. It runs in the browser: no robot and no installation needed.',
    mat: '/simulator/fire-fighter/mat.webp',
  });
  // the beta version of the rules is its one download. The file is the organiser's and says neither how long a
  // match lasts nor which letter stands where: the note under the link says what the organiser decided. The
  // printed map is sold in the field map shop (content/shop.ts), not through `hasMap`. The source says where the
  // file comes from, that its scoring is a proposal, and when the note can go.
  assert.deepEqual(fighter.downloads, [
    {
      label: 'Fire Fighter Rules (beta version)',
      href: '/downloads/2027-fire-fighter-rules.pdf',
      kind: 'rules',
      note:
        'After this file was written, the organiser decided that a match lasts 3 minutes, and that the towers always ' +
        'stand in the same places: M at the school (bottom left), A at the hospital (bottom right), K at the bakery ' +
        '(top right), E at the park (top left), and X at the hydrant in the middle.',
    },
  ]);
  assert.equal(fighter.hasMap, undefined);
  const source = readFileSync(fromRoot('content/seasons.ts'), 'utf8');
  const block = source.slice(source.indexOf("slug: 'fire-fighter'"), source.indexOf("slug: 'fire-rescue-junior'")).replace(/\s+\/\/\s*/g, ' ');
  assert.match(block, /from the organiser's public folder of Season 2027: the beta version of 9 December 2026, with the beta mark on every page\. It is the file the simulator follows\./);
  assert.match(block, /the file calls its scoring "Proposed scoring for organizer review", and the simulator plays that proposed scoring/);
  assert.match(block, /Take this note away when the file says it itself\./);
  assert.ok(!/No `downloads`|not published/.test(block), 'no word of "not published" left');
  // the mBot2 has a line sensor: the mat has two pictures, the one that is shown and the one the sensor reads
  assert.deepEqual(readdirSync(fromRoot('public/simulator/fire-fighter')).sort(), ['mat-sensor.webp', 'mat.webp']);
  assert.deepEqual(
    [fireFighterGame.mat.imageUrl, fireFighterGame.mat.sensorImageUrl],
    ['/simulator/fire-fighter/mat.webp', '/simulator/fire-fighter/mat-sensor.webp'],
  );
  // the page names the robot in its title, and the mission and its ages in its description
  const { metadata } = (await import('../../app/simulator/fire-fighter/page')) as { metadata: { title?: string; description?: string } };
  assert.equal(metadata.title, 'mBot2 simulator — Fire Fighter');
  assert.equal(
    metadata.description,
    'Build a program with mBlock-style blocks and watch a Makeblock mBot2 play the Fire Fighter mission of ' +
      'MakeX Lebanon Season 2027 (ages 8–10): carry the four red cubes to the towers M, A, K and E and the ' +
      'yellow cube to X, and reveal the letters M A K E X — scored as the rules propose. In the browser.',
  );
  // its category page offers the simulator and, under "Rules and downloads", the file with its note
  const { default: CategoryPage } = (await import('../../app/season/[year]/[category]/page')) as {
    default: (props: { params: Promise<{ year: string; category: string }> }) => Promise<Parameters<typeof renderToStaticMarkup>[0]>;
  };
  const html = renderToStaticMarkup(await CategoryPage({ params: Promise.resolve({ year: '2027', category: 'fire-fighter' }) }));
  assert.match(html, /<h1[^>]*>Fire Fighter<\/h1>/);
  assert.ok(html.includes('Ages 8–10'), 'its ages');
  assert.ok(html.includes('Try the Fire Fighter simulator'));
  assert.ok(html.includes(fighter.simulator?.summary ?? '?'), 'the sentences of its simulator');
  assert.match(html, /<a[^>]*href="\/simulator\/fire-fighter"[^>]*>Open the simulator<\/a>/);
  assert.match(html, /<h2[^>]*>Rules and downloads<\/h2>/);
  assert.deepEqual(
    [...html.matchAll(/href="(\/downloads\/[^"]*)"/g)].map((match) => match[1]),
    ['/downloads/2027-fire-fighter-rules.pdf'],
    'one file',
  );
  assert.ok(html.includes('<span class="flex-1">Fire Fighter Rules (beta version)</span>'), 'the label');
  assert.ok(html.includes(`>${fighter.downloads?.[0].note}</p>`), 'the note');
});

/** The beta version of the Season 2027 rules: for each category its one download, in the order of the season. (Lead decision D5.) */
const RULES_2027: Array<{ slug: string; label: string; href: string; note?: string }> = [
  { slug: 'fire-cadet', label: 'Fire Cadet Rules (beta version)', href: '/downloads/2027-fire-cadet-rules.pdf' },
  {
    slug: 'fire-fighter',
    label: 'Fire Fighter Rules (beta version)',
    href: '/downloads/2027-fire-fighter-rules.pdf',
    note:
      'After this file was written, the organiser decided that a match lasts 3 minutes, and that the towers always ' +
      'stand in the same places: M at the school (bottom left), A at the hospital (bottom right), K at the bakery ' +
      '(top right), E at the park (top left), and X at the hydrant in the middle.',
  },
  { slug: 'fire-rescue-junior', label: 'Fire Rescue Junior Rules (beta version)', href: '/downloads/2027-fire-rescue-junior-rules.pdf' },
  { slug: 'fire-rescue-senior', label: 'Fire Rescue Senior Rules (beta version)', href: '/downloads/2027-fire-rescue-senior-rules.pdf' },
  {
    slug: 'fire-chief',
    label: 'Fire Chief Rules (beta version)',
    href: '/downloads/2027-fire-chief-rules.pdf',
    note:
      'Decided by the organiser since this draft: the robot finds the fire with a colour sensor that looks forward, ' +
      'not the flame sensor the draft asks for; the fire target is red; and a competition maze has 13 or 16 inner walls.',
  },
];

test('Season 2027 rules: each of the five categories has exactly one download - the beta version of its rules, a PDF in public/downloads/ with no embedded file, whose name has no "beta" and no version - and only Fire Fighter and Fire Chief have a note', () => {
  const season2027 = getSeason('2027');
  assert.ok(season2027);
  assert.deepEqual(season2027.categories.map((category) => category.slug), RULES_2027.map((rules) => rules.slug));
  for (const { slug, label, href, note } of RULES_2027) {
    const downloads = getCategory('2027', slug)?.downloads;
    // (exactly these fields, in this order: label, href, kind, then the note if there is one)
    assert.deepEqual(downloads, [note === undefined ? { label, href, kind: 'rules' } : { label, href, kind: 'rules', note }], slug);
    assert.deepEqual(Object.keys(downloads?.[0] ?? {}), note === undefined ? ['label', 'href', 'kind'] : ['label', 'href', 'kind', 'note'], slug);
    // the file: /downloads/2027-<slug>-rules.pdf, so that the final version can take the same name
    assert.equal(href, `/downloads/2027-${slug}-rules.pdf`);
    const file = fromRoot(`public${href}`);
    assert.ok(existsSync(file), `${href} is in public/downloads/`);
    const bytes = readFileSync(file).toString('latin1');
    assert.equal(bytes.slice(0, 5), '%PDF-', `${href} is a PDF`);
    // no embedded file: the Fire Chief draft came with a "Content Credentials" (C2PA) record, which is taken away
    for (const word of ['/EmbeddedFile', '/AF ', '/AF[', 'c2pa', 'C2PA', '/Author', '/Metadata']) {
      assert.ok(!bytes.includes(word), `${href} holds no ${word}`);
    }
  }
  // no other file of Season 2027 is in the folder (no Word file, and no Drone rules: the Drone has no category page)
  assert.deepEqual(
    readdirSync(fromRoot('public/downloads')).filter((name) => name.startsWith('2027')).sort(),
    RULES_2027.map((rules) => rules.href.slice('/downloads/'.length)).sort(),
  );
  // the pages say that this is a beta version: the label of every file, and the season's introduction
  for (const { label } of RULES_2027) assert.match(label, / Rules \(beta version\)$/);
  assert.ok(season2027.intro.endsWith('The beta version of their rules is on each category page; the rules may still change.'), season2027.intro);
});

test('category page /season/2027/fire-chief: "Rules and downloads" with the beta version of the rules and, under the link, the note on what the organiser decided since the draft', async () => {
  const { default: CategoryPage } = (await import('../../app/season/[year]/[category]/page')) as {
    default: (props: { params: Promise<{ year: string; category: string }> }) => Promise<Parameters<typeof renderToStaticMarkup>[0]>;
  };
  const html = renderToStaticMarkup(await CategoryPage({ params: Promise.resolve({ year: '2027', category: 'fire-chief' }) }));
  assert.match(html, /<h1[^>]*>Fire Chief<\/h1>/);
  assert.match(html, /<h2[^>]*>Rules and downloads<\/h2>/);
  // one group, "Rules", with one file
  assert.deepEqual([...html.matchAll(/<h3 class="text-sm font-semibold uppercase tracking-wider text-ink-500">([^<]*)<\/h3>/g)].map((match) => match[1]), ['Rules']);
  const links = [...html.matchAll(/<a href="(\/downloads\/[^"]*)"( aria-describedby="([^"]*)")?[^>]*>([^]*?)<\/a>/g)];
  assert.deepEqual(links.map((link) => link[1]), ['/downloads/2027-fire-chief-rules.pdf']);
  assert.equal(links[0][4].replace(/<svg[^]*?<\/svg>/g, '').replace(/<[^>]+>/g, ''), 'Fire Chief Rules (beta version)');
  // the note stands right under the link, and is read out with it (aria-describedby)
  const note = /<\/a><p id="([^"]*)"[^>]*>([^<]*)<\/p>/.exec(html);
  assert.equal(
    note?.[2],
    'Decided by the organiser since this draft: the robot finds the fire with a colour sensor that looks forward, ' +
      'not the flame sensor the draft asks for; the fire target is red; and a competition maze has 13 or 16 inner walls.',
  );
  assert.equal(links[0][3], note?.[1], 'the link names its note');
  // the simulator is still offered, above the file
  assert.ok(html.indexOf('Try the Fire Chief simulator') > 0 && html.indexOf('Try the Fire Chief simulator') < html.indexOf('Rules and downloads'));
  // a category without a note has the link alone: Fire Rescue Junior
  const junior = renderToStaticMarkup(await CategoryPage({ params: Promise.resolve({ year: '2027', category: 'fire-rescue-junior' }) }));
  assert.match(junior, /<a href="\/downloads\/2027-fire-rescue-junior-rules\.pdf" class="[^"]*">/);
  assert.ok(!junior.includes('aria-describedby') && !junior.includes('download-note-'), 'no note');
});

test('Drone: a simulator of Season 2027 that is not one of its categories (lead decision D6) - its entry after Warehouse Sort, the one card whose picture is a field, and its page', async () => {
  const drone = missionSimulators.find((mission) => mission.href === '/simulator/drone');
  assert.deepEqual(drone, {
    name: 'Drone',
    season: 2027,
    label: 'All ages',
    event: 'Season 2027',
    href: '/simulator/drone',
    summary:
      'Fly the drone through the four windows, make the three red balls fall and land on the helipad: by hand ' +
      'with the keys or two on-screen sticks, or with a program of blocks, doubled when nobody steers. It runs ' +
      'in the browser: no drone and no installation needed.',
    mat: '/simulator/drone/mat.webp',
    matAlt: 'The field of the Drone simulator, seen from above',
  });
  assert.deepEqual(
    missionSimulators.map((mission) => mission.name),
    ['Warehouse Sort', 'Drone'],
  );
  // (the source says why it is listed here and not as a category of the season, for the organiser to confirm)
  const source = readFileSync(fromRoot('content/seasons.ts'), 'utf8');
  const block = source.slice(source.indexOf("name: 'Drone',"), source.indexOf("href: '/simulator/drone',"));
  assert.match(block.replace(/\s+\/\/\s*/g, ' '), /TO CONFIRM WITH THE ORGANISER: the Drone is a new category of Season 2027 \(the launch deck\), but the season pages still list only its five fire categories\. Lead decision D6/);
  // no category, season page or category page of its own: Season 2027 keeps its five fire categories
  assert.deepEqual(
    getSeason('2027')?.categories.map((category) => category.name),
    ['Fire Cadet', 'Fire Fighter', 'Fire Rescue Junior', 'Fire Rescue Senior', 'Fire Chief'],
  );
  assert.equal(getCategory('2027', 'drone'), undefined);
  // the one card whose picture is not a mat: only the Drone says what its picture shows
  assert.deepEqual(
    missionSimulators.filter((mission) => 'matAlt' in mission).map((mission) => mission.href),
    ['/simulator/drone'],
  );
  const cards = simulatorSeasons().flatMap((section) => section.simulators);
  assert.deepEqual(
    cards.filter((card) => 'matAlt' in card).map((card) => card.href),
    ['/simulator/drone'],
  );
  assert.equal(cards.find((card) => card.href === '/simulator/drone')?.matAlt, 'The field of the Drone simulator, seen from above');
  // its picture: the field seen from above (the simulator's own top-view painter, paintCardPicture), 1280 x 1280,
  // a lossless WebP (its one picture chunk is VP8L) - and no other file in its folder
  assert.deepEqual(readdirSync(fromRoot('public/simulator/drone')), ['mat.webp']);
  const webp = readFileSync(fromRoot('public/simulator/drone/mat.webp'));
  assert.deepEqual(
    [webp.toString('latin1', 0, 4), webp.toString('latin1', 8, 12), webp.toString('latin1', 12, 16), webp[20]],
    ['RIFF', 'WEBP', 'VP8L', 0x2f],
  );
  const bits = webp.readUInt32LE(21);
  assert.deepEqual([(bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1], [1280, 1280]);
  // its page (design 9.6): its title and description, written out as they are; the address of the page and of its
  // share card are checked for every simulator by "pages: every simulator ..."
  const { metadata } = (await import('../../app/simulator/drone/page')) as { metadata: { title?: string; description?: string } };
  assert.equal(metadata.title, 'Drone simulator — fly by hand or with blocks');
  assert.equal(
    metadata.description,
    'Fly a drone through the four windows of the MakeX Lebanon Season 2027 drone field, make the three red balls ' +
      'fall and land on the helipad: by hand with the keys or two on-screen sticks, or with a program of blocks that ' +
      'flies it for you, scored as the draft rules propose, a coded run doubled. In the browser.',
  );
  const page = readFileSync(fromRoot('src/app/simulator/drone/page.tsx'), 'utf8');
  assert.ok(page.includes("import { DroneLoader } from '@/simulator/ui/drone/DroneLoader';"));
  assert.match(page, /export default function DroneSimulatorPage\(\) \{\s+return <DroneLoader \/>;\s+\}/);
});

test('Simulator page: a simulator added to a season appears in its part by itself; a season without one has no part', () => {
  const withSummary = { summary: 'Two sentences.', mat: '/simulator/new/mat.webp' };
  const added: Season[] = seasons.map((season) =>
    season.year === 2025
      ? { ...season, categories: season.categories.map((category, i) => (i === 0 ? { ...category, simulator: { href: '/simulator/new', ...withSummary } } : category)) }
      : season,
  );
  const missions: MissionSimulator[] = [
    ...missionSimulators,
    { name: 'Later Mission', season: 2027, label: 'Level', event: 'Local event', href: '/simulator/later', ...withSummary },
  ];
  // (in its season's place: the newest season first, so an older one after the others)
  assert.deepEqual(
    simulatorSeasons(added, missions).map((section) => [section.year, section.simulators.map((simulator) => simulator.href)]),
    [
      [2027, ['/simulator/fire-cadet', '/simulator/fire-fighter', '/simulator/fire-rescue-junior', '/simulator/fire-rescue-senior', '/simulator/fire-chief', '/simulator/drone', '/simulator/later']],
      [2026, ['/simulator/locker-room', '/simulator/warehouse-sort']],
      [2025, ['/simulator/new']],
    ],
  );
  // (the seasons are in any order in the list handed in: the sections are the newest first all the same)
  assert.deepEqual(
    simulatorSeasons([...added].reverse(), missions).map((section) => section.year),
    [2027, 2026, 2025],
  );
  // no simulator at all: no part at all
  assert.deepEqual(simulatorSeasons(seasons.map((season) => ({ ...season, categories: season.categories.map(({ simulator: _, ...category }) => category) })), []), []);
});

test('Simulator page: each card is one link (picture, name, sentences) that names the simulator it opens; "About" is a link of its own', async () => {
  const { default: SimulatorPage, metadata } = (await import('../../app/simulator/page')) as {
    default: () => Parameters<typeof renderToStaticMarkup>[0];
    metadata: { title?: string; description?: string; alternates?: { canonical?: string }; openGraph?: { url?: string } };
  };
  assert.equal(metadata.alternates?.canonical, '/simulator');
  assert.equal(metadata.openGraph?.url, '/simulator');
  // the page is about every simulator, so it names both robots and the drone, not only the mBot2
  assert.equal(metadata.title, 'Robot simulators');
  assert.match(metadata.description ?? '', /^Program a Makeblock mBot2 with mBlock-style blocks, lay mTiny coding cards, or fly a drone by hand or with blocks, /);
  // ... in the order of the page: the 2027 categories and the Drone, then the Season 2026 ones, then Robot en fête 2027
  assert.match(
    metadata.description ?? '',
    /: the 2027 categories Fire Cadet \(mTiny, ages 4–7\), Fire Fighter \(ages 8–10\), Fire Rescue Junior \(ages 10–12\), Fire Rescue Senior \(ages 13–15\) and Fire Chief \(ages 14–17\), the 2027 Drone \(all ages\), and the Season 2026 category Locker Room \(Capelli, ages 13–15\) and Warehouse Sort, the beginner mission of the Inspire category \(Season 2026\)\. And Robot en fête 2027 /,
  );
  const html = renderToStaticMarkup(createElement(SimulatorPage));
  assert.ok(html.includes('mBot2 · mTiny · Drone · In the browser'), 'the eyebrow');
  assert.ok(
    html.includes(
      'Build a program with blocks for the mBot2, or a row of coding cards for the mTiny, and watch the robot run it on the competition mat — or fly the drone through its windows, by hand or with blocks. No robot, no drone and nothing to install.',
    ),
    'the lead',
  );
  // the breadcrumb of the hero: Home / Simulator
  assert.match(html, /<nav aria-label="Breadcrumb"[^>]*><ol[^>]*><li[^>]*><a[^>]*href="\/">Home<\/a>.*?<\/li><li[^>]*><span[^>]*>Simulator<\/span><\/li><\/ol><\/nav>/);
  assert.match(html, /<h1[^>]*>Simulator<\/h1>/);
  // the two parts, in this order: the newest season first
  const headings = [...html.matchAll(/<h2 id="season-(\d+)"[^>]*>Season (\d+)<\/h2>/g)].map((match) => match[2]);
  assert.deepEqual(headings, ['2027', '2026']);
  for (const section of simulatorSeasons()) {
    const part = html.slice(html.indexOf(`<section aria-labelledby="season-${section.year}"`), html.indexOf('</section>', html.indexOf(`season-${section.year}`)));
    for (const card of section.simulators) {
      const start = part.indexOf(`<a aria-label="Open the ${card.name} simulator"`);
      assert.ok(start >= 0, `${card.name}: a link named after the simulator, in Season ${section.year}`);
      const link = part.slice(start, part.indexOf('</a>', start) + 4);
      assert.match(link, new RegExp(`href="${card.href}"`));
      assert.ok(!link.slice(2).includes('<a '), `${card.name}: no link inside the link`);
      // the picture, the name, the sentences (which also describe the link) and the visible hint are all inside it
      assert.match(link, /<img [^>]*alt="The (?:mat|field) of the [^"]+ simulator, seen from above"/);
      // (the picture of the Drone is its field, which its entry says (matAlt); every other card shows its simulator's mat)
      const alt = /<img [^>]*alt="([^"]+)"/.exec(link)?.[1];
      if (card.href === '/simulator/drone') assert.equal(alt, 'The field of the Drone simulator, seen from above');
      else assert.ok(alt?.startsWith('The mat of the '), `${card.name}: ${alt}`);
      assert.ok(link.includes(`>${card.name} simulator</h3>`), card.name);
      const describedBy = /aria-describedby="([^"]+)"/.exec(link)?.[1];
      assert.ok(describedBy && link.includes(`<p id="${describedBy}"`), `${card.name}: described by its sentences`);
      assert.ok(link.includes(`>Open the ${card.name} simulator<`), `${card.name}: the hint says what the card does`);
      for (const label of card.labels) assert.ok(link.includes(`>${label}</span>`), label);
      // the "About" link of a category is under the card, outside the link
      const rest = part.slice(start + link.length, part.indexOf('</li>', start + link.length));
      if (card.about) assert.ok(rest.includes(`href="${card.about}"`) && rest.includes(`About ${card.name}`), card.name);
      else assert.ok(!rest.includes('<a '), card.name);
    }
  }
  assert.ok(!html.includes(OLD));
});

test('title row of a game: Home / Simulator, not Training', () => {
  const html = renderToStaticMarkup(createElement(TitleBar, { title: 'Fire Rescue' }));
  const crumbs = [...html.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((match) => [match[1], match[2]]);
  assert.deepEqual(crumbs, [
    ['/', 'Home'],
    ['/simulator', 'Simulator'],
  ]);
  assert.match(html, /<h1[^>]*>Fire Rescue simulator /);
  // after the title, the robot: the mBot2 when the screen names none, else the one it names
  assert.match(html, /<h1[^>]*>Fire Rescue simulator <span[^>]*>· mBot2<\/span><\/h1>/);
  assert.match(renderToStaticMarkup(createElement(TitleBar, { title: 'Fire Cadet', robot: 'mTiny' })), /<h1[^>]*>Fire Cadet simulator <span[^>]*>· mTiny<\/span><\/h1>/);
  // the eight simulators show the same row: the six mBot2 ones hand only their title to it, Fire Cadet its title and its
  // robot, the Drone its title and how it is flown
  const loaders: Array<[loader: string, title: string, robot: string | null]> = [
    ['fire-rescue-junior/FireRescueJuniorLoader.tsx', 'Fire Rescue Junior', null],
    ['fire-rescue/FireRescueLoader.tsx', 'Fire Rescue Senior', null],
    ['fire-chief/FireChiefLoader.tsx', 'Fire Chief', null],
    ['warehouse-sort/WarehouseSortLoader.tsx', 'Warehouse Sort', null],
    ['locker-room/LockerRoomLoader.tsx', 'Locker Room', null],
    ['fire-cadet/FireCadetLoader.tsx', 'Fire Cadet', 'mTiny'],
    ['fire-fighter/FireFighterLoader.tsx', 'Fire Fighter', null],
    ['drone/DroneLoader.tsx', 'Drone', 'manual or coded'],
  ];
  for (const [loader, title, robot] of loaders) {
    const source = readFileSync(fromRoot(`src/simulator/ui/${loader}`), 'utf8');
    const bars = [...source.matchAll(/<TitleBar\b[^>]*>/g)].map((match) => match[0]);
    assert.equal(bars.length, 1, `${loader}: one title row`);
    assert.match(bars[0], new RegExp(`^<TitleBar title="${title}"`), loader);
    // (no robot named: the row says "· mBot2"; Fire Cadet's says "· mTiny", the Drone's "· manual or coded")
    assert.equal(/\brobot="([^"]*)"/.exec(bars[0])?.[1] ?? null, robot, loader);
  }
});

/** The redirects of the real configuration (loaded by its full address: next.config.mjs is outside the folders
 * whose imports the guard of the examples follows - src/, content/, scripts/ - see client-guard.test.ts). */
async function realRedirects(): Promise<Array<{ source: string; destination: string; permanent: boolean }>> {
  const { default: config } = (await import(pathToFileURL(fromRoot('next.config.mjs')).href)) as {
    default: { redirects: () => Promise<Array<{ source: string; destination: string; permanent: boolean }>> };
  };
  return config.redirects();
}

test('old addresses: exactly the four under Training, each a permanent redirect to its new address (Fire Rescue: straight to Fire Rescue Senior)', async () => {
  const redirects = await realRedirects();
  assert.deepEqual(
    redirects.filter((redirect) => redirect.source.startsWith(OLD)),
    [
      { source: '/training/simulator', destination: '/simulator', permanent: true },
      { source: '/training/simulator/fire-rescue', destination: '/simulator/fire-rescue-senior', permanent: true },
      { source: '/training/simulator/fire-chief', destination: '/simulator/fire-chief', permanent: true },
      { source: '/training/simulator/warehouse-sort', destination: '/simulator/warehouse-sort', permanent: true },
    ],
  );
  // (no other redirect touches the new section but the one of the Fire Rescue page of before the split;
  // the old ones of the website are still there)
  assert.deepEqual(
    redirects.filter((redirect) => redirect.source.startsWith('/simulator')),
    [{ source: '/simulator/fire-rescue', destination: '/simulator/fire-rescue-senior', permanent: true }],
  );
  assert.ok(redirects.some((redirect) => redirect.source === '/training-&-hints' && redirect.destination === '/training'));
});

test('Fire Rescue split: the old simulator page leads to Fire Rescue Senior - the same game - and the old category page to the season page, each in one step', async () => {
  const redirects = await realRedirects();
  assert.deepEqual(
    redirects.filter((redirect) => /fire-rescue/.test(redirect.source + redirect.destination)),
    [
      { source: '/training/simulator/fire-rescue', destination: '/simulator/fire-rescue-senior', permanent: true },
      { source: '/simulator/fire-rescue', destination: '/simulator/fire-rescue-senior', permanent: true },
      { source: '/season/2027/fire-rescue', destination: '/season/2027', permanent: true },
    ],
  );
  // no chain: no redirect leads to the address of another one
  const sources = new Set(redirects.map((redirect) => redirect.source));
  for (const redirect of redirects) assert.ok(!sources.has(redirect.destination), `${redirect.source} -> ${redirect.destination} -> ...`);
  // what they lead to is there, and what they come from is gone (a redirect never hides a page)
  assert.ok(existsSync(fromRoot('src/app/simulator/fire-rescue-senior/page.tsx')));
  assert.ok(getSeason('2027'));
  assert.ok(!existsSync(fromRoot('src/app/simulator/fire-rescue')));
  assert.equal(getCategory('2027', 'fire-rescue'), undefined);
  // Fire Rescue Senior is the game of the old page: the same Game, under the same id - the blocks and the
  // settings a student saved there are found again (the browser keeps them under the name of the game)
  const senior = readFileSync(fromRoot('src/simulator/ui/fire-rescue/FireRescueSimulator.tsx'), 'utf8');
  assert.match(senior, /\sgame=\{fireRescueGame\}\s/);
  assert.equal(fireRescueGame.id, 'fire-rescue');
  assert.match(readFileSync(fromRoot('src/app/simulator/fire-rescue-senior/page.tsx'), 'utf8'), /import \{ FireRescueLoader \} from '@\/simulator\/ui\/fire-rescue\/FireRescueLoader';/);
});

test('sitemap: the new addresses, none of the old ones', async () => {
  const { default: sitemap } = (await import('../../app/sitemap')) as { default: () => Array<{ url: string }> };
  const urls = sitemap().map((entry) => entry.url);
  for (const href of ['/simulator', ...SIMULATOR_HREFS.map((simulator) => simulator.href)]) assert.ok(urls.includes(`${site.url}${href}`), href);
  assert.deepEqual(urls.filter((url) => url.includes(OLD)), []);
});

test('Training page: one card that leads to /simulator, and no card of a single simulator', async () => {
  const toSection = trainingTracks.filter((track) => track.href === '/simulator');
  assert.equal(toSection.length, 1);
  assert.equal(toSection[0].status, 'available');
  assert.ok(!trainingTracks.some((track) => track.href?.startsWith('/simulator/')));
  const { default: TrainingPage } = (await import('../../app/training/page')) as { default: () => Parameters<typeof renderToStaticMarkup>[0] };
  const html = renderToStaticMarkup(createElement(TrainingPage));
  assert.equal(html.match(/href="\/simulator"/g)?.length, 1);
  assert.ok(!html.includes(OLD));
});

test('Training page: the card names the seasons and the simulators of the Simulator page, from the same data', () => {
  const card = trainingTracks.find((track) => track.href === '/simulator');
  assert.deepEqual(card, simulatorTrack(simulatorSeasons()));
  // (in the order of the Simulator page: the newest season first)
  assert.equal(card?.ageRange, 'Seasons 2027 · 2026');
  assert.equal(card?.name, 'Robot simulators');
  assert.equal(
    card?.summary,
    'Program the robot with blocks (mBot2) or coding cards (mTiny), or fly the drone by hand or with blocks, and watch it play on the competition field: ' +
      'Fire Cadet, Fire Fighter, Fire Rescue Junior, Fire Rescue Senior, Fire Chief and Drone (Season 2027), Capelli Starter — Locker Room and Warehouse Sort (Season 2026). ' +
      'Works in the browser, no robot or drone needed.',
  );
  // a simulator added later is named on the card too, in its season
  const missions: MissionSimulator[] = [
    ...missionSimulators,
    { name: 'Later Mission', season: 2027, label: 'Level', event: 'Local event', href: '/simulator/later', summary: 'Two sentences.' },
  ];
  assert.match(
    simulatorTrack(simulatorSeasons(seasons, missions)).summary,
    /: Fire Cadet, Fire Fighter, Fire Rescue Junior, Fire Rescue Senior, Fire Chief, Drone and Later Mission \(Season 2027\), Capelli Starter — Locker Room and Warehouse Sort \(Season 2026\)\. /,
  );
  // one season only: "Season", not "Seasons"
  const only2027 = simulatorTrack(simulatorSeasons(seasons.filter((season) => season.year !== 2026), []));
  assert.equal(only2027.ageRange, 'Season 2027');
  assert.match(only2027.summary, /: Fire Cadet, Fire Fighter, Fire Rescue Junior, Fire Rescue Senior and Fire Chief \(Season 2027\)\. /);
});

test('a page opened from a link of a scrolled page starts at its top, not under the sticky header', () => {
  // globals.css makes <html> scroll smoothly. Next 16 then needs data-scroll-behavior="smooth" on
  // <html> to jump to the top of the new page; without it the jump is smooth, does not get there
  // and the router scrolls the page down to its first element instead: a game page opened from a
  // card of /simulator had its title row (Home / Simulator, the title, Rules) under the header.
  const css = readFileSync(fromRoot('src/app/globals.css'), 'utf8');
  const smooth = /(?:^|\n)\s*html\s*\{[^}]*scroll-behavior:\s*smooth/.test(css);
  const html = /<html\b[^>]*>/.exec(readFileSync(fromRoot('src/app/layout.tsx'), 'utf8'))?.[0] ?? '';
  assert.ok(html, 'the root layout has an <html> element');
  if (smooth) assert.match(html, /\sdata-scroll-behavior="smooth"/);
});

test('home page on a phone: a champion\'s card keeps to its column, so the page does not scroll sideways', () => {
  // "Season 2026 champions" is a grid of cards, one column on a phone. A grid item is as wide as its content wants
  // unless it has min-w-0: a card with a long name on one line wanted 448 px on a 390 px screen, and the whole page
  // scrolled sideways (measured in Chromium: scrollWidth 468). With min-w-0 the card keeps to its column, and the
  // long line is cut with "..." as its `truncate` means it to be.
  const page = readFileSync(fromRoot('src/app/page.tsx'), 'utf8');
  const list = /<ul className="[^"]*\bgrid\b[^"]*">\s*\{champions\.map\(\(champion\) => \([\s\S]*?<\/ul>/.exec(page)?.[0] ?? '';
  assert.ok(list, 'the list of the champions');
  assert.match(list, /<li key=\{champion\.key \+ champion\.name\} className="(?:[^"]* )?min-w-0(?: [^"]*)?">/);
  // (the lines that can be long are cut, inside a text column that may shrink too)
  assert.match(list, /<span className="min-w-0">\s*<span className="block truncate [^"]*">\s*\{champion\.name\}/);
});

test('no source file names an old address, except the redirects (next.config.mjs), this test and the README note on the redirects', () => {
  const thisFile = path.relative(REPO_ROOT, fileURLToPath(import.meta.url));
  const TEXT = /\.(?:[cm]?[jt]sx?|json|css|html?|svg|txt|xml|md)$/;
  const found: string[] = [];
  const walk = (relative: string): void => {
    for (const entry of readdirSync(fromRoot(relative), { withFileTypes: true })) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (relative || ['src', 'content', 'scripts', 'public'].includes(entry.name)) walk(name);
      } else if (TEXT.test(entry.name) && name !== 'next.config.mjs' && name !== thisFile && name !== 'package-lock.json' && name !== 'README.md') {
        if (readFileSync(fromRoot(name), 'utf8').includes(OLD)) found.push(name);
      }
    }
  };
  walk('');
  assert.deepEqual(found, []);
});

test('no source file links the Fire Rescue addresses of before the split, except the redirects (next.config.mjs), this test and the README', () => {
  const thisFile = path.relative(REPO_ROOT, fileURLToPath(import.meta.url));
  const TEXT = /\.(?:[cm]?[jt]sx?|json|css|html?|svg|txt|xml|md)$/;
  // (the folder of the pictures, public/simulator/fire-rescue/, keeps its name: the Fire Rescue game shows them;
  // and the folder of the game's code, src/simulator/fire-rescue, is no address)
  const OLD_PAGES = [/(?<!src)\/simulator\/fire-rescue(?![\w/-])/, /\/season\/2027\/fire-rescue(?![\w-])/];
  const found: string[] = [];
  const walk = (relative: string): void => {
    for (const entry of readdirSync(fromRoot(relative), { withFileTypes: true })) {
      const name = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (relative || ['src', 'content', 'scripts', 'public'].includes(entry.name)) walk(name);
      } else if (TEXT.test(entry.name) && name !== 'next.config.mjs' && name !== thisFile && name !== 'package-lock.json' && name !== 'README.md') {
        const text = readFileSync(fromRoot(name), 'utf8');
        if (OLD_PAGES.some((old) => old.test(text))) found.push(name);
      }
    }
  };
  walk('');
  assert.deepEqual(found, []);
});

// =============================================================================================
// Fire Rescue Junior and Fire Rescue Senior on the website
// =============================================================================================

test('Season 2027: Fire Rescue Junior (10–12) and Fire Rescue Senior (13–15) where Fire Rescue stood; Fire Fighter and Fire Chief keep their ages', () => {
  const season2027 = getSeason('2027');
  assert.ok(season2027);
  assert.deepEqual(
    season2027.categories.map((category) => [category.slug, category.name, category.ageRange, category.platform]),
    [
      ['fire-cadet', 'Fire Cadet', '4–7 years', 'mTiny'],
      ['fire-fighter', 'Fire Fighter', '8–10 years', 'mBot2'],
      ['fire-rescue-junior', 'Fire Rescue Junior', '10–12 years', 'mBot2'],
      ['fire-rescue-senior', 'Fire Rescue Senior', '13–15 years', 'mBot2'],
      ['fire-chief', 'Fire Chief', '14–17 years', 'mBot2'],
    ],
  );
  const junior = getCategory('2027', 'fire-rescue-junior');
  const senior = getCategory('2027', 'fire-rescue-senior');
  assert.ok(junior && senior);
  // the teasers say what is drawn, and nothing more certain than that
  assert.equal(junior.summary, 'Only the water buckets are drawn. Everything else stands where the rule book shows it.');
  assert.match(senior.summary, /^Everything is drawn: the buckets, the people and where they stand\. /);
  // each has its own simulator card, on its own page, with the picture of the Fire Rescue mat
  assert.deepEqual([junior.simulator?.href, junior.simulator?.mat], ['/simulator/fire-rescue-junior', '/simulator/fire-rescue/mat.webp']);
  assert.deepEqual([senior.simulator?.href, senior.simulator?.mat], ['/simulator/fire-rescue-senior', '/simulator/fire-rescue/mat.webp']);
  assert.match(junior.simulator?.summary ?? '', /the four buckets in any of the 24 ways the referee could draw them, and everything else where the rule book shows it/);
  assert.match(senior.simulator?.summary ?? '', /on any of the 9,216 starting combinations the referee could draw/);
  for (const category of [junior, senior]) assert.equal(category.simulator?.menuName, undefined, 'the name is short enough for the menu');
  // the introduction no longer counts four categories
  assert.ok(!/four ways/i.test(season2027.intro), season2027.intro);
  assert.match(season2027.intro, /five ways to answer the call/);
  assert.equal(season2027.categories.length, 5);
  // the source marks the words that are not the organiser's
  const source = readFileSync(fromRoot('content/seasons.ts'), 'utf8');
  const block = source.slice(source.indexOf("slug: 'fire-fighter'"), source.indexOf("slug: 'fire-chief'"));
  assert.match(block, /TO CONFIRM WITH THE ORGANISER/);
  assert.match(source.slice(source.indexOf('intro:'), source.indexOf("'The alarm sounds in 2027.")), /TO CONFIRM WITH THE ORGANISER/);
});

test('category pages: /season/2027/fire-rescue-junior and -senior exist, with their ages, and open their own simulator', async () => {
  const { default: CategoryPage, generateStaticParams, generateMetadata } = (await import('../../app/season/[year]/[category]/page')) as {
    default: (props: { params: Promise<{ year: string; category: string }> }) => Promise<Parameters<typeof renderToStaticMarkup>[0]>;
    generateStaticParams: () => Array<{ year: string; category: string }>;
    generateMetadata: (props: { params: Promise<{ year: string; category: string }> }) => Promise<{ title?: string; description?: string }>;
  };
  const params = generateStaticParams().filter((param) => param.year === '2027').map((param) => param.category);
  assert.deepEqual(params, ['fire-cadet', 'fire-fighter', 'fire-rescue-junior', 'fire-rescue-senior', 'fire-chief']);
  for (const [slug, name, ages, href] of [
    ['fire-rescue-junior', 'Fire Rescue Junior', '10–12', '/simulator/fire-rescue-junior'],
    ['fire-rescue-senior', 'Fire Rescue Senior', '13–15', '/simulator/fire-rescue-senior'],
  ]) {
    const props = { params: Promise.resolve({ year: '2027', category: slug }) };
    const metadata = await generateMetadata(props);
    assert.equal(metadata.title, `${name} — 2027`);
    const html = renderToStaticMarkup(await CategoryPage(props));
    assert.match(html, new RegExp(`<h1[^>]*>${name}</h1>`));
    assert.ok(html.includes(`Ages ${ages}`), `${slug}: its ages`);
    assert.ok(html.includes(`Try the ${name} simulator`), slug);
    assert.match(html, new RegExp(`<a[^>]*href="${href}"[^>]*>Open the simulator</a>`), `${slug}: the button opens its own simulator`);
    // (and not the other one's, nor the old address)
    const other = href.endsWith('junior') ? '/simulator/fire-rescue-senior' : '/simulator/fire-rescue-junior';
    assert.ok(!html.includes(`href="${other}"`), `${slug}: not ${other}`);
    assert.ok(!/href="\/simulator\/fire-rescue"/.test(html));
  }
});

test('season page /season/2027: five categories with their ages, each marked "Online simulator" - announced, not "ran"', async () => {
  const { default: SeasonPage } = (await import('../../app/season/[year]/page')) as {
    default: (props: { params: Promise<{ year: string }> }) => Promise<Parameters<typeof renderToStaticMarkup>[0]>;
  };
  const html = renderToStaticMarkup(await SeasonPage({ params: Promise.resolve({ year: '2027' }) }));
  const cards = [...html.matchAll(/<a[^>]*href="\/season\/2027\/([a-z-]+)"[^>]*>([^]*?)<\/a>/g)].map((match) => ({ slug: match[1], text: match[2].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() }));
  assert.deepEqual(cards.map((card) => card.slug), ['fire-cadet', 'fire-fighter', 'fire-rescue-junior', 'fire-rescue-senior', 'fire-chief']);
  const card = (slug: string): string => cards.find((c) => c.slug === slug)?.text ?? '';
  assert.match(card('fire-rescue-junior'), /^10–12 years mBot2 Online simulator Fire Rescue Junior Only the water buckets are drawn\./);
  assert.match(card('fire-rescue-senior'), /^13–15 years mBot2 Online simulator Fire Rescue Senior Everything is drawn/);
  assert.match(card('fire-fighter'), /^8–10 years mBot2 Online simulator Fire Fighter The robot rolls out on its own\./);
  assert.match(card('fire-chief'), /^14–17 years mBot2 Online simulator Fire Chief/);
  // (every category of the season has its simulator now)
  for (const { slug, text } of cards) assert.match(text, /^\S+ years \S+ Online simulator /, slug);
  assert.ok(html.includes('five ways to answer the call'));
  assert.ok(!/four ways/i.test(html));
  // the season has not happened yet: its five categories are announced - they did not "run"
  assert.equal(getSeason('2027')?.status, 'upcoming');
  assert.ok(html.includes('5 categories are announced for the 2027 season. Open a category to find out more.'), 'the line under "Competition categories"');
  assert.ok(!/categories ran in/.test(html));
  // a season that has happened keeps its sentence
  const past = renderToStaticMarkup(await SeasonPage({ params: Promise.resolve({ year: '2026' }) }));
  assert.equal(getSeason('2026')?.status, 'completed');
  assert.ok(past.includes(`${getSeason('2026')?.categories.length} categories ran in the 2026 season. Open a category for its rules, resources and photos.`));
});

test('home page: the Season 2027 block counts five ways, lists both Fire Rescue categories, and gives each its own simulator link', () => {
  const page = readFileSync(fromRoot('src/app/page.tsx'), 'utf8');
  assert.match(page, /One city\. One alarm\. Five ways to answer the call\./);
  assert.ok(!/Four ways/i.test(page));
  // a picture for each of the five categories (a category without one would get the fire)
  const emoji = /const TEASER_EMOJI: Record<string, string> = \{([^}]*)\};/.exec(page)?.[1] ?? '';
  assert.deepEqual([...emoji.matchAll(/'([a-z-]+)':/g)].map((match) => match[1]), getSeason('2027')?.categories.map((category) => category.slug));
  // the cards come from the season data, each with "Try the simulator" to category.simulator.href
  assert.match(page, /\{upcomingSeason\.categories\.map\(\(category\) => \(/);
  assert.match(page, /href=\{category\.simulator\.href\}/);
  // five cards: three and two on a laptop, one row on a wide screen
  assert.match(page, /<ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">/);
});

test('README: the note on an answer without a name speaks of the two Fire Rescue pages, which both ask for the game of such an answer', () => {
  const readme = readFileSync(fromRoot('README.md'), 'utf8').replace(/\s+/g, ' ');
  assert.ok(
    readme.includes("(An answer without a name counts as Fire Rescue's, so the two Fire Rescue pages, Junior and Senior, go on working with such a server: both ask for `'fire-rescue'`.)"),
    'the note',
  );
  assert.ok(!readme.includes('so the Fire Rescue page goes on working'), 'not one page');
  // and so it is: an answer without a name is about 'fire-rescue', and both pages ask for that game
  assert.equal(GAME_OF_AN_UNNAMED_ANSWER, 'fire-rescue');
  for (const screen of ['src/simulator/ui/fire-rescue/FireRescueSimulator.tsx', 'src/simulator/ui/fire-rescue-junior/FireRescueJuniorSimulator.tsx']) {
    assert.match(readFileSync(fromRoot(screen), 'utf8'), /unlockUrl: '\/api\/simulator\/unlock',\s+game: 'fire-rescue',/, screen);
  }
});

test('README: the Fire Fighter section, after Fire Cadet\'s - the organiser\'s two answers marked as answers, the list F1 - F13, the six examples, and none of Locker Room\'s words about runs', () => {
  const readme = readFileSync(fromRoot('README.md'), 'utf8');
  const start = readme.indexOf('\n## The Fire Fighter simulator\n');
  const end = readme.indexOf('\n## ', start + 1);
  assert.ok(start > readme.indexOf('\n## The Fire Cadet simulator\n') && readme.indexOf('\n## The Fire Cadet simulator\n') > 0, 'after the Fire Cadet section');
  assert.ok(readme.startsWith('\n## Deploying\n', end), 'and before "Deploying"');
  const section = readme.slice(start, end);
  const flat = section.replace(/\s+/g, ' ');
  assert.ok(flat.includes('https://www.makexlebanon.com/simulator/fire-fighter'));
  // the two answers of the organiser are answers now, in the list of questions and in the list of assumptions
  assert.ok(flat.includes('1. **Which way does tower X face, and can a cube go in from the back? — Answered by the organiser** (F1, `OPENING`): "Up, toward the hydrant line."'));
  assert.ok(flat.includes("2. **The space between a tower's two side supports — Answered by the organiser** (F2, `TOWER_GAP`, `SUPPORT_WIDTH`): \"About 6 cm\""));
  assert.match(flat, /\| F1 \| [^|]+ \| \*\*the organiser\*\* \("Up, toward the hydrant line"\)/);
  assert.match(flat, /\| F2 \| [^|]+ \| \*\*the organiser\*\* \("About 6 cm"\)/);
  // ... and so they are in game.ts, whose list the README follows: F1 - F13, the first two answered
  const game = readFileSync(fromRoot('src/simulator/fire-fighter/game.ts'), 'utf8');
  assert.match(game, /F1\. Which way tower X faces[^]*?ANSWERED by the organiser/);
  assert.match(game, /F2\. The space between a tower's two side supports - ANSWERED by the organiser/);
  for (let f = 1; f <= 13; f++) {
    assert.match(section, new RegExp(`^\\| F${f} \\| `, 'm'), `F${f} in "What this simulator assumes"`);
    assert.match(game, new RegExp(`^ \\*   F${f}\\. `, 'm'), `F${f} in game.ts`);
  }
  // the seventeen questions of the design, numbered
  for (let q = 1; q <= 17; q++) assert.match(section, new RegExp(`^ ?${q}\\. \\*\\*`, 'm'), `question ${q}`);
  assert.ok(!/^ ?18\. \*\*/m.test(section));
  // the six examples of the catalog, each with its level and its title, in catalog order, and the points they score
  const rows = [...section.matchAll(/^\| `(fighter-[a-z-]+)` \| (starter|intermediate|advanced) \| ([^|]+) \| [^|]+ \| ([^|]+) \|/gm)];
  assert.deepEqual(
    rows.map((row) => [row[1], row[2], row[3]]),
    FIGHTER_CATALOG.map((card) => [card.id, card.level, card.title]),
  );
  assert.deepEqual(rows.map((row) => row[4].replace(/\*\*/g, '').replace(/ \(.*\)$/, '')), ['0', '0', '20', '40', '40', '100']);
  // "voided run" and "two runs" are Locker Room's words, not these rules'
  assert.ok(!/voided|two runs/i.test(section));
});

test('README: the Drone section, after Fire Cadet\'s and before Fire Fighter\'s - its address, its ten sub-sections, the six examples as measured and the nine questions for the organiser (the ninth: should its rules be published)', () => {
  const readme = readFileSync(fromRoot('README.md'), 'utf8');
  const start = readme.indexOf('\n## The Drone simulator\n');
  const end = readme.indexOf('\n## ', start + 1);
  assert.ok(start > readme.indexOf('\n## The Fire Cadet simulator\n') && readme.indexOf('\n## The Fire Cadet simulator\n') > 0, 'after the Fire Cadet section');
  assert.ok(readme.startsWith('\n## The Fire Fighter simulator\n', end), 'and before the Fire Fighter section');
  const section = readme.slice(start, end);
  const flat = section.replace(/\s+/g, ' ');
  assert.ok(flat.includes('https://www.makexlebanon.com/simulator/drone'));
  // its sub-sections, in this order (design 9.4)
  assert.deepEqual(
    [...section.matchAll(/^### (.+)$/gm)].map((match) => match[1]),
    [
      'Where it is on the website',
      'How the game is put together',
      'The field (from the rules\' figures)',
      'Flying it: keys, sticks and blocks',
      'The referee',
      'The examples, as measured',
      'What this simulator assumes',
      'Questions for the organiser',
      'What to change, and where',
      'Known limits of the Drone simulator',
    ],
  );
  // the six examples of its catalog, each with its level and its title, in catalog order, and the points they score
  // (a coded run, doubled: measured by drone/samples.test.ts)
  const rows = [...section.matchAll(/^\| `(drone-[a-z-]+)` \| (starter|intermediate|advanced) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|/gm)];
  assert.deepEqual(
    rows.map((row) => [row[1], row[2], row[3].trim()]),
    DRONE_CATALOG.map((card) => [card.id, card.level, card.title]),
  );
  assert.deepEqual(
    rows.map((row) => row[4].trim()),
    ['20', '60', '80', '110', '120', '300'],
  );
  // the eight questions of the design (its section 11), numbered, and a ninth: the rules of the five fire categories
  // were published as a beta version, the Drone's were not (they are not in the organiser's public folder, and the
  // Drone has no category page)
  for (let q = 1; q <= 9; q++) assert.match(section, new RegExp(`^${q}\\. \\*\\*`, 'm'), `question ${q}`);
  assert.ok(!/^10\. \*\*/m.test(section));
  assert.match(section, /^9\. \*\*Should the Drone rules be published too, and where\?\*\*/m);
  assert.match(flat, /The rules file is still not published on the site/);
});

test('sitemap: both new simulator pages and both new category pages; neither old address', async () => {
  const { default: sitemap } = (await import('../../app/sitemap')) as { default: () => Array<{ url: string }> };
  const urls = sitemap().map((entry) => entry.url.slice(site.url.length));
  for (const href of ['/simulator/fire-rescue-junior', '/simulator/fire-rescue-senior', '/season/2027/fire-rescue-junior', '/season/2027/fire-rescue-senior']) {
    assert.ok(urls.includes(href), href);
  }
  assert.ok(!urls.includes('/simulator/fire-rescue'));
  assert.ok(!urls.includes('/season/2027/fire-rescue'));
  assert.equal(urls.length, new Set(urls).size, 'no address twice');
});

// =============================================================================================
// Robot en fête 2027: a category of its own, in French (content/standalone.ts)
// =============================================================================================

/** The entry of Robot en fête 2027. */
function fete(): StandaloneCategory {
  const entry = standaloneCategories.find((category) => category.slug === 'robot-en-fete');
  assert.ok(entry, 'content/standalone.ts has the entry robot-en-fete');
  return entry;
}

/** Every text of an entry, with where it stands. */
function textsOf(value: unknown, at = ''): Array<[at: string, text: string]> {
  if (typeof value === 'string') return [[at, value]];
  if (value && typeof value === 'object') return Object.entries(value).flatMap(([key, inner]) => textsOf(inner, at ? `${at}.${key}` : key));
  return [];
}

test('Robot en fête 2027: a category of its own - in no season, with no age group, and every text of its page and its cards given, in French; its two simulators are « Tri d’entrepôt » and « Logistique intelligente »', async () => {
  assert.deepEqual(standaloneCategories.map((category) => category.slug), ['robot-en-fete']);
  const entry = fete();
  assert.deepEqual([entry.name, entry.lang, entry.platform], ['Robot en fête 2027', 'fr', 'mBot2']);
  // (its lead and its description name both simulators: the design's question 12 to the organiser)
  assert.deepEqual(entry.page, {
    title: 'Robot en fête 2027',
    description:
      'Deux simulateurs du mBot2, entièrement en français, blocs compris : Tri d’entrepôt, la version française de Warehouse Sort, ' +
      'et Logistique intelligente, la mission normale de MakeX Inspire 2024.',
    eyebrow: '2027',
    simulatorEyebrow: 'S’entraîner en ligne',
    open: 'Ouvrir le simulateur',
    poweredByLabel: 'Proposé par',
  });
  assert.equal(
    entry.summary,
    'Deux simulateurs du mBot2, entièrement en français, blocs compris : Tri d’entrepôt, la version française de Warehouse Sort, ' +
      'et Logistique intelligente, la mission normale de MakeX Inspire 2024. ' +
      'Dans le premier, le robot trie des cubes rouges et verts ; dans le second, il range dix cubes jaunes dans huit entrepôts.',
  );
  // (the page's description is the first sentence of its lead)
  assert.ok(entry.summary.startsWith(`${entry.page.description} `));
  // its simulators, named by their mission (the organiser), in this order: the French Warehouse Sort, then the
  // regular mission of MakeX Inspire 2024
  assert.deepEqual(entry.simulators.map((simulator) => simulator.name), ['Tri d’entrepôt', 'Logistique intelligente']);
  const [simulator, logistique] = entry.simulators;
  assert.deepEqual(
    [simulator.href, simulator.mat, simulator.pageTitle],
    ['/simulator/tri-entrepot', '/simulator/warehouse-sort/mat.webp', 'Essaie le simulateur Tri d’entrepôt'],
  );
  assert.match(simulator.summary, /^Construis un programme avec des blocs comme dans mBlock et regarde le mBot2 trier des cubes rouges et verts sur le tapis Inspire : /);
  assert.ok(simulator.summary.includes(' — avec toutes les dispositions des cubes, et le score que donnent les règles de la mission pour débutants. '), simulator.summary);
  assert.match(simulator.summary, / Tout est en français, les blocs aussi\. Le simulateur fonctionne dans le navigateur : pas besoin de robot ni d’installation\.$/);
  assert.deepEqual(simulator.card, {
    heading: 'Simulateur Tri d’entrepôt',
    open: 'Ouvrir le simulateur Tri d’entrepôt',
    matAlt: 'Le tapis du simulateur Tri d’entrepôt, vu de dessus',
    about: 'À propos de Robot en fête 2027',
    labels: ['En français', 'mBot2'],
  });
  // Logistique intelligente: its page, its own mat (the picture its game shows), its sentences and every word of its card
  assert.deepEqual(
    [logistique.href, logistique.mat, logistique.pageTitle],
    ['/simulator/logistique-intelligente', '/simulator/logistique-intelligente/mat.webp', 'Essaie le simulateur Logistique intelligente'],
  );
  assert.equal(
    logistique.summary,
    'Construis un programme avec des blocs comme dans mBlock et regarde le mBot2 ranger dix cubes jaunes dans les entrepôts du tapis MakeX Inspire : ' +
      'deux cubes au plus par entrepôt, le deuxième posé sur le premier — avec le score de la mission normale : 500 points au plus. ' +
      'Tout est en français, les blocs aussi. Le simulateur fonctionne dans le navigateur : pas besoin de robot ni d’installation.',
  );
  // (a no-break space before the dash and between a number and its unit: neither starts a line on a phone)
  assert.ok(!/ —|\d points/.test(logistique.summary), logistique.summary);
  assert.deepEqual(logistique.card, {
    heading: 'Simulateur Logistique intelligente',
    open: 'Ouvrir le simulateur Logistique intelligente',
    matAlt: 'Le tapis du simulateur Logistique intelligente, vu de dessus',
    about: 'À propos de Robot en fête 2027',
    labels: ['En français', 'mBot2'],
  });
  // in no season: no category and no mission of content/seasons.ts is it, and that file does not name it
  for (const season of seasons) assert.ok(!season.categories.some((category) => category.slug === entry.slug || category.name === entry.name), `Season ${season.year}`);
  for (const card of entry.simulators) {
    assert.ok(!missionSimulators.some((mission) => mission.href === card.href), card.name);
    assert.ok(!simulatorSeasons().some((section) => section.simulators.some((seasonCard) => seasonCard.href === card.href)), card.name);
  }
  assert.ok(
    !/robot-en-f[eê]te|Robot en f[eê]te|tri-entrepot|Tri d.entrep[oô]t|logistique-intelligente|Logistique intelligente|standalone/i.test(readFileSync(fromRoot('content/seasons.ts'), 'utf8')),
    'content/seasons.ts does not name it',
  );
  // no age group (the organiser: "pas d'âge affiché"): no field for one, and no text that gives one
  const texts = textsOf(entry);
  assert.ok(!texts.some(([at]) => at.split('.').some((key) => /^(age|ages|ageRange|ageGroup)$/i.test(key))), 'no field for an age');
  for (const [at, text] of texts) assert.ok(!/(?<!\p{L})(ans|âge|ages?|years?)(?!\p{L})|\d\s*[–-]\s*\d/iu.test(text), `${at}: ${text}`);
  // every text of its page and its cards is given (none empty), and written as French is written: a no-break
  // space before : ; ! ?, never one after an opening word; ’ for an apostrophe
  for (const [at, text] of texts) {
    assert.ok(text.trim().length > 0, at);
    assert.ok(!/ [:;!?]/.test(text), `${at}: a plain space before : ; ! ? - ${text}`);
    assert.ok(!/'/.test(text), `${at}: ’, not ' - ${text}`);
    assert.ok(!/ - /.test(text), `${at}: a dash, not a hyphen - ${text}`);
  }
  // in the menu, which is English, a group of its own after the seasons': its name, then its simulators by their
  // name, all French and saying so (lang="fr"), and how many it holds; no English line of it of its own (no menuLabel)
  assert.deepEqual(simulatorMenu().at(-1), {
    label: entry.name,
    href: `/simulator#category-${entry.slug}`,
    lang: entry.lang,
    description: '2 simulators',
    children: [
      { label: 'Tri d’entrepôt', href: '/simulator/tri-entrepot' },
      { label: 'Logistique intelligente', href: '/simulator/logistique-intelligente' },
    ],
  });
  for (const card of entry.simulators) assert.ok(!('menuLabel' in card), card.name);
  // Tri d’entrepôt's mat is Warehouse Sort's picture (the same mission on the same mat), and nothing in public/ has its page's address
  assert.equal(simulator.mat, missionSimulators.find((mission) => mission.name === 'Warehouse Sort')?.mat);
  for (const card of entry.simulators) assert.ok(statSync(fromRoot(`public${card.mat}`)).isFile(), card.mat);
  for (const folder of ['public/simulator/tri-entrepot', 'public/simulator/robot-en-fete']) assert.ok(!existsSync(fromRoot(folder)), `no file or folder at ${folder}`);
  assert.ok(!existsSync(fromRoot('public/robot-en-fete')), 'no file or folder at the address of its page');
  // Logistique intelligente's mat is the one its game shows on its stage, in the folder next to its page (a folder,
  // not a file that would hide the page)
  assert.equal(logistique.mat, logistiqueGame.mat.imageUrl);
  assert.ok(statSync(fromRoot('public/simulator/logistique-intelligente')).isDirectory());
  // its three pages exist; the address Tri d’entrepôt had before its name, never published, is gone (no redirect)
  for (const page of ['src/app/robot-en-fete/page.tsx', 'src/app/simulator/tri-entrepot/page.tsx', 'src/app/simulator/logistique-intelligente/page.tsx']) {
    assert.ok(existsSync(fromRoot(page)), page);
  }
  assert.ok(!existsSync(fromRoot('src/app/simulator/robot-en-fete')), 'no page at /simulator/robot-en-fete');
  // each simulator's page has its address as its own (canonical, share data), and says it is French
  for (const card of entry.simulators) {
    const { metadata } = (await import(`../../app${card.href}/page`)) as { metadata: { alternates?: { canonical?: string }; openGraph?: { url?: string; locale?: string } } };
    assert.deepEqual([metadata.alternates?.canonical, metadata.openGraph?.url, metadata.openGraph?.locale], [card.href, card.href, 'fr_LB'], card.href);
  }
});

test('Robot en fête 2027: its page /robot-en-fete is French (lang="fr" on its texts), with English breadcrumbs, no age, and a part for each of its two simulators, Tri d’entrepôt then Logistique intelligente', async () => {
  const entry = fete();
  const { default: Page, metadata } = (await import('../../app/robot-en-fete/page')) as {
    default: () => Parameters<typeof renderToStaticMarkup>[0];
    metadata: { title?: string; description?: string; alternates?: { canonical?: string }; openGraph?: { url?: string; locale?: string; title?: string } };
  };
  assert.equal(metadata.title, 'Robot en fête 2027');
  assert.equal(metadata.description, entry.page.description);
  assert.equal(metadata.alternates?.canonical, '/robot-en-fete');
  assert.deepEqual([metadata.openGraph?.url, metadata.openGraph?.locale, metadata.openGraph?.title], ['/robot-en-fete', 'fr_LB', 'Robot en fête 2027']);
  const html = renderToStaticMarkup(createElement(Page));
  // the breadcrumbs are the website's own path, in English: Home / Simulator / Robot en fête 2027 - with no lang of their own
  const nav = /<nav aria-label="Breadcrumb"[^>]*>[^]*?<\/nav>/.exec(html)?.[0] ?? '';
  assert.match(nav, /^<nav aria-label="Breadcrumb" class="mb-6">/);
  assert.deepEqual(
    [...nav.matchAll(/<li[^>]*>(?:<a[^>]*href="([^"]+)"[^>]*>|<span[^>]*>)([^<]+)</g)].map((match) => [match[1] ?? null, match[2]]),
    [
      ['/', 'Home'],
      ['/simulator', 'Simulator'],
      [null, 'Robot en fête 2027'],
    ],
  );
  assert.ok(!nav.includes('lang='));
  // the eyebrow, the title, the lead and the robot's pill say lang="fr"; each part about a simulator is inside lang="fr"
  assert.match(html, /<p class="[^"]*" lang="fr">2027<\/p>/);
  assert.match(html, /<h1 class="[^"]*" lang="fr">Robot en fête 2027<\/h1>/);
  assert.ok(html.includes(` lang="fr">${entry.summary}</p>`), 'the lead');
  // (the lead names both simulators)
  for (const card of entry.simulators) assert.ok(entry.summary.includes(card.name), card.name);
  // (the robot, then who it is proposed by: content/standalone.ts `poweredBy`)
  assert.match(html, /<div class="mt-8" lang="fr"><div class="[^"]*"><span class="[^"]*">mBot2<\/span><\/div><p class="[^"]*">Proposé par <span class="[^"]*">Eddy Bachaalany<\/span><\/p><\/div>/);
  const after = html.slice(html.indexOf('<div lang="fr"><section'));
  assert.ok(after.startsWith('<div lang="fr"><section'), 'the parts about the simulators');
  const parts = after.split('<div lang="fr"><section').slice(1);
  assert.equal(parts.length, 2, 'two parts: two simulators');
  assert.equal(after.match(/<section/g)?.length, 2, 'two parts, nothing else after them');
  // in the order of the entry, each with the same eyebrow, its heading, its sentences and one button to its page
  assert.deepEqual(
    parts.map((part) => /<h2[^>]*>([^<]+)<\/h2>/.exec(part)?.[1]),
    ['Essaie le simulateur Tri d’entrepôt', 'Essaie le simulateur Logistique intelligente'],
  );
  entry.simulators.forEach((card, i) => {
    const part = parts[i];
    assert.ok(part.includes('>S’entraîner en ligne<'), `${card.name}: the eyebrow`);
    assert.ok(part.includes(`>${card.summary}</p>`), `${card.name}: the sentences of its simulator`);
    // (one button: seen « Ouvrir le simulateur », heard with the simulator's name - two links of the page never have the same name)
    assert.deepEqual(
      [...part.matchAll(/<a[^>]*href="([^"]+)"[^>]*>([^]*?)<\/a>/g)].map((match) => [match[1], match[2]]),
      [[card.href, `Ouvrir le simulateur<span class="sr-only"> ${card.name}</span>`]],
      card.name,
    );
  });
  // what a screen reader lists: the two links' names differ
  const names = [...after.matchAll(/<a[^>]*>([^]*?)<\/a>/g)].map((match) => match[1].replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ''));
  assert.deepEqual(names, ['Ouvrir le simulateur Tri d’entrepôt', 'Ouvrir le simulateur Logistique intelligente']);
  assert.equal(html.match(/ lang="fr"/g)?.length, 6, 'eyebrow, title, lead, pill and the two parts about the simulators');
  // nothing of a season's category page: no age, no downloads, no photos, no other categories - and no English of those pages
  for (const word of ['Ages', 'years', 'Season', 'Practise online', 'Try the', 'Open the simulator', 'Rules and downloads', 'Gallery', 'photos', 'undefined']) {
    assert.ok(!html.includes(word), word);
  }
});

test('Simulator page: after the seasons, a part of its own for Robot en fête 2027 - in French, with a card like the others for Tri d’entrepôt and one for Logistique intelligente, side by side from 768 px - and the English cards keep their words', async () => {
  const entry = fete();
  const { default: SimulatorPage, metadata } = (await import('../../app/simulator/page')) as {
    default: () => Parameters<typeof renderToStaticMarkup>[0];
    metadata: { description?: string };
  };
  // the page's description names them after the seasons' categories (Season 2027's, then Season 2026's, as the page), in one more English sentence
  assert.match(
    metadata.description ?? '',
    /Warehouse Sort, the beginner mission of the Inspire category \(Season 2026\)\. And Robot en fête 2027 \(in French\): Tri d’entrepôt, the French version of Warehouse Sort, and Logistique intelligente, the regular mission of MakeX Inspire 2024\. Nothing to install\.$/,
  );
  const html = renderToStaticMarkup(createElement(SimulatorPage));
  const start = html.indexOf('<section aria-labelledby="category-robot-en-fete" lang="fr">');
  // after every season: Season 2027, then Season 2026, then it (the organiser's order)
  const season2027 = html.indexOf('<section aria-labelledby="season-2027"');
  const season2026 = html.indexOf('<section aria-labelledby="season-2026"');
  assert.ok(season2027 > 0 && season2026 > season2027 && start > season2026, 'after Season 2027 and Season 2026');
  const part = html.slice(start, html.indexOf('</section>', start) + '</section>'.length);
  // the last part of the page, with its own heading and two cards, in a grid of two columns from 768 px (md)
  assert.equal(html.indexOf('<section', start + 1), -1, 'the last part');
  assert.match(part, /<h2 id="category-robot-en-fete" class="[^"]*">Robot en fête 2027<\/h2>/);
  assert.match(part, /<ul class="mt-8 grid gap-6 md:grid-cols-2"><li /);
  assert.equal(part.match(/<li /g)?.length, 2, 'two cards');
  // each card, in the order of the entry: its picture, its two labels, its name, its sentences and its hint, all in French
  const pictures: Record<string, string> = {
    '/simulator/tri-entrepot': '%2Fsimulator%2Fwarehouse-sort%2Fmat\\.webp',
    '/simulator/logistique-intelligente': '%2Fsimulator%2Flogistique-intelligente%2Fmat\\.webp',
  };
  let from = 0;
  for (const card of entry.simulators) {
    const slug = card.href.split('/').pop();
    const linkStart = part.indexOf(`<a aria-label="${card.card.open}"`, from);
    assert.ok(linkStart > from, `${card.name}: a link named in French after the simulator, after the card before it`);
    const link = part.slice(linkStart, part.indexOf('</a>', linkStart) + 4);
    assert.match(link, new RegExp(`href="${card.href}"`));
    assert.match(link, new RegExp(`aria-describedby="simulator-${slug}-summary"`));
    assert.ok(!link.slice(2).includes('<a '), `${card.name}: no link inside the link`);
    assert.ok(link.includes(`<img alt="${card.card.matAlt}"`) || new RegExp(`<img [^>]*alt="${card.card.matAlt}"`).test(link), `${card.name}: the picture's words`);
    assert.match(link, new RegExp(`<img [^>]*src="[^"]*${pictures[card.href]}`), `${card.name}: its picture`);
    for (const label of card.card.labels) assert.ok(link.includes(`>${label}</span>`), `${card.name}: ${label}`);
    assert.ok(link.includes(`>${card.card.heading}</h3>`), card.name);
    assert.ok(link.includes(`<p id="simulator-${slug}-summary" class="mt-2 flex-1 text-sm leading-relaxed text-ink-600 text-pretty">${card.summary}</p>`), card.name);
    assert.ok(link.includes(`>${card.card.open}<`), card.name);
    // under the card, outside the link, "À propos de" leads to its own page
    const rest = part.slice(linkStart + link.length);
    assert.match(rest, /^<a class="[^"]*" href="\/robot-en-fete">À propos de Robot en fête 2027</);
    from = linkStart + link.length;
  }
  assert.deepEqual(
    [...part.matchAll(/<a aria-label="([^"]+)"/g)].map((match) => match[1]),
    ['Ouvrir le simulateur Tri d’entrepôt', 'Ouvrir le simulateur Logistique intelligente'],
  );
  // who they are proposed by, once, at the end of the part
  assert.equal(part.split('Proposé par').length - 1, 1, 'the credit once');
  // not one English word of the other cards in it, and no age
  for (const word of ['Open the', ' simulator<', 'About', 'The mat of', 'seen from above', 'Season', 'years']) assert.ok(!part.includes(word), word);
  // ... and no French outside it: the seasons' parts are as they were, with no lang of their own
  const before = html.slice(0, start);
  assert.ok(!before.includes('lang='));
  for (const word of ['Simulateur', 'Ouvrir', 'À propos', 'tapis', 'français', 'Logistique']) assert.ok(!before.includes(word), word);
  // the English cards keep the very pieces of text they had: "<name>" " simulator", "About " "<name>" (the server's markers between them)
  const markup = renderToString(createElement(SimulatorPage));
  for (const card of simulatorSeasons().flatMap((section) => section.simulators)) {
    assert.ok(markup.includes(`>${card.name.replace(/&/g, '&amp;')}<!-- --> simulator</h3>`), card.name);
    if (card.about) assert.ok(markup.includes(`About <!-- -->${card.name.replace(/&/g, '&amp;')}`), card.name);
  }
  // (the French cards' words are whole texts: no markers in them)
  assert.ok(markup.includes('>Simulateur Tri d’entrepôt</h3>') && markup.includes('>Simulateur Logistique intelligente</h3>') && markup.includes('>À propos de Robot en fête 2027<'));
});

test('sitemap: the page of Robot en fête 2027 and its two simulators, Tri d’entrepôt then Logistique intelligente, after the seasons, each once - 49 addresses in all', async () => {
  const { default: sitemap } = (await import('../../app/sitemap')) as { default: () => Array<{ url: string; priority?: number }> };
  const entries = sitemap().map((entry) => [entry.url.slice(site.url.length), entry.priority]);
  assert.deepEqual(entries.slice(-3), [
    ['/robot-en-fete', 0.6],
    ['/simulator/tri-entrepot', 0.7],
    ['/simulator/logistique-intelligente', 0.7],
  ]);
  const urls = entries.map(([url]) => url);
  assert.equal(urls.length, new Set(urls).size, 'no address twice');
  // (46 before Logistique intelligente, 47 before the Drone, 48 before the field map shop: each brought its page as
  // the one new address)
  assert.equal(urls.length, 49);
  assert.ok(urls.includes('/shop'), 'the field map shop');
});

test('README: the section of Tri d’entrepôt (Robot en fête 2027), after Warehouse Sort\'s and before Logistique intelligente\'s - its two addresses, its entry outside the seasons, the six examples, the five questions - and every place that counts the games', () => {
  const readme = readFileSync(fromRoot('README.md'), 'utf8');
  const start = readme.indexOf('\n## The Tri d’entrepôt simulator (Robot en fête 2027)\n');
  const end = readme.indexOf('\n## ', start + 1);
  assert.ok(start > readme.indexOf('\n## The Warehouse Sort simulator\n') && readme.indexOf('\n## The Warehouse Sort simulator\n') > 0, 'after the Warehouse Sort section');
  assert.ok(readme.startsWith('\n## The Logistique intelligente simulator (Robot en fête 2027)\n', end), 'and before the Logistique intelligente section');
  const section = readme.slice(start, end);
  const flat = section.replace(/\s+/g, ' ');
  for (const address of ['https://www.makexlebanon.com/simulator/tri-entrepot', 'https://www.makexlebanon.com/robot-en-fete']) assert.ok(flat.includes(address), address);
  // (the simulator's address before its name is nowhere; its game's folder src/simulator/robot-en-fete/ keeps its name)
  assert.ok(!/(?<!src)\/simulator\/robot-en-fete\b/.test(readme), 'the simulator\'s address before its name is nowhere');
  // where it is: its own entry, outside the seasons, which content/seasons.ts does not know
  assert.ok(flat.includes('**`content/standalone.ts`**') && flat.includes('`content/seasons.ts` does not know it'));
  assert.ok(flat.includes('`text={FR_TEXT}`') && flat.includes('its group "Robot en fête 2027" holds the lines "Tri d’entrepôt" and "Logistique intelligente"'));
  // (its line of before, "<simulator> — <category>", is gone with the menu of before; the second simulator is no longer "to come")
  assert.ok(!readme.includes('Tri d’entrepôt — Robot en fête 2027'));
  assert.ok(!/is to come|today one/.test(readme), 'nothing "to come" or "today one" any more');
  // the six examples of its catalog, each with its level and its title, in catalog order, and the points they score
  const rows = [...section.matchAll(/^\| `(fete-[a-z0-9-]+)` \| (starter|intermediate|advanced) \| ([^|]+) \| ([^|]+) \|/gm)];
  assert.deepEqual(
    rows.map((row) => [row[1], row[2], row[3].trim()]),
    FETE_CATALOG.map((card) => [card.id, card.level, card.title]),
  );
  assert.deepEqual(rows.map((row) => row[4].replace(/ on all 24/, '').trim()), ['10', '10', '10', '30', '60', '80']);
  // the five questions of the design, numbered
  for (let q = 1; q <= 5; q++) assert.match(section, new RegExp(`^${q}\\. \\*\\*`, 'm'), `question ${q}`);
  assert.ok(!/^6\. \*\*/m.test(section));
  // every place of the README that counts the games or the simulators counts both simulators of Robot en fête 2027
  const all = readme.replace(/\s+/g, ' ');
  assert.ok(all.includes('The simulators have nine games with examples:'));
  assert.ok(all.includes('**One set of codes for all nine games.**') && all.includes('the ids of all nine games are listed at the top of the file:'));
  assert.ok(all.includes('Lists 1 and 2 hold the ids of all nine games together') && all.includes('- **One address, nine games.**'));
  assert.ok(all.includes('`/simulator` lists the ten simulators: eight by season') && all.includes('lists the ten simulators of two robots and a drone'));
  assert.ok(all.includes("- Tri d’entrepôt (Robot en fête 2027): `'fete-leave-start'`, `'fete-white-line'`, `'fete-cube-colour'`, `'fete-one-cube'`, `'fete-two-cubes'`, `'fete-all-cubes'`"));
  assert.ok(
    all.includes(
      "- Logistique intelligente (Robot en fête 2027): `'logi-ligne-croix'`, `'logi-cube-dessus'`, `'logi-un-cube-e8'`, `'logi-pile-e7'`, `'logi-empiler-e6'`, `'logi-toute-mission'`",
    ),
  );
  assert.ok(all.includes('every id of Tri d’entrepôt with `fete-` and every id of Logistique intelligente with `logi-`'));
  // (the Drone, the ninth game: its ids, its prefix and its field)
  assert.ok(all.includes("- Drone: `'drone-first-hop'`, `'drone-hop-helipad'`, `'drone-window-one'`, `'drone-two-windows'`, `'drone-red-hover'`, `'drone-every-window'`"));
  assert.ok(all.includes('`logi-`, and every id of the Drone with `drone-`'));
  assert.ok(all.includes('Pictures of the seven mats and of the Drone field'));
  // the menu as it is: the group of Robot en fête 2027 lists both, by their name
  assert.ok(all.includes('"Locker Room", "Warehouse Sort"; « Tri d’entrepôt », « Logistique intelligente »)'));
  for (const old of [
    'six games with examples',
    'seven games with examples',
    'all six games',
    'all seven games',
    'One address, six games',
    'One address, seven games',
    'the seven simulators',
    'the eight simulators',
    'Pictures of the six mats',
    '- Robot en fête 2027: `',
    'every id of Robot en fête 2027 with',
    'eight games with examples',
    'all eight games',
    'One address, eight games',
    'the nine simulators',
  ]) {
    assert.ok(!all.includes(old), old);
  }
});

test('README: the section of Logistique intelligente (Robot en fête 2027), after Tri d’entrepôt\'s and before Locker Room\'s - its two addresses, its sub-sections, the six examples as measured, its assumptions, the eighteen questions in French and its known limits', () => {
  const readme = readFileSync(fromRoot('README.md'), 'utf8');
  const start = readme.indexOf('\n## The Logistique intelligente simulator (Robot en fête 2027)\n');
  const end = readme.indexOf('\n## ', start + 1);
  assert.ok(start > readme.indexOf('\n## The Tri d’entrepôt simulator (Robot en fête 2027)\n') && readme.indexOf('\n## The Tri d’entrepôt simulator (Robot en fête 2027)\n') > 0, 'after the Tri d’entrepôt section');
  assert.ok(readme.startsWith('\n## The Locker Room simulator\n', end), 'and before the Locker Room section');
  const section = readme.slice(start, end);
  const flat = section.replace(/\s+/g, ' ');
  for (const address of ['https://www.makexlebanon.com/simulator/logistique-intelligente', 'https://www.makexlebanon.com/robot-en-fete']) assert.ok(flat.includes(address), address);
  // its sub-sections, in this order
  assert.deepEqual(
    [...section.matchAll(/^### (.+)$/gm)].map((match) => match[1]),
    [
      'How the game is put together',
      'The field (measured from the print file)',
      'The cubes and the stacks',
      'The referee',
      'The examples, as measured',
      'What this simulator assumes',
      'Questions for the organiser',
      'What to change, and where',
      'Known limits of Logistique intelligente',
    ],
  );
  // where it is: the second item of the category's simulators, and what follows by itself
  assert.ok(flat.includes('the second item of the `simulators` of Robot en fête 2027 in **`content/standalone.ts`**'));
  assert.ok(flat.includes('the group "Robot en fête 2027" holds the lines "Tri d’entrepôt" and "Logistique intelligente"'));
  assert.ok(flat.includes('« Proposé par Eddy Bachaalany »'));
  for (const file of ['field.ts', 'robot.ts', 'scenario.ts', 'game.ts', 'play.ts', 'samples.ts']) assert.ok(existsSync(fromRoot(`src/simulator/logistique-intelligente/${file}`)), file);
  for (const file of ['LogistiqueSimulator.tsx', 'LogistiqueLoader.tsx', 'SetupList.tsx', 'rules.ts', 'words.ts', 'title.ts']) {
    assert.ok(flat.includes(`\`${file}\``), file);
    assert.ok(existsSync(fromRoot(`src/simulator/ui/logistique-intelligente/${file}`)), file);
  }
  // the six examples of its catalog, each with its level and its title, in catalog order (ids with digits), and the
  // points and end times measured by samples.test.ts
  const rows = [...section.matchAll(/^\| `(logi-[a-z0-9-]+)` \| (starter|intermediate|advanced) \| ([^|]+) \| [^|]+ \| ([^|]+) \| ([^|]+) \|/gm)];
  assert.deepEqual(
    rows.map((row) => [row[1], row[2], row[3].trim()]),
    LOGISTIQUE_CATALOG.map((card) => [card.id, card.level, card.title]),
  );
  assert.deepEqual(
    rows.map((row) => [row[4].replace(/\*\*/g, '').replace(/ \(.*\)$/, '').trim(), row[5].trim()]),
    [
      ['0', '1.85 s'],
      ['0', '3.27 s'],
      ['50', '7.91 s'],
      ['100', '7.05 s'],
      ['100', '22.29 s'],
      ['500', '56.64 s'],
    ],
  );
  // ... and so samples.test.ts pins them
  const samplesTest = readFileSync(fromRoot('src/simulator/logistique-intelligente/samples.test.ts'), 'utf8');
  for (const time of ['1.85', '3.27', '7.91', '7.05', '22.29', '56.64']) assert.ok(samplesTest.includes(time), `samples.test.ts: ${time}`);
  // the robustness, the measured limits and what one step of the screen does, for each example
  for (const id of LOGISTIQUE_CATALOG.map((card) => card.id)) assert.equal(section.match(new RegExp(`^\\| \`${id}\` \\|`, 'gm'))?.length, 3, id);
  // what it assumes: the questions Q1 - Q18 of game.ts, one row each
  for (let q = 1; q <= 18; q++) assert.match(section, new RegExp(`^\\| ${q} \\| `, 'm'), `assumption ${q}`);
  // the eighteen questions for the organiser, in French as the design wrote them, numbered, each with what the
  // simulator does now, and written as French is written
  const questions = section.slice(section.indexOf('### Questions for the organiser'), section.indexOf('### What to change, and where'));
  for (let q = 1; q <= 18; q++) assert.match(questions, new RegExp(`^${q}\\. \\*\\*[^*]+[.?]\\*\\* `, 'm'), `question ${q}`);
  assert.ok(!/^19\. \*\*/m.test(questions));
  // (lines joined, the no-break spaces kept: \s would take them too)
  const questionsFlat = questions.replace(/[ \n]+/g, ' ');
  for (const part of [
    '1. **Taille des entrepôts.** Le texte des règles dit 5 cm × 5 cm (p. 11), le dessin et le tapis 4 cm. Le simulateur utilise 4 cm.',
    '2. **Hauteur du cadre.** Les règles ne la donnent pas. Le simulateur met 5 cm :',
    '12. **Page Robot en fête 2027.**',
    '17. **Pile de trois cubes.**',
    '18. **Cubes qui se touchent par une arête.**',
  ]) {
    assert.ok(questionsFlat.includes(part), part);
  }
  assert.equal(questionsFlat.match(/Le simulateur (dit|met|utilise|enlève|compte|laisse|place|appelle)/g)?.length, 17, 'what the simulator does, in every question but the twelfth');
  const french = questions.split('\n').filter((line) => /^\s*\d+\. \*\*|^ {3,4}\S/.test(line)).join(' ');
  assert.ok(!/ [:;!?%]/.test(french), 'a no-break space before : ; ! ? %');
  assert.ok(!/« | »/.test(french), 'a no-break space inside « »');
  assert.ok(!/'/.test(french), '’, not \'');
  // its known limits
  for (const limit of [
    '**Nothing tips.**',
    'it may jump up to 25 mm sideways',
    'Le cube n est tombé du cube m.',
    '**A stack can be built higher than two**',
    '**The cube is exactly 50 mm**',
    'the robot is perfect',
    "**The frame's height is an assumption**",
    '**The claw holds one cube**',
    '**No example covers E1 or E4**',
  ]) {
    assert.ok(flat.includes(limit), limit);
  }
  // the layers are « dessous / dessus », never « en haut / en bas »
  assert.ok(!/en haut|en bas/.test(section.replace(/«\s*en\s+haut \/ en\s+bas\s*»/g, '')), 'no « en haut » or « en bas » for a layer');
});

test('Robot en fête 2027 is proposed by Eddy Bachaalany: its page and its part of the Simulator page name him, not the academy; the season simulators keep the academy', async () => {
  const fete = standaloneCategories.find((category) => category.slug === 'robot-en-fete');
  assert.ok(fete);
  assert.equal(fete.poweredBy, 'Eddy Bachaalany');
  assert.equal(fete.page.poweredByLabel, 'Proposé par');
  const { POWERED_BY } = await import('./powered-by');
  assert.equal(POWERED_BY, 'RoboHolic Robotics Academy');

  // the Simulator page: the academy's credit right after the seasons, then the French part with its own credit
  const { default: SimulatorPage } = (await import('../../app/simulator/page')) as { default: () => Parameters<typeof renderToStaticMarkup>[0] };
  const html = renderToStaticMarkup(createElement(SimulatorPage));
  const french = /<section[^>]*lang="fr"[^>]*>[^]*?<\/section>/.exec(html)?.[0] ?? '';
  assert.ok(french, 'the French part');
  assert.match(french, /<p[^>]*>Proposé par <span[^>]*>Eddy Bachaalany<\/span><\/p><\/section>$/);
  assert.ok(!french.includes('RoboHolic') && !french.includes('Powered by'), french);
  // (once for the part, after both its cards: Tri d’entrepôt's and Logistique intelligente's)
  assert.equal(french.split('Eddy Bachaalany').length - 1, 1);
  assert.equal(french.match(/<li /g)?.length, fete.simulators.length);
  assert.equal(fete.simulators.length, 2);
  const academy = html.indexOf('Powered by <span class="font-semibold text-ink-700">RoboHolic Robotics Academy</span>');
  assert.ok(
    academy > html.indexOf('<section aria-labelledby="season-2026"') && academy > html.indexOf('<section aria-labelledby="season-2027"') && academy < html.indexOf('lang="fr"'),
    'the academy credit sits between the seasons and the French part',
  );
  assert.equal(html.split('RoboHolic').length - 1, 1, 'the academy is named once');

  // the page /robot-en-fete: the credit in its French hero
  const { default: CategoryPage } = (await import('../../app/robot-en-fete/page')) as { default: () => Parameters<typeof renderToStaticMarkup>[0] };
  const page = renderToStaticMarkup(createElement(CategoryPage));
  assert.match(page, /<div class="mt-8" lang="fr">[^]*?<p[^>]*>Proposé par <span[^>]*>Eddy Bachaalany<\/span><\/p><\/div>/);
  assert.ok(!page.includes('RoboHolic'));
});

test('Team Portal (S9): the link leads to the registration page of the portal, where a school or club signs up and adds its students', () => {
  assert.equal(site.portal.label, 'Team Portal');
  assert.equal(site.portal.href, 'https://make-x2026.vercel.app/registration');
  // (the header, the home page and the Training page all take it from content/site.ts: no address of their own)
  for (const file of ['src/components/Header.tsx', 'src/app/page.tsx', 'src/app/training/page.tsx']) {
    const source = readFileSync(fromRoot(file), 'utf8');
    assert.ok(source.includes('href={site.portal.href}'), file);
    assert.ok(!source.includes('make-x2026'), `${file}: no address written by hand`);
  }
});

test('Simulator page (S2): a box above the list says that running needs a code from 12 December 2026, and where a school, a club or a student gets one', async () => {
  const html = await simulatorPageHtml();
  const start = html.indexOf('<section aria-labelledby="simulator-code-heading"');
  assert.ok(start > 0, 'the box');
  const box = html.slice(start, html.indexOf('</section>', start) + '</section>'.length);
  // above the list: before the first season, inside the page (after the hero)
  assert.ok(start < html.indexOf('<section aria-labelledby="season-2027"'), 'above Season 2027');
  assert.ok(start > html.indexOf('<h1'), 'under the hero');
  assert.match(box, /<h2 id="simulator-code-heading"[^>]*>From 12 December 2026, you need a code to run the simulators<\/h2>/);
  const text = box.replace(/<[^>]+>/g, '');
  for (const sentence of [
    'Each student gets a personal code from their school or club. Without a code you can still look at every simulator, build programs and read the rules.',
    'Schools and clubs: create your account on the Team Portal and add your students. Each student you add gets a code, and your school or club gets a class code for its other students.',
    'Students: ask your teacher for your code.',
    'No school or club? Write to MakeX Lebanon on WhatsApp.',
  ]) {
    assert.ok(text.includes(sentence), sentence);
  }
  assert.match(box, /<strong[^>]*>Schools and clubs:<\/strong>/);
  assert.match(box, /<strong[^>]*>Students:<\/strong>/);
  // two links, each in a new tab: the Team Portal, and a WhatsApp chat with the organiser's number (no text; never the
  // short link site.contact.whatsapp, which no page uses: src/shop/shop-site.test.ts)
  const links = [...box.matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)].map((match) => [/href="([^"]+)"/.exec(match[1])?.[1], match[2], match[1]]);
  assert.deepEqual(
    links.map(([href, label]) => [href, label]),
    [
      [site.portal.href, 'Team Portal'],
      ['https://wa.me/96178859898', 'Write to MakeX Lebanon on WhatsApp'],
    ],
  );
  for (const [, , attributes] of links) {
    assert.match(attributes ?? '', /target="_blank"/);
    assert.match(attributes ?? '', /rel="noopener noreferrer"/);
  }
  // no word names a level, another kind of code, money or a password (design 5.1, 5.2)
  for (const word of [/member/i, /advanced/i, /intermediate/i, /level/i, /mission/i, /\$|USD|fee|pay/i, /password/i, /Free/]) {
    assert.ok(!word.test(text), String(word));
  }
});

test('pages (S2): no page of a simulator says "Free" or "Gratuit": "In the browser." / "Dans le navigateur." (the words are true before and after 12 December)', async () => {
  const folders = readdirSync(fromRoot('src/app/simulator'), { withFileTypes: true }).filter((entry) => entry.isDirectory());
  assert.equal(folders.length, 10, 'the ten pages of the nine simulators (Fire Rescue has two)');
  const pages = ['', ...folders.map((entry) => `/${entry.name}`)];
  for (const folder of pages) {
    const { metadata } = (await import(`../../app/simulator${folder}/page`)) as {
      metadata: { description?: string; openGraph?: { description?: string }; twitter?: { description?: string } };
    };
    for (const description of [metadata.description, metadata.openGraph?.description, metadata.twitter?.description]) {
      assert.ok(description, folder);
      assert.ok(!/\bFree\b|\bfree\b|Gratuit|gratuit/.test(description), `${folder || '/simulator'}: ${description}`);
    }
    const french = folder === '/tri-entrepot' || folder === '/logistique-intelligente';
    if (folder === '') assert.match(metadata.description ?? '', / Nothing to install\.$/);
    else if (french) assert.match(metadata.description ?? '', / Dans le navigateur\./);
    else assert.match(metadata.description ?? '', / In the browser[.,]/);
  }
});
