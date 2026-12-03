/**
 * The 3D view of the Drone simulator (design 7.1 to 7.4, lead decision D1): the field in
 * perspective, drawn by hand on a plain 2-D canvas - no 3D library.
 *
 *   camera  ->  view (makeView)  ->  display list (buildList)  ->  canvas (paintList)
 *
 * The pure part: two cameras (the pilot's eye in the pilot box, and a chase camera behind the
 * drone, kept inside the net), the projection, clipping at the near plane (Sutherland-Hodgman),
 * and the display list - everything to draw, ALREADY IN PAINTING ORDER, each item named by a key
 * ('floor', 'w3', 'guard-front' ...) so that the order is tested under Node. The painter only calls
 * the 2-D context's own API.
 *
 * WHY THE ORDER IS RIGHT. Nothing is ever under the floor, so the floor and what lies on it come
 * first, then the side walls of the net (everything inside the net is in front of them). Then
 * SLABS, far to near by |slab.y - eye.y|: every obstacle of this field lies in a plane y = const
 * (the back net, the window row, the rail, the front net), and two such planes on the same side of
 * the eye are always in that order, while two on opposite sides never cover each other. The drone
 * is painted in parts - its four guards and its body, each a slab of its own y - so it is right in
 * front of a frame, behind it, and half way through it.
 *
 * Bars (the frames, the rail, the front of the net) are tapered quads with round ends: their width
 * follows the distance at each end, so a long bar close to the chase camera is wide where it is
 * near and thin where it is far.
 *
 * Units: cm (x to the right, y away from the pilot, z up) in the field, pixels of the canvas on the
 * screen. The canvas is sized to its box x devicePixelRatio by the stage; the widths of lines are
 * given for a picture 960 pixels wide and grow with the picture.
 *
 * Plain TypeScript, no DOM: buildList runs under Node; paintList needs a CanvasRenderingContext2D.
 */
import { BALLS, WINDOWS } from '../../drone/field';
import { isFlying, type DroneState } from '../../drone/flight';
import { DRONE } from '../../drone/numbers';
import type { WindowLook } from '../../drone/referee';
import type { DroneSim } from '../../drone/sim';

// =============================================================================================
// Types, cameras and the projection
// =============================================================================================

export type V3 = readonly [number, number, number];
/** fovX: the horizontal field of view, degrees */
export interface Camera {
  eye: V3;
  target: V3;
  fovX: number;
}
export type CameraName = 'pilot' | 'chase';
/** The two cameras, in the order of the camera switch. */
export const CAMERA_NAMES: readonly CameraName[] = ['pilot', 'chase'];
/** A camera made ready for a picture of w x h pixels: f looks ahead, r to the right, u up. */
export interface View {
  w: number;
  h: number;
  focal: number;
  eye: V3;
  f: V3;
  r: V3;
  u: V3;
}

/** cm: nothing nearer to the eye than this is drawn (what is behind the eye is cut off). */
export const NEAR = 4;

// (read once: buildList runs on every frame - design 6.6)
const { NET, PILOT_EYE, FRAME_BAR, RAIL, HOLDER_TOP, HOLDER_HEIGHT, HOLDER_SIDE, BALL_DIAMETER, FALLEN_BALL_Y, START_PAD, HELIPAD, WINDOW_ROW_Y } = DRONE;
const R = DRONE.DRONE_RADIUS;
const H = DRONE.DRONE_HEIGHT / 2;
const BALL_RADIUS = BALL_DIAMETER / 2;
const STRIP_TOP = HOLDER_TOP - HOLDER_HEIGHT;
const RAD = Math.PI / 180;

/** The pilot view: the eye in the middle of the pilot box, 150 cm up, looking at the middle of the field. */
export const PILOT_CAMERA: Camera = Object.freeze({
  eye: Object.freeze([PILOT_EYE.x, PILOT_EYE.y, PILOT_EYE.z] as const),
  target: Object.freeze([PILOT_EYE.x, 220, 85] as const),
  fovX: 84,
});

