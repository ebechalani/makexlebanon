/**
 * The arithmetic of the tilted 3D view (./relief.ts), and the one decision of ./stage-view.ts
 * that belongs to it (showsRelief).
 *
 *   - where the mat sits: the same columns as from above, a depth of whole pixels, centred in the
 *     height it frees, and nothing that stands on the field cut off at the top of the canvas;
 *   - the way to the screen and back, and the transforms that lay a drawing flat or keep it upright;
 *   - the solids: exactly the boxes of the engine;
 *   - the painting order: the facts it rests on, checked on tables; what decides between two
 *     things in one room, step by step; the rings that no order can solve, and what is painted
 *     first then; and the whole rule on moments made by the real engine, dot by dot;
 *   - side faces, shadows, and the pointer on the robot;
 *   - the README: the numbers its section on this view gives are the numbers of relief.ts, and
 *     the view it says a first visit shows is the one the screen starts with.
 *
 * Everything here is seeded: no clock and no unseeded chance. The worlds are the games' own, the
 * robot is driven by small scripts through the engine - no example program is opened.
 *
 * Run with:  npx tsx --test src/simulator/ui/relief.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TABLE_MARGIN, createEngineSimulation } from '../core/engine';
import { localRectToOBB, makeRng, obbCorners, pointInOBB, type Vec2 } from '../core/geometry';
import type { RobotIO } from '../core/io';
import { liftAngleForHeight, robotShapesAt, wheelDegreesForDistance, wheelDegreesForTurn } from '../core/robot';
import { forever, makeBody, scripted } from '../core/test-helpers';
import type { Body, FixedWall, Game, Pose, Simulation, World } from '../core/types';
import { fireChiefGame } from '../fire-chief/game';
import { fireFighterGame } from '../fire-fighter/game';
import { fireRescueJuniorGame } from '../fire-rescue-junior/game';
import { fireRescueGame } from '../fire-rescue/game';
import { lockerRoomGame } from '../locker-room/game';
import { logistiqueGame } from '../logistique-intelligente/game';
import { robotEnFeteGame } from '../robot-en-fete/game';
import { warehouseSortGame } from '../warehouse-sort/game';
import {
  CHASSIS_CORNER,
  CHASSIS_CORNER_STEPS,
  DEPTH,
  EDGE_WITHIN,
  FLAME_EDGE,
  KERB_HEIGHT,
  LEVEL,
  LIGHT,
  RELIEF_TILT_DEG,
  RISE,
  SEE_THROUGH_FROM,
  TALL_WALL_SHADOW,
  TOUCH,
  chordAt,
  convexHull,
  fitRelief,
  flameHeight,
  floorMatrix,
  overlapDepth,
  paintedFirst,
  paintingOrder,
  prismOf,
  project,
  reliefHeadroom,
  reliefRobotHit,
  reliefToMat,
  roundedBox,
  shadowHull,
  sideFaces,
  solidsOf,
  uprightMatrix,
  uprightView,
  wallLook,
  type Matrix,
  type Prism,
  type ReliefView,
  type Solid,
} from './relief';
import { FIRE_KIND, FLAME_SIGN_MIN_PIXELS, PROP_MIN_PIXELS, STAGE_MARGIN, WALL_MIN_PIXELS, fitView, propBox, robotHit, robotHull, viewToMat, wallDrawBox, type StageView } from './render';
import { showsRelief } from './stage-view';

// =============================================================================================
// The fields
// =============================================================================================

/** The eight games of the general screen, each with the strip of table its screen shows round the mat (mm). */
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
const FIRE_CHIEF = fireChiefGame as Game<unknown>;

/** The field of a game before its match begins (left out: its first setup, the robot at its start pose). */
const fieldOf = (game: Game<unknown>, scenario: unknown = game.defaultScenario(), startPose?: Pose): Simulation<unknown> =>
  createEngineSimulation({ game, scenario, program: {}, startPose }, scripted(forever).factory);

/** Stages: width and height in CSS pixels, device pixels per CSS pixel. A phone, a laptop, a large screen; sharp screens; the enlarged stage of a wide window. */
const STAGES: Array<[width: number, height: number, dpr: number]> = [
  [320, 320, 1],
  [500, 500, 1],
  [900, 900, 1],
  [390, 390, 3],
  [500, 500, 1.5],
  [960, 640, 2],
];
/** The three sizes the stage is checked at throughout: a small phone, the usual screen, a large one. */
const SIZES = [320, 500, 900];

const topView = (game: Game<unknown>, margin: number, width: number, height = width, dpr = 1): StageView => fitView(width, height, game.mat.width, game.mat.height, dpr, margin);
const whole = (value: number): boolean => Math.abs(value - Math.round(value)) < 1e-9;
const close = (actual: number, expected: number, eps: number, what: string): void => assert.ok(Math.abs(actual - expected) <= eps, `${what}: ${actual} is not within ${eps} of ${expected}`);

/** Where a transform puts a point given in millimetres on the mat: in device pixels. */
const through = (m: Matrix, x: number, y: number): Vec2 => ({ x: m[0] * x + m[2] * y + m[4], y: m[1] * x + m[3] * y + m[5] });

// =============================================================================================
// The numbers
// =============================================================================================

test('the numbers of the view: tilted by 60 degrees, panes above 100 mm, a kerb of 20 mm', () => {
  assert.equal(RELIEF_TILT_DEG, 60);
  close(DEPTH, Math.sqrt(3) / 2, 1e-12, 'a row of the mat takes 87 % of its depth');
  close(RISE, 0.5, 1e-12, 'a thing rises by half its height');
  assert.equal(SEE_THROUGH_FROM, 100);
  assert.equal(KERB_HEIGHT, 20);
  assert.equal(EDGE_WITHIN, 60);
  assert.equal(TALL_WALL_SHADOW, 60);
  assert.deepEqual(LIGHT, { x: 0.3, y: 0.22 });
  assert.equal(TOUCH, 1.5);
  assert.equal(LEVEL, 0.5);
  // the flame of a fire: the sizes of the view from above (90 mm, never less than 24 pixels)
  assert.equal(flameHeight(1), 90);
  assert.equal(flameHeight(0.1), FLAME_SIGN_MIN_PIXELS);
});

/** A file of the website as text (`path`: from this folder). */
const fileText = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

test('the README says the numbers the view has: the tilt, the height above which a wall is see-through, the height of the kerb - and which view a first visit shows', () => {
  const readme = fileText('../../../README.md');
  const from = readme.indexOf('\n### The 3D view (tilted relief)\n');
  assert.ok(from >= 0, 'the README has the section "The 3D view (tilted relief)"');
  assert.equal(readme.indexOf('\n### The 3D view (tilted relief)\n', from + 1), -1, 'once');
  // the section: up to the next heading, its line breaks taken out
  const section = readme.slice(from, readme.indexOf('\n### ', from + 1)).replace(/\s+/g, ' ');
  assert.ok(section.length > 3000 && section.length < 20000, `${section.length} letters`);

  /** The number the section gives where `pattern` matches - it must say it once. */
  const said = (pattern: RegExp, what: string): number => {
    const found = [...section.matchAll(new RegExp(pattern.source, 'g'))];
    assert.equal(found.length, 1, `the section gives ${what} once (${pattern.source})`);
    return Number(found[0][1]);
  };
  assert.equal(said(/tilted to \*\*(\d+) degrees\*\*/, 'the tilt'), RELIEF_TILT_DEG);
  assert.equal(said(/A wall taller than \*\*(\d+) mm\*\*/, 'the height above which a wall is see-through'), SEE_THROUGH_FROM);
  assert.equal(said(/a kerb \*\*(\d+) mm\*\* high/, 'the height of the kerb'), KERB_HEIGHT);
  // the same height said from below, what follows from the tilt, and the shadow of a tall wall
  assert.equal(said(/A wall up to (\d+) mm high is a solid box/, 'the height up to which a wall is a solid box'), SEE_THROUGH_FROM);
  assert.equal(said(/takes \*\*(\d+) %\*\* of its real depth/, 'the depth of a row of the mat'), Math.round(DEPTH * 100));
  assert.equal(said(/the shadow of a wall \*\*(\d+) mm\*\* high/, 'the shadow of a tall wall'), TALL_WALL_SHADOW);
  assert.ok(section.includes('a thing rises by half of its real height'));
  close(RISE, 0.5, 1e-12, 'half');

  // which view a first visit shows: the sentence and the one constant say the same
  const constant = /export const DEFAULT_VIEW: StageOptions = \{[^}]*\brelief: (true|false) \};/.exec(fileText('./SimulatorApp.tsx'));
  assert.ok(constant, 'DEFAULT_VIEW is in SimulatorApp.tsx, where the section says it is');
  const first = /A first visit shows \*\*(the view from above|the 3D view)\*\*\. One constant decides that: `DEFAULT_VIEW` in `src\/simulator\/ui\/SimulatorApp\.tsx`/.exec(section);
  assert.ok(first, 'the section says which view a first visit shows, and where that is decided');
  assert.equal(first[1], constant[1] === 'true' ? 'the 3D view' : 'the view from above', 'the sentence "A first visit shows ..." says what DEFAULT_VIEW.relief says');

  // the files and the names the section sends a reader to are there
  for (const file of ['relief.ts', 'relief-list.ts', 'relief-paint.ts', 'relief.test.ts', 'relief-list.test.ts', 'relief-paint.test.ts', 'relief-stage.test.ts', 'render-baseline.test.ts', 'stage-view.ts', 'StageCanvas.tsx', 'text/en.tsx', 'text/fr-screen.tsx', 'text/fr-stage.tsx']) {
    assert.ok(section.includes(`\`${file}\``) || section.includes(`\`src/simulator/ui/${file}\``), `the section names ${file}`);
    assert.ok(fileText(`./${file}`).length > 0, file);
  }
  const relief = fileText('./relief.ts');
  for (const name of ['RELIEF_TILT_DEG', 'SEE_THROUGH_FROM', 'KERB_HEIGHT', 'TALL_WALL_SHADOW', 'LIGHT']) {
    assert.ok(section.includes(`\`${name}\``), name);
    assert.match(relief, new RegExp(`^export const ${name}\\b`, 'm'), name);
  }
  assert.ok(section.includes('`showsRelief` in `src/simulator/ui/stage-view.ts`'));
  assert.match(fileText('./stage-view.ts'), /^export function showsRelief\(/m);
});

// =============================================================================================
// Where the mat sits
// =============================================================================================

test('the tilted view keeps the canvas, the scale and the left edge of the view from above: a thing keeps its column', () => {
  for (const [game, margin] of GAMES) {
    for (const [width, height, dpr] of STAGES) {
      const top = topView(game, margin, width, height, dpr);
      const view = fitRelief(top, game.mat.height);
      const where = `${game.id} at ${width}x${height}, ${dpr}x`;
      for (const key of ['cssWidth', 'cssHeight', 'dpr', 'scale', 'originX'] as const) assert.equal(view[key], top[key], `${where}: ${key}`);
      assert.equal(view.rise, RISE, where);
      // wherever a point is on the mat and however high: the column it has from above
      for (const x of [-margin, 0, 137.5, game.mat.width / 2, game.mat.width]) {
        for (const y of [0, 411, game.mat.height]) {
          for (const z of [0, 90, 250]) assert.equal(project(view, x, y, z).x, top.originX + top.scale * x, where);
        }
      }
      // and a pixel means the same column of the mat in both views
      for (const cssX of [0, 17.5, width / 2, width]) assert.equal(reliefToMat(view, cssX, 40).x, viewToMat(top, cssX, 40).x, where);
    }
  }
});

test('the depth of the tilted mat is a whole number of device pixels, and so is the row of its far edge', () => {
  for (const [game, margin] of GAMES) {
    for (const [width, height, dpr] of STAGES) {
      const top = topView(game, margin, width, height, dpr);
      const view = fitRelief(top, game.mat.height);
      const where = `${game.id} at ${width}x${height}, ${dpr}x`;
      const devicePerMm = view.scale * view.dpr;
      const depthPixels = view.depth * game.mat.height * devicePerMm;
      assert.ok(whole(depthPixels), `${where}: ${depthPixels} device pixels deep`);
      assert.equal(Math.round(depthPixels), Math.round(game.mat.height * devicePerMm * DEPTH), where);
      // (so the depth is 0.866 to within half a device pixel over the whole mat)
      assert.ok(Math.abs(view.depth - DEPTH) * game.mat.height * devicePerMm <= 0.5 + 1e-9, where);
      assert.ok(whole(view.originY * view.dpr), `${where}: the far edge is on device row ${view.originY * view.dpr}`);
      // the four corners of the mat land on whole device pixels: its kept picture is copied pixel for pixel ...
      const m = floorMatrix(view, 0);
      for (const [x, y] of [[0, 0], [game.mat.width, game.mat.height]]) {
        const corner = through(m, x, y);
        assert.ok(whole(corner.x) && whole(corner.y), `${where}: corner (${x}, ${y}) at ${corner.x}, ${corner.y}`);
      }
      // ... and that picture is kept exactly this deep (the size MatPainter.paint works out from the depth)
      assert.equal(Math.round(game.mat.height * view.scale * view.dpr * view.depth), Math.round(depthPixels), where);
    }
  }
});

