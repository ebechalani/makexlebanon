/**
 * The camera of the 3D stage and its pointer (./camera.ts), as plain numbers:
 *
 *   - the numbers, the three ways of looking, the steps of the buttons and their limits - after
 *     any sequence of presses and drags;
 *   - 'field' fits: on every shape of canvas from a tall phone to a wide screen, for the four mat
 *     sizes of the games and both margins, every corner of the mat with its margin is in the
 *     picture, the picture is as large as that allows, and it is centred - also turned, tilted,
 *     with a strip that buttons cover, and with a height that must stay in the picture;
 *   - 'follow' is behind and above the robot and turns with it, 'close' is low, near and in front;
 *   - a ViewNow turned into a camera of three.js, as the stage does it, gives the same pixels;
 *   - the pointer: the floor point of a projected point is that point again, the sky gives null,
 *     and the robot is hit exactly where its solids are drawn - at each height of the fingers,
 *     with and without tolerance, for a robot without a gripper too;
 *   - easing never overshoots, takes the short way round, ends, and jumps when asked;
 *   - dragging: the field goes with the hand.
 *
 * Everything here is seeded: no clock and no unseeded chance.
 *
 * Run with:  npx tsx --test src/simulator/ui/stage3d/camera.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PerspectiveCamera, Vector3 } from 'three';
import { makeRng, obbCorners, worldToLocal, type Vec2 } from '../../core/geometry';
import { DEFAULT_ROBOT_CONFIG } from '../../core/robot';
import type { Pose, RobotConfig } from '../../core/types';
import {
  CAMERA_MODES,
  CLOSE_AHEAD,
  CLOSE_BACK,
  CLOSE_DISTANCE,
  CLOSE_LOAD_ABOVE,
  CLOSE_LOAD_BACK,
  CLOSE_LOAD_LOOK,
  CLOSE_LOOK_HEIGHT,
  CLOSE_SIDE_DEG,
  CLOSE_TILT_DEG,
  COVERED_MOST,
  DEFAULT_CAMERA_MODE,
  DRAG_TILT_DEG_PER_PIXEL,
  DRAG_TURN_DEG_PER_PIXEL,
  EASE_MOVE_SECONDS,
  EASE_TURN_SECONDS,
  FAR_BEYOND_TABLE,
  FIELD_TILT_DEG,
  FIELD_TILT_MAX_DEG,
  FIELD_TILT_MIN_DEG,
  FIELD_ZOOM_MAX,
  FIELD_ZOOM_MIN,
  FOLLOW_AHEAD,
  FOLLOW_DISTANCE,
  FOLLOW_LOOK_HEIGHT,
  FOLLOW_TILT_DEG,
  LENS_DEG,
  LENS_MAX_DEG,
  NEAR_MAX,
  NEAR_MIN,
  SETTLED_DEG,
  SETTLED_MM,
  TILT_STEP_DEG,
  TURN_STEP_DEG,
  ZOOM_STEP,
  asStarted,
  backToStart,
  cameraMoving,
  dragChange,
  dragged,
  eased,
  floorAt,
  floorPointOnRobot,
  isCameraMode,
  lensFor,
  limited,
  lookOf,
  lookingAs,
  pixelOf,
  pointerOnRobot,
  rayAt,
  rayMeetsRobot,
  reachOf,
  robotSolids,
  startOf,
  tiltOf,
  tilted,
  turned,
  viewFrom,
  viewOf,
  wrapDegrees,
  zoomed,
  type CameraMode,
  type CameraState,
  type RobotSolid,
  type RobotThere,
  type StageNow,
  type ViewNow,
} from './camera';
import { placeAhead, placeOf, type Point3 } from './space';

// =============================================================================================
// The stages
// =============================================================================================

const DEG = Math.PI / 180;

/** The four mat sizes of the games (mm): Logistique intelligente, the two warehouses, the Fire Rescue family, Fire Chief. */
const MATS = [1200, 1235, 1250, 1500];
/** The two strips of table the screens show round the mat (mm): STAGE_MARGIN of ../render.ts and TABLE_MARGIN of ../../core/engine.ts. */
const MARGINS = [45, 100];
/** Canvases, width and height in CSS pixels: from a tall phone (0.5) over the square of the usual stage to a wide screen (2.6). */
const CANVASES: Array<[width: number, height: number]> = [
  [300, 600],
  [390, 700],
  [360, 480],
  [272, 272],
  [600, 600],
  [900, 900],
  [800, 600],
  [960, 600],
  [1280, 720],
  [1100, 500],
  [1560, 600],
];
/** A robot that carries the gripper (Fire Rescue) and one that has none (as Fire Chief's). */
const WITH_CLAW: RobotConfig = DEFAULT_ROBOT_CONFIG;
const NO_CLAW: RobotConfig = { ...DEFAULT_ROBOT_CONFIG, gripper: { ...DEFAULT_ROBOT_CONFIG.gripper, enabled: false } };

/** Poses all over a mat: at its start, in a corner, turned every way. */
const POSES: Pose[] = [
  { x: 625, y: 1100, heading: 0 },
  { x: 200, y: 300, heading: 40 * DEG },
  { x: 1000, y: 180, heading: -115 * DEG },
  { x: 640, y: 640, heading: 180 * DEG },
  { x: 90, y: 1150, heading: 1234 * DEG },
];

const stageOf = (mat = 1250, margin = 45, width = 600, height = 600, robot: Pose = POSES[0], more: Partial<StageNow> = {}): StageNow => ({
  matWidth: mat,
  matHeight: mat,
  margin,
  robot,
  width,
  height,
  ...more,
});

const close = (actual: number, expected: number, eps: number, what: string): void => assert.ok(Math.abs(actual - expected) <= eps, `${what}: ${actual} is not within ${eps} of ${expected}`);

/** The four corners of the mat with its margin, on the floor. */
const outerCorners = (stage: StageNow): Vec2[] => {
  const m = stage.margin;
  return [
    { x: -m, y: -m },
    { x: stage.matWidth + m, y: -m },
    { x: stage.matWidth + m, y: stage.matHeight + m },
    { x: -m, y: stage.matHeight + m },
  ];
};

/** What a set of points takes up on the canvas: its least and its greatest pixel in both directions. */
function extent(view: ViewNow, points: Array<{ x: number; y: number; height?: number }>): { x0: number; x1: number; y0: number; y1: number } {
  const box = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (const point of points) {
    const pixel = pixelOf(view, point.x, point.y, point.height ?? 0);
    assert.ok(pixel, 'the point is in front of the eye');
    box.x0 = Math.min(box.x0, pixel.x);
    box.x1 = Math.max(box.x1, pixel.x);
    box.y0 = Math.min(box.y0, pixel.y);
    box.y1 = Math.max(box.y1, pixel.y);
  }
  return box;
}

/**
 * A picture FITS a part of the canvas (left, top, right, bottom in pixels): nothing of it is
 * outside, it touches two opposite edges (it could not be larger), and what is left over is the
 * same on both sides.
 */
function assertFits(view: ViewNow, points: Array<{ x: number; y: number; height?: number }>, room: [left: number, top: number, right: number, bottom: number], what: string): void {
  const [left, top, right, bottom] = room;
  const box = extent(view, points);
  const eps = 1e-6;
  assert.ok(box.x0 >= left - eps && box.x1 <= right + eps && box.y0 >= top - eps && box.y1 <= bottom + eps, `${what}: everything is in the picture (${JSON.stringify(box)} in ${JSON.stringify(room)})`);
  const wide = box.x0 - left < 1e-5 && right - box.x1 < 1e-5;
  const high = box.y0 - top < 1e-5 && bottom - box.y1 < 1e-5;
  assert.ok(wide || high, `${what}: the picture touches two opposite edges (${JSON.stringify(box)} in ${JSON.stringify(room)})`);
  close(box.x0 - left, right - box.x1, 1e-3, `${what}: as much room on the left as on the right`);
  close(box.y0 - top, bottom - box.y1, 1e-3, `${what}: as much room above as below`);
}

/** The camera of three.js that the stage makes of a ViewNow (the lines at the top of camera.ts). */
function threeCamera(view: ViewNow): PerspectiveCamera {
  const camera = new PerspectiveCamera(view.fov, view.width / view.height, view.near, view.far);
  camera.position.set(view.eye[0], view.eye[1], view.eye[2]);
  camera.up.set(0, 1, 0);
  camera.lookAt(view.target[0], view.target[1], view.target[2]);
  camera.updateMatrixWorld();
  camera.updateProjectionMatrix();
  return camera;
}

/** Every state a student can reach with the buttons from the start of a way of looking, by turning in steps of 45 degrees and tilting step by step. */
function reachable(mode: CameraMode): CameraState[] {
  const states: CameraState[] = [];
  for (let quarter = 0; quarter < 8; quarter++) {
    for (let tilts = -8; tilts <= 8; tilts++) states.push(tilted(turned(startOf(mode), quarter * 3), tilts));
  }
  return states;
}

// =============================================================================================
// The numbers, the ways of looking, the buttons
// =============================================================================================

test('the numbers: three ways of looking; one press turns by 15 degrees, tilts by 8, zooms by a quarter; every way of looking starts inside its own limits', () => {
  assert.deepEqual(CAMERA_MODES, ['field', 'follow', 'close']);
  assert.equal(DEFAULT_CAMERA_MODE, 'field');
  assert.equal(TURN_STEP_DEG, 15);
  assert.equal(TILT_STEP_DEG, 8);
  assert.equal(ZOOM_STEP, 1.25);
  assert.equal(lookOf('field').tilt, FIELD_TILT_DEG);
  assert.equal(lookOf('follow').tilt, FOLLOW_TILT_DEG);
  assert.equal(lookOf('close').tilt, CLOSE_TILT_DEG);
  for (const mode of CAMERA_MODES) {
    const look = lookOf(mode);
    assert.ok(look.tiltMin < look.tilt && look.tilt < look.tiltMax, `${mode}: it can be tilted both ways`);
    assert.ok(look.zoomMin < 1 && 1 < look.zoomMax, `${mode}: it can be zoomed both ways`);
    // never under the table, and never from exactly above (there a camera does not know which way is up)
    assert.ok(look.tiltMin >= 5 && look.tiltMax <= 85, `${mode}: between 5 and 85 degrees above the table`);
  }
  // 'field' never has the horizon in its picture: its lowest tilt is above half of the widest lens
  assert.ok(FIELD_TILT_MIN_DEG > LENS_MAX_DEG / 2);
  assert.ok(FIELD_TILT_MIN_DEG < FIELD_TILT_DEG && FIELD_TILT_DEG < FIELD_TILT_MAX_DEG);
  // 'follow' is above and further away, 'close' is low and near
  assert.ok(CLOSE_TILT_DEG < FOLLOW_TILT_DEG && CLOSE_DISTANCE < FOLLOW_DISTANCE);
  // a turn takes longer than a move, and both are short
  assert.ok(EASE_MOVE_SECONDS > 0 && EASE_MOVE_SECONDS <= EASE_TURN_SECONDS && EASE_TURN_SECONDS < 1);
  assert.ok(COVERED_MOST > 0 && COVERED_MOST < 1);
});

