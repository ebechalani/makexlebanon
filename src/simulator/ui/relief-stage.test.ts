/**
 * The tilted 3D view on the stage: the stage that chooses between the two views
 * (StageCanvas.tsx) and the screen that offers the choice (SimulatorApp.tsx).
 *
 * The arithmetic of the view, what it paints and its painter are tested on their own
 * (relief.test.ts, relief-list.test.ts, relief-paint.test.ts). Here the real stage is put into a
 * stand-in document (jsdom) whose canvas writes down every call, and the real screen is drawn:
 *
 *   - which view a picture of the stage is painted in, for every combination of the three things
 *     that decide it: the student's choice, the ruler, a game with drawings of its own;
 *   - a change of the view is painted at once, also while nothing moves on the stage;
 *   - each view keeps its own copy of the mat picture, and a switch never makes a copy again;
 *   - the pointer, by numbers: in the tilted view a press on the picture of the robot - its top,
 *     the face it turns to the viewer, its foot - takes hold of it, the first move does not shift
 *     it, the robot follows the point of the floor under the pointer, and the wheel turns the robot
 *     whose picture is under it; seen from above, every one of these is the arithmetic it always was;
 *   - the view changes while the robot is held (the view button, the ruler): the robot does not
 *     jump, and follows the pointer in the view that is shown from then on - also when the view
 *     changes right after the press, before the pointer has moved at all;
 *   - the name of the canvas for a screen reader, in both languages;
 *   - the button of the view on the mat: its two words and hints in both languages, its place and
 *     look beside the "Enlarge" button, that it is gone while the ruler is on and still there on
 *     the enlarged stage; the row under the mat is what it was;
 *   - the choice is saved with the other choices of the stage and read back; an older record and
 *     a damaged one give the view of a first visit;
 *   - the sentence that is said once when the ruler takes the 3D view away, as a quiet message.
 *
 * The view of a first visit is one constant, DEFAULT_VIEW.relief in SimulatorApp.tsx. Whatever
 * depends on it here is worked out from that constant: when the owner changes the line, these
 * tests follow. (The README says which view comes first: its sentence has to change with the
 * line, and relief.test.ts compares the two.)
 *
 * A stand-in document has no layout and no real canvas: that the picture follows the finger in a
 * live page is held here by numbers only.
 *
 * Without jsdom these tests skip themselves - and the first test of the file fails, so that a
 * missing stand-in document is never a quiet green.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createElement, type ComponentType, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TABLE_MARGIN } from '../core/engine';
import { localToWorld, makeRng, obbCorners, type Vec2 } from '../core/geometry';
import { createSimulation } from '../core/simulation';
import type { Game, Pose, Simulation } from '../core/types';
import { fireChiefGame } from '../fire-chief/game';
import { fireRescueGame } from '../fire-rescue/game';
import { lockerRoomGame } from '../locker-room/game';
import { warehouseSortGame } from '../warehouse-sort/game';
import { fitRelief, floorMatrix, project, reliefRobotHit, reliefToMat, type ReliefView } from './relief';
import { drawStageRelief } from './relief-paint';
import { MatPainter, STAGE_MARGIN, drawStage, fitView, robotHit, robotHull, viewToMat, type StageOptions, type StagePainters, type StageScene, type StageView } from './render';
import { EMPTY_RULER, addRulerPoint, type Ruler } from './ruler';
import type { StageCanvasProps } from './StageCanvas';
import { showsRelief } from './stage-view';
import { isRecord, loadJson, saveJson, storageKey } from './storage';
import { ScreenTextContext } from './text/context';
import { EN_TEXT } from './text/en';
import { FR_TEXT } from './text/fr';
import type { ScreenText } from './text/types';
import { Trail } from './trail';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const read = (file: string): string => readFileSync(path.join(HERE, file), 'utf8');
/** The code of a file without its comments (a comment may name anything). */
const code = (text: string): string => text.replace(/\/\*[^]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
const nothing = (): void => undefined;
/** two numbers that are the same but for the last bits of the arithmetic */
const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} against ${b}`);

// =============================================================================================
// The stand-in document
// =============================================================================================

/** One entry per call or setting of a 2-D context: its name and its arguments (an object is written as its kind, a list as what is in it). */
type Entry = Array<string | number | boolean | null>;
const flat = (value: unknown): string | number | boolean | null => {
  if (value === null || typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') return value;
  return Array.isArray(value) ? JSON.stringify(value) : `<${typeof value}>`;
};

/** The log of what is being drawn now: the stage itself, and - marked 'kept:' - the pictures kept in canvases of their own (the mat, the walls). */
let drawing: Entry[] = [];
/** every canvas that was made to keep a picture in, in the order they were first drawn into */
let keptCanvases: Array<{ width: number; height: number }> = [];

/** A 2-D context that writes down every call and every setting (as render-painters.test.ts does), `mark` before each name. */
function recordingContext(canvas: { width: number; height: number }, mark = ''): CanvasRenderingContext2D {
  const state: Record<string, unknown> = { canvas };
  const write = (name: string, args: unknown[]): void => void drawing.push([mark + name, ...args.map(flat)]);
  const gradient = { addColorStop: (...args: unknown[]) => write('addColorStop', args) };
  return new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        write(key, args);
        if (key === 'measureText') return { width: String(args[0]).length * 5 };
        if (key === 'createLinearGradient' || key === 'createRadialGradient') return gradient;
        if (key === 'getImageData') return { data: new Uint8ClampedArray(4) };
        return undefined;
      };
    },
    set(target, key: string, value) {
      write(`=${key}`, [value]);
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

/** Where the stage is in the window and how large it is (CSS pixels), and the pixel density of the screen: what the stand-in document answers. */
const box = { left: 0, top: 0, width: 500, height: 500, dpr: 1 };

/** The animation frames that were asked for and have not come yet (null: called off). */
let waiting: Array<((time: number) => void) | null> = [];
/** The next animation frame of the page: everything that waits for it runs once. What was drawn in it. */
function nextFrame(time: number): Entry[] {
  const due = waiting;
  waiting = [];
  drawing = [];
  for (const run of due) run?.(time);
  return drawing;
}

/** The mat pictures the stage asked for (the stand-in never loads one by itself: a test says when). */
let images: Array<{ onload: (() => void) | null; src: string }> = [];
/** the pointers the canvas took hold of (setPointerCapture) */
let captured: number[] = [];

type Win = Window & typeof globalThis;
interface Stand {
  win: Win;
  act: (run: () => void | Promise<void>) => Promise<void>;
  createRoot: (typeof import('react-dom/client'))['createRoot'];
}
let stand: Stand | null | undefined;

type Jsdom = new (html: string, options?: object) => { window: Win };
/** jsdom, or null where it cannot be loaded. (package.json does not name it: it comes with another package of the project.) */
function jsdomOrNull(): Jsdom | null {
  try {
    return (createRequire(import.meta.url)('jsdom') as { JSDOM: Jsdom }).JSDOM;
  } catch {
    return null;
  }
}

/** Node with a stand-in document whose canvases write down what is drawn into them; null without jsdom (the test is then skipped). */
async function standIn(t: TestContext): Promise<Stand | null> {
  if (stand === undefined) {
    const JSDOM = jsdomOrNull();
    if (!JSDOM) stand = null;
    else {
      const win = new JSDOM('<!DOCTYPE html><div id="root"></div>', { pretendToBeVisual: true, url: 'http://localhost/' }).window;
      for (const name of ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'HTMLCanvasElement', 'HTMLImageElement', 'Event', 'MouseEvent', 'KeyboardEvent', 'FocusEvent', 'localStorage', 'SVGElement', 'DOMParser', 'XMLSerializer', 'getComputedStyle', 'MutationObserver']) {
        const value = name === 'window' ? win : (win as unknown as Record<string, unknown>)[name];
        if (value !== undefined) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
      }
      const define = (target: object, name: string, value: unknown): void => void Object.defineProperty(target, name, { value, configurable: true, writable: true });
      // an animation frame comes when a test says so (see nextFrame)
      define(globalThis, 'requestAnimationFrame', (run: (time: number) => void): number => waiting.push(run));
      define(globalThis, 'cancelAnimationFrame', (id: number): void => void (waiting[id - 1] = null));
      // (what the links and the panels of a whole screen ask a browser for; nothing of it is used by a test)
      define(globalThis, 'self', globalThis);
      define(globalThis, 'IntersectionObserver', class { observe = nothing; unobserve = nothing; disconnect = nothing; }); // prettier-ignore
      define(win, 'matchMedia', () => ({ matches: false, addEventListener: nothing, removeEventListener: nothing }));
      define(win.Element.prototype, 'scrollIntoView', nothing);
      // the stage follows the size of its box: here the box is what `box` says, and a test says when it changed
      define(globalThis, 'ResizeObserver', class { observe = nothing; unobserve = nothing; disconnect = nothing; }); // prettier-ignore
      define(win.HTMLElement.prototype, 'getBoundingClientRect', () => ({ left: box.left, top: box.top, width: box.width, height: box.height, right: box.left + box.width, bottom: box.top + box.height, x: box.left, y: box.top }));
      Object.defineProperty(win, 'devicePixelRatio', { get: () => box.dpr, configurable: true });
      // a canvas that writes down what is drawn: the one in the page is the stage, every other one keeps a picture
      const contexts = new WeakMap<object, CanvasRenderingContext2D>();
      define(win.HTMLCanvasElement.prototype, 'getContext', function getContext(this: HTMLCanvasElement) {
        let ctx = contexts.get(this);
        if (!ctx) {
          ctx = recordingContext(this, this.isConnected ? '' : 'kept:');
          contexts.set(this, ctx);
          if (!this.isConnected) keptCanvases.push(this);
        }
        return ctx;
      });
      define(win.Element.prototype, 'setPointerCapture', (id: number) => void captured.push(id));
      define(win.Element.prototype, 'releasePointerCapture', nothing);
      define(globalThis, 'Image', class { onload: (() => void) | null = null; decoding = ''; src = ''; constructor() { images.push(this); } }); // prettier-ignore
      (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
      const { act } = await import('react');
      const { createRoot } = await import('react-dom/client');
      stand = { win, act: async (run) => void (await act(async () => void (await run()))), createRoot };
    }
  }
  if (!stand) t.skip('jsdom is not installed');
  return stand;
}

// The tests below skip themselves where there is no stand-in document. This one never does: without
// jsdom nothing here would look at the stage or at the screen, and all would still be green.
test('the stand-in document is there: jsdom can be loaded, so no test of this file is skipped', () => {
  assert.ok(jsdomOrNull() !== null, 'jsdom could not be loaded: every other test of this file skips itself, and nothing guards the stage and the screen of the 3D view. It comes with the packages of the project (npm ci).');
});

/** A size of the stage: its box in the window (CSS pixels) and the pixel density of the screen. */
interface StageSize {
  left: number;
  top: number;
  width: number;
  height: number;
  dpr: number;
}
/** A small phone, a laptop with a sharp screen (the stage somewhere in the page), a wide enlarged stage on a screen between the two. */
const SIZES: StageSize[] = [
  { left: 0, top: 0, width: 320, height: 320, dpr: 1 },
  { left: 13, top: 7, width: 500, height: 500, dpr: 2 },
  { left: 240.5, top: 96.25, width: 900, height: 640, dpr: 1.5 },
];

/** The stage, mounted in the stand-in document. */
interface Mounted {
  canvas: HTMLCanvasElement;
  /** every pose the stage asked the screen to put the robot at, with the phase */
  placed: Array<[Pose, 'move' | 'end']>;
  /** every turn it asked for, in degrees */
  rotated: number[];
  /** every line of the ruler it handed over */
  rulers: Ruler[];
  /** one animation frame, as the run loop gives it (`changed`: the simulation moved): what was drawn */
  frame(changed: boolean): Entry[];
  /** the screen draws the stage again with these props changed */
  set(change: Partial<StageCanvasProps>): Promise<void>;
  /** the box of the stage got this size */
  resize(size: StageSize): Promise<void>;
  /** a mouse event on the canvas at a pixel of the stage (CSS pixels from the corner of the canvas) */
  mouse(type: 'pointerdown' | 'pointermove' | 'pointerup', at: Vec2, buttons?: number): Promise<void>;
  /** one notch of the mouse wheel at a pixel of the stage; true: the page was kept from scrolling */
  wheel(at: Vec2, deltaY: number, shiftKey?: boolean): boolean;
  /** a finger comes down at a pixel of the stage; true: the page was kept from scrolling */
  touch(at: Vec2): boolean;
  key(key: string, shiftKey?: boolean): Promise<void>;
  unmount(): Promise<void>;
}

/** Put the stage of `sim` into the stand-in document, at `size`, with these props (and the words of `text`). */
async function mount(dom: Stand, sim: Simulation<unknown>, size: StageSize, given: Partial<StageCanvasProps> = {}, text: ScreenText | null = null): Promise<Mounted> {
  const { StageCanvas } = await import('./StageCanvas');
  Object.assign(box, size);
  const listeners = new Set<(changed: boolean) => void>();
  const placed: Mounted['placed'] = [];
  const rotated: number[] = [];
  const rulers: Ruler[] = [];
  let props: StageCanvasProps = {
    simRef: { current: sim },
    trail: new Trail(),
    subscribeFrame: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    options: { overlays: false, sensors: true, trail: true },
    overlays: [],
    placing: true,
    ghost: null,
    onPlace: (pose, phase) => void placed.push([pose, phase]),
    onRotate: (degrees) => void rotated.push(degrees),
    ruler: null,
    onRuler: (ruler) => void rulers.push(ruler),
    ...given,
  };
  const element = (): ReactElement => {
    const stage = createElement(StageCanvas, props);
    return text ? createElement(ScreenTextContext.Provider, { value: text }, stage) : stage;
  };
  const host = dom.win.document.createElement('div');
  dom.win.document.body.appendChild(host);
  const root = dom.createRoot(host);
  await dom.act(() => root.render(element()));
  const canvas = host.querySelector('canvas') as HTMLCanvasElement;
  const client = (at: Vec2) => ({ clientX: box.left + at.x, clientY: box.top + at.y });
  return {
    canvas,
    placed,
    rotated,
    rulers,
    frame(changed) {
      drawing = [];
      for (const listener of listeners) listener(changed);
      return drawing;
    },
    async set(change) {
      props = { ...props, ...change };
      await dom.act(() => root.render(element()));
    },
    async resize(next) {
      Object.assign(box, next);
      await dom.act(() => void dom.win.dispatchEvent(new dom.win.Event('resize')));
    },
    async mouse(type, at, buttons = type === 'pointerup' ? 0 : 1) {
      const event = new dom.win.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons, ...client(at) });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      Object.defineProperty(event, 'pointerType', { value: 'mouse' });
      await dom.act(() => void canvas.dispatchEvent(event));
    },
    wheel(at, deltaY, shiftKey = false) {
      const event = new dom.win.WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY, shiftKey, ...client(at) });
      canvas.dispatchEvent(event);
      return event.defaultPrevented;
    },
    touch(at) {
      const event = new dom.win.Event('touchstart', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'changedTouches', { value: [client(at)] });
      canvas.dispatchEvent(event);
      return event.defaultPrevented;
    },
    async key(key, shiftKey = false) {
      await dom.act(() => void canvas.dispatchEvent(new dom.win.KeyboardEvent('keydown', { bubbles: true, cancelable: true, key, shiftKey })));
    },
    async unmount() {
      await dom.act(() => root.unmount());
      host.remove();
    },
  };
}

// =============================================================================================
// The fields
// =============================================================================================

interface Field {
  name: string;
  game: Game<unknown>;
  /** the strip of table that the screen of this game shows around the mat, mm */
  margin: number;
}

/** Four of the eight games: with and without walls, both strips of table, a robot with a claw and one without (Fire Chief). */
const FIELDS: Field[] = [
  { name: 'Fire Rescue', game: fireRescueGame as Game<unknown>, margin: STAGE_MARGIN },
  { name: 'Fire Chief', game: fireChiefGame as Game<unknown>, margin: STAGE_MARGIN },
  { name: 'Warehouse Sort', game: warehouseSortGame as Game<unknown>, margin: TABLE_MARGIN },
  { name: 'Locker Room', game: lockerRoomGame as Game<unknown>, margin: TABLE_MARGIN },
];

/** A match of the game that has not begun, the robot at `pose` (left out: where the game puts it). */
function simOf(game: Game<unknown>, pose?: Pose): Simulation<unknown> {
  return createSimulation({ game, scenario: game.defaultScenario(), program: {}, startPose: pose ?? game.defaultStartPose });
}

/**
 * A pixel of the stage as the stage reads it from an event: the place of the pointer in the
 * window, less the corner of the canvas. (For a canvas that is not at 0, 0 the last bit of the
 * number can differ from the pixel that was meant: where a test compares to the last bit, it
 * does the same subtraction.)
 */
const asRead = (size: StageSize, pixel: Vec2): Vec2 => ({ x: size.left + pixel.x - size.left, y: size.top + pixel.y - size.top });

/** The view from above that the stage computes for this size (as its resize does). */
const topViewOf = (field: Field, size: StageSize): StageView => fitView(size.width, size.height, field.game.mat.width, field.game.mat.height, size.dpr, field.margin);

/** What the stage itself drew: without the pictures kept in other canvases and without the measuring of texts (both are kept between pictures). */
const onStage = (log: Entry[]): Entry[] => log.filter((entry) => !String(entry[0]).startsWith('kept:') && entry[0] !== 'measureText');
const kept = (log: Entry[]): Entry[] => log.filter((entry) => String(entry[0]).startsWith('kept:'));

/** What a painter draws when it is called directly with `scene`: the picture the stage must have drawn. */
function drawnBy(size: StageSize, draw: (ctx: CanvasRenderingContext2D) => void): Entry[] {
  const outer = drawing;
  drawing = [];
  try {
    draw(recordingContext({ width: Math.max(1, Math.round(size.width * size.dpr)), height: Math.max(1, Math.round(size.height * size.dpr)) }));
    return drawing;
  } finally {
    drawing = outer;
  }
}

/** The first entries in which two logs differ (for the message of a failed comparison). */
function sameLog(actual: Entry[], expected: Entry[], what: string): void {
  const a = actual.map((entry) => JSON.stringify(entry));
  const e = expected.map((entry) => JSON.stringify(entry));
  const at = a.findIndex((entry, i) => entry !== e[i]);
  const where = at < 0 ? Math.min(a.length, e.length) : at;
  assert.ok(a.length === e.length && at < 0, `${what}: ${a.length} entries against ${e.length}; first difference at ${where}: ${a[where]} against ${e[where]}`);
}

// =============================================================================================
// Which view is painted
// =============================================================================================

/** A game's own drawing of the ground: it only writes down that it was asked. */
const OWN_PAINTERS: StagePainters = { ground: (ctx) => void ctx.fillText('own ground', 0, 0) };

test('which view is painted: the tilted view only when the student chose it, the ruler is off and the game has no drawings of its own - every other combination is the view from above, call for call', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  const size = SIZES[1];
  const line: Ruler = { points: [{ x: 300, y: 900 }, { x: 300, y: 600 }], startHeading: null };
  let tilted = 0;
  for (const field of [FIELDS[0], FIELDS[1]]) {
    const sim = simOf(field.game);
    const overlays = field.game.overlays(field.game.defaultScenario());
    for (const relief of [undefined, false, true]) {
      for (const ruler of [null, line]) {
        for (const painters of [undefined, OWN_PAINTERS]) {
          const what = `${field.name}, relief ${relief}, ruler ${ruler ? 'on' : 'off'}, ${painters ? 'own drawings' : 'no drawings of its own'}`;
          const options: StageOptions = relief === undefined ? { overlays: true, sensors: true, trail: true } : { overlays: true, sensors: true, trail: true, relief };
          const stage = await mount(dom, sim, size, { options, overlays, ruler, painters, margin: field.margin });
          const drawn = onStage(stage.frame(true));
          await stage.unmount();
          // the same picture, asked of each painter directly
          const top = topViewOf(field, size);
          const scene = { sim, view: top, options, mat: new MatPainter(field.game.mat.vector), trail: new Trail(), overlays, placing: true, ghost: null, ruler, painters, text: EN_TEXT } as StageScene;
          const fromAbove = onStage(drawnBy(size, (ctx) => drawStage(ctx, { ...scene, view: topViewOf(field, size) })));
          const inRelief = onStage(drawnBy(size, (ctx) => drawStageRelief(ctx, scene, fitRelief(top, field.game.mat.height, sim), new MatPainter(field.game.mat.vector))));
          // the one rule, written out here: all three must hold
          const expected = relief === true && ruler === null && painters === undefined;
          assert.equal(showsRelief(options, ruler !== null, painters !== undefined), expected, what);
          sameLog(drawn, expected ? inRelief : fromAbove, what);
          if (expected) {
            tilted++;
            // (the two pictures are not the same picture: the comparison above tells them apart)
            assert.notDeepEqual(inRelief, fromAbove, what);
            assert.ok(!drawn.some((entry) => entry[0] === '=shadowBlur' && Number(entry[1]) > 0), `${what}: no blurred shadow in the tilted view`);
          } else {
            assert.ok(drawn.some((entry) => entry[0] === '=shadowBlur' && Number(entry[1]) > 0), `${what}: the view from above, with its shadows`);
          }
          if (painters) assert.equal(drawn.filter((entry) => entry[0] === 'fillText' && entry[1] === 'own ground').length, 1, `${what}: the game's own drawing was asked for`);
        }
      }
    }
  }
  assert.equal(tilted, 2, 'one combination of twelve, in each of the two games');
});

