/**
 * The tilted 3D view of the stage ("relief"): its arithmetic.
 *
 * The field is seen from its south side (the lower edge of the mat), from 60 degrees above the
 * table. Nothing is turned and nothing gets smaller with distance: a thing keeps its column on
 * the screen, a row of the mat takes 87 % of its real depth, and whatever stands up rises by half
 * its real height. A point of the world - x and y on the mat in millimetres, z above the mat -
 * lands on the screen at
 *
 *     x = originX + scale * x
 *     y = originY + scale * (depth * y - rise * z)            (CSS pixels)
 *
 * This file holds what is plain arithmetic in that view: its numbers, where the mat sits, the way
 * to the screen and back, the things that stand on the field as boxes with a height ("solids"),
 * the order in which they must be painted, their shadows and side faces, and the pointer (is it
 * on the robot, where does a drag put the robot). No canvas is used here, so all of it is tested
 * under Node. relief-list.ts turns one moment of a match into the list of what is painted.
 *
 * No height is written down here: every height is read from the world the engine already has
 * (FixedWall.h, Body.z and h, RobotConfig.chassisHeight, the live height of the claw,
 * RefereeProp.z and h). A new game or a changed field needs nothing in this file.
 *
 * Conventions as everywhere in the simulator (core/geometry.ts): millimetres, +x right, +y DOWN
 * the mat - so a larger y is nearer to the viewer -, heading 0 faces up the mat, clockwise.
 */
import { obbCorners, worldToLocal, type OBB, type Vec2 } from '../core/geometry';
import { robotShapesAt } from '../core/robot';
import type { Body, FixedWall, Pose, RefereeProp, RobotConfig } from '../core/types';
import {
  FIRE_KIND,
  FLAME_SIGN_MIN_PIXELS,
  FLAME_SIGN_MM,
  PROP_MIN_PIXELS,
  WALL_MIN_PIXELS,
  propBox,
  robotHull,
  wallDrawBox,
  type StageSim,
  type StageView,
} from './render';

// =============================================================================================
// The numbers
// =============================================================================================

/** How far the view is tilted: the angle between the line of sight and the table, in degrees (90 would be the view from above). */
export const RELIEF_TILT_DEG = 60;
/** How much of its real depth a row of the mat takes on the screen: sin 60 = 0.866. */
export const DEPTH = Math.sin((RELIEF_TILT_DEG * Math.PI) / 180);
/** How far a thing rises on the screen for each millimetre of its height: cos 60 = 0.5. */
export const RISE = Math.cos((RELIEF_TILT_DEG * Math.PI) / 180);

/**
 * A wall taller than this (mm) would hide what stands behind it - the walls of Fire Chief are
 * 150 mm high in cells of 300 mm. Such a wall is drawn as a see-through pane with a solid top edge.
 */
export const SEE_THROUGH_FROM = 100;
/**
 * A tall wall that runs along the near edge of the mat would stand in front of the whole field
 * (in Fire Chief: in front of the START cell). It is drawn this high (mm) instead: a kerb.
 */
export const KERB_HEIGHT = 20;
/** How near an edge of the mat (mm) the middle of a tall wall must be to count as the wall along that edge. */
export const EDGE_WITHIN = 60;
/** A tall wall casts only the shadow of a wall this high (mm): a foot line, not a grey cell. */
export const TALL_WALL_SHADOW = 60;
/** Where the light comes from: millimetres of shadow per millimetre of height, towards +x and towards +y. */
export const LIGHT: Readonly<Vec2> = { x: 0.3, y: 0.22 };

/** Two footprints may reach this far into each other (mm) and still stand side by side: what the robot pushes is pressed in by about a millimetre. */
export const TOUCH = 1.5;
/** Two height ranges may reach this far into each other (mm) and still be one over the other. */
export const LEVEL = 0.5;

/** The base plate of the robot has round corners of this radius (mm) - the plate of the view from above (drawRobot in render.ts). */
export const CHASSIS_CORNER = 13;
/** ... drawn here with this many straight pieces for each corner: an outline of 16 edges. */
export const CHASSIS_CORNER_STEPS = 3;

