/**
 * The whole chain of the Drone simulator, headless (./play.ts):
 *
 *   block program -> the shared interpreter -> the drone's robot -> the flight model -> the referee
 *   the waypoint pilot (the keys of a careful pilot) -> the sticks -> the flight model -> the referee
 *
 * The rules' two worked examples are played as whole runs (Example 2 as a block program: 110;
 * Example 1 by the waypoint pilot, with a restart: 80), then the full course (300), runs that end
 * otherwise (the time, Finished), landings that score nothing, balls by touch and by air, a window
 * skipped and then tried, a stick touched in a coded run, Land and Stop, programs for the wrong
 * robot both ways, and the same run twice. The times are pinned to the hundredth: they are what
 * this simulator gives (the design's prototype gave nearly the same: Example 1 43.70 s, the full
 * course 42.26 s; here every take-off waits exactly 0.50 s before it climbs, one tick more).
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { createSimulation } from '../core/simulation';
import type { ProgramJson, ScoreReport } from '../core/types';
import { defaultScenario } from '../fire-rescue/scenario';
import { fireRescueGame } from '../fire-rescue/game';
import * as B from '../vm/builder';
import { NO_STICKS } from './flight';
import { IO_WORDS } from './io';
import { DRONE } from './numbers';
import { playPilot, playProgram, type PlayResult } from './play';
import { REFEREE_WORDS } from './referee';
import { createDroneSim, type DroneSim } from './sim';
import { tickUntil, waypointPilot, type PilotStep } from './test-helpers';

/** What a drone block says on a robot that has no drone (vm/handlers.ts). */
const NOT_A_DRONE = 'This block is for the drone. This robot cannot fly, so here the block does nothing.';

const prog = (...blocks: B.BlockNode[]): ProgramJson => B.program([B.script(B.whenRunStarts(), blocks)]);
const T: PilotStep = { action: 'take-off' };
const L: PilotStep = { action: 'land' };
const to = (x: number, y: number, height: number): PilotStep => ({ to: { x, y, height } });
const points = (score: ScoreReport): Record<string, number> => Object.fromEntries(score.lines.map((l) => [l.id, l.points]));
const windows = (r: PlayResult): string[] => r.windows.map((w) => `${w.n} at ${w.time.toFixed(2)}`);

/** The rules' Example 2 as a block program (the example "drone-two-windows"). */
const EXAMPLE_2 = prog(B.droneTakeOff(), B.droneFly('forward', 200), B.droneFly('right', 120), B.droneFly('back', 200), B.droneFly('right', 20), B.droneLand());

/** The full course at 100 cm/s: the four windows a little higher each time, the three red balls by the air rule, the landing. */
const FULL_COURSE = prog(
  B.droneTakeOff(),
  B.droneSpeed(100),
  B.droneFly('forward', 200),
  B.droneFly('right', 120),
  B.droneFly('up', 10),
  B.droneFly('back', 100),
  B.droneFly('right', 120),
  B.droneFly('up', 25),
  B.droneFly('forward', 100),
  B.droneFly('right', 120),
  B.droneFly('up', 25),
  B.droneFly('back', 100),
  B.droneFly('down', 25),
  B.droneFly('back', 50),
  B.droneFly('forward', 30),
  B.droneFly('left', 60),
  B.droneFly('back', 30),
  B.droneFly('forward', 30),
  B.droneFly('left', 60),
  B.droneFly('back', 30),
  B.droneFly('left', 100),
  B.droneFly('back', 50),
  B.droneLand(),
);

/** Rules Example 1 for the waypoint pilot (design 5.9 b), every waypoint at the keys' 60 %. */
const EXAMPLE_1: PilotStep[] = [
  T,
  to(110, 300, 80),
  to(230, 300, 80),
  to(230, 300, 90),
  to(230, 200, 90),
  to(350, 200, 90),
  to(350, 200, 115),
  to(350, 300, 115),
  L,
  { action: 'restart' },
  T,
  to(110, 100, 115),
  to(350, 100, 115),
  to(350, 150, 115),
  { hover: 0.5 },
  to(380, 150, 115),
  { hover: 0.5 },
  to(410, 150, 115),
  { hover: 0.5 },
  to(410, 100, 115),
  to(250, 100, 115),
  L,
];

