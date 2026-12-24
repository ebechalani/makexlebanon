/**
 * The robot of the 3D picture (./robot-model.ts): an mBot2 with the gripper, or with the fan of
 * Fire Chief, shown as the physics has it.
 *
 *   - it is built under Node, with a kit that has no canvas; it faces -Z, stands with its turning
 *     centre on the origin, and its parts have their names;
 *   - IT IS THE REAL ROBOT, the mBot2 with the gripper of the Smart World add-on pack: one blue
 *     anodised metal; the frame of the real arm (on each side a beam that leans back from the
 *     front of the body to a pivot above the shield, a thin axle between the two sides, no gate
 *     on the nose); the ultrasonic sensor on a black bracket of that frame; a clear case over
 *     the board of the CyberPi;
 *   - THE PICTURE AGREES WITH THE PHYSICS: the two fingers are the two boxes of the engine
 *     (robotShapesAt) for every gap and at the height the gripper has; the body stays inside
 *     the box the engine collides with and stands on the mat; the wheels are where the track
 *     width puts them and roll without slipping; the sensors sit where the config has them look
 *     out; nothing of the robot is where the engine has a thing the robot carries, but the thin
 *     rail of the claw;
 *   - update() with the same state twice changes nothing, makes nothing, and with another state
 *     moves only what that state moves; the lights take their colours; the screen is painted
 *     again when its words change and at no other time;
 *   - the fan is there only on a robot that has one, and turns only while it blows;
 *   - the lever of the lift turns with its servo and its rod joins it to the carriage at every
 *     height; everything that rides on the arm hangs together;
 *   - dispose() disposes of every geometry, material and picture once; twice does no harm; and
 *     nothing the model ever made is left over;
 *   - every geometry is sound.
 *
 * No canvas and no WebGL are needed: under Node the kit has no canvas and the screen is a pane
 * that is lit or dark. Where the picture of the screen itself is looked at, a kit that only
 * writes down what was drawn stands in. The robots and their states are the games' own: Fire
 * Rescue for the gripper, Fire Chief for the fan.
 *
 * Run with:  npx tsx --test src/simulator/ui/stage3d/robot-model.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, BufferGeometry, Material, Object3D, Raycaster, Texture, Vector3, type Mesh, type MeshBasicMaterial, type MeshStandardMaterial } from 'three';
import { createEngineSimulation } from '../../core/engine';
import { worldToLocal, type OBB } from '../../core/geometry';
import { clawAngleForGap, liftAngleForHeight, mmPerWheelDegree, robotShapesAt } from '../../core/robot';
import { drive, forever, scripted, sleep, turn, waitUntil, type Script } from '../../core/test-helpers';
import type { Body, Game, Pose, RobotConfig, RobotState, Simulation } from '../../core/types';
import { MTINY_ROBOT } from '../../fire-cadet/robot';
import { fireChiefGame } from '../../fire-chief/game';
import { FAN, FIRE_CHIEF_ROBOT } from '../../fire-chief/robot';
import { fireFighterGame } from '../../fire-fighter/game';
import { fireRescueJuniorGame } from '../../fire-rescue-junior/game';
import { fireRescueGame } from '../../fire-rescue/game';
import { lockerRoomGame } from '../../locker-room/game';
import { logistiqueGame } from '../../logistique-intelligente/game';
import { robotEnFeteGame } from '../../robot-en-fete/game';
import { warehouseSortGame } from '../../warehouse-sort/game';
import { propBox } from '../render';
import type { Kit, RobotModel } from './contract';
import { createRobotModel } from './robot-model';
import { placeAhead, placeOf, turnOf } from './space';

const DEG = Math.PI / 180;

// =============================================================================================
// The games and their robots
// =============================================================================================

const FIRE_RESCUE = fireRescueGame as Game<unknown>;
const FIRE_CHIEF = fireChiefGame as Game<unknown>;
const LOCKER_ROOM = lockerRoomGame as Game<unknown>;
/** The eight games that share the stage. */
const GAMES: Game<unknown>[] = [
  FIRE_RESCUE,
  fireRescueJuniorGame as Game<unknown>,
  FIRE_CHIEF,
  fireFighterGame as Game<unknown>,
  LOCKER_ROOM,
  warehouseSortGame as Game<unknown>,
  logistiqueGame as Game<unknown>,
  robotEnFeteGame as Game<unknown>,
];

/** A new match of a game, not started yet: the robot is driven by `play` (left out: it stands still). */
function matchOn(game: Game<unknown>, play?: Script, startPose?: Pose): Simulation<unknown> {
  const program = scripted(function* (io) {
    if (play) yield* play(io);
    yield* forever();
  });
  return createEngineSimulation({ game, scenario: game.defaultScenario(), program: {}, startPose }, program.factory);
}

/** The robot with the gripper (Fire Rescue's) and the one with the fan (Fire Chief's), as their games hand them to the stage. */
const GRIPPER_ROBOT: RobotConfig = matchOn(FIRE_RESCUE).robotConfig;
const FAN_ROBOT: RobotConfig = matchOn(FIRE_CHIEF).robotConfig;

/** A robot as its game has it before the start signal (a copy: the tests change it). */
const atStart = (game: Game<unknown>): RobotState => structuredClone(matchOn(game).world.robot);

/** The same robot with its arm at `height` and its fingers `gap` apart, the two servos where the engine has them then. */
function withGripper(base: RobotState, config: RobotConfig, height: number, gap: number, holding: string | null = null): RobotState {
  const g = config.gripper;
  const state = structuredClone(base);
  state.gripper = { height, gap, holding };
  state.servos[g.liftServo].angle = liftAngleForHeight(g, height);
  state.servos[g.clawServo].angle = clawAngleForGap(g, gap);
  return state;
}

// =============================================================================================
// Kits
// =============================================================================================

/** The kit under Node: it has no canvas, so there are no pictures. */
const NO_CANVAS: Kit = { picture: () => null, anisotropy: 1 };

interface Drawn {
  width: number;
  height: number;
  /** what was written on it, each time it was painted (the last entry is what it shows now) */
  paints: string[][];
  picture: Texture;
}

/**
 * A kit that has no canvas either but gives pictures all the same: the painter paints on a
 * context that keeps what is set on it, answers any call with nothing, and writes down the
 * texts of each painting. `paintable`: the picture can be painted over later, like the canvas
 * of the browser (its image has a getContext); otherwise a new picture must take its place.
 */
function writingKit(paintable: boolean): { kit: Kit; drawn: Drawn[] } {
  const drawn: Drawn[] = [];
  const kit: Kit = {
    anisotropy: 4,
    picture(width, height, draw) {
      const paints: string[][] = [];
      const kept: Record<string | symbol, unknown> = { canvas: { width, height } };
      const ctx = new Proxy(kept, {
        get(target, key) {
          if (key in target) return target[key];
          // (a painter fills its whole picture once, before it writes: that is where a painting begins)
          if (key === 'fillRect') return () => void paints.push([]);
          if (key === 'fillText') return (text: string) => void paints[paints.length - 1]?.push(text);
          return () => ({ addColorStop: () => undefined });
        },
        set(target, key, value) {
          target[key] = value;
          return true;
        },
      }) as unknown as CanvasRenderingContext2D;
      draw(ctx);
      const picture = new Texture();
      if (paintable) picture.image = { width, height, getContext: (kind: string) => (kind === '2d' ? ctx : null) };
      drawn.push({ width, height, paints, picture });
      return picture;
    },
  };
  return { kit, drawn };
}

// =============================================================================================
// Finding the parts
// =============================================================================================

function partsOf(model: RobotModel, name: string): Object3D[] {
  const found: Object3D[] = [];
  model.root.traverse((o) => {
    if (o.name === name) found.push(o);
  });
  return found;
}

/** The one part with this name. */
function part(model: RobotModel, name: string): Object3D {
  const found = partsOf(model, name);
  assert.equal(found.length, 1, `the robot has one part called "${name}" (${found.length})`);
  return found[0];
}

function meshesOf(...objects: Object3D[]): Mesh[] {
  const meshes: Mesh[] = [];
  for (const object of objects) {
    object.traverse((o) => {
      if ((o as Mesh).isMesh) meshes.push(o as Mesh);
    });
  }
  return meshes;
}

const isUnder = (o: Object3D, ancestor: Object3D): boolean => {
  for (let at: Object3D | null = o; at; at = at.parent) if (at === ancestor) return true;
  return false;
};

/** The meshes that are painted in one of these colours (a part of many pieces is one mesh per material). */
const paintedIn = (meshes: Mesh[], ...colours: string[]): Mesh[] =>
  meshes.filter((mesh) => {
    const material = mesh.material as MeshStandardMaterial;
    return colours.includes(`#${material.color.getHexString()}`) || (material.emissive !== undefined && colours.includes(`#${material.emissive.getHexString()}`));
  });

// =============================================================================================
// Measuring the picture against the boxes of the physics
// =============================================================================================

/** Puts the model where the stage puts it (world3d.ts): its turning centre on the mat at the pose, turned by the heading. */
function stand(model: RobotModel, pose: Pose): void {
  const [x, y, z] = placeOf(pose.x, pose.y);
  model.root.position.set(x, y, z);
  model.root.rotation.y = turnOf(pose.heading);
  model.root.updateMatrixWorld(true);
}

const ORIGIN: Pose = { x: 0, y: 0, heading: 0 };
/** Three places on a mat: at the origin, and turned two odd ways. */
const POSES: Pose[] = [ORIGIN, { x: 612.5, y: 431.25, heading: 37 * DEG }, { x: 240, y: 990, heading: -118 * DEG }];

interface Reach {
  right: [number, number];
  forward: [number, number];
  height: [number, number];
}

type Frame = { x: number; y: number; heading: number };
const frameOf = (box: OBB): Frame => ({ x: box.x, y: box.y, heading: box.angle });

/**
 * How far these meshes reach in a frame of the mat: to its right, ahead of it, and above the
 * mat. The 3D picture has X = x of the mat, Y = the height, Z = y of the mat (./space.ts), so a
 * point of the picture is read back as a point of the mat and handed to the engine's own
 * arithmetic. (The model must have been put somewhere with stand().)
 */
function reachOf(meshes: Mesh[], frame: Frame): Reach {
  const reach: Reach = { right: [Infinity, -Infinity], forward: [Infinity, -Infinity], height: [Infinity, -Infinity] };
  const stretch = (range: [number, number], v: number): void => {
    range[0] = Math.min(range[0], v);
    range[1] = Math.max(range[1], v);
  };
  const point = new Vector3();
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      const local = worldToLocal(frame, { x: point.x, y: point.z });
      stretch(reach.right, local.right);
      stretch(reach.forward, local.forward);
      stretch(reach.height, point.y);
    }
  }
  return reach;
}

/** The corners of the triangles of a geometry, three in a row: the numbers of its points. */
function cornersOf(geometry: BufferGeometry): ArrayLike<number> {
  const index = geometry.getIndex();
  if (index) return index.array;
  const count = geometry.getAttribute('position').count;
  return Array.from({ length: count }, (_, i) => i);
}

/** A box of the physics may be missed by this much, mm (the numbers of the picture are single precision). */
const EPS = 0.01;

const says = (range: [number, number]): string => `${range[0].toFixed(3)} .. ${range[1].toFixed(3)}`;

function assertInside(reach: Reach, box: OBB, low: number, high: number, what: string, eps = EPS): void {
  const inside = (range: [number, number], from: number, to: number, side: string): void =>
    assert.ok(range[0] >= from - eps && range[1] <= to + eps, `${what} stays inside its box ${side}: ${says(range)} in ${from} .. ${to}`);
  inside(reach.right, -box.w / 2, box.w / 2, 'across');
  inside(reach.forward, -box.l / 2, box.l / 2, 'along');
  inside(reach.height, low, high, 'in height');
}

/** Inside the box, and out to each of its six faces. */
function assertFills(reach: Reach, box: OBB, low: number, high: number, what: string): void {
  assertInside(reach, box, low, high, what);
  const reaches = (range: [number, number], from: number, to: number, side: string): void =>
    assert.ok(range[0] <= from + EPS && range[1] >= to - EPS, `${what} reaches the faces of its box ${side}: ${says(range)} of ${from} .. ${to}`);
  reaches(reach.right, -box.w / 2, box.w / 2, 'across');
  reaches(reach.forward, -box.l / 2, box.l / 2, 'along');
  reaches(reach.height, low, high, 'in height');
}

/** The two fingers of the model are the two finger boxes the engine has for this robot, at the height its gripper has. */
function assertFingersAgree(model: RobotModel, config: RobotConfig, robot: RobotState, when: string): void {
  const shapes = robotShapesAt(config, robot.pose, robot.gripper.gap);
  assert.equal(shapes.length, 3, 'the engine has a chassis and two fingers');
  const low = robot.gripper.height;
  const high = low + config.gripper.fingerHeight;
  // (the engine's left finger is the one with the negative "right": shapes[1])
  assertFills(reachOf(meshesOf(part(model, 'finger-left')), frameOf(shapes[1])), shapes[1], low, high, `${when}: the left finger`);
  assertFills(reachOf(meshesOf(part(model, 'finger-right')), frameOf(shapes[2])), shapes[2], low, high, `${when}: the right finger`);
}

/**
 * What of these meshes lies INSIDE a box of the physics (a thing the robot carries or has
 * driven against): for each mesh that has a triangle in it, how deep it reaches in behind the
 * rear face of the box, mm. A triangle that only touches a face of the box is not in it.
 */
function reachingInto(meshes: Mesh[], box: OBB, low: number, high: number): { mesh: Mesh; deep: number }[] {
  const touch = 0.05;
  const frame = frameOf(box);
  const found: { mesh: Mesh; deep: number }[] = [];
  const point = new Vector3();
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position');
    const corners = cornersOf(mesh.geometry);
    let deep = 0;
    for (let i = 0; i < corners.length; i += 3) {
      const r: [number, number] = [Infinity, -Infinity];
      const f: [number, number] = [Infinity, -Infinity];
      const h: [number, number] = [Infinity, -Infinity];
      for (let k = 0; k < 3; k++) {
        point.fromBufferAttribute(position, corners[i + k]).applyMatrix4(mesh.matrixWorld);
        const local = worldToLocal(frame, { x: point.x, y: point.z });
        r[0] = Math.min(r[0], local.right);
        r[1] = Math.max(r[1], local.right);
        f[0] = Math.min(f[0], local.forward);
        f[1] = Math.max(f[1], local.forward);
        h[0] = Math.min(h[0], point.y);
        h[1] = Math.max(h[1], point.y);
      }
      if (r[1] <= -box.w / 2 + touch || r[0] >= box.w / 2 - touch) continue;
      if (f[1] <= -box.l / 2 + touch || f[0] >= box.l / 2 - touch) continue;
      if (h[1] <= low + touch || h[0] >= high - touch) continue;
      deep = Math.max(deep, f[1] + box.l / 2);
    }
    if (deep > 0) found.push({ mesh, deep });
  }
  return found;
}

/**
 * How much of these meshes lies flat in the plane `right` = `at` of a frame of the mat (mm2):
 * the area of the triangles that have all three corners in it.
 */
function areaInPlane(meshes: Mesh[], frame: Frame, at: number): number {
  let area = 0;
  const corner = [new Vector3(), new Vector3(), new Vector3()];
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position');
    const corners = cornersOf(mesh.geometry);
    for (let i = 0; i < corners.length; i += 3) {
      let inPlane = true;
      for (let k = 0; k < 3; k++) {
        corner[k].fromBufferAttribute(position, corners[i + k]).applyMatrix4(mesh.matrixWorld);
        inPlane = inPlane && Math.abs(worldToLocal(frame, { x: corner[k].x, y: corner[k].z }).right - at) < 1e-3;
      }
      if (inPlane) area += corner[1].sub(corner[0]).cross(corner[2].sub(corner[0])).length() / 2;
    }
  }
  return area;
}

/**
 * The pieces these meshes are made of. A mesh of the model is many parts merged into one (one per
 * material); a piece is what of it hangs together by shared corners. For each piece: the mesh it
 * is of, how many corners it has, and the box around it in the picture.
 */
function piecesOf(meshes: Mesh[]): { mesh: Mesh; corners: number; box: Box3 }[] {
  const pieces: { mesh: Mesh; corners: number; box: Box3 }[] = [];
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position');
    const corners = cornersOf(mesh.geometry);
    // (corners at one place are one corner; `first` leads from a corner to the first corner of its piece)
    const places = new Map<string, number>();
    const first: number[] = [];
    const firstOf = (corner: number): number => {
      while (first[corner] !== corner) corner = first[corner] = first[first[corner]];
      return corner;
    };
    const points: Vector3[] = [];
    const at: number[] = [];
    for (let i = 0; i < corners.length; i++) {
      const point = new Vector3().fromBufferAttribute(position, corners[i]).applyMatrix4(mesh.matrixWorld);
      points.push(point);
      const key = `${Math.round(point.x * 100)} ${Math.round(point.y * 100)} ${Math.round(point.z * 100)}`;
      let place = places.get(key);
      if (place === undefined) {
        place = first.length;
        first.push(place);
        places.set(key, place);
      }
      at.push(place);
    }
    for (let i = 0; i < corners.length; i += 3) {
      first[firstOf(at[i + 1])] = firstOf(at[i]);
      first[firstOf(at[i + 2])] = firstOf(at[i]);
    }
    const found = new Map<number, { mesh: Mesh; corners: number; box: Box3 }>();
    for (let i = 0; i < corners.length; i++) {
      const piece = found.get(firstOf(at[i])) ?? { mesh, corners: 0, box: new Box3() };
      found.set(firstOf(at[i]), piece);
      piece.corners++;
      piece.box.expandByPoint(points[i]);
    }
    pieces.push(...found.values());
  }
  return pieces;
}

