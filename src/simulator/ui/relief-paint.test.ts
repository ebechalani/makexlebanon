/**
 * The painter of the tilted 3D view (relief-paint.ts).
 *
 * The painter decides nothing: relief-list.ts says what is painted, and is tested on its own.
 * Here the painter is held to that list. One picture of the stage is painted into the recording
 * 2-D context of render-painters.test.ts (a Proxy that writes down every call and every setting,
 * in order), and the log is compared, item by item, with what the list asked for - on the eight
 * games of the general screen, before a match and in the middle of one.
 *
 * What is held:
 *   - no blurred shadow anywhere in a tilted picture;
 *   - every item is painted between a save and its restore, in the order of the list;
 *   - what lies flat is painted by the painter of the view from above, under exactly the
 *     transform that lays it flat at its height;
 *   - the top of a game element, the top of the robot and the arm of its claw have the colours
 *     the view from above gives them;
 *   - the outline of the claw and the mark under a lifted thing are there when they should be,
 *     and only then;
 *   - the names of the zones are written after every solid, where zoneNamePlaces puts them, and
 *     never across a thing that stands in its own zone when a match begins;
 *   - the widths of the names are asked of the canvas once, and the kept widths have an end;
 *   - the distance of the ultrasonic sensor is written under the upright view, and it is that
 *     view that keeps the number on the picture;
 *   - a scene that the tilted view cannot show (a game with painters of its own, the ruler) is
 *     painted from above;
 *   - both views in turn on one canvas that keeps its settings as a real one does: the view from
 *     above leaves no shadow, no faintness and no dashes behind, and the tilted picture leaves
 *     the canvas as it found it;
 *   - the look as a whole: one fingerprint of the tilted picture of each game (RELIEF_PINNED).
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TABLE_MARGIN, createEngineSimulation } from '../core/engine';
import type { Rect } from '../core/geometry';
import type { RobotIO } from '../core/io';
import { liftAngleForHeight, widestClawGap } from '../core/robot';
import { drive, forever, scripted, sleep, turn, waitUntil, type Script } from '../core/test-helpers';
import type { Body, Game, Pose, Simulation } from '../core/types';
import { fireChiefGame } from '../fire-chief/game';
import { fireFighterGame } from '../fire-fighter/game';
import { fireRescueJuniorGame } from '../fire-rescue-junior/game';
import { juniorScenarioFromIndex } from '../fire-rescue-junior/scenario';
import { fireRescueGame } from '../fire-rescue/game';
import { PROP_CARD, PROP_TEAM_BOX, lockerRoomGame } from '../locker-room/game';
import { logistiqueGame } from '../logistique-intelligente/game';
import { robotEnFeteGame } from '../robot-en-fete/game';
import { warehouseSortGame } from '../warehouse-sort/game';
import { rgbCss } from './format';
import { CHASSIS_CORNER, fitRelief, floorMatrix, project, reliefToMat, solidsOf, uprightMatrix, uprightView, type ReliefView } from './relief';
import { reliefList, textPlace, zoneNamePlaces, type FlatItem, type ReliefItem, type TextItem, type ZoneNamesItem } from './relief-list';
import { drawStageRelief } from './relief-paint';
import {
  CUBE_KIND,
  FONT,
  MatPainter,
  STAGE_MARGIN,
  drawBody,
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
  flamePath,
  haloText,
  placeZoneLabels,
  polygon,
  roundRect,
  type StageOptions,
  type StagePainters,
  type StageScene,
  type StageSim,
} from './render';
import { rulerLabels, type Ruler } from './ruler';
import { Trail } from './trail';

// =============================================================================================
// The recording context
// =============================================================================================

/**
 * One entry per call or setting: its name and its arguments. An object is written as its kind -
 * but a list (the dashes of a line) as what is in it.
 */