/** The white edge around the flame of a fire, in screen pixels (the painter strokes it this wide). */
export const FLAME_EDGE = 3;

/** How tall the flame of a fire is drawn (screen pixels) at this scale: the sizes of the view from above. */
export function flameHeight(scale: number): number {
  return Math.max(FLAME_SIGN_MM * scale, FLAME_SIGN_MIN_PIXELS);
}

// =============================================================================================
// Where the mat sits
// =============================================================================================

/**
 * The view from above (it gives the size of the canvas, the scale and the left edge of the mat)
 * with the two numbers of the tilt. `originY` is the screen row of the mat's far edge.
 */
export interface ReliefView extends StageView {
  /** part of its real depth that a row of the mat takes on the screen (about 0.866: see fitRelief) */
  depth: number;
  /** CSS pixels a point rises for each millimetre of height, divided by the scale (0.5) */
  rise: number;
}

/**
 * The tilted view that belongs to a view from above: the same canvas, the same scale and the
 * same left edge, so that a thing keeps its column when the student switches.
 *
 * The tilted mat is less deep than the mat seen from above. It is put in the middle of the
 * height it frees: half of the freed band lies above it (room for what stands up at the far
 * edge), half below it. Its depth is a whole number of device pixels, and so is the row of its far
 * edge: the kept copy of the mat picture is then copied pixel for pixel (MatPainter.paint with
 * `depth`).
 *
 * `standing`: what stands on the field. Given, the view makes sure that nothing of it is cut off
 * at the top of the canvas - on a small stage the flame of Fire Chief's fire, which stands against
 * the far wall, is taller than the band above the mat. The mat is then moved down by exactly the
 * missing pixels (see reliefHeadroom for what counts).
 */
export function fitRelief(top: StageView, matHeight: number, standing?: Pick<StageSim, 'world'>): ReliefView {
  const devicePerMm = top.scale * top.dpr;
  const fullPixels = Math.round(matHeight * devicePerMm);
  const depthPixels = Math.max(1, Math.round(matHeight * devicePerMm * DEPTH));
  const depth = depthPixels / (matHeight * devicePerMm);
  // the device row of the mat's far edge: where it is seen from above, plus half of the freed band
  let farRow = Math.round(top.originY * top.dpr) + Math.round((fullPixels - depthPixels) / 2);
  const view: ReliefView = { ...top, originY: farRow / top.dpr, depth, rise: RISE };
  if (standing) {
    const needed = Math.ceil(reliefHeadroom(standing, view) * top.dpr - 1e-9);
    if (needed > farRow) {
      farRow = needed;
      view.originY = farRow / top.dpr;
    }
  }
  return view;
}

/**
 * How far above the far edge of the mat the picture of the field reaches, in CSS pixels: the room
 * the tilted view needs between the top of the canvas and the mat.
 *
 * What counts is what stands on the field when a match begins: every fixed wall, and every game
 * element where the referee puts it (Body.home) - a fire with its flame and the white edge of the
 * flame. Not the robot and not where things are right now: the mat must not move on the screen
 * while a match is played. (Whatever is carried to the far edge later has the band above the mat:
 * relief.test.ts pins how much height fits there in every game.)
 */
export function reliefHeadroom(sim: Pick<StageSim, 'world'>, view: Pick<ReliefView, 'scale' | 'depth' | 'rise'>): number {
  let most = 0;
  /** a point at row y of the mat, z above it, and `over` screen pixels of drawing above that point */
  const reaches = (y: number, z: number, over = 0): void => {
    const up = view.scale * (view.rise * z - view.depth * y) + over;
    if (up > most) most = up;
  };
  for (const wall of sim.world.walls ?? []) {
    for (const corner of obbCorners(wallDrawBox(wall, WALL_MIN_PIXELS / view.scale))) reaches(corner.y, wall.h);
  }
  for (const body of sim.world.bodies) {
    const { home } = body;
    const top = home.z + body.h;
    for (const corner of obbCorners({ x: home.x, y: home.y, w: body.w, l: body.l, angle: home.angle })) reaches(corner.y, top);
    if (body.kind === FIRE_KIND) reaches(home.y, top, flameHeight(view.scale) + FLAME_EDGE / 2);
  }
  return most;
}

