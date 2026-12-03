/**
 * The Drone simulator: one run - its kind, its clock, the student's program, the pilot's actions,
 * the referee, and what the screen is told.
 *
 *   const sim = createDroneSim({ kind: 'coded', program });   // 'ready': the drone on the start pad
 *   sim.go();                       // 'running': the clock starts (a coded run starts its program)
 *   sim.step(1);                    // one tick of 0.01 s (the screen steps as the real clock goes)
 *   sim.setSticks(...); sim.act('land');    // the pilot (keys, touch sticks, the run's buttons)
 *   sim.drainEvents();              // what the referee said, and the console lines
 *
 * RUN KINDS (rules §5). Manual: the pilot flies with the sticks. Coded: the program flies (the
 * shared interpreter, ../vm, through the drone's robot, ./io.ts) and the score is doubled - until
 * somebody steers: any stick, or a take-off by the team (T while the drone is on the ground), stops
 * the program for good (a TAKEOVER) and the run goes on as a manual run, not doubled. Land and Stop
 * are always allowed: they stop the program and keep the doubling (each says so once, in words
 * true of what the drone does then); a Restart starts the program again from its first block.
 *
 * ONE TICK (design 4.2), in this order:
 *   1. pilot actions given since the last tick have already been applied (act() changes the world
 *      at once); sticks given with setSticks() are used from this tick;
 *   2. coded run, the program in control: vm.step() - the blocks call the drone's robot, which
 *      writes the command, the speed, and starts a take-off or a landing;
 *   3. the wanted velocity: from the sticks (pilot) or from the command (program);
 *   4. the flight model moves the drone (flight.ts stepFlight), then the command is checked
 *      (updateCommand: a give-up is said in the console, with the block that gave the command);
 *   5. the clock counts the tick;
 *   6. each new contact becomes a console line; then the referee watches, and its sentences become
 *      'say' events (so a bump comes before the landing on the bar it bumped into);
 *   7. the end: the landing scored this tick ('landed'), or the time is up ('time', at 180 s).
 *      An end stops the program; the drone stays where it is.
 *
 * Nothing here is random but the program's own random(): two runs with the same inputs are the
 * same, tick for tick. Plain TypeScript, no DOM: it also runs headless (./play.ts).
 */
import type { ProgramJson, ScoreReport, VM } from '../core/types';
import { createVM } from '../vm';
import { NO_STICKS, createWorld, startLanding, startTakeOff, stepFlight, updateCommand, wantedForCommand, wantedFromSticks, type DroneWorld, type Sticks } from './flight';
import { IO_WORDS, createDroneIO } from './io';
import { DRONE } from './numbers';
import { REFEREE_WORDS, createReferee, obstacleWords, type WindowLook } from './referee';

const { DT, RUN_SECONDS } = DRONE;

export type RunKind = 'manual' | 'coded';
export type RunStatus = 'ready' | 'running' | 'finished';
/** How a run ended: the landing on the helipad scored, the 3 minutes were over, or the team said Finished. */
export type DroneEndReason = 'landed' | 'time' | 'finished';
export type PilotAction = 'take-off' | 'land' | 'stop' | 'restart' | 'finish';

export type DroneEvent =
  /** the referee: the banner and the console */
  | { type: 'say'; time: number; text: string }
  /** the program, the drone, the contacts ('event'): the console */
  | { type: 'log'; time: number; level: 'info' | 'warn' | 'error' | 'event'; text: string; blockId?: string };

export interface DroneSimOptions {
  kind: RunKind;
  /** the program of a coded run (captured now: a restart starts it again; edits count from the next run) */
  program?: ProgramJson;
}

