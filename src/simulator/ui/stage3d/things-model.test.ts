/**
 * What stands on the field in the 3D picture (./things-model.ts): the game elements, the walls
 * and what the referee holds, kept in step with the world of the engine.
 *
 *   - on each of the eight fields every body, every wall and every prop has one object, and that
 *     object lies inside the thing's own box (the box the physics uses: things are stacked on
 *     its top and gripped at its sides), from its base to its top and out to its four sides;
 *   - a sync() in which nothing appeared or went makes nothing new (no geometry, no material, no
 *     picture, no object) and moves only what has moved;
 *   - a body that leaves the field loses its object, and what only it used is disposed of;
 *   - a new simulation object (Start, Reset) with the same things keeps the very same objects;
 *     another setup or another game replaces them and leaves nothing behind;
 *   - a wall taller than 100 mm becomes a see-through pane when the camera looks at it from where
 *     it hides the mat, and a wall again when it does not; a low wall never does;
 *   - of a pane only two thin lines are of wood, its foot and its top, and its face is a breath of
 *     its colour; a pane the eye is very near to, or that stands in front of the robot, has no
 *     face at all - from wherever the camera looks, the robot is seen in its true colours;
 *   - dispose() leaves nothing: an empty root, and every geometry, material and picture that was
 *     ever made is disposed of once;
 *   - what a thing looks like is read from its kind and its flags, in the order of the view from
 *     above (drawBody), never from the game.
 *
 * No canvas and no WebGL are needed: under Node the kit has no canvas, and the lettering is left
 * out. Where the lettering itself is looked at, a kit that only writes down what was drawn stands
 * in. The worlds are the games' own.
 *
 * Run with:  npx tsx --test src/simulator/ui/stage3d/things-model.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BufferGeometry, Material, Object3D, ShaderLib, Texture, Vector3, type Mesh, type MeshStandardMaterial } from 'three';
import { createEngineSimulation } from '../../core/engine';
import { worldToLocal, type OBB } from '../../core/geometry';
import { drive, forever, makeBody, scripted, turn, type Script } from '../../core/test-helpers';
import type { Body, FixedWall, Game, RefereeProp, Simulation } from '../../core/types';
import { fireChiefGame } from '../../fire-chief/game';
import { KIND_SUPPORT, fireFighterGame } from '../../fire-fighter/game';
import { fireRescueJuniorGame } from '../../fire-rescue-junior/game';
import { juniorScenarioFromIndex } from '../../fire-rescue-junior/scenario';
import { KIND_PERSON, fireRescueGame } from '../../fire-rescue/game';
import { PROP_CARD, PROP_TEAM_BOX, cardProp, lockerRoomGame, teamBoxProp } from '../../locker-room/game';
import { logistiqueGame } from '../../logistique-intelligente/game';
import { robotEnFeteGame } from '../../robot-en-fete/game';
import { warehouseSortGame } from '../../warehouse-sort/game';
import { SEE_THROUGH_FROM } from '../relief';
import { CUBE_KIND, FIRE_KIND, flamePath, propBox } from '../render';
import type { Kit, Sim3D, ThingsModel } from './contract';
import { FLAME_CURVES, FLAME_START, PERSON_KIND, SUPPORT_KIND, createThingsModel, fadingNearTheEye } from './things-model';

// =============================================================================================
// The eight fields
// =============================================================================================

interface Field {
  game: Game<unknown>;
  /** left out: the first setup of the game */
  scenario?: unknown;
}

const FIRE_RESCUE: Field = { game: fireRescueGame as Game<unknown> };
const JUNIOR: Field = { game: fireRescueJuniorGame as Game<unknown> };
/** (one of the junior game's own draws of the buckets, not its first setup) */
const JUNIOR_DRAW: Field = { game: fireRescueJuniorGame as Game<unknown>, scenario: juniorScenarioFromIndex(17) };
const FIRE_CHIEF: Field = { game: fireChiefGame as Game<unknown> };
const FIRE_FIGHTER: Field = { game: fireFighterGame as Game<unknown> };
const LOCKER_ROOM: Field = { game: lockerRoomGame as Game<unknown> };
const WAREHOUSE: Field = { game: warehouseSortGame as Game<unknown> };
const LOGISTIQUE: Field = { game: logistiqueGame as Game<unknown> };
const ROBOT_EN_FETE: Field = { game: robotEnFeteGame as Game<unknown> };
const FIELDS: Field[] = [FIRE_RESCUE, JUNIOR_DRAW, FIRE_CHIEF, FIRE_FIGHTER, LOCKER_ROOM, WAREHOUSE, LOGISTIQUE, ROBOT_EN_FETE];

/** A new match on a field, not started yet, as the games' own tests make one: the robot is driven by `play` (left out: it stands still). */
function matchOn(f: Field, play?: Script): Simulation<unknown> {
  const program = scripted(function* (io) {
    if (play) yield* play(io);
    yield* forever();
  });
  return createEngineSimulation({ game: f.game, scenario: f.scenario ?? f.game.defaultScenario(), program: {} }, program.factory);
}

/** (the lists of a world that the engine replaces, written by hand here) */
type Loose = { walls?: readonly FixedWall[]; props?: readonly RefereeProp[] };
const loose = (sim: Simulation<unknown>): Loose => sim.world as Loose;

// =============================================================================================
// Kits
// =============================================================================================

/** The kit under Node: it has no canvas, so there are no pictures. */
const NO_CANVAS: Kit = { picture: () => null, anisotropy: 1 };

interface Drawn {
  width: number;
  height: number;
  /** every text that was written on it, and the ink of each */
  texts: string[];
  inks: string[];
  picture: Texture;
}

/**
 * A kit that has no canvas either but gives pictures all the same: it lets the painter paint on
 * a context that keeps what is set on it, answers any call with nothing, and writes down the
 * texts and the ink of each. So the lettering can be looked at under Node.
 */
function writingKit(): { kit: Kit; drawn: Drawn[] } {
  const drawn: Drawn[] = [];
  const kit: Kit = {
    anisotropy: 4,
    picture(width, height, draw) {
      const texts: string[] = [];
      const inks: string[] = [];
      const kept: Record<string | symbol, unknown> = {};
      const ctx = new Proxy(kept, {
        get(target, key) {
          if (key in target) return target[key];
          if (key === 'measureText') return (text: string) => ({ width: text.length * 6 });
          if (key === 'fillText') return (text: string) => void (texts.push(text), inks.push(String(target.fillStyle)));
          return () => ({ addColorStop: () => undefined });
        },
        set(target, key, value) {
          target[key] = value;
          return true;
        },
      });
      draw(ctx as unknown as CanvasRenderingContext2D);
      const picture = new Texture();
      drawn.push({ width, height, texts, inks, picture });
      return picture;
    },
  };
  return { kit, drawn };
}

// =============================================================================================
// Measuring an object against the box of its thing
// =============================================================================================

/** What the picture must show of a world: the name of each object, and the box its thing has in the physics. */
interface Thing {
  name: string;
  box: OBB;
  z: number;
  h: number;
}

function thingsOf(sim: Simulation<unknown>): Thing[] {
  const world = sim.world;
  return [
    ...world.bodies.map((b: Body) => ({ name: `body:${b.id}`, box: { x: b.x, y: b.y, w: b.w, l: b.l, angle: b.angle }, z: b.z, h: b.h })),
    ...(world.walls ?? []).map((w) => ({ name: `wall:${w.id}`, box: { x: w.x, y: w.y, w: w.w, l: w.l, angle: w.angle }, z: 0, h: w.h })),
    // (a prop that rides on the robot is placed as the view from above and the colour sensor place it: propBox)
    ...(world.props ?? []).map((p) => ({ name: `prop:${p.id}`, box: propBox(p, world.robot.pose), z: p.z, h: p.h })),
  ];
}

const objectOf = (model: ThingsModel, name: string): Mesh | undefined => model.root.children.find((o) => o.name === name) as Mesh | undefined;

interface Reach {
  right: [number, number];
  forward: [number, number];
  height: [number, number];
}

/**
 * How far an object reaches in the frame of a box: to its right, ahead of it, and above the mat.
 * The 3D picture has X = x of the mat, Y = the height, Z = y of the mat (./space.ts), so a point
 * of the picture is read back as a point of the mat and handed to the engine's own arithmetic.
 */
function reachOf(model: ThingsModel, object: Mesh, box: OBB): Reach {
  model.root.updateMatrixWorld(true);
  const reach: Reach = { right: [Infinity, -Infinity], forward: [Infinity, -Infinity], height: [Infinity, -Infinity] };
  const stretch = (range: [number, number], v: number): void => {
    range[0] = Math.min(range[0], v);
    range[1] = Math.max(range[1], v);
  };
  const position = object.geometry.getAttribute('position');
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(object.matrixWorld);
    const local = worldToLocal({ x: box.x, y: box.y, heading: box.angle }, { x: point.x, y: point.z });
    stretch(reach.right, local.right);
    stretch(reach.forward, local.forward);
    stretch(reach.height, point.y);
  }
  return reach;
}

/** The box may be missed by this much, mm. */
const EPS = 0.5;

/** Every thing of the world has exactly one object, the object fills the box of its thing and nowhere leaves it - and there is no object more. */
function assertFits(sim: Simulation<unknown>, model: ThingsModel, when: string): void {
  const things = thingsOf(sim);
  for (const thing of things) {
    const what = `${sim.game.id}, ${when}: ${thing.name}`;
    assert.equal(model.root.children.filter((o) => o.name === thing.name).length, 1, `${what} has one object`);
    const reach = reachOf(model, objectOf(model, thing.name) as Mesh, thing.box);
    const { w, l } = thing.box;
    const inside = (range: [number, number], low: number, high: number, side: string): void => {
      assert.ok(range[0] >= low - EPS && range[1] <= high + EPS, `${what} stays inside its box ${side}: ${range[0]} .. ${range[1]} in ${low} .. ${high}`);
      assert.ok(range[0] <= low + EPS && range[1] >= high - EPS, `${what} reaches the faces of its box ${side}: ${range[0]} .. ${range[1]} of ${low} .. ${high}`);
    };
    inside(reach.right, -w / 2, w / 2, 'across');
    inside(reach.forward, -l / 2, l / 2, 'along');
    inside(reach.height, thing.z, thing.z + thing.h, 'in height');
  }
  assert.equal(model.root.children.length, things.length, `${sim.game.id}, ${when}: one object per thing and none more`);
}