describe('the worked examples of the rules, as whole runs', () => {
  test('Example 2 as a block program (take off, fly forward 200, right 120, back 200, right 20, land): 55, doubled to 110 of 300, ending on the helipad at 19.44 s (windows 1 at 6.36 s and 2 at 12.52 s)', () => {
    const r = playProgram(EXAMPLE_2);
    assert.equal(r.endReason, 'landed');
    assert.equal(r.time.toFixed(2), '19.44');
    assert.deepEqual([r.score.total, r.score.max, r.doubled], [110, 300, true]);
    assert.deepEqual(points(r.score), {
      'take-off': 10,
      'window-1': 10,
      'window-2': 15,
      'window-3': 0,
      'window-4': 0,
      'red-balls': 0,
      landing: 20,
      bonus: 0,
      'blue-balls': 0,
      restarts: 0,
      doubled: 55,
    });
    assert.deepEqual(windows(r), ['1 at 6.36', '2 at 12.52']);
    assert.deepEqual(r.said, [
      REFEREE_WORDS.go('coded'),
      REFEREE_WORDS.takeOff(0.62),
      REFEREE_WORDS.windowPassed(1, 10),
      REFEREE_WORDS.windowPassed(2, 15),
      REFEREE_WORDS.landedHelipad(r.time),
      REFEREE_WORDS.doubledTotal(55, 110),
    ]);
    assert.deepEqual(r.logs, [], 'no bump, no give-up, no warning');
    assert.equal(r.score.time, r.time);
  });

  test('Example 1 flown by the waypoint pilot (design 5.9 b): through windows 1, 2 (backwards) and 3, land behind window 3, restart, hover over two red balls and a blue one, land on the helipad: 80 of 150 at 43.72 s, no bump', () => {
    const r = playPilot(waypointPilot(EXAMPLE_1));
    assert.equal(r.endReason, 'landed');
    assert.equal(r.time.toFixed(2), '43.72');
    assert.deepEqual([r.score.total, r.score.max, r.doubled, r.restarts], [80, 150, false, 1]);
    assert.deepEqual(points(r.score), {
      'take-off': 10,
      'window-1': 10,
      'window-2': 15,
      'window-3': 20,
      'window-4': 0,
      'red-balls': 20,
      landing: 20,
      bonus: 0,
      'blue-balls': -10,
      restarts: -5,
    });
    assert.deepEqual(windows(r), ['1 at 5.56', '2 at 11.35', '3 at 17.56']);
    assert.deepEqual([r.red, r.blue, r.landedOnHelipad], [2, 1, true]);
    assert.deepEqual(r.said, [
      REFEREE_WORDS.go('manual'),
      REFEREE_WORDS.takeOff(0.62),
      REFEREE_WORDS.windowPassed(1, 10),
      REFEREE_WORDS.windowPassed(2, 15),
      REFEREE_WORDS.windowPassed(3, 20),
      REFEREE_WORDS.landedFloor(false),
      REFEREE_WORDS.restart(1),
      REFEREE_WORDS.redFell(1),
      REFEREE_WORDS.blueFell(1),
      REFEREE_WORDS.redFell(2),
      REFEREE_WORDS.landedHelipad(r.time),
    ]);
    assert.deepEqual(r.logs, [], 'no bump');
  });

  test('without its three hovers the list still scores 80: the pilot brakes to a stop right over each ball and sets off again, about 1.05 s within 12 cm of it - far more than the 0.3 s of the air rule (a slide over a ball at full speed is too short: flight.test.ts)', () => {
    const r = playPilot(waypointPilot(EXAMPLE_1.filter((step) => !('hover' in step))));
    assert.equal(r.endReason, 'landed');
    assert.deepEqual([r.red, r.blue, r.score.total], [2, 1, 80]);
  });
});