test('which values are a way of looking', () => {
  for (const mode of CAMERA_MODES) assert.ok(isCameraMode(mode));
  for (const value of [undefined, null, '', 'Field', 'top', 'relief', 0, 1, true, ['field'], { mode: 'field' }]) assert.ok(!isCameraMode(value), String(value));
});

test('a way of looking starts with nothing turned, tilted or zoomed; choosing another one forgets what was changed, choosing the same one keeps it', () => {
  for (const mode of CAMERA_MODES) {
    assert.deepEqual(startOf(mode), { mode, turn: 0, tilt: 0, zoom: 1 });
    assert.ok(asStarted(startOf(mode)));
    assert.equal(tiltOf(startOf(mode)), lookOf(mode).tilt);
    const changed = zoomed(tilted(turned(startOf(mode), 2), 1), 1);
    assert.deepEqual(changed, { mode, turn: 30, tilt: 8, zoom: 1.25 });
    assert.ok(!asStarted(changed));
    assert.equal(lookingAs(changed, mode), changed, 'the same way of looking: nothing changes');
    for (const other of CAMERA_MODES) {
      if (other !== mode) assert.deepEqual(lookingAs(changed, other), startOf(other), `${mode} -> ${other}`);
    }
    assert.deepEqual(backToStart(changed), startOf(mode));
    // each change alone is seen, and undone by the opposite press
    for (const [there, back] of [
      [turned(startOf(mode), 1), turned(turned(startOf(mode), 1), -1)],
      [tilted(startOf(mode), -1), tilted(tilted(startOf(mode), -1), 1)],
      [zoomed(startOf(mode), 1), zoomed(zoomed(startOf(mode), 1), -1)],
      [zoomed(startOf(mode), -1), zoomed(zoomed(startOf(mode), -1), 1)],
    ]) {
      assert.ok(!asStarted(there));
      assert.deepEqual(back, startOf(mode));
    }
  }
});

test('turning: 15 degrees a press, both ways, all the way round and back where it was', () => {
  for (const mode of CAMERA_MODES) {
    let state = startOf(mode);
    assert.equal(turned(state, 1).turn, 15);
    assert.equal(turned(state, -1).turn, -15);
    assert.equal(turned(state, 12).turn, 180);
    assert.equal(turned(state, -12).turn, 180, 'half a turn is half a turn, whichever way');
    assert.equal(turned(state, 13).turn, -165);
    for (let press = 1; press <= 24; press++) {
      state = turned(state, 1);
      assert.ok(state.turn > -180 && state.turn <= 180);
    }
    assert.deepEqual(state, startOf(mode), '24 presses are a whole turn');
  }
  assert.equal(wrapDegrees(540), 180);
  assert.equal(wrapDegrees(-180), 180);
  assert.equal(wrapDegrees(-190), 170);
  assert.ok(Object.is(wrapDegrees(-360), 0), 'no minus zero');
});

test('tilting: 8 degrees a press, and it stops at the lowest and the highest of its way of looking', () => {
  for (const mode of CAMERA_MODES) {
    const look = lookOf(mode);
    assert.equal(tiltOf(tilted(startOf(mode), 1)), look.tilt + 8);
    assert.equal(tiltOf(tilted(startOf(mode), -1)), Math.max(look.tiltMin, look.tilt - 8));
    let state = startOf(mode);
    for (let press = 0; press < 20; press++) state = tilted(state, 1);
    assert.equal(tiltOf(state), look.tiltMax);
    assert.equal(tilted(state, 1), state, 'at the limit a press changes nothing (the same object)');
    for (let press = 0; press < 20; press++) state = tilted(state, -1);
    assert.equal(tiltOf(state), look.tiltMin);
    assert.equal(tilted(state, -1), state);
  }
});

test('zooming: a quarter nearer a press, exactly undone by the opposite press, and it stops at the limits', () => {
  for (const mode of CAMERA_MODES) {
    const look = lookOf(mode);
    assert.equal(zoomed(startOf(mode), 1).zoom, 1.25);
    assert.equal(zoomed(startOf(mode), -1).zoom, 0.8);
    assert.equal(zoomed(zoomed(startOf(mode), 2), -2).zoom, 1);
    close(zoomed(startOf(mode), 0.5).zoom, Math.sqrt(1.25), 1e-12, 'half a step (a wheel, two fingers)');
    let state = startOf(mode);
    for (let press = 0; press < 30; press++) state = zoomed(state, 1);
    assert.equal(state.zoom, look.zoomMax);
    assert.equal(zoomed(state, 1), state);
    for (let press = 0; press < 30; press++) state = zoomed(state, -1);
    assert.equal(state.zoom, look.zoomMin);
    assert.equal(zoomed(state, -1), state);
  }
  assert.deepEqual([lookOf('field').zoomMin, lookOf('field').zoomMax], [FIELD_ZOOM_MIN, FIELD_ZOOM_MAX]);
});

test('what is no number, or no way of looking, becomes what a way of looking starts with; a state inside its limits is left as it is', () => {
  const good: CameraState = { mode: 'follow', turn: -30, tilt: 8, zoom: 1.25 };
  assert.equal(limited(good), good);
  assert.deepEqual(limited({ mode: 'orbit' as CameraMode, turn: 10, tilt: 0, zoom: 1 }), { mode: 'field', turn: 10, tilt: 0, zoom: 1 });
  assert.deepEqual(limited({ mode: 'close', turn: Number.NaN, tilt: Number.POSITIVE_INFINITY, zoom: 0 }), startOf('close'));
  assert.deepEqual(limited({ mode: 'close', turn: 725, tilt: -999, zoom: 999 }), { mode: 'close', turn: 5, tilt: lookOf('close').tiltMin - CLOSE_TILT_DEG, zoom: lookOf('close').zoomMax });
  assert.deepEqual(limited({ mode: 'field', turn: 0, tilt: 0, zoom: -3 }), startOf('field'));
  // a broken state still gives a camera
  const view = viewOf({ mode: 'nothing' as CameraMode, turn: Number.NaN, tilt: Number.NaN, zoom: Number.NaN }, stageOf());
  assert.deepEqual(view, viewOf(startOf('field'), stageOf()));
});

test('the limits hold after any sequence of presses, drags and changes of the way of looking: the eye stays above the table, not too near and not too far', () => {
  const random = makeRng(20261223);
  for (let run = 0; run < 300; run++) {
    let state = startOf(CAMERA_MODES[Math.floor(random() * 3)]);
    const pose = POSES[run % POSES.length];
    const stage = stageOf(MATS[run % MATS.length], MARGINS[run % 2], CANVASES[run % CANVASES.length][0], CANVASES[run % CANVASES.length][1], pose, { robotConfig: run % 3 === 0 ? NO_CLAW : WITH_CLAW });
    for (let step = 0; step < 60; step++) {
      const pick = Math.floor(random() * 8);
      const presses = Math.floor(random() * 9) - 4;
      if (pick === 0) state = turned(state, presses);
      else if (pick === 1) state = tilted(state, presses);
      else if (pick === 2) state = zoomed(state, presses);
      else if (pick === 3) state = dragged(state, (random() - 0.5) * 2000, (random() - 0.5) * 2000);
      else if (pick === 4) state = lookingAs(state, CAMERA_MODES[Math.floor(random() * 3)]);
      else if (pick === 5) state = zoomed(state, (random() - 0.5) * 30);
      else if (pick === 6) state = tilted(state, (random() - 0.5) * 60);
      else state = backToStart(state);

      const look = lookOf(state.mode);
      assert.equal(limited(state), state, 'what the buttons give is inside the limits');
      assert.ok(state.turn > -180 && state.turn <= 180);
      assert.ok(tiltOf(state) >= look.tiltMin - 1e-9 && tiltOf(state) <= look.tiltMax + 1e-9);
      assert.ok(state.zoom >= look.zoomMin && state.zoom <= look.zoomMax);

      const view = viewOf(state, stage);
      for (const n of [...view.eye, ...view.target, view.fov, view.near, view.far, view.round, view.tilt, view.distance]) assert.ok(Number.isFinite(n));
      assert.ok(view.eye[1] >= 50, `the eye is above the table (${view.eye[1]} mm)`);
      assert.ok(view.tilt >= 5 && view.tilt <= 85);
      assert.ok(view.near >= NEAR_MIN && view.near <= NEAR_MAX && view.near < view.distance && view.distance < view.far);
      if (state.mode === 'follow') assert.ok(view.distance >= FOLLOW_DISTANCE / look.zoomMax - 1e-9 && view.distance <= FOLLOW_DISTANCE / look.zoomMin + 1e-9);
      if (state.mode === 'close') assert.ok(view.distance >= CLOSE_DISTANCE / look.zoomMax - 1e-9 && view.distance <= CLOSE_DISTANCE / look.zoomMin + 1e-9);
      if (state.mode === 'field') {
        // never further than a little outside the fit, never nearer than a quarter of it
        const fit = viewOf({ ...state, zoom: 1 }, stage);
        assert.ok(view.distance >= fit.distance / FIELD_ZOOM_MAX - 1e-6 && view.distance <= fit.distance / FIELD_ZOOM_MIN + 1e-6);
        assert.ok(view.distance > 200, `the eye is ${view.distance} mm from the mat`);
      }
    }
  }
});

// =============================================================================================
// 'field' fits
// =============================================================================================

test('the lens: 35 degrees across the shorter side of the canvas, whatever its shape', () => {
  assert.equal(LENS_DEG, 35);
  for (const aspect of [1, 1.2, 16 / 9, 2.6, 5]) assert.equal(lensFor(aspect), 35);
  for (const aspect of [0.9, 0.75, 9 / 16, 0.5]) {
    const across = 2 * Math.atan(Math.tan((lensFor(aspect) * DEG) / 2) * aspect);
    close(across / DEG, 35, 1e-9, `a canvas of ${aspect}: across`);
    assert.ok(lensFor(aspect) > 35 && lensFor(aspect) <= LENS_MAX_DEG);
  }
  assert.equal(lensFor(0.2), LENS_MAX_DEG, 'a slit of a canvas: the widest lens');
  assert.equal(lensFor(Number.NaN), 35);
  for (const [width, height] of CANVASES) assert.equal(viewOf(startOf('field'), stageOf(1250, 45, width, height)).fov, lensFor(width / height));
});

