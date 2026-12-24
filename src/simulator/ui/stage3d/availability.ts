/**
 * Can this browser show the 3D stage, and does the student want it?
 *
 * Three small answers the screen needs BEFORE it loads anything of the 3D stage - so nothing here
 * imports three.js, and nothing touches the page until it is asked:
 *
 *   - canShow3D(): can this browser draw the 3D stage at all? The stage is drawn with WebGL 2.
 *     Where the browser does not know it (an old tablet, a browser with the graphics card switched
 *     off, the tests of this repository) the answer is false, and the screen keeps the views it
 *     always had. The browser is asked once; the answer is remembered for the visit. When the
 *     browser turns out not to be able to after all - the renderer could not be made, a frame
 *     could not be painted - the stage says so (report3DFailed) and the answer is false from then
 *     on. (A picture that the graphics card takes away, or 3D code that could not be fetched, is
 *     not such a failure: the student can ask for the picture again - see Stage3DLayer.tsx.)
 *   - the student's choice, remembered between visits: whether the 3D stage is wanted when the
 *     browser can show it, and which way of looking was used last. It belongs to the DEVICE, not
 *     to a game - a tablet that is too slow for it is too slow in every game - so it has one key
 *     of its own beside the games' keys (mbot2-sim:<game id>:settings).
 *   - prefersReducedMotion(): does the system ask for less movement? (The camera then jumps
 *     instead of gliding.)
 *
 * None of the three ever throws: a private window, a full or blocked storage, a value somebody
 * else wrote under the key, a browser without matchMedia - each gives the careful answer.
 */
import { isRecord, loadJson, saveJson } from '../storage';
import { DEFAULT_CAMERA_MODE, isCameraMode, type CameraMode } from './camera-modes';

// =============================================================================================
// Can the browser draw it?
// =============================================================================================

/** The answer of the one probe of this visit; null while nobody has asked. */
let answer: boolean | null = null;

/**
 * Asks the browser for a WebGL 2 picture on a canvas of its own, and gives it back at once.
 *
 * Two things a simpler probe gets wrong:
 *   - A browser that does not know WebGL 2 at all must not even be handed a canvas: the first
 *     line answers without creating anything.
 *   - "getContext('webgl2') gave me something" proves nothing: a stand-in for the canvas (the
 *     tests of this repository have one) answers every name with the same 2D context. Only a
 *     true WebGL2RenderingContext counts.
 */
function probe(): boolean {
  if (typeof WebGL2RenderingContext === 'undefined' || typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const gl: unknown = canvas.getContext('webgl2');
    if (!(gl instanceof WebGL2RenderingContext)) return false;
    const works = !gl.isContextLost();
    // a browser keeps only so many WebGL pictures alive: this one is given back before the stage asks for its own
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return works;
  } catch {
    return false;
  }
}

/** Can this browser draw the 3D stage? Asked of the browser once; the same answer for the rest of the visit - unless the stage reports a failure, then false. */
export function canShow3D(): boolean {
  if (answer === null) answer = probe();
  return answer;
}

/**
 * The browser cannot make the 3D stage after all (its renderer could not be made, or a frame
 * could not be painted): from now on canShow3D answers false, for this visit. The next visit
 * asks the browser afresh.
 */
export function report3DFailed(): void {
  answer = false;
}

/** Forgets the answer, so that the next canShow3D asks the browser again. For the tests; a page has no reason to. */
export function forget3DAnswer(): void {
  answer = null;
}

// =============================================================================================
// What the student chose
// =============================================================================================

/** The one key of the 3D stage. Not a game's key (those are mbot2-sim:<game id>:<name>, ../storage.ts): the choice is the device's. */
export const STAGE3D_KEY = 'mbot2-sim:stage3d';

/** What is remembered of the 3D stage between visits. */
export interface Stage3DChoice {
  /** the 3D stage is wanted when the browser can show it (false: the student switched it off, the hand-drawn views are shown) */
  wanted: boolean;
  /** the way of looking that was used last */
  look: CameraMode;
}

/** A first visit: the 3D stage, looking at the whole field. */
export const DEFAULT_STAGE3D_CHOICE: Readonly<Stage3DChoice> = Object.freeze({ wanted: true, look: DEFAULT_CAMERA_MODE });

/** The choice in a value read back from the browser: each part kept when it is right, else that of a first visit (a new object every time). */
export function readStage3DChoice(value: unknown): Stage3DChoice {
  const saved = isRecord(value) ? value : {};
  return {
    wanted: typeof saved.wanted === 'boolean' ? saved.wanted : DEFAULT_STAGE3D_CHOICE.wanted,
    look: isCameraMode(saved.look) ? saved.look : DEFAULT_STAGE3D_CHOICE.look,
  };
}

/** The choice the browser remembers (that of a first visit where it remembers nothing, or cannot be asked). */
export function loadStage3DChoice(): Stage3DChoice {
  return readStage3DChoice(loadJson(STAGE3D_KEY, isRecord));
}

/**
 * Remembers the choice, or the part of it that is given (the rest stays as it was remembered).
 * Answers what is remembered now - also where the browser could not write it down (a private
 * window, a full storage): the choice then holds for as long as the screen keeps the answer.
 */
export function saveStage3DChoice(change: Partial<Stage3DChoice>): Stage3DChoice {
  const kept = loadStage3DChoice();
  const choice: Stage3DChoice = {
    wanted: typeof change.wanted === 'boolean' ? change.wanted : kept.wanted,
    look: isCameraMode(change.look) ? change.look : kept.look,
  };
  saveJson(STAGE3D_KEY, choice);
  return choice;
}

// =============================================================================================
// Less movement
// =============================================================================================

/** Does the system ask for less movement on the screen? False where the browser cannot be asked. */
export function prefersReducedMotion(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches === true;
  } catch {
    return false;
  }
}
