/**
 * The referee of the Drone simulator (./referee.ts, design 5): the windows' state machine on
 * hand-built positions and with the flight model, take-off, landing, balls, bonus, restarts, the
 * doubling of a coded run, the score sheet's lines, every sentence it says, and the two worked
 * examples of the rules (Example 1: 80, Example 2: 110) on hand-built worlds.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { WINDOWS, type BoxName, type WindowSpec } from './field';
import { HOLD, startLanding, startTakeOff, stepFlight, type DroneWorld, type FlightEvent, type Wanted } from './flight';
import { DRONE, type WindowNumber } from './numbers';
import { REFEREE_WORDS, clock, createReferee, obstacleWords, type Referee } from './referee';
import type { RunKind } from './sim';
import { airborneWorld } from './test-helpers';

const DT = DRONE.DT;
const H = DRONE.DRONE_HEIGHT / 2;
const W = (n: WindowNumber): WindowSpec => WINDOWS[n - 1];

// =============================================================================================
// Helpers
// =============================================================================================

interface Rig {
  world: DroneWorld;
  referee: Referee;
  said: string[];
}

function rig(kind: RunKind = 'manual', at: Partial<{ x: number; y: number; height: number }> = {}): Rig {
  return { world: airborneWorld({ x: 110, y: 200, height: 80, ...at }), referee: createReferee(kind), said: [] };
}

/** One tick for the referee: the clock counts it, the referee watches (with these flight events). */
function observe(r: Rig, events: FlightEvent[] = []): string[] {
  r.world.tick++;
  const said = r.referee.observe(r.world, events, r.world.tick * DT);
  r.said.push(...said);
  return said;
}

/** Move the drone through hand-built positions (x, y, height of its underside), at most 0.5 cm a tick, the referee watching every tick. */
function walk(r: Rig, ...points: Array<[number, number, number]>): string[] {
  const said: string[] = [];
  const d = r.world.drone;
  let from: [number, number, number] = [d.x, d.y, d.z - H];
  for (const to of points) {
    const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / 0.5));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      Object.assign(d, { x: from[0] + (to[0] - from[0]) * t, y: from[1] + (to[1] - from[1]) * t, z: from[2] + (to[2] - from[2]) * t + H });
      said.push(...observe(r));
    }
    from = to;
  }
  return said;
}

/** Straight through window n at its centre height (or another), forward (from y 200 to 300) or back. */
function through(r: Rig, n: WindowNumber, way: 'forward' | 'back' = 'forward', dx = 0, height = W(n).centre - H): string[] {
  const [y0, y1] = way === 'forward' ? [200, 300] : [300, 200];
  return walk(r, [W(n).x + dx, y0, height], [W(n).x + dx, y1, height]);
}

/** A flight event the referee hears (the flight model would give it). */
const liftOff = (from: 'start-pad' | 'floor' | 'obstacle'): FlightEvent => ({ type: 'lift-off', from });
const ball = (index: number): FlightEvent => ({ type: 'ball', index, why: 'air' });

/** The drone lands at (x, y): on the floor, or on a box. */
function land(r: Rig, x: number, y: number, on: 'floor' | BoxName = 'floor'): string[] {
  Object.assign(r.world.drone, { x, y, mode: 'landed', restOn: on });
  const half = DRONE.HELIPAD.size / 2 - DRONE.DRONE_RADIUS;
  const onHelipad = on === 'floor' && Math.abs(x - DRONE.HELIPAD.x) <= half && Math.abs(y - DRONE.HELIPAD.y) <= half;
  return observe(r, [{ type: 'landed', on, onHelipad, onStartPad: false }]);
}

const line = (r: Rig, id: string) => {
  const found = r.referee.score().lines.find((l) => l.id === id);
  assert.ok(found, id);
  return found;
};

// =============================================================================================
// What it says
// =============================================================================================

