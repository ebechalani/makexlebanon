/**
 * The touch pads of the Drone simulator as numbers (./sticks.ts, design 4.3 and 6.5): where a knob
 * is gives a stick value (kept inside the unit circle, y up), the two pads give the drone's four
 * sticks in mode 2, shaped as the flight model shapes touch sticks, and the pads and the keys add
 * up, each axis within -1..1.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_STICKS, shapeTouchSticks, stickCurve, wantedFromSticks, createWorld } from '../../drone/flight';
import { DRONE } from '../../drone/numbers';
import { keySticks } from './keys';
import { addSticks, knobToStick, padSticks } from './sticks';

const near = (a: number, b: number, eps = 1e-9): boolean => Math.abs(a - b) < eps;

test('a knob as a stick value: right is +x, UP is +y (the pointer\'s y grows downwards), kept inside the unit circle', () => {
  const r = 40;
  assert.deepEqual(knobToStick(0, 0, r), { x: 0, y: 0 });
  assert.deepEqual(knobToStick(r, 0, r), { x: 1, y: 0 });
  assert.deepEqual(knobToStick(-r, 0, r), { x: -1, y: 0 });
  assert.deepEqual(knobToStick(0, -r, r), { x: 0, y: 1 }, 'the knob pushed up the screen: forward, or climb');
  assert.deepEqual(knobToStick(0, r, r), { x: 0, y: -1 });
  assert.deepEqual(knobToStick(r / 2, -r / 4, r), { x: 0.5, y: 0.25 });
  // further than the radius: on the circle, in the same direction
  const out = knobToStick(3 * r, -4 * r, r);
  assert.ok(near(out.x, 0.6) && near(out.y, 0.8), JSON.stringify(out));
  const diagonal = knobToStick(r, r, r);
  assert.ok(near(Math.hypot(diagonal.x, diagonal.y), 1) && near(diagonal.x, Math.SQRT1_2) && near(diagonal.y, -Math.SQRT1_2));
  // nothing sensible in: nothing out (and never -0)
  for (const [dx, dy, radius] of [[5, 5, 0], [5, 5, -1], [Number.NaN, 0, r], [0, Number.POSITIVE_INFINITY, r]]) assert.deepEqual(knobToStick(dx, dy, radius), { x: 0, y: 0 });
  assert.ok(Object.is(knobToStick(0, 0, r).y, 0) && Object.is(knobToStick(-0, 0, r).x, 0));
});

test('the two pads as the drone\'s sticks (mode 2): left = turn and up/down, right = sideways and forward/back, shaped as touch sticks', () => {
  // the left pad up: climb at full stick; across: turn
  assert.deepEqual(padSticks({ x: 0, y: 1 }, { x: 0, y: 0 }), { ...NO_STICKS, throttle: 1 });
  assert.deepEqual(padSticks({ x: -1, y: 0 }, { x: 0, y: 0 }), { ...NO_STICKS, yaw: -1 });
  // the right pad up: forward; across: sideways
  assert.deepEqual(padSticks({ x: 0, y: 0 }, { x: 0, y: 1 }), { ...NO_STICKS, pitch: 1 });
  assert.deepEqual(padSticks({ x: 0, y: 0 }, { x: 1, y: 0 }), { ...NO_STICKS, roll: 1 });
  // the curve: half a stick gives 35 %; inside the dead zone nothing
  const half = padSticks({ x: 0.5, y: -0.5 }, { x: 0, y: 0.5 });
  assert.ok(near(half.yaw, 0.35) && near(half.throttle, -0.35) && near(half.pitch, 0.35) && half.roll === 0, JSON.stringify(half));
  assert.equal(stickCurve(0.5), 0.35);
  assert.deepEqual(padSticks({ x: 0.05, y: -0.09 }, { x: 0.06, y: 0.07 }), NO_STICKS);
  // the right pad is one stick: a diagonal follows the same curve as a straight push
  const raw = { throttle: 0.3, yaw: 0.8, pitch: 0.6, roll: 0.6 };
  assert.deepEqual(padSticks({ x: raw.yaw, y: raw.throttle }, { x: raw.roll, y: raw.pitch }), shapeTouchSticks(raw));
  // from the knob to the speed: the right knob at the top of the pad flies forward at full speed, half way at 35 %
  const world = createWorld();
  const full = wantedFromSticks(world.drone, padSticks({ x: 0, y: 0 }, knobToStick(0, -40, 40)));
  assert.ok(near(full.vy, DRONE.MAX_SPEED) && near(full.vx, 0));
  const halfWay = wantedFromSticks(world.drone, padSticks({ x: 0, y: 0 }, knobToStick(0, -20, 40)));
  assert.ok(near(halfWay.vy, 0.35 * DRONE.MAX_SPEED));
});

test('pads and keys add up, each axis within -1..1 (never -0)', () => {
  const keys = keySticks(new Set(['ArrowUp', 'KeyD']), false);
  const pads = padSticks({ x: 0, y: 1 }, { x: 0, y: 1 });
  assert.deepEqual(addSticks(pads, keys), { throttle: 1, yaw: DRONE.KEY_SHARE, pitch: 1, roll: 0 });
  assert.deepEqual(addSticks(NO_STICKS, keys), keys);
  assert.deepEqual(addSticks({ throttle: -0.8, yaw: 0.5, pitch: -0.6, roll: 0.2 }, { throttle: -0.8, yaw: -0.5, pitch: 0, roll: 0 }), { throttle: -1, yaw: 0, pitch: -0.6, roll: 0.2 });
  const cancel = addSticks({ ...NO_STICKS, pitch: -0.6 }, { ...NO_STICKS, pitch: 0.6 });
  assert.ok(Object.is(cancel.pitch, 0));
  assert.deepEqual(addSticks({ throttle: Number.NaN, yaw: 2, pitch: -3, roll: 0 }, NO_STICKS), { throttle: 0, yaw: 1, pitch: -1, roll: 0 });
});
