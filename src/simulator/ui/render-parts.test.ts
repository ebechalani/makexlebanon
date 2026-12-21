/**
 * The parts of render.ts that another view of the stage may use: the painters it hands out, the
 * deck of the robot as a painter of its own, the mat kept at another depth, the 'relief' option
 * and the names of the zones tried below their areas first.
 *
 * What the view from above draws is pinned as a whole by render-baseline.test.ts. Here: each
 * part, used alone, gives exactly what the stage draws with it - and each new choice, left out,
 * changes nothing.
 *
 * The drawings go into the recording 2-D context of render-painters.test.ts (a Proxy that writes
 * down every call and every setting, in order); a picture that is kept in a canvas of its own
 * (the mat, the fixed walls) goes into the same log, its entries marked 'kept:'.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TABLE_MARGIN, createEngineSimulation } from '../core/engine';
import type { Rect } from '../core/geometry';
import type { RobotIO } from '../core/io';
import { drive, forever, scripted, sleep, type Script } from '../core/test-helpers';
import type { Game, RGB, Simulation } from '../core/types';
import { fireChiefGame } from '../fire-chief/game';
import { fireFighterGame } from '../fire-fighter/game';
import { fireRescueJuniorGame } from '../fire-rescue-junior/game';
import { fireRescueGame } from '../fire-rescue/game';
import { lockerRoomGame } from '../locker-room/game';
import { logistiqueGame } from '../logistique-intelligente/game';
import { robotEnFeteGame } from '../robot-en-fete/game';
import { warehouseSortGame } from '../warehouse-sort/game';
import {
  MatPainter,
  STAGE_MARGIN,
  beamOf,
  drawColourSight,
  drawFanAir,
  drawGhost,
  drawProbes,
  drawRobotDeck,
  drawStage,
  drawStartZone,
  drawTrail,
  drawUltrasonicBeam,
  drawUltrasonicLabel,
  drawZoneAreas,
  fitView,
  placeZoneLabels,
  type StageOptions,
  type StageScene,
  type StageView,
} from './render';
import { Trail } from './trail';

// =============================================================================================
// The recording context
// =============================================================================================

type Entry = Array<string | number | boolean | null>;
const flat = (value: unknown): string | number | boolean | null =>
  value === null || typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean' ? value : `<${typeof value}>`;

/** The log of what is being drawn now. */
let drawing: Entry[] = [];

/** A 2-D context that writes down every call and every setting; `mark` is put before the name of every entry. */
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

/** What the stand-in document hands out for a canvas: its size and what is drawn into it go into the log, marked 'kept:'. */
function keptCanvas(): unknown {
  const size = { width: 0, height: 0 };
  const canvas = {
    get width(): number {
      return size.width;
    },
    set width(value: number) {
      size.width = value;
      drawing.push(['kept:=width', value]);
    },
    get height(): number {
      return size.height;
    },
    set height(value: number) {
      size.height = value;
      drawing.push(['kept:=height', value]);
    },
    getContext: () => recordingContext(canvas, 'kept:'),
  };
  return canvas;
}

/** Everything `paint` draws, as a log. (A stand-in document gives the canvases that are kept.) */
function logOf(paint: (ctx: CanvasRenderingContext2D) => void, width = 800, height = 800): Entry[] {
  drawing = [];
  const had = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { value: { createElement: keptCanvas }, configurable: true, writable: true });
  try {
    paint(recordingContext({ width, height }));
  } finally {
    if (had) Object.defineProperty(globalThis, 'document', had);
    else delete (globalThis as { document?: unknown }).document;
  }
  return drawing;
}

/** At which places of `whole` does `part` begin, as one unbroken run of entries? */
function runsOf(whole: Entry[], part: Entry[]): number[] {
  const lines = whole.map((entry) => JSON.stringify(entry));
  const wanted = part.map((entry) => JSON.stringify(entry));
  const places: number[] = [];
  for (let at = 0; at + wanted.length <= lines.length; at++) {
    if (wanted.every((line, i) => lines[at + i] === line)) places.push(at);
  }
  return places;
}

// =============================================================================================
// A robot on a field
// =============================================================================================

/** Four of the five LEDs lit, each in its own colour; the middle one stays dark. */
const LEDS: Array<RGB | null> = [{ r: 239, g: 68, b: 68 }, { r: 34, g: 197, b: 94 }, null, { r: 59, g: 130, b: 246 }, { r: 255, g: 255, b: 255 }];
const LIT = LEDS.filter((colour) => colour !== null).length;