type Entry = Array<string | number | boolean | null>;
const flat = (value: unknown): string | number | boolean | null => {
  if (value === null || typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') return value;
  return Array.isArray(value) ? JSON.stringify(value) : `<${typeof value}>`;
};

/** The log of the picture that is being drawn now. */
let drawing: Entry[] = [];
/** How wide the stand-in canvas measures one letter, in pixels (a real canvas: about half the height of the letters). */
let letterWidth = 5;

interface CanvasSize {
  width: number;
  height: number;
}

/**
 * A 2-D context that writes down every call and every setting (render-painters.test.ts) into the
 * log of the picture that is being drawn now. `mark` is put before the name of every entry: ''
 * for the stage itself, 'kept:' for a picture that is kept in a canvas of its own (the mat).
 */
function recordingContext(canvas: CanvasSize, mark = ''): CanvasRenderingContext2D {
  const state: Record<string, unknown> = { canvas };
  const write = (name: string, args: unknown[]): void => void drawing.push([mark + name, ...args.map(flat)]);
  const gradient = { addColorStop: (...args: unknown[]) => write('addColorStop', args) };
  return new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        write(key, args);
        if (key === 'measureText') return { width: String(args[0]).length * letterWidth };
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

/** What the stand-in document hands out for a canvas: its size and everything drawn into it go into the log, marked 'kept:'. */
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

/** Everything `draw` paints, as a log of its own. */
function logOf(canvas: CanvasSize, draw: (ctx: CanvasRenderingContext2D) => void): Entry[] {
  const outer = drawing;
  const had = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { value: { createElement: keptCanvas }, configurable: true, writable: true });
  drawing = [];
  try {
    draw(recordingContext(canvas));
    return drawing;
  } finally {
    drawing = outer;
    if (had) Object.defineProperty(globalThis, 'document', had);
    else delete (globalThis as { document?: unknown }).document;
  }
}

/** How many times `part` is in `whole`, entry for entry, in one piece. */
function runsOf(whole: Entry[], part: Entry[]): number {
  const text = whole.map((entry) => JSON.stringify(entry));
  const wanted = part.map((entry) => JSON.stringify(entry));
  let runs = 0;
  for (let i = 0; i + wanted.length <= text.length; i++) {
    if (wanted.every((entry, k) => text[i + k] === entry)) runs++;
  }
  return runs;
}

const named = (log: Entry[], name: string): Entry[] => log.filter((entry) => entry[0] === name);
/** The log without what a canvas shadow is set with, and without the measuring of texts. */
const plain = (log: Entry[]): Entry[] => log.filter((entry) => !String(entry[0]).startsWith('=shadow'));
const unmeasured = (log: Entry[]): Entry[] => log.filter((entry) => entry[0] !== 'measureText');

// =============================================================================================
// Matches on the eight fields (as in relief-list.test.ts)
// =============================================================================================

/** (how far in front of the middle of the axle the claw grips: RobotConfig.gripper.gripForward of every robot here) */
const GRIP_FORWARD = 142;
/** A robot that stands south of a thing at (x, y) and faces it, the thing `ahead` mm in front of the open claw. */
const southOf = (x: number, y: number, ahead: number): Pose => ({ x, y: y + GRIP_FORWARD + ahead, heading: 0 });

function* claw(io: RobotIO, closed: boolean): Generator<void, void, void> {
  const g = io.config.gripper;
  io.setServo(g.clawServo, closed ? g.clawClosedAngle : g.clawOpenAngle);
  yield* waitUntil(() => io.servoDone(g.clawServo));
}

function* lift(io: RobotIO, height: number): Generator<void, void, void> {
  const g = io.config.gripper;
  io.setServo(g.liftServo, liftAngleForHeight(g, height));
  yield* waitUntil(() => io.servoDone(g.liftServo));
}

/**
 * Take the thing that stands `ahead` mm in front of the open claw, `z` mm above the mat (a bucket
 * on a tower: 50), lift it as high as the arm goes, back off by `back` mm and turn by `degrees`.
 */
const take = (ahead: number, z: number, back: number, degrees: number): Script =>
  function* (io) {
    yield* claw(io, false);
    if (z > 0) yield* lift(io, z + 3);
    yield* drive(io, ahead, 40);
    yield* claw(io, true);
    yield* lift(io, io.config.gripper.liftUpHeight);
    yield* drive(io, -back);
    yield* turn(io, degrees);
  };

interface Field {
  game: Game<unknown>;
  /** left out: the first setup of the game */
  scenario?: unknown;
  /** the strip of table that the screen of this game shows around the mat, mm */
  margin: number;
  /** where the robot stands when the played match begins (left out: the game's start pose) */
  from?: Pose;
  /** what is played */
  play: Script;
  /** what the play ends with: 'holding' = the claw is up and holds this body; 'fan' = the fan blows */
  ends: { holding: string } | 'fan';
}

/** The eight games of the general screen, each with a short match in which the claw takes a thing and lifts it (Fire Chief has a fan instead). */
const FIELDS: Field[] = [
  { game: fireRescueGame as Game<unknown>, margin: STAGE_MARGIN, from: southOf(420.85, 426.5, 60), play: take(60, 50, 70, 115), ends: { holding: 'bucket:red' } },
  {
    game: fireRescueJuniorGame as Game<unknown>,
    scenario: juniorScenarioFromIndex(17),
    margin: STAGE_MARGIN,
    from: { x: 1050.1 - GRIP_FORWARD - 40, y: 1134.7, heading: Math.PI / 2 },
    play: take(40, 0, 80, -60),
    ends: { holding: 'person:green' },
  },
  {
    game: fireChiefGame as Game<unknown>,
    margin: STAGE_MARGIN,
    play: function* (io) {
      yield* drive(io, 330);
      io.setDcMotor('M1', 100);
      yield* sleep(30);
    },
    ends: 'fan',
  },
  { game: fireFighterGame as Game<unknown>, margin: TABLE_MARGIN, from: southOf(633.713, 827.638, 30), play: take(30, 0, 60, 90), ends: { holding: 'cube:yellow' } },
  { game: lockerRoomGame as Game<unknown>, margin: TABLE_MARGIN, from: southOf(130.835, 776.325, 40), play: take(40, 0, 50, 70), ends: { holding: 'token:A' } },
  { game: warehouseSortGame as Game<unknown>, margin: TABLE_MARGIN, from: { x: 125.61 + GRIP_FORWARD + 40, y: 1105.335, heading: -Math.PI / 2 }, play: take(40, 0, 90, 50), ends: { holding: 'cube:W3' } },
  { game: logistiqueGame as Game<unknown>, margin: TABLE_MARGIN, play: take(1123.5 - 652 - GRIP_FORWARD, 0, 120, 35), ends: { holding: 'cube:5' } },
  { game: robotEnFeteGame as Game<unknown>, margin: TABLE_MARGIN, from: southOf(1125.555, 134.315, 40), play: take(40, 0, 100, -130), ends: { holding: 'cube:W2' } },
];
const field = (game: unknown): Field => FIELDS.find((f) => f.game === game) as Field;
const FIRE_CHIEF = field(fireChiefGame);
const LOCKER_ROOM = field(lockerRoomGame);

interface Match {
  sim: Simulation<unknown>;
  trail: Trail;
  played(): boolean;
  /** let the match run until `reached` */
  until(reached: () => boolean): void;
}

/** A new match on a field, not started yet: it plays `play` (left out: nothing) from `from` (left out: the game's start pose). */
function matchOn(f: Field, play?: Script, from?: Pose): Match {
  let done = false;
  const program = scripted(function* (io) {
    if (play) yield* play(io);
    done = true;
    yield* forever();
  });
  const sim = createEngineSimulation({ game: f.game, scenario: f.scenario ?? f.game.defaultScenario(), program: {}, startPose: from }, program.factory);
  const trail = new Trail();
  trail.add(sim.world.robot.pose.x, sim.world.robot.pose.y);
  return {
    sim,
    trail,
    played: () => done,
    until(reached) {
      if (sim.status === 'ready') sim.start();
      for (let tick = 0; tick < 5000 && !reached(); tick++) {
        sim.step(1);
        sim.drainEvents();
        trail.add(sim.world.robot.pose.x, sim.world.robot.pose.y);
      }
      assert.ok(reached(), `${f.game.id}: the match came to where it is looked at`);
      assert.equal(sim.status, 'running', `${f.game.id}: the match is still on`);
    },
  };
}

/**
 * The match of a field, played to its end: the claw is up and holds its thing (Fire Chief: the
 * fan blows), and four of the five lights of the robot are on - the view from above gives a lit
 * light a glow, the tilted view must not.
 */
function playedMatch(f: Field): Match {
  const match = matchOn(
    f,
    function* (io) {
      yield* f.play(io);
      [0, 1, 3, 4].forEach((i) => io.setLed(i, { r: 40 + 50 * i, g: 255 - 40 * i, b: 90 }));
      yield* sleep(3);
    },
    f.from,
  );
  match.until(match.played);
  const robot = match.sim.world.robot;
  if (f.ends === 'fan') {
    assert.equal(robot.fanOn, true);
  } else {
    assert.equal(robot.gripper.holding, f.ends.holding);
    assert.equal(robot.gripper.height, match.sim.robotConfig.gripper.liftUpHeight);
  }
  assert.equal(robot.leds.filter((led) => led.r + led.g + led.b > 24).length, 4, f.game.id);
  return match;
}

/** Locker Room: the robot has driven into the Scan Station and stands still - the referee shows the card; the Team Box is on the robot. */
function cardShown(): Match {
  const match = matchOn(LOCKER_ROOM, (io) => drive(io, 982));
  match.until(match.played);
  match.until(() => (match.sim.world.props ?? []).some((prop) => prop.id === PROP_CARD));
  assert.deepEqual((match.sim.world.props ?? []).map((prop) => prop.id), [PROP_TEAM_BOX, PROP_CARD]);
  return match;
}

/** The same field at the same moment, with something of its world changed (the simulation itself is left alone). */
function changed(sim: Simulation<unknown>, change: { pose?: Partial<Pose>; bodies?: Body[]; readSensors?: StageSim['readSensors'] }): StageSim & { scenario: unknown } {
  const robot = change.pose ? { ...sim.world.robot, pose: { ...sim.world.robot.pose, ...change.pose } } : sim.world.robot;
  return {
    world: { ...sim.world, robot, bodies: change.bodies ?? sim.world.bodies },
    robotConfig: sim.robotConfig,
    game: sim.game,
    status: sim.status,
    readSensors: change.readSensors ?? (() => sim.readSensors()),
    scenario: sim.scenario,
  };
}

// =============================================================================================
// One picture
// =============================================================================================

const ALL_ON: StageOptions = { overlays: true, sensors: true, trail: true };
const ALL_OFF: StageOptions = { overlays: false, sensors: false, trail: false };

interface Picture {
  /** the side of the (square) stage in CSS pixels, and device pixels per CSS pixel */
  size?: number;
  dpr?: number;
  /** what is switched on under the mat (left out: everything) */
  options?: StageOptions;
  placing?: boolean;
  ghost?: Pose;
  trail?: Trail;
  painters?: StagePainters;
  ruler?: Ruler;
}

interface Staged {
  scene: StageScene;
  /** the tilted view of the scene */
  view: ReliefView;
  canvas: CanvasSize;
}

/** In place of the picture of the mat of the view from above: one entry in the log. The tilted view must never ask for it. */
const MAT_FROM_ABOVE = 'the mat of the view from above';

/**
 * The scene of one moment of `sim`, as the screen of its game hands it over, and its tilted view.
 * (A new view for every picture: the view from above keeps the picture of its walls for a view.)
 */
function staged(sim: StageSim, margin: number, picture: Picture = {}): Staged {
  const mat = sim.game.mat;
  const size = picture.size ?? 500;
  const dpr = picture.dpr ?? 1;
  const top = fitView(size, size, mat.width, mat.height, dpr, margin);
  const parts = {
    sim,
    view: top,
    options: picture.options ?? ALL_ON,
    mat: { paint: () => void drawing.push([MAT_FROM_ABOVE]) } as unknown as MatPainter,
    trail: picture.trail ?? new Trail(),
    overlays: sim.game.overlays((sim as Partial<Simulation<unknown>>).scenario ?? sim.game.defaultScenario()),
    placing: picture.placing ?? false,
    ghost: picture.ghost ?? null,
    ...(picture.painters ? { painters: picture.painters } : {}),
  };
  const scene: StageScene = picture.ruler ? { ...parts, ruler: picture.ruler, text: { rulerLabels } } : { ...parts, ruler: null };
  return { scene, view: fitRelief(top, mat.height, sim), canvas: { width: Math.round(size * dpr), height: Math.round(size * dpr) } };
}

/** One tilted picture: all of its log. (The painter gets a mat painter of its own, new for this picture.) */
function reliefLog(stage: Staged): Entry[] {
  return logOf(stage.canvas, (ctx) => drawStageRelief(ctx, stage.scene, stage.view, new MatPainter(stage.scene.sim.game.mat.vector)));
}

interface Painted extends Staged {
  log: Entry[];
  items: ReliefItem[];
  /** the part of the log of each item, in the order of the list: from its save to its restore */
  parts: Entry[][];
  has(key: string): boolean;
  item(key: string): ReliefItem;
  /** the part of the log of the item with this key */
  part(key: string): Entry[];
}

/**
 * One tilted picture of a moment of `sim`, cut into the parts of its items. Nothing is painted
 * outside a save and its restore, and there are as many such parts as the list has items.
 */
function painted(sim: StageSim, margin: number, picture: Picture = {}): Painted {
  const stage = staged(sim, margin, picture);
  const log = reliefLog(stage);
  const { items } = reliefList(stage.scene, stage.view);
  const parts: Entry[][] = [];
  let depth = 0;
  let from = 0;
  log.forEach((entry, i) => {
    if (entry[0] === 'save') {
      if (depth === 0) from = i;
      depth++;
    } else if (entry[0] === 'restore') {
      depth--;
      assert.ok(depth >= 0, 'a restore without its save');
      if (depth === 0) parts.push(log.slice(from, i + 1));
    } else {
      assert.ok(depth > 0, `'${entry[0]}' is painted outside a save and its restore`);
    }
  });
  assert.equal(depth, 0, 'every save has its restore');
  assert.equal(parts.length, items.length, 'one part of the log for each item of the list');
  const at = (key: string): number => {
    const index = items.findIndex((item) => item.key === key);
    assert.ok(index >= 0, `the list has no item '${key}'`);
    return index;
  };
  return { ...stage, log, items, parts, has: (key) => items.some((item) => item.key === key), item: (key) => items[at(key)], part: (key) => parts[at(key)] };
}

/** The pictures of a field that the tests below look at: before the match and in the middle of it, in several sizes. */
function pictures(f: Field): Array<[name: string, picture: Painted]> {
  const fresh = matchOn(f).sim;
  const played = playedMatch(f);
  const elsewhere = { x: fresh.world.robot.pose.x + 260, y: fresh.world.robot.pose.y - 180, heading: 0.6 };
  const list: Array<[string, Painted]> = [
    ['before the match, the robot being placed', painted(fresh, f.margin, { placing: true, ghost: elsewhere })],
    ['before the match, small and sharp', painted(fresh, f.margin, { size: 320, dpr: 2 })],
    ['in the match', painted(played.sim, f.margin, { trail: played.trail })],
    ['in the match, large', painted(played.sim, f.margin, { trail: played.trail, size: 900, dpr: 1.5 })],
    ['in the match, everything switched off', painted(played.sim, f.margin, { options: ALL_OFF })],
  ];
  if (f === LOCKER_ROOM) {
    const shown = cardShown();
    list.push(['the referee shows the card', painted(shown.sim, f.margin, { trail: shown.trail })]);
    list.push(['the referee shows the card, small', painted(shown.sim, f.margin, { size: 320, dpr: 2 })]);
  }
  return list;
}

// =============================================================================================
// No blurred shadow
// =============================================================================================

test('no shadow of the canvas in any tilted picture: no blur and no offset is ever set above 0, lights on or off', () => {
  let looked = 0;
  for (const f of FIELDS) {
    for (const [name, picture] of pictures(f)) {
      const where = `${f.game.id}, ${name}`;
      // (the pictures kept in a canvas of their own are in the log too, marked 'kept:')
      const shadows = picture.log.filter((entry) => /^(kept:)?=shadow(Blur|OffsetX|OffsetY)$/.test(String(entry[0])));
      assert.ok(shadows.length > 0, `${where}: the painters of the view from above set their shadows`);
      for (const entry of shadows) assert.equal(entry[1], 0, `${where}: ${entry[0]} = ${entry[1]}`);
      // and the sign of the fire is flat colours: the only gradients are the fading of the beam and of the fan's air
      assert.equal(named(picture.log, 'createLinearGradient').length, 0, where);
      looked++;

      // the same moment from above has them: the check above can fail
      const above = staged(picture.scene.sim, f.margin, { options: picture.scene.options, trail: picture.scene.trail });
      const blurs = named(logOf(above.canvas, (ctx) => drawStage(ctx, above.scene)), '=shadowBlur').map((entry) => Number(entry[1]));
      assert.ok(blurs.some((blur) => blur > 0), `${where}: the view from above has blurred shadows`);
    }
  }
  assert.equal(looked, 42);
});

// =============================================================================================
// Every item, as the list says
// =============================================================================================

const wrapped = (entries: Entry[]): Entry[] => [['save'], ...entries, ['restore']];

/** What the painter of the view from above that a flat item names draws. */
function flatReference(ctx: CanvasRenderingContext2D, stage: Staged, item: FlatItem): void {
  const { scene, view } = stage;
  const { sim } = scene;
  const config = sim.robotConfig;
  const pose = sim.world.robot.pose;
  switch (item.painter) {
    case 'mat':
      // (a new painter, as the picture under test had: the copy of the mat is made, and it is less deep than from above)
      new MatPainter(sim.game.mat.vector).paint(ctx, view, view.depth);
      break;
    case 'zones':
      drawZoneAreas(ctx, scene.overlays, view);
      break;
    case 'startZone':
      drawStartZone(ctx, sim, view, item.illegal);
      break;
    case 'trail':
      drawTrail(ctx, scene.trail, view);
      break;
    case 'beam':
      drawUltrasonicBeam(ctx, item.beam, view);
      break;
    case 'bodyTop':
      drawBody(ctx, item.body, 0, item.minEdge);
      break;
    case 'arm':
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.heading);
      armReference(ctx, sim, item.fill);
      break;
    case 'robotTop':
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.heading);
      robotTopReference(ctx, sim, view);
      break;
    case 'fanAir':
      drawFanAir(ctx, sim, view);
      break;
    case 'colourSight':
      drawColourSight(ctx, sim, item.sensors, view);
      break;
    case 'probes':
      drawProbes(ctx, sim, item.sensors);
      break;
    case 'ghost':
      drawGhost(ctx, config, item.pose, view);
      break;
  }
}