test('a screen that passes nothing new sees the stage it always saw: the view from above, with one copy of the mat', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  for (const field of FIELDS) {
    const sim = simOf(field.game);
    // (what Fire Cadet passes: options without `relief`, nothing to place, drawings of its own; and what a screen without them passes)
    for (const painters of [OWN_PAINTERS, undefined]) {
      keptCanvases = [];
      const stage = await mount(dom, sim, SIZES[0], { placing: false, painters, margin: field.margin });
      const first = stage.frame(true);
      const top = topViewOf(field, SIZES[0]);
      const scene = { sim, view: top, options: { overlays: false, sensors: true, trail: true }, mat: new MatPainter(field.game.mat.vector), trail: new Trail(), overlays: [], placing: false, ghost: null, ruler: null, painters, text: EN_TEXT } as StageScene;
      const canvases = keptCanvases.length;
      sameLog(onStage(first), onStage(drawnBy(SIZES[0], (ctx) => drawStage(ctx, scene))), field.name);
      assert.equal(stage.canvas.getAttribute('aria-label'), EN_TEXT.matWatching);
      // the mat is kept once, in the size of the view from above - and in no other size
      const matWidth = Math.round(field.game.mat.width * top.scale * top.dpr);
      const matHeight = Math.round(field.game.mat.height * top.scale * top.dpr);
      assert.ok(keptCanvases.slice(0, canvases).some((canvas) => canvas.width === matWidth && canvas.height === matHeight), `${field.name}: the copy of the mat`);
      assert.ok(!keptCanvases.slice(0, canvases).some((canvas) => canvas.width === matWidth && canvas.height !== matHeight && canvas.height < matHeight), `${field.name}: no squeezed copy of the mat`);
      await stage.unmount();
    }
  }
});

