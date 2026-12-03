/**
 * The keyboard of the Drone simulator (design 4.3, 6.4): which key does what, and the one listener
 * on the document that turns keys into the drone's sticks and the pilot's actions.
 *
 *   W / S        up / down (throttle)          T        take off
 *   A / D        turn left / right (yaw)       L        land
 *   arrows       forward, back, left, right    Escape   stop
 *   Shift held   slow: 25 % instead of 60 %
 *
 * Keys are read by event.code - where the key is, not the letter on it - so the same four keys fly
 * on a French (AZERTY: Z Q S D) or an Arabic keyboard.
 *
 * WHEN A KEY IS THE FLIGHT'S (design 6.4). The page has other widgets with keys of their own (the
 * site's menu, the switches, the block editor and its pop-ups): a keydown is the flight's only when
 *   1. no widget used it first (it is not defaultPrevented: the switches' radioKeys call
 *      preventDefault, and React's handlers at the root run before a document listener);
 *   2. no Alt, Ctrl or Meta is held (the browser's and the system's shortcuts);
 *   3. it is aimed at the page's body or at the flight part (.drone-left): not the site's menu, not
 *      the title row, not the program column;
 *   4. it is not aimed inside something that takes keys (ignoresKeys).
 * A key held across Go never counts until it is pressed again: a flight key joins the held keys
 * only by a keydown that is not a repeat, and only while the run runs, and at Go the screen lets
 * the listener forget the keys still held from the run before (forget()). Escape lets go of the
 * held flight keys too: after a Stop a key still down flies again only when pressed again. A keyup
 * lets go of its key wherever it is aimed, and leaving the window (blur, or the page hidden) lets
 * go of every key, so no key stays stuck.
 *
 * TWO MORE THINGS WHILE THE RUN RUNS:
 *   - Space, Enter and the paging keys aimed at the page or at the flight area itself do nothing:
 *     they would press the button that had the focus last (Finished) or scroll the stage away
 *     (the screen gives the focus to the flight area at Go). Aimed at a button, they press it.
 *   - A flight key, T, L or Escape aimed at the program column (the block editor, its toolbar)
 *     does not fly: the blocks have the keys there. The listener tells the screen (elsewhere()),
 *     which says so while the pilot flies - also when the editor used the key itself (filter 1
 *     comes after this: the block editor takes the arrows and T for its own moves).
 *
 * Plain TypeScript: the key map and the filters run under Node; attachKeys needs a Document (the
 * browser's, or jsdom's in the tests).
 */
import type { Sticks } from '../../drone/flight';
import { DRONE } from '../../drone/numbers';

/** The eight keys that fly the drone (by event.code). */
export const FLIGHT_KEYS = Object.freeze(['KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'] as const);
export type KeyAction = 'take-off' | 'land' | 'stop';
/** The three keys of the pilot's actions. */
export const ACTION_KEYS: Readonly<Record<'KeyT' | 'KeyL' | 'Escape', KeyAction>> = Object.freeze({ KeyT: 'take-off', KeyL: 'land', Escape: 'stop' });
/** The two keys that make the flight keys slow while one of them is held. */
export const FINE_KEYS = Object.freeze(['ShiftLeft', 'ShiftRight'] as const);

const FLIGHT = new Set<string>(FLIGHT_KEYS);
const FINE = new Set<string>(FINE_KEYS);
const { KEY_SHARE, FINE_SHARE } = DRONE;

/** A key that flies the drone. */
export const isFlightKey = (code: string): boolean => FLIGHT.has(code);

/** The pilot's action of a key, or null. */
export const actionOf = (code: string): KeyAction | null => (Object.hasOwn(ACTION_KEYS, code) ? ACTION_KEYS[code as keyof typeof ACTION_KEYS] : null);

/**
 * The sticks of the held keys: each axis +-KEY_SHARE (+-FINE_SHARE with Shift); two opposite keys
 * cancel. A forward or back key with a sideways key gives both times 1/sqrt(2), so the drone flies
 * the diagonal no faster than one key flies straight (design 4.3: Up + Right = 0.424 and 0.424).
 */
export function keySticks(held: ReadonlySet<string>, fine: boolean): Sticks {
  const share = fine ? FINE_SHARE : KEY_SHARE;
  const axis = (plus: string, minus: string): number => ((held.has(plus) ? 1 : 0) - (held.has(minus) ? 1 : 0)) * share;
  let pitch = axis('ArrowUp', 'ArrowDown');
  let roll = axis('ArrowRight', 'ArrowLeft');
  if (pitch !== 0 && roll !== 0) {
    pitch *= Math.SQRT1_2;
    roll *= Math.SQRT1_2;
  }
  // (0 x share is 0, never -0: no axis is ever -0)
  return { throttle: axis('KeyW', 'KeyS'), yaw: axis('KeyD', 'KeyA'), pitch, roll };
}

/** What takes keys of its own: a field to type in, a window, a switch, the block editor and its pop-ups (Blockly puts them into the page's body). */
const TAKES_KEYS =
  'input, textarea, select, [contenteditable="true"], [role="dialog"], [role="radiogroup"], [data-drone-editor], .blocklyDropDownDiv, .blocklyWidgetDiv';