describe('whole coded runs', () => {
  test('the full course at 100 cm/s: windows 1, 2, 3, 4 in order, the three red balls by the air rule, no blue one, the landing and the bonus - 150, doubled to 300 of 300 at 42.27 s, without a bump', () => {
    const r = playProgram(FULL_COURSE);
    assert.equal(r.endReason, 'landed');
    assert.equal(r.time.toFixed(2), '42.27');
    assert.deepEqual([r.score.total, r.score.max, r.score.complete], [300, 300, true]);
    assert.deepEqual(windows(r), ['1 at 4.86', '2 at 10.40', '3 at 16.25', '4 at 22.10']);
    assert.deepEqual([r.red, r.blue], [3, 0]);
    assert.deepEqual(r.said.slice(-3), [REFEREE_WORDS.landedHelipad(r.time), REFEREE_WORDS.bonus, REFEREE_WORDS.doubledTotal(150, 300)]);
    assert.deepEqual(r.logs, []);
  });

  test('a program that never takes off (a fly on the ground, then a wait) scores nothing and ends when the 3 minutes are over: 0 at 180.00 s', () => {
    const r = playProgram(prog(B.droneFly('forward', 100), B.wait(2)));
    assert.deepEqual([r.endReason, r.time, r.score.total, r.ticks], ['time', 180, 0, 18000]);
    assert.deepEqual(r.logs, [`warn: ${IO_WORDS.onGround}`]);
    assert.deepEqual(r.said, [REFEREE_WORDS.go('coded'), REFEREE_WORDS.programEnded, REFEREE_WORDS.endTime, REFEREE_WORDS.doubledTotal(0, 0)]);
  });

  test('a program that ends with the drone hovering: the run goes on; "Finished" 1 s after the program has ended stops it (playProgram finishAfterProgram)', () => {
    const r = playProgram(prog(B.droneTakeOff(), B.droneFly('forward', 200)), { finishAfterProgram: 1 });
    assert.equal(r.endReason, 'finished');
    assert.equal(r.time.toFixed(2), '8.88');
    assert.deepEqual([r.score.total, windows(r)], [40, ['1 at 6.36']]);
    assert.ok(r.said.includes(REFEREE_WORDS.programEnded));
    assert.equal(r.said.at(-2), REFEREE_WORDS.endFinished(r.time));
    const short = playProgram(prog(B.droneTakeOff(), B.droneFly('forward', 200)), { maxSeconds: 5 });
    assert.deepEqual([short.endReason, short.time], [null, 5]);
  });

  test('a stick touched in a coded run is a takeover: the program stops, the drone hovers, and the run is no longer doubled (20 of 150 when the time is up)', () => {
    const sim = createDroneSim({ kind: 'coded', program: EXAMPLE_2 });
    sim.go();
    tickUntil(sim, (s) => s.time >= 10, 11);
    sim.setSticks({ ...NO_STICKS, yaw: 0.2 });
    sim.step(1);
    sim.setSticks(NO_STICKS);
    tickUntil(sim, (s) => s.status === 'finished', 181);
    const score = sim.score();
    assert.deepEqual([sim.endReason, score.total, score.max, sim.doubled], ['time', 20, 150, false]);
    assert.equal(score.lines.find((l) => l.id === 'doubled')?.detail, 'Not doubled: the drone was flown by hand at 0:10.0.');
    assert.equal(sim.world.drone.mode, 'flying', 'it hovered until the end');
  });

  test('Land and Stop never cost the doubling: Stop at 10 s, Land at 12 s - the program stops, the drone lands where it is, and the run is still doubled when the time is up (40 of 300)', () => {
    const sim = createDroneSim({ kind: 'coded', program: EXAMPLE_2 });
    sim.go();
    tickUntil(sim, (s) => s.time >= 10, 11);
    assert.ok(sim.act('stop'));
    tickUntil(sim, (s) => s.time >= 12, 3);
    assert.ok(sim.act('land'));
    tickUntil(sim, (s) => s.status === 'finished', 181);
    const score = sim.score();
    assert.deepEqual([sim.endReason, score.total, score.max, sim.doubled], ['time', 40, 300, true]);
    assert.equal(sim.world.drone.mode, 'landed');
  });
});