const boxOf = (body: Body): OBB => ({ x: body.x, y: body.y, w: body.w, l: body.l, angle: body.angle });

/** What a mesh is, for a message: the part it belongs to and its colour. */
function nameOf(mesh: Mesh): string {
  let named: Object3D | null = mesh;
  while (named && !named.name) named = named.parent;
  return `${named ? named.name : '?'} #${(mesh.material as MeshStandardMaterial).color.getHexString()}`;
}

// =============================================================================================
// Looking at what a part shows, and at what an update changes
// =============================================================================================

/**
 * Everything the picture shows of the robot, written down: where every object is in its
 * parent, whether it is seen, and what every material looks like. A named part is listed under
 * its name, a nameless one under where it hangs.
 */
function look(model: RobotModel): Map<string, string> {
  const seen = new Map<string, string>();
  const walk = (o: Object3D, key: string): void => {
    seen.set(key, [o.position.toArray(), o.quaternion.toArray(), o.scale.toArray(), o.visible].join(' | '));
    const mesh = o as Mesh;
    if (mesh.isMesh) {
      const m = mesh.material as MeshStandardMaterial;
      const map = m.map ?? null;
      seen.set(
        `${key} (material)`,
        [m.color?.getHexString(), m.emissive?.getHexString(), m.emissiveIntensity, m.opacity, m.transparent, map ? `${map.uuid} v${map.version}` : 'no picture'].join(' | '),
      );
    }
    o.children.forEach((child, i) => walk(child, child.name || `${key}/${child.type}${i}`));
  };
  walk(model.root, 'robot');
  return seen;
}

/** What differs between two looks. */
function changed(before: Map<string, string>, after: Map<string, string>): string[] {
  const keys = new Set([...before.keys(), ...after.keys()]);
  return [...keys].filter((key) => before.get(key) !== after.get(key)).sort();
}

/** What one update changes in the picture. */
function changedBy(model: RobotModel, robot: RobotState, seconds = 0): string[] {
  const before = look(model);
  model.update(robot, seconds);
  return changed(before, look(model));
}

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

type Kept = BufferGeometry | Material | Texture;

/** Everything the meshes of a model use right now. */
function stockOf(model: RobotModel, into: Set<Kept> = new Set()): Set<Kept> {
  for (const mesh of meshesOf(model.root)) {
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

const sorts = (stock: Iterable<Kept>): { geometries: number; materials: number; pictures: number } => {
  const count = { geometries: 0, materials: 0, pictures: 0 };
  for (const item of stock) {
    if ((item as BufferGeometry).isBufferGeometry) count.geometries++;
    else if ((item as Material).isMaterial) count.materials++;
    else count.pictures++;
  }
  return count;
};

const hex = (colour: { getHexString(): string }): string => `#${colour.getHexString()}`;

/** The blue of the body, the beams and the fingers, and the black of the tyres (LOOK in ./robot-model.ts). */
const BLUE = '#23a0e0';
const TYRE = '#0c0d0f';
/** How far the rail of the claw, with the colour sensor let into it, reaches ahead of the front of the body, mm (RAIL_REACH in ./robot-model.ts). */
const RAIL_REACH = 3;
/** The glass of the lens of the colour sensor at the claw (LOOK.lens in ./robot-model.ts). */
const LENS = '#2b5f96';
/** Steel and black plastic, the clear smoky plastic of the two cases and the dark blue of the boards in them (LOOK in ./robot-model.ts). */
const STEEL = '#c5ccd6';
const BLACK = '#16181d';
const SMOKE = '#8fa6bc';
const BOARD = '#12324a';

/**
 * What of the robot is seen first by somebody who stands ahead of it and looks straight back at
 * it, along the line through (x to its right, y up), or null. Parts that are not shown are
 * looked through.
 */
function seenFromAhead(model: RobotModel, x: number, y: number): Mesh | null {
  stand(model, ORIGIN);
  const ray = new Raycaster(new Vector3(x, y, -600), new Vector3(0, 0, 1));
  for (const hit of ray.intersectObject(model.root, true)) {
    let shown = true;
    for (let at: Object3D | null = hit.object; at; at = at.parent) shown = shown && at.visible;
    if (shown) return hit.object as Mesh;
  }
  return null;
}

// =============================================================================================
// The robot is built, and has its parts
// =============================================================================================

test('the robot is built under Node without a canvas: a group that faces -Z with its turning centre on the origin, and every part has its name', () => {
  // ---- the robot with the gripper
  const made = madeBy(() => createRobotModel(GRIPPER_ROBOT, NO_CANVAS).dispose());
  assert.equal(made.pictures, 0, 'a kit without a canvas gives no picture, and the model makes none itself');

  const model = createRobotModel(GRIPPER_ROBOT, NO_CANVAS);
  const root = model.root;
  assert.equal(root.isGroup, true);
  assert.equal(root.name, 'robot');
  assert.equal(root.parent, null, 'the stage puts it into the scene');
  assert.deepEqual([root.position.toArray(), root.rotation.toArray().slice(0, 3), root.scale.toArray()], [[0, 0, 0], [0, 0, 0], [1, 1, 1]], 'the stage alone places and turns the root');

  const gripperNames = ['gripper', 'arm', 'finger-left', 'finger-right', 'slider-left', 'slider-right', 'lift-lever', 'lift-rod', 'claw-horn'];
  const everyRobot = ['body', 'wheel-left', 'wheel-right', 'cyberpi', 'screen', 'ultrasonic', 'led-0', 'led-1', 'led-2', 'led-3', 'led-4'];
  const fanNames = ['fan', 'fan-blades', 'front-parts'];
  for (const name of [...everyRobot, ...gripperNames]) part(model, name);
  for (const name of fanNames) assert.equal(partsOf(model, name).length, 0, `a robot without a fan has no "${name}"`);

  // what hangs where: what moves by itself is a group of its own
  assert.equal(part(model, 'body').parent, root);
  assert.equal(part(model, 'wheel-left').parent, root, 'a wheel turns in the frame of the robot');
  assert.equal(part(model, 'wheel-right').parent, root);
  for (const name of ['cyberpi', 'ultrasonic']) assert.equal(part(model, name).parent, part(model, 'body'));
  for (const name of ['screen', 'led-0', 'led-4']) assert.equal(part(model, name).parent, part(model, 'cyberpi'));
  assert.equal(part(model, 'gripper').parent, root);
  for (const name of ['arm', 'lift-lever', 'lift-rod']) assert.equal(part(model, name).parent, part(model, 'gripper'));
  for (const name of ['finger-left', 'finger-right', 'slider-left', 'slider-right', 'claw-horn']) assert.equal(part(model, name).parent, part(model, 'arm'), `${name} rides up and down with the arm`);
  assert.equal((part(model, 'screen') as Mesh).isMesh, true);

  // it faces -Z: its front is where Z is negative, its right-hand side where X is positive
  stand(model, ORIGIN);
  const g = GRIPPER_ROBOT.gripper;
  const at = new Vector3();
  assert.deepEqual(part(model, 'ultrasonic').getWorldPosition(at).toArray(), [0, GRIPPER_ROBOT.ultrasonic.height, -GRIPPER_ROBOT.ultrasonic.forward], 'the ultrasonic sensor is ahead of the axle: at -Z');
  assert.equal(part(model, 'finger-right').getWorldPosition(at).z, -g.gripForward, 'the fingers are ahead of it');
  assert.ok(part(model, 'finger-right').getWorldPosition(at).x > 0 && part(model, 'finger-left').getWorldPosition(at).x < 0, 'the right finger is at +X, the left one at -X');
  assert.ok(part(model, 'wheel-right').getWorldPosition(at).x > 0 && part(model, 'wheel-left').getWorldPosition(at).x < 0, 'the right wheel is at +X');
  assert.ok(part(model, 'led-4').getWorldPosition(at).x > 0 && part(model, 'led-0').getWorldPosition(at).x < 0, 'the five lights are counted from the left to the right, as RobotState.leds counts them');
  for (let i = 1; i < 5; i++) assert.ok(part(model, `led-${i}`).position.x > part(model, `led-${i - 1}`).position.x);
  model.dispose();

  // ---- the robot with the fan (and no gripper)
  const chief = createRobotModel(FAN_ROBOT, NO_CANVAS);
  for (const name of [...everyRobot, ...fanNames]) part(chief, name);
  for (const name of gripperNames) assert.equal(partsOf(chief, name).length, 0, `a robot without a gripper has no "${name}"`);
  assert.equal(part(chief, 'fan').parent, part(chief, 'body'));
  assert.equal(part(chief, 'fan-blades').parent, part(chief, 'fan'), 'the blades turn inside the guard');
  chief.dispose();

  // ---- each of the eight games has its robot, with what its config says it carries
  let withGripperCount = 0;
  let withFanCount = 0;
  for (const game of GAMES) {
    const config = matchOn(game).robotConfig;
    const robot = createRobotModel(config, NO_CANVAS);
    assert.equal(partsOf(robot, 'finger-left').length, config.gripper.enabled ? 1 : 0, `${game.id}: fingers`);
    assert.equal(partsOf(robot, 'fan').length, config.fan?.enabled ? 1 : 0, `${game.id}: fan`);
    if (config.gripper.enabled) withGripperCount++;
    if (config.fan?.enabled) withFanCount++;
    robot.dispose();
  }
  assert.deepEqual([GAMES.length, withGripperCount, withFanCount], [8, 7, 1], 'seven robots with a gripper, one with a fan');
});

test('every geometry of every robot is sound: whole triangles, no number that is not one, normals of length 1, no face that looks inwards from its own normals', () => {
  // (the robots of the eight games, the mTiny with its two fixed sticks, and a gripper whose two servos turn the other way)
  const backwards: RobotConfig = { ...GRIPPER_ROBOT, gripper: { ...GRIPPER_ROBOT.gripper, liftDownAngle: 120, liftUpAngle: 20, clawOpenAngle: 90, clawClosedAngle: 10 } };
  const configs = new Map<string, RobotConfig>();
  for (const config of [...GAMES.map((game) => matchOn(game).robotConfig), MTINY_ROBOT, backwards]) configs.set(JSON.stringify(config), config);
  assert.ok(configs.size >= 4, `${configs.size} different robots`);

  for (const config of configs.values()) {
    for (const kit of [NO_CANVAS, writingKit(true).kit]) {
      const model = createRobotModel(config, kit);
      stand(model, ORIGIN);
      const meshes = meshesOf(model.root);
      const who = `the robot ${config.gripper.enabled ? (config.gripper.fixedSticks ? 'with two sticks' : 'with a gripper') : 'with a fan'}`;
      let triangles = 0;
      const a = new Vector3();
      const b = new Vector3();
      const c = new Vector3();
      const n = new Vector3();
      for (const mesh of meshes) {
        const what = `${who}: ${nameOf(mesh)}`;
        const geometry = mesh.geometry;
        const position = geometry.getAttribute('position');
        const normal = geometry.getAttribute('normal');
        const uv = geometry.getAttribute('uv');
        assert.ok(position && normal && uv, `${what} has places, normals and picture coordinates`);
        assert.equal(normal.count, position.count);
        assert.equal(uv.count, position.count);
        const corners = cornersOf(geometry);
        assert.ok(corners.length > 0 && corners.length % 3 === 0, `${what}: ${corners.length} corners are whole triangles`);
        triangles += corners.length / 3;
        for (const value of [...(position.array as Float32Array), ...(normal.array as Float32Array), ...(uv.array as Float32Array)]) {
          if (!Number.isFinite(value)) assert.fail(`${what} has a number that is not one (${value})`);
        }
        for (let i = 0; i < normal.count; i++) {
          const length = Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i));
          if (Math.abs(length - 1) > 1e-3) assert.fail(`${what}: normal ${i} has the length ${length}`);
        }
        // a face is seen from the side its corners run anticlockwise on: its normals must point to that side too
        let inwards = 0;
        for (let i = 0; i < corners.length; i += 3) {
          const [p, q, r] = [corners[i], corners[i + 1], corners[i + 2]];
          a.fromBufferAttribute(position, p);
          b.fromBufferAttribute(position, q).sub(a);
          c.fromBufferAttribute(position, r).sub(a);
          b.cross(c);
          if (b.length() < 1e-6) continue; // (a sliver: it has no side)
          n.set(normal.getX(p) + normal.getX(q) + normal.getX(r), normal.getY(p) + normal.getY(q) + normal.getY(r), normal.getZ(p) + normal.getZ(q) + normal.getZ(r));
          if (b.dot(n) <= 0) inwards++;
        }
        assert.equal(inwards, 0, `${what}: faces whose normals point away from the side they are seen from`);
        // no object is mirrored (a mirrored object would show its inside)
        assert.ok(mesh.matrixWorld.determinant() > 0, `${what} is not mirrored`);
        geometry.computeBoundingSphere();
        assert.ok(Number.isFinite(geometry.boundingSphere?.radius) && (geometry.boundingSphere?.radius ?? 0) > 0, `${what} has a size`);
        // what is see-through or shines by itself neither throws nor takes a shadow
        const material = mesh.material as MeshStandardMaterial;
        if (material.transparent || material.userData.glows === true) assert.deepEqual([mesh.castShadow, mesh.receiveShadow], [false, false], `${what} is see-through or shines: no shadow`);
      }
      // ... and the body and the tyres do both
      for (const solid of paintedIn(meshes, BLUE, TYRE)) assert.deepEqual([solid.castShadow, solid.receiveShadow], [true, true], `${who}: ${nameOf(solid)} throws and takes shadows`);
      assert.ok(paintedIn(meshes, BLUE, TYRE).length >= 3, `${who} has a blue body and two black tyres`);
      // (a robot must stay light: the whole picture is drawn sixty times a second on a school laptop)
      assert.ok(meshes.length <= 64, `${who}: ${meshes.length} draw calls`);
      assert.ok(triangles <= 32000, `${who}: ${triangles} triangles`);
      assert.ok(triangles > 5000, `${who} is more than a box: ${triangles} triangles`);
      model.dispose();
    }
  }
});

// =============================================================================================
// It is the real robot: its blue metal, the frame of its arm, the bracket of its sensor, its clear cases
// =============================================================================================

/** The corners of these meshes as the robot has them: to its right, ahead of its axle, above the mat. (The model stands on ORIGIN.) */
function cornersSeen(meshes: Mesh[]): { right: number; forward: number; height: number }[] {
  const seen: { right: number; forward: number; height: number }[] = [];
  const point = new Vector3();
  for (const mesh of meshes) {
    const position = mesh.geometry.getAttribute('position');
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
      seen.push({ right: point.x, forward: -point.z, height: point.y });
    }
  }
  return seen;
}

/** What of the gripper stands still on the body: the frame of the arm, the guide of the claw, the lift servo, the bracket of the ultrasonic sensor. */
function stillOf(model: RobotModel): Mesh[] {
  const gripper = part(model, 'gripper');
  return meshesOf(gripper).filter((mesh) => mesh.parent === gripper);
}

/**
 * The axle that joins the two sides of the frame: where its middle line is, and how thick it is.
 * It is found from above, 20 mm to the left and to the right of the middle: there nothing else
 * of the frame is between the two sides. (The model stands on ORIGIN.)
 */
function axleOf(model: RobotModel, config: RobotConfig): { forward: number; height: number; thick: number } {
  const still = stillOf(model);
  const under = (right: number, forward: number) => new Raycaster(new Vector3(right, 400, -forward), new Vector3(0, -1, 0)).intersectObjects(still, false)[0];
  const met = { from: Infinity, to: -Infinity, top: -Infinity };
  for (let forward = -config.chassisRear; forward <= config.chassisFront; forward += 0.25) {
    const [left, right] = [under(-20, forward), under(20, forward)];
    if (!left && !right) continue;
    assert.ok(left && right && paintedIn([left.object as Mesh, right.object as Mesh], STEEL).length === 2, `between the two sides of the frame there is nothing but a steel axle (${forward} mm ahead of the axle of the wheels)`);
    assert.ok(Math.abs(left.point.y - right.point.y) < 1e-6, 'the axle is level');
    met.from = Math.min(met.from, forward);
    met.to = Math.max(met.to, forward);
    met.top = Math.max(met.top, left.point.y);
  }
  assert.ok(met.to > met.from, 'an axle joins the two sides of the frame');
  // (its two ends are corners of the steel parts: the middle of those that are near the place found from above)
  const ends = cornersSeen(paintedIn(still, STEEL)).filter((c) => c.forward > met.from - 1 && c.forward < met.to + 1 && c.height > met.top - (met.to - met.from) - 1 && c.height < met.top + 0.5);
  assert.ok(ends.length >= 12 && ends.some((c) => c.right < -20) && ends.some((c) => c.right > 20), 'the axle has two ends, one on each side');
  const reach = { forward: [Infinity, -Infinity], height: [Infinity, -Infinity] };
  for (const c of ends) {
    reach.forward = [Math.min(reach.forward[0], c.forward), Math.max(reach.forward[1], c.forward)];
    reach.height = [Math.min(reach.height[0], c.height), Math.max(reach.height[1], c.height)];
  }
  return { forward: (reach.forward[0] + reach.forward[1]) / 2, height: (reach.height[0] + reach.height[1]) / 2, thick: reach.height[1] - reach.height[0] };
}