test('the tilted mat is centred in the height it frees: as much table above it as below it', () => {
  for (const [game, margin] of GAMES) {
    for (const [width, height, dpr] of STAGES) {
      const top = topView(game, margin, width, height, dpr);
      const view = fitRelief(top, game.mat.height);
      const where = `${game.id} at ${width}x${height}, ${dpr}x`;
      const devicePerMm = view.scale * view.dpr;
      // in device pixels: how far the far edge moved down, and how far the near edge moved up
      const above = (view.originY - top.originY) * dpr;
      const below = (top.originY + game.mat.height * top.scale - (view.originY + game.mat.height * view.scale * view.depth)) * dpr;
      const freed = game.mat.height * devicePerMm * (1 - view.depth);
      assert.ok(above > 0 && below > 0, where);
      close(above + below, freed, 1e-6, `${where}: the two bands are the freed height`);
      assert.ok(Math.abs(above - below) <= 1 + 1e-6, `${where}: ${above} device pixels above, ${below} below`);
      // (about 6.7 % of the mat's depth on each side)
      close(above / (game.mat.height * devicePerMm), (1 - DEPTH) / 2, 0.01, where);
    }
  }
});

/** The highest pixel of the flame that stands on a fire (CSS pixels down from the top of the canvas; negative = cut off). */
function flameTip(view: ReliefView, fire: Body): number {
  return project(view, fire.x, fire.y, fire.z + fire.h).y - flameHeight(view.scale) - FLAME_EDGE / 2;
}

test('the guard: where the flame of Fire Chief would pass the top of the canvas, the mat is moved down by exactly the missing pixels', () => {
  const sim = fieldOf(FIRE_CHIEF);
  const fire = sim.world.bodies.find((body) => body.kind === FIRE_KIND);
  assert.ok(fire, 'the field has its fire');
  const mat = FIRE_CHIEF.mat;

  // on a small phone the fire in the far corner is taller than the band above the mat
  const top = topView(FIRE_CHIEF, STAGE_MARGIN, 320);
  const centred = fitRelief(top, mat.height);
  const guarded = fitRelief(top, mat.height, sim);
  assert.equal(centred.originY, 30);
  assert.ok(flameTip(centred, fire) < 0, `centred, the flame is cut off (${flameTip(centred, fire)})`);
  assert.equal(guarded.originY, 33);
  assert.ok(flameTip(guarded, fire) >= 0);
  // nothing else of the view changes
  assert.deepEqual({ ...guarded, originY: 0 }, { ...centred, originY: 0 });
  // the missing pixels, rounded up to a whole device pixel - and not one more
  for (const dpr of [1, 2, 3]) {
    const sharp = topView(FIRE_CHIEF, STAGE_MARGIN, 320, 320, dpr);
    const needed = reliefHeadroom(sim, fitRelief(sharp, mat.height));
    const view = fitRelief(sharp, mat.height, sim);
    assert.ok(whole(view.originY * dpr), `${dpr}x`);
    assert.ok(view.originY >= needed - 1e-9 && view.originY - needed < 1 / dpr + 1e-9, `${dpr}x: ${view.originY} for ${needed}`);
  }

  // where there is room the mat stays in the middle: the usual screen, a large one
  for (const size of [500, 900]) {
    const roomy = topView(FIRE_CHIEF, STAGE_MARGIN, size);
    assert.deepEqual(fitRelief(roomy, mat.height, sim), fitRelief(roomy, mat.height), `${size}px`);
  }
});

test('the guard: in no setup of Fire Chief does the flame pass the top of the canvas, at 320, 500 and 900 px', () => {
  const random = makeRng(20261221);
  let setups = 0;
  let helped = 0;
  const spots = new Set<string>();
  for (let k = 0; k < 40; k++) {
    const sim = fieldOf(FIRE_CHIEF, k === 0 ? FIRE_CHIEF.defaultScenario() : FIRE_CHIEF.randomScenario(random));
    const fire = sim.world.bodies.find((body) => body.kind === FIRE_KIND);
    assert.ok(fire);
    spots.add(`${Math.round(fire.x)},${Math.round(fire.y)}`);
    for (const size of SIZES) {
      for (const dpr of [1, 2]) {
        const top = topView(FIRE_CHIEF, STAGE_MARGIN, size, size, dpr);
        const view = fitRelief(top, FIRE_CHIEF.mat.height, sim);
        setups++;
        assert.ok(flameTip(view, fire) >= -1e-9, `setup ${k}, fire at ${fire.x.toFixed(0)}, ${fire.y.toFixed(0)}, ${size}px ${dpr}x: the tip of the flame is at ${flameTip(view, fire)}`);
        if (flameTip(fitRelief(top, FIRE_CHIEF.mat.height), fire) < 0) helped++;
      }
    }
  }
  assert.equal(setups, 240);
  // (the fire stands in several places, and without the guard some of these pictures would cut the flame)
  assert.ok(spots.size >= 4, `${spots.size} places of the fire`);
  assert.ok(helped > 0 && helped < setups, `the guard was needed in ${helped} of ${setups}`);
});

test('the guard: nothing that stands on a field at the start of a match is cut off at the top, in any of the eight games', () => {
  for (const [game, margin] of GAMES) {
    const sim = fieldOf(game);
    for (const [width, height, dpr] of STAGES) {
      const view = fitRelief(topView(game, margin, width, height, dpr), game.mat.height, sim);
      const where = `${game.id} at ${width}x${height}, ${dpr}x`;
      for (const solid of solidsOf(sim, view)) {
        for (const p of solid.draw) assert.ok(project(view, p.x, p.y, solid.z1).y >= -1e-9, `${where}: the top of ${solid.key}`);
      }
      // (only Fire Chief needs the guard, and only on a small stage)
      if (game !== FIRE_CHIEF) assert.deepEqual(view, fitRelief(topView(game, margin, width, height, dpr), game.mat.height), where);
    }
  }
});

test('the guard counts what stands on the field when a match begins, not where things are now: the mat does not move during a match', () => {
  const mat = { width: 1000, height: 1000 };
  const top = fitView(300, 300, mat.width, mat.height, 1, 45);
  const centred = fitRelief(top, mat.height);
  const robot = fieldOf(fireRescueGame as Game<unknown>).world.robot;
  const worldOf = (bodies: Body[], walls: FixedWall[] = []): { world: World } => ({ world: { time: 0, tick: 0, robot, bodies, walls } });

  // a tower of 410 mm whose place is at the far edge: it needs more than the band above the mat
  const tower = makeBody({ id: 'tower', x: 500, y: 40, w: 80, l: 80, h: 410 });
  const needed = reliefHeadroom(worldOf([tower]), centred);
  close(needed, centred.scale * centred.rise * 410, 1e-9, 'its far top edge, above the far edge of the mat');
  assert.deepEqual([centred.scale, centred.originY, Math.ceil(needed)], [0.275, 32, 57]);
  const guarded = fitRelief(top, mat.height, worldOf([tower]));
  assert.equal(guarded.originY, 57);
  for (const p of obbCorners(tower)) assert.ok(project(guarded, p.x, p.y, 410).y >= 0);
  // (a need that is a whole pixel but for the last digits of the arithmetic does not cost one more row: 400 mm need 55 pixels)
  const round = worldOf([makeBody({ id: 'tower', x: 500, y: 40, w: 80, l: 80, h: 400 })]);
  assert.ok(reliefHeadroom(round, centred) > 55 && reliefHeadroom(round, centred) < 55 + 1e-9);
  assert.equal(fitRelief(top, mat.height, round).originY, 55);

  // pushed into the middle of the field during the match: it still counts where the referee puts it back
  const pushed: Body = { ...tower, x: 500, y: 600 };
  assert.deepEqual(fitRelief(top, mat.height, worldOf([pushed])), guarded);
  // ... and a thing whose place is in the middle does not count when it is carried to the far edge
  const carried: Body = { ...makeBody({ id: 'cube', x: 500, y: 600, w: 80, l: 80, h: 410 }), y: 40 };
  assert.deepEqual(fitRelief(top, mat.height, worldOf([carried])), centred);
  // a thing that begins on a tower counts with the height it stands at
  const rider = makeBody({ id: 'bucket', x: 500, y: 40, w: 60, l: 60, h: 100, z: 300, restingOn: 'tower' });
  assert.equal(reliefHeadroom(worldOf([rider]), centred), centred.scale * (centred.rise * 400 - centred.depth * 10));

  // a wall counts with the box it is drawn with (a thin one is drawn thicker), a fire with its flame and the flame's white edge
  const wall: FixedWall = { id: 'wall:far', label: 'far', x: 500, y: -1.5, angle: 0, w: 1006, l: 3, h: 300, fill: '#c9a26b' };
  const thick = WALL_MIN_PIXELS / centred.scale;
  close(reliefHeadroom(worldOf([], [wall]), centred), centred.scale * (centred.rise * 300 + centred.depth * (1.5 + thick / 2)), 1e-9, 'the wall');
  const fire = makeBody({ id: 'fire', kind: FIRE_KIND, x: 500, y: 30, w: 60, l: 20, h: 120 });
  close(reliefHeadroom(worldOf([fire]), centred), centred.scale * (centred.rise * 120 - centred.depth * 30) + flameHeight(centred.scale) + FLAME_EDGE / 2, 1e-9, 'the fire');
  // an empty field needs nothing
  assert.equal(reliefHeadroom(worldOf([]), centred), 0);
  assert.deepEqual(fitRelief(top, mat.height, worldOf([])), centred);
});

/** The least height (mm) that fits above the far edge of the mat at 320, 500 and 900 px, measured once for each game. */
const ROOM_AT_THE_FAR_EDGE: Record<string, number> = {
  'fire-rescue': 257,
  'fire-rescue-junior': 257,
  'fire-chief': 293,
  'fire-fighter': 370,
  'locker-room': 366,
  'warehouse-sort': 366,
  'logistique-intelligente': 364,
  'robot-en-fete': 366,
};

test('headroom: in every game the band above the mat holds a quarter of a metre at the far edge - more than the tallest thing of its field', () => {
  /** What must fit in every game (mm): well above everything a field has, with room for a stack. */
  const MUST_FIT = 250;
  assert.deepEqual(Object.keys(ROOM_AT_THE_FAR_EDGE), GAMES.map(([game]) => game.id));
  for (const [game, margin] of GAMES) {
    const sim = fieldOf(game);
    const config = sim.robotConfig;
    const room = ROOM_AT_THE_FAR_EDGE[game.id];
    for (const size of SIZES) {
      const view = fitRelief(topView(game, margin, size), game.mat.height, sim);
      // a point right at the far edge, this high, is at the top row of the canvas
      const fits = view.originY / (view.scale * view.rise);
      assert.ok(fits >= room, `${game.id} at ${size}px: ${fits.toFixed(1)} mm fit above the far edge`);
      close(project(view, 0, 0, fits).y, 0, 1e-9, game.id);
    }
    // what this field has: its walls, the robot with what the referee puts on it, and each thing as high as the claw lifts it
    const lifted = config.gripper.enabled ? config.gripper.liftUpHeight : 0;
    const tops = [
      config.chassisHeight,
      ...(sim.world.walls ?? []).map((wall) => wall.h),
      ...sim.world.bodies.map((body) => (body.grippable ? Math.max(body.z, lifted) : body.z) + body.h),
      ...(sim.world.props ?? []).map((prop) => prop.z + prop.h),
    ];
    assert.ok(Math.max(...tops) >= config.chassisHeight && Math.max(...tops) <= 170, `${game.id}: the tallest thing is ${Math.max(...tops)} mm`);
    assert.ok(room >= MUST_FIT, `${game.id}: ${room} mm of room`);
  }
});

// =============================================================================================
// To the screen and back
// =============================================================================================

test('to the screen and back: reliefToMat undoes project at every height', () => {
  for (const [game, margin] of GAMES) {
    for (const [width, height, dpr] of STAGES) {
      const view = fitRelief(topView(game, margin, width, height, dpr), game.mat.height, fieldOf(game));
      for (const x of [-80, 0, 333.3, game.mat.width]) {
        for (const y of [-80, 0, 618.2, game.mat.height]) {
          for (const z of [0, 20, 90, 215]) {
            const pixel = project(view, x, y, z);
            const back = reliefToMat(view, pixel.x, pixel.y, z);
            close(back.x, x, 1e-9, `${game.id}: x`);
            close(back.y, y, 1e-9, `${game.id}: y`);
          }
          // with no height given a pixel means the floor
          const onFloor = project(view, x, y);
          assert.deepEqual(reliefToMat(view, onFloor.x, onFloor.y), reliefToMat(view, onFloor.x, onFloor.y, 0));
        }
      }
      // and the other way round, from a pixel
      for (const [cssX, cssY] of [[0, 0], [width / 3, height / 2], [width, height]]) {
        for (const z of [0, 90]) {
          const point = reliefToMat(view, cssX, cssY, z);
          const pixel = project(view, point.x, point.y, z);
          close(pixel.x, cssX, 1e-9, game.id);
          close(pixel.y, cssY, 1e-9, game.id);
        }
      }
    }
  }
});