test('a change of the view is painted at once, also while nothing moves on the stage: the next frame, and only that one', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  const field = FIELDS[0];
  const sim = simOf(field.game);
  const size = SIZES[1];
  const options: StageOptions = { overlays: false, sensors: true, trail: true, relief: false };
  const stage = await mount(dom, sim, size, { options, margin: field.margin, placing: false });
  const top = topViewOf(field, size);
  const scene = (relief: boolean, ruler: Ruler | null = null) => ({ sim, view: topViewOf(field, size), options: { ...options, relief }, mat: new MatPainter(field.game.mat.vector), trail: new Trail(), overlays: [], placing: false, ghost: null, ruler, text: EN_TEXT }) as StageScene;
  const fromAbove = (ruler: Ruler | null = null) => onStage(drawnBy(size, (ctx) => drawStage(ctx, scene(false, ruler))));
  const inRelief = () => onStage(drawnBy(size, (ctx) => drawStageRelief(ctx, scene(true), fitRelief(top, field.game.mat.height, sim), new MatPainter(field.game.mat.vector))));

  sameLog(onStage(stage.frame(false)), fromAbove(), 'the first picture');
  assert.deepEqual(stage.frame(false), [], 'nothing moved: nothing is painted again');
  // the student presses the view button: the simulation is idle, and the very next frame shows the tilted view
  await stage.set({ options: { ...options, relief: true } });
  sameLog(onStage(stage.frame(false)), inRelief(), 'after the switch to 3D');
  assert.deepEqual(stage.frame(false), []);
  // the ruler goes on: the view from above, with the ruler - and the tilted view again when it goes off
  const line: Ruler = { points: [{ x: 300, y: 900 }, { x: 300, y: 600 }], startHeading: null };
  await stage.set({ ruler: line });
  sameLog(onStage(stage.frame(false)), fromAbove(line), 'while the ruler is on');
  assert.equal(stage.canvas.getAttribute('aria-label'), EN_TEXT.matRuler);
  await stage.set({ ruler: null });
  sameLog(onStage(stage.frame(false)), inRelief(), 'the ruler went off: the 3D view is back by itself');
  // and back from above
  await stage.set({ options: { ...options, relief: false } });
  sameLog(onStage(stage.frame(false)), fromAbove(), 'after the switch back');
  assert.deepEqual(stage.frame(false), []);
  await stage.unmount();
});

test('each view keeps its own copy of the mat: the second one is made at the first tilted picture, gets the mat picture like the first, and no switch ever makes a copy again', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  /** how often a kept canvas was (re)made with the real picture of the mat in this frame: only such a copy sets the smoothing */
  const pictures = (log: Entry[]) => log.filter((entry) => entry[0] === 'kept:=imageSmoothingQuality').length;
  for (const field of [FIELDS[0], FIELDS[1]]) {
    for (const startsTilted of [false, true]) {
      const what = `${field.name}, first shown ${startsTilted ? 'tilted' : 'from above'}`;
      const sim = simOf(field.game);
      const size = SIZES[1];
      const top = topViewOf(field, size);
      const relief = fitRelief(top, field.game.mat.height, sim);
      const width = Math.round(field.game.mat.width * top.scale * top.dpr);
      const full = Math.round(field.game.mat.height * top.scale * top.dpr);
      const squeezed = Math.round(field.game.mat.height * top.scale * top.dpr * relief.depth);
      assert.ok(squeezed < full);
      const options = (tilted: boolean): StageOptions => ({ overlays: false, sensors: true, trail: true, relief: tilted });
      images = [];
      keptCanvases = [];
      const stage = await mount(dom, sim, size, { options: options(startsTilted), margin: field.margin });
      assert.equal(images.length, 1, 'the stage asked for the mat picture once');
      assert.equal(images[0].src, field.game.mat.imageUrl);

      // the first picture: the mat as it is drawn until its picture has loaded, kept in the size of the view that is shown
      assert.equal(pictures(stage.frame(true)), 0, what);
      const copies = () => keptCanvases.filter((canvas) => canvas.width === width && (canvas.height === full || canvas.height === squeezed)).map((canvas) => canvas.height);
      assert.deepEqual(copies(), [startsTilted ? squeezed : full], what);
      // the picture of the mat arrives: the copy that exists is made again with it, once
      await dom.act(() => images[0].onload?.());
      assert.equal(pictures(stage.frame(false)), 1, `${what}: the picture reached the painter of the view that is shown`);
      assert.deepEqual(stage.frame(false), []);
      // the other view for the first time: its painter is made now and has the picture at once
      await stage.set({ options: options(!startsTilted) });
      const other = stage.frame(false);
      assert.equal(pictures(other), 1, `${what}: the other view's copy is made with the picture, not with the drawing`);
      assert.deepEqual(copies(), startsTilted ? [squeezed, full] : [full, squeezed], what);
      // from now on a switch draws into no kept canvas at all: not the mat, not the walls
      for (let i = 0; i < 4; i++) {
        await stage.set({ options: options(i % 2 === 0 ? startsTilted : !startsTilted) });
        const frame = stage.frame(false);
        assert.ok(frame.length > 0, 'the switch is painted');
        assert.deepEqual(kept(frame), [], `${what}, switch ${i + 1}: nothing is kept again`);
      }
      assert.deepEqual(copies(), startsTilted ? [squeezed, full] : [full, squeezed], `${what}: two copies, and no third`);
      await stage.unmount();
    }
  }
});

test('where the tilted mat sits follows the size of the stage and the field of the match: a new size and a new match each get their own view, and the pointer uses the same one as the painter', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  const field = FIELDS[1];
  const options: StageOptions = { overlays: false, sensors: true, trail: true, relief: true };
  const simRef = { current: simOf(field.game) };
  const stage = await mount(dom, simRef.current, SIZES[0], { simRef, options, margin: field.margin });
  /** was the floor of this tilted view painted in the frame? (the painter sets the transform of the floor of the view it was given) */
  const paintedOn = (log: Entry[], view: ReliefView): boolean => {
    const floor = JSON.stringify(['setTransform', ...floorMatrix(view, 0)]);
    return log.some((entry) => JSON.stringify(entry) === floor);
  };
  let last: ReliefView | null = null;
  for (const size of SIZES) {
    await stage.resize(size);
    const view = fitRelief(topViewOf(field, size), field.game.mat.height, simRef.current);
    const frame = stage.frame(false);
    assert.ok(frame.length > 0, 'a new size is painted');
    assert.ok(paintedOn(frame, view), `${size.width} x ${size.height}: the floor of the view of this size`);
    if (last) assert.ok(!paintedOn(frame, last), `${size.width} x ${size.height}: not the view of the size before`);
    last = view;
    // the pointer: a press on the place of the robot (a pixel of the tilted view) takes hold of it
    const pose = simRef.current.world.robot.pose;
    captured = [];
    await stage.mouse('pointerdown', project(view, pose.x, pose.y, 0));
    await stage.mouse('pointerup', project(view, pose.x, pose.y, 0));
    assert.deepEqual(captured, [1], `${size.width} x ${size.height}`);
  }
  // A match on another field: the fire of Fire Chief stands somewhere else, and on a small stage its
  // flame decides how far down the mat must sit. The stage must ask again - with the new match.
  await stage.resize(SIZES[0]);
  const top = topViewOf(field, SIZES[0]);
  const before = fitRelief(top, field.game.mat.height, simRef.current);
  let other: Simulation<unknown> | null = null;
  for (let seed = 1; seed <= 400 && !other; seed++) {
    const scenario = field.game.randomScenario(makeRng(seed));
    const sim = createSimulation({ game: field.game, scenario, program: {}, startPose: field.game.defaultStartPose });
    if (fitRelief(top, field.game.mat.height, sim).originY !== before.originY) other = sim;
  }
  assert.ok(other, 'a maze whose fire needs another place for the mat on a small stage');
  assert.ok(paintedOn(stage.frame(false), before));
  simRef.current = other;
  const after = fitRelief(top, field.game.mat.height, other);
  const frame = stage.frame(true);
  assert.ok(paintedOn(frame, after), 'the mat sits where the new match needs it');
  assert.ok(!paintedOn(frame, before), 'and not where the match before needed it');
  // the pointer follows: the place of the robot, as the new view shows it, is where a press takes hold
  const pose = other.world.robot.pose;
  const foot = project(after, pose.x, pose.y, 0);
  captured = [];
  stage.placed.length = 0;
  await stage.mouse('pointerdown', foot);
  await stage.mouse('pointermove', { x: foot.x, y: foot.y + 10 });
  await stage.mouse('pointerup', { x: foot.x, y: foot.y + 10 });
  assert.deepEqual(captured, [1]);
  near(stage.placed[0][0].y, pose.y + 10 / (after.scale * after.depth), '10 pixels down the stage, in mm of the floor of the new view');
  await stage.unmount();
});

// =============================================================================================
// The pointer, by numbers
// =============================================================================================

/** How far outside the robot a press still takes hold of it, mm (GRAB_TOLERANCE of StageCanvas.tsx). */
const GRAB_TOLERANCE = 14;

/** Pixels of the tilted view that lie on the picture of the robot (or of a robot that would stand at `pose`), and pixels that do not. */
function pixelsOf(sim: Simulation<unknown>, view: ReliefView, pose: Pose = sim.world.robot.pose): { on: Array<[string, Vec2]>; off: Array<[string, Vec2]> } {
  const config = sim.robotConfig;
  const corners = obbCorners(robotHull(config, pose));
  const centre = { x: (corners[0].x + corners[2].x) / 2, y: (corners[0].y + corners[2].y) / 2 };
  const height = config.chassisHeight;
  const north = corners.reduce((a, b) => (b.y < a.y ? b : a));
  // the edge of the outline that is turned most to the viewer, who stands south of the field
  const edges = corners.map((corner, i) => [corner, corners[(i + 1) % 4]] as const);
  const facing = edges.reduce((a, b) => (b[0].y + b[1].y > a[0].y + a[1].y ? b : a));
  const face = { x: (facing[0].x + facing[1].x) / 2, y: (facing[0].y + facing[1].y) / 2 };
  const south = Math.max(...corners.map((corner) => corner.y));
  // 8 mm inside the far corner of the top: the floor under this pixel lies well behind the robot
  const towards = Math.hypot(centre.x - north.x, centre.y - north.y);
  const far = { x: north.x + ((centre.x - north.x) * 8) / towards, y: north.y + ((centre.y - north.y) * 8) / towards };
  return {
    on: [
      ['the middle of its top', project(view, centre.x, centre.y, height)],
      ['the far end of its top', project(view, far.x, far.y, height)],
      ['the face it turns to the viewer', project(view, face.x, face.y, height / 2)],
      ['its place on the floor', project(view, pose.x, pose.y, 0)],
      // the front and the rear of the chassis, half-way up (one of the two is turned away from the viewer: the pixel is on the picture all the same)
      ['the middle of its front face', project(view, localToWorld(pose, config.chassisFront, 0).x, localToWorld(pose, config.chassisFront, 0).y, height / 2)],
      ['the middle of its rear face', project(view, localToWorld(pose, -config.chassisRear, 0).x, localToWorld(pose, -config.chassisRear, 0).y, height / 2)],
    ],
    off: [
      ['the floor in front of it', project(view, centre.x, south + GRAB_TOLERANCE + 26, 0)],
      ['the air above it', project(view, north.x, north.y - GRAB_TOLERANCE - 10, height)],
      ['the floor far to its side', project(view, centre.x + 320, centre.y, 0)],
    ],
  };
}

/** The robot facing up the mat (its rear is turned to the viewer), facing the viewer (its front is), and askew. */
const HEADINGS = [0, Math.PI, 2.2];

