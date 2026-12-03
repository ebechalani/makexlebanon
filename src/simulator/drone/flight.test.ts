/**
 * The flight model of the Drone simulator (./flight.ts), measured tick by tick (design 4 and 10.2):
 *   - the sticks: speeds, accelerations, what a released stick does, the curve of the touch pads;
 *   - take-off and landing: the spin-up, the height, a take-off from a bar, a take-off under a bar
 *     that gives up, landings on the floor, on a bar, on the rail and on a holder (556 of them), a
 *     landing that cannot get lower;
 *   - collisions: the net on its six sides, the bounce, no way through a bar (5440 flights), and a
 *     landed drone that keeps what it touched (no new bump at its take-off);
 *   - the balls: touch, and the air of the propellers;
 *   - the block follower, through the drone's robot (./io.ts) as a block uses it: how long a fly
 *     and a turn take, a turn of 270 degrees, ten short moves, a move into a frame that gives up,
 *     flies aimed beyond the net that give up instead of sliding along it;
 *   - the same inputs give the same flight, and a 3-minute run costs a few milliseconds of
 *     processor time.
 * The numbers pinned here were measured on this model; the design's prototype gave nearly the same
 * (the take-off here waits exactly 50 ticks before it climbs, one more than the prototype).
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { DroneIO } from '../core/io';
import { BALLS, OBSTACLES, REST_Z, WINDOWS, type BoxName } from './field';
import {
  HOLD,
  NO_STICKS,
  approach,
  createWorld,
  heightOf,
  isFlying,
  moveTarget,
  shapeTouchSticks,
  startLanding,
  startTakeOff,
  stepFlight,
  stickCurve,
  updateCommand,
  wantedForCommand,
  wantedFromSticks,
  type DroneWorld,
  type FlightEvent,
  type Sticks,
  type Wanted,
} from './flight';
import { createDroneIO } from './io';
import { DRONE } from './numbers';
import { airborneWorld } from './test-helpers';

const DT = DRONE.DT;
const H = DRONE.DRONE_HEIGHT / 2;

// =============================================================================================
// Helpers
// =============================================================================================

/** `n` ticks of the flight model alone with the same wanted velocity (or one worked out before every tick); returns the events. */
function fly(world: DroneWorld, wanted: Wanted | ((world: DroneWorld) => Wanted), n = 1): FlightEvent[] {
  const events: FlightEvent[] = [];
  for (let i = 0; i < n; i++) {
    events.push(...stepFlight(world, typeof wanted === 'function' ? wanted(world) : wanted));
    world.tick++;
  }
  return events;
}

/** The sticks as the model reads them, every tick (the yaw may change). */
const sticks =
  (s: Partial<Sticks>) =>
  (world: DroneWorld): Wanted =>
    wantedFromSticks(world.drone, { ...NO_STICKS, ...s });

const speedOf = (world: DroneWorld): number => Math.hypot(world.drone.vx, world.drone.vy);

/** Ticks until `done` (at most `limit`); returns how many. */
function ticksUntil(world: DroneWorld, wanted: Wanted | ((world: DroneWorld) => Wanted), done: (world: DroneWorld) => boolean, limit = 20000): number {
  let n = 0;
  while (!done(world)) {
    assert.ok(n < limit, `not done after ${limit} ticks`);
    fly(world, wanted);
    n++;
  }
  return n;
}

/** The drone's robot of a world, as the blocks use it (no program: the test asks it directly). */
function droneOf(world: DroneWorld): { drone: DroneIO; logs: string[] } {
  const logs: string[] = [];
  const io = createDroneIO({ world, time: () => world.tick * DT, log: (level, text) => logs.push(`${level}: ${text}`) });
  return { drone: io.drone, logs };
}

/** One tick of a coded run without the interpreter: the command's velocity, the step, the command checked. */
function commandTick(world: DroneWorld): ReturnType<typeof updateCommand> {
  stepFlight(world, wantedForCommand(world.drone, world.command, world.speed));
  const state = updateCommand(world);
  world.tick++;
  return state;
}

/** Ticks until the drone's last command is done; returns how many, and the ticks in which it gave up. */
function untilDone(world: DroneWorld, drone: DroneIO, watch?: (world: DroneWorld) => void): { ticks: number; gaveUp: number[] } {
  const gaveUp: number[] = [];
  let ticks = 0;
  while (!drone.moveDone()) {
    assert.ok(ticks < 20000, 'the command never ends');
    if (commandTick(world) === 'gave-up') gaveUp.push(ticks + 1);
    ticks++;
    watch?.(world);
  }
  return { ticks, gaveUp };
}

const box = (what: BoxName) => {
  const found = OBSTACLES.find((b) => b.what === what);
  assert.ok(found, what);
  return found;
};

// =============================================================================================
// The sticks
// =============================================================================================