test('the body, the frame of the arm and the claw plates are one blue anodised metal, smooth enough that an edge catches the light', () => {
  const robots: [string, RobotConfig, string[]][] = [
    ['the robot with the gripper', GRIPPER_ROBOT, ['arm', 'body', 'finger-left', 'finger-right', 'gripper', 'lift-lever']],
    ['the robot with the fan', FAN_ROBOT, ['body', 'front-parts']],
  ];
  for (const [who, config, blueParts] of robots) {
    const model = createRobotModel(config, NO_CANVAS);
    const blue = paintedIn(meshesOf(model.root), BLUE);
    assert.deepEqual(blue.map((mesh) => nameOf(mesh).split(' ')[0]).sort(), blueParts, `${who}: what is blue - the body, and with a gripper the frame, the lever, the rail and the two fingers`);
    assert.equal(new Set(blue.map((mesh) => mesh.material)).size, 1, `${who}: all of it is the same metal`);
    const metal = blue[0].material as MeshStandardMaterial;
    // (the royal blue this one replaces had a metalness of 0.62 and a roughness of 0.36: the real robot shines more than that)
    assert.ok(metal.metalness > 0.62, `${who}: the blue is a metal (${metal.metalness})`);
    assert.ok(metal.roughness < 0.36, `${who}: it is smooth: a face turned to the lamp shines (${metal.roughness})`);
    assert.deepEqual([metal.transparent, metal.opacity], [false, 1], `${who}: and solid`);
    model.dispose();
  }
});

test('the arm has the frame of the real robot: on each side a beam leans back from the front of the body to a pivot above the shield, a thin axle joins the two sides, and no gate stands on the nose', () => {
  const config = GRIPPER_ROBOT;
  const model = createRobotModel(config, NO_CANVAS);
  stand(model, ORIGIN);
  const body = part(model, 'body');
  const ownOfBody = meshesOf(body).filter((mesh) => mesh.parent === body);
  const still = stillOf(model);
  assert.equal(paintedIn(still, BLUE).length, 1, 'the beams of the frame are one blue mesh');
  const beams = cornersSeen(paintedIn(still, BLUE));
  /** the highest corner of the beams between two distances ahead of the axle */
  const highest = (from: number, to: number): number => beams.reduce((high, c) => (c.forward >= from && c.forward < to ? Math.max(high, c.height) : high), -Infinity);

  // ---- the pivot: the highest point of the frame, above the CyberPi and over the front of the shield - not on the nose
  const pivot = beams.reduce((high, c) => (c.height > high.height ? c : high));
  const shield = reachOf(paintedIn(ownOfBody, SMOKE), ORIGIN);
  assert.ok(pivot.height > config.chassisHeight + 10, `the pivot stands above the CyberPi (${pivot.height} mm high)`);
  assert.ok(pivot.forward > shield.forward[1] - 12 && pivot.forward < shield.forward[1] + 6, `the pivot is over the front of the shield (${pivot.forward} mm ahead of the axle; the shield ends at ${shield.forward[1]})`);
  assert.ok(pivot.forward < config.chassisFront / 2, 'that is behind the middle of the front half of the robot');

  // ---- seen from the side the frame is a wedge: from the pivot its top falls all the way to the front of the body
  const slice = 8;
  const tops: number[] = [];
  for (let from = pivot.forward; from < config.chassisFront; from += slice) tops.push(highest(from, from + slice));
  assert.ok(tops.length >= 7 && tops.every((top) => Number.isFinite(top)), `the frame runs from the pivot to the nose (${tops.map((top) => top.toFixed(0))})`);
  for (let i = 1; i < tops.length; i++) assert.ok(tops[i] < tops[i - 1], `the top of the frame falls towards the front (${tops.map((top) => top.toFixed(1))})`);
  assert.ok(tops[tops.length - 1] < config.chassisHeight / 4, `at the nose only the feet of the guide are left of it (${tops[tops.length - 1]} mm high)`);
  assert.ok(highest(config.chassisFront - 20, Infinity) < config.chassisHeight / 2, 'the beams begin low on the front of the body');

  // ---- the two sides are alike, and stand beside the body: nothing blue of the frame is over the deck
  const hull = reachOf(paintedIn(ownOfBody, BLUE), ORIGIN);
  const frame = reachOf(paintedIn(still, BLUE), ORIGIN);
  assert.ok(Math.abs(frame.right[0] + frame.right[1]) <= EPS, `the frame is as far to the left as to the right (${says(frame.right)})`);
  const overDeck = beams.filter((c) => c.height > hull.height[1] + EPS);
  assert.ok(overDeck.length > 100 && overDeck.every((c) => Math.abs(c.right) >= hull.right[1] - EPS), `above the deck the beams stand beside the body, which is ${says(hull.right)} wide`);
  for (const side of [-1, 1]) assert.ok(overDeck.some((c) => c.right * side > 0 && c.height > config.chassisHeight), `the ${side < 0 ? 'left' : 'right'} side rises above the CyberPi`);

  // ---- a strut stands under the pivot: below the pivot the frame has two legs on the side of the body, one behind the other
  const legs = beams.filter((c) => c.right > 0 && c.height > hull.height[1] && c.height < hull.height[1] + 10);
  const feet = [Math.min(...legs.map((c) => c.forward)), Math.max(...legs.map((c) => c.forward))];
  assert.ok(feet[1] - feet[0] > 30, `the leaning beam and the strut stand ${feet[1] - feet[0]} mm apart on the body`);
  assert.ok(feet[0] > config.wheelDiameter / 2, `the strut stands ahead of the wheel (${feet[0]} mm ahead of the axle)`);
  assert.ok(Math.abs((feet[0] + feet[1]) / 2 - pivot.forward) > 10, 'the pivot is over the strut, not over the middle between the two feet: the frame leans back');

  // ---- no gate on the nose: ahead of the body nothing of the frame stands higher than the deck but the two thin rods
  // of the guide, and nothing joins their tops
  const onNose = cornersSeen(still).filter((c) => c.forward > hull.forward[1] && c.height > hull.height[1] + 5);
  for (const side of [-1, 1]) {
    const rod = onNose.filter((c) => c.right * side > 0).map((c) => c.right * side);
    assert.ok(rod.length > 0 && Math.max(...rod) - Math.min(...rod) < 6, `the guide rod on the ${side < 0 ? 'left' : 'right'} is thin (${Math.min(...rod)} .. ${Math.max(...rod)})`);
    assert.ok(Math.min(...rod) > hull.right[1] - 12, 'it stands at the side of the nose, clear of the sensor');
  }
  const rodTop = Math.max(...onNose.map((c) => c.height));
  assert.ok(rodTop < pivot.height - 15, `the rods end well below the pivot (${rodTop} mm): the highest point of the robot is the pivot, not its nose`);

  // ---- a thin axle joins the two sides: it runs through a hole of each leaning beam
  const axle = axleOf(model, config);
  assert.ok(axle.thick > 3 && axle.thick < 5, `the axle is thin (${axle.thick} mm), not a beam`);
  assert.ok(axle.forward > pivot.forward + 10 && axle.height < pivot.height - 20 && axle.height > hull.height[1] + 10, `it is on the leaning beams, between the deck and the pivot (${axle.forward} ahead, ${axle.height} high)`);
  const hole = beams.filter((c) => Math.hypot(c.forward - axle.forward, c.height - axle.height) < axle.thick / 2 + 0.5);
  assert.ok(hole.some((c) => c.right < 0) && hole.some((c) => c.right > 0), 'each leaning beam has a hole where the axle is');
  for (const c of hole) assert.ok(Math.abs(Math.hypot(c.forward - axle.forward, c.height - axle.height) - axle.thick / 2) < 0.05, 'the axle fills the hole it runs through');
  model.dispose();
});

test('the ultrasonic sensor is mounted on the arm: a black bracket lies on the sensor, in the middle, and rises to the axle of the frame', () => {
  const config = GRIPPER_ROBOT;
  const model = createRobotModel(config, NO_CANVAS);
  stand(model, ORIGIN);
  const still = stillOf(model);
  const sonar = reachOf(meshesOf(part(model, 'ultrasonic')), ORIGIN);
  const axle = axleOf(model, config);
  // (the other black things that stand still are at the sides: the lift servo, the caps of the two guide rods)
  const bracket = cornersSeen(paintedIn(still, BLACK)).filter((c) => Math.abs(c.right) < 15);
  assert.ok(bracket.length > 50, 'the frame has a black bracket in the middle');
  const of = (pick: (c: { right: number; forward: number; height: number }) => number): [number, number] => [Math.min(...bracket.map(pick)), Math.max(...bracket.map(pick))];
  const [right, forward, height] = [of((c) => c.right), of((c) => c.forward), of((c) => c.height)];
  assert.ok(Math.abs(right[0] + right[1]) <= EPS && right[1] - right[0] >= 10 && right[1] - right[0] < sonar.right[1] - sonar.right[0], `it is in the middle, a strap narrower than the sensor (${says(right)})`);
  // it lies on the top of the sensor and reaches over its bar, behind the place the beam starts from
  assert.ok(height[0] <= sonar.height[1] + EPS && height[0] > sonar.height[1] - 2, `it lies on the top of the sensor (${height[0]}; the sensor ends at ${sonar.height[1]})`);
  assert.ok(forward[1] > (sonar.forward[0] + sonar.forward[1]) / 2 && forward[1] < config.ultrasonic.forward - 2, `it reaches over the bar of the sensor and ends behind its eyes (${says(forward)}; the sensor is ${says(sonar.forward)})`);
  // ... and it rises to the axle of the frame and is clamped round it
  assert.ok(forward[0] < axle.forward && height[1] > axle.height + axle.thick / 2, `it rises to the axle (${says(height)} high; the axle is ${axle.height} high, ${axle.forward} ahead)`);
  const clamp = new Raycaster(new Vector3(0, 400, -axle.forward), new Vector3(0, -1, 0)).intersectObjects(still, false)[0];
  assert.ok(clamp && paintedIn([clamp.object as Mesh], BLACK).length === 1 && clamp.point.y > axle.height + axle.thick / 2 + 1, 'in the middle the axle is inside the clamp of the bracket');
  // between the sensor and the axle it is one strap: seen from above there is black all the way, and it only rises towards the axle
  let last = -Infinity;
  for (let at = forward[1] - 0.5; at > axle.forward; at -= 1) {
    const met = new Raycaster(new Vector3(0, 400, -at), new Vector3(0, -1, 0)).intersectObjects(still, false)[0];
    assert.ok(met && paintedIn([met.object as Mesh], BLACK).length === 1, `the strap has no gap (${at.toFixed(1)} mm ahead of the axle)`);
    assert.ok(met.point.y >= last - EPS, `the strap rises towards the axle (${at.toFixed(1)} mm ahead of the axle: ${met.point.y})`);
    last = met.point.y;
  }
  // ... and it hangs together: from the foot on the sensor, by touch, to the clamp round the axle
  // (the strap leans: the box around it reaches from its lower end to its upper end)
  const pieces = piecesOf(paintedIn(still, BLACK)).filter((piece) => Math.max(-piece.box.min.x, piece.box.max.x) < 15);
  const joined = new Set([pieces.reduce((low, piece) => (piece.box.min.y < low.box.min.y ? piece : low))]);
  for (let before = 0; before < joined.size; ) {
    before = joined.size;
    for (const piece of pieces) if ([...joined].some((other) => other.box.clone().expandByScalar(0.1).intersectsBox(piece.box))) joined.add(piece);
  }
  const loose = pieces.filter((piece) => !joined.has(piece)).map((piece) => `${says([piece.box.min.y, piece.box.max.y])} up, ${says([-piece.box.max.z, -piece.box.min.z])} ahead`);
  assert.deepEqual(loose, [], `no piece of the bracket floats over the rest (${pieces.length} pieces)`);
  assert.ok(pieces.length >= 3 && [...joined].some((piece) => piece.box.max.y > axle.height + axle.thick / 2), 'the foot, the strap and the clamp are one bracket');
  // a robot without a gripper has no arm to mount it on: its sensor sits in the front of the body, as before
  const chief = createRobotModel(FAN_ROBOT, NO_CANVAS);
  assert.equal(partsOf(chief, 'gripper').length, 0);
  chief.dispose();
  model.dispose();
});

test('the CyberPi has a clear case, like the shield under it: the dark blue board shows through its lid, and the screen, the joystick, the buttons and the lights are on top of it', () => {
  for (const [who, config] of [['the robot with the gripper', GRIPPER_ROBOT], ['the robot with the fan', FAN_ROBOT]] as const) {
    const model = createRobotModel(config, NO_CANVAS);
    stand(model, ORIGIN);
    const pi = part(model, 'cyberpi');
    const body = part(model, 'body');
    const own = meshesOf(pi).filter((mesh) => mesh.parent === pi && !mesh.name);
    const clear = paintedIn(own, SMOKE);
    const board = paintedIn(own, BOARD);
    assert.deepEqual([clear.length, board.length], [1, 1], `${who}: the CyberPi has a case and a board`);
    const plastic = clear[0].material as MeshStandardMaterial;
    assert.ok(plastic.transparent && plastic.opacity > 0.2 && plastic.opacity < 0.6 && plastic.depthWrite === false, `${who}: the case is see-through (${plastic.opacity})`);
    const shield = paintedIn(meshesOf(body).filter((mesh) => mesh.parent === body), SMOKE);
    assert.ok(shield.length === 1 && shield[0].material === plastic, `${who}: it is the clear plastic of the case of the shield`);

    // the board is inside the case, and the case is the whole CyberPi but what is on its lid
    const [outside, inside] = [reachOf(clear, ORIGIN), reachOf(board, ORIGIN)];
    for (const side of ['right', 'forward', 'height'] as const) {
      assert.ok(inside[side][0] > outside[side][0] + 1 && inside[side][1] < outside[side][1] - 1, `${who}: the board is inside the case (${side}: ${says(inside[side])} in ${says(outside[side])})`);
    }
    assert.ok(inside.right[1] - inside.right[0] > 0.85 * (outside.right[1] - outside.right[0]) && inside.forward[1] - inside.forward[0] > 0.8 * (outside.forward[1] - outside.forward[0]), `${who}: the board fills the case`);
    assert.ok(outside.height[0] >= reachOf(shield, ORIGIN).height[1] - EPS, `${who}: the CyberPi lies on the case of the shield`);

    // seen from above through the lid: over a free corner of the board the first thing is the lid, the next the board
    const down = new Raycaster(new Vector3(inside.right[0] + 1.5, 400, -(inside.forward[0] + 1.5)), new Vector3(0, -1, 0)).intersectObject(model.root, true);
    assert.deepEqual([down[0]?.object, down[1]?.object], [clear[0], board[0]], `${who}: the board is seen through the lid of the case (${down.slice(0, 2).map((hit) => nameOf(hit.object as Mesh))})`);

    // what the students use is on the lid, not in the case: the screen, the five lights, the joystick and the two buttons
    const lid = outside.height[1];
    const at = new Vector3();
    for (const name of ['screen', 'led-0', 'led-1', 'led-2', 'led-3', 'led-4']) assert.ok(part(model, name).getWorldPosition(at).y > lid, `${who}: the ${name} is on the lid (${at.y}; the lid is at ${lid})`);
    const knobs = cornersSeen(paintedIn(own, '#9ca3af')).filter((c) => c.height > lid + 0.5);
    assert.ok(knobs.some((c) => c.right < -15) && knobs.some((c) => c.right > 15), `${who}: the joystick on the left and the buttons on the right stand out of the lid`);
    assert.ok(reachOf(meshesOf(pi), ORIGIN).height[1] <= config.chassisHeight, `${who}: and all of it is under the top of the box the engine collides with`);
    model.dispose();
  }
});

// =============================================================================================
// The picture agrees with the physics
// =============================================================================================

