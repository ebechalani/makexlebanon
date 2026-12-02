/**
 * The Drone simulator: the drone's RobotIO - the door between the student's blocks (the shared
 * interpreter, ../vm) and the drone (./flight.ts).
 *
 * The drone blocks (vm/handlers.ts) talk to its `drone` member (core/io.ts, DroneIO):
 *
 *   takeOff()      landed: start the motors and climb (command 'take-off'); motors already running:
 *                  done at once, it says alreadyFlying
 *   land()         taking off or flying: go down (command 'land'); already landing (a land block of
 *                  another script): wait with it until landed, no sentence; landed: done at once
 *   move(), turn() flying: a new 'move' command to a target (./flight.ts moveTarget; it starts from
 *                  the last target the drone arrived at, else from where it is); landed: done at
 *                  once, it says onGround; taking off or landing: done at once, it says busy
 *   moveDone()     the last take-off, land, move or turn asked has finished, was done at once, was
 *                  replaced by another or cancelled (hover), or gave up
 *   setSpeed()     the cm/s of the next moves, kept within 10..100 (outside: speedClamped)
 *   hover()        cancel the command: the drone brakes and stays where it stops
 *   heightCm(), flying()
 *
 * The rest of RobotIO is the mBot2's: a drone program may hold mBot2 blocks (every block is known in
 * every game). They do nothing here and give a neutral value; the first one of a run says once
 * that the drone has none of these parts (notOnTheDrone). Three answer as an idle robot would,
 * without a sentence, because the interpreter asks them by itself: motionDone(), servoDone() and
 * dcMotorPower() ("stop all" asks for the fan). stopWheel('all') - what "stop all" and
 * vm.stopAll() call - is hover().
 *
 * The sentences of the drone's own robot are here only (IO_WORDS); the sim logs gaveUp when the
 * flight model reports a give-up (updateCommand).
 *
 * Plain TypeScript, no DOM.
 */
import type { DroneDirection, DroneIO, RobotIO } from '../core/io';
import { makeRng } from '../core/geometry';
import { DEFAULT_ROBOT_CONFIG } from '../core/robot';
import type { ProbeReading, RobotConfig } from '../core/types';
import { heightOf, isFlying, moveTarget, startLanding, startTakeOff, type Command, type DroneWorld, type Target } from './flight';
import { DRONE } from './numbers';

/**
 * The robot config the mBot2 handlers read on the drone's page: the standard one with no gripper
 * and no colour sensor at the front (a drone program with those blocks then does nothing with them).
 */
export const DRONE_ROBOT_CONFIG: RobotConfig = {
  ...DEFAULT_ROBOT_CONFIG,
  gripper: { ...DEFAULT_ROBOT_CONFIG.gripper, enabled: false },
  frontColorSensor: { enabled: false, rangeMm: 0 },
};

/** What the drone's robot says in the console (level warn, but alreadyFlying: info). */
export const IO_WORDS = {
  onGround: 'The drone is on the ground: take off first. This block was skipped.',
  busy: 'The drone is taking off or landing: this block was skipped.',
  alreadyFlying: 'The motors are already running: take off does nothing.',
  speedClamped: (asked: number, used: number): string =>
    `A speed of ${asked} cm/s is outside ${DRONE.MIN_MOVE_SPEED} to ${DRONE.MAX_MOVE_SPEED} cm/s: the drone flies at ${used} cm/s.`,
  gaveUp: 'The drone could not get there: something is in the way. The next block starts from where the drone is.',
  notOnTheDrone:
    'This program has blocks for the mBot2 (wheels, sensors, CyberPi): the drone has none of these parts, so those blocks do nothing.',
};

/** What the drone's robot needs from the sim. */
export interface DroneIOHost {
  /** the world of the run (the same object for the whole run) */
  world: DroneWorld;
  /** run seconds since Go */
  time(): number;
  log(level: 'info' | 'warn' | 'error', text: string, blockId?: string): void;
}

export type DroneRobotIO = RobotIO & { readonly drone: DroneIO };

/** What a probe reads on the drone: no light comes back (it has no probes); not counted as a line (lineStatus is 0). */
const NO_PROBE: ProbeReading = Object.freeze({ rgb: Object.freeze({ r: 0, g: 0, b: 0 }), light: 0, gray: 100, onLine: false, color: 'black' });