/** The chase camera: this far behind the drone, this far above it, looking at a point this far ahead. */
const CHASE_BACK = 90;
const CHASE_UP = 35;
const CHASE_AHEAD = 60;
const CHASE_FOV = 80;
/** ... and never nearer to the net than this (so that no net is drawn over the whole picture). */
const CHASE_MARGIN = 5;

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Behind and above the drone, looking the way its front points; the eye stays inside the net. */
export function chaseCamera(d: { x: number; y: number; z: number; yaw: number }): Camera {
  const s = Math.sin(d.yaw * RAD);
  const c = Math.cos(d.yaw * RAD);
  return {
    eye: [
      clamp(d.x - CHASE_BACK * s, CHASE_MARGIN, NET.x - CHASE_MARGIN),
      clamp(d.y - CHASE_BACK * c, CHASE_MARGIN, NET.y - CHASE_MARGIN),
      clamp(d.z + CHASE_UP, CHASE_MARGIN, NET.z - CHASE_MARGIN),
    ],
    target: [d.x + CHASE_AHEAD * s, d.y + CHASE_AHEAD * c, d.z],
    fovX: CHASE_FOV,
  };
}

/** The camera of the switch, for the drone as it is now (the drone state, or the scene's drone). */
export function cameraFor(name: CameraName, d: Pick<DroneState, 'x' | 'y' | 'z' | 'yaw'>): Camera {
  return name === 'chase' ? chaseCamera(d) : PILOT_CAMERA;
}

const sub = (a: V3, b: V3): [number, number, number] => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): [number, number, number] => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
function norm(a: V3): [number, number, number] {
  const l = Math.hypot(a[0], a[1], a[2]);
  return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0];
}

export function makeView(camera: Camera, w: number, h: number): View {
  const f = norm(sub(camera.target, camera.eye));
  let r = norm(cross(f, [0, 0, 1]));
  // (looking straight down or up: any right will do - no camera of the screen does)
  if (r[0] === 0 && r[1] === 0 && r[2] === 0) r = [1, 0, 0];
  const u = cross(r, f);
  return { w, h, focal: w / 2 / Math.tan((camera.fovX * RAD) / 2), eye: camera.eye, f, r, u };
}

/** Camera space: [right, up, depth]. */
const toCam = (view: View, p: V3): [number, number, number] => {
  const d = sub(p, view.eye);
  return [dot(d, view.r), dot(d, view.u), dot(d, view.f)];
};
const toScreen = (view: View, c: V3): [number, number] => [view.w / 2 + (view.focal * c[0]) / c[2], view.h / 2 - (view.focal * c[1]) / c[2]];

/** Where a point is drawn, and how far ahead of the eye it is; null when it is nearer than NEAR (or behind the eye). */
export function project(view: View, p: V3): { x: number; y: number; depth: number } | null {
  const c = toCam(view, p);
  if (!(c[2] >= NEAR)) return null;
  const s = toScreen(view, c);
  return { x: s[0], y: s[1], depth: c[2] };
}

// =============================================================================================
// The display list
// =============================================================================================

/** One thing to draw, in pixels of the canvas. `key` says what it is (design 7.1). */
export type Item =
  | { kind: 'poly'; pts: Array<[number, number]>; fill?: string; stroke?: string; width?: number; key: string }
  /** a tapered quad from a to b, wa wide at a and wb at b, with round ends */
  | { kind: 'bar'; a: [number, number]; b: [number, number]; wa: number; wb: number; color: string; key: string }
  | { kind: 'line'; a: [number, number]; b: [number, number]; width: number; color: string; dash?: boolean; key: string }
  | { kind: 'disc'; c: [number, number]; r: number; color: string; shade?: boolean; key: string }
  | { kind: 'text'; at: [number, number]; size: number; text: string; color: string; key: string };

/** What the picture shows: the drone (its centre), the balls that have fallen, and how each window looks. */
export interface SceneState {
  drone: { x: number; y: number; z: number; yaw: number; flying: boolean };
  /** index = BALLS index */
  fallen: boolean[];
  /** window 1 to 4 */
  windows: WindowLook[];
}

/** The scene of a run as it is now. */
export function sceneOf(sim: Pick<DroneSim, 'world' | 'windowLooks'>): SceneState {
  const d = sim.world.drone;
  return {
    drone: { x: d.x, y: d.y, z: d.z, yaw: d.yaw, flying: isFlying(d) },
    fallen: sim.world.balls.map((ball) => ball.fallen),
    windows: sim.windowLooks(),
  };
}