function* lightsOn(io: RobotIO): Generator<void, void, void> {
  LEDS.forEach((colour, i) => {
    if (colour) io.setLed(i, colour);
  });
  io.print('MakeX');
  yield* drive(io, 60, 40);
}

/** Out of the START cell of Fire Chief, the fan blowing, the LEDs lit. */
function* fanAndLights(io: RobotIO): Generator<void, void, void> {
  yield* drive(io, 330);
  io.setDcMotor('M1', 100);
  yield* lightsOn(io);
  yield* sleep(30);
}

interface Played {
  sim: Simulation<unknown>;
  trail: Trail;
  margin: number;
}

/** The field of `game`; with a `script`, a match in which the robot has done what the script says and the match is still on. */
function played(game: Game<unknown>, margin: number, script?: Script): Played {
  let done = false;
  const program = scripted(function* (io) {
    if (script) yield* script(io);
    done = true;
    yield* forever();
  });
  const sim = createEngineSimulation({ game, scenario: game.defaultScenario(), program: {} }, program.factory);
  const trail = new Trail();
  trail.add(sim.world.robot.pose.x, sim.world.robot.pose.y);
  if (script) {
    sim.start();
    for (let tick = 0; tick < 5000 && !done; tick++) {
      sim.step(1);
      sim.drainEvents();
      trail.add(sim.world.robot.pose.x, sim.world.robot.pose.y);
    }
    assert.ok(done, `${game.id}: the script was played to its end`);
    assert.equal(sim.status, 'running');
  }
  return { sim, trail, margin };
}

const SIZE = 800;
/** A new view for every drawing: the stage keeps the picture of its walls for a view, and nothing is to be taken from the drawing before. */
const viewOf = (p: Played, dpr = 1): StageView => fitView(SIZE, SIZE, p.sim.game.mat.width, p.sim.game.mat.height, dpr, p.margin);

const ALL_ON: StageOptions = { overlays: true, sensors: true, trail: true };
const ALL_OFF: StageOptions = { overlays: false, sensors: false, trail: false };

/** The whole stage of `p`, drawn from above. */
function stageLog(p: Played, options: StageOptions, more: Partial<Pick<StageScene, 'placing' | 'ghost'>> = {}, view: StageView = viewOf(p)): Entry[] {
  const mat = p.sim.game.mat;
  const scene: StageScene = { sim: p.sim, view, options, mat: new MatPainter(mat.vector), trail: p.trail, overlays: p.sim.game.overlays(p.sim.scenario), placing: false, ghost: null, ruler: null, ...more };
  return logOf((ctx) => drawStage(ctx, scene), SIZE * view.dpr, SIZE * view.dpr);
}

// =============================================================================================
// The painters the stage hands out
// =============================================================================================

test('the painters of the stage, each used alone: exactly the calls the stage makes with it', () => {
  const p = played(fireChiefGame as Game<unknown>, STAGE_MARGIN, fanAndLights);
  const { sim, trail } = p;
  assert.equal(sim.world.robot.fanOn, true);
  const ghost = { x: sim.game.mat.width * 0.8, y: sim.game.mat.height * 0.45, heading: 0.6 };
  const stage = stageLog(p, ALL_ON, { placing: true, ghost });

  const view = viewOf(p);
  const overlays = sim.game.overlays(sim.scenario);
  const sensors = sim.readSensors();
  const beam = beamOf(sim, sensors);
  const alone: Array<[name: string, log: Entry[]]> = [
    ['drawZoneAreas', logOf((ctx) => drawZoneAreas(ctx, overlays, view))],
    ['drawStartZone', logOf((ctx) => drawStartZone(ctx, sim, view, true))],
    ['drawTrail', logOf((ctx) => drawTrail(ctx, trail, view))],
    ['drawUltrasonicBeam', logOf((ctx) => drawUltrasonicBeam(ctx, beam, view))],
    ['drawRobotDeck', logOf((ctx) => drawRobotDeck(ctx, sim, view.scale * view.dpr))],
    ['drawFanAir', logOf((ctx) => drawFanAir(ctx, sim, view))],
    ['drawColourSight', logOf((ctx) => drawColourSight(ctx, sim, sensors, view))],
    ['drawProbes', logOf((ctx) => drawProbes(ctx, sim, sensors))],
    ['drawUltrasonicLabel', logOf((ctx) => drawUltrasonicLabel(ctx, sim, sensors, beam, view))],
    ['drawGhost', logOf((ctx) => drawGhost(ctx, sim.robotConfig, ghost, view))],
  ];
  let before = -1;
  for (const [name, log] of alone) {
    assert.ok(log.length >= 4, `${name} draws something (${log.length} entries)`);
    const places = runsOf(stage, log);
    assert.equal(places.length, 1, `${name}: its ${log.length} entries are one run of the stage's log, once`);
    // ... and in the order of the list above, which is the order of the stage
    assert.ok(places[0] > before, `${name} comes after the painter before it`);
    before = places[0] + log.length - 1;
  }
});