test("'field' fits every canvas from a tall phone to a wide screen, for the four mat sizes and both margins: all four corners in the picture, as large as fits, centred", () => {
  let count = 0;
  for (const [width, height] of CANVASES) {
    for (const mat of MATS) {
      for (const margin of MARGINS) {
        const stage = stageOf(mat, margin, width, height);
        const view = viewOf(startOf('field'), stage);
        const what = `${width} x ${height}, mat ${mat}, margin ${margin}`;
        assertFits(view, outerCorners(stage), [0, 0, width, height], what);
        // seen from the lower edge of the mat: straight up the mat, from the tilt of this way of looking
        assert.equal(view.round, 0);
        assert.equal(view.tilt, FIELD_TILT_DEG);
        close(view.eye[0], mat / 2, 1e-6, `${what}: the eye is in the middle of the width`);
        assert.ok(view.eye[2] > mat + margin, `${what}: the eye is on the viewer's side of the mat`);
        assert.equal(view.target[1], 0, 'it looks at a point of the floor');
        // the near edge of the mat is lower on the canvas and wider than the far one: a real perspective
        const near = [pixelOf(view, 0, mat), pixelOf(view, mat, mat)] as Vec2[];
        const far = [pixelOf(view, 0, 0), pixelOf(view, mat, 0)] as Vec2[];
        assert.ok(near[0].y > far[0].y && near[1].x - near[0].x > (far[1].x - far[0].x) * 1.15, `${what}: perspective`);
        // any nearer and a corner is cut off
        const nearer = extent(viewOf({ mode: 'field', turn: 0, tilt: 0, zoom: 1.01 }, stage), outerCorners(stage));
        assert.ok(nearer.x0 < -0.1 || nearer.x1 > width + 0.1 || nearer.y0 < -0.1 || nearer.y1 > height + 0.1, `${what}: it could not be nearer`);
        count++;
      }
    }
  }
  assert.equal(count, CANVASES.length * 8);
  // the shapes that were asked for are there: a tall phone and a wide screen
  const aspects = CANVASES.map(([w, h]) => w / h);
  assert.equal(Math.min(...aspects), 0.5);
  assert.equal(Math.max(...aspects), 2.6);
});

test("'field' fits whatever the student turned and tilted: every step round the table, every tilt between the limits, and angles in between", () => {
  let count = 0;
  for (const [width, height] of [CANVASES[0], CANVASES[1], CANVASES[4], CANVASES[7], CANVASES[10]]) {
    for (const [mat, margin] of [
      [1250, 45],
      [1500, 45],
      [1235, 100],
      [1200, 100],
    ]) {
      const stage = stageOf(mat, margin, width, height);
      const states = reachable('field');
      for (let k = 0; k < 24; k++) states.push(turned(startOf('field'), k));
      for (const [dx, dy] of [
        [17, 3],
        [-333, -41],
        [612, 77],
        [-95, 20],
      ])
        states.push(dragged(startOf('field'), dx, dy));
      for (const state of states) {
        const view = viewOf(state, stage);
        assertFits(view, outerCorners(stage), [0, 0, width, height], `${width} x ${height}, mat ${mat}, turned ${state.turn}, tilted ${state.tilt}`);
        assert.ok(view.eye[1] > 400, 'the eye is well above the table');
        // the picture's middle shows the point looked at, and that point is on the mat
        const middle = floorAt(view, width / 2, height / 2);
        assert.ok(middle);
        close(middle.x, view.target[0], 1e-6, 'the middle of the picture, x');
        close(middle.y, view.target[2], 1e-6, 'the middle of the picture, y');
        assert.ok(middle.x > 0 && middle.x < mat && middle.y > 0 && middle.y < mat, 'the camera looks at a point of the mat');
        count++;
      }
    }
  }
  assert.ok(count > 3000, `${count} pictures`);
});

test("'field' keeps the mat out of a strip that buttons cover, on any edge, and still fills what is left", () => {
  for (const [width, height] of [CANVASES[1], CANVASES[4], CANVASES[7], CANVASES[10]]) {
    for (const covered of [{ top: 32 }, { bottom: 40 }, { left: 48 }, { right: 60 }, { top: 28, bottom: 28 }, { top: 30, left: 20, right: 50, bottom: 10 }]) {
      for (const state of [startOf('field'), turned(tilted(startOf('field'), 2), 3), dragged(startOf('field'), 250, -30)]) {
        const stage = stageOf(1250, 45, width, height, POSES[0], { covered });
        const view = viewOf(state, stage);
        const c = { top: 0, right: 0, bottom: 0, left: 0, ...covered };
        assertFits(view, outerCorners(stage), [c.left, c.top, width - c.right, height - c.bottom], `${width} x ${height}, covered ${JSON.stringify(covered)}`);
      }
    }
  }
  // strips that would leave almost nothing are cut down: the two together take COVERED_MOST of the side at most
  const greedy = stageOf(1250, 45, 600, 600, POSES[0], { covered: { top: 500, bottom: 500, left: 900 } });
  const room = 600 * COVERED_MOST;
  assertFits(viewOf(startOf('field'), greedy), outerCorners(greedy), [room, room / 2, 600, 600 - room / 2], 'greedy strips');
  // strips that are no numbers are no strips
  const none = stageOf(1250, 45, 600, 600, POSES[0], { covered: { top: Number.NaN, left: -20, right: Number.POSITIVE_INFINITY } });
  assert.deepEqual(viewOf(startOf('field'), none), viewOf(startOf('field'), stageOf(1250, 45, 600, 600)));
});

test("'field' keeps the tallest thing in the picture when the stage names its height: a wall along the far edge is not cut off", () => {
  for (const [width, height] of [CANVASES[1], CANVASES[4], CANVASES[7]]) {
    for (const tall of [150, 400]) {
      for (const state of [startOf('field'), tilted(startOf('field'), -2), turned(startOf('field'), 5)]) {
        const plain = stageOf(1500, 45, width, height);
        const stage = stageOf(1500, 45, width, height, POSES[0], { tall });
        const points = [...outerCorners(stage), ...[0, 1500].flatMap((x) => [0, 1500].map((y) => ({ x, y, height: tall })))];
        assertFits(viewOf(state, stage), points, [0, 0, width, height], `${width} x ${height}, ${tall} mm tall`);
        // (without the height the same camera would be nearer, or as near: the floor alone needs less room)
        assert.ok(viewOf(state, plain).distance <= viewOf(state, stage).distance + 1e-6);
      }
    }
  }
  // the top of a 400 mm wall on the far edge is outside the picture when the stage does not name it
  const view = viewOf(tilted(startOf('field'), -2), stageOf(1500, 45, 960, 600));
  assert.ok((pixelOf(view, 0, 0, 400) as Vec2).y < 0);
});

test("zooming 'field' brings the eye nearer to the point in the middle of the picture, along the same line; zoomed out, everything is still in the picture", () => {
  const stage = stageOf(1250, 45, 800, 600);
  const base = viewOf(startOf('field'), stage);
  for (const steps of [-1, 1, 2, 4]) {
    const view = viewOf(zoomed(startOf('field'), steps), stage);
    const zoom = zoomed(startOf('field'), steps).zoom;
    assert.deepEqual(view.target, base.target);
    assert.equal(view.round, base.round);
    assert.equal(view.tilt, base.tilt);
    close(view.distance, base.distance / zoom, 1e-9, `zoom ${zoom}`);
  }
  const out = extent(viewOf(zoomed(startOf('field'), -1), stage), outerCorners(stage));
  assert.ok(out.x0 > 0 && out.x1 < 800 && out.y0 > 0 && out.y1 < 600);
});

// =============================================================================================
// 'follow' and 'close'
// =============================================================================================

test("'follow' stands behind and above the robot, looks at its middle, and turns with it", () => {
  for (const pose of POSES) {
    for (const [width, height] of [CANVASES[1], CANVASES[4], CANVASES[7]]) {
      const stage = stageOf(1250, 45, width, height, pose, { robotConfig: WITH_CLAW });
      const view = viewOf(startOf('follow'), stage);
      const what = `pose ${JSON.stringify(pose)}`;
      assert.deepEqual(view.target, placeAhead(pose.x, pose.y, pose.heading, FOLLOW_AHEAD, 0, FOLLOW_LOOK_HEIGHT));
      assert.equal(view.distance, FOLLOW_DISTANCE);
      assert.equal(view.tilt, FOLLOW_TILT_DEG);
      const eye = worldToLocal(pose, { x: view.eye[0], y: view.eye[2] });
      close(eye.right, 0, 1e-6, `${what}: straight behind`);
      close(eye.forward, FOLLOW_AHEAD - FOLLOW_DISTANCE * Math.cos(FOLLOW_TILT_DEG * DEG), 1e-6, `${what}: behind`);
      assert.ok(eye.forward < -WITH_CLAW.chassisRear - 300);
      close(view.eye[1], FOLLOW_LOOK_HEIGHT + FOLLOW_DISTANCE * Math.sin(FOLLOW_TILT_DEG * DEG), 1e-9, `${what}: above`);
      // the middle of the picture is the middle of the robot; the claw is above it on the canvas (further away), the rear below
      const middle = pixelOf(view, view.target[0], view.target[2], FOLLOW_LOOK_HEIGHT) as Vec2;
      close(middle.x, width / 2, 1e-6, 'middle x');
      close(middle.y, height / 2, 1e-6, 'middle y');
      const claw = placeAhead(pose.x, pose.y, pose.heading, WITH_CLAW.gripper.gripForward, 0, 0);
      const rear = placeAhead(pose.x, pose.y, pose.heading, -WITH_CLAW.chassisRear, 0, 0);
      const clawPixel = pixelOf(view, claw[0], claw[2]) as Vec2;
      const rearPixel = pixelOf(view, rear[0], rear[2]) as Vec2;
      close(clawPixel.x, width / 2, 1e-6, 'the claw is straight ahead');
      assert.ok(clawPixel.y < rearPixel.y);
      // the whole robot with its claw is in the picture, and it is no dot: it takes a fifth of the shorter side or more
      const corners = robotSolids({ config: WITH_CLAW, pose }).flatMap((solid) => obbCorners(solid.box).flatMap((p) => [solid.bottom, solid.top].map((h) => ({ x: p.x, y: p.y, height: h }))));
      const box = extent(view, corners);
      assert.ok(box.x0 > 0 && box.x1 < width && box.y0 > 0 && box.y1 < height, `${what}: the robot is in the picture`);
      assert.ok(Math.max(box.x1 - box.x0, box.y1 - box.y0) > Math.min(width, height) / 5, `${what}: the robot is large enough to see what the claw does`);
      // the right-hand side of the robot is on the right of the picture
      const right = placeAhead(pose.x, pose.y, pose.heading, 0, 60, 0);
      assert.ok((pixelOf(view, right[0], right[2]) as Vec2).x > width / 2);
    }
  }
  // turning the robot by an angle takes the camera round it by the same angle
  const a = viewOf(startOf('follow'), stageOf(1250, 45, 600, 600, { x: 500, y: 500, heading: 0 }));
  const b = viewOf(startOf('follow'), stageOf(1250, 45, 600, 600, { x: 500, y: 500, heading: 90 * DEG }));
  assert.equal(a.round, 0);
  assert.equal(b.round, -90);
  assert.ok(a.eye[2] > 500 + 400 && Math.abs(a.eye[0] - 500) < 1e-9, 'a robot that faces up the mat is seen from the lower edge');
  assert.ok(b.eye[0] < 500 - 400 && Math.abs(b.eye[2] - 500) < 1e-9, 'a robot that faces right is seen from the left');
});