describe('whole manual runs', () => {
  test('the time runs out in the air: the run ends at 180.00 s, the drone stays up, no landing points, the time of the run 3:00', () => {
    const r = playPilot(waypointPilot([T, to(110, 300, 60)]));
    assert.deepEqual([r.endReason, r.time, r.score.total, r.landedOnHelipad, r.score.time], ['time', 180, 20, false, 180]);
    assert.equal(r.said.at(-1), REFEREE_WORDS.endTime);
  });

  test('a perfect manual run, and a window skipped and then tried: windows 1, 2, 3, 4 and the bonus make 150 at 40.46 s; with window 3 before window 2, window 2 is "skipped" and the run makes 115', () => {
    const balls: PilotStep[] = [
      to(470, 200, 115),
      to(470, 150, 115),
      { hover: 0.4 },
      to(470, 190, 115),
      to(410, 190, 115),
      to(410, 150, 115),
      { hover: 0.4 },
      to(410, 190, 115),
      to(350, 190, 115),
      to(350, 150, 115),
      { hover: 0.4 },
      to(320, 150, 115),
      to(250, 100, 115),
      L,
    ];
    const perfect = playPilot(waypointPilot([T, to(110, 300, 80), to(230, 300, 90), to(230, 200, 90), to(350, 200, 115), to(350, 300, 115), to(470, 300, 140), to(470, 200, 140), ...balls]));
    assert.deepEqual([perfect.endReason, perfect.time.toFixed(2), perfect.score.total, perfect.score.complete], ['landed', '40.46', 150, true]);
    assert.deepEqual(windows(perfect), ['1 at 5.56', '2 at 10.56', '3 at 15.55', '4 at 20.54']);
    const skip = playPilot(waypointPilot([T, to(110, 300, 80), to(350, 300, 115), to(350, 200, 115), to(230, 200, 90), to(230, 300, 90), to(470, 300, 140), to(470, 200, 140), ...balls]));
    assert.deepEqual([skip.endReason, skip.time.toFixed(2), skip.score.total], ['landed', '44.47', 115]);
    assert.deepEqual(windows(skip), ['1 at 5.56', '3 at 12.56', '4 at 24.54']);
    assert.ok(skip.said.includes(REFEREE_WORDS.windowSkipped(2, 3)));
    assert.equal(skip.score.lines.find((l) => l.id === 'window-2')?.detail, 'Skipped: a later window has already scored.');
  });

  test('balls by touch: along the rail at height 97 the drone knocks all six off (3 red, 3 blue), then lands on the helipad: 30 at 21.49 s', () => {
    const r = playPilot(waypointPilot([T, to(320, 100, 97), to(320, 150, 97), to(530, 150, 97), to(530, 100, 97), to(250, 100, 80), L]));
    assert.deepEqual([r.endReason, r.time.toFixed(2), r.red, r.blue, r.score.total], ['landed', '21.49', 3, 3, 10 + 30 - 30 + 20]);
    assert.deepEqual(r.logs, [], 'it touched the balls, nothing else');
  });

  test('landings that score nothing: half on the helipad ("not completely"), on the bottom bar of window 2, on the ball rail - the run goes on (here Finished 0.5 s later)', () => {
    const half = playPilot(waypointPilot([T, to(280, 100, 80), L]), { finishAfterProgram: 0.5 });
    assert.deepEqual([half.endReason, half.score.total, half.landedOnHelipad], ['finished', 10, false]);
    assert.ok(half.said.includes(REFEREE_WORDS.landedBeside(false)));
    const bar = playPilot(waypointPilot([T, to(230, 250, 60), L]), { finishAfterProgram: 0.5 });
    assert.ok(bar.said.includes(REFEREE_WORDS.landedOnObstacle('the frame of window 2', false)));
    assert.deepEqual(bar.logs, [`event: ${REFEREE_WORDS.bump('the frame of window 2')}`]);
    const rail = playPilot(waypointPilot([T, to(425, 100, 100), to(425, 150, 100), L]), { finishAfterProgram: 0.5 });
    assert.ok(rail.said.includes(REFEREE_WORDS.landedOnObstacle('the ball rail', false)));
    for (const r of [half, bar, rail]) assert.equal(r.score.lines.find((l) => l.id === 'landing')?.points, 0);
  });

  test('a mistake of the test is never skipped silently: the waypoint pilot throws for a refused action (a restart while flying) and for a point to fly to while the drone is landed', () => {
    assert.throws(() => playPilot(waypointPilot([T, { action: 'restart' }])), /restart/);
    assert.throws(() => playPilot(waypointPilot([to(110, 300, 60)])), /step 1 flies to a point, but the drone is landed/);
    assert.throws(() => playPilot(waypointPilot([T, to(110, 200, 60), L, to(110, 300, 60)])), /step 4 flies to a point, but the drone is landed/);
  });
});