/**
 * The neck and the palm of the claw, in the frame of the robot. (Written out here; the test of
 * the robot below finds these very calls in the picture of the view from above.)
 */
function armReference(ctx: CanvasRenderingContext2D, sim: StageSim, fill: string): void {
  const config = sim.robotConfig;
  const g = config.gripper;
  const fingerRear = g.gripForward - g.fingerLength / 2;
  const palmHalf = widestClawGap(config) / 2 + g.fingerThickness;
  ctx.fillStyle = fill;
  roundRect(ctx, -8, -fingerRear, 16, Math.max(6, fingerRear - config.chassisFront + 6), 3);
  ctx.fill();
  roundRect(ctx, -palmHalf, -fingerRear, 2 * palmHalf, Math.min(9, Math.max(4, fingerRear - config.chassisFront)), 3);
  ctx.fill();
}

/** The base plate of the robot and what lies on it, without glow, in the frame of the robot. (Found in the view from above too: below.) */
function robotTopReference(ctx: CanvasRenderingContext2D, sim: StageSim, view: ReliefView): void {
  const config = sim.robotConfig;
  const half = config.chassisWidth / 2;
  roundRect(ctx, -half, -config.chassisFront, 2 * half, config.chassisFront + config.chassisRear, CHASSIS_CORNER);
  ctx.fillStyle = '#38bdf8';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = '#075985';
  ctx.stroke();
  drawRobotDeck(ctx, sim, view.scale * view.dpr, false);
}

const widthOf = (text: string): number => text.length * letterWidth;

/** What the painter has to do for one item of the list: every call, in order. */
function expected(stage: Staged, item: ReliefItem): Entry[] {
  const { scene, view, canvas } = stage;
  const dpr = view.dpr;
  const pixels: Entry = ['setTransform', dpr, 0, 0, dpr, 0, 0];
  const calls = (draw: (ctx: CanvasRenderingContext2D) => void): Entry[] => logOf(canvas, draw);
  switch (item.kind) {
    case 'table':
      // all of the canvas, in its own pixels
      return wrapped([['setTransform', 1, 0, 0, 1, 0, 0], ['=fillStyle', item.fill], ['fillRect', 0, 0, canvas.width, canvas.height]]);
    case 'flat':
      return wrapped([['setTransform', ...floorMatrix(view, item.z)], ...calls((ctx) => flatReference(ctx, stage, item))]);
    case 'upright':
      return wrapped([
        ['setTransform', ...uprightMatrix(view, item.anchorY, item.z)],
        ...calls((ctx) => drawUltrasonicLabel(ctx, scene.sim, item.sensors, item.beam, uprightView(view, item.anchorY, item.z))),
      ]);
    case 'shadows': {
      const hulls = item.hulls.flatMap((hull): Entry[] => [...hull.map((p, i): Entry => [i === 0 ? 'moveTo' : 'lineTo', p.x, p.y]), ['closePath']]);
      return wrapped([['setTransform', ...floorMatrix(view, 0)], ['beginPath'], ...hulls, ['=fillStyle', item.fill], ['fill']]);
    }
    case 'poly':
      return wrapped([
        pixels,
        ...calls((ctx) => polygon(ctx, item.pts)),
        ...(item.alpha === undefined ? [] : [['=globalAlpha', item.alpha] as Entry]),
        ...(item.fill ? ([['=fillStyle', item.fill], ['fill']] as Entry[]) : []),
        ...(item.stroke ? ([['=lineJoin', 'round'], ['=lineWidth', item.width ?? 1], ['=strokeStyle', item.stroke]] as Entry[]) : []),
        ...(item.stroke && item.dash ? [['setLineDash', JSON.stringify(item.dash)] as Entry] : []),
        ...(item.stroke ? [['stroke'] as Entry] : []),
      ]);
    case 'text': {
      const at = textPlace(item, widthOf);
      return wrapped([
        pixels,
        ['=font', `700 ${item.size}px ${FONT}`],
        ['=textAlign', 'center'],
        ['=textBaseline', 'middle'],
        ...(item.halo
          ? calls((ctx) => haloText(ctx, item.text, at.x, at.y, item.ink, item.halo as string, item.haloWidth ?? 3))
          : ([['=fillStyle', item.ink], ['fillText', item.text, at.x, at.y]] as Entry[])),
      ]);
    }
    case 'flame': {
      // it stands on (x, y): the middle of the sign is half its height above
      const middle = item.y - item.height / 2;
      return wrapped([
        pixels,
        ...calls((ctx) => flamePath(ctx, item.x, middle, item.height)),
        ['=lineJoin', 'round'],
        ['=lineWidth', item.edge],
        ['=strokeStyle', '#ffffff'],
        ['stroke'],
        ['=fillStyle', '#f97316'],
        ['fill'],
        ['=lineWidth', 1.2],
        ['=strokeStyle', '#7c2d12'],
        ['stroke'],
        ...calls((ctx) => flamePath(ctx, item.x, middle + item.height * 0.14, item.height * 0.62)),
        ['=fillStyle', '#fde68a'],
        ['fill'],
      ]);
    }
    case 'zoneNames':
      return wrapped([
        pixels,
        ['=font', `700 ${item.fontSize}px ${FONT}`],
        ['=textAlign', 'center'],
        ['=textBaseline', 'alphabetic'],
        ...zoneNamePlaces(item, widthOf).flatMap((name) => calls((ctx) => haloText(ctx, name.label, name.x, name.y, item.ink, item.halo, item.haloWidth))),
      ]);
  }
}