test('the two fingers are the two boxes of the engine: for every gap, at every height of the arm, wherever the robot stands', () => {
  const g = GRIPPER_ROBOT.gripper;
  const model = createRobotModel(GRIPPER_ROBOT, NO_CANVAS);
  const base = atStart(FIRE_RESCUE);

  // before the first update the model shows the start of a match: arm down, claw open
  stand(model, base.pose);
  assertFingersAgree(model, GRIPPER_ROBOT, base, 'as built');
  assert.deepEqual([base.gripper.height, base.gripper.gap], [g.liftDownHeight, g.clawOpenGap]);

  // open, closed, closed on a person or a bucket (40 mm), and between; down, up, and between
  const gaps = [g.clawOpenGap, g.clawClosedGap, 40, (g.clawOpenGap + g.clawClosedGap) / 2, 57.3, 21.9];
  const heights = [g.liftDownHeight, g.liftUpHeight, (g.liftDownHeight + g.liftUpHeight) / 2, 12.5, 68.25];
  let states = 0;
  for (const pose of POSES) {
    for (const gap of gaps) {
      for (const height of heights) {
        const robot = withGripper({ ...base, pose }, GRIPPER_ROBOT, height, gap, gap === 40 ? 'person:blue' : null);
        model.update(robot, states * 0.016);
        stand(model, pose);
        assertFingersAgree(model, GRIPPER_ROBOT, robot, `gap ${gap}, height ${height}, heading ${Math.round(pose.heading / DEG)}`);
        states++;
      }
    }
  }
  assert.equal(states, 90);

  // each finger grips with a flat plate: the face that looks at the other finger is closed (but for its round holes) and
  // lies in the very face of the engine's box, so what the claw holds is seen to touch it; the outer side is open
  // (and behind each finger the block it slides on: as wide as the finger, ending where the finger begins)
  for (const gap of [g.clawOpenGap, 40, g.clawClosedGap]) {
    const robot = withGripper({ ...base, pose: POSES[1] }, GRIPPER_ROBOT, 20, gap);
    model.update(robot, 0);
    stand(model, robot.pose);
    const side = g.fingerLength * g.fingerHeight;
    for (const [name, inner, outer] of [['left', -gap / 2, -gap / 2 - g.fingerThickness], ['right', gap / 2, gap / 2 + g.fingerThickness]] as const) {
      const finger = meshesOf(part(model, `finger-${name}`));
      const gripping = areaInPlane(finger, robot.pose, inner);
      const back = areaInPlane(finger, robot.pose, outer);
      assert.ok(gripping > 0.6 * side && gripping <= side, `gap ${gap}: the ${name} finger grips with a plate in the face of its box (${gripping.toFixed(0)} of ${side} mm2)`);
      assert.ok(back < 0.3 * side, `gap ${gap}: the ${name} finger is open on its outer side (${back.toFixed(0)} mm2)`);
      const slider = reachOf(meshesOf(part(model, `slider-${name}`)), robot.pose);
      assert.ok(Math.abs(slider.right[0] - Math.min(inner, outer)) <= EPS && Math.abs(slider.right[1] - Math.max(inner, outer)) <= EPS, `gap ${gap}: the block of the ${name} finger is right behind it (${says(slider.right)})`);
      assert.ok(Math.abs(slider.forward[1] - (g.gripForward - g.fingerLength / 2)) <= EPS && slider.forward[0] > GRIPPER_ROBOT.chassisFront, `gap ${gap}: it ends where the finger begins, ahead of the body (${says(slider.forward)})`);
      assert.ok(slider.height[0] >= 20 && slider.height[1] <= 20 + g.fingerHeight, `gap ${gap}: it is no higher than the finger (${says(slider.height)})`);
    }
  }

  // the plates of the real claw have round ends: seen from the side, the four corners of the engine's box are left empty
  model.update(withGripper({ ...base, pose: ORIGIN }, GRIPPER_ROBOT, 20, 40), 0);
  stand(model, ORIGIN);
  for (const name of ['finger-left', 'finger-right']) {
    const corners = cornersSeen(meshesOf(part(model, name)));
    assert.ok(corners.length > 500);
    for (const c of corners) {
      const fromEnd = g.fingerLength / 2 - Math.abs(c.forward - g.gripForward);
      const fromEdge = g.fingerHeight / 2 - Math.abs(c.height - 20 - g.fingerHeight / 2);
      if (fromEnd < 1.5 && fromEdge < 1.5) assert.fail(`the ${name} has a square corner (${fromEnd.toFixed(2)} mm from its end, ${fromEdge.toFixed(2)} mm from its edge)`);
    }
  }

  // the fingers follow the gripper, not the servos: a claw that is stopped by what it holds is as wide as the engine has it
  const stopped = withGripper(base, GRIPPER_ROBOT, 30, 40, 'person:blue');
  stopped.servos[g.clawServo].target = g.clawClosedAngle;
  model.update(stopped, 0);
  stand(model, stopped.pose);
  assertFingersAgree(model, GRIPPER_ROBOT, stopped, 'a claw stopped by what it holds');
  model.dispose();

  // the same with a gripper whose servos turn the other way and whose fingers are shorter, thinner and higher
  const other: RobotConfig = {
    ...GRIPPER_ROBOT,
    gripper: { ...g, liftDownAngle: 120, liftUpAngle: 20, clawOpenAngle: 90, clawClosedAngle: 10, gripForward: 150, fingerLength: 36, fingerThickness: 5, fingerHeight: 26, clawOpenGap: 70, clawClosedGap: 12, liftDownHeight: 8, liftUpHeight: 60 },
  };
  const second = createRobotModel(other, NO_CANVAS);
  for (const [height, gap] of [[8, 70], [60, 12], [31, 44], [8, 12], [60, 70]] as const) {
    const robot = withGripper({ ...base, pose: POSES[1] }, other, height, gap);
    second.update(robot, 0);
    stand(second, robot.pose);
    assertFingersAgree(second, other, robot, `another gripper, gap ${gap}, height ${height}`);
  }
  second.dispose();

  // the two sticks of the mTiny are the engine's two boxes too (a claw that never moves)
  const sticks = createRobotModel(MTINY_ROBOT, NO_CANVAS);
  assert.equal(partsOf(sticks, 'lift-lever').length + partsOf(sticks, 'claw-horn').length + partsOf(sticks, 'slider-left').length, 0, 'two fixed sticks have no servo, no lever and no rail');
  const cadet: RobotState = { ...base, pose: POSES[2], gripper: { height: MTINY_ROBOT.gripper.liftDownHeight, gap: MTINY_ROBOT.gripper.clawOpenGap, holding: null } };
  stand(sticks, cadet.pose);
  assertFingersAgree(sticks, MTINY_ROBOT, cadet, 'the mTiny as built');
  sticks.update(cadet, 0);
  stand(sticks, cadet.pose);
  assertFingersAgree(sticks, MTINY_ROBOT, cadet, 'the mTiny');
  sticks.dispose();
});

/** Fire Rescue: the robot stands 200 mm south of the blue person, facing it, and then does this. */
const PERSON = 'person:blue';
function rescueMatch(play: Script): Simulation<unknown> {
  const person = matchOn(FIRE_RESCUE).world.bodies.find((b) => b.id === PERSON);
  assert.ok(person, 'Fire Rescue has a blue person');
  return matchOn(FIRE_RESCUE, play, { x: person.x, y: person.y + 200, heading: 0 });
}

/**
 * Plays a match tick by tick, the model (one that was built without a canvas) following it as on
 * the stage; `each` looks at every tick (and makes nothing of three.js itself). In the whole
 * match no update may make anything: no geometry, no material, no picture, no object.
 */
function follow(sim: Simulation<unknown>, model: RobotModel, ticks: number, each: (tick: number) => void): void {
  sim.start();
  const made = madeBy(() => {
    for (let tick = 0; tick < ticks; tick++) {
      sim.step(1);
      sim.drainEvents();
      model.update(sim.world.robot, sim.world.time);
      stand(model, sim.world.robot.pose);
      each(tick);
    }
  });
  assert.deepEqual(made, NOTHING, `${ticks} updates of a match make nothing`);
}

test('in a match of Fire Rescue the fingers stay the engine\'s boxes while the claw closes on a person, lifts it, carries it, lowers it and lets go', () => {
  const g = GRIPPER_ROBOT.gripper;
  const sim = rescueMatch(function* (io) {
    yield* drive(io, 58); // the person now stands in the gripping centre
    io.setServo(g.clawServo, g.clawClosedAngle);
    yield* waitUntil(() => io.servoDone(g.clawServo));
    yield* sleep(5);
    io.setServo(g.liftServo, g.liftUpAngle);
    yield* waitUntil(() => io.servoDone(g.liftServo));
    yield* turn(io, 70);
    yield* drive(io, 60);
    io.setServo(g.liftServo, 35);
    yield* waitUntil(() => io.servoDone(g.liftServo));
    yield* sleep(5);
    io.setServo(g.liftServo, g.liftDownAngle);
    yield* waitUntil(() => io.servoDone(g.liftServo));
    io.setServo(g.clawServo, g.clawOpenAngle);
    yield* waitUntil(() => io.servoDone(g.clawServo));
    yield* drive(io, -60);
  });
  const model = createRobotModel(sim.robotConfig, NO_CANVAS);
  /** for how many ticks the match showed the claw ... */
  const seen = { open: 0, closing: 0, 'holding the person': 0, 'up with it': 0, 'between down and up with it': 0, 'down again with it': 0, 'open again': 0 };
  follow(sim, model, 500, (tick) => {
    const robot = sim.world.robot;
    assertFingersAgree(model, sim.robotConfig, robot, `tick ${tick}`);
    const { height, gap, holding } = robot.gripper;
    if (!holding && gap === g.clawOpenGap && seen['holding the person'] === 0) seen.open++;
    if (!holding && gap < g.clawOpenGap) seen.closing++;
    if (holding) seen['holding the person']++;
    if (holding && height === g.liftUpHeight) seen['up with it']++;
    if (holding && height > g.liftDownHeight && height < g.liftUpHeight) seen['between down and up with it']++;
    if (holding && height === g.liftDownHeight && seen['up with it'] > 0) seen['down again with it']++;
    if (!holding && gap === g.clawOpenGap && seen['holding the person'] > 0) seen['open again']++;
  });
  for (const [what, ticks] of Object.entries(seen)) assert.ok(ticks > 0, `the match showed the claw ${what} (${JSON.stringify(seen)})`);
  assert.equal(sim.world.robot.gripper.holding, null);
  const person = sim.world.bodies.find((b) => b.id === PERSON) as Body;
  assert.ok(Math.hypot(person.x - person.home.x, person.y - person.home.y) > 50, 'the person was carried away');
  model.dispose();
});

test('the body stays inside the box the engine collides with and stands on the mat; the frame of the gripper stays inside it in plan', () => {
  let robots = 0;
  for (const config of [GRIPPER_ROBOT, FAN_ROBOT, matchOn(LOCKER_ROOM).robotConfig]) {
    const model = createRobotModel(config, NO_CANVAS);
    const who = config.fan?.enabled ? 'the robot with the fan' : 'the robot with the gripper';
    const g = config.gripper;
    const arms: [number, number][] = g.enabled ? [[g.liftDownHeight, g.clawOpenGap], [g.liftUpHeight, g.clawClosedGap], [(g.liftDownHeight + g.liftUpHeight) / 2, 40]] : [[0, 0]];
    for (const [i, pose] of POSES.entries()) {
      // (the arm down and the claw open, the arm up and the claw closed, and between)
      const [height, gap] = arms[i % arms.length];
      if (g.enabled) model.update(withGripper(atStart(FIRE_RESCUE), config, height, gap), 0);
      stand(model, pose);
      const chassis = robotShapesAt(config, pose)[0];
      const frame = frameOf(chassis);
      const where = `${who}, heading ${Math.round(pose.heading / DEG)}${g.enabled ? `, arm at ${height}` : ''}`;

      // the body with everything on it: the shield, the CyberPi, the sensors, the fan - and the wheels
      const body = reachOf(meshesOf(part(model, 'body')), frame);
      assertInside(body, chassis, 0, config.chassisHeight, `${where}: the body`);
      const wheels = reachOf(meshesOf(part(model, 'wheel-left'), part(model, 'wheel-right')), frame);
      assertInside(wheels, chassis, 0, config.chassisHeight, `${where}: the wheels`);
      // it is as long as the box (the sensor at the front, the body at the rear) and nearly as high
      assert.ok(body.forward[1] >= chassis.l / 2 - EPS, `${where}: the body reaches the front of its box (${says(body.forward)})`);
      assert.ok(body.forward[0] <= -chassis.l / 2 + 3, `${where}: the body reaches the rear of its box (${says(body.forward)})`);
      assert.ok(body.height[1] >= config.chassisHeight - 2, `${where}: the body is as high as its box (${says(body.height)})`);
      // it stands on the mat: on its two wheels and on the ball under its front, and nothing is in the mat
      assert.ok(Math.abs(wheels.height[0]) <= EPS, `${where}: the wheels stand on the mat (${wheels.height[0]})`);
      assert.ok(Math.abs(body.height[0]) <= EPS, `${where}: the ball under the front touches the mat (${body.height[0]})`);
      const whole = reachOf(meshesOf(model.root), frame);
      assert.ok(whole.height[0] >= -EPS, `${where}: nothing is below the mat (${whole.height[0]})`);

      if (config.gripper.enabled) {
        // what of the gripper stands still on the body (the frame of the arm, the guide of the claw, the lift servo): inside the box in plan
        const arm = part(model, 'arm');
        const gripper = part(model, 'gripper');
        const fixed = meshesOf(gripper).filter((mesh) => mesh.parent === gripper);
        assert.ok(fixed.length >= 2);
        assertInside(reachOf(fixed, frame), chassis, 0, Infinity, `${where}: the frame of the arm, the guide of the claw and the lift servo`);
        // the lever and its rod swing beside the body: no wider than the box, not behind it, and hardly ahead of it
        // (the tip of the lever, when it is level, is 5.75 mm ahead of the front of the box, 81 mm up, on the left)
        const swing = reachOf(meshesOf(part(model, 'lift-lever'), part(model, 'lift-rod')), frame);
        assert.ok(swing.right[0] >= -chassis.w / 2 - EPS && swing.right[1] <= chassis.w / 2 + EPS && swing.forward[0] >= -chassis.l / 2, `${where}: the lever and its rod are beside the body, inside the width of the box (${says(swing.right)})`);
        assert.ok(swing.forward[1] <= chassis.l / 2 + 6, `${where}: the lever is at most 6 mm ahead of the front of the box (${says(swing.forward)})`);
        assert.ok(swing.height[0] > g.liftDownHeight, `${where}: the lever and its rod are clear of the mat`);
        // what rides on the arm is no wider than the box, and nothing of it is behind the box
        const carriage = reachOf(meshesOf(arm), frame);
        assert.ok(carriage.right[0] >= -chassis.w / 2 - EPS && carriage.right[1] <= chassis.w / 2 + EPS, `${where}: the carriage is no wider than the robot (${says(carriage.right)})`);
        assert.ok(carriage.forward[0] >= -chassis.l / 2, `${where}: nothing of the carriage is behind the robot`);
      }
    }

    // the wheels: where the track width has their contact points, as wide apart as the engine turns the robot on
    stand(model, ORIGIN);
    const at = new Vector3();
    assert.deepEqual(part(model, 'wheel-right').getWorldPosition(at).toArray(), [config.trackWidth / 2, config.wheelDiameter / 2, 0], `${who}: the right wheel is on the axle, half the track width from the middle`);
    assert.deepEqual(part(model, 'wheel-left').getWorldPosition(at).toArray(), [-config.trackWidth / 2, config.wheelDiameter / 2, 0]);
    for (const name of ['wheel-left', 'wheel-right']) {
      const wheel = reachOf(meshesOf(part(model, name)), ORIGIN);
      assert.ok(Math.abs(Math.abs((wheel.right[0] + wheel.right[1]) / 2) - config.trackWidth / 2) < 0.5, `${who}: the ${name} stands with its middle on the track (${says(wheel.right)})`);
      assert.ok(Math.abs(wheel.height[1] - config.wheelDiameter) <= EPS && Math.abs(wheel.forward[1] - config.wheelDiameter / 2) < 0.5, `${who}: the ${name} has the diameter of the config (${says(wheel.height)})`);
      // the tyre is smooth, as on the real robot: the fine ribs it stands on are less than half a millimetre high
      const rubber = reachOf(paintedIn(meshesOf(part(model, name)), TYRE), ORIGIN);
      assert.ok(rubber.height[1] < config.wheelDiameter && rubber.height[1] > config.wheelDiameter - 0.5, `${who}: the ribs of the ${name} are fine (the rubber ends at ${rubber.height[1]} of ${config.wheelDiameter})`);
    }
    model.dispose();
    robots++;
  }
  assert.equal(robots, 3);
});

test('the wheels stand on the mat at every angle they are turned to, and never dig into it', () => {
  const model = createRobotModel(GRIPPER_ROBOT, NO_CANVAS);
  const base = atStart(FIRE_RESCUE);
  stand(model, ORIGIN);
  let lowest = Infinity;
  let highest = -Infinity;
  for (let i = 0; i < 120; i++) {
    const robot = structuredClone(base);
    robot.left.angleDeg = i * 1.37;
    robot.right.angleDeg = -i * 2.11 + 400;
    model.update(robot, 0);
    model.root.updateMatrixWorld(true);
    for (const name of ['wheel-left', 'wheel-right']) {
      const low = reachOf(meshesOf(part(model, name)), ORIGIN).height[0];
      lowest = Math.min(lowest, low);
      highest = Math.max(highest, low);
    }
  }
  // (the tyre stands on fine ribs: between two ribs it hangs a hair above the mat, and the edge of a rib dips a hair into it)
  assert.ok(lowest >= -0.05, `a wheel is never below the mat (${lowest})`);
  assert.ok(highest <= 0.5, `a wheel never hangs above the mat (${highest})`);
  model.dispose();
});