describe('what the referee says', () => {
  test('clock(): run seconds as m:ss.t, the tenths cut off - 83.47 is 1:23.4, 43.70 (4370 ticks) 0:43.7, 180 is 3:00.0', () => {
    assert.equal(clock(83.47), '1:23.4');
    assert.equal(clock(0), '0:00.0');
    assert.equal(clock(4370 * DT), '0:43.7');
    assert.equal(clock(59.99), '0:59.9');
    assert.equal(clock(60), '1:00.0');
    assert.equal(clock(180), '3:00.0');
  });

  test('obstacleWords(): the frame of window 1 to 4, the ball rail, a ball holder, the net', () => {
    assert.equal(obstacleWords('w3-bottom'), 'the frame of window 3');
    assert.equal(obstacleWords('w1-left'), 'the frame of window 1');
    assert.equal(obstacleWords('w4-top'), 'the frame of window 4');
    assert.equal(obstacleWords('rail-strip'), 'the ball rail');
    assert.equal(obstacleWords('rail-leg-right'), 'the ball rail');
    assert.equal(obstacleWords('holder-6'), 'a ball holder');
    assert.equal(obstacleWords('net'), 'the net');
  });

  test('every sentence of the referee, word for word (design 5.8), its numbers from the table', () => {
    const w = REFEREE_WORDS;
    assert.equal(w.go('manual'), 'Go! A manual run: the clock is running.');
    assert.equal(w.go('coded'), 'Go! A coded run: your program starts now.');
    assert.equal(w.takeOff(0.62), 'Take-off from the start pad at 0:00.6: 10 points.');
    assert.equal(w.windowPassed(3, 20), 'Window 3 passed: 20 points.');
    assert.equal(w.windowAgain(1), 'Window 1 passed again: each window scores once.');
    assert.equal(w.windowSkipped(2, 3), 'Window 2 passed, but window 3 has already scored: a skipped window cannot score any more.');
    assert.equal(w.windowMissed(4), 'Window 4 does not count: the whole drone must pass through the opening while flying.');
    assert.equal(w.redFell(2), 'A red ball has fallen: 2 of 3.');
    assert.equal(w.blueFell(1), 'A blue ball has fallen (1 of 3): −10 points. Blue balls must stay on their holders.');
    assert.equal(w.landedHelipad(43.7), 'Landed on the helipad at 0:43.7: 20 points. The run is over.');
    assert.equal(w.landedBeside(false), 'Landed, but not completely on the helipad: no landing points. Take off again, or restart.');
    assert.equal(w.landedFloor(false), 'Landed on the floor. Take off again from here, or restart.');
    assert.equal(w.landedOnObstacle('the ball rail', false), 'The drone landed on the ball rail: no landing points. Take off again, or restart.');
    // in a run still doubled: no "Take off again" (T on the ground would be a takeover and end the doubling)
    assert.equal(w.landedBeside(true), 'Landed, but not completely on the helipad: no landing points.');
    assert.equal(w.landedFloor(true), 'Landed on the floor: no landing points.');
    assert.equal(w.landedOnObstacle('the ball rail', true), 'The drone landed on the ball rail: no landing points.');
    assert.equal(w.bump('the net'), 'Bumped into the net.');
    assert.equal(w.restart(2), 'Restart 2: the drone is back on the start pad, −5 points. The clock keeps running.');
    assert.equal(
      w.takeover(12.34),
      'You flew the drone yourself at 0:12.3: the program has stopped. The run is now a manual run, not doubled.',
    );
    assert.equal(w.pilotLand, 'Land pressed: the program has stopped and the drone lands. The run is still doubled.');
    assert.equal(w.pilotStop, 'Stop pressed: the program has stopped and the drone hovers. The run is still doubled.');
    // (review C: Stop during the take-off - the drone climbs on to the take-off height, then hovers)
    assert.equal(w.pilotStopTakingOff, 'Stop pressed: the program has stopped; the take-off ends at its height and the drone hovers. The run is still doubled.');
    assert.equal(w.pilotStopLanding, 'Stop pressed: the program has stopped and the drone goes on landing. The run is still doubled.');
    assert.equal(w.pilotStopGround, 'Stop pressed: the program has stopped and the drone stays on the ground. The run is still doubled.');
    // (review C: a landing on the helipad - after the team's Land, which keeps the doubling - also ends the run)
    assert.equal(w.programEnded, 'Your program has ended. The run goes on until a landing on the helipad scores, the time is up or you press Finished.');
    assert.equal(w.bonus, 'All three missions are complete: 20 bonus points.');
    assert.equal(w.endTime, 'The 3 minutes are over: the run has ended.');
    assert.equal(w.endFinished(95.06), 'You said Finished at 1:35.0: the run has ended.');
    assert.equal(w.doubledTotal(55, 110), 'Coded run, nobody steered: 55 points, doubled: 110.');
    // (the minus of the rules is U+2212; no straight apostrophe in a sentence)
    for (const text of [w.blueFell(1), w.restart(1)]) assert.ok(text.includes('−') && !text.includes('-5') && !text.includes('-10'));
  });
});

// =============================================================================================
// The windows on hand-built positions
// =============================================================================================