export interface DroneSim {
  readonly kind: RunKind;
  readonly status: RunStatus;
  readonly world: DroneWorld;
  /** run seconds since Go */
  readonly time: number;
  readonly timeLeft: number;
  readonly control: 'pilot' | 'program';
  /** coded and nobody steered so far */
  readonly doubled: boolean;
  /** a script of the program is running */
  readonly programRunning: boolean;
  /** coded run, the program ran and has no script running (and the pilot did not stop it) */
  readonly programEnded: boolean;
  /** the pilot stopped the program (Land or Stop) */
  readonly programStopped: boolean;
  readonly restarts: number;
  readonly endReason: DroneEndReason | null;
  /** the referee's end sentence (with the doubled total in a doubled run) */
  readonly endText: string | null;
  /** ready -> running; a coded run starts its program */
  go(): void;
  /** that many ticks of 0.01 s (nothing unless running) */
  step(ticks: number): void;
  /** the final -1..1 values; in a coded run any axis that is not 0 is a takeover */
  setSticks(sticks: Sticks): void;
  /** false = refused, and nothing happened (a restart while flying, a take-off while flying ...) */
  act(action: PilotAction): boolean;
  score(): ScoreReport;
  windowLooks(): WindowLook[];
  /** the blocks running now (to highlight them) */
  activeBlockIds(): string[];
  /** the events since the last call, oldest first */
  drainEvents(): DroneEvent[];
}

/** Each axis made a number within -1..1 (anything else: 0). */
function cleanSticks(s: Sticks): Sticks {
  const axis = (v: number): number => (Number.isFinite(v) ? Math.max(-1, Math.min(1, v)) : 0);
  return { throttle: axis(s.throttle), yaw: axis(s.yaw), pitch: axis(s.pitch), roll: axis(s.roll) };
}

