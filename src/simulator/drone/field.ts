/**
 * The Drone simulator: the field in numbers, worked out from the one table (./numbers.ts).
 *
 *   WINDOWS      the four windows: centre x, opening, bottom and top edge, centre height, points
 *   BALLS        the six balls on their holders, with their colours
 *   OBSTACLES    everything solid, as 25 boxes with their sides along the axes: per window its
 *                bottom bar, top bar and two sides (the sides run down to the floor: they are its
 *                legs as well), then the rail's strip and two legs, then the six holders
 *   START_POSE   where the drone stands at Go and after every restart: the middle of the start pad,
 *                its nose away from the pilot
 *
 * Positions are those of the rules' figures (cm; x to the right, y away from the pilot, z up). The
 * frames' foam bars, the rail's strip and legs, the holders and the seat of a ball are the
 * simulator's own sizes (numbers.ts, ASSUMPTION).
 *
 * The drone is a round body (an upright cylinder, DRONE_RADIUS 9, DRONE_HEIGHT 5): planOverlap() is
 * the plan test of its collision with a box (flight.ts), and the landing finds what it rests on
 * with the same test.
 *
 * Plain TypeScript, no DOM.
 */
import { DRONE, type BallColour, type WindowNumber } from './numbers';

/** The name of an obstacle: a bar of a window, a part of the ball rail, or a holder (1 to 6 from the left). */
export type BoxName =
  | `w${WindowNumber}-${'bottom' | 'top' | 'left' | 'right'}`
  | 'rail-strip'
  | 'rail-leg-left'
  | 'rail-leg-right'
  | `holder-${1 | 2 | 3 | 4 | 5 | 6}`;

/** A solid box with its sides along the axes, cm. */
export interface Box {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  what: BoxName;
}

export interface WindowSpec {
  n: WindowNumber;
  /** x of the middle of the opening */
  x: number;
  /** width and height of the opening, between the foam */
  opening: number;
  /** height of the bottom edge of the opening (the top of the bottom bar) */
  bottom: number;
  /** height of the top edge of the opening (the underside of the top bar) */
  top: number;
  /** height of the middle of the opening */
  centre: number;
  points: number;
}

export interface BallSpec {
  /** 0 to 5 from the left as the pilot sees them (the index of DroneWorld.balls) */
  index: number;
  x: number;
  y: number;
  /** height of the middle of the ball */
  z: number;
  colour: BallColour;
}

const R = DRONE.DRONE_RADIUS;
const BAR = DRONE.FRAME_BAR;

export const WINDOWS: readonly WindowSpec[] = DRONE.WINDOWS.map((w) =>
  Object.freeze({
    n: w.n,
    x: w.x,
    opening: w.opening,
    bottom: w.bottom,
    top: w.bottom + w.opening,
    centre: w.bottom + w.opening / 2,
    points: w.points,
  }),
);

export const BALLS: readonly BallSpec[] = DRONE.HOLDERS_X.map((x, index) =>
  Object.freeze({
    index,
    x,
    y: DRONE.RAIL.y,
    z: DRONE.HOLDER_TOP + DRONE.BALL_SEAT,
    colour: DRONE.BALL_COLOURS[index],
  }),
);

/** Everything solid (balls are not: a ball the drone touches falls, see flight.ts). */
export const OBSTACLES: readonly Box[] = ((): Box[] => {
  const boxes: Box[] = [];
  // the frames: their thickness is the foam bar, around the row's line
  const y0 = DRONE.WINDOW_ROW_Y - BAR / 2;
  const y1 = DRONE.WINDOW_ROW_Y + BAR / 2;
  for (const w of WINDOWS) {
    const half = w.opening / 2;
    // the bottom and top bars run over the whole width of the frame; between the foam the opening is w.opening
    boxes.push({ x0: w.x - half - BAR, x1: w.x + half + BAR, y0, y1, z0: w.bottom - BAR, z1: w.bottom, what: `w${w.n}-bottom` });
    boxes.push({ x0: w.x - half - BAR, x1: w.x + half + BAR, y0, y1, z0: w.top, z1: w.top + BAR, what: `w${w.n}-top` });
    // the two sides run down to the floor: they are the legs of the frame as well
    boxes.push({ x0: w.x - half - BAR, x1: w.x - half, y0, y1, z0: 0, z1: w.top + BAR, what: `w${w.n}-left` });
    boxes.push({ x0: w.x + half, x1: w.x + half + BAR, y0, y1, z0: 0, z1: w.top + BAR, what: `w${w.n}-right` });
  }
  // the ball rail: a strip on two legs, the holders standing on the strip
  const rail = DRONE.RAIL;
  const stripTop = DRONE.HOLDER_TOP - DRONE.HOLDER_HEIGHT;
  const ry0 = rail.y - rail.strip / 2;
  const ry1 = rail.y + rail.strip / 2;
  boxes.push({ x0: rail.x0, x1: rail.x1, y0: ry0, y1: ry1, z0: stripTop - rail.strip, z1: stripTop, what: 'rail-strip' });
  boxes.push({ x0: rail.x0, x1: rail.x0 + rail.leg, y0: ry0, y1: ry1, z0: 0, z1: stripTop, what: 'rail-leg-left' });
  boxes.push({ x0: rail.x1 - rail.leg, x1: rail.x1, y0: ry0, y1: ry1, z0: 0, z1: stripTop, what: 'rail-leg-right' });
  const side = DRONE.HOLDER_SIDE / 2;
  DRONE.HOLDERS_X.forEach((x, i) => {
    boxes.push({
      x0: x - side,
      x1: x + side,
      y0: rail.y - side,
      y1: rail.y + side,
      z0: stripTop,
      z1: DRONE.HOLDER_TOP,
      what: `holder-${(i + 1) as 1 | 2 | 3 | 4 | 5 | 6}`,
    });
  });
  return boxes.map((box) => Object.freeze(box));
})();

/** The centre z of the drone when it stands on the floor (its underside at 0). */
export const REST_Z = DRONE.DRONE_HEIGHT / 2;

/** Where the drone stands at Go and after a restart: the middle of the start pad, its nose away from the pilot. */
export const START_POSE: { x: number; y: number; yaw: number } = Object.freeze({ x: DRONE.START_PAD.x, y: DRONE.START_PAD.y, yaw: 0 });

/** The drone's round body (seen from above) is completely inside a square pad (its edge may touch the pad's edge). */
export function bodyInside(pad: { x: number; y: number; size: number }, x: number, y: number): boolean {
  return Math.abs(x - pad.x) + R <= pad.size / 2 && Math.abs(y - pad.y) + R <= pad.size / 2;
}

/** The whole body is on the start pad (the take-off points: rules §6, "completely inside it"). */
export function onStartPad(x: number, y: number): boolean {
  return bodyInside(DRONE.START_PAD, x, y);
}

/** The whole body is on the helipad (the landing points, D9): its centre within 26 cm of the helipad's centre on both axes. */
export function onHelipad(x: number, y: number): boolean {
  return bodyInside(DRONE.HELIPAD, x, y);
}

/**
 * The drone's circle overlaps the box, seen from above: the nearest point of the box is nearer to
 * the drone's centre than its radius (strictly). It is exactly the plan test of the collision
 * (flight.ts), so a box that has just pushed the drone up is always found under it.
 */
export function planOverlap(box: Box, x: number, y: number): boolean {
  const qx = Math.max(box.x0, Math.min(box.x1, x));
  const qy = Math.max(box.y0, Math.min(box.y1, y));
  return Math.hypot(x - qx, y - qy) < R;
}
