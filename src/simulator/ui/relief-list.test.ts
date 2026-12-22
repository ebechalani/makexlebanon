/**
 * What the tilted 3D view paints, and in which order (./relief-list.ts): the list of one moment.
 *
 *   - the layers come in their order, every item has a key that is unique in its list and stays
 *     the same from one picture to the next;
 *   - the solids come in the painting order of relief.ts;
 *   - the look that was settled: one item for all shadows (short ones for tall walls, none for a
 *     kerb), see-through panes above 100 mm, the far outer wall solid, the robot with its wheels,
 *     its lid and its arm, the outline of the claw last, the dashed mark under a lifted thing, the
 *     Team Box as glass, the flame on the fire;
 *   - what must stay readable: the distance of the ultrasonic sensor is written after the solids,
 *     the outlines and the names; the letter on a thing in the claw is written after an outline
 *     that would strike it through - unless something stands in front of the letter: then it
 *     stays with its thing, hidden as the top it is written on -; and the dots of the line sensor
 *     do not lie across a thing in the claw that is in front of the robot;
 *   - the names of the zones are not placed by the list: it carries what the painter needs, and
 *     zoneNamePlaces places them once the width of a text is known.
 *
 * No canvas is needed for any of it. The worlds are the games' own, the robot is driven by small
 * scripts through the engine - no example program is opened.
 *
 * Run with:  npx tsx --test src/simulator/ui/relief-list.test.ts
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { TABLE_MARGIN, createEngineSimulation } from '../core/engine';
import { obbCorners, type Vec2 } from '../core/geometry';
import type { RobotIO } from '../core/io';
import { liftAngleForHeight } from '../core/robot';
import { drive, forever, scripted, sleep, turn, waitUntil, type Script } from '../core/test-helpers';
import type { Body, FixedWall, Game, Pose, Simulation } from '../core/types';
import { fireChiefGame } from '../fire-chief/game';
import { SQUARE_MIDDLES } from '../fire-fighter/field';
import { cubeId, fireFighterGame, flapId } from '../fire-fighter/game';
import { fireRescueJuniorGame } from '../fire-rescue-junior/game';
import { juniorScenarioFromIndex } from '../fire-rescue-junior/scenario';
import { fireRescueGame } from '../fire-rescue/game';
import { PROP_CARD, PROP_TEAM_BOX, lockerRoomGame } from '../locker-room/game';
import { logistiqueGame } from '../logistique-intelligente/game';
import { robotEnFeteGame } from '../robot-en-fete/game';
import { warehouseSortGame } from '../warehouse-sort/game';
import { parseHex, rgbCss, shade } from './format';
import {
  CHASSIS_CORNER,
  CHASSIS_CORNER_STEPS,
  FLAME_EDGE,
  KERB_HEIGHT,
  SEE_THROUGH_FROM,
  TALL_WALL_SHADOW,
  fitRelief,
  flameHeight,
  paintingOrder,
  project,
  reliefToMat,
  roundedBox,
  shadowHull,
  sideFaces,
  solidsOf,
  type ReliefView,
  type Solid,
} from './relief';
import { RELIEF_LAYERS, bodyInk, reliefList, struck, textPlace, zoneNamePlaces, type FlatItem, type ReliefItem, type ReliefList, type TextItem, type ZoneNamesItem } from './relief-list';
import { FIRE_KIND, MatPainter, STAGE_MARGIN, TABLE_COLOR, beamOf, drawBody, fitView, liftFraction, placeZoneLabels, propBox, ridersOfHeld, type StageOptions, type StageScene, type StageSim } from './render';
import { Trail } from './trail';

// =============================================================================================
// Matches on the eight fields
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
  // Fire Rescue Senior: the red bucket taken off tower W1
  { game: fireRescueGame as Game<unknown>, margin: STAGE_MARGIN, from: southOf(420.85, 426.5, 60), play: take(60, 50, 70, 115), ends: { holding: 'bucket:red' } },
  // Fire Rescue Junior, with one of its own draws of the buckets: the green person taken from the mat, from the west
  {
    game: fireRescueJuniorGame as Game<unknown>,
    scenario: juniorScenarioFromIndex(17),
    margin: STAGE_MARGIN,
    from: { x: 1050.1 - GRIP_FORWARD - 40, y: 1134.7, heading: Math.PI / 2 },
    play: take(40, 0, 80, -60),
    ends: { holding: 'person:green' },
  },
  // Fire Chief (no claw: a fan): out of the START cell, then the fan blows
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
  // Fire Fighter: the yellow cube
  { game: fireFighterGame as Game<unknown>, margin: TABLE_MARGIN, from: southOf(633.713, 827.638, 30), play: take(30, 0, 60, 90), ends: { holding: 'cube:yellow' } },
  // Locker Room: the token of zone A, the Team Box on the robot
  { game: lockerRoomGame as Game<unknown>, margin: TABLE_MARGIN, from: southOf(130.835, 776.325, 40), play: take(40, 0, 50, 70), ends: { holding: 'token:A' } },
  // Warehouse Sort: the cube of W3, from the east
  { game: warehouseSortGame as Game<unknown>, margin: TABLE_MARGIN, from: { x: 125.61 + GRIP_FORWARD + 40, y: 1105.335, heading: -Math.PI / 2 }, play: take(40, 0, 90, 50), ends: { holding: 'cube:W3' } },
  // Logistique intelligente: a stack of two cubes taken by its bottom cube (cube 10 rides on cube 5, over the fingers)
  { game: logistiqueGame as Game<unknown>, margin: TABLE_MARGIN, play: take(1123.5 - 652 - GRIP_FORWARD, 0, 120, 35), ends: { holding: 'cube:5' } },
  // Robot en fête (Tri d'entrepôt): a cube, turned away with it
  { game: robotEnFeteGame as Game<unknown>, margin: TABLE_MARGIN, from: southOf(1125.555, 134.315, 40), play: take(40, 0, 100, -130), ends: { holding: 'cube:W2' } },
];
const field = (game: unknown): Field => FIELDS.find((f) => f.game === game) as Field;
const FIRE_CHIEF = field(fireChiefGame);
const LOCKER_ROOM = field(lockerRoomGame);
const FIRE_RESCUE = field(fireRescueGame);

interface Match {
  sim: Simulation<unknown>;
  trail: Trail;
  /** let the match run until `reached`; `each` is called after every tick */
  until(reached: () => boolean, each?: (tick: number) => void): void;
}

/** A new match on a field, not started yet: it plays `play` (left out: nothing) from `from` (left out: the game's start pose). */
function matchOn(f: Field, play?: Script, from?: Pose): Match & { played(): boolean } {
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
    until(reached, each) {
      if (sim.status === 'ready') sim.start();
      for (let tick = 0; tick < 5000 && !reached(); tick++) {
        sim.step(1);
        sim.drainEvents();
        trail.add(sim.world.robot.pose.x, sim.world.robot.pose.y);
        each?.(tick);
      }
      assert.ok(reached(), `${f.game.id}: the match came to where it is looked at`);
      assert.equal(sim.status, 'running', `${f.game.id}: the match is still on`);
    },
  };
}

/** The match of a field, played to its end: the claw is up and holds its thing (Fire Chief: the fan blows). */
function playedMatch(f: Field, each?: (match: Match, tick: number) => void): Match {
  const match = matchOn(f, f.play, f.from);
  match.until(match.played, each ? (tick) => each(match, tick) : undefined);
  const robot = match.sim.world.robot;
  if (f.ends === 'fan') {
    assert.equal(robot.fanOn, true);
  } else {
    assert.equal(robot.gripper.holding, f.ends.holding);
    assert.equal(robot.gripper.height, match.sim.robotConfig.gripper.liftUpHeight);
  }
  return match;
}

// =============================================================================================
// One list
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
}

interface Listed extends ReliefList {
  view: ReliefView;
  scene: StageScene;
  keys: string[];
  /** the item with this key (it must be there) */
  item(key: string): ReliefItem;
  has(key: string): boolean;
  /** where the item with this key is in the list (-1: not there) */
  at(key: string): number;
  /** the solids of the moment, by key */
  solid(key: string): Solid;
}

/** The list of one moment of `sim`, as the screen of its game would paint it. */
function listOf(sim: StageSim, margin: number, picture: Picture = {}): Listed {
  const mat = sim.game.mat;
  const top = fitView(picture.size ?? 500, picture.size ?? 500, mat.width, mat.height, picture.dpr ?? 1, margin);
  const view = fitRelief(top, mat.height, sim);
  const scene: StageScene = {
    sim,
    view: top,
    options: picture.options ?? ALL_ON,
    mat: new MatPainter(mat.vector),
    trail: picture.trail ?? new Trail(),
    overlays: sim.game.overlays((sim as Partial<Simulation<unknown>>).scenario ?? sim.game.defaultScenario()),
    placing: picture.placing ?? false,
    ghost: picture.ghost ?? null,
    ruler: null,
  };
  const list = reliefList(scene, view);
  const keys = list.items.map((item) => item.key);
  const solids = new Map(solidsOf(sim, view).map((s) => [s.key, s]));
  return {
    ...list,
    view,
    scene,
    keys,
    has: (key) => keys.includes(key),
    at: (key) => keys.indexOf(key),
    item(key) {
      const found = list.items.find((item) => item.key === key);
      assert.ok(found, `the list has no item '${key}'`);
      return found;
    },
    solid(key) {
      const found = solids.get(key);
      assert.ok(found, `no solid '${key}'`);
      return found;
    },
  };
}

/** The same field at the same moment, with something of its world changed (the simulation itself is left alone). */
function changed(sim: Simulation<unknown>, change: { pose?: Partial<Pose>; bodies?: Body[]; walls?: FixedWall[]; readSensors?: StageSim['readSensors'] }): StageSim & { scenario: unknown } {
  const robot = change.pose ? { ...sim.world.robot, pose: { ...sim.world.robot.pose, ...change.pose } } : sim.world.robot;
  return {
    world: { ...sim.world, robot, bodies: change.bodies ?? sim.world.bodies, ...(change.walls ? { walls: change.walls } : {}) },
    robotConfig: sim.robotConfig,
    game: sim.game,
    status: sim.status,
    readSensors: change.readSensors ?? (() => sim.readSensors()),
    scenario: sim.scenario,
  };
}

/** The ids of what the claw carries: the thing it holds, and what stands on that (a stack of Logistique). */
function carriedBy(sim: StageSim): string[] {
  const holding = sim.world.robot.gripper.holding;
  return holding === null ? [] : [holding, ...ridersOfHeld(sim.world.bodies, holding).map((body) => body.id)];
}

/** The same moment with the robot turned on the spot to `heading` - and what its claw carries turned with it, as in a match. */
function turnedTo(sim: Simulation<unknown>, heading: number): StageSim & { scenario: unknown } {
  const pose = sim.world.robot.pose;
  const by = heading - pose.heading;
  const cos = Math.cos(by);
  const sin = Math.sin(by);
  const carried = carriedBy(sim);
  const bodies = sim.world.bodies.map((b) => (carried.includes(b.id) ? { ...b, x: pose.x + (b.x - pose.x) * cos - (b.y - pose.y) * sin, y: pose.y + (b.x - pose.x) * sin + (b.y - pose.y) * cos, angle: b.angle + by } : b));
  return changed(sim, { pose: { heading }, bodies });
}

const poly = (item: ReliefItem): Extract<ReliefItem, { kind: 'poly' }> => {
  assert.equal(item.kind, 'poly', item.key);
  return item as Extract<ReliefItem, { kind: 'poly' }>;
};
const flat = (item: ReliefItem): FlatItem => {
  assert.equal(item.kind, 'flat', item.key);
  return item as FlatItem;
};
const text = (item: ReliefItem): Extract<ReliefItem, { kind: 'text' }> => {
  assert.equal(item.kind, 'text', item.key);
  return item as Extract<ReliefItem, { kind: 'text' }>;
};
const raised = (view: ReliefView, pts: Vec2[], z: number): Vec2[] => pts.map((p) => project(view, p.x, p.y, z));
const css = (hex: string, amount: number): string => rgbCss(shade(parseHex(hex), amount));

/** Is this key an item of that solid? (`body:cube:5/top` belongs to `body:cube:5`.) */
const belongsTo = (key: string, solidKey: string): boolean => key.startsWith(`${solidKey}/`);

/**
 * The letter on a game element. It has one of two keys: '.../label' where it is written with its
 * thing, '.../label-over' where it is written after the outlines (a thing in the claw).
 */
const letterOf = (list: Listed, id: string): TextItem => text(list.item(list.has(`body:${id}/label-over`) ? `body:${id}/label-over` : `body:${id}/label`));

// =============================================================================================
// Layers and keys
// =============================================================================================

test('the layers of the list, from the bottom up', () => {
  assert.deepEqual(RELIEF_LAYERS, ['table', 'mat', 'zones', 'start', 'path', 'shadows', 'beam', 'marks', 'solids', 'sensors', 'outlines', 'names', 'distance', 'ghost']);
});

/** The pictures every field is looked at in: before the match with everything on and a refused start pose, and plain. */
function pictures(f: Field): Array<[name: string, list: Listed]> {
  const fresh = matchOn(f).sim;
  const ghost: Pose = { x: f.game.mat.width * 0.8, y: f.game.mat.height * 0.45, heading: 0.6 };
  const played = playedMatch(f);
  return [
    ['fresh, everything on, a refused start pose', listOf(fresh, f.margin, { placing: true, ghost })],
    ['fresh, everything off', listOf(fresh, f.margin, { options: ALL_OFF })],
    ['played, everything on', listOf(played.sim, f.margin, { trail: played.trail })],
    ['played, a small sharp stage', listOf(played.sim, f.margin, { size: 320, dpr: 2, trail: played.trail })],
    ['played, everything off', listOf(played.sim, f.margin, { options: ALL_OFF })],
  ];
}

test('in every game the items come layer by layer, and every key is there once', () => {
  let lists = 0;
  const layersSeen = new Set<string>();
  for (const f of FIELDS) {
    for (const [name, list] of pictures(f)) {
      const where = `${f.game.id}, ${name}`;
      lists++;
      assert.ok(list.items.length >= 20, where);
      // the table first: it wipes the canvas
      assert.deepEqual(list.items[0], { kind: 'table', key: 'table', layer: 'table', fill: TABLE_COLOR }, where);
      let layer = 0;
      for (const item of list.items) {
        const at = RELIEF_LAYERS.indexOf(item.layer);
        assert.ok(at >= 0, `${where}: ${item.key} is in layer '${item.layer}'`);
        assert.ok(at >= layer, `${where}: ${item.key} (${item.layer}) comes after an item of '${RELIEF_LAYERS[layer]}'`);
        layer = at;
        layersSeen.add(item.layer);
        assert.ok(item.key.length > 0, where);
      }
      assert.equal(new Set(list.keys).size, list.keys.length, `${where}: ${list.keys.filter((key, i) => list.keys.indexOf(key) !== i).join(', ')} twice`);
      // every number in the list is a number: nothing was worked out from something that is missing
      JSON.stringify(list.items, (_, value: unknown) => {
        if (typeof value === 'number') assert.ok(Number.isFinite(value), where);
        return value;
      });
    }
  }
  assert.equal(lists, 40);
  assert.deepEqual([...layersSeen].sort(), [...RELIEF_LAYERS].sort(), 'every layer came up');
});

