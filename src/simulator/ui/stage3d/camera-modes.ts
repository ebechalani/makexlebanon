/**
 * The three places the camera of the 3D stage can stand in - their names only.
 *
 * They have a file of their own because every simulator page needs them before it loads anything
 * of the 3D stage: the student's choice is read back from the browser (./availability.ts) and
 * shown on a button (./Stage3DLayer.tsx). What each place means - where the eye stands, what it
 * looks at - is in ./camera.ts, which only the 3D stage itself loads.
 */

/** The three ways of looking. */
export type CameraMode = 'field' | 'follow' | 'close';
/** ... in the order of their buttons. */
export const CAMERA_MODES: readonly CameraMode[] = ['field', 'follow', 'close'];
/** The way of looking a first visit starts with. */
export const DEFAULT_CAMERA_MODE: CameraMode = 'field';

/** Is this one of the three ways of looking? (For a value read back from the browser.) */
export function isCameraMode(value: unknown): value is CameraMode {
  return CAMERA_MODES.includes(value as CameraMode);
}