test("'close' is low and near, in front of the robot and a little to its left, and looks at the claw - at the front of a robot without one", () => {
  for (const pose of POSES) {
    for (const [config, reach] of [
      [WITH_CLAW, WITH_CLAW.gripper.gripForward],
      [NO_CLAW, NO_CLAW.chassisFront],
      [undefined, CLOSE_AHEAD],
    ] as Array<[RobotConfig | undefined, number]>) {
      const stage = stageOf(1250, 45, 600, 600, pose, { robotConfig: config });
      const view = viewOf(startOf('close'), stage);
      assert.equal(reachOf(config), reach);
      assert.deepEqual(view.target, placeAhead(pose.x, pose.y, pose.heading, reach - CLOSE_BACK, 0, CLOSE_LOOK_HEIGHT));
      assert.equal(view.distance, CLOSE_DISTANCE);
      assert.equal(view.tilt, CLOSE_TILT_DEG);
      const eye = worldToLocal(pose, { x: view.eye[0], y: view.eye[2] });
      const flat = CLOSE_DISTANCE * Math.cos(CLOSE_TILT_DEG * DEG);
      close(eye.forward, reach - CLOSE_BACK + flat * Math.cos(CLOSE_SIDE_DEG * DEG), 1e-6, 'in front');
      close(eye.right, -flat * Math.sin(CLOSE_SIDE_DEG * DEG), 1e-6, 'to the left');
      assert.ok(eye.forward > reach + 200 && eye.right < -100);
      assert.ok(view.eye[1] > 100 && view.eye[1] < 200, `low: ${view.eye[1]} mm above the mat`);
      const middle = pixelOf(view, view.target[0], view.target[2], CLOSE_LOOK_HEIGHT) as Vec2;
      close(middle.x, 300, 1e-6, 'middle x');
      close(middle.y, 300, 1e-6, 'middle y');
      // where the robot works - the middle of the claw - is nearly in the middle of the picture: a little towards the side the robot is not on
      const work = placeAhead(pose.x, pose.y, pose.heading, reach, 0, CLOSE_LOOK_HEIGHT);
      const workPixel = pixelOf(view, work[0], work[2], work[1]) as Vec2;
      assert.ok(workPixel.x < 300 && workPixel.x > 300 - 60 && Math.abs(workPixel.y - 300) < 30, `the claw is at ${workPixel.x}, ${workPixel.y}`);
    }
    // the claw fills a good part of the picture: its two fingers are further apart than a tenth of the canvas
    const view = viewOf(startOf('close'), stageOf(1250, 45, 600, 600, pose, { robotConfig: WITH_CLAW }));
    const [, left, right] = robotSolids({ config: WITH_CLAW, pose });
    const a = pixelOf(view, left.box.x, left.box.y, 15) as Vec2;
    const b = pixelOf(view, right.box.x, right.box.y, 15) as Vec2;
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 60, `the fingers are ${Math.hypot(a.x - b.x, a.y - b.y)} pixels apart`);
    // seen from the front, the robot's left-hand side is on the RIGHT of the picture
    assert.ok(a.x > b.x);
  }
  // it turns with the robot, as 'follow' does, half a turn and CLOSE_SIDE_DEG from it
  for (const pose of POSES) {
    const follow = viewOf(startOf('follow'), stageOf(1250, 45, 600, 600, pose));
    const near = viewOf(startOf('close'), stageOf(1250, 45, 600, 600, pose));
    close(wrapDegrees(near.round - follow.round - 180 - CLOSE_SIDE_DEG), 0, 1e-9, 'half a turn and a little');
  }
});

test("'close' with a load on the robot stands back and looks higher: the top of the load is in the picture, on every canvas, and a robot without a load is seen as before", () => {
  // the Team Box of Locker Room: 90 x 110 mm on the deck of the robot, its top 170 mm above the mat, its middle 17.5 mm ahead of the axle
  const TOP = 170;
  for (const pose of POSES) {
    for (const [width, height] of CANVASES) {
      const bare = viewOf(startOf('close'), stageOf(2400, 45, width, height, pose, { robotConfig: WITH_CLAW }));
      // a load that is no higher than the robot changes nothing: the very same question
      assert.equal(viewOf(startOf('close'), stageOf(2400, 45, width, height, pose, { robotConfig: WITH_CLAW, load: 0 })), bare);
      assert.deepEqual(viewOf(startOf('close'), stageOf(2400, 45, width, height, pose, { robotConfig: WITH_CLAW, load: CLOSE_LOAD_ABOVE })), bare);
      const view = viewOf(startOf('close'), stageOf(2400, 45, width, height, pose, { robotConfig: WITH_CLAW, load: TOP }));
      const extra = TOP - CLOSE_LOAD_ABOVE;
      close(view.distance, CLOSE_DISTANCE * (1 + CLOSE_LOAD_BACK * extra), 1e-9, 'further away');
      close(view.target[1], CLOSE_LOOK_HEIGHT + CLOSE_LOAD_LOOK * extra, 1e-9, 'looks higher');
      assert.equal(view.round, bare.round);
      assert.equal(view.tilt, bare.tilt);
      // the four upper corners of the box are in the picture, with room above them for the buttons at the top of the stage
      let top = Infinity;
      for (const ahead of [17.5 - 55, 17.5 + 55]) {
        for (const right of [-45, 45]) {
          const corner = placeAhead(pose.x, pose.y, pose.heading, ahead, right, TOP);
          const pixel = pixelOf(view, corner[0], corner[2], corner[1]) as Vec2;
          assert.ok(pixel.x > 0 && pixel.x < width, `corner at x ${pixel.x} of ${width}`);
          top = Math.min(top, pixel.y);
        }
      }
      assert.ok(top > 0.08 * height, `the top of the load is ${top} pixels under the top edge of a canvas ${width} x ${height}`);
      // without the rule the box is cut off, or touches the edge, on the square stage the simulator shows
      if (width === height) {
        const corner = placeAhead(pose.x, pose.y, pose.heading, 17.5 - 55, 45, TOP);
        assert.ok((pixelOf(bare, corner[0], corner[2], corner[1]) as Vec2).y < 0.05 * height);
      }
    }
  }
  // 'field' and 'follow' do not ask about the load
  for (const mode of ['field', 'follow'] as const) {
    assert.equal(viewOf(startOf(mode), stageOf(2400, 45, 600, 600, POSES[1], { load: TOP })), viewOf(startOf(mode), stageOf(2400, 45, 600, 600, POSES[1])));
  }
});

test('what the student turned lies on top of the way of looking: one press walks the viewer 15 degrees to the right round the point looked at', () => {
  for (const mode of ['follow', 'close'] as const) {
    for (const pose of POSES) {
      const stage = stageOf(1250, 45, 600, 600, pose, { robotConfig: WITH_CLAW });
      const base = viewOf(startOf(mode), stage);
      const view = viewOf(turned(startOf(mode), 1), stage);
      assert.deepEqual(view.target, base.target);
      assert.equal(view.distance, base.distance);
      close(wrapDegrees(view.round - base.round), 15, 1e-9, 'one step');
      close(view.eye[1], base.eye[1], 1e-9, 'at the same height');
      // to the viewer's right: the new eye is on the right of the old picture
      assert.ok((pixelOf(base, view.eye[0], view.eye[2], view.eye[1]) ?? { x: Infinity }).x > 300 || pixelOf(base, view.eye[0], view.eye[2], view.eye[1]) === null);
      const local = rayAt(base, 600, 300).along;
      assert.ok((view.eye[0] - base.eye[0]) * local[0] + (view.eye[2] - base.eye[2]) * local[2] > 0, `${mode}: the eye went to the right`);
    }
  }
  const stage = stageOf();
  const base = viewOf(startOf('field'), stage);
  const view = viewOf(turned(startOf('field'), 6), stage);
  assert.equal(view.round, 90);
  assert.ok(view.eye[0] > 1250 + 45 && Math.abs(view.eye[2] - 625) < 1e-6, 'a quarter turn to the right: seen from the right edge of the mat');
  assert.ok(base.eye[2] > 1250 + 45);
});

// =============================================================================================
// The numbers of the camera
// =============================================================================================

test('the eye is where the three numbers say; near and far hold everything on the table', () => {
  for (const mode of CAMERA_MODES) {
    for (const state of reachable(mode)) {
      for (const pose of [POSES[0], POSES[2], POSES[4]]) {
        const stage = stageOf(1500, 100, 800, 600, pose, { robotConfig: WITH_CLAW });
        for (const zoom of [-2, 0, 3]) {
          const view = viewOf(zoomed(state, zoom), stage);
          const flat = view.distance * Math.cos(view.tilt * DEG);
          close(view.eye[0], view.target[0] + flat * Math.sin(view.round * DEG), 1e-9, 'eye x');
          close(view.eye[1], view.target[1] + view.distance * Math.sin(view.tilt * DEG), 1e-9, 'eye y');
          close(view.eye[2], view.target[2] + flat * Math.cos(view.round * DEG), 1e-9, 'eye z');
          assert.equal(view.tilt, tiltOf(state));
          assert.equal(view.width, 800);
          assert.equal(view.height, 600);
          // far: every corner of the table, FAR_BEYOND_TABLE outside the margin, is nearer than `far`
          const out = 100 + FAR_BEYOND_TABLE;
          for (const [x, y] of [
            [-out, -out],
            [1500 + out, -out],
            [1500 + out, 1500 + out],
            [-out, 1500 + out],
          ])
            assert.ok(Math.hypot(x - view.eye[0], view.eye[1], y - view.eye[2]) <= view.far + 1e-6, `${mode}: a corner of the table is drawn`);
          // near: the robot itself is never cut off by it when the camera looks at the robot
          if (mode !== 'field') assert.ok(view.near < view.distance - 150, `${mode}: near ${view.near}, distance ${view.distance}`);
          assert.ok(view.far / view.near < 2000, 'the depth of the picture stays exact');
        }
      }
    }
  }
});

