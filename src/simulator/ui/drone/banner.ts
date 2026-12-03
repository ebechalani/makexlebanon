/**
 * The banner of the Drone simulator's screen: ONE sentence under the stage that says what just
 * happened or what to do next (design 6.7). A screen reader reads it out (aria-live="polite").
 *
 * Which sentence, first match wins:
 *   1. a note of the screen, while it is shown (NOTE_SECONDS): "Press Go first ..." - the pilot's
 *      own Take off, Land, Restart or Finished ends it at once, and steering again ends the note of
 *      Stop (noteAfterSticks), so that the banner says what happens now;
 *   2. a sentence of the referee, while it is shown (SAY_SECONDS) - among them the Stop sentence
 *      that fits the drone (pilotStop, pilotStopLanding or pilotStopGround, ../../drone/referee.ts);
 *   3. the run runs:
 *        the program flies (control 'program', its program running)        -> programFlies
 *        the program has ended by itself, or the pilot stopped it with Stop or Land:
 *          the drone in the air, hovering (taking off or flying)          -> programEndedFlying / stopped
 *          the drone landing                                              -> programEndedLanding / stoppedLanding
 *          the drone on the ground, motors stopped                        -> programEndedGround / stoppedGround
 *        the pilot flies (a manual run, or after a takeover):
 *          on the start pad before any take-off                           -> onPad (onPadTouch on touch)
 *          on the start pad after a take-off (a restart, or landed there) -> onPadAgain (onPadAgainTouch)
 *          in the air                                                     -> flying (flyingTouch)
 *          resting on a frame or the rail                                 -> onRest
 *          landed anywhere else                                           -> onGround
 *   4. the run is over: the referee's end sentence and the score - in a doubled run without the
 *      referee's doubling sentence, which the score repeats ("Score: 80 points (40 doubled)"), so
 *      that the banner keeps to its lines on a phone (the score sheet shows the whole endText);
 *   5. before Go: readyManual / readyManualTouch / readyCoded.
 *
 * The referee's sentences are never copied here: rule 2 shows them as the referee said them, and
 * rule 4 shows the referee's own end sentence.
 *
 * Plain TypeScript (no DOM, no React), so it is tested under Node.
 */
import type { ScoreReport } from '../../core/types';
import type { Sticks } from '../../drone/flight';
import { REFEREE_WORDS } from '../../drone/referee';
import type { DroneSnapshot } from './run-state';
import { DRONE_WORDS } from './words';

/** How long the banner shows a note of the screen ("Press Go first ..."), s. */
export const NOTE_SECONDS = 4;
/** How long the banner shows a sentence of the referee, s (of the page's clock: a run at 4x is not read 4 times faster). */
export const SAY_SECONDS = 4;

/** A sentence that is shown until `until` (ms, the clock of the page: performance.now or Date.now). */
export interface TimedText {
  text: string;
  until: number;
}

/** A sentence to show for `seconds` from `now` (ms of the page's clock). */
export const showFor = (text: string, seconds: number, now: number): TimedText => ({ text, until: now + seconds * 1000 });

/** The sentence, while it is still to be shown (`now`: ms of the same clock). */
export const stillShown = (timed: TimedText | null, now: number): string | null => (timed !== null && now < timed.until ? timed.text : null);

/**
 * The note of the screen once the sticks have changed: when the pilot steers again (a stick or a
 * flight key moves the drone), the note of Stop - "Stopped: the drone hovers where it is. Steer
 * again to fly on." - has done its work and goes at once; any other note stays its time.
 */
export function noteAfterSticks(note: TimedText | null, sticks: Sticks): TimedText | null {
  const steering = sticks.throttle !== 0 || sticks.yaw !== 0 || sticks.pitch !== 0 || sticks.roll !== 0;
  return steering && note !== null && note.text === DRONE_WORDS.notes.pilotStopped ? null : note;
}

export interface BannerInput {
  snapshot: DroneSnapshot;
  /** the device has a coarse pointer (the pads, and the words for them) */
  touch: boolean;
  /** a note of the screen that is still shown, or null */
  note: string | null;
  /** a sentence of the referee that is still shown, or null */
  say: string | null;
}

/** The take-off from the start pad has scored (the referee's own line): the drone has lifted off since Go. */
const tookOff = (score: ScoreReport): boolean => score.lines.some((line) => line.id === 'take-off' && line.ok);

/** The points before the doubling: the referee's doubling line holds them (the total otherwise). */
const subtotalOf = (score: ScoreReport): number => score.lines.find((line) => line.id === 'doubled')?.points ?? score.total;

/** The banner's sentence (design 6.7, first match wins). */
export function bannerSentence(input: BannerInput): string {
  const words = DRONE_WORDS.banner;
  const { snapshot: s, touch } = input;
  if (input.note) return input.note;
  if (input.say) return input.say;
  if (s.status === 'running') {
    if (s.control === 'program') {
      if (!s.programEnded && !s.programStopped) return words.programFlies;
      const stopped = s.programStopped;
      if (s.mode === 'landed') return stopped ? words.stoppedGround : words.programEndedGround;
      if (s.mode === 'landing') return stopped ? words.stoppedLanding : words.programEndedLanding;
      return stopped ? words.stopped : words.programEndedFlying;
    }
    if (s.mode !== 'landed') return touch ? words.flyingTouch : words.flying;
    if (s.field.where === 'start-pad') {
      if (!tookOff(s.score)) return touch ? words.onPadTouch : words.onPad;
      return touch ? words.onPadAgainTouch : words.onPadAgain;
    }
    return s.field.where === 'obstacle' ? words.onRest : words.onGround;
  }
  if (s.status === 'finished') {
    const subtotal = subtotalOf(s.score);
    const over = words.runOver(s.score.total, s.doubled, subtotal);
    // (the referee's doubling sentence ends endText in a doubled run: the score says it again)
    const doubling = s.doubled ? ` ${REFEREE_WORDS.doubledTotal(subtotal, s.score.total)}` : '';
    const end = doubling !== '' && s.endText?.endsWith(doubling) ? s.endText.slice(0, -doubling.length) : s.endText;
    return end ? `${end} ${over}` : over;
  }
  if (s.kind === 'coded') return words.readyCoded;
  return touch ? words.readyManualTouch : words.readyManual;
}