describe('the sticks (mode 2)', () => {
  test('a full stick forward reaches 100 cm/s in 0.50 s; released, the drone stops in 0.50 s within 24.5 cm and holds exactly there', () => {
    const world = airborneWorld({ x: 300, y: 50 });
    const accelerating = ticksUntil(world, sticks({ pitch: 1 }), (w) => speedOf(w) >= 100 - 1e-9);
    assert.equal(accelerating, 50);
    assert.ok(Math.abs(world.drone.vy - 100) < 1e-9 && world.drone.vx === 0);
    const y = world.drone.y;
    const braking = ticksUntil(world, sticks({}), (w) => speedOf(w) === 0);
    assert.equal(braking, 50);
    assert.ok(Math.abs(world.drone.y - y - 24.5) < 1e-9, `${world.drone.y - y}`);
    const stop = { ...world.drone };
    fly(world, sticks({}), 100);
    assert.deepEqual([world.drone.x, world.drone.y, world.drone.z], [stop.x, stop.y, stop.z], 'no drift');
  });

  test('a held key (60 %) flies at 60 cm/s and stops within 8.7 cm; with Shift (25 %) 25 cm/s and 1.44 cm', () => {
    for (const [share, cm] of [
      [DRONE.KEY_SHARE, 8.7],
      [DRONE.FINE_SHARE, 1.44],
    ]) {
      const world = airborneWorld({ x: 300, y: 50 });
      ticksUntil(world, sticks({ pitch: share }), (w) => speedOf(w) >= share * 100 - 1e-9);
      fly(world, sticks({ pitch: share }), 10);
      assert.ok(Math.abs(world.drone.vy - share * 100) < 1e-9);
      const y = world.drone.y;
      ticksUntil(world, sticks({}), (w) => speedOf(w) === 0);
      assert.ok(Math.abs(world.drone.y - y - cm) < 1e-9, `${share}: ${world.drone.y - y}`);
    }
  });

  test('full throttle climbs at 60 cm/s (reached in 0.40 s); a full turn stick turns 90 degrees per second and, released, stops within 6.3 degrees', () => {
    const world = airborneWorld({ x: 300, y: 200 });
    assert.equal(
      ticksUntil(world, sticks({ throttle: 1 }), (w) => w.drone.vz >= 60 - 1e-9),
      40,
    );
    fly(world, sticks({ throttle: -1 }), 100);
    assert.ok(Math.abs(world.drone.vz + 60) < 1e-9);
    fly(world, sticks({}), 50);
    ticksUntil(world, sticks({ yaw: 1 }), (w) => w.drone.yawRate >= 90 - 1e-9);
    const yaw = world.drone.yaw;
    assert.equal(
      ticksUntil(world, sticks({}), (w) => w.drone.yawRate === 0),
      15,
    );
    assert.ok(Math.abs(world.drone.yaw - yaw - 6.3) < 1e-9);
  });

  test('forward and sideways are seen from the drone; a full diagonal is not faster than a full stick (100 cm/s); released sticks want nothing', () => {
    const d = airborneWorld().drone;
    const at = (yaw: number, s: Partial<Sticks>): number[] => {
      const w = wantedFromSticks({ ...d, yaw }, { ...NO_STICKS, ...s });
      return [w.vx, w.vy, w.vz, w.yawRate].map((v) => Math.round(v * 1e9) / 1e9 + 0);
    };
    assert.deepEqual(at(0, { pitch: 1 }), [0, 100, 0, 0]);
    assert.deepEqual(at(0, { roll: 1 }), [100, 0, 0, 0]);
    assert.deepEqual(at(90, { pitch: 1 }), [100, 0, 0, 0], 'nose to the right: forward is +x');
    assert.deepEqual(at(90, { roll: 1 }), [0, -100, 0, 0], "nose to the right: its right is towards the pilot");
    assert.deepEqual(at(180, { pitch: 0.5 }), [0, -50, 0, 0]);
    assert.deepEqual(at(0, { throttle: -0.5, yaw: 0.5 }), [0, 0, -30, 45]);
    const diagonal = wantedFromSticks(d, { ...NO_STICKS, pitch: 1, roll: 1 });
    assert.ok(Math.abs(Math.hypot(diagonal.vx, diagonal.vy) - 100) < 1e-9);
    const keys = wantedFromSticks(d, { ...NO_STICKS, pitch: DRONE.KEY_SHARE / Math.SQRT2, roll: DRONE.KEY_SHARE / Math.SQRT2 });
    assert.ok(Math.abs(Math.hypot(keys.vx, keys.vy) - 60) < 1e-9, 'two keys of the keyboard (each x 1/sqrt 2): 60 cm/s along the diagonal');
    assert.deepEqual(wantedFromSticks(d, NO_STICKS), { vx: 0, vy: 0, vz: 0, yawRate: 0 });
  });

  test('the touch curve: nothing inside the dead zone (0.1), then s x (0.4 + 0.6 |s|) - half a stick gives 35 %, a full one 100 %; the right pad as one vector', () => {
    assert.equal(stickCurve(0), 0);
    assert.equal(stickCurve(0.0999), 0);
    assert.equal(stickCurve(Number.NaN), 0);
    assert.ok(Math.abs(stickCurve(0.1) - 0.046) < 1e-12);
    assert.ok(Math.abs(stickCurve(0.5) - 0.35) < 1e-12);
    assert.ok(Math.abs(stickCurve(-0.5) + 0.35) < 1e-12);
    assert.equal(stickCurve(1), 1);
    assert.equal(stickCurve(-1), -1);
    // the left pad per axis, the right pad along its own direction (a diagonal follows the same curve)
    const shaped = shapeTouchSticks({ throttle: 0.5, yaw: 0.05, pitch: 0.3, roll: 0.4 });
    assert.ok(Math.abs(shaped.throttle - 0.35) < 1e-12);
    assert.equal(shaped.yaw, 0);
    assert.ok(Math.abs(shaped.pitch - 0.21) < 1e-12 && Math.abs(shaped.roll - 0.28) < 1e-12, JSON.stringify(shaped));
    assert.deepEqual(shapeTouchSticks({ throttle: 1, yaw: -1, pitch: 0.6, roll: 0.8 }), { throttle: 1, yaw: -1, pitch: 0.6, roll: 0.8 });
    assert.deepEqual(shapeTouchSticks({ throttle: 0, yaw: 0, pitch: 0.05, roll: 0.05 }), NO_STICKS, 'both under the dead zone together');
  });
});

// =============================================================================================
// Take-off and landing
// =============================================================================================