test('a row of the mat takes 87 % of its depth, and a thing rises by half its height', () => {
  const [game, margin] = GAMES[0];
  const view = fitRelief(topView(game, margin, 500), game.mat.height);
  const foot = project(view, 300, 400, 0);
  // 100 mm down the mat: 86.6 mm on the screen; 100 mm up: 50 mm on the screen
  close((project(view, 300, 500, 0).y - foot.y) / view.scale, 100 * DEPTH, 0.1, 'down the mat');
  close((foot.y - project(view, 300, 400, 100).y) / view.scale, 50, 1e-9, 'up');
  // the far edge of the mat is the row originY; the near edge is the depth of the mat below it
  assert.equal(project(view, 0, 0).y, view.originY);
  close(project(view, 0, game.mat.height).y, view.originY + game.mat.height * view.scale * view.depth, 1e-9, 'the near edge');
});

test('floorMatrix: what a painter draws in millimetres on the mat lies flat at height z', () => {
  for (const [game, margin] of [GAMES[0], GAMES[2], GAMES[6]]) {
    for (const [width, height, dpr] of STAGES) {
      const view = fitRelief(topView(game, margin, width, height, dpr), game.mat.height, fieldOf(game));
      for (const z of [0, 50, 90]) {
        const m = floorMatrix(view, z);
        // no turn and no lean: a rectangle on the mat stays a rectangle
        assert.equal(m[1], 0);
        assert.equal(m[2], 0);
        assert.equal(m[0], view.scale * view.dpr);
        assert.equal(m[3], view.scale * view.dpr * view.depth);
        for (const [x, y] of [[0, 0], [250, 800], [game.mat.width, game.mat.height]]) {
          const pixel = project(view, x, y, z);
          const drawn = through(m, x, y);
          close(drawn.x, pixel.x * dpr, 1e-9, `${game.id}: x`);
          close(drawn.y, pixel.y * dpr, 1e-9, `${game.id}: y`);
        }
      }
      // (height left out: the floor)
      assert.deepEqual(floorMatrix(view), floorMatrix(view, 0));
    }
  }
});

test('uprightView: a view with one scale that agrees with the tilted view on one row of the mat', () => {
  const [game, margin] = GAMES[2];
  for (const [width, height, dpr] of STAGES) {
    const view = fitRelief(topView(game, margin, width, height, dpr), game.mat.height, fieldOf(game));
    for (const anchorY of [0, 421.5, game.mat.height]) {
      for (const z of [0, 90]) {
        const upright = uprightView(view, anchorY, z);
        // a view from above like any other: the same canvas, the same scale, the same columns
        assert.deepEqual({ ...upright, originY: 0 }, { cssWidth: width, cssHeight: height, dpr, scale: view.scale, originX: view.originX, originY: 0 });
        const m = uprightMatrix(view, anchorY, z);
        assert.deepEqual(m, [view.scale * dpr, 0, 0, view.scale * dpr, upright.originX * dpr, upright.originY * dpr]);
        // on the row it is anchored to, it draws where the tilted view does
        for (const x of [0, 300, game.mat.width]) {
          const flat = through(floorMatrix(view, z), x, anchorY);
          const up = through(m, x, anchorY);
          close(up.x, flat.x, 1e-9, 'x');
          close(up.y, flat.y, 1e-9, 'y');
          // ... and what the view from above answers for that pixel is that point
          const point = viewToMat(upright, flat.x / dpr, flat.y / dpr);
          close(point.x, x, 1e-9, 'x back');
          close(point.y, anchorY, 1e-9, 'y back');
        }
        // letters are not squeezed: 10 mm are as many pixels down as across
        const a = through(m, 100, anchorY);
        const b = through(m, 110, anchorY + 10);
        close(b.x - a.x, b.y - a.y, 1e-9, 'one scale');
      }
    }
  }
});

// =============================================================================================
// The solids
// =============================================================================================

test("solidsOf: exactly the engine's shapes - true wall boxes, game elements, chassis, two fingers, the referee's things - and no arm", () => {
  for (const [game, margin] of GAMES) {
    const sim = fieldOf(game);
    const { world, robotConfig: config } = sim;
    const view = topView(game, margin, 500);
    const solids = solidsOf(sim, view);
    const walls = world.walls ?? [];
    const props = world.props ?? [];
    const robotParts = config.gripper.enabled ? 3 : 1;
    assert.equal(solids.length, walls.length + world.bodies.length + robotParts + props.length, game.id);
    assert.equal(new Set(solids.map((s) => s.key)).size, solids.length, `${game.id}: every key once`);
    const byKey = new Map(solids.map((s) => [s.key, s]));
    const solid = (key: string): Solid => {
      const found = byKey.get(key);
      assert.ok(found, `${game.id}: ${key}`);
      return found;
    };

    for (const wall of walls) {
      const s = solid(`wall:${wall.id}`);
      assert.equal(s.rank, 0);
      assert.deepEqual(s.pts, obbCorners(wall), `${wall.id}: the box of the engine, not the thicker one it is drawn with`);
      assert.deepEqual(s.draw, obbCorners(wallDrawBox(wall, WALL_MIN_PIXELS / view.scale)));
      assert.equal(s.z0, 0);
      assert.ok(s.what.type === 'wall' && s.what.wall === wall);
      assert.equal(s.z1, s.what.look === 'kerb' ? KERB_HEIGHT : wall.h);
    }
    for (const body of world.bodies) {
      const s = solid(`body:${body.id}`);
      assert.equal(s.rank, 1);
      assert.deepEqual(s.pts, obbCorners(body));
      assert.equal(s.draw, s.pts, 'drawn as it is');
      assert.deepEqual([s.z0, s.z1], [body.z, body.z + body.h]);
      assert.ok(s.what.type === 'body' && s.what.body === body);
    }
    const shapes = robotShapesAt(config, world.robot.pose, world.robot.gripper.gap);
    assert.equal(shapes.length, robotParts);
    const chassis = solid('robot:chassis');
    assert.deepEqual(chassis.pts, obbCorners(shapes[0]));
    assert.deepEqual([chassis.rank, chassis.z0, chassis.z1], [2, 0, config.chassisHeight]);
    assert.deepEqual(chassis.what, { type: 'chassis' });
    // (the chassis is drawn with round corners; its order is that of the true rectangle)
    assert.equal(chassis.draw.length, 16);
    const robotKeys = solids.filter((s) => s.rank === 2).map((s) => s.key);
    if (config.gripper.enabled) {
      assert.deepEqual(robotKeys, ['robot:chassis', 'robot:finger-left', 'robot:finger-right'], `${game.id}: no solid for the arm`);
      const under = world.robot.gripper.height;
      for (const [key, shape, side] of [['robot:finger-left', shapes[1], -1], ['robot:finger-right', shapes[2], 1]] as const) {
        const s = solid(key);
        assert.deepEqual(s.pts, obbCorners(shape));
        assert.deepEqual([s.z0, s.z1], [under, under + config.gripper.fingerHeight]);
        assert.deepEqual(s.what, { type: 'finger', side });
      }
    } else {
      assert.deepEqual(robotKeys, ['robot:chassis'], game.id);
    }
    for (const prop of props) {
      const s = solid(`prop:${prop.id}`);
      assert.equal(s.rank, 3);
      const box = propBox(prop, world.robot.pose);
      assert.deepEqual(s.pts, obbCorners(box));
      assert.deepEqual([s.z0, s.z1], [prop.z, prop.z + prop.h]);
      assert.ok(s.what.type === 'prop' && s.what.prop === prop && s.what.thin === false);
      assert.deepEqual(s.what.box, box);
      assert.deepEqual(s.draw, s.pts);
    }
    // each solid knows the columns and the middle row of its footprint
    for (const s of solids) {
      assert.equal(s.x0, Math.min(...s.pts.map((p) => p.x)));
      assert.equal(s.x1, Math.max(...s.pts.map((p) => p.x)));
      assert.equal(s.cy, (Math.min(...s.pts.map((p) => p.y)) + Math.max(...s.pts.map((p) => p.y))) / 2);
    }
  }
  // the fields have what this test is about
  assert.equal((fieldOf(FIRE_CHIEF).world.walls ?? []).length, 17);
  assert.equal((fieldOf(lockerRoomGame as Game<unknown>).world.props ?? []).length, 1);
  assert.equal((fieldOf(fireFighterGame as Game<unknown>).world.props ?? []).length, 5);
});

test('solidsOf: what is thinner than a few screen pixels is drawn thicker, round its true place', () => {
  // the walls of Fire Chief are 3 mm thick: on a phone that is less than one pixel
  const sim = fieldOf(FIRE_CHIEF);
  for (const size of SIZES) {
    const view = topView(FIRE_CHIEF, STAGE_MARGIN, size);
    for (const s of solidsOf(sim, view)) {
      if (s.what.type !== 'wall') continue;
      const wall = s.what.wall;
      const thin = Math.min(wall.w, wall.l);
      assert.equal(thin, 3);
      const drawn = wallDrawBox(wall, WALL_MIN_PIXELS / view.scale);
      close(Math.min(drawn.w, drawn.l) * view.scale, Math.max(WALL_MIN_PIXELS, 3 * view.scale), 1e-9, `${wall.id} at ${size}px`);
      // the same middle, the same direction
      assert.deepEqual([drawn.x, drawn.y, drawn.angle], [wall.x, wall.y, wall.angle]);
      assert.deepEqual(s.draw, obbCorners(drawn));
    }
  }

  // a card of 2 mm held in front of the robot: as thick as 5 pixels, grown away from the robot
  const lockerRoom = fieldOf(lockerRoomGame as Game<unknown>);
  const pose = lockerRoom.world.robot.pose;
  const card = { id: 'card', label: 'GREEN', fill: '#22c55e', frame: 'robot' as const, x: 190, y: 0, angle: 0, w: 85, l: 2, z: 0, h: 100 };
  const world: World = { ...lockerRoom.world, props: [card] };
  const view = topView(lockerRoomGame as Game<unknown>, TABLE_MARGIN, 500);
  const solid = solidsOf({ world, robotConfig: lockerRoom.robotConfig, game: lockerRoom.game }, view).find((s) => s.key === 'prop:card');
  assert.ok(solid && solid.what.type === 'prop');
  assert.equal(solid.what.thin, true);
  const box = propBox(card, pose);
  assert.deepEqual(solid.pts, obbCorners(box), 'its true box for the order');
  const thick = PROP_MIN_PIXELS / view.scale;
  // the robot faces east: the card is a north-south strip; its face towards the robot stays, the other moves away from the robot
  close(pose.heading, Math.PI / 2, 1e-9, 'the robot faces east');
  const xs = solid.draw.map((p) => p.x);
  close(Math.min(...xs), box.x - 1, 1e-9, 'the face the colour sensor reads');
  close(Math.max(...xs), box.x - 1 + thick, 1e-9, 'the other face');
  close(Math.max(...solid.draw.map((p) => p.y)) - Math.min(...solid.draw.map((p) => p.y)), 85, 1e-9, 'as wide as it is');
});

test('walls: exactly the south outer wall of Fire Chief is a kerb, exactly the north one is solid, every other one a pane', () => {
  const random = makeRng(4);
  for (let k = 0; k < 12; k++) {
    const sim = fieldOf(FIRE_CHIEF, k === 0 ? FIRE_CHIEF.defaultScenario() : FIRE_CHIEF.randomScenario(random));
    const walls = sim.world.walls ?? [];
    assert.ok(walls.length >= 8, `setup ${k}: ${walls.length} walls`);
    const looks = new Map(walls.map((wall) => [wall.id, wallLook(wall, FIRE_CHIEF.mat.height)]));
    assert.deepEqual([...looks].filter(([, look]) => look === 'kerb').map(([id]) => id), ['wall:bottom'], `setup ${k}`);
    assert.deepEqual([...looks].filter(([, look]) => look === 'far').map(([id]) => id), ['wall:top'], `setup ${k}`);
    assert.ok([...looks].every(([id, look]) => look === 'pane' || id === 'wall:bottom' || id === 'wall:top'), `setup ${k}`);
    // the kerb is a solid of 20 mm - so it is ordered as a kerb, too; every other wall keeps its 150 mm
    for (const s of solidsOf(sim, { scale: 0.3 })) {
      if (s.what.type !== 'wall') continue;
      assert.equal(s.what.look, looks.get(s.what.wall.id));
      assert.equal(s.what.wall.h, 150);
      assert.equal(s.z1, s.what.wall.id === 'wall:bottom' ? KERB_HEIGHT : 150, s.key);
    }
  }
  // the walls of the other games are low: solid boxes at their own height
  for (const [game] of GAMES) {
    if (game === FIRE_CHIEF) continue;
    for (const wall of fieldOf(game).world.walls ?? []) {
      assert.ok(wall.h <= SEE_THROUGH_FROM, `${game.id}: ${wall.id}`);
      assert.equal(wallLook(wall, game.mat.height), 'low', `${game.id}: ${wall.id}`);
    }
  }
});

