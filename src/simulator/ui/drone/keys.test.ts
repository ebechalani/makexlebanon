/**
 * The keyboard of the Drone simulator (./keys.ts, design 4.3 and 6.4): the keys by event.code (so
 * an AZERTY keyboard flies with the same four keys: KeyW is its Z), the share of a key (60 %, 25 %
 * with Shift; Up + Right 0.424 and 0.424 - a diagonal is not faster), the things that keep their
 * keys; and, in a document (jsdom, when it is installed - the tests are skipped without it), the one
 * listener: a widget that used a key first, a pop-up of the block editor in the page's body, the
 * site's menu outside the flight part, a key held across Go, a key let go outside the flight part,
 * modifiers, repeats, leaving the window - and a real run flown with the keys. And what the reviews
 * of the screen found: Space or Enter after Go pressed Finished, Space scrolled the stage away, a key
 * aimed at the block editor flew nothing without a word, a key held through Stop flew again with the
 * next key, and a key held from one run into the next counted again.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { NO_STICKS, createWorld, wantedFromSticks, type Sticks } from '../../drone/flight';
import { DRONE } from '../../drone/numbers';
import { createDroneSim } from '../../drone/sim';
import { tickUntil } from '../../drone/test-helpers';
import { ACTION_KEYS, FINE_KEYS, FLIGHT_KEYS, actionOf, attachKeys, ignoresKeys, isFlightKey, keySticks, type KeyAction, type KeyHandlers } from './keys';

const near = (a: number, b: number, eps = 1e-9): boolean => Math.abs(a - b) < eps;
const held = (...codes: string[]): ReadonlySet<string> => new Set(codes);

test('the key map, by event.code: W S up and down, A D turn, the arrows fly; T take off, L land, Escape stop; Shift slow', () => {
  assert.deepEqual([...FLIGHT_KEYS], ['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  assert.deepEqual({ ...ACTION_KEYS }, { KeyT: 'take-off', KeyL: 'land', Escape: 'stop' });
  assert.deepEqual([...FINE_KEYS], ['ShiftLeft', 'ShiftRight']);
  for (const code of FLIGHT_KEYS) assert.equal(isFlightKey(code), true, code);
  for (const code of ['KeyT', 'KeyL', 'Escape', 'ShiftLeft', 'KeyZ', 'KeyQ', 'Space', '']) assert.equal(isFlightKey(code), false, code);
  assert.deepEqual(['KeyT', 'KeyL', 'Escape', 'KeyW', 'toString', '__proto__', 'constructor'].map(actionOf), ['take-off', 'land', 'stop', null, null, null, null]);
  // each key on its axis (the sticks: throttle up, yaw a right turn, pitch forward, roll to the right)
  const share = DRONE.KEY_SHARE;
  assert.deepEqual(keySticks(held('KeyW'), false), { ...NO_STICKS, throttle: share });
  assert.deepEqual(keySticks(held('KeyS'), false), { ...NO_STICKS, throttle: -share });
  assert.deepEqual(keySticks(held('KeyA'), false), { ...NO_STICKS, yaw: -share });
  assert.deepEqual(keySticks(held('KeyD'), false), { ...NO_STICKS, yaw: share });
  assert.deepEqual(keySticks(held('ArrowUp'), false), { ...NO_STICKS, pitch: share });
  assert.deepEqual(keySticks(held('ArrowDown'), false), { ...NO_STICKS, pitch: -share });
  assert.deepEqual(keySticks(held('ArrowLeft'), false), { ...NO_STICKS, roll: -share });
  assert.deepEqual(keySticks(held('ArrowRight'), false), { ...NO_STICKS, roll: share });
  // two opposite keys cancel; other keys are not flight keys
  assert.deepEqual(keySticks(held('KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'KeyT', 'ShiftLeft'), false), NO_STICKS);
  assert.deepEqual(keySticks(held(), true), NO_STICKS);
});

test('a key gives 60 % of a full stick, 25 % with Shift; Up + Right 0.424 and 0.424 (with Shift 0.177): a diagonal is not faster', () => {
  assert.deepEqual([DRONE.KEY_SHARE, DRONE.FINE_SHARE], [0.6, 0.25]);
  assert.deepEqual(keySticks(held('ArrowUp'), true), { ...NO_STICKS, pitch: 0.25 });
  const diagonal = keySticks(held('ArrowUp', 'ArrowRight'), false);
  assert.ok(near(diagonal.pitch, 0.424, 5e-4) && near(diagonal.roll, 0.424, 5e-4), JSON.stringify(diagonal));
  assert.ok(near(Math.hypot(diagonal.pitch, diagonal.roll), DRONE.KEY_SHARE));
  const fine = keySticks(held('ArrowUp', 'ArrowRight', 'ShiftLeft'), true);
  assert.ok(near(fine.pitch, 0.177, 5e-4) && near(fine.roll, 0.177, 5e-4), JSON.stringify(fine));
  // as speeds: 60 cm/s along the diagonal, as one key straight (not 84.9)
  const world = createWorld();
  const one = wantedFromSticks(world.drone, keySticks(held('ArrowUp'), false));
  const two = wantedFromSticks(world.drone, diagonal);
  assert.ok(near(Math.hypot(one.vx, one.vy), 60) && near(Math.hypot(two.vx, two.vy), 60));
  // the climb and the turn keys are not changed by the arrows
  assert.equal(keySticks(held('ArrowUp', 'ArrowLeft', 'KeyW'), false).throttle, DRONE.KEY_SHARE);
});

test('what keeps its keys: fields to type in, windows, switches, the block editor and its pop-ups', () => {
  /** a stand-in element: it "is inside" the selectors it is given */
  const element = (...inside: string[]): EventTarget & { closest(selectors: string): unknown } =>
    Object.assign(new EventTarget(), { closest: (selectors: string) => (selectors.split(', ').some((s) => inside.includes(s)) ? {} : null) });
  for (const selector of ['input', 'textarea', 'select', '[contenteditable="true"]', '[role="dialog"]', '[role="radiogroup"]', '[data-drone-editor]', '.blocklyDropDownDiv', '.blocklyWidgetDiv']) {
    assert.equal(ignoresKeys(element(selector)), true, selector);
  }
  assert.equal(ignoresKeys(element('.drone-left', 'button')), false);
  assert.equal(ignoresKeys(null), false);
  assert.equal(ignoresKeys(new EventTarget()), false, 'not an element (the window, the document)');
});

