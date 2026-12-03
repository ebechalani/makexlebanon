/**
 * The Drone simulator: the referee - what scores, when, and every sentence it says.
 *
 * It follows the organiser's short rules (27 November 2026; §7 to §12, "proposed" scoring) and what
 * this simulator assumes where they are open (lead decision D9):
 *
 *   +10  take-off from the start pad: the first time the drone lifts off the start pad after Go
 *   +10 +15 +20 +25  windows 1 to 4: the whole drone has passed through the opening while flying,
 *        either way; each window once, in the order 1 to 4 - a skipped window cannot score after a
 *        later one has scored; flying over, under or beside a window scores nothing, and the drone
 *        may try again
 *   +10  each red ball fallen, -10 each blue ball fallen (counted at the end; a ball never comes back)
 *   +20  landing on the helipad: landed on the floor, motors stopped, the whole round body inside
 *        the helipad square. The run ends there.
 *   +20  bonus: the four windows, the three red balls down, the three blue ones up and the landing
 *   -5   each restart
 *   A run never scores below 0. A coded run in which nobody steered is doubled (at most 300).
 *
 * WINDOWS (design 5.2). The four frames stand in one row: their thickness (FRAME_BAR) is a band of
 * y. The drone is IN THE BAND while any part of it is in that thickness. A pass is a visit to the
 * band that leaves it on the other side; it counts when, on every tick of the visit, the drone
 * flew (its motors ran) and the slice of it that was inside the frame's thickness was inside the
 * opening (whole()). Touching the frame is free (rules §10): the push-out of the flight model keeps
 * the drone out of the bars, so a slice inside the opening went through it. (A whole-circle test on
 * every tick of the band refuses an entry at an angle that never meets the frame, and every pass
 * that brushes a side bar; the 1e-6 room takes the rounding of a push-out.)
 *
 * The run's sentences are said here only: REFEREE_WORDS (each becomes a 'say' event of the sim:
 * the banner and the console). Every number in them comes from ./numbers.ts.
 *
 * Plain TypeScript, no DOM.
 */
import type { ScoreLine, ScoreReport } from '../core/types';
import { BALLS, WINDOWS, type BoxName, type WindowSpec } from './field';
import { isFlying, type DroneState, type DroneWorld, type FlightEvent } from './flight';
import { DRONE, type WindowNumber } from './numbers';
import type { DroneEndReason, RunKind } from './sim';

/** How the screen draws a window: as usual, amber while the drone is inside it on a clean pass, green when it scored, grey when it can no longer score. */
export type WindowLook = 'idle' | 'inside' | 'scored' | 'closed';

const R = DRONE.DRONE_RADIUS;
const H = DRONE.DRONE_HEIGHT / 2;
const P = DRONE.POINTS;
const { WINDOW_ROW_Y, FRAME_BAR } = DRONE;
/** the frames' thickness: y from SLAB0 to SLAB1 */
const SLAB0 = WINDOW_ROW_Y - FRAME_BAR / 2;
const SLAB1 = WINDOW_ROW_Y + FRAME_BAR / 2;
const RED_BALLS = BALLS.filter((ball) => ball.colour === 'red').length;
const BLUE_BALLS = BALLS.length - RED_BALLS;
const RUN_MINUTES = DRONE.RUN_SECONDS / 60;

/** A number of points with its sign as the rules print it: −10 (U+2212). */
const signed = (points: number): string => (points < 0 ? `−${-points}` : `${points}`);

/** Run seconds as the clock shows them, the tenths cut off: 83.47 -> "1:23.4". */
export function clock(seconds: number): string {
  // (times are tick x 0.01: the little room keeps 43.7 from reading 43.6)
  const tenths = Math.floor(Math.max(0, seconds) * 10 + 1e-6);
  const minutes = Math.floor(tenths / 600);
  const rest = tenths - minutes * 600;
  return `${minutes}:${String(Math.floor(rest / 10)).padStart(2, '0')}.${rest % 10}`;
}