// =============================================================================================
// To the screen and back
// =============================================================================================

/** The CSS pixel of a point of the world: x and y on the mat, z above it (mm). */
export function project(view: ReliefView, x: number, y: number, z = 0): Vec2 {
  return { x: view.originX + view.scale * x, y: view.originY + view.scale * (view.depth * y - view.rise * z) };
}

/**
 * The point of the world, `z` mm above the mat, that is drawn at a CSS pixel. With z left out:
 * the point of the FLOOR under the pixel - what a click on the stage means.
 */
export function reliefToMat(view: ReliefView, cssX: number, cssY: number, z = 0): Vec2 {
  return { x: (cssX - view.originX) / view.scale, y: ((cssY - view.originY) / view.scale + view.rise * z) / view.depth };
}

/** The six numbers of a canvas transform (the arguments of setTransform, in their order). */
export type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];

/**
 * The transform under which a painter that draws in millimetres on the mat - every painter of the
 * view from above does - draws flat at height `z` instead: on the floor (0), on the top of the
 * robot, on the top of a tower.
 */
export function floorMatrix(view: ReliefView, z = 0): Matrix {
  const perMm = view.scale * view.dpr;
  return [perMm, 0, 0, perMm * view.depth, view.originX * view.dpr, (view.originY - view.scale * view.rise * z) * view.dpr];
}

/**
 * A view from above (one scale in both directions, so letters are not squeezed) that agrees with
 * the tilted view on the row y = `anchorY` of the mat, `z` mm above it. For a painter that writes
 * letters beside something on the floor: given this view and its transform (uprightMatrix) it
 * works as it is - also one that keeps its text on the stage, which it asks the view for.
 */
export function uprightView(view: ReliefView, anchorY: number, z = 0): StageView {
  return {
    cssWidth: view.cssWidth,
    cssHeight: view.cssHeight,
    dpr: view.dpr,
    scale: view.scale,
    originX: view.originX,
    originY: view.originY + view.scale * (anchorY * (view.depth - 1) - view.rise * z),
  };
}

/** The transform of uprightView: millimetres on the mat, not squeezed. */
export function uprightMatrix(view: ReliefView, anchorY: number, z = 0): Matrix {
  const upright = uprightView(view, anchorY, z);
  const perMm = view.scale * view.dpr;
  return [perMm, 0, 0, perMm, upright.originX * view.dpr, upright.originY * view.dpr];
}

// =============================================================================================
// The solids: what stands on the field
// =============================================================================================

/**
 * An upright box, as the painting order sees it: a footprint on the mat that bulges nowhere
 * inwards (convex), and the heights it takes up.
 */
export interface Prism {
  /** unique among the solids of one picture, and the same from one picture to the next */
  key: string;
  /** 0 a fixed wall, 1 a game element, 2 a part of the robot, 3 something the referee holds */
  rank: number;
  /** the corners of the footprint, in order round it (mm on the mat) */
  pts: Vec2[];
  /** it takes up z0 .. z1 above the mat (mm) */
  z0: number;
  z1: number;
  /** the columns the footprint takes up */
  x0: number;
  x1: number;
  /** the middle row of the footprint */
  cy: number;
}

/** How a fixed wall is drawn: 'low' a solid box; 'pane' see-through; 'kerb' cut down to a kerb; 'far' tall and solid. */
export type WallLook = 'low' | 'pane' | 'kerb' | 'far';

/** What a solid is. */
export type SolidWhat =
  | { type: 'wall'; wall: FixedWall; look: WallLook }
  | { type: 'body'; body: Body }
  | { type: 'chassis' }
  | { type: 'finger'; side: -1 | 1 }
  | { type: 'prop'; prop: RefereeProp; /** its true box on the mat */ box: OBB; /** too thin to be seen: drawn thicker */ thin: boolean };