describe('take-off and landing', () => {
  test('take-off from the start pad: 0.50 s of spin-up on the ground, lifted off at 0.62 s, flying at height 79.50 (80 +- 0.5) after 2.70 s; height = the underside', () => {
    const world = createWorld();
    const d = world.drone;
    assert.equal(heightOf(d), 0);
    assert.ok(!isFlying(d));
    assert.ok(startTakeOff(d));
    assert.ok(!startTakeOff(d), 'not twice');
    assert.equal(d.mode, 'taking-off');
    assert.ok(isFlying(d), 'the motors run');
    assert.deepEqual([d.takeOffFrom, d.restHeight, d.climbTo], ['start-pad', 0, 82.5]);
    const events: Array<{ tick: number; event: FlightEvent }> = [];
    let firstRise = 0;
    for (let t = 1; d.mode === 'taking-off'; t++) {
      for (const event of fly(world, HOLD)) events.push({ tick: t, event });
      if (firstRise === 0 && d.z > REST_Z) firstRise = t;
      assert.ok(t < 1000);
    }
    assert.equal(firstRise, 51, 'the climb starts after exactly 50 ticks');
    assert.deepEqual(events, [{ tick: 62, event: { type: 'lift-off', from: 'start-pad' } }]);
    assert.equal(world.tick, 270);
    assert.equal(d.mode, 'flying');
    assert.ok(Math.abs(heightOf(d) - 80) <= 0.5, `${heightOf(d)}`);
    assert.equal(Math.round(heightOf(d) * 100) / 100, 79.5);
    assert.ok(d.liftedOff && !d.takeOffGaveUp);
  });

  test('take-off from the top of a bar climbs 20 cm above it: from the top of window 4 (171.5) to 191.5; from the floor elsewhere, to 80', () => {
    const top = box('w4-top');
    const world = createWorld();
    Object.assign(world.drone, { x: 470, y: 250, z: top.z1 + H, restOn: 'w4-top' });
    startTakeOff(world.drone);
    assert.deepEqual([world.drone.takeOffFrom, world.drone.restHeight, world.drone.climbTo], ['obstacle', 171.5, 171.5 + 20 + H]);
    const events: Array<{ tick: number; event: FlightEvent }> = [];
    for (let t = 1; t <= 400; t++) for (const event of fly(world, HOLD)) events.push({ tick: t, event });
    assert.deepEqual(events, [{ tick: 62, event: { type: 'lift-off', from: 'obstacle' } }]);
    assert.equal(world.drone.mode, 'flying');
    assert.ok(heightOf(world.drone) >= 191 && heightOf(world.drone) <= 191.5 + 1e-9, `${heightOf(world.drone)}`);
    const floor = createWorld();
    Object.assign(floor.drone, { x: 300, y: 300 });
    startTakeOff(floor.drone);
    assert.deepEqual([floor.drone.takeOffFrom, floor.drone.climbTo], ['floor', 82.5]);
  });

  test('a take-off on the floor under the bottom bar of window 1 gives up after 1 s without rising: flying at 2.19 s, height 13.5, holding where it is (climbTo = its z)', () => {
    const world = createWorld();
    Object.assign(world.drone, { x: 110, y: 250 });
    startTakeOff(world.drone);
    const t = ticksUntil(world, HOLD, (w) => w.drone.mode !== 'taking-off', 2000);
    assert.equal(t, 219);
    const d = world.drone;
    assert.equal(d.mode, 'flying');
    assert.ok(d.takeOffGaveUp);
    assert.equal(d.climbTo, d.z);
    assert.ok(Math.abs(heightOf(d) - 13.5) < 1e-9, `${heightOf(d)}`);
    // (under the bar: its underside 18.5, the drone's top 18.5)
    assert.ok(Math.abs(d.z + H - box('w1-bottom').z0) < 1e-9);
    assert.ok(world.bumps >= 1);
  });

  test('a landing goes down at 40 cm/s and ends on the floor (1.38 s from height 50): motors stopped, speeds 0, the event says where', () => {
    const world = airborneWorld({ x: 300, y: 50, height: 50 });
    assert.ok(startLanding(world.drone));
    assert.ok(!startLanding(world.drone), 'not while landing');
    let fastest = 0;
    const t = ticksUntil(
      world,
      (w) => {
        fastest = Math.min(fastest, w.drone.vz);
        return HOLD;
      },
      (w) => w.drone.mode === 'landed',
    );
    assert.equal(t, 138);
    assert.equal(fastest, -40);
    const d = world.drone;
    assert.deepEqual([d.x, d.y, d.z, d.vx, d.vy, d.vz, d.yawRate, d.restOn], [300, 50, REST_Z, 0, 0, 0, 0, 'floor']);
    assert.ok(!startLanding(d), 'not when landed');
    // the event: on the helipad, on the start pad, elsewhere
    const where = (x: number, y: number): FlightEvent[] => {
      const w = airborneWorld({ x, y, height: 5 });
      startLanding(w.drone);
      return fly(w, HOLD, 100).filter((e) => e.type === 'landed');
    };
    assert.deepEqual(where(250, 100), [{ type: 'landed', on: 'floor', onHelipad: true, onStartPad: false }]);
    assert.deepEqual(where(110, 100), [{ type: 'landed', on: 'floor', onHelipad: false, onStartPad: true }]);
    assert.deepEqual(where(280, 100), [{ type: 'landed', on: 'floor', onHelipad: false, onStartPad: false }]);
  });

  test('a landing over a bar ends on it, never through it: on the bottom bar of window 2 at height 55, on holder 1 at 95 (the ball blown off on the way down)', () => {
    const world = airborneWorld({ x: 230, y: 250, height: 60 });
    startLanding(world.drone);
    const events: FlightEvent[] = [];
    while (world.drone.mode !== 'landed') {
      events.push(...fly(world, HOLD));
      assert.ok(heightOf(world.drone) >= 55 - 1e-6, 'never below the top of the bar');
      assert.ok(world.tick < 300);
    }
    assert.deepEqual(events, [
      { type: 'bump', what: 'w2-bottom' },
      { type: 'landed', on: 'w2-bottom', onHelipad: false, onStartPad: false },
    ]);
    assert.equal(world.drone.restOn, 'w2-bottom');
    assert.ok(Math.abs(heightOf(world.drone) - 55) < 1e-6);
    const holder = airborneWorld({ x: 350, y: 150, height: 110 });
    startLanding(holder.drone);
    const landing = fly(holder, HOLD, 100);
    assert.deepEqual(landing, [
      { type: 'ball', index: 0, why: 'air' },
      { type: 'bump', what: 'holder-1' },
      { type: 'landed', on: 'holder-1', onHelipad: false, onStartPad: false },
    ]);
    assert.equal(heightOf(holder.drone), 95);
  });

  test('the landing grid: 556 landings over the rail and over the bars of window 2 all end on a box within 1 s, found by the support test, never by the give-up (rail strip 201, holder 1 85, w2-bottom 135, w2-top 135; the longest 0.66 s)', () => {
    const on = new Map<string, number>();
    let longest = 0;
    let count = 0;
    const land = (x: number, y: number, height: number): void => {
      const world = airborneWorld({ x, y, height });
      startLanding(world.drone);
      let ticks = 0;
      let landed: FlightEvent | null = null;
      while (world.drone.mode !== 'landed') {
        for (const event of fly(world, HOLD)) if (event.type === 'landed') landed = event;
        ticks++;
        assert.ok(ticks <= 100, `(${x}, ${y}) from ${height}: still landing after 1 s`);
      }
      assert.ok(landed && landed.type === 'landed' && landed.on !== 'floor', `(${x}, ${y}) from ${height}: on a box`);
      const support = box(landed.on as BoxName);
      // the support test found it: the underside on its top, the round body over it - not the give-up
      assert.ok(world.drone.stillTime < DRONE.GIVE_UP, `(${x}, ${y}) from ${height}: not by the give-up`);
      assert.ok(Math.abs(heightOf(world.drone) - support.z1) <= 1e-6);
      on.set(landed.on, (on.get(landed.on) ?? 0) + 1);
      longest = Math.max(longest, ticks);
      count++;
    };
    for (const x of [335.5, 337, 345, 350, 352.5, 356, 365, 395, 425, 455, 485, 512, 514.5]) for (let k = 0; k <= 21; k++) land(x, 150 + 0.5 * k, 110);
    for (const x of [200, 230, 260]) for (let k = 0; k <= 44; k++) for (const height of [60, 140]) land(x, 239 + 0.5 * k, height);
    assert.equal(count, 556);
    assert.deepEqual(Object.fromEntries(on), { 'rail-strip': 201, 'holder-1': 85, 'w2-bottom': 135, 'w2-top': 135 });
    assert.equal(longest, 66);
  });

  test('a landing that cannot get any lower (the test puts it back every tick) ends by the give-up after 1 s, where it is', () => {
    const world = airborneWorld({ x: 300, y: 50, height: 50 });
    startLanding(world.drone);
    const z = world.drone.z;
    const events: FlightEvent[] = [];
    let ticks = 0;
    while (isFlying(world.drone)) {
      events.push(...fly(world, HOLD));
      ticks++;
      if (isFlying(world.drone)) Object.assign(world.drone, { z, vz: 0 });
      assert.ok(ticks < 500);
    }
    // one tick that got lower, then 100 ticks (1 s) that did not
    assert.equal(ticks, 101);
    assert.deepEqual(events, [{ type: 'landed', on: 'floor', onHelipad: false, onStartPad: false }]);
    assert.ok(heightOf(world.drone) > 49);
  });

  test('heightOf is the underside above the floor, never below 0; isFlying while the motors run (taking off, flying, landing)', () => {
    const d = createWorld().drone;
    assert.equal(heightOf({ ...d, z: 2 }), 0);
    assert.equal(heightOf({ ...d, z: 52.5 }), 50);
    for (const mode of ['taking-off', 'flying', 'landing'] as const) assert.ok(isFlying({ ...d, mode }));
    assert.ok(!isFlying(d));
  });
});