test('what is switched on decides what is in the list: zones, path, sensors, the start zone, the ghost', () => {
  for (const f of FIELDS) {
    const fresh = matchOn(f).sim;
    const mat = f.game.mat;
    const ghost: Pose = { x: mat.width * 0.8, y: mat.height * 0.45, heading: 0.6 };
    const on = listOf(fresh, f.margin, { placing: true, ghost });
    const off = listOf(fresh, f.margin, { options: ALL_OFF });
    const where = f.game.id;

    // the ground: always
    for (const list of [on, off]) {
      const { view } = list;
      assert.deepEqual(list.keys.slice(0, 4), ['table', 'mat/shadow', 'mat/paper', 'mat'], where);
      const corners = [{ x: 0, y: 0 }, { x: mat.width, y: 0 }, { x: mat.width, y: mat.height }, { x: 0, y: mat.height }];
      assert.deepEqual(list.item('mat/paper'), { kind: 'poly', key: 'mat/paper', layer: 'mat', pts: raised(view, corners, 0), fill: '#ffffff' });
      // the mat lies on the table: a dark rectangle shows 3 mm to its right and 5 mm below it
      assert.deepEqual(poly(list.item('mat/shadow')).pts, raised(view, corners.map((p) => ({ x: p.x + 3, y: p.y + 5 })), 0), where);
      assert.deepEqual(list.item('mat'), { kind: 'flat', key: 'mat', layer: 'mat', painter: 'mat', z: 0 });
    }

    // with everything on, before the match, with a start pose that was refused
    assert.deepEqual(on.item('zones'), { kind: 'flat', key: 'zones', layer: 'zones', painter: 'zones', z: 0 });
    assert.deepEqual(on.item('start-zone'), { kind: 'flat', key: 'start-zone', layer: 'start', painter: 'startZone', z: 0, illegal: true });
    assert.deepEqual(on.item('trail'), { kind: 'flat', key: 'trail', layer: 'path', painter: 'trail', z: 0 });
    assert.deepEqual(on.item('ghost'), { kind: 'flat', key: 'ghost', layer: 'ghost', painter: 'ghost', z: 0, pose: ghost });
    // the last three: the names of the zones, the distance where the sensor sees something, the ghost
    assert.deepEqual(on.keys.slice(on.at('zone-names')), ['zone-names', ...(on.has('ultrasonic-label') ? ['ultrasonic-label'] : []), 'ghost'], where);
    assert.ok(on.has('beam') && on.has('probes'), where);
    // without a ghost the start zone is not red
    assert.deepEqual(listOf(fresh, f.margin, { placing: true }).item('start-zone'), { kind: 'flat', key: 'start-zone', layer: 'start', painter: 'startZone', z: 0, illegal: false }, where);

    // with everything off, during a match
    for (const key of ['zones', 'start-zone', 'trail', 'ghost', 'zone-names', 'beam', 'probes', 'colour-sight', 'ultrasonic-label']) assert.ok(!off.has(key), `${where}: ${key}`);
    // (what is under the mat changes nothing of the solids, their shadows and the outlines)
    const always = (list: Listed): ReliefItem[] => list.items.filter((item) => ['table', 'mat', 'shadows', 'marks', 'solids', 'outlines'].includes(item.layer));
    assert.deepEqual(always(on), always(off), where);
  }
});

test('the sensors are read once for a list, and not at all while Sensors is off', () => {
  for (const f of [FIRE_RESCUE, FIRE_CHIEF, LOCKER_ROOM]) {
    const sim = playedMatch(f).sim;
    let reads = 0;
    const counting = changed(sim, {
      readSensors: () => {
        reads++;
        return sim.readSensors();
      },
    });
    const on = listOf(counting, f.margin);
    assert.equal(reads, 1, f.game.id);
    const sensors = sim.readSensors();
    const beam = beamOf(sim, sensors);
    const top = sim.robotConfig.chassisHeight;
    // the cone lies on the floor, under the solids; the dots of the line sensor at the height of the robot's top, over them
    assert.deepEqual(on.item('beam'), { kind: 'flat', key: 'beam', layer: 'beam', painter: 'beam', z: 0, beam });
    // (while a thing in the claw is painted after the robot the dots are painted with the robot: the test of the dots below)
    if (on.has('probes')) assert.deepEqual(on.item('probes'), { kind: 'flat', key: 'probes', layer: 'sensors', painter: 'probes', z: top, sensors });
    else assert.deepEqual(on.item('robot:chassis/probes'), { kind: 'flat', key: 'robot:chassis/probes', layer: 'solids', painter: 'probes', z: top, sensors });
    assert.ok(on.at('beam') > on.at('shadows') && on.at('beam') < on.at('robot:chassis/top'), f.game.id);
    assert.ok(Math.max(on.at('probes'), on.at('robot:chassis/probes')) > on.at('robot:chassis/top'), f.game.id);
    // the reach of a colour sensor: only a robot that has one fixed to its front (Fire Chief)
    assert.equal(on.has('colour-sight'), f === FIRE_CHIEF, f.game.id);
    if (f === FIRE_CHIEF) assert.deepEqual(on.item('colour-sight'), { kind: 'flat', key: 'colour-sight', layer: 'sensors', painter: 'colourSight', z: top, sensors });
    // the distance: only while the sensor sees something; upright, beside the END of the beam on the floor
    assert.equal(on.has('ultrasonic-label'), beam.sees, f.game.id);
    if (beam.sees) {
      const end = beam.origin.y + beam.range * Math.sin(beam.centre);
      assert.deepEqual(on.item('ultrasonic-label'), { kind: 'upright', key: 'ultrasonic-label', layer: 'distance', painter: 'ultrasonicLabel', anchorY: end, z: 0, sensors, beam });
    }

    reads = 0;
    const off = listOf(counting, f.margin, { options: ALL_OFF });
    listOf(counting, f.margin, { options: { overlays: true, sensors: false, trail: true } });
    assert.equal(reads, 0, f.game.id);
    assert.ok(!off.has('probes') && !off.has('robot:chassis/probes'), f.game.id);
  }
  // both cases of the distance: Fire Chief looks at a wall; a sensor that sees nothing has its cone, and no number
  const chief = playedMatch(FIRE_CHIEF).sim;
  assert.ok(listOf(chief, FIRE_CHIEF.margin).has('ultrasonic-label'));
  const nothing = { ...chief.readSensors(), ultrasonicCm: chief.robotConfig.ultrasonic.maxRangeCm };
  const blind = listOf(changed(chief, { readSensors: () => nothing }), FIRE_CHIEF.margin);
  assert.ok(blind.has('beam') && !blind.has('ultrasonic-label'));
  assert.equal((flat(blind.item('beam')) as { beam?: { sees: boolean } }).beam?.sees, false);
});

test('a key names its thing: the same list twice, the things given in another order, a robot that turns', () => {
  for (const f of FIELDS) {
    const sim = playedMatch(f).sim;
    const list = listOf(sim, f.margin);
    // the same moment: the same list
    assert.deepEqual(listOf(sim, f.margin).items, list.items, f.game.id);

    // the world lists its things the other way round: every item is what it was (only ties of the order may fall the other way)
    const reversed = listOf(changed(sim, { bodies: [...sim.world.bodies].reverse(), walls: [...(sim.world.walls ?? [])].reverse() }), f.margin);
    assert.deepEqual([...reversed.keys].sort(), [...list.keys].sort(), f.game.id);
    for (const item of list.items) {
      if (item.kind === 'shadows' || item.kind === 'zoneNames') continue;
      assert.deepEqual(reversed.item(item.key), item, `${f.game.id}: ${item.key}`);
    }

    // the robot turns on the spot: faces turn into sight and out of it, everything else keeps its key
    const whatIs = new Map<string, string>();
    const kindOf = (item: ReliefItem): string => `${item.kind}/${item.layer}/${item.kind === 'flat' ? item.painter : ''}`;
    // (the dots of the line sensor and the letters of what the claw carries have two places each, and so two keys: their own tests below)
    const carried = carriedBy(sim);
    const fixed = (keys: string[]): string[] => keys.filter((key) => !key.startsWith('robot:') && !key.startsWith('prop:') && key !== 'probes' && !carried.some((id) => belongsTo(key, `body:${id}`))).sort();
    for (let degrees = 0; degrees < 360; degrees += 7) {
      // (what the claw holds and what rides on it would turn with the robot: here it turns alone, which is enough for the keys)
      const turned = listOf(changed(sim, { pose: { heading: (degrees * Math.PI) / 180 } }), f.margin);
      assert.equal(new Set(turned.keys).size, turned.keys.length, `${f.game.id} at ${degrees} degrees`);
      for (const item of turned.items) {
        const was = whatIs.get(item.key);
        if (was !== undefined) assert.equal(kindOf(item), was, `${f.game.id}: ${item.key} at ${degrees} degrees`);
        whatIs.set(item.key, kindOf(item));
      }
      // what does not belong to the robot has the keys it had
      assert.deepEqual(fixed(turned.keys), fixed(list.keys), `${f.game.id} at ${degrees} degrees`);
      // and of the robot: its top, its lid, the tops of its fingers and their outlines are in every picture
      const robotKeys = ['robot:chassis/lid', 'robot:chassis/top'];
      if (sim.robotConfig.gripper.enabled) robotKeys.push('robot:arm', 'robot:finger-left/top', 'robot:finger-right/top', 'robot:finger-left/outline', 'robot:finger-right/outline');
      for (const key of robotKeys) assert.ok(turned.has(key), `${f.game.id} at ${degrees} degrees: ${key}`);
    }
  }
});

test('over a whole match every key stays with its thing, and the solids come in the painting order', () => {
  let moments = 0;
  for (const f of FIELDS) {
    const whatIs = new Map<string, string>();
    const look = (match: Match, tick: number): void => {
      if (tick % 8 !== 0) return;
      moments++;
      const { sim } = match;
      const list = listOf(sim, f.margin, { trail: match.trail });
      const where = `${f.game.id}, tick ${tick}`;
      assert.equal(new Set(list.keys).size, list.keys.length, where);
      for (const item of list.items) {
        const kind = `${item.kind}/${item.layer}/${item.kind === 'flat' ? item.painter : ''}`;
        const was = whatIs.get(item.key);
        if (was !== undefined) assert.equal(kind, was, `${where}: ${item.key}`);
        whatIs.set(item.key, kind);
      }

      // the solids: each one's items together, one solid after the other, in the order of relief.ts
      const solids = solidsOf(sim, list.view);
      const { order, cuts } = paintingOrder(solids);
      assert.equal(list.solids, solids.length, where);
      assert.equal(list.cuts, cuts, where);
      const owner = (key: string): string | undefined => {
        // (the arm and the wheels are painted with the chassis)
        if (key === 'robot:arm' || key.startsWith('robot:wheel-') || key.startsWith('robot:hub-')) return 'robot:chassis';
        return solids.find((s) => belongsTo(key, s.key))?.key;
      };
      const seen: string[] = [];
      for (const item of list.items) {
        if (item.layer !== 'solids') continue;
        const solid = owner(item.key);
        assert.ok(solid, `${where}: ${item.key} belongs to no solid`);
        if (seen[seen.length - 1] !== solid) seen.push(solid);
      }
      assert.deepEqual(seen, order.map((s) => s.key), where);
      // every solid has a top; nothing but solids is in that layer
      for (const s of solids) assert.ok(list.has(`${s.key}/top`), `${where}: ${s.key}/top`);
    };
    playedMatch(f, look);
  }
  assert.ok(moments > 200, `${moments} moments`);
});

// =============================================================================================
// Shadows
// =============================================================================================

test('all shadows are one item: one hull for each wall, game element and part of the robot - short for a tall wall, none for a kerb or for what the referee holds', () => {
  for (const f of FIELDS) {
    for (const [name, list] of pictures(f)) {
      const where = `${f.game.id}, ${name}`;
      const shadows = list.items.filter((item) => item.kind === 'shadows');
      assert.equal(shadows.length, 1, where);
      const item = shadows[0];
      assert.ok(item.kind === 'shadows');
      assert.deepEqual({ key: item.key, layer: item.layer, fill: item.fill }, { key: 'shadows', layer: 'shadows', fill: 'rgba(15, 23, 42, 0.22)' }, where);
      // on the floor: after the mat, the zones and the path, before every solid
      assert.ok(list.at('shadows') > list.at('mat') && list.items.slice(list.at('shadows') + 1).every((later) => !['table', 'mat', 'zones', 'start', 'path'].includes(later.layer)), where);

      const expected: Vec2[][] = [];
      for (const s of solidsOf(list.scene.sim, list.view)) {
        const what = s.what;
        if (what.type === 'prop') continue;
        if (what.type === 'wall') {
          if (what.look === 'kerb') continue;
          expected.push(shadowHull(s.draw, 0, what.look === 'low' ? what.wall.h : TALL_WALL_SHADOW));
        } else {
          expected.push(shadowHull(s.draw, s.z0, s.z1));
        }
      }
      assert.deepEqual(item.hulls, expected, where);
    }
  }

  // Fire Chief: 17 walls of 150 mm, one of them a kerb; the fire; the robot (no claw)
  const chief = listOf(matchOn(FIRE_CHIEF).sim, FIRE_CHIEF.margin);
  const hulls = (chief.item('shadows') as Extract<ReliefItem, { kind: 'shadows' }>).hulls;
  assert.equal(hulls.length, 16 + 1 + 1);
  // a wall of 150 mm would throw its shadow 45 mm to the right; the short one ends after 18 mm
  const pane = chief.solid('wall:wall:C1-C2');
  const reach = (hull: Vec2[], s: Solid): number => Math.max(...hull.map((p) => p.x)) - Math.max(...s.draw.map((p) => p.x));
  const paneHull = hulls[solidsOf(chief.scene.sim, chief.view).filter((s) => !(s.what.type === 'wall' && s.what.look === 'kerb')).findIndex((s) => s.key === pane.key)];
  assert.ok(Math.abs(reach(paneHull, pane) - 0.3 * TALL_WALL_SHADOW) < 1e-9, `the shadow of a pane reaches ${reach(paneHull, pane)} mm`);

  // Locker Room: the Team Box on the robot casts none - five game elements, the gate, the chassis, two fingers
  const locker = listOf(matchOn(LOCKER_ROOM).sim, LOCKER_ROOM.margin);
  assert.equal(locker.solids, 10);
  assert.equal((locker.item('shadows') as Extract<ReliefItem, { kind: 'shadows' }>).hulls.length, 9);
});

// =============================================================================================
// Walls
// =============================================================================================

test('walls above 100 mm are see-through panes with a solid top edge; the far outer wall is solid, the near one a kerb of 20 mm', () => {
  const sim = matchOn(FIRE_CHIEF).sim;
  for (const size of [320, 500, 900]) {
    const list = listOf(sim, FIRE_CHIEF.margin, { size });
    const { view } = list;
    const counted = { pane: 0, far: 0, kerb: 0 };
    for (const wall of sim.world.walls ?? []) {
      const s = list.solid(`wall:${wall.id}`);
      assert.ok(s.what.type === 'wall');
      const look = s.what.look;
      assert.ok(look !== 'low' && wall.h > SEE_THROUGH_FROM);
      counted[look]++;
      const mine = list.items.filter((item) => belongsTo(item.key, s.key));
      const seen = sideFaces(s.draw, 0, s.z1, view);
      const faces = mine.filter((item) => item.key.includes('/face')).map(poly);
      assert.deepEqual(faces.map((face) => face.key), seen.map((face) => `${s.key}/face${face.edge}`), s.key);
      assert.deepEqual(faces.map((face) => face.pts), seen.map((face) => face.quad), s.key);
      const top = poly(list.item(`${s.key}/top`));
      // the top edge: solid, in the colour of the wall, at the height the wall is drawn with
      assert.deepEqual(top, { kind: 'poly', key: `${s.key}/top`, layer: 'solids', pts: raised(view, s.draw, s.z1), fill: wall.fill, stroke: css(wall.fill, -0.55), width: 1 }, s.key);
      assert.equal(mine[mine.length - 1], top, `${s.key}: its top last`);
      if (look === 'pane') {
        // a dark line where it stands, then the pane: one can see the floor and the robot behind it
        assert.deepEqual(mine[0], { kind: 'poly', key: `${s.key}/foot`, layer: 'solids', pts: raised(view, s.draw, 0), fill: css(wall.fill, -0.55) }, s.key);
        assert.ok(faces.length >= 1 && faces.every((face) => face.alpha === 0.42), s.key);
        assert.equal(mine.length, faces.length + 2, s.key);
        assert.equal(s.z1, 150);
      } else {
        // solid: no foot line, faces that hide what is behind them
        assert.ok(!list.has(`${s.key}/foot`), s.key);
        assert.ok(faces.length >= 1 && faces.every((face) => face.alpha === undefined), s.key);
        assert.equal(mine.length, faces.length + 1, s.key);
        assert.equal(s.z1, look === 'kerb' ? KERB_HEIGHT : 150);
      }
    }
    assert.deepEqual(counted, { pane: 15, far: 1, kerb: 1 }, `at ${size}px`);
    // the kerb: its face is 20 mm high on the mat, 10 mm on the screen
    const kerb = poly(list.item('wall:wall:bottom/face2'));
    assert.ok(Math.abs(kerb.pts[0].y - kerb.pts[3].y - KERB_HEIGHT * view.rise * view.scale) < 1e-9);
    // ... and all of it is drawn within the last 60 mm of the mat: it hides nothing of the cells in front of it
    assert.ok(Math.min(...poly(list.item('wall:wall:bottom/top')).pts.map((p) => p.y)) > project(view, 0, sim.game.mat.height - 60, 0).y);
  }
});