/** The colours of the picture (design 7.3: the site's palette, src/app/globals.css, and Tailwind's). */
export const SCENE_COLOURS = Object.freeze({
  skyTop: '#121a2e', // ink-800
  skyBottom: '#1c2743', // ink-700
  floor: '#adb9ce', // ink-300
  floorGrid: 'rgba(255,255,255,0.35)',
  net: 'rgba(233,237,244,0.30)', // ink-100
  netFront: 'rgba(233,237,244,0.55)',
  startPad: '#16a34a', // green-600
  padEdge: '#ffffff',
  helipad: '#0084c2', // brand-600
  helipadH: '#ffffff',
  frameIdle: Object.freeze({ outer: '#065881', inner: '#2cc4ff' }), // brand-800 / brand-400
  frameInside: Object.freeze({ outer: '#b45309', inner: '#fbbf24' }), // amber-700 / amber-400
  frameScored: Object.freeze({ outer: '#047857', inner: '#34d399' }), // emerald-700 / emerald-400
  frameClosed: Object.freeze({ outer: '#334155', inner: '#94a3b8' }), // slate-700 / slate-400
  label: '#ffffff',
  labelScored: '#6ee7b7', // emerald-300
  shadow: 'rgba(10,16,32,0.28)', // ink-900
  droneShadow: 'rgba(10,16,32,0.45)',
  dropDark: 'rgba(10,16,32,0.6)',
  dropLight: '#ffffff',
  railStrip: '#a16207', // amber-700
  railLeg: '#cbd5e1', // slate-300
  holder: '#e2e8f0', // slate-200
  red: '#dc2626', // red-600
  blue: '#2563eb', // blue-600
  ballShine: 'rgba(255,255,255,0.55)',
  body: '#f8fafc', // slate-50
  bodyEdge: '#0a1020', // ink-900
  guardFront: '#f97316', // orange-500
  guardRear: '#e9edf4', // ink-100
  guardFlying: 'rgba(241,245,249,0.45)',
  guardLanded: 'rgba(241,245,249,0.15)',
});

/** The two colours of a frame (the outer bar and its lighter core) for each look of a window. */
export const FRAME_COLOURS: Readonly<Record<WindowLook, { readonly outer: string; readonly inner: string }>> = Object.freeze({
  idle: SCENE_COLOURS.frameIdle,
  inside: SCENE_COLOURS.frameInside,
  scored: SCENE_COLOURS.frameScored,
  closed: SCENE_COLOURS.frameClosed,
});

/** The sign after the number of a window that scored (colour is never the only cue: design 6.8). */
export const SCORED_MARK = '✓';
/** The number of a window as the picture writes it: "3", or "3 ✓" when it scored. */
export const windowLabel = (n: number, look: WindowLook): string => (look === 'scored' ? `${n} ${SCORED_MARK}` : String(n));

/** The width of a picture the line widths are given for: a picture twice as wide gets lines twice as wide. */
const BASE_WIDTH = 960;
/** The inner core of a frame's bar, as a share of its width. */
const FRAME_CORE = 0.55;
/** The guards: rings of this radius, this far along and across the drone from its centre, drawn as polygons of 12 sides. */
const GUARD_RADIUS = 4.25;
const GUARD_OFFSET = 4.75;
const GUARD_SIDES = 12;
/** The body: a rectangle this long and this wide, this far above the centre. */
const BODY_LENGTH = 10;
const BODY_WIDTH = 4.4;
const BODY_UP = 1.2;
/** The drone's shadow: a polygon of 16 sides, its radius the drone's. */
const SHADOW_SIDES = 16;
/** The number of a window stands this far above the centre line of its top bar, and is this tall. */
const LABEL_UP = 14;
const LABEL_SIZE = 16;
/** The H of the helipad, as three rectangles [x0, y0, x1, y1] in cm from the helipad's centre: two legs and a bar across. */
export const HELIPAD_H: ReadonlyArray<readonly [number, number, number, number]> = Object.freeze([
  Object.freeze([-17, -18, -11, 18] as const),
  Object.freeze([11, -18, 17, 18] as const),
  Object.freeze([-11, -3, 11, 3] as const),
]);
/** The grids of the floor and of the net: a line every 50 cm. */
const GRID = 50;
/** cm: the thickness of a line of the floor's grid, of the net, and of the front of the net. */
const GRID_THICK = 1;
const NET_THICK = 0.6;
const NET_FRONT_THICK = 1.5;
/** the guards' rims, cm */
const GUARD_RIM = 1.1;

/**
 * Everything to draw, in the order of painting (design 7.2): the floor layer, the side walls of the
 * net, then the slabs far to near.
 */