// =============================================================================================
// Collisions
// =============================================================================================

describe('collisions', () => {
  test('the net is closed on all six sides: the walls at 9 cm from x 0 / 600 and y 0 / 400, the roof 250 (the underside at most 245), the floor; contacts with the net are bumps, the floor is not', () => {
    const cases: Array<[Wanted, number[]]> = [
      [{ vx: -100, vy: 0, vz: 0, yawRate: 0 }, [9, 200, 102.5]],
      [{ vx: 100, vy: 0, vz: 0, yawRate: 0 }, [591, 200, 102.5]],
      [{ vx: 0, vy: -100, vz: 0, yawRate: 0 }, [300, 9, 102.5]],
      [{ vx: 0, vy: 100, vz: 0, yawRate: 0 }, [300, 391, 102.5]],
      [{ vx: 0, vy: 0, vz: 60, yawRate: 0 }, [300, 200, 247.5]],
    ];
    for (const [wanted, end] of cases) {
      const world = airborneWorld({ x: 300, y: 200, height: 100 });
      const events = fly(world, wanted, 600);
      assert.deepEqual([world.drone.x, world.drone.y, world.drone.z], end, JSON.stringify(wanted));
      assert.ok(events.length >= 1 && events.every((e) => e.type === 'bump' && e.what === 'net'), JSON.stringify(events));
      assert.deepEqual([...world.touching], ['net']);
    }
    const floor = airborneWorld({ x: 300, y: 200, height: 100 });
    const events = fly(floor, { vx: 0, vy: 0, vz: -60, yawRate: 0 }, 600);
    assert.deepEqual(events, []);
    assert.equal(floor.drone.z, REST_Z);
    assert.equal(floor.drone.vz, 0);
    assert.equal(floor.drone.mode, 'flying', 'touching the floor is no landing');
  });

  test('a bounce gives back 0.3 of the speed into the obstacle: into the net at 50 cm/s, back at 15; into the roof at 50, down at 15', () => {
    const wall = airborneWorld({ x: 300, y: 390.9 });
    wall.drone.vy = 50;
    assert.deepEqual(stepFlight(wall, { vx: 0, vy: 50, vz: 0, yawRate: 0 }), [{ type: 'bump', what: 'net' }]);
    assert.equal(wall.drone.y, 391);
    assert.ok(Math.abs(wall.drone.vy + 15) < 1e-9);
    const roof = airborneWorld({ x: 300, y: 200, height: 244.9 });
    roof.drone.vz = 50;
    stepFlight(roof, { vx: 0, vy: 0, vz: 50, yawRate: 0 });
    assert.equal(roof.drone.z, 247.5);
    assert.ok(Math.abs(roof.drone.vz + 15) < 1e-9);
    assert.equal(DRONE.BOUNCE, 0.3);
  });

  test('no tunnelling: 5440 head-on flights at bars (window 4 top and side, window 1 bottom, the rail strip, a holder) at 50, 100, 153.6 and 300 cm/s, 17 offsets, 16 phases - never straight through; deepest overlap 1.5 cm up to 153.6 cm/s, 2.9 cm at 300', () => {
    const BAR = DRONE.FRAME_BAR;
    const R = DRONE.DRONE_RADIUS;
    let through = 0;
    let flights = 0;
    const deepest = new Map<number, number>();
    for (const speed of [50, 100, 153.6, 300]) {
      for (let phase = 0; phase < 16; phase++) {
        for (const target of ['w4-top', 'w4-side', 'w1-bottom', 'rail-strip', 'holder'] as const) {
          for (let k = -8; k <= 8; k++) {
            const off = k * 0.5;
            const world = airborneWorld();
            const d = world.drone;
            // (the middle of the bar, and up to 4 cm beside its middle line; the bar is 6.5 thick, the rail 4, the drone 5)
            let wall = DRONE.WINDOW_ROW_Y - BAR / 2;
            if (target === 'w4-top') Object.assign(d, { x: 470, z: 165 + BAR / 2 + off });
            else if (target === 'w4-side') Object.assign(d, { x: 470 + 25 + BAR / 2 + off, z: 140 });
            else if (target === 'w1-bottom') Object.assign(d, { x: 110, z: 25 - BAR / 2 + off });
            else if (target === 'rail-strip') {
              Object.assign(d, { x: 425, z: 87 + off * 0.5 });
              wall = 148;
            } else {
              Object.assign(d, { x: 410 + off * 0.5, z: 92 });
              wall = 148;
            }
            d.y = wall - R - 20 - (phase / 16) * speed * DT;
            d.vy = speed;
            const x = d.x;
            const z = d.z;
            let passed = false;
            for (let i = 0; i < 400; i++) {
              stepFlight(world, { vx: 0, vy: speed, vz: 0, yawRate: 0 });
              world.tick++;
              if (d.y - R > wall + BAR) passed = true;
            }
            // through = on the far side without having slid over, under or round the bar
            if (passed && Math.abs(d.z - z) <= 1e-6 && Math.abs(d.x - x) <= 1e-6) through++;
            const group = speed > 153.6 ? 300 : 153.6;
            deepest.set(group, Math.max(deepest.get(group) ?? 0, world.maxOverlap));
            flights++;
          }
        }
      }
    }
    assert.equal(flights, 5440);
    assert.equal(through, 0);
    assert.ok((deepest.get(153.6) ?? 99) <= 1.6, `${deepest.get(153.6)}`);
    assert.ok((deepest.get(300) ?? 99) <= 3, `${deepest.get(300)}`);
    // (the deepest overlap is one tick of travel: 1.536 cm at 153.6 cm/s, 3 cm at 300)
    assert.ok(Math.abs((deepest.get(153.6) ?? 0) - 1.504) < 1e-9, `${deepest.get(153.6)}`);
    assert.ok(Math.abs((deepest.get(300) ?? 0) - 2.875) < 1e-9, `${deepest.get(300)}`);
  });

  test('after every tick the drone is out of every box (at most a rounding error inside): 320 flights pushed diagonally into the corners of the four frames', () => {
    const R = DRONE.DRONE_RADIUS;
    let left = 0;
    let bumps = 0;
    for (const w of WINDOWS) {
      for (const [sx, sz] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        for (let k = 0; k < 20; k++) {
          const world = airborneWorld({ x: w.x + sx * (w.opening / 2 - 12 + k * 0.3), y: 230, height: sz < 0 ? w.bottom + 3 - k * 0.3 : w.top - 8 + k * 0.3 });
          for (let i = 0; i < 300; i++) {
            stepFlight(world, { vx: sx * 30, vy: 40, vz: sz * 30, yawRate: 0 });
            const d = world.drone;
            for (const b of OBSTACLES) {
              const oz = Math.min(d.z + H - b.z0, b.z1 - (d.z - H));
              const dist = Math.hypot(d.x - Math.max(b.x0, Math.min(b.x1, d.x)), d.y - Math.max(b.y0, Math.min(b.y1, d.y)));
              if (oz > 0 && dist < R) left = Math.max(left, Math.min(oz, R - dist));
            }
          }
          bumps += world.bumps;
        }
      }
    }
    assert.ok(bumps >= 320, 'every flight pushed into the frame');
    assert.ok(left < 1e-9, `${left}`);
  });

  test('a bump is said when a contact starts: pushed against a bar, the drone bounces off it three times (0.88, 1.03, 1.07 s), then rests against it - no more bump in the next 1.9 s', () => {
    const world = airborneWorld({ x: 153.25, y: 200, height: 60 });
    const bumps: number[] = [];
    for (let t = 1; t <= 300; t++) for (const event of fly(world, { vx: 0, vy: 50, vz: 0, yawRate: 0 })) if (event.type === 'bump' && event.what === 'w1-right') bumps.push(t);
    assert.deepEqual(bumps, [88, 103, 107]);
    assert.equal(world.bumps, 3);
    assert.deepEqual([...world.touching], ['w1-right']);
    assert.ok(Math.abs(world.drone.y - (DRONE.WINDOW_ROW_Y - DRONE.FRAME_BAR / 2 - DRONE.DRONE_RADIUS)) < 1e-9, 'held in front of the bar');
  });

  test('a landed drone keeps what it touched: landed on the bottom bar of window 2 against its left side (a bump of each), it takes off again along that side without a new bump', () => {
    // (the round body overlaps the side post by 0.19 cm: pushed off it at once)
    const world = airborneWorld({ x: 200, y: 239.5, height: 60 });
    startLanding(world.drone);
    const events = fly(world, HOLD, 100);
    assert.equal(world.drone.restOn, 'w2-bottom');
    assert.deepEqual(
      events.filter((e) => e.type === 'bump'),
      [
        { type: 'bump', what: 'w2-left' },
        { type: 'bump', what: 'w2-bottom' },
      ],
    );
    fly(world, HOLD, 50);
    assert.deepEqual([...world.touching].sort(), ['w2-bottom', 'w2-left'], 'resting on the bar, against the side');
    assert.ok(startTakeOff(world.drone));
    const after = fly(world, HOLD, 300);
    assert.equal(world.drone.mode, 'flying');
    assert.deepEqual(
      after.filter((e) => e.type === 'bump'),
      [],
      'the take-off is no new contact (a drone that forgot it would say "Bumped into the frame of window 2" again)',
    );
    assert.equal(world.bumps, 2);
  });
});

