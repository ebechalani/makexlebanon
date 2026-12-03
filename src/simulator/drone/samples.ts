/**
 * Ready-made block programs for the Drone simulator (MakeX Lebanon, Season 2027, the Drone
 * category, open to all ages): six coded runs, from a first hop to the whole run.
 *
 *   drone-first-hop       starter       take off, a whole turn on the spot, land on the start pad again: 20 points
 *   drone-hop-helipad     starter       take off, 140 cm to the right, land on the helipad: 60 points
 *   drone-window-one      starter       forward through window 1 and back, then the helipad: 80 points
 *   drone-two-windows     intermediate  window 1 forward, window 2 back, the helipad (the rules' second worked example): 110 points
 *   drone-red-hover       intermediate  35 cm higher, stop above each red ball, the helipad: 120 points
 *   drone-every-window    advanced      the four windows, the three red balls, the helipad and the bonus, at 100 cm/s: 300 points
 *
 * =====================================================================================
 *  THIS FILE STAYS ON THE WEBSITE'S SERVER. NEVER IMPORT IT FROM THE SIMULATOR SCREEN.
 *
 *  The same rule as for the examples of every other game: a visitor's browser gets a program and
 *  the text that explains it only from the server, which decides for every request what that
 *  visitor may have. So nothing that runs in the browser (src/simulator/ui, anything with
 *  'use client', a page of the website) may import this file - nor ./sample-catalog.ts, the list
 *  of the titles.
 *
 *  The title and the level of each example are in ./sample-catalog.ts; the description and the
 *  blocks are here. The server hands them out from ../members/all-examples.ts, the only file
 *  that imports this one.
 * =====================================================================================
 *
 * WHERE THINGS ARE (./numbers.ts, ./field.ts; cm, x to the right and y away from the pilot, from
 * the front-left corner of the net). The drone starts in the middle of the start pad, (110, 100),
 * its orange front away from the pilot: "forward" is away from the pilot, "right" is the pilot's
 * right. The helipad's middle is (250, 100): 140 cm to the right. The windows stand in one row at
 * y 250, 150 cm beyond the start pad, their middles at x 110, 230, 350 and 470 (120 cm apart);
 * the whole drone fits through window 1 with its underside 25 to 100 cm above the floor, window 2
 * 55 to 120, window 3 85 to 140, window 4 115 to 160. The ball rail runs at y 150 from x 335 to
 * 515, in front of windows 3 and 4; the balls, red, blue, red, blue, red, blue, sit at x 350, 380,
 * 410, 440, 470 and 500, their tops 101.5 cm above the floor.
 *
 * HOW THE BLOCKS FLY (./flight.ts, design 4.5): take off climbs to 80 cm (the height of the
 * drone's underside); every fly block flies in a straight line to a point worked out from where
 * the block before it ended, at the speed of "set speed" (50 cm/s at Go; up and down at most 60),
 * and hovers 0.3 s there before the next block starts. The drone of the simulator flies without
 * any error; a real one drifts a little.
 *
 * THE RED BALLS fall by the air of the propellers (an assumption of the simulator, numbers.ts):
 * the middle of the drone within 12 cm of a ball, its underside 0 to 25 cm above the ball's top,
 * for 0.3 s. At 115 cm the underside is 13.5 cm above the tops; the examples come to each red ball
 * from the pilot's side, stop right above it and go back the same way, so they never pass over a
 * blue ball.
 *
 * EVERY NUMBER OF A DESCRIPTION IS MEASURED (./samples.test.ts plays every program with
 * ./play.ts: the same run as the screen's, tick by tick). A time is written the way the score
 * sheet and the referee write it - in seconds and tenths, the hundredths cut off (clock() of
 * ./referee.ts) - so a run that ends at 18.56 s ends "in 18.5 seconds", the 0:18.5 of the sheet.
 *
 * Notes on the blocks (the "?" icons) say what a block does for the score, or why a height or a
 * distance is what it is. No text here is a sentence of the screen, and no title stands in a text.
 *
 * Plain TypeScript, no DOM, no Blockly.
 */