test('a wall of exactly 100 mm is a solid box; one millimetre more makes it a pane', () => {
  const sim = matchOn(FIRE_RESCUE).sim;
  const wall = (id: string, x: number, h: number): FixedWall => ({ id, label: id, x, y: 300, angle: 0, w: 200, l: 20, h, fill: '#c9a26b' });
  const list = listOf(changed(sim, { walls: [wall('low', 300, 100), wall('tall', 700, 101)] }), FIRE_RESCUE.margin);
  assert.ok(!list.has('wall:low/foot') && list.has('wall:tall/foot'));
  assert.equal(poly(list.item('wall:low/face2')).alpha, undefined);
  assert.equal(poly(list.item('wall:tall/face2')).alpha, 0.42);
  // the low one throws the shadow of its height, the tall one that of 60 mm
  const hulls = (list.item('shadows') as Extract<ReliefItem, { kind: 'shadows' }>).hulls;
  assert.deepEqual(hulls[0], shadowHull(list.solid('wall:low').draw, 0, 100));
  assert.deepEqual(hulls[1], shadowHull(list.solid('wall:tall').draw, 0, 60));
  // the faces of a wall get darker the further they look to the right (the light comes from the left)
  const turned = listOf(changed(sim, { walls: [{ ...wall('turned', 500, 60), angle: 0.6 }] }), FIRE_RESCUE.margin);
  const faces = sideFaces(turned.solid('wall:turned').draw, 0, 60, turned.view);
  assert.equal(faces.length, 2);
  for (const face of faces) {
    const item = poly(turned.item(`wall:turned/face${face.edge}`));
    assert.deepEqual({ fill: item.fill, stroke: item.stroke, width: item.width }, { fill: css('#c9a26b', -0.2 - 0.16 * face.nx), stroke: css('#c9a26b', -0.5), width: 1.1 });
  }
  const [left, right] = [...faces].sort((a, b) => a.nx - b.nx);
  const brightness = (edge: number): number => {
    const numbers = (poly(turned.item(`wall:turned/face${edge}`)).fill as string).match(/\d+/g) as string[];
    return Number(numbers[0]) + Number(numbers[1]) + Number(numbers[2]);
  };
  assert.ok(brightness(left.edge) > brightness(right.edge));
});

// =============================================================================================
// Game elements
// =============================================================================================

test('a game element: its side faces, a lid, its top as the view from above draws it, and its name upright on top', () => {
  let bodies = 0;
  let labels = 0;
  let lettersOver = 0;
  for (const f of FIELDS) {
    const sim = playedMatch(f).sim;
    for (const size of [320, 800]) {
      const list = listOf(sim, f.margin, { size });
      const { view } = list;
      for (const body of sim.world.bodies) {
        bodies++;
        const s = list.solid(`body:${body.id}`);
        const mine = list.items.filter((item) => belongsTo(item.key, s.key));
        const seen = sideFaces(s.draw, s.z0, s.z1, view);
        const faces = mine.filter((item) => item.key.includes('/face')).map(poly);
        assert.deepEqual(faces.map((face) => face.pts), seen.map((face) => face.quad), s.key);
        for (const [i, face] of seen.entries()) {
          assert.deepEqual({ key: faces[i].key, fill: faces[i].fill, stroke: faces[i].stroke, width: faces[i].width, alpha: faces[i].alpha }, { key: `${s.key}/face${face.edge}`, fill: css(body.fill, -0.2 - 0.16 * face.nx), stroke: css(body.fill, -0.5), width: 1.1, alpha: undefined }, s.key);
        }
        // after the faces: a plain lid (the top of the view from above has round corners), then that top, laid flat at the height of the body's top
        const rest = mine.slice(faces.length);
        assert.deepEqual(rest[0], { kind: 'poly', key: `${s.key}/lid`, layer: 'solids', pts: raised(view, obbCorners(body), body.z + body.h), fill: css(body.fill, -0.45) }, s.key);
        const top = flat(rest[1]);
        assert.ok(top.painter === 'bodyTop');
        assert.deepEqual({ key: top.key, z: top.z, minEdge: top.minEdge }, { key: `${s.key}/top`, z: body.z + body.h, minEdge: body.kind === FIRE_KIND ? 1.25 / view.scale : 0 }, s.key);
        // (the body itself, without its name: the name is written upright by the next item)
        assert.deepEqual(top.body, { ...body, label: '' }, s.key);
        const middle = project(view, body.x, body.y, body.z + body.h);
        const after = rest.slice(2);
        if (body.kind === FIRE_KIND) {
          assert.deepEqual(after.shift(), { kind: 'flame', key: `${s.key}/flame`, layer: 'solids', x: middle.x, y: middle.y, height: flameHeight(view.scale), edge: FLAME_EDGE }, s.key);
        }
        if (body.label) {
          labels++;
          const item = text(after.shift() as ReliefItem);
          const tower = body.platform && body.kind !== 'cube';
          const fontSize = Math.min(body.w, body.l) * (tower ? 0.34 : 0.44) * view.scale;
          // (the letter of a thing in the claw can be written after the outlines: then it has the other key - the test of the letters below)
          const over = list.has(`${s.key}/label-over`);
          if (over) {
            lettersOver++;
            assert.ok(carriedBy(sim).includes(body.id), `${s.key}: only the letter of a thing in the claw is written later`);
          }
          assert.deepEqual(item, { kind: 'text', key: over ? `${s.key}/label-over` : `${s.key}/label`, layer: over ? 'outlines' : 'solids', text: body.label, x: middle.x, y: middle.y + fontSize * 0.06, size: fontSize, ink: bodyInk(body) }, s.key);
        }
        assert.deepEqual(after, [], `${s.key}: nothing else`);
      }
    }
  }
  assert.ok(bodies > 100 && labels > 80, `${bodies} game elements, ${labels} with a name`);
  assert.ok(lettersOver > 0 && lettersOver < 20, `${lettersOver} letters are written after the outlines`);
});

/** A stand-in for the canvas that only notes what drawBody writes: the text, its colour and its font. */
function writingOf(body: Body): { text: string; ink: string; font: string } | null {
  const state: Record<string, unknown> = {};
  let written: { text: string; ink: string; font: string } | null = null;
  const ctx = new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        if (key === 'fillText') written = { text: String(args[0]), ink: String(target.fillStyle), font: String(target.font) };
        return undefined;
      };
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  drawBody(ctx, body, 0);
  return written;
}

test('the name on a game element has the colour and the size the view from above gives it (bodyInk follows drawBody)', () => {
  const kinds = new Set<string>();
  const inks = new Set<string>();
  for (const f of FIELDS) {
    const sim = playedMatch(f).sim;
    const list = listOf(sim, f.margin);
    for (const body of sim.world.bodies) {
      const written = writingOf(body);
      if (!body.label) {
        assert.equal(written, null, body.id);
        assert.ok(!list.has(`body:${body.id}/label`) && !list.has(`body:${body.id}/label-over`), body.id);
        continue;
      }
      assert.ok(written, body.id);
      const item = letterOf(list, body.id);
      assert.equal(written.text, item.text, body.id);
      assert.equal(written.ink, bodyInk(body), `${f.game.id}: the ink of ${body.id}`);
      assert.equal(item.ink, written.ink, body.id);
      // (drawBody writes in millimetres on the mat, the list in pixels)
      const millimetres = Number((/^700 ([\d.]+)px /.exec(written.font) as RegExpExecArray)[1]);
      assert.ok(Math.abs(item.size - millimetres * list.view.scale) < 1e-9, body.id);
      kinds.add(`${body.kind}${body.platform ? ' (others stand on it)' : ''}`);
      inks.add(written.ink);
    }
  }
  // (every way drawBody chooses the colour came up: towers, people, cubes, cubes that carry others, buckets)
  assert.deepEqual([...kinds].sort(), ['bucket', 'cube', 'cube (others stand on it)', 'person', 'rescue-tower (others stand on it)', 'water-tower (others stand on it)']);
  assert.ok(inks.size >= 5, [...inks].join(' '));
  // The fields' own things do not tell every rule apart (a white letter reads on all their dark cubes
  // anyway). So: every kind, carrying others or not, taken by the claw or not, in a light and in a dark colour
  const one = playedMatch(FIRE_RESCUE).sim.world.bodies[0];
  let made = 0;
  for (const kind of ['cube', 'person', 'bucket', 'water-tower', 'thing']) {
    for (const platform of [false, true]) {
      for (const grippable of [false, true]) {
        for (const fill of ['#fde047', '#f8fafc', '#1e293b', '#b91c1c']) {
          const body: Body = { ...one, kind, platform, grippable, label: 'X', fill };
          made++;
          assert.equal(bodyInk(body), (writingOf(body) as { ink: string }).ink, JSON.stringify({ kind, platform, grippable, fill }));
        }
      }
    }
  }
  assert.equal(made, 80);
  // (and the rules do differ there: a light cube has a white number, a light cube that carries others a dark one)
  const light: Body = { ...one, kind: 'cube', platform: false, grippable: true, label: 'X', fill: '#fde047' };
  assert.equal(bodyInk(light), '#ffffff');
  assert.notEqual(bodyInk({ ...light, platform: true }), '#ffffff');
  assert.notEqual(bodyInk({ ...light, kind: 'thing', grippable: false }), bodyInk({ ...light, kind: 'thing', grippable: false, fill: '#1e293b' }));
});

test('the fire of Fire Chief: its flame stands on its top, as tall as the sign of the view from above', () => {
  const sim = matchOn(FIRE_CHIEF).sim;
  const fire = sim.world.bodies.find((body) => body.kind === FIRE_KIND);
  assert.ok(fire);
  for (const size of [320, 500, 900]) {
    const list = listOf(sim, FIRE_CHIEF.margin, { size });
    const flames = list.items.filter((item) => item.kind === 'flame');
    assert.equal(flames.length, 1);
    const flame = flames[0];
    assert.ok(flame.kind === 'flame');
    const foot = project(list.view, fire.x, fire.y, fire.z + fire.h);
    assert.deepEqual({ x: flame.x, y: flame.y, edge: flame.edge }, { x: foot.x, y: foot.y, edge: 3 });
    // 90 mm on the mat, and never less than 24 pixels (a small stage)
    assert.equal(flame.height, Math.max(90 * list.view.scale, 24), `${size}px`);
    assert.ok(size === 320 ? flame.height === 24 : flame.height > 28, `${size}px: ${flame.height}`);
    // on the fire's own top, and all of it on the canvas (the guard of fitRelief)
    assert.equal(list.at(flame.key), list.at(`body:${fire.id}/top`) + 1);
    assert.ok(flame.y - flame.height - flame.edge / 2 >= 0, `${size}px`);
  }
  // no other game has a fire
  for (const f of FIELDS) {
    if (f !== FIRE_CHIEF) assert.ok(listOf(matchOn(f).sim, f.margin).items.every((item) => item.kind !== 'flame'), f.game.id);
  }
});

// =============================================================================================
// The robot
// =============================================================================================

/** The list of a field with the robot standing in the middle of the mat, facing `heading`. */
const facing = (f: Field, heading: number, picture?: Picture): Listed => {
  const sim = matchOn(f).sim;
  return listOf(changed(sim, { pose: { x: sim.game.mat.width / 2, y: sim.game.mat.height / 2, heading } }), f.margin, picture);
};

test('the robot: the faces of its round footprint, a plain lid, and its top as the view from above draws it', () => {
  for (const f of [FIRE_RESCUE, FIRE_CHIEF, LOCKER_ROOM]) {
    for (const heading of [0, 0.8, Math.PI / 2, 2.4, Math.PI, -1.9]) {
      const list = facing(f, heading);
      const { view } = list;
      const config = list.scene.sim.robotConfig;
      const pose = list.scene.sim.world.robot.pose;
      const where = `${f.game.id}, heading ${heading}`;
      const rounded = roundedBox(pose, config.chassisRear, config.chassisFront, config.chassisWidth / 2, CHASSIS_CORNER, CHASSIS_CORNER_STEPS);
      const seen = sideFaces(rounded, 0, config.chassisHeight, view);
      const faces = list.items.filter((item) => item.key.startsWith('robot:chassis/face')).map(poly);
      assert.deepEqual(faces.map((face) => face.key), seen.map((face) => `robot:chassis/face${face.edge}`), where);
      assert.deepEqual(faces.map((face) => face.pts), seen.map((face) => face.quad), where);
      // the blue of the base plate, darker towards the right
      for (const [i, face] of seen.entries()) assert.equal(faces[i].fill, css('#38bdf8', -0.2 - 0.16 * face.nx), where);
      // the lid: the round footprint at the height of the top, in the blue of the plate - under the plate itself
      const lid = poly(list.item('robot:chassis/lid'));
      assert.deepEqual(lid, { kind: 'poly', key: 'robot:chassis/lid', layer: 'solids', pts: raised(view, rounded, config.chassisHeight), fill: '#38bdf8' }, where);
      assert.equal(lid.pts.length, 16);
      assert.deepEqual(list.item('robot:chassis/top'), { kind: 'flat', key: 'robot:chassis/top', layer: 'solids', painter: 'robotTop', z: config.chassisHeight }, where);
      assert.equal(list.at('robot:chassis/top'), list.at('robot:chassis/lid') + 1, where);
      assert.ok(list.at('robot:chassis/lid') > list.at(faces[faces.length - 1].key), where);
    }
  }
});