// =============================================================================================
// The balls
// =============================================================================================

describe('the balls', () => {
  test('touch: the round body nearer than 3.5 cm to the middle of a ball makes it fall at once - from the side (12.49 cm from its middle, not 12.51) or from above (the underside 101.49 high, not 101.5)', () => {
    const side = airborneWorld({ x: 350, y: 150 - 12.49, height: 95.5 });
    assert.deepEqual(stepFlight(side, HOLD), [{ type: 'ball', index: 0, why: 'touch' }]);
    assert.deepEqual(side.balls[0], { fallen: true, time: DT, why: 'touch', wash: 0 });
    const near = airborneWorld({ x: 350, y: 150 - 12.51, height: 95.5 });
    assert.deepEqual(stepFlight(near, HOLD), []);
    const above = airborneWorld({ x: 350, y: 150, height: 101.49 });
    assert.deepEqual(stepFlight(above, HOLD), [{ type: 'ball', index: 0, why: 'touch' }]);
    const over = airborneWorld({ x: 350, y: 150, height: 101.5 });
    assert.deepEqual(stepFlight(over, HOLD), []);
    assert.equal(over.balls[0].fallen, false);
  });

  test('air: the middle of the drone within 12 cm of a ball, its underside 0 to 25 cm above the ball (101.5 to 126.5 high), for 0.30 s without a break - 0.29 s is not enough', () => {
    const hover = (dx: number, height: number, ticks: number): DroneWorld => {
      const world = airborneWorld({ x: 350 + dx, y: 150, height });
      fly(world, HOLD, ticks);
      return world;
    };
    assert.equal(hover(0, 110, 29).balls[0].fallen, false);
    const fell = hover(0, 110, 30);
    assert.deepEqual(fell.balls[0], { fallen: true, time: 0.3, why: 'air', wash: fell.balls[0].wash });
    assert.ok(Math.abs(fell.balls[0].wash - 0.3) < 1e-9);
    assert.equal(hover(12, 110, 30).balls[0].why, 'air');
    assert.equal(hover(12.01, 110, 30).balls[0].fallen, false);
    assert.equal(hover(0, 126.5, 30).balls[0].why, 'air');
    assert.equal(hover(0, 126.51, 30).balls[0].fallen, false);
    // a break starts the 0.3 s again
    const world = airborneWorld({ x: 350, y: 150, height: 110 });
    fly(world, HOLD, 20);
    world.drone.x = 370;
    fly(world, HOLD, 1);
    assert.equal(world.balls[0].wash, 0);
    world.drone.x = 350;
    fly(world, HOLD, 29);
    assert.equal(world.balls[0].fallen, false);
    fly(world, HOLD, 1);
    assert.equal(world.balls[0].why, 'air');
  });

  test('a landed tick is a break of the air rule: every ball\'s timer goes back to 0 (the motors are stopped); a fallen ball never comes back', () => {
    const world = airborneWorld({ x: 380, y: 150, height: 110 });
    fly(world, HOLD, 20);
    assert.ok(world.balls[1].wash > 0.19);
    world.drone.mode = 'landed';
    assert.deepEqual(stepFlight(world, HOLD), []);
    assert.deepEqual(
      world.balls.map((b) => b.wash),
      [0, 0, 0, 0, 0, 0],
    );
    const fallen = airborneWorld({ x: 350, y: 150, height: 101 });
    fly(fallen, HOLD, 1);
    const ball = { ...fallen.balls[0] };
    assert.equal(ball.why, 'touch');
    fly(fallen, HOLD, 100);
    assert.deepEqual(fallen.balls[0], ball);
  });

  test('the careless path along the rail, 11 cm above the balls (take off, up 32.5, right 240, forward 50, right 150): at 50 cm/s all six fall by the air rule; at 100 cm/s only the first and the last; 36 cm above (height 137.5, 30 cm/s) none', () => {
    const path = (speed: number, up: number): string => {
      const world = createWorld();
      const { drone } = droneOf(world);
      drone.setSpeed(speed);
      drone.takeOff();
      untilDone(world, drone);
      drone.move('up', up);
      untilDone(world, drone);
      for (const [direction, cm] of [
        ['right', 240],
        ['forward', 50],
        ['right', 150],
      ] as const) {
        drone.move(direction, cm);
        untilDone(world, drone);
      }
      assert.equal(world.bumps, 0);
      return world.balls.map((b, i) => (b.fallen ? `${BALLS[i].colour}:${b.why}` : '-')).join(' ');
    };
    assert.equal(path(50, 32.5), 'red:air blue:air red:air blue:air red:air blue:air');
    assert.equal(path(100, 32.5), 'red:air - - - - blue:air');
    assert.equal(path(30, 57.5), '- - - - - -');
  });
});