export interface Solid extends Prism {
  /** the footprint it is DRAWN with: a thin wall and the referee's card are drawn thicker than they are, the robot with round corners */
  draw: Vec2[];
  what: SolidWhat;
}

/** A prism with the columns and the middle row of its footprint worked out. */
export function prismOf(key: string, rank: number, pts: Vec2[], z0: number, z1: number): Prism {
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  for (const p of pts) {
    if (p.x < x0) x0 = p.x;
    if (p.x > x1) x1 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.y > y1) y1 = p.y;
  }
  return { key, rank, pts, z0, z1, x0, x1, cy: (y0 + y1) / 2 };
}

/**
 * How a fixed wall is drawn in the tilted view.
 *
 * A wall of up to SEE_THROUGH_FROM mm is a solid box. A taller one is a see-through pane, with
 * two exceptions for a wall that runs east-west along an edge of the mat:
 *   - along the NEAR edge it would stand in front of the whole field: it is a kerb;
 *   - along the FAR edge only the table is behind it, and a pane over the dark table looks
 *     muddy: it is solid, at its full height.
 */
export function wallLook(wall: FixedWall, matHeight: number): WallLook {
  if (!(wall.h > SEE_THROUGH_FROM)) return 'low';
  const corners = obbCorners(wall);
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  const eastWest = Math.max(...xs) - Math.min(...xs) > Math.max(...ys) - Math.min(...ys);
  if (eastWest && wall.y >= matHeight - EDGE_WITHIN) return 'kerb';
  if (eastWest && wall.y <= EDGE_WITHIN) return 'far';
  return 'pane';
}

/**
 * The outline of a box with round corners (radius `r`, each corner in `steps` straight pieces),
 * given like the footprint of the robot: `rear` and `front` mm behind and ahead of the pose,
 * `half` mm to each side. Convex; with steps = 3 it has 16 edges.
 */
export function roundedBox(pose: Pose, rear: number, front: number, half: number, r: number, steps: number): Vec2[] {
  const radius = Math.max(0, Math.min(r, half, (front + rear) / 2));
  const sin = Math.sin(pose.heading);
  const cos = Math.cos(pose.heading);
  const pts: Vec2[] = [];
  // in the frame of the robot's drawing: x to its right, y towards its rear
  const put = (x: number, y: number): void => {
    pts.push({ x: pose.x + x * cos - y * sin, y: pose.y + x * sin + y * cos });
  };
  // the middle of each corner's arc, and the angle its arc begins at: front right, rear right, rear left, front left
  const corners: Array<[x: number, y: number, from: number]> = [
    [half - radius, -front + radius, -Math.PI / 2],
    [half - radius, rear - radius, 0],
    [-half + radius, rear - radius, Math.PI / 2],
    [-half + radius, -front + radius, Math.PI],
  ];
  for (const [x, y, from] of corners) {
    for (let k = 0; k <= steps; k++) {
      const angle = from + (k / steps) * (Math.PI / 2);
      put(x + radius * Math.cos(angle), y + radius * Math.sin(angle));
    }
  }
  return pts;
}

/**
 * Everything that stands on the field at this moment, as solids - exactly the boxes the engine
 * works with, so that the painting order below is right for them:
 *   - each fixed wall with its TRUE box (a kerb with the height of a kerb);
 *   - each game element, at the height it is at (on the mat, on a tower, in the claw);
 *   - the chassis of the robot and its two fingers, as core/robot.ts gives them. The arm of the
 *     claw (its neck and palm) is NOT a solid: nothing of the engine stands for it, and as a
 *     solid it made rings in the order (see paintingOrder). It is painted with the chassis;
 *   - each thing the referee holds or has put on the robot.
 * `view` gives the scale: what is thinner than a few screen pixels is DRAWN thicker (Solid.draw),
 * as in the view from above.
 */