describe('the windows (hand-built positions)', () => {
  test('a pass forward and a pass backward score, with the time the drone left the frame', () => {
    const r = rig('manual', { height: W(1).centre - H });
    assert.deepEqual(through(r, 1), [REFEREE_WORDS.windowPassed(1, 10)]);
    const at = r.referee.windowsScored[0];
    assert.equal(at.n, 1);
    // (one tick at its start, y 200, then 0.5 cm a tick: it left the frame's band at y 262.5, its back 9 cm past the frame, 253.25)
    assert.ok(Math.abs(at.time - 126 * DT) < 1e-9, `${at.time}`);
    const back = rig('manual', { x: 230, y: 300 });
    assert.deepEqual(through(back, 2, 'back'), [REFEREE_WORDS.windowPassed(2, 15)]);
    assert.equal(line(back, 'window-2').points, 15);
  });

  test('touching the frame is free: a pass with the drone brushing the inside of a side bar scores (its slice in the frame exactly at the opening\'s edge), 0.01 cm further it is in the bar and does not', () => {
    for (const n of [1, 2, 3, 4] as WindowNumber[]) {
      const edge = W(n).opening / 2 - DRONE.DRONE_RADIUS;
      const r = rig('manual', { x: W(n).x + edge });
      assert.deepEqual(through(r, n, 'forward', edge), [REFEREE_WORDS.windowPassed(n, W(n).points)], `window ${n}`);
      const left = rig('manual', { x: W(n).x - edge });
      assert.deepEqual(through(left, n, 'forward', -edge), [REFEREE_WORDS.windowPassed(n, W(n).points)]);
      const into = rig('manual', { x: W(n).x + edge + 0.01 });
      assert.deepEqual(through(into, n, 'forward', edge + 0.01), [REFEREE_WORDS.windowMissed(n)]);
      // the bottom and top edges: the underside on the bottom bar, the top against the top bar
      assert.deepEqual(through(rig(), n, 'forward', 0, W(n).bottom), [REFEREE_WORDS.windowPassed(n, W(n).points)]);
      assert.deepEqual(through(rig(), n, 'forward', 0, W(n).top - DRONE.DRONE_HEIGHT), [REFEREE_WORDS.windowPassed(n, W(n).points)]);
    }
  });

  test('a 45 degree entry 20 cm off the centre of window 4 that slides to the centre line scores - the whole round body would not fit at the entry (20 + 9 > 25), the slice in the frame always does', () => {
    const cx = W(4).x;
    const height = W(4).centre - H;
    const r = rig('manual', { x: cx + 30, y: 227.75, height });
    const said = walk(
      r,
      [cx + 20, 237.75, height],
      [cx, 257.75, height],
      [cx, 300, height],
    );
    assert.deepEqual(said, [REFEREE_WORDS.windowPassed(4, 25)]);
  });

  test('over, under, beside, between and round a window, a turn back inside the frame, and a rest on its bottom bar score nothing; "does not count" is said only for a window the drone came near', () => {
    const over = rig('manual', { x: 230, height: 132 });
    assert.deepEqual(through(over, 2, 'forward', 0, 132), [REFEREE_WORDS.windowMissed(2)]);
    const under = rig('manual', { height: 5 });
    assert.deepEqual(through(under, 1, 'forward', 0, 5), [REFEREE_WORDS.windowMissed(1)]);
    const beside = rig('manual', { x: 530, height: 140 });
    assert.deepEqual(walk(beside, [530, 300, 140]), []);
    const between = rig('manual', { x: 172.5, height: 60 });
    assert.deepEqual(walk(between, [172.5, 300, 60]), []);
    const round = rig('manual', { x: 470, height: 135 });
    assert.deepEqual(walk(round, [530, 200, 135], [530, 300, 135], [470, 300, 135]), []);
    const back = rig('manual', { x: 230 });
    assert.deepEqual(walk(back, [230, 250, 80], [230, 200, 80]), [], 'back out of the frame on the side it came from');
    assert.deepEqual(back.referee.windowLooks(back.world), ['idle', 'idle', 'idle', 'idle']);
    // resting on the bottom bar of window 2 (its underside on the bar, motors stopped), then on through it
    const rest = rig('manual', { x: 230, height: 55 });
    walk(rest, [230, 250, 55]);
    rest.world.drone.mode = 'landed';
    observe(rest);
    rest.world.drone.mode = 'flying';
    assert.deepEqual(walk(rest, [230, 300, 55]), [REFEREE_WORDS.windowMissed(2)]);
    for (const r of [over, under, beside, between, round, back, rest]) assert.equal(r.referee.score().lines.filter((l) => l.id.startsWith('window-') && l.ok).length, 0);
  });

  test('windows score in order 1 to 4: after 1 and 3, a pass through 2 scores nothing ("skipped") and window 2 is closed; window 4 still scores', () => {
    const r = rig();
    through(r, 1);
    assert.deepEqual(through(r, 3, 'back'), [REFEREE_WORDS.windowPassed(3, 20)]);
    assert.deepEqual(through(r, 2), [REFEREE_WORDS.windowSkipped(2, 3)]);
    assert.deepEqual(r.referee.windowLooks(r.world), ['scored', 'closed', 'scored', 'idle']);
    assert.deepEqual(line(r, 'window-2'), { id: 'window-2', label: 'Window 2', points: 0, max: 15, ok: false, detail: 'Skipped: a later window has already scored.' });
    // a closed window is not "missed" either: passing over it says nothing
    assert.deepEqual(through(r, 2, 'back', 0, 135), []);
    assert.deepEqual(through(r, 4), [REFEREE_WORDS.windowPassed(4, 25)]);
    assert.deepEqual(
      r.referee.windowsScored.map((s) => s.n),
      [1, 3, 4],
    );
    assert.equal(r.referee.score().total, 10 + 20 + 25);
  });

  test('each window scores once: a second pass says so and adds nothing', () => {
    const r = rig();
    through(r, 1);
    assert.deepEqual(through(r, 1, 'back'), [REFEREE_WORDS.windowAgain(1)]);
    assert.equal(r.referee.score().total, 10);
    assert.equal(r.referee.windowsScored.length, 1);
  });

  test('what the screen draws: idle, inside (amber) while the drone is in the frame on a clean pass, scored (green), closed (grey)', () => {
    const r = rig();
    assert.deepEqual(r.referee.windowLooks(r.world), ['idle', 'idle', 'idle', 'idle']);
    walk(r, [110, 245, 60]);
    assert.deepEqual(r.referee.windowLooks(r.world), ['inside', 'idle', 'idle', 'idle']);
    walk(r, [110, 300, 60]);
    assert.deepEqual(r.referee.windowLooks(r.world), ['scored', 'idle', 'idle', 'idle']);
    walk(r, [350, 300, 110], [350, 200, 110]);
    assert.deepEqual(r.referee.windowLooks(r.world), ['scored', 'closed', 'scored', 'idle']);
    // in the frame of window 4 but too low: not inside
    walk(r, [470, 250, 100]);
    assert.deepEqual(r.referee.windowLooks(r.world), ['scored', 'closed', 'scored', 'idle']);
    walk(r, [470, 250, 120]);
    assert.deepEqual(r.referee.windowLooks(r.world), ['scored', 'closed', 'scored', 'idle'], 'the pass is no longer clean');
  });

  test('a restart starts the windows afresh: the drone carried from inside a frame back to the start pad passes nothing and misses nothing', () => {
    const r = rig('manual', { x: 230, y: 300, height: 60 });
    walk(r, [230, 250, 60]);
    land(r, 230, 250, 'w2-bottom');
    Object.assign(r.world.drone, { x: 110, y: 100, z: H });
    assert.equal(r.referee.restart(r.world, r.world.tick * DT), REFEREE_WORDS.restart(1));
    assert.deepEqual(observe(r), []);
    r.world.drone.mode = 'flying';
    assert.deepEqual(through(r, 1), [REFEREE_WORDS.windowPassed(1, 10)]);
  });
});