// =============================================================================================
// Counting what is made, moved and disposed of
// =============================================================================================

interface Made {
  geometries: number;
  materials: number;
  pictures: number;
  objects: number;
}
const NOTHING: Made = { geometries: 0, materials: 0, pictures: 0, objects: 0 };

/** three.js numbers every geometry, material, texture and object it makes, each sort on its own: the number of a new one says how many there were before it. */
const numbers = (): Made => ({ geometries: new BufferGeometry().id, materials: new Material().id, pictures: new Texture().id, objects: new Object3D().id });

/** What `act` makes. */
function madeBy(act: () => void): Made {
  const before = numbers();
  act();
  const after = numbers();
  return {
    geometries: after.geometries - before.geometries - 1,
    materials: after.materials - before.materials - 1,
    pictures: after.pictures - before.pictures - 1,
    objects: after.objects - before.objects - 1,
  };
}

/** How many objects `act` puts somewhere (an object of the model is placed by hand, and its place is worked out once per move). */
function movedBy(act: () => void): number {
  const original = Object3D.prototype.updateMatrix;
  let moves = 0;
  Object3D.prototype.updateMatrix = function (this: Object3D): void {
    moves++;
    original.call(this);
  };
  try {
    act();
  } finally {
    Object3D.prototype.updateMatrix = original;
  }
  return moves;
}

type Kept = BufferGeometry | Material | Texture;

/** Everything the objects of a model use right now. */
function stockOf(model: ThingsModel, into: Set<Kept> = new Set()): Set<Kept> {
  for (const child of model.root.children) {
    const mesh = child as Mesh;
    into.add(mesh.geometry);
    for (const material of [mesh.material].flat()) {
      into.add(material);
      const map = (material as MeshStandardMaterial).map;
      if (map) into.add(map);
    }
  }
  return into;
}

/** Writes down which of these are disposed of from now on, and how often. */
function watch(stock: Iterable<Kept>, disposed: Map<Kept, number> = new Map()): Map<Kept, number> {
  for (const item of stock) {
    if (disposed.has(item)) continue;
    disposed.set(item, 0);
    (item as BufferGeometry).addEventListener('dispose', () => disposed.set(item, (disposed.get(item) ?? 0) + 1));
  }
  return disposed;
}

/** What is no longer used was disposed of once, and what is still used was not. */
function assertNothingLeftBehind(model: ThingsModel, disposed: Map<Kept, number>, when: string): void {
  const still = stockOf(model);
  let gone = 0;
  for (const [item, times] of disposed) {
    assert.equal(times, still.has(item) ? 0 : 1, `${when}: ${item.type} ${still.has(item) ? 'is still used and was not' : 'is used no more and was'} disposed of`);
    if (!still.has(item)) gone++;
  }
  assert.ok(gone > 0, `${when}: something went`);
}

const trianglesOf = (model: ThingsModel): number => model.root.children.reduce((sum, o) => sum + ((o as Mesh).geometry.getIndex()?.count ?? 0) / 3, 0);

/** A camera that stands low, south of the mat (outside it), and one that looks straight down from high above its middle. */
const lowSouthOf = (sim: Simulation<unknown>): [number, number, number] => [sim.game.mat.width / 2 + 77, 320, sim.game.mat.height + 600];
const highAbove = (sim: Simulation<unknown>): [number, number, number] => [sim.game.mat.width / 2, 6000, sim.game.mat.height / 2];

/**
 * The three looks of a tall wall: all of one material (a wall), or its foot, its face and the line
 * of its top each of its own - the face a breath of colour (a pane) or nothing one sees (a frame).
 */
type Look = 'wall' | 'pane' | 'frame';
function lookOf(model: ThingsModel, wall: FixedWall): Look {
  const material = (objectOf(model, `wall:${wall.id}`) as Mesh).material;
  if (!Array.isArray(material)) return 'wall';
  return material[1].colorWrite ? 'pane' : 'frame';
}
const isPane = (model: ThingsModel, wall: FixedWall): boolean => lookOf(model, wall) !== 'wall';

/** From where to where above its base (mm) the part of a shape reaches that is painted with its k-th material. */
function heightsOf(mesh: Mesh, k: number): [number, number] {
  const index = mesh.geometry.getIndex();
  const position = mesh.geometry.getAttribute('position');
  const range: [number, number] = [Infinity, -Infinity];
  for (const group of mesh.geometry.groups) {
    if (group.materialIndex !== k || !index) continue;
    for (let i = group.start; i < group.start + group.count; i++) {
      const y = position.getY(index.getX(i));
      range[0] = Math.min(range[0], y);
      range[1] = Math.max(range[1], y);
    }
  }
  return range;
}

/** Where a camera stands that looks at `at` from `distance` mm away, `round` degrees round it (0 = from the lower edge of the mat, 90 = from its right edge) and `tilt` degrees above the table. */
function eyeRound(at: readonly [number, number, number], round: number, tilt: number, distance: number): [number, number, number] {
  const flat = distance * Math.cos((tilt * Math.PI) / 180);
  return [at[0] + flat * Math.sin((round * Math.PI) / 180), at[1] + distance * Math.sin((tilt * Math.PI) / 180), at[2] + flat * Math.cos((round * Math.PI) / 180)];
}

// =============================================================================================
// One object per thing, inside its box
// =============================================================================================

test('on each of the eight fields every body, wall and prop has its object, inside its own box from its base to its top', () => {
  let bodies = 0;
  let walls = 0;
  let tallWalls = 0;
  let onRobot = 0;
  let onMat = 0;
  let stacked = 0;
  for (const f of FIELDS) {
    const sim = matchOn(f);
    const model = createThingsModel(NO_CANVAS);
    model.sync(sim);
    assertFits(sim, model, 'at the start');
    // (a field must stay light: the whole picture is drawn sixty times a second on a school laptop)
    assert.ok(trianglesOf(model) < 40000, `${f.game.id}: ${trianglesOf(model)} triangles`);
    for (const child of model.root.children) {
      const mesh = child as Mesh;
      assert.equal(mesh.isMesh, true);
      assert.equal(mesh.receiveShadow, true, `${f.game.id}: ${mesh.name} takes shadows`);
    }
    bodies += sim.world.bodies.length;
    walls += sim.world.walls?.length ?? 0;
    tallWalls += (sim.world.walls ?? []).filter((w) => w.h > SEE_THROUGH_FROM).length;
    onRobot += (sim.world.props ?? []).filter((p) => p.frame === 'robot').length;
    onMat += (sim.world.props ?? []).filter((p) => p.frame === 'mat').length;
    stacked += sim.world.bodies.filter((b) => b.z > 0).length;
    model.dispose();
  }
  // (so that this test cannot pass on empty fields: the eight fields have all of these)
  assert.equal(FIELDS.length, 8);
  assert.ok(bodies > 60 && walls > 10 && tallWalls > 10 && onRobot >= 1 && onMat >= 5 && stacked >= 9, `${bodies} bodies, ${walls} walls (${tallWalls} tall), ${onRobot} + ${onMat} props, ${stacked} things on others`);
});

test('things that are turned, lifted or carried by a turned robot are still inside their boxes', () => {
  // ---- bodies by hand: turned, and held above the mat
  const rescue = matchOn(FIRE_RESCUE);
  const model = createThingsModel(NO_CANVAS);
  model.sync(rescue);
  rescue.world.bodies.forEach((body, i) => {
    body.angle = 0.3 + i * 0.41;
    body.z = i % 3 === 0 ? 105 : body.z;
    body.x += 13 * i;
  });
  model.sync(rescue);
  assertFits(rescue, model, 'turned and lifted');
  model.dispose();

  // ---- the Team Box on the robot and the card held in front of it, the robot standing askew
  const locker = matchOn(LOCKER_ROOM);
  const second = createThingsModel(NO_CANVAS);
  loose(locker).props = [teamBoxProp(), cardProp('green')];
  locker.world.robot.pose.x = 700;
  locker.world.robot.pose.y = 520;
  locker.world.robot.pose.heading = 0.7;
  second.sync(locker);
  assert.ok(objectOf(second, `prop:${PROP_TEAM_BOX}`) && objectOf(second, `prop:${PROP_CARD}`));
  assertFits(locker, second, 'the robot askew, the card shown');
  // glass throws no shadow (the robot under it would stand in the dark); the card does
  assert.equal((objectOf(second, `prop:${PROP_TEAM_BOX}`) as Mesh).castShadow, false);
  assert.equal((objectOf(second, `prop:${PROP_CARD}`) as Mesh).castShadow, true);
  // and the glass is see-through and cuts nothing out of what is behind it
  const glass = [(objectOf(second, `prop:${PROP_TEAM_BOX}`) as Mesh).material].flat();
  assert.ok(glass.some((m) => m.transparent && !m.depthWrite && m.opacity < 1), 'the Team Box has glass');
  assert.ok(glass.some((m) => !m.transparent), 'and a firm frame');
  second.dispose();
});

test('during a match the things follow the world, and nothing is made', () => {
  const sim = matchOn(LOCKER_ROOM, function* (io) {
    yield* drive(io, 160);
    yield* turn(io, 70);
    yield* drive(io, 90);
  });
  const model = createThingsModel(NO_CANVAS);
  model.sync(sim);
  const box = objectOf(model, `prop:${PROP_TEAM_BOX}`) as Mesh;
  assert.ok(box, 'the Team Box is on the robot from the start');
  const before = box.matrix.clone();
  const start = { ...sim.world.robot.pose };
  sim.start();
  for (let tick = 0; tick < 600; tick++) {
    sim.step(1);
    sim.drainEvents();
    // (the engine hands out its list of props again at every tick: that alone must make nothing)
    assert.deepEqual(madeBy(() => model.sync(sim)), NOTHING, `tick ${tick}`);
    if (tick % 60 === 0) assertFits(sim, model, `tick ${tick}`);
  }
  const pose = sim.world.robot.pose;
  assert.ok(Math.hypot(pose.x - start.x, pose.y - start.y) > 100 && Math.abs(pose.heading - start.heading) > 0.5, 'the robot drove and turned');
  assertFits(sim, model, 'after the drive');
  assert.equal(objectOf(model, `prop:${PROP_TEAM_BOX}`), box, 'the very same object rode along');
  assert.equal(box.matrix.equals(before), false);
});

