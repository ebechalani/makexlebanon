/**
 * What the browser remembers of the Drone simulator (design 6.9): the kind of run, the camera, the
 * speed of a coded run and which sections are open - 'mbot2-sim:drone:settings' - and, written by
 * the block editor itself, the blocks - 'mbot2-sim:drone:workspace'.
 *
 * The screen reads the settings with loadJson and writes them with saveJson (../storage.ts: they
 * never throw). What is read back may be anything (an older page, a hand-edited value, another
 * tab): readSettings keeps every field that is right and takes the default for every other one.
 *
 * Plain TypeScript (no DOM, no React), so the tests read it under Node.
 */
import { DRONE, DRONE_GAME_ID } from '../../drone/numbers';
import type { RunKind } from '../../drone/sim';
import { isRecord, storageKey } from '../storage';
import type { ClockSpeed } from './run-state';
import { CAMERA_NAMES, type CameraName } from './view3d';

export interface DroneSettings {
  kind: RunKind;
  camera: CameraName;
  speed: ClockSpeed;
  open: { score: boolean; console: boolean };
}

/** A first visit: a manual run seen from the pilot box, the score sheet open, the console closed. */
export const DEFAULT_SETTINGS: Readonly<DroneSettings> = Object.freeze({
  kind: 'manual',
  camera: 'pilot',
  speed: 1,
  open: Object.freeze({ score: true, console: false }),
});

export const SETTINGS_KEY = storageKey(DRONE_GAME_ID, 'settings');
/** The blocks of the workspace (written by the block editor, ../BlocklyEditor.tsx). */
export const WORKSPACE_KEY = storageKey(DRONE_GAME_ID, 'workspace');

const RUN_KINDS: readonly RunKind[] = ['manual', 'coded'];
const one = <T>(choices: readonly T[], value: unknown, fallback: T): T => (choices.includes(value as T) ? (value as T) : fallback);
const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);

/** The settings in a value read back from the browser: each field kept when it is right, else its default (a new object every time). */
export function readSettings(value: unknown): DroneSettings {
  const saved = isRecord(value) ? value : {};
  const open = isRecord(saved.open) ? saved.open : {};
  return {
    kind: one(RUN_KINDS, saved.kind, DEFAULT_SETTINGS.kind),
    camera: one(CAMERA_NAMES, saved.camera, DEFAULT_SETTINGS.camera),
    speed: one<ClockSpeed>(DRONE.CODED_SPEEDS, saved.speed, DEFAULT_SETTINGS.speed),
    open: { score: flag(open.score, DEFAULT_SETTINGS.open.score), console: flag(open.console, DEFAULT_SETTINGS.open.console) },
  };
}