test('the pointer in the tilted view: a press on the picture of the robot - its top, its front face, its rear face, its foot - takes hold of it, the first move does not shift it, and it follows the floor under the pointer', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  let behind = 0;
  for (const field of FIELDS) {
    for (const size of SIZES) {
      for (const heading of HEADINGS) {
        const sim = simOf(field.game, { ...field.game.defaultStartPose, heading });
        const pose = { ...sim.world.robot.pose };
        assert.equal(pose.heading, heading);
        const view = fitRelief(topViewOf(field, size), field.game.mat.height, sim);
        const { on, off } = pixelsOf(sim, view);
        const stage = await mount(dom, sim, size, { options: { overlays: false, sensors: true, trail: true, relief: true }, margin: field.margin });
        for (const [name, pixel] of on) {
          const what = `${field.name}, ${size.width} x ${size.height}, heading ${heading}: ${name}`;
          assert.ok(reliefRobotHit(sim.robotConfig, pose, view, pixel.x, pixel.y, GRAB_TOLERANCE), what);
          // (seen from above the same pixel would mean the point of the floor under it: for the far end of the top that is behind the robot)
          const floor = reliefToMat(view, pixel.x, pixel.y);
          if (name === 'the far end of its top') {
            assert.ok(!robotHit(sim.robotConfig, pose, floor, GRAB_TOLERANCE), `${what}: the floor under it is not under the robot`);
            behind++;
          }
          captured = [];
          stage.placed.length = 0;
          await stage.mouse('pointermove', pixel, 0);
          assert.equal(stage.canvas.style.cursor, 'grab', what);
          await stage.mouse('pointerdown', pixel);
          assert.deepEqual(captured, [1], `${what}: taken hold of`);
          assert.equal(stage.canvas.style.cursor, 'grabbing', what);
          assert.equal(stage.placed.length, 0, `${what}: a press alone moves nothing`);
          // the first move, the pointer still on the same pixel: the robot stays where it stands
          await stage.mouse('pointermove', pixel);
          assert.equal(stage.placed.length, 1, what);
          near(stage.placed[0][0].x, pose.x, `${what}: x at the first move`);
          near(stage.placed[0][0].y, pose.y, `${what}: y at the first move`);
          assert.equal(stage.placed[0][0].heading, heading);
          assert.equal(stage.placed[0][1], 'move');
          // the pointer goes 37 pixels right and 21 up: the robot goes as far as the FLOOR under the pointer went
          const to = { x: pixel.x + 37, y: pixel.y - 21 };
          await stage.mouse('pointermove', to);
          const moved = stage.placed[1][0];
          near(moved.x, pose.x + 37 / view.scale, `${what}: x`);
          near(moved.y, pose.y - 21 / (view.scale * view.depth), `${what}: y`);
          // ... so the robot is as far from the floor point under the pointer as it was at the press
          const under = reliefToMat(view, to.x, to.y);
          near(moved.x - under.x, pose.x - floor.x, what);
          near(moved.y - under.y, pose.y - floor.y, what);
          await stage.mouse('pointerup', to);
          assert.equal(stage.placed.length, 3, what);
          assert.deepEqual(stage.placed[2], [moved, 'end'], `${what}: let go where it was dragged to`);
          assert.equal(stage.canvas.style.cursor, 'grab', what);
          // a robot taken by its place on the floor is put exactly at the point of the floor under the pointer
          if (name === 'its place on the floor') {
            near(moved.x, under.x, `${what}: the floor point under the pointer`);
            near(moved.y, under.y, `${what}: the floor point under the pointer`);
          }
          assert.equal(stage.touch(pixel), true, `${what}: a finger there drags the robot, the page does not scroll`);
        }
        for (const [name, pixel] of off) {
          const what = `${field.name}, ${size.width} x ${size.height}, heading ${heading}: ${name}`;
          assert.ok(!reliefRobotHit(sim.robotConfig, pose, view, pixel.x, pixel.y, GRAB_TOLERANCE), what);
          captured = [];
          stage.placed.length = 0;
          await stage.mouse('pointermove', pixel, 0);
          assert.equal(stage.canvas.style.cursor, 'default', what);
          await stage.mouse('pointerdown', pixel);
          await stage.mouse('pointermove', { x: pixel.x + 9, y: pixel.y + 9 });
          await stage.mouse('pointerup', { x: pixel.x + 9, y: pixel.y + 9 });
          assert.deepEqual([captured, stage.placed], [[], []], `${what}: a press beside the robot does nothing, as it always did`);
          assert.equal(stage.touch(pixel), false, `${what}: a finger there scrolls the page`);
        }
        assert.deepEqual(stage.rotated, []);
        assert.deepEqual(stage.rulers, []);
        await stage.unmount();
      }
    }
  }
  assert.equal(behind, FIELDS.length * SIZES.length * HEADINGS.length);
});

test('the wheel and the keys in the tilted view: the wheel turns the robot whose picture is under the pointer, by 15 degrees or by 1 with Shift; the arrow keys, Q and E do what they do from above', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  for (const field of FIELDS) {
    for (const size of SIZES) {
      const sim = simOf(field.game);
      const pose = { ...sim.world.robot.pose };
      const view = fitRelief(topViewOf(field, size), field.game.mat.height, sim);
      const { on, off } = pixelsOf(sim, view);
      const options: StageOptions = { overlays: false, sensors: true, trail: true, relief: true };
      const what = `${field.name}, ${size.width} x ${size.height}`;
      // (a new stage for every notch: the stage leaves a pause between two steps of the wheel)
      const turns: Array<[Vec2, number, boolean, number[], boolean]> = [
        ...on.map(([, pixel]): [Vec2, number, boolean, number[], boolean] => [pixel, 100, false, [15], true]),
        [on[1][1], -100, false, [-15], true],
        [on[1][1], 100, true, [1], true],
        [on[1][1], -100, true, [-1], true],
        ...off.map(([, pixel]): [Vec2, number, boolean, number[], boolean] => [pixel, 100, false, [], false]),
      ];
      for (const [pixel, delta, shift, expected, held] of turns) {
        const stage = await mount(dom, sim, size, { options, margin: field.margin });
        assert.equal(stage.wheel(pixel, delta, shift), held, `${what}: the page ${held ? 'does not scroll' : 'scrolls'}`);
        assert.deepEqual(stage.rotated, expected, what);
        await stage.unmount();
      }
      // once a match has begun the robot cannot be placed: the wheel is the page's
      const watching = await mount(dom, sim, size, { options, margin: field.margin, placing: false });
      assert.equal(watching.wheel(on[0][1], 100), false);
      assert.equal(watching.touch(on[0][1]), false);
      await watching.mouse('pointerdown', on[0][1]);
      assert.deepEqual([watching.rotated, watching.placed], [[], []]);
      await watching.unmount();
      // the keyboard: the same moves along the mat in both views
      for (const relief of [true, false]) {
        const stage = await mount(dom, sim, size, { options: { ...options, relief }, margin: field.margin });
        for (const [key, shift] of [['ArrowUp', false], ['ArrowDown', true], ['ArrowLeft', false], ['ArrowRight', true], ['q', false], ['E', true]] as Array<[string, boolean]>) await stage.key(key, shift); // prettier-ignore
        assert.deepEqual(stage.placed, [
          [{ x: pose.x, y: pose.y - 5, heading: pose.heading }, 'end'],
          [{ x: pose.x, y: pose.y + 1, heading: pose.heading }, 'end'],
          [{ x: pose.x - 5, y: pose.y, heading: pose.heading }, 'end'],
          [{ x: pose.x + 1, y: pose.y, heading: pose.heading }, 'end'],
        ]);
        assert.deepEqual(stage.rotated, [-15, 1], `${what}, relief ${relief}`);
        await stage.unmount();
      }
    }
  }
});

test('the red outline of a place that does not fit is taken hold of like the robot, first: in the tilted view too', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  const field = FIELDS[2];
  const size = SIZES[1];
  const sim = simOf(field.game);
  const pose = { ...sim.world.robot.pose };
  const ghost: Pose = { x: pose.x + 400, y: pose.y - 300, heading: 1 };
  const view = fitRelief(topViewOf(field, size), field.game.mat.height, sim);
  const stage = await mount(dom, sim, size, { options: { overlays: false, sensors: true, trail: true, relief: true }, margin: field.margin, ghost });
  // on the picture of a robot that would stand there: the far end of its top - the floor under this pixel is behind that place
  const top = pixelsOf(sim, view, ghost).on[1][1];
  assert.ok(reliefRobotHit(sim.robotConfig, ghost, view, top.x, top.y, GRAB_TOLERANCE));
  assert.ok(!robotHit(sim.robotConfig, ghost, reliefToMat(view, top.x, top.y), GRAB_TOLERANCE), 'seen from above, the point under this pixel is beside the outline');
  assert.ok(!reliefRobotHit(sim.robotConfig, pose, view, top.x, top.y, GRAB_TOLERANCE), 'and it is not on the robot itself');
  captured = [];
  await stage.mouse('pointerdown', top);
  await stage.mouse('pointermove', top);
  assert.deepEqual(captured, [1]);
  near(stage.placed[0][0].x, ghost.x, 'x');
  near(stage.placed[0][0].y, ghost.y, 'y');
  assert.equal(stage.placed[0][0].heading, ghost.heading, 'the drag goes on with the outline, its heading too');
  await stage.mouse('pointerup', top);
  await stage.unmount();
  // and the wheel turns it
  const again = await mount(dom, sim, size, { options: { overlays: false, sensors: true, trail: true, relief: true }, margin: field.margin, ghost });
  assert.equal(again.wheel(top, -100), true);
  assert.deepEqual(again.rotated, [-15]);
  await again.unmount();
});

test('the pointer seen from above is the arithmetic it always was: with the view not chosen, with the ruler on in a chosen 3D view, and for a game with drawings of its own', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  let differ = 0;
  for (const field of FIELDS) {
    for (const size of SIZES) {
      for (const heading of [0, 2.2]) {
        const sim = simOf(field.game, { ...field.game.defaultStartPose, heading });
        const config = sim.robotConfig;
        const pose = { ...sim.world.robot.pose };
        const top = topViewOf(field, size);
        const tilted = fitRelief(top, field.game.mat.height, sim);
        // the same pixels as in the tilted view: from above some of them are on the robot and some are not
        const pixels = [...pixelsOf(sim, tilted).on, ...pixelsOf(sim, tilted).off];
        const cases: Array<[string, Partial<StageCanvasProps>]> = [
          ['the view was never chosen', { options: { overlays: false, sensors: true, trail: true } }],
          ['the view from above is chosen', { options: { overlays: false, sensors: true, trail: true, relief: false } }],
          ['3D is chosen, but the game has drawings of its own', { options: { overlays: false, sensors: true, trail: true, relief: true }, painters: OWN_PAINTERS }],
        ];
        for (const [which, props] of cases) {
          const stage = await mount(dom, sim, size, { ...props, margin: field.margin });
          for (const [name, pixel] of pixels) {
            const what = `${field.name}, ${size.width} x ${size.height}, heading ${heading}, ${which}: ${name}`;
            // origin/main: the point of the mat under the pixel, and the outline of the robot on the floor
            const read = asRead(size, pixel);
            const point = viewToMat(top, read.x, read.y);
            const hit = robotHit(config, pose, point, GRAB_TOLERANCE);
            if (hit !== reliefRobotHit(config, pose, tilted, pixel.x, pixel.y, GRAB_TOLERANCE)) differ++;
            captured = [];
            stage.placed.length = 0;
            await stage.mouse('pointermove', pixel, 0);
            assert.equal(stage.canvas.style.cursor, hit ? 'grab' : 'default', what);
            await stage.mouse('pointerdown', pixel);
            const to = { x: pixel.x + 37, y: pixel.y - 21 };
            await stage.mouse('pointermove', to);
            await stage.mouse('pointerup', to);
            assert.deepEqual(captured, hit ? [1] : [], what);
            // origin/main, to the last bit: the distance kept at the press, taken off the point under the pointer
            const dx = point.x - pose.x;
            const dy = point.y - pose.y;
            const readTo = asRead(size, to);
            const end = viewToMat(top, readTo.x, readTo.y);
            const moved = { x: end.x - dx, y: end.y - dy, heading: pose.heading };
            assert.deepEqual(stage.placed, hit ? [[moved, 'move'], [moved, 'end']] : [], what); // prettier-ignore
            assert.equal(stage.touch(pixel), hit, what);
          }
          await stage.unmount();
          // the wheel, at the first pixel that is on the robot from above and at the first that is not
          for (const wanted of [true, false]) {
            const found = pixels.find(([, pixel]) => robotHit(config, pose, viewToMat(top, asRead(size, pixel).x, asRead(size, pixel).y), GRAB_TOLERANCE) === wanted);
            assert.ok(found, `a pixel ${wanted ? 'on' : 'beside'} the robot`);
            const wheel = await mount(dom, sim, size, { ...props, margin: field.margin });
            assert.equal(wheel.wheel(found[1], 100), wanted);
            assert.deepEqual(wheel.rotated, wanted ? [15] : []);
            await wheel.unmount();
          }
        }
        // the ruler is on although 3D is chosen: the stage is seen from above, and a click sets a point of the ruler there
        for (const [name, pixel] of pixels) {
          const what = `${field.name}, ${size.width} x ${size.height}, heading ${heading}, the ruler on in a chosen 3D view: ${name}`;
          const stage = await mount(dom, sim, size, { options: { overlays: false, sensors: true, trail: true, relief: true }, ruler: EMPTY_RULER, margin: field.margin });
          const read = asRead(size, pixel);
          const point = viewToMat(top, read.x, read.y);
          await stage.mouse('pointerdown', pixel);
          await stage.mouse('pointerup', pixel);
          const robot = robotHit(config, pose, point) ? { ...pose } : null;
          assert.deepEqual(stage.rulers, [addRulerPoint(EMPTY_RULER, point, robot, field.game.mat)], what);
          assert.deepEqual(stage.placed, [], `${what}: the robot stays where it is`);
          // (the wheel still turns the robot while the ruler is on - the robot that is under the pointer when seen from above)
          const turned = robotHit(config, pose, point, GRAB_TOLERANCE);
          assert.equal(stage.wheel(pixel, 100), turned, what);
          assert.deepEqual(stage.rotated, turned ? [15] : [], what);
          await stage.unmount();
        }
      }
    }
  }
  assert.ok(differ > 0, 'some of these pixels are on the robot in one view and beside it in the other: the two views are told apart');
});