test('wallLook: taller than 100 mm is a pane; only an east-west wall along an edge of the mat is a kerb or solid', () => {
  const wall = (part: Partial<FixedWall>): FixedWall => ({ id: 'wall:x', label: 'x', x: 500, y: 500, angle: 0, w: 300, l: 3, h: 150, fill: '#c9a26b', ...part });
  const H = 1000;
  assert.equal(wallLook(wall({ h: 100 }), H), 'low', 'exactly 100 mm is still low');
  assert.equal(wallLook(wall({ h: 100.5 }), H), 'pane');
  assert.equal(wallLook(wall({}), H), 'pane', 'in the middle of the field');
  // along the near edge: within 60 mm of it
  assert.equal(wallLook(wall({ y: H + 1.5 }), H), 'kerb');
  assert.equal(wallLook(wall({ y: H - EDGE_WITHIN }), H), 'kerb');
  assert.equal(wallLook(wall({ y: H - EDGE_WITHIN - 1 }), H), 'pane');
  // along the far edge
  assert.equal(wallLook(wall({ y: -1.5 }), H), 'far');
  assert.equal(wallLook(wall({ y: EDGE_WITHIN }), H), 'far');
  assert.equal(wallLook(wall({ y: EDGE_WITHIN + 1 }), H), 'pane');
  // a wall that runs north-south is a pane wherever it stands (given as a turned box, or as a box that is long the other way)
  assert.equal(wallLook(wall({ y: H - 10, w: 3, l: 300 }), H), 'pane');
  assert.equal(wallLook(wall({ y: 10, angle: Math.PI / 2 }), H), 'pane');
  assert.equal(wallLook(wall({ y: H - 10, w: 3, l: 300, angle: Math.PI / 2 }), H), 'kerb');
  // a low wall along an edge is just a low wall (the frame of Logistique intelligente)
  assert.equal(wallLook(wall({ y: H + 10, h: 50 }), H), 'low');
});

test('roundedBox: the footprint of the robot with round corners - 16 edges, convex, inside the true rectangle and touching its four sides', () => {
  const config = fieldOf(fireRescueGame as Game<unknown>).robotConfig;
  const half = config.chassisWidth / 2;
  for (const heading of [0, 0.4, Math.PI / 2, 2.5, -1.1]) {
    const pose: Pose = { x: 300, y: 400, heading };
    const pts = roundedBox(pose, config.chassisRear, config.chassisFront, half, CHASSIS_CORNER, CHASSIS_CORNER_STEPS);
    assert.equal(pts.length, 16);
    // convex: it turns the same way at every corner
    const turns = pts.map((p, i) => {
      const q = pts[(i + 1) % pts.length];
      const r = pts[(i + 2) % pts.length];
      return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x);
    });
    assert.ok(turns.every((t) => t > 1e-9) || turns.every((t) => t < -1e-9), `heading ${heading}`);
    const box = localRectToOBB(pose, -config.chassisRear, config.chassisFront, -half, half);
    assert.ok(pts.every((p) => pointInOBB(p, box, 1e-9)), 'inside the true rectangle');
    // on each of its four sides, in the robot's own frame
    const local = pts.map((p) => ({ forward: (p.x - pose.x) * Math.sin(heading) - (p.y - pose.y) * Math.cos(heading), right: (p.x - pose.x) * Math.cos(heading) + (p.y - pose.y) * Math.sin(heading) }));
    close(Math.max(...local.map((p) => p.forward)), config.chassisFront, 1e-9, 'front');
    close(Math.min(...local.map((p) => p.forward)), -config.chassisRear, 1e-9, 'rear');
    close(Math.max(...local.map((p) => p.right)), half, 1e-9, 'right');
    close(Math.min(...local.map((p) => p.right)), -half, 1e-9, 'left');
    // two points on each side, 13 mm from its ends
    assert.equal(local.filter((p) => Math.abs(p.forward - config.chassisFront) < 1e-9).length, 2);
    assert.equal(local.filter((p) => Math.abs(Math.abs(p.right) - half) < 1e-9).length, 4);
  }
  // a radius larger than the box allows is cut down to it
  for (const p of roundedBox({ x: 0, y: 0, heading: 0 }, 10, 10, 5, 99, 3)) assert.ok(Math.abs(p.x) <= 5 + 1e-9 && Math.abs(p.y) <= 10 + 1e-9);
});

// =============================================================================================
// The painting order: the facts it rests on
// =============================================================================================

/**
 * The picture, measured in millimetres: a point of the world (x, y, z) is drawn at X = x,
 * Y = DEPTH * y - RISE * z. One point (X, Y) of the picture is one line of sight.
 *
 * The highest point of a solid on the line of sight through (X, Y) - its point nearest to the
 * viewer -, or null when the line misses the solid. `shrink`: the solid is taken this much smaller
 * on every side of its footprint (and 0.5 mm at its top and bottom), so that footprints that only
 * touch, or are pressed into each other by a millimetre, do not count as hiding each other.
 */
function nearestOn(p: Prism, X: number, Y: number, shrink: number): number | null {
  if (X < p.x0 + shrink || X > p.x1 - shrink) return null;
  const chord = chordAt(p.pts, X);
  if (!chord || chord[1] - chord[0] < 2 * shrink) return null;
  const level = shrink > 0 ? 0.5 : 0;
  const lo = Math.max(p.z0 + level, ((chord[0] + shrink) * DEPTH - Y) / RISE);
  const hi = Math.min(p.z1 - level, ((chord[1] - shrink) * DEPTH - Y) / RISE);
  return lo <= hi ? hi : null;
}

const boxAt = (x: number, y: number, w: number, l: number, degrees = 0): Vec2[] => obbCorners({ x, y, w, l, angle: (degrees * Math.PI) / 180 });

test('fact 1, a line of sight: of two points drawn on one pixel the higher one is further south - so the floor is painted first', () => {
  const [game, margin] = GAMES[0];
  const view = fitRelief(topView(game, margin, 500), game.mat.height);
  for (const x of [0, 412.5, 1250]) {
    for (const y of [0, 300, 977.7]) {
      const onFloor = project(view, x, y, 0);
      let before = y;
      for (const z of [5, 20, 90, 150, 250]) {
        // z mm up and (rise / depth) * z mm down the mat: the same pixel
        const south = y + (view.rise / view.depth) * z;
        const pixel = project(view, x, south, z);
        close(pixel.x, onFloor.x, 1e-9, 'the same column');
        close(pixel.y, onFloor.y, 1e-9, 'the same row');
        assert.ok(south > before, 'the higher, the further south: nearer to the viewer');
        before = south;
        // and back: at height z that pixel means the point further south
        close(reliefToMat(view, onFloor.x, onFloor.y, z).y, south, 1e-9, 'back');
      }
    }
  }
  // so a solid standing anywhere hides the floor behind it, never the floor in front of it: 150 mm hide 87 mm
  close((RISE / DEPTH) * 150, 86.6, 0.05, 'what a wall of Fire Chief hides');
});

/** For a pair of solids: at how many dots of the picture is each of them the nearer one, where a line of sight meets both? */
function whoIsNearer(a: Prism, b: Prism, step: number): { a: number; b: number } {
  const count = { a: 0, b: 0 };
  const ys = [...a.pts, ...b.pts].map((p) => p.y);
  const top = Math.min(...ys) * DEPTH - Math.max(a.z1, b.z1) * RISE;
  const bottom = Math.max(...ys) * DEPTH;
  for (let X = Math.max(a.x0, b.x0) + step / 3; X < Math.min(a.x1, b.x1); X += step) {
    for (let Y = top + step / 3; Y < bottom; Y += step) {
      const za = nearestOn(a, X, Y, 0);
      const zb = nearestOn(b, X, Y, 0);
      if (za === null || zb === null) continue;
      if (za > zb) count.a++;
      else count.b++;
    }
  }
  return count;
}

test('facts 2 and 3, on tables: side by side the one further north is painted first, one over the other the lower one - and the answer is exact', () => {
  // ---- hand-made pairs: [a, b, the answer, why]
  const tower = prismOf('tower', 1, boxAt(100, 100, 70, 70), 0, 50);
  const table: Array<[Prism, Prism, -1 | 0 | 1, string]> = [
    [tower, prismOf('south', 1, boxAt(100, 180, 70, 70), 0, 50), -1, 'b stands south of a: a first'],
    [tower, prismOf('north', 1, boxAt(100, 20, 70, 70), 0, 50), 1, 'b stands north of a: b first'],
    [tower, prismOf('east', 1, boxAt(400, 100, 70, 70), 0, 50), 0, 'no column in common'],
    [tower, prismOf('bucket', 1, boxAt(100, 100, 50, 50), 50, 90), -1, 'b stands on a: a first'],
    [prismOf('bucket', 1, boxAt(100, 100, 50, 50), 50, 90), tower, 1, 'a stands on b: b first'],
    [tower, prismOf('finger', 2, boxAt(120, 80, 8, 50, 30), 75, 95), -1, 'b hangs over a, turned: a first'],
    [tower, prismOf('wide', 1, boxAt(130, 60, 200, 30), 60, 80), -1, 'b overhangs a on three sides: a first'],
    // the exception of fact 2: the one in front is wholly lower than the base of the one behind
    [prismOf('low', 1, boxAt(100, 220, 70, 70), 0, 40), prismOf('high', 1, boxAt(100, 100, 50, 50), 50, 90), 0, 'a is in front and ends below the base of b'],
    [prismOf('high', 1, boxAt(100, 100, 50, 50), 50, 90), prismOf('low', 1, boxAt(100, 220, 70, 70), 0, 40), 0, 'the same, the other way round'],
    // ... but not when the lower one is behind: then it can be hidden, and is painted first
    [prismOf('low', 1, boxAt(100, 0, 70, 70), 0, 40), prismOf('high', 1, boxAt(100, 100, 50, 50), 50, 90), -1, 'a is behind and lower: a first'],
    // a bar that lies across the mat at 45 degrees, and a box south of its middle
    [prismOf('bar', 1, boxAt(0, 0, 40, 160, 45), 0, 60), prismOf('box', 1, boxAt(0, 60, 30, 30), 0, 60), -1, 'a turned bar, b south of it: a first'],
  ];
  for (const [a, b, answer, why] of table) {
    assert.equal(paintedFirst(a, b), answer, why);
    const nearer = whoIsNearer(a, b, 1.5);
    // painted first = never the nearer one where a line of sight meets both
    if (answer === -1) assert.ok(nearer.a === 0 && nearer.b > 0, `${why}: ${JSON.stringify(nearer)}`);
    if (answer === 1) assert.ok(nearer.b === 0 && nearer.a > 0, `${why}: ${JSON.stringify(nearer)}`);
    if (answer === 0) assert.deepEqual(nearer, { a: 0, b: 0 }, `${why}: no line of sight meets both`);
  }

  // ---- a seeded table of pairs that take up different room: footprints apart, or one wholly over the other
  const random = makeRng(60);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  const anyBox = (): Vec2[] => boxAt((random() - 0.5) * 100, (random() - 0.5) * 130, 10 + random() * 80, 10 + random() * 80, pick([0, 0, 90, random() * 360]));
  const seen = { apart: 0, over: 0, first: 0, second: 0, none: 0, lines: 0 };
  for (let k = 0; seen.apart + seen.over < 400; k++) {
    assert.ok(k < 5000);
    const z0 = pick([0, 0, 0, 40, 70]);
    const a = prismOf('a', pick([0, 1, 2, 3]), anyBox(), z0, z0 + pick([20, 40, 70, 100]));
    const z1 = pick([0, 0, 0, 40, 70, a.z1]);
    const b = prismOf('b', pick([0, 1, 2, 3]), anyBox(), z1, z1 + pick([20, 40, 70, 100]));
    const deep = overlapDepth(a.pts, b.pts);
    const over = a.z1 <= b.z0 || b.z1 <= a.z0;
    // (a pair that shares its room is not what the engine makes; one that only just touches is left to the next test)
    if (deep > -0.5 && !over) continue;
    if (deep > 0) seen.over++;
    else seen.apart++;
    const answer = paintedFirst(a, b);
    const nearer = whoIsNearer(a, b, 3);
    seen.lines += nearer.a + nearer.b;
    const what = `pair ${k}: ${JSON.stringify({ a, b })}`;
    if (answer === -1) {
      seen.first++;
      assert.equal(nearer.a, 0, what);
    } else if (answer === 1) {
      seen.second++;
      assert.equal(nearer.b, 0, what);
    } else {
      seen.none++;
      assert.deepEqual(nearer, { a: 0, b: 0 }, what);
    }
    // one over the other: the lower one first, whatever the footprints
    if (deep > 0) assert.equal(answer, a.z1 <= b.z0 ? -1 : 1, what);
  }
  // (the table has every case, and many lines of sight that meet both solids)
  assert.ok(seen.apart > 150 && seen.over > 40, JSON.stringify(seen));
  assert.ok(seen.first > 60 && seen.second > 60 && seen.none > 60, JSON.stringify(seen));
  assert.ok(seen.lines > 15000, JSON.stringify(seen));
});

