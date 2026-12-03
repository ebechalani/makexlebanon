/**
 * Which control of the Drone simulator's screen is shown and enabled (design 6.3), and the
 * snapshot of a run the screen draws its controls, its banner and its words from (design 6.6).
 *
 * The snapshot types live here, in a plain module, so that this table, the banner (./banner.ts)
 * and their tests read them under Node; the frame loop (./useDroneSim.ts) makes a snapshot with
 * snapshotOf() every UI_INTERVAL_MS and hands the same types on (it re-exports them).
 *
 * THE TABLE (design 6.3), by the columns of a run:
 *   ready                              before Go (a coded run's drone is not the program's yet)
 *   running, program flies             control 'program': a coded run nobody has steered, the drone
 *                                      in the air or on the ground (also after the program's end
 *                                      or a Stop)
 *   running, pilot, in the air / landed  a manual run, or a coded run after a takeover
 *   finished
 *
 * Plain TypeScript (no DOM, no React), so the tests read it under Node.
 */
import type { ScoreReport } from '../../core/types';
import { BALLS, onHelipad, onStartPad } from '../../drone/field';
import { heightOf, type DroneWorld, type FlightMode } from '../../drone/flight';
import { DRONE, type WindowNumber } from '../../drone/numbers';
import type { WindowLook } from '../../drone/referee';
import type { DroneEndReason, DroneSim, RunKind, RunStatus } from '../../drone/sim';
import type { FieldView } from './words';

/** How fast the clock of a coded run goes: 1, 2 or 4 times (a manual run is always 1x). */
export type ClockSpeed = (typeof DRONE.CODED_SPEEDS)[number];

/** What the screen shows of a run (design 6.6), made from the sim by snapshotOf(). */
export interface DroneSnapshot {
  status: RunStatus;
  kind: RunKind;
  control: 'pilot' | 'program';
  doubled: boolean;
  /** run seconds since Go */
  time: number;
  timeLeft: number;
  score: ScoreReport;
  mode: FlightMode;
  /** the height of the drone's underside above the floor, cm */
  height: number;
  /** the drone stands with its motors stopped (mode 'landed') */
  onGround: boolean;
  programRunning: boolean;
  programEnded: boolean;
  programStopped: boolean;
  restarts: number;
  endReason: DroneEndReason | null;
  endText: string | null;
  /** window 1 to 4 */
  windowLooks: WindowLook[];
  field: FieldView;
}

/** The windows that scored, by the referee's own lines (window-1 ... window-4), in their order. */
function windowsScored(score: ScoreReport): WindowNumber[] {
  const scored: WindowNumber[] = [];
  for (const spec of DRONE.WINDOWS) if (score.lines.some((line) => line.id === `window-${spec.n}` && line.ok)) scored.push(spec.n);
  return scored;
}

/** What the description of the 3D view reads (./words.ts fieldInWords), for the world and the referee's score. */
export function fieldViewOf(world: Pick<DroneWorld, 'drone' | 'balls'>, score: ScoreReport): FieldView {
  const d = world.drone;
  // standing: motors stopped, or a take-off that has not lifted off its rest yet (its spin-up)
  const standing = d.mode === 'landed' || (d.mode === 'taking-off' && !d.liftedOff);
  let where: FieldView['where'] = 'air';
  if (standing) where = d.restOn !== 'floor' ? 'obstacle' : onStartPad(d.x, d.y) ? 'start-pad' : onHelipad(d.x, d.y) ? 'helipad' : 'floor';
  let red = 0;
  let blue = 0;
  BALLS.forEach((ball, i) => {
    if (!world.balls[i]?.fallen) return;
    if (ball.colour === 'red') red++;
    else blue++;
  });
  return { where, x: d.x, y: d.y, height: heightOf(d), windows: windowsScored(score), red, blue };
}