// =============================================================================================
// A sync in which nothing appeared or went
// =============================================================================================

test('a sync in which nothing appeared or went makes nothing and moves only what has moved', () => {
  for (const f of FIELDS) {
    const sim = matchOn(f);
    const model = createThingsModel(NO_CANVAS);
    const first = madeBy(() => model.sync(sim));
    assert.ok(first.geometries > 0 && first.materials > 0 && first.objects === thingsOf(sim).length, `${f.game.id}: the first sync makes the things`);
    // things that look the same share what they are made of
    assert.ok(first.geometries < first.objects || first.objects < 5, `${f.game.id}: ${first.geometries} geometries for ${first.objects} things`);

    // ---- nothing happened
    assert.deepEqual(madeBy(() => model.sync(sim)), NOTHING, `${f.game.id}: a second sync`);
    assert.equal(movedBy(() => model.sync(sim)), 0, `${f.game.id}: nothing moved, nothing is placed again`);

    // ---- one body moved, turned and was lifted
    const body = sim.world.bodies[sim.world.bodies.length - 1];
    const object = objectOf(model, `body:${body.id}`) as Mesh;
    const others = model.root.children.filter((o) => o !== object).map((o) => ({ o, matrix: o.matrix.clone() }));
    const was = object.matrix.clone();
    const stock = stockOf(model);
    body.x += 37;
    body.y -= 12;
    body.z += 41;
    body.angle += 0.4;
    assert.equal(
      movedBy(() => assert.deepEqual(madeBy(() => model.sync(sim)), NOTHING, `${f.game.id}: a body moved`)),
      1,
      `${f.game.id}: only the body that moved is placed again`,
    );
    assert.equal(objectOf(model, `body:${body.id}`), object, 'it is the same object');
    assert.equal(object.matrix.equals(was), false, 'and it has moved');
    for (const { o, matrix } of others) assert.ok(o.matrix.equals(matrix), `${f.game.id}: ${o.name} stayed`);
    assert.deepEqual(stockOf(model), stock, 'made of the same things');
    assertFits(sim, model, 'after the move');

    // ---- each of the four numbers alone is noticed
    for (const change of [() => (body.x -= 5), () => (body.y += 5), () => (body.z += 5), () => (body.angle -= 0.2)]) {
      change();
      assert.equal(movedBy(() => model.sync(sim)), 1);
      assertFits(sim, model, 'after one number changed');
    }
    model.dispose();
  }
});

// =============================================================================================
// Things that go, simulations that are replaced
// =============================================================================================

test('a body that leaves the field loses its object, and what only it used is disposed of', () => {
  const sim = matchOn(FIRE_RESCUE);
  const model = createThingsModel(NO_CANVAS);
  model.sync(sim);
  const disposed = watch(stockOf(model));
  const people = sim.world.bodies.filter((b) => b.kind === KIND_PERSON);
  assert.equal(people.length, 4);
  const shape = (objectOf(model, `body:${people[0].id}`) as Mesh).geometry;
  for (const person of people) assert.equal((objectOf(model, `body:${person.id}`) as Mesh).geometry, shape, 'the four people share one shape');

  // ---- one person is taken off the field (the referee does that: the engine takes it out of the list)
  sim.world.bodies.splice(sim.world.bodies.indexOf(people[0]), 1);
  const made = madeBy(() => model.sync(sim));
  assert.deepEqual(made, NOTHING, 'taking a thing away makes nothing');
  assert.equal(objectOf(model, `body:${people[0].id}`), undefined);
  assert.equal(disposed.get(shape), 0, 'three people still use the shape');
  assertFits(sim, model, 'one person gone');

  // ---- the other three go, and a body comes back in the same sync as another goes
  const tower = sim.world.bodies.find((b) => b.platform) as Body;
  sim.world.bodies.splice(0, sim.world.bodies.length, ...sim.world.bodies.filter((b) => b.kind !== KIND_PERSON && b !== tower), people[0]);
  model.sync(sim);
  assert.equal(objectOf(model, `body:${tower.id}`), undefined, 'a body that went while another came is noticed');
  assert.ok(objectOf(model, `body:${people[0].id}`), 'and the one that came back has its object again');
  assertFits(sim, model, 'one came, others went');
  sim.world.bodies.splice(sim.world.bodies.indexOf(people[0]), 1);
  model.sync(sim);
  assert.equal(disposed.get(shape), 1, 'nobody uses the shape of a person any more');
  assertNothingLeftBehind(model, disposed, 'the people gone');

  // ---- an empty field
  sim.world.bodies.length = 0;
  model.sync(sim);
  assert.equal(model.root.children.length, 0);
  for (const [item, times] of disposed) assert.equal(times, 1, `${item.type} disposed of once`);
});

test('a body that changes its look gets a new object under the same name', () => {
  const sim = matchOn(WAREHOUSE);
  const model = createThingsModel(NO_CANVAS);
  model.sync(sim);
  const body = sim.world.bodies[0];
  for (const change of [() => (body.fill = '#123456'), () => (body.h += 10), () => (body.w += 4), () => (body.l += 4), () => (body.kind = 'thing'), () => (body.grippable = !body.grippable), () => (body.platform = !body.platform)]) {
    const object = objectOf(model, `body:${body.id}`);
    const disposed = watch(stockOf(model));
    change();
    model.sync(sim);
    assert.notEqual(objectOf(model, `body:${body.id}`), object);
    assertFits(sim, model, 'after a change of look');
    for (const [item, times] of disposed) assert.equal(times, stockOf(model).has(item) ? 0 : 1, `${item.type} of the old look`);
  }
});

test('a new simulation object with the same things keeps the very same objects', () => {
  for (const f of FIELDS) {
    const first = matchOn(f);
    const model = createThingsModel(NO_CANVAS);
    model.sync(first);
    const objects = [...model.root.children];
    const stock = stockOf(model);
    // the first match moved its things; Reset makes a new simulation, a new world, new lists
    for (const body of first.world.bodies) {
      body.x += 50;
      body.angle += 1;
    }
    model.sync(first);
    const second = matchOn(f);
    assert.notEqual(second.world, first.world);
    assert.deepEqual(madeBy(() => model.sync(second)), NOTHING, `${f.game.id}: a new simulation with the same things`);
    assert.deepEqual([...model.root.children], objects, `${f.game.id}: the same objects`);
    assert.deepEqual(stockOf(model), stock);
    assertFits(second, model, 'after Reset');
    model.dispose();
  }
});

test('another setup or another game replaces what was there and leaves nothing behind', () => {
  const model = createThingsModel(NO_CANVAS);
  const disposed = new Map<Kept, number>();
  const fresh = (sim: Simulation<unknown>): number => {
    const other = createThingsModel(NO_CANVAS);
    other.sync(sim);
    const size = stockOf(other).size;
    other.dispose();
    return size;
  };
  // (the junior game with its first setup, then with another draw of the buckets, then other games, and back)
  for (const f of [JUNIOR, JUNIOR_DRAW, FIRE_CHIEF, LOCKER_ROOM, FIRE_FIGHTER, LOGISTIQUE, JUNIOR]) {
    const sim = matchOn(f);
    model.sync(sim);
    assertFits(sim, model, 'after the game before it');
    // what the things before used and these do not is gone, and the model holds what a new model would
    const still = stockOf(model);
    for (const [item, times] of disposed) assert.equal(times, still.has(item) ? 0 : 1, `${f.game.id}: ${item.type}`);
    assert.equal(still.size, fresh(sim), `${f.game.id}: as much as a new model holds`);
    for (const item of disposed.keys()) if (!still.has(item)) disposed.delete(item);
    watch(still, disposed);
  }
});

// =============================================================================================
// Walls
// =============================================================================================

test('a wall that goes takes its object with it; a field without walls has none', () => {
  const sim = matchOn(LOCKER_ROOM);
  const walls = sim.world.walls ?? [];
  assert.ok(walls.length >= 1, 'the Locker Room has its gate');
  const model = createThingsModel(NO_CANVAS);
  model.sync(sim);
  const disposed = watch(stockOf(model));
  const gate = objectOf(model, `wall:${walls[0].id}`) as Mesh;
  assert.equal(gate.castShadow, true);
  // the engine makes a new list when a wall is taken away
  loose(sim).walls = walls.slice(1);
  assert.deepEqual(madeBy(() => model.sync(sim)), NOTHING);
  assert.equal(objectOf(model, `wall:${walls[0].id}`), undefined);
  assert.equal(disposed.get(gate.geometry), 1, 'its shape is disposed of');
  assertFits(sim, model, 'the gate gone');
  // and it comes back at Reset
  const again = matchOn(LOCKER_ROOM);
  model.sync(again);
  assertFits(again, model, 'after Reset');
  // no list at all
  loose(again).walls = undefined;
  model.sync(again);
  assert.equal(model.root.children.filter((o) => o.name.startsWith('wall:')).length, 0);
  assertFits(again, model, 'no walls');
});