/** What the drone bumped into or landed on, in words: "the frame of window 3", "the ball rail", "a ball holder", "the net". */
export function obstacleWords(what: BoxName | 'net'): string {
  if (what === 'net') return 'the net';
  if (what.startsWith('holder-')) return 'a ball holder';
  if (what.startsWith('rail-')) return 'the ball rail';
  return `the frame of window ${what.charAt(1)}`;
}

/** Every sentence of the referee (English). */
export const REFEREE_WORDS = {
  go: (kind: RunKind): string => (kind === 'manual' ? 'Go! A manual run: the clock is running.' : 'Go! A coded run: your program starts now.'),
  takeOff: (t: number): string => `Take-off from the start pad at ${clock(t)}: ${P.takeOff} points.`,
  windowPassed: (n: WindowNumber, points: number): string => `Window ${n} passed: ${points} points.`,
  windowAgain: (n: WindowNumber): string => `Window ${n} passed again: each window scores once.`,
  windowSkipped: (n: WindowNumber, later: number): string =>
    `Window ${n} passed, but window ${later} has already scored: a skipped window cannot score any more.`,
  windowMissed: (n: WindowNumber): string => `Window ${n} does not count: the whole drone must pass through the opening while flying.`,
  redFell: (count: number): string => `A red ball has fallen: ${count} of ${RED_BALLS}.`,
  blueFell: (count: number): string =>
    `A blue ball has fallen (${count} of ${BLUE_BALLS}): ${signed(P.blueBall)} points. Blue balls must stay on their holders.`,
  landedHelipad: (t: number): string => `Landed on the helipad at ${clock(t)}: ${P.landing} points. The run is over.`,
  // (the next three: "Take off again" only when the run is not doubled - in a doubled run T on the ground would be a
  // takeover, which ends the doubling; lead decisions D9: "the pilot may take off again (manual) or restart")
  landedBeside: (doubled: boolean): string =>
    `Landed, but not completely on the helipad: no landing points.${doubled ? '' : ' Take off again, or restart.'}`,
  landedFloor: (doubled: boolean): string =>
    doubled ? 'Landed on the floor: no landing points.' : 'Landed on the floor. Take off again from here, or restart.',
  landedOnObstacle: (what: string, doubled: boolean): string =>
    `The drone landed on ${what}: no landing points.${doubled ? '' : ' Take off again, or restart.'}`,
  /** (a console line of the sim, once per contact) */
  bump: (what: string): string => `Bumped into ${what}.`,
  restart: (n: number): string => `Restart ${n}: the drone is back on the start pad, ${signed(P.restart)} points. The clock keeps running.`,
  takeover: (t: number): string => `You flew the drone yourself at ${clock(t)}: the program has stopped. The run is now a manual run, not doubled.`,
  pilotLand: 'Land pressed: the program has stopped and the drone lands. The run is still doubled.',
  pilotStop: 'Stop pressed: the program has stopped and the drone hovers. The run is still doubled.',
  /** (Stop while the drone takes off: the take-off ends at its height, then the drone hovers) */
  pilotStopTakingOff: 'Stop pressed: the program has stopped; the take-off ends at its height and the drone hovers. The run is still doubled.',
  /** (Stop while the drone lands: the landing goes on) */
  pilotStopLanding: 'Stop pressed: the program has stopped and the drone goes on landing. The run is still doubled.',
  /** (Stop while the drone stands with its motors stopped: the safety stop before a take-off) */
  pilotStopGround: 'Stop pressed: the program has stopped and the drone stays on the ground. The run is still doubled.',
  // (the team may still land the drone with Land, which never costs the doubling: a landing on the helipad then scores and ends the run)
  programEnded: 'Your program has ended. The run goes on until a landing on the helipad scores, the time is up or you press Finished.',
  bonus: `All three missions are complete: ${P.bonus} bonus points.`,
  endTime: `The ${RUN_MINUTES} minutes are over: the run has ended.`,
  endFinished: (t: number): string => `You said Finished at ${clock(t)}: the run has ended.`,
  doubledTotal: (subtotal: number, total: number): string => `Coded run, nobody steered: ${subtotal} points, doubled: ${total}.`,
};