test('a dark wheel with a hub on each long side of the robot that faces the viewer', () => {
  const wheelKeys = (list: Listed): string[] => list.keys.filter((key) => key.startsWith('robot:wheel-') || key.startsWith('robot:hub-'));
  // facing east: the right side looks at the viewer; facing west: the left side; facing up or down the mat: no long side is seen
  assert.deepEqual(wheelKeys(facing(FIRE_RESCUE, Math.PI / 2)), ['robot:wheel-right', 'robot:hub-right']);
  assert.deepEqual(wheelKeys(facing(FIRE_RESCUE, -Math.PI / 2)), ['robot:wheel-left', 'robot:hub-left']);
  assert.deepEqual(wheelKeys(facing(FIRE_RESCUE, 0)), []);
  assert.deepEqual(wheelKeys(facing(FIRE_RESCUE, Math.PI)), []);
  // (a side seen nearly edge-on shows no wheel yet)
  assert.deepEqual(wheelKeys(facing(FIRE_RESCUE, 0.04)), []);
  assert.deepEqual(wheelKeys(facing(FIRE_RESCUE, 0.3)), ['robot:wheel-right', 'robot:hub-right']);
  assert.deepEqual(wheelKeys(facing(FIRE_RESCUE, Math.PI + 0.3)), ['robot:wheel-left', 'robot:hub-left']);

  for (const f of [FIRE_RESCUE, FIRE_CHIEF]) {
    for (const [heading, side, name] of [[Math.PI / 2, 1, 'right'], [1.1, 1, 'right'], [-Math.PI / 2, -1, 'left'], [-2.2, -1, 'left']] as const) {
      const list = facing(f, heading);
      const { view } = list;
      const config = list.scene.sim.robotConfig;
      const pose = list.scene.sim.world.robot.pose;
      const r = config.wheelDiameter / 2;
      const wheel = poly(list.item(`robot:wheel-${name}`));
      const hub = poly(list.item(`robot:hub-${name}`));
      assert.deepEqual({ fill: wheel.fill, stroke: wheel.stroke, width: wheel.width, points: wheel.pts.length }, { fill: '#1f2937', stroke: '#0b1220', width: 1, points: 14 });
      assert.deepEqual({ fill: hub.fill, stroke: hub.stroke, points: hub.pts.length }, { fill: '#6b7280', stroke: undefined, points: 14 });
      // its middle: beside the axle, just outside the side of the chassis, half a wheel above the floor
      const out = config.chassisWidth / 2 + 0.5;
      const axle = project(view, pose.x + side * out * Math.cos(heading), pose.y + side * out * Math.sin(heading), r);
      const middle = (pts: Vec2[]): Vec2 => ({ x: pts.reduce((sum, p) => sum + p.x, 0) / pts.length, y: pts.reduce((sum, p) => sum + p.y, 0) / pts.length });
      for (const disc of [wheel, hub]) {
        assert.ok(Math.abs(middle(disc.pts).x - axle.x) < 1e-9 && Math.abs(middle(disc.pts).y - axle.y) < 1e-9, `${f.game.id}, ${name}`);
      }
      // it stands on the floor and is as tall as the wheel; the hub is 0.38 of it
      const tall = (pts: Vec2[]): number => Math.max(...pts.map((p) => p.y)) - Math.min(...pts.map((p) => p.y));
      assert.ok(Math.max(...wheel.pts.map((p) => p.y)) <= project(view, pose.x, pose.y + side * out * Math.sin(heading), 0).y + 2 * r * view.scale, name);
      wheel.pts.forEach((p, k) => {
        assert.ok(Math.abs(hub.pts[k].x - (axle.x + 0.38 * (p.x - axle.x))) < 1e-9 && Math.abs(hub.pts[k].y - (axle.y + 0.38 * (p.y - axle.y))) < 1e-9, name);
      });
      assert.ok(tall(wheel.pts) > 1.9 * r * view.rise * view.scale && tall(wheel.pts) <= 2 * r * view.rise * view.scale + 2 * r * view.scale, name);
      if (Math.abs(Math.abs(heading) - Math.PI / 2) < 1e-9) {
        // seen face-on: as wide as the wheel, half as tall (the tilt)
        const wide = Math.max(...wheel.pts.map((p) => p.x)) - Math.min(...wheel.pts.map((p) => p.x));
        assert.ok(Math.abs(wide - 2 * r * view.scale) < 1e-9, name);
        assert.ok(tall(wheel.pts) <= 2 * r * view.rise * view.scale + 1e-9, name);
      }
      // painted on the side faces, under the lid
      const lastFace = Math.max(...list.keys.map((key, i) => (key.startsWith('robot:chassis/face') ? i : -1)));
      assert.ok(list.at(wheel.key) > lastFace && list.at(hub.key) === list.at(wheel.key) + 1 && list.at(hub.key) < list.at('robot:chassis/lid'), name);
    }
  }
});

test('the arm of the claw is painted with the chassis: before it when the claw points away from the viewer, after it when it points at the viewer', () => {
  for (const f of FIELDS) {
    const sim = playedMatch(f).sim;
    const config = sim.robotConfig;
    const g = config.gripper;
    for (const heading of [0, 1, -1.2, Math.PI, 2.5, -2]) {
      const list = listOf(changed(sim, { pose: { heading } }), f.margin);
      const where = `${f.game.id}, heading ${heading}`;
      if (!g.enabled) {
        assert.ok(!list.has('robot:arm'), where);
        continue;
      }
      // as high as the top of the fingers, in the colour of the fingers (lighter the higher the arm is)
      const lifted = liftFraction(config, sim.world.robot.gripper.height);
      const fill = rgbCss(shade({ r: 51, g: 65, b: 85 }, lifted * 0.45));
      assert.deepEqual(list.item('robot:arm'), { kind: 'flat', key: 'robot:arm', layer: 'solids', painter: 'arm', z: sim.world.robot.gripper.height + g.fingerHeight, fill }, where);
      const firstOfChassis = list.keys.findIndex((key) => key.startsWith('robot:chassis/'));
      if (Math.cos(heading) > 0) assert.equal(list.at('robot:arm'), firstOfChassis - 1, `${where}: just before the chassis`);
      else assert.equal(list.at('robot:arm'), list.at('robot:chassis/top') + 1, `${where}: just after the chassis`);
    }
  }
  // the arm down: the dark colour of the view from above
  const down = listOf(matchOn(FIRE_RESCUE).sim, FIRE_RESCUE.margin);
  assert.equal((flat(down.item('robot:arm')) as { fill?: string }).fill, 'rgb(51, 65, 85)');
});

test('the fingers: their faces and tops in the colour of the arm; their outline is the last mark of the solids, whenever the robot has a claw', () => {
  for (const f of FIELDS) {
    for (const [name, list] of pictures(f)) {
      const where = `${f.game.id}, ${name}`;
      const sim = list.scene.sim;
      const g = sim.robotConfig.gripper;
      // (the lines of that layer; a letter can follow them: the test of the letters below)
      const outlines = list.items.filter((item) => item.layer === 'outlines' && item.kind === 'poly').map((item) => item.key);
      if (!g.enabled) {
        assert.ok(list.items.every((item) => item.layer !== 'outlines'), where);
        assert.deepEqual(outlines, [], where);
        assert.ok(list.keys.every((key) => !key.startsWith('robot:finger')), where);
        continue;
      }
      const holding = sim.world.robot.gripper.holding;
      const fingers = ['robot:finger-left/outline-light', 'robot:finger-left/outline', 'robot:finger-right/outline-light', 'robot:finger-right/outline'];
      // the outline of what the claw holds first, the fingers last
      assert.deepEqual(outlines, holding === null ? fingers : ['held-outline', ...fingers], where);
      // after everything of the solids and of the sensors; only a letter they would strike through, the names of the zones, the distance and the ghost come later
      const first = list.at(outlines[0]);
      assert.ok(list.items.slice(0, first).every((item) => RELIEF_LAYERS.indexOf(item.layer) < RELIEF_LAYERS.indexOf('outlines')), where);
      assert.deepEqual(list.keys.slice(first, first + outlines.length), outlines, `${where}: the lines one after the other`);
      assert.ok(list.items.slice(first + outlines.length).every((item) => item.key.endsWith('/label-over') || item.layer === 'names' || item.layer === 'distance' || item.layer === 'ghost'), where);

      const lifted = liftFraction(sim.robotConfig, sim.world.robot.gripper.height);
      const arm = shade({ r: 51, g: 65, b: 85 }, lifted * 0.45);
      for (const side of ['left', 'right']) {
        const s = list.solid(`robot:finger-${side}`);
        const top = raised(list.view, s.draw, s.z1);
        // a light line under a dark one: it shows on the blue of the robot and on a dark mat
        assert.deepEqual(list.item(`${s.key}/outline-light`), { kind: 'poly', key: `${s.key}/outline-light`, layer: 'outlines', pts: top, stroke: '#ffffff', width: 2.4, alpha: 0.75 }, where);
        assert.deepEqual(list.item(`${s.key}/outline`), { kind: 'poly', key: `${s.key}/outline`, layer: 'outlines', pts: top, stroke: '#0f172a', width: 1, alpha: 0.9 }, where);
        // the finger itself, among the solids
        assert.deepEqual(list.item(`${s.key}/top`), { kind: 'poly', key: `${s.key}/top`, layer: 'solids', pts: top, fill: rgbCss(arm), stroke: lifted > 0.5 ? '#0f172a' : '#e2e8f0', width: 1 }, where);
        for (const face of sideFaces(s.draw, s.z0, s.z1, list.view)) {
          assert.equal(poly(list.item(`${s.key}/face${face.edge}`)).fill, rgbCss(shade(arm, -0.2 - 0.16 * face.nx)), where);
        }
      }
      if (holding !== null) {
        const held = list.solid(`body:${holding}`);
        assert.deepEqual(list.item('held-outline'), { kind: 'poly', key: 'held-outline', layer: 'outlines', pts: raised(list.view, held.draw, held.z1), stroke: '#ffffff', width: 1.5, alpha: 0.55 }, where);
      }
    }
  }
  // with the robot facing up the mat the lowered claw is behind the body: the outline is there all the same
  const up = facing(FIRE_RESCUE, 0);
  assert.ok(up.at('robot:finger-left/top') < up.at('robot:chassis/top'), 'the fingers are painted before the chassis');
  assert.ok(up.at('robot:finger-left/outline') > up.at('robot:chassis/top'));
});

test('a thing the claw holds above the floor has a dashed mark on the floor straight under it', () => {
  const marks = (list: Listed): string[] => list.items.filter((item) => item.layer === 'marks').map((item) => item.key);
  let lifted = 0;
  for (const f of FIELDS) {
    // before the match the claw holds nothing: no mark
    assert.deepEqual(marks(listOf(matchOn(f).sim, f.margin)), [], f.game.id);
    const sim = playedMatch(f).sim;
    const list = listOf(sim, f.margin);
    const holding = sim.world.robot.gripper.holding;
    if (holding === null) {
      assert.deepEqual(marks(list), [], f.game.id);
      continue;
    }
    lifted++;
    const body = sim.world.bodies.find((b) => b.id === holding) as Body;
    assert.ok(body.z > 60, `${f.game.id}: ${holding} is ${body.z} mm above the floor`);
    assert.deepEqual(marks(list), ['drop-mark/fill', 'drop-mark/light', 'drop-mark/dark'], f.game.id);
    // its footprint, on the floor: a light fill, a white line, and a dark dashed line on it
    const foot = raised(list.view, obbCorners(body), 0);
    assert.deepEqual(list.item('drop-mark/fill'), { kind: 'poly', key: 'drop-mark/fill', layer: 'marks', pts: foot, fill: 'rgba(15, 23, 42, 0.28)' });
    assert.deepEqual(list.item('drop-mark/light'), { kind: 'poly', key: 'drop-mark/light', layer: 'marks', pts: foot, stroke: 'rgba(255, 255, 255, 0.9)', width: 2.2 });
    assert.deepEqual(list.item('drop-mark/dark'), { kind: 'poly', key: 'drop-mark/dark', layer: 'marks', pts: foot, stroke: 'rgba(15, 23, 42, 0.8)', width: 1.1, dash: [4, 3] });
    // under every solid, over the shadows; the thing itself is drawn higher up the screen by half its height above the floor
    assert.ok(list.at('drop-mark/fill') > list.at('shadows') && list.at('drop-mark/dark') < list.items.findIndex((item) => item.layer === 'solids'), f.game.id);
    const lid = poly(list.item(`body:${holding}/lid`));
    assert.ok(Math.abs(foot[0].y - lid.pts[0].y - (body.z + body.h) * list.view.rise * list.view.scale) < 1e-9, f.game.id);
    assert.equal(foot[0].x, lid.pts[0].x);

    // held, but (nearly) on the floor - the claw has closed and not lifted yet: no mark; more than 1 mm above it: the mark
    const at = (z: number): Listed => listOf(changed(sim, { bodies: sim.world.bodies.map((b) => (b.id === holding ? { ...b, z } : b)) }), f.margin);
    assert.deepEqual(marks(at(0)), [], f.game.id);
    assert.deepEqual(marks(at(1)), [], f.game.id);
    assert.deepEqual(marks(at(1.5)), ['drop-mark/fill', 'drop-mark/light', 'drop-mark/dark'], f.game.id);
  }
  assert.equal(lifted, 7);
});

// =============================================================================================
// What must stay readable
// =============================================================================================

const LOGISTIQUE = field(logistiqueGame);

test('the distance of the ultrasonic sensor is written after the solids, the outlines of the claw and the names of the zones: only the ghost comes later', () => {
  let seen = 0;
  let withNames = 0;
  let withClaw = 0;
  for (const f of FIELDS) {
    const played = playedMatch(f).sim;
    for (const sim of [matchOn(f).sim, played, turnedTo(played, 0), turnedTo(played, Math.PI / 2), turnedTo(played, Math.PI), turnedTo(played, -Math.PI / 2)]) {
      for (const options of [ALL_ON, { overlays: false, sensors: true, trail: false }]) {
        const ghost: Pose = { x: f.game.mat.width * 0.8, y: f.game.mat.height * 0.45, heading: 0.6 };
        const list = listOf(sim, f.margin, { options, ghost });
        if (!list.has('ultrasonic-label')) continue;
        seen++;
        const at = list.at('ultrasonic-label');
        assert.equal(list.items[at].layer, 'distance', f.game.id);
        // nothing is written or drawn across the number: only the ghost comes later (a start pose that was refused, before the match)
        assert.deepEqual(list.keys.slice(at + 1), ['ghost'], f.game.id);
        for (const [i, item] of list.items.entries()) {
          if (item.layer === 'outlines' || item.layer === 'names') assert.ok(i < at, `${f.game.id}: ${item.key} comes before the distance`);
        }
        if (list.has('zone-names')) withNames++;
        if (list.has('robot:finger-left/outline')) withClaw++;
      }
    }
  }
  assert.ok(seen >= 20 && withNames >= 10 && withClaw >= 10, `${seen} pictures with a distance, ${withNames} with names, ${withClaw} with a claw`);
});

/** How near a line comes to a point, counted in half sizes of a box round it: under 1 means the line runs through the box. */
function reach(line: Vec2[], middle: Vec2, halfWide: number, halfHigh: number): number {
  let nearest = Infinity;
  line.forEach((a, i) => {
    const b = line[(i + 1) % line.length];
    const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 0.05));
    for (let k = 0; k <= steps; k++) {
      const x = a.x + ((b.x - a.x) * k) / steps;
      const y = a.y + ((b.y - a.y) * k) / steps;
      nearest = Math.min(nearest, Math.max(Math.abs(x - middle.x) / halfWide, Math.abs(y - middle.y) / halfHigh));
    }
  });
  return nearest;
}

test('the letter on a thing in the claw is written after the outlines where one of them would strike it through - and only there', () => {
  let over = 0;
  let inPlace = 0;
  const overAt = new Map<string, number[]>();
  for (const f of FIELDS) {
    const sim = playedMatch(f).sim;
    const holding = sim.world.robot.gripper.holding;
    if (holding === null) continue;
    const carried = carriedBy(sim);
    const riders = ridersOfHeld(sim.world.bodies, holding);
    for (let degrees = 0; degrees < 360; degrees += 5) {
      for (const size of [500, 900]) {
        const list = listOf(turnedTo(sim, (degrees * Math.PI) / 180), f.margin, { size });
        const where = `${f.game.id} at ${degrees} degrees, ${size}px`;
        const lines = list.items.filter((item) => item.layer === 'outlines' && item.kind === 'poly').map(poly);
        assert.ok(lines.length >= 5, where);
        const lastLine = Math.max(...lines.map((line) => list.at(line.key)));
        for (const body of list.scene.sim.world.bodies) {
          if (!body.label) continue;
          const key = `body:${body.id}`;
          const isOver = list.has(`${key}/label-over`);
          // written once: with its thing, or after the outlines
          assert.equal(list.has(`${key}/label`), !isOver, `${where}: ${key}`);
          const letter = letterOf(list, body.id);
          // (a thing that is not in the claw, and one with another standing on it - its letter is under that one: with its thing)
          const seen = carried.includes(body.id) && !riders.some((rider) => rider.restingOn === body.id);
          if (!seen) {
            assert.ok(!isOver, `${where}: ${key} is not a letter the claw shows`);
            continue;
          }
          const tall = letter.size;
          const wide = letter.text.length * letter.size;
          // the ink of a bold letter or digit: more than half its font size wide, 0.7 of it high
          const throughInk = lines.some((line) => reach(line.pts, letter, wide * 0.26, tall * 0.3) < 1);
          // the room the letter takes with some air round it: no line near it, no reason to move it
          const near = lines.some((line) => reach(line.pts, letter, wide * 0.35 + 1.5, tall * 0.4 + 1.5) < 1);
          if (throughInk) assert.ok(isOver, `${where}: an outline runs through the '${letter.text}' of ${key}, and the letter is written before it`);
          if (!near) assert.ok(!isOver, `${where}: no outline comes near the '${letter.text}' of ${key}, and yet it is written after them`);
          if (isOver) {
            over++;
            if (size === 500) overAt.set(body.id, [...(overAt.get(body.id) ?? []), degrees]);
            // right after the last line, before the names of the zones: the same letter, at the same place
            assert.equal(letter.layer, 'outlines', where);
            assert.ok(list.at(letter.key) > lastLine && list.at(letter.key) < list.at('zone-names'), where);
            const top = project(list.view, body.x, body.y, body.z + body.h);
            assert.deepEqual({ text: letter.text, x: letter.x, ink: letter.ink, halo: letter.halo }, { text: body.label, x: top.x, ink: bodyInk(body), halo: undefined }, where);
          } else {
            inPlace++;
            assert.equal(letter.layer, 'solids', where);
            assert.equal(list.at(letter.key), list.at(`${key}/top`) + 1, `${where}: right after the top of its thing`);
          }
        }
      }
    }
  }
  // (six fields have a letter on what the claw carries: 72 headings on two stages each)
  assert.equal(over + inPlace, 6 * 72 * 2);
  assert.ok(over > 300 && inPlace > 300, `${over} letters after the outlines, ${inPlace} with their things`);
  // Seen in the pictures: the token of Locker Room and the person of Junior are struck through
  // side-on, not with the claw pointing up or down the mat; the cube that rides on the held cube
  // of Logistique side-on too; the cube under it never (its number is under the one on top)
  for (const id of ['token:A', 'person:green', 'cube:10']) {
    const at = overAt.get(id) ?? [];
    assert.ok(at.includes(90) && at.includes(270), `${id}: after the outlines at ${at.join(', ')} degrees`);
  }
  for (const id of ['token:A', 'person:green']) assert.ok(!(overAt.get(id) ?? []).some((degrees) => degrees === 0 || degrees === 180), id);
  assert.equal(overAt.get('cube:5'), undefined);
});