// =============================================================================================
// The windows with the flight model
// =============================================================================================

describe('the windows with the flight model (design 10.2, the reviewers\' windows2.ts)', () => {
  /** Fly with a velocity worked out every tick, the referee watching; returns its rig. */
  function flyWatched(r: Rig, ticks: number, wanted: (r: Rig) => Wanted): Rig {
    for (let i = 0; i < ticks; i++) {
      const events = stepFlight(r.world, wanted(r));
      observe(r, events);
    }
    return r;
  }
  test('45 degree entries at 60 cm/s (42.4 on each axis) that slide to the centre line, 0 to opening / 2 + 4 cm off the centre: every one scores, 59 of 59 in window 4, 69 of 69 in window 3, 89 of 89 in window 1 - also the 16, 16 and 16 that touch the frame', () => {
    const v = 42.4;
    for (const [n, entries, touching] of [
      [4, 59, 16],
      [3, 69, 16],
      [1, 89, 16],
    ] as Array<[WindowNumber, number, number]>) {
      const win = W(n);
      let scored = 0;
      let count = 0;
      let touches = 0;
      for (let off = 0; off <= win.opening / 2 + 4; off += 0.5) {
        // placed so that 0.6 s later its centre is `off` right of the window's centre with its front at the frame (y 237.75)
        const r = rig('manual', { x: win.x + off + v * 0.6, y: 237.75 - v * 0.6, height: win.centre - H });
        Object.assign(r.world.drone, { vx: -v, vy: v });
        let touchedFrame = false;
        flyWatched(r, 300, (rr) => {
          if ([...rr.world.touching].some((what) => what.startsWith(`w${n}-`))) touchedFrame = true;
          return { vx: rr.world.drone.x - win.x > 0.3 ? -v : 0, vy: v, vz: 0, yawRate: 0 };
        });
        if (r.referee.windowsScored.some((s) => s.n === n)) scored++;
        if (touchedFrame) touches++;
        count++;
      }
      assert.deepEqual([count, scored, touches], [entries, entries, touching], `window ${n}`);
    }
  });

  test('straight passes drifting into the right side bar (8 cm/s sideways, 50 forward, 40 starts per window): all 160 touch the bar and all 160 score', () => {
    for (const win of WINDOWS) {
      let scored = 0;
      let touchedBar = 0;
      for (let k = 0; k < 40; k++) {
        const r = rig('manual', { x: win.x + win.opening / 2 - 9.5 - 0.07 * k, y: 200, height: win.centre - H });
        let touches = false;
        flyWatched(r, 300, (rr) => {
          if (rr.world.touching.has(`w${win.n}-right`)) touches = true;
          return { vx: 8, vy: 50, vz: 0, yawRate: 0 };
        });
        if (r.world.touching.has(`w${win.n}-right`)) touches = true;
        if (touches) touchedBar++;
        if (r.referee.windowsScored.some((s) => s.n === win.n)) scored++;
        assert.ok(r.world.drone.y > 270, 'all the way through');
      }
      assert.deepEqual([touchedBar, scored], [40, 40], `window ${win.n}`);
    }
  });

  test('no false pass: just over the top bar of window 4 (height 171.6), under the bottom bar of window 1, between windows 1 and 2, round the side of window 4, half-way into window 2 and back, and a take-off from a rest on the bottom bar of window 2 score no window', () => {
    const attempt = (at: { x: number; y: number; height: number }, plan: Array<[vy: number, seconds: number]>): Rig => {
      const r = rig('manual', at);
      for (const [vy, seconds] of plan) flyWatched(r, Math.round(seconds / DT), () => ({ vx: 0, vy, vz: 0, yawRate: 0 }));
      return r;
    };
    const cases: Array<[string, Rig, string[]]> = [
      ['over window 4', attempt({ x: 470, y: 200, height: 171.6 }, [[60, 3]]), [REFEREE_WORDS.windowMissed(4)]],
      ['under window 1', attempt({ x: 110, y: 200, height: 5 }, [[60, 3]]), [REFEREE_WORDS.windowMissed(1)]],
      ['between windows 1 and 2', attempt({ x: 172.5, y: 200, height: 60 }, [[60, 3]]), []],
      ['round the side of window 4', attempt({ x: 520, y: 200, height: 140 }, [[60, 3]]), []],
      [
        'half-way into window 2 and back',
        attempt({ x: 230, y: 200, height: 80 }, [
          [60, 0.75],
          [0, 0.6],
          [-60, 2],
        ]),
        [],
      ],
    ];
    // resting on the bottom bar of window 2: it lands on it, takes off from it, and flies on through
    const rest = rig('manual', { x: 230, y: 250, height: 60 });
    startLanding(rest.world.drone);
    flyWatched(rest, 100, () => HOLD);
    assert.equal(rest.world.drone.restOn, 'w2-bottom');
    startTakeOff(rest.world.drone);
    flyWatched(rest, 300, () => HOLD);
    flyWatched(rest, 200, () => ({ vx: 0, vy: 60, vz: 0, yawRate: 0 }));
    assert.ok(rest.world.drone.y > 300);
    cases.push(['a take-off from the bottom bar of window 2', rest, [REFEREE_WORDS.landedOnObstacle('the frame of window 2', false), REFEREE_WORDS.windowMissed(2)]]);
    for (const [name, r, said] of cases) {
      assert.deepEqual(r.referee.windowsScored, [], name);
      assert.deepEqual(r.said, said, name);
    }
    assert.ok(cases[0][1].world.drone.y > 300 && cases[1][1].world.drone.y > 300 && cases[2][1].world.drone.y > 300, 'they went all the way');
    assert.equal(cases[2][1].world.bumps, 0, 'between the frames without touching them');
  });
});