test('a tall wall is a see-through pane for a camera it hides the mat from, and a wall for every other', () => {
  const sim = matchOn(FIRE_CHIEF);
  const mat = sim.game.mat;
  const walls = sim.world.walls ?? [];
  assert.ok(walls.length > 4 && walls.every((w) => w.h > SEE_THROUGH_FROM), 'the maze of Fire Chief: every wall is tall');
  const model = createThingsModel(NO_CANVAS);
  model.sync(sim);
  const solid = (objectOf(model, `wall:${walls[0].id}`) as Mesh).material as Material;
  for (const wall of walls) assert.equal(lookOf(model, wall), 'wall', 'no camera yet: walls');
  for (const wall of walls) assert.equal((objectOf(model, `wall:${wall.id}`) as Mesh).material, solid, 'all walls of one colour share one material');

  // the four walls round the field: the ones whose middle lies on an edge of the mat
  const onEdge = (wall: FixedWall): boolean => Math.min(wall.x, wall.y, mat.width - wall.x, mat.height - wall.y) < 5;
  const south = walls.find((w) => mat.height - w.y < 5) as FixedWall;
  const north = walls.find((w) => w.y < 5) as FixedWall;
  const west = walls.find((w) => w.x < 5) as FixedWall;
  const east = walls.find((w) => mat.width - w.x < 5) as FixedWall;
  assert.ok(south && north && west && east);
  const inner = walls.filter((w) => !onEdge(w));
  // (an inner wall runs east-west when it is long across the mat)
  const acrossMat = (wall: FixedWall): boolean => {
    const ahead = Math.abs(Math.cos(wall.angle)) > 0.5;
    return ahead ? wall.w > wall.l : wall.l > wall.w;
  };
  assert.ok(inner.some(acrossMat) && inner.some((w) => !acrossMat(w)));
  // (the robot stands in the south, in front of all of them: none of them stands in front of it)
  for (const wall of inner.filter(acrossMat)) assert.ok(wall.y < sim.world.robot.pose.y - 200);

  // ---- from low in the south, outside the field
  const eye = lowSouthOf(sim);
  model.seeOverWalls(eye);
  assert.equal(isPane(model, south), true, 'the near outer wall would hide the whole field');
  assert.equal(isPane(model, north), false, 'the far outer wall hides nothing of the mat');
  assert.equal(isPane(model, west), false, 'nor does an outer wall seen from inside');
  assert.equal(isPane(model, east), false);
  for (const wall of inner.filter(acrossMat)) assert.equal(lookOf(model, wall), 'pane', `${wall.id} stands across the view`);

  // ---- a pane: two lines of wood, its foot on the mat and its top, and between them a breath of its colour
  const across = inner.find(acrossMat) as FixedWall;
  const pane = objectOf(model, `wall:${across.id}`) as Mesh;
  const look = pane.material as Material[];
  assert.equal(look.length, 3);
  assert.equal(pane.geometry.groups.length, 3);
  assert.equal(look[0], solid, 'its foot is of the wood of the wall');
  const [foot, face, top] = [heightsOf(pane, 0), heightsOf(pane, 1), heightsOf(pane, 2)];
  assert.ok(foot[0] === 0 && foot[1] >= 2 && foot[1] <= 5, `its foot is a line on the mat: ${foot}`);
  assert.ok(top[1] === across.h && top[1] - top[0] >= 2 && top[1] - top[0] <= 4, `its top is a line of a few millimetres, not a band: ${top}`);
  assert.deepEqual(face, [foot[1], top[0]], 'and its face is all that is between them');
  assert.ok(look[1].transparent && !look[1].depthWrite, 'the face is see-through, and it cuts nothing out of what is behind it');
  assert.ok(look[1].opacity >= 0.08 && look[1].opacity <= 0.12, `a breath of colour: the white mat behind it stays white (${look[1].opacity})`);
  assert.equal(pane.castShadow, true);
  assert.ok(look.every((m) => m.visible), 'every part of it throws its shadow');
  assertFits(sim, model, 'with panes');

  // ---- the line of its top is of wood where it is far from the eye, and fades out near the eye
  const line = look[2] as MeshStandardMaterial;
  assert.notEqual(line, solid);
  assert.ok(line.color.equals((solid as MeshStandardMaterial).color) && line.opacity === 1 && line.depthWrite, 'far from the eye it is as firm as the wall');
  const program = { fragmentShader: ShaderLib.standard.fragmentShader };
  line.onBeforeCompile(program as never, undefined as never);
  assert.equal(program.fragmentShader, fadingNearTheEye(ShaderLib.standard.fragmentShader));
  assert.notEqual(program.fragmentShader, ShaderLib.standard.fragmentShader, 'the program of three.js still has the place where the fading is written in');
  const fade = /smoothstep\( ([\d.]+), ([\d.]+), length\( vViewPosition \) \);\s*if \( diffuseColor\.a < [\d.]+ \) discard;\s*#include <opaque_fragment>/.exec(program.fragmentShader);
  assert.ok(fade, 'by how far the point is from the eye, before the colour is written; where nothing is left of it, nothing is written');
  // (a line of 3 mm is 3 degrees high from 60 mm away: it must be gone before it is a bar, and whole before it is too far to matter)
  assert.ok(Number(fade[1]) >= 30 && Number(fade[1]) <= 80 && Number(fade[2]) >= Number(fade[1]) + 60 && Number(fade[2]) <= 250, `gone at ${fade[1]} mm, whole at ${fade[2]} mm`);
  assert.ok(line.transparent, 'so it is drawn with what is see-through');

  // ---- from the north the two outer walls change their parts
  model.seeOverWalls([eye[0], eye[1], -600]);
  assert.equal(lookOf(model, north), 'pane');
  assert.equal(lookOf(model, south), 'wall');

  // ---- from high above nothing is hidden: all walls
  model.seeOverWalls(highAbove(sim));
  for (const wall of walls) assert.equal(lookOf(model, wall), 'wall', `${wall.id} from above`);

  // ---- from below the top of the walls (a camera on the mat): what has mat behind it is seen through
  model.seeOverWalls([mat.width / 2 + 77, 100, mat.height + 600]);
  assert.equal(isPane(model, south), true);
  assert.equal(isPane(model, north), false);
  model.seeOverWalls([mat.width / 2 + 77, 100, -600]);
  assert.equal(lookOf(model, north), 'frame', 'and from so low, it stands in front of the robot, far behind it as the robot is');

  // ---- a camera that rests at the limit does not make a wall flicker: 45 mm hidden to become a pane, 30 to be a wall again
  const half = Math.min(north.w, north.l) / 2;
  /** an eye from which the north wall hides `hidden` mm of the mat: 400 mm above its top (not near it), and as far in front of it as that asks for */
  const hiding = (hidden: number): [number, number, number] => [mat.width / 2, north.h + 400, north.y - half - (hidden * 400) / north.h];
  model.seeOverWalls(highAbove(sim));
  model.seeOverWalls(hiding(40));
  assert.equal(lookOf(model, north), 'wall', '40 mm from a wall: a wall');
  model.seeOverWalls(hiding(50));
  assert.equal(lookOf(model, north), 'pane', '50 mm: a pane');
  model.seeOverWalls(hiding(40));
  assert.equal(lookOf(model, north), 'pane', '40 mm from a pane: a pane');
  model.seeOverWalls(hiding(25));
  assert.equal(lookOf(model, north), 'wall', '25 mm: a wall again');

  // ---- it is called at every picture in which the camera moved: it makes nothing
  assert.deepEqual(
    madeBy(() => {
      for (let i = 0; i < 50; i++) model.seeOverWalls(i % 2 ? eye : highAbove(sim));
    }),
    NOTHING,
  );

  // ---- the camera is remembered: walls that come later (Reset, a first sync) are looked at from where it is
  model.seeOverWalls(eye);
  const again = matchOn(FIRE_CHIEF);
  assert.deepEqual(madeBy(() => model.sync(again)), NOTHING);
  assert.equal(isPane(model, south), true);
  const late = createThingsModel(NO_CANVAS);
  late.seeOverWalls(eye);
  late.sync(sim);
  assert.equal(isPane(late, south), true, 'told before the first sync');
  assert.equal(isPane(late, north), false);
  late.dispose();
  model.dispose();
});

test('a pane the eye is very near to has no face: of a wall next to the camera only its two lines are left', () => {
  const sim = matchOn(FIRE_CHIEF);
  const mat = sim.game.mat;
  const walls = sim.world.walls ?? [];
  const model = createThingsModel(NO_CANVAS);
  model.sync(sim);
  // a wall in the north of the maze, far from the robot: its middle, and the direction across it
  const wall = walls.find((w) => w.id === 'wall:C1-C2') as FixedWall;
  assert.ok(wall && wall.w > wall.l && wall.y < 400 && sim.world.robot.pose.y > 1200, 'a wall that runs east-west, and the robot far south of it');
  const half = wall.l / 2;
  /** an eye `away` mm in front of the face of the wall (south of it), `height` mm above the mat */
  const from = (away: number, height: number): [number, number, number] => [wall.x, height, wall.y + half + away];

  // ---- as high as the camera that stands close to the robot: just above the top of the wall
  const high = wall.h + 4;
  model.seeOverWalls(from(600, high));
  assert.equal(lookOf(model, wall), 'pane', 'two cells away: a pane');
  model.seeOverWalls(from(150, high));
  assert.equal(lookOf(model, wall), 'frame', 'half a cell away: its face would lie over half of the picture');
  // a frame: the foot and the line of the top as a pane has them, and a face that is not seen
  const frame = objectOf(model, `wall:${wall.id}`) as Mesh;
  const look = frame.material as Material[];
  model.seeOverWalls(from(600, high));
  const pane = (objectOf(model, `wall:${wall.id}`) as Mesh).material as Material[];
  assert.deepEqual([look[0], look[2]], [pane[0], pane[2]]);
  assert.ok(!look[1].colorWrite && !look[1].depthWrite, 'the face writes no colour, and it cuts nothing out of what is behind it');
  assert.ok(frame.castShadow && look[1].visible, 'and still it throws the shadow of the wall (a material that is switched off would throw none)');
  assertFits(sim, model, 'with a frame');

  // ---- the limit: nearer than 250 mm to lose its face, further than 290 mm to have it again
  for (const [away, look] of [[300, 'pane'], [260, 'pane'], [240, 'frame'], [270, 'frame'], [300, 'pane'], [270, 'pane'], [5, 'frame'], [0, 'frame'], [-half, 'frame']] as const) {
    model.seeOverWalls(from(away, high));
    assert.equal(lookOf(model, wall), look, `${away} mm in front of it`);
  }
  // (through the wall and out on its other side: the mat is behind it from there too)
  model.seeOverWalls([wall.x, high, wall.y - half - 100]);
  assert.equal(lookOf(model, wall), 'frame', 'on its other side');
  // beside its end, the distance is counted from the end
  model.seeOverWalls([wall.x + wall.w / 2 + 200, high, wall.y + half + 100]);
  assert.equal(lookOf(model, wall), 'frame', '224 mm from its end');
  model.seeOverWalls([wall.x + wall.w / 2 + 300, high, wall.y + half + 100]);
  assert.equal(lookOf(model, wall), 'pane', '316 mm from its end');

  // ---- an eye that is lower than its top cannot look over it: it loses its face from further away
  model.seeOverWalls(from(600, 80));
  assert.equal(lookOf(model, wall), 'pane');
  for (const [away, look] of [[440, 'pane'], [400, 'frame'], [440, 'frame'], [480, 'pane'], [440, 'pane']] as const) {
    model.seeOverWalls(from(away, 80));
    assert.equal(lookOf(model, wall), look, `${away} mm in front of it, lower than its top`);
  }

  // ---- far above it, an eye is not near it, however little it stands to its side: the rule of what it hides holds
  model.seeOverWalls(from(60, wall.h + 400));
  assert.equal(lookOf(model, wall), 'wall', '400 mm above its top, it hides 22 mm of the mat');
  model.seeOverWalls(from(200, wall.h + 400));
  assert.equal(lookOf(model, wall), 'pane', 'and 75 mm from further to its side');
  // ... but near above it, it is a frame also where it would hide little: seen from so near, a strip of wood fills the picture
  model.seeOverWalls(from(20, wall.h + 100));
  assert.equal(lookOf(model, wall), 'frame', '100 mm above its top, 20 mm in front of it');

  // ---- an outer wall seen from inside the field has no mat behind it: it stays a wall, however near the eye is
  const south = walls.find((w) => mat.height - w.y < 5) as FixedWall;
  model.seeOverWalls([300, high, mat.height - 40]);
  assert.equal(lookOf(model, south), 'wall');
  model.seeOverWalls([300, high, mat.height + 40]);
  assert.equal(lookOf(model, south), 'frame', 'and from outside, next to it, it is a frame');

  // ---- nothing is made by all this
  assert.deepEqual(
    madeBy(() => {
      for (let i = 0; i < 50; i++) model.seeOverWalls(from(i % 2 ? 150 : 600, high));
    }),
    NOTHING,
  );
  model.dispose();
});

