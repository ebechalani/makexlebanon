/**
 * The client islands of the field map shop in a document (jsdom): a thin smoke test of what the
 * node tests of cart.ts and order-store.ts cannot see - the islands sharing one order, the order
 * kept in the tab, the jumps to a part of the page (focus and history entry), Send refused without
 * a name, the link with its long-message line and the after-send panel, Remove and "Start a new
 * order", an order of both seasons, an order with a map at the organiser's price (its line, the
 * total, the sentence under it, the phone bar, the status region and the message), and the focus on
 * arrival at the part of the Season 2026 maps from another page. Without jsdom (it comes with blockly, and nothing adds it to package.json) the
 * tests are skipped, on purpose: every rule they touch is also tested under node.
 *
 * Run with:  npm run test:shop
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

/**
 * Give Node the few browser globals React needs to draw into a document, at the shop's address
 * (sessionStorage needs one). Returns the function that takes them away again, or null without jsdom.
 */
function withDom(): (() => void) | null {
  let JSDOM: new (html: string, options?: object) => { window: Record<string, unknown> & { close(): void } };
  try {
    ({ JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: typeof JSDOM });
  } catch {
    return null;
  }
  const dom = new JSDOM('<!DOCTYPE html><div id="root"></div>', { pretendToBeVisual: true, url: 'http://localhost/shop' });
  const names = ['self', 'window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'HTMLInputElement', 'HTMLTextAreaElement', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'InputEvent',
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

const textOf = (element: Element | null | undefined): string => (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
const one = <T extends Element = HTMLElement>(selector: string): T => {
  const element = document.querySelector<T>(selector);
  assert.ok(element, `${selector} is on the page`);
  return element;
};
/** What has the focus, in words: a failed assert.equal on the elements themselves would print all of jsdom. */
const focused = (): string => {
  const element = document.activeElement;
  return element ? `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''} "${textOf(element)}"` : 'nothing';
};
const describe = (element: Element): string => `${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''} "${textOf(element)}"`;
/** The status region says its text on the next frame. */
const nextFrame = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 50));

test('islands in a document: add, keep, jump to a part, refuse a Send without a name, send, change, remove, start a new order, order maps of both seasons, and order a map at the organiser\'s price', async (t) => {
  const removeDom = withDom();
  if (!removeDom) {
    t.skip('jsdom is not installed');
    return;
  }
  // a link the test clicks must not lead jsdom away: this runs after React's own listener, so it sees what React did
  // (a click on anything else, such as the summary of the message, does what it does in a browser)
  const prevented: boolean[] = [];
  const onWindowClick = (event: Event): void => {
    // (what React did with each click on the Send link)
    if ((event.target as Element).closest('[data-shop-send]')) prevented.push(event.defaultPrevented);
    if ((event.target as Element).closest('a')) event.preventDefault();
  };
  window.addEventListener('click', onWindowClick);
  // every focus() the islands ask for, with its options
  const focusCalls: Array<{ target: string; options: unknown }> = [];
  const realFocus = window.HTMLElement.prototype.focus;
  window.HTMLElement.prototype.focus = function focus(this: HTMLElement, options?: FocusOptions): void {
    focusCalls.push({ target: describe(this), options });
    realFocus.call(this, options);
  };
  // every scrollIntoView() the islands ask for, with its options (jsdom has none: it does not lay the page out)
  const scrollCalls: Array<{ target: string; options: unknown }> = [];
  const realScrollIntoView = Object.getOwnPropertyDescriptor(window.Element.prototype, 'scrollIntoView');
  window.Element.prototype.scrollIntoView = function scrollIntoView(this: Element, options?: boolean | ScrollIntoViewOptions): void {
    scrollCalls.push({ target: describe(this), options });
  };
  try {
    // (imported once the document is there, as in the browser)
    const { act, createElement, Fragment } = await import('react');
    const { createRoot } = await import('react-dom/client');
    const { AddButtons } = await import('./AddButtons');
    const { CardFeedback } = await import('./CardFeedback');
    const { OrderLines } = await import('./OrderLines');
    const { OrderDetails } = await import('./OrderDetails');
    const { PhoneBar } = await import('./PhoneBar');
    const { LiveRegion } = await import('./LiveRegion');
    const { JumpLink } = await import('./JumpLink');
    const { STORAGE_KEY, isLongLink, orderMessage, whatsappUrl } = await import('./cart');
    const { site } = await import('../../content/site');
    const { shop, shopText } = await import('../../content/shop');

    const card = (product: 'fire-cadet' | 'fire-chief' | '2026-locker-room' | '2026-football' | '2026-code-courier') =>
      createElement('div', { 'data-card': product }, createElement(AddButtons, { product }), createElement(CardFeedback, { product }));
    const Shop = () =>
      createElement(
        Fragment,
        null,
        // (as on the page: the link beside the heading of the Season 2027 maps, then their cards, then the part of the
        // Season 2026 maps, whose heading takes the focus after the jump)
        createElement(JumpLink, { to: 'season-2026', className: 'jump', children: 'See the Season 2026 maps' }),
        card('fire-cadet'),
        card('fire-chief'),
        createElement(
          'section',
          { id: 'season-2026' },
          createElement('h2', { id: 'season-2026-heading', tabIndex: -1 }, 'Season 2026 maps'),
          card('2026-locker-room'),
          card('2026-football'),
          card('2026-code-courier'),
        ),
        createElement('section', { id: 'order' }, createElement('h2', { id: 'order-heading', tabIndex: -1 }, 'Your order'), createElement(OrderLines, { owner: site.name })),
        createElement(OrderDetails),
        createElement(PhoneBar),
        createElement(LiveRegion),
      );
    const container = one('#root');
    let root = createRoot(container);
    await act(async () => root.render(createElement(Shop)));
    const click = async (element: HTMLElement): Promise<void> => act(async () => element.click());
    const type = async (element: HTMLInputElement | HTMLTextAreaElement, value: string): Promise<void> =>
      act(async () => {
        // (React hears a typed value through the element's own setter and an input event)
        const prototype = element.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
        Object.getOwnPropertyDescriptor(prototype, 'value')?.set?.call(element, value);
        element.dispatchEvent(new window.Event('input', { bubbles: true }));
      });
    const tick = async (): Promise<void> => act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    const status = async (): Promise<string> => {
      await nextFrame();
      return textOf(document.querySelector('[data-shop-live]'));
    };
    /** The history state that the Next.js router gives the entry of /shop (it restores only entries with __NA). */
    const ROUTER_STATE = { __NA: true, __PRIVATE_NEXTJS_INTERNALS_TREE: { tree: ['', { children: ['shop', {}] }], renderedSearch: '' } };
    /** What the browser does once a click on a link to #order, #details or #season-2026 has been handled: a new history entry, with no state. */
    const browserJump = (part: 'order' | 'details' | 'season-2026'): void => window.history.pushState(null, '', `#${part}`);
    /**
     * A link to a part of the page ("See your order", "Continue: your details", "See the Season 2026 maps"): its address is the part's plain
     * #id, and the part's heading takes the focus only once the click is over (the browser, which jumps to the part
     * after the click, would take away a focus set during it), without scrolling (the jump has scrolled). The
     * browser's new history entry gets the router's state of the entry the click started from, so that Back and
     * Forward to it show the shop (the router ignores an entry with no state of its own).
     */
    const jump = async (link: HTMLAnchorElement, part: 'order' | 'details' | 'season-2026'): Promise<void> => {
      const heading = one(`#${part}-heading`);
      assert.equal(link.getAttribute('href'), `#${part}`);
      (document.activeElement as HTMLElement | null)?.blur();
      focusCalls.length = 0;
      window.history.replaceState(ROUTER_STATE, '');
      link.click();
      browserJump(part);
      assert.notEqual(document.activeElement, heading, `${textOf(link)}: not during the click`);
      await tick();
      assert.equal(focused(), describe(heading), textOf(link));
      assert.deepEqual(focusCalls, [{ target: describe(heading), options: { preventScroll: true } }], textOf(link));
      assert.equal(window.location.hash, `#${part}`, textOf(link));
      assert.deepEqual(window.history.state, ROUTER_STATE, `${textOf(link)}: the new entry has the router's state`);
    };
    const linkNamed = (text: string, within: Element = document.body): HTMLAnchorElement => {
      const link = [...within.querySelectorAll<HTMLAnchorElement>('a')].find((candidate) => textOf(candidate) === text);
      assert.ok(link, text);
      return link;
    };

    // an empty order: no lines, no details, no bar
    assert.ok(document.querySelector('[data-shop-empty]'), 'the empty order');
    assert.equal(document.querySelector('#details'), null);
    assert.equal(one('[data-shop-bar]').hidden, true);

    // 1. one click on "Add map $60" adds one Fire Cadet map, at once
    await click(one('[aria-label="Add map $60: Fire Cadet field map, no frame"]'));
    assert.deepEqual(
      [...document.querySelectorAll('[data-shop-line]')].map((line) => line.getAttribute('data-shop-line')),
      ['fire-cadet'],
    );
    assert.ok(textOf(one('[data-card="fire-cadet"] [data-shop-feedback]')).startsWith('In your order: 1 map, no frame.'));
    assert.equal(textOf(one('[data-card="fire-chief"] [data-shop-feedback]')), '');
    assert.equal(await status(), 'Added: 1 Fire Cadet field map. Your order: 1 map, $60.');
    assert.equal(window.sessionStorage.getItem(STORAGE_KEY), '{"season":2027,"lines":[{"product":"fire-cadet","maps":1,"frames":0}]}');
    assert.equal(one('[data-shop-bar]').hidden, true, 'never shown without IntersectionObserver');
    // (the row of the maps' steppers and Remove wraps: in a window of 320 px Remove goes under the steppers,
    // where on one line it made every card and the page wider than the screen, as measured in Chromium)
    const mapsRow = one('[data-shop-line="fire-cadet"] [role="group"]').parentElement;
    assert.ok(mapsRow?.className.split(/\s+/).includes('flex-wrap'), `the Maps row wraps: ${mapsRow?.className}`);

    // 2. the islands go and come back (another page of the site, then this one): the order is still there
    await act(async () => root.unmount());
    root = createRoot(container);
    await act(async () => root.render(createElement(Shop)));
    assert.ok(document.querySelector('[data-shop-line="fire-cadet"]'), 'the line came back');
    assert.ok(textOf(one('[data-card="fire-cadet"] [data-shop-feedback]')).startsWith('In your order: 1 map, no frame.'));

    // the links to a part of the page: the card's and the phone bar's "See your order", and "Continue: your details"
    await jump(linkNamed('See your order', one('[data-card="fire-cadet"] [data-shop-feedback]')), 'order');
    await jump(linkNamed('See your order', one('[data-shop-bar]')), 'order');
    await jump(linkNamed('Continue: your details', one('#order')), 'details');
    // a state the router did not write (none, or another one) is not copied: the new entry keeps no state
    for (const before of [null, { other: true }]) {
      window.history.replaceState(before, '');
      linkNamed('Continue: your details', one('#order')).click();
      browserJump('details');
      await tick();
      assert.equal(window.history.state, null, JSON.stringify(before));
    }

    // 3. Send with no name: the click is cancelled, the error shows, the name field has the focus
    const nameField = one<HTMLInputElement>('#shop-name');
    assert.equal(document.querySelector('#shop-name-error'), null, 'no error before a try');
    await click(one('[data-shop-send]'));
    assert.deepEqual(prevented, [true], 'the link was not followed');
    assert.equal(textOf(document.querySelector('#shop-name-error')), 'Enter your name (at least 2 letters).');
    assert.equal(nameField.getAttribute('aria-invalid'), 'true');
    assert.equal(nameField.getAttribute('aria-describedby'), 'shop-name-error');
    assert.equal(focused(), describe(nameField));

    // 4. with a name the error goes, and the link carries the message
    await type(nameField, 'R');
    assert.ok(document.querySelector('#shop-name-error'), 'one letter is still too short');
    await type(nameField, 'Rania Haddad');
    assert.equal(document.querySelector('#shop-name-error'), null);
    await type(one<HTMLInputElement>('#shop-city'), 'Zahle');
    const buyer = { name: 'Rania Haddad', school: '', city: 'Zahle', note: '' };
    const message = orderMessage([{ product: 'fire-cadet', maps: 1, frames: 0 }], buyer);
    assert.equal(one('[data-shop-send]').getAttribute('href'), whatsappUrl(site.contact.phoneHref, message));
    assert.equal(textOf(one('#details pre')), message.replace(/\s+/g, ' '), 'the message as it will be sent');
    assert.ok(message.endsWith('\n\nI accept that the maps must not be copied or printed (all rights reserved).\nPlease confirm my order, and tell me how to pay and how I can get the maps.'));
    assert.equal(document.querySelector('[data-shop-long]'), null, 'a short link');
    // a long link (Arabic with a space every sixth letter, as in cart.test.ts: a letter takes six characters in the
    // link): the line under Send says what to do, and it goes again once the link is short
    const arabic = (count: number): string => Array.from({ length: count }, (_, i) => (i % 6 === 5 ? ' ' : 'ب')).join('');
    const schoolField = one<HTMLInputElement>('#shop-school');
    const cityField = one<HTMLInputElement>('#shop-city');
    const noteField = one<HTMLTextAreaElement>('#shop-note');
    await type(nameField, arabic(shop.limits.name));
    await type(schoolField, arabic(shop.limits.school));
    await type(cityField, arabic(shop.limits.city));
    await type(noteField, arabic(shop.limits.note));
    assert.ok(isLongLink(one('[data-shop-send]').getAttribute('href') ?? ''), 'a long link');
    assert.equal(textOf(one('[data-shop-long]')), shopText.longMessage);
    await type(noteField, '');
    assert.equal(isLongLink(one('[data-shop-send]').getAttribute('href') ?? ''), false, 'short again');
    assert.equal(document.querySelector('[data-shop-long]'), null, 'short again');
    // (back to the details above)
    await type(nameField, 'Rania Haddad');
    await type(schoolField, '');
    await type(cityField, 'Zahle');
    assert.equal(one('[data-shop-send]').getAttribute('href'), whatsappUrl(site.contact.phoneHref, message));
    // the line by Send, which the Send link points to
    assert.equal(textOf(one('#shop-accept')), 'By sending your order, you accept that the maps must not be copied or printed.');
    assert.equal(one('[data-shop-send]').getAttribute('aria-describedby'), 'shop-accept shop-send-hint');
    assert.equal(textOf(one('[data-shop-send]')), 'Send the order on WhatsApp');
    // (on one line at 360 px, as measured in Chromium: the short label, less padding below 640 px, and 48 px tall, so at least 44 px)
    const sendClasses = one('[data-shop-send]').className.split(/\s+/);
    for (const name of ['min-h-12', 'w-full', 'px-3', 'sm:px-5']) assert.ok(sendClasses.includes(name), name);
    assert.ok(!sendClasses.includes('px-5'), 'no wide padding on a phone');

    // the message on the page: its control says Show, then Hide while it is shown; a line says what the * do in WhatsApp
    const preview = one<HTMLDetailsElement>('[data-shop-preview]');
    const summary = one('[data-shop-preview] summary');
    assert.deepEqual([preview.open, textOf(summary)], [false, 'Show the WhatsApp message']);
    await click(summary);
    // (the browser tells that it opened on the next task)
    await tick();
    assert.deepEqual([preview.open, textOf(summary)], [true, 'Hide the WhatsApp message']);
    assert.equal(textOf(one('[data-shop-preview] p')), 'In WhatsApp, the words between two * signs show in bold.');
    assert.ok(textOf(one('[data-shop-preview] pre')).startsWith('*Field map order (Season 2027)*'), 'the message itself keeps its *');
    await click(summary);
    await tick();
    assert.deepEqual([preview.open, textOf(summary)], [false, 'Show the WhatsApp message']);
    focusCalls.length = 0;
    scrollCalls.length = 0;
    await click(one('[data-shop-send]'));
    assert.deepEqual(prevented, [true, false], 'the link was followed');
    await tick();
    const sentHeading = one('[data-shop-sent] h3');
    assert.equal(textOf(sentHeading), 'Last step: press Send in WhatsApp');
    assert.equal(focused(), describe(sentHeading));
    // the whole panel is scrolled into view, only as far as needed (its buttons too, when Send was pressed low on
    // the screen), and then its heading takes the focus without scrolling again
    assert.deepEqual(scrollCalls, [{ target: describe(one('[data-shop-sent]')), options: { block: 'nearest' } }]);
    assert.deepEqual(focusCalls, [{ target: describe(sentHeading), options: { preventScroll: true } }]);
    assert.equal(document.querySelector('[data-shop-send]'), null, 'the panel replaces the link');
    const again = [...document.querySelectorAll<HTMLAnchorElement>('[data-shop-sent] a')].find((link) => textOf(link) === 'Open WhatsApp again');
    assert.equal(again?.getAttribute('href'), whatsappUrl(site.contact.phoneHref, message));
    assert.equal(again?.getAttribute('target'), '_blank');

    // changing the order brings the link back, with the new message
    await click(one('[aria-label="One map more: Fire Cadet field map"]'));
    assert.equal(document.querySelector('[data-shop-sent]'), null);
    assert.equal(one('[data-shop-send]').getAttribute('href'), whatsappUrl(site.contact.phoneHref, orderMessage([{ product: 'fire-cadet', maps: 2, frames: 0 }], buyer)));
    assert.equal(await status(), 'Fire Cadet field map: 2 maps, no frame. Your order: 2 maps, $120.');
    assert.equal(one('#shop-name').getAttribute('aria-invalid'), null);

    // 5. "Start a new order": no lines, the fields cleared, the tab's order taken away
    await click(one('[data-shop-send]'));
    await tick();
    const restart = [...document.querySelectorAll<HTMLButtonElement>('[data-shop-sent] button')].find((button) => textOf(button) === 'Start a new order');
    assert.ok(restart, 'Start a new order');
    await click(restart);
    assert.equal(document.querySelector('[data-shop-lines]'), null);
    assert.ok(document.querySelector('[data-shop-empty]'));
    assert.equal(document.querySelector('#details'), null);
    assert.equal(window.sessionStorage.getItem(STORAGE_KEY), null);
    assert.equal(focused(), describe(one('#order-heading')));
    assert.equal(await status(), 'Your order is empty.');

    // a new order starts with empty fields; Remove moves the focus to the next line, then to the heading
    await click(one('[aria-label="Add map $60: Fire Cadet field map, no frame"]'));
    await click(one('[aria-label="Add map with frame $75: Fire Chief field map"]'));
    assert.equal(one<HTMLInputElement>('#shop-name').value, '');
    assert.equal(one<HTMLInputElement>('#shop-city').value, '');
    assert.equal(await status(), 'Added: 1 Fire Chief field map with a frame. Your order: 2 maps, 1 frame, $135.');
    const removeOf = (title: string): HTMLButtonElement => {
      const button = [...document.querySelectorAll<HTMLButtonElement>('[data-shop-line] button')].find((candidate) => textOf(candidate) === `Remove ${title}`);
      assert.ok(button, `Remove ${title}`);
      return button;
    };
    await click(removeOf('Fire Cadet field map'));
    assert.equal(focused(), describe(removeOf('Fire Chief field map')));
    assert.equal(await status(), 'Removed: Fire Cadet field map. Your order: 1 map, 1 frame, $75.');
    await click(removeOf('Fire Chief field map'));
    assert.equal(focused(), describe(one('#order-heading')));
    assert.equal(await status(), 'Removed: Fire Chief field map. Your order is empty.');
    assert.equal(window.sessionStorage.getItem(STORAGE_KEY), null);

    // 6. an order of both seasons: each line at the price of its season, one message with a heading over each season
    await click(one('[aria-label="Add map $60: Fire Cadet field map, no frame"]'));
    await click(one('[aria-label="Add map with frame $50: Locker Room field map"]'));
    assert.equal(await status(), 'Added: 1 Locker Room field map with a frame. Your order: 2 maps, 1 frame, $110.');
    assert.equal(
      window.sessionStorage.getItem(STORAGE_KEY),
      '{"season":2027,"lines":[{"product":"fire-cadet","maps":1,"frames":0},{"product":"2026-locker-room","maps":1,"frames":1}]}',
    );
    assert.deepEqual(
      [...document.querySelectorAll('[data-shop-line]')].map((line) => [line.getAttribute('data-shop-line'), textOf(line.querySelector('.tabular-nums'))]),
      [
        ['fire-cadet', '$60'],
        ['2026-locker-room', '$50'],
      ],
    );
    assert.equal(textOf([...document.querySelectorAll('#order dd')].at(-1)), '$110', 'the total');
    assert.ok(textOf(one('[data-card="2026-locker-room"] [data-shop-feedback]')).startsWith('In your order: 1 map, 1 with a frame.'));
    await jump(linkNamed('Continue: your details', one('#order')), 'details');
    await type(one<HTMLInputElement>('#shop-name'), 'Rania Haddad');
    const both = [
      { product: 'fire-cadet' as const, maps: 1, frames: 0 },
      { product: '2026-locker-room' as const, maps: 1, frames: 1 },
    ];
    const bothBuyer = { name: 'Rania Haddad', school: '', city: '', note: '' };
    const sentText = (): string => new URL(one('[data-shop-send]').getAttribute('href') ?? '').searchParams.get('text') ?? '';
    assert.equal(sentText(), orderMessage(both, bothBuyer));
    assert.ok(sentText().startsWith('*Field map order (Seasons 2027 and 2026)*'), sentText());
    assert.ok(sentText().includes('\nSeason 2026:\n2. Locker Room field map: 1 map, 1 with a frame ($50)\n'), sentText());
    // Remove across the seasons: the focus moves to the line that is left; the message names one season again
    await click(removeOf('Fire Cadet field map'));
    assert.equal(focused(), describe(removeOf('Locker Room field map')));
    assert.ok(sentText().startsWith('*Field map order (Season 2026)*'), sentText());

    // 7. the prices of 2026-12-09. Football has its own price. Code Courier is at the organiser's price: its buttons
    // name no amount, its line shows the organiser's words where an amount would stand and no frame price, the total
    // counts the other lines on a row of its own, and a sentence under it names the map; the phone bar, the status
    // region and the message follow
    const lineTexts = (): Array<[string | null, string]> =>
      [...document.querySelectorAll('[data-shop-line]')].map((line) => [line.getAttribute('data-shop-line'), textOf(line.querySelector('.tabular-nums'))]);
    const sums = (): string[] => [...document.querySelectorAll('#order dd')].map((cell) => textOf(cell));
    const totalCell = (): Element | null | undefined => [...document.querySelectorAll('#order dd')].at(-1)?.parentElement;
    assert.deepEqual([...one('[data-card="2026-football"]').querySelectorAll('button')].map((button) => textOf(button)), ['Add map $50', 'Add map with frame $65']);
    assert.deepEqual([...one('[data-card="2026-code-courier"]').querySelectorAll('button')].map((button) => textOf(button)), ['Add map', 'Add map with frame']);
    await click(one('[aria-label="Add map with frame $65: Football field map"]'));
    assert.equal(await status(), 'Added: 1 Football field map with a frame. Your order: 2 maps, 2 frames, $115.');
    assert.deepEqual(sums(), ['2', '2', '$115']);
    assert.equal(textOf(one('[data-shop-bar] p')), '2 maps, 2 frames · $115');
    assert.equal(document.querySelector('[data-shop-organiser]'), null, 'only priced lines: no sentence under the total');
    assert.ok(!totalCell()?.classList.contains('col-span-3'), 'the total beside the maps and the frames');
    await click(one('[aria-label="Add map with frame: Code Courier field map, price from the organiser"]'));
    assert.equal(await status(), 'Added: 1 Code Courier field map with a frame. Your order: 3 maps, 3 frames, $115 + price from the organiser.');
    assert.deepEqual(lineTexts(), [
      ['2026-locker-room', '$50'],
      ['2026-football', '$65'],
      ['2026-code-courier', 'Price from the organiser'],
    ]);
    // (the frame price beside the frame stepper of a priced line only: no amount at all on the line of Code Courier)
    assert.ok(textOf(one('[data-shop-line="2026-football"]')).includes('(+$15 each)'));
    assert.ok(!/[$]|each/.test(textOf(one('[data-shop-line="2026-code-courier"]'))), textOf(one('[data-shop-line="2026-code-courier"]')));
    // the counts count every line; the total counts the priced lines
    assert.deepEqual(sums(), ['3', '3', '$115 + price from the organiser']);
    assert.ok(totalCell()?.classList.contains('col-span-3'), 'a total with words takes a row of its own');
    assert.equal(textOf(one('[data-shop-organiser]')), 'On WhatsApp, MakeX Lebanon (the organiser) gives you the price of the Code Courier map, with or without a frame. This price is not in the total.');
    assert.equal(textOf(one('[data-shop-bar] p')), '3 maps, 3 frames · $115 + price from the organiser');
    assert.ok(textOf(one('[data-card="2026-code-courier"] [data-shop-feedback]')).startsWith('In your order: 1 map, 1 with a frame.'));
    assert.ok(sentText().includes('\n3. Code Courier field map: 1 map, 1 with a frame (price from the organiser)\n\n*Total: $115 + price from the organiser for 1 map* (3 maps, 3 frames)\n'), sentText());
    // its steppers work as on any line
    await click(one('[aria-label="One map more: Code Courier field map"]'));
    assert.equal(await status(), 'Code Courier field map: 2 maps, 1 with a frame. Your order: 4 maps, 3 frames, $115 + price from the organiser.');
    assert.ok(sentText().includes('*Total: $115 + price from the organiser for 2 maps* (4 maps, 3 frames)'), sentText());
    // only maps at the organiser's price: no amount anywhere in the order, on the bar, in the status region or in the message
    await click(removeOf('Locker Room field map'));
    await click(removeOf('Football field map'));
    assert.equal(await status(), 'Removed: Football field map. Your order: 2 maps, 1 frame, price from the organiser.');
    assert.deepEqual(lineTexts(), [['2026-code-courier', 'Price from the organiser']]);
    assert.deepEqual(sums(), ['2', '1', 'Price from the organiser']);
    assert.equal(textOf(one('[data-shop-bar] p')), '2 maps, 1 frame · price from the organiser');
    assert.ok(!textOf(one('#order')).includes('$'), textOf(one('#order')));
    assert.ok(sentText().includes('\n1. Code Courier field map: 2 maps, 1 with a frame (price from the organiser)\n\n*Total: price from the organiser* (2 maps, 1 frame)\n'), sentText());
    assert.ok(!sentText().includes('$'), sentText());
    // (the tab keeps the map and its numbers, never a price or the organiser's words)
    assert.equal(window.sessionStorage.getItem(STORAGE_KEY), '{"season":2027,"lines":[{"product":"2026-code-courier","maps":2,"frames":1}]}');
    // the link beside the heading of the Season 2027 maps: a jump to the part of the Season 2026 maps, like the others
    await jump(linkNamed('See the Season 2026 maps'), 'season-2026');

    await act(async () => root.unmount());
  } finally {
    window.HTMLElement.prototype.focus = realFocus;
    if (realScrollIntoView) Object.defineProperty(window.Element.prototype, 'scrollIntoView', realScrollIntoView);
    else delete (window.Element.prototype as Partial<Element>).scrollIntoView;
    window.removeEventListener('click', onWindowClick);
    removeDom();
  }
});

test('the part of the Season 2026 maps, reached from another page: its heading takes the focus only when the router has jumped there', async (t) => {
  const removeDom = withDom();
  if (!removeDom) {
    t.skip('jsdom is not installed');
    return;
  }
  // every focus() asked for, with its options
  const focusCalls: Array<{ target: string; options: unknown }> = [];
  const realFocus = window.HTMLElement.prototype.focus;
  window.HTMLElement.prototype.focus = function focus(this: HTMLElement, options?: FocusOptions): void {
    focusCalls.push({ target: describe(this), options });
    realFocus.call(this, options);
  };
  // After the router's own jump (history.pushState) the part is not :target, while after the browser's (a first visit
  // or a reload) it is. jsdom matches :target on the address alone, as after the browser's jump; this stand-in answers
  // as after the router's.
  const realMatches = window.Element.prototype.matches;
  const routerJumped = (on: boolean): void => {
    window.Element.prototype.matches = on
      ? function matches(this: Element, selectors: string): boolean {
          return selectors === ':target' ? false : realMatches.call(this, selectors);
        }
      : realMatches;
  };
  try {
    const { act, createElement, Fragment } = await import('react');
    const { createRoot } = await import('react-dom/client');
    const { FocusOnArrival } = await import('./JumpLink');
    // (a field elsewhere on the page, and the part with its heading; the island mounts with the page, after the jump)
    const Page = ({ arrived }: { arrived: boolean }) =>
      createElement(
        Fragment,
        null,
        createElement('input', { id: 'field', 'aria-label': 'A field' }),
        createElement(
          'section',
          { id: 'season-2026' },
          arrived ? createElement(FocusOnArrival, { to: 'season-2026' }) : null,
          createElement('h2', { id: 'season-2026-heading', tabIndex: -1 }, 'Season 2026 maps'),
        ),
      );
    const arrive = async (hash: string, before?: () => void): Promise<string> => {
      const root = createRoot(one('#root'));
      await act(async () => root.render(createElement(Page, { arrived: false })));
      window.history.replaceState(null, '', hash);
      (document.activeElement as HTMLElement | null)?.blur();
      before?.();
      focusCalls.length = 0;
      await act(async () => root.render(createElement(Page, { arrived: true })));
      const result = document.activeElement === document.body ? 'body' : focused();
      await act(async () => root.unmount());
      return result;
    };
    const body = 'body';

    const isTarget = (): boolean | undefined => document.getElementById('season-2026')?.matches(':target');
    // 1. a first visit or a reload of /shop#season-2026: the part is :target; nothing to do
    assert.equal(await arrive('#season-2026', () => assert.equal(isTarget(), true, 'the part is :target')), body);
    assert.deepEqual(focusCalls, [], 'the part is :target: no focus()');
    // 2. through a link of /kits, /season/2026 or /contact: the router has scrolled there; the heading takes the focus
    routerJumped(true);
    assert.equal(
      await arrive('#season-2026', () => assert.equal(isTarget(), false, 'the part is not :target')),
      'h2#season-2026-heading "Season 2026 maps"',
    );
    assert.deepEqual(focusCalls, [{ target: 'h2#season-2026-heading "Season 2026 maps"', options: { preventScroll: true } }]);
    // 3. the visitor has already moved the focus: it stays where it is
    assert.equal(await arrive('#season-2026', () => one('#field').focus()), 'input#field ""');
    assert.deepEqual(focusCalls, []);
    // 4. another part of the page (#order, #details): never
    assert.equal(await arrive('#order'), body);
    assert.deepEqual(focusCalls, []);
  } finally {
    window.Element.prototype.matches = realMatches;
    window.HTMLElement.prototype.focus = realFocus;
    removeDom();
  }
});

test('a link of another page to a part of the shop: its click first stops the smooth scroll of the page, before the router runs', async (t) => {
  const removeDom = withDom();
  if (!removeDom) {
    t.skip('jsdom is not installed');
    return;
  }
  // What happens, in order: the island's window.scrollTo, and the click handlers of the links (a Next.js link runs its
  // router there). Tab scrolls smoothly to the link it focuses (html has scroll-behavior: smooth); Enter pressed while
  // that scroll runs would let it carry on in the shop after the router has scrolled to the part (measured in Chromium).
  const events: string[] = [];
  const realScrollTo = window.scrollTo;
  const realScrollY = Object.getOwnPropertyDescriptor(window, 'scrollY');
  Object.defineProperty(window, 'scrollY', { value: 640, configurable: true, writable: true });
  window.scrollTo = ((options: ScrollToOptions) => {
    events.push(`scrollTo ${JSON.stringify(options)}`);
  }) as typeof window.scrollTo;
  // the links must not lead jsdom away (this runs after React's own listener)
  const stay = (event: Event): void => {
    if ((event.target as Element).closest('a')) event.preventDefault();
  };
  window.addEventListener('click', stay);
  try {
    const { act, createElement, Fragment } = await import('react');
    const { createRoot } = await import('react-dom/client');
    const { StopScrollOnShopLinks } = await import('./StopScrollOnShopLinks');
    const link = (href: string, text: string) => createElement('a', { href, onClick: () => events.push(`router ${href}`) }, createElement('span', null, text));
    const Page = ({ island }: { island: boolean }) =>
      createElement(
        Fragment,
        null,
        island ? createElement(StopScrollOnShopLinks) : null,
        link('/shop#season-2026', 'Order a Season 2026 map'),
        link('/contact', 'Contact the organisers'),
        link('#season-2026', 'See the Season 2026 maps'),
      );
    const root = createRoot(one('#root'));
    await act(async () => root.render(createElement(Page, { island: true })));
    /** A click on the words of the link (Enter on a focused link fires the same click), and what it set off. */
    const click = async (href: string, init: MouseEventInit = {}): Promise<string[]> => {
      events.length = 0;
      await act(async () => {
        one(`a[href="${href}"] span`).dispatchEvent(new window.MouseEvent('click', { bubbles: true, cancelable: true, button: 0, ...init }));
      });
      return [...events];
    };

    // the link to the part of the Season 2026 maps: the running scroll stops where it is, then the router runs
    assert.deepEqual(await click('/shop#season-2026'), ['scrollTo {"top":640,"behavior":"instant"}', 'router /shop#season-2026']);
    // a link to another page, and the jump link of /shop (a plain #id link, whose smooth jump stays): nothing is stopped
    assert.deepEqual(await click('/contact'), ['router /contact']);
    assert.deepEqual(await click('#season-2026'), ['router #season-2026']);
    // a click that opens a new tab or window, which the router leaves to the browser: this page keeps its scroll
    for (const key of ['ctrlKey', 'metaKey', 'shiftKey', 'altKey'] as const) {
      assert.deepEqual(await click('/shop#season-2026', { [key]: true }), ['router /shop#season-2026'], key);
    }
    // once the island is gone, it stops nothing
    await act(async () => root.render(createElement(Page, { island: false })));
    assert.deepEqual(await click('/shop#season-2026'), ['router /shop#season-2026'], 'after the island has gone');
    await act(async () => root.unmount());
  } finally {
    window.removeEventListener('click', stay);
    window.scrollTo = realScrollTo;
    if (realScrollY) Object.defineProperty(window, 'scrollY', realScrollY);
    else Reflect.deleteProperty(window, 'scrollY');
    removeDom();
  }
});
