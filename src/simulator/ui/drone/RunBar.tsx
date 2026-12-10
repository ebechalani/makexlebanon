'use client';

/**
 * The controls of a run (design 6.1 to 6.3, 6.8). They are not one bar on the screen: the switches
 * stand above the flight, the run buttons in a row over the stage, the chips and the camera switch
 * on the stage itself.
 *
 *   RunKindSwitch  Manual / Coded - locked while the run runs; after the end a choice is a new run
 *   SpeedSwitch    1x, 2x, 4x - the clock of a coded run while the program flies it
 *   CameraSwitch   Pilot / Chase - always enabled
 *   RunButtons     Go / Finished / New run (one button with three faces; at Go the screen gives the
 *                  focus to the flight area, so that a Space meant for the drone is no Finished),
 *                  Take off, Land and Stop (their hints for the program's run or the pilot's), Restart
 *                  (-5). The second half of a double click or tap is let go (pressTooSoon): on the
 *                  first button within PRESS_SETTLE_MS of its new face, on Restart within it of the
 *                  last press; a held Enter presses a run button once. While running needs a code
 *                  that is not there (`runLocked`), Go shows a padlock and stays pressable: a press
 *                  opens the code field (the screen does that).
 *   RunClock       the run clock, red in the last CLOCK_RED_SECONDS
 *   RunPoints      a star, the points of the max, and the doubled badge of a coded run
 *
 * Which control is shown and enabled is ./run-state.ts's table (controlsFor); every word is in
 * ./words.ts. The switches are radio groups with the arrow keys of radioKeys and a roving tabIndex.
 */
import { useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { DRONE } from '../../drone/numbers';
import type { RunKind } from '../../drone/sim';
import { formatClock } from '../format';
import { FinishIcon, FlagIcon, LockIcon, ResetIcon, RestartIcon, StopIcon } from '../icons';
import { pressTooSoon, type ClockSpeed, type Controls } from './run-state';
import { CAMERA_NAMES, type CameraName } from './view3d';
import { DRONE_WORDS } from './words';

// (read once: the clock chip is drawn with every snapshot) - it turns red in the last CLOCK_RED_SECONDS of the run (design 7.3)
const { CLOCK_RED_SECONDS } = DRONE;

const RUN_KINDS: readonly RunKind[] = ['manual', 'coded'];
const SPEEDS: readonly ClockSpeed[] = DRONE.CODED_SPEEDS;

/**
 * The arrow keys of a radio group: Left / Up the one before, Right / Down the one after (round the
 * end), Home the first, End the last. The new one is chosen and gets the focus. Other keys: nothing.
 * (A key the group used is defaultPrevented: the flight's keys leave it alone, ./keys.ts.)
 */
export function radioKeys<T>(event: KeyboardEvent<HTMLElement>, options: readonly T[], current: T, choose: (next: T) => void): void {
  const at = Math.max(0, options.indexOf(current));
  let next: number | null = null;
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') next = (at + 1) % options.length;
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') next = (at - 1 + options.length) % options.length;
  else if (event.key === 'Home') next = 0;
  else if (event.key === 'End') next = options.length - 1;
  if (next === null) return;
  event.preventDefault();
  choose(options[next]);
  const buttons = event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]');
  buttons[next]?.focus();
}

/** One choice of a switch: chosen, or not. */
const choiceClass = (on: boolean): string =>
  'inline-flex min-h-11 min-w-11 select-none items-center justify-center px-3 text-sm font-bold transition first:rounded-l-[10px] last:rounded-r-[10px] ' +
  'focus-visible:relative focus-visible:z-10 disabled:cursor-not-allowed ' +
  (on ? 'bg-brand-600 text-white' : 'bg-white text-ink-700 hover:bg-slate-50 disabled:text-ink-400 disabled:hover:bg-white');
const GROUP = 'flex divide-x divide-slate-300 rounded-xl border border-slate-300 bg-white shadow-sm';

export function RunKindSwitch({ kind, locked, onKind }: { kind: RunKind; locked: boolean; onKind: (kind: RunKind) => void }) {
  return (
    <div role="radiogroup" aria-label={DRONE_WORDS.kind.group} className={GROUP} onKeyDown={(event) => !locked && radioKeys(event, RUN_KINDS, kind, onKind)}>
      {RUN_KINDS.map((value) => {
        const on = value === kind;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            disabled={locked}
            title={DRONE_WORDS.kind[value === 'manual' ? 'manualHint' : 'codedHint']}
            onClick={() => onKind(value)}
            className={choiceClass(on)}
          >
            {DRONE_WORDS.kind[value]}
          </button>
        );
      })}
    </div>
  );
}