// =============================================================================================
// Take-off, landing, balls
// =============================================================================================

describe('take-off, landing and balls', () => {
  test('the take-off scores 10 once: the first lift-off from the start pad after Go (not one from the floor, not a second one)', () => {
    const r = rig();
    assert.deepEqual(observe(r, [liftOff('floor')]), []);
    assert.deepEqual(observe(r, [liftOff('obstacle')]), []);
    assert.deepEqual(observe(r, [liftOff('start-pad')]), [REFEREE_WORDS.takeOff(3 * DT)]);
    assert.deepEqual(observe(r, [liftOff('start-pad')]), []);
    assert.deepEqual(line(r, 'take-off'), {
      id: 'take-off',
      label: 'Take-off from the start pad',
      points: 10,
      max: 10,
      ok: true,
      detail: 'Lifted off the start pad at 0:00.0.',
      time: 3 * DT,
    });
    assert.deepEqual(line(rig(), 'take-off'), { id: 'take-off', label: 'Take-off from the start pad', points: 0, max: 10, ok: false, detail: 'Not yet: take off from the start pad.' });
  });

  test('a landing on the helipad scores 20 with its time - inside, or on the edge (centre 26 cm off); half on it is "not completely"; the floor elsewhere, a bar, the rail and a holder score nothing', () => {
    const cases: Array<[number, number, 'floor' | BoxName, string, boolean]> = [
      [250, 100, 'floor', REFEREE_WORDS.landedHelipad(DT), true],
      [276, 74, 'floor', REFEREE_WORDS.landedHelipad(DT), true],
      [280, 100, 'floor', REFEREE_WORDS.landedBeside(false), false],
      [250, 140, 'floor', REFEREE_WORDS.landedBeside(false), false],
      [295, 100, 'floor', REFEREE_WORDS.landedFloor(false), false],
      [110, 100, 'floor', REFEREE_WORDS.landedFloor(false), false],
      [230, 250, 'w2-bottom', REFEREE_WORDS.landedOnObstacle('the frame of window 2', false), false],
      [425, 150, 'rail-strip', REFEREE_WORDS.landedOnObstacle('the ball rail', false), false],
      [380, 150, 'holder-2', REFEREE_WORDS.landedOnObstacle('a ball holder', false), false],
    ];
    for (const [x, y, on, sentence, scores] of cases) {
      const r = rig();
      assert.deepEqual(land(r, x, y, on), [sentence], `(${x}, ${y}) ${on}`);
      assert.equal(r.referee.landingTime, scores ? DT : null);
      assert.equal(line(r, 'landing').points, scores ? 20 : 0);
      assert.equal(line(r, 'landing').detail, scores ? 'Landed at 0:00.0.' : 'Not yet.');
    }
  });

  test('a coded run still doubled is never told to take off again (T on the ground would end the doubling); after a takeover it is', () => {
    const places: Array<[number, number, 'floor' | BoxName]> = [
      [280, 100, 'floor'],
      [295, 100, 'floor'],
      [230, 250, 'w2-bottom'],
      [425, 150, 'rail-strip'],
      [380, 150, 'holder-2'],
    ];
    for (const [x, y, on] of places) {
      const doubled = rig('coded');
      const said = land(doubled, x, y, on);
      assert.equal(doubled.referee.doubled, true);
      assert.equal(said.length, 1);
      assert.match(said[0], /: no landing points\.$/, `(${x}, ${y}) ${on}`);
      assert.doesNotMatch(said[0], /take off/i, `(${x}, ${y}) ${on}`);
      const taken = rig('coded');
      taken.referee.takeover(1);
      assert.equal(taken.referee.doubled, false);
      assert.match(land(taken, x, y, on)[0], /Take off again( from here)?, or restart\.$/, `(${x}, ${y}) ${on}, after a takeover`);
    }
  });

  test('each fallen ball is said with the count of its colour: red +10 each, blue -10 each', () => {
    const r = rig();
    assert.deepEqual(observe(r, [ball(0), ball(1)]), [REFEREE_WORDS.redFell(1), REFEREE_WORDS.blueFell(1)]);
    assert.equal(line(r, 'red-balls').detail, '1 of 3 has fallen.');
    assert.deepEqual(observe(r, [ball(4)]), [REFEREE_WORDS.redFell(2)]);
    assert.deepEqual(line(r, 'red-balls'), { id: 'red-balls', label: 'Red balls fallen (10 each)', points: 20, max: 30, ok: false, detail: '2 of 3 have fallen.' });
    assert.deepEqual(line(r, 'blue-balls'), { id: 'blue-balls', label: 'Blue balls fallen (−10 each)', points: -10, max: 0, ok: false, detail: '1 has fallen.' });
    observe(r, [ball(3)]);
    assert.equal(line(r, 'blue-balls').detail, '2 have fallen.');
    assert.equal(r.referee.score().total, 0);
  });
});