import type { ProgramJson } from '../core/types';
import { droneFly, droneLand, droneSpeed, droneTakeOff, droneTurn, note, program, script, whenRunStarts } from '../vm/builder';
import { exampleCard, type ExampleLevel } from './sample-catalog';

export type SampleLevel = ExampleLevel;

export interface SampleProgram {
  /** stable name, used in links and tests */
  id: string;
  title: string;
  level: SampleLevel;
  /** what the program does, what it scores and what to try next, in a few short sentences */
  description: string;
  program: ProgramJson;
}

// =============================================================================================
// Distances the programs fly (cm), each one from the field (samples.test.ts works them out again)
// =============================================================================================

/** From the middle of the start pad to the middle of the helipad, to the right. */
export const TO_THE_HELIPAD_CM = 140;
/** Forward from the start pad's row through the row of windows, 150 cm away: the whole drone 50 cm past it. */
export const THROUGH_THE_ROW_CM = 200;
/** From the middle of one window to the middle of the next one. */
export const WINDOW_TO_WINDOW_CM = 120;
/** From the middle of window 2 to the middle of the helipad, to the right. */
export const WINDOW_2_TO_HELIPAD_CM = 20;
/** The climb from the take-off height (80 cm) to 115 cm: the underside 13.5 cm above the tops of the balls. */
export const OVER_THE_BALLS_CM = 35;
/** From the middle of the start pad to the red ball on the left, to the right. */
export const TO_THE_FIRST_RED_CM = 240;
/** From the row of the start pad up to the rail: right above a ball. */
export const TO_THE_RAIL_CM = 50;
/** From one red ball to the next one: a blue ball stands between them. */
export const RED_TO_RED_CM = 60;
/** From the red ball on the right back to the middle of the helipad, to the left. */
export const RED_BACK_TO_HELIPAD_CM = 220;
/** The speed of the fly blocks in the advanced example, cm/s: the fastest a fly block goes. */
export const FULL_SPEED = 100;

// =============================================================================================
// 1. drone-first-hop
// =============================================================================================
// MEASURED (samples.test.ts): take-off 10 at 0.62 s, landed on the floor on the start pad at
// 11.96 s, the program ends at 11.97 s; 10 points, doubled 20; the run goes on (the test says
// Finished 1 s later, at 12.97 s). The tries: a turn to the left, or a wait of 2 s in the air
// before the landing: 20 points too.

const firstHop: SampleProgram = {
  ...exampleCard('drone-first-hop'),
  description:
    'The drone takes off from the start pad, turns once all the way round on the spot and lands where it started. ' +
    'The take-off brings 10 points, doubled to 20 because nobody steers this coded run. ' +
    'A landing on the start pad scores nothing: the landing points are only for the helipad. ' +
    'Then the program has nothing more to do, but the run goes on: press Finished to end it. ' +
    'Try a turn to the left, or a wait in the air before the landing.',
  program: program([
    script(whenRunStarts(), [
      note(droneTakeOff(), 'The motors start and the drone climbs straight up to 80 cm. Lifting off the start pad brings the 10 take-off points.'),
      note(droneTurn('right', 360), 'One whole turn on the spot, to the right. A turn block always turns at 60 degrees per second.'),
      note(droneLand(), 'Straight down onto the start pad. The drone has landed, but only a landing on the helipad scores.'),
    ]),
  ]),
};

// =============================================================================================
// 2. drone-hop-helipad
// =============================================================================================
// MEASURED (samples.test.ts): take-off 10 at 0.62 s, landed on the helipad at 8.80 s: 30 points,
// doubled 60, the run ends. The tries: 120 and 160 still land completely on the helipad (8.40 and
// 9.20 s, 60 points); 100 lands only partly on it (no landing points: 20). (The drone lands
// completely on it from 114 to 165 cm: its middle within 26 cm of the helipad's.)