describe('programs for the other robot', () => {
  test('an mBot2 program on the drone does nothing: its blocks say once that the drone has none of these parts; the drone stays on the start pad (0 at 180 s)', () => {
    const mbot = B.program([B.script(B.whenStart(), [B.moveCm('forward', 20), B.turn('left', 90), B.driveRpm(50, -50), B.print('hello'), B.wait(1)])]);
    const r = playProgram(mbot);
    assert.deepEqual(r.logs, [`warn: ${IO_WORDS.notOnTheDrone}`]);
    assert.deepEqual([r.endReason, r.score.total], ['time', 0]);
  });

  test('a drone program on the Fire Rescue engine (an mBot2) says once per block that it is for the drone, does nothing, and the match ends as any match whose program has ended', () => {
    const program = B.program([
      B.script(B.whenRunStarts(), [
        B.withId(B.droneTakeOff(), 'up'),
        B.withId(B.droneFly('forward', 50), 'fly'),
        B.withId(B.droneTurn('left', 90), 'turn'),
        B.withId(B.droneSpeed(80), 'speed'),
        B.withId(B.droneLand(), 'down'),
        B.repeat(3, [B.withId(B.droneTakeOff(), 'again')]),
      ]),
    ]);
    const sim = createSimulation({ game: fireRescueGame, scenario: defaultScenario(), program });
    const pose = { ...sim.world.robot.pose };
    sim.start();
    sim.step(300);
    const warnings = sim.drainEvents().flatMap((e) => (e.type === 'log' && e.level !== 'info' ? [[e.level, e.text, e.blockId]] : []));
    assert.deepEqual(warnings, [
      ['warn', NOT_A_DRONE, 'up'],
      ['warn', NOT_A_DRONE, 'fly'],
      ['warn', NOT_A_DRONE, 'turn'],
      ['warn', NOT_A_DRONE, 'speed'],
      ['warn', NOT_A_DRONE, 'down'],
      ['warn', NOT_A_DRONE, 'again'],
    ]);
    assert.deepEqual(sim.world.robot.pose, pose, 'the robot did not move');
    assert.deepEqual([sim.status, sim.finishReason], ['finished', 'program-ended']);
    assert.deepEqual(sim.vm.errors(), []);
  });
});

describe('the same inputs, the same run', () => {
  test('two coded runs of the same program and two manual runs of the same pilot are the same, line for line', () => {
    const coded = (): string => JSON.stringify(playProgram(FULL_COURSE));
    assert.equal(coded(), coded());
    const manual = (): string => JSON.stringify(playPilot(waypointPilot(EXAMPLE_1)));
    assert.equal(manual(), manual());
  });

  test('a 3-minute run costs a few milliseconds: the full course and a whole 3-minute run headless in under 1 s of processor time together', () => {
    // (processor time, not the clock on the wall, which a busy machine stretches)
    const started = process.cpuUsage();
    playProgram(FULL_COURSE);
    const sim: DroneSim = createDroneSim({ kind: 'manual' });
    sim.go();
    sim.act('take-off');
    sim.step(DRONE.RUN_SECONDS / DRONE.DT);
    assert.equal(sim.endReason, 'time');
    const used = process.cpuUsage(started);
    assert.ok((used.user + used.system) / 1000 < 1000, `${((used.user + used.system) / 1000).toFixed(0)} ms`);
  });
});