// =============================================================================================
// In a document (jsdom)
// =============================================================================================

type JsdomWindow = Window & typeof globalThis;
/** A document of the screen's shape, or null without jsdom (the tests are then skipped). */
function makeDocument(): JsdomWindow | null {
  let JSDOM: new (html: string, options?: object) => { window: JsdomWindow };
  try {
    ({ JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: typeof JSDOM });
  } catch {
    return null;
  }
  const html =
    '<!DOCTYPE html><body>' +
    '<nav class="site-menu"><a href="#" id="menu">Menu</a></nav>' +
    '<div class="drone-app"><div class="drone-screen">' +
    '<div class="drone-left"><div class="drone-options"><div role="radiogroup" id="kinds" tabindex="0"></div></div>' +
    '<section class="drone-flight" id="flight" tabindex="-1"><button id="go">Go</button><div id="stage" tabindex="0"></div><div id="busy" tabindex="0"></div></section></div>' +
    '<div class="drone-program"><div role="toolbar"><button id="save">Save</button><input id="name"></div>' +
    '<div data-drone-editor="" id="editor" tabindex="0"></div><div role="dialog" id="examples"><button id="close">Close</button></div></div>' +
    '</div></div>' +
    '<div class="blocklyDropDownDiv" id="dropdown" tabindex="0"></div>' +
    '</body>';
  return new JSDOM(html, { pretendToBeVisual: true }).window;
}

interface Recorder extends KeyHandlers {
  isRunning: boolean;
  sticks: (sticks: Sticks) => void;
  given: Sticks[];
  actions: KeyAction[];
  notYets: number;
  elsewheres: number;
}
function recorder(): Recorder {
  const r: Recorder = {
    isRunning: false,
    given: [],
    actions: [],
    notYets: 0,
    elsewheres: 0,
    running: () => r.isRunning,
    sticks: (sticks) => void r.given.push(sticks),
    action: (action) => void r.actions.push(action),
    notYet: () => void r.notYets++,
    elsewhere: () => void r.elsewheres++,
  };
  return r;
}