test('the same question is answered with the same object: nothing is worked out twice, and the stage sees at once that the camera did not move', () => {
  const config = WITH_CLAW;
  for (const mode of CAMERA_MODES) {
    const state = turned(startOf(mode), 2);
    const stage = stageOf(1250, 45, 800, 600, { x: 400, y: 500, heading: 1 }, { robotConfig: config, covered: { right: 40 }, tall: 90 });
    const view = viewOf(state, stage);
    assert.equal(viewOf(state, stage), view);
    // asked with other objects that say the same: still the same answer
    assert.equal(viewOf({ ...state }, { ...stage, robot: { ...stage.robot }, covered: { right: 40 } }), view);
    assert.equal(viewOf({ ...state, turn: state.turn + 360 }, stage), view, 'a whole turn further is the same camera');
    // anything that matters changed: another answer, and the old one is as it was
    const kept = JSON.stringify(view);
    for (const other of [
      viewOf(turned(state, 1), stage),
      viewOf(tilted(state, 1), stage),
      viewOf(zoomed(state, 1), stage),
      viewOf(state, { ...stage, width: 801 }),
      viewOf(state, { ...stage, height: 599 }),
      viewOf(state, { ...stage, matWidth: 1500 }),
      viewOf(state, { ...stage, margin: 100 }),
    ]) {
      assert.notEqual(other, view);
      assert.notDeepEqual(other, view);
    }
    assert.equal(JSON.stringify(view), kept);
    assert.deepEqual(viewOf(state, stage), view);
    // the robot moved (in the very object the stage handed over before): 'follow' and 'close' move with it, 'field' does not even look
    const again = viewOf(state, stage);
    stage.robot.x += 5;
    const moved = viewOf(state, stage);
    if (mode === 'field') assert.equal(moved, again, 'the whole field does not depend on where the robot is');
    else assert.notDeepEqual(moved.target, again.target);
    stage.robot.heading += 0.1;
    if (mode === 'field') assert.equal(viewOf(state, stage), again);
    else assert.notEqual(viewOf(state, stage).round, moved.round);
    // what only 'field' reads does not disturb the others, and the other way round
    const base = viewOf(state, stage);
    if (mode === 'field') {
      assert.notDeepEqual(viewOf(state, { ...stage, covered: { right: 41 } }), base);
      assert.notDeepEqual(viewOf(state, { ...stage, tall: 300 }), base);
      assert.equal(viewOf(state, { ...stage, robotConfig: NO_CLAW }), viewOf(state, stage));
    } else {
      assert.equal(viewOf(state, { ...stage, covered: { top: 99 }, tall: 300 }), base);
    }
    if (mode === 'close') assert.notDeepEqual(viewOf(state, { ...stage, robotConfig: NO_CLAW }).target, base.target);
  }
  // two stages that ask in turn each get their own right answer
  const one = stageOf(1250, 45, 600, 600);
  const two = stageOf(1500, 100, 960, 600);
  const first = JSON.stringify(viewOf(startOf('field'), one));
  const second = JSON.stringify(viewOf(startOf('field'), two));
  assert.notEqual(first, second);
  for (let k = 0; k < 3; k++) {
    assert.equal(JSON.stringify(viewOf(startOf('field'), one)), first);
    assert.equal(JSON.stringify(viewOf(startOf('field'), two)), second);
  }
});

test('a canvas without a size is a canvas of one pixel: no camera of nonsense', () => {
  for (const [width, height] of [
    [0, 0],
    [Number.NaN, 300],
    [300, -5],
  ]) {
    const view = viewOf(startOf('field'), stageOf(1250, 45, width, height));
    for (const n of [...view.eye, ...view.target, view.fov, view.near, view.far, view.distance]) assert.ok(Number.isFinite(n));
    assert.ok(view.width >= 1 && view.height >= 1);
  }
});

test('turned into a camera of three.js as the stage does it, a ViewNow gives the same pixel for every point - and the same line of sight for every pixel', () => {
  const random = makeRng(7);
  let count = 0;
  for (const mode of CAMERA_MODES) {
    for (const state of reachable(mode).filter((_, i) => i % 5 === 0)) {
      const [width, height] = CANVASES[count % CANVASES.length];
      const stage = stageOf(1250, 45, width, height, POSES[count % POSES.length], { robotConfig: WITH_CLAW });
      const view = viewOf(zoomed(state, (count % 5) - 2), stage);
      const camera = threeCamera(view);
      for (let k = 0; k < 12; k++) {
        const x = random() * 1250;
        const y = random() * 1250;
        const h = random() * 150;
        const pixel = pixelOf(view, x, y, h);
        const place = placeOf(x, y, h);
        const seen = new Vector3(place[0], place[1], place[2]).project(camera);
        if (pixel === null) {
          // (behind the eye: three.js has no pixel for it either - it turns the point round)
          continue;
        }
        close(pixel.x, ((seen.x + 1) * width) / 2, 1e-6, `${mode}: pixel x`);
        close(pixel.y, ((1 - seen.y) * height) / 2, 1e-6, `${mode}: pixel y`);
        // and back: the line of sight under that pixel passes through the point
        const ray = rayAt(view, pixel.x, pixel.y);
        const there = new Vector3((pixel.x / width) * 2 - 1, 1 - (pixel.y / height) * 2, 0.5).unproject(camera).sub(camera.position).normalize();
        close(ray.along[0], there.x, 1e-9, 'ray x');
        close(ray.along[1], there.y, 1e-9, 'ray y');
        close(ray.along[2], there.z, 1e-9, 'ray z');
        close(Math.hypot(...ray.along), 1, 1e-12, 'the direction has length 1');
        assert.deepEqual(ray.from, view.eye);
      }
      count++;
    }
  }
  assert.ok(count > 60);
});

// =============================================================================================
// The pointer: the floor
// =============================================================================================

test('the floor point of a projected point is that point again, to a hundredth of a millimetre: every way of looking, every turn and tilt, every canvas - at the height of the robot too', () => {
  let count = 0;
  let worst = 0;
  for (const mode of CAMERA_MODES) {
    const states = reachable(mode);
    for (let s = 0; s < states.length; s++) {
      const [width, height] = CANVASES[s % CANVASES.length];
      const pose = POSES[s % POSES.length];
      const stage = stageOf(MATS[s % MATS.length], MARGINS[s % 2], width, height, pose, { robotConfig: WITH_CLAW });
      const view = viewOf(zoomed(states[s], (s % 4) - 1), stage);
      // points of the mat round the robot and all over the field
      const points: Vec2[] = [
        { x: pose.x, y: pose.y },
        { x: pose.x + 80, y: pose.y - 130 },
        { x: pose.x - 210, y: pose.y + 45 },
        { x: stage.matWidth / 2, y: stage.matHeight / 2 },
        { x: 10, y: 10 },
        { x: stage.matWidth - 10, y: stage.matHeight - 10 },
      ];
      for (const point of points) {
        for (const level of [0, 25, 90]) {
          const pixel = pixelOf(view, point.x, point.y, level);
          if (!pixel) continue; // behind the eye of a camera that looks at the robot from nearby
          const back = floorAt(view, pixel.x, pixel.y, level);
          if (!back) {
            // only a point further than the camera draws has no floor under its pixel
            assert.ok(Math.hypot(point.x - view.eye[0], point.y - view.eye[2]) > view.far * 0.5, `${mode}: a near point has a floor point`);
            continue;
          }
          const error = Math.hypot(back.x - point.x, back.y - point.y);
          worst = Math.max(worst, error);
          assert.ok(error < 0.01, `${mode}, turned ${states[s].turn}, tilted ${states[s].tilt}: ${JSON.stringify(point)} at ${level} mm came back ${error} mm away`);
          count++;
        }
      }
    }
  }
  assert.ok(count > 5000, `${count} points`);
  assert.ok(worst < 1e-6, `the worst was ${worst} mm`);
});

test("in 'field' every pixel of the canvas shows a point of the floor, the corners of the canvas outside the mat and its middle on it", () => {
  for (const [width, height] of CANVASES) {
    const stage = stageOf(1250, 45, width, height);
    const view = viewOf(startOf('field'), stage);
    for (const [px, py] of [
      [0, 0],
      [width, 0],
      [width, height],
      [0, height],
      [width / 2, height / 2],
      [width / 3, height / 5],
    ]) {
      const point = floorAt(view, px, py);
      assert.ok(point, `${width} x ${height}: pixel ${px}, ${py}`);
      const back = pixelOf(view, point.x, point.y) as Vec2;
      close(back.x, px, 1e-6, 'pixel x');
      close(back.y, py, 1e-6, 'pixel y');
    }
    const middle = floorAt(view, width / 2, height / 2) as Vec2;
    assert.ok(middle.x > 0 && middle.x < 1250 && middle.y > 0 && middle.y < 1250);
    // the far edge is at the top: a pixel higher on the canvas is a point further up the mat
    assert.ok((floorAt(view, width / 2, height * 0.3) as Vec2).y < (floorAt(view, width / 2, height * 0.7) as Vec2).y);
  }
});

test('a pixel above the horizon shows the sky: no floor point; just under the horizon the floor is further than the camera draws; lower, it is there', () => {
  let skies = 0;
  for (const mode of ['follow', 'close'] as const) {
    for (const state of [startOf(mode), tilted(startOf(mode), -1), tilted(startOf(mode), -3), turned(startOf(mode), 7)]) {
      for (const [width, height] of [CANVASES[1], CANVASES[4], CANVASES[7]]) {
        const view = viewOf(state, stageOf(1250, 45, width, height, POSES[1], { robotConfig: WITH_CLAW }));
        // the row of the horizon: where the line of sight is level
        const horizon = (height / 2) * (1 - Math.tan(view.tilt * DEG) / Math.tan((view.fov * DEG) / 2));
        if (horizon > 1) {
          for (const px of [0, width / 2, width]) {
            assert.equal(floorAt(view, px, horizon - 1), null, `${mode}: above the horizon`);
            assert.equal(floorAt(view, px, 0), null);
            assert.ok(rayAt(view, px, horizon - 1).along[1] > 0, 'that line of sight rises');
            skies++;
          }
          assert.equal(floorAt(view, width / 2, horizon + 0.01), null, 'a hair under the horizon: kilometres away');
        }
        // the lower half of the picture is floor
        for (const py of [height * 0.6, height * 0.8, height]) assert.ok(floorAt(view, width / 2, py), `${mode}: floor under the middle`);
        // a level above the eye is met by a rising line of sight only
        const roof = view.eye[1] + 100;
        assert.equal(floorAt(view, width / 2, height, roof), null);
      }
    }
  }
  assert.ok(skies >= 30, `${skies} pixels of sky were asked`);
});

