/**
 * Where the viewer of the 3D stage stands, and what lies under the pointer: plain numbers.
 *
 * The 3D stage draws the field with a camera. This file decides where that camera is, and it
 * answers what the pointer asks of a picture taken by it. It knows nothing of three.js and nothing
 * of the page: it works on numbers in the frame of ./space.ts (millimetres, X to the right, Y up,
 * Z down the mat), so all of it is tested under Node. The stage turns a ViewNow into its camera:
 *
 *     camera.position.set(...view.eye);   camera.up.set(0, 1, 0);   camera.lookAt(...view.target);
 *     camera.fov = view.fov;   camera.aspect = view.width / view.height;
 *     camera.near = view.near;   camera.far = view.far;   camera.updateProjectionMatrix();
 *
 * What is here, in the order of the file:
 *
 *   1. The numbers: every tilt, distance, limit and step, each with what it does. Change them here.
 *   2. The ways of looking. The student switches between three: 'field' (the whole mat, seen from
 *      its lower edge), 'follow' (behind and above the robot, turning with it) and 'close' (low
 *      and near, from the front side of the robot, to watch the claw). On top of each lies what
 *      the student changed with the buttons or the mouse - a turn, a tilt, a zoom -, kept inside
 *      limits. That is a CameraState; changing the way of looking forgets the changes.
 *   3. The camera itself: viewOf(state, stage) gives a ViewNow - the eye, the point looked at, the
 *      lens, near and far. 'field' is FITTED: whatever the shape of the canvas, every corner of
 *      the mat and of its margin is in the picture, and the picture is as large as that allows.
 *   4. Smooth following: eased(last, wanted, seconds) gives the camera to show between the one of
 *      the last frame and the one wanted now, and cameraMoving says whether another frame is due.
 *   5. The pointer: the line of sight under a pixel, the point of the floor under it, the pixel of
 *      a point of the field, and "is the pointer on the robot".
 *   6. Dragging with the mouse: pixels moved become a turn and a tilt.
 *
 * Angles of the camera are DEGREES, because the student's turn step is (15) and three.js wants its
 * lens in degrees:
 *   - `round`: where the eye stands round the point it looks at. 0 = on the side of the mat's lower
 *     edge (it looks up the mat), 90 = on the side of the mat's right edge; it grows as the viewer
 *     walks to the RIGHT round the table (anticlockwise seen from above).
 *   - `tilt`: how far above the table the eye is, seen from the point looked at. 90 would be the
 *     view from straight above; 0 would look along the table.
 * The robot's heading stays what it is everywhere in the simulator: radians, 0 = up the mat,
 * clockwise. Pixels are CSS pixels of the canvas, from its top-left corner, y downwards.
 */
import type { OBB, Vec2 } from '../../core/geometry';
import { robotShapesAt } from '../../core/robot';
import type { Pose, RobotConfig } from '../../core/types';
import { CAMERA_MODES, DEFAULT_CAMERA_MODE, isCameraMode, type CameraMode } from './camera-modes';
import { placeAhead, type Point3 } from './space';

export { CAMERA_MODES, DEFAULT_CAMERA_MODE, isCameraMode, type CameraMode };

// =============================================================================================
// 1. The numbers
// =============================================================================================

// (the three ways of looking - 'field', 'follow', 'close' - have their names in ./camera-modes.ts, which every page can afford to load)

// ---- the lens

/**
 * How wide the lens opens across the SHORTER side of the canvas (degrees). 35 is a mild lens: the
 * far edge of the mat is clearly smaller than the near one, and nothing looks bent. A wide canvas
 * sees more to the sides, a tall one more above and below.
 */
export const LENS_DEG = 35;
/**
 * The lens never opens wider than this from top to bottom (degrees) - on a canvas even narrower
 * than a tall phone. FIELD_TILT_MIN_DEG must stay above half of it, so that 'field' never has the
 * horizon in its picture.
 */
export const LENS_MAX_DEG = 66;

// ---- 'field': the whole mat

/** How far above the table 'field' looks from (degrees). The hand-drawn tilted view uses 60; a little lower shows more of the sides of what stands on the mat. */
export const FIELD_TILT_DEG = 55;
/** The lowest and the highest 'field' can be tilted to (degrees): lower, the far edge of the mat becomes a thin strip; 90 would be the view from above, which the stage already has. */
export const FIELD_TILT_MIN_DEG = 35;
export const FIELD_TILT_MAX_DEG = 85;
/** How far 'field' can be zoomed out and in: at 0.7 the mat still takes most of the picture, at 4 a quarter of the mat fills it. */
export const FIELD_ZOOM_MIN = 0.7;
export const FIELD_ZOOM_MAX = 4;

// ---- 'follow': behind and above the robot

/** How far above the table 'follow' looks from (degrees): high enough to see, over the robot, the claw and what the robot drives towards. */
export const FOLLOW_TILT_DEG = 40;
/** How far from the point it looks at 'follow' stands (mm): the robot with its claw takes about a third of the picture. */
export const FOLLOW_DISTANCE = 740;
/** The point 'follow' looks at: this far ahead of the drive axle (mm) - between the middle of the robot and its claw - ... */
export const FOLLOW_AHEAD = 75;
/** ... and this high above the mat (mm): half the height of the robot. */
export const FOLLOW_LOOK_HEIGHT = 45;
/** The lowest and the highest 'follow' can be tilted to (degrees). */
export const FOLLOW_TILT_MIN_DEG = 10;
export const FOLLOW_TILT_MAX_DEG = 80;
/** How far 'follow' can be zoomed out and in: from 1640 mm away (most of the mat in the picture) to 310 mm (the robot fills it). */
export const FOLLOW_ZOOM_MIN = 0.45;
export const FOLLOW_ZOOM_MAX = 2.4;