test('fact 2, why one column decides: two footprints that do not overlap never change places between two columns', () => {
  const random = makeRng(61);
  let pairs = 0;
  for (let k = 0; pairs < 300; k++) {
    assert.ok(k < 5000);
    const a = boxAt((random() - 0.5) * 200, (random() - 0.5) * 200, 10 + random() * 120, 10 + random() * 120, random() * 360);
    const b = boxAt((random() - 0.5) * 200, (random() - 0.5) * 200, 10 + random() * 120, 10 + random() * 120, random() * 360);
    if (overlapDepth(a, b) > 0) continue;
    const left = Math.max(...[a, b].map((pts) => Math.min(...pts.map((p) => p.x))));
    const right = Math.min(...[a, b].map((pts) => Math.max(...pts.map((p) => p.x))));
    if (right - left < 1) continue;
    pairs++;
    const sides = new Set<number>();
    for (let i = 0; i <= 40; i++) {
      const at = left + ((right - left) * (i + 0.5)) / 41;
      const chordA = chordAt(a, at);
      const chordB = chordAt(b, at);
      assert.ok(chordA && chordB);
      // (they do not overlap: in every column one chord ends before the other begins)
      assert.ok(chordA[1] <= chordB[0] + 1e-9 || chordB[1] <= chordA[0] + 1e-9, `pair ${k}, column ${at}`);
      sides.add(Math.sign(chordA[0] + chordA[1] - chordB[0] - chordB[1]));
    }
    assert.equal(sides.size, 1, `pair ${k}: a is on one side of b in all its columns`);
  }
});

test('paintedFirst(a, b) is the opposite of paintedFirst(b, a): on 20,000 seeded pairs of every kind', () => {
  const random = makeRng(2026);
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)];
  const answers = { '-1': 0, '0': 0, '1': 0 };
  let sameRoom = 0;
  let pressed = 0;
  for (let k = 0; k < 20000; k++) {
    const solid = (key: string): Prism => {
      // (round numbers now and then, so that equal bases and equal middle rows happen too)
      const x = pick([random() * 300, 100, 150]);
      const y = pick([random() * 300, 100, 150]);
      const z0 = pick([0, 0, random() * 100, 70]);
      return prismOf(key, pick([0, 1, 2, 3]), boxAt(x, y, pick([8, 50, 3 + random() * 150]), pick([50, 3 + random() * 150]), pick([0, 0, 90, random() * 360])), z0, z0 + pick([20, 70, random() * 150]));
    };
    const a = solid('a');
    const b = solid(pick(['b', 'b', 'b', 'a']));
    const ab = paintedFirst(a, b);
    const ba = paintedFirst(b, a);
    assert.equal(ab + ba, 0, `pair ${k}: ${ab} and ${ba} for ${JSON.stringify({ a, b })}`);
    answers[String(ab) as keyof typeof answers]++;
    const deep = overlapDepth(a.pts, b.pts);
    const levelWith = a.z1 > b.z0 + LEVEL && b.z1 > a.z0 + LEVEL;
    if (deep > TOUCH && levelWith) {
      sameRoom++;
      // the same room: a convention decides, never "it does not matter" (unless they are one and the same)
      if (!(a.key === b.key && a.rank === b.rank && a.z0 === b.z0 && a.cy === b.cy)) assert.notEqual(ab, 0, `pair ${k}`);
      if (a.rank !== b.rank) assert.equal(ab, a.rank < b.rank ? -1 : 1, `pair ${k}: walls, then game elements, then the robot, then what the referee holds`);
    }
    if (deep > 0 && deep <= TOUCH && levelWith) pressed++;
  }
  // every answer and every case came up often
  assert.ok(answers['-1'] > 4000 && answers['1'] > 4000 && answers['0'] > 2000, JSON.stringify(answers));
  assert.ok(sameRoom > 2000 && pressed > 50, `${sameRoom} pairs in the same room, ${pressed} pressed into each other`);
  // a solid and itself: no order
  const one = prismOf('one', 1, boxAt(0, 0, 50, 50), 0, 70);
  assert.equal(paintedFirst(one, one), 0);

  // Two things no thicker than half a millimetre at one height (two sheets on the mat, one lying
  // across the other): by the heights alone each of them is "under" the other. That is no order:
  // they share their room, and the convention decides - one answer and its opposite.
  for (const thick of [0.2, 0.4, LEVEL]) {
    const sheet = (key: string, x: number, y: number, z0 = 0): Prism => prismOf(key, 1, boxAt(x, y, 50, 50), z0, z0 + thick);
    const first = sheet('first', 0, 0);
    const others: Array<[Prism, -1 | 1, string]> = [
      [sheet('second', 10, 5), -1, 'the other lies further south'],
      [sheet('second', -10, -5), 1, 'the other lies further north'],
      [sheet('second', 20, 0), -1, 'in one row: the key'],
      [sheet('a', 20, 0), 1, 'in one row: the key'],
      [sheet('second', 10, -5, 0.3), -1, 'the other begins 0.3 mm higher: the lower base first'],
    ];
    for (const [second, answer, why] of others) {
      assert.equal(paintedFirst(first, second), answer, `${thick} mm thick, ${why}`);
      assert.equal(paintedFirst(second, first), -answer, `${thick} mm thick, ${why}: the other way round`);
    }
  }
  // ... and on 4,000 seeded pairs of thin and thick things at heights that nearly meet
  let thinPairs = 0;
  for (let k = 0; k < 4000; k++) {
    const thing = (key: string): Prism => {
      const z0 = pick([0, 0, 0.3, 0.5, 20]);
      return prismOf(key, pick([1, 1, 2]), boxAt(random() * 80, random() * 80, 50, pick([50, 8]), pick([0, 90, random() * 360])), z0, z0 + pick([0.1, 0.2, 0.4, 0.5, 0.6, 20]));
    };
    const a = thing('a');
    const b = thing('b');
    assert.equal(paintedFirst(a, b) + paintedFirst(b, a), 0, `thin pair ${k}: ${JSON.stringify({ a, b })}`);
    if (a.z1 <= b.z0 + LEVEL && b.z1 <= a.z0 + LEVEL && overlapDepth(a.pts, b.pts) > 0) thinPairs++;
  }
  assert.ok(thinPairs > 300, `${thinPairs} pairs where each is no higher than the base of the other`);
});

test('in the same room the convention decides, one step after the other: the rank, the lower base, the row further north, the key', () => {
  // Each pair shares its room (the footprints 40 mm into each other, the heights too), and in each
  // pair every LATER step of the convention would give the opposite answer.
  const room = (key: string, rank: number, y: number, z0: number): Prism => prismOf(key, rank, boxAt(0, y, 50, 50), z0, z0 + 70);
  const table: Array<[first: Prism, second: Prism, why: string]> = [
    [room('z-wall', 0, 10, 30), room('a-cube', 1, 0, 0), 'a wall before a game element - though it begins higher, stands further south and its key comes later'],
    [room('z-low', 1, 10, 0), room('a-high', 1, 0, 30), 'one rank: the lower base first - though it stands further south and its key comes later'],
    [room('z-north', 1, 0, 30), room('a-south', 1, 10, 30), 'one rank, one base: the one further north first - though its key comes later'],
    [room('a', 1, 0, 30), room('b', 1, 0, 30), 'one rank, one base, one row: the key'],
  ];
  for (const [first, second, why] of table) {
    assert.ok(overlapDepth(first.pts, second.pts) > TOUCH && first.z1 > second.z0 + LEVEL && second.z1 > first.z0 + LEVEL, `${why}: they share their room`);
    assert.equal(paintedFirst(first, second), -1, why);
    assert.equal(paintedFirst(second, first), 1, `${why} (the other way round)`);
    // the order of the whole list says the same, whichever comes first in the list
    assert.deepEqual(paintingOrder([second, first]), { order: [first, second], cuts: 0 }, why);
    assert.deepEqual(paintingOrder([first, second]), { order: [first, second], cuts: 0 }, why);
  }
  // (the bases of game elements differ like this only in a test: the engine never puts two bodies in one room)
});

test('footprints pressed into each other by up to 1.5 mm still count as side by side; deeper, the convention decides', () => {
  // a cube the robot pushes: its footprint is pressed into the chassis by about a millimetre
  const chassis = prismOf('robot:chassis', 2, boxAt(0, 0, 130, 175), 0, 90);
  const cubeAt = (y: number): Prism => prismOf('body:cube', 1, boxAt(0, y, 50, 50), 0, 70);
  // touching the south side of the chassis exactly, then pressed in by 1 mm: side by side, the chassis (north) first
  for (const pressedIn of [0, 1, TOUCH]) {
    const cube = cubeAt(87.5 + 25 - pressedIn);
    close(overlapDepth(chassis.pts, cube.pts), pressedIn, 1e-9, 'how deep');
    assert.equal(paintedFirst(chassis, cube), -1, `pressed in by ${pressedIn} mm`);
  }
  // on its north side: the cube first
  assert.equal(paintedFirst(chassis, cubeAt(-87.5 - 25 + 1)), 1);
  // 2 mm deep is the same room: game elements before the robot, wherever the cube is
  assert.equal(paintedFirst(chassis, cubeAt(87.5 + 25 - 2)), 1);
  assert.equal(paintedFirst(chassis, cubeAt(-87.5 - 25 + 2)), 1);
  // heights: 0.5 mm into each other is still one over the other
  const lid = (z0: number): Prism => prismOf('lid', 1, boxAt(0, 0, 50, 50), z0, z0 + 20);
  assert.equal(paintedFirst(chassis, lid(90)), -1);
  assert.equal(paintedFirst(chassis, lid(90 - LEVEL)), -1);
  assert.equal(paintedFirst(lid(90 - LEVEL), chassis), 1);
  // (deeper than that it is the same room: the game element before the robot)
  assert.equal(paintedFirst(chassis, lid(89)), 1);

  // ---- at an angle: a corner pressed into a corner. The MIDDLE column the two share decides,
  // not their first or their last one (there the second box is a single point, and that point is
  // its most southern one in that column while the rest of it lies north).
  // (side 1: as written here; side -1: the same two boxes seen in a mirror, west and east swapped)
  for (const side of [1, -1]) {
    const mirrored = (pts: Vec2[]): Vec2[] => (side === 1 ? pts : pts.map((p) => ({ x: -p.x, y: p.y })).reverse());
    const turnedBox = boxAt(0, 0, 70, 70, 60);
    const eastCorner = turnedBox.reduce((best, p) => (p.x > best.x ? p : best));
    const shape = boxAt(0, 0, 50, 50, 20);
    const westCorner = shape.reduce((best, p) => (p.x < best.x ? p : best));
    const turned = prismOf('turned', 1, mirrored(turnedBox), 0, 70);
    // the west corner of the second box: 0.8 mm west and 0.4 mm north of the east corner of the first
    const pressedIn = prismOf('pressed', 1, mirrored(shape.map((p) => ({ x: p.x - westCorner.x + eastCorner.x - 0.8, y: p.y - westCorner.y + eastCorner.y - 0.4 }))), 0, 70);
    const deep = overlapDepth(turned.pts, pressedIn.pts);
    assert.ok(deep > 0.3 && deep < 1, `pressed in by ${deep} mm`);
    close(Math.min(turned.x1, pressedIn.x1) - Math.max(turned.x0, pressedIn.x0), 0.8, 1e-9, 'the columns they share');
    assert.equal(paintedFirst(turned, pressedIn), 1, `side ${side}: the pressed-in box is the one behind, it is painted first`);
    assert.equal(paintedFirst(pressedIn, turned), -1, `side ${side}`);
    // and that is what the lines of sight say: where one meets both, the turned box is the nearer one at nearly every dot
    const nearer = whoIsNearer(turned, pressedIn, 0.05);
    assert.ok(nearer.a > 5000 && nearer.a > 50 * nearer.b, `side ${side}: ${JSON.stringify(nearer)}`);
  }
});

test('overlapDepth and chordAt: how deep two footprints reach into each other, and the rows a footprint takes up in a column', () => {
  const square = boxAt(0, 0, 100, 100);
  close(overlapDepth(square, boxAt(90, 0, 100, 100)), 10, 1e-9, '10 mm into each other');
  close(overlapDepth(square, boxAt(0, 97, 100, 100)), 3, 1e-9, 'north-south');
  assert.ok(overlapDepth(square, boxAt(100, 0, 100, 100)) <= 1e-9, 'touching is not overlapping');
  assert.ok(overlapDepth(square, boxAt(130, 0, 100, 100)) < 0);
  // a turned box at a corner: apart along the diagonal although the bounding boxes overlap
  assert.ok(overlapDepth(square, boxAt(95, 95, 60, 60, 45)) < 0);
  close(overlapDepth(square, boxAt(0, 0, 20, 20)), 20, 1e-9, 'one inside the other: as wide as the smaller one');
  assert.equal(overlapDepth(square, boxAt(90, 0, 100, 100)), overlapDepth(boxAt(90, 0, 100, 100), square));

  assert.deepEqual(chordAt(square, 0), [-50, 50]);
  assert.deepEqual(chordAt(square, 50), [-50, 50], 'on its edge');
  assert.equal(chordAt(square, 50.001), null);
  const diamond = boxAt(0, 0, 100, 100, 45);
  const half = 50 * Math.SQRT2;
  const middle = chordAt(diamond, 0);
  const quarter = chordAt(diamond, half / 2);
  assert.ok(middle && quarter);
  close(middle[0], -half, 1e-9, 'north tip');
  close(middle[1], half, 1e-9, 'south tip');
  close(quarter[1] - quarter[0], half, 1e-9, 'half as long half-way out');
});