// =============================================================================================
// The block follower
// =============================================================================================

describe('the block follower (coded runs), through the drone\'s robot', () => {
  test('where a fly ends, seen from the drone: forward along its nose, right to its right, up and down straight; negative goes the other way', () => {
    const at0 = { x: 100, y: 100, z: 50, yaw: 0 };
    const at90 = { ...at0, yaw: 90 };
    const round = (t: { x: number; y: number; z: number; yaw: number }): number[] => [t.x, t.y, t.z, t.yaw].map((v) => Math.round(v * 1e9) / 1e9 + 0);
    assert.deepEqual(round(moveTarget(at0, 'forward', 30)), [100, 130, 50, 0]);
    assert.deepEqual(round(moveTarget(at0, 'back', 30)), [100, 70, 50, 0]);
    assert.deepEqual(round(moveTarget(at0, 'right', 30)), [130, 100, 50, 0]);
    assert.deepEqual(round(moveTarget(at0, 'left', 30)), [70, 100, 50, 0]);
    assert.deepEqual(round(moveTarget(at0, 'up', 30)), [100, 100, 80, 0]);
    assert.deepEqual(round(moveTarget(at0, 'down', 30)), [100, 100, 20, 0]);
    assert.deepEqual(round(moveTarget(at0, 'forward', -30)), [100, 70, 50, 0]);
    assert.deepEqual(round(moveTarget(at90, 'forward', 30)), [130, 100, 50, 90]);
    assert.deepEqual(round(moveTarget(at90, 'right', 30)), [100, 70, 50, 90]);
  });

  test('the speed of approach: at most the block speed, slow enough to stop braking with 80 % of the acceleration, at most 4 x what is left + 1 cm/s (so never less than 1 cm/s before it is there)', () => {
    assert.equal(approach(100, 50, DRONE.ACCEL), 50);
    assert.equal(approach(-100, 50, DRONE.ACCEL), -50);
    assert.ok(Math.abs(approach(25, 100, DRONE.ACCEL) - Math.sqrt(2 * 0.8 * 200 * 25)) < 1e-12, 'braking: 89.4 cm/s with 25 cm to go');
    assert.equal(approach(4, 50, DRONE.ACCEL), 4 * 4 + 1);
    assert.equal(approach(-0.1, 50, DRONE.ACCEL), -(4 * 0.1 + 1));
    assert.equal(approach(0, 50, DRONE.ACCEL), 0);
  });

  test('fly forward 100 at 50 cm/s takes 2.87 s with its hover of 0.3 s (forward 200: 4.87 s, up 25: 1.40 s) and ends within 0.01 cm of its target', () => {
    const measure = (direction: 'forward' | 'up', cm: number): { seconds: number; error: number } => {
      const world = airborneWorld({ x: 300, y: 20 });
      const { drone } = droneOf(world);
      const target = moveTarget({ x: 300, y: 20, z: world.drone.z, yaw: 0 }, direction, cm);
      drone.move(direction, cm);
      const { ticks, gaveUp } = untilDone(world, drone);
      assert.deepEqual(gaveUp, []);
      const d = world.drone;
      return { seconds: ticks * DT, error: Math.hypot(d.x - target.x, d.y - target.y, d.z - target.z) };
    };
    const forward = measure('forward', 100);
    assert.equal(forward.seconds.toFixed(2), '2.87');
    assert.ok(forward.error < 0.01, `${forward.error}`);
    assert.equal(measure('forward', 200).seconds.toFixed(2), '4.87');
    const up = measure('up', 25);
    assert.equal(up.seconds.toFixed(2), '1.40');
    assert.ok(up.error < 0.01);
  });

  test('turn 90 takes 2.34 s at 60 degrees per second; turn 270 to the right ends at yaw 270 and turns clockwise all the way (not 90 to the left); 90 to the left ends at 270', () => {
    const turn = (degrees: number): { seconds: number; yaw: number; turned: number; back: number; at180: number } => {
      const world = airborneWorld({ x: 300, y: 20 });
      const { drone } = droneOf(world);
      drone.turn(degrees);
      let turned = 0;
      let back = 0;
      let at180 = 0;
      let fastest = 0;
      const { ticks } = untilDone(world, drone, (w) => {
        const step = w.drone.yawRate * DT;
        turned += step;
        if (Math.sign(step) === -Math.sign(degrees)) back += Math.abs(step);
        if (at180 === 0 && Math.abs(turned) >= 180) at180 = w.tick;
        fastest = Math.max(fastest, Math.abs(w.drone.yawRate));
      });
      assert.ok(fastest <= DRONE.TURN_RATE);
      assert.ok(Math.abs(world.drone.x - 300) < 1e-9 && Math.abs(world.drone.y - 20) < 1e-9, 'on the spot');
      return { seconds: ticks * DT, yaw: world.drone.yaw, turned, back, at180 };
    };
    const quarter = turn(90);
    assert.equal(quarter.seconds.toFixed(2), '2.34');
    assert.ok(Math.abs(quarter.yaw - 90) < 0.01);
    const big = turn(270);
    assert.equal(big.seconds.toFixed(2), '5.34');
    assert.ok(Math.abs(big.yaw - 270) < 0.01, `${big.yaw}`);
    assert.ok(Math.abs(big.turned - 270) < 0.01, `turned ${big.turned}`);
    assert.ok(big.back < 0.03, `a hair back at the very end only: ${big.back}`);
    assert.equal(big.at180, 305, 'half-way round after 3.05 s');
    const left = turn(-90);
    assert.ok(Math.abs(left.yaw - 270) < 0.01);
    assert.ok(Math.abs(left.turned + 90) < 0.01);
  });

  test('ten fly forward 30 end within 0.5 cm of 300 cm further (0.005 cm): each starts from the target of the one before, so the errors never add up', () => {
    const world = airborneWorld({ x: 560, y: 40 });
    const { drone } = droneOf(world);
    for (let i = 0; i < 10; i++) {
      drone.move('forward', 30);
      untilDone(world, drone);
    }
    const error = Math.hypot(world.drone.x - 560, world.drone.y - 340);
    assert.ok(error < 0.5, `${error}`);
    assert.ok(error < 0.01, `${error}`);
  });

  test('a fly into a frame gives up 1 s after it stopped getting closer (2.07 s in all), holds where the drone is, and the next fly starts from there', () => {
    const world = airborneWorld({ x: 153.25, y: 200, height: 60 });
    const { drone } = droneOf(world);
    drone.move('forward', 100);
    const { ticks, gaveUp } = untilDone(world, drone);
    assert.equal(ticks, 207);
    assert.deepEqual(gaveUp, [207], 'said once');
    const d = world.drone;
    assert.ok(Math.abs(d.y - 237.75) < 1e-9, 'held in front of the right side of window 1');
    assert.deepEqual(world.command, { kind: 'hold', target: { x: d.x, y: d.y, z: d.z, yaw: d.yaw } });
    const from = { x: d.x, y: d.y };
    drone.move('right', 20);
    assert.deepEqual(untilDone(world, drone).gaveUp, []);
    assert.ok(Math.hypot(d.x - (from.x + 20), d.y - from.y) < 0.01);
  });

  test('a fly whose target lies beyond the net gives up 1 s after the drone presses on the net, instead of sliding along it: turn left 60 over the start pad, then forward 400 - at the left net after 2.46 s (y 158.5), given up 1.14 s later, 27.0 cm further along it (sliding was progress before: 13.46 s and 133 cm)', () => {
    const world = airborneWorld({ yaw: 300 });
    const { drone } = droneOf(world);
    drone.move('forward', 400);
    let pressed: { tick: number; y: number } | null = null;
    const { ticks, gaveUp } = untilDone(world, drone, (w) => {
      if (pressed === null && w.touching.has('net')) pressed = { tick: w.tick, y: w.drone.y };
    });
    assert.ok(pressed !== null);
    const first: { tick: number; y: number } = pressed;
    assert.deepEqual(gaveUp, [ticks]);
    assert.equal((first.tick * DT).toFixed(2), '2.46');
    assert.equal(first.y.toFixed(1), '158.5');
    assert.equal(((ticks - first.tick) * DT).toFixed(2), '1.14');
    assert.equal((world.drone.y - first.y).toFixed(1), '27.0');
    assert.equal(world.drone.x, DRONE.DRONE_RADIUS, 'held against the net');
  });

  test('32 flies aimed beyond the net at a slant, at 10 to 100 cm/s: each gives up 0.99 to 1.38 s after its first touch of the net (sliding was progress before: up to 53.7 s later and 155 cm along the net)', () => {
    let shortest = Infinity;
    let longest = 0;
    let count = 0;
    for (const speed of [10, 25, 50, 100]) {
      for (const [tx, ty] of [[-200, 250], [-100, 130], [-50, 300], [-300, 390], [900, 30], [500, 700], [40, -300], [650, 395]]) {
        const world = airborneWorld({ x: 300, y: 200, height: 80 });
        world.speed = speed;
        world.command = { kind: 'move', target: { x: tx, y: ty, z: world.drone.z, yaw: 0 }, turnLeft: 0, still: 0, last: Infinity, settle: 0, done: false, gaveUp: false };
        let touched = -1;
        let state: ReturnType<typeof updateCommand> = 'running';
        while (state === 'running') {
          state = commandTick(world);
          if (touched < 0 && world.touching.has('net')) touched = world.tick;
          assert.ok(world.tick < 60000, `(${tx}, ${ty}) at ${speed} cm/s never ends`);
        }
        assert.equal(state, 'gave-up', `(${tx}, ${ty}) at ${speed} cm/s`);
        assert.ok(touched > 0, `(${tx}, ${ty}) at ${speed} cm/s reached the net`);
        shortest = Math.min(shortest, (world.tick - touched) * DT);
        longest = Math.max(longest, (world.tick - touched) * DT);
        count++;
      }
    }
    assert.equal(count, 32);
    assert.deepEqual([shortest.toFixed(2), longest.toFixed(2)], ['0.99', '1.38']);
  });
});

