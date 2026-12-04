/**
 * The client islands of the field map shop in a document (jsdom): a thin smoke test of what the
 * node tests of cart.ts and order-store.ts cannot see - the islands sharing one order, the order
 * kept in the tab, Send refused without a name, the link and the after-send panel, Remove and
 * "Start a new order". Without jsdom (it comes with blockly, and nothing adds it to package.json)
 * the test is skipped, on purpose: every rule it touches is also tested under node.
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

test('islands in a document: add, keep, refuse a Send without a name, send, change, remove, and start a new order', async (t) => {
  const removeDom = withDom();
  if (!removeDom) {
    t.skip('jsdom is not installed');
    return;
  }
  // a link the test clicks must not lead jsdom away: this runs after React's own listener, so it sees what React did
  const prevented: boolean[] = [];
  const onWindowClick = (event: Event): void => {
    // (what React did with each click on the Send link)
    if ((event.target as Element).closest('[data-shop-send]')) prevented.push(event.defaultPrevented);
    event.preventDefault();
  };
  window.addEventListener('click', onWindowClick);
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
    const { STORAGE_KEY, orderMessage, whatsappUrl } = await import('./cart');
    const { site } = await import('../../content/site');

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

    // 2. the islands go and come back (another page of the site, then this one): the order is still there
    await act(async () => root.unmount());
    root = createRoot(container);
    await act(async () => root.render(createElement(Shop)));
    assert.ok(document.querySelector('[data-shop-line="fire-cadet"]'), 'the line came back');
    assert.ok(textOf(one('[data-card="fire-cadet"] [data-shop-feedback]')).startsWith('In your order: 1 map, no frame.'));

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
    assert.equal(document.querySelector('[data-shop-long]'), null, 'a short link');
    await click(one('[data-shop-send]'));
    assert.deepEqual(prevented, [true, false], 'the link was followed');
    await tick();
    const sentHeading = one('[data-shop-sent] h3');
    assert.equal(textOf(sentHeading), 'Last step: press Send in WhatsApp');
    assert.equal(focused(), describe(sentHeading));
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
    window.removeEventListener('click', onWindowClick);
    removeDom();
  }
});