test('the sensors sit where the config has them look out: the ultrasonic sensor, the line sensor, the colour sensor at the claw, the fixed colour sensor - and the fan', () => {
  const EYE_COLOURS = ['#ef4444', '#22c55e', '#3b82f6'];
  for (const config of [GRIPPER_ROBOT, FAN_ROBOT]) {
    const model = createRobotModel(config, NO_CANVAS);
    const who = config.fan?.enabled ? 'the robot with the fan' : 'the robot with the gripper';
    for (const pose of POSES) {
      stand(model, pose);
      // ---- the ultrasonic sensor: the beam of the engine starts at (forward, height), in the middle
      const sonar = part(model, 'ultrasonic');
      const start = placeAhead(pose.x, pose.y, pose.heading, config.ultrasonic.forward, 0, config.ultrasonic.height);
      const at = sonar.getWorldPosition(new Vector3()).toArray();
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(at[k] - start[k]) < 1e-9, `${who}: the ultrasonic sensor is where its beam starts (${at} / ${start})`);
      const eyes = reachOf(meshesOf(sonar), pose);
      assert.ok(Math.abs(eyes.forward[1] - config.ultrasonic.forward) <= EPS, `${who}: the eyes end where the beam starts, ${config.ultrasonic.forward} mm ahead of the axle (${says(eyes.forward)})`);
      assert.ok(Math.abs((eyes.height[0] + eyes.height[1]) / 2 - config.ultrasonic.height) <= EPS, `${who}: the eyes are at the height of the beam (${says(eyes.height)})`);
      assert.ok(Math.abs(eyes.right[0] + eyes.right[1]) <= EPS, `${who}: the two eyes are as far to the left as to the right (${says(eyes.right)})`);
      assert.ok(eyes.height[0] > 0, `${who}: the sensor is clear of the mat`);
    }

    // ---- the line sensor under the front: its four windows are over the four probes of the engine (forward, probeOffsets), just above the mat
    {
      stand(model, POSES[1]);
      const white = paintedIn(meshesOf(part(model, 'body')).filter((mesh) => mesh.parent === part(model, 'body')), '#e9eef4');
      assert.equal(white.length, 1, `${who}: the white parts of the body are one mesh`);
      const position = white[0].geometry.getAttribute('position');
      const point = new Vector3();
      const windows = config.quadRgb.probeOffsets.map(() => ({ right: [Infinity, -Infinity] as [number, number], forward: [Infinity, -Infinity] as [number, number], points: 0 }));
      for (let i = 0; i < position.count; i++) {
        point.fromBufferAttribute(position, i).applyMatrix4(white[0].matrixWorld);
        // (the lowest white things of the body: nothing else white is within 5 mm of the mat)
        if (point.y > 5) continue;
        assert.ok(point.y > 3, `${who}: a window of the line sensor is clear of the mat (${point.y})`);
        const local = worldToLocal(POSES[1], { x: point.x, y: point.z });
        const nearest = windows[config.quadRgb.probeOffsets.reduce((best, offset, k, all) => (Math.abs(offset - local.right) < Math.abs(all[best] - local.right) ? k : best), 0)];
        nearest.right = [Math.min(nearest.right[0], local.right), Math.max(nearest.right[1], local.right)];
        nearest.forward = [Math.min(nearest.forward[0], local.forward), Math.max(nearest.forward[1], local.forward)];
        nearest.points++;
      }
      for (const [k, offset] of config.quadRgb.probeOffsets.entries()) {
        const seen = windows[k];
        assert.ok(seen.points >= 8, `${who}: probe ${k} has a window`);
        assert.ok(Math.abs((seen.right[0] + seen.right[1]) / 2 - offset) < 1e-3 && Math.abs((seen.forward[0] + seen.forward[1]) / 2 - config.quadRgb.forward) < 1e-3, `${who}: the window of probe ${k} is over the probe: ${offset} to the right, ${config.quadRgb.forward} ahead (${says(seen.right)}, ${says(seen.forward)})`);
        assert.ok(seen.right[1] - seen.right[0] >= 2 * config.quadRgb.spotRadius - 2 && seen.right[1] - seen.right[0] < 8, `${who}: the window of probe ${k} is about as wide as the spot the probe reads`);
      }
    }

    // ---- the colour sensor: its eye is where the engine has it look out. A sensor that is fixed to the front has an eye
    // of three colours, as in the view from above; the sensor at the claw is a small board with a lens
    const eye = paintedIn(meshesOf(model.root), ...(config.frontColorSensor.mount ? EYE_COLOURS : [LENS]));
    assert.equal(eye.length, config.frontColorSensor.mount ? 3 : 1, `${who}: a colour sensor with ${config.frontColorSensor.mount ? 'an eye of three colours' : 'a lens'}`);
    assert.equal(paintedIn(meshesOf(model.root), ...(config.frontColorSensor.mount ? [LENS] : EYE_COLOURS)).length, 0, `${who}: one colour sensor, not two`);
    if (config.frontColorSensor.mount) {
      // fixed to the robot (lookAhead in core/engine.ts): from (mount.forward, mount.height), straight ahead
      const mount = config.frontColorSensor.mount;
      stand(model, POSES[1]);
      const reach = reachOf(eye, POSES[1]);
      assert.ok(reach.forward[1] <= mount.forward && reach.forward[0] >= mount.forward - 0.2, `${who}: the eye is on the face of the sensor, ${mount.forward} mm ahead of the axle (${says(reach.forward)})`);
      assert.ok(Math.abs((reach.height[0] + reach.height[1]) / 2 - mount.height) <= EPS, `${who}: at the height of the mount, ${mount.height} mm (${says(reach.height)})`);
      assert.ok(Math.abs(reach.right[0] + reach.right[1]) <= EPS, `${who}: in the middle`);
    } else {
      // at the claw (lookAtClaw in core/engine.ts): the engine looks straight ahead from where the fingers begin, at half
      // their height. The eye of the picture is on that line, let into the rail of the claw: behind the place the engine
      // starts to look from, and ahead of the front of the body by no more than the rail reaches (a thing the robot has
      // driven against stands flush with that front). It rides with the arm.
      const g = config.gripper;
      const base = atStart(FIRE_RESCUE);
      for (const height of [g.liftDownHeight, 33, g.liftUpHeight]) {
        const robot = withGripper({ ...base, pose: POSES[2] }, config, height, g.clawClosedGap);
        model.update(robot, 0);
        stand(model, robot.pose);
        const reach = reachOf(eye, robot.pose);
        const looksFrom = g.gripForward - g.fingerLength / 2;
        assert.ok(reach.forward[0] > config.chassisFront && reach.forward[1] <= config.chassisFront + RAIL_REACH, `${who}, arm at ${height}: the eye is in the rail of the claw, right in front of the body (${says(reach.forward)})`);
        assert.ok(reach.forward[1] < looksFrom && reach.forward[1] - reach.forward[0] < 0.2, `${who}, arm at ${height}: the eye is flat and behind the place the engine looks from, ${looksFrom} mm ahead of the axle (${says(reach.forward)})`);
        assert.ok(Math.abs((reach.height[0] + reach.height[1]) / 2 - (height + g.fingerHeight / 2)) <= EPS, `${who}, arm at ${height}: the eye is at half the height of the fingers (${says(reach.height)})`);
        assert.ok(Math.abs(reach.right[0] + reach.right[1]) <= EPS, `${who}: in the middle`);
        assert.ok(reach.right[1] < g.clawClosedGap / 2, `${who}: between the closed fingers`);
      }
    }

    // ---- the fan: its front is where the config has the air leave, in the middle
    if (config.fan?.enabled) {
      stand(model, POSES[1]);
      const fan = part(model, 'fan');
      const mouth = placeAhead(POSES[1].x, POSES[1].y, POSES[1].heading, config.fan.forward, 0, fan.position.y);
      const at = fan.getWorldPosition(new Vector3()).toArray();
      for (let k = 0; k < 3; k++) assert.ok(Math.abs(at[k] - mouth[k]) < 1e-9, `the fan is ${config.fan.forward} mm ahead of the axle, in the middle`);
      const reach = reachOf(meshesOf(fan), POSES[1]);
      assert.ok(Math.abs(reach.forward[1] - config.fan.forward) <= EPS, `the guard of the fan ends where the air leaves (${says(reach.forward)})`);
      assert.ok(Math.abs(reach.right[0] + reach.right[1]) <= EPS && reach.height[1] <= config.chassisHeight, 'the fan is in the middle, inside the box of the robot');
    }
    model.dispose();
  }
});

test('nothing stands in front of an eye: the colour sensors and the ultrasonic sensor look out freely, arm down and arm up', () => {
  const EYE_COLOURS = ['#ef4444', '#22c55e', '#3b82f6'];
  /** What is seen first on each of the lines through `spots` (x, y) by somebody who looks back at the robot from ahead of it. */
  const facing = (model: RobotModel, spots: [number, number][]): Mesh[] => spots.map(([x, y]) => seenFromAhead(model, x, y)).filter((mesh): mesh is Mesh => mesh !== null);
  /** Spots all over a disc. */
  const disc = (cx: number, cy: number, radius: number): [number, number][] => {
    const spots: [number, number][] = [[cx, cy]];
    for (const share of [0.35, 0.7, 0.92]) for (let i = 0; i < 12; i++) spots.push([cx + Math.cos((i / 12) * 2 * Math.PI) * radius * share, cy + Math.sin((i / 12) * 2 * Math.PI) * radius * share]);
    return spots;
  };

  // ---- Fire Chief: the fixed colour sensor under the fan, fan still and fan blowing
  const chief = createRobotModel(FAN_ROBOT, NO_CANVAS);
  const mount = FAN_ROBOT.frontColorSensor.mount;
  assert.ok(mount);
  for (const fanOn of [false, true]) {
    chief.update({ ...atStart(FIRE_CHIEF), fanOn }, 0.1);
    const seen = facing(chief, disc(0, mount.height, 3.5));
    assert.equal(seen.length, 37);
    for (const mesh of seen) assert.ok(paintedIn([mesh], ...EYE_COLOURS).length === 1, `the eye of the fixed colour sensor is seen from the front, fan ${fanOn ? 'on' : 'off'} (not ${nameOf(mesh)})`);
  }
  // ... and the two eyes of its ultrasonic sensor
  const eyesOf = (model: RobotModel, config: RobotConfig): [number, number][] => {
    stand(model, ORIGIN);
    const sonar = reachOf(meshesOf(part(model, 'ultrasonic')), ORIGIN);
    // (the wire mesh inside the two eyes is two discs: their outer edges and their height say where each eye is and how wide)
    const wire = reachOf(paintedIn(meshesOf(part(model, 'ultrasonic')), '#8b939e'), ORIGIN);
    assert.ok(wire.right[1] > 0 && wire.right[1] < sonar.right[1]);
    const radius = (wire.height[1] - wire.height[0]) / 2;
    return [...disc(wire.right[1] - radius, config.ultrasonic.height, radius), ...disc(wire.right[0] + radius, config.ultrasonic.height, radius)];
  };
  const sonarOf = (model: RobotModel): Object3D => part(model, 'ultrasonic');
  const chiefEyes = facing(chief, eyesOf(chief, FAN_ROBOT));
  assert.equal(chiefEyes.length, 74);
  for (const mesh of chiefEyes) assert.ok(isUnder(mesh, sonarOf(chief)), `the eyes of the ultrasonic sensor of Fire Chief are seen from the front (not ${nameOf(mesh)})`);
  chief.dispose();

  // ---- the robot with the gripper: at the two ends of the arm's travel, claw open and closed
  const g = GRIPPER_ROBOT.gripper;
  const model = createRobotModel(GRIPPER_ROBOT, NO_CANVAS);
  const base = atStart(FIRE_RESCUE);
  for (const height of [g.liftDownHeight, g.liftUpHeight]) {
    for (const gap of [g.clawOpenGap, 40, g.clawClosedGap]) {
      model.update(withGripper(base, GRIPPER_ROBOT, height, gap), 0);
      const when = `arm at ${height}, claw ${gap} wide`;
      const sonar = facing(model, eyesOf(model, GRIPPER_ROBOT));
      assert.equal(sonar.length, 74);
      for (const mesh of sonar) assert.ok(isUnder(mesh, sonarOf(model)), `${when}: the eyes of the ultrasonic sensor are seen from the front (not ${nameOf(mesh)})`);
      const clawEye = facing(model, disc(0, height + g.fingerHeight / 2, 3.5));
      assert.equal(clawEye.length, 37);
      for (const mesh of clawEye) assert.ok(paintedIn([mesh], LENS).length === 1, `${when}: the lens of the colour sensor at the claw is seen from the front (not ${nameOf(mesh)})`);
    }
  }
  model.dispose();
});

test('what the robot carries has its place: the Team Box of Locker Room on its top, a person gripped in the middle of the claw, a bucket taken from its tower', () => {
  // ---- Locker Room: the referee's box rides on the robot; nothing of the robot is in it, wherever the arm is
  const locker = matchOn(LOCKER_ROOM);
  const box = (locker.world.props ?? []).find((p) => p.frame === 'robot');
  assert.ok(box, 'Locker Room puts a box on the robot');
  const g = locker.robotConfig.gripper;
  const robot = createRobotModel(locker.robotConfig, NO_CANVAS);
  for (const [height, gap] of [[g.liftDownHeight, g.clawOpenGap], [g.liftUpHeight, g.clawClosedGap], [(g.liftDownHeight + g.liftUpHeight) / 2, 40], [g.liftUpHeight, g.clawOpenGap]] as const) {
    const state = withGripper(locker.world.robot, locker.robotConfig, height, gap);
    robot.update(state, 0);
    stand(robot, state.pose);
    const inIt = reachingInto(meshesOf(robot.root), propBox(box, state.pose), box.z, box.z + box.h);
    assert.deepEqual(inIt.map((found) => nameOf(found.mesh)), [], `arm at ${height}: nothing of the robot is inside the ${box.label}`);
  }
  robot.dispose();

  // ---- Fire Rescue: a person gripped where the claw is made to grip (the gripping centre), lifted and carried
  const sim = rescueMatch(function* (io) {
    yield* drive(io, 58);
    io.setServo(g.clawServo, g.clawClosedAngle);
    yield* waitUntil(() => io.servoDone(g.clawServo));
    io.setServo(g.liftServo, g.liftUpAngle);
    yield* waitUntil(() => io.servoDone(g.liftServo));
    yield* turn(io, 45);
  });
  const model = createRobotModel(sim.robotConfig, NO_CANVAS);
  /** Nothing of the robot is inside a thing of the field that is near it. Returns how many things were looked at. */
  const assertClear = (match: Simulation<unknown>, tick: number): number => {
    const pose = match.world.robot.pose;
    const near = match.world.bodies.filter((b) => Math.hypot(b.x - pose.x, b.y - pose.y) < 260);
    for (const body of near) {
      const inIt = reachingInto(meshesOf(model.root), boxOf(body), body.z, body.z + body.h);
      assert.deepEqual(inIt.map((found) => `${nameOf(found.mesh)}: ${found.deep.toFixed(1)} mm`), [], `tick ${tick}: nothing of the robot is inside ${body.id}${body.held ? ', which it carries' : ''}`);
    }
    return near.length;
  };
  let held = 0;
  follow(sim, model, 400, (tick) => {
    const person = sim.world.bodies.find((b) => b.id === PERSON) as Body;
    if (!person.held || tick % 7 !== 0) return;
    held += assertClear(sim, tick);
  });
  assert.ok(held > 20, `the person was carried (${held} looks)`);
  assert.equal(sim.world.robot.gripper.holding, PERSON);
  assert.equal(sim.world.robot.gripper.height, g.liftUpHeight);

  // ---- Fire Rescue: a bucket taken from its tower, the arm up and the front of the body nearly at the tower
  const TOWER = 'tower:W3';
  const BUCKET = 'bucket:blue';
  const tower = matchOn(FIRE_RESCUE).world.bodies.find((b) => b.id === TOWER) as Body;
  assert.ok(tower && tower.angle === 0, 'the tower of the blue bucket stands straight on the mat');
  const face = tower.l / 2 + sim.robotConfig.chassisFront;
  const second = matchOn(
    FIRE_RESCUE,
    function* (io) {
      io.setServo(g.liftServo, g.liftUpAngle);
      yield* waitUntil(() => io.servoDone(g.liftServo));
      yield* drive(io, 98); // the front of the body is 2 mm from the tower, the bucket in the gripping centre
      io.setServo(g.clawServo, g.clawClosedAngle);
      yield* waitUntil(() => io.servoDone(g.clawServo));
      yield* drive(io, -60);
      io.setServo(g.liftServo, 30);
      yield* waitUntil(() => io.servoDone(g.liftServo));
    },
    { x: tower.x, y: tower.y + face + 100, heading: 0 },
  );
  let looks = 0;
  let atTower = 0;
  follow(second, model, 420, (tick) => {
    if (tick % 6 !== 0) return;
    looks += assertClear(second, tick);
    const bucket = second.world.bodies.find((b) => b.id === BUCKET) as Body;
    if (bucket.held && bucket.restingOn === null && Math.abs(worldToLocal(second.world.robot.pose, tower).forward - face) < 3) atTower++;
  });
  assert.equal(second.world.robot.gripper.holding, BUCKET, 'the claw took the bucket');
  assert.ok(looks > 100 && atTower > 0, `the robot stood at the tower with the bucket in its claw (${looks} looks, ${atTower} at the tower)`);
  const towerNow = second.world.bodies.find((b) => b.id === TOWER) as Body;
  assert.ok(Math.hypot(towerNow.x - tower.x, towerNow.y - tower.y) < 1, 'the tower was not pushed');
  model.dispose();
});