const hopToTheHelipad: SampleProgram = {
  ...exampleCard('drone-hop-helipad'),
  description:
    `The drone takes off, flies ${TO_THE_HELIPAD_CM} cm to its right and lands on the helipad. ` +
    `As the pilot sees them, the middle of the H is ${TO_THE_HELIPAD_CM} cm to the right of the middle of the start pad. ` +
    'Take-off and landing make 30 points, doubled to 60, and the landing ends the run after 8.8 seconds. ' +
    `Try 120 or 160 instead of ${TO_THE_HELIPAD_CM}: the drone still lands completely on the helipad. ` +
    'With 100 it lands only partly on it, and such a landing scores nothing.',
  program: program([
    script(whenRunStarts(), [
      note(droneTakeOff(), 'Up to 80 cm above the start pad: 10 points the first time the drone lifts off it.'),
      note(droneFly('right', TO_THE_HELIPAD_CM), 'Right as the drone sees it. Its orange front points away from the pilot, so its right is the pilot\'s right too.'),
      note(droneLand(), 'The whole round drone comes down inside the helipad square: 20 points, and the landing ends the run.'),
    ]),
  ]),
};

// =============================================================================================
// 3. drone-window-one
// =============================================================================================
// MEASURED (samples.test.ts): window 1 at 6.36 s (forward), "passed again" on the way back (no
// points), landed on the helipad at 18.56 s: 40 points, doubled 80. The closest the drone comes
// to a bar is 20 cm (the top bar of window 1). The try (land right after the flight through window
// 1): it lands on the floor behind the window, 20 points, doubled 40; the run goes on.

const windowOne: SampleProgram = {
  ...exampleCard('drone-window-one'),
  description:
    `The drone flies ${THROUGH_THE_ROW_CM} cm forward through window 1, comes back through it and lands on the helipad. ` +
    'A window counts only once: the take-off, window 1 and the landing make 40 points, doubled to 80, in 18.5 seconds. ' +
    'At 80 cm, the height of the take-off, the drone fits through window 1 and window 2 without climbing. ' +
    'Try a landing right after the flight through window 1: the drone comes down on the floor behind the window, with 20 points, doubled to 40.',
  program: program([
    script(whenRunStarts(), [
      note(droneTakeOff(), 'At 80 cm the drone fits through window 1: its opening goes from 25 to 105 cm above the floor.'),
      note(
        droneFly('forward', THROUGH_THE_ROW_CM),
        'The windows stand 150 cm further from the pilot than the start pad: 200 cm takes the whole drone through window 1, 50 cm past it.',
      ),
      note(droneFly('back', THROUGH_THE_ROW_CM), 'Back through window 1 to where the drone took off. This second pass scores nothing: each window counts once.'),
      note(droneFly('right', TO_THE_HELIPAD_CM), 'Over to the helipad, still at the height of the take-off.'),
      note(droneLand(), 'Down onto the helipad: 20 points for the landing, which also ends the run.'),
    ]),
  ]),
};

// =============================================================================================
// 4. drone-two-windows
// =============================================================================================
// MEASURED (samples.test.ts): window 1 at 6.36 s, window 2 at 12.52 s, landed on the helipad at
// 19.44 s: 55 points, doubled 110 - the rules' second worked example. The try (in place of the
// last two blocks: fly right 120, up 35, forward 200): window 3 at 24.30 s, 20 cm clear of its
// frame, and on the way the drone hovers 0.48 s over the red ball at x 350 (0.3 s are enough), so
// the ball falls: 130 points once Finished is pressed. Without the climb the drone bumps into the
// ball rail and the frame of window 3. "In place of" matters: keeping the 20 cm and flying 120
// more, the drone goes through window 3 20 cm off its middle with 1 cm to spare, over no red ball,
// and 0.25 s over the blue ball at x 380, close to blowing it off (110 points).