/** Press (or let go of) a key on an element of the document; returns the event (was it defaultPrevented?). */
function key(win: JsdomWindow, target: EventTarget, type: 'keydown' | 'keyup', code: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new win.KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}
const last = (r: Recorder): Sticks | undefined => r.given[r.given.length - 1];

test('in a document: a flight key flies while the run runs, is let go on keyup, and does not scroll the page; Shift makes it slow', (t) => {
  const win = makeDocument();
  if (!win) return t.skip('jsdom is not installed');
  const doc = win.document;
  const r = recorder();
  const detach = attachKeys(doc, r);
  r.isRunning = true;
  const stage = doc.getElementById('stage') as HTMLElement;
  // (AZERTY: the key labelled Z sends the code KeyW)
  const down = key(win, stage, 'keydown', 'KeyW', { key: 'z' });
  assert.deepEqual(last(r), { ...NO_STICKS, throttle: DRONE.KEY_SHARE });
  assert.equal(down.defaultPrevented, true);
  key(win, stage, 'keydown', 'ShiftLeft');
  assert.deepEqual(last(r), { ...NO_STICKS, throttle: DRONE.FINE_SHARE });
  key(win, stage, 'keyup', 'ShiftLeft');
  key(win, stage, 'keyup', 'KeyW');
  assert.deepEqual(last(r), NO_STICKS);
  // on the page's body (nothing has the focus) the keys fly too
  key(win, doc.body, 'keydown', 'ArrowUp');
  assert.deepEqual(last(r), { ...NO_STICKS, pitch: DRONE.KEY_SHARE });
  key(win, doc.body, 'keyup', 'ArrowUp');
  // after the detach nothing more
  detach();
  const count = r.given.length;
  key(win, stage, 'keydown', 'KeyW');
  assert.equal(r.given.length, count);
});

test('in a document: a widget that used the key first keeps it; a radio group, the block editor and its pop-up in the body keep theirs', (t) => {
  const win = makeDocument();
  if (!win) return t.skip('jsdom is not installed');
  const doc = win.document;
  const r = recorder();
  attachKeys(doc, r);
  r.isRunning = true;
  // the radio group's own handler calls preventDefault (radioKeys): no sticks
  const kinds = doc.getElementById('kinds') as HTMLElement;
  kinds.addEventListener('keydown', (event) => event.preventDefault());
  key(win, kinds, 'keydown', 'ArrowRight');
  // ... and a widget inside the flight part that used a key
  const busy = doc.getElementById('busy') as HTMLElement;
  busy.addEventListener('keydown', (event) => event.preventDefault());
  key(win, busy, 'keydown', 'ArrowUp');
  // the block editor, and a pop-up of Blockly that stands in the page's body (outside the flight part)
  key(win, doc.getElementById('editor') as HTMLElement, 'keydown', 'KeyW');
  key(win, doc.getElementById('dropdown') as HTMLElement, 'keydown', 'ArrowDown');
  key(win, doc.getElementById('dropdown') as HTMLElement, 'keydown', 'Escape');
  assert.deepEqual(r.given, []);
  assert.deepEqual(r.actions, []);
});

test('in a document: Escape on the site\'s menu (outside the flight part) is no Stop; modifiers and repeats are left alone', (t) => {
  const win = makeDocument();
  if (!win) return t.skip('jsdom is not installed');
  const doc = win.document;
  const r = recorder();
  attachKeys(doc, r);
  r.isRunning = true;
  const menu = doc.getElementById('menu') as HTMLElement;
  const escape = key(win, menu, 'keydown', 'Escape');
  assert.equal(escape.defaultPrevented, false, 'the menu closes itself');
  assert.deepEqual(r.actions, []);
  const stage = doc.getElementById('stage') as HTMLElement;
  // Ctrl, Alt or Meta: the browser's and the system's keys
  for (const modifier of ['ctrlKey', 'altKey', 'metaKey'] as const) {
    key(win, stage, 'keydown', 'KeyW', { [modifier]: true });
    key(win, stage, 'keydown', 'KeyT', { [modifier]: true });
  }
  assert.deepEqual([r.given, r.actions], [[], []]);
  // T, L and Escape act once per press: their repeats do nothing
  key(win, stage, 'keydown', 'KeyT');
  key(win, stage, 'keydown', 'KeyT', { repeat: true });
  key(win, stage, 'keydown', 'KeyL');
  key(win, stage, 'keydown', 'KeyL', { repeat: true });
  key(win, stage, 'keydown', 'Escape');
  key(win, stage, 'keydown', 'Escape', { repeat: true });
  assert.deepEqual(r.actions, ['take-off', 'land', 'stop']);
});