test('struck(): the room of a letter is 0.7 of its font size wide for each letter and 0.8 high, and a line reaches half its width to each side', () => {
  // letters 10 pixels high, written at (100, 60): one letter takes 7 x 8 pixels, two take 14 x 8
  const one = { text: 'B', x: 100, y: 60, size: 10 };
  const two = { text: '10', x: 100, y: 60, size: 10 };
  /** a line from left to right at row y, and one from top to bottom in column x (`width` pixels wide) */
  const across = (y: number, width?: number) => [{ pts: [{ x: 80, y }, { x: 120, y }], width }];
  const down = (x: number, width?: number) => [{ pts: [{ x, y: 40 }, { x, y: 80 }], width }];
  const e = 0.001;
  const table: Array<[what: string, label: typeof one, lines: Array<{ pts: Vec2[]; width?: number }>, through: boolean]> = [
    ['one letter, a thin line just under its upper edge', one, across(56 + e), true],
    ['one letter, a thin line just over its upper edge', one, across(56 - e), false],
    ['one letter, a thin line just over its lower edge', one, across(64 - e), true],
    ['one letter, a thin line just under its lower edge', one, across(64 + e), false],
    ['one letter, a thin line just inside its right edge', one, down(103.5 - e), true],
    ['one letter, a thin line just outside its right edge', one, down(103.5 + e), false],
    ['one letter, a thin line just inside its left edge', one, down(96.5 + e), true],
    ['one letter, a thin line just outside its left edge', one, down(96.5 - e), false],
    // two letters are twice as wide and no higher
    ['two letters, a thin line just inside the right edge', two, down(107 - e), true],
    ['two letters, a thin line just outside the right edge', two, down(107 + e), false],
    ['two letters, a thin line just inside the left edge', two, down(93 + e), true],
    ['two letters, a thin line just outside the left edge', two, down(93 - e), false],
    ['two letters, a thin line just under the upper edge', two, across(56 + e), true],
    ['two letters, a thin line just over the upper edge', two, across(56 - e), false],
    ['two letters, a thin line just under the lower edge', two, across(64 + e), false],
    // a line 2.4 pixels wide reaches 1.2 pixels to each side: its half width alone brings it to the room
    ['one letter, a thick line whose edge just reaches the upper edge', one, across(56 - 1.2 + e, 2.4), true],
    ['one letter, a thick line whose edge just misses the upper edge', one, across(56 - 1.2 - e, 2.4), false],
    ['one letter, a thick line whose edge just reaches the right edge', one, down(103.5 + 1.2 - e, 2.4), true],
    ['one letter, a thick line whose edge just misses the right edge', one, down(103.5 + 1.2 + e, 2.4), false],
    ['two letters, a thick line whose edge just reaches the left edge', two, down(93 - 1.2 + e, 2.4), true],
    ['two letters, a thick line whose edge just misses the left edge', two, down(93 - 1.2 - e, 2.4), false],
    // a line is as long as it is drawn: one that ends before the room does not run through it
    ['one letter, a line that ends just before the room', one, [{ pts: [{ x: 80, y: 60 }, { x: 96.5 - e, y: 60 }] }], false],
    ['one letter, a line that ends just inside the room', one, [{ pts: [{ x: 80, y: 60 }, { x: 96.5 + e, y: 60 }] }], true],
    // an outline is closed: the edge from its last corner back to its first counts
    ['one letter, an outline round the room that touches it nowhere', one, [{ pts: [{ x: 90, y: 50 }, { x: 110, y: 50 }, { x: 110, y: 70 }, { x: 90, y: 70 }] }], false],
    ['one letter, an outline whose closing edge runs through the room', one, [{ pts: [{ x: 90, y: 60 }, { x: 90, y: 40 }, { x: 110, y: 40 }, { x: 110, y: 60 }] }], true],
    ['one letter, two lines of which the second runs through', one, [...across(20), ...down(100)], true],
    ['one letter, no line at all', one, [], false],
  ];
  for (const [what, label, lines, through] of table) assert.equal(struck(label, lines), through, what);
});

// ---- a thing in front of the letter

/** One step of a route: drive so many mm (backwards: negative), turn so many degrees (clockwise), bring the claw to a height above the mat (mm), open or close it. */
type Step = [what: 'drive' | 'slowly' | 'turn' | 'lift' | 'up' | 'down' | 'open' | 'close', n?: number];

const route = (...steps: Step[]): Script =>
  function* (io) {
    const g = io.config.gripper;
    for (const [what, n = 0] of steps) {
      if (what === 'drive') yield* drive(io, n);
      else if (what === 'slowly') yield* drive(io, n, 40);
      else if (what === 'turn') yield* turn(io, n);
      else if (what === 'lift') yield* lift(io, n);
      else if (what === 'up') yield* lift(io, g.liftUpHeight);
      else if (what === 'down') yield* lift(io, g.liftDownHeight);
      else yield* claw(io, what === 'close');
    }
  };

/** Open the claw, rise to a thing that stands `z` mm above the mat, go `ahead` mm to it, close, and lift it as high as the arm goes. */
const grab = (ahead: number, z: number): Script =>
  function* (io) {
    yield* claw(io, false);
    if (z > 0) yield* lift(io, z + 3);
    yield* drive(io, ahead, 40);
    yield* claw(io, true);
    yield* lift(io, io.config.gripper.liftUpHeight);
  };

/** One script after the other. */
const inTurn = (...parts: Script[]): Script =>
  function* (io) {
    for (const part of parts) yield* part(io);
  };

/** A script in parts: `played()` says how many of them are done, so that a match can be looked at between two parts. */
function inParts(...parts: Script[]): { play: Script; played(): number } {
  let played = 0;
  return {
    play: function* (io) {
      for (const part of parts) {
        yield* part(io);
        played++;
        yield;
      }
    },
    played: () => played,
  };
}

/** Logistique: how far the robot drives from its start pose to the south stack (cube 5 with cube 10 on it). */
const TO_SOUTH_STACK = 1123.5 - 652 - GRIP_FORWARD;
/**
 * Logistique: a stack of three is built at (150, 944), and the last cube of the south stack is
 * carried to right behind it - 58 mm further up the mat -, the robot facing west, the claw up.
 */
const BEHIND_THREE: Script = inTurn(
  // cube 10, the top of the south stack, is put down at (150, 944)
  grab(TO_SOUTH_STACK, 50),
  route(['drive', -150], ['turn', -90], ['drive', 308], ['down'], ['open'], ['drive', -58], ['up']),
  // the west stack - cube 2 with cube 7 on it - is taken and set down on cube 10
  route(['turn', 90], ['drive', 342], ['turn', 90], ['down'], ['slowly', 58], ['close'], ['up'], ['drive', -100]),
  route(['turn', 90], ['drive', 342], ['turn', 90], ['slowly', 16], ['lift', 53], ['open'], ['drive', -100], ['up']),
  // cube 5, alone now, is taken from the south and carried to (150, 886)
  route(['turn', 90], ['drive', 94], ['turn', 90], ['drive', 208], ['turn', -90], ['down'], ['slowly', 56], ['close'], ['up']),
  route(['drive', -56], ['turn', 180], ['drive', 36], ['turn', 90], ['drive', 308]),
);
/** Logistique: cube 10, the top of the south stack, is carried round to right behind the east stack of two (cubes 4 and 9), the robot facing west, the claw up. */
const BEHIND_TWO: Script = inTurn(grab(TO_SOUTH_STACK, 50), route(['drive', -150], ['turn', 90], ['drive', 250], ['turn', -90], ['drive', 400], ['turn', -90], ['drive', 53]));
/** Fire Rescue: where the robot stands to take the green person from the west (as in Junior, above). */
const BY_GREEN_PERSON: Pose = { x: 1050.1 - GRIP_FORWARD - 40, y: 1134.7, heading: Math.PI / 2 };
/**
 * Fire Rescue, from BY_GREEN_PERSON: the green person is put on rescue tower RR, the yellow bucket
 * is taken off tower W4 and carried to right behind tower RR - 64 mm further up the mat, a
 * millimetre clear of it -, the robot facing west, the claw up.
 */
const BEHIND_TOWER: Script = inTurn(
  grab(40, 0),
  route(['drive', -40], ['turn', -90], ['drive', 34.5], ['turn', -90], ['drive', 46.1], ['lift', 55], ['open'], ['drive', -100], ['up']),
  route(['drive', -105.9], ['turn', 90], ['drive', 273.3], ['turn', -90]),
  grab(60, 50),
  route(['drive', -60], ['turn', -90], ['drive', 209.3], ['turn', 90], ['drive', 205.9]),
);

/** Is a point inside a closed outline? (The edges a ray to the right crosses are counted: any outline, also one that bulges inwards.) */
function isInside(p: Vec2, outline: Vec2[]): boolean {
  let inside = false;
  outline.forEach((a, i) => {
    const b = outline[(i + 1) % outline.length];
    if (a.y > p.y !== b.y > p.y && p.x < a.x + ((p.y - a.y) / (b.y - a.y)) * (b.x - a.x)) inside = !inside;
  });
  return inside;
}