const twoWindows: SampleProgram = {
  ...exampleCard('drone-two-windows'),
  description:
    `Forward through window 1, ${WINDOW_TO_WINDOW_CM} cm to the right, back through window 2, then ${WINDOW_2_TO_HELIPAD_CM} cm more to the right and down onto the helipad. ` +
    'Window 1 is passed flying away from the pilot and window 2 flying back: either direction counts. ' +
    'This is the second worked example of the rules: 55 points, doubled to 110, in 19.4 seconds. ' +
    'Try window 3 next: it is higher, behind the ball rail. ' +
    `In place of the last two blocks, fly right ${WINDOW_TO_WINDOW_CM} cm, fly up ${OVER_THE_BALLS_CM} cm and fly forward ${THROUGH_THE_ROW_CM} cm: a red ball falls on the way.`,
  program: program([
    script(whenRunStarts(), [
      note(droneTakeOff(), 'Windows 1 and 2 both let the drone through at the height of the take-off, 80 cm: no climb needed.'),
      note(droneFly('forward', THROUGH_THE_ROW_CM), 'Through window 1, away from the pilot: 10 points.'),
      note(droneFly('right', WINDOW_TO_WINDOW_CM), 'Window 2 stands 120 cm to the right of window 1, in the same row.'),
      note(droneFly('back', THROUGH_THE_ROW_CM), 'Back through window 2, towards the pilot: 15 points. A window counts in either direction.'),
      note(droneFly('right', WINDOW_2_TO_HELIPAD_CM), 'The middle of the helipad is 20 cm further to the right than the middle of window 2.'),
      note(droneLand(), 'Down onto the helipad: with the take-off and the two windows, 55 points.'),
    ]),
  ]),
};

// =============================================================================================
// 5. drone-red-hover
// =============================================================================================
// MEASURED (samples.test.ts): the red balls at x 350, 410 and 470 fall by the air of the
// propellers at 11.46, 17.30 and 23.14 s; no blue ball falls (the drone's middle never comes
// within 30 cm of one at the height of the balls); landed on the helipad at 34.00 s: 60 points,
// doubled 120. The try (a climb of 60 cm, to 140 cm: the underside 38.5 cm above the tops of the
// balls): no ball falls, 30 points, doubled 60.

const redHover: SampleProgram = {
  ...exampleCard('drone-red-hover'),
  description:
    `The drone climbs ${OVER_THE_BALLS_CM} cm and stops right above each red ball in turn: the air of its propellers blows the ball off its holder. ` +
    "It comes to each ball from the pilot's side and goes back the same way, so it never passes over a blue one. " +
    'With the take-off and the landing that makes 60 points, doubled to 120, in 34.0 seconds. ' +
    `Try a climb of 60 cm instead of ${OVER_THE_BALLS_CM}: the drone is then too high, and no ball falls.`,
  program: program([
    script(whenRunStarts(), [
      droneTakeOff(),
      note(
        droneFly('up', OVER_THE_BALLS_CM),
        'From 80 to 115 cm: the underside of the drone is then 13.5 cm above the tops of the balls, close enough for the air of its propellers.',
      ),
      note(droneFly('right', TO_THE_FIRST_RED_CM), 'Now the drone is 50 cm in front of the red ball on the left, between the pilot and the rail.'),
      note(droneFly('forward', TO_THE_RAIL_CM), 'Right above the red ball. The drone stops there for a moment, and its air blows the ball off.'),
      note(droneFly('back', TO_THE_RAIL_CM), 'Back towards the pilot before going sideways: the drone never passes over a blue ball.'),
      note(droneFly('right', RED_TO_RED_CM), 'In front of the red ball in the middle, with a blue ball between the two.'),
      droneFly('forward', TO_THE_RAIL_CM),
      droneFly('back', TO_THE_RAIL_CM),
      note(droneFly('right', RED_TO_RED_CM), 'In front of the red ball on the right. The last ball of the row, on the far right, is blue.'),
      droneFly('forward', TO_THE_RAIL_CM),
      droneFly('back', TO_THE_RAIL_CM),
      note(droneFly('left', RED_BACK_TO_HELIPAD_CM), 'Back to the middle of the helipad, still 115 cm up.'),
      note(droneLand(), 'Down onto the helipad from 115 cm: three red balls, the take-off and the landing.'),
    ]),
  ]),
};

