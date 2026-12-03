/**
 * The height gauge of the Drone simulator (./gauge.ts, design 7.5): its marks are the window table
 * of the field (from the bottom edge to the top edge of each opening) and the line of the balls
 * (the holder tops to the ball tops); its scale runs from the floor to the roof of the net; and a
 * drone whose bar lies inside a window's band fits that window from top to bottom, as the referee
 * counts it.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { WINDOWS } from '../../drone/field';
import { DRONE } from '../../drone/numbers';
import { GAUGE_MARKS, GAUGE_TOP, gaugeY } from './gauge';
import { DRONE_WORDS } from './words';

test('the marks: the four windows from their bottom edge to their top edge, then the balls from the holder tops to the ball tops', () => {
  assert.deepEqual(
    GAUGE_MARKS.map((m) => ({ ...m })),
    [
      { label: '1', from: 25, to: 105, kind: 'window' },
      { label: '2', from: 55, to: 125, kind: 'window' },
      { label: '3', from: 85, to: 145, kind: 'window' },
      { label: '4', from: 115, to: 165, kind: 'window' },
      { label: 'balls', from: 95, to: 101.5, kind: 'balls' },
    ],
  );
  // ... which is the window table of the field and the ball line of the table
  const windows = GAUGE_MARKS.filter((m) => m.kind === 'window');
  assert.deepEqual(windows.map((m) => [m.label, m.from, m.to]), WINDOWS.map((w) => [String(w.n), w.bottom, w.top]));
  for (const w of WINDOWS) assert.equal(w.top, w.bottom + w.opening);
  const balls = GAUGE_MARKS.find((m) => m.kind === 'balls');
  assert.deepEqual([balls?.label, balls?.from, balls?.to], [DRONE_WORDS.stage.gaugeBalls, DRONE.HOLDER_TOP, DRONE.HOLDER_TOP + DRONE.BALL_SEAT + DRONE.BALL_DIAMETER / 2]);
  assert.throws(() => (GAUGE_MARKS as GaugeMarkList).push(GAUGE_MARKS[0]));
});
type GaugeMarkList = Array<(typeof GAUGE_MARKS)[number]>;

test('the scale: the floor at the bottom, the roof of the net (250 cm) at the top; outside them it stays at the end', () => {
  assert.equal(GAUGE_TOP, DRONE.NET.z);
  assert.equal(GAUGE_TOP, 250);
  assert.equal(gaugeY(0, 200), 200);
  assert.equal(gaugeY(GAUGE_TOP, 200), 0);
  assert.equal(gaugeY(125, 200), 100);
  assert.equal(gaugeY(80, 500), 340);
  assert.equal(gaugeY(-3, 200), 200);
  assert.equal(gaugeY(400, 200), 0);
  assert.equal(gaugeY(Number.NaN, 200), 200);
  // higher is drawn higher
  for (let h = 0; h < GAUGE_TOP; h += 10) assert.ok(gaugeY(h + 10, 300) < gaugeY(h, 300));
});

test('the drone\'s bar (its height to its height + 5 cm) inside a window\'s band: it fits that window from top to bottom', () => {
  for (const w of WINDOWS) {
    const mark = GAUGE_MARKS.find((m) => m.label === String(w.n));
    // (a plain throw, not assert.ok: an assertion function narrowing inside the loop makes TS7022)
    if (mark === undefined) throw new Error(`no mark for window ${w.n}`);
    for (let height = 0; height <= 200; height += 0.5) {
      const inBand: boolean = height >= mark.from && height + DRONE.DRONE_HEIGHT <= mark.to;
      // the referee's vertical part of the window test (../../drone/referee.ts whole(): z - h >= bottom and z + h <= top)
      const z = height + DRONE.DRONE_HEIGHT / 2;
      const fits = z - DRONE.DRONE_HEIGHT / 2 >= w.bottom - 1e-6 && z + DRONE.DRONE_HEIGHT / 2 <= w.top + 1e-6;
      assert.equal(inBand, fits, `window ${w.n} at ${height} cm`);
    }
  }
  // the take-off height fits windows 1 and 2, not 3 and 4
  const fitsAt = (height: number) => GAUGE_MARKS.filter((m) => m.kind === 'window' && height >= m.from && height + DRONE.DRONE_HEIGHT <= m.to).map((m) => m.label);
  assert.deepEqual(fitsAt(DRONE.TAKEOFF_HEIGHT), ['1', '2']);
});