test('a pane that stands in front of the robot has no face, wherever the camera is - and has it again when the robot has gone', () => {
  const sim = matchOn(FIRE_CHIEF);
  const mat = sim.game.mat;
  const walls = sim.world.walls ?? [];
  const pose = sim.world.robot.pose;
  const south = walls.find((w) => mat.height - w.y < 5) as FixedWall;
  const west = walls.find((w) => w.id === 'wall:B5-C5') as FixedWall;
  const east = walls.find((w) => w.id === 'wall:C5-D5') as FixedWall;
  assert.ok(west && east && west.x < pose.x && pose.x < east.x && Math.abs(west.y - pose.y) < 5, 'the robot starts between two walls, the outer wall behind it');
  const model = createThingsModel(NO_CANVAS);
  model.sync(sim);

  // ---- far away and high: the camera that shows the whole mat, from the south, the west and the east
  const far = (round: number): [number, number, number] => eyeRound([mat.width / 2, 0, mat.height / 2], round, 45, 3200);
  model.seeOverWalls(far(0));
  assert.equal(lookOf(model, south), 'frame', 'from the south the outer wall stands in front of the robot');
  assert.deepEqual([lookOf(model, west), lookOf(model, east)], ['wall', 'wall'], 'the walls beside the robot do not: seen along their length they hide nothing');
  model.seeOverWalls(far(-90));
  assert.deepEqual([lookOf(model, west), lookOf(model, east)], ['frame', 'pane'], 'from the west, the wall on its west side does');
  model.seeOverWalls(far(90));
  assert.deepEqual([lookOf(model, west), lookOf(model, east)], ['pane', 'frame']);

  // ---- the robot drives away to the north: at the next sync the walls it has left have their faces again
  const still = far(-90);
  model.seeOverWalls(still);
  assert.equal(lookOf(model, west), 'frame');
  pose.y -= 600;
  assert.deepEqual(madeBy(() => model.sync(sim)), NOTHING);
  assert.equal(lookOf(model, west), 'pane', 'the camera did not move, the robot did');
  pose.y += 600;
  model.sync(sim);
  assert.equal(lookOf(model, west), 'frame');

  // ---- a robot that rests at the limit does not make the wall flicker: 15 mm of floor round the robot to lose its face, 45 mm to have it again
  // (an eye 600 mm in front of the wall and 600 mm above its top: of the floor behind the wall it hides a strip a quarter as deep as the eye is far from the far face)
  const over: [number, number, number] = [west.x - west.w / 2 - 600, west.h + 600, west.y];
  const hidden = ((600 + west.w) * west.h) / 600;
  /** the robot behind the wall, facing up the mat, with `gap` mm of floor that is seen between what the wall hides and its side */
  const standing = (gap: number): void => {
    pose.x = west.x + west.w / 2 + hidden + gap + sim.robotConfig.chassisWidth / 2;
    model.sync(sim);
    model.seeOverWalls(over);
  };
  pose.heading = 0;
  for (const [gap, look] of [[60, 'pane'], [30, 'pane'], [10, 'frame'], [30, 'frame'], [60, 'pane'], [30, 'pane']] as const) {
    standing(gap);
    assert.equal(lookOf(model, west), look, `${gap} mm of floor between what the wall hides and the robot`);
  }

  // ---- a wall the robot stands before is behind the robot: it keeps its face, however near to it the robot is
  const east5: [number, number, number] = [west.x + west.w / 2 + 600, west.h + 600, west.y];
  model.seeOverWalls(east5);
  for (const gap of [200, 40, 5, 0]) {
    pose.x = west.x + west.w / 2 + gap + sim.robotConfig.chassisWidth / 2;
    model.sync(sim);
    assert.equal(lookOf(model, west), 'pane', `seen from the east, the robot ${gap} mm east of the wall`);
  }

  // ---- the end of a wall hides a corner of a robot that stands round it: what is asked is the whole box of the robot
  // (the robot stands north of the north end of the wall, across its line; the eye looks from the south-east, over that end)
  pose.x = west.x - 40;
  pose.y = west.y - west.l / 2 - 80;
  model.sync(sim);
  model.seeOverWalls([west.x + 260, 400, west.y + west.l / 2 + 300]);
  assert.equal(lookOf(model, west), 'frame', 'the rear of the robot is behind the end of the wall');
  pose.x = west.x + 100;
  model.sync(sim);
  assert.equal(lookOf(model, west), 'pane', 'a robot that stands wholly on the side of the eye is not');

  // ---- a wall beside the way from the eye to the robot keeps its face, low as the eye is
  // (an eye lower than the top of the wall, east of it; the robot far in the north-west: the eye looks past the north end of the wall)
  pose.x = 150;
  pose.y = 600;
  model.sync(sim);
  model.seeOverWalls([west.x + 500, 100, west.y - 100]);
  assert.equal(lookOf(model, west), 'pane', 'the lines from the eye to the robot pass 230 mm north of its end');
  pose.y = 1400;
  model.sync(sim);
  assert.equal(lookOf(model, west), 'frame', 'and with the robot in the south-west they pass through it');

  // ---- a wall that hides little is a wall - but not in front of the robot
  const wall = walls.find((w) => w.id === 'wall:C3-D3') as FixedWall;
  assert.ok(wall && wall.l > wall.w);
  pose.x = wall.x + 200;
  pose.y = wall.y;
  model.sync(sim);
  /** an eye 500 mm above the top of that wall, `aside` mm to the west of it */
  const above = (aside: number): [number, number, number] => [wall.x - wall.w / 2 - aside, wall.h + 500, wall.y];
  model.seeOverWalls(above(60));
  assert.equal(lookOf(model, wall), 'wall', 'it hides 18 mm of the mat, and the robot stands further from it');
  pose.x = wall.x + 80;
  model.sync(sim);
  assert.equal(lookOf(model, wall), 'frame', 'the side of the robot would be behind it');

  // ---- a robot with a claw reaches as far ahead as the tips of its claw: a wall that hides them stands in front of it
  // (the robot east of that wall and facing it, the eye 300 mm west of the wall: the body of the robot ends 60 mm short of what the wall hides, and the claw reaches 62 mm further than the body)
  const config = sim.robotConfig;
  const reach = config.gripper.gripForward + config.gripper.fingerLength / 2 - config.chassisFront;
  assert.ok(!config.gripper.enabled && reach > 60 && reach < 75, `the robot of Fire Chief has no claw; one with a claw is ${reach} mm longer`);
  const withClaw: Sim3D = { world: sim.world, game: sim.game, status: sim.status, readSensors: () => sim.readSensors(), robotConfig: { ...config, gripper: { ...config.gripper, enabled: true } } };
  pose.heading = -Math.PI / 2;
  pose.x = wall.x + wall.w / 2 + ((300 + wall.w) * wall.h) / 500 + 60 + config.chassisFront;
  model.sync(sim);
  model.seeOverWalls(above(300));
  assert.equal(lookOf(model, wall), 'pane', 'without a claw: 60 mm of floor between what the wall hides and the robot');
  model.sync(withClaw);
  assert.equal(lookOf(model, wall), 'frame', 'the tips of the claw are behind the wall');
  model.sync(sim);
  assert.equal(lookOf(model, wall), 'pane', 'and the same robot without its claw is not');

  // ---- before the first sync there is no robot: a camera alone makes panes
  const late = createThingsModel(NO_CANVAS);
  late.seeOverWalls(far(0));
  late.sync(matchOn(FIRE_CHIEF));
  assert.equal(lookOf(late, south), 'frame', 'the robot is read in the same sync as the walls');
  late.dispose();
  model.dispose();
});