// =============================================================================================
// The painting order: rings
// =============================================================================================

test('a ring: a raised finger over a cube, beside a tower support - one cut, and the finger is painted after the cube under it', () => {
  // Fire Fighter: a cube of 50 x 50 x 70, a support of 40 x 22.5 x 100 just north of it, and a
  // finger of the raised claw (75 .. 95 mm up) whose tip is over the cube's corner
  const cube = prismOf('cube', 1, boxAt(25, 25, 50, 50), 0, 70);
  const support = prismOf('support', 1, boxAt(3, -12.25, 40, 22.5), 0, 100);
  const finger = prismOf('finger', 2, boxAt(32.5, -16.65, 8, 50, 150), 75, 95);
  // each pair has an answer, and each answer is right ...
  assert.equal(paintedFirst(support, cube), -1, 'the support is north of the cube');
  assert.equal(paintedFirst(cube, finger), -1, 'the cube is under the finger');
  assert.equal(paintedFirst(finger, support), -1, 'the finger is north of the support in the column they share');
  for (const [first, second] of [[support, cube], [cube, finger], [finger, support]]) {
    const nearer = whoIsNearer(first, second, 0.5);
    assert.ok(nearer.a === 0 && nearer.b > 0, `${first.key} is never in front of ${second.key}: ${JSON.stringify(nearer)}`);
  }
  // ... but together they are a ring: support, cube, finger, support. One cut, the same from every order of the list
  for (const list of [[cube, support, finger], [finger, support, cube], [support, finger, cube], [finger, cube, support]]) {
    const { order, cuts } = paintingOrder(list);
    assert.equal(cuts, 1);
    const keys = order.map((s) => s.key);
    assert.deepEqual(keys, ['support', 'cube', 'finger']);
    assert.ok(keys.indexOf('finger') > keys.indexOf('cube'), 'never before what is under it');
  }
  // without the neighbour there is no ring
  assert.deepEqual(paintingOrder([finger, cube]), { order: [cube, finger], cuts: 0 });
});

test('the same ring with a plate under the support: what is painted no longer holds back the solid over it', () => {
  const cube = prismOf('cube', 1, boxAt(25, 25, 50, 50), 0, 70);
  const plate = prismOf('plate', 1, boxAt(3, -12.25, 40, 22.5), 0, 5);
  const support = prismOf('support', 1, boxAt(3, -12.25, 40, 22.5), 5, 100);
  const finger = prismOf('finger', 2, boxAt(32.5, -16.65, 8, 50, 150), 75, 95);
  assert.equal(paintedFirst(plate, support), -1, 'the plate is under the support');
  assert.equal(paintedFirst(support, cube), -1);
  assert.equal(paintedFirst(cube, finger), -1);
  assert.equal(paintedFirst(finger, support), -1);
  // The plate waits for nothing and is painted. Then the ring: at the cut the finger (first in the
  // fixed order, it is the furthest north) still has the cube under it, but the support has nothing
  // unpainted under it any more - its plate is done. So the support is taken, as without the plate.
  for (const list of [[cube, plate, support, finger], [finger, support, plate, cube], [support, finger, cube, plate]]) {
    const { order, cuts } = paintingOrder(list);
    assert.equal(cuts, 1);
    assert.deepEqual(order.map((s) => s.key), ['plate', 'support', 'cube', 'finger']);
  }
});

test('a ring of four: at a cut only what stands UNDER a solid holds it back - not a lower thing beside it', () => {
  // a board on the mat; a long bar lying on it, at an angle; a block on the mat north of the board,
  // beside the bar; and a small box that floats north of the block, beside the bar, just as high
  // as the bar's top (nothing is under it)
  const board = prismOf('board', 1, boxAt(40, 120, 120, 40), 0, 40);
  const bar = prismOf('bar', 1, boxAt(50, 50, 10, Math.hypot(60, 160), (Math.atan2(60, -160) * 180) / Math.PI), 40, 80);
  const floating = prismOf('floating', 1, boxAt(0, 20, 40, 40), 80, 120);
  const block = prismOf('block', 1, boxAt(0, 70, 40, 40), 0, 120);
  assert.equal(paintedFirst(board, bar), -1, 'the board is under the bar');
  assert.equal(paintedFirst(bar, floating), -1, 'the bar is north of the floating box in the columns they share');
  assert.equal(paintedFirst(bar, block), -1, 'the bar is north of the block');
  assert.equal(paintedFirst(floating, block), -1, 'the floating box is north of the block');
  assert.equal(paintedFirst(block, board), -1, 'the block is north of the board');
  assert.equal(paintedFirst(board, floating), 0, 'no column in common');
  // the bar ends where the floating box begins, but it is BESIDE it, not under it
  assert.ok(bar.z1 <= floating.z0 + LEVEL && overlapDepth(bar.pts, floating.pts) < 0);
  // board, bar, block, board: a ring, and nothing waits for nothing. First cut: the floating box is
  // the furthest north and has nothing under it. Second cut: the bar still has the board under it,
  // the block has nothing. Then the board is free, and the bar after it.
  for (const list of [[board, bar, floating, block], [block, floating, bar, board], [bar, block, board, floating]]) {
    const { order, cuts } = paintingOrder(list);
    assert.deepEqual(order.map((s) => s.key), ['floating', 'block', 'board', 'bar']);
    assert.equal(cuts, 2);
    assert.ok(order.indexOf(bar) > order.indexOf(board), 'never before what is under it');
  }
});

test('a cube pushed against the chassis between the open fingers: no ring at any of 360 headings (25,920 moments)', () => {
  const config = fieldOf(fireRescueGame as Game<unknown>).robotConfig;
  const g = config.gripper;
  let moments = 0;
  let rings = 0;
  for (let degrees = 0; degrees < 360; degrees++) {
    const pose: Pose = { x: 0, y: 0, heading: (degrees * Math.PI) / 180 };
    const shapes = robotShapesAt(config, pose, g.clawOpenGap);
    // a tower support just beyond the cube, on the robot's left front
    const beyond = obbCorners(localRectToOBB(pose, 150, 150, -70, -70));
    const support = prismOf('support', 1, boxAt(beyond[0].x, beyond[0].y, 22.5, 40), 0, 100);
    // how far the cube is pushed in (from flush against the chassis), to which side, the claw at which height, with and without the support
    for (const push of [config.chassisFront + 0.2, 108, 112, 117]) {
      for (const side of [-6, 0, 6]) {
        for (const claw of [g.liftDownHeight, 30, g.liftUpHeight]) {
          const robot = [
            prismOf('chassis', 2, obbCorners(shapes[0]), 0, config.chassisHeight),
            prismOf('finger-left', 2, obbCorners(shapes[1]), claw, claw + g.fingerHeight),
            prismOf('finger-right', 2, obbCorners(shapes[2]), claw, claw + g.fingerHeight),
            prismOf('cube', 1, obbCorners(localRectToOBB(pose, push, push + 50, side - 25, side + 25)), 0, 70),
          ];
          for (const list of [robot, [...robot, support]]) {
            moments++;
            const { order, cuts } = paintingOrder(list);
            assert.equal(order.length, list.length);
            if (cuts > 0) rings++;
          }
        }
      }
    }
  }
  assert.equal(moments, 25920);
  assert.equal(rings, 0);
});

test('paintingOrder: every solid once; among those that wait for nothing, walls first, then the one further north, then the lower base', () => {
  const wall = prismOf('wall', 0, boxAt(500, 900, 300, 3), 0, 150);
  const north = prismOf('north', 1, boxAt(100, 100, 50, 50), 0, 70);
  const south = prismOf('south', 1, boxAt(300, 400, 50, 50), 0, 70);
  const robot = prismOf('robot', 2, boxAt(800, 50, 130, 175), 0, 90);
  // none of them shares a column with another: there is no relation, and the fixed order decides
  for (const list of [[south, robot, wall, north], [north, south, robot, wall], [robot, north, wall, south]]) {
    assert.deepEqual(paintingOrder(list), { order: [wall, robot, north, south], cuts: 0 });
  }
  // in one row: the one with the lower base first, whichever comes first in the list
  const low = prismOf('low', 1, boxAt(0, 100, 50, 50), 0, 50);
  const high = prismOf('high', 1, boxAt(200, 100, 50, 50), 60, 110);
  assert.equal(paintedFirst(low, high), 0, 'no column in common');
  assert.deepEqual(paintingOrder([high, low]), { order: [low, high], cuts: 0 });
  assert.deepEqual(paintingOrder([low, high]), { order: [low, high], cuts: 0 });
  // equal in everything: the order of the list
  const twin = (key: string): Prism => prismOf(key, 1, boxAt(key === 'left' ? 0 : 200, 0, 50, 50), 0, 70);
  assert.deepEqual(paintingOrder([twin('left'), twin('right')]).order.map((s) => s.key), ['left', 'right']);
  assert.deepEqual(paintingOrder([twin('right'), twin('left')]).order.map((s) => s.key), ['right', 'left']);
  // a relation beats the fixed order: a wall that stands south of a cube in its columns is painted after it
  const cube = prismOf('cube', 1, boxAt(500, 800, 50, 50), 0, 70);
  assert.deepEqual(paintingOrder([wall, cube]).order, [cube, wall]);
  // a stack of five, given upside down
  const stack = [4, 3, 2, 1, 0].map((level) => prismOf(`cube-${level}`, 1, boxAt(0, 0, 50, 50), level * 50, level * 50 + 50));
  assert.deepEqual(paintingOrder(stack), { order: [...stack].reverse(), cuts: 0 });
  assert.deepEqual(paintingOrder([]), { order: [], cuts: 0 });
});

// =============================================================================================
// The painting order on the real engine
// =============================================================================================

const wrapAngle = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * A robot that drives about by chance (seeded) and does what makes the order hard: it goes for a
 * thing, sometimes pushes on so that the thing is pressed against the chassis between the open
 * fingers, takes it, lifts it to some height, carries it to other things, and puts it down.
 */
function wanderer(random: () => number, world: () => World): (io: RobotIO) => Generator<void, void, void> {
  return function* (io) {
    const config = io.config;
    const g = config.gripper;
    function* until(done: () => boolean, most: number): Generator<void, void, void> {
      for (let i = 0; i < most && !done(); i++) yield;
    }
    function* face(heading: number): Generator<void, void, void> {
      const degrees = wheelDegreesForTurn(config, (wrapAngle(heading - world().robot.pose.heading) * 180) / Math.PI);
      io.startMotion(degrees, -degrees, 40);
      yield* until(() => io.motionDone(), 600);
    }
    function* forward(mm: number): Generator<void, void, void> {
      const degrees = wheelDegreesForDistance(config, mm);
      io.startMotion(degrees, degrees, 60);
      yield* until(() => io.motionDone(), 600);
    }
    const liftTo = (part: number): void => io.setServo(g.liftServo, g.liftDownAngle + (g.liftUpAngle - g.liftDownAngle) * part);
    const headingTo = (from: Pose, to: Vec2): number => Math.atan2(to.x - from.x, -(to.y - from.y));
    for (;;) {
      const mode = random();
      if (g.enabled && mode < 0.5) {
        const things = world().bodies.filter((body) => (mode < 0.38 ? body.grippable : true) && !body.held);
        if (things.length > 0) {
          const thing = things[Math.floor(random() * things.length)];
          io.setServo(g.clawServo, g.clawOpenAngle);
          io.setServo(g.liftServo, liftAngleForHeight(g, Math.max(g.liftDownHeight, Math.min(g.liftUpHeight, thing.z + 5 + random() * 10))));
          yield* face(headingTo(world().robot.pose, thing));
          const away = Math.hypot(thing.x - world().robot.pose.x, thing.y - world().robot.pose.y) - g.gripForward;
          yield* forward(away + (random() < 0.4 ? 20 + random() * 120 : 0));
          if (mode >= 0.38) continue;
          io.setServo(g.clawServo, g.clawClosedAngle);
          yield* until(() => io.servoDone(g.clawServo), 200);
          liftTo(random() < 0.6 ? 1 : random());
          yield* until(() => io.servoDone(g.liftServo), 300);
          for (let leg = 0; leg < 3; leg++) {
            const others = world().bodies.filter((body) => !body.held);
            const other = others[Math.floor(random() * others.length)];
            const from = world().robot.pose;
            yield* face(headingTo(from, other) + (random() - 0.5) * 0.3);
            yield* forward(Math.max(0, Math.hypot(other.x - from.x, other.y - from.y) - g.gripForward + (random() - 0.5) * 60));
            if (random() < 0.3) {
              liftTo(random());
              yield* until(() => io.servoDone(g.liftServo), 300);
            }
          }
          if (random() < 0.7) {
            io.setServo(g.clawServo, g.clawOpenAngle);
            yield* until(() => io.servoDone(g.clawServo), 200);
            yield* forward(-60 - random() * 80);
          }
          continue;
        }
      }
      if (mode < 0.7) {
        io.setWheelPower('left', 20 + random() * 60);
        io.setWheelPower('right', 20 + random() * 60);
      } else if (mode < 0.9) {
        const power = (random() - 0.5) * 120;
        io.setWheelPower('left', power);
        io.setWheelPower('right', -power);
      } else {
        io.setWheelPower('left', -30 - random() * 40);
        io.setWheelPower('right', -30 - random() * 40);
      }
      if (g.enabled) {
        if (random() < 0.5) liftTo(random() < 0.5 ? random() : random() < 0.5 ? 0 : 1);
        if (random() < 0.4) io.setServo(g.clawServo, random() < 0.6 ? g.clawClosedAngle : g.clawOpenAngle);
      }
      if (config.fan && random() < 0.3) io.setDcMotor('M1', random() < 0.5 ? 100 : 0);
      yield* until(() => false, 40 + Math.floor(random() * 160));
    }
  };
}