export interface Referee {
  /** watch one tick (after the drone moved and the clock counted it); returns the sentences said */
  observe(world: DroneWorld, events: FlightEvent[], time: number): string[];
  /** a restart (the drone is already back on the start pad): count it, and start the windows afresh */
  restart(world: DroneWorld, time: number): string;
  /** somebody steered a coded run: it is not doubled any more */
  takeover(time: number): string;
  /** the end of the run: the end sentence first, then the bonus and the doubled total when they apply */
  finish(reason: DroneEndReason, time: number): string[];
  score(): ScoreReport;
  windowLooks(world: DroneWorld): WindowLook[];
  /** a coded run in which nobody steered so far */
  readonly doubled: boolean;
  readonly landingTime: number | null;
  readonly windowsScored: Array<{ n: WindowNumber; time: number }>;
}

type Side = -1 | 0 | 1;

interface WindowState {
  /** where the drone was at the last tick: in front of the row (-1), in the band (0), behind it (+1) */
  side: Side;
  /** the side the present visit to the band came from */
  from: -1 | 1;
  /** every tick of the present visit: flying, and the slice in the frame inside the opening */
  clean: boolean;
  /** the present visit came near this frame (a miss is said only for a window the drone tried) */
  near: boolean;
  scoredAt: number | null;
}

/** In the band (any part of the drone in the frames' thickness), or in front of it, or behind it. */
function sideOf(y: number): Side {
  if (y + R > SLAB0 && y - R < SLAB1) return 0;
  return y < WINDOW_ROW_Y ? -1 : 1;
}

/** The slice of the drone inside the frame's thickness is inside the opening (call it in the band). */
function whole(spec: WindowSpec, d: DroneState): boolean {
  // how far the centre is from the frame's thickness, and the half-width of the slice of the circle there
  const dy = Math.max(0, SLAB0 - d.y, d.y - SLAB1);
  const c = Math.sqrt(Math.max(0, R * R - dy * dy));
  return Math.abs(d.x - spec.x) + c <= spec.opening / 2 + 1e-6 && d.z - H >= spec.bottom - 1e-6 && d.z + H <= spec.top + 1e-6;
}

/** The round body overlaps a square pad (seen from above) without being inside it: "beside" the helipad. */
function overlapsPad(pad: { x: number; y: number; size: number }, x: number, y: number): boolean {
  const half = pad.size / 2;
  const qx = Math.max(pad.x - half, Math.min(pad.x + half, x));
  const qy = Math.max(pad.y - half, Math.min(pad.y + half, y));
  return Math.hypot(x - qx, y - qy) < R;
}