test('a point that is not in front of the eye has no pixel', () => {
  const pose = POSES[0];
  const view = viewOf(startOf('follow'), stageOf(1250, 45, 600, 600, pose));
  // behind the camera that stands behind the robot
  const behind = placeAhead(pose.x, pose.y, pose.heading, -2000, 0, 0);
  assert.equal(pixelOf(view, behind[0], behind[2]), null);
  assert.equal(pixelOf(view, view.eye[0], view.eye[2], view.eye[1]), null, 'the eye itself');
  assert.ok(pixelOf(view, pose.x, pose.y));
  // a point in the picture may still be outside the canvas
  const aside = placeAhead(pose.x, pose.y, pose.heading, 0, 5000, 0);
  assert.ok((pixelOf(view, aside[0], aside[2]) as Vec2).x > 600);
});

// =============================================================================================
// The pointer: the robot
// =============================================================================================

/** The corners of an upright box grown by `grow` mm on every side. */
function cornersOf(solid: RobotSolid, grow: number): Point3[] {
  const grown = { ...solid.box, w: solid.box.w + 2 * grow, l: solid.box.l + 2 * grow };
  return obbCorners(grown).flatMap((p) => [placeOf(p.x, p.y, solid.bottom - grow), placeOf(p.x, p.y, solid.top + grow)]);
}

/** The outline of a set of pixels: the smallest convex outline round them, in order (the picture of a box is exactly that of its eight corners). */
function hull(points: Vec2[]): Vec2[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);
  const cross = (o: Vec2, a: Vec2, b: Vec2): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Vec2[] = [];
  for (const p of sorted) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Vec2[] = [];
  for (const p of sorted.reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

/** How far inside a convex outline a pixel is (pixels; negative: outside). */
function insideBy(outline: Vec2[], p: Vec2): number {
  let least = Infinity;
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i];
    const b = outline[(i + 1) % outline.length];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length < 1e-12) continue;
    least = Math.min(least, ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / length);
  }
  return least;
}

/**
 * The picture of the robot, worked out another way than camera.ts does it: every solid as the
 * outline of its eight projected corners. Answers how far inside the picture a pixel is (the most
 * over the solids; negative: outside all of them), or null when a corner is behind the eye.
 */
function pictureOf(view: ViewNow, robot: RobotThere, grow: number): ((p: Vec2) => number) | null {
  const outlines: Vec2[][] = [];
  for (const solid of robotSolids(robot)) {
    const pixels: Vec2[] = [];
    for (const corner of cornersOf(solid, grow)) {
      const pixel = pixelOf(view, corner[0], corner[2], corner[1]);
      if (!pixel) return null;
      pixels.push(pixel);
    }
    outlines.push(hull(pixels));
  }
  return (p) => Math.max(...outlines.map((outline) => insideBy(outline, p)));
}

/** The claw in the states the tests look at: down and open, half way and closed, up and open, up and closed. */
const CLAWS: Array<{ height: number; gap: number }> = [
  { height: WITH_CLAW.gripper.liftDownHeight, gap: WITH_CLAW.gripper.clawOpenGap },
  { height: 40, gap: WITH_CLAW.gripper.clawClosedGap },
  { height: WITH_CLAW.gripper.liftUpHeight, gap: WITH_CLAW.gripper.clawOpenGap },
  { height: WITH_CLAW.gripper.liftUpHeight, gap: 33 },
];

test('the solids of the robot are the boxes of the engine: the chassis from the mat to its height, and two fingers at the height of the claw - none on a robot without a gripper', () => {
  const pose = POSES[1];
  const bare = robotSolids({ config: NO_CLAW, pose });
  assert.equal(bare.length, 1);
  assert.deepEqual([bare[0].bottom, bare[0].top], [0, NO_CLAW.chassisHeight]);
  assert.deepEqual([bare[0].box.w, bare[0].box.l], [NO_CLAW.chassisWidth, NO_CLAW.chassisFront + NO_CLAW.chassisRear]);
  for (const claw of CLAWS) {
    const solids = robotSolids({ config: WITH_CLAW, pose, gripper: claw });
    assert.equal(solids.length, 3);
    assert.deepEqual(solids[0], bare[0]);
    for (const finger of solids.slice(1)) {
      assert.deepEqual([finger.bottom, finger.top], [claw.height, claw.height + WITH_CLAW.gripper.fingerHeight]);
      assert.deepEqual([finger.box.w, finger.box.l], [WITH_CLAW.gripper.fingerThickness, WITH_CLAW.gripper.fingerLength]);
    }
    // the gap between the fingers is the gap of the claw
    const left = worldToLocal(pose, solids[1].box);
    const right = worldToLocal(pose, solids[2].box);
    close(right.right - left.right, claw.gap + WITH_CLAW.gripper.fingerThickness, 1e-9, 'the gap');
    close(left.forward, WITH_CLAW.gripper.gripForward, 1e-9, 'where the claw works');
  }
  // without a word about the claw: down and open
  const quiet = robotSolids({ config: WITH_CLAW, pose });
  assert.deepEqual(quiet, robotSolids({ config: WITH_CLAW, pose, gripper: CLAWS[0] }));
});

test('the pointer is on the robot exactly where its solids are drawn: every way of looking, each height of the fingers, with and without tolerance, with and without a gripper', () => {
  let hits = 0;
  let misses = 0;
  let views = 0;
  for (const mode of CAMERA_MODES) {
    const states = [startOf(mode), turned(startOf(mode), 3), turned(tilted(startOf(mode), 2), -5), zoomed(turned(startOf(mode), 11), 1), tilted(startOf(mode), -1)];
    for (let s = 0; s < states.length; s++) {
      const pose = POSES[(s + views) % POSES.length];
      const [width, height] = [CANVASES[4], CANVASES[7], CANVASES[1]][s % 3];
      for (const config of [WITH_CLAW, NO_CLAW]) {
        const stage = stageOf(1250, 45, width, height, pose, { robotConfig: config });
        const view = viewOf(states[s], stage);
        for (const claw of config === WITH_CLAW ? CLAWS : [undefined]) {
          const robot: RobotThere = { config, pose, gripper: claw };
          for (const tolerance of [0, 14]) {
            const picture = pictureOf(view, robot, tolerance);
            assert.ok(picture, 'the whole robot is in front of the eye');
            // a grid of pixels over the robot and well round it
            const centre = pixelOf(view, pose.x, pose.y, 45) as Vec2;
            const reach = mode === 'field' ? 60 : Math.min(width, height) * 0.75;
            for (let i = -12; i <= 12; i++) {
              for (let j = -12; j <= 12; j++) {
                const p = { x: centre.x + (i / 12) * reach + 0.37, y: centre.y + (j / 12) * reach + 0.21 };
                const inside: number = picture(p);
                if (Math.abs(inside) < 1e-6) continue; // on the very outline
                const hit = pointerOnRobot(view, p.x, p.y, robot, tolerance);
                assert.equal(hit, inside > 0, `${mode}, state ${s}, claw ${JSON.stringify(claw)}, tolerance ${tolerance}: pixel ${p.x}, ${p.y} is ${inside} pixels inside the picture`);
                if (hit) hits++;
                else misses++;
                // the form the stage asks in: the point of the floor under the pixel
                const floor = floorAt(view, p.x, p.y);
                if (floor) assert.equal(floorPointOnRobot(view, floor, robot, tolerance), hit, 'asked by the point of the floor');
                // and by the line of sight itself
                assert.equal(rayMeetsRobot(rayAt(view, p.x, p.y), robot, tolerance), hit);
              }
            }
          }
        }
        views++;
      }
    }
  }
  assert.equal(views, 30);
  assert.ok(hits > 10000 && misses > 10000, `${hits} pixels on the robot, ${misses} beside it`);
});

test('the robot is hit where it stands and not beside it: its roof, its flanks, the floor round it', () => {
  for (const pose of POSES) {
    for (const mode of CAMERA_MODES) {
      for (const config of [WITH_CLAW, NO_CLAW]) {
        const view = viewOf(startOf(mode), stageOf(1250, 45, 800, 600, pose, { robotConfig: config }));
        const robot: RobotThere = { config, pose };
        const on = (forward: number, right: number, height: number, tolerance = 0): boolean => {
          const place = placeAhead(pose.x, pose.y, pose.heading, forward, right, height);
          const pixel = pixelOf(view, place[0], place[2], place[1]) as Vec2;
          return pointerOnRobot(view, pixel.x, pixel.y, robot, tolerance);
        };
        const what = `${mode}, ${JSON.stringify(pose)}`;
        // the middle of the roof, the four upper corners just inside, the middle of the body
        assert.ok(on(17, 0, config.chassisHeight), `${what}: the roof`);
        assert.ok(on(0, 0, config.chassisHeight / 2), `${what}: the body`);
        for (const [f, r] of [
          [config.chassisFront - 2, config.chassisWidth / 2 - 2],
          [config.chassisFront - 2, -config.chassisWidth / 2 + 2],
          [-config.chassisRear + 2, config.chassisWidth / 2 - 2],
          [-config.chassisRear + 2, -config.chassisWidth / 2 + 2],
        ])
          assert.ok(on(f, r, config.chassisHeight - 1), `${what}: a corner of the roof`);
        // the floor a robot's length away on every side: not the robot, with the tolerance of a finger neither
        for (const [f, r] of [
          [0, 400],
          [0, -400],
          [-500, 0],
          [600, 0],
          [450, 450],
        ]) {
          assert.ok(!on(f, r, 0), `${what}: the floor at ${f}, ${r}`);
          assert.ok(!on(f, r, 0, 14), `${what}: the floor at ${f}, ${r}, with tolerance`);
        }
        // high above the robot: not the robot
        assert.ok(!on(0, 0, config.chassisHeight + 200) || mode === 'field', `${what}: the air above`);
      }
    }
  }
});

test('the tolerance: a pixel a few millimetres beside the robot counts with it and not without - 14 mm at each flank, and no more', () => {
  // Seen from straight behind. The pointer is put on points of the upright plane that the grown robot
  // begins at (its rear face, moved back by the tolerance), half way up: from there every line of
  // sight runs on forwards and outwards, so it meets the grown robot exactly when the point is on it.
  for (const pose of POSES) {
    const view = viewOf(startOf('follow'), stageOf(1250, 45, 800, 600, pose, { robotConfig: NO_CLAW }));
    const robot: RobotThere = { config: NO_CLAW, pose };
    const half = NO_CLAW.chassisWidth / 2;
    const at = (right: number, tolerance: number): boolean => {
      const place = placeAhead(pose.x, pose.y, pose.heading, -NO_CLAW.chassisRear - Math.max(0, tolerance), right, NO_CLAW.chassisHeight / 2);
      const pixel = pixelOf(view, place[0], place[2], place[1]) as Vec2;
      return pointerOnRobot(view, pixel.x, pixel.y, robot, tolerance);
    };
    for (const sign of [-1, 1]) {
      assert.ok(at(sign * (half - 1), 0), 'on the edge of the robot');
      assert.ok(!at(sign * (half + 1), 0), 'a millimetre beside it');
      assert.ok(!at(sign * (half + 10), 0));
      assert.ok(at(sign * (half + 10), 14), '10 mm beside it, with the tolerance of a finger');
      assert.ok(at(sign * (half + 13.5), 14));
      assert.ok(!at(sign * (half + 14.5), 14), '14.5 mm beside it is beside it');
      assert.ok(!at(sign * (half + 30), 14));
      assert.ok(!at(sign * (half + 10), -5), 'a tolerance below nothing is no tolerance');
      assert.ok(at(sign * (half - 1), -5));
    }
  }
});