// =============================================================================================
// The score
// =============================================================================================

/** Everything of the rules: take-off, the four windows, three red balls, the landing. */
function fullRun(kind: RunKind): Rig {
  const r = rig(kind, { x: 110, y: 200, height: 60 });
  observe(r, [liftOff('start-pad')]);
  through(r, 1);
  walk(r, [230, 300, 80]);
  through(r, 2, 'back');
  walk(r, [350, 200, 110]);
  through(r, 3);
  walk(r, [470, 300, 135]);
  through(r, 4, 'back');
  observe(r, [ball(0), ball(2), ball(4)]);
  land(r, 250, 100);
  return r;
}

describe('the score', () => {
  test('the lines of the sheet, in order, with their ids, labels and maxima (a manual run: no doubling line); 150 at most', () => {
    const score = rig().referee.score();
    assert.deepEqual(
      score.lines.map((l) => [l.id, l.label, l.max]),
      [
        ['take-off', 'Take-off from the start pad', 10],
        ['window-1', 'Window 1', 10],
        ['window-2', 'Window 2', 15],
        ['window-3', 'Window 3', 20],
        ['window-4', 'Window 4', 25],
        ['red-balls', 'Red balls fallen (10 each)', 30],
        ['landing', 'Landing on the helipad', 20],
        ['bonus', 'Bonus: all three missions complete', 20],
        ['blue-balls', 'Blue balls fallen (−10 each)', 0],
        ['restarts', 'Restarts (−5 each)', 0],
      ],
    );
    assert.equal(
      score.lines.reduce((sum, l) => sum + l.max, 0),
      150,
    );
    assert.deepEqual([score.total, score.max, score.complete, score.time], [0, 150, false, undefined]);
    for (const l of score.lines) assert.ok(Object.is(l.points, 0), `${l.id}: 0, not -0`);
    assert.deepEqual(
      score.lines.slice(1, 5).map((l) => l.detail),
      ['Not passed yet.', 'Not passed yet.', 'Not passed yet.', 'Not passed yet.'],
    );
    const coded = createReferee('coded').score();
    assert.deepEqual(
      coded.lines.map((l) => l.id),
      [...score.lines.map((l) => l.id), 'doubled'],
    );
    assert.deepEqual(coded.lines.at(-1), { id: 'doubled', label: 'Coded run, nobody steered: total × 2', points: 0, max: 0, ok: true, detail: 'The lines above make 0: they count twice.' });
    assert.equal(coded.max, 300);
  });

  test('the bonus (20) needs everything: four windows, the three red balls, no blue one, the landing; a manual run then scores 150', () => {
    const r = fullRun('manual');
    const score = r.referee.score();
    assert.equal(score.total, 150);
    assert.ok(score.complete);
    assert.deepEqual(line(r, 'bonus'), {
      id: 'bonus',
      label: 'Bonus: all three missions complete',
      points: 20,
      max: 20,
      ok: true,
      detail: 'Four windows, the three red balls down, the blue ones on their holders, and the landing.',
    });
    assert.deepEqual(r.referee.finish('landed', r.world.tick * DT), [REFEREE_WORDS.landedHelipad(r.referee.landingTime ?? 0), REFEREE_WORDS.bonus]);
    // without the landing, with a blue ball down, or with a window missing: no bonus
    const noLanding = rig();
    observe(noLanding, [liftOff('start-pad'), ball(0), ball(2), ball(4)]);
    assert.equal(line(noLanding, 'bonus').points, 0);
    assert.equal(line(noLanding, 'bonus').detail, 'Needs all four windows, the three red balls down, no blue ball down and the landing.');
    const blue = rig();
    through(blue, 1);
    walk(blue, [230, 300, 80]);
    through(blue, 2, 'back');
    walk(blue, [350, 200, 110]);
    through(blue, 3);
    walk(blue, [470, 300, 135]);
    through(blue, 4, 'back');
    observe(blue, [ball(0), ball(1), ball(2), ball(4)]);
    land(blue, 250, 100);
    assert.equal(line(blue, 'bonus').points, 0);
    assert.equal(blue.referee.score().total, 70 + 30 - 10 + 20);
    const three = rig();
    through(three, 1);
    observe(three, [ball(0), ball(2), ball(4)]);
    land(three, 250, 100);
    assert.equal(line(three, 'bonus').points, 0);
  });

  test('restarts cost 5 each, no limit; the two penalty lines give 0, not -0, when nothing fell and nobody restarted; a run never scores below 0', () => {
    const r = rig();
    observe(r, [liftOff('start-pad')]);
    for (let i = 1; i <= 3; i++) assert.equal(r.referee.restart(r.world, r.world.tick * DT), REFEREE_WORDS.restart(i));
    assert.deepEqual(line(r, 'restarts'), { id: 'restarts', label: 'Restarts (−5 each)', points: -15, max: 0, ok: false, detail: '3 restarts.' });
    assert.equal(r.referee.score().total, 0, '10 - 15 is not below 0');
    const once = rig();
    once.referee.restart(once.world, 0);
    assert.equal(line(once, 'restarts').detail, '1 restart.');
    const clean = rig().referee.score();
    for (const id of ['blue-balls', 'restarts']) {
      const l = clean.lines.find((x) => x.id === id);
      assert.ok(l && Object.is(l.points, 0) && l.ok, id);
    }
    assert.deepEqual(
      clean.lines.filter((l) => l.max === 0).map((l) => l.detail),
      ['None has fallen.', 'None.'],
    );
    const bad = rig('coded');
    observe(bad, [ball(1), ball(3), ball(5)]);
    bad.referee.restart(bad.world, 0);
    const score = bad.referee.score();
    assert.equal(score.total, 0);
    assert.equal(line(bad, 'doubled').points, 0);
    // (review C: "The lines above make 0" under lines that make -35 - the line says both numbers)
    assert.equal(line(bad, 'doubled').detail, 'The lines above make −35; a run score is never below 0, so 0 counts twice.');
    assert.equal(bad.referee.score().lines.filter((l) => l.id !== 'doubled').reduce((sum, l) => sum + l.points, 0), -35);
    // at exactly 0 the line says what it always says
    const zero = rig('coded');
    assert.equal(line(zero, 'doubled').detail, 'The lines above make 0: they count twice.');
  });

  test('a coded run is doubled (at most 300) until somebody steers: a takeover at 12.34 s loses it for good (max 150, the line says when); restarts and Finished keep it', () => {
    const r = rig('coded');
    observe(r, [liftOff('start-pad')]);
    through(r, 1);
    assert.ok(r.referee.doubled);
    assert.deepEqual([r.referee.score().total, r.referee.score().max], [40, 300]);
    assert.deepEqual(line(r, 'doubled'), { id: 'doubled', label: 'Coded run, nobody steered: total × 2', points: 20, max: 0, ok: true, detail: 'The lines above make 20: they count twice.' });
    r.referee.restart(r.world, 5);
    assert.ok(r.referee.doubled, 'a restart keeps it');
    assert.equal(r.referee.score().total, 30);
    assert.equal(r.referee.takeover(12.34), REFEREE_WORDS.takeover(12.34));
    assert.ok(!r.referee.doubled);
    assert.deepEqual([r.referee.score().total, r.referee.score().max], [15, 150]);
    assert.deepEqual(line(r, 'doubled'), { id: 'doubled', label: 'Coded run, nobody steered: total × 2', points: 0, max: 0, ok: false, detail: 'Not doubled: the drone was flown by hand at 0:12.3.' });
    // a second takeover does not move the time
    r.referee.takeover(50);
    assert.equal(line(r, 'doubled').detail, 'Not doubled: the drone was flown by hand at 0:12.3.');
    assert.deepEqual(r.referee.finish('finished', 60), [REFEREE_WORDS.endFinished(60)]);
    const kept = rig('coded');
    observe(kept, [liftOff('start-pad')]);
    assert.deepEqual(kept.referee.finish('finished', 61.25), [REFEREE_WORDS.endFinished(61.25), REFEREE_WORDS.doubledTotal(10, 20)]);
    assert.ok(kept.referee.doubled);
    assert.equal(kept.referee.score().total, 20);
  });

  test('the time of the run, once it has ended: the landing time, or 3:00 (180 s) for a run that did not end on the helipad', () => {
    const landed = fullRun('coded');
    assert.equal(landed.referee.score().time, undefined, 'not before the end');
    const at = landed.referee.landingTime;
    assert.ok(at !== null);
    landed.referee.finish('landed', at);
    assert.equal(landed.referee.score().time, at);
    assert.deepEqual([landed.referee.score().total, landed.referee.score().max], [300, 300]);
    const time = rig();
    observe(time, [liftOff('start-pad')]);
    assert.deepEqual(time.referee.finish('time', 180), [REFEREE_WORDS.endTime]);
    assert.equal(time.referee.score().time, 180);
    const finished = rig();
    finished.referee.finish('finished', 42);
    assert.equal(finished.referee.score().time, 180);
  });
});