// ---- 'close': low and near, from the front side

/** How far above the table 'close' looks from (degrees): low, to see under the claw. */
export const CLOSE_TILT_DEG = 16;
/** How far from the point it looks at 'close' stands (mm): the claw and the front of the robot fill the picture. */
export const CLOSE_DISTANCE = 430;
/**
 * How far round from straight in front of the robot 'close' stands (degrees), towards the robot's
 * LEFT-hand side (a negative number: its right-hand side). From straight in front the two fingers
 * hide what is between them; from the side the gap shows.
 */
export const CLOSE_SIDE_DEG = 35;
/** Where a robot works, when the stage does not say which robot this is: this far ahead of the drive axle (mm). With a robot: the middle of its claw, or the front of a robot without one (reachOf). */
export const CLOSE_AHEAD = 140;
/** The point 'close' looks at lies this far (mm) behind where the robot works: the claw stays in the middle of the picture, and the front of the robot that carries it is in the picture too - also on a narrow phone. */
export const CLOSE_BACK = 25;
/** ... and this high above the mat (mm): where the fingers close on a thing that stands on the mat. */
export const CLOSE_LOOK_HEIGHT = 35;
/** The lowest and the highest 'close' can be tilted to (degrees). */
export const CLOSE_TILT_MIN_DEG = 6;
export const CLOSE_TILT_MAX_DEG = 70;
/** How far 'close' can be zoomed out and in: from 860 mm away to 240 mm, where one finger is a fifth of the picture. */
export const CLOSE_ZOOM_MIN = 0.5;
export const CLOSE_ZOOM_MAX = 1.8;
/**
 * 'close' with something riding on the robot (the Team Box of Locker Room): a load whose top is
 * higher above the mat than this (mm) is higher than the robot itself ...
 */
export const CLOSE_LOAD_ABOVE = 90;
/** ... and for every mm above it the camera looks this much higher (mm) ... */
export const CLOSE_LOAD_LOOK = 0.3;
/** ... and stands this share of CLOSE_DISTANCE further away: the top of the load stays in the picture. */
export const CLOSE_LOAD_BACK = 0.0037;

// ---- one press of a button

/** One press of a "turn" button turns the camera this far round the point it looks at (degrees). */
export const TURN_STEP_DEG = 15;
/** One press of a "tilt" button (degrees). The stage has no such button yet: the camera is tilted by dragging. */
export const TILT_STEP_DEG = 8;
/** One press of "zoom in" brings the camera nearer by this factor; "zoom out" takes it as much further. */
export const ZOOM_STEP = 1.25;

// ---- dragging with the mouse

/** Dragging sideways turns the camera by this many degrees for each pixel: the width of a small stage is about half a turn. */
export const DRAG_TURN_DEG_PER_PIXEL = 0.4;
/** Dragging up or down tilts it by this many degrees for each pixel. */
export const DRAG_TILT_DEG_PER_PIXEL = 0.3;

// ---- smooth following

/** The camera closes 63 % of the way it still has to GO in this many seconds: it stays with a driving robot without shaking with it. */
export const EASE_MOVE_SECONDS = 0.16;
/** ... and 63 % of the way it still has to TURN in this many seconds: slower, so that a robot spinning on the spot does not throw the picture round. */
export const EASE_TURN_SECONDS = 0.28;
/** The camera has arrived when it is within this of where it is wanted (mm, and degrees): less than a pixel of the picture. */
export const SETTLED_MM = 0.2;
export const SETTLED_DEG = 0.02;

// ---- how near and how far the camera draws

/** Nothing nearer to the eye than this share of the distance to the point looked at is drawn ... */
export const NEAR_SHARE = 0.03;
/** ... but never less than this (mm), nor more than this: the depth of the picture stays exact. */
export const NEAR_MIN = 8;
export const NEAR_MAX = 120;
/** The camera draws the table to this far outside the margin (mm): the edge of the table and what the stage puts round it. */
export const FAR_BEYOND_TABLE = 800;

/** The strips that buttons cover (see StageNow.covered) never take more than this share of the width, or of the height, between them. */
export const COVERED_MOST = 0.4;

// =============================================================================================
// 2. The ways of looking, and what the student changed
// =============================================================================================

/** How the student looks at the stage. */
export interface CameraState {
  mode: CameraMode;
  /** degrees the student turned the camera round the point it looks at; more = the viewer walks to the right round the table. Kept in (-180, 180]. */
  turn: number;
  /** degrees the student tilted it, on top of the tilt of the way of looking; more = from higher up */
  tilt: number;
  /** how much nearer than the way of looking starts: 1 = as it starts, 2 = at half the distance */
  zoom: number;
}

/** What a way of looking starts with, and how far it can be changed. */
export interface Look {
  /** degrees above the table it starts at */
  tilt: number;
  tiltMin: number;
  tiltMax: number;
  zoomMin: number;
  zoomMax: number;
}