test('the view changes while the robot is held: it does not jump, it follows the pointer in the view that is shown from then on, and it is let go where it was dragged to', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  const optionsOf = (relief: boolean): StageOptions => ({ overlays: false, sensors: true, trail: true, relief });
  let jumpsWithout = 0;
  for (const field of FIELDS) {
    for (const size of SIZES) {
      for (const from of [true, false]) {
        const what = `${field.name}, ${size.width} x ${size.height}, ${from ? 'from 3D to the view from above' : 'from above to 3D'}`;
        const sim = simOf(field.game);
        const pose = { ...sim.world.robot.pose };
        const top = topViewOf(field, size);
        const tilted = fitRelief(top, field.game.mat.height, sim);
        /** the point of the floor that a pixel means in one of the two views, as the stage reads it */
        const floor = (relief: boolean, pixel: Vec2): Vec2 => {
          const read = asRead(size, pixel);
          return relief ? reliefToMat(tilted, read.x, read.y) : viewToMat(top, read.x, read.y);
        };
        /** how far the floor under the pointer goes in a view when the pointer goes from one pixel to another */
        const went = (relief: boolean, a: Vec2, b: Vec2): Vec2 => ({ x: floor(relief, b).x - floor(relief, a).x, y: floor(relief, b).y - floor(relief, a).y });
        const stage = await mount(dom, sim, size, { options: optionsOf(from), margin: field.margin });
        stage.frame(true);
        // a pixel on the picture of the robot: the middle of its top in the tilted view, its middle seen from above
        const grip = from ? project(tilted, pose.x, pose.y, sim.robotConfig.chassisHeight) : { x: top.originX + top.scale * pose.x, y: top.originY + top.scale * pose.y };
        const last = (): Pose => stage.placed[stage.placed.length - 1][0];
        const at = (place: Vec2, expected: Vec2, why: string): void => {
          near(place.x, expected.x, `${what}, ${why}: x`);
          near(place.y, expected.y, `${what}, ${why}: y`);
        };
        await stage.mouse('pointerdown', grip);
        // the pointer goes a little way first: what is kept for the change of view is where it was LAST seen
        const one = { x: grip.x + 5, y: grip.y - 3 };
        await stage.mouse('pointermove', one);
        const before = { x: pose.x + went(from, grip, one).x, y: pose.y + went(from, grip, one).y };
        at(last(), before, 'dragged in the first view');
        // (with the distance kept at the press, the same pixel would put the robot somewhere else in the other view)
        const without = { x: floor(!from, one).x - (floor(from, grip).x - pose.x), y: floor(!from, one).y - (floor(from, grip).y - pose.y) };
        if (Math.hypot(without.x - before.x, without.y - before.y) > 20) jumpsWithout++;

        // ---- the view is changed while the button is held (the view button by keyboard, or a second finger)
        await stage.set({ options: optionsOf(!from) });
        stage.frame(false);
        assert.equal(stage.placed.length, 1, `${what}: the change of view alone moves nothing`);
        // the pointer has not moved at all: the robot stays where it is
        await stage.mouse('pointermove', one);
        at(last(), before, 'the pointer still, after the change of view');
        assert.equal(last().heading, pose.heading);
        // from now on it follows the floor under the pointer in the NEW view
        const two = { x: one.x - 7, y: one.y + 4 };
        await stage.mouse('pointermove', two);
        const second = { x: before.x + went(!from, one, two).x, y: before.y + went(!from, one, two).y };
        at(last(), second, 'dragged in the second view');

        // ---- and back, and the pointer is let go a little further on without a move in between
        await stage.set({ options: optionsOf(from) });
        const three = { x: two.x + 2, y: two.y + 6 };
        await stage.mouse('pointerup', three);
        at(last(), { x: second.x + went(from, two, three).x, y: second.y + went(from, two, three).y }, 'let go after a second change of view');
        assert.deepEqual(stage.placed.map(([, phase]) => phase), ['move', 'move', 'move', 'end'], what);
        assert.deepEqual([stage.rotated, stage.rulers], [[], []], what);
        await stage.unmount();
      }

      // ---- the ruler is switched on while the robot is held in the 3D view (the field is then seen from above), and off again
      const what = `${field.name}, ${size.width} x ${size.height}, the ruler during a drag`;
      const sim = simOf(field.game);
      const pose = { ...sim.world.robot.pose };
      const tilted = fitRelief(topViewOf(field, size), field.game.mat.height, sim);
      const stage = await mount(dom, sim, size, { options: optionsOf(true), margin: field.margin });
      const grip = project(tilted, pose.x, pose.y, sim.robotConfig.chassisHeight);
      await stage.mouse('pointerdown', grip);
      await stage.mouse('pointermove', grip);
      await stage.set({ ruler: EMPTY_RULER });
      await stage.mouse('pointermove', grip);
      await stage.set({ ruler: null });
      await stage.mouse('pointerup', grip);
      assert.deepEqual(stage.placed.map(([, phase]) => phase), ['move', 'move', 'end'], what);
      for (const [place] of stage.placed) {
        near(place.x, pose.x, `${what}: x`);
        near(place.y, pose.y, `${what}: y`);
      }
      assert.deepEqual(stage.rulers, [], `${what}: the press that holds the robot sets no point of the ruler`);
      await stage.unmount();
    }
  }
  // (what this test is for: on the fields whose mat is moved down in the 3D view, the old distance would shift the robot by more than 20 mm)
  assert.ok(jumpsWithout >= 12, `${jumpsWithout} of ${FIELDS.length * SIZES.length * 2} drags would jump`);
});

test('the view changes right after the press, before the pointer has moved: the robot stays at the place of the press, and is let go there', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  const optionsOf = (relief: boolean): StageOptions => ({ overlays: false, sensors: true, trail: true, relief });
  for (const field of FIELDS) {
    for (const size of SIZES) {
      for (const from of [false, true]) {
        const what = `${field.name}, ${size.width} x ${size.height}, ${from ? 'from 3D to the view from above' : 'from above to 3D'}`;
        const sim = simOf(field.game);
        const pose = { ...sim.world.robot.pose };
        const top = topViewOf(field, size);
        const tilted = fitRelief(top, field.game.mat.height, sim);
        const stage = await mount(dom, sim, size, { options: optionsOf(from), margin: field.margin });
        stage.frame(true);
        // the robot's own pixel: its place on the floor in the tilted view, its middle seen from above
        const own = from ? project(tilted, pose.x, pose.y, 0) : { x: top.originX + top.scale * pose.x, y: top.originY + top.scale * pose.y };
        // (pressed a few pixels beside the robot's own pixel, in the same row: the point of the floor under the
        // pointer is then not the place of the robot, and a stage that kept the one for the other would be seen to jump)
        const grip = { x: own.x + 6, y: own.y };
        // (the pixel means two points of the floor in the two views, more than 5 mm apart: a robot that kept
        // anything of the first view would be seen to jump. And neither the pixel nor the place of the robot is
        // near zero: a stage that forgot one of them at the press would be seen to jump too)
        const read = asRead(size, grip);
        const above = viewToMat(top, read.x, read.y);
        const inRelief = reliefToMat(tilted, read.x, read.y);
        assert.ok(Math.hypot(above.x - inRelief.x, above.y - inRelief.y) > 5, what);
        assert.ok(Math.hypot(size.left + grip.x, size.top + grip.y) > 30 && Math.hypot(pose.x, pose.y) > 30, what);
        const here = (place: Pose, why: string): void => {
          near(place.x, pose.x, `${what}, ${why}: x`);
          near(place.y, pose.y, `${what}, ${why}: y`);
          assert.equal(place.heading, pose.heading, `${what}, ${why}`);
        };

        // ---- the press, the change of view straight after it, and only then the first move - on the very same pixel
        await stage.mouse('pointerdown', grip);
        await stage.set({ options: optionsOf(!from) });
        stage.frame(false);
        assert.equal(stage.placed.length, 0, `${what}: the press and the change of view move nothing`);
        await stage.mouse('pointermove', grip);
        assert.equal(stage.placed.length, 1, what);
        here(stage.placed[0][0], 'the first move, after the change of view');
        assert.equal(stage.placed[0][1], 'move', what);
        await stage.mouse('pointerup', grip);
        assert.equal(stage.placed.length, 2, what);
        here(stage.placed[1][0], 'let go on the same pixel');
        assert.equal(stage.placed[1][1], 'end', what);

        // ---- back in the first view: a second press, the change of view, and the pointer is let go at once, with no move at all
        await stage.set({ options: optionsOf(from) });
        stage.frame(false);
        stage.placed.length = 0;
        await stage.mouse('pointerdown', grip);
        await stage.set({ options: optionsOf(!from) });
        await stage.mouse('pointerup', grip);
        assert.equal(stage.placed.length, 1, what);
        here(stage.placed[0][0], 'let go straight after the change of view');
        assert.equal(stage.placed[0][1], 'end', what);
        assert.deepEqual([stage.rotated, stage.rulers], [[], []], what);
        await stage.unmount();
      }
    }
  }
});

// =============================================================================================
// The name of the canvas
// =============================================================================================