test('in a document: before Go a flight key or T says "go first" (once a press), L and Escape do nothing; a key held across Go is no stick until pressed again', (t) => {
  const win = makeDocument();
  if (!win) return t.skip('jsdom is not installed');
  const doc = win.document;
  const r = recorder();
  attachKeys(doc, r);
  const stage = doc.getElementById('stage') as HTMLElement;
  key(win, stage, 'keydown', 'KeyT');
  key(win, stage, 'keydown', 'ArrowUp');
  const repeat = key(win, stage, 'keydown', 'ArrowUp', { repeat: true });
  assert.equal(repeat.defaultPrevented, true, 'a held arrow does not scroll the page either');
  key(win, stage, 'keydown', 'KeyL');
  key(win, stage, 'keydown', 'Escape');
  assert.equal(r.notYets, 2);
  assert.deepEqual([r.given, r.actions], [[], []]);
  // Go, with the arrow still held: its repeats come in, and fly nothing
  r.isRunning = true;
  for (let i = 0; i < 5; i++) key(win, stage, 'keydown', 'ArrowUp', { repeat: true });
  assert.deepEqual(r.given, []);
  // pressed again: it flies
  key(win, stage, 'keyup', 'ArrowUp');
  key(win, stage, 'keydown', 'ArrowUp');
  assert.deepEqual(last(r), { ...NO_STICKS, pitch: DRONE.KEY_SHARE });
});

test('in a document: a keyup outside the flight part still lets go of its key; leaving the window or hiding the page lets go of all', (t) => {
  const win = makeDocument();
  if (!win) return t.skip('jsdom is not installed');
  const doc = win.document;
  const r = recorder();
  attachKeys(doc, r);
  r.isRunning = true;
  const stage = doc.getElementById('stage') as HTMLElement;
  key(win, stage, 'keydown', 'KeyD');
  assert.deepEqual(last(r), { ...NO_STICKS, yaw: DRONE.KEY_SHARE });
  // the focus moved to the block editor before the key came up
  key(win, doc.getElementById('editor') as HTMLElement, 'keyup', 'KeyD');
  assert.deepEqual(last(r), NO_STICKS);
  // the window loses the focus (another window, an alert): every key let go
  key(win, stage, 'keydown', 'ArrowUp');
  key(win, stage, 'keydown', 'KeyW');
  win.dispatchEvent(new win.Event('blur'));
  assert.deepEqual(last(r), NO_STICKS);
  // the page is hidden (another tab)
  key(win, stage, 'keydown', 'ArrowLeft');
  doc.dispatchEvent(new win.Event('visibilitychange'));
  assert.deepEqual(last(r), NO_STICKS);
  // (a key up that was never down changes nothing)
  const count = r.given.length;
  key(win, stage, 'keyup', 'KeyS');
  assert.equal(r.given.length, count);
});

test('in a document, a real run flown with the keys: T takes off, W climbs, L lands, Escape holds; a coded run is taken over by a flight key', (t) => {
  const win = makeDocument();
  if (!win) return t.skip('jsdom is not installed');
  const doc = win.document;
  const stage = doc.getElementById('stage') as HTMLElement;
  const sim = createDroneSim({ kind: 'manual' });
  const notYet: string[] = [];
  const detach = attachKeys(doc, {
    running: () => sim.status === 'running',
    sticks: (sticks) => sim.setSticks(sticks),
    action: (action) => void sim.act(action),
    notYet: () => void notYet.push('goFirst'),
  });
  key(win, stage, 'keydown', 'KeyT');
  assert.deepEqual([notYet, sim.status], [['goFirst'], 'ready']);
  sim.go();
  key(win, stage, 'keydown', 'KeyT');
  tickUntil(sim, (s) => s.world.drone.mode === 'flying');
  const before = sim.world.drone.z;
  key(win, stage, 'keydown', 'KeyW');
  sim.step(100);
  assert.ok(sim.world.drone.z > before + 30, `${before} -> ${sim.world.drone.z}`);
  key(win, stage, 'keyup', 'KeyW');
  key(win, stage, 'keydown', 'ArrowUp');
  sim.step(50);
  key(win, stage, 'keydown', 'Escape');
  assert.deepEqual(sim.world.sticks, NO_STICKS, 'Esc: the sticks let go');
  assert.equal(sim.act('restart'), false, 'no restart while flying');
  key(win, stage, 'keyup', 'ArrowUp');
  key(win, stage, 'keydown', 'KeyL');
  tickUntil(sim, (s) => s.world.drone.mode === 'landed');
  assert.equal(sim.act('restart'), true);
  // a coded run: a flight key is a takeover, as the referee says (the first listener taken off
  // first: it would use the key and the next one would leave it, as a widget's key is left)
  detach();
  const coded = createDroneSim({ kind: 'coded', program: {} });
  attachKeys(doc, { running: () => coded.status === 'running', sticks: (sticks) => coded.setSticks(sticks), action: (action) => void coded.act(action), notYet: () => {} });
  coded.go();
  assert.equal(coded.doubled, true);
  key(win, stage, 'keydown', 'KeyA');
  assert.deepEqual([coded.control, coded.doubled], ['pilot', false]);
});