export function buildList(view: View, scene: SceneState): Item[] {
  const C = SCENE_COLOURS;
  const px = Math.max(1, view.w / BASE_WIDTH);
  const list: Item[] = [];
  const add = (item: Item | null): void => {
    if (item) list.push(item);
  };

  /** A flat polygon, cut at the near plane (Sutherland-Hodgman). */
  const poly = (pts: readonly V3[], style: { fill?: string; stroke?: string; width?: number }, key: string): Item | null => {
    const cam = pts.map((p) => toCam(view, p));
    const out: Array<[number, number, number]> = [];
    for (let i = 0; i < cam.length; i++) {
      const a = cam[i];
      const b = cam[(i + 1) % cam.length];
      const inA = a[2] >= NEAR;
      const inB = b[2] >= NEAR;
      if (inA) out.push(a);
      if (inA !== inB) {
        const t = (NEAR - a[2]) / (b[2] - a[2]);
        out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR]);
      }
    }
    if (out.length < 3) return null;
    return { kind: 'poly', pts: out.map((c) => toScreen(view, c)), ...style, key };
  };
  /** The part of a segment in front of the near plane, in camera space; null when none is. */
  const clipped = (p: V3, q: V3): [[number, number, number], [number, number, number]] | null => {
    let a = toCam(view, p);
    let b = toCam(view, q);
    if (a[2] < NEAR && b[2] < NEAR) return null;
    if (a[2] < NEAR) {
      const t = (NEAR - a[2]) / (b[2] - a[2]);
      a = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, NEAR];
    } else if (b[2] < NEAR) {
      const t = (NEAR - b[2]) / (a[2] - b[2]);
      b = [b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t, NEAR];
    }
    return [a, b];
  };
  /** A round bar `thick` cm across: a quad as wide as the bar looks at each end (at least 1 pixel, at most `most`). */
  const bar = (p: V3, q: V3, thick: number, color: string, key: string, most = Infinity): Item | null => {
    const seg = clipped(p, q);
    if (!seg) return null;
    const [a, b] = seg;
    const width = (depth: number): number => Math.min(most, Math.max(px, (thick * view.focal) / depth));
    return { kind: 'bar', a: toScreen(view, a), b: toScreen(view, b), wa: width(a[2]), wb: width(b[2]), color, key };
  };
  /** A thin line `thick` cm across, as wide as it looks half way (1 to 2.5 pixels of a 960-pixel picture). */
  const line = (p: V3, q: V3, thick: number, color: string, key: string): Item | null => {
    const seg = clipped(p, q);
    if (!seg) return null;
    const [a, b] = seg;
    const width = clamp((2 * thick * view.focal) / (a[2] + b[2]), px, 2.5 * px);
    return { kind: 'line', a: toScreen(view, a), b: toScreen(view, b), width, color, key };
  };
  /** A line of a fixed width in pixels (of a 960-pixel picture). */
  const fixedLine = (p: V3, q: V3, width: number, color: string, key: string, dash = false): Item | null => {
    const seg = clipped(p, q);
    if (!seg) return null;
    return { kind: 'line', a: toScreen(view, seg[0]), b: toScreen(view, seg[1]), width: width * px, color, key, ...(dash ? { dash: true } : {}) };
  };
  const ball = (p: V3, color: string, key: string): Item | null => {
    const s = project(view, p);
    return s ? { kind: 'disc', c: [s.x, s.y], r: Math.max(1.5 * px, (BALL_RADIUS * view.focal) / s.depth), color, shade: true, key } : null;
  };
  const rect = (x0: number, y0: number, x1: number, y1: number, z: number): V3[] => [
    [x0, y0, z],
    [x1, y0, z],
    [x1, y1, z],
    [x0, y1, z],
  ];
  const ring = (cx: number, cy: number, z: number, r: number, n: number): V3[] =>
    Array.from({ length: n }, (_, i): V3 => [cx + r * Math.cos((i * 2 * Math.PI) / n), cy + r * Math.sin((i * 2 * Math.PI) / n), z]);

  // ---- 1. the floor and what lies on it (nothing is ever under the floor)
  add(poly(rect(0, 0, NET.x, NET.y, 0), { fill: C.floor }, 'floor'));
  for (let x = 0; x <= NET.x; x += GRID) add(line([x, 0, 0], [x, NET.y, 0], GRID_THICK, C.floorGrid, 'grid'));
  for (let y = 0; y <= NET.y; y += GRID) add(line([0, y, 0], [NET.x, y, 0], GRID_THICK, C.floorGrid, 'grid'));
  const pad = (c: { x: number; y: number; size: number }, fill: string, key: string): void => {
    const h = c.size / 2;
    add(poly(rect(c.x - h, c.y - h, c.x + h, c.y + h, 0), { fill, stroke: C.padEdge, width: 2 * px }, key));
  };
  pad(START_PAD, C.startPad, 'start');
  pad(HELIPAD, C.helipad, 'helipad');
  for (const [x0, y0, x1, y1] of HELIPAD_H) add(poly(rect(HELIPAD.x + x0, HELIPAD.y + y0, HELIPAD.x + x1, HELIPAD.y + y1, 0), { fill: C.helipadH }, 'H'));
  // shadows, straight down (the light of a hall): a stripe under each frame and under the rail
  for (const w of WINDOWS) {
    const half = w.opening / 2 + FRAME_BAR;
    add(poly(rect(w.x - half, WINDOW_ROW_Y - FRAME_BAR / 2, w.x + half, WINDOW_ROW_Y + FRAME_BAR / 2, 0), { fill: C.shadow }, 'shadow'));
  }
  add(poly(rect(RAIL.x0, RAIL.y - RAIL.strip / 2, RAIL.x1, RAIL.y + RAIL.strip / 2, 0), { fill: C.shadow }, 'shadow'));
  const d = scene.drone;
  add(poly(ring(d.x, d.y, 0, R, SHADOW_SIDES), { fill: C.droneShadow }, 'drone-shadow'));

  // ---- 2. the side walls of the net (x 0 and x 600): everything inside the net is in front of them
  for (const x of [0, NET.x]) {
    for (let y = 0; y <= NET.y; y += GRID) add(line([x, y, 0], [x, y, NET.z], NET_THICK, C.net, 'net-side'));
    for (let z = GRID; z <= NET.z; z += GRID) add(line([x, 0, z], [x, NET.y, z], NET_THICK, C.net, 'net-side'));
  }

  // ---- 3. the slabs, far to near
  interface Slab {
    y: number;
    items: Item[];
  }
  const slabs: Slab[] = [];
  const slab = (y: number, items: ReadonlyArray<Item | null>): void => {
    const kept = items.filter((item): item is Item => item !== null);
    if (kept.length > 0) slabs.push({ y, items: kept });
  };

  // the back net (y 400): a line every 50 cm, and its top edge
  const back: Array<Item | null> = [];
  for (let x = 0; x <= NET.x; x += GRID) back.push(line([x, NET.y, 0], [x, NET.y, NET.z], NET_THICK, C.net, 'net-back'));
  for (let z = GRID; z <= NET.z; z += GRID) back.push(line([0, NET.y, z], [NET.x, NET.y, z], NET_THICK, C.net, 'net-back'));
  slab(NET.y, back);

  // the window row: the windows far to near across the row (seen from the side, the nearer one is painted later)
  const row: Array<Item | null> = [];
  const order = [...WINDOWS].sort((a, b) => Math.abs(b.x - view.eye[0]) - Math.abs(a.x - view.eye[0]));
  for (const w of order) {
    const look = scene.windows[w.n - 1] ?? 'idle';
    const colours = FRAME_COLOURS[look];
    // the centre lines of the four bars: the sides run down to the floor
    const side = w.opening / 2 + FRAME_BAR / 2;
    const top = w.top + FRAME_BAR / 2;
    const bottom = w.bottom - FRAME_BAR / 2;
    const key = `w${w.n}`;
    for (const [color, thick] of [
      [colours.outer, FRAME_BAR],
      [colours.inner, FRAME_BAR * FRAME_CORE],
    ] as const) {
      row.push(bar([w.x - side, WINDOW_ROW_Y, FRAME_BAR / 2], [w.x - side, WINDOW_ROW_Y, top], thick, color, key));
      row.push(bar([w.x + side, WINDOW_ROW_Y, FRAME_BAR / 2], [w.x + side, WINDOW_ROW_Y, top], thick, color, key));
      row.push(bar([w.x - side, WINDOW_ROW_Y, bottom], [w.x + side, WINDOW_ROW_Y, bottom], thick, color, key));
      row.push(bar([w.x - side, WINDOW_ROW_Y, top], [w.x + side, WINDOW_ROW_Y, top], thick, color, key));
    }
    const at = project(view, [w.x, WINDOW_ROW_Y, top + LABEL_UP]);
    if (at) {
      const color = look === 'scored' ? C.labelScored : look === 'closed' ? C.frameClosed.inner : C.label;
      row.push({ kind: 'text', at: [at.x, at.y], size: Math.max(10 * px, (LABEL_SIZE * view.focal) / at.depth), text: windowLabel(w.n, look), color, key: `${key}-label` });
    }
  }
  slab(WINDOW_ROW_Y, row);

  // the rail (y 150): its legs, its strip, the holders, and the balls still on them
  const stripZ = STRIP_TOP - RAIL.strip / 2;
  const rail: Array<Item | null> = [
    bar([RAIL.x0 + RAIL.leg / 2, RAIL.y, RAIL.leg / 2], [RAIL.x0 + RAIL.leg / 2, RAIL.y, stripZ], RAIL.leg, C.railLeg, 'rail'),
    bar([RAIL.x1 - RAIL.leg / 2, RAIL.y, RAIL.leg / 2], [RAIL.x1 - RAIL.leg / 2, RAIL.y, stripZ], RAIL.leg, C.railLeg, 'rail'),
    bar([RAIL.x0 + RAIL.strip / 2, RAIL.y, stripZ], [RAIL.x1 - RAIL.strip / 2, RAIL.y, stripZ], RAIL.strip, C.railStrip, 'rail'),
  ];
  for (const b of BALLS) {
    rail.push(bar([b.x, b.y, STRIP_TOP + HOLDER_SIDE / 2], [b.x, b.y, HOLDER_TOP - HOLDER_SIDE / 2], HOLDER_SIDE, C.holder, 'holder'));
  }
  for (const b of BALLS) if (!scene.fallen[b.index]) rail.push(ball([b.x, b.y, b.z], b.colour === 'red' ? C.red : C.blue, `ball${b.index}`));
  slab(RAIL.y, rail);

  // each fallen ball, on the floor in front of the rail
  for (const b of BALLS) {
    if (scene.fallen[b.index]) slab(FALLEN_BALL_Y, [ball([b.x, FALLEN_BALL_Y, BALL_RADIUS], b.colour === 'red' ? C.red : C.blue, `ball${b.index}`)]);
  }

  // the drone, in parts: each part in the slab order by its own y
  const sin = Math.sin(d.yaw * RAD);
  const cos = Math.cos(d.yaw * RAD);
  /** a point of the drone: `fw` cm forward, `rt` cm to its right, `up` cm above its centre */
  const at = (fw: number, rt: number, up = 0): V3 => [d.x + fw * sin + rt * cos, d.y + fw * cos - rt * sin, d.z + up];
  const underside = d.z - H;
  if (underside > 0.5) {
    slab(d.y, [
      fixedLine([d.x, d.y, 0], [d.x, d.y, underside], 2.5, C.dropDark, 'drop'),
      fixedLine([d.x, d.y, 0], [d.x, d.y, underside], 1, C.dropLight, 'drop', true),
    ]);
  }
  // (front guards first: on equal y - the chase camera looking along x - the front ones are the farther)
  for (const [fw, rt] of [
    [GUARD_OFFSET, -GUARD_OFFSET],
    [GUARD_OFFSET, GUARD_OFFSET],
    [-GUARD_OFFSET, -GUARD_OFFSET],
    [-GUARD_OFFSET, GUARD_OFFSET],
  ] as const) {
    const centre = at(fw, rt);
    const rim = Array.from({ length: GUARD_SIDES }, (_, i): V3 => at(fw + GUARD_RADIUS * Math.cos((i * 2 * Math.PI) / GUARD_SIDES), rt + GUARD_RADIUS * Math.sin((i * 2 * Math.PI) / GUARD_SIDES)));
    const depth = Math.max(NEAR, dot(sub(centre, view.eye), view.f));
    const front = fw > 0;
    slab(centre[1], [
      poly(
        rim,
        { fill: d.flying ? C.guardFlying : C.guardLanded, stroke: front ? C.guardFront : C.guardRear, width: Math.max(px, (GUARD_RIM * view.focal) / depth) },
        front ? 'guard-front' : 'guard-rear',
      ),
    ]);
  }
  const l = BODY_LENGTH / 2;
  const wd = BODY_WIDTH / 2;
  slab(d.y, [poly([at(l, -wd, BODY_UP), at(l, wd, BODY_UP), at(-l, wd, BODY_UP), at(-l, -wd, BODY_UP)], { fill: C.body, stroke: C.bodyEdge, width: px }, 'body')]);

  // the front of the net (y 0): its two posts, its top edge and its bottom edge
  const most = 3 * px;
  slab(0, [
    bar([0, 0, 0], [0, 0, NET.z], NET_FRONT_THICK, C.netFront, 'net-front', most),
    bar([NET.x, 0, 0], [NET.x, 0, NET.z], NET_FRONT_THICK, C.netFront, 'net-front', most),
    bar([0, 0, NET.z], [NET.x, 0, NET.z], NET_FRONT_THICK, C.netFront, 'net-front', most),
    bar([0, 0, 0], [NET.x, 0, 0], NET_FRONT_THICK, C.netFront, 'net-front', most),
  ]);

  // (a stable sort: on equal distance the slabs keep the order above)
  const eyeY = view.eye[1];
  slabs.sort((a, b) => Math.abs(b.y - eyeY) - Math.abs(a.y - eyeY));
  for (const s of slabs) for (const item of s.items) list.push(item);
  return list;
}