export function solidsOf(sim: Pick<StageSim, 'world' | 'robotConfig' | 'game'>, view: Pick<StageView, 'scale'>): Solid[] {
  const world = sim.world;
  const config = sim.robotConfig;
  const pose = world.robot.pose;
  const matHeight = sim.game.mat.height;
  const mmPerPixel = 1 / view.scale;
  const solids: Solid[] = [];
  const add = (key: string, rank: number, pts: Vec2[], z0: number, z1: number, what: SolidWhat, draw: Vec2[] = pts): void => {
    solids.push({ ...prismOf(key, rank, pts, z0, z1), draw, what });
  };

  for (const wall of world.walls ?? []) {
    const look = wallLook(wall, matHeight);
    add(`wall:${wall.id}`, 0, obbCorners(wall), 0, look === 'kerb' ? KERB_HEIGHT : wall.h, { type: 'wall', wall, look }, obbCorners(wallDrawBox(wall, WALL_MIN_PIXELS * mmPerPixel)));
  }

  for (const body of world.bodies) add(`body:${body.id}`, 1, obbCorners(body), body.z, body.z + body.h, { type: 'body', body });

  const shapes = robotShapesAt(config, pose, world.robot.gripper.gap);
  const rounded = roundedBox(pose, config.chassisRear, config.chassisFront, config.chassisWidth / 2, CHASSIS_CORNER, CHASSIS_CORNER_STEPS);
  add('robot:chassis', 2, obbCorners(shapes[0]), 0, config.chassisHeight, { type: 'chassis' }, rounded);
  if (config.gripper.enabled) {
    const under = world.robot.gripper.height;
    const over = under + config.gripper.fingerHeight;
    add('robot:finger-left', 2, obbCorners(shapes[1]), under, over, { type: 'finger', side: -1 });
    add('robot:finger-right', 2, obbCorners(shapes[2]), under, over, { type: 'finger', side: 1 });
  }

  const minThickness = PROP_MIN_PIXELS * mmPerPixel;
  for (const prop of world.props ?? []) {
    const box = propBox(prop, pose);
    const thin = Math.min(box.w, box.l) < minThickness;
    const w = Math.max(box.w, thin && box.w <= box.l ? minThickness : 0);
    const l = Math.max(box.l, thin && box.l < box.w ? minThickness : 0);
    // (a card drawn thicker than it is grows away from the robot, as in the view from above: the face the colour sensor reads stays where it is)
    const ahead = (l - box.l) / 2;
    const drawn: OBB = { x: box.x + Math.sin(box.angle) * ahead, y: box.y - Math.cos(box.angle) * ahead, w, l, angle: box.angle };
    add(`prop:${prop.id}`, 3, obbCorners(box), prop.z, prop.z + prop.h, { type: 'prop', prop, box, thin }, obbCorners(drawn));
  }
  return solids;
}

// =============================================================================================
// The painting order
// =============================================================================================
//
// There is no depth buffer on a 2-D canvas: what is nearer to the viewer must simply be painted
// later. Why the rule below is right, in three facts.
//
// A line of sight. Two points are drawn on the same pixel exactly when they have the same x and
// the same depth * y - rise * z. So of two such points the one with the larger y (further south:
// nearer) is also the higher one.
//
// 1. The floor first. A point of the floor and a point of a solid on one line of sight: the
//    solid's point is higher, so it is nearer. Everything that lies flat on the floor can be
//    painted before every solid.
// 2. Side by side. Two convex footprints that do not overlap cannot change places between two
//    columns - north of each other here, south of each other there - without meeting. So ONE
//    column decides for all: the one further north is painted first. With one exception, which is
//    exact: when the one in front is wholly lower than the base of the one behind, no line of
//    sight meets both (a nearer point would have to be higher), and there is no order between them.
// 3. One over the other. If a ends below the base of b, then on every line that meets both, b's
//    point is the higher one and so the nearer one - whatever the footprints. The lower one first.
//
// The engine never lets two solids take up the same room, so these cases are all there is, and
// the answer for a pair is exact. Two conventions cover what the engine does allow: footprints
// that the robot presses into each other by a millimetre (TOUCH), and things that really pass
// through each other - a letter flap of Fire Fighter and the cube under it, two walls that cross
// at a corner - where a fixed rule decides (see paintedFirst).

/**
 * How deep two convex footprints reach into each other (mm): seen along each of their edges, the
 * width they share - the least of these. Zero or less: they do not overlap. (For two footprints
 * that are pressed into each other this is how far; for one inside the other, the width of the
 * smaller one.)
 */