// =============================================================================================
// The model as a whole
// =============================================================================================

describe('the model as a whole', () => {
  /** A minute of busy manual flight (every stick moving, bumps into the net and the frames). */
  function busyFlight(ticks: number): DroneWorld {
    const world = airborneWorld();
    for (let i = 0; i < ticks; i++) {
      stepFlight(world, wantedFromSticks(world.drone, { throttle: Math.sin(i / 300) * 0.3, yaw: Math.sin(i / 90), pitch: Math.sin(i / 170), roll: Math.cos(i / 230) }));
      world.tick++;
    }
    return world;
  }

  test('the same inputs give the same flight, bit for bit (two 60 s flights compared as JSON)', () => {
    const snapshot = (world: DroneWorld): string => JSON.stringify({ ...world, touching: [...world.touching] });
    const a = busyFlight(6000);
    const b = busyFlight(6000);
    assert.ok(a.bumps > 0, 'it bumped into things');
    assert.equal(snapshot(a), snapshot(b));
  });

  test('18,000 ticks (a 3-minute run) take less than 100 ms of processor time', () => {
    // (processor time, not the clock on the wall: the suite runs files side by side, and a busy
    // machine would make the clock time of this test long without the flight being any slower)
    let best = Infinity;
    for (let round = 0; round < 3; round++) {
      const started = process.cpuUsage();
      busyFlight(18000);
      const used = process.cpuUsage(started);
      best = Math.min(best, (used.user + used.system) / 1000);
    }
    assert.ok(best < 100, `${best.toFixed(1)} ms`);
  });
});