test('the name of the canvas for a screen reader says the view that is shown, in both languages', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  const field = FIELDS[0];
  const sim = simOf(field.game);
  const line: Ruler = { points: [{ x: 300, y: 900 }], startHeading: null };
  for (const [text, words] of [[null, EN_TEXT], [FR_TEXT, FR_TEXT]] as Array<[ScreenText | null, ScreenText]>) { // prettier-ignore
    const stage = await mount(dom, sim, SIZES[0], { margin: field.margin }, text);
    const name = () => stage.canvas.getAttribute('aria-label');
    const tilted: StageOptions = { overlays: false, sensors: true, trail: true, relief: true };
    const above: StageOptions = { overlays: false, sensors: true, trail: true, relief: false };
    const cases: Array<[Partial<StageCanvasProps>, string]> = [
      [{ options: above, placing: true, ruler: null }, words.matPlacing],
      [{ options: above, placing: false, ruler: null }, words.matWatching],
      [{ options: above, placing: true, ruler: line }, words.matRuler],
      [{ options: tilted, placing: true, ruler: null }, words.matReliefPlacing],
      [{ options: tilted, placing: false, ruler: null }, words.matReliefWatching],
      [{ options: tilted, placing: true, ruler: line }, words.matRuler],
      [{ options: tilted, placing: false, ruler: line }, words.matRuler],
      [{ options: tilted, placing: true, ruler: null, painters: OWN_PAINTERS }, words.matPlacing],
      [{ options: tilted, placing: false, ruler: null, painters: OWN_PAINTERS }, words.matWatching],
    ];
    for (const [props, expected] of cases) {
      await stage.set({ painters: undefined, ...props });
      assert.equal(name(), expected, JSON.stringify(props));
    }
    await stage.unmount();
  }
  // the four sentences of each language are four different sentences, and the two of the tilted view do not say "from above"
  for (const words of [EN_TEXT, FR_TEXT]) {
    assert.equal(new Set([words.matPlacing, words.matWatching, words.matReliefPlacing, words.matReliefWatching, words.matRuler]).size, 5);
  }
  assert.equal(EN_TEXT.matReliefPlacing, EN_TEXT.matPlacing.replace('seen from above', 'in a tilted 3D view'));
  assert.equal(EN_TEXT.matReliefWatching, EN_TEXT.matWatching.replace('seen from above', 'in a tilted 3D view'));
  assert.equal(FR_TEXT.matReliefPlacing, FR_TEXT.matPlacing.replace('vu de dessus', 'en vue 3D inclinée'));
  assert.equal(FR_TEXT.matReliefWatching, FR_TEXT.matWatching.replace('vu de dessus', 'en vue 3D inclinée'));
  for (const sentence of [EN_TEXT.matReliefPlacing, EN_TEXT.matReliefWatching]) assert.ok(sentence.includes('in a tilted 3D view') && !sentence.includes('above'), sentence);
  for (const sentence of [FR_TEXT.matReliefPlacing, FR_TEXT.matReliefWatching]) assert.ok(sentence.includes('en vue 3D inclinée') && !sentence.includes('dessus'), sentence);
  assert.ok(FR_TEXT.matReliefPlacing.includes('placé\u00a0: '), 'the no-break space before the colon');
});

// =============================================================================================
// The screen: the button of the view, the saved choice, the sentence of the ruler
// =============================================================================================

/** The general screen and the screens built on it bring their stylesheet along (a .css import): Node has nothing to do with it. */
function withoutStylesheets(): void {
  createRequire(import.meta.url).extensions['.css'] = (module) => {
    module.exports = {};
  };
}

/** What the browser remembers, for a test that needs no document: what is saved, by key. */
function emptyStorage(): Map<string, string> {
  const kept = new Map<string, string>();
  const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  return kept;
}

/** The screens built on the general screen, as their pages draw them: the file, the game (its saved choices are kept under its id), the words, the edge of the mat its buttons lie on. */
interface ScreenCase {
  file: string;
  id: string;
  text: ScreenText;
  edge: 'top-0.5' | 'bottom-0.5';
}
const SCREENS: ScreenCase[] = [
  { file: './fire-rescue/FireRescueSimulator', id: 'fire-rescue', text: EN_TEXT, edge: 'top-0.5' },
  { file: './fire-rescue-junior/FireRescueJuniorSimulator', id: 'fire-rescue-junior', text: EN_TEXT, edge: 'top-0.5' },
  { file: './fire-chief/FireChiefSimulator', id: 'fire-chief', text: EN_TEXT, edge: 'bottom-0.5' },
  { file: './warehouse-sort/WarehouseSortSimulator', id: 'warehouse-sort', text: EN_TEXT, edge: 'top-0.5' },
  { file: './locker-room/LockerRoomSimulator', id: 'locker-room', text: EN_TEXT, edge: 'top-0.5' },
  { file: './fire-fighter/FireFighterSimulator', id: 'fire-fighter', text: EN_TEXT, edge: 'top-0.5' },
  { file: './robot-en-fete/RobotEnFeteSimulator', id: 'robot-en-fete', text: FR_TEXT, edge: 'top-0.5' },
  { file: './logistique-intelligente/LogistiqueSimulator', id: 'logistique-intelligente', text: FR_TEXT, edge: 'top-0.5' },
];
const screenOf = async (file: string): Promise<ComponentType> => {
  withoutStylesheets();
  return ((await import(file)) as { default: ComponentType }).default;
};

/** The look of the "Enlarge" button on the mat as it is on origin/main, to the letter (`edge`: the edge of the mat it lies on). */
const enlargeLook = (edge: string): string =>
  `absolute right-0.5 ${edge} inline-flex h-6 select-none items-center gap-1 rounded-lg bg-ink-950/80 px-2 text-xs font-bold text-white shadow-md ring-1 ring-inset ring-white/30 transition hover:bg-ink-950 pointer-coarse:before:absolute pointer-coarse:before:-inset-2 pointer-coarse:before:content-[&#x27;&#x27;]`;

/** HTML as React writes a text. */
const written = (text: string): string => text.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#x27;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The two faces of the button of the view: its word and its hint while the field is seen from above, and while it is tilted. */
const faces = (text: ScreenText) => ({ above: [text.reliefView, text.reliefViewHint], tilted: [text.topView, text.topViewHint] }) as const;

test('the words of the view button: its word is the view a click brings, in English and in French, and the two languages never share a text', () => {
  assert.deepEqual(faces(EN_TEXT), { above: ['3D view', 'See the field tilted, with the height of the walls, the objects and the robot'], tilted: ['From above', 'See the field from straight above, as on the printed mat'] });
  assert.deepEqual(faces(FR_TEXT), { above: ['Vue 3D', 'Voir le terrain incliné, avec la hauteur des murs, des objets et du robot'], tilted: ['Vue de dessus', 'Voir le terrain exactement de dessus, comme sur le tapis imprimé'] });
  assert.equal(EN_TEXT.rulerFromAbove, 'The ruler measures on the view from above. The 3D view comes back when the ruler is off.');
  assert.equal(FR_TEXT.rulerFromAbove, 'La règle mesure sur la vue de dessus. La vue 3D revient quand la règle est éteinte.');
  const keys = ['reliefView', 'reliefViewHint', 'topView', 'topViewHint', 'rulerFromAbove', 'matReliefPlacing', 'matReliefWatching'] as const;
  for (const key of keys) {
    assert.ok(EN_TEXT[key].length > 0 && FR_TEXT[key].length > 0, key);
    assert.notEqual(FR_TEXT[key], EN_TEXT[key], key);
  }
  // every one of the fourteen is a text of its own
  assert.equal(new Set(keys.flatMap((key) => [EN_TEXT[key], FR_TEXT[key]])).size, 2 * keys.length);
  // the words of the button are short: it lies on the mat (the "Enlarge" button beside it: 7 letters, "Agrandir": 8)
  for (const text of [EN_TEXT, FR_TEXT]) for (const word of [text.reliefView, text.topView]) assert.ok(word.length <= 13, word);
});

test('the view button on the mat: on every screen once, at the other end of the edge the "Enlarge" button lies on, with its look; its word follows the saved choice, and a first visit follows the one constant', async () => {
  withoutStylesheets();
  const { DEFAULT_VIEW } = await import('./SimulatorApp');
  assert.equal(typeof DEFAULT_VIEW.relief, 'boolean', 'the view of a first visit is said in the constant');
  for (const screen of SCREENS) {
    const component = await screenOf(screen.file);
    const words = faces(screen.text);
    const drawn = (saved?: unknown): string => {
      const kept = emptyStorage();
      if (saved !== undefined) kept.set(storageKey(screen.id, 'settings'), JSON.stringify(saved));
      return renderToStaticMarkup(createElement(component));
    };
    const button = ([word, hint]: readonly [string, string]): string => `<button type="button" title="${written(hint)}" class="absolute left-0.5 ${screen.edge} ${enlargeLook(screen.edge).slice(`absolute right-0.5 ${screen.edge} `.length)}">${written(word)}</button>`;
    const cases: Array<[string, unknown, readonly [string, string]]> = [
      ['a first visit', undefined, DEFAULT_VIEW.relief ? words.tilted : words.above],
      ['a record from before the stage had two views', { view: { overlays: true, sensors: false, trail: false } }, DEFAULT_VIEW.relief ? words.tilted : words.above],
      ['the 3D view was chosen', { view: { relief: true } }, words.tilted],
      ['the view from above was chosen', { view: { relief: false } }, words.above],
    ];
    for (const [which, saved, face] of cases) {
      const what = `${screen.file}, ${which}`;
      const html = drawn(saved);
      const expected = button(face);
      assert.equal(html.split(expected).length - 1, 1, `${what}: the button, once: ${expected}`);
      // right after the canvas of the stage and right before the "Enlarge" button, which is what it was
      const enlarge = `<button type="button" aria-label="${written(screen.text.enlarge)}" title="`;
      const at = html.indexOf(expected);
      assert.ok(html.slice(0, at).endsWith('</canvas></div>'), `${what}: after the stage`);
      assert.ok(html.slice(at + expected.length).startsWith(enlarge), `${what}: before the "Enlarge" button`);
      assert.equal(html.split(`class="${enlargeLook(screen.edge)}"`).length - 1, 1, `${what}: the "Enlarge" button looks as it did`);
      // one word, no picture, no "pressed" state: the word says what a click does
      assert.ok(!expected.includes('aria-pressed') && !expected.includes('<svg') && !expected.includes('aria-label'), what);
      // the other face is nowhere on the screen
      const other = face === words.above ? words.tilted : words.above;
      assert.ok(!html.includes(`>${written(other[0])}</button>`) && !html.includes(written(other[1])), `${what}: only one face is shown`);
      // the name of the canvas follows the same choice
      const tilted = face === words.tilted;
      assert.ok(html.includes(`aria-label="${written(tilted ? screen.text.matReliefPlacing : screen.text.matPlacing)}"`), `${what}: the name of the canvas`);
    }
    // the other choices of the stage are read as before, beside the new one
    const html = drawn({ view: { overlays: true, sensors: false, trail: false, relief: true } });
    const row = html.slice(html.indexOf(`role="group" aria-label="${written(screen.text.showOnStage)}"`));
    assert.deepEqual([...row.matchAll(/<button type="button" aria-pressed="(true|false)" class="[^"]*" title="/g)].map((match) => match[1]).slice(0, 3), ['true', 'false', 'false'], `${screen.file}: Zones, Sensors, Path`);
  }
  // a French screen shows no English word of the button, an English one no French word
  for (const screen of SCREENS) {
    emptyStorage();
    const html = renderToStaticMarkup(createElement(await screenOf(screen.file)));
    const foreign = screen.text === EN_TEXT ? FR_TEXT : EN_TEXT;
    for (const word of [foreign.reliefView, foreign.topView, foreign.reliefViewHint, foreign.topViewHint]) assert.ok(!html.includes(written(word)), `${screen.file}: ${word}`);
  }
});

test('the screen of Fire Cadet, which draws its own stage, has no view button and names its canvas as before', async () => {
  emptyStorage();
  const html = renderToStaticMarkup(createElement(await screenOf('./fire-cadet/FireCadetSimulator')));
  assert.ok(html.includes('<canvas'));
  for (const word of [EN_TEXT.reliefView, EN_TEXT.topView, 'tilted', '3D']) assert.ok(!html.includes(word), word);
  const cadet = code(read('./fire-cadet/FireCadetSimulator.tsx'));
  assert.ok(!cadet.includes('relief'), 'the screen passes nothing about the view');
  assert.match(cadet, /\spainters=\{painters\}\s/);
});