// =============================================================================================
// The deck of the robot
// =============================================================================================

/** The three robots the deck is tried on: nothing lit; LEDs lit and a line on the screen; the robot of Fire Chief (fan, colour sensor) with both. */
const ROBOTS: Array<[name: string, make: () => Played, lit: number]> = [
  ['Fire Rescue, fresh', () => played(fireRescueGame as Game<unknown>, STAGE_MARGIN), 0],
  ['Logistique intelligente, LEDs lit', () => played(logistiqueGame as Game<unknown>, TABLE_MARGIN, lightsOn), LIT],
  ['Fire Chief, fan and LEDs', () => played(fireChiefGame as Game<unknown>, STAGE_MARGIN, fanAndLights), LIT],
];

test('drawRobotDeck: the deck drawn alone is what the stage draws on the base plate of the robot', () => {
  for (const [name, make] of ROBOTS) {
    for (const dpr of [1, 2]) {
      const p = make();
      const view = viewOf(p, dpr);
      const stage = stageLog(p, ALL_OFF, {}, view);
      const deck = logOf((ctx) => drawRobotDeck(ctx, p.sim, view.scale * view.dpr));
      assert.ok(deck.length > 100, `${name}: the deck is a drawing of its own (${deck.length} entries)`);
      const places = runsOf(stage, deck);
      assert.equal(places.length, 1, `${name} at ${dpr}x: the deck is one run of the stage's log`);
      // right after the outline of the base plate ...
      assert.deepEqual(stage.slice(places[0] - 3, places[0]), [['=lineWidth', 1.8], ['=strokeStyle', '#075985'], ['stroke']], name);
      // ... and glow left out is glow on
      assert.deepEqual(logOf((ctx) => drawRobotDeck(ctx, p.sim, view.scale * view.dpr, true)), deck, name);
    }
  }
});

test('drawRobotDeck without glow: no LED casts a blurred shadow, and every other call stays', () => {
  for (const [name, make, lit] of ROBOTS) {
    const p = make();
    assert.equal(p.sim.world.robot.leds.filter((led) => led.r + led.g + led.b > 24).length, lit, `${name}: lit LEDs`);
    const devicePerMm = 2.5;
    const glowing = logOf((ctx) => drawRobotDeck(ctx, p.sim, devicePerMm));
    const plain = logOf((ctx) => drawRobotDeck(ctx, p.sim, devicePerMm, false));
    // with glow, a lit LED sets the colour and the width of its shine before it is drawn: two entries for each
    const shine = (log: Entry[]): number[] => log.flatMap((entry, i) => (entry[0] === '=shadowBlur' && Number(entry[1]) > 0 ? [i] : []));
    assert.equal(shine(glowing).length, lit, name);
    for (const i of shine(glowing)) {
      assert.deepEqual(glowing[i], ['=shadowBlur', 7 * devicePerMm], name);
      assert.equal(glowing[i - 1][0], '=shadowColor', name);
      assert.match(String(glowing[i - 1][1]), /^rgb/, name);
    }
    assert.equal(shine(plain).length, 0, `${name}: no blurred shadow without glow`);
    const taken = new Set(shine(glowing).flatMap((i) => [i - 1, i]));
    assert.deepEqual(plain, glowing.filter((_, i) => !taken.has(i)), `${name}: the same deck but for the shine`);
    // the LEDs keep their colours
    const fills = (log: Entry[]): Entry[] => log.filter((entry) => entry[0] === '=fillStyle');
    assert.deepEqual(fills(plain), fills(glowing), name);
  }
});

// =============================================================================================
// The mat, kept at the depth it is shown
// =============================================================================================

const MAT = fireChiefGame.mat;
const MAT_VIEW = fitView(500, 500, MAT.width, MAT.height, 2, STAGE_MARGIN);
const KEPT_WIDTH = Math.round(MAT.width * MAT_VIEW.scale * MAT_VIEW.dpr);
const keptHeight = (depth: number): number => Math.round(MAT.height * MAT_VIEW.scale * MAT_VIEW.dpr * depth);