export function createReferee(kind: RunKind): Referee {
  const start = sideOf(DRONE.START_PAD.y);
  const windows: WindowState[] = WINDOWS.map((): WindowState => ({ side: start, from: -1, clean: false, near: false, scoredAt: null }));
  const scored: Array<{ n: WindowNumber; time: number }> = [];
  /** the highest window that scored (0: none) */
  let highest = 0;
  let takeOffTime: number | null = null;
  let landingTime: number | null = null;
  let red = 0;
  let blue = 0;
  let restarts = 0;
  let doubled = kind === 'coded';
  let takeoverTime: number | null = null;
  let ended = false;

  const bonusEarned = (): boolean => landingTime !== null && scored.length === WINDOWS.length && red === RED_BALLS && blue === 0;

  /** The points of the lines before the doubling (may be below 0). */
  function subtotal(): number {
    const windowPoints = WINDOWS.reduce((sum, spec, i) => sum + (windows[i].scoredAt !== null ? spec.points : 0), 0);
    return (
      (takeOffTime !== null ? P.takeOff : 0) +
      windowPoints +
      P.redBall * red +
      P.blueBall * blue +
      (landingTime !== null ? P.landing : 0) +
      (bonusEarned() ? P.bonus : 0) +
      P.restart * restarts
    );
  }

  function landingSentence(on: 'floor' | BoxName, onHelipad: boolean, d: DroneState, time: number): string {
    if (on === 'floor' && onHelipad) {
      if (landingTime === null) landingTime = time;
      return REFEREE_WORDS.landedHelipad(time);
    }
    if (on === 'floor' && overlapsPad(DRONE.HELIPAD, d.x, d.y)) return REFEREE_WORDS.landedBeside(doubled);
    if (on === 'floor') return REFEREE_WORDS.landedFloor(doubled);
    return REFEREE_WORDS.landedOnObstacle(obstacleWords(on), doubled);
  }

  function pass(spec: WindowSpec, state: WindowState, time: number): string {
    if (state.scoredAt !== null) return REFEREE_WORDS.windowAgain(spec.n);
    if (spec.n < highest) return REFEREE_WORDS.windowSkipped(spec.n, highest);
    state.scoredAt = time;
    highest = spec.n;
    scored.push({ n: spec.n, time });
    return REFEREE_WORDS.windowPassed(spec.n, spec.points);
  }

  return {
    observe(world, events, time) {
      const said: string[] = [];
      const d = world.drone;
      for (const event of events) {
        if (event.type === 'lift-off') {
          if (event.from === 'start-pad' && takeOffTime === null) {
            takeOffTime = time;
            said.push(REFEREE_WORDS.takeOff(time));
          }
        } else if (event.type === 'landed') {
          said.push(landingSentence(event.on, event.onHelipad, d, time));
        } else if (event.type === 'ball') {
          if (BALLS[event.index].colour === 'red') said.push(REFEREE_WORDS.redFell(++red));
          else said.push(REFEREE_WORDS.blueFell(++blue));
        }
      }
      // the windows
      const side = sideOf(d.y);
      const flying = isFlying(d);
      WINDOWS.forEach((spec, i) => {
        const state = windows[i];
        if (side === 0) {
          if (state.side !== 0) {
            state.from = state.side;
            state.clean = true;
            state.near = false;
          }
          if (!(flying && whole(spec, d))) state.clean = false;
          if (Math.abs(d.x - spec.x) < spec.opening / 2 + FRAME_BAR + R) state.near = true;
        } else if (state.side === 0 && side !== state.from) {
          // it left the band on the other side
          if (state.clean) said.push(pass(spec, state, time));
          else if (state.near && state.scoredAt === null && spec.n > highest) said.push(REFEREE_WORDS.windowMissed(spec.n));
        }
        state.side = side;
      });
      return said;
    },

    restart(world) {
      restarts++;
      // (not the "leaving" step: a restart is not a pass)
      const side = sideOf(world.drone.y);
      for (const state of windows) {
        state.side = side;
        state.clean = false;
      }
      return REFEREE_WORDS.restart(restarts);
    },

    takeover(time) {
      if (doubled) {
        doubled = false;
        takeoverTime = time;
      }
      return REFEREE_WORDS.takeover(time);
    },

    finish(reason, time) {
      ended = true;
      const sentences: string[] = [];
      if (reason === 'landed') sentences.push(REFEREE_WORDS.landedHelipad(landingTime ?? time));
      else if (reason === 'time') sentences.push(REFEREE_WORDS.endTime);
      else sentences.push(REFEREE_WORDS.endFinished(time));
      if (bonusEarned()) sentences.push(REFEREE_WORDS.bonus);
      if (doubled) {
        const sub = Math.max(0, subtotal());
        sentences.push(REFEREE_WORDS.doubledTotal(sub, sub * DRONE.CODED_FACTOR));
      }
      return sentences;
    },

    score() {
      const sub = subtotal();
      const clamped = Math.max(0, sub);
      const lines: ScoreLine[] = [];
      lines.push({
        id: 'take-off',
        label: 'Take-off from the start pad',
        points: takeOffTime !== null ? P.takeOff : 0,
        max: P.takeOff,
        ok: takeOffTime !== null,
        detail: takeOffTime !== null ? `Lifted off the start pad at ${clock(takeOffTime)}.` : 'Not yet: take off from the start pad.',
        ...(takeOffTime !== null ? { time: takeOffTime } : {}),
      });
      WINDOWS.forEach((spec, i) => {
        const at = windows[i].scoredAt;
        lines.push({
          id: `window-${spec.n}`,
          label: `Window ${spec.n}`,
          points: at !== null ? spec.points : 0,
          max: spec.points,
          ok: at !== null,
          detail: at !== null ? `Passed at ${clock(at)}.` : spec.n < highest ? 'Skipped: a later window has already scored.' : 'Not passed yet.',
          ...(at !== null ? { time: at } : {}),
        });
      });
      lines.push({
        id: 'red-balls',
        label: `Red balls fallen (${P.redBall} each)`,
        points: P.redBall * red,
        max: P.redBall * RED_BALLS,
        ok: red === RED_BALLS,
        detail: `${red} of ${RED_BALLS} ${red === 1 ? 'has' : 'have'} fallen.`,
      });
      lines.push({
        id: 'landing',
        label: 'Landing on the helipad',
        points: landingTime !== null ? P.landing : 0,
        max: P.landing,
        ok: landingTime !== null,
        detail: landingTime !== null ? `Landed at ${clock(landingTime)}.` : 'Not yet.',
        ...(landingTime !== null ? { time: landingTime } : {}),
      });
      const bonus = bonusEarned();
      lines.push({
        id: 'bonus',
        label: 'Bonus: all three missions complete',
        points: bonus ? P.bonus : 0,
        max: P.bonus,
        ok: bonus,
        detail: bonus
          ? 'Four windows, the three red balls down, the blue ones on their holders, and the landing.'
          : 'Needs all four windows, the three red balls down, no blue ball down and the landing.',
      });
      // (the two penalty lines give 0, not -0, when nothing fell and nobody restarted: -10 x 0 is -0)
      lines.push({
        id: 'blue-balls',
        label: `Blue balls fallen (${signed(P.blueBall)} each)`,
        points: blue === 0 ? 0 : P.blueBall * blue,
        max: 0,
        ok: blue === 0,
        detail: blue === 0 ? 'None has fallen.' : `${blue} ${blue === 1 ? 'has' : 'have'} fallen.`,
      });
      lines.push({
        id: 'restarts',
        label: `Restarts (${signed(P.restart)} each)`,
        points: restarts === 0 ? 0 : P.restart * restarts,
        max: 0,
        ok: restarts === 0,
        detail: restarts === 0 ? 'None.' : `${restarts} restart${restarts === 1 ? '' : 's'}.`,
      });
      if (kind === 'coded') {
        lines.push({
          id: 'doubled',
          label: `Coded run, nobody steered: total × ${DRONE.CODED_FACTOR}`,
          points: doubled ? clamped : 0,
          max: 0,
          ok: doubled,
          // (below 0 the lines above are a run score of 0, and 0 is what counts twice: the line says both numbers)
          detail: doubled
            ? sub < 0
              ? `The lines above make ${signed(sub)}; a run score is never below 0, so 0 counts twice.`
              : `The lines above make ${clamped}: they count twice.`
            : `Not doubled: the drone was flown by hand at ${clock(takeoverTime ?? 0)}.`,
        });
      }
      return {
        total: clamped * (doubled ? DRONE.CODED_FACTOR : 1),
        max: doubled ? DRONE.MAX_CODED : DRONE.MAX_MANUAL,
        lines,
        complete: bonus,
        // (rules §12: a run that does not end on the helipad has a time of 3:00)
        ...(ended ? { time: landingTime ?? DRONE.RUN_SECONDS } : {}),
      };
    },

    windowLooks(world) {
      const d = world.drone;
      const inBand = sideOf(d.y) === 0;
      const flying = isFlying(d);
      return WINDOWS.map((spec, i): WindowLook => {
        const state = windows[i];
        if (state.scoredAt !== null) return 'scored';
        if (spec.n < highest) return 'closed';
        if (inBand && state.clean && flying && whole(spec, d)) return 'inside';
        return 'idle';
      });
    },

    get doubled() {
      return doubled;
    },
    get landingTime() {
      return landingTime;
    },
    get windowsScored() {
      return scored.map((entry) => ({ ...entry }));
    },
  };
}