test('the saved choices of the stage, there and back: the view is kept with the others; an older record and a damaged one give the view of a first visit', async () => {
  withoutStylesheets();
  const { DEFAULT_VIEW, readSettings } = await import('./SimulatorApp');
  const game = fireRescueGame;
  const robot = simOf(game as Game<unknown>).robotConfig;
  const key = storageKey(game.id, 'settings');
  const kept = emptyStorage();
  const viewOf = (saved?: unknown): StageOptions => {
    kept.clear();
    if (saved !== undefined) assert.ok(saveJson(key, saved));
    return readSettings(game, robot, game.defaultStartPose).view;
  };
  // nothing saved: the view of a first visit - a copy, so that nothing a screen does can change the constant
  assert.deepEqual(viewOf(), DEFAULT_VIEW);
  assert.notEqual(viewOf(), DEFAULT_VIEW);
  assert.deepEqual(Object.keys(DEFAULT_VIEW).sort(), ['overlays', 'relief', 'sensors', 'trail']);
  // there and back, for every one of the sixteen choices
  for (const overlays of [false, true]) {
    for (const sensors of [false, true]) {
      for (const trail of [false, true]) {
        for (const relief of [false, true]) {
          const view: StageOptions = { overlays, sensors, trail, relief };
          assert.deepEqual(viewOf({ view }), view);
          // ... and through what the screen itself writes: the whole record, the view inside it
          assert.deepEqual(viewOf({ scenario: game.encodeScenario(game.defaultScenario()), startPose: game.defaultStartPose, view, speed: 1, sound: true, rotateStep: 90 }), view);
        }
      }
    }
  }
  // a record from before the stage had two views: its three choices, and the view of a first visit
  for (const old of [{ overlays: true, sensors: false, trail: false }, { overlays: false, sensors: true, trail: true }, {}]) {
    assert.deepEqual(viewOf({ view: old }), { ...DEFAULT_VIEW, ...old }, JSON.stringify(old));
    assert.equal(viewOf({ view: old }).relief, DEFAULT_VIEW.relief);
  }
  // a damaged record: only a true or a false is a choice
  for (const wrong of ['yes', 'true', 'false', 1, 0, null, [], {}, [true], { relief: true }]) {
    const view = viewOf({ view: { overlays: true, sensors: false, trail: false, relief: wrong } });
    assert.deepEqual(view, { overlays: true, sensors: false, trail: false, relief: DEFAULT_VIEW.relief }, JSON.stringify(wrong));
  }
  for (const wrong of [null, 'relief', 5, true, [], [{ relief: !DEFAULT_VIEW.relief }]]) assert.deepEqual(viewOf({ view: wrong }), DEFAULT_VIEW, JSON.stringify(wrong));
  for (const wrong of ['{', '[]', 'null', '"relief"', '']) {
    kept.clear();
    kept.set(key, wrong);
    assert.deepEqual(readSettings(game, robot, game.defaultStartPose).view, DEFAULT_VIEW, wrong);
  }
  // nothing but the four choices is taken from a record
  kept.clear();
  kept.set(key, '{"view":{"relief":true,"depth":0.1,"rise":9,"constructor":true,"__proto__":{"trail":false,"sensors":false}}}');
  assert.deepEqual(readSettings(game, robot, game.defaultStartPose).view, { ...DEFAULT_VIEW, relief: true });
  assert.deepEqual(Object.keys(readSettings(game, robot, game.defaultStartPose).view).sort(), ['overlays', 'relief', 'sensors', 'trail']);
  // the choices of one game are not those of another
  kept.clear();
  saveJson(storageKey('warehouse-sort', 'settings'), { view: { relief: !DEFAULT_VIEW.relief } });
  assert.deepEqual(readSettings(game, robot, game.defaultStartPose).view, DEFAULT_VIEW);
  assert.deepEqual(loadJson(storageKey('warehouse-sort', 'settings'), isRecord), { view: { relief: !DEFAULT_VIEW.relief } });
});

test('in the source: one constant for the view of a first visit; the stage gets the choices and the strip of table as before; the row under the mat and the stylesheet are what they were', () => {
  const app = code(read('./SimulatorApp.tsx'));
  // the one constant, and the list of what is read from a saved record
  assert.match(app, /export const DEFAULT_VIEW: StageOptions = \{ overlays: false, sensors: true, trail: true, relief: (?:true|false) \};/);
  assert.equal(app.split(/\brelief:/).length - 1, 1, 'the view of a first visit is written in one place');
  assert.equal(app.split('DEFAULT_VIEW').length - 1, 2, 'the constant, and its one use: a copy of it for what is read');
  assert.match(app, /const view = \{ \.\.\.DEFAULT_VIEW \};\s+if \(isRecord\(raw\.view\)\) \{\s+for \(const key of \['overlays', 'sensors', 'trail', 'relief'\] as const\) \{\s+if \(typeof raw\.view\[key\] === 'boolean'\) view\[key\] = raw\.view\[key\];/);
  assert.match(app, /const \[view, setView\] = useState<StageOptions>\(saved\.view\);/);
  assert.match(app, /saveJson\(storageKey\(game\.id, 'settings'\), \{(?:(?!\}\);)[^])*\bview,/, 'the view is saved whole, with the other choices');
  // no other file of the stage says which view a first visit gets
  for (const file of ['./StageCanvas.tsx', './stage-view.ts', './render.ts']) assert.doesNotMatch(code(read(file)), /\brelief:\s*(?:true|false)\b/, file);
  // the stage: one tag, with the choices of the student and the strip of table of the game
  const tag = app.slice(app.indexOf('<StageCanvas'), app.indexOf('/>', app.indexOf('<StageCanvas')));
  assert.equal(app.split('<StageCanvas').length - 1, 1);
  assert.match(tag, /\smargin=\{props\.stageMargin\}\s/);
  assert.match(tag, /\soptions=\{view\}\s/);
  assert.match(tag, /\sruler=\{rulerOn \? ruler : null\}\s/);
  assert.ok(!tag.includes('painters'), 'the games of this screen have no drawings of their own');
  // the button: after the stage, before the "Enlarge" button, and neither while the ruler is on
  // (a comment in the markup is left as an empty pair of braces)
  assert.match(app, /margin=\{props\.stageMargin\}\s+\/>\s+(?:\{\}\s+)?\{!rulerOn && viewButton\}\s+(?:\{\}\s+)?\{!rulerOn && sizeButton\('mat'\)\}/);
  assert.equal(app.split('viewButton').length - 1, 2);
  assert.match(app, /<button type="button" onClick=\{toggleView\('relief'\)\} title=\{view\.relief \? text\.topViewHint : text\.reliefViewHint\} className=\{`absolute left-0\.5 \$\{matButtonEdge\} \$\{MAT_BUTTON\}`\}>\s+\{view\.relief \? text\.topView : text\.reliefView\}\s+<\/button>/);
  assert.match(app, /`absolute right-0\.5 \$\{matButtonEdge\} \$\{MAT_BUTTON\}`/);
  // the sentence of the ruler: once, through the line of small messages
  assert.match(app, /const rulerNoticeSaid = useRef\(false\);\s+useEffect\(\(\) => \{\s+if \(!rulerOn \|\| !view\.relief \|\| rulerNoticeSaid\.current\) return;\s+rulerNoticeSaid\.current = true;\s+say\(text\.rulerFromAbove, 'info', 7000\);\s+\}, \[rulerOn, view\.relief, say, text\]\);/);
  assert.equal(app.split('rulerFromAbove').length - 1, 1);
  // the row under the mat: its first lines to the letter (as robot-en-fete/screen.test.ts holds them), and no fourth switch in it
  assert.match(
    app,
    /<div className="@container">\s*<div className="flex flex-wrap items-center gap-x-3 gap-y-2">\s*<div className="flex items-center gap-1\.5" role="group" aria-label=\{text\.showOnStage\}>\s*<button type="button" aria-pressed=\{view\.overlays\}/,
  );
  assert.deepEqual([...app.matchAll(/aria-pressed=\{view\.(\w+)\}/g)].map((match) => match[1]), ['overlays', 'sensors', 'trail']);
  assert.deepEqual([...app.matchAll(/toggleView\('(\w+)'\)/g)].map((match) => match[1]), ['relief', 'overlays', 'sensors', 'trail']);
  assert.equal(read('./simulator.css').split('[lang=').length - 1, 4, 'the stylesheet has its four rules for a language, and no new one');
  // the stage asks one question about the view, in the three places that need the answer
  const stage = code(read('./StageCanvas.tsx'));
  assert.equal(stage.split('showsRelief(').length - 1, 2, 'the painter and the pointer ask in one place, the name of the canvas in another');
  assert.match(stage, /showsRelief\(p\.options, rulerRef\.current !== null, p\.painters !== undefined\)/);
  assert.match(stage, /showsRelief\(props\.options, props\.ruler !== null, props\.painters !== undefined\)/);
  assert.equal(stage.split('drawStageRelief(').length - 1, 1);
  assert.equal(stage.split('drawStage(').length - 1, 1);
});

// ---- the whole screen, alive

/** A whole screen in the stand-in document. */
interface Alive {
  host: HTMLElement;
  canvas: HTMLCanvasElement;
  /** the button with exactly this word on it (never hand it to an assertion that prints what it got: a page element is a very large thing to print) */
  button(word: string): HTMLButtonElement | null;
  press(button: HTMLElement | null): Promise<void>;
  /** the small message at the foot of the screen that is shown now ('' = none) */
  notice(): string;
  mouse(type: 'pointerdown' | 'pointermove' | 'pointerup', at: Vec2): Promise<void>;
  /** what is saved for the game now */
  saved(): Record<string, unknown>;
  unmount(): Promise<void>;
}

async function alive(dom: Stand, screen: ScreenCase): Promise<Alive> {
  const component = await screenOf(screen.file);
  Object.defineProperty(globalThis, 'localStorage', { value: dom.win.localStorage, configurable: true, writable: true });
  const host = dom.win.document.createElement('div');
  dom.win.document.body.appendChild(host);
  const root = dom.createRoot(host);
  await dom.act(() => root.render(createElement(component)));
  const canvas = host.querySelector('canvas') as HTMLCanvasElement;
  return {
    host,
    canvas,
    button: (word) => ([...host.querySelectorAll('button')].find((button) => button.textContent === word) as HTMLButtonElement | undefined) ?? null,
    async press(button) {
      assert.ok(button, 'the button is on the screen');
      await dom.act(() => button.click());
    },
    notice: () => [...host.querySelectorAll('[role="status"], [role="alert"]')].filter((element) => element.className.includes('shadow-xl')).map((element) => element.textContent).join(' | '),
    async mouse(type, at) {
      const event = new dom.win.MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, clientX: box.left + at.x, clientY: box.top + at.y });
      Object.defineProperty(event, 'pointerId', { value: 1 });
      Object.defineProperty(event, 'pointerType', { value: 'mouse' });
      await dom.act(() => void canvas.dispatchEvent(event));
    },
    saved: () => loadJson(storageKey(screen.id, 'settings'), isRecord) ?? {},
    async unmount() {
      await dom.act(() => root.unmount());
      host.remove();
    },
  };
}

/** Was this view the one painted in a frame? (each painter first sets the transform of its floor) */
const paintedTilted = (log: Entry[], view: ReliefView): boolean => log.some((entry) => JSON.stringify(entry) === JSON.stringify(['setTransform', ...floorMatrix(view, 0)]));
const paintedFromAbove = (log: Entry[], view: StageView): boolean => {
  const perMm = view.scale * view.dpr;
  return log.some((entry) => JSON.stringify(entry) === JSON.stringify(['setTransform', perMm, 0, 0, perMm, view.originX * view.dpr, view.originY * view.dpr]));
};