// =============================================================================================
// What the reviews of the screen found (each test failed before its fix)
// =============================================================================================

test('in a document, while the run runs: Space, Enter and the paging keys aimed at the page or at the flight area do nothing - no Finished, no scrolled stage; aimed at a button they press it', (t) => {
  const win = makeDocument();
  if (!win) return t.skip('jsdom is not installed');
  const doc = win.document;
  const r = recorder();
  attachKeys(doc, r);
  const flight = doc.getElementById('flight') as HTMLElement;
  const go = doc.getElementById('go') as HTMLElement;
  const quiet = ['Space', 'Enter', 'NumpadEnter', 'PageUp', 'PageDown', 'Home', 'End'];
  // before Go they are the page's: Space scrolls, Enter presses
  for (const code of quiet) assert.equal(key(win, doc.body, 'keydown', code).defaultPrevented, false, `${code} before Go`);
  r.isRunning = true;
  // the screen gives the flight area the focus at Go; with a click on a button that then turns off, the focus falls to the page
  for (const target of [flight, doc.body]) {
    for (const code of quiet) assert.equal(key(win, target, 'keydown', code).defaultPrevented, true, `${code} on ${target === flight ? 'the flight area' : 'the page'}`);
  }
  // a button that has the focus (Tab to it): Space and Enter press it
  assert.equal(key(win, go, 'keydown', 'Space').defaultPrevented, false);
  assert.equal(key(win, go, 'keydown', 'Enter').defaultPrevented, false);
  // ... and the site's menu keeps its keys
  assert.equal(key(win, doc.getElementById('menu') as HTMLElement, 'keydown', 'Space').defaultPrevented, false);
  // none of them flies or acts
  assert.deepEqual([r.given, r.actions, r.notYets], [[], [], 0]);
  // the flight keys still fly from the flight area
  key(win, flight, 'keydown', 'ArrowUp');
  assert.deepEqual(last(r), { ...NO_STICKS, pitch: DRONE.KEY_SHARE });
  // after the end Space is the page's again
  r.isRunning = false;
  assert.equal(key(win, flight, 'keydown', 'Space').defaultPrevented, false);
});

test('in a document, while the run runs: a flight key, T, L or Escape aimed at the program column says so (once a press) and flies nothing; not a field to type in, not a window, not before Go', (t) => {
  const win = makeDocument();
  if (!win) return t.skip('jsdom is not installed');
  const doc = win.document;
  const r = recorder();
  attachKeys(doc, r);
  const editor = doc.getElementById('editor') as HTMLElement;
  // before Go: the editor's keys are its own, nothing is said
  key(win, editor, 'keydown', 'ArrowUp');
  key(win, editor, 'keydown', 'KeyT');
  assert.deepEqual([r.elsewheres, r.notYets], [0, 0]);
  r.isRunning = true;
  for (const code of ['ArrowUp', 'KeyW', 'KeyT', 'KeyL', 'Escape']) key(win, editor, 'keydown', code);
  assert.equal(r.elsewheres, 5);
  // a held key's repeats are not said again; Shift, Space or a letter of no use is no flight key
  key(win, editor, 'keydown', 'ArrowUp', { repeat: true });
  for (const code of ['ShiftLeft', 'Space', 'KeyQ']) key(win, editor, 'keydown', code);
  assert.equal(r.elsewheres, 5);
  // the toolbar of the program column too
  key(win, doc.getElementById('save') as HTMLElement, 'keydown', 'ArrowRight');
  assert.equal(r.elsewheres, 6);
  // a key the editor used itself (the block editor takes the arrows and T for its own moves): said all the same
  editor.addEventListener('keydown', (event) => event.code === 'KeyS' && event.preventDefault());
  assert.equal(key(win, editor, 'keydown', 'KeyS').defaultPrevented, true);
  assert.equal(r.elsewheres, 7);
  // a field to type in, a window (the Examples), a modifier: nothing said
  key(win, doc.getElementById('name') as HTMLElement, 'keydown', 'KeyW');
  key(win, doc.getElementById('close') as HTMLElement, 'keydown', 'Escape');
  key(win, editor, 'keydown', 'KeyW', { ctrlKey: true });
  assert.equal(r.elsewheres, 7);
  // and nothing flew
  assert.deepEqual([r.given, r.actions], [[], []]);
});