interface Count {
  /** moments looked at, and how many of them with something in the claw */
  moments: number;
  holding: number;
  /** dots of the picture at which a line of sight meets a solid */
  dots: number;
  /** dots at which the solid painted last is not the nearest one: all of them, those with a referee's prop, those in a moment with a cut */
  wrong: number;
  wrongWithProp: number;
  wrongInCut: number;
  /** wrong dots that are neither: there must be none */
  wrongElse: number;
  cuts: number;
  momentsWithCut: number;
  mostSolids: number;
}

/**
 * The order on moments made by the real engine: three matches on a field (its first setup, then
 * two drawn by chance; the third from a place and a heading drawn by chance), 30 seconds each, a
 * moment looked at every 0.3 s. In each moment the picture is covered with dots - the whole
 * field, and more finely round the robot - and at each dot the solid that is painted last is
 * compared with the solid that is really nearest on that line of sight.
 */
function orderOnTheEngine(game: Game<unknown>, margin: number, seed: number): Count {
  const count: Count = { moments: 0, holding: 0, dots: 0, wrong: 0, wrongWithProp: 0, wrongInCut: 0, wrongElse: 0, cuts: 0, momentsWithCut: 0, mostSolids: 0 };
  const { width, height } = game.mat;
  for (let match = 0; match < 3; match++) {
    const random = makeRng(seed + match);
    const scenario = match === 0 ? game.defaultScenario() : game.randomScenario(random);
    const from: Pose | undefined = match < 2 ? undefined : { x: 150 + random() * (width - 300), y: 150 + random() * (height - 300), heading: random() * 2 * Math.PI };
    const live: { sim?: Simulation<unknown> } = {};
    const sim = createEngineSimulation({ game, scenario, program: {}, startPose: from }, scripted(wanderer(random, () => (live.sim as Simulation<unknown>).world)).factory);
    live.sim = sim;
    sim.start();
    for (let tick = 0; tick < 3000 && sim.status === 'running'; tick++) {
      sim.step(1);
      sim.drainEvents();
      if (tick % 30 !== 0) continue;
      const solids = solidsOf(sim, { scale: 0.35 });
      const { order, cuts } = paintingOrder(solids);
      const place = new Map(order.map((s, i) => [s, i]));
      count.moments++;
      count.mostSolids = Math.max(count.mostSolids, solids.length);
      if (sim.world.robot.gripper.holding !== null) count.holding++;
      count.cuts += cuts;
      if (cuts > 0) count.momentsWithCut++;

      // the order itself: every solid once; and - whatever a ring forces - never a thing before what carries it
      assert.equal(new Set(order).size, solids.length);
      for (let i = 0; i < order.length; i++) {
        for (let j = i + 1; j < order.length; j++) {
          const later = order[j];
          const earlier = order[i];
          if (cuts === 0) assert.notEqual(paintedFirst(earlier, later), 1, `${game.id}, match ${match}, tick ${tick}: ${later.key} must come before ${earlier.key}`);
          // (under it by more than a sliver: footprints that only touch have no column in common)
          const under = later.z1 <= earlier.z0 + LEVEL && overlapDepth(later.pts, earlier.pts) > 0.01;
          assert.ok(!under, `${game.id}, match ${match}, tick ${tick}: ${earlier.key} is painted before ${later.key}, which is under it`);
        }
      }

      // the picture, dot by dot
      const pose = sim.world.robot.pose;
      const areas: Array<[left: number, right: number, top: number, bottom: number, dots: number]> = [
        [-margin, width + margin, -margin * DEPTH - 260 * RISE, (height + margin) * DEPTH, 32],
        [pose.x - 260, pose.x + 260, pose.y * DEPTH - 320, pose.y * DEPTH + 200, 36],
      ];
      for (const [left, right, top, bottom, n] of areas) {
        for (let row = 0; row < n; row++) {
          for (let column = 0; column < n; column++) {
            const X = left + ((column + 0.5) * (right - left)) / n;
            const Y = top + ((row + 0.5) * (bottom - top)) / n;
            let nearest: Solid | null = null;
            let nearestZ = -Infinity;
            let secondZ = -Infinity;
            let last: Solid | null = null;
            let lastPlace = -1;
            for (const s of solids) {
              const z = nearestOn(s, X, Y, TOUCH);
              if (z === null) continue;
              if (z > nearestZ) {
                secondZ = nearestZ;
                nearestZ = z;
                nearest = s;
              } else if (z > secondZ) {
                secondZ = z;
              }
              const at = place.get(s) as number;
              if (at > lastPlace) {
                lastPlace = at;
                last = s;
              }
            }
            if (!nearest || !last) continue;
            count.dots++;
            // (wrong only where one solid is clearly the nearest: by more than 2 mm of height on the line of sight)
            if (last === nearest || nearestZ - secondZ <= 2) continue;
            count.wrong++;
            const withProp = last.what.type === 'prop' || nearest.what.type === 'prop';
            if (withProp) count.wrongWithProp++;
            if (cuts > 0) count.wrongInCut++;
            if (!withProp && cuts === 0) count.wrongElse++;
          }
        }
      }
    }
  }
  return count;
}

/**
 * What orderOnTheEngine counts on the eight fields. Measured once; the numbers are the same in
 * every run, because everything is seeded.
 *
 * Wrong dots are allowed in two cases only:
 *   - one of the two solids is something the referee holds (wrongWithProp): a letter flap of
 *     Fire Fighter is painted after whatever takes up the same room, so that its letter stays
 *     readable - also where the other thing is the nearer one;
 *   - a moment with a ring (wrongInCut; the four of Locker Room here leave no wrong dot).
 * Everywhere else there is none: wrongElse.
 */
const ON_THE_ENGINE: Array<[game: Game<unknown>, margin: number, seed: number, counted: Count]> = [
  [fireRescueGame as Game<unknown>, STAGE_MARGIN, 1000, { moments: 300, holding: 104, dots: 75845, wrong: 0, wrongWithProp: 0, wrongInCut: 0, wrongElse: 0, cuts: 0, momentsWithCut: 0, mostSolids: 19 }],
  [fireChiefGame as Game<unknown>, STAGE_MARGIN, 1100, { moments: 300, holding: 0, dots: 99347, wrong: 0, wrongWithProp: 0, wrongInCut: 0, wrongElse: 0, cuts: 0, momentsWithCut: 0, mostSolids: 19 }],
  [fireFighterGame as Game<unknown>, TABLE_MARGIN, 1200, { moments: 300, holding: 47, dots: 62227, wrong: 12, wrongWithProp: 12, wrongInCut: 0, wrongElse: 0, cuts: 0, momentsWithCut: 0, mostSolids: 23 }],
  [lockerRoomGame as Game<unknown>, TABLE_MARGIN, 1300, { moments: 300, holding: 182, dots: 63281, wrong: 0, wrongWithProp: 0, wrongInCut: 0, wrongElse: 0, cuts: 4, momentsWithCut: 4, mostSolids: 10 }],
  [warehouseSortGame as Game<unknown>, TABLE_MARGIN, 1400, { moments: 300, holding: 160, dots: 48383, wrong: 0, wrongWithProp: 0, wrongInCut: 0, wrongElse: 0, cuts: 0, momentsWithCut: 0, mostSolids: 7 }],
  [logistiqueGame as Game<unknown>, TABLE_MARGIN, 1500, { moments: 300, holding: 66, dots: 101099, wrong: 0, wrongWithProp: 0, wrongInCut: 0, wrongElse: 0, cuts: 0, momentsWithCut: 0, mostSolids: 17 }],
  [fireRescueJuniorGame as Game<unknown>, STAGE_MARGIN, 1600, { moments: 300, holding: 80, dots: 72425, wrong: 0, wrongWithProp: 0, wrongInCut: 0, wrongElse: 0, cuts: 0, momentsWithCut: 0, mostSolids: 19 }],
  [robotEnFeteGame as Game<unknown>, TABLE_MARGIN, 1700, { moments: 300, holding: 116, dots: 47841, wrong: 0, wrongWithProp: 0, wrongInCut: 0, wrongElse: 0, cuts: 0, momentsWithCut: 0, mostSolids: 7 }],
];

for (const [game, margin, seed, counted] of ON_THE_ENGINE) {
  test(`the order on the real engine, ${game.id}: 300 moments, no wrong dot outside a referee's prop or a ring`, () => {
    const count = orderOnTheEngine(game, margin, seed);
    assert.equal(count.wrongElse, 0);
    assert.deepEqual(count, counted);
  });
}

test('the order on the real engine: the eight fields together', () => {
  const sum = (key: keyof Count): number => ON_THE_ENGINE.reduce((total, [, , , counted]) => total + counted[key], 0);
  assert.deepEqual(
    { moments: sum('moments'), holding: sum('holding'), dots: sum('dots'), wrong: sum('wrong'), wrongWithProp: sum('wrongWithProp'), wrongInCut: sum('wrongInCut'), wrongElse: sum('wrongElse'), cuts: sum('cuts') },
    { moments: 2400, holding: 755, dots: 570448, wrong: 12, wrongWithProp: 12, wrongInCut: 0, wrongElse: 0, cuts: 4 },
  );
});

// =============================================================================================
// Side faces and shadows
// =============================================================================================

test('sideFaces: the faces that look south, as they are seen', () => {
  const [game, margin] = GAMES[0];
  const view = fitRelief(topView(game, margin, 500), game.mat.height);
  // a box that stands straight: one face, its south side
  const straight = boxAt(300, 400, 80, 60);
  const faces = sideFaces(straight, 0, 50, view);
  assert.equal(faces.length, 1);
  // (the corners of a box: front left, front right, rear right, rear left - the south side is edge 2)
  assert.equal(faces[0].edge, 2);
  close(faces[0].nx, 0, 1e-12, 'it looks straight south');
  close(faces[0].ny, 1, 1e-12, 'it looks straight south');
  assert.deepEqual(faces[0].quad, [project(view, 340, 430, 0), project(view, 260, 430, 0), project(view, 260, 430, 50), project(view, 340, 430, 50)]);
  // 50 mm high: 25 mm on the screen; 80 mm wide: 80 mm on the screen
  close(faces[0].quad[0].y - faces[0].quad[3].y, 25 * view.scale, 1e-9, 'as high as half its height');
  close(faces[0].quad[0].x - faces[0].quad[1].x, 80 * view.scale, 1e-9, 'as wide as it is');

  // turned: two faces, each looking partly south; a lifted box: from its base to its top
  for (const degrees of [20, 45, 110, 200, 315]) {
    const turned = boxAt(300, 400, 80, 60, degrees);
    const seen = sideFaces(turned, 75, 95, view);
    assert.equal(seen.length, 2, `turned by ${degrees}`);
    for (const face of seen) {
      assert.ok(face.ny > 0);
      close(Math.hypot(face.nx, face.ny), 1, 1e-12, 'length 1');
      const p = turned[face.edge];
      const q = turned[(face.edge + 1) % 4];
      assert.deepEqual(face.quad, [project(view, p.x, p.y, 75), project(view, q.x, q.y, 75), project(view, q.x, q.y, 95), project(view, p.x, p.y, 95)]);
      // the face looks away from the middle of the box
      assert.ok(face.nx * ((p.x + q.x) / 2 - 300) + face.ny * ((p.y + q.y) / 2 - 400) > 0);
    }
    // given the other way round: the same faces
    const reversed = [...turned].reverse();
    const again = sideFaces(reversed, 75, 95, view);
    const middles = (list: typeof seen): string[] => list.map((face) => `${((face.quad[0].x + face.quad[1].x) / 2).toFixed(6)},${((face.quad[0].y + face.quad[1].y) / 2).toFixed(6)}`).sort();
    assert.deepEqual(middles(again), middles(seen));
    for (const face of again) assert.ok(face.ny > 0);
  }

  // the round footprint of the robot: the faces of its south half, whichever way it faces
  for (const heading of [0, 1, 2.2, -2]) {
    const rounded = roundedBox({ x: 300, y: 400, heading }, 70, 105, 65, CHASSIS_CORNER, CHASSIS_CORNER_STEPS);
    const seen = sideFaces(rounded, 0, 90, view);
    assert.ok(seen.length >= 7 && seen.length <= 8, `heading ${heading}: ${seen.length} faces`);
    assert.equal(new Set(seen.map((face) => face.edge)).size, seen.length);
  }
});

