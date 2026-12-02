/**
 * Helpers for the tests of the Drone simulator (not used by the simulator or its screen).
 *
 *   airborneWorld(at)       a world with the drone already flying (default: over the start pad, at
 *                           the take-off height, its nose away from the pilot) - for single
 *                           experiments with the flight model and the referee
 *   waypointPilot(steps)    a manual run flown the way a careful pilot with the keys would: take
 *                           off, fly to a point, hover, land, restart ... (design 4.8), for
 *                           playPilot (./play.ts) - so whole manual runs are measured, not guessed
 *   tickUntil(sim, done)    step a running sim tick by tick until something is true
 *
 * (It does not import the program builder, ../vm/builder.ts: whoever imports it holds programs, as
 * the guard of the examples sees it - members/client-guard.test.ts. Tests that need a program
 * build it themselves.)
 */
import { approach, createWorld, NO_STICKS, type DroneWorld } from './flight';
import { DRONE } from './numbers';
import type { PilotFn } from './play';
import type { DroneSim, PilotAction } from './sim';

/** A world in which the drone flies (motors running, hovering, no command) at a given place: `height` is its underside above the floor. */
export function airborneWorld(at: Partial<{ x: number; y: number; height: number; yaw: number }> = {}): DroneWorld {
  const world = createWorld();
  const d = world.drone;
  const z = (at.height ?? DRONE.TAKEOFF_HEIGHT) + DRONE.DRONE_HEIGHT / 2;
  Object.assign(d, {
    x: at.x ?? d.x,
    y: at.y ?? d.y,
    z,
    yaw: at.yaw ?? d.yaw,
    mode: 'flying',
    modeTime: 0,
    climbTo: z,
    lastZ: z,
  });
  return world;
}

/**
 * One step of the waypoint pilot:
 *   { action }                 sim.act(action) once; the step ends when it has taken effect (a take-off
 *                              when the drone flies, a landing when it has landed, the others at once).
 *                              An action that act() refuses throws: a test error, never a silent skip.
 *   { to: { x, y, height }, slow? }   fly there with the keys' share of the sticks (KEY_SHARE; FINE_SHARE
 *                              when slow, as with Shift); the step ends there, the drone (nearly) still.
 *                              A point to fly to while the drone is landed throws: it would wait for ever.
 *   { hover: seconds }         the sticks released for that long
 */
export type PilotStep = { action: PilotAction } | { to: { x: number; y: number; height: number }; slow?: boolean } | { hover: number };

/**
 * A manual pilot that flies `steps` in order (design 4.8). Each call handles one step, as a person
 * would: when a step ends, the next one starts at the next tick. While the drone takes off or lands
 * it waits with the sticks released. It returns null once its last step is done.
 *
 * Flying to a point, it asks for the velocity of the block follower (flight.ts approach: at most the
 * share of the full stick, braking in time) along the straight line, and turns it into sticks in the
 * drone's frame - the inverse of wantedFromSticks: pitch = (vx sin yaw + vy cos yaw) / MAX_SPEED,
 * roll = (vx cos yaw - vy sin yaw) / MAX_SPEED, throttle = vz / MAX_CLIMB; it never turns.
 */
export function waypointPilot(steps: PilotStep[]): PilotFn {
  let k = 0;
  let acted = false;
  let hoverTicks = 0;
  return (sim) => {
    const step = steps[k];
    if (step === undefined) return null;
    const d = sim.world.drone;
    if ('action' in step) {
      if (!acted) {
        if (!sim.act(step.action)) throw new Error(`waypointPilot: step ${k + 1}, act('${step.action}') was refused (mode ${d.mode}, at ${sim.time.toFixed(2)} s)`);
        acted = true;
      }
      const done = step.action === 'take-off' ? d.mode === 'flying' : step.action === 'land' ? d.mode === 'landed' : true;
      if (done) {
        k++;
        acted = false;
      }
      return { sticks: NO_STICKS };
    }
    if ('hover' in step) {
      hoverTicks++;
      if (hoverTicks >= Math.round(step.hover / DRONE.DT)) {
        k++;
        hoverTicks = 0;
      }
      return { sticks: NO_STICKS };
    }
    // a point: wait while the drone takes off or lands (landed, it would wait until 3:00: a mistake of the test)
    if (d.mode === 'landed') throw new Error(`waypointPilot: step ${k + 1} flies to a point, but the drone is landed (at ${sim.time.toFixed(2)} s): take off first`);
    if (d.mode !== 'flying') return { sticks: NO_STICKS };
    const share = step.slow ? DRONE.FINE_SHARE : DRONE.KEY_SHARE;
    const tz = step.to.height + DRONE.DRONE_HEIGHT / 2;
    const rx = step.to.x - d.x;
    const ry = step.to.y - d.y;
    const rem = Math.hypot(rx, ry);
    const s = rem > 1e-9 ? Math.abs(approach(rem, share * DRONE.MAX_SPEED, DRONE.ACCEL)) / rem : 0;
    const vx = rx * s;
    const vy = ry * s;
    const vz = approach(tz - d.z, share * DRONE.MAX_CLIMB, DRONE.ACCEL_Z);
    const sin = Math.sin((d.yaw * Math.PI) / 180);
    const cos = Math.cos((d.yaw * Math.PI) / 180);
    if (Math.hypot(rx, ry, tz - d.z) < DRONE.ARRIVED_CM && Math.hypot(d.vx, d.vy, d.vz) < DRONE.ARRIVED_SPEED) k++;
    return {
      sticks: {
        throttle: vz / DRONE.MAX_CLIMB,
        yaw: 0,
        pitch: (vx * sin + vy * cos) / DRONE.MAX_SPEED,
        roll: (vx * cos - vy * sin) / DRONE.MAX_SPEED,
      },
    };
  };
}

/**
 * Step a running sim one tick at a time until `done(sim)` (checked before every tick); returns the
 * number of ticks it stepped. Throws when it is not done within `maxSeconds` (default: the whole
 * run) or the run ends first: a test error, never a silent pass.
 */
export function tickUntil(sim: DroneSim, done: (sim: DroneSim) => boolean, maxSeconds: number = DRONE.RUN_SECONDS): number {
  const limit = Math.round(maxSeconds / DRONE.DT);
  for (let ticks = 0; ticks <= limit; ticks++) {
    if (done(sim)) return ticks;
    if (sim.status !== 'running') throw new Error(`tickUntil: the run is ${sim.status} at ${sim.time.toFixed(2)} s (${sim.endReason ?? 'no end'}), and it is not done`);
    if (ticks === limit) break;
    sim.step(1);
  }
  throw new Error(`tickUntil: not done within ${maxSeconds} s (at ${sim.time.toFixed(2)} s)`);
}
