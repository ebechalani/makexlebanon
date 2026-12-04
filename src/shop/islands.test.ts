/**
 * The client islands of the field map shop in a document (jsdom): a thin smoke test of what the
 * node tests of cart.ts and order-store.ts cannot see - the islands sharing one order, the order
 * kept in the tab, the jumps to a part of the page (focus and history entry), Send refused without
 * a name, the link with its long-message line and the after-send panel, Remove and "Start a new
 * order". Without jsdom (it comes with blockly, and nothing adds it to package.json) the test is
 * skipped, on purpose: every rule it touches is also tested under node.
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

test('islands in a document: add, keep, jump to a part, refuse a Send without a name, send, change, remove, and start a new order', async (t) => {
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
    const { STORAGE_KEY, isLongLink, orderMessage, whatsappUrl } = await import('./cart');
    const { site } = await import('../../content/site');
    const { shop, shopText } = await import('../../content/shop');

    const card = (product: 'fire-cadet' | 'fire-chief') =>
      createElement('div', { 'data-card': product }, createElement(AddButtons, { product }), createElement(CardFeedback, { product }));
    const Shop = () =>
      createElement(
        Fragment,
        null,
        card('fire-cadet'),
        card('fire-chief'),
        createElement('section', { id: 'order' }, createElement('h2', { id: 'order-heading', tabIndex: -1 }, 'Your order'), createElement(OrderLines)),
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
    /** What the browser does once a click on a link to #order or #details has been handled: a new history entry, with no state. */
    const browserJump = (part: 'order' | 'details'): void => window.history.pushState(null, '', `#${part}`);
    /**
     * A link to a part of the page ("See your order", "Continue: your details"): its address is the part's plain
     * #id, and the part's heading takes the focus only once the click is over (the browser, which jumps to the part
     * after the click, would take away a focus set during it), without scrolling (the jump has scrolled). The
     * browser's new history entry gets the router's state of the entry the click started from, so that Back and
     * Forward to it show the shop (the router ignores an entry with no state of its own).
     */
    const jump = async (link: HTMLAnchorElement, part: 'order' | 'details'): Promise<void> => {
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

    await act(async () => root.unmount());
  } finally {
    window.HTMLElement.prototype.focus = realFocus;
    if (realScrollIntoView) Object.defineProperty(window.Element.prototype, 'scrollIntoView', realScrollIntoView);
    else delete (window.Element.prototype as Partial<Element>).scrollIntoView;
    window.removeEventListener('click', onWindowClick);
    removeDom();
  }
});