test('round the robot in Fire Chief - at its start, along the outer wall, turned in a cell - from every side and from four heights: nothing but two lines between the camera and the robot, and no wall loses its face for nothing', () => {
  const sim = matchOn(FIRE_CHIEF);
  const walls = sim.world.walls ?? [];
  const config = sim.robotConfig;
  const pose = sim.world.robot.pose;
  const model = createThingsModel(NO_CANVAS);
  /** Does the straight line from the eye to a point pass into this wall - or into the wall made `grown` mm larger to every side? (An eye that is in the wall sees nothing of it.) */
  const through = (wall: FixedWall, eye: readonly [number, number, number], to: readonly [number, number, number], grown = 0): boolean => {
    // (the walls of the maze run along x or along y: a box, from the mat to its top)
    const box = { x0: wall.x - wall.w / 2 - grown, x1: wall.x + wall.w / 2 + grown, z0: wall.y - wall.l / 2 - grown, z1: wall.y + wall.l / 2 + grown };
    let enter = -Infinity;
    let leave = 1;
    for (const [from, along, low, high] of [[eye[0], to[0] - eye[0], box.x0, box.x1], [eye[1], to[1] - eye[1], 0, wall.h], [eye[2], to[2] - eye[2], box.z0, box.z1]]) {
      if (Math.abs(along) < 1e-9) {
        if (from < low || from > high) return false;
        continue;
      }
      const a = (low - from) / along;
      const b = (high - from) / along;
      enter = Math.max(enter, Math.min(a, b));
      leave = Math.min(leave, Math.max(a, b));
    }
    return enter > 0 && enter < leave;
  };
  /** how far the eye is from the box of a wall */
  const farFrom = (wall: FixedWall, eye: readonly [number, number, number]): number =>
    Math.hypot(Math.max(Math.abs(eye[0] - wall.x) - wall.w / 2, 0), Math.max(Math.abs(eye[2] - wall.y) - wall.l / 2, 0), Math.max(eye[1] - wall.h, 0));
  /** a point of the robot: `forward` mm ahead of its axle, `right` mm to its right, `height` mm above the mat */
  const pointOf = (forward: number, right: number, height: number): [number, number, number] => [
    pose.x + forward * Math.sin(pose.heading) + right * Math.cos(pose.heading),
    height,
    pose.y - forward * Math.cos(pose.heading) + right * Math.sin(pose.heading),
  ];
  /** the robot: the corners and the middle of its chassis, on the floor and at its top */
  const robotPoints = (): Array<[number, number, number]> => {
    const points: Array<[number, number, number]> = [];
    for (const forward of [-config.chassisRear, 0, config.chassisFront]) {
      for (const right of [-config.chassisWidth / 2, 0, config.chassisWidth / 2]) {
        for (const height of [0, config.chassisHeight]) points.push(pointOf(forward, right, height));
      }
    }
    return points;
  };
  /** the floor under the robot and `room` mm round it: a point every 5 mm */
  const floorRound = (room: number): Array<[number, number, number]> => {
    const points: Array<[number, number, number]> = [];
    for (let forward = -config.chassisRear - room; forward <= config.chassisFront + room; forward += 5) {
      for (let right = -config.chassisWidth / 2 - room; right <= config.chassisWidth / 2 + room; right += 5) points.push(pointOf(forward, right, 0));
    }
    return points;
  };
  // the cameras that go with the robot (./camera.ts): close to it, 430 mm from a point at its front, 6 and 16 degrees above the table (80 and 150 mm high); behind it, 740 mm away and 40 degrees above (520 mm high) - and one that looks at it from far and high
  const cameras = [
    { name: 'close, low', ahead: 80, at: 35, distance: 430, tilt: 6, high: 80 },
    { name: 'close', ahead: 80, at: 35, distance: 430, tilt: 16, high: 154 },
    { name: 'behind', ahead: 75, at: 45, distance: 740, tilt: 40, high: 521 },
    { name: 'far', ahead: 0, at: 0, distance: 2400, tilt: 50, high: 1839 },
  ];
  // where the robot stands: at the start; along the east, the north and the west outer wall; turned, in two cells of the maze; and turned, across the line of a wall, south of its end
  const places = [
    { x: pose.x, y: pose.y, heading: pose.heading },
    { x: 1390, y: 760, heading: 0 },
    { x: 760, y: 110, heading: Math.PI / 2 },
    { x: 110, y: 1040, heading: Math.PI },
    { x: 450, y: 760, heading: 0.6 },
    { x: 1050, y: 450, heading: 2.3 },
    { x: 900, y: 1050, heading: 0.8 },
  ];
  const seen: Record<Look, number> = { wall: 0, pane: 0, frame: 0 };
  let between = 0;
  let forTheRobot = 0;
  for (const place of places) {
    Object.assign(pose, place);
    model.sync(sim);
    const robot = robotPoints();
    // (a wall that has lost its face has it again when 45 mm of floor round the robot are seen: 50 mm here, and the wall 5 mm larger, for the 5 mm between two points)
    const floor = floorRound(50);
    for (const camera of cameras) {
      const target: [number, number, number] = [pose.x + camera.ahead * Math.sin(pose.heading), camera.at, pose.y - camera.ahead * Math.cos(pose.heading)];
      for (let round = 0; round < 360; round += 15) {
        const eye = eyeRound(target, round, camera.tilt, camera.distance);
        assert.ok(Math.abs(eye[1] - camera.high) < 1);
        model.seeOverWalls(eye);
        const what = `robot at ${place.x}, ${place.y}, camera '${camera.name}' from ${round} degrees`;
        for (const wall of walls) {
          const look = lookOf(model, wall);
          seen[look]++;
          if (robot.some((point) => through(wall, eye, point))) {
            between++;
            assert.equal(look, 'frame', `${what}: ${wall.id} stands between the camera and the robot`);
          } else if (look === 'frame' && farFrom(wall, eye) > 460) {
            // (the eye is not near to it: it has lost its face for the robot)
            forTheRobot++;
            assert.ok(floor.some((point) => through(wall, eye, point, 5)), `${what}: ${wall.id} hides nothing of the robot and of the floor round it, and has no face`);
          }
        }
      }
    }
  }
  // (so that this is not said of nothing: walls were between, some lost their faces for the floor round the robot alone, and the maze was not all frames)
  assert.ok(between > 300 && forTheRobot > 20 && seen.pane > 1000 && seen.wall > 1000 && seen.frame > between, `${between} times a wall was between, ${forTheRobot} times near to that; ${JSON.stringify(seen)}`);
  model.dispose();
});

test('a low wall is never a pane', () => {
  for (const f of [LOGISTIQUE, LOCKER_ROOM]) {
    const sim = matchOn(f);
    const walls = sim.world.walls ?? [];
    assert.ok(walls.length > 0 && walls.every((w) => w.h <= SEE_THROUGH_FROM), `${f.game.id} has low walls only`);
    const model = createThingsModel(NO_CANVAS);
    model.sync(sim);
    for (const eye of [lowSouthOf(sim), [-500, 20, sim.game.mat.height / 2] as [number, number, number], highAbove(sim)]) {
      model.seeOverWalls(eye);
      for (const wall of walls) assert.equal(isPane(model, wall), false, `${f.game.id}: ${wall.id}`);
    }
    model.dispose();
  }
});

// =============================================================================================
// dispose
// =============================================================================================

test('dispose leaves nothing: every geometry, material and picture that was made is disposed of once', () => {
  let lettered = 0;
  for (const withPictures of [false, true]) {
    for (const f of FIELDS) {
      const { kit, drawn } = writingKit();
      const sim = matchOn(f);
      let model = undefined as unknown as ThingsModel;
      const stock = new Set<Kept>();
      const made = madeBy(() => {
        model = createThingsModel(withPictures ? kit : NO_CANVAS);
        model.sync(sim);
        // (a pane is of other materials than a wall, and a frame again: all three looks are looked at, so that all that was made is seen)
        stockOf(model, stock);
        model.seeOverWalls(lowSouthOf(sim));
        stockOf(model, stock);
        model.seeOverWalls([sim.game.mat.width + 600, 320, sim.game.mat.height / 2 + 77]);
        stockOf(model, stock);
        model.seeOverWalls([sim.game.mat.width / 2, 120, sim.game.mat.height / 2 + 77]);
        stockOf(model, stock);
      });
      const what = `${f.game.id}${withPictures ? ', lettered' : ''}`;
      // nothing was made that the objects do not show: the list of what must be disposed of is whole
      const geometries = [...stock].filter((item) => item instanceof BufferGeometry).length;
      const materials = [...stock].filter((item) => item instanceof Material).length;
      const pictures = [...stock].filter((item) => item instanceof Texture);
      assert.equal(made.geometries, geometries, `${what}: every geometry that was made is in use`);
      assert.equal(made.materials, materials, `${what}: every material that was made is in use`);
      assert.equal(made.pictures, pictures.length, `${what}: every picture that was made is in use`);
      assert.deepEqual(new Set(pictures), new Set(drawn.map((d) => d.picture)), `${what}: the pictures are the kit's`);
      if (!withPictures) assert.equal(pictures.length, 0);
      lettered += pictures.length;

      const disposed = watch(stock);
      assert.deepEqual(madeBy(() => model.dispose()), NOTHING);
      assert.equal(model.root.children.length, 0, `${what}: the root is empty`);
      for (const [item, times] of disposed) assert.equal(times, 1, `${what}: ${item.type} disposed of once`);
      // twice does no harm
      model.dispose();
      for (const times of disposed.values()) assert.equal(times, 1);
    }
  }
  // (the maze of Fire Chief has no letter anywhere; the other fields have)
  assert.ok(lettered > 40, `${lettered} pictures were made and disposed of`);
});

// =============================================================================================
// The lettering
// =============================================================================================