// The fingers slide on a rail, and the rail is between them, ahead of the front of the body - where the engine has a
// thing the robot has driven against and gripped. So the rail is a thin strip with the colour sensor let into it, and
// nothing else of the robot is there: no servo, no housing, no beam.
test('a person the robot has driven against and gripped stands flush with the front of the body, and nothing of the robot is inside it but the thin rail of the claw', () => {
  const g = GRIPPER_ROBOT.gripper;
  const sim = rescueMatch(function* (io) {
    yield* drive(io, 85); // 10 mm further than the body has room for: the front of the body pushes the person
    io.setServo(g.clawServo, g.clawClosedAngle);
    yield* waitUntil(() => io.servoDone(g.clawServo));
  });
  const model = createRobotModel(sim.robotConfig, NO_CANVAS);
  follow(sim, model, 250, () => undefined);
  const person = sim.world.bodies.find((b) => b.id === PERSON) as Body;
  assert.equal(sim.world.robot.gripper.holding, PERSON, 'the claw holds the person');
  const along = worldToLocal(sim.world.robot.pose, person).forward;
  assert.ok(Math.abs(along - person.l / 2 - sim.robotConfig.chassisFront) < 0.5, `the person stands flush with the front of the body (${along})`);
  const inIt = reachingInto(meshesOf(model.root), boxOf(person), person.z, person.z + person.h);
  // the rail and the sensor in it (its board and its lens) are parts of the carriage, and reach in no deeper than the rail is thick
  assert.ok(inIt.length >= 1, 'the rail of the claw is where the person stands');
  const arm = part(model, 'arm');
  const fingers = [part(model, 'finger-left'), part(model, 'finger-right'), part(model, 'slider-left'), part(model, 'slider-right')];
  for (const found of inIt) {
    const what = `${nameOf(found.mesh)}: ${found.deep.toFixed(2)} mm`;
    assert.ok(found.mesh.parent === arm, `only the carriage itself reaches into the person - not a finger, not its block, nothing of the body (${what})`);
    assert.ok(!fingers.some((finger) => isUnder(found.mesh, finger)));
    assert.ok(found.deep <= RAIL_REACH, `the carriage reaches no deeper into the person than its rail is thick, ${RAIL_REACH} mm (${what})`);
  }
  // and the same at every height the arm can lift it to
  for (const height of [g.liftDownHeight + 10, (g.liftDownHeight + g.liftUpHeight) / 2, g.liftUpHeight]) {
    const robot = withGripper(sim.world.robot, sim.robotConfig, height, sim.world.robot.gripper.gap, PERSON);
    model.update(robot, 0);
    stand(model, robot.pose);
    const low = person.z + height - g.liftDownHeight;
    for (const found of reachingInto(meshesOf(model.root), boxOf(person), low, low + person.h)) {
      assert.ok(found.mesh.parent === arm && found.deep <= RAIL_REACH, `arm at ${height}: only the rail reaches into the person, no deeper than ${RAIL_REACH} mm (${nameOf(found.mesh)}: ${found.deep.toFixed(2)} mm)`);
    }
  }
  model.dispose();
});

// =============================================================================================
// The wheels
// =============================================================================================

test('a wheel turns by its angle about its own axle, its top towards the front when the robot drives forward', () => {
  const model = createRobotModel(GRIPPER_ROBOT, NO_CANVAS);
  const base = atStart(FIRE_RESCUE);
  const radius = GRIPPER_ROBOT.wheelDiameter / 2;
  stand(model, ORIGIN);

  /** Where the small moulded mark on the rim of a wheel is: its angle from straight up towards the FRONT (degrees), how far from the axle, and how far to the right. */
  const markOf = (name: string): { angle: number; far: number; right: number } => {
    model.root.updateMatrixWorld(true);
    const marks = paintedIn(meshesOf(part(model, name)), '#9ca3af');
    assert.equal(marks.length, 1, `the ${name} has one mark on its rim`);
    const reach = reachOf(marks, ORIGIN);
    const forward = (reach.forward[0] + reach.forward[1]) / 2;
    const up = (reach.height[0] + reach.height[1]) / 2 - radius;
    return { angle: Math.atan2(forward, up) / DEG, far: Math.hypot(forward, up), right: (reach.right[0] + reach.right[1]) / 2 };
  };
  const turnsBetween = (a: number, b: number): number => ((((a - b) % 360) + 540) % 360) - 180;

  const still = { left: markOf('wheel-left'), right: markOf('wheel-right') };
  assert.ok(Math.abs(still.left.angle) < 1e-3 && Math.abs(still.right.angle) < 1e-3, 'at 0 degrees the mark is at the top of each wheel');
  assert.ok(still.left.right < -GRIPPER_ROBOT.trackWidth / 2 && still.right.right > GRIPPER_ROBOT.trackWidth / 2, 'the mark is on the outer face of each wheel');

  for (const [left, right] of [[30, 30], [90, -90], [-45, 200], [721.5, -1083.25], [0, 0], [12345.6, 6]] as const) {
    const robot = structuredClone(base);
    robot.left.angleDeg = left;
    robot.right.angleDeg = right;
    model.update(robot, 0);
    const now = { left: markOf('wheel-left'), right: markOf('wheel-right') };
    // (the mark is a small flat piece: the middle of its box is read to a hundredth of a degree)
    assert.ok(Math.abs(turnsBetween(now.left.angle, left)) < 0.05, `the left wheel at ${left} degrees has its mark ${now.left.angle} degrees from the top towards the front`);
    assert.ok(Math.abs(turnsBetween(now.right.angle, right)) < 0.05, `the right wheel at ${right} degrees has its mark ${now.right.angle} degrees from the top towards the front`);
    // about its own axle: the mark keeps its distance from the axle and its place along it; the wheel stays where it is
    for (const side of ['left', 'right'] as const) {
      assert.ok(Math.abs(now[side].far - still[side].far) < 0.02 && Math.abs(now[side].right - still[side].right) < 1e-3, `the ${side} wheel turns about its axle (${JSON.stringify(now[side])})`);
      const wheel = part(model, `wheel-${side}`);
      assert.deepEqual(wheel.position.toArray(), [(side === 'left' ? -1 : 1) * (GRIPPER_ROBOT.trackWidth / 2), radius, 0]);
      assert.deepEqual([wheel.rotation.y, wheel.rotation.z], [0, 0], 'a wheel turns about the axle only');
    }
  }
  model.dispose();
});

test('in a match the wheels roll on the mat without slipping: driving forward, backward and turning on the spot', () => {
  const sim = matchOn(FIRE_RESCUE, function* (io) {
    yield* drive(io, 120);
    yield* turn(io, 90);
    yield* drive(io, -70, 90);
    yield* turn(io, -135, 60);
  });
  const model = createRobotModel(sim.robotConfig, NO_CANVAS);
  const mmPerDegree = mmPerWheelDegree(sim.robotConfig);
  const wheels = [
    { wheel: part(model, 'wheel-left'), state: () => sim.world.robot.left },
    { wheel: part(model, 'wheel-right'), state: () => sim.world.robot.right },
  ];
  /** the point of each wheel that touched the mat at the last tick: where it was on the mat, and where it is on the wheel */
  let before: { touch: Vector3; onWheel: Vector3; angle: number }[] | null = null;
  const looks = { forward: 0, backward: 0, turning: 0 };
  let worst = 0;
  const start = { ...sim.world.robot.pose };
  follow(sim, model, 1100, () => {
    const now = wheels.map(({ wheel, state }) => {
      const axle = wheel.getWorldPosition(new Vector3());
      const touch = new Vector3(axle.x, 0, axle.z);
      return { touch, onWheel: wheel.worldToLocal(touch.clone()), angle: state().angleDeg };
    });
    if (before) {
      const rolled = now.map((w, i) => (w.angle - before![i].angle) * mmPerDegree);
      for (let i = 0; i < wheels.length; i++) {
        if (Math.abs(rolled[i]) < 0.2) continue;
        // a wheel that rolls leaves the point it stood on where it was (it only lifts off it); one that turned the wrong way would drag it twice as far as it rolled
        const slip = wheels[i].wheel.localToWorld(before[i].onWheel.clone()).distanceTo(before[i].touch);
        worst = Math.max(worst, slip / Math.abs(rolled[i]));
        assert.ok(slip < 0.25 * Math.abs(rolled[i]), `the ${wheels[i].wheel.name} rolled ${rolled[i].toFixed(3)} mm and dragged its foot ${slip.toFixed(3)} mm over the mat`);
        if (rolled[0] > 0 && rolled[1] > 0) looks.forward++;
        else if (rolled[0] < 0 && rolled[1] < 0) looks.backward++;
        else looks.turning++;
      }
    }
    before = now;
  });
  const pose = sim.world.robot.pose;
  assert.ok(looks.forward > 60 && looks.backward > 40 && looks.turning > 100, `the robot drove forward, backward and turned (${JSON.stringify(looks)})`);
  assert.ok(Math.hypot(pose.x - start.x, pose.y - start.y) > 30 && Math.abs(pose.heading - start.heading) > 0.5);
  assert.ok(worst < 0.25, `at worst a wheel dragged ${worst.toFixed(3)} of what it rolled`);
  model.dispose();
});

// =============================================================================================
// The lift and the claw: what the servos turn
// =============================================================================================

test('the lever turns with the lift servo, its rod always joins the lever to the carriage, and the horn turns with the claw servo', () => {
  const g = GRIPPER_ROBOT.gripper;
  const model = createRobotModel(GRIPPER_ROBOT, NO_CANVAS);
  const base = atStart(FIRE_RESCUE);
  stand(model, ORIGIN);
  const lever = part(model, 'lift-lever');
  const rod = part(model, 'lift-rod');
  const arm = part(model, 'arm');
  const horn = part(model, 'claw-horn');

  // the rod as it was made: a bar from its own origin towards -Z (its two round ends reach beyond its two pins)
  const bar = (meshesOf(rod)[0] as Mesh).geometry;
  bar.computeBoundingBox();
  const length = -(bar.boundingBox?.min.z ?? NaN) - (bar.boundingBox?.max.z ?? NaN);
  assert.ok(length > 10, `the rod is ${length} mm from pin to pin`);

  interface Seen {
    angle: number;
    height: number;
    /** the foot of the rod as the lever sees it, and its head as the carriage sees it */
    onLever: Vector3;
    onArm: Vector3;
    foot: Vector3;
    stretch: number;
    leverAngle: number;
  }
  const seen: Seen[] = [];
  const steps = 60;
  for (let i = 0; i <= steps; i++) {
    const angle = g.liftDownAngle + ((g.liftUpAngle - g.liftDownAngle) * i) / steps;
    const robot = structuredClone(base);
    robot.servos[g.liftServo].angle = angle;
    // (the engine: the height of the arm is linear in the angle of its servo)
    robot.gripper.height = g.liftDownHeight + ((g.liftUpHeight - g.liftDownHeight) * i) / steps;
    model.update(robot, 0);
    model.root.updateMatrixWorld(true);
    const foot = rod.getWorldPosition(new Vector3());
    const head = rod.localToWorld(new Vector3(0, 0, -length));
    seen.push({ angle, height: robot.gripper.height, onLever: lever.worldToLocal(foot.clone()), onArm: arm.worldToLocal(head.clone()), foot, stretch: rod.scale.z, leverAngle: lever.rotation.x });
    assert.deepEqual([lever.rotation.y, lever.rotation.z, rod.rotation.y, rod.rotation.z, rod.scale.x, rod.scale.y], [0, 0, 0, 0, 1, 1], 'the lever and the rod swing in the plane of the robot\'s side');
    assert.equal(arm.position.y, robot.gripper.height, 'the carriage is as high as the engine has the claw');
    assert.deepEqual([arm.position.x, arm.position.z], [0, 0], 'the arm goes straight up, as in the engine');
  }
  const first = seen[0];
  const last = seen[steps];
  let widest = 0;
  for (const s of seen) {
    // the foot of the rod stays on one point of the lever (its tip), its head on one point of the carriage (its pin): nothing comes apart
    assert.ok(s.onLever.distanceTo(first.onLever) < 1e-6, `servo at ${s.angle}: the foot of the rod stays on the tip of the lever`);
    assert.ok(s.onArm.distanceTo(first.onArm) < 1e-6, `servo at ${s.angle}: the head of the rod stays on the pin of the carriage (${s.onArm.toArray()})`);
    // the lever turns exactly as far as the servo does
    assert.ok(Math.abs(Math.abs(s.leverAngle - first.leverAngle) - Math.abs(s.angle - first.angle) * DEG) < 1e-9, `servo at ${s.angle}: the lever has turned as far as the servo`);
    widest = Math.max(widest, Math.abs(s.stretch - 1));
  }
  // the tip of the lever is a real point of the lever: on its bar, at its far end (the bar is built towards -Z and has a round end)
  let farEnd = Infinity;
  for (const mesh of meshesOf(lever)) {
    mesh.geometry.computeBoundingBox();
    farEnd = Math.min(farEnd, mesh.geometry.boundingBox?.min.z ?? Infinity);
  }
  assert.ok(Math.abs(first.onLever.y) < 1e-9 && first.onLever.z < -15, `the rod hangs from the lever, ${-first.onLever.z} mm from its shaft`);
  assert.ok(first.onLever.z - farEnd > 1 && first.onLever.z - farEnd < 8, `at its far end (the bar ends ${first.onLever.z - farEnd} mm beyond the pin)`);
  // the pin of the carriage is between the front of the body and the fingers' rail, at about the middle of the fingers' height
  assert.ok(Math.abs(first.onLever.x) < 1e-9 && Math.abs(first.onArm.x) < 1e-9);
  assert.ok(first.onArm.y > 0 && first.onArm.y < g.fingerHeight && -first.onArm.z < GRIPPER_ROBOT.chassisFront && -first.onArm.z > GRIPPER_ROBOT.chassisFront - 20, `the pin is on the carriage (${first.onArm.toArray()})`);
  // the lever swings up as the arm rises, from as far below level as it ends above it
  assert.ok(last.foot.y > first.foot.y + 0.9 * (g.liftUpHeight - g.liftDownHeight), `the tip of the lever rises with the arm (${first.foot.y} -> ${last.foot.y})`);
  assert.ok(Math.abs(last.foot.y - first.foot.y - (g.liftUpHeight - g.liftDownHeight)) < 0.01, 'the tip of the lever rises as far as the arm does');
  assert.ok(Math.abs(first.leverAngle + last.leverAngle) < 1e-9, `the lever swings as far below level as above it (${first.leverAngle / DEG} .. ${last.leverAngle / DEG})`);
  for (let i = 1; i <= steps; i++) assert.ok(seen[i].foot.y > seen[i - 1].foot.y, 'the tip of the lever only rises while the arm rises');
  // the rod is drawn from pin to pin; it keeps its length but for a little
  assert.ok(Math.abs(first.stretch - 1) < 1e-6 && Math.abs(last.stretch - 1) < 1e-6, 'the rod has its own length at both ends of the travel');
  assert.ok(widest < 0.1, `the rod never stretches or shrinks by a tenth (${(widest * 100).toFixed(1)} %)`);

  // a servo that is turned beyond the end of the travel takes the lever no further than the arm goes
  const beyond = structuredClone(base);
  beyond.servos[g.liftServo].angle = g.liftUpAngle + 40;
  beyond.gripper.height = g.liftUpHeight;
  model.update(beyond, 0);
  assert.ok(Math.abs(lever.rotation.x - last.leverAngle) < 1e-9, 'the lever stops where the arm stops');

  // the horn of the claw servo turns exactly with its servo, about its upright shaft
  const hornAt = (angle: number): number => {
    const robot = structuredClone(base);
    robot.servos[g.clawServo].angle = angle;
    model.update(robot, 0);
    assert.deepEqual([horn.rotation.x, horn.rotation.z], [0, 0]);
    return horn.rotation.y;
  };
  assert.equal(Math.abs(hornAt(g.clawOpenAngle)), 0, 'open: the horn is as it was built');
  assert.ok(Math.abs(Math.abs(hornAt(g.clawClosedAngle)) - Math.abs(g.clawClosedAngle - g.clawOpenAngle) * DEG) < 1e-9, 'closed: it has turned as far as the servo');
  assert.ok(Math.abs(hornAt(25) - hornAt(g.clawClosedAngle) * (25 / g.clawClosedAngle)) < 1e-9);
  model.dispose();
});

