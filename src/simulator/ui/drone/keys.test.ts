/**
 * The keyboard of the Drone simulator (./keys.ts, design 4.3 and 6.4): the keys by event.code (so
 * an AZERTY keyboard flies with the same four keys: KeyW is its Z), the share of a key (60 %, 25 %
 * with Shift; Up + Right 0.424 and 0.424 - a diagonal is not faster), the things that keep their
 * keys; and, in a document (jsdom, when it is installed - the tests are skipped without it), the one
 * listener: a widget that used a key first, a pop-up of the block editor in the page's body, the
 * site's menu outside the flight part, a key held across Go, a key let go outside the flight part,
 * modifiers, repeats, leaving the window - and a real run flown with the keys.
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
    '<div class="drone-flight"><button id="go">Go</button><div id="stage" tabindex="0"></div><div id="busy" tabindex="0"></div></div></div>' +
    '<div class="drone-program"><div data-drone-editor="" id="editor" tabindex="0"></div></div>' +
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
}
function recorder(): Recorder {
  const r: Recorder = {
    isRunning: false,
    given: [],
    actions: [],
    notYets: 0,
    running: () => r.isRunning,
    sticks: (sticks) => void r.given.push(sticks),
    action: (action) => void r.actions.push(action),
    notYet: () => void r.notYets++,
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
