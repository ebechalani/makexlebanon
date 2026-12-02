/**
 * The field of the Drone simulator (./field.ts): the windows, the balls and the 25 solid boxes
 * worked out from the one table, the pads and the start pose, and the plan test the collision and
 * the landing share (planOverlap).
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { BALLS, OBSTACLES, REST_Z, START_POSE, WINDOWS, bodyInside, onHelipad, onStartPad, planOverlap, type Box, type BoxName } from './field';
import { DRONE } from './numbers';

const BAR = DRONE.FRAME_BAR;
const R = DRONE.DRONE_RADIUS;

function box(what: BoxName): Box {
  const found = OBSTACLES.find((b) => b.what === what);
  assert.ok(found, `${what} is a box of the field`);
  return found;
}

test('25 boxes: per window its bottom bar, top bar, left and right sides; the rail strip and its two legs; six holders - each name once, every box with a size', () => {
  assert.equal(OBSTACLES.length, 25);
  assert.deepEqual(
    OBSTACLES.map((b) => b.what),
    [
      ...[1, 2, 3, 4].flatMap((n) => [`w${n}-bottom`, `w${n}-top`, `w${n}-left`, `w${n}-right`]),
      'rail-strip',
      'rail-leg-left',
      'rail-leg-right',
      'holder-1',
      'holder-2',
      'holder-3',
      'holder-4',
      'holder-5',
      'holder-6',
    ],
  );
  for (const b of OBSTACLES) assert.ok(b.x1 > b.x0 && b.y1 > b.y0 && b.z1 > b.z0 && b.z0 >= 0, b.what);
  // (frozen: no part of the program can move a bar)
  assert.ok(Object.isFrozen(OBSTACLES[0]) && Object.isFrozen(WINDOWS[0]) && Object.isFrozen(BALLS[0]));
});

test('the windows: top = bottom + opening (105 / 125 / 145 / 165), centre 65 / 90 / 115 / 140; each opening is exactly its size between the bars, 80 / 70 / 60 / 50 square', () => {
  assert.deepEqual(
    WINDOWS.map((w) => [w.n, w.x, w.opening, w.bottom, w.top, w.centre, w.points]),
    [
      [1, 110, 80, 25, 105, 65, 10],
      [2, 230, 70, 55, 125, 90, 15],
      [3, 350, 60, 85, 145, 115, 20],
      [4, 470, 50, 115, 165, 140, 25],
    ],
  );
  for (const w of WINDOWS) {
    const bottom = box(`w${w.n}-bottom`);
    const top = box(`w${w.n}-top`);
    const left = box(`w${w.n}-left`);
    const right = box(`w${w.n}-right`);
    assert.equal(right.x0 - left.x1, w.opening, `window ${w.n}: width`);
    assert.equal(top.z0 - bottom.z1, w.opening, `window ${w.n}: height`);
    assert.equal(bottom.z1, w.bottom);
    assert.equal(top.z0, w.top);
    assert.equal((left.x1 + right.x0) / 2, w.x);
    // the bars run over the whole frame, outer side to outer side
    for (const bar of [bottom, top]) assert.deepEqual([bar.x0, bar.x1], [left.x0, right.x1]);
  }
});

test('the frames: 6.5 cm thick foam (every bar 6.5 across, y 246.75 to 253.25); the sides reach the floor and the top of the top bar', () => {
  assert.equal(BAR, 6.5);
  for (const w of WINDOWS) {
    const bars = [box(`w${w.n}-bottom`), box(`w${w.n}-top`), box(`w${w.n}-left`), box(`w${w.n}-right`)];
    for (const bar of bars) assert.deepEqual([bar.y0, bar.y1], [246.75, 253.25], bar.what);
    assert.equal(bars[0].z1 - bars[0].z0, BAR);
    assert.equal(bars[1].z1 - bars[1].z0, BAR);
    assert.equal(bars[2].x1 - bars[2].x0, BAR);
    assert.equal(bars[3].x1 - bars[3].x0, BAR);
    for (const side of [bars[2], bars[3]]) assert.deepEqual([side.z0, side.z1], [0, w.top + BAR], side.what);
  }
  // nothing between the frames: window 1 ends at 156.5, window 2 starts at 188.5 - a gap of 32 cm
  assert.equal(box('w2-left').x0 - box('w1-right').x1, 32);
});

test('the ball rail: a strip x 335 - 515, y 148 - 152, its top at 89 (the holders 6 cm on it); two legs 4 cm wide from the floor to it', () => {
  assert.deepEqual(box('rail-strip'), { x0: 335, x1: 515, y0: 148, y1: 152, z0: 85, z1: 89, what: 'rail-strip' });
  assert.equal(DRONE.HOLDER_TOP - DRONE.HOLDER_HEIGHT, 89);
  assert.deepEqual(box('rail-leg-left'), { x0: 335, x1: 339, y0: 148, y1: 152, z0: 0, z1: 89, what: 'rail-leg-left' });
  assert.deepEqual(box('rail-leg-right'), { x0: 511, x1: 515, y0: 148, y1: 152, z0: 0, z1: 89, what: 'rail-leg-right' });
});

test('six holders 4 x 4 cm under the six balls (z 89 to 95); each ball at (x, 150, 98), its top at 101.5; red, blue, red, blue, red, blue from the left', () => {
  assert.equal(BALLS.length, 6);
  BALLS.forEach((ball, i) => {
    const holder = box(`holder-${(i + 1) as 1 | 2 | 3 | 4 | 5 | 6}`);
    assert.equal(ball.index, i);
    assert.deepEqual([ball.x, ball.y, ball.z], [DRONE.HOLDERS_X[i], 150, 98]);
    assert.equal(ball.colour, i % 2 === 0 ? 'red' : 'blue');
    assert.deepEqual([holder.x0, holder.x1, holder.y0, holder.y1, holder.z0, holder.z1], [ball.x - 2, ball.x + 2, 148, 152, 89, 95]);
    assert.equal(ball.z - DRONE.BALL_DIAMETER / 2, holder.z1 - 0.5, 'the ball sits 0.5 cm deep in the mouth of its holder');
  });
});

test('no box stands over a pad, nor within a drone of one: a drone anywhere on the start pad or the helipad touches nothing', () => {
  for (const pad of [DRONE.START_PAD, DRONE.HELIPAD]) {
    const half = pad.size / 2 + R;
    for (const b of OBSTACLES) {
      const apart = b.x1 <= pad.x - half || b.x0 >= pad.x + half || b.y1 <= pad.y - half || b.y0 >= pad.y + half;
      assert.ok(apart, `${b.what} is clear of the pad at (${pad.x}, ${pad.y})`);
    }
  }
});

test('the start pose: (110, 100), the nose away from the pilot, on the floor (its centre 2.5 cm up, its underside at 0), completely on the start pad', () => {
  assert.deepEqual(START_POSE, { x: 110, y: 100, yaw: 0 });
  assert.equal(REST_Z, DRONE.DRONE_HEIGHT / 2);
  assert.equal(REST_Z, 2.5);
  assert.ok(onStartPad(START_POSE.x, START_POSE.y));
  assert.ok(bodyInside(DRONE.START_PAD, START_POSE.x, START_POSE.y));
  // the whole body on the pad: up to 16 cm off its middle (25 - 9), not 16.01
  assert.ok(onStartPad(126, 100) && onStartPad(94, 84) && !onStartPad(126.01, 100) && !onStartPad(110, 83.99));
});

test('onHelipad: the whole round body on the 70 cm square - the centre up to 26 cm off (250, 100) on either axis or both, not 26.01', () => {
  for (const [x, y] of [
    [250, 100],
    [276, 100],
    [224, 100],
    [250, 126],
    [250, 74],
    [276, 126],
    [224, 74],
  ]) {
    assert.ok(onHelipad(x, y), `(${x}, ${y})`);
  }
  for (const [x, y] of [
    [276.01, 100],
    [223.99, 100],
    [250, 126.01],
    [250, 73.99],
  ]) {
    assert.ok(!onHelipad(x, y), `(${x}, ${y})`);
  }
  assert.ok(!onHelipad(START_POSE.x, START_POSE.y));
});

test('planOverlap is the plan test of the collision: the round body is strictly less than 9 cm from the box, seen from above (over it, beside it, at a corner)', () => {
  const strip = box('rail-strip');
  assert.ok(planOverlap(strip, 425, 150), 'right over it');
  assert.ok(planOverlap(strip, 425, 152 + 8.99), 'its edge over the strip');
  assert.ok(!planOverlap(strip, 425, 152 + 9), 'exactly touching is no overlap');
  assert.ok(!planOverlap(strip, 425, 170));
  assert.ok(planOverlap(strip, 515 + 6, 152 + 6), 'at the corner, 8.49 cm away');
  assert.ok(!planOverlap(strip, 515 + 7, 152 + 7), 'at the corner, 9.9 cm away');
});

test('a drone fits through window n with its centre at most opening / 2 - 9 off the middle and its underside from the bottom edge to the top edge - 5: 31 / 26 / 21 / 16 cm, heights 25-100 / 55-120 / 85-140 / 115-160', () => {
  assert.deepEqual(
    WINDOWS.map((w) => [w.opening / 2 - R, w.bottom, w.top - DRONE.DRONE_HEIGHT]),
    [
      [31, 25, 100],
      [26, 55, 120],
      [21, 85, 140],
      [16, 115, 160],
    ],
  );
  // and there it touches no bar (its slice in the frame inside the opening)
  for (const w of WINDOWS) {
    for (const [dx, height] of [
      [w.opening / 2 - R, w.bottom],
      [-(w.opening / 2 - R), w.top - DRONE.DRONE_HEIGHT],
    ]) {
      const z = height + DRONE.DRONE_HEIGHT / 2;
      for (const b of OBSTACLES) {
        const overlapZ = Math.min(z + 2.5 - b.z0, b.z1 - (z - 2.5));
        assert.ok(!(overlapZ > 0 && planOverlap(b, w.x + dx, DRONE.WINDOW_ROW_Y)), `window ${w.n}: ${b.what}`);
      }
    }
  }
});