/** The part of the screen the flight's keys belong to (the options, the flight, the key hint and the sections). */
const FLIGHT_PART = '.drone-left';
/** The flight area (the run buttons, the stage, the banner, the pads): the screen gives it the focus at Go. */
const FLIGHT_AREA = '.drone-flight';
/** The program column: the block editor and its toolbar. */
const PROGRAM_PART = '.drone-program';
/** What takes typed keys in the program column (a key there is no flight key anyone meant). */
const TYPES_KEYS = 'input, textarea, select, [contenteditable="true"], [role="dialog"]';
/** Keys that would press the focused button or scroll the page: while the run runs, aimed at the page or at the flight area itself, nothing. */
const QUIET_KEYS = new Set<string>(['Space', 'Enter', 'NumpadEnter', 'PageUp', 'PageDown', 'Home', 'End']);

/** Something an event can be aimed at that knows where it stands in the page (an element). */
type Placed = { closest(selectors: string): unknown };
const isPlaced = (target: EventTarget | null): target is EventTarget & Placed => typeof (target as Partial<Placed> | null)?.closest === 'function';

/** The key is aimed inside something that takes keys of its own (rule 4 of the filters). */
export function ignoresKeys(target: EventTarget | null): boolean {
  return isPlaced(target) && target.closest(TAKES_KEYS) !== null;
}

/** What the listener tells the screen. */
export interface KeyHandlers {
  /** the run runs (between Go and its end) */
  running(): boolean;
  /** the held flight keys changed: the sticks they give now */
  sticks(sticks: Sticks): void;
  /** T, L or Escape */
  action(action: KeyAction): void;
  /** a flight key or T before Go or after the end (the screen says notes.goFirst before Go, nothing after the end) */
  notYet(): void;
  /** a flight key, T, L or Escape aimed at the program column while the run runs (once a press): the blocks have the keys there */
  elsewhere?(): void;
}

/** What attachKeys gives back: call it to take the listeners off; forget() lets go of the held keys without a word (at Go). */
export interface KeyListeners {
  (): void;
  /** a key still down from the run before never counts in the next one (it flies again when pressed again) */
  forget(): void;
}

/**
 * The one listener of the flight's keys: keydown and keyup on the document, blur on its window,
 * visibilitychange on the document itself (the browser fires it at the document, and it bubbles on
 * to the window, where design 6.4 names it: the same event either way). Returns what takes them
 * off again (the screen calls it in one effect), with forget() for Go.
 */
export function attachKeys(doc: Document, handlers: KeyHandlers): KeyListeners {
  const held = new Set<string>();
  const send = (): void => handlers.sticks(keySticks(held, FINE_KEYS.some((code) => held.has(code))));
  /** let go of every key (a key held from an earlier run never counts in the next one) */
  const releaseAll = (): void => {
    if (held.size === 0) return;
    held.clear();
    send();
  };
  /** let go of the held flight keys (Escape); Shift stays held */
  const releaseFlight = (): void => {
    let changed = false;
    for (const code of FLIGHT) if (held.delete(code)) changed = true;
    if (changed) send();
  };
  const belongsToFlight = (target: EventTarget | null): boolean => target === doc.body || (isPlaced(target) && target.closest(FLIGHT_PART) !== null);
  /** the page itself, or the flight area itself (which has the focus from Go on) */
  const quietTarget = (target: EventTarget | null): boolean => target === doc.body || (isPlaced(target) && target.closest(FLIGHT_AREA) === target);
  const inProgram = (target: EventTarget | null): boolean => isPlaced(target) && target.closest(PROGRAM_PART) !== null && target.closest(TYPES_KEYS) === null;

  const onKeyDown = (event: KeyboardEvent): void => {
    const running = handlers.running();
    if (!running) releaseAll();
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const code = event.code;
    const flight = FLIGHT.has(code);
    const action = actionOf(code);
    if (running && (flight || action !== null) && inProgram(event.target)) {
      // (the blocks have the keys there: the screen says so while the pilot flies - also for a key the editor
      // used itself, as it does the arrows and T)
      if (!event.repeat) handlers.elsewhere?.();
      return;
    }
    if (event.defaultPrevented) return;
    if (!belongsToFlight(event.target) || ignoresKeys(event.target)) return;
    if (running && QUIET_KEYS.has(code) && quietTarget(event.target)) {
      // (not Finished by a Space meant for the drone, not the stage scrolled away)
      event.preventDefault();
      return;
    }
    if (!running) {
      // (L and Escape do nothing before Go; a held arrow does not scroll the page either)
      if (flight || action === 'take-off') {
        event.preventDefault();
        if (!event.repeat) handlers.notYet();
      }
      return;
    }
    if (flight || FINE.has(code)) {
      // (an arrow never scrolls the page while the run runs - its repeats neither)
      if (flight) event.preventDefault();
      if (!event.repeat && !held.has(code)) {
        held.add(code);
        send();
      }
      return;
    }
    if (action !== null && !event.repeat) {
      event.preventDefault();
      // Stop lets go of the held flight keys: a key still down after it flies again only when pressed again
      if (action === 'stop') releaseFlight();
      handlers.action(action);
    }
  };
  const onKeyUp = (event: KeyboardEvent): void => {
    if (held.delete(event.code)) send();
  };
  const view = doc.defaultView;
  doc.addEventListener('keydown', onKeyDown);
  doc.addEventListener('keyup', onKeyUp);
  view?.addEventListener('blur', releaseAll);
  doc.addEventListener('visibilitychange', releaseAll);
  const detach = (): void => {
    doc.removeEventListener('keydown', onKeyDown);
    doc.removeEventListener('keyup', onKeyUp);
    view?.removeEventListener('blur', releaseAll);
    doc.removeEventListener('visibilitychange', releaseAll);
  };
  return Object.assign(detach, { forget: (): void => held.clear() });
}
