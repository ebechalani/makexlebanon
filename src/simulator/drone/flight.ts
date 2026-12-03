/**
 * The Drone simulator: the flight model - one world, one pure step on the 0.01 s tick, for manual
 * and coded runs alike (lead decision D4).
 *
 * Both pilots give the same thing, a WANTED velocity (cm/s in the field's frame, and a yaw rate):
 *   - a person, through the sticks: wantedFromSticks() (mode 2: left stick up/down and turn, right
 *     stick forward/back and sideways, seen from the drone);
 *   - a program, through its blocks: the drone IO (./io.ts) writes a Command into the world, and
 *     wantedForCommand() follows it (a target follower that brakes in time).
 * stepFlight() then moves the drone one tick, no faster than its accelerations allow, pushes it out
 * of what it flew into, ends a take-off or a landing, and makes balls fall. Nothing is random: the
 * same inputs give the same flight, bit for bit.
 *
 * WHAT A TICK DOES (stepFlight, design 4.4)
 *   1. A landed drone (motors stopped) does nothing: speeds 0, and the air of its propellers blows
 *      on no ball (every ball's air timer starts again).
 *   2. What is wanted depends on the mode: taking off - nothing during the spin-up (SPIN_UP), then
 *      straight up to its height; landing - straight down at LANDING_SPEED; flying - what the pilot
 *      or the program wants.
 *   3. The velocity follows what is wanted, no faster than ACCEL (as a vector, horizontally),
 *      ACCEL_Z and ACCEL_YAW allow; then the drone moves.
 *   4. Collisions: the drone is a round body (an upright cylinder). Each box of field.ts it overlaps
 *      pushes it out the short way (up or down, or sideways in plan), and the part of its speed into
 *      the box comes back as BOUNCE. Two passes over the boxes; then the net, closed on all six
 *      sides (D9), and the floor. The largest move of a tick is about 1 cm against bars of 4 cm and
 *      more and a body of 18 cm, so it never goes through a bar (flight.test.ts flies at it).
 *   5. A landing ends on what is under the drone - the floor, or the top of a box (a bar, the rail,
 *      a holder), found with the collision's own plan test - or, if it stops getting lower for
 *      GIVE_UP s, where it is. A take-off ends at its height, or where it is if it stops rising for
 *      GIVE_UP s (under a bar): a program never waits for ever (D4).
 *   6. Balls: one the drone touches falls; so does one under the air of its propellers for
 *      WASH_DWELL s (D9, the invented air rule).
 *
 * THE BLOCKS (design 4.5): a fly or a turn is a 'move' to a target. The follower asks for the speed
 * of approach(): at most the block speed, braking in time, and never less than APPROACH_FLOOR, so it
 * arrives. updateCommand() watches it: arrived (ARRIVED_*) and then SETTLE s of hover make it done,
 * and the drone holds its target; GIVE_UP s without getting closer make it give up, and the drone
 * holds where it is (sliding along the net towards a target beyond it is not getting closer). The
 * next move starts from the target of an arrived command, so errors never add up; after a give-up,
 * a cancelled command or a Stop, from where the drone is.
 *
 * Height = the height of the drone's UNDERSIDE above the floor (heightOf); the model keeps the
 * centre z. Plain TypeScript, no DOM.
 */
import type { DroneDirection } from '../core/io';
import { BALLS, OBSTACLES, REST_Z, START_POSE, onHelipad, onStartPad, planOverlap, type BoxName } from './field';
import { DRONE } from './numbers';

// =============================================================================================
// Types
// =============================================================================================

export type FlightMode = 'landed' | 'taking-off' | 'flying' | 'landing';

export interface DroneState {
  /** centre, cm; yaw 0..360 degrees (0 = the nose away from the pilot, clockwise seen from above) */
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** cm/s, degrees/s */
  vx: number;
  vy: number;
  vz: number;
  yawRate: number;
  mode: FlightMode;
  /** s in this mode */
  modeTime: number;
  /** what it stands on (meaningful when landed) */
  restOn: 'floor' | BoxName;
  /** centre z the take-off climbs to */
  climbTo: number;
  /** height it rested at when the take-off began */
  restHeight: number;
  /** where the present take-off began */
  takeOffFrom: 'start-pad' | 'floor' | 'obstacle' | null;
  /** the present take-off has risen LIFT_OFF above its rest */
  liftedOff: boolean;
  /** s without progress of a take-off (after the spin-up) or a landing */
  stillTime: number;
  /** z of the previous tick, for that check */
  lastZ: number;
  /** the present take-off ended by the give-up (under a bar) */
  takeOffGaveUp: boolean;
}

