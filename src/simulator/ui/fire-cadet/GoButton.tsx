'use client';

/**
 * The big round button (design 7.4): the pen's round Start button. One button, four faces:
 *
 *   before a match   green, a white triangle, GO      start the match (Junior: the row runs)
 *   during a match   red, a white square, STOP         the student says "STOP": the match ends and the points count
 *   after a match    blue, a round arrow, AGAIN        put everything back to the start
 *   locked           green, a white padlock, GO        before a match, while running needs a code that is
 *                                                     not there (from 12 December 2026): a press opens the code field
 *
 * No countdown: the press is the referee's GO, and the clock starts at once (N11, N21).
 */
import type { RunState } from '../useSimulation';
import { CADET_WORDS, type PlayMode } from './words';

/** Which face the round button shows. */
export type GoFace = 'go' | 'stop' | 'again' | 'locked';

/**
 * The face for a state of the run loop: GO before, STOP while the match runs, AGAIN once it is
 * over. `runLocked` (left out: false): running needs a code that is not there - GO shows its padlock.
 * A match that is going on is never cut, and AGAIN only puts the field back.
 */
export function goFace(runState: RunState, runLocked = false): GoFace {
  if (runState === 'running' || runState === 'paused') return 'stop';
  if (runState === 'finished' || runState === 'stopped') return 'again';
  return runLocked ? 'locked' : 'go';
}

const LOOK: Readonly<Record<GoFace, string>> = {
  go: 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 ring-emerald-200',
  stop: 'bg-rose-600 hover:bg-rose-700 active:bg-rose-800 ring-rose-200',
  again: 'bg-brand-600 hover:bg-brand-700 active:bg-brand-800 ring-brand-200',
  locked: 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 ring-emerald-200',
};

/**
 * @param checking  true while the code is being checked: GO says so to the pointer (its face stays GO)
 */
export function GoButton({ face, mode, onPress, checking = false }: { face: GoFace; mode: PlayMode; onPress: () => void; checking?: boolean }) {
  const label = face === 'go' ? CADET_WORDS.go.label[mode] : face === 'locked' ? CADET_WORDS.locked.label : face === 'stop' ? CADET_WORDS.stop.label : CADET_WORDS.again.label;
  const word = face === 'go' ? CADET_WORDS.go.word : face === 'locked' ? CADET_WORDS.locked.word : face === 'stop' ? CADET_WORDS.stop.word : CADET_WORDS.again.word;
  return (
    <button
      type="button"
      onClick={onPress}
      aria-label={label}
      title={face === 'locked' ? CADET_WORDS.locked.label : checking && face === 'go' ? CADET_WORDS.locked.checking : undefined}
      data-face={face}
      className={`cadet-go flex shrink-0 flex-col items-center justify-center rounded-full text-white shadow-lg ring-4 transition-colors ${LOOK[face]}`}
    >
      <svg viewBox="0 0 24 24" className="cadet-go-icon" aria-hidden="true" focusable="false">
        {face === 'go' && <path d="M8 5.2v13.6a1 1 0 0 0 1.5.86l11-6.8a1 1 0 0 0 0-1.72l-11-6.8A1 1 0 0 0 8 5.2z" fill="currentColor" />}
        {face === 'stop' && <rect x="5" y="5" width="14" height="14" rx="2.5" fill="currentColor" />}
        {face === 'locked' && (
          <g fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
            <rect x="5" y="11" width="14" height="9.5" rx="2" fill="currentColor" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </g>
        )}
        {face === 'again' && (
          <g fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 12a8 8 0 1 0 2.6-5.9" />
            <path d="M4 4.5v4.6h4.6" />
          </g>
        )}
      </svg>
      <span aria-hidden="true" className="cadet-go-word font-black tracking-wide">
        {word}
      </span>
    </button>
  );
}