test('without a canvas nothing is lettered; with one, a thing carries its letter on its top and on its sides', () => {
  // ---- under Node: no picture anywhere, and everything else as always
  const plain = createThingsModel(NO_CANVAS);
  plain.sync(matchOn(FIRE_RESCUE));
  for (const item of stockOf(plain)) assert.equal(item instanceof Texture, false);
  plain.dispose();

  const lettersOf = (f: Field, change?: (sim: Simulation<unknown>) => void): { drawn: Drawn[]; sim: Simulation<unknown>; model: ThingsModel } => {
    const { kit, drawn } = writingKit();
    const sim = matchOn(f);
    change?.(sim);
    const model = createThingsModel(kit);
    model.sync(sim);
    assertFits(sim, model, 'lettered');
    for (const d of drawn) {
      assert.ok(Math.max(d.width, d.height) <= 320 && Math.min(d.width, d.height) >= 4, `${f.game.id}: a picture of ${d.width} x ${d.height} pixels`);
      assert.equal(d.picture.anisotropy, 4, 'as sharp from a low camera as the kit allows');
    }
    // a second sync draws nothing again
    const before = drawn.length;
    model.sync(sim);
    assert.equal(drawn.length, before);
    return { drawn, sim, model };
  };
  const times = (drawn: Drawn[], text: string): number => drawn.filter((d) => d.texts.includes(text)).length;

  // ---- Fire Rescue: each tower its name on its top and on its shaft; each bucket its letter on its water and round its wall
  const rescue = lettersOf(FIRE_RESCUE);
  for (const tower of rescue.sim.world.bodies.filter((b) => b.platform)) assert.equal(times(rescue.drawn, tower.label), 2, `tower ${tower.label}`);
  const bucket = rescue.sim.world.bodies.find((b) => b.grippable && b.kind !== KIND_PERSON && !b.platform) as Body;
  const round = rescue.drawn.find((d) => d.texts.filter((t) => t === bucket.label).length >= 4);
  assert.ok(round, 'the letter of a bucket is written round its wall, to be read from every side');
  // ... in an ink that can be read on the colour of the bucket: dark on the yellow one, white on the three others
  const buckets = rescue.sim.world.bodies.filter((b) => b.grippable && b.kind !== KIND_PERSON && !b.platform);
  assert.deepEqual(buckets.map((b) => b.label).sort(), ['B', 'G', 'R', 'Y']);
  for (const b of buckets) {
    const wall = (objectOf(rescue.model, `body:${b.id}`) as Mesh).material as MeshStandardMaterial[];
    const picture = rescue.drawn.find((d) => d.picture === wall[0].map) as Drawn;
    assert.ok(picture && picture.texts.length >= 4 && picture.texts.every((t) => t === b.label), `bucket ${b.label}: the picture of its wall`);
    assert.deepEqual([...new Set(picture.inks)], [b.label === 'Y' ? '#111827' : '#ffffff'], `bucket ${b.label} (${b.fill})`);
  }
  assert.equal(buckets.find((b) => b.label === 'Y')?.fill, '#ffe600');
  rescue.model.dispose();

  // ---- Locker Room: the tokens their letter on the top and on the sides, the Team Box its name on its lid and on its glass
  const locker = lettersOf(LOCKER_ROOM, (sim) => (loose(sim).props = [teamBoxProp(), cardProp('red')]));
  const token = locker.sim.world.bodies.find((b) => b.kind === CUBE_KIND && b.label !== '') as Body;
  assert.ok(times(locker.drawn, token.label) >= 2, `token ${token.label}`);
  const box = (locker.sim.world.props ?? []).find((p) => p.id === PROP_TEAM_BOX) as RefereeProp;
  const card = (locker.sim.world.props ?? []).find((p) => p.id === PROP_CARD) as RefereeProp;
  assert.equal(times(locker.drawn, box.label), 2, 'the Team Box: its lid and its glass');
  assert.equal(times(locker.drawn, card.label), 1, 'the card: one picture for its two faces');
  // things that look the same share their pictures: two tokens of one colour and letter are painted once
  const cubes = locker.sim.world.bodies.filter((b) => b.kind === CUBE_KIND);
  const looks = new Set(cubes.map((b) => `${b.fill}|${b.label}|${b.w}|${b.l}|${b.h}`));
  assert.ok(looks.size < cubes.length, 'two tokens look the same');
  assert.equal(locker.drawn.filter((d) => cubes.some((b) => d.texts.includes(b.label))).length, looks.size * 2);
  locker.model.dispose();

  // ---- Fire Fighter: a flap that shows its letter is painted again, and the picture of the hidden one goes
  const fighter = lettersOf(FIRE_FIGHTER);
  const flaps = fighter.sim.world.props ?? [];
  assert.equal(flaps.length, 5);
  assert.equal(times(fighter.drawn, 'K'), 0);
  const hidden = stockOf(fighter.model);
  loose(fighter.sim).props = flaps.map((p, i) => ({ ...p, fill: '#fff7e0', label: 'MAKEX'[i] }));
  fighter.model.sync(fighter.sim);
  assert.equal(times(fighter.drawn, 'K'), 2, 'its top and its sides');
  assertFits(fighter.sim, fighter.model, 'the letters shown');
  const shown = watch(stockOf(fighter.model));
  assert.ok([...shown.keys()].filter((item) => item instanceof Texture).length >= 10, 'five letters, each on a top and on the sides');
  // the flaps are turned back (Reset): the pictures of the letters go, and what the hidden flaps use is as before
  loose(fighter.sim).props = flaps;
  fighter.model.sync(fighter.sim);
  assertNothingLeftBehind(fighter.model, shown, 'the flaps turned back');
  assert.equal(stockOf(fighter.model).size, hidden.size);
  fighter.model.dispose();
});

// =============================================================================================
// What a thing is
// =============================================================================================

test('the box on the robot is a cage of glass from every height: its frame is seen from inside too, it has no floor, and its glass is a tint that is seen from outside only', () => {
  const sim = matchOn(LOCKER_ROOM);
  loose(sim).props = [teamBoxProp()];
  const box = (sim.world.props ?? [])[0] as RefereeProp;
  const model = createThingsModel(NO_CANVAS);
  model.sync(sim);
  const mesh = objectOf(model, `prop:${box.id}`) as Mesh;
  const [frame, glass, lid] = mesh.material as MeshStandardMaterial[];
  assert.equal(mesh.geometry.groups.length, 3, 'its frame, the glass of its sides, its lid');

  // ---- the frame is firm, the glass a tint: before the dark round the table a third of orange would be brown, and the box a block
  assert.ok(!frame.transparent && frame.opacity === 1 && frame.depthWrite);
  for (const sheet of [glass, lid]) {
    assert.ok(sheet.transparent && !sheet.depthWrite, 'glass cuts nothing out of what is behind it');
    assert.ok(sheet.opacity >= 0.15 && sheet.opacity <= 0.25, `a tint: ${sheet.opacity}`);
  }
  assert.equal(mesh.castShadow, false);

  /** the triangles of the part that is painted with the k-th material: three corners, the middle, and the way the face looks (length 1) */
  const facesOf = (k: number): Array<{ corners: Vector3[]; middle: Vector3; looks: Vector3 }> => {
    const index = mesh.geometry.getIndex();
    const position = mesh.geometry.getAttribute('position');
    const faces: Array<{ corners: Vector3[]; middle: Vector3; looks: Vector3 }> = [];
    for (const group of mesh.geometry.groups) {
      if (group.materialIndex !== k || !index) continue;
      for (let i = group.start; i < group.start + group.count; i += 3) {
        const corners = [0, 1, 2].map((c) => new Vector3().fromBufferAttribute(position, index.getX(i + c)));
        const looks = corners[1].clone().sub(corners[0]).cross(corners[2].clone().sub(corners[0])).normalize();
        faces.push({ corners, middle: corners[0].clone().add(corners[1]).add(corners[2]).divideScalar(3), looks });
      }
    }
    return faces;
  };
  /** does a face look away from the middle of the box (seen from above)? */
  const outwards = (face: { middle: Vector3; looks: Vector3 }): boolean => face.looks.x * face.middle.x + face.looks.z * face.middle.z > 0;

  // ---- the frame: in each quarter of the box, at the bottom, half-way up and at the top, it has faces that look out and faces that look in
  const upright = facesOf(0).filter((face) => Math.abs(face.looks.y) < 0.5);
  for (const [name, low, high] of [['the bottom rail', 0, 4], ['the corners', 10, box.h - 10], ['the top rail', box.h - 4, box.h]] as const) {
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const here = upright.filter((face) => face.middle.y >= low && face.middle.y <= high && face.middle.x * sx > 0 && face.middle.z * sz > 0);
      assert.ok(here.some(outwards), `${name}, quarter ${sx}, ${sz}: seen from outside`);
      assert.ok(here.some((face) => !outwards(face)), `${name}, quarter ${sx}, ${sz}: seen from inside, through the glass of the near sides`);
    }
  }
  // ... and between the corners, half-way up, there is no frame: only glass
  assert.ok(!upright.some((face) => face.middle.y > 10 && face.middle.y < box.h - 10 && Math.abs(face.middle.x) < box.w / 2 - 8 && Math.abs(face.middle.z) < box.l / 2 - 8));

  // ---- the glass of the sides is seen from outside only: the far sides lay no second tint over what is in the box
  const panes = facesOf(1);
  assert.ok(panes.length >= 8 && panes.every(outwards), 'every pane looks outwards');
  for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) assert.ok(panes.some((face) => face.looks.x * sx + face.looks.z * sz > 0.99), `a pane on the side ${sx}, ${sz}`);

  // ---- no floor: a line straight up through the box meets its lid and nothing else
  const meets = (x: number, z: number): number[] => {
    const slots: number[] = [];
    for (const k of [0, 1, 2]) {
      for (const { corners } of facesOf(k)) {
        // (seen from above: is the point inside the triangle?)
        const [a, b, c] = corners;
        const d1 = (x - b.x) * (a.z - b.z) - (a.x - b.x) * (z - b.z);
        const d2 = (x - c.x) * (b.z - c.z) - (b.x - c.x) * (z - c.z);
        const d3 = (x - a.x) * (c.z - a.z) - (c.x - a.x) * (z - a.z);
        const inside = !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0));
        const flat = Math.abs((b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z)) > 1e-6;
        if (inside && flat) slots.push(k);
      }
    }
    return slots;
  };
  for (const [x, z] of [[0.3, 0.2], [box.w / 4, box.l / 4], [-box.w / 3, box.l / 3], [box.w / 2 - 8, -box.l / 2 + 8]]) {
    assert.deepEqual(meets(x, z), [2], `straight up through (${x}, ${z}): the lid only`);
  }
  model.dispose();
});