export function SpeedSwitch({ speed, enabled, onSpeed }: { speed: ClockSpeed; enabled: boolean; onSpeed: (speed: ClockSpeed) => void }) {
  return (
    <div role="radiogroup" aria-label={DRONE_WORDS.speed.group} className={GROUP} onKeyDown={(event) => enabled && radioKeys(event, SPEEDS, speed, onSpeed)}>
      {SPEEDS.map((value) => {
        const on = value === speed;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={DRONE_WORDS.speed.optionLabel(value)}
            title={DRONE_WORDS.speed.optionLabel(value)}
            tabIndex={on ? 0 : -1}
            disabled={!enabled}
            onClick={() => onSpeed(value)}
            className={choiceClass(on)}
          >
            {DRONE_WORDS.speed.option(value)}
          </button>
        );
      })}
    </div>
  );
}

/**
 * A press of the mouse on a camera choice does not take the focus to it: the pilot changes the
 * camera in the middle of a flight, and the flight's keys would otherwise go to the switch until
 * the next click on the field (a switch takes the arrow keys of its own: ./keys.ts). The click
 * still chooses, and the Tab key still reaches the switch.
 */
const keepFocus = (event: MouseEvent<HTMLButtonElement>): void => event.preventDefault();

export function CameraSwitch({ camera, onCamera }: { camera: CameraName; onCamera: (camera: CameraName) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label={DRONE_WORDS.camera.group}
      data-camera-switch
      className="flex divide-x divide-white/30 rounded-lg bg-ink-900/80 shadow-sm"
      onKeyDown={(event) => radioKeys(event, CAMERA_NAMES, camera, onCamera)}
    >
      {CAMERA_NAMES.map((value) => {
        const on = value === camera;
        const label = DRONE_WORDS.camera[value === 'pilot' ? 'pilotLabel' : 'chaseLabel'];
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={on}
            aria-label={label}
            title={label}
            tabIndex={on ? 0 : -1}
            onMouseDown={keepFocus}
            onClick={() => onCamera(value)}
            className={`min-h-8 select-none px-2.5 text-xs font-bold first:rounded-l-lg last:rounded-r-lg focus-visible:relative focus-visible:z-10 ${
              on ? 'bg-white text-ink-900' : 'text-white hover:bg-white/15'
            }`}
          >
            {DRONE_WORDS.camera[value]}
          </button>
        );
      })}
    </div>
  );
}

export function RunClock({ timeLeft, className = '' }: { timeLeft: number; className?: string }) {
  const text = formatClock(timeLeft);
  const red = timeLeft <= CLOCK_RED_SECONDS && timeLeft > 0;
  return (
    <span
      role="timer"
      aria-label={DRONE_WORDS.clockLabel(text)}
      data-chip="clock"
      className={`drone-chip font-mono text-base font-bold tabular-nums text-white ${red ? 'bg-rose-600' : 'bg-ink-900/85'} ${className}`}
    >
      {text}
    </span>
  );
}

export function RunPoints({ total, max, doubled, className = '' }: { total: number; max: number; doubled: boolean; className?: string }) {
  return (
    <span
      role="img"
      aria-label={DRONE_WORDS.pointsLabel(total, max, doubled)}
      data-chip="points"
      className={`drone-chip gap-1 bg-ink-900/85 font-mono text-base font-bold tabular-nums text-white ${className}`}
    >
      <svg viewBox="0 0 24 24" className="h-4 w-4 text-amber-300" aria-hidden="true" focusable="false">
        <path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.3L12 17.1l-5.7 3.1 1.2-6.3-4.7-4.4 6.4-.8z" fill="currentColor" />
      </svg>
      <span aria-hidden="true">
        {total} / {max}
      </span>
      {doubled && (
        <span aria-hidden="true" className="rounded-md bg-amber-300 px-1 font-sans text-xs text-ink-900">
          {DRONE_WORDS.doubledBadge}
        </span>
      )}
    </span>
  );
}

/** Up from a line (take off) and down onto it (land): the shared icons have no such pictures. */
function LiftIcon({ down = false }: { down?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 shrink-0" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M4 20h16" />
      {down ? <path d="M12 3v12M7 10l5 5 5-5" /> : <path d="M12 16V4M7 9l5-5 5 5" />}
    </svg>
  );
}

const BUTTON =
  'inline-flex min-h-11 min-w-11 shrink-0 select-none items-center justify-center gap-1.5 rounded-xl border-2 px-3 text-sm font-bold transition ' +
  'disabled:cursor-not-allowed disabled:opacity-40';
const PLAIN = `${BUTTON} border-slate-300 bg-white text-ink-800 hover:bg-slate-50 active:bg-slate-100 disabled:hover:bg-white`;
const PRIMARY: Readonly<Record<Controls['primary'], string>> = {
  go: `${BUTTON} border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800`,
  finished: `${BUTTON} border-ink-800 bg-ink-800 text-white hover:bg-ink-900`,
  'new-run': `${BUTTON} border-brand-600 bg-brand-600 text-white hover:bg-brand-700 active:bg-brand-800`,
};