test('the painter carries out the list and nothing else: every item between a save and its restore, in order, with exactly the calls its kind asks for', () => {
  const seen = new Map<string, number>();
  for (const f of FIELDS) {
    for (const [name, picture] of pictures(f)) {
      const where = `${f.game.id}, ${name}`;
      picture.items.forEach((item, i) => {
        const kind = item.kind === 'flat' ? `flat:${item.painter}` : item.kind;
        seen.set(kind, (seen.get(kind) ?? 0) + 1);
        // (how wide a text is, the painter asks the canvas once and remembers: that is looked at further down)
        assert.deepEqual(unmeasured(picture.parts[i]), unmeasured(expected(picture, item)), `${where}: ${item.key}`);
      });
      // the tilted view has a picture of the mat of its own: the one of the view from above is left alone
      assert.equal(named(picture.log, MAT_FROM_ABOVE).length, 0, where);
    }
  }
  // every kind of item was painted
  const kinds = ['table', 'shadows', 'poly', 'text', 'flame', 'zoneNames', 'upright'];
  const painters = ['mat', 'zones', 'startZone', 'trail', 'beam', 'bodyTop', 'arm', 'robotTop', 'fanAir', 'colourSight', 'probes', 'ghost'];
  assert.deepEqual([...seen.keys()].sort(), [...kinds, ...painters.map((painter) => `flat:${painter}`)].sort());
  for (const [kind, count] of seen) assert.ok(count >= 2, `${kind}: painted ${count} times`);
});

test('what lies flat is painted under exactly the transform that lays it flat at its height - and under no other', () => {
  let flats = 0;
  for (const f of FIELDS) {
    for (const [name, picture] of pictures(f)) {
      const { view } = picture;
      picture.items.forEach((item, i) => {
        if (item.kind !== 'flat' && item.kind !== 'shadows' && item.kind !== 'upright') return;
        const part = picture.parts[i];
        const transforms = part.filter((entry) => ['setTransform', 'resetTransform', 'transform'].includes(String(entry[0])));
        const matrix = item.kind === 'upright' ? uprightMatrix(view, item.anchorY, item.z) : floorMatrix(view, item.kind === 'shadows' ? 0 : item.z);
        // set once, straight after the save: the painter of the view from above then draws in millimetres, as it always does
        assert.deepEqual(part[1], ['setTransform', ...matrix], `${f.game.id}, ${name}: ${item.key}`);
        assert.equal(transforms.length, 1, `${f.game.id}, ${name}: ${item.key}`);
        if (item.kind !== 'flat') return;
        flats++;
        // the transform, in numbers: as wide as from above, less deep, and higher up the screen by half its height
        const [a, b, c, d, e, y0] = matrix;
        assert.deepEqual([a, b, c, d, e], [view.scale * view.dpr, 0, 0, view.scale * view.dpr * view.depth, view.originX * view.dpr]);
        assert.ok(Math.abs(y0 - (view.originY - view.rise * item.z * view.scale) * view.dpr) < 1e-9);
      });
    }
  }
  assert.ok(flats > 500, `${flats} flat items`);
});

test('the picture of the mat is kept at the size the tilted view shows it: as wide as from above, less deep', () => {
  for (const f of FIELDS) {
    for (const [size, dpr] of [[320, 2], [500, 1], [900, 1.5]]) {
      const picture = painted(matchOn(f).sim, f.margin, { size, dpr });
      const { view } = picture;
      const mat = f.game.mat;
      const part = picture.part('mat');
      assert.deepEqual(named(part, 'kept:=width'), [['kept:=width', Math.round(mat.width * view.scale * dpr)]], f.game.id);
      assert.deepEqual(named(part, 'kept:=height'), [['kept:=height', Math.round(mat.height * view.scale * dpr * view.depth)]], f.game.id);
      assert.ok(view.depth > 0.8 && view.depth < 0.9);
      // and it is put on the floor at the size of the mat in millimetres
      assert.deepEqual(named(part, 'drawImage'), [['drawImage', '<object>', 0, 0, mat.width, mat.height]], f.game.id);
    }
  }
});

// =============================================================================================
// The colours of the view from above
// =============================================================================================

/** The fill and the line colours a log sets, each once. */
const colours = (log: Entry[], setting: '=fillStyle' | '=strokeStyle'): string[] => [...new Set(named(log, setting).map((entry) => String(entry[1])))].sort();

/** The look drawBody gives a body (render.ts). */
function lookOf(body: Body): string {
  if (body.platform && body.kind !== CUBE_KIND) return 'tower';
  if (body.kind === 'person') return 'person';
  if (body.kind === CUBE_KIND) return body.platform ? 'cube that carries' : 'cube';
  return body.grippable ? 'bucket' : 'plain';
}

test('for each look of a game element the top has the colours drawBody gives it from above, and its name is upright in the colour of its letters', () => {
  const looks = new Map<string, number>();
  for (const f of FIELDS) {
    for (const match of [matchOn(f), playedMatch(f)]) {
      const picture = painted(match.sim, f.margin);
      const { view } = picture;
      for (const body of match.sim.world.bodies) {
        const where = `${f.game.id}: ${body.id}`;
        looks.set(lookOf(body), (looks.get(lookOf(body)) ?? 0) + 1);
        // from above: the body with its shadow and its name
        const above = logOf(picture.canvas, (ctx) => drawBody(ctx, body, view.scale * view.dpr));
        const top = picture.part(`body:${body.id}/top`);
        // the top: drawBody laid flat - no name in it (it would lie squeezed on the top), no shadow
        assert.equal(named(top, 'fillText').length, 0, where);
        const ink = named(above, '=fillStyle').slice(-1)[0][1];
        // (the letter of a thing in the claw can be written after the outlines: then its key ends in '-over' - relief-list.test.ts)
        const key = picture.has(`body:${body.id}/label-over`) ? `body:${body.id}/label-over` : `body:${body.id}/label`;
        const name = picture.has(key) ? picture.part(key) : [];
        assert.equal(name.length > 0, body.label.length > 0, where);
        // every colour of the top is one drawBody uses; with the letters, they are all of them
        for (const fill of colours(top, '=fillStyle')) assert.ok(colours(above, '=fillStyle').includes(fill), `${where}: ${fill}`);
        assert.deepEqual(colours([...top, ...name], '=fillStyle'), colours(above, '=fillStyle'), where);
        assert.deepEqual(colours(top, '=strokeStyle'), colours(above, '=strokeStyle'), where);
        if (body.label) {
          // upright, in whole pixels of the screen, as large as from above
          const written = named(above, '=font')[0][1];
          const mm = Number(/^700 ([0-9.e-]+)px /.exec(String(written))?.[1]);
          const item = picture.item(key) as TextItem;
          assert.ok(Math.abs(item.size - mm * view.scale) < 1e-9, where);
          assert.deepEqual(name[1], ['setTransform', view.dpr, 0, 0, view.dpr, 0, 0], where);
          assert.deepEqual(name.slice(-3, -1), [['=fillStyle', ink], ['fillText', body.label, item.x, item.y]], where);
          // on the top of the body: its middle, at the height of its top
          const middle = project(view, body.x, body.y, body.z + body.h);
          assert.ok(Math.abs(item.x - middle.x) < 1e-9 && Math.abs(item.y - middle.y) < item.size * 0.1, where);
        }
      }
    }
  }
  assert.deepEqual([...looks.keys()].sort(), ['bucket', 'cube', 'cube that carries', 'person', 'plain', 'tower']);
});

test('the top of the robot and the arm of its claw are painted with the very calls of the view from above, less its shadows and its glow', () => {
  for (const f of FIELDS) {
    for (const match of [matchOn(f), playedMatch(f)]) {
      const { sim } = match;
      const config = sim.robotConfig;
      const picture = painted(sim, f.margin, { size: 640, dpr: 2 });
      const { view } = picture;
      // the same moment from above (the view from above gives a lit light a glow: it is a shadow of the canvas)
      const above = staged(sim, f.margin, { size: 640, dpr: 2 });
      const fromAbove = logOf(above.canvas, (ctx) => drawStage(ctx, above.scene));
      const lit = sim.world.robot.leds.filter((led) => led.r + led.g + led.b > 24).map((led) => rgbCss(led));
      assert.equal(lit.length, match.played() ? 4 : 0, f.game.id);
      assert.deepEqual(named(fromAbove, '=shadowColor').map((entry) => String(entry[1])).filter((colour) => colour.startsWith('rgb(')), lit, f.game.id);

      // the top: at the height of the chassis, turned as the robot is
      const top = picture.part('robot:chassis/top');
      const pose = sim.world.robot.pose;
      assert.deepEqual(top.slice(1, 4), [['setTransform', ...floorMatrix(view, config.chassisHeight)], ['translate', pose.x, pose.y], ['rotate', pose.heading]], f.game.id);
      const plateAndDeck = top.slice(4, -1);
      assert.ok(plateAndDeck.length > 150, `${f.game.id}: ${plateAndDeck.length} calls`);
      assert.equal(runsOf(plain(fromAbove), plain(plateAndDeck)), 1, `${f.game.id}: the top of the robot is in the view from above, call for call`);
      assert.ok(!plateAndDeck.some((entry) => entry[0] === '=shadowColor' && entry[1] !== 'transparent'), `${f.game.id}: no glow`);

      // the arm: at the height of the fingers' top
      if (!config.gripper.enabled) {
        assert.equal(f, FIRE_CHIEF);
        assert.ok(!picture.has('robot:arm'));
        continue;
      }
      const arm = picture.part('robot:arm');
      assert.deepEqual(arm.slice(1, 4), [['setTransform', ...floorMatrix(view, sim.world.robot.gripper.height + config.gripper.fingerHeight)], ['translate', pose.x, pose.y], ['rotate', pose.heading]], f.game.id);
      assert.equal(runsOf(plain(fromAbove), arm.slice(4, -1)), 1, `${f.game.id}: the arm is in the view from above, call for call`);
    }
  }
});