// =============================================================================================
// 6. drone-every-window
// =============================================================================================
// MEASURED (samples.test.ts): windows 1, 2, 3 and 4 at 4.86, 10.40, 16.25 and 22.10 s (the
// drone's underside at 80, 90, 115 and 140 cm); the red balls at x 470, 410 and 350 fall by the
// air at 25.70, 30.24 and 34.82 s; no blue ball falls; landed on the helipad at 42.27 s: 150
// points with the bonus, doubled 300. Nothing bumped: the closest the drone comes to anything is
// 15.85 cm (a side of window 4). The try (no set speed block: 50 cm/s): 300 points in 51.39 s.

const everyWindow: SampleProgram = {
  ...exampleCard('drone-every-window'),
  description:
    `All four windows, each a little higher than the one before, then the three red balls and the landing on the helipad, at ${FULL_SPEED} cm/s. ` +
    'All three missions and the bonus: 150 points, doubled to 300, in 42.2 seconds. ' +
    'The drone never touches a frame, a holder or the rail. ' +
    'Try it without the set speed block: at 50 cm/s the drone still scores 300, in 51.3 seconds.',
  program: program([
    script(whenRunStarts(), [
      droneTakeOff(),
      note(droneSpeed(FULL_SPEED), 'From now on the fly blocks go at 100 cm/s, the fastest they can. Up and down still go at 60 cm/s at most.'),
      note(droneFly('forward', THROUGH_THE_ROW_CM), 'Window 1, at the height of the take-off: 80 cm.'),
      droneFly('right', WINDOW_TO_WINDOW_CM),
      note(droneFly('up', 10), 'Window 2 is higher: at 90 cm the drone is near the middle of its opening.'),
      droneFly('back', 100),
      droneFly('right', WINDOW_TO_WINDOW_CM),
      note(droneFly('up', 25), 'At 115 cm the drone fits window 3, which goes from 85 to 145 cm above the floor.'),
      droneFly('forward', 100),
      droneFly('right', WINDOW_TO_WINDOW_CM),
      note(droneFly('up', 25), 'At 140 cm the drone fits window 4, the smallest and highest: 115 to 165 cm.'),
      droneFly('back', 100),
      note(droneFly('down', 25), 'Down to 115 cm, 13.5 cm above the tops of the balls, for the red ones.'),
      note(droneFly('back', TO_THE_RAIL_CM), 'Right above the red ball on the right: its air blows the ball off.'),
      droneFly('forward', 30),
      note(droneFly('left', RED_TO_RED_CM), 'To the red ball in the middle, 30 cm behind the rail as the pilot sees it: far from the blue ball between them.'),
      droneFly('back', 30),
      droneFly('forward', 30),
      note(droneFly('left', RED_TO_RED_CM), 'To the red ball on the left.'),
      droneFly('back', 30),
      note(droneFly('left', 100), 'Back to the middle of the helipad: 100 cm to the left, then 50 cm towards the pilot.'),
      droneFly('back', TO_THE_RAIL_CM),
      note(droneLand(), 'Down onto the helipad: four windows, three red balls, no blue ball and the landing make the bonus too.'),
    ]),
  ]),
};

// =============================================================================================
// The lists
// =============================================================================================

/** Every example of the Drone simulator, in the order of ./sample-catalog.ts. */
export const SAMPLE_PROGRAMS: readonly SampleProgram[] = [firstHop, hopToTheHelipad, windowOne, twoWindows, redHover, everyWindow];

/** Find a sample by its id. */
export function getSampleProgram(id: string): SampleProgram | undefined {
  return SAMPLE_PROGRAMS.find((sample) => sample.id === id);
}