test('MatPainter: depth left out is depth 1 - the copy of the mat is what it always was', () => {
  const asAlways = logOf((ctx) => new MatPainter(MAT.vector).paint(ctx, MAT_VIEW));
  assert.deepEqual(logOf((ctx) => new MatPainter(MAT.vector).paint(ctx, MAT_VIEW, 1)), asAlways);
  assert.deepEqual(asAlways.slice(0, 3), [['kept:=width', KEPT_WIDTH], ['kept:=height', keptHeight(1)], ['kept:setTransform', KEPT_WIDTH / MAT.width, 0, 0, keptHeight(1) / MAT.height, 0, 0]]);
  assert.deepEqual(asAlways.at(-1), ['drawImage', '<object>', 0, 0, MAT.width, MAT.height]);
  assert.equal(asAlways.filter((entry) => !String(entry[0]).startsWith('kept:')).length, 1, 'one call on the stage: the copy');
});

test('MatPainter: a view that shows the mat less deep gets a copy of exactly that depth', () => {
  const asAlways = logOf((ctx) => new MatPainter(MAT.vector).paint(ctx, MAT_VIEW));
  for (const depth of [0.866, 0.5]) {
    const h = keptHeight(depth);
    assert.ok(h < keptHeight(1) && h > 0);
    // the drawn version: the same drawing of the mat, squeezed from top to bottom by the transform alone
    const drawn = logOf((ctx) => new MatPainter(MAT.vector).paint(ctx, MAT_VIEW, depth));
    assert.deepEqual(drawn.slice(0, 3), [['kept:=width', KEPT_WIDTH], ['kept:=height', h], ['kept:setTransform', KEPT_WIDTH / MAT.width, 0, 0, h / MAT.height, 0, 0]]);
    assert.deepEqual(drawn.slice(3), asAlways.slice(3), `depth ${depth}: every other entry is the same - the mat is put on the stage at its own size in millimetres`);
    // the loaded picture: copied into the same size
    const loaded = logOf((ctx) => {
      const painter = new MatPainter(MAT.vector);
      painter.setImage({} as HTMLImageElement);
      painter.paint(ctx, MAT_VIEW, depth);
    });
    assert.deepEqual(loaded, [
      ['kept:=width', KEPT_WIDTH],
      ['kept:=height', h],
      ['kept:=imageSmoothingEnabled', true],
      ['kept:=imageSmoothingQuality', 'high'],
      ['kept:drawImage', '<object>', 0, 0, KEPT_WIDTH, h],
      ['drawImage', '<object>', 0, 0, MAT.width, MAT.height],
    ]);
  }
});

test('MatPainter: the copy is kept while the depth stays the same, and made again for another depth', () => {
  const painter = new MatPainter(MAT.vector);
  const copyOnly: Entry[] = [['drawImage', '<object>', 0, 0, MAT.width, MAT.height]];
  const first = logOf((ctx) => painter.paint(ctx, MAT_VIEW));
  assert.ok(first.length > 10);
  assert.deepEqual(logOf((ctx) => painter.paint(ctx, MAT_VIEW)), copyOnly);
  assert.deepEqual(logOf((ctx) => painter.paint(ctx, MAT_VIEW, 1)), copyOnly, 'depth 1 is the depth of always: nothing is made again');
  const tilted = logOf((ctx) => painter.paint(ctx, MAT_VIEW, 0.866));
  assert.deepEqual(tilted.slice(0, 2), [['kept:=width', KEPT_WIDTH], ['kept:=height', keptHeight(0.866)]]);
  assert.equal(tilted.length, first.length);
  assert.deepEqual(logOf((ctx) => painter.paint(ctx, MAT_VIEW, 0.866)), copyOnly);
  // (one painter has one copy: asked for the first depth again, it makes that copy again)
  assert.deepEqual(logOf((ctx) => painter.paint(ctx, MAT_VIEW)), first);
});

// =============================================================================================
// The option of the view
// =============================================================================================

test('the relief option: the view from above does not read it - who draws the stage chooses the painter', () => {
  const p = played(fireChiefGame as Game<unknown>, STAGE_MARGIN, fanAndLights);
  // (left out, as every screen has it today)
  const asAlways = stageLog(p, ALL_ON);
  assert.ok(asAlways.length > 300);
  assert.deepEqual(stageLog(p, { ...ALL_ON, relief: false }), asAlways);
  assert.deepEqual(stageLog(p, { ...ALL_ON, relief: true }), asAlways);
});