// =============================================================================================
// The claw and what it holds
// =============================================================================================

test('the outline of the claw is painted whenever the robot has a claw, over every solid; the dashed mark only under a thing that is held up', () => {
  const INK = '#0f172a';
  let lifted = 0;
  let lettersOver = 0;
  for (const f of FIELDS) {
    const fresh = matchOn(f).sim;
    const played = playedMatch(f).sim;
    const holding = played.world.robot.gripper.holding;
    const lowered = (z: number): StageSim => changed(played, { bodies: played.world.bodies.map((body) => (body.id === holding ? { ...body, z } : body)) });
    const moments: Array<[name: string, sim: StageSim, mark: boolean]> = [
      ['before the match', fresh, false],
      ['in the match', played, holding !== null],
    ];
    if (holding !== null) {
      lifted++;
      // held, but still on the floor (the claw has closed and has not lifted yet): no mark; a little higher: the mark
      moments.push(['held on the floor', lowered(0), false], ['held 1 mm up', lowered(1), false], ['held 2 mm up', lowered(2), true]);
    }
    for (const [name, sim, mark] of moments) {
      const where = `${f.game.id}, ${name}`;
      const picture = painted(sim, f.margin);
      const { view } = picture;
      const pixels: Entry = ['setTransform', view.dpr, 0, 0, view.dpr, 0, 0];

      // ---- the outline of the two fingers: a white line and a thin dark one on it, round the top of each finger
      const fingers = solidsOf(sim, view).filter((s) => s.what.type === 'finger');
      assert.equal(fingers.length, sim.robotConfig.gripper.enabled ? 2 : 0, where);
      assert.equal(sim.robotConfig.gripper.enabled, f !== FIRE_CHIEF);
      const outlines = picture.items.flatMap((item, i) => (item.layer === 'outlines' && item.key.startsWith('robot:finger') ? [i] : []));
      assert.equal(outlines.length, 2 * fingers.length, where);
      fingers.forEach((finger, k) => {
        const top = finger.draw.map((p) => project(view, p.x, p.y, finger.z1));
        const path = logOf(picture.canvas, (ctx) => polygon(ctx, top));
        assert.deepEqual(picture.parts[outlines[2 * k]], wrapped([pixels, ...path, ['=globalAlpha', 0.75], ['=lineJoin', 'round'], ['=lineWidth', 2.4], ['=strokeStyle', '#ffffff'], ['stroke']]), where);
        assert.deepEqual(picture.parts[outlines[2 * k + 1]], wrapped([pixels, ...path, ['=globalAlpha', 0.9], ['=lineJoin', 'round'], ['=lineWidth', 1], ['=strokeStyle', INK], ['stroke']]), where);
      });
      // nothing but these two lines is 2.4 pixels wide and white: without a claw the picture has none
      assert.equal(runsOf(picture.log, [['=lineWidth', 2.4], ['=strokeStyle', '#ffffff'], ['stroke']]), fingers.length, where);
      // over everything that stands on the mat: after them come only a letter they would strike
      // through (on a thing in the claw), the names of the zones, and the distance of the ultrasonic sensor
      if (outlines.length > 0) {
        const solids = picture.items.flatMap((item, i) => (item.layer === 'solids' || item.layer === 'sensors' ? [i] : []));
        assert.ok(outlines[0] > Math.max(...solids), where);
        const later = picture.items.slice(outlines[outlines.length - 1] + 1);
        const letters = later.filter((item) => item.key.endsWith('/label-over'));
        assert.deepEqual(later.map((item) => item.key), [...letters.map((item) => item.key), 'zone-names', ...(picture.has('ultrasonic-label') ? ['ultrasonic-label'] : [])], where);
        // such a letter is written in full on top of the lines: nothing but the names and the distance is painted after it
        for (const letter of letters) {
          lettersOver++;
          assert.ok(holding !== null && letter.kind === 'text' && letter.layer === 'outlines', where);
          assert.deepEqual(named(picture.part(letter.key), 'fillText').map((entry) => entry[1]), [(letter as TextItem).text], where);
        }
      }

      // ---- the mark on the floor under what the claw holds up
      const dashed = picture.parts.filter((part) => part.some((entry) => entry[0] === 'setLineDash' && entry[1] === '[4,3]'));
      assert.equal(dashed.length, mark ? 1 : 0, where);
      assert.equal(picture.has('drop-mark/dark'), mark, where);
      assert.equal(picture.items.some((item) => item.layer === 'marks'), mark, where);
      if (!mark) continue;
      const body = sim.world.bodies.find((b) => b.id === holding) as Body;
      const footprint = solidsOf(sim, view).find((s) => s.what.type === 'body' && s.what.body.id === holding);
      assert.ok(footprint);
      const foot = logOf(picture.canvas, (ctx) => polygon(ctx, footprint.pts.map((p) => project(view, p.x, p.y, 0))));
      // straight under the thing, on the floor: a light fill, a white line, a dark dashed line on it
      assert.deepEqual(picture.part('drop-mark/fill'), wrapped([pixels, ...foot, ['=fillStyle', 'rgba(15, 23, 42, 0.28)'], ['fill']]), where);
      assert.deepEqual(picture.part('drop-mark/light'), wrapped([pixels, ...foot, ['=lineJoin', 'round'], ['=lineWidth', 2.2], ['=strokeStyle', 'rgba(255, 255, 255, 0.9)'], ['stroke']]), where);
      assert.deepEqual(dashed[0], wrapped([pixels, ...foot, ['=lineJoin', 'round'], ['=lineWidth', 1.1], ['=strokeStyle', 'rgba(15, 23, 42, 0.8)'], ['setLineDash', '[4,3]'], ['stroke']]), where);
      assert.equal(dashed[0], picture.part('drop-mark/dark'));
      // painted before every solid: the thing and the claw stand over it
      const marks = picture.items.flatMap((item, i) => (item.layer === 'marks' ? [i] : []));
      assert.ok(Math.max(...marks) < picture.items.findIndex((item) => item.layer === 'solids'), where);
      // and the held thing has its thin white outline over everything, so that it is not lost behind the fingers
      const outline = picture.part('held-outline');
      assert.deepEqual(outline.slice(-5, -1), [['=lineJoin', 'round'], ['=lineWidth', 1.5], ['=strokeStyle', '#ffffff'], ['stroke']], where);
      assert.ok(body.z >= 2);
    }
  }
  assert.equal(lifted, 7);
  assert.ok(lettersOver >= 4, `${lettersOver} letters written over the outlines`);
});

// =============================================================================================
// The names of the zones
// =============================================================================================

/** The names a picture writes: each with the middle of its text and its baseline (CSS pixels on the canvas). */
function namesWritten(picture: Painted): Array<{ label: string; x: number; y: number }> {
  return named(picture.part('zone-names'), 'fillText').map((entry) => ({ label: String(entry[1]), x: Number(entry[2]), y: Number(entry[3]) }));
}

const meets = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('the names of the zones are written after every solid, where zoneNamePlaces puts them - and never across a thing that stands in its own zone when a match begins', () => {
  let names = 0;
  let standing = 0;
  const kept = letterWidth;
  try {
    for (const f of FIELDS) {
      const sim = matchOn(f).sim;
      // (a narrow and a wide letter: the places of the names depend on how wide the canvas writes)
      for (const letter of [5, 6.2]) {
        letterWidth = letter;
        for (const size of [320, 500, 900]) {
          const where = `${f.game.id} at ${size}px, a letter ${letter}px wide`;
          const picture = painted(sim, f.margin, { size });
          const { view } = picture;
          const item = picture.item('zone-names') as ZoneNamesItem;
          const at = picture.items.indexOf(item);
          // after every solid, every sensor mark and every outline: a name is never under a thing
          // (only the distance of the ultrasonic sensor is written later: a number must stay whole)
          assert.deepEqual(picture.items.slice(at + 1).map((other) => other.key), picture.has('ultrasonic-label') ? ['ultrasonic-label'] : [], where);
          assert.ok(picture.items.slice(0, at).some((other) => other.layer === 'solids'), where);
          // where the list says, once it is told how wide the canvas writes
          const written = namesWritten(picture);
          assert.deepEqual(written, zoneNamePlaces(item, widthOf), where);
          assert.equal(written.length, picture.scene.overlays.length, where);
          assert.ok(written.length >= 3, where);

          // what stands in a zone, as it is seen: from its foot on the floor to its top
          const places = placeZoneLabels(item.zones, widthOf, item.fontSize, item.gap, item.stage, 'below');
          const solids = solidsOf(sim, view).filter((s) => s.what.type === 'body');
          picture.scene.overlays.forEach((zone, i) => {
            names++;
            const box = places[i].box;
            assert.ok(box, `${where}: '${zone.label}' has a place`);
            const name: Rect = { x: item.origin.x + box.x, y: item.origin.y + box.y, w: box.w, h: box.h };
            for (const s of solids) {
              if (s.what.type !== 'body') continue;
              const body = s.what.body;
              const inside = body.x >= zone.rect.x && body.x <= zone.rect.x + zone.rect.w && body.y >= zone.rect.y && body.y <= zone.rect.y + zone.rect.h;
              if (!inside) continue;
              standing++;
              const seen = [...s.draw.map((p) => project(view, p.x, p.y, s.z0)), ...s.draw.map((p) => project(view, p.x, p.y, s.z1))];
              const xs = seen.map((p) => p.x);
              const ys = seen.map((p) => p.y);
              const thing: Rect = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
              assert.ok(!meets(name, thing), `${where}: the name '${zone.label}' lies across ${body.id}, which stands in that zone`);
            }
          });
        }
      }
    }
  } finally {
    letterWidth = kept;
  }
  assert.ok(names > 500 && standing > 300, `${names} names, ${standing} things standing in a zone`);
});