export function createDroneIO(host: DroneIOHost): DroneRobotIO {
  let timerStart = 0;
  const rng = makeRng(1);
  let foreignSaid = false;
  /** the command the program asked last; null when that request was done at once (or nothing was asked yet) */
  let asked: Command | null = null;

  /** An mBot2 member: nothing to do on a drone. The first one of a run says so, once. */
  function foreign<T>(value: T): T {
    if (!foreignSaid) {
      foreignSaid = true;
      host.log('warn', IO_WORDS.notOnTheDrone);
    }
    return value;
  }

  /** The program's new command replaces the one under way (that block's wait ends through claimDrive). */
  function issue(command: Command): void {
    host.world.command = command;
    asked = command;
  }

  /** A request with nothing to do: done at once (the flight goes on as it was). */
  function doneAtOnce(sentence: string | null, level: 'info' | 'warn' = 'warn'): void {
    asked = null;
    if (sentence !== null) host.log(level, sentence);
  }

  /** Where the next move starts: the target of the hold the drone keeps after an arrival (no error adds up), else where it is. */
  function moveStart(): Target {
    const { command, drone: d } = host.world;
    if (command.kind === 'hold' && command.target !== null) return { ...command.target };
    return { x: d.x, y: d.y, z: d.z, yaw: d.yaw };
  }

  /** A fly or a turn: only while flying; on the ground and while taking off or landing it is skipped. */
  function startMove(target: (from: Target) => Target, turn: number): void {
    const mode = host.world.drone.mode;
    if (mode === 'flying') {
      issue({ kind: 'move', target: target(moveStart()), turnLeft: turn, still: 0, last: Infinity, settle: 0, done: false, gaveUp: false });
    } else if (mode === 'landed') {
      doneAtOnce(IO_WORDS.onGround);
    } else {
      doneAtOnce(IO_WORDS.busy);
    }
  }

  const drone: DroneIO = {
    takeOff() {
      if (startTakeOff(host.world.drone)) issue({ kind: 'take-off', settle: 0, done: false });
      else doneAtOnce(IO_WORDS.alreadyFlying, 'info');
    },
    land() {
      const d = host.world.drone;
      if (startLanding(d)) issue({ kind: 'land', done: false });
      // (already on its way down: this block waits until it has landed too)
      else if (d.mode === 'landing') issue({ kind: 'land', done: false });
      else doneAtOnce(null);
    },
    move(direction: DroneDirection, cm: number) {
      const n = Number.isFinite(cm) ? cm : 0;
      startMove((from) => moveTarget(from, direction, n), 0);
    },
    turn(degreesClockwise: number) {
      const n = Number.isFinite(degreesClockwise) ? degreesClockwise : 0;
      // (signed: a turn of 270 to the right turns 270 to the right, not 90 to the left)
      startMove((from) => ({ ...from, yaw: (((from.yaw + n) % 360) + 360) % 360 }), n);
    },
    moveDone() {
      return asked === null || asked.kind === 'hold' || asked.done || host.world.command !== asked;
    },
    setSpeed(cmPerSecond: number) {
      if (Number.isNaN(cmPerSecond)) return;
      const used = Math.min(DRONE.MAX_MOVE_SPEED, Math.max(DRONE.MIN_MOVE_SPEED, cmPerSecond));
      host.world.speed = used;
      if (used !== cmPerSecond) host.log('warn', IO_WORDS.speedClamped(cmPerSecond, used));
    },
    hover() {
      host.world.command = { kind: 'hold', target: null };
    },
    heightCm() {
      return heightOf(host.world.drone);
    },
    flying() {
      return isFlying(host.world.drone);
    },
  };

  return {
    dt: DRONE.DT,
    get time() {
      return host.time();
    },
    config: DRONE_ROBOT_CONFIG,
    drone,

    // ---- drive: the drone has no wheels; "stop all" (stopWheel('all')) makes it hover
    setWheelRpm: () => foreign(undefined),
    setWheelPower: () => foreign(undefined),
    stopWheel(wheel) {
      if (wheel === 'all') drone.hover();
      else foreign(undefined);
    },
    startMotion: () => foreign(undefined),
    motionDone: () => true,
    wheelAngle: () => foreign(0),
    resetWheelAngle: () => foreign(undefined),
    wheelRpm: () => foreign(0),
    wheelPower: () => foreign(0),

    // ---- servos
    setServo: () => foreign(undefined),
    servoAngle: () => foreign(0),
    servoDone: () => true,

    // ---- sensors
    probe: () => foreign(NO_PROBE),
    lineStatus: () => foreign(0),
    lineOffset: () => foreign(0),
    ultrasonicCm: () => foreign(DRONE_ROBOT_CONFIG.ultrasonic.maxRangeCm),
    frontColor: () => foreign('none' as const),
    yawDeg: () => foreign(0),
    resetYaw: () => foreign(undefined),

    // ---- DC motors (no fan)
    setDcMotor: () => foreign(undefined),
    stopDcMotor: () => foreign(undefined),
    dcMotorPower: () => 0,

    // ---- CyberPi
    buttonDown: () => foreign(false),
    setLed: () => foreign(undefined),
    print: () => foreign(undefined),
    showLabel: () => foreign(undefined),
    clearScreen: () => foreign(undefined),
    tone: () => foreign(undefined),
    timer: () => host.time() - timerStart,
    resetTimer() {
      timerStart = host.time();
    },

    // ---- misc: the same random numbers in every run
    random: () => rng(),
    log(level, text, blockId) {
      host.log(level, text, blockId);
    },
  };
}