export function createDroneSim(options: DroneSimOptions): DroneSim {
  const kind = options.kind;
  const world = createWorld();
  const referee = createReferee(kind);
  const events: DroneEvent[] = [];
  let status: RunStatus = 'ready';
  let endReason: DroneEndReason | null = null;
  let endText: string | null = null;
  let restarts = 0;
  let programStopped = false;
  /** the program has ended since it last started (said once per start) */
  let programEndedSeen = false;

  const time = (): number => world.tick * DT;
  const say = (text: string): void => {
    events.push({ type: 'say', time: time(), text });
  };
  const log = (level: 'info' | 'warn' | 'error' | 'event', text: string, blockId?: string): void => {
    events.push({ type: 'log', time: time(), level, text, ...(blockId !== undefined ? { blockId } : {}) });
  };

  const io = createDroneIO({ world, time, log });
  const vm: VM | null = kind === 'coded' ? createVM(options.program ?? {}, io) : null;

  /** Somebody steered a coded run: the program stops for good, and the run is not doubled any more. */
  function takeover(): void {
    vm?.stopAll();
    world.control = 'pilot';
    world.command = { kind: 'hold', target: null };
    say(referee.takeover(time()));
  }

  function end(reason: DroneEndReason): void {
    status = 'finished';
    endReason = reason;
    vm?.stopAll();
    const sentences = referee.finish(reason, time());
    // the first one is the end sentence; for a landing the referee said it this tick already
    sentences.forEach((text, i) => {
      if (!(i === 0 && reason === 'landed')) say(text);
    });
    endText = referee.doubled ? `${sentences[0]} ${sentences[sentences.length - 1]}` : sentences[0];
  }

  function tick(): void {
    const d = world.drone;
    if (vm && world.control === 'program') vm.step();
    const wanted = world.control === 'pilot' ? wantedFromSticks(d, world.sticks) : wantedForCommand(d, world.command, world.speed);
    const flightEvents = stepFlight(world, wanted);
    const command = world.command;
    if (updateCommand(world) === 'gave-up') log('warn', IO_WORDS.gaveUp, command.kind === 'hold' ? undefined : command.blockId);
    world.tick++;
    const now = time();
    for (const event of flightEvents) if (event.type === 'bump') log('event', REFEREE_WORDS.bump(obstacleWords(event.what)));
    for (const text of referee.observe(world, flightEvents, now)) say(text);
    if (referee.landingTime !== null) {
      end('landed');
    } else if (now >= RUN_SECONDS - 1e-9) {
      end('time');
    } else if (vm && world.control === 'program' && !programStopped && !programEndedSeen && !vm.running) {
      // (D9: the run goes on - until the time is up or the team says Finished)
      programEndedSeen = true;
      say(REFEREE_WORDS.programEnded);
    }
  }

  return {
    kind,
    get status() {
      return status;
    },
    world,
    get time() {
      return time();
    },
    get timeLeft() {
      return Math.max(0, RUN_SECONDS - time());
    },
    get control() {
      return world.control;
    },
    get doubled() {
      return referee.doubled;
    },
    get programRunning() {
      return vm !== null && vm.running;
    },
    get programEnded() {
      return programEndedSeen && !programStopped && world.control === 'program';
    },
    get programStopped() {
      return programStopped;
    },
    get restarts() {
      return restarts;
    },
    get endReason() {
      return endReason;
    },
    get endText() {
      return endText;
    },

    go() {
      if (status !== 'ready') return;
      status = 'running';
      say(REFEREE_WORDS.go(kind));
      if (vm) {
        world.control = 'program';
        vm.start();
      }
    },

    step(ticks: number) {
      for (let i = 0; i < ticks && status === 'running'; i++) tick();
    },

    setSticks(sticks: Sticks) {
      if (status !== 'running') return;
      const clean = cleanSticks(sticks);
      world.sticks = clean;
      const steered = clean.throttle !== 0 || clean.yaw !== 0 || clean.pitch !== 0 || clean.roll !== 0;
      if (steered && world.control === 'program') takeover();
    },

    act(action: PilotAction) {
      if (status !== 'running') return false;
      const d = world.drone;
      switch (action) {
        case 'take-off':
          // (pressing T while the drone flies changes nothing and costs nothing)
          if (d.mode !== 'landed') return false;
          // a take-off by the team steers the drone (rules §5)
          if (world.control === 'program') takeover();
          startTakeOff(d);
          return true;
        case 'land': {
          if (d.mode === 'landed') return false;
          const stops = world.control === 'program' && !programStopped;
          if (stops) {
            vm?.stopAll();
            programStopped = true;
          }
          // (a drone already landing goes on landing: then, with the program already stopped, nothing is new to say)
          const lands = startLanding(d);
          if (world.control === 'program' && (stops || lands)) say(REFEREE_WORDS.pilotLand);
          return true;
        }
        case 'stop':
          if (world.control === 'pilot') {
            world.sticks = NO_STICKS;
          } else if (!programStopped) {
            vm?.stopAll();
            programStopped = true;
            world.command = { kind: 'hold', target: null };
            // (a take-off ends at its height and then hovers; a landing goes on; on the ground the drone stays there)
            say(
              d.mode === 'taking-off'
                ? REFEREE_WORDS.pilotStopTakingOff
                : d.mode === 'landing'
                  ? REFEREE_WORDS.pilotStopLanding
                  : d.mode === 'landed'
                    ? REFEREE_WORDS.pilotStopGround
                    : REFEREE_WORDS.pilotStop,
            );
          }
          return true;
        case 'restart': {
          if (d.mode !== 'landed') return false;
          restarts++;
          // back on the start pad, motors stopped; the clock, the points and the fallen balls stay
          Object.assign(d, createWorld().drone);
          for (const ball of world.balls) ball.wash = 0;
          world.speed = DRONE.MOVE_SPEED;
          world.command = { kind: 'hold', target: null };
          world.touching = new Set();
          if (vm && world.control === 'program') {
            // the program captured at Go, from its first block
            programStopped = false;
            programEndedSeen = false;
            vm.stopAll();
            vm.start();
          }
          say(referee.restart(world, time()));
          return true;
        }
        case 'finish':
          end('finished');
          return true;
      }
    },

    score: () => referee.score(),
    windowLooks: () => referee.windowLooks(world),
    activeBlockIds: () => (vm ? vm.activeBlockIds() : []),
    drainEvents: () => events.splice(0),
  };
}