test('shadow hulls: the footprint moved by the light for its base and for its top, and the outline round both', () => {
  const area = (pts: Vec2[]): number => Math.abs(pts.reduce((sum, p, i) => sum + p.x * pts[(i + 1) % pts.length].y - pts[(i + 1) % pts.length].x * p.y, 0)) / 2;
  const inside = (pts: Vec2[], p: Vec2): boolean => {
    const signs = pts.map((a, i) => {
      const b = pts[(i + 1) % pts.length];
      return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
    });
    return signs.every((s) => s >= -1e-9) || signs.every((s) => s <= 1e-9);
  };
  const foot = boxAt(200, 300, 70, 70);

  // a tower of 50 mm on the mat: the shadow begins at its foot and reaches 15 mm right, 11 mm down
  const standing = shadowHull(foot, 0, 50);
  assert.equal(standing.length, 6, 'a square and the same square moved: six corners');
  for (const p of foot) {
    assert.ok(inside(standing, p), 'its own footprint is in its shadow');
    assert.ok(inside(standing, { x: p.x + LIGHT.x * 50, y: p.y + LIGHT.y * 50 }));
  }
  close(Math.max(...standing.map((p) => p.x)), 235 + 15, 1e-9, 'to the right');
  close(Math.max(...standing.map((p) => p.y)), 335 + 11, 1e-9, 'down the mat');
  close(Math.min(...standing.map((p) => p.x)), 165, 1e-9, 'not to the left');
  close(Math.min(...standing.map((p) => p.y)), 265, 1e-9, 'not up the mat');
  // the square, and the two strips it sweeps
  close(area(standing), 70 * 70 + 70 * 15 + 70 * 11, 1e-6, 'its area');

  // a thing without height: its footprint
  close(area(shadowHull(foot, 0, 0)), 70 * 70, 1e-9, 'flat');
  assert.equal(shadowHull(foot, 0, 0).length, 4);

  // lifted by 75 mm: the shadow has come away from the foot - the north-west corner is no longer in it
  const lifted = shadowHull(foot, 75, 115);
  assert.ok(!inside(lifted, { x: 166, y: 266 }));
  assert.ok(inside(lifted, { x: 165 + LIGHT.x * 75 + 1, y: 265 + LIGHT.y * 75 + 1 }));
  close(Math.min(...lifted.map((p) => p.x)), 165 + LIGHT.x * 75, 1e-9, 'its west edge');
  close(Math.max(...lifted.map((p) => p.y)), 335 + LIGHT.y * 115, 1e-9, 'its south edge');

  // a turned footprint and the round one of the robot: convex, and every moved corner inside
  for (const pts of [boxAt(0, 0, 40, 160, 33), roundedBox({ x: 0, y: 0, heading: 0.7 }, 70, 105, 65, CHASSIS_CORNER, CHASSIS_CORNER_STEPS)]) {
    const hull = shadowHull(pts, 0, 90);
    for (const p of pts) {
      assert.ok(inside(hull, p));
      assert.ok(inside(hull, { x: p.x + LIGHT.x * 90, y: p.y + LIGHT.y * 90 }));
    }
    assert.ok(hull.length <= 2 * pts.length);
    assert.ok(area(hull) > area(pts));
  }

  // convexHull itself: points inside and points on an edge are left out
  const hull = convexHull([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 5, y: 5 }, { x: 5, y: 0 }, { x: 10, y: 10 }]);
  assert.equal(hull.length, 4);
  assert.equal(area(hull), 100);
  assert.deepEqual(convexHull([{ x: 3, y: 1 }, { x: 1, y: 2 }]), [{ x: 1, y: 2 }, { x: 3, y: 1 }]);
});

// =============================================================================================
// The pointer
// =============================================================================================

test('reliefRobotHit: a pixel is on the robot on its top, on its front face and at its foot - not above, beside or below its picture', () => {
  for (const [game, margin] of [GAMES[0], GAMES[2], GAMES[4]]) {
    const sim = fieldOf(game);
    const config = sim.robotConfig;
    for (const size of SIZES) {
      const view = fitRelief(topView(game, margin, size), game.mat.height, sim);
      for (const heading of [0, 0.7, Math.PI / 2, Math.PI, -2.1]) {
        const pose: Pose = { x: game.mat.width * 0.4, y: game.mat.height * 0.6, heading };
        const where = `${game.id} at ${size}px, heading ${heading}`;
        const hit = (pixel: Vec2, dx = 0, dy = 0, tolerance = 0): boolean => reliefRobotHit(config, pose, view, pixel.x + dx, pixel.y + dy, tolerance);
        const hull = obbCorners(robotHull(config, pose));
        const middle = { x: (hull[0].x + hull[2].x) / 2, y: (hull[0].y + hull[2].y) / 2 };

        // the middle of its top, the middle of its foot, the robot's own position
        assert.ok(hit(project(view, middle.x, middle.y, config.chassisHeight)), `${where}: the top`);
        assert.ok(hit(project(view, middle.x, middle.y, 0)), `${where}: the foot`);
        assert.ok(hit(project(view, pose.x, pose.y, config.chassisHeight)), `${where}: over the axle`);
        // its front face (the side that looks at the viewer): the southmost corner of the box, half-way up
        const south = hull.reduce((a, b) => (b.y > a.y ? b : a));
        assert.ok(hit(project(view, south.x + (middle.x - south.x) * 0.02, south.y + (middle.y - south.y) * 0.02, config.chassisHeight / 2)), `${where}: the front face`);

        // the picture of the robot: every corner of the box at the floor and at the top
        const picture = hull.flatMap((p) => [project(view, p.x, p.y, 0), project(view, p.x, p.y, config.chassisHeight)]);
        const highest = picture.reduce((a, b) => (b.y < a.y ? b : a));
        const lowest = picture.reduce((a, b) => (b.y > a.y ? b : a));
        const leftmost = picture.reduce((a, b) => (b.x < a.x ? b : a));
        const rightmost = picture.reduce((a, b) => (b.x > a.x ? b : a));
        // 3 pixels above its highest point, below its lowest, beside it: not on the robot
        assert.ok(!hit(highest, 0, -3), `${where}: 3 px above`);
        assert.ok(!hit(lowest, 0, 3), `${where}: 3 px below`);
        assert.ok(!hit(leftmost, -3, 0), `${where}: 3 px to the left`);
        assert.ok(!hit(rightmost, 3, 0), `${where}: 3 px to the right`);
        // ... and just inside each of them (a little towards the middle of the picture): on it
        const centre = project(view, middle.x, middle.y, config.chassisHeight / 2);
        for (const edge of [highest, lowest, leftmost, rightmost]) {
          assert.ok(hit({ x: edge.x + (centre.x - edge.x) * 0.02, y: edge.y + (centre.y - edge.y) * 0.02 }), `${where}: just inside its picture`);
        }
        // far away
        assert.ok(!hit(project(view, middle.x, middle.y, 250 + config.chassisHeight)), `${where}: 250 mm above`);
        assert.ok(!hit(project(view, middle.x + 250, middle.y, 0)), `${where}: beside`);
        // with a tolerance of 14 mm round the robot (more than 2 pixels of the floor at these sizes) a near miss is a hit
        assert.ok(2 / (view.scale * view.depth) < 14);
        assert.ok(!hit(highest, 0, -2) && !hit(lowest, 0, 2) && !hit(leftmost, -2, 0) && !hit(rightmost, 2, 0), `${where}: 2 px away`);
        assert.ok(hit(highest, 0, -2, 14) && hit(lowest, 0, 2, 14) && hit(leftmost, -2, 0, 14) && hit(rightmost, 2, 0, 14), `${where}: 2 px away, with tolerance`);
      }
    }
  }
});

test('reliefRobotHit is what it says: some point of the line of sight, between the floor and the top of the robot, is in its box', () => {
  const [game, margin] = GAMES[0];
  const sim = fieldOf(game);
  const config = sim.robotConfig;
  const view = fitRelief(topView(game, margin, 500), game.mat.height);
  const pose: Pose = { x: 600, y: 700, heading: 0.5 };
  let on = 0;
  let off = 0;
  for (const tolerance of [0, 14]) {
    const hull = robotHull(config, pose);
    // a grid of pixels round the robot (at odd places, so that none is on an edge)
    for (let cssX = 150.37; cssX < 320; cssX += 3.1) {
      for (let cssY = 220.41; cssY < 400; cssY += 3.3) {
        let meets = false;
        for (let z = 0; z <= config.chassisHeight && !meets; z += 0.25) meets = pointInOBB(reliefToMat(view, cssX, cssY, z), hull, tolerance);
        assert.equal(reliefRobotHit(config, pose, view, cssX, cssY, tolerance), meets, `pixel ${cssX}, ${cssY}, tolerance ${tolerance}`);
        if (meets) on++;
        else off++;
      }
    }
  }
  assert.ok(on > 800 && off > 800, `${on} pixels on the robot, ${off} off it`);

  // a robot without height is the robot seen from above: the same test as robotHit, on the floor point
  const flat = { ...config, chassisHeight: 0 };
  for (let cssX = 150.37; cssX < 320; cssX += 7) {
    for (let cssY = 220.41; cssY < 400; cssY += 7) {
      for (const tolerance of [0, 14]) {
        assert.equal(reliefRobotHit(flat, pose, view, cssX, cssY, tolerance), robotHit(flat, pose, reliefToMat(view, cssX, cssY), tolerance));
      }
    }
  }
});

test('dragging the robot: the floor point under the pointer is not the place of the robot, and it moves as the pointer does', () => {
  const [game, margin] = GAMES[0];
  const sim = fieldOf(game);
  const config = sim.robotConfig;
  const pose = sim.world.robot.pose;
  for (const size of SIZES) {
    const view = fitRelief(topView(game, margin, size), game.mat.height, sim);
    // the pointer goes down on the middle of the robot's top
    const down = project(view, pose.x, pose.y, config.chassisHeight);
    assert.ok(reliefRobotHit(config, pose, view, down.x, down.y));
    // that pixel means a floor point 52 mm further up the mat: a drag that put the robot at the floor point under the pointer would make it jump there
    const floor = reliefToMat(view, down.x, down.y);
    close(pose.y - floor.y, (config.chassisHeight * view.rise) / view.depth, 1e-9, 'how far the floor point is from the robot');
    close(pose.y - floor.y, 52, 0.2, 'about 52 mm');
    close(floor.x, pose.x, 1e-9, 'the same column');

    // So the stage (StageCanvas.tsx) keeps how far the robot is from the floor point under the pointer, from the press on.
    // The pointer goes 30 pixels to the right and 20 down the screen:
    const next = reliefToMat(view, down.x + 30, down.y + 20);
    const moved = { x: next.x + (pose.x - floor.x), y: next.y + (pose.y - floor.y) };
    // so many pixels to the right are so many mm at the scale; down the screen the floor is 87 % as deep
    close(moved.x - pose.x, 30 / view.scale, 1e-9, 'to the right');
    close(moved.y - pose.y, 20 / (view.scale * view.depth), 1e-9, 'down the mat');
    // ... and the point of the robot that was under the pointer is under it again
    const under = project(view, moved.x, moved.y, config.chassisHeight);
    close(under.x, down.x + 30, 1e-9, 'under the pointer, x');
    close(under.y, down.y + 20, 1e-9, 'under the pointer, y');
  }
});

// =============================================================================================
// Which view the stage shows
// =============================================================================================

test('showsRelief: the 3D view only when the student chose it, the ruler is off and the game has no painters of its own', () => {
  const table: Array<[relief: boolean | undefined, rulerOn: boolean, hasPainters: boolean, shown: boolean]> = [
    [true, false, false, true],
    [true, true, false, false],
    [true, false, true, false],
    [true, true, true, false],
    [false, false, false, false],
    [false, true, false, false],
    [false, false, true, false],
    [false, true, true, false],
    // a saved view from before the 3D view existed has no such choice: the view from above
    [undefined, false, false, false],
    [undefined, true, false, false],
    [undefined, false, true, false],
    [undefined, true, true, false],
  ];
  for (const [relief, rulerOn, hasPainters, shown] of table) {
    const options = relief === undefined ? { overlays: true, sensors: false, trail: true } : { overlays: true, sensors: false, trail: true, relief };
    assert.equal(showsRelief(options, rulerOn, hasPainters), shown, JSON.stringify({ relief, rulerOn, hasPainters }));
  }
  assert.equal(showsRelief({}, false, false), false);
  // the ruler does not change the choice: when it goes off, the 3D view is back
  const chosen = { relief: true };
  assert.equal(showsRelief(chosen, true, false), false);
  assert.equal(showsRelief(chosen, false, false), true);
  assert.deepEqual(chosen, { relief: true });
});

// =============================================================================================
// No canvas
// =============================================================================================

test('relief.ts is plain arithmetic: no canvas, no document, no clock and no chance in it', () => {
  const source = fileText('./relief.ts');
  // (the code only: the comments may speak of the canvas)
  const code = source.replace(/\/\*[^]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  assert.ok(code.length > 5000);
  for (const word of [/\bctx\b/, /CanvasRenderingContext2D/, /\bdocument\b/, /\bwindow\b/, /getContext/, /Math\.random/, /Date\b/, /performance\b/]) {
    assert.ok(!word.test(code), `relief.ts has ${word}`);
  }
});