const LOOKS: Readonly<Record<CameraMode, Readonly<Look>>> = {
  field: { tilt: FIELD_TILT_DEG, tiltMin: FIELD_TILT_MIN_DEG, tiltMax: FIELD_TILT_MAX_DEG, zoomMin: FIELD_ZOOM_MIN, zoomMax: FIELD_ZOOM_MAX },
  follow: { tilt: FOLLOW_TILT_DEG, tiltMin: FOLLOW_TILT_MIN_DEG, tiltMax: FOLLOW_TILT_MAX_DEG, zoomMin: FOLLOW_ZOOM_MIN, zoomMax: FOLLOW_ZOOM_MAX },
  close: { tilt: CLOSE_TILT_DEG, tiltMin: CLOSE_TILT_MIN_DEG, tiltMax: CLOSE_TILT_MAX_DEG, zoomMin: CLOSE_ZOOM_MIN, zoomMax: CLOSE_ZOOM_MAX },
};

const RAD = Math.PI / 180;
const clamp = (value: number, low: number, high: number): number => (value < low ? low : value > high ? high : value);

/** An angle in degrees brought into (-180, 180]. */
export function wrapDegrees(angle: number): number {
  let wrapped = angle % 360;
  if (wrapped > 180) wrapped -= 360;
  if (wrapped <= -180) wrapped += 360;
  // (no "minus zero": a camera that was turned there and back is the camera that never turned)
  return wrapped === 0 ? 0 : wrapped;
}

/** What a way of looking starts with and how far it can be changed (the numbers above, in one record). */
export function lookOf(mode: CameraMode): Readonly<Look> {
  return LOOKS[mode];
}

/** A way of looking as it starts: nothing turned, tilted or zoomed. */
export function startOf(mode: CameraMode): CameraState {
  return { mode, turn: 0, tilt: 0, zoom: 1 };
}

/**
 * A state brought inside its limits: the turn into (-180, 180], the tilt between the lowest and
 * the highest of its way of looking (so the eye is never under the table, and never exactly above
 * the point it looks at), the zoom between its nearest and its furthest. Whatever is no number, or
 * no way of looking, becomes what a way of looking starts with. A state that is already inside its
 * limits is given back as it is (the same object).
 */
export function limited(state: CameraState): CameraState {
  const mode = isCameraMode(state.mode) ? state.mode : DEFAULT_CAMERA_MODE;
  const look = LOOKS[mode];
  const turn = Number.isFinite(state.turn) ? wrapDegrees(state.turn) : 0;
  const tilt = clamp(Number.isFinite(state.tilt) ? state.tilt : 0, look.tiltMin - look.tilt, look.tiltMax - look.tilt);
  const zoom = clamp(Number.isFinite(state.zoom) && state.zoom > 0 ? state.zoom : 1, look.zoomMin, look.zoomMax);
  if (mode === state.mode && Object.is(turn, state.turn) && tilt === state.tilt && zoom === state.zoom) return state;
  return { mode, turn, tilt, zoom };
}

/** The student chose a way of looking. Another one than now: it starts as it always starts (what was turned, tilted and zoomed is forgotten). The one that is shown: nothing changes. */
export function lookingAs(state: CameraState, mode: CameraMode): CameraState {
  return state.mode === mode ? limited(state) : startOf(mode);
}

/** Back to how this way of looking starts. */
export function backToStart(state: CameraState): CameraState {
  return startOf(limited(state).mode);
}

/** Is this way of looking as it starts? (Then a "back to the start" button has nothing to do.) */
export function asStarted(state: CameraState): boolean {
  const s = limited(state);
  return Math.abs(s.turn) < 1e-9 && Math.abs(s.tilt) < 1e-9 && Math.abs(s.zoom - 1) < 1e-9;
}

/**
 * A state with some of its numbers changed, inside the limits. When nothing is different after
 * all - a press at a limit - the state itself is given back (the same object), so that a screen
 * which keeps it sees that nothing happened.
 */
function changed(state: CameraState, turn: number, tilt: number, zoom: number): CameraState {
  const next = limited({ mode: state.mode, turn, tilt, zoom });
  return next.turn === state.turn && next.tilt === state.tilt && next.zoom === state.zoom ? state : next;
}

/** `steps` presses of a "turn" button: +1 = the viewer walks one step to the right round the table, -1 = to the left. */
export function turned(state: CameraState, steps: number): CameraState {
  const s = limited(state);
  return changed(s, s.turn + steps * TURN_STEP_DEG, s.tilt, s.zoom);
}

/** `steps` presses of a "tilt" button: +1 = from higher up, -1 = lower. It stops at the limits of the way of looking. */
export function tilted(state: CameraState, steps: number): CameraState {
  const s = limited(state);
  return changed(s, s.turn, s.tilt + steps * TILT_STEP_DEG, s.zoom);
}

/** `steps` presses of a "zoom" button: +1 = nearer, -1 = further. It stops at the limits. (Parts of a step are allowed: a wheel, two fingers.) */
export function zoomed(state: CameraState, steps: number): CameraState {
  const s = limited(state);
  // (dividing on the way out, so that one step in and one step out give exactly the zoom there was)
  return changed(s, s.turn, s.tilt, steps >= 0 ? s.zoom * Math.pow(ZOOM_STEP, steps) : s.zoom / Math.pow(ZOOM_STEP, -steps));
}

/** The tilt the camera has in this state (degrees above the table): the tilt of the way of looking and what the student added. */
export function tiltOf(state: CameraState): number {
  const s = limited(state);
  return LOOKS[s.mode].tilt + s.tilt;
}

// =============================================================================================
// 3. The camera itself
// =============================================================================================