// The engine lifts the claw evenly with the angle of its servo, and the tip of a lever does not rise evenly: a rod of one
// length cannot join the two. So the rod is drawn from pin to pin (the test above holds that nothing comes apart), and
// the header of the model says by how much its length then differs. This test holds the model to those numbers.
test('the rod of the lift has its own length at both ends of the travel and in its middle; between them it is drawn at most 2.2 mm shorter and 0.9 mm longer, as the model says of itself', () => {
  const g = GRIPPER_ROBOT.gripper;
  const model = createRobotModel(GRIPPER_ROBOT, NO_CANVAS);
  const base = atStart(FIRE_RESCUE);
  const rod = part(model, 'lift-rod');
  const bar = (meshesOf(rod)[0] as Mesh).geometry;
  bar.computeBoundingBox();
  const length = -(bar.boundingBox?.min.z ?? NaN) - (bar.boundingBox?.max.z ?? NaN);
  /** how long the rod is drawn when the arm is this share of its way up */
  const drawnAt = (share: number): number => {
    const robot = structuredClone(base);
    robot.servos[g.liftServo].angle = g.liftDownAngle + (g.liftUpAngle - g.liftDownAngle) * share;
    robot.gripper.height = g.liftDownHeight + (g.liftUpHeight - g.liftDownHeight) * share;
    model.update(robot, 0);
    return rod.scale.z * length;
  };
  for (const share of [0, 0.5, 1]) assert.ok(Math.abs(drawnAt(share) - length) < 1e-6, `${share * 100} % of the way up the rod has its own length, ${length.toFixed(2)} mm (${drawnAt(share)})`);
  let shortest = { drawn: Infinity, share: 0 };
  let longest = { drawn: -Infinity, share: 0 };
  const steps = 900;
  for (let i = 0; i <= steps; i++) {
    const drawn = drawnAt(i / steps);
    if (drawn < shortest.drawn) shortest = { drawn, share: i / steps };
    if (drawn > longest.drawn) longest = { drawn, share: i / steps };
  }
  model.dispose();
  const says = `the rod of ${length.toFixed(2)} mm is drawn from ${shortest.drawn.toFixed(2)} to ${longest.drawn.toFixed(2)} mm long`;
  // (to a tenth of a millimetre what the header says: whoever changes the lift changes that sentence too)
  assert.equal((length - shortest.drawn).toFixed(1), '2.2', says);
  assert.equal((longest.drawn - length).toFixed(1), '0.9', says);
  // (the tip of a lever rises slowly at the two ends of its swing and fast in the middle: in the lower half of the
  // travel it is behind the claw and the rod is drawn shorter, in the upper half it is ahead of it and the rod longer)
  assert.ok(shortest.share > 0 && shortest.share < 0.5 && longest.share > 0.5 && longest.share < 1, `shortest ${shortest.share * 100} % of the way up, longest ${longest.share * 100} %`);
});

test('everything that rides on the arm hangs together: the rail, its two shoes, the claw servo with its horn, the colour sensor, the fingers and their blocks', () => {
  const g = GRIPPER_ROBOT.gripper;
  const model = createRobotModel(GRIPPER_ROBOT, NO_CANVAS);
  const base = atStart(FIRE_RESCUE);
  const arm = part(model, 'arm');
  // (every part of the carriage is upright or level in the frame of the robot: there the box around a piece is the piece)
  const TOUCH = 0.1;
  for (const [height, gap] of [[g.liftDownHeight, g.clawOpenGap], [g.liftUpHeight, g.clawClosedGap], [40, 40], [g.liftUpHeight, g.clawOpenGap], [g.liftDownHeight, g.clawClosedGap]] as const) {
    model.update(withGripper(base, GRIPPER_ROBOT, height, gap), 0);
    stand(model, ORIGIN);
    const pieces = piecesOf(meshesOf(arm));
    assert.ok(pieces.length >= 15, `the carriage is made of many pieces (${pieces.length})`);
    // from the rail (the piece with the most corners: a strip full of holes), by touch, to every other piece
    let rail = pieces[0];
    for (const piece of pieces) if (piece.mesh.parent === arm && piece.corners > rail.corners) rail = piece;
    assert.equal(paintedIn([rail.mesh], BLUE).length, 1, 'the rail is a blue strip');
    const joined = new Set([rail]);
    const reached = [rail];
    for (let next = reached.pop(); next; next = reached.pop()) {
      const grown = next.box.clone().expandByScalar(TOUCH);
      for (const piece of pieces) {
        if (joined.has(piece) || !grown.intersectsBox(piece.box)) continue;
        joined.add(piece);
        reached.push(piece);
      }
    }
    const loose = pieces.filter((piece) => !joined.has(piece)).map((piece) => `${nameOf(piece.mesh)} (${says([piece.box.min.x, piece.box.max.x])} to the right, ${says([piece.box.min.y, piece.box.max.y])} up, ${says([-piece.box.max.z, -piece.box.min.z])} ahead)`);
    assert.deepEqual(loose, [], `arm at ${height}, claw ${gap} wide: no piece of the carriage floats beside the rest`);
  }
  model.dispose();
});

// =============================================================================================
// update(): the same state twice, and one thing changed at a time
// =============================================================================================

test('an update with the same state changes nothing and makes nothing; with another state it moves only what that state moves', () => {
  const g = GRIPPER_ROBOT.gripper;
  const model = createRobotModel(GRIPPER_ROBOT, NO_CANVAS);
  const base = atStart(FIRE_RESCUE);

  // the first update of a match shows what was built: arm down, claw open, lights and screen dark
  assert.deepEqual(changedBy(model, base, 0), [], 'the robot is built as a match starts');

  // a state in the middle of a match
  const busy = withGripper(base, GRIPPER_ROBOT, 41.5, 40, 'person:blue');
  busy.left.angleDeg = 733.25;
  busy.right.angleDeg = -51.5;
  busy.leds = [{ r: 255, g: 0, b: 0 }, { r: 0, g: 0, b: 0 }, { r: 0, g: 200, b: 255 }, { r: 3, g: 3, b: 3 }, { r: 255, g: 255, b: 255 }];
  busy.screen = { lines: ['rescue', 'person 1'], labels: [{ text: 'GO', x: 10, y: 60, size: 24 }] };
  assert.ok(changedBy(model, busy, 1.5).length > 8, 'the first update of another state changes the picture');
  for (const seconds of [1.5, 1.5, 2.75, 1000.016]) {
    assert.deepEqual(madeBy(() => assert.deepEqual(changedBy(model, busy, seconds), [], `the same state again at ${seconds} s changes nothing`)), NOTHING, 'and makes nothing');
  }
  // (the same state in new objects, as a new simulation hands it out)
  assert.deepEqual(changedBy(model, structuredClone(busy), 3), [], 'the same state in other objects changes nothing');

  // ---- one thing at a time
  const only = (change: (robot: RobotState) => void, expected: string[], what: string): void => {
    const next = structuredClone(busy);
    change(next);
    assert.deepEqual(madeBy(() => assert.deepEqual(changedBy(model, next, 3), [...expected].sort(), what)), NOTHING, `${what}: nothing is made`);
    assert.ok(changedBy(model, busy, 3).length === expected.length, `${what}: and back`);
  };
  only((r) => void (r.left.angleDeg += 37), ['wheel-left'], 'the left wheel turned');
  only((r) => void (r.right.angleDeg -= 0.5), ['wheel-right'], 'the right wheel turned');
  only(
    (r) => {
      r.gripper.gap = 52;
      r.servos[g.clawServo].angle = clawAngleForGap(g, 52);
    },
    ['claw-horn', 'finger-left', 'finger-right', 'slider-left', 'slider-right'],
    'the claw opened a little',
  );
  only(
    (r) => {
      r.gripper.height = 60;
      r.servos[g.liftServo].angle = liftAngleForHeight(g, 60);
    },
    ['arm', 'lift-lever', 'lift-rod'],
    'the arm rose',
  );
  only((r) => void (r.leds[1] = { r: 0, g: 255, b: 0 }), ['led-1 (material)'], 'one light was switched on');
  only((r) => void (r.leds[0] = { r: 0, g: 0, b: 0 }), ['led-0 (material)'], 'one light was switched off');
  // (without a canvas the pane only says lit or dark: a third line on a lit screen shows nothing new)
  only((r) => void r.screen.lines.push('found'), [], 'a third line on a screen that is lit already');
  only((r) => void (r.screen = { lines: [], labels: [] }), ['screen (material)'], 'the screen was cleared');
  // what the picture of the robot does not show changes nothing in it (the stage itself puts the robot on the field)
  only(
    (r) => {
      r.pose = { x: 300, y: 200, heading: 1 };
      r.yawDeg = 57;
      r.touching = true;
      r.lastUltrasonicCm = 12;
      r.left.rpm = 60;
      r.left.targetRpm = 60;
      r.left.power = 40;
      r.left.mode = 'speed';
      r.gripper.holding = null;
      r.servos[g.liftServo].target = 5;
      r.servos.S3.angle = 77;
      r.servos.S4.angle = 12;
      if (r.dcMotors) r.dcMotors.M1.power = 100;
    },
    [],
    'the robot moved, turned its spare servos and ran a motor',
  );
  assert.deepEqual([model.root.position.toArray(), model.root.rotation.y], [[0, 0, 0], 0], 'the model never places itself on the field');
  model.dispose();
});

// =============================================================================================
// The lights and the screen of the CyberPi
// =============================================================================================

test('the five lights take their colours, from the left to the right; a light that is nearly dark is off', () => {
  const OFF = '#374151';
  for (const pictures of [false, true]) {
    const { kit, drawn } = writingKit(true);
    const model = createRobotModel(GRIPPER_ROBOT, pictures ? kit : NO_CANVAS);
    const base = atStart(FIRE_RESCUE);
    const lamp = (i: number): MeshStandardMaterial => (part(model, `led-${i}`) as Mesh).material as MeshStandardMaterial;
    // (with pictures every light has a soft glow that lies over it: the second picture the model asks for)
    const glow = pictures ? drawn[1].picture : null;
    const halos = meshesOf(part(model, 'cyberpi')).filter((mesh) => glow !== null && (mesh.material as MeshBasicMaterial).map === glow);
    assert.equal(halos.length, pictures ? 5 : 0);
    if (pictures) assert.deepEqual([drawn.length, drawn[1].width, drawn[1].height], [2, 64, 64], 'one glow for the five lights');
    const haloOver = (i: number): Mesh => halos.find((halo) => Math.abs(halo.position.x - part(model, `led-${i}`).position.x) < 1e-9 && Math.abs(halo.position.z - part(model, `led-${i}`).position.z) < 1e-9) as Mesh;

    for (let i = 0; i < 5; i++) {
      assert.deepEqual([hex(lamp(i).color), hex(lamp(i).emissive)], [OFF, '#000000'], 'as built every light is off');
      assert.notEqual(lamp(i), lamp((i + 1) % 5), 'each light has a material of its own');
      if (pictures) assert.equal(haloOver(i).visible, false);
    }

    const robot = structuredClone(base);
    // (8 + 8 + 8 = 24: just not lit, as in the view from above; 9 + 8 + 8 is)
    robot.leds = [{ r: 255, g: 0, b: 0 }, { r: 8, g: 8, b: 8 }, { r: 18, g: 52, b: 86 }, { r: 9, g: 8, b: 8 }, { r: 255, g: 255, b: 255 }];
    model.update(robot, 0);
    assert.deepEqual([0, 1, 2, 3, 4].map((i) => hex(lamp(i).emissive)), ['#ff0000', '#000000', '#123456', '#090808', '#ffffff'], 'a lit light shines in its own colour');
    assert.deepEqual([0, 1, 2, 3, 4].map((i) => hex(lamp(i).color)), ['#000000', OFF, '#000000', '#000000', '#000000'], 'a light that is off is grey; a lit one only shines');
    if (pictures) {
      assert.deepEqual([0, 1, 2, 3, 4].map((i) => haloOver(i).visible), [true, false, true, true, true], 'the glow lies over the lit lights only');
      assert.deepEqual([0, 2, 4].map((i) => hex((haloOver(i).material as MeshBasicMaterial).color)), ['#ff0000', '#123456', '#ffffff'], 'and has the colour of its light');
      assert.ok(haloOver(0).getWorldPosition(new Vector3()).y > part(model, 'led-0').getWorldPosition(new Vector3()).y, 'the glow lies over the light');
    }

    // another colour, a light switched off again, and a robot state with fewer than five lights
    robot.leds = [{ r: 0, g: 255, b: 0 }, { r: 0, g: 0, b: 255 }, { r: 0, g: 0, b: 0 }];
    model.update(robot, 0);
    assert.deepEqual([0, 1, 2, 3, 4].map((i) => hex(lamp(i).emissive)), ['#00ff00', '#0000ff', '#000000', '#000000', '#000000']);
    assert.deepEqual([0, 1, 2, 3, 4].map((i) => hex(lamp(i).color)), ['#000000', '#000000', OFF, OFF, OFF], 'a light that is switched off, or is not there, is grey again');
    if (pictures) assert.deepEqual([0, 1, 2, 3, 4].map((i) => haloOver(i).visible), [true, true, false, false, false]);
    if (pictures) assert.equal(drawn.length, 2, 'lights make no picture');
    model.dispose();
  }
});

test('the screen lies flat on the CyberPi and is read from behind the robot: the top of its picture towards the front, its left on the left', () => {
  const model = createRobotModel(GRIPPER_ROBOT, NO_CANVAS);
  stand(model, ORIGIN);
  const screen = part(model, 'screen') as Mesh;
  const position = screen.geometry.getAttribute('position');
  const uv = screen.geometry.getAttribute('uv');
  const normal = screen.geometry.getAttribute('normal');
  const middle = screen.getWorldPosition(new Vector3());
  const point = new Vector3();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i).applyMatrix4(screen.matrixWorld);
    assert.ok(Math.abs(point.y - middle.y) < 1e-9, 'the screen lies flat');
    assert.equal(point.x < middle.x, uv.getX(i) < 0.5, 'the left of the picture is on the left of the robot');
    assert.equal(point.z < middle.z, uv.getY(i) > 0.5, 'the top of the picture is towards the front (-Z)');
    assert.ok(point.fromBufferAttribute(normal, i).transformDirection(screen.matrixWorld).y > 0.999, 'it looks up');
  }
  assert.ok(middle.y <= GRIPPER_ROBOT.chassisHeight && middle.y > GRIPPER_ROBOT.chassisHeight - 3, `the screen is on top of the robot (${middle.y})`);
  // nothing of the robot lies over it
  const down = new Raycaster(new Vector3(middle.x, 400, middle.z), new Vector3(0, -1, 0)).intersectObject(model.root, true);
  assert.equal(down[0]?.object, screen, 'seen from above, the screen is not covered');
  model.dispose();
});

test('without a canvas the screen is a pane that is lit while there is something on it, and dark otherwise', () => {
  const model = createRobotModel(GRIPPER_ROBOT, NO_CANVAS);
  const base = atStart(FIRE_RESCUE);
  const pane = (part(model, 'screen') as Mesh).material as MeshBasicMaterial;
  assert.equal(pane.map, null);
  assert.equal(hex(pane.color), '#020617', 'dark as built');
  const show = (lines: string[], labels: RobotState['screen']['labels']): string => {
    model.update({ ...base, screen: { lines, labels } }, 0);
    return hex(pane.color);
  };
  assert.equal(show(['hello'], []), '#0a2540', 'a printed line lights it');
  assert.equal(show([], []), '#020617', 'cleared: dark');
  assert.equal(show([], [{ text: 'A', x: 0, y: 0, size: 16 }]), '#0a2540', 'a label lights it');
  assert.equal(show([], []), '#020617');
  model.dispose();
});