/** Do the straight lines a-b and c-d cross? */
function cross(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const side = (p: Vec2, q: Vec2, r: Vec2): number => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/**
 * Do two closed outlines on the screen meet? Asked in another way than relief-list.ts asks it:
 * a corner of one lies inside the other, or two of their edges cross.
 */
function outlinesMeet(a: Vec2[], b: Vec2[]): boolean {
  return a.some((p) => isInside(p, b)) || b.some((p) => isInside(p, a)) || a.some((p, i) => b.some((q, j) => cross(p, a[(i + 1) % a.length], q, b[(j + 1) % b.length])));
}

/** The room a letter takes on the screen - 0.7 of its font size wide for each letter, 0.8 high -, `grow` pixels larger all round. */
function roomOf(letter: TextItem, grow = 0): Vec2[] {
  const wide = (letter.text.length * letter.size * 0.7) / 2 + grow;
  const high = (letter.size * 0.8) / 2 + grow;
  return [{ x: letter.x - wide, y: letter.y - high }, { x: letter.x + wide, y: letter.y - high }, { x: letter.x + wide, y: letter.y + high }, { x: letter.x - wide, y: letter.y + high }];
}

/** The lines of the layer 'outlines': of what the claw holds, and of its two fingers. */
const outlinesOf = (list: Listed): Array<Extract<ReliefItem, { kind: 'poly' }>> => list.items.filter((item) => item.layer === 'outlines' && item.kind === 'poly').map(poly);

/**
 * The solids that stand in front of a room on the picture of the game element `id`: those the
 * list paints after that element, and of which it paints a face or a top that meets the room.
 * The fingers and what the claw carries are not looked at. (What the list really paints is asked,
 * item by item - not the outline relief-list.ts works with.)
 */
function inFrontOf(list: Listed, id: string, room: Vec2[]): string[] {
  const carried = carriedBy(list.scene.sim);
  const mine = list.at(`body:${id}/lid`);
  return solidsOf(list.scene.sim, list.view)
    .filter((s) => s.what.type !== 'finger' && !(s.what.type === 'body' && carried.includes(s.what.body.id)))
    .filter((s) => list.keys.findIndex((key) => belongsTo(key, s.key)) > mine)
    .filter((s) => list.items.some((item) => item.kind === 'poly' && item.layer === 'solids' && belongsTo(item.key, s.key) && outlinesMeet(item.pts, room)))
    .map((s) => s.key);
}

/** The letter of the carried thing `id` stays with its thing: written right after its top, among the solids, before everything of the solids `front`. */
function staysBehind(list: Listed, id: string, front: string[], where: string): void {
  const key = `body:${id}`;
  assert.ok(list.has(`${key}/label`) && !list.has(`${key}/label-over`), `${where}: the letter of ${id} is written with its thing`);
  const letter = text(list.item(`${key}/label`));
  assert.equal(letter.layer, 'solids', where);
  assert.equal(list.at(letter.key), list.at(`${key}/top`) + 1, `${where}: right after the top of its thing`);
  // (an outline does run through it: without the thing in front it would be written after the outlines)
  assert.ok(struck(letter, outlinesOf(list)), `${where}: an outline runs through the letter of ${id}`);
  assert.deepEqual(inFrontOf(list, id, roomOf(letter)), front, `${where}: what stands in front of the letter of ${id}`);
  for (const solid of front) {
    assert.ok(list.at(letter.key) < list.keys.findIndex((k) => belongsTo(k, solid)), `${where}: the letter comes before ${solid}`);
  }
}

/** The letter of the carried thing `id` is written after the outlines: nothing stands in front of it. */
function isLifted(list: Listed, id: string, where: string): void {
  const key = `body:${id}`;
  assert.ok(list.has(`${key}/label-over`) && !list.has(`${key}/label`), `${where}: the letter of ${id} is written after the outlines`);
  const letter = text(list.item(`${key}/label-over`));
  assert.equal(letter.layer, 'outlines', where);
  assert.ok(list.at(letter.key) > Math.max(...outlinesOf(list).map((line) => list.at(line.key))), where);
  assert.ok(struck(letter, outlinesOf(list)), where);
  assert.deepEqual(inFrontOf(list, id, roomOf(letter)), [], where);
}

/** The same moment without these game elements. */
const without = (sim: Simulation<unknown>, ...ids: string[]): StageSim => changed(sim, { bodies: sim.world.bodies.filter((body) => !ids.includes(body.id)) });

const STAGES = [320, 500, 900];

test('Logistique, a cube held low right behind a stack: its number stays with the cube, under the stack - and is written after the outlines once the stack is gone or the cube is lifted clear', () => {
  // ---- behind a stack of three
  const three = inParts(inTurn(BEHIND_THREE, route(['down'])), route(['lift', 25]), route(['up']));
  const match = matchOn(LOGISTIQUE, three.play);
  match.until(() => three.played() === 1);
  const { sim } = match;
  const where = (id: string): { x: number; y: number; z: number } => {
    const body = sim.world.bodies.find((b) => b.id === id) as Body;
    return { x: Math.round(body.x), y: Math.round(body.y), z: Math.round(body.z) };
  };
  assert.equal(sim.world.robot.gripper.holding, 'cube:5');
  assert.deepEqual([where('cube:10'), where('cube:2'), where('cube:7')], [{ x: 150, y: 944, z: 0 }, { x: 150, y: 944, z: 50 }, { x: 150, y: 944, z: 100 }]);
  assert.deepEqual(where('cube:5'), { x: 150, y: 886, z: 0 });
  for (const size of STAGES) {
    // the middle cube and the top cube of the stack stand in front of the 5; written after everything, the 5 was on the 7 of the top cube
    staysBehind(listOf(sim, LOGISTIQUE.margin, { size }), 'cube:5', ['body:cube:2', 'body:cube:7'], `behind three, ${size}px`);
    staysBehind(listOf(sim, LOGISTIQUE.margin, { size, options: ALL_OFF }), 'cube:5', ['body:cube:2', 'body:cube:7'], `behind three, ${size}px, plain`);
    // the same pose with the stack taken away: nothing is in front, and an outline of the claw runs through the 5
    isLifted(listOf(without(sim, 'cube:10', 'cube:2', 'cube:7'), LOGISTIQUE.margin, { size }), 'cube:5', `the stack of three taken away, ${size}px`);
    // ... and with only its top cube taken away: the middle cube still stands in front
    staysBehind(listOf(without(sim, 'cube:7'), LOGISTIQUE.margin, { size }), 'cube:5', ['body:cube:2'], `two of the three, ${size}px`);
  }

  // ---- the claw 20 mm higher: the room of the 5 now lies wholly inside the top of cube 7 - no edge of that cube crosses it
  match.until(() => three.played() === 2);
  assert.equal(where('cube:5').z, 20);
  for (const size of STAGES) {
    const list = listOf(sim, LOGISTIQUE.margin, { size });
    staysBehind(list, 'cube:5', ['body:cube:7'], `inside the top cube, ${size}px`);
    const room = roomOf(text(list.item('body:cube:5/label')), 0.01);
    const lid = poly(list.item('body:cube:7/lid')).pts;
    assert.ok(room.every((corner) => isInside(corner, lid)), `${size}px: every corner of the room is on the top of cube 7`);
    assert.ok(!room.some((p, i) => lid.some((q, j) => cross(p, room[(i + 1) % 4], q, lid[(j + 1) % lid.length]))), `${size}px: no edge of that top crosses the room`);
  }

  // ---- the claw up: the 5 is seen over the stack, and written after the outlines again
  match.until(() => three.played() === 3);
  assert.equal(where('cube:5').z, 70);
  for (const size of STAGES) isLifted(listOf(sim, LOGISTIQUE.margin, { size }), 'cube:5', `over the stack of three, ${size}px`);

  // ---- behind a stack of two: the 10 was written on the top of cube 9
  const two = inParts(inTurn(BEHIND_TWO, route(['down'])), route(['up']));
  const second = matchOn(LOGISTIQUE, two.play);
  second.until(() => two.played() === 1);
  assert.equal(second.sim.world.robot.gripper.holding, 'cube:10');
  for (const size of STAGES) {
    staysBehind(listOf(second.sim, LOGISTIQUE.margin, { size }), 'cube:10', ['body:cube:9'], `behind two, ${size}px`);
    isLifted(listOf(without(second.sim, 'cube:4', 'cube:9'), LOGISTIQUE.margin, { size }), 'cube:10', `the stack of two taken away, ${size}px`);
  }
  second.until(() => two.played() === 2);
  for (const size of STAGES) isLifted(listOf(second.sim, LOGISTIQUE.margin, { size }), 'cube:10', `over the stack of two, ${size}px`);
});

test('Fire Rescue, a bucket held low right behind a tower with a person on it: its letter stays with the bucket, under the person', () => {
  const parts = inParts(inTurn(BEHIND_TOWER, route(['down'])), route(['up']));
  const match = matchOn(FIRE_RESCUE, parts.play, BY_GREEN_PERSON);
  match.until(() => parts.played() === 1);
  const { sim } = match;
  const person = sim.world.bodies.find((b) => b.id === 'person:green') as Body;
  const bucket = sim.world.bodies.find((b) => b.id === 'bucket:yellow') as Body;
  const tower = sim.world.bodies.find((b) => b.id === 'tower:RR') as Body;
  assert.equal(sim.world.robot.gripper.holding, 'bucket:yellow');
  assert.deepEqual([person.restingOn, person.z, tower.x, tower.y], ['tower:RR', 50, tower.home.x, tower.home.y], 'the person stands on the tower, and the tower was not pushed');
  assert.ok(Math.abs(bucket.x - tower.x) < 0.5 && Math.abs(tower.y - bucket.y - 64) < 0.5 && bucket.z < 5, `the bucket is at (${bucket.x}, ${bucket.y}), ${bucket.z} mm up`);
  // (on a stage of 640 pixels and more the outline of the finger no longer reaches the small letter of a bucket: nothing to decide there)
  for (const size of [320, 390, 500]) {
    staysBehind(listOf(sim, FIRE_RESCUE.margin, { size }), 'bucket:yellow', ['body:person:green'], `behind the tower, ${size}px`);
    // the tower alone is too low to stand in front of the letter
    isLifted(listOf(without(sim, 'person:green'), FIRE_RESCUE.margin, { size }), 'bucket:yellow', `the person taken away, ${size}px`);
  }
  // the claw up: the letter is seen over the person (the claw up, the outline of the finger reaches the letter on a stage of up to 390 pixels)
  match.until(() => parts.played() === 2);
  for (const size of [320, 390]) isLifted(listOf(sim, FIRE_RESCUE.margin, { size }), 'bucket:yellow', `over the tower, ${size}px`);
});

test('what counts as standing in front of the letter, in made-up worlds: a thing smaller than the letter does, a wall does, a finger of the claw does not', () => {
  // Logistique, cube 5 held up right behind the stack of three: its 5 is written after the outlines (the test above)
  const parts = inParts(BEHIND_THREE, route(['down']));
  const match = matchOn(LOGISTIQUE, parts.play);
  match.until(() => parts.played() === 1);
  const { sim } = match;
  const cube = sim.world.bodies.find((b) => b.id === 'cube:5') as Body;
  for (const size of STAGES) {
    const list = listOf(sim, LOGISTIQUE.margin, { size });
    isLifted(list, 'cube:5', `${size}px`);
    // ---- a crumb of 3 mm in the air, 35 mm nearer to the viewer, drawn right on the middle of the 5: its whole picture lies inside the room of the letter
    const letter = text(list.item('body:cube:5/label-over'));
    const y = cube.y + 35;
    const z = (list.view.depth * y - (letter.y - list.view.originY) / list.view.scale) / list.view.rise;
    const crumb: Body = { ...cube, id: 'crumb', label: '', x: reliefToMat(list.view, letter.x, letter.y, z).x, y, z: z - 1.5, w: 3, l: 3, h: 3, held: false, restingOn: null };
    const withCrumb = listOf(changed(sim, { bodies: [...sim.world.bodies, crumb] }), LOGISTIQUE.margin, { size });
    staysBehind(withCrumb, 'cube:5', ['body:crumb'], `a crumb in front, ${size}px`);
    const room = roomOf(letter);
    for (const item of withCrumb.items) {
      if (item.kind === 'poly' && belongsTo(item.key, 'body:crumb')) assert.ok(item.pts.every((p) => isInside(p, room)), `${size}px: ${item.key} lies inside the room of the letter`);
    }
  }

  // ---- the cube held low, and a made-up wall where the stack stood: a solid one of 100 mm, and a see-through pane of 150 mm
  match.until(() => parts.played() === 2);
  for (const size of STAGES) {
    for (const h of [100, 150]) {
      const wall: FixedWall = { id: 'made-up', label: '', x: 150, y: 944, angle: 0, w: 50, l: 50, h, fill: '#c9a26b' };
      const world = changed(sim, { bodies: sim.world.bodies.filter((b) => !['cube:10', 'cube:2', 'cube:7'].includes(b.id)), walls: [...(sim.world.walls ?? []), wall] });
      staysBehind(listOf(world, LOGISTIQUE.margin, { size }), 'cube:5', ['wall:made-up'], `a wall of ${h} mm in front, ${size}px`);
    }
  }

  // ---- Warehouse Sort, the cube held side-on; made flat and put low between the raised fingers,
  // the picture of the nearer finger covers its letter. The finger is no thing in front: the
  // letter is written after the outlines all the same.
  const f = field(warehouseSortGame);
  const played = playedMatch(f).sim;
  const side = turnedTo(played, Math.PI / 2);
  const flattened = (b: Body): Body => (b.id === 'cube:W3' ? { ...b, z: 60, h: 1 } : b);
  for (const size of STAGES) {
    const list = listOf({ ...side, world: { ...side.world, bodies: side.world.bodies.map(flattened) } }, f.margin, { size });
    const where = `a flat thing between the fingers, ${size}px`;
    isLifted(list, 'cube:W3', where);
    // the finger that is painted after the thing does cover the room of its letter
    const room = roomOf(text(list.item('body:cube:W3/label-over')));
    const after = ['left', 'right'].filter((name) => list.at(`robot:finger-${name}/top`) > list.at('body:cube:W3/lid'));
    assert.equal(after.length, 1, where);
    assert.ok(list.items.some((item) => item.kind === 'poly' && item.layer === 'solids' && belongsTo(item.key, `robot:finger-${after[0]}`) && outlinesMeet(item.pts, room)), `${where}: the picture of the ${after[0]} finger meets the room of the letter`);
  }
});

test('the body of the robot counts as a thing in front of the letter, and so does a box that stands on it', () => {
  const degrees = (n: number): number => (n * Math.PI) / 180;
  // ---- Logistique, cube 10 held low: the robot is turned on the spot until the cube is on its far side,
  // a little to the left or to the right. The body of the robot, 90 mm high, then covers a part of the 10,
  // and the outline of a finger runs through it (only on a small stage is that line wide enough to reach it)
  const low = inParts(inTurn(grab(TO_SOUTH_STACK, 50), route(['drive', -150], ['down'])));
  const match = matchOn(LOGISTIQUE, low.play);
  match.until(() => low.played() === 1);
  assert.equal(match.sim.world.robot.gripper.holding, 'cube:10');
  for (const [size, turns] of [[320, [-26, -25, -24, -23, 23, 24, 25, 26]], [390, [-25, -24, 24, 25]]] as Array<[number, number[]]>) {
    for (const turn of turns) {
      staysBehind(listOf(turnedTo(match.sim, degrees(turn)), LOGISTIQUE.margin, { size }), 'cube:10', ['robot:chassis'], `the robot faces ${turn} degrees off straight up the mat, ${size}px`);
      // the same robot turned round, the cube on its near side: nothing is in front
      const near = listOf(turnedTo(match.sim, degrees(turn + 180)), LOGISTIQUE.margin, { size });
      assert.deepEqual(inFrontOf(near, 'cube:10', roomOf(letterOf(near, 'cube:10'))), [], `${turn + 180} degrees, ${size}px`);
      assert.equal(near.has('body:cube:10/label-over'), struck(letterOf(near, 'cube:10'), outlinesOf(near)), `${turn + 180} degrees, ${size}px`);
    }
  }

  // ---- Locker Room, the token of zone A held low on the far side of the robot. The Team Box on the robot,
  // 80 mm high, does not reach up to the letter of the token: the letter is written after the outlines.
  // A made-up box of 150 mm or more does reach it: the letter stays with the token, under the box.
  const token = inParts(inTurn(grab(40, 0), route(['drive', -50], ['turn', 90], ['drive', 170], ['turn', 90], ['drive', 90], ['down'])));
  const second = matchOn(LOCKER_ROOM, token.play, BY_TOKEN_A);
  second.until(() => token.played() === 1);
  assert.equal(second.sim.world.robot.gripper.holding, 'token:A');
  assert.deepEqual((second.sim.world.props ?? []).map((prop) => [prop.id, prop.h]), [[PROP_TEAM_BOX, 80]]);
  for (const size of STAGES) {
    for (const turn of [-34, -32, 32, 34]) {
      const turned = turnedTo(second.sim, degrees(turn));
      const where = `the robot faces ${turn} degrees off straight up the mat, ${size}px`;
      isLifted(listOf(turned, LOCKER_ROOM.margin, { size }), 'token:A', `the Team Box as it is, ${where}`);
      // (under a box of 250 mm the letter lies behind a side of the box, far below its top)
      for (const h of [150, 250]) {
        const tall = { ...turned, world: { ...turned.world, props: (turned.world.props ?? []).map((prop) => ({ ...prop, h })) } };
        staysBehind(listOf(tall, LOCKER_ROOM.margin, { size }), 'token:A', ['prop:team-box'], `a box of ${h} mm, ${where}`);
      }
    }
  }
});

/** A walk of the sweep below: a match that is looked at every few ticks while the claw holds something. */
interface Walk {
  name: string;
  f: Field;
  from?: Pose;
  play: Script;
}

/** The claw at four heights, and at each of them the robot turns once round on the spot, in steps of 45 degrees. */
const round: Script = function* (io) {
  const g = io.config.gripper;
  for (const height of [g.liftDownHeight, 30, 55, g.liftUpHeight]) {
    yield* lift(io, height);
    for (let k = 0; k < 8; k++) yield* turn(io, 45);
  }
};

/** Locker Room: where the robot stands to take the token of zone A from the south (as in FIELDS). */
const BY_TOKEN_A = southOf(130.835, 776.325, 40);

const WALKS: Walk[] = [
  // ---- in every game with a claw: a thing is taken to a free place, and the robot turns round with the claw at four heights
  { name: 'Fire Rescue, round with a bucket', f: FIRE_RESCUE, from: FIRE_RESCUE.from, play: inTurn(grab(60, 50), route(['drive', -70], ['turn', 90], ['drive', 204]), round) },
  { name: 'Fire Rescue Junior, round with a person', f: field(fireRescueJuniorGame), from: BY_GREEN_PERSON, play: inTurn(grab(40, 0), route(['drive', -80], ['turn', -45], ['drive', 300]), round) },
  { name: 'Fire Fighter, round with a cube', f: field(fireFighterGame), from: field(fireFighterGame).from, play: inTurn(grab(30, 0), route(['drive', -60]), round) },
  // (the token is turned round beside the stadium gate, a wall of 60 mm)
  { name: 'Locker Room, round with a token', f: LOCKER_ROOM, from: BY_TOKEN_A, play: inTurn(grab(40, 0), route(['drive', -50], ['turn', 90], ['drive', 170], ['turn', 90], ['drive', 90]), round) },
  { name: 'Warehouse Sort, round with a cube', f: field(warehouseSortGame), from: field(warehouseSortGame).from, play: inTurn(grab(40, 0), route(['drive', -90], ['turn', 90], ['drive', 250]), round) },
  { name: 'Robot en fête, round with a cube', f: field(robotEnFeteGame), from: { x: 125.61 + GRIP_FORWARD + 40, y: 1105.335, heading: -Math.PI / 2 }, play: inTurn(grab(40, 0), route(['drive', -90], ['turn', 90], ['drive', 250]), round) },
  { name: 'Logistique, round with a stack of two', f: LOGISTIQUE, play: inTurn(grab(TO_SOUTH_STACK, 0), route(['drive', -150]), round) },
  { name: 'Logistique, round with one cube', f: LOGISTIQUE, play: inTurn(grab(TO_SOUTH_STACK, 50), route(['drive', -150]), round) },
  // ---- near stacks, towers and walls, the claw going down and up
  { name: 'Logistique, behind a stack of three', f: LOGISTIQUE, play: inTurn(BEHIND_THREE, route(['down'], ['lift', 25], ['lift', 45], ['up'])) },
  { name: 'Logistique, behind a stack of two', f: LOGISTIQUE, play: inTurn(BEHIND_TWO, route(['down'], ['lift', 25], ['up'])) },
  // (cube 10 right behind the frame at the near edge of the mat, a wall of 50 mm, the claw towards the viewer)
  { name: 'Logistique, behind the frame of the mat', f: LOGISTIQUE, play: inTurn(grab(TO_SOUTH_STACK, 50), route(['drive', -150], ['turn', 180], ['drive', 86], ['down'], ['turn', 30], ['turn', -60], ['turn', 30], ['lift', 25], ['up'])) },
  { name: 'Fire Rescue, behind a tower with a person on it', f: FIRE_RESCUE, from: BY_GREEN_PERSON, play: inTurn(BEHIND_TOWER, route(['down'], ['lift', 25], ['lift', 45], ['up'])) },
  // (token A right behind the green team cube, the robot facing east)
  { name: 'Locker Room, behind a team cube', f: LOCKER_ROOM, from: BY_TOKEN_A, play: inTurn(grab(40, 0), route(['drive', -50], ['turn', 90], ['drive', 170], ['turn', -90], ['drive', 306], ['turn', 90], ['drive', 179], ['down'], ['up'])) },
  // (into the Scan Station with token A, facing the viewer; the robot waits there, and the referee shows the card in front of the claw)
  { name: 'Locker Room, the card in front of the claw', f: LOCKER_ROOM, from: BY_TOKEN_A, play: inTurn(grab(40, 0), route(['drive', -141.7], ['turn', 90], ['drive', 977.2], ['turn', 90], ['down']), (io) => sleep(150)) },
];

test('over many moments of every game with a claw: a letter is written after the outlines only with nothing in front of it, and a letter with an outline through it stays with its thing only where something stands in front', (t) => {
  /** per game: moments looked at, letters written after the outlines, letters that stay under a thing in front, letters no outline runs through */
  const counts = new Map<string, { moments: number; lifted: number; behind: number; clear: number }>();
  const inFront = new Map<string, number>();
  let cards = 0;
  let under = 0;
  for (const walk of WALKS) {
    const game = walk.f.game.id;
    const count = counts.get(game) ?? { moments: 0, lifted: 0, behind: 0, clear: 0 };
    counts.set(game, count);
    const match = matchOn(walk.f, walk.play, walk.from);
    match.until(match.played, (tick) => {
      const { sim } = match;
      const holding = sim.world.robot.gripper.holding;
      if (tick % 9 !== 0 || holding === null) return;
      count.moments++;
      const carried = carriedBy(sim);
      const riders = ridersOfHeld(sim.world.bodies, holding);
      if ((sim.world.props ?? []).some((prop) => prop.id === PROP_CARD)) cards++;
      for (const size of STAGES) {
        const list = listOf(sim, walk.f.margin, { size });
        const lines = outlinesOf(list);
        for (const body of sim.world.bodies) {
          if (!body.label || !carried.includes(body.id)) continue;
          const where = `${walk.name}, tick ${tick}, ${size}px: the '${body.label}' of ${body.id}`;
          const lifted = list.has(`body:${body.id}/label-over`);
          assert.equal(list.has(`body:${body.id}/label`), !lifted, where);
          const letter = letterOf(list, body.id);
          // (a carried thing with another one standing on it: its letter is under that one, and stays there)
          if (riders.some((rider) => rider.restingOn === body.id)) {
            under++;
            assert.ok(!lifted, `${where} is under what stands on it`);
            continue;
          }
          if (lifted) {
            count.lifted++;
            assert.ok(struck(letter, lines), `${where} is written after the outlines, and none of them runs through it`);
            // (the room a hundredth of a pixel smaller: a picture that only touches its edge is not in front of it)
            assert.deepEqual(inFrontOf(list, body.id, roomOf(letter, -0.01)), [], `${where} is written after the outlines, on a thing that stands in front of it`);
          } else if (struck(letter, lines)) {
            count.behind++;
            const front = inFrontOf(list, body.id, roomOf(letter, 0.01));
            assert.ok(front.length > 0, `${where}: an outline runs through it, nothing stands in front of it, and it is not written after the outlines`);
            for (const key of front) inFront.set(key, (inFront.get(key) ?? 0) + 1);
          } else {
            count.clear++;
          }
        }
      }
    });
  }
  const total = { moments: 0, lifted: 0, behind: 0, clear: 0 };
  for (const [game, count] of counts) {
    t.diagnostic(`${game}: ${count.moments} moments with a thing in the claw, on ${STAGES.length} stages each: ${count.lifted} letters written after the outlines, ${count.behind} left under a thing in front, ${count.clear} with no outline through them`);
    for (const key of ['moments', 'lifted', 'behind', 'clear'] as const) total[key] += count[key];
  }
  t.diagnostic(`all games: ${total.moments} moments, ${total.lifted} letters written after the outlines, ${total.behind} left under a thing in front (${[...inFront].map(([key, n]) => `${key} ${n}`).join(', ')}), ${total.clear} with no outline through them; ${under} letters under a thing that stands on them; the referee's card is out in ${cards} moments`);
  // every game with a claw was walked (Fire Fighter has no letters on its cubes)
  assert.deepEqual([...counts.keys()].sort(), FIELDS.filter((f) => f !== FIRE_CHIEF).map((f) => f.game.id).sort());
  for (const [game, count] of counts) assert.ok(count.moments >= 100, `${game}: ${count.moments} moments`);
  // both groups are there: the sweep is not empty on either side
  assert.ok(total.lifted > 0 && total.behind > 0, `${total.lifted} letters after the outlines, ${total.behind} left under a thing in front`);
  assert.ok(cards > 0 && under > 0, `${cards} moments with the card, ${under} letters under a thing that stands on them`);
});

test('the dots of the line sensor are painted over the solids - but with the robot while a thing in its claw is painted after it', () => {
  let withRobot = 0;
  let overAll = 0;
  for (const f of FIELDS) {
    const played = playedMatch(f).sim;
    const carried = carriedBy(played);
    const top = played.robotConfig.chassisHeight;
    for (const base of [matchOn(f).sim, played]) {
      for (let degrees = 0; degrees < 360; degrees += 15) {
        const sim = turnedTo(base, (degrees * Math.PI) / 180);
        const list = listOf(sim, f.margin);
        const where = `${f.game.id} at ${degrees} degrees`;
        const sensors = sim.readSensors();
        // a thing in the claw that is painted after the robot is nearer to the viewer: the dots must not lie across it
        const inFront = (base === played ? carried : []).filter((id) => list.at(`body:${id}/top`) > list.at('robot:chassis/top'));
        if (inFront.length === 0) {
          overAll++;
          assert.ok(!list.has('robot:chassis/probes'), where);
          assert.deepEqual(list.item('probes'), { kind: 'flat', key: 'probes', layer: 'sensors', painter: 'probes', z: top, sensors }, where);
          assert.ok(list.items.slice(list.at('probes') + 1).every((item) => item.layer !== 'solids'), `${where}: after every solid`);
          continue;
        }
        withRobot++;
        assert.ok(!list.has('probes'), where);
        assert.deepEqual(list.item('robot:chassis/probes'), { kind: 'flat', key: 'robot:chassis/probes', layer: 'solids', painter: 'probes', z: top, sensors }, where);
        // the last mark of the robot's own picture: on its top (and on the arm, as before), under everything that is painted after it
        const at = list.at('robot:chassis/probes');
        assert.equal(at, Math.max(list.at('robot:chassis/top'), list.at('robot:arm')) + 1, where);
        for (const id of inFront) {
          const first = list.keys.findIndex((key) => belongsTo(key, `body:${id}`));
          assert.ok(at < first, `${where}: the dots come before ${id}`);
        }
        // (Sensors off: no dots at all)
        const off = listOf(sim, f.margin, { options: ALL_OFF });
        assert.ok(!off.has('probes') && !off.has('robot:chassis/probes'), where);
      }
    }
  }
  assert.ok(withRobot >= 40 && overAll >= 150, `${withRobot} pictures with the dots under what the claw carries, ${overAll} with the dots over everything`);
  // Seen in the pictures: Logistique, the claw towards the viewer with its stack of two - the dots
  // were across the cube that rides on top, and across its number
  const stack = listOf(turnedTo(playedMatch(LOGISTIQUE).sim, Math.PI), LOGISTIQUE.margin);
  assert.ok(stack.at('robot:chassis/probes') > 0 && stack.at('robot:chassis/probes') < stack.at('body:cube:5/lid') && stack.at('robot:chassis/probes') < stack.at('body:cube:10/lid'));
  // ... and with the claw away from the viewer the stack is behind the robot: the dots over everything, as the view from above has them
  assert.ok(listOf(turnedTo(playedMatch(LOGISTIQUE).sim, 0), LOGISTIQUE.margin).has('probes'));
});

test('the air of the fan is in the list while the fan blows, at the height of the top of the robot', () => {
  const before = matchOn(FIRE_CHIEF).sim;
  assert.ok(!listOf(before, FIRE_CHIEF.margin).has('fan-air'));
  const blowing = playedMatch(FIRE_CHIEF).sim;
  for (const options of [ALL_ON, ALL_OFF]) {
    // (whatever is switched on under the mat: as in the view from above)
    const list = listOf(blowing, FIRE_CHIEF.margin, { options });
    assert.deepEqual(list.item('fan-air'), { kind: 'flat', key: 'fan-air', layer: 'sensors', painter: 'fanAir', z: blowing.robotConfig.chassisHeight });
    assert.equal(list.at('fan-air'), Math.max(...list.items.map((item, i) => (item.layer === 'solids' ? i : -1))) + 1, 'right after the solids');
  }
  // a robot without a fan never has it
  for (const f of FIELDS) {
    if (f !== FIRE_CHIEF) assert.ok(!listOf(playedMatch(f).sim, f.margin).has('fan-air'), f.game.id);
  }
});

// =============================================================================================
// What the referee holds
// =============================================================================================

test('the Team Box on the robot is glass: light faces with firm edges, its name on top, and no shadow', () => {
  for (const sim of [matchOn(LOCKER_ROOM).sim, playedMatch(LOCKER_ROOM).sim]) {
    const list = listOf(sim, LOCKER_ROOM.margin);
    const { view } = list;
    const prop = (sim.world.props ?? []).find((p) => p.id === PROP_TEAM_BOX);
    assert.ok(prop && prop.frame === 'robot' && prop.z === sim.robotConfig.chassisHeight);
    const s = list.solid(`prop:${PROP_TEAM_BOX}`);
    const seen = sideFaces(s.draw, s.z0, s.z1, view);
    const edge = css(prop.fill, -0.45);
    const expected: ReliefItem[] = [];
    for (const face of seen) {
      // each face at 40 %, so that the screen and the lights of the robot show through; then its outline, not see-through
      expected.push({ kind: 'poly', key: `${s.key}/face${face.edge}`, layer: 'solids', pts: face.quad, fill: css(prop.fill, -0.2 - 0.16 * face.nx), alpha: 0.4 });
      expected.push({ kind: 'poly', key: `${s.key}/edge${face.edge}`, layer: 'solids', pts: face.quad, stroke: edge, width: 1.4 });
    }
    const top = raised(view, s.draw, s.z1);
    expected.push({ kind: 'poly', key: `${s.key}/top`, layer: 'solids', pts: top, fill: prop.fill, alpha: 0.4 });
    expected.push({ kind: 'poly', key: `${s.key}/top-edge`, layer: 'solids', pts: top, stroke: edge, width: 1.4 });
    // its name: the referee's own word, upright in the middle of its top, 11 pixels high
    const box = propBox(prop, sim.world.robot.pose);
    const middle = project(view, box.x, box.y, prop.z + prop.h);
    expected.push({ kind: 'text', key: `${s.key}/label`, layer: 'solids', text: prop.label, x: middle.x, y: middle.y, size: 11, ink: '#0f172a', halo: 'rgba(255, 255, 255, 0.85)', haloWidth: 3 });
    assert.deepEqual(list.items.filter((item) => belongsTo(item.key, s.key)), expected);
    assert.ok(seen.length >= 1 && prop.label.length > 0);
    // on the robot: painted after its top
    assert.ok(list.at(`${s.key}/face${seen[0].edge}`) > list.at('robot:chassis/top'));
  }
});

test('the card the referee holds in front of the robot is solid, drawn thicker than it is, with its name over its top edge', () => {
  // straight into the Scan Station, and stop there: the referee shows the card
  const match = matchOn(LOCKER_ROOM, (io) => drive(io, 982));
  match.until(match.played);
  const props = (): string[] => (match.sim.world.props ?? []).map((prop) => prop.id);
  match.until(() => props().includes(PROP_CARD));
  assert.deepEqual(props(), [PROP_TEAM_BOX, PROP_CARD]);
  const { sim } = match;
  const card = (sim.world.props ?? []).find((p) => p.id === PROP_CARD);
  assert.ok(card && card.frame === 'robot' && card.z === 0 && Math.min(card.w, card.l) === 2);

  for (const size of [320, 800]) {
    const list = listOf(sim, LOCKER_ROOM.margin, { size });
    const { view } = list;
    const s = list.solid(`prop:${PROP_CARD}`);
    assert.ok(s.what.type === 'prop' && s.what.thin);
    const mine = list.items.filter((item) => belongsTo(item.key, s.key));
    const seen = sideFaces(s.draw, s.z0, s.z1, view);
    // solid faces in its colour (no glass: nothing is behind it that must be seen)
    assert.deepEqual(mine.slice(0, seen.length), seen.map((face): ReliefItem => ({ kind: 'poly', key: `${s.key}/face${face.edge}`, layer: 'solids', pts: face.quad, fill: css(card.fill, -0.2 - 0.16 * face.nx), stroke: css(card.fill, -0.5), width: 1.1 })));
    assert.deepEqual(mine[seen.length], { kind: 'poly', key: `${s.key}/top`, layer: 'solids', pts: raised(view, s.draw, card.h), fill: card.fill, stroke: css(card.fill, -0.45), width: 1.25 });
    // 5 pixels thick on the screen, whatever the size of the stage
    const thick = Math.min(...[0, 1].map((i) => Math.hypot(s.draw[i + 1].x - s.draw[i].x, s.draw[i + 1].y - s.draw[i].y)));
    assert.ok(Math.abs(thick * view.scale - 5) < 1e-9, `${size}px: ${thick * view.scale} pixels`);
    // its name: the colour the referee shows, in the words of the view from above, one line above the middle of its top edge
    const middle = project(view, s.what.box.x, s.what.box.y, card.h);
    // (and what textPlace needs to keep it on the picture and clear of the words on the Team Box: the stage as for the names of the zones, those words)
    const onBox = text(list.item(`prop:${PROP_TEAM_BOX}/label`));
    const fit = { origin: { x: view.originX, y: view.originY }, stage: { x: 3 - view.originX, y: 3 - view.originY, w: size - 6, h: size - 6 }, avoid: [{ text: 'Team Box', x: onBox.x - view.originX, y: onBox.y - view.originY, size: 11 }] };
    assert.deepEqual(mine[seen.length + 1], { kind: 'text', key: `${s.key}/label`, layer: 'solids', text: `${card.label} card`, x: middle.x, y: middle.y - 11, size: 11, ink: '#0f172a', halo: 'rgba(255, 255, 255, 0.92)', haloWidth: 3, fit });
    assert.equal(onBox.fit, undefined);
    assert.equal(mine.length, seen.length + 2);
    assert.ok(card.label.length > 0);
    // the Team Box is still glass beside it, and neither casts a shadow
    assert.equal(poly(list.item(`prop:${PROP_TEAM_BOX}/top`)).alpha, 0.4);
    assert.equal((list.item('shadows') as Extract<ReliefItem, { kind: 'shadows' }>).hulls.length, list.solids - 2);
    // the names of the zones keep clear of the words on the Team Box only
    assert.deepEqual((list.item('zone-names') as ZoneNamesItem).avoid.map((label) => label.text), ['Team Box']);
  }
});

test('a letter flap of Fire Fighter is a solid box on its tower; its letter is as high as on the mat', () => {
  const f = field(fireFighterGame);
  const match = matchOn(f);
  const flaps = (): Array<{ id: string; label: string }> => (match.sim.world.props ?? []).map((prop) => ({ id: prop.id, label: prop.label }));
  // before a cube stands in a tower no flap shows a letter: boxes without a name
  const before = listOf(match.sim, f.margin);
  assert.equal(flaps().length, 5);
  assert.ok(flaps().every((flap) => flap.label === '' && !before.has(`prop:${flap.id}/label`) && before.has(`prop:${flap.id}/top`)));

  // a cube put down right in the middle of tower M: its flap shows the letter
  const cube = match.sim.world.bodies.find((body) => body.id === cubeId('red-left-upper'));
  assert.ok(cube);
  Object.assign(cube, { x: SQUARE_MIDDLES.M.x, y: SQUARE_MIDDLES.M.y });
  match.until(() => flaps().find((flap) => flap.id === flapId('M'))?.label === 'M');
  const prop = (match.sim.world.props ?? []).find((p) => p.id === flapId('M'));
  assert.ok(prop && prop.frame === 'mat' && prop.labelMm !== undefined);
  for (const size of [320, 800]) {
    const list = listOf(match.sim, f.margin, { size });
    const s = list.solid(`prop:${prop.id}`);
    // solid: it stands on the mat's tower, not on the robot
    assert.equal(poly(list.item(`${s.key}/top`)).alpha, undefined);
    assert.equal(poly(list.item(`${s.key}/top`)).width, 1.25);
    assert.ok(!list.has(`${s.key}/top-edge`));
    const middle = project(list.view, prop.x, prop.y, prop.z + prop.h);
    assert.deepEqual(list.item(`${s.key}/label`), { kind: 'text', key: `${s.key}/label`, layer: 'solids', text: 'M', x: middle.x, y: middle.y, size: prop.labelMm * list.view.scale, ink: '#0f172a', halo: 'rgba(255, 255, 255, 0.85)', haloWidth: 3 });
    // (nothing rides on the robot here: the names of the zones have nothing to keep clear of)
    assert.deepEqual((list.item('zone-names') as ZoneNamesItem).avoid, []);
  }
});

test('every word in the list is a word of the field: the names of its things, and nothing else', () => {
  for (const f of FIELDS) {
    for (const [name, list] of pictures(f)) {
      const sim = list.scene.sim;
      const words = new Set<string>([...sim.world.bodies.map((body) => body.label), ...(sim.world.props ?? []).map((prop) => prop.label)]);
      for (const item of list.items) {
        if (item.kind === 'text') assert.ok(item.text.length > 0 && words.has(item.text), `${f.game.id}, ${name}: '${item.text}'`);
        if (item.kind === 'zoneNames') assert.deepEqual(item.zones.map((zone) => zone.label), list.scene.overlays.map((zone) => zone.label), f.game.id);
      }
    }
  }
});

// =============================================================================================
// The names of the zones
// =============================================================================================

/** The width of a text as the stand-in canvas of the other tests measures it: 5 pixels a letter. */
const textWidth = (label: string): number => label.length * 5;

test('the names of the zones are not placed by the list: it carries the areas as they are seen, the stage and the letters', () => {
  for (const f of FIELDS) {
    const sim = matchOn(f).sim;
    for (const [size, dpr] of [[320, 2], [500, 1], [900, 1]]) {
      const list = listOf(sim, f.margin, { size, dpr });
      const { view } = list;
      const overlays = list.scene.overlays;
      assert.ok(overlays.length >= 3, f.game.id);
      const names = list.items.filter((item) => item.kind === 'zoneNames');
      assert.equal(names.length, 1, f.game.id);
      const item = names[0] as ZoneNamesItem;
      // after every solid and every outline: a name is never under a thing (only the distance of the ultrasonic sensor and the ghost come later)
      assert.ok(list.items.slice(list.at('zone-names') + 1).every((later) => later.layer === 'distance' || later.layer === 'ghost'), f.game.id);
      assert.deepEqual(
        { key: item.key, layer: item.layer, origin: item.origin, fontSize: item.fontSize, gap: item.gap, ink: item.ink, halo: item.halo, haloWidth: item.haloWidth },
        { key: 'zone-names', layer: 'names', origin: { x: view.originX, y: view.originY }, fontSize: 10, gap: 5, ink: '#0f172a', halo: 'rgba(255, 255, 255, 0.92)', haloWidth: 3 },
        f.game.id,
      );
      // the canvas, less 3 pixels all round for the halo of the letters - counted from the corner of the mat
      assert.deepEqual(item.stage, { x: 3 - view.originX, y: 3 - view.originY, w: size - 6, h: size - 6 }, f.game.id);
      // each area: where its corners are seen (pixels from the corner of the mat) - as wide as from above, less deep
      assert.equal(item.zones.length, overlays.length);
      overlays.forEach((zone, i) => {
        const { rect } = zone;
        const a = project(view, rect.x, rect.y);
        const b = project(view, rect.x + rect.w, rect.y + rect.h);
        const seen = item.zones[i].rect;
        assert.equal(item.zones[i].label, zone.label);
        for (const [actual, expected] of [[seen.x, a.x - view.originX], [seen.y, a.y - view.originY], [seen.w, b.x - a.x], [seen.h, b.y - a.y]]) {
          assert.ok(Math.abs(actual - expected) < 1e-9, `${f.game.id}: ${zone.label}`);
        }
        assert.ok(Math.abs(seen.w - rect.w * view.scale) < 1e-9 && Math.abs(seen.h - rect.h * view.scale * view.depth) < 1e-9, f.game.id);
      });
    }
    // with Zones off there are no names
    assert.ok(!listOf(sim, f.margin, { options: { overlays: false, sensors: true, trail: true } }).has('zone-names'), f.game.id);
  }
});

test('zoneNamePlaces: every name below its area first, on the stage, and where placeZoneLabels puts it', () => {
  let below = 0;
  let names = 0;
  for (const f of FIELDS) {
    const sim = matchOn(f).sim;
    for (const size of [320, 500, 900]) {
      const list = listOf(sim, f.margin, { size });
      const item = list.item('zone-names') as ZoneNamesItem;
      const placed = zoneNamePlaces({ ...item, avoid: [] }, textWidth);
      const places = placeZoneLabels(item.zones, textWidth, 10, 5, item.stage, 'below');
      assert.deepEqual(placed, item.zones.map((zone, i) => ({ label: zone.label, x: item.origin.x + places[i].x, y: item.origin.y + places[i].y })), `${f.game.id} at ${size}px`);
      placed.forEach((name, i) => {
        names++;
        if (places[i].below) below++;
        // all of it on the canvas (where the stage is wide enough for it)
        const half = textWidth(name.label) / 2;
        if (2 * half <= size - 6) assert.ok(name.x - half >= 3 - 1e-9 && name.x + half <= size - 3 + 1e-9, `${f.game.id} at ${size}px: ${name.label}`);
      });
    }
  }
  // most names find their place below their area
  assert.ok(names > 250 && below > names * 0.6, `${below} of ${names} names are below their areas`);
});

test('a zone name that would lie across the words on the Team Box is left out of that picture - and only that name', () => {
  const sim = matchOn(LOCKER_ROOM).sim;
  const start = listOf(sim, LOCKER_ROOM.margin);
  const item = start.item('zone-names') as ZoneNamesItem;
  // the list tells the painter where the words on the box are: their middle from the corner of the mat, their height
  const label = text(start.item(`prop:${PROP_TEAM_BOX}/label`));
  assert.deepEqual(item.avoid, [{ text: 'Team Box', x: label.x - start.view.originX, y: label.y - start.view.originY, size: 11 }]);
  const all = zoneNamePlaces({ ...item, avoid: [] }, textWidth);
  assert.equal(all.length, 13);

  // by hand: a label right on the third name
  const places = placeZoneLabels(item.zones, textWidth, 10, 5, item.stage, 'below');
  const box = places[2].box;
  assert.ok(box);
  const on = zoneNamePlaces({ ...item, avoid: [{ text: 'Team Box', x: box.x + box.w / 2, y: box.y + box.h / 2, size: 11 }] }, textWidth);
  assert.deepEqual(on, all.filter((_, i) => i !== 2));
  // a label that only comes near it (one pixel clear of its letters) leaves it in
  const wide = (textWidth('Team Box') * 11) / 10;
  const beside = zoneNamePlaces({ ...item, avoid: [{ text: 'Team Box', x: box.x + box.w + wide / 2 + 1, y: box.y + box.h / 2, size: 11 }] }, textWidth);
  assert.deepEqual(beside, all);
  // ... and one pixel into its letters leaves it out: the words are as wide as they are written (11 pixels high), not as a name of 10 pixels
  const into = zoneNamePlaces({ ...item, avoid: [{ text: 'Team Box', x: box.x + box.w + wide / 2 - 1, y: box.y + box.h / 2, size: 11 }] }, textWidth);
  assert.deepEqual(into, all.filter((_, i) => i !== 2));
  const intoLeft = zoneNamePlaces({ ...item, avoid: [{ text: 'Team Box', x: box.x - wide / 2 + 1, y: box.y + box.h / 2, size: 11 }] }, textWidth);
  assert.deepEqual(intoLeft, all.filter((_, i) => i !== 2));
  const above = zoneNamePlaces({ ...item, avoid: [{ text: 'Team Box', x: box.x + box.w / 2, y: box.y - 5.5 - 1, size: 11 }] }, textWidth);
  assert.deepEqual(above, all);

  // on the field: the robot stands so that the words on its box are exactly on a name - that name is gone, the others stay
  const prop = (sim.world.props ?? []).find((p) => p.id === PROP_TEAM_BOX);
  assert.ok(prop);
  let skipped = 0;
  for (const [i, place] of places.entries()) {
    const target = place.box as { x: number; y: number; w: number; h: number };
    const from = reliefToMat(start.view, label.x, label.y, prop.z + prop.h);
    const to = reliefToMat(start.view, item.origin.x + target.x + target.w / 2, item.origin.y + target.y + target.h / 2, prop.z + prop.h);
    const pose = sim.world.robot.pose;
    const moved = listOf(changed(sim, { pose: { x: pose.x + to.x - from.x, y: pose.y + to.y - from.y } }), LOCKER_ROOM.margin);
    const names = zoneNamePlaces(moved.item('zone-names') as ZoneNamesItem, textWidth);
    assert.ok(!names.some((name) => name.label === all[i].label && name.x === all[i].x && name.y === all[i].y), `the name '${all[i].label}' is left out`);
    // every name that is written is where it always is: no other name moves because one is left out
    for (const name of names) assert.ok(all.some((other) => other.label === name.label && other.x === name.x && other.y === name.y), name.label);
    assert.ok(names.length >= all.length - 3 && names.length < all.length, `${names.length} names`);
    skipped += all.length - names.length;
  }
  assert.ok(skipped >= 13);
  // where the robot stands when the match begins, every name is written
  assert.equal(zoneNamePlaces(item, textWidth).length, 13);
});

test('the name of the card is placed once the width of its letters is known: on the picture, and clear of the words on the Team Box', () => {
  // by hand: a picture of 300 x 200 pixels, the corner of the mat at (10, 20); the name is 50 pixels wide and 11 high
  const fit = { origin: { x: 10, y: 20 }, stage: { x: -7, y: -17, w: 294, h: 194 }, avoid: [] as Array<{ text: string; x: number; y: number; size: number }> };
  const name: TextItem = { kind: 'text', key: 'prop:card/label', layer: 'solids', text: 'GREEN card', x: 200, y: 100, size: 11, ink: '#0f172a', fit };
  // room enough: where the list says; and a text without `fit` is never moved
  assert.deepEqual(textPlace(name, textWidth), { x: 200, y: 100 });
  assert.deepEqual(textPlace({ ...name, x: 290, y: 199, fit: undefined }, textWidth), { x: 290, y: 199 });
  // off an edge: moved onto the picture, 3 pixels clear of the edge for the halo
  assert.deepEqual(textPlace({ ...name, x: 290 }, textWidth), { x: 272, y: 100 });
  assert.deepEqual(textPlace({ ...name, x: 5, y: 1 }, textWidth), { x: 28, y: 8.5 });
  assert.deepEqual(textPlace({ ...name, y: 199 }, textWidth), { x: 200, y: 191.5 });
  // (a name wider than the picture starts at its left edge)
  assert.deepEqual(textPlace({ ...name, fit: { ...fit, stage: { x: -7, y: -17, w: 40, h: 194 } } }, textWidth), { x: 28, y: 100 });

  // across the words on the box ('Team Box': 40 pixels wide): one line above them, the halos just touching ...
  const words = (x: number, y: number): typeof fit => ({ ...fit, avoid: [{ text: 'Team Box', x: x - 10, y: y - 20, size: 11 }] });
  assert.deepEqual(textPlace({ ...name, fit: words(170, 104) }, textWidth), { x: 200, y: 90 });
  assert.deepEqual(textPlace({ ...name, fit: words(240, 96) }, textWidth), { x: 200, y: 82 });
  // ... below them where there is no room above
  assert.deepEqual(textPlace({ ...name, y: 12, fit: words(170, 14) }, textWidth), { x: 200, y: 28 });
  // words that only come near (the letters just clear of each other) leave it where it is
  assert.deepEqual(textPlace({ ...name, fit: words(155, 104) }, textWidth), { x: 200, y: 100 });
  assert.deepEqual(textPlace({ ...name, fit: words(170, 111) }, textWidth), { x: 200, y: 100 });
  // it is moved onto the picture first: there it meets words it was clear of before
  assert.deepEqual(textPlace({ ...name, x: 290, fit: words(230, 100) }, textWidth), { x: 272, y: 86 });
  // (words in larger letters are wider and higher: 80 pixels by 22, their middle at (145, 104) on the canvas)
  assert.deepEqual(textPlace({ ...name, fit: { ...fit, avoid: [{ text: 'Team Box', x: 135, y: 84, size: 22 }] } }, textWidth), { x: 200, y: 104 - 16.5 - 3 });
  assert.deepEqual(textPlace({ ...name, fit: { ...fit, avoid: [{ text: 'Team Box', x: 125, y: 84, size: 22 }] } }, textWidth), { x: 200, y: 100 });

  // on the field: the referee shows the card to a robot that stands in the corner of the table
  const match = matchOn(LOCKER_ROOM, (io) => drive(io, 982));
  match.until(match.played);
  match.until(() => (match.sim.world.props ?? []).some((prop) => prop.id === PROP_CARD));
  let moved = 0;
  for (const size of [280, 320, 400, 500, 650, 800, 1100]) {
    const list = listOf(match.sim, LOCKER_ROOM.margin, { size });
    const card = text(list.item(`prop:${PROP_CARD}/label`));
    const onBox = text(list.item(`prop:${PROP_TEAM_BOX}/label`));
    assert.deepEqual(textPlace(onBox, textWidth), { x: onBox.x, y: onBox.y });
    const at = textPlace(card, textWidth);
    if (at.x !== card.x || at.y !== card.y) moved++;
    const half = textWidth(card.text) / 2;
    assert.ok(at.x - half >= 3 - 1e-9 && at.x + half <= size - 3 + 1e-9 && at.y - 5.5 >= 3 - 1e-9 && at.y + 5.5 <= size - 3 + 1e-9, `${size}px: all of the name is on the picture`);
    assert.ok(Math.abs(at.x - onBox.x) >= half + textWidth(onBox.text) / 2 || Math.abs(at.y - onBox.y) >= 11, `${size}px: the name is clear of the words on the box`);
  }
  // (on the small stages it had to move; on the large ones it is where the list put it)
  assert.ok(moved >= 2 && moved < 7, `${moved} of 7 names were moved`);
});

// =============================================================================================
// No canvas
// =============================================================================================

test('relief-list.ts decides and does not draw: no canvas, no document, no clock and no chance in it', () => {
  const source = readFileSync(fileURLToPath(new URL('./relief-list.ts', import.meta.url)), 'utf8');
  // (the code only: the comments may speak of the canvas)
  const code = source.replace(/\/\*[^]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  assert.ok(code.length > 5000);
  for (const word of [/\bctx\b/, /CanvasRenderingContext2D/, /\bdocument\b/, /\bwindow\b/, /getContext/, /measureText/, /Math\.random/, /Date\b/, /performance\b/]) {
    assert.ok(!word.test(code), `relief-list.ts has ${word}`);
  }
  // of render.ts it takes numbers and arithmetic only: no painter
  const taken = /import \{([^}]*)\} from '\.\/render';/.exec(code);
  assert.ok(taken);
  const names = taken[1].split(',').map((name) => name.trim().replace(/^type /, '')).filter((name) => name.length > 0);
  assert.deepEqual(names.sort(), ['Beam', 'CUBE_KIND', 'FIRE_KIND', 'StageScene', 'TABLE_COLOR', 'beamOf', 'colourSight', 'liftFraction', 'placeZoneLabels', 'ridersOfHeld']);
});