export interface RunButtonsProps {
  controls: Controls;
  /** the program flies the drone, or will at Go (a coded run nobody has steered): Stop stops the program then, and Land and Stop keep the doubling */
  programFlies: boolean;
  onPrimary: () => void;
  onTakeOff: () => void;
  onLand: () => void;
  onStop: () => void;
  onRestart: () => void;
  /** running needs a code (see `run` in ../useMemberExamples.ts): 'no' - Go shows a padlock and says so; 'checking' - the code is being checked; null or left out: nothing is locked */
  runLocked?: 'no' | 'checking' | null;
}

/** The face of the first button: its picture, its word and its hint. */
function primaryFace(primary: Controls['primary']): { icon: ReactNode; word: string; hint: string } {
  const b = DRONE_WORDS.buttons;
  if (primary === 'go') return { icon: <FlagIcon className="h-5 w-5 shrink-0" />, word: b.go, hint: b.goHint };
  if (primary === 'finished') return { icon: <FinishIcon className="h-5 w-5 shrink-0" />, word: b.finished, hint: b.finishedHint };
  return { icon: <ResetIcon className="h-5 w-5 shrink-0" />, word: b.newRun, hint: b.newRunHint };
}

/** A held Enter repeats its press: on the first button and on Restart only the first counts (a held Enter was Finished, then New run). */
const firstPressOnly = (event: KeyboardEvent<HTMLButtonElement>): void => {
  if (event.repeat) event.preventDefault();
};

export function RunButtons({ controls, programFlies, onPrimary, onTakeOff, onLand, onStop, onRestart, runLocked = null }: RunButtonsProps) {
  const b = DRONE_WORDS.buttons;
  const face = primaryFace(controls.primary);
  // (only Go starts a run: Finished and New run are never locked)
  const lock = controls.primary === 'go' ? runLocked : null;
  const hint = lock === 'no' ? b.goNeedsCode : lock === 'checking' ? b.goChecking : face.hint;
  // when the first button took its present face, and when Restart was pressed last (ms of the page's clock; null: not since the screen came)
  const faceChanged = useRef<{ primary: Controls['primary']; at: number | null }>({ primary: controls.primary, at: null });
  const restartPressed = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (faceChanged.current.primary !== controls.primary) faceChanged.current = { primary: controls.primary, at: performance.now() };
  }, [controls.primary]);
  // (the second click of a double click lands on the new face - Finished after Go, New run after Finished, also after an end
  // the run came to by itself: it is let go)
  const pressPrimary = (): void => {
    if (!pressTooSoon(performance.now(), faceChanged.current.at)) onPrimary();
  };
  const pressRestart = (): void => {
    const now = performance.now();
    const tooSoon = pressTooSoon(now, restartPressed.current);
    restartPressed.current = now;
    if (!tooSoon) onRestart();
  };
  return (
    <div className="drone-buttons">
      {/* (one button with three faces: Go, Finished, New run) */}
      <button
        type="button"
        onClick={pressPrimary}
        onKeyDown={firstPressOnly}
        title={hint}
        aria-label={lock === 'no' ? b.goNeedsCode : undefined}
        data-primary={controls.primary}
        data-run-locked={lock ?? undefined}
        className={PRIMARY[controls.primary]}
      >
        {face.icon}
        {face.word}
        {lock === 'no' && <LockIcon className="drone-lock h-4 w-4 shrink-0" />}
      </button>
      {controls.takeOff.shown && (
        <button type="button" onClick={onTakeOff} disabled={!controls.takeOff.enabled} title={b.takeOffHint} data-action="take-off" className={PLAIN}>
          <LiftIcon />
          {b.takeOff}
        </button>
      )}
      <button type="button" onClick={onLand} disabled={!controls.land.enabled} title={programFlies ? b.landHintCoded : b.landHint} data-action="land" className={PLAIN}>
        <LiftIcon down />
        {b.land}
      </button>
      <button type="button" onClick={onStop} disabled={!controls.stop.enabled} title={programFlies ? b.stopHintCoded : b.stopHint} data-action="stop" className={PLAIN}>
        <StopIcon className="h-4 w-4 shrink-0 text-rose-600" />
        {b.stop}
      </button>
      <button type="button" onClick={pressRestart} onKeyDown={firstPressOnly} disabled={!controls.restart.enabled} title={b.restartHint} data-action="restart" className={PLAIN}>
        <RestartIcon className="h-4 w-4 shrink-0 text-amber-600" />
        {b.restart}
        <span className="rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-bold text-amber-800">{b.restartBadge}</span>
      </button>
    </div>
  );
}