test('in a document: Escape lets go of the held flight keys - a key still down after Stop flies again only when pressed again; Shift stays held', (t) => {
  const win = makeDocument();
  if (!win) return t.skip('jsdom is not installed');
  const doc = win.document;
  const r = recorder();
  attachKeys(doc, r);
  r.isRunning = true;
  const stage = doc.getElementById('stage') as HTMLElement;
  key(win, stage, 'keydown', 'ShiftLeft');
  key(win, stage, 'keydown', 'ArrowUp');
  assert.deepEqual(last(r), { ...NO_STICKS, pitch: DRONE.FINE_SHARE });
  // Escape with the arrow still held: the sticks let go first, then the Stop
  key(win, stage, 'keydown', 'Escape');
  assert.deepEqual([last(r), r.actions], [NO_STICKS, ['stop']]);
  // the arrow's repeats fly nothing; W pressed: up only (slow: Shift is still held), not forward again
  key(win, stage, 'keydown', 'ArrowUp', { repeat: true });
  key(win, stage, 'keydown', 'KeyW');
  assert.deepEqual(last(r), { ...NO_STICKS, throttle: DRONE.FINE_SHARE });
  // the arrow pressed again: forward again
  key(win, stage, 'keyup', 'ArrowUp');
  key(win, stage, 'keydown', 'ArrowUp');
  assert.deepEqual(last(r), { ...NO_STICKS, throttle: DRONE.FINE_SHARE, pitch: DRONE.FINE_SHARE });
  // T and L leave the held keys alone
  key(win, stage, 'keydown', 'KeyL');
  assert.deepEqual(last(r), { ...NO_STICKS, throttle: DRONE.FINE_SHARE, pitch: DRONE.FINE_SHARE });
});

test('in a document: forget() at Go - a key still down from the run before never counts in the next run, even when another key comes', (t) => {
  const win = makeDocument();
  if (!win) return t.skip('jsdom is not installed');
  const doc = win.document;
  const r = recorder();
  const keys = attachKeys(doc, r);
  const stage = doc.getElementById('stage') as HTMLElement;
  // run 1: W held, D pressed and let go (W's repeats stop: no keydown of W comes any more)
  r.isRunning = true;
  key(win, stage, 'keydown', 'KeyW');
  key(win, stage, 'keydown', 'KeyD');
  key(win, stage, 'keyup', 'KeyD');
  assert.deepEqual(last(r), { ...NO_STICKS, throttle: DRONE.KEY_SHARE });
  // the run ends with W still down, and no key comes before the next Go; at Go the screen calls forget()
  r.isRunning = false;
  keys.forget();
  r.isRunning = true;
  // run 2: only Shift is pressed - W does not come back
  key(win, stage, 'keydown', 'ShiftLeft');
  assert.deepEqual(last(r), NO_STICKS);
  // W pressed again: it flies
  key(win, stage, 'keyup', 'KeyW');
  key(win, stage, 'keydown', 'KeyW');
  assert.deepEqual(last(r), { ...NO_STICKS, throttle: DRONE.FINE_SHARE });
  // what attachKeys gives back still takes the listeners off
  keys();
  const count = r.given.length;
  key(win, stage, 'keydown', 'KeyS');
  assert.equal(r.given.length, count);
});