test('a zone name that would lie across the words on the Team Box is not written in that picture; the others stay where they are', () => {
  const sim = matchOn(LOCKER_ROOM).sim;
  const start = painted(sim, LOCKER_ROOM.margin);
  const all = namesWritten(start);
  assert.equal(all.length, 13);
  const item = start.item('zone-names') as ZoneNamesItem;
  const words = start.item(`prop:${PROP_TEAM_BOX}/label`) as TextItem;
  const prop = (sim.world.props ?? []).find((p) => p.id === PROP_TEAM_BOX);
  assert.ok(prop);
  const places = placeZoneLabels(item.zones, widthOf, item.fontSize, item.gap, item.stage, 'below');
  let left = 0;
  for (const [i, place] of places.entries()) {
    // the robot stands so that the words on its box are exactly on this name
    const target = place.box as Rect;
    const from = reliefToMat(start.view, words.x, words.y, prop.z + prop.h);
    const to = reliefToMat(start.view, item.origin.x + target.x + target.w / 2, item.origin.y + target.y + target.h / 2, prop.z + prop.h);
    const pose = sim.world.robot.pose;
    const moved = painted(changed(sim, { pose: { x: pose.x + to.x - from.x, y: pose.y + to.y - from.y } }), LOCKER_ROOM.margin);
    const written = namesWritten(moved);
    assert.ok(!written.some((name) => name.label === all[i].label && name.x === all[i].x && name.y === all[i].y), `'${all[i].label}' is not written`);
    for (const name of written) assert.ok(all.some((other) => other.label === name.label && other.x === name.x && other.y === name.y), name.label);
    assert.ok(written.length < all.length && written.length >= all.length - 3);
    left += all.length - written.length;
    // the words on the box themselves are written, over the box
    assert.deepEqual(named(moved.part(`prop:${PROP_TEAM_BOX}/label`), 'fillText').map((entry) => entry[1]), ['Team Box']);
  }
  assert.ok(left >= 13);
});

test('the name of the card the referee shows is written where textPlace puts it: on the picture, clear of the words on the Team Box', () => {
  const { sim } = cardShown();
  let moved = 0;
  for (const size of [300, 400, 620, 960]) {
    const picture = painted(sim, LOCKER_ROOM.margin, { size });
    const card = picture.item(`prop:${PROP_CARD}/label`) as TextItem;
    const words = picture.item(`prop:${PROP_TEAM_BOX}/label`) as TextItem;
    assert.ok(card.fit && !words.fit);
    const at = textPlace(card, widthOf);
    if (at.x !== card.x || at.y !== card.y) moved++;
    const part = picture.part(`prop:${PROP_CARD}/label`);
    assert.deepEqual(named(part, 'strokeText'), [['strokeText', card.text, at.x, at.y]], `${size}px`);
    assert.deepEqual(named(part, 'fillText'), [['fillText', card.text, at.x, at.y]], `${size}px`);
    // all of it on the picture, and not across the words on the box (which are written where the list put them)
    const half = widthOf(card.text) / 2;
    assert.ok(at.x - half >= 3 - 1e-9 && at.x + half <= size - 3 + 1e-9, `${size}px: from ${at.x - half} to ${at.x + half}`);
    assert.deepEqual(named(picture.part(`prop:${PROP_TEAM_BOX}/label`), 'fillText'), [['fillText', 'Team Box', words.x, words.y]]);
    assert.ok(Math.abs(at.x - words.x) >= half + widthOf(words.text) / 2 || Math.abs(at.y - words.y) >= 11, `${size}px`);
  }
  assert.ok(moved >= 2, `${moved} of 4 names had to move`);
});

test('the width of a name is asked of the canvas once, and again only when the letters change', () => {
  const kept = letterWidth;
  try {
    const { sim } = cardShown();
    const measuredIn = (picture: Painted, key: string): string[] => named(picture.part(key), 'measureText').map((entry) => String(entry[1]));
    // (a letter width that no test before this one used: nothing is remembered for it)
    letterWidth = 7.25;
    const first = painted(sim, LOCKER_ROOM.margin);
    const labels = (first.item('zone-names') as ZoneNamesItem).zones.map((zone) => zone.label);
    assert.equal(labels.length, 13);
    // the first picture: one letter (are the letters still the same?), then every name - and the words on the Team Box, which a name must not lie across
    const asked = measuredIn(first, 'zone-names');
    assert.equal(asked[0], '0');
    assert.deepEqual([...new Set(asked.slice(1))].sort(), [...new Set([...labels, 'Team Box'])].sort());
    assert.equal(asked.length, 1 + new Set([...labels, 'Team Box']).size, 'no text is measured twice');
    // (the name of the card is written in larger letters: it is measured for itself)
    assert.deepEqual(measuredIn(first, `prop:${PROP_CARD}/label`), ['0', 'GREEN card', 'Team Box']);

    // the next pictures: only the one letter
    for (const size of [500, 500, 640]) {
      const next = painted(sim, LOCKER_ROOM.margin, { size });
      assert.deepEqual(measuredIn(next, 'zone-names'), ['0'], `${size}px`);
      assert.deepEqual(measuredIn(next, `prop:${PROP_CARD}/label`), ['0'], `${size}px`);
      // nothing else in a tilted picture measures a text, but the distance the ultrasonic sensor reads
      const others = next.items.flatMap((item, i) => (item.key === 'zone-names' || item.key === `prop:${PROP_CARD}/label` ? [] : named(next.parts[i], 'measureText').map(() => item.key)));
      assert.ok(others.every((key) => key === 'ultrasonic-label'), others.join(', '));
    }
    // and they are written at the same places as in the first picture
    assert.deepEqual(namesWritten(painted(sim, LOCKER_ROOM.margin)), namesWritten(first));

    // the font of the website has loaded: a letter is wider now - every name is measured again, and placed again
    const small = namesWritten(painted(sim, LOCKER_ROOM.margin, { size: 320 }));
    letterWidth = 9.5;
    const wider = painted(sim, LOCKER_ROOM.margin, { size: 320 });
    assert.equal(measuredIn(wider, 'zone-names').length, asked.length);
    assert.deepEqual(measuredIn(wider, `prop:${PROP_CARD}/label`), ['0', 'GREEN card', 'Team Box']);
    assert.deepEqual(namesWritten(wider), zoneNamePlaces(wider.item('zone-names') as ZoneNamesItem, widthOf));
    // (on this small stage the wider names have to make room for each other and stay on the picture: they are not where the narrow ones were)
    assert.notDeepEqual(namesWritten(wider), small);
    assert.deepEqual(measuredIn(painted(sim, LOCKER_ROOM.margin, { size: 320 }), 'zone-names'), ['0']);
  } finally {
    letterWidth = kept;
  }
});

test('the kept widths have an end: after eight other fonts the first one is measured again, the newest one is still kept', () => {
  const kept = letterWidth;
  try {
    const shown = cardShown().sim;
    // A card whose name is as high as 40 mm of the mat. (No game has one: the card of Locker Room is
    // named in letters of 11 pixels, and with the names of the zones that makes two fonts for ever.
    // A prop may say the height of its letters in mm, though - and then every size of the stage
    // is a font of its own.)
    const moment = changed(shown, {});
    const sim = { ...moment, world: { ...moment.world, props: (moment.world.props ?? []).map((prop) => (prop.id === PROP_CARD ? { ...prop, labelMm: 40 } : prop)) } };
    const card = `prop:${PROP_CARD}/label`;
    const measuredIn = (picture: Painted): string[] => named(picture.part(card), 'measureText').map((entry) => String(entry[1]));
    const whole = ['0', 'GREEN card', 'Team Box'];
    // (a letter width that no other test uses: nothing is remembered for it)
    letterWidth = 6.125;
    // nine sizes of the stage, nine fonts - with the font of the zone names, ten
    const sizes = [320, 345, 370, 395, 420, 445, 470, 495, 520];
    const fonts = new Set<string>();
    for (const size of sizes) {
      const picture = painted(sim, LOCKER_ROOM.margin, { size });
      fonts.add(String(named(picture.part(card), '=font')[0][1]));
      assert.deepEqual(measuredIn(picture), whole, `${size}px: a font that was not measured in before`);
    }
    assert.equal(fonts.size, sizes.length);
    // the last one is kept: only the one letter is asked
    assert.deepEqual(measuredIn(painted(sim, LOCKER_ROOM.margin, { size: sizes[sizes.length - 1] })), ['0']);
    // the first one is not kept any more: more than eight fonts came after it, and the kept widths started again
    assert.deepEqual(measuredIn(painted(sim, LOCKER_ROOM.margin, { size: sizes[0] })), whole);
    // ... and from then on it is kept again
    assert.deepEqual(measuredIn(painted(sim, LOCKER_ROOM.margin, { size: sizes[0] })), ['0']);
  } finally {
    letterWidth = kept;
  }
});