// =============================================================================================
// The painter
// =============================================================================================

/** Paint the sky, then every item of the list in its order. */
export function paintList(ctx: CanvasRenderingContext2D, view: View, list: readonly Item[]): void {
  const px = Math.max(1, view.w / BASE_WIDTH);
  const sky = ctx.createLinearGradient(0, 0, 0, view.h);
  sky.addColorStop(0, SCENE_COLOURS.skyTop);
  sky.addColorStop(1, SCENE_COLOURS.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, view.w, view.h);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const item of list) {
    switch (item.kind) {
      case 'poly': {
        ctx.beginPath();
        item.pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p[0], p[1]) : ctx.lineTo(p[0], p[1])));
        ctx.closePath();
        if (item.fill) {
          ctx.fillStyle = item.fill;
          ctx.fill();
        }
        if (item.stroke) {
          ctx.strokeStyle = item.stroke;
          ctx.lineWidth = item.width ?? 1;
          ctx.stroke();
        }
        break;
      }
      case 'bar': {
        // one outline: along one side, round the far end, back along the other side, round the near end
        const dx = item.b[0] - item.a[0];
        const dy = item.b[1] - item.a[1];
        const len = Math.hypot(dx, dy);
        const ha = item.wa / 2;
        const hb = item.wb / 2;
        ctx.beginPath();
        if (len < 1e-6) {
          ctx.arc(item.a[0], item.a[1], Math.max(ha, hb), 0, 2 * Math.PI);
        } else {
          const nx = -dy / len;
          const ny = dx / len;
          const angle = Math.atan2(ny, nx);
          ctx.moveTo(item.a[0] + nx * ha, item.a[1] + ny * ha);
          ctx.lineTo(item.b[0] + nx * hb, item.b[1] + ny * hb);
          ctx.arc(item.b[0], item.b[1], hb, angle, angle + Math.PI, true);
          ctx.lineTo(item.a[0] - nx * ha, item.a[1] - ny * ha);
          ctx.arc(item.a[0], item.a[1], ha, angle + Math.PI, angle, true);
        }
        ctx.closePath();
        ctx.fillStyle = item.color;
        ctx.fill();
        break;
      }
      case 'line':
        ctx.beginPath();
        ctx.moveTo(item.a[0], item.a[1]);
        ctx.lineTo(item.b[0], item.b[1]);
        ctx.strokeStyle = item.color;
        ctx.lineWidth = item.width;
        ctx.setLineDash(item.dash ? [4 * px, 4 * px] : []);
        ctx.stroke();
        ctx.setLineDash([]);
        break;
      case 'disc':
        ctx.beginPath();
        ctx.arc(item.c[0], item.c[1], item.r, 0, 2 * Math.PI);
        ctx.fillStyle = item.color;
        ctx.fill();
        if (item.shade && item.r > 3 * px) {
          ctx.beginPath();
          ctx.arc(item.c[0] - item.r * 0.3, item.c[1] - item.r * 0.35, item.r * 0.3, 0, 2 * Math.PI);
          ctx.fillStyle = SCENE_COLOURS.ballShine;
          ctx.fill();
        }
        break;
      case 'text':
        ctx.font = `700 ${Math.round(item.size)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = item.color;
        ctx.fillText(item.text, item.at[0], item.at[1]);
        break;
    }
  }
}