/** The snapshot of a run as it is now (design 6.6). */
export function snapshotOf(sim: DroneSim): DroneSnapshot {
  const d = sim.world.drone;
  const score = sim.score();
  return {
    status: sim.status,
    kind: sim.kind,
    control: sim.control,
    doubled: sim.doubled,
    time: sim.time,
    timeLeft: sim.timeLeft,
    score,
    mode: d.mode,
    height: heightOf(d),
    onGround: d.mode === 'landed',
    programRunning: sim.programRunning,
    programEnded: sim.programEnded,
    programStopped: sim.programStopped,
    restarts: sim.restarts,
    endReason: sim.endReason,
    endText: sim.endText,
    windowLooks: sim.windowLooks(),
    field: fieldViewOf(sim.world, score),
  };
}

/**
 * A press this soon after the first button changed its face (ms), or this soon after the last press
 * of Restart, is the second half of a double click or a double tap: it is let go. (Without it a
 * double click on Go was Go and Finished at 0:00, one on Finished was Finished and then New run, the
 * result wiped, and one on Restart cost the restart's points twice.)
 */
export const PRESS_SETTLE_MS = 500;

/** A press at `now` comes too soon after `since` (the face's change, or the last press; ms of the same clock; null: never). */
export function pressTooSoon(now: number, since: number | null): boolean {
  return since !== null && now - since < PRESS_SETTLE_MS;
}

/** The console opens by itself at the first problem of a run (errors where there were none), not again with each one after it. */
export function consoleOpensBySelf(hadErrors: boolean, errorCount: number): boolean {
  return errorCount > 0 && !hadErrors;
}

/** The key hint is shown unless the device has a touch screen and nothing else (no mouse, no pen). */
export function keyHintShown(finePointer: boolean, coarsePointer: boolean): boolean {
  return finePointer || !coarsePointer;
}

/** Which control is shown and enabled (design 6.3). The camera switch is always enabled and is not here. */
export interface Controls {
  /** the run-kind switch cannot be changed (while the run runs) */
  kindLocked: boolean;
  /** the face of the first button: Go, Finished, New run */
  primary: 'go' | 'finished' | 'new-run';
  takeOff: { shown: boolean; enabled: boolean };
  land: { enabled: boolean };
  stop: { enabled: boolean };
  restart: { enabled: boolean };
  /** the speed switch of a coded run; `value`: the speed the clock runs at (1 when the switch is hidden) */
  speed: { shown: boolean; enabled: boolean; value: ClockSpeed };
  /** the two touch pads */
  pads: { shown: boolean; enabled: boolean };
  /** a flight key: 'go-first' says notes.goFirst, 'live' flies (in a coded run: a takeover), 'off' is ignored */
  keys: 'go-first' | 'live' | 'off';
}

/**
 * The controls for a snapshot (design 6.3, row by row). `touch`: the device has a coarse pointer
 * (the pads are shown only there); `speed`: the speed chosen on the switch.
 */
export function controlsFor(snapshot: DroneSnapshot, touch: boolean, speed: ClockSpeed): Controls {
  const running = snapshot.status === 'running';
  // the two pilot columns: a manual run, or a coded run after a takeover
  const pilot = running && snapshot.control === 'pilot';
  // the program flies: a coded run nobody steered (in the air or on the ground, its program running, ended or stopped)
  const program = running && snapshot.control === 'program';
  const landed = snapshot.mode === 'landed';
  // before Go and after the end the kind decides; while running, who flies
  const flownByHand = running ? pilot : snapshot.kind === 'manual';
  const speedShown = snapshot.kind === 'coded' && !pilot;
  return {
    kindLocked: running,
    primary: snapshot.status === 'ready' ? 'go' : running ? 'finished' : 'new-run',
    takeOff: { shown: flownByHand, enabled: pilot && landed },
    land: { enabled: program ? snapshot.mode === 'taking-off' || snapshot.mode === 'flying' : pilot && !landed },
    stop: { enabled: running },
    restart: { enabled: running && landed },
    speed: { shown: speedShown, enabled: speedShown, value: speedShown ? speed : 1 },
    pads: { shown: touch && flownByHand, enabled: touch && pilot },
    keys: snapshot.status === 'ready' ? 'go-first' : running ? 'live' : 'off',
  };
}
