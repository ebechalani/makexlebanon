/**
 * The Drone simulator without a screen: play a whole run and get its result - for the tests, the
 * examples and anyone who wants to check a program or a way of flying.
 *
 *   playProgram(program)                            a coded run of a block program
 *   playProgram(program, { finishAfterProgram: 1 }) ... and "Finished" 1 s after the program has
 *                                                   ended and the drone stands still (a run that
 *                                                   does not end by landing on the helipad)
 *   playPilot(pilot)                                a manual run: `pilot` gives the sticks (and at
 *                                                   most one action) before every tick
 *
 * It is the same run as on the screen (./sim.ts: the same world, interpreter and referee, tick by
 * tick); the screen only steps it as the real clock goes. The same inputs always give the same
 * result.
 *
 * Plain TypeScript, no DOM: it runs under Node.
 */
import type { ProgramJson, ScoreReport } from '../core/types';
import { NO_STICKS, type Sticks } from './flight';
import { DRONE, type WindowNumber } from './numbers';
import { createDroneSim, type DroneEndReason, type DroneSim, type PilotAction } from './sim';

/** What a pilot does before a tick: the sticks to hold during it (left out: released) and at most one action. */
export interface PilotInput {
  sticks?: Sticks;
  action?: PilotAction;
}

/** A pilot: called before every tick; null once it has nothing more to do (the sticks are then released). */
export type PilotFn = (sim: DroneSim) => PilotInput | null;

export interface PlayOptions {
  /** stop after this many run seconds, as if the clock stopped there (default: the whole run, 180 s) */
  maxSeconds?: number;
  /**
   * say "Finished" this many seconds after the program has ended (playProgram) or the pilot has
   * nothing more to do (playPilot) and the drone stands still - landed, or hovering - for a run
   * that does not end by landing on the helipad (default: never, the run goes on until 3:00)
   */
  finishAfterProgram?: number;
}

export interface PlayResult {
  score: ScoreReport;
  /** how the run ended; null when maxSeconds stopped it before its end */
  endReason: DroneEndReason | null;
  /** run seconds at the end */
  time: number;
  /** the windows that scored, in the order they scored, with their times */
  windows: Array<{ n: WindowNumber; time: number }>;
  /** red and blue balls fallen */
  red: number;
  blue: number;
  landedOnHelipad: boolean;
  restarts: number;
  doubled: boolean;
  /** what the referee said, in order */
  said: string[];
  /** the console lines of the program, the drone and the contacts, in order, as "level: text" ("warn: ...", "event: Bumped into ...") */
  logs: string[];
  ticks: number;
}

/** The drone stands still: landed, or hovering without moving or turning. */
function standsStill(sim: DroneSim): boolean {
  const d = sim.world.drone;
  if (d.mode === 'landed') return true;
  return d.mode === 'flying' && Math.hypot(d.vx, d.vy, d.vz) < DRONE.ARRIVED_SPEED && Math.abs(d.yawRate) < DRONE.ARRIVED_YAW_RATE;
}

/** Step a running sim to its end (or maxSeconds), before every tick asking `before` (true: it has nothing more to do). */
function playOut(sim: DroneSim, options: PlayOptions, before: () => boolean): PlayResult {
  const said: string[] = [];
  const logs: string[] = [];
  const drain = (): void => {
    for (const event of sim.drainEvents()) {
      if (event.type === 'say') said.push(event.text);
      else logs.push(`${event.level}: ${event.text}`);
    }
  };
  const maxTicks = Math.round(Math.min(options.maxSeconds ?? DRONE.RUN_SECONDS, DRONE.RUN_SECONDS) / DRONE.DT);
  const finishTicks = options.finishAfterProgram === undefined ? null : Math.round(options.finishAfterProgram / DRONE.DT);
  let still = 0;
  while (sim.status === 'running' && sim.world.tick < maxTicks) {
    const idle = before();
    if (finishTicks !== null) {
      still = idle && standsStill(sim) ? still + 1 : 0;
      if (still > finishTicks) {
        sim.act('finish');
        break;
      }
    }
    sim.step(1);
  }
  drain();
  const balls = sim.world.balls;
  const fallen = (colour: string): number => balls.filter((ball, i) => ball.fallen && DRONE.BALL_COLOURS[i] === colour).length;
  const score = sim.score();
  const landingLine = score.lines.find((line) => line.id === 'landing');
  return {
    score,
    endReason: sim.endReason,
    time: sim.time,
    windows: score.lines
      .filter((line) => line.id.startsWith('window-') && line.ok && line.time !== undefined)
      .map((line) => ({ n: Number(line.id.slice('window-'.length)) as WindowNumber, time: line.time as number }))
      .sort((a, b) => a.time - b.time),
    red: fallen('red'),
    blue: fallen('blue'),
    landedOnHelipad: landingLine?.ok === true,
    restarts: sim.restarts,
    doubled: sim.doubled,
    said,
    logs,
    ticks: sim.world.tick,
  };
}

/** A coded run of `program`, from Go to its end (or `maxSeconds`). */
export function playProgram(program: ProgramJson, options: PlayOptions = {}): PlayResult {
  const sim = createDroneSim({ kind: 'coded', program });
  sim.go();
  return playOut(sim, options, () => sim.programEnded);
}

/** A manual run flown by `pilot`, from Go to its end (or `maxSeconds`). */
export function playPilot(pilot: PilotFn, options: PlayOptions = {}): PlayResult {
  const sim = createDroneSim({ kind: 'manual' });
  sim.go();
  let done = false;
  return playOut(sim, options, () => {
    if (done) return true;
    const input = pilot(sim);
    if (input === null) {
      done = true;
      sim.setSticks(NO_STICKS);
      return true;
    }
    sim.setSticks(input.sticks ?? NO_STICKS);
    if (input.action !== undefined) sim.act(input.action);
    return false;
  });
}