/** Strips of the canvas that something lies on, in CSS pixels from each edge. */
export interface Covered {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

/** What is on the stage at one moment, as far as the camera needs it. */
export interface StageNow {
  /** the mat (mm) */
  matWidth: number;
  matHeight: number;
  /** the strip of table shown round the mat (mm): the margin the view from above shows */
  margin: number;
  /** where the robot stands */
  robot: Pose;
  /** the canvas, in CSS pixels */
  width: number;
  height: number;
  /** which robot this is: it tells 'close' where the claw works. Left out: CLOSE_AHEAD. */
  robotConfig?: RobotConfig;
  /** strips of the canvas that buttons cover: 'field' keeps the mat and its margin out of them. Left out: nothing is covered. */
  covered?: Covered;
  /**
   * The height of the tallest thing that stands on the field (mm). 'field' then keeps a thing that
   * tall in the picture wherever on the mat it stands (a wall along the far edge). Left out: 0 -
   * only the floor is fitted, and what stands at the far edge has the margin above it.
   */
  tall?: number;
  /**
   * The height of the top of what rides on the robot (mm above the mat): 'close' then stands
   * back and looks higher, so that the load is in the picture with the robot. Left out, or no
   * higher than CLOSE_LOAD_ABOVE: the robot alone.
   */
  load?: number;
}

/** The camera at one moment: plain numbers in the frame of ./space.ts. Read it; make one only with viewOf, eased or viewFrom. */
export interface ViewNow {
  /** where the eye is */
  eye: Point3;
  /** the point it looks at */
  target: Point3;
  /** the lens: its opening from top to bottom, in degrees (PerspectiveCamera.fov) */
  fov: number;
  /** nothing nearer to the eye than `near` and nothing further than `far` is drawn (mm along the line of sight) */
  near: number;
  far: number;
  /** the canvas this camera draws on, in CSS pixels (its aspect is width / height) */
  width: number;
  height: number;
  /** the same eye as three numbers round the target (see the top of the file): degrees round it, degrees above the table, mm away */
  round: number;
  tilt: number;
  distance: number;
}

/** A side of the canvas that is at least one pixel and a number. */
const side = (pixels: number): number => (Number.isFinite(pixels) && pixels >= 1 ? pixels : 1);

/** The lens for a canvas of this shape (width / height): LENS_DEG across its shorter side, in degrees from top to bottom. */
export function lensFor(aspect: number): number {
  if (!(aspect < 1)) return LENS_DEG;
  return Math.min(LENS_MAX_DEG, (2 * Math.atan(Math.tan((LENS_DEG * RAD) / 2) / Math.max(aspect, 1e-6))) / RAD);
}

/** How far ahead of its drive axle a robot works (mm): the middle of its claw, or its front when it has none. */
export function reachOf(config: RobotConfig | undefined): number {
  if (!config) return CLOSE_AHEAD;
  return config.gripper.enabled ? config.gripper.gripForward : config.chassisFront;
}

/**
 * The camera that stands `distance` mm from `target`, `round` degrees round it and `tilt` degrees
 * above the table. Every ViewNow is made here, so its eye always agrees with its three numbers.
 */
export function viewFrom(target: Point3, round: number, tilt: number, distance: number, fov: number, near: number, far: number, width: number, height: number): ViewNow {
  const flat = distance * Math.cos(tilt * RAD);
  const eye: Point3 = [target[0] + flat * Math.sin(round * RAD), target[1] + distance * Math.sin(tilt * RAD), target[2] + flat * Math.cos(round * RAD)];
  return { eye, target, fov, near, far, width, height, round, tilt, distance };
}

/**
 * The directions of a camera, each of length 1: `f` the way it looks, `r` to the right of its
 * picture, `u` up its picture - what lookAt with "up = +Y" gives - and the tangents of half its
 * lens, across (`tanH`) and from top to bottom (`tanV`).
 */
interface Frame {
  fx: number;
  fy: number;
  fz: number;
  rx: number;
  rz: number;
  ux: number;
  uy: number;
  uz: number;
  tanH: number;
  tanV: number;
}

function frameOf(round: number, tilt: number, fov: number, aspect: number): Frame {
  const sinR = Math.sin(round * RAD);
  const cosR = Math.cos(round * RAD);
  const sinT = Math.sin(tilt * RAD);
  const cosT = Math.cos(tilt * RAD);
  const tanV = Math.tan((fov * RAD) / 2);
  return { fx: -cosT * sinR, fy: -sinT, fz: -cosT * cosR, rx: cosR, rz: -sinR, ux: -sinT * sinR, uy: cosT, uz: -sinT * cosR, tanH: tanV * aspect, tanV };
}

const frameOfView = (view: ViewNow): Frame => frameOf(view.round, view.tilt, view.fov, view.width / view.height);

/**
 * The part of the canvas that nothing covers, as the camera counts it: from -1 (left, bottom) to
 * +1 (right, top). The strips are cut down when together they would take more than COVERED_MOST.
 */
function uncovered(covered: Covered | undefined, width: number, height: number): [x0: number, x1: number, y0: number, y1: number] {
  const strip = (pixels: number | undefined): number => (pixels !== undefined && Number.isFinite(pixels) && pixels > 0 ? pixels : 0);
  let left = strip(covered?.left) / width;
  let right = strip(covered?.right) / width;
  let top = strip(covered?.top) / height;
  let bottom = strip(covered?.bottom) / height;
  if (left + right > COVERED_MOST) {
    const cut = COVERED_MOST / (left + right);
    left *= cut;
    right *= cut;
  }
  if (top + bottom > COVERED_MOST) {
    const cut = COVERED_MOST / (top + bottom);
    top *= cut;
    bottom *= cut;
  }
  return [-1 + 2 * left, 1 - 2 * right, -1 + 2 * bottom, 1 - 2 * top];
}

/**
 * 'field': the nearest eye from which a camera that looks in the given direction has the whole
 * field in its picture.
 *
 * The direction is given (round, tilt), so only the PLACE of the eye is sought - and for a camera
 * that does not turn, "this point is left of the right edge of the picture" is a flat wall in
 * space that the eye must stay behind. Four edges and a handful of points give four walls; the
 * eye may be anywhere behind all of them. The left and the right wall together say how far back
 * the eye must be for the WIDTH of the field, the upper and the lower one for its HEIGHT; the eye
 * goes as far back as the stricter pair asks (then the field touches both of those edges: it could
 * not be larger). In the other direction it has room to spare, and stands where as much of the
 * picture is left free on one side of the field as on the other (centred).
 *
 * The points: the four corners of the mat with its margin, on the floor - and, when the stage
 * names a height (StageNow.tall), the four corners of the mat at that height.
 */
function fitField(stage: StageNow, round: number, tilt: number, fov: number, width: number, height: number): { target: Point3; distance: number } {
  const c = frameOf(round, tilt, fov, width / height);
  const [x0, x1, y0, y1] = uncovered(stage.covered, width, height);
  // each point, told along the camera's own three directions: the way it looks, to its right, up
  const ahead: number[] = [];
  const aside: number[] = [];
  const above: number[] = [];
  // how far each wall is from the origin, along the direction it is told in (the least over all points)
  let wallLeft = Infinity;
  let wallRight = Infinity;
  let wallBottom = Infinity;
  let wallTop = Infinity;
  const take = (x: number, y: number, z: number): void => {
    const f = x * c.fx + y * c.fy + z * c.fz;
    const r = x * c.rx + z * c.rz;
    const u = x * c.ux + y * c.uy + z * c.uz;
    ahead.push(f);
    aside.push(r);
    above.push(u);
    wallLeft = Math.min(wallLeft, r - x0 * c.tanH * f);
    wallRight = Math.min(wallRight, x1 * c.tanH * f - r);
    wallBottom = Math.min(wallBottom, u - y0 * c.tanV * f);
    wallTop = Math.min(wallTop, y1 * c.tanV * f - u);
  };
  const m = Math.max(0, stage.margin);
  for (const x of [-m, stage.matWidth + m]) for (const z of [-m, stage.matHeight + m]) take(x, 0, z);
  const tall = stage.tall !== undefined && stage.tall > 0 ? stage.tall : 0;
  if (tall > 0) for (const x of [0, stage.matWidth]) for (const z of [0, stage.matHeight]) take(x, tall, z);

  // the eye, told along the same three directions: `along` the way it looks, `across` to its right, `up`
  const along = Math.min((wallLeft + wallRight) / ((x1 - x0) * c.tanH), (wallBottom + wallTop) / ((y1 - y0) * c.tanV));
  /**
   * Between `low` and `high` (both allowed): the place of the eye, in one of the two directions
   * of the picture, at which the points leave as much room at one edge as at the other. Moving
   * the eye one way moves every point of the picture the other way, so the difference of the two
   * rooms only ever falls: halving the stretch finds where it is nothing.
   */
  const centred = (low: number, high: number, places: number[], tan: number, edge0: number, edge1: number): number => {
    for (let k = 0; k < 48 && high - low > 1e-9; k++) {
      const middle = (low + high) / 2;
      let least = Infinity;
      let most = -Infinity;
      for (let i = 0; i < places.length; i++) {
        const at = (places[i] - middle) / (tan * (ahead[i] - along));
        if (at < least) least = at;
        if (at > most) most = at;
      }
      if (least - edge0 > edge1 - most) low = middle;
      else high = middle;
    }
    return (low + high) / 2;
  };
  const across = centred(x1 * c.tanH * along - wallRight, wallLeft + x0 * c.tanH * along, aside, c.tanH, x0, x1);
  const up = centred(y1 * c.tanV * along - wallTop, wallBottom + y0 * c.tanV * along, above, c.tanV, y0, y1);
  const eyeX = across * c.rx + up * c.ux + along * c.fx;
  const eyeY = up * c.uy + along * c.fy;
  const eyeZ = across * c.rz + up * c.uz + along * c.fz;
  // the point looked at: where the middle line of sight meets the floor (the eye is above the floor: FIELD_TILT_MIN_DEG keeps the horizon out of the picture)
  const distance = eyeY / Math.sin(tilt * RAD);
  return { target: [eyeX + distance * c.fx, 0, eyeZ + distance * c.fz], distance };
}

/** How far from `target` the furthest thing is that the camera must still draw (mm): the corner of the table, FAR_BEYOND_TABLE outside the margin. */
function beyond(stage: StageNow, target: Point3): number {
  const out = Math.max(0, stage.margin) + FAR_BEYOND_TABLE;
  const dx = Math.max(Math.abs(target[0] + out), Math.abs(target[0] - stage.matWidth - out));
  const dz = Math.max(Math.abs(target[2] + out), Math.abs(target[2] - stage.matHeight - out));
  return Math.hypot(dx, target[1], dz);
}

/** The last question viewOf was asked (`asked`), the one it is being asked (`asking`), and the last answer. */
const asked = new Float64Array(19);
const asking = new Float64Array(19);
let answer: ViewNow | null = null;

/**
 * The camera for a way of looking and what is on the stage now.
 *
 *   'field'   looks at the mat from the side of its lower edge (turned by what the student
 *             turned), and stands where the whole mat with its margin just fits the canvas -
 *             whatever the canvas is: a tall phone, a square, a wide screen (see fitField).
 *             Zooming brings it nearer to the point in the middle of that picture.
 *   'follow'  looks at the middle of the robot from behind and above, and turns with the robot.
 *   'close'   looks at the claw (the front of a robot without one) from low and near, from the
 *             front and a little from the robot's left, and turns with the robot too. The claw
 *             is nearly in the middle of the picture: the camera looks at a point just behind it.
 *             With a load on the robot (StageNow.load) it stands back and looks higher.
 *
 * It is the camera WANTED now. A stage that wants it smooth shows eased(last, wanted, seconds).
 *
 * The stage asks this on every frame, and on most frames nothing has changed - in 'field' not
 * even while the robot drives. The last question and its answer are therefore kept: the same
 * question again is answered with THE SAME OBJECT, without any arithmetic and without making
 * anything new (and a stage that compares what it got with what it had sees at once that the
 * camera did not move). So a ViewNow is to be read, never changed.
 */
export function viewOf(state: CameraState, stage: StageNow): ViewNow {
  const s = limited(state);
  const width = side(stage.width);
  const height = side(stage.height);
  const pose = stage.robot;
  const field = s.mode === 'field';

  // the question, as numbers: everything the answer depends on in this way of looking, and nothing else
  const q = asking;
  q[0] = CAMERA_MODES.indexOf(s.mode);
  q[1] = s.turn;
  q[2] = s.tilt;
  q[3] = s.zoom;
  q[4] = stage.matWidth;
  q[5] = stage.matHeight;
  q[6] = stage.margin;
  q[7] = width;
  q[8] = height;
  q[9] = field ? (stage.covered?.top ?? 0) : 0;
  q[10] = field ? (stage.covered?.right ?? 0) : 0;
  q[11] = field ? (stage.covered?.bottom ?? 0) : 0;
  q[12] = field ? (stage.covered?.left ?? 0) : 0;
  q[13] = field ? (stage.tall ?? 0) : 0;
  q[14] = field ? 0 : pose.x;
  q[15] = field ? 0 : pose.y;
  q[16] = field ? 0 : pose.heading;
  q[17] = s.mode === 'close' ? reachOf(stage.robotConfig) : 0;
  q[18] = s.mode === 'close' && stage.load !== undefined && stage.load > CLOSE_LOAD_ABOVE ? stage.load - CLOSE_LOAD_ABOVE : 0;
  if (answer) {
    let same = true;
    for (let i = 0; i < q.length && same; i++) same = q[i] === asked[i];
    if (same) return answer;
  }

  const fov = lensFor(width / height);
  const tilt = LOOKS[s.mode].tilt + s.tilt;
  let target: Point3;
  let round: number;
  let distance: number;
  if (field) {
    round = s.turn;
    const fit = fitField(stage, round, tilt, fov, width, height);
    target = fit.target;
    distance = fit.distance / s.zoom;
  } else if (s.mode === 'follow') {
    // behind the robot: a robot that faces up the mat (heading 0) is seen from the lower edge (round 0)
    round = wrapDegrees(-pose.heading / RAD + s.turn);
    target = placeAhead(pose.x, pose.y, pose.heading, FOLLOW_AHEAD, 0, FOLLOW_LOOK_HEIGHT);
    distance = FOLLOW_DISTANCE / s.zoom;
  } else {
    // in front of the robot (half a turn from 'follow'), and CLOSE_SIDE_DEG towards its left-hand side
    round = wrapDegrees(180 - pose.heading / RAD + CLOSE_SIDE_DEG + s.turn);
    // (q[18]: how far the load on the robot reaches above the robot itself)
    target = placeAhead(pose.x, pose.y, pose.heading, q[17] - CLOSE_BACK, 0, CLOSE_LOOK_HEIGHT + CLOSE_LOAD_LOOK * q[18]);
    distance = (CLOSE_DISTANCE * (1 + CLOSE_LOAD_BACK * q[18])) / s.zoom;
  }
  const near = clamp(distance * NEAR_SHARE, NEAR_MIN, NEAR_MAX);
  answer = viewFrom(target, round, tilt, distance, fov, near, distance + beyond(stage, target), width, height);
  asked.set(q);
  return answer;
}

// =============================================================================================
// 4. Smooth following
// =============================================================================================

/** From `from` a part `share` (0 .. 1) of the way to `to`, and never past it. */
function towards(from: number, to: number, share: number): number {
  if (share >= 1) return to;
  const value = from + (to - from) * share;
  return from <= to ? clamp(value, from, to) : clamp(value, to, from);
}

/**
 * Is the camera that is shown not yet the camera that is wanted? While this is true the stage must
 * paint another frame (with eased), although nothing in the match may have changed.
 */
export function cameraMoving(shown: ViewNow, wanted: ViewNow): boolean {
  if (shown === wanted) return false;
  return (
    Math.abs(shown.target[0] - wanted.target[0]) > SETTLED_MM ||
    Math.abs(shown.target[1] - wanted.target[1]) > SETTLED_MM ||
    Math.abs(shown.target[2] - wanted.target[2]) > SETTLED_MM ||
    Math.abs(shown.distance - wanted.distance) > SETTLED_MM ||
    Math.abs(wrapDegrees(wanted.round - shown.round)) > SETTLED_DEG ||
    Math.abs(shown.tilt - wanted.tilt) > SETTLED_DEG ||
    Math.abs(shown.fov - wanted.fov) > SETTLED_DEG ||
    Math.abs(shown.near - wanted.near) > SETTLED_MM ||
    Math.abs(shown.far - wanted.far) > 1
  );
}

/**
 * The camera to show now: between the one shown in the last frame (`last`) and the one wanted now,
 * `seconds` later.
 *
 * Each of its numbers closes a fixed share of the way it still has to go in a fixed time
 * (EASE_MOVE_SECONDS, EASE_TURN_SECONDS): quick at first, gentle at the end, and the same picture
 * whether the browser paints 30 or 120 frames a second. No number ever passes the one it is
 * wanted at, and the camera turns the short way round. After 0 seconds nothing has moved; after a
 * long time (a hidden tab) it has arrived. Once it is within a pixel of where it is wanted it IS
 * there: `wanted` itself is given back, and cameraMoving answers false.
 *
 * `jump`: no way in between - for a robot that was put somewhere else, for a button the student
 * pressed, and always when the system asks for reduced motion. `last` is null for the first frame.
 * A canvas that changed its size jumps by itself.
 */
export function eased(last: ViewNow | null, wanted: ViewNow, seconds: number, jump = false): ViewNow {
  if (!last || jump || !cameraMoving(last, wanted)) return wanted;
  // a canvas of another size is another picture: it is not glided into (a window that is being resized would lag behind its own edge)
  if (last.width !== wanted.width || last.height !== wanted.height) return wanted;
  const time = seconds > 0 ? seconds : 0;
  const go = 1 - Math.exp(-time / EASE_MOVE_SECONDS);
  const turn = 1 - Math.exp(-time / EASE_TURN_SECONDS);
  const target: Point3 = [towards(last.target[0], wanted.target[0], go), towards(last.target[1], wanted.target[1], go), towards(last.target[2], wanted.target[2], go)];
  // the short way round: the difference of the two angles, brought into half a turn each way
  const round = wrapDegrees(last.round + towards(0, wrapDegrees(wanted.round - last.round), turn));
  const shown = viewFrom(
    target,
    round,
    towards(last.tilt, wanted.tilt, turn),
    towards(last.distance, wanted.distance, go),
    towards(last.fov, wanted.fov, go),
    towards(last.near, wanted.near, go),
    towards(last.far, wanted.far, go),
    wanted.width,
    wanted.height,
  );
  return cameraMoving(shown, wanted) ? shown : wanted;
}

// =============================================================================================
// 5. The pointer
// =============================================================================================

/** A line of sight: it starts at `from` and runs along `along` (of length 1). */
export interface Ray {
  from: Point3;
  along: Point3;
}

/** The line of sight under a pixel of the canvas: from the eye through what that pixel shows. */
export function rayAt(view: ViewNow, pixelX: number, pixelY: number): Ray {
  const c = frameOfView(view);
  const across = ((2 * pixelX) / view.width - 1) * c.tanH;
  const up = (1 - (2 * pixelY) / view.height) * c.tanV;
  const x = c.fx + across * c.rx + up * c.ux;
  const y = c.fy + up * c.uy;
  const z = c.fz + across * c.rz + up * c.uz;
  const length = Math.hypot(x, y, z);
  return { from: [view.eye[0], view.eye[1], view.eye[2]], along: [x / length, y / length, z / length] };
}

/** Where a line of sight meets the level `height` mm above the mat (x, y on the mat), or null: it runs away from that level, or meets it further than the camera draws. */
function levelOnRay(view: ViewNow, ray: Ray, height: number): Vec2 | null {
  const steps = (height - ray.from[1]) / ray.along[1];
  if (!(steps > 0) || !Number.isFinite(steps)) return null;
  const c = frameOfView(view);
  if (steps * (ray.along[0] * c.fx + ray.along[1] * c.fy + ray.along[2] * c.fz) > view.far) return null;
  return { x: ray.from[0] + steps * ray.along[0], y: ray.from[2] + steps * ray.along[2] };
}

/**
 * The point of the FLOOR under a pixel (x, y on the mat, mm) - what a click on the stage means -,
 * or null when the pixel shows no floor: it is above the horizon (the sky), or so near under it
 * that the floor there is further away than the camera draws. With `height`: the point of the
 * level that many mm above the mat instead (the top of the robot, to drag it by its roof).
 */
export function floorAt(view: ViewNow, pixelX: number, pixelY: number, height = 0): Vec2 | null {
  return levelOnRay(view, rayAt(view, pixelX, pixelY), height);
}

/** The pixel of a point of the field: x and y on the mat, `height` above it (mm). Null for a point that is not in front of the eye. (The pixel may lie outside the canvas.) */
export function pixelOf(view: ViewNow, x: number, y: number, height = 0): Vec2 | null {
  const c = frameOfView(view);
  const dx = x - view.eye[0];
  const dy = height - view.eye[1];
  const dz = y - view.eye[2];
  const depth = dx * c.fx + dy * c.fy + dz * c.fz;
  if (!(depth > 1e-6)) return null;
  const across = (dx * c.rx + dz * c.rz) / (depth * c.tanH);
  const up = (dx * c.ux + dy * c.uy + dz * c.uz) / (depth * c.tanV);
  return { x: ((1 + across) * view.width) / 2, y: ((1 - up) * view.height) / 2 };
}

/** A robot as the pointer needs it: which robot, where it stands, and where its claw is. */
export interface RobotThere {
  config: RobotConfig;
  pose: Pose;
  /** the claw as the physics has it (RobotState.gripper): the height of its underside above the mat and the gap between the fingers (mm). Left out: down and open. */
  gripper?: { height: number; gap: number };
}

/** An upright box: a footprint on the mat and the heights it takes up (mm). */
export interface RobotSolid {
  box: OBB;
  bottom: number;
  top: number;
}

/**
 * The solids of a robot, exactly the boxes the engine works with (robotShapesAt): its chassis
 * from the mat up to chassisHeight and, with a gripper, its two fingers at the height they are at.
 */
export function robotSolids(robot: RobotThere): RobotSolid[] {
  const { config, pose } = robot;
  const shapes = robotShapesAt(config, pose, robot.gripper?.gap);
  const solids: RobotSolid[] = [{ box: shapes[0], bottom: 0, top: config.chassisHeight }];
  if (config.gripper.enabled) {
    const under = robot.gripper?.height ?? config.gripper.liftDownHeight;
    const over = under + config.gripper.fingerHeight;
    solids.push({ box: shapes[1], bottom: under, top: over }, { box: shapes[2], bottom: under, top: over });
  }
  return solids;
}

/** Does a line of sight meet an upright box grown by `grow` mm on every side? */
function rayMeetsSolid(ray: Ray, solid: RobotSolid, grow: number): boolean {
  const { box } = solid;
  const sin = Math.sin(box.angle);
  const cos = Math.cos(box.angle);
  const dx = ray.from[0] - box.x;
  const dy = ray.from[2] - box.y;
  // in the frame of the box (the arithmetic of worldToLocal in core/geometry.ts): ahead, to its right, up
  const at = [dx * sin - dy * cos, dx * cos + dy * sin, ray.from[1] - (solid.bottom + solid.top) / 2];
  const step = [ray.along[0] * sin - ray.along[2] * cos, ray.along[0] * cos + ray.along[2] * sin, ray.along[1]];
  const half = [box.l / 2 + grow, box.w / 2 + grow, (solid.top - solid.bottom) / 2 + grow];
  let enter = 0;
  let leave = Infinity;
  for (let i = 0; i < 3; i++) {
    if (half[i] < 0) return false;
    if (Math.abs(step[i]) < 1e-12) {
      if (Math.abs(at[i]) > half[i]) return false;
      continue;
    }
    let t0 = (-half[i] - at[i]) / step[i];
    let t1 = (half[i] - at[i]) / step[i];
    if (t0 > t1) [t0, t1] = [t1, t0];
    if (t0 > enter) enter = t0;
    if (t1 < leave) leave = t1;
    if (enter > leave) return false;
  }
  return true;
}

/**
 * Does a line of sight meet the robot? `tolerance`: every solid of the robot grown by that many
 * mm on every side - fingers are thicker than a mouse pointer. (Grown in height too, so the
 * tolerance is the same all round the PICTURE of the robot: a pixel just under its foot counts as
 * one just beside its flank does.)
 */
export function rayMeetsRobot(ray: Ray, robot: RobotThere, tolerance = 0): boolean {
  const grow = Math.max(0, tolerance);
  for (const solid of robotSolids(robot)) {
    if (rayMeetsSolid(ray, solid, grow)) return true;
  }
  return false;
}

/** Is a pixel of the canvas on the picture of the robot: on its top, its sides, a finger of its claw? */
export function pointerOnRobot(view: ViewNow, pixelX: number, pixelY: number, robot: RobotThere, tolerance = 0): boolean {
  return rayMeetsRobot(rayAt(view, pixelX, pixelY), robot, tolerance);
}

/**
 * The same question for a point of the FLOOR, as floorAt gives it (the stage keeps the point of
 * the floor under the pointer, not the pixel): does the line of sight that ends on that point pass
 * through the robot? The point itself may lie behind the robot - the pointer is then on the
 * robot's roof or flank, which stand in front of that piece of floor.
 */
export function floorPointOnRobot(view: ViewNow, point: Vec2, robot: RobotThere, tolerance = 0): boolean {
  const x = point.x - view.eye[0];
  const y = -view.eye[1];
  const z = point.y - view.eye[2];
  const length = Math.hypot(x, y, z);
  if (!(length > 0)) return false;
  return rayMeetsRobot({ from: view.eye, along: [x / length, y / length, z / length] }, robot, tolerance);
}

// =============================================================================================
// 6. Dragging with the mouse
// =============================================================================================

/**
 * What a movement of the pointer (pixels: `dx` to the right, `dy` down) does to the camera, in
 * degrees. The field goes with the hand: dragging to the right brings the left side of the field
 * round to the front (the viewer walks to the LEFT), dragging down tips the field towards the
 * viewer (the camera goes up).
 */
export function dragChange(dx: number, dy: number): { turn: number; tilt: number } {
  // ("0 -": a pointer that did not move turns the camera by nothing, not by "minus nothing")
  return { turn: 0 - dx * DRAG_TURN_DEG_PER_PIXEL, tilt: dy * DRAG_TILT_DEG_PER_PIXEL };
}

/** The state after the pointer was dragged by (dx, dy) pixels: turned and tilted, inside the limits. */
export function dragged(state: CameraState, dx: number, dy: number): CameraState {
  const s = limited(state);
  const change = dragChange(dx, dy);
  return changed(s, s.turn + change.turn, s.tilt + change.tilt, s.zoom);
}