/** The sticks, each -1..1: throttle up, yaw a right turn, pitch forward, roll to the right. */
export interface Sticks {
  throttle: number;
  yaw: number;
  pitch: number;
  roll: number;
}

export const NO_STICKS: Sticks = Object.freeze({ throttle: 0, yaw: 0, pitch: 0, roll: 0 });

/** What the pilot or the program asks for: cm/s in the field's frame, and degrees/s (clockwise). */
export interface Wanted {
  vx: number;
  vy: number;
  vz: number;
  yawRate: number;
}

/** Nothing wanted: the drone brakes and stays where it stops (no drift). */
export const HOLD: Wanted = Object.freeze({ vx: 0, vy: 0, vz: 0, yawRate: 0 });

export interface BallState {
  fallen: boolean;
  /** run seconds of the fall */
  time: number | null;
  why: 'touch' | 'air' | null;
  /** s the air of the propellers has blown on it without a break */
  wash: number;
}

/** A pose the follower flies to: the centre, cm, and the yaw, degrees. */
export interface Target {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

/**
 * What the program asked (coded runs). A command that is done becomes a 'hold': at its target when
 * it arrived (or at the take-off's hover point), where the drone is after a give-up, or - target
 * null - nowhere in particular: the drone brakes and stays where it stops (hover(), Stop).
 * `blockId`: the block that gave the command (the console line of a give-up names it).
 */
export type Command =
  | { kind: 'hold'; target: Target | null }
  | { kind: 'take-off'; settle: number; done: boolean; blockId?: string }
  | { kind: 'land'; done: boolean; blockId?: string }
  | { kind: 'move'; target: Target; turnLeft: number; still: number; last: number; settle: number; done: boolean; gaveUp: boolean; blockId?: string };

export interface DroneWorld {
  tick: number;
  drone: DroneState;
  /** index = BALLS index */
  balls: BallState[];
  /** what the program asked (coded runs) */
  command: Command;
  /** cm/s of block moves (setSpeed) */
  speed: number;
  /** the pilot's sticks (used when control is 'pilot') */
  sticks: Sticks;
  control: 'pilot' | 'program';
  /**
   * boxes ('net' too) touched in the last tick the drone flew: a bump is said once per contact. A
   * landed drone keeps them (its motors are stopped, nothing moves), so a take-off from a bar it
   * rests against is no new contact; a restart empties it.
   */
  touching: Set<BoxName | 'net'>;
  /** contacts started so far (tests) */
  bumps: number;
  /** deepest overlap before a push-out (tests) */
  maxOverlap: number;
}

export type FlightEvent =
  | { type: 'lift-off'; from: 'start-pad' | 'floor' | 'obstacle' }
  | { type: 'landed'; on: 'floor' | BoxName; onHelipad: boolean; onStartPad: boolean }
  | { type: 'ball'; index: number; why: 'touch' | 'air' }
  | { type: 'bump'; what: BoxName | 'net' };

// =============================================================================================
// Numbers used on every tick
// =============================================================================================

// Every number of the table that a tick uses is read from it once, here: the step reads plain
// constants, never a property of DRONE. (Read in the step, the table's rarely-run reads made the
// JavaScript engine under tsx throw its fast code for the collisions away again and again: the
// 5,440 flights at the bars of flight.test.ts took 19 s instead of 3.)
const {
  DT,
  MAX_SPEED,
  MAX_CLIMB,
  MAX_YAW_RATE,
  ACCEL,
  ACCEL_Z,
  ACCEL_YAW,
  BOUNCE,
  DEAD_ZONE,
  CURVE_LINEAR,
  SPIN_UP,
  TAKEOFF_HEIGHT,
  TAKEOFF_MIN_CLIMB,
  TAKEOFF_SPEED,
  LANDING_SPEED,
  LIFT_OFF,
  MOVE_SPEED,
  TURN_RATE,
  FOLLOW_GAIN,
  APPROACH_FLOOR,
  BRAKE_SHARE,
  ARRIVED_CM,
  ARRIVED_SPEED,
  ARRIVED_DEG,
  ARRIVED_YAW_RATE,
  SETTLE,
  GIVE_UP,
  PROGRESS_EPS,
  WASH_RADIUS,
  WASH_HEIGHT,
  WASH_DWELL,
} = DRONE;
const R = DRONE.DRONE_RADIUS;
/** half the height of the body: the centre is this far above the underside */
const H = DRONE.DRONE_HEIGHT / 2;
/** the inside of the net: x 0..NET_X, y 0..NET_Y, z 0..NET_Z */
const { x: NET_X, y: NET_Y, z: NET_Z } = DRONE.NET;
/** A target the drone's centre cannot reach: beyond the net (its walls and its roof) by more than the body. */
const beyondTheNet = (t: Target): boolean => t.x < R || t.x > NET_X - R || t.y < R || t.y > NET_Y - R || t.z > NET_Z - H;
const RAD = Math.PI / 180;
/**
 * Times are added up tick by tick (0.01 is not exact in binary), so a time is compared with a
 * little room: SPIN_UP is exactly 50 ticks, SETTLE 30, GIVE_UP and WASH_DWELL 100 and 30.
 */
const TIME_EPS = 1e-9;
/** the radius of a ball, and its top */
const BALL_RADIUS = DRONE.BALL_DIAMETER / 2;
const BALL_TOP = DRONE.HOLDER_TOP + DRONE.BALL_SEAT + BALL_RADIUS;

// =============================================================================================
// The world, the sticks and the follower
// =============================================================================================

/** A new run: the drone landed on the start pad, its nose away from the pilot; the six balls on their holders. */
export function createWorld(): DroneWorld {
  return {
    tick: 0,
    drone: {
      x: START_POSE.x,
      y: START_POSE.y,
      z: REST_Z,
      yaw: START_POSE.yaw,
      vx: 0,
      vy: 0,
      vz: 0,
      yawRate: 0,
      mode: 'landed',
      modeTime: 0,
      restOn: 'floor',
      climbTo: 0,
      restHeight: 0,
      takeOffFrom: null,
      liftedOff: false,
      stillTime: 0,
      lastZ: REST_Z,
      takeOffGaveUp: false,
    },
    balls: BALLS.map((): BallState => ({ fallen: false, time: null, why: null, wash: 0 })),
    command: { kind: 'hold', target: null },
    speed: MOVE_SPEED,
    sticks: NO_STICKS,
    control: 'pilot',
    touching: new Set(),
    bumps: 0,
    maxOverlap: 0,
  };
}

/** The curve of a touch stick: nothing inside the dead zone, then s x (0.4 + 0.6 |s|) (half a stick = 35 %, a full one 100 %). */
export function stickCurve(s: number): number {
  const a = Math.abs(s);
  // (a NaN is no stick either)
  if (!(a >= DEAD_ZONE)) return 0;
  return s * (CURVE_LINEAR + (1 - CURVE_LINEAR) * a);
}

/**
 * The two touch pads' raw knob values, shaped: the left stick per axis (throttle, turn), the right
 * stick as one vector (forward/back and sideways), so that a diagonal follows the same curve.
 */
export function shapeTouchSticks(raw: Sticks): Sticks {
  const m = Math.hypot(raw.pitch, raw.roll);
  const k = m >= DEAD_ZONE && Number.isFinite(m) ? stickCurve(m) / m : 0;
  return {
    throttle: stickCurve(raw.throttle),
    yaw: stickCurve(raw.yaw),
    pitch: k === 0 ? 0 : raw.pitch * k,
    roll: k === 0 ? 0 : raw.roll * k,
  };
}

/** Mode 2: the sticks as velocities. Forward and sideways are seen from the drone; a full diagonal is not faster than a full stick. */
export function wantedFromSticks(d: DroneState, s: Sticks): Wanted {
  let p = s.pitch;
  let r = s.roll;
  const m = Math.hypot(p, r);
  if (m > 1) {
    p /= m;
    r /= m;
  }
  const sin = Math.sin(d.yaw * RAD);
  const cos = Math.cos(d.yaw * RAD);
  return {
    vx: (p * sin + r * cos) * MAX_SPEED,
    vy: (p * cos - r * sin) * MAX_SPEED,
    vz: s.throttle * MAX_CLIMB,
    yawRate: s.yaw * MAX_YAW_RATE,
  };
}

/** Where a fly block of `cm` ends, seen from the pose `from` (its yaw); a negative `cm` flies the other way. */
export function moveTarget(from: Target, direction: DroneDirection, cm: number): Target {
  const sin = Math.sin(from.yaw * RAD);
  const cos = Math.cos(from.yaw * RAD);
  switch (direction) {
    case 'forward':
      return { x: from.x + cm * sin, y: from.y + cm * cos, z: from.z, yaw: from.yaw };
    case 'back':
      return { x: from.x - cm * sin, y: from.y - cm * cos, z: from.z, yaw: from.yaw };
    case 'right':
      return { x: from.x + cm * cos, y: from.y - cm * sin, z: from.z, yaw: from.yaw };
    case 'left':
      return { x: from.x - cm * cos, y: from.y + cm * sin, z: from.z, yaw: from.yaw };
    case 'up':
      return { x: from.x, y: from.y, z: from.z + cm, yaw: from.yaw };
    case 'down':
      return { x: from.x, y: from.y, z: from.z - cm, yaw: from.yaw };
  }
}

/**
 * The speed to ask for with `rem` left to go: at most `vmax`, slow enough to stop in time braking
 * with BRAKE_SHARE of `acc`, at most FOLLOW_GAIN x rem + APPROACH_FLOOR (so it arrives), with the
 * sign of `rem`. Also the law of the waypoint pilot of the tests.
 */
export function approach(rem: number, vmax: number, acc: number): number {
  const a = Math.abs(rem);
  return Math.sign(rem) * Math.min(vmax, Math.sqrt(2 * BRAKE_SHARE * acc * a), FOLLOW_GAIN * a + APPROACH_FLOOR);
}

/** The shorter way from one yaw to another, -180..180 degrees (+ = clockwise). */
function yawDiff(to: number, from: number): number {
  return ((((to - from) % 360) + 540) % 360) - 180;
}

/** Fly to a target: straight there in plan at the block speed, up or down at most MAX_CLIMB. */
function follow(d: DroneState, t: Target, speed: number, yawRate: number): Wanted {
  const rx = t.x - d.x;
  const ry = t.y - d.y;
  const rem = Math.hypot(rx, ry);
  const s = rem > 1e-9 ? Math.abs(approach(rem, speed, ACCEL)) / rem : 0;
  return { vx: rx * s, vy: ry * s, vz: approach(t.z - d.z, Math.min(speed, MAX_CLIMB), ACCEL_Z), yawRate };
}

/**
 * What the program's command wants this tick. A hold flies back to its target (the yaw the short
 * way round) or, without one, wants nothing; a move flies to its target and turns what is left of
 * its turn, the way it was asked (a turn of 270 to the right turns 270 to the right). A take-off
 * or a landing wants nothing: the mode decides.
 */
export function wantedForCommand(d: DroneState, c: Command, speed: number): Wanted {
  switch (c.kind) {
    case 'take-off':
    case 'land':
      return HOLD;
    case 'hold':
      return c.target === null ? HOLD : follow(d, c.target, speed, approach(yawDiff(c.target.yaw, d.yaw), TURN_RATE, ACCEL_YAW));
    case 'move':
      return follow(d, c.target, speed, approach(c.turnLeft, TURN_RATE, ACCEL_YAW));
  }
}

/** The height of the drone's underside above the floor, cm (0 when it stands on the floor). */
export function heightOf(d: DroneState): number {
  return Math.max(0, d.z - H);
}

/** The motors run: from the take-off until the drone has landed. */
export function isFlying(d: DroneState): boolean {
  return d.mode !== 'landed';
}

// =============================================================================================
// Take-off and landing
// =============================================================================================

function toMode(d: DroneState, mode: FlightMode): void {
  d.mode = mode;
  d.modeTime = 0;
}

/**
 * Start the motors and climb: to TAKEOFF_HEIGHT above the floor, or at least TAKEOFF_MIN_CLIMB
 * above what the drone rests on, below the roof of the net. False (and nothing happens) when the
 * motors already run.
 */
export function startTakeOff(d: DroneState): boolean {
  if (d.mode !== 'landed') return false;
  toMode(d, 'taking-off');
  d.restHeight = heightOf(d);
  d.takeOffFrom = d.restOn === 'floor' ? (onStartPad(d.x, d.y) ? 'start-pad' : 'floor') : 'obstacle';
  d.liftedOff = false;
  d.takeOffGaveUp = false;
  d.stillTime = 0;
  d.lastZ = d.z;
  d.climbTo = Math.min(Math.max(TAKEOFF_HEIGHT, d.restHeight + TAKEOFF_MIN_CLIMB) + H, NET_Z - H);
  return true;
}

/** Go straight down and stop the motors on what is under the drone. False when it is landed or already landing. */
export function startLanding(d: DroneState): boolean {
  if (d.mode !== 'taking-off' && d.mode !== 'flying') return false;
  toMode(d, 'landing');
  d.stillTime = 0;
  d.lastZ = d.z;
  return true;
}

/** The highest box the drone's underside rests on (its top within 1e-6 of the underside, the circle over it), or null. */
function supportingBox(d: DroneState): BoxName | null {
  let best: { z1: number; what: BoxName } | null = null;
  for (const box of OBSTACLES) {
    if (Math.abs(d.z - H - box.z1) > 1e-6 || !planOverlap(box, d.x, d.y)) continue;
    if (best === null || box.z1 > best.z1) best = box;
  }
  return best === null ? null : best.what;
}

function landOn(d: DroneState, on: 'floor' | BoxName, events: FlightEvent[]): void {
  toMode(d, 'landed');
  d.vx = 0;
  d.vy = 0;
  d.vz = 0;
  d.yawRate = 0;
  d.restOn = on;
  events.push({ type: 'landed', on, onHelipad: on === 'floor' && onHelipad(d.x, d.y), onStartPad: on === 'floor' && onStartPad(d.x, d.y) });
}

// =============================================================================================
// One tick
// =============================================================================================

const toward = (v: number, target: number, maxStep: number): number => (Math.abs(target - v) <= maxStep ? target : v + Math.sign(target - v) * maxStep);

/** The part of the velocity into the obstacle (against the normal n, which points out of it) comes back as BOUNCE. */
function bounce(d: DroneState, nx: number, ny: number, nz: number): void {
  const vn = d.vx * nx + d.vy * ny + d.vz * nz;
  if (vn < 0) {
    const j = (1 + BOUNCE) * vn;
    d.vx -= j * nx;
    d.vy -= j * ny;
    d.vz -= j * nz;
  }
}

/** Push the drone out of every box it overlaps (two passes), then keep it inside the net and above the floor. */
function collide(world: DroneWorld, events: FlightEvent[]): void {
  const d = world.drone;
  const now = new Set<BoxName | 'net'>();
  for (let pass = 0; pass < 2; pass++) {
    for (const box of OBSTACLES) {
      const oz = Math.min(d.z + H - box.z0, box.z1 - (d.z - H));
      if (oz <= 0) continue;
      const qx = Math.max(box.x0, Math.min(box.x1, d.x));
      const qy = Math.max(box.y0, Math.min(box.y1, d.y));
      let nx = d.x - qx;
      let ny = d.y - qy;
      const dist = Math.hypot(nx, ny);
      if (dist >= R) continue;
      let pxy: number;
      if (dist > 1e-9) {
        nx /= dist;
        ny /= dist;
        pxy = R - dist;
      } else {
        // the middle of the drone is inside the box (seen from above): out through the nearest side
        const sides: Array<[number, number, number]> = [
          [d.x - box.x0, -1, 0],
          [box.x1 - d.x, 1, 0],
          [d.y - box.y0, 0, -1],
          [box.y1 - d.y, 0, 1],
        ];
        let nearest = sides[0];
        for (const side of sides) if (side[0] < nearest[0]) nearest = side;
        pxy = nearest[0] + R;
        nx = nearest[1];
        ny = nearest[2];
      }
      world.maxOverlap = Math.max(world.maxOverlap, Math.min(oz, pxy));
      now.add(box.what);
      if (oz < pxy) {
        // the short way is up or down: up when the middle of the drone is above the middle of the box
        const up = d.z > (box.z0 + box.z1) / 2 ? 1 : -1;
        d.z += up * oz;
        bounce(d, 0, 0, up);
      } else {
        d.x += nx * pxy;
        d.y += ny * pxy;
        bounce(d, nx, ny, 0);
      }
    }
  }
  // the net: closed on all six sides (D9) - the walls and the roof bounce, the floor does not
  if (d.x < R) {
    d.x = R;
    bounce(d, 1, 0, 0);
    now.add('net');
  } else if (d.x > NET_X - R) {
    d.x = NET_X - R;
    bounce(d, -1, 0, 0);
    now.add('net');
  }
  if (d.y < R) {
    d.y = R;
    bounce(d, 0, 1, 0);
    now.add('net');
  } else if (d.y > NET_Y - R) {
    d.y = NET_Y - R;
    bounce(d, 0, -1, 0);
    now.add('net');
  }
  if (d.z < H) {
    d.z = H;
    if (d.vz < 0) d.vz = 0;
  } else if (d.z > NET_Z - H) {
    d.z = NET_Z - H;
    bounce(d, 0, 0, -1);
    now.add('net');
  }
  for (const what of now) {
    if (world.touching.has(what)) continue;
    world.bumps++;
    events.push({ type: 'bump', what });
  }
  world.touching = now;
}

/** Touch and air (D9): a ball falls when the drone touches it, or after WASH_DWELL s of air from close above. */
function blowBalls(world: DroneWorld, events: FlightEvent[]): void {
  const d = world.drone;
  const height = heightOf(d);
  for (const spec of BALLS) {
    const ball = world.balls[spec.index];
    if (ball.fallen) continue;
    const dxy = Math.hypot(d.x - spec.x, d.y - spec.y);
    // touch: the nearest point of the body (a flat cylinder) is nearer to the middle of the ball than its radius
    const touch = Math.hypot(Math.max(0, dxy - R), Math.max(0, Math.abs(d.z - spec.z) - H)) < BALL_RADIUS;
    let why: 'touch' | 'air' | null = touch ? 'touch' : null;
    if (!touch) {
      // air: right over the ball, its underside 0 to WASH_HEIGHT above the top of the ball, without a break
      const gap = height - BALL_TOP;
      if (dxy <= WASH_RADIUS && gap >= 0 && gap <= WASH_HEIGHT) {
        ball.wash += DT;
        if (ball.wash >= WASH_DWELL - TIME_EPS) why = 'air';
      } else {
        ball.wash = 0;
      }
    }
    if (why !== null) {
      ball.fallen = true;
      ball.why = why;
      // (the time at the end of this tick: the run's clock counts the tick when it is over)
      ball.time = (world.tick + 1) * DT;
      events.push({ type: 'ball', index: spec.index, why });
    }
  }
}

/**
 * One tick of the drone (0.01 s). `wanted` is used while the drone flies (the mode decides during a
 * take-off and a landing). Returns what happened: a lift-off, a landing, a fallen ball, the start
 * of a contact.
 */
export function stepFlight(world: DroneWorld, wanted: Wanted): FlightEvent[] {
  const d = world.drone;
  if (d.mode === 'landed') {
    d.vx = 0;
    d.vy = 0;
    d.vz = 0;
    d.yawRate = 0;
    // the motors are stopped: no air blows on a ball (a landing is a break of the air rule)
    for (const ball of world.balls) ball.wash = 0;
    return [];
  }
  const events: FlightEvent[] = [];
  d.modeTime += DT;
  const spunUp = d.mode === 'taking-off' && d.modeTime > SPIN_UP + TIME_EPS;

  // what is wanted, by mode
  let want: Wanted;
  if (d.mode === 'taking-off') want = spunUp ? { vx: 0, vy: 0, vz: approach(d.climbTo - d.z, TAKEOFF_SPEED, ACCEL_Z), yawRate: 0 } : HOLD;
  else if (d.mode === 'landing') want = { vx: 0, vy: 0, vz: -LANDING_SPEED, yawRate: 0 };
  else want = wanted;

  // the velocities follow, no faster than the accelerations allow (horizontally as one vector)
  const dvx = want.vx - d.vx;
  const dvy = want.vy - d.vy;
  const dv = Math.hypot(dvx, dvy);
  const maxDv = ACCEL * DT;
  const k = dv > maxDv ? maxDv / dv : 1;
  d.vx += dvx * k;
  d.vy += dvy * k;
  d.vz = toward(d.vz, want.vz, ACCEL_Z * DT);
  d.yawRate = toward(d.yawRate, want.yawRate, ACCEL_YAW * DT);
  d.x += d.vx * DT;
  d.y += d.vy * DT;
  d.z += d.vz * DT;
  d.yaw = (((d.yaw + d.yawRate * DT) % 360) + 360) % 360;

  collide(world, events);

  if (d.mode === 'landing') {
    // progress: lower than the tick before
    if (d.z < d.lastZ - PROGRESS_EPS) d.stillTime = 0;
    else d.stillTime += DT;
    d.lastZ = d.z;
    let on: 'floor' | BoxName | null = d.z - H <= 1e-9 ? 'floor' : supportingBox(d);
    // the give-up (D4, a safety net): it stopped getting lower without resting on anything - it stops there
    if (on === null && d.stillTime > GIVE_UP - TIME_EPS) on = 'floor';
    if (on !== null) landOn(d, on, events);
  } else if (d.mode === 'taking-off') {
    if (!d.liftedOff && heightOf(d) >= d.restHeight + LIFT_OFF) {
      d.liftedOff = true;
      events.push({ type: 'lift-off', from: d.takeOffFrom ?? 'floor' });
    }
    if (spunUp) {
      // progress: higher than the tick before
      if (d.z > d.lastZ + PROGRESS_EPS) d.stillTime = 0;
      else d.stillTime += DT;
      d.lastZ = d.z;
    }
    if (d.z >= d.climbTo - ARRIVED_CM) {
      toMode(d, 'flying');
    } else if (spunUp && d.stillTime > GIVE_UP - TIME_EPS) {
      // the give-up (D4): something holds it down (a bar above it) - it flies on from where it is
      toMode(d, 'flying');
      d.climbTo = d.z;
      d.takeOffGaveUp = true;
    }
  }

  // (a drone that has just landed blows on no ball: its motors have stopped)
  if (isFlying(d)) blowBalls(world, events);
  return events;
}

/**
 * After stepFlight: has the program's command arrived, given up, or is it still under way?
 *   'gave-up'  this tick, once (a move, a turn, or a take-off that could not rise): the sim says so
 *   'done'     the command is done (a hold always is)
 *   'running'  still flying, climbing, landing or settling
 */
export function updateCommand(world: DroneWorld): 'running' | 'done' | 'gave-up' {
  const d = world.drone;
  const c = world.command;
  switch (c.kind) {
    case 'hold':
      return 'done';
    case 'land':
      // (a landing that gave up ends landed too)
      if (!c.done && d.mode === 'landed') c.done = true;
      return c.done ? 'done' : 'running';
    case 'take-off': {
      if (c.done) return 'done';
      if (d.mode === 'landing' || d.mode === 'landed') {
        // (something else ended the take-off: nothing is left to wait for)
        c.done = true;
        world.command = { kind: 'hold', target: null };
        return 'done';
      }
      if (d.mode !== 'flying') return 'running';
      c.settle += DT;
      if (c.settle < SETTLE - TIME_EPS) return 'running';
      c.done = true;
      // the hover point (after a give-up its climbTo is where it stopped rising)
      world.command = { kind: 'hold', target: { x: d.x, y: d.y, z: d.climbTo, yaw: d.yaw } };
      return d.takeOffGaveUp ? 'gave-up' : 'done';
    }
    case 'move': {
      if (c.done) return 'done';
      if (d.mode !== 'flying') {
        c.done = true;
        world.command = { kind: 'hold', target: null };
        return 'done';
      }
      c.turnLeft -= d.yawRate * DT;
      const t = c.target;
      const dist = Math.hypot(t.x - d.x, t.y - d.y, t.z - d.z);
      // (settle > 0: it has arrived and hovers before the next block)
      if (c.settle === 0) {
        const remaining = dist + Math.abs(c.turnLeft);
        // pressed against the net with its target beyond it, the drone slides along the net and gets
        // a little closer for a long time: that is no progress - the net blocks the straight line (D4)
        const blocked = world.touching.has('net') && beyondTheNet(t);
        c.still = remaining < c.last - PROGRESS_EPS && !blocked ? 0 : c.still + DT;
        c.last = remaining;
        const arrived =
          dist < ARRIVED_CM &&
          Math.hypot(d.vx, d.vy, d.vz) < ARRIVED_SPEED &&
          Math.abs(c.turnLeft) < ARRIVED_DEG &&
          Math.abs(d.yawRate) < ARRIVED_YAW_RATE;
        if (!arrived) {
          if (c.still <= GIVE_UP - TIME_EPS) return 'running';
          // the give-up (D4): no closer for GIVE_UP s - it holds where it is, and the next move starts from there
          c.gaveUp = true;
          c.done = true;
          world.command = { kind: 'hold', target: { x: d.x, y: d.y, z: d.z, yaw: d.yaw } };
          return 'gave-up';
        }
      }
      c.settle += DT;
      if (c.settle < SETTLE - TIME_EPS) return 'running';
      c.done = true;
      world.command = { kind: 'hold', target: t };
      return 'done';
    }
  }
}