// =============================================================================================
// The names of the zones
// =============================================================================================

const GAMES: Array<[game: Game<unknown>, margin: number]> = [
  [fireRescueGame as Game<unknown>, STAGE_MARGIN],
  [fireRescueJuniorGame as Game<unknown>, STAGE_MARGIN],
  [fireChiefGame as Game<unknown>, STAGE_MARGIN],
  [fireFighterGame as Game<unknown>, TABLE_MARGIN],
  [lockerRoomGame as Game<unknown>, TABLE_MARGIN],
  [warehouseSortGame as Game<unknown>, TABLE_MARGIN],
  [logistiqueGame as Game<unknown>, TABLE_MARGIN],
  [robotEnFeteGame as Game<unknown>, TABLE_MARGIN],
];

/** Two names keep a clear space of one letter height between them when they are side by side (the rule of placeZoneLabels). */
const apart = (a: Rect, b: Rect, air: number): boolean => a.x + a.w + air <= b.x || b.x + b.w + air <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
const inside = (box: Rect, stage: Rect): boolean =>
  box.x >= stage.x - 1e-9 && box.x + box.w <= stage.x + stage.w + 1e-9 && box.y >= stage.y - 1e-9 && box.y + box.h <= stage.y + stage.h + 1e-9;

test("zone names: the side left out is 'above', and a place found that way is what it always was - x, y and below", () => {
  for (const [game, margin] of GAMES) {
    const zones = game.overlays(game.defaultScenario());
    assert.ok(zones.length >= 3, game.id);
    for (const size of [272, 500, 900]) {
      const view = fitView(size, size, game.mat.width, game.mat.height, 1, margin);
      const fontSize = 10 / view.scale;
      // bold letters are roughly 0.62 of the font size wide
      const width = (label: string): number => label.length * fontSize * 0.62;
      const stage: Rect = { x: -view.originX / view.scale, y: -view.originY / view.scale, w: size / view.scale, h: size / view.scale };
      for (const on of [stage, undefined]) {
        const places = placeZoneLabels(zones, width, fontSize, 5 / view.scale, on);
        assert.deepEqual(placeZoneLabels(zones, width, fontSize, 5 / view.scale, on, 'above'), places, `${game.id} at ${size}px`);
        for (const place of places) assert.deepEqual(Object.keys(place), ['x', 'y', 'below'], `${game.id} at ${size}px`);
      }
    }
  }
});

test('zone names, below first: a name goes below its area, and the rectangle of its letters is given', () => {
  const zones = [
    { label: 'W1', rect: { x: 100, y: 100, w: 70, h: 70 } },
    { label: 'W2', rect: { x: 500, y: 100, w: 70, h: 70 } },
  ];
  const width = (label: string): number => label.length * 12;
  const places = placeZoneLabels(zones, width, 20, 10, undefined, 'below');
  assert.deepEqual(places.map((p) => p.below), [true, true]);
  // centred under the area; the letters stand on the baseline, capital letters are 0.72 of the font size tall
  assert.equal(places[0].x, 135);
  assert.equal(places[0].y, 170 + 10 + 20 * 0.72);
  assert.deepEqual(places[0].box, { x: 135 - 12, y: 180, w: 24, h: 20 });
  assert.deepEqual(places[1].box, { x: 535 - 12, y: 180, w: 24, h: 20 });
  // the same names as always: above (ui-logic.test.ts)
  assert.deepEqual(placeZoneLabels(zones, width, 20, 10).map((p) => p.below), [false, false]);
});