// =============================================================================================
// The sensors, the same picture twice, what the tilted view cannot show
// =============================================================================================

test('the sensors are read once for a tilted picture, and not at all while Sensors is off', () => {
  for (const f of FIELDS) {
    const sim = playedMatch(f).sim;
    let reads = 0;
    const counted = changed(sim, { readSensors: () => (reads++, sim.readSensors()) });
    reliefLog(staged(counted, f.margin));
    assert.equal(reads, 1, f.game.id);
    reliefLog(staged(counted, f.margin, { options: { overlays: true, sensors: false, trail: true } }));
    assert.equal(reads, 1, f.game.id);
  }
});

test('the distance of the ultrasonic sensor is kept on the picture by the upright view it is written under - not by the tilted floor', () => {
  // Fire Chief has walls: there the number is moved until all of it is on the stage (keptOnStage in
  // render.ts). The robot looks down the mat, at something near the south wall: the number would
  // hang over the lower edge of the picture. Where that edge is depends on the view the number is
  // written under - and that is the upright one (uprightView), not the tilted floor.
  const sim = matchOn(FIRE_CHIEF).sim;
  const mat = sim.game.mat;
  // (the stage, how sharp its screen is, where the robot stands, how far it sees)
  const moments: Array<[size: number, dpr: number, y: number, cm: number]> = [
    [320, 1, 1050, 30],
    [320, 2, 1300, 8],
    [500, 1, 1200, 15],
    [900, 1.5, 1300, 8],
  ];
  for (const [size, dpr, y, cm] of moments) {
    const where = `${size}px at ${dpr}, the robot at y ${y}, ${cm} cm`;
    const there = changed(sim, { pose: { x: mat.width / 2, y, heading: Math.PI }, readSensors: () => ({ ...sim.readSensors(), ultrasonicCm: cm }) });
    const picture = painted(there, FIRE_CHIEF.margin, { size, dpr });
    const item = picture.item('ultrasonic-label');
    assert.ok(item.kind === 'upright', where);
    assert.ok(item.anchorY > y && item.anchorY < mat.height, `${where}: the beam ends on the mat, south of the robot`);
    const matrix = uprightMatrix(picture.view, item.anchorY, item.z);
    const upright = uprightView(picture.view, item.anchorY, item.z);
    const written = (view: Parameters<typeof drawUltrasonicLabel>[4]): Entry[] => logOf(picture.canvas, (ctx) => drawUltrasonicLabel(ctx, there, item.sensors, item.beam, view));
    // the painter: exactly the calls of the view from above, given the upright view
    assert.deepEqual(picture.part('ultrasonic-label'), wrapped([['setTransform', ...matrix], ...written(upright)]), where);
    // ... and given the tilted view the number would be somewhere else: this moment tells the two apart
    assert.notDeepEqual(written(upright), written(picture.view), `${where}: the two views do not write the number at the same place`);
    // what a student sees: all of the number is on the picture (its middle row, and its letters above and below it) ...
    const text = named(picture.part('ultrasonic-label'), 'fillText')[0];
    assert.equal(text[1], `${cm} cm`, where);
    const row = matrix[3] * Number(text[3]) + matrix[5];
    const letters = 11 * dpr;
    assert.ok(row - letters >= 0 && row + letters <= picture.canvas.height, `${where}: the number is written at row ${row} of ${picture.canvas.height}`);
    // ... beside the end of the beam, where it belongs. (The tilted floor ends higher up on the
    // picture: kept on THAT stage, the number would be pushed up, 15 pixels and more away from the beam.)
    const beamEnd = matrix[3] * item.anchorY + matrix[5];
    assert.ok(Math.abs(row - beamEnd) < 1e-6, `${where}: row ${row}, the beam ends at row ${beamEnd}`);
    const pushed = matrix[3] * Number(named(written(picture.view), 'fillText')[0][3]) + matrix[5];
    assert.ok(row - pushed > 14 * dpr, `${where}: ${pushed} against ${row}`);
  }
});

test('the same moment painted twice is the same picture, call for call', () => {
  for (const f of FIELDS) {
    const match = playedMatch(f);
    // (once before: the widths of the names are remembered from the first picture on)
    reliefLog(staged(match.sim, f.margin, { trail: match.trail }));
    const one = reliefLog(staged(match.sim, f.margin, { trail: match.trail }));
    const two = reliefLog(staged(match.sim, f.margin, { trail: match.trail }));
    assert.ok(one.length > 1000, `${f.game.id}: ${one.length} entries`);
    assert.deepEqual(two, one, f.game.id);
  }
});

test('a scene with painters of its own, or with the ruler on, is not painted tilted: it is painted from above, call for call as drawStage paints it', () => {
  const ruler: Ruler = { points: [{ x: 300, y: 900 }, { x: 300, y: 500 }, { x: 700, y: 500 }], startHeading: null };
  const cases: Array<[name: string, picture: Picture]> = [
    ['an empty set of painters', { painters: {} }],
    ['a painter of the robot', { painters: { robot: () => void drawing.push(['painter:robot']) } }],
    ['painters of everything', { painters: { ground: () => void drawing.push(['painter:ground']), walls: () => void drawing.push(['painter:walls']), body: () => (drawing.push(['painter:body']), true), robot: () => void drawing.push(['painter:robot']) } }],
    ['the ruler', { ruler }],
  ];
  for (const f of [FIRE_CHIEF, LOCKER_ROOM, field(fireRescueGame)]) {
    const match = playedMatch(f);
    for (const [name, picture] of cases) {
      const where = `${f.game.id}, ${name}`;
      const fromAbove = (): Entry[] => {
        const stage = staged(match.sim, f.margin, { ...picture, trail: match.trail });
        return logOf(stage.canvas, (ctx) => drawStage(ctx, stage.scene));
      };
      // (once before: the view from above remembers the numbers of its ruler)
      fromAbove();
      const above = fromAbove();
      const stage = staged(match.sim, f.margin, { ...picture, trail: match.trail });
      const relief = reliefLog(stage);
      assert.deepEqual(relief, above, where);
      // it is the view from above: its own picture of the mat, its blurred shadows, no squeezed floor
      assert.equal(named(relief, MAT_FROM_ABOVE).length, 1, where);
      assert.ok(named(relief, '=shadowBlur').some((entry) => Number(entry[1]) > 0), where);
      const squeezed = floorMatrix(stage.view, 0);
      assert.equal(runsOf(relief, [['setTransform', ...squeezed]]), 0, where);
      if (picture.painters?.robot) assert.equal(named(relief, 'painter:robot').length, 1, where);
    }
    // the same scene without them is painted tilted
    const tilted = staged(match.sim, f.margin, { trail: match.trail });
    const log = reliefLog(tilted);
    assert.equal(named(log, MAT_FROM_ABOVE).length, 0, f.game.id);
    assert.ok(runsOf(log, [['setTransform', ...floorMatrix(tilted.view, 0)]]) >= 3, f.game.id);
  }
});

// =============================================================================================
// Both views on one canvas
// =============================================================================================

/**
 * What the tilted painter does not set for itself and takes as a new canvas has it: no shadow,
 * full strength, no dashes, plain line ends and corners. (`dash` is what setLineDash was given.)
 */
const TAKEN_AS_NEW: Record<string, unknown> = {
  globalAlpha: 1,
  shadowBlur: 0,
  shadowColor: 'rgba(0, 0, 0, 0)',
  shadowOffsetX: 0,
  shadowOffsetY: 0,
  lineCap: 'butt',
  lineJoin: 'miter',
  lineDashOffset: 0,
  globalCompositeOperation: 'source-over',
  filter: 'none',
  dash: '[]',
};
const takenAsNew = (settings: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.keys(TAKEN_AS_NEW).map((key) => [key, settings[key]]));

/** A stand-in canvas that keeps its settings as a real one does: save() puts them away, restore() brings them back. */
interface OneCanvas {
  ctx: CanvasRenderingContext2D;
  /** the settings as they are now (with `dash`, and `transform`: what setTransform was given last) */
  now(): Record<string, unknown>;
  /** how many saves are open */
  open(): number;
  /** how many times restore() was called with no save open */
  strays(): number;
  /** told of every call just before it acts: its name, the settings and the open saves at that moment */
  watch: ((name: string, settings: Record<string, unknown>, open: number) => void) | null;
}