test('the fingers are hit at the height they are at: seen from the side, a pixel on a lifted finger is on the robot only while the claw is up', () => {
  const g = WITH_CLAW.gripper;
  const down = { height: g.liftDownHeight, gap: g.clawOpenGap };
  const middle = { height: 40, gap: g.clawOpenGap };
  const up = { height: g.liftUpHeight, gap: g.clawOpenGap };
  const CLAW_AT = [
    [down, 'down'],
    [middle, 'half way'],
    [up, 'up'],
  ] as const;
  for (const pose of POSES) {
    // 'close', turned until the camera stands exactly at the robot's left-hand side, and as low as it goes
    const state: CameraState = { mode: 'close', turn: 90 - CLOSE_SIDE_DEG, tilt: lookOf('close').tiltMin - CLOSE_TILT_DEG, zoom: 1 };
    const view = viewOf(state, stageOf(1250, 45, 800, 600, pose, { robotConfig: WITH_CLAW }));
    const eye = worldToLocal(pose, { x: view.eye[0], y: view.eye[2] });
    // (a little behind the middle of the claw and still ahead of the chassis: no line of sight to the claw meets the chassis)
    close(eye.forward, g.gripForward - CLOSE_BACK, 1e-6, 'level with the claw');
    assert.ok(eye.forward > WITH_CLAW.chassisFront);
    assert.ok(eye.right < -300, 'at the left-hand side');
    assert.ok(view.eye[1] < 100, 'low');

    /** the pixel of a point on the FAR finger (the right one: nothing of the robot is behind it), `height` mm above the mat */
    const fingerPixel = (height: number): Vec2 => {
      const place = placeAhead(pose.x, pose.y, pose.heading, g.gripForward, (g.clawOpenGap + g.fingerThickness) / 2, height);
      return pixelOf(view, place[0], place[2], place[1]) as Vec2;
    };
    for (const [claw, name] of CLAW_AT) {
      const robot: RobotThere = { config: WITH_CLAW, pose, gripper: claw };
      // the pointer on the middle of the finger at each of the three heights: on the robot only at the height the claw is at
      for (const [where, at] of CLAW_AT) {
        const pixel = fingerPixel(where.height + g.fingerHeight / 2);
        assert.equal(pointerOnRobot(view, pixel.x, pixel.y, robot), claw === where, `claw ${name}, pointer where the finger is when ${at}`);
      }
      // with the tolerance of a finger the pointer may be 10 mm above the finger, and not 30
      const top = claw.height + g.fingerHeight;
      const on = fingerPixel(top - 1);
      const above = fingerPixel(top + 10);
      const far = fingerPixel(top + 30);
      assert.ok(pointerOnRobot(view, on.x, on.y, robot), `claw ${name}: on the finger`);
      assert.ok(!pointerOnRobot(view, above.x, above.y, robot), `claw ${name}: 10 mm above the finger, no tolerance`);
      assert.ok(pointerOnRobot(view, above.x, above.y, robot, 14), `claw ${name}: 10 mm above the finger, with tolerance`);
      assert.ok(!pointerOnRobot(view, far.x, far.y, robot, 14), `claw ${name}: 30 mm above the finger`);
    }
    // a robot without a gripper has nothing there at any height
    for (const [where] of CLAW_AT) {
      const pixel = fingerPixel(where.height + g.fingerHeight / 2);
      assert.ok(!pointerOnRobot(view, pixel.x, pixel.y, { config: NO_CLAW, pose }), 'no gripper, no finger');
      assert.ok(!pointerOnRobot(view, pixel.x, pixel.y, { config: NO_CLAW, pose }, 5));
    }
    // between the two open fingers, seen from the front and above: the floor, not the robot
    const front = viewOf({ mode: 'close', turn: -CLOSE_SIDE_DEG, tilt: 40, zoom: 1 }, stageOf(1250, 45, 800, 600, pose, { robotConfig: WITH_CLAW }));
    const gap = placeAhead(pose.x, pose.y, pose.heading, g.gripForward + 10, 0, 0);
    const gapPixel = pixelOf(front, gap[0], gap[2]) as Vec2;
    assert.ok(!pointerOnRobot(front, gapPixel.x, gapPixel.y, { config: WITH_CLAW, pose, gripper: down }), 'the gap of the open claw');
    assert.ok(pointerOnRobot(front, gapPixel.x, gapPixel.y, { config: WITH_CLAW, pose, gripper: { height: g.liftDownHeight, gap: 0 } }), 'the same pixel when the claw is shut');
  }
});

test('asked by a point of the floor: the pointer on the roof of the robot has its floor point BEHIND the robot, and still counts', () => {
  const pose: Pose = { x: 625, y: 700, heading: 0 };
  const robot: RobotThere = { config: WITH_CLAW, pose };
  const view = viewOf(startOf('field'), stageOf(1250, 45, 600, 600, pose, { robotConfig: WITH_CLAW }));
  // the pixel of the far edge of the roof
  const roof = pixelOf(view, pose.x, pose.y - WITH_CLAW.chassisFront + 3, WITH_CLAW.chassisHeight) as Vec2;
  const floor = floorAt(view, roof.x, roof.y) as Vec2;
  assert.ok(floor.y < pose.y - WITH_CLAW.chassisFront - 20, `the floor under that pixel is ${pose.y - WITH_CLAW.chassisFront - floor.y} mm beyond the front of the chassis`);
  assert.ok(floorPointOnRobot(view, floor, robot));
  // a point of the floor inside the footprint counts, one beside the robot does not
  assert.ok(floorPointOnRobot(view, { x: pose.x, y: pose.y }, robot));
  assert.ok(!floorPointOnRobot(view, { x: pose.x + 300, y: pose.y }, robot));
  assert.ok(!floorPointOnRobot(view, { x: pose.x, y: pose.y + 300 }, robot));
  // the eye's own foot point: no line of sight, no robot
  assert.ok(!floorPointOnRobot(viewFrom([0, 0, 0], 0, 90, 0, 35, 1, 10, 100, 100), { x: 0, y: 0 }, robot));
});

// =============================================================================================
// Smooth following
// =============================================================================================

/** Pairs of cameras that are far apart: another way of looking, a robot somewhere else, turned the other way. */
function pairs(): Array<[ViewNow, ViewNow]> {
  const list: Array<[ViewNow, ViewNow]> = [];
  for (const from of CAMERA_MODES) {
    for (const to of CAMERA_MODES) {
      for (let k = 0; k < POSES.length; k++) {
        const a = viewOf(turned(tilted(startOf(from), k - 2), k * 5), stageOf(1250, 45, 800, 600, POSES[k], { robotConfig: WITH_CLAW }));
        const b = viewOf(turned(zoomed(startOf(to), 2 - k), -k * 7 - 1), stageOf(1250, 45, 800, 600, POSES[(k + 2) % POSES.length], { robotConfig: WITH_CLAW }));
        list.push([a, b]);
      }
    }
  }
  return list;
}

const NUMBERS: Array<(view: ViewNow) => number> = [(v) => v.target[0], (v) => v.target[1], (v) => v.target[2], (v) => v.tilt, (v) => v.distance, (v) => v.fov, (v) => v.near, (v) => v.far];

test('easing never overshoots: after any time, every number of the camera is between where it was and where it is wanted, and nearer to it than before', () => {
  const random = makeRng(99);
  let steps = 0;
  for (const [start, wanted] of pairs()) {
    let shown = start;
    for (let frame = 0; frame < 40 && shown !== wanted; frame++) {
      const seconds = [0.001, 1 / 120, 1 / 60, 1 / 30, 0.1, 0.25][Math.floor(random() * 6)];
      const next = eased(shown, wanted, seconds);
      for (const number of NUMBERS) {
        const [was, now, goal] = [number(shown), number(next), number(wanted)];
        assert.ok(now >= Math.min(was, goal) && now <= Math.max(was, goal), `a number went from ${was} to ${now} on its way to ${goal}`);
      }
      // the turn: the short way round, never past
      const before = wrapDegrees(wanted.round - shown.round);
      const after = wrapDegrees(wanted.round - next.round);
      assert.ok(Math.abs(after) <= Math.abs(before) + 1e-9, `the turn still to go grew from ${before} to ${after}`);
      assert.ok(before * after >= -1e-9, 'the camera did not turn past where it is wanted');
      assert.ok(next.round > -180 && next.round <= 180);
      // the eye is where the numbers say, and above the table all the way
      const flat = next.distance * Math.cos(next.tilt * DEG);
      close(next.eye[0], next.target[0] + flat * Math.sin(next.round * DEG), 1e-9, 'eye x');
      close(next.eye[1], next.target[1] + next.distance * Math.sin(next.tilt * DEG), 1e-9, 'eye y');
      close(next.eye[2], next.target[2] + flat * Math.cos(next.round * DEG), 1e-9, 'eye z');
      assert.ok(next.eye[1] > 50, 'above the table on the way');
      assert.equal(next.width, wanted.width);
      assert.equal(next.height, wanted.height);
      shown = next;
      steps++;
    }
  }
  assert.ok(steps > 500, `${steps} steps`);
});

test('easing ends: at 60 frames a second the camera has arrived within three seconds, and then it IS the wanted camera; it is no longer moving', () => {
  let longest = 0;
  for (const [start, wanted] of pairs()) {
    let shown = start;
    let frames = 0;
    assert.ok(cameraMoving(shown, wanted));
    while (cameraMoving(shown, wanted)) {
      shown = eased(shown, wanted, 1 / 60);
      frames++;
      assert.ok(frames <= 180, 'the camera does not arrive');
    }
    assert.equal(shown, wanted, 'arrived: the very camera that was wanted');
    assert.equal(eased(shown, wanted, 1 / 60), wanted);
    longest = Math.max(longest, frames);
  }
  assert.ok(longest > 30, `the longest way took ${longest} frames: it is a glide, not a jump`);
});