test('zone names, below first: then above, then to the right, then to the left - the first place that is free and on the stage', () => {
  const area = { x: 200, y: 200, w: 60, h: 40 };
  const width = (): number => 80;
  const fontSize = 10;
  const gap = 5;
  const under: Rect = { x: 190, y: 245, w: 80, h: 10 };
  const above: Rect = { x: 190, y: 185, w: 80, h: 10 };
  const right: Rect = { x: 265, y: 215, w: 80, h: 10 };
  const left: Rect = { x: 115, y: 215, w: 80, h: 10 };

  // five names for one area: each takes the next side; the fifth finds none free and is written below all the same
  const five = placeZoneLabels(Array.from({ length: 5 }, (_, i) => ({ label: `name ${i}`, rect: area })), width, fontSize, gap, undefined, 'below');
  assert.deepEqual(five.map((p) => p.box), [under, above, right, left, under]);
  assert.deepEqual(five.map((p) => p.below), [true, false, false, false, true]);
  // below and above: centred on the area; beside it: the capital letters at the height of its middle
  assert.deepEqual(five.map((p) => p.x), [230, 230, 305, 155, 230]);
  assert.deepEqual(five.map((p) => p.y), [245 + 7.2, 195, 220 + 3.6, 220 + 3.6, 245 + 7.2]);

  // the stage decides too: a place that is not on it, all of it, is not taken
  const one = (stage: Rect): Rect | undefined => placeZoneLabels([{ label: 'name', rect: area }], width, fontSize, gap, stage, 'below')[0].box;
  assert.deepEqual(one({ x: 0, y: 0, w: 600, h: 600 }), under);
  assert.deepEqual(one({ x: 0, y: 0, w: 600, h: 250 }), above, 'the stage ends right under the area');
  assert.deepEqual(one({ x: 0, y: 190, w: 600, h: 60 }), right, 'no room under the area and none above it');
  assert.deepEqual(one({ x: 0, y: 190, w: 300, h: 60 }), left, '... and none to its right');
  // no side is on the stage: below
  assert.deepEqual(one({ x: 195, y: 195, w: 70, h: 50 }), under);
  // a name that touches another one is still better than a name off the stage: above is taken, below is off the stage
  const two = placeZoneLabels([{ label: 'a', rect: area }, { label: 'b', rect: area }], width, fontSize, gap, { x: 150, y: 0, w: 160, h: 250 }, 'below');
  assert.deepEqual(two.map((p) => p.box), [above, above]);

  // at the edge of the stage a name is moved sideways until all of it is on the stage
  // (the area begins at the left edge of the stage; its name, wider than it, would begin 10 before the edge)
  const edge = placeZoneLabels([{ label: 'name', rect: { x: 0, y: 200, w: 60, h: 40 } }], width, fontSize, gap, { x: 0, y: 0, w: 600, h: 600 }, 'below')[0];
  assert.deepEqual(edge.box, { x: 0, y: 245, w: 80, h: 10 });
  assert.equal(edge.x, 40);
});

test('zone names, below first: on the fields of the eight games no two names touch and all of every name is on the stage', () => {
  // The zones are given as a view that squeezes the mat from top to bottom gives them: in CSS
  // pixels from the corner of the mat, with letters of 10 px. (0.866: a mat seen from a slant;
  // 1: not squeezed.) On a stage smaller than these a crowded field can leave a name no free side.
  for (const depth of [0.866, 1]) {
    for (const [game, margin] of GAMES) {
      const zones = game.overlays(game.defaultScenario());
      for (const size of [320, 500, 900]) {
        const view = fitView(size, size, game.mat.width, game.mat.height, 1, margin);
        const s = view.scale;
        const given = zones.map((zone) => ({ label: zone.label, rect: { x: zone.rect.x * s, y: zone.rect.y * s * depth, w: zone.rect.w * s, h: zone.rect.h * s * depth } }));
        const stage: Rect = { x: -view.originX, y: -view.originY * depth, w: size, h: size * depth };
        const width = (label: string): number => label.length * 6.2;
        const places = placeZoneLabels(given, width, 10, 5, stage, 'below');
        const where = `${game.id} at ${size}px, depth ${depth}`;
        assert.equal(places.length, zones.length, where);
        const boxes = places.map((place, i) => {
          assert.ok(place.box, where);
          assert.equal(place.box.w, width(zones[i].label), where);
          assert.equal(place.box.h, 10, where);
          assert.ok(Math.abs(place.x - (place.box.x + place.box.w / 2)) < 1e-9, `${where}: the name is centred in its rectangle`);
          assert.ok(place.y > place.box.y && place.y <= place.box.y + place.box.h, `${where}: the baseline is in the rectangle`);
          assert.ok(inside(place.box, stage), `${where}: "${zones[i].label}" is on the stage`);
          return place.box;
        });
        for (let i = 0; i < boxes.length; i++) {
          for (let j = i + 1; j < boxes.length; j++) {
            assert.ok(apart(boxes[i], boxes[j], 10), `${where}: "${zones[i].label}" and "${zones[j].label}" touch`);
          }
        }
        // most names find their place below: that is the point of this order
        assert.ok(places.filter((place) => place.below).length > zones.length / 2, where);
      }
    }
  }
});