export function overlapDepth(a: Vec2[], b: Vec2[]): number {
  let least = Infinity;
  for (const poly of [a, b]) {
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % poly.length];
      const len = Math.hypot(q.x - p.x, q.y - p.y);
      if (len < 1e-9) continue;
      // across this edge: how far the two footprints overlap, seen along the edge
      const nx = (q.y - p.y) / len;
      const ny = -(q.x - p.x) / len;
      let a0 = Infinity;
      let a1 = -Infinity;
      let b0 = Infinity;
      let b1 = -Infinity;
      for (const v of a) {
        const d = v.x * nx + v.y * ny;
        if (d < a0) a0 = d;
        if (d > a1) a1 = d;
      }
      for (const v of b) {
        const d = v.x * nx + v.y * ny;
        if (d < b0) b0 = d;
        if (d > b1) b1 = d;
      }
      const overlap = Math.min(a1, b1) - Math.max(a0, b0);
      if (overlap < least) least = overlap;
      if (least <= 0) return least;
    }
  }
  return least;
}

/** The rows a convex footprint takes up in the column x = `at`: [northmost, southmost], or null when the column misses it. */
export function chordAt(pts: Vec2[], at: number): [number, number] | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    if ((p.x - at) * (q.x - at) > 0) continue;
    if (Math.abs(q.x - p.x) < 1e-12) {
      lo = Math.min(lo, p.y, q.y);
      hi = Math.max(hi, p.y, q.y);
      continue;
    }
    const y = p.y + ((at - p.x) / (q.x - p.x)) * (q.y - p.y);
    if (y < lo) lo = y;
    if (y > hi) hi = y;
  }
  return lo <= hi ? [lo, hi] : null;
}

/**
 * Which of two solids must be painted first: -1 = a, 1 = b, 0 = it does not matter (no line of
 * sight meets both). paintedFirst(b, a) is always the opposite of paintedFirst(a, b).
 */
export function paintedFirst(a: Prism, b: Prism): -1 | 0 | 1 {
  // (i) no column in common: no line of sight meets both
  const left = Math.max(a.x0, b.x0);
  const right = Math.min(a.x1, b.x1);
  if (right - left <= 1e-6) return 0;

  // (ii) the footprints overlap
  const deep = overlapDepth(a.pts, b.pts);
  if (deep > 0) {
    // one over the other: the lower one first
    if (a.z1 <= b.z0 + LEVEL) return -1;
    if (b.z1 <= a.z0 + LEVEL) return 1;
    if (deep > TOUCH) {
      // the same room twice (something passes through a flap, two walls cross): a fixed
      // convention - walls, then game elements, then the robot, then what the referee holds (so
      // the letter on a flap stays readable); then the lower base, the one further north, the key
      if (a.rank !== b.rank) return a.rank < b.rank ? -1 : 1;
      if (a.z0 !== b.z0) return a.z0 < b.z0 ? -1 : 1;
      if (a.cy !== b.cy) return a.cy < b.cy ? -1 : 1;
      if (a.key === b.key) return 0;
      return a.key < b.key ? -1 : 1;
    }
  }

  // (iii) side by side: the middle column they share decides
  const at = (left + right) / 2;
  const chordA = chordAt(a.pts, at);
  const chordB = chordAt(b.pts, at);
  if (!chordA || !chordB) return 0;
  const middleA = chordA[0] + chordA[1];
  const middleB = chordB[0] + chordB[1];
  if (middleA === middleB) return 0;
  const front = middleA < middleB ? b : a;
  const back = middleA < middleB ? a : b;
  // the one in front is wholly lower than the base of the one behind: it covers nothing of it
  if (front.z1 <= back.z0 + LEVEL) return 0;
  return middleA < middleB ? -1 : 1;
}