test('the whole screen, alive: a press on the view button turns the stage at the next frame although nothing runs, the choice is saved and found again, and the robot is dragged by its picture', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  const { DEFAULT_VIEW } = await import('./SimulatorApp');
  const cases: Array<[ScreenCase, Field]> = [
    [SCREENS[0], FIELDS[0]],
    [SCREENS[3], FIELDS[2]],
  ];
  for (const [screen, field] of cases) {
    for (const size of [SIZES[1], SIZES[2]]) {
      const what = `${screen.file}, ${size.width} x ${size.height}`;
      dom.win.localStorage.clear();
      Object.assign(box, size);
      waiting = [];
      let time = 1000;
      const page = await alive(dom, screen);
      const words = faces(screen.text);
      const top = topViewOf(field, size);
      const tilted = fitRelief(top, field.game.mat.height, simOf(field.game));
      assert.ok(!paintedFromAbove([['setTransform', ...floorMatrix(tilted, 0)]], top), 'the two views are told apart by their floor');
      /** the frame after a change: what it painted, and that the frame after it paints nothing (the simulation stands still) */
      const frame = (): Entry[] => {
        const drawn = nextFrame((time += 16));
        assert.deepEqual(onStage(nextFrame((time += 16))), [], `${what}: nothing runs, nothing is painted again`);
        return drawn;
      };
      // a first visit: the view of the constant
      const first = frame();
      assert.equal(paintedTilted(first, tilted), DEFAULT_VIEW.relief, `${what}: a first visit`);
      assert.equal(paintedFromAbove(first, top), !DEFAULT_VIEW.relief, `${what}: a first visit`);
      assert.ok(page.button(DEFAULT_VIEW.relief ? words.tilted[0] : words.above[0]), `${what}: the word of the button on a first visit`);
      // make it the view from above, whatever the constant says
      if (DEFAULT_VIEW.relief) {
        await page.press(page.button(words.tilted[0]));
        frame();
      }
      assert.equal(page.canvas.getAttribute('aria-label'), screen.text.matPlacing);

      // ---- to the 3D view
      await page.press(page.button(words.above[0]));
      assert.ok(page.button(words.above[0]) === null, what);
      assert.equal(page.button(words.tilted[0])?.title, words.tilted[1], what);
      assert.equal(page.canvas.getAttribute('aria-label'), screen.text.matReliefPlacing);
      const turned = frame();
      assert.ok(paintedTilted(turned, tilted) && !paintedFromAbove(turned, top), `${what}: the tilted view is painted at the next frame`);
      assert.deepEqual((page.saved().view as StageOptions).relief, true, `${what}: saved`);
      assert.equal(page.notice(), '', 'no message for a change of view');

      // ---- the robot is taken by the top of its picture and dragged: it moves as far as the floor under the pointer
      const from = page.saved().startPose as Pose;
      const robot = simOf(field.game).robotConfig;
      const grip = project(tilted, from.x, from.y, robot.chassisHeight);
      await page.mouse('pointerdown', grip);
      await page.mouse('pointermove', grip);
      assert.deepEqual(page.saved().startPose, from, `${what}: taken by its top, the robot does not jump`);
      await page.mouse('pointermove', { x: grip.x - 3, y: grip.y - 2 });
      await page.mouse('pointerup', { x: grip.x - 3, y: grip.y - 2 });
      const to = page.saved().startPose as Pose;
      near(to.x, from.x - 3 / tilted.scale, `${what}: x after the drag`);
      near(to.y, from.y - 2 / (tilted.scale * tilted.depth), `${what}: y after the drag`);
      assert.equal(to.heading, from.heading);
      frame();

      // ---- the ruler takes the 3D view away: the button is gone, the sentence is said, the field is seen from above
      await page.press(page.button(screen.text.rulerButton));
      assert.ok(page.button(words.tilted[0]) === null, `${what}: no view button while the ruler is on`);
      assert.ok(page.button(words.above[0]) === null, what);
      assert.equal(page.notice(), screen.text.rulerFromAbove, what);
      assert.equal(page.canvas.getAttribute('aria-label'), screen.text.matRuler);
      const measured = frame();
      assert.ok(paintedFromAbove(measured, top) && !paintedTilted(measured, tilted), `${what}: the ruler measures on the view from above`);
      assert.deepEqual((page.saved().view as StageOptions).relief, true, 'the choice itself is kept');
      // ---- the ruler goes off: the 3D view is back by itself, with its button
      await page.press(page.button(screen.text.rulerButton));
      assert.ok(page.button(words.tilted[0]), `${what}: the button is back, and says "from above"`);
      assert.equal(page.canvas.getAttribute('aria-label'), screen.text.matReliefPlacing);
      const back = frame();
      assert.ok(paintedTilted(back, tilted) && !paintedFromAbove(back, top), `${what}: the 3D view is back`);
      await page.unmount();

      // ---- the page is opened again: the choice is found, the stage starts tilted
      waiting = [];
      const again = await alive(dom, screen);
      assert.ok(again.button(words.tilted[0]), `${what}: the choice was kept`);
      assert.equal(again.canvas.getAttribute('aria-label'), screen.text.matReliefPlacing);
      const reopened = nextFrame((time += 16));
      assert.ok(paintedTilted(reopened, tilted) && !paintedFromAbove(reopened, top), `${what}: found again`);
      // ---- and back from above
      await again.press(again.button(words.tilted[0]));
      assert.ok(again.button(words.above[0]));
      const flat = nextFrame((time += 16));
      assert.ok(paintedFromAbove(flat, top) && !paintedTilted(flat, tilted), `${what}: from above again at the next frame`);
      assert.deepEqual((again.saved().view as StageOptions).relief, false);
      await again.unmount();
    }
  }
});

test('the sentence of the ruler: said the first time the ruler takes a 3D view away and not again; never when the field is seen from above; in the words of the screen', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  // (the message goes away by itself after 7 seconds: the clock of this test is moved by hand)
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const screen of [SCREENS[0], SCREENS[6], SCREENS[7]]) {
    const words = faces(screen.text);
    const sentence = screen.text.rulerFromAbove;
    const rulerOf = (page: Alive) => page.button(screen.text.rulerButton);
    // the field seen from above: the ruler says nothing about the view, however often it is switched
    dom.win.localStorage.setItem(storageKey(screen.id, 'settings'), JSON.stringify({ view: { relief: false } }));
    waiting = [];
    const page = await alive(dom, screen);
    for (let i = 0; i < 2; i++) {
      await page.press(rulerOf(page));
      assert.ok(!page.host.textContent?.includes(sentence), `${screen.file}: from above, nothing to say`);
      assert.ok(page.button(words.above[0]) === null, 'no view button while the ruler is on');
      await page.press(rulerOf(page));
      assert.ok(page.button(words.above[0]));
    }
    // the 3D view is chosen, then the ruler: the sentence, once, for 7 seconds
    await page.press(page.button(words.above[0]));
    assert.ok(!page.host.textContent?.includes(sentence), 'the view button itself says nothing');
    await page.press(rulerOf(page));
    assert.equal(page.notice(), sentence, screen.file);
    assert.equal(page.host.textContent?.split(sentence).length, 2, 'once on the screen');
    await dom.act(() => t.mock.timers.tick(6999));
    assert.equal(page.notice(), sentence, 'still there after 6.999 seconds');
    await dom.act(() => t.mock.timers.tick(1));
    assert.equal(page.notice(), '', 'gone after 7 seconds');
    // the ruler off and on again, the 3D view still chosen: not said again
    for (let i = 0; i < 2; i++) {
      await page.press(rulerOf(page));
      assert.ok(page.button(words.tilted[0]), 'the ruler is off: the button is back');
      await page.press(rulerOf(page));
      assert.equal(page.notice(), '', `${screen.file}: said once`);
      assert.ok(!page.host.textContent?.includes(sentence));
    }
    await page.unmount();
    // a new visit that starts in the 3D view: the first ruler says it
    waiting = [];
    const next = await alive(dom, screen);
    assert.ok(next.button(words.tilted[0]), 'the choice was kept');
    assert.equal(next.notice(), '');
    await next.press(rulerOf(next));
    assert.equal(next.notice(), sentence, `${screen.file}: a new visit`);
    await next.unmount();
    dom.win.localStorage.clear();
  }
  t.mock.timers.reset();
});

test('the enlarged stage keeps the view button, and there it still turns the stage; the sentence of the ruler is a quiet message, on the enlarged stage as in the page', async (t) => {
  const dom = await standIn(t);
  if (!dom) return;
  t.mock.timers.enable({ apis: ['setTimeout'] });
  // (Fire Chief: its buttons lie on the lower edge of the mat, and its message on the enlarged stage is shown at the top)
  const cases: Array<[ScreenCase, Field, rulerOn: 'enlarged' | 'page']> = [
    [SCREENS[0], FIELDS[0], 'enlarged'],
    [SCREENS[2], FIELDS[1], 'enlarged'],
    [SCREENS[3], FIELDS[2], 'page'],
  ];
  for (const [screen, field, rulerOn] of cases) {
    const what = `${screen.file}, the ruler on the ${rulerOn === 'page' ? 'stage in the page' : 'enlarged stage'}`;
    const size = SIZES[2];
    const words = faces(screen.text);
    const sentence = screen.text.rulerFromAbove;
    dom.win.localStorage.setItem(storageKey(screen.id, 'settings'), JSON.stringify({ view: { relief: false } }));
    Object.assign(box, size);
    waiting = [];
    let time = 1000;
    const page = await alive(dom, screen);
    const top = topViewOf(field, size);
    const tilted = fitRelief(top, field.game.mat.height, simOf(field.game));
    const first = nextFrame((time += 16));
    assert.ok(paintedFromAbove(first, top) && !paintedTilted(first, tilted), `${what}: seen from above at first`);

    // ---- the stage is enlarged: the view button is still on the mat, with its word and its hint
    await page.press(page.button(screen.text.enlarge));
    assert.ok(page.button(screen.text.shrink) && page.button(screen.text.enlarge) === null, `${what}: the stage is enlarged`);
    assert.equal(page.host.querySelector('[role="dialog"]')?.getAttribute('aria-label'), screen.text.stageEnlarged, what);
    assert.equal(page.button(words.above[0])?.title, words.above[1], `${what}: the view button on the enlarged stage`);
    nextFrame((time += 16));
    // ... and a press on it turns the stage at the next frame, there and back
    await page.press(page.button(words.above[0]));
    assert.equal(page.button(words.tilted[0])?.title, words.tilted[1], what);
    const turned = nextFrame((time += 16));
    assert.ok(paintedTilted(turned, tilted) && !paintedFromAbove(turned, top), `${what}: the enlarged stage is turned to the 3D view`);
    assert.deepEqual((page.saved().view as StageOptions).relief, true, `${what}: saved`);
    await page.press(page.button(words.tilted[0]));
    const flat = nextFrame((time += 16));
    assert.ok(paintedFromAbove(flat, top) && !paintedTilted(flat, tilted), `${what}: and back`);
    await page.press(page.button(words.above[0]));
    nextFrame((time += 16));

    // ---- the ruler takes the 3D view away: the sentence is a quiet message (a "status"), never an alarm
    if (rulerOn === 'page') {
      await page.press(page.button(screen.text.shrink));
      assert.ok(page.button(screen.text.enlarge) && page.button(words.tilted[0]), `${what}: back in the page, the view button is there as before`);
    }
    const said = (role: string): number => [...page.host.querySelectorAll(`[role="${role}"]`)].filter((element) => element.textContent === sentence).length;
    assert.deepEqual([said('status'), said('alert')], [0, 0], what);
    await page.press(page.button(screen.text.rulerButton));
    assert.equal(page.notice(), sentence, what);
    assert.deepEqual([said('status'), said('alert')], [1, 0], `${what}: said as a quiet message`);
    assert.ok(page.button(words.tilted[0]) === null && page.button(words.above[0]) === null, `${what}: no view button while the ruler is on`);
    await dom.act(() => t.mock.timers.tick(7000));
    assert.deepEqual([said('status'), said('alert')], [0, 0], `${what}: gone after 7 seconds`);
    // the ruler off: the view button is back, on the enlarged stage too
    await page.press(page.button(screen.text.rulerButton));
    assert.ok(page.button(words.tilted[0]), `${what}: the ruler is off, the view button is back`);
    await page.unmount();
    dom.win.localStorage.clear();
  }
  t.mock.timers.reset();
});