function oneCanvas(canvas: CanvasSize): OneCanvas {
  let settings: Record<string, unknown> = { ...TAKEN_AS_NEW, transform: '[1,0,0,1,0,0]' };
  const stack: Array<Record<string, unknown>> = [];
  let strays = 0;
  const gradient = { addColorStop: () => undefined };
  const one: OneCanvas = {
    ctx: new Proxy({} as Record<string, unknown>, {
      get(_target, key: string) {
        if (key === 'canvas') return canvas;
        if (key in settings) return settings[key];
        return (...args: unknown[]) => {
          one.watch?.(key, { ...settings }, stack.length);
          if (key === 'save') stack.push({ ...settings });
          else if (key === 'restore') {
            const before = stack.pop();
            if (before) settings = before;
            else strays++;
          } else if (key === 'setLineDash') settings.dash = JSON.stringify(args[0]);
          else if (key === 'getLineDash') return JSON.parse(String(settings.dash));
          else if (key === 'setTransform') settings.transform = JSON.stringify(args);
          else if (key === 'measureText') return { width: String(args[0]).length * letterWidth };
          else if (key === 'createLinearGradient' || key === 'createRadialGradient') return gradient;
          else if (key === 'getImageData') return { data: new Uint8ClampedArray(4) };
          return undefined;
        };
      },
      set(_target, key: string, value) {
        settings[key] = value;
        return true;
      },
    }) as unknown as CanvasRenderingContext2D,
    now: () => ({ ...settings }),
    open: () => stack.length,
    strays: () => strays,
    watch: null,
  };
  return one;
}

/** the calls that put paint on the canvas */
const PAINTS = new Set(['fill', 'stroke', 'fillRect', 'strokeRect', 'fillText', 'strokeText', 'drawImage']);

test('both views on ONE canvas, turn by turn: the view from above leaves no shadow, no faintness and no dashes behind, every item of the tilted picture starts from there, and the tilted picture leaves the canvas as it found it', () => {
  const ruler: Ruler = { points: [{ x: 300, y: 900 }, { x: 300, y: 500 }, { x: 700, y: 500 }], startHeading: null };
  let frames = 0;
  for (const f of FIELDS) {
    const match = playedMatch(f);
    // (lit LEDs: seen from above they glow, with a blurred shadow)
    const moment = changed(match.sim, {});
    const lit = { ...moment, world: { ...moment.world, robot: { ...moment.world.robot, leds: moment.world.robot.leds.map(() => ({ r: 255, g: 120, b: 0 })) } } };
    // the ruler is on: the stage paints the view from above. The ruler is off: the tilted view, on the same canvas.
    const above = staged(lit, f.margin, { trail: match.trail, ruler, placing: true, ghost: { ...lit.world.robot.pose, x: lit.world.robot.pose.x + 150 } });
    const tilted = staged(lit, f.margin, { trail: match.trail, placing: true, ghost: { ...lit.world.robot.pose, x: lit.world.robot.pose.x + 150 } });
    const items = reliefList(tilted.scene, tilted.view).items.length;
    const mat = new MatPainter(f.game.mat.vector);
    const one = oneCanvas(tilted.canvas);
    logOf(tilted.canvas, () => {
      for (let turn = 0; turn < 3; turn++) {
        const where = `${f.game.id}, turn ${turn}`;
        // ---- from above
        let blurred = 0;
        one.watch = (name, settings) => void (PAINTS.has(name) && Number(settings.shadowBlur) > 0 && blurred++);
        drawStage(one.ctx, above.scene);
        one.watch = null;
        assert.ok(blurred > 0, `${where}: the view from above does paint with blurred shadows`);
        assert.deepEqual([one.open(), one.strays()], [0, 0], `${where}: from above, every save has its restore`);
        assert.deepEqual(takenAsNew(one.now()), TAKEN_AS_NEW, `${where}: what the view from above leaves behind`);
        const found = one.now();

        // ---- tilted
        let started = 0;
        let paints = 0;
        one.watch = (name, settings, open) => {
          if (name === 'save' && open === 0) {
            started++;
            assert.deepEqual(takenAsNew(settings), TAKEN_AS_NEW, `${where}: item ${started} of the tilted picture starts from a canvas with no shadow, full strength and no dashes`);
          }
          if (!PAINTS.has(name)) return;
          paints++;
          assert.ok(open > 0, `${where}: '${name}' outside a save and its restore`);
          assert.deepEqual([settings.shadowBlur, settings.shadowOffsetX, settings.shadowOffsetY], [0, 0, 0], `${where}: '${name}' with a shadow of the canvas`);
        };
        drawStageRelief(one.ctx, tilted.scene, tilted.view, mat);
        one.watch = null;
        assert.equal(started, items, `${where}: every item of the list between its own save and restore`);
        assert.ok(paints > 100, `${where}: ${paints} paints`);
        assert.deepEqual([one.open(), one.strays()], [0, 0], `${where}: tilted, every save has its restore`);
        assert.deepEqual(one.now(), found, `${where}: the tilted picture leaves every setting as it found it`);
        frames++;
      }
    });
  }
  assert.equal(frames, FIELDS.length * 3);
});

// =============================================================================================
// The look, held fast
// =============================================================================================

/**
 * One fingerprint (sha256) of the whole tilted picture of each of the eight games: its fresh
 * field - a new match that has not started, the robot at the start pose of the game, the start
 * zone shown - with Zones, Sensors and Path on, on a stage of 500 x 500 CSS pixels at one device
 * pixel each. (Fire Rescue Junior: its draw of FIELDS.)
 *
 * The tests above hold the painter to the list, and relief-list.test.ts holds the list to its
 * rules. A fingerprint holds everything else at once: every colour, every width and every corner
 * of what a student sees. It does not say that a picture is right - only that it has changed.
 *
 * A DELIBERATE CHANGE OF THE LOOK MUST UPDATE THESE. A fingerprint that changes means the 3D view
 * of that game is drawn differently. If that was meant, the failed test prints the eight
 * fingerprints as they are now: they replace the ones below. If it was not meant, something has
 * moved that should not have.
 *
 * (The measuring of texts is left out of a fingerprint. The painter keeps the widths it has
 * measured, so a picture measures a name only when no picture before it did: how often it
 * measures depends on the tests that ran before, what it paints does not.)
 */
const RELIEF_PINNED: Record<string, string> = {
  'fire-rescue': 'ded2f16e48b2248308e38572a44e617a6ade8949337b29c61608186a607d31d1',
  'fire-rescue-junior': '8240efe0a03eb4181b1f7677e1624eeb975980e61423058bb3989e341b688c4d',
  'fire-chief': '3f6a07ce09688186214aca068f1ffa7637c1cf7c43db3bb521ef5e196da9cb2c',
  'fire-fighter': '706cf5c0a7d1942390921ba663ea184d071956d33a84324571ae4b8c612e78ec',
  'locker-room': '12291426b284b9311d7770c1c10b59e5a9bbe127cd04afcd9728bac8f5c1ad58',
  'warehouse-sort': 'b6834970396541c34e63f0a1d29f5e1773ba7f7095db9dc9708b135820175918',
  'logistique-intelligente': '870fe7f0a3d8693c5c0885b5f1c56566a5f84e072c6151b34ce1b5f37c47c143',
  'robot-en-fete': 'e1d98fec79de056c1841ef6467376a8c608bf601140b25ff1f3dc90237b0d67d',
};

const sha256 = (log: Entry[]): string => createHash('sha256').update(JSON.stringify(log)).digest('hex');

/** The tilted picture of the fresh field of a game, as its fingerprint takes it. */
function freshPicture(f: Field): Entry[] {
  const match = matchOn(f);
  return unmeasured(reliefLog(staged(match.sim, f.margin, { placing: true, trail: match.trail })));
}

test('the look of the 3D view, held fast: one fingerprint of the tilted picture of each game - a deliberate change of the look updates them', () => {
  const prints: Record<string, string> = {};
  for (const f of FIELDS) {
    const log = freshPicture(f);
    // a whole tilted picture: its own copy of the mat, names written, more than a thousand calls and settings
    assert.equal(named(log, MAT_FROM_ABOVE).length, 0, f.game.id);
    assert.ok(named(log, 'kept:=width').length >= 1 && named(log, 'fillText').length >= 3 && log.length > 1000, `${f.game.id}: ${log.length} entries`);
    prints[f.game.id] = sha256(log);
    // the same field painted once more is the same picture: nothing in it comes from a clock, from chance or from the picture before
    assert.equal(sha256(freshPicture(f)), prints[f.game.id], f.game.id);
  }
  // eight games, eight pictures
  assert.equal(new Set(Object.values(prints)).size, FIELDS.length);
  assert.deepEqual(prints, RELIEF_PINNED);
});

// =============================================================================================
// The file itself
// =============================================================================================

test('relief-paint.ts sets no shadow, reads no sensor, and has no clock and no chance in it', () => {
  const source = readFileSync(fileURLToPath(new URL('./relief-paint.ts', import.meta.url)), 'utf8');
  // (the code only: the comments may speak of shadows)
  const code = source.replace(/\/\*[^]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  assert.ok(code.length > 3000);
  for (const word of [/shadowBlur/, /shadowColor/, /shadowOffset/, /readSensors/, /Math\.random/, /Date\b/, /performance\b/, /requestAnimationFrame/, /\bdocument\b/, /\bwindow\b/]) {
    assert.ok(!word.test(code), `relief-paint.ts has ${word}`);
  }
  // one way in, and the list is asked once in it
  assert.deepEqual([...code.matchAll(/export function (\w+)/g)].map((found) => found[1]), ['drawStageRelief']);
  assert.equal([...code.matchAll(/reliefList\(/g)].length, 1);
});