/**
 * The solids in the order they are painted: each one after everything it may cover.
 *
 * The pair rule is exact, but three solids can still form a ring - A before B, B before C, C
 * before A (a raised finger over one cube and beside a tower is enough). No order is right for
 * a ring; without cutting solids into pieces one of them has to be painted too early. So:
 *   - among the solids that wait for nothing, the next one is taken in a fixed order: walls
 *     first (the robot then covers the thickened part of a thin wall, as in the view from above),
 *     then the one further north, then the lower base, then the order of the list. The same
 *     moment always gives the same order: nothing flickers;
 *   - when every solid still waits for another (a ring), `cuts` counts one and the next is the
 *     first solid that has nothing unpainted UNDER it. So a thing is never painted before what
 *     carries it; what goes wrong is a patch of a few pixels for that one pose.
 */
export function paintingOrder<T extends Prism>(solids: readonly T[]): { order: T[]; cuts: number } {
  const n = solids.length;
  const base = solids
    .map((_, i) => i)
    .sort((i, j) => (solids[i].rank === 0 ? 0 : 1) - (solids[j].rank === 0 ? 0 : 1) || solids[i].cy - solids[j].cy || solids[i].z0 - solids[j].z0 || i - j);
  /** after[i]: the solids that must be painted after i; above[i]: those of them that stand on or hang over i */
  const after: number[][] = solids.map(() => []);
  const above: number[][] = solids.map(() => []);
  /** how many unpainted solids each one still waits for, and how many of them are under it */
  const waits = new Array<number>(n).fill(0);
  const under = new Array<number>(n).fill(0);
  const then = (first: number, second: number): void => {
    after[first].push(second);
    waits[second]++;
    if (solids[first].z1 <= solids[second].z0 + LEVEL && overlapDepth(solids[first].pts, solids[second].pts) > 0) {
      above[first].push(second);
      under[second]++;
    }
  };
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const first = paintedFirst(solids[i], solids[j]);
      if (first === -1) then(i, j);
      else if (first === 1) then(j, i);
    }
  }

  const done = new Array<boolean>(n).fill(false);
  const order: T[] = [];
  let cuts = 0;
  for (let k = 0; k < n; k++) {
    let pick = base.find((s) => !done[s] && waits[s] === 0);
    if (pick === undefined) {
      cuts++;
      // (the last choice cannot happen with boxes that have a height: it only keeps a picture from failing)
      pick = base.find((s) => !done[s] && under[s] === 0) ?? base.find((s) => !done[s]);
    }
    if (pick === undefined) break;
    done[pick] = true;
    order.push(solids[pick]);
    for (const s of after[pick]) waits[s]--;
    for (const s of above[pick]) under[s]--;
  }
  return { order, cuts };
}

// =============================================================================================
// Side faces and shadows
// =============================================================================================

/** One side face of a solid as it is seen: its four corners in CSS pixels, and which way it faces on the mat. */
export interface Face {
  /** which edge of the footprint it stands on: from corner `edge` to the next one */
  edge: number;
  /** foot of the edge's first corner, foot of its second, top of its second, top of its first */
  quad: Vec2[];
  /** the direction the face looks in, on the mat (length 1): ny > 0 is towards the viewer */
  nx: number;
  ny: number;
}

function signedArea(pts: Vec2[]): number {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    area += p.x * q.y - q.x * p.y;
  }
  return area / 2;
}

/**
 * The side faces of an upright box that the viewer sees: those that look south. (A face that
 * looks north is behind its own box, and a face that looks exactly east or west is seen from its
 * edge - nothing is turned in this view.) `pts`: the footprint, convex, in either direction round.
 */
export function sideFaces(pts: Vec2[], z0: number, z1: number, view: ReliefView): Face[] {
  const turn = signedArea(pts) >= 0 ? 1 : -1;
  const faces: Face[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    const len = Math.hypot(q.x - p.x, q.y - p.y);
    if (len < 1e-9) continue;
    const nx = (turn * (q.y - p.y)) / len;
    const ny = (-turn * (q.x - p.x)) / len;
    if (ny <= 1e-6) continue;
    faces.push({ edge: i, quad: [project(view, p.x, p.y, z0), project(view, q.x, q.y, z0), project(view, q.x, q.y, z1), project(view, p.x, p.y, z1)], nx, ny });
  }
  return faces;
}

