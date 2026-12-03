/**
 * The program of an empty workspace on the Drone simulator: the drone's start block alone ("when
 * the run starts"), ready for blocks to be snapped under it - what New puts in the editor, and what
 * a first visit shows.
 *
 * Written by hand as the editor's JSON, not with the program builder (../../vm/builder.ts): a file
 * of the screen that imports the builder would count as a holder of programs, and the examples'
 * guard keeps those away from the browser (../../members/client-guard.test.ts).
 *
 * Plain TypeScript (no DOM, no React).
 */
import type { ProgramJson } from '../../core/types';

/** The drone's start block (the catalog's 'drone_when_start'). */
export const DRONE_START_HAT = 'drone_when_start';

/** A new, empty program: the start block alone (a fresh object every time: the editor may change it). */
export function blankDroneProgram(): ProgramJson {
  return {
    blocks: {
      languageVersion: 0,
      blocks: [{ type: DRONE_START_HAT, id: 'start-hat', x: 40, y: 40 }],
    },
    variables: [],
  };
}