test('the look is read from the kind and the flags of a thing, in the order of the view from above', () => {
  const sim = matchOn(WAREHOUSE);
  const at = (i: number): { x: number; y: number } => ({ x: 150 + (i % 4) * 150, y: 300 + Math.floor(i / 4) * 150 });
  const size = { w: 60, l: 60, h: 80 };
  const kinds: Array<[string, Partial<Body>]> = [
    ['plain', { kind: 'thing' }],
    ['plain twin', { kind: 'thing' }],
    ['plain, other size', { kind: 'thing', h: 81 }],
    ['tower', { kind: 'thing', platform: true }],
    // a platform that is no cube is a tower, whatever else it is
    ['tower that is a person', { kind: PERSON_KIND, platform: true }],
    ['tower one can grip', { kind: 'thing', platform: true, grippable: true }],
    ['person', { kind: PERSON_KIND }],
    // a person stays a person in the claw
    ['person one can grip', { kind: PERSON_KIND, grippable: true }],
    ['cube', { kind: CUBE_KIND, grippable: true }],
    ['cube not to grip', { kind: CUBE_KIND }],
    // a cube others can stand on is a cube, of foam: softer edges, so another shape
    ['cube to stand on', { kind: CUBE_KIND, platform: true }],
    ['flame', { kind: FIRE_KIND }],
    ['flame one can grip', { kind: FIRE_KIND, grippable: true }],
    ['bucket', { kind: 'thing', grippable: true }],
    // one can grip it: a bucket, before it is the side of a letter tower
    ['support one can grip', { kind: SUPPORT_KIND, grippable: true }],
    ['support', { kind: SUPPORT_KIND }],
  ];
  sim.world.bodies.length = 0;
  kinds.forEach(([id, part], i) => sim.world.bodies.push(makeBody({ id, ...at(i), ...size, fill: '#3b82f6', label: '', ...part })));
  const model = createThingsModel(NO_CANVAS);
  model.sync(sim);
  assertFits(sim, model, 'things made by hand');
  const shape = (id: string): BufferGeometry => (objectOf(model, `body:${id}`) as Mesh).geometry;
  const same = (a: string, b: string): void => assert.equal(shape(a), shape(b), `'${a}' has the shape of '${b}'`);
  const other = (a: string, b: string): void => assert.notEqual(shape(a), shape(b), `'${a}' has another shape than '${b}'`);

  same('plain twin', 'plain');
  other('plain, other size', 'plain');
  same('tower that is a person', 'tower');
  same('tower one can grip', 'tower');
  same('person one can grip', 'person');
  same('cube not to grip', 'cube');
  other('cube to stand on', 'cube');
  same('flame one can grip', 'flame');
  same('support one can grip', 'bucket');
  const each = ['plain', 'tower', 'person', 'cube', 'cube to stand on', 'flame', 'bucket', 'support'];
  for (const a of each) for (const b of each) if (a !== b) other(a, b);
  assert.deepEqual(new Set((objectOf(model, 'body:plain') as Mesh).material as Material[]), new Set((objectOf(model, 'body:plain twin') as Mesh).material as Material[]), 'twins are made of the same materials');

  // ---- and each shape is the shape of its thing: how far from its axis it reaches at a height
  /** the widest reach from the upright axis of the thing, among its points between two heights (parts of its height) */
  const widest = (id: string, from: number, to: number): number => {
    const mesh = objectOf(model, `body:${id}`) as Mesh;
    const position = mesh.geometry.getAttribute('position');
    let reach = -1;
    for (let i = 0; i < position.count; i++) {
      const height = position.getY(i) / size.h;
      if (height >= from && height <= to) reach = Math.max(reach, Math.hypot(position.getX(i), position.getZ(i)));
    }
    assert.ok(reach >= 0, `'${id}' has points between ${from} and ${to} of its height`);
    return reach;
  };
  const half = size.w / 2;
  const corner = Math.hypot(half, half);
  assert.ok(widest('plain', 0, 1) > corner - 4, 'a block reaches into its corners');
  assert.ok(widest('cube', 0, 1) > corner - 4);
  assert.ok(widest('support', 0, 1) > corner - 1, 'a board of plywood has sharp corners');
  assert.ok(widest('bucket', 0, 1) <= half + 0.01, 'a bucket is round');
  assert.ok(widest('bucket', 0, 0.1) < widest('bucket', 0.9, 1) - 3, 'and narrower at its base than at its rim');
  assert.ok(widest('person', 0, 0.1) > corner - 4, 'a person stands on a stand as wide as its box');
  assert.ok(widest('person', 0.75, 1) < half * 0.75, 'and has a head that is narrower than its stand');
  assert.ok(widest('tower', 0.18, 0.78) < widest('tower', 0.9, 1) - 1, 'a tower has a shaft that is slimmer than its cap');
  assert.ok(widest('tower', 0, 0.1) > corner - 4 && widest('tower', 0.9, 1) > corner - 4, 'and a foot and a cap as wide as its box');
  assert.ok(widest('flame', 0.1, 0.6) > half - 1 && widest('flame', 0.9, 1) < half * 0.5, 'a flame is as wide as its box below and ends in a tip');
  model.dispose();
});

test('the words and the outline that are copied from elsewhere are still the same there', () => {
  // the kinds the games give their bodies (the model reads no game, so it has the two words itself)
  assert.equal(PERSON_KIND, KIND_PERSON);
  assert.equal(SUPPORT_KIND, KIND_SUPPORT);
  assert.ok(matchOn(FIRE_RESCUE).world.bodies.some((b) => b.kind === PERSON_KIND && !b.platform));
  assert.ok(matchOn(FIRE_FIGHTER).world.bodies.some((b) => b.kind === SUPPORT_KIND && !b.grippable && !b.platform));
  assert.ok(matchOn(FIRE_CHIEF).world.bodies.some((b) => b.kind === FIRE_KIND && !b.grippable && !b.platform));

  // the outline of the flame is the one the view from above draws (flamePath, for a flame of height 1 round the origin)
  const start: number[][] = [];
  const curves: number[][] = [];
  const ctx = {
    beginPath: () => undefined,
    closePath: () => undefined,
    moveTo: (...numbers: number[]) => void start.push(numbers),
    bezierCurveTo: (...numbers: number[]) => void curves.push(numbers),
  };
  flamePath(ctx as unknown as CanvasRenderingContext2D, 0, 0, 1);
  assert.deepEqual(start, [[...FLAME_START]]);
  assert.deepEqual(
    curves,
    FLAME_CURVES.map((curve) => [...curve]),
  );
});

// =============================================================================================
// The shapes themselves
// =============================================================================================

test('every shape is sound: whole triangles, faces that look outwards, normals of length 1', () => {
  const seen = new Set<BufferGeometry>();
  for (const f of FIELDS) {
    const sim = matchOn(f);
    if (f === LOCKER_ROOM) loose(sim).props = [teamBoxProp(), cardProp('green')];
    const model = createThingsModel(NO_CANVAS);
    model.sync(sim);
    for (const child of model.root.children) {
      const mesh = child as Mesh;
      const geometry = mesh.geometry;
      if (seen.has(geometry)) continue;
      seen.add(geometry);
      const what = `${f.game.id}: ${mesh.name}`;
      const index = geometry.getIndex();
      const position = geometry.getAttribute('position');
      const normal = geometry.getAttribute('normal');
      const uv = geometry.getAttribute('uv');
      assert.ok(index && index.count > 0 && index.count % 3 === 0, `${what} has whole triangles`);
      assert.ok(normal.count === position.count && uv.count === position.count);
      for (const array of [position.array, normal.array, uv.array]) assert.ok(Array.prototype.every.call(array, Number.isFinite), `${what} has numbers only`);

      // its parts lie one after the other and cover all of it, one material each
      let next = 0;
      for (const group of geometry.groups) {
        assert.equal(group.start, next, `${what}: its parts follow one another`);
        assert.ok(group.count > 0 && group.count % 3 === 0);
        next += group.count;
      }
      assert.equal(next, index.count);
      const materials = [mesh.material].flat();
      for (const group of geometry.groups) assert.ok(materials.length === 1 || (group.materialIndex ?? 0) < materials.length, `${what}: a material for each part`);

      const a = new Vector3();
      const b = new Vector3();
      const c = new Vector3();
      const n = new Vector3();
      const face = new Vector3();
      let volume = 0;
      for (let i = 0; i < normal.count; i++) assert.ok(Math.abs(n.fromBufferAttribute(normal, i).length() - 1) < 1e-3, `${what}: a normal of length 1`);
      for (let i = 0; i < index.count; i += 3) {
        a.fromBufferAttribute(position, index.getX(i));
        b.fromBufferAttribute(position, index.getX(i + 1));
        c.fromBufferAttribute(position, index.getX(i + 2));
        face.subVectors(b, a).cross(n.subVectors(c, a));
        assert.ok(face.length() > 1e-9, `${what}: no triangle without a surface`);
        // a face looks where the normals of its corners look (else it would be dark, or not drawn at all)
        n.fromBufferAttribute(normal, index.getX(i)).add(b.fromBufferAttribute(normal, index.getX(i + 1))).add(c.fromBufferAttribute(normal, index.getX(i + 2)));
        assert.ok(face.dot(n) > 0, `${what}: triangle ${i / 3} faces where its normals point`);
        b.fromBufferAttribute(position, index.getX(i + 1));
        c.fromBufferAttribute(position, index.getX(i + 2));
        volume += a.dot(b.cross(c)) / 6;
      }
      // seen as a whole it is a solid, turned outside out, and no larger than its box
      const box = geometry.boundingBox;
      assert.ok(box, `${what} knows its bounds`);
      const most = (box.max.x - box.min.x) * (box.max.y - box.min.y) * (box.max.z - box.min.z);
      assert.ok(volume > 0 && volume <= most * 1.001, `${what}: a volume of ${volume} mm3 in a box of ${most}`);
    }
    model.dispose();
  }
  assert.ok(seen.size >= 12, `${seen.size} shapes were looked at`);
});