test('the picture of the screen is painted when its words change and at no other time, on the same canvas', () => {
  const { kit, drawn } = writingKit(true);
  const model = createRobotModel(GRIPPER_ROBOT, kit);
  const base = atStart(FIRE_RESCUE);
  const pane = (part(model, 'screen') as Mesh).material as MeshBasicMaterial;
  assert.equal(drawn.length, 2, 'two pictures: the screen and the glow of the lights');
  const screen = drawn[0];
  assert.deepEqual([screen.width, screen.height], [256, 256], 'the screen of 128 x 128 pixels, twice as sharp');
  assert.equal(pane.map, screen.picture, 'the screen shows its picture');
  assert.deepEqual(screen.paints, [[]], 'as built it was painted once, with nothing on it');

  const robot = structuredClone(base);
  const version = (): number => screen.picture.version;
  const painted = (act: () => void): number => {
    const before = [screen.paints.length, version()];
    assert.deepEqual(madeBy(act), NOTHING, 'painting the screen makes nothing: the canvas is painted over');
    assert.equal(version() - before[1], screen.paints.length - before[0], 'a painted picture is handed to the graphics card again, and only then');
    return screen.paints.length - before[0];
  };
  const shows = (): string[] => screen.paints[screen.paints.length - 1];

  assert.equal(painted(() => model.update(robot, 0)), 0, 'an empty screen stays as it is');
  robot.screen.lines = ['hello', 'world'];
  assert.equal(painted(() => model.update(robot, 0.1)), 1);
  assert.deepEqual(shows(), ['hello', 'world']);
  // the same words - in the same list, in a new list, a second later: nothing is painted
  assert.equal(painted(() => model.update(robot, 0.2)), 0);
  robot.screen = { lines: ['hello', 'world'], labels: [] };
  assert.equal(painted(() => model.update(robot, 1.2)), 0, 'the same words in a new list are not painted again');
  assert.equal(painted(() => { for (let i = 0; i < 50; i++) model.update(robot, 2 + i / 60); }), 0, 'fifty frames with the same screen: not one painting');
  // the engine adds a line to the very list the model was shown: that is seen
  robot.screen.lines.push('again');
  assert.equal(painted(() => model.update(robot, 3)), 1, 'a line added to the same list is painted');
  assert.deepEqual(shows(), ['hello', 'world', 'again']);
  robot.screen.lines[1] = 'WORLD';
  assert.equal(painted(() => model.update(robot, 3)), 1, 'a changed line is painted');
  assert.deepEqual(shows(), ['hello', 'WORLD', 'again']);
  // labels: a new one, a moved one, a bigger one, another text
  robot.screen.labels.push({ text: 'GO', x: 20, y: 40, size: 24 });
  assert.equal(painted(() => model.update(robot, 3)), 1, 'a label is painted');
  assert.deepEqual(shows(), ['hello', 'WORLD', 'again', 'GO'], 'the labels are written after the lines');
  for (const change of [(): void => void (robot.screen.labels[0].x = 21), (): void => void (robot.screen.labels[0].y = 41), (): void => void (robot.screen.labels[0].size = 32), (): void => void (robot.screen.labels[0].text = 'NO')]) {
    change();
    assert.equal(painted(() => model.update(robot, 3)), 1, 'a label that changed in the same object is painted');
    assert.equal(painted(() => model.update(robot, 3)), 0);
  }
  assert.deepEqual(shows(), ['hello', 'WORLD', 'again', 'NO']);
  // nothing but the screen makes it paint
  robot.left.angleDeg += 90;
  robot.leds[2] = { r: 255, g: 0, b: 0 };
  robot.gripper.gap = 30;
  assert.equal(painted(() => model.update(robot, 4)), 0, 'wheels, lights and claw do not paint the screen');
  // as on the real screen and in the panel beside the stage: a long line goes on in the next row (18 to a row), and the last 8 rows are shown
  robot.screen = { lines: ['123456789012345678abc', ...['b', 'c', 'd', 'e', 'f', 'g', 'h']], labels: [] };
  assert.equal(painted(() => model.update(robot, 5)), 1);
  assert.deepEqual(shows(), ['abc', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], 'nine rows: the first has scrolled away');
  robot.screen = { lines: [], labels: [] };
  assert.equal(painted(() => model.update(robot, 6)), 1, 'a cleared screen is painted dark');
  assert.deepEqual(shows(), []);
  assert.equal(drawn.length, 2, 'the model never asked for another picture');
  assert.equal(pane.map, screen.picture);
  model.dispose();
});

test('a kit whose pictures cannot be painted over gets a new picture for new words; the old one is disposed of, and dispose() leaves none', () => {
  const { kit, drawn } = writingKit(false);
  const model = createRobotModel(GRIPPER_ROBOT, kit);
  const base = atStart(FIRE_RESCUE);
  const pane = (part(model, 'screen') as Mesh).material as MeshBasicMaterial;
  const disposed = watch(drawn.map((d) => d.picture));
  const robot = structuredClone(base);
  robot.screen.lines = ['one'];
  assert.deepEqual(madeBy(() => model.update(robot, 0)), { ...NOTHING, pictures: 1 }, 'one new picture for the new words');
  assert.equal(drawn.length, 3);
  watch([drawn[2].picture], disposed);
  assert.deepEqual(drawn[2].paints, [['one']]);
  assert.equal(pane.map, drawn[2].picture, 'the screen shows the new picture');
  assert.deepEqual([disposed.get(drawn[0].picture), disposed.get(drawn[1].picture), disposed.get(drawn[2].picture)], [1, 0, 0], 'the old picture of the screen is disposed of; the glow and the new one are not');
  assert.deepEqual(madeBy(() => model.update(robot, 1)), NOTHING, 'the same words: no picture');
  robot.screen.lines = ['one', 'two'];
  model.update(robot, 2);
  watch([drawn[3].picture], disposed);
  assert.deepEqual(drawn[3].paints, [['one', 'two']]);
  model.dispose();
  assert.deepEqual(drawn.map((d) => disposed.get(d.picture)), [1, 1, 1, 1], 'every picture the kit ever gave is disposed of once');
});

// =============================================================================================
// The fan of Fire Chief
// =============================================================================================

test('the fan is there only on a robot whose config has one, in front of the body and inside its box', () => {
  assert.ok(FAN_ROBOT.fan?.enabled && !FAN_ROBOT.gripper.enabled, 'the robot of Fire Chief has a fan and no gripper');
  assert.deepEqual(FAN_ROBOT.fan, FAN);
  const cases: [string, RobotConfig, number][] = [
    ['Fire Chief', FAN_ROBOT, 1],
    ['Fire Chief with its fan taken off', { ...FAN_ROBOT, fan: { ...FAN, enabled: false } }, 0],
    ['Fire Chief without a fan in its config', { ...FAN_ROBOT, fan: undefined }, 0],
    ['Fire Rescue', GRIPPER_ROBOT, 0],
    ['the plain robot', { ...FIRE_CHIEF_ROBOT, fan: undefined, frontColorSensor: { enabled: false, rangeMm: 0 } }, 0],
  ];
  for (const [who, config, fans] of cases) {
    const model = createRobotModel(config, NO_CANVAS);
    assert.equal(partsOf(model, 'fan').length, fans, `${who}: ${fans} fan`);
    assert.equal(partsOf(model, 'fan-blades').length, fans, `${who}: ${fans} set of blades`);
    // a robot without a fan shows no fan, also when its state says it blows
    assert.doesNotThrow(() => model.update({ ...atStart(FIRE_CHIEF), fanOn: true }, 1));
    if (fans === 1) {
      stand(model, ORIGIN);
      const fan = part(model, 'fan');
      const blades = part(model, 'fan-blades');
      const guard = reachOf(meshesOf(fan).filter((mesh) => !isUnder(mesh, blades)), ORIGIN);
      const sweep = reachOf(meshesOf(blades), ORIGIN);
      const axle = fan.getWorldPosition(new Vector3());
      assert.deepEqual([axle.x, -axle.z], [0, FAN.forward], 'the fan is in the middle, where the config has the air leave');
      assert.ok(guard.height[1] <= config.chassisHeight && guard.forward[1] <= config.chassisFront + EPS, 'the guard is inside the box of the robot');
      // the blades are inside the guard, wherever they are turned to
      for (const turnedTo of [0, 0.7, 1.9, 3.3]) {
        blades.rotation.z = turnedTo;
        model.root.updateMatrixWorld(true);
        const now = reachOf(meshesOf(blades), ORIGIN);
        assert.ok(now.right[0] > guard.right[0] && now.right[1] < guard.right[1] && now.height[0] > guard.height[0] && now.height[1] < guard.height[1], 'the blades turn inside the guard');
        assert.ok(now.forward[1] < guard.forward[1] && now.forward[0] > config.chassisFront - 20, 'the blades are behind the front of the guard');
      }
      assert.ok(sweep.height[1] - sweep.height[0] > 12, 'the blades are a real propeller');
    }
    model.dispose();
  }
});

test('in a match of Fire Chief the blades turn only while the fan blows, and stand still again when it stops', () => {
  const fan = FAN;
  const sim = matchOn(FIRE_CHIEF, function* (io) {
    yield* sleep(20);
    io.setDcMotor(fan.port, fan.minPower - 5); // too weak: the fan does not blow
    yield* sleep(20);
    io.setDcMotor(fan.port, 100);
    yield* sleep(60);
    io.stopDcMotor(fan.port);
    yield* sleep(30);
    io.setDcMotor(fan.port, -60); // backwards blows too
    yield* sleep(30);
    io.stopDcMotor('all');
  });
  const model = createRobotModel(sim.robotConfig, NO_CANVAS);
  const blades = part(model, 'fan-blades');
  const others = meshesOf(part(model, 'fan')).filter((mesh) => !isUnder(mesh, blades));
  const air = others.find((mesh) => (mesh.material as MeshBasicMaterial).transparent);
  const guard = paintedIn(others, '#cbd5e1')[0].material as MeshStandardMaterial;
  const blade = paintedIn(meshesOf(blades), '#94a3b8')[0].material as MeshStandardMaterial;
  assert.ok(air && guard && blade, 'the fan has a guard, blades and the blur of the air');
  assert.equal(air.visible, false, 'as built the fan stands still');

  const built = [blades.position.toArray(), blades.rotation.x, blades.rotation.y];
  let last = blades.rotation.z;
  const ticks = { still: 0, blowing: 0 };
  let phases = 0;
  let wasOn = false;
  follow(sim, model, 200, (tick) => {
    const on = sim.world.robot.fanOn === true;
    const what = `tick ${tick}, fan ${on ? 'on' : 'off'}`;
    if (on) {
      assert.notEqual(blades.rotation.z, last, `${what}: the blades turn`);
      // (one turn in 0.3 s, as in the view from above)
      assert.ok(Math.abs(blades.rotation.z - ((sim.world.time / 0.3) % 1) * 2 * Math.PI) < 1e-9, `${what}: the blades are where the time has them`);
      ticks.blowing++;
    } else {
      assert.equal(blades.rotation.z, last, `${what}: the blades stand still`);
      ticks.still++;
    }
    assert.equal(air.visible, on, `${what}: the blur of the air is shown only while the fan blows`);
    assert.equal(guard.emissiveIntensity > 0, on, `${what}: the guard lights up only while the fan blows`);
    assert.equal(hex(blade.color), on ? '#7dd3fc' : '#94a3b8', `${what}: the colour of the blades`);
    assert.deepEqual([blades.position.toArray(), blades.rotation.x, blades.rotation.y], built, 'the blades turn about the axle of the fan and nothing else');
    if (on !== wasOn) phases++;
    wasOn = on;
    last = blades.rotation.z;
  });
  assert.equal(phases, 4, 'the fan was switched on and off twice');
  assert.ok(ticks.blowing > 60 && ticks.still > 60, JSON.stringify(ticks));

  // ---- by hand: the time alone turns nothing; a blowing fan turns with the time, and only its blades move
  const still = atStart(FIRE_CHIEF);
  const blowing = { ...still, fanOn: true };
  model.update(still, 10);
  assert.deepEqual(changedBy(model, still, 11.11), [], 'a fan that is off: another time changes nothing');
  model.update(blowing, 20.05);
  assert.deepEqual(changedBy(model, blowing, 20.05), [], 'a fan that blows: the same time again changes nothing');
  assert.deepEqual(changedBy(model, blowing, 20.11), ['fan-blades'], 'a fan that blows: another time turns the blades and nothing else');
  assert.deepEqual(madeBy(() => model.update(blowing, 20.2)), NOTHING);
  // a state without the field (an older robot state written by hand) is a fan that is off
  const older = { ...still };
  delete older.fanOn;
  model.update(older, 30);
  assert.equal(air.visible, false);
  assert.deepEqual(changedBy(model, older, 31), []);
  model.dispose();
});

// =============================================================================================
// dispose()
// =============================================================================================

test('dispose() disposes of every geometry, material and picture once and leaves an empty root; a second dispose() does no harm', () => {
  const cases: [string, RobotConfig, Game<unknown>][] = [
    ['the robot with the gripper', GRIPPER_ROBOT, FIRE_RESCUE],
    ['the robot with the fan', FAN_ROBOT, FIRE_CHIEF],
    ['the mTiny', MTINY_ROBOT, FIRE_RESCUE],
  ];
  for (const [who, config, game] of cases) {
    for (const kind of ['no canvas', 'canvas', 'pictures that cannot be painted over'] as const) {
      const { kit, drawn } = writingKit(kind === 'canvas');
      const before = numbers();
      const model = createRobotModel(config, kind === 'no canvas' ? NO_CANVAS : kit);
      const what = `${who}, ${kind}`;
      // the robot was used: every part has moved, the lights were on, the screen was written on, the fan has blown
      const robot = atStart(game);
      robot.left.angleDeg = 100;
      robot.gripper = { height: config.gripper.liftUpHeight, gap: config.gripper.clawClosedGap, holding: null };
      robot.leds = robot.leds.map(() => ({ r: 255, g: 120, b: 0 }));
      robot.screen = { lines: ['a'], labels: [{ text: 'b', x: 1, y: 2, size: 12 }] };
      robot.fanOn = true;
      const disposed = watch(stockOf(model));
      model.update(robot, 1);
      watch(stockOf(model), disposed);
      watch(drawn.map((d) => d.picture), disposed);
      const stock = sorts(disposed.keys());
      const after = numbers();
      assert.ok(stock.geometries >= 10 && stock.materials >= 15, `${what}: ${JSON.stringify(stock)}`);
      assert.equal(stock.pictures, kind === 'no canvas' ? 0 : kind === 'canvas' ? 2 : 3, `${what}: the pictures`);
      // (every picture that was ever made is one of them: none is forgotten outside the robot)
      assert.equal(stock.pictures, after.pictures - before.pictures - 1, `${what}: every picture that was made is on the robot, or was the screen before`);
      const children = model.root.children.length;
      assert.ok(children >= 3);

      model.dispose();
      for (const [item, times] of disposed) {
        const replaced = kind === 'pictures that cannot be painted over' && item === drawn[0].picture;
        assert.equal(times, 1, `${what}: ${item.type}${replaced ? ' (the first picture of the screen)' : ''} is disposed of once (${times})`);
      }
      assert.equal(model.root.children.length, 0, `${what}: the root is empty`);

      assert.doesNotThrow(() => model.dispose(), `${what}: a second dispose()`);
      for (const [item, times] of disposed) assert.equal(times, 1, `${what}: ${item.type} is not disposed of a second time`);
      assert.equal(model.root.children.length, 0);
    }
  }
});

test('nothing the model makes is left over: every geometry and every material it makes while it is built and used is disposed of once by the time dispose() has run', () => {
  /** Every geometry and material that is disposed of while `act` runs - also those no mesh holds - and how often. */
  const disposedBy = (act: () => void): Map<BufferGeometry | Material, number> => {
    const disposed = new Map<BufferGeometry | Material, number>();
    const ofGeometry = BufferGeometry.prototype.dispose;
    const ofMaterial = Material.prototype.dispose;
    BufferGeometry.prototype.dispose = function (this: BufferGeometry): void {
      disposed.set(this, (disposed.get(this) ?? 0) + 1);
      ofGeometry.call(this);
    };
    Material.prototype.dispose = function (this: Material): void {
      disposed.set(this, (disposed.get(this) ?? 0) + 1);
      ofMaterial.call(this);
    };
    try {
      act();
    } finally {
      BufferGeometry.prototype.dispose = ofGeometry;
      Material.prototype.dispose = ofMaterial;
    }
    return disposed;
  };

  const cases: [string, RobotConfig, Game<unknown>][] = [
    ['the robot with the gripper', GRIPPER_ROBOT, FIRE_RESCUE],
    ['the robot with the fan', FAN_ROBOT, FIRE_CHIEF],
    ['the mTiny', MTINY_ROBOT, FIRE_RESCUE],
  ];
  for (const [who, config, game] of cases) {
    for (const kit of [NO_CANVAS, writingKit(true).kit]) {
      const what = `${who}, ${kit === NO_CANVAS ? 'no canvas' : 'canvas'}`;
      let disposed = new Map<BufferGeometry | Material, number>();
      const made = madeBy(() => {
        disposed = disposedBy(() => {
          const model = createRobotModel(config, kit);
          const robot = atStart(game);
          robot.gripper = { height: config.gripper.liftUpHeight, gap: config.gripper.clawClosedGap, holding: null };
          robot.screen = { lines: ['a'], labels: [] };
          robot.fanOn = true;
          model.update(robot, 1);
          model.dispose();
          model.dispose();
        });
      });
      const sorted = sorts(disposed.keys());
      // (the parts of a mesh are made one by one and merged: hundreds of geometries are made for a few dozen that stay)
      assert.ok(made.geometries > 100 && made.materials >= 20, `${what}: ${JSON.stringify(made)}`);
      assert.deepEqual([sorted.geometries, sorted.materials], [made.geometries, made.materials], `${what}: as many geometries and materials are disposed of as were made`);
      for (const [item, times] of disposed) assert.equal(times, 1, `${what}: ${item.type} is disposed of once (${times})`);
    }
  }
});