/** The smallest convex outline round a set of points (its corners in order round it). */
export function convexHull(points: Vec2[]): Vec2[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  if (sorted.length < 3) return sorted;
  const cross = (o: Vec2, a: Vec2, b: Vec2): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Vec2[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Vec2[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const p = sorted[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  upper.pop();
  lower.pop();
  return lower.concat(upper);
}

/**
 * The shadow an upright box casts on the floor (mm on the mat): the outline round its footprint
 * moved by LIGHT * z0 and by LIGHT * z1. A thing that stands on the mat has its shadow at its
 * foot; the shadow of a lifted thing comes away from it - the sign that it is in the air.
 */
export function shadowHull(pts: Vec2[], z0: number, z1: number): Vec2[] {
  const all: Vec2[] = [];
  for (const z of [z0, z1]) {
    for (const p of pts) all.push({ x: p.x + LIGHT.x * z, y: p.y + LIGHT.y * z });
  }
  return convexHull(all);
}

// =============================================================================================
// The pointer
// =============================================================================================

/** Does the straight line from a to b meet an oriented box grown by `grow` mm on every side? */
function segmentMeetsBox(a: Vec2, b: Vec2, box: OBB, grow: number): boolean {
  const frame = { x: box.x, y: box.y, heading: box.angle };
  const from = worldToLocal(frame, a);
  const to = worldToLocal(frame, b);
  let enter = 0;
  let leave = 1;
  const slabs: Array<[at: number, step: number, half: number]> = [
    [from.forward, to.forward - from.forward, box.l / 2 + grow],
    [from.right, to.right - from.right, box.w / 2 + grow],
  ];
  for (const [at, step, half] of slabs) {
    if (Math.abs(step) < 1e-12) {
      if (at < -half || at > half) return false;
      continue;
    }
    let t0 = (-half - at) / step;
    let t1 = (half - at) / step;
    if (t0 > t1) [t0, t1] = [t1, t0];
    if (t0 > enter) enter = t0;
    if (t1 < leave) leave = t1;
    if (enter > leave) return false;
  }
  return true;
}

/**
 * Is a CSS pixel on the picture of the robot standing at `pose`? The robot's picture is its box
 * (robotHull of render.ts: chassis and gripper) from the floor up to the top of the chassis. A
 * pixel shows one line of sight; on the mat that line runs from the floor point under the pixel
 * to the point under it at the height of the chassis, and the pixel is on the robot exactly when
 * that line meets the box. `tolerance`: the box grown by so many mm, as robotHit does it - seen
 * from above (a robot of height 0) the two are the same test.
 */
export function reliefRobotHit(config: RobotConfig, pose: Pose, view: ReliefView, cssX: number, cssY: number, tolerance = 0): boolean {
  const floor = reliefToMat(view, cssX, cssY, 0);
  const top = reliefToMat(view, cssX, cssY, config.chassisHeight);
  return segmentMeetsBox(floor, top, robotHull(config, pose), tolerance);
}

/**
 * Dragging the robot, first half - when the pointer goes down on the robot: how far the robot's
 * position (the middle of its axle, on the floor) is from the floor point under the pointer.
 *
 * A pointer on the robot's top is not over the robot's position: the pixel in the middle of the
 * top means a floor point about 52 mm further up the mat. A drag that put the robot at the floor
 * point under the pointer would make it jump by that much at the first move. So the distance is
 * kept ...
 */
export function reliefGrabOffset(view: ReliefView, pose: Pick<Pose, 'x' | 'y'>, cssX: number, cssY: number): Vec2 {
  const floor = reliefToMat(view, cssX, cssY, 0);
  return { x: pose.x - floor.x, y: pose.y - floor.y };
}

/** ... and, second half - while the pointer moves: the robot's position is the floor point under the pointer plus that distance. */
export function reliefDragTo(view: ReliefView, offset: Vec2, cssX: number, cssY: number): Vec2 {
  const floor = reliefToMat(view, cssX, cssY, 0);
  return { x: floor.x + offset.x, y: floor.y + offset.y };
}