test('easing after no time, after a long time, and when asked to jump', () => {
  for (const [start, wanted] of pairs()) {
    // no time has passed (also a clock that ran backwards, or none): nothing moved
    for (const seconds of [0, -1, Number.NaN]) {
      const same = eased(start, wanted, seconds);
      for (const number of NUMBERS) assert.equal(number(same), number(start));
      assert.equal(same.round, start.round);
      assert.ok(cameraMoving(same, wanted));
    }
    // a long time (the tab was hidden): arrived
    assert.equal(eased(start, wanted, 30), wanted);
    assert.equal(eased(start, wanted, Number.POSITIVE_INFINITY), wanted);
    // asked to jump: the robot was put somewhere else, a button was pressed, the system wants less movement
    assert.equal(eased(start, wanted, 0, true), wanted);
    assert.equal(eased(start, wanted, 1 / 60, true), wanted);
    // the first frame has no camera before it
    assert.equal(eased(null, wanted, 1 / 60), wanted);
    // nothing to do
    assert.equal(eased(wanted, wanted, 1 / 60), wanted);
    assert.ok(!cameraMoving(wanted, wanted));
  }
});

test('easing does not depend on how often the browser paints: two frames of a 120th are one frame of a 60th', () => {
  for (const [start, wanted] of pairs().slice(0, 12)) {
    const once = eased(start, wanted, 0.2);
    const twice = eased(eased(start, wanted, 0.1), wanted, 0.1);
    const often = Array.from({ length: 20 }).reduce<ViewNow>((shown) => eased(shown, wanted, 0.01), start);
    for (const number of NUMBERS) {
      close(number(twice), number(once), 1e-6, 'two halves');
      close(number(often), number(once), 1e-6, 'twenty parts');
    }
    close(wrapDegrees(twice.round - once.round), 0, 1e-6, 'the turn, two halves');
    close(wrapDegrees(often.round - once.round), 0, 1e-6, 'the turn, twenty parts');
  }
  // and the pace is the one written at the top of camera.ts: 63 % of the way in that time
  const from = viewFrom([0, 0, 0], 0, 30, 500, 35, 10, 3000, 600, 600);
  const to = viewFrom([1000, 0, 0], 90, 50, 1500, 35, 10, 3000, 600, 600);
  const part = 1 - Math.exp(-1);
  close(eased(from, to, EASE_MOVE_SECONDS).target[0], 1000 * part, 1e-9, 'the move');
  close(eased(from, to, EASE_MOVE_SECONDS).distance, 500 + 1000 * part, 1e-9, 'the distance');
  close(eased(from, to, EASE_TURN_SECONDS).round, 90 * part, 1e-9, 'the turn');
  close(eased(from, to, EASE_TURN_SECONDS).tilt, 30 + 20 * part, 1e-9, 'the tilt');
});

test('the camera turns the short way round: from 170 degrees to -170 it passes 180, not 0', () => {
  const at = (round: number): ViewNow => viewFrom([600, 0, 600], round, 30, 700, 35, 10, 3000, 600, 600);
  for (const [from, to, sign] of [
    [170, -170, 1],
    [-170, 170, -1],
    [-100, 100, -1],
    [10, 150, 1],
    [150, 10, -1],
    [180, -179, 1],
  ]) {
    let shown = at(from);
    const wanted = at(to);
    let turned = 0;
    let frames = 0;
    while (shown !== wanted) {
      const next = eased(shown, wanted, 1 / 60);
      const step = wrapDegrees(next.round - shown.round);
      assert.ok(step * sign >= -1e-9, `from ${from} to ${to}: a step of ${step} degrees the wrong way`);
      turned += step;
      shown = next;
      assert.ok(++frames < 400);
    }
    close(turned, wrapDegrees(to - from), 1e-6, `from ${from} to ${to}: the whole turn`);
    assert.ok(Math.abs(turned) <= 180);
  }
  // half a turn exactly: one of the two ways, all the way, without turning back
  let shown = at(0);
  const wanted = at(180);
  let last = 0;
  for (let frames = 0; shown !== wanted; frames++) {
    shown = eased(shown, wanted, 1 / 60);
    const gone = Math.abs(wrapDegrees(shown.round));
    assert.ok(gone >= last - 1e-9);
    last = gone;
    assert.ok(frames < 400);
  }
});

test('arrived means: within a fifth of a millimetre and a fiftieth of a degree; a robot that creeps is followed without a glide', () => {
  assert.equal(SETTLED_MM, 0.2);
  assert.equal(SETTLED_DEG, 0.02);
  const base = viewFrom([600, 45, 600], 20, 34, 680, 35, 20, 3000, 800, 600);
  const near = viewFrom([600.15, 45, 599.9], 20.015, 34.01, 680.1, 35, 20, 3000.5, 800, 600);
  assert.ok(!cameraMoving(base, near));
  assert.equal(eased(base, near, 1 / 60), near, 'so near that it is there');
  for (const far of [
    viewFrom([600.3, 45, 600], 20, 34, 680, 35, 20, 3000, 800, 600),
    viewFrom([600, 45, 600], 20.03, 34, 680, 35, 20, 3000, 800, 600),
    viewFrom([600, 45, 600], 20, 34.03, 680, 35, 20, 3000, 800, 600),
    viewFrom([600, 45, 600], 20, 34, 680.3, 35, 20, 3000, 800, 600),
    viewFrom([600, 45, 600], 20, 34, 680, 36, 20, 3000, 800, 600),
    viewFrom([600, 45, 600], -160, 34, 680, 35, 20, 3000, 800, 600),
  ])
    assert.ok(cameraMoving(base, far));
  // the same camera on a canvas of another size is not "moving": the new size is taken at once
  const resized = viewFrom([600, 45, 600], 20, 34, 680, 35, 20, 3000, 1000, 700);
  assert.ok(!cameraMoving(base, resized));
  assert.equal(eased(base, resized, 1 / 60), resized);
  // ... and a canvas that changed its size is never glided into, however far the new camera is: 'field' fitted to the enlarged stage is there at once
  const small = viewOf(startOf('field'), stageOf(1250, 45, 320, 320));
  const large = viewOf(startOf('field'), stageOf(1250, 45, 1400, 700));
  assert.ok(cameraMoving(small, large));
  assert.equal(eased(small, large, 1 / 60), large);
  assert.equal(eased(small, large, 0), large);
  // 359.99 degrees further round is the same place
  assert.ok(!cameraMoving(viewFrom([0, 0, 0], 179.995, 30, 500, 35, 10, 3000, 600, 600), viewFrom([0, 0, 0], -179.995, 30, 500, 35, 10, 3000, 600, 600)));
});

test("following a robot that drives and turns: the camera stays close behind it, and what is shown never lags more than the robot's own length", () => {
  // a robot that drives a quarter circle at 300 mm/s, seen at 60 frames a second
  const stage = (pose: Pose): StageNow => stageOf(1250, 45, 800, 600, pose, { robotConfig: WITH_CLAW });
  let pose: Pose = { x: 300, y: 1000, heading: 0 };
  let shown = viewOf(startOf('follow'), stage(pose));
  let most = 0;
  for (let frame = 0; frame < 300; frame++) {
    const speed = 300 / 60;
    pose = { x: pose.x + Math.sin(pose.heading) * speed, y: pose.y - Math.cos(pose.heading) * speed, heading: pose.heading + (90 * DEG) / 300 };
    const wanted = viewOf(startOf('follow'), stage(pose));
    shown = eased(shown, wanted, 1 / 60);
    const lag = Math.hypot(shown.target[0] - wanted.target[0], shown.target[2] - wanted.target[2]);
    most = Math.max(most, lag);
    // the robot stays in the picture all the way
    const pixel = pixelOf(shown, pose.x, pose.y, 45) as Vec2;
    assert.ok(pixel.x > 100 && pixel.x < 700 && pixel.y > 100 && pixel.y < 500, `frame ${frame}: the robot is at ${pixel.x}, ${pixel.y}`);
  }
  assert.ok(most > 10 && most < 100, `the camera was ${most} mm behind at most`);
  // the robot stops: the camera arrives
  const rest = viewOf(startOf('follow'), stage(pose));
  for (let frame = 0; frame < 180; frame++) shown = eased(shown, rest, 1 / 60);
  assert.equal(shown, rest);
});

// =============================================================================================
// Dragging
// =============================================================================================

test('dragging: pixels become degrees; the field goes with the hand, and the limits hold', () => {
  assert.deepEqual(dragChange(0, 0), { turn: 0, tilt: 0 });
  assert.deepEqual(dragChange(10, 0), { turn: -10 * DRAG_TURN_DEG_PER_PIXEL, tilt: 0 });
  assert.deepEqual(dragChange(0, 10), { turn: 0, tilt: 10 * DRAG_TILT_DEG_PER_PIXEL });
  assert.deepEqual(dragChange(-25, -40), { turn: 25 * DRAG_TURN_DEG_PER_PIXEL, tilt: -40 * DRAG_TILT_DEG_PER_PIXEL });
  assert.ok(DRAG_TURN_DEG_PER_PIXEL > 0.1 && DRAG_TURN_DEG_PER_PIXEL < 1 && DRAG_TILT_DEG_PER_PIXEL > 0.1 && DRAG_TILT_DEG_PER_PIXEL < 1);

  for (const mode of CAMERA_MODES) {
    const start = startOf(mode);
    assert.deepEqual(dragged(start, 0, 0), start);
    assert.deepEqual(dragged(start, 50, 10), { mode, turn: -50 * DRAG_TURN_DEG_PER_PIXEL, tilt: 10 * DRAG_TILT_DEG_PER_PIXEL, zoom: 1 });
    // many small movements are one large one
    let state = start;
    for (let k = 0; k < 40; k++) state = dragged(state, 2, 0.5);
    close(state.turn, dragged(start, 80, 20).turn, 1e-9, 'turn');
    close(state.tilt, dragged(start, 80, 20).tilt, 1e-9, 'tilt');
    // the limits
    assert.equal(tiltOf(dragged(start, 0, 5000)), lookOf(mode).tiltMax);
    assert.equal(tiltOf(dragged(start, 0, -5000)), lookOf(mode).tiltMin);
    const far = dragged(start, 12345, 0);
    assert.ok(far.turn > -180 && far.turn <= 180);

    // the field goes with the hand: a point of the floor between the viewer and the point looked at moves the way the pointer moved
    const stage = stageOf(1250, 45, 600, 600, POSES[3], { robotConfig: WITH_CLAW });
    const view = viewOf(start, stage);
    const near = floorAt(view, 300, 420) as Vec2;
    const sideways = viewOf(dragged(start, 40, 0), stage);
    const down = viewOf(dragged(start, 0, 40), stage);
    assert.ok((pixelOf(sideways, near.x, near.y) as Vec2).x > 300 + 1, `${mode}: dragged to the right, the near floor goes to the right`);
    assert.ok((pixelOf(viewOf(dragged(start, -40, 0), stage), near.x, near.y) as Vec2).x < 300 - 1, `${mode}: dragged to the left`);
    assert.ok(down.tilt > view.tilt && down.eye[1] > view.eye[1], `${mode}: dragged down, the camera goes up`);
    if (mode !== 'field') assert.ok((pixelOf(down, near.x, near.y) as Vec2).y > 420 + 1, `${mode}: dragged down, the near floor goes down`);
  }
});
