/**
 * The two touch pads of the Drone simulator (design 4.3, 6.5), as numbers: where a knob is, as a
 * stick value; the two pads as the drone's four sticks (mode 2); and touch and keys together.
 *
 *   left pad:  across = turn (yaw),        up and down = climb and sink (throttle)
 *   right pad: across = sideways (roll),   up and down = forward and back (pitch)
 *
 * The pads are shaped as the flight model shapes touch sticks (../../drone/flight.ts
 * shapeTouchSticks: a dead zone, then a curve - half a stick gives 35 %); the keys are not
 * (../drone/keys.ts). ./Sticks.tsx draws the pads.
 *
 * Plain TypeScript (no DOM, no React), so the tests read it under Node.
 */
import { shapeTouchSticks, type Sticks } from '../../drone/flight';

/** A number of -1..1 that is never -0 (and 0 for anything that is not a number). */
const clean = (v: number): number => (Number.isFinite(v) && v !== 0 ? v : 0);

/**
 * The knob of a pad, `dx` right and `dy` DOWN of the pad's middle (pixels, as a pointer gives them),
 * as a stick: x to the right, y UP, each -1..1, the whole value kept inside the unit circle.
 * `radius`: how far the knob can go (pixels).
 */
export function knobToStick(dx: number, dy: number, radius: number): { x: number; y: number } {
  if (!(radius > 0) || !Number.isFinite(dx) || !Number.isFinite(dy)) return { x: 0, y: 0 };
  let x = dx / radius;
  let y = -dy / radius;
  const m = Math.hypot(x, y);
  if (m > 1) {
    x /= m;
    y /= m;
  }
  return { x: clean(x), y: clean(y) };
}

/** The two pads as the drone's sticks, shaped (mode 2: the left pad climbs and turns, the right pad flies). */
export function padSticks(left: { x: number; y: number }, right: { x: number; y: number }): Sticks {
  const shaped = shapeTouchSticks({ throttle: left.y, yaw: left.x, pitch: right.y, roll: right.x });
  return { throttle: clean(shaped.throttle), yaw: clean(shaped.yaw), pitch: clean(shaped.pitch), roll: clean(shaped.roll) };
}

/** Two sets of sticks together (the pads and the keys): added axis by axis, each kept within -1..1. */
export function addSticks(a: Sticks, b: Sticks): Sticks {
  const axis = (p: number, q: number): number => clean(Math.max(-1, Math.min(1, clean(p) + clean(q))));
  return { throttle: axis(a.throttle, b.throttle), yaw: axis(a.yaw, b.yaw), pitch: axis(a.pitch, b.pitch), roll: axis(a.roll, b.roll) };
}