// =============================================================================================
// The two worked examples of the rules
// =============================================================================================

describe('the worked examples of the rules (§11), on hand-built worlds', () => {
  test('Example 1, a manual run: take-off 10, windows 1, 2, 3 (45), window 4 skipped, two red (20) and one blue (-10), the landing (20), one restart (-5) = 80', () => {
    const r = rig('manual', { x: 110, y: 100, height: 0 });
    observe(r, [liftOff('start-pad')]);
    walk(r, [110, 200, 80]);
    through(r, 1);
    walk(r, [230, 300, 80], [230, 300, 90]);
    through(r, 2, 'back');
    walk(r, [350, 200, 115]);
    through(r, 3);
    assert.deepEqual(land(r, 350, 300), [REFEREE_WORDS.landedFloor(false)]);
    Object.assign(r.world.drone, { x: 110, y: 100, z: H });
    r.referee.restart(r.world, r.world.tick * DT);
    r.world.drone.mode = 'flying';
    observe(r, [liftOff('start-pad')]);
    observe(r, [ball(0)]);
    observe(r, [ball(1)]);
    observe(r, [ball(2)]);
    land(r, 250, 100);
    const score = r.referee.score();
    assert.equal(score.total, 80);
    assert.equal(score.max, 150);
    assert.ok(!score.lines.some((l) => l.id === 'doubled'));
    assert.deepEqual(
      score.lines.map((l) => [l.id, l.points]),
      [
        ['take-off', 10],
        ['window-1', 10],
        ['window-2', 15],
        ['window-3', 20],
        ['window-4', 0],
        ['red-balls', 20],
        ['landing', 20],
        ['bonus', 0],
        ['blue-balls', -10],
        ['restarts', -5],
      ],
    );
  });

  test('Example 2, a coded run: take-off 10, windows 1 and 2 (25), the landing (20) = 55, doubled = 110 (of 300); the doubling line says 55', () => {
    const r = rig('coded', { x: 110, y: 100, height: 0 });
    observe(r, [liftOff('start-pad')]);
    walk(r, [110, 200, 80]);
    through(r, 1);
    walk(r, [230, 300, 80]);
    through(r, 2, 'back');
    land(r, 250, 100);
    const time = r.referee.landingTime ?? 0;
    assert.deepEqual(r.referee.finish('landed', time), [REFEREE_WORDS.landedHelipad(time), REFEREE_WORDS.doubledTotal(55, 110)]);
    const score = r.referee.score();
    assert.deepEqual([score.total, score.max, score.time], [110, 300, time]);
    assert.equal(line(r, 'doubled').points, 55);
    assert.equal(line(r, 'doubled').detail, 'The lines above make 55: they count twice.');
  });
});
