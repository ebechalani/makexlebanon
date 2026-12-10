/**
 * Every word of the Drone simulator's screen (design 6.11), in one place - except the Rules
 * window, whose texts are in ./rules.ts. No other file of this folder holds an English sentence.
 *
 * What the screen does NOT say itself:
 *   - the referee's sentences (../../drone/referee.ts REFEREE_WORDS): the banner shows them as the
 *     referee said them, and the score sheet shows the referee's own lines;
 *   - what the drone says about a block in the console (../../drone/io.ts IO_WORDS).
 * So the screen never claims more than the simulator does.
 *
 * Every number is written from the one table, DRONE (../../drone/numbers.ts), or from the field
 * worked out of it (../../drone/field.ts): a number that changes there changes here. A minus sign
 * of points is U+2212 ("−5"), as the rules print it.
 *
 * The words are plain English for students of all ages, many of whom read English as a second
 * language: short sentences, one idea each.
 *
 * Plain TypeScript (no DOM, no React), so the tests read it under Node.
 */
import { BALLS } from '../../drone/field';
import { DRONE, type WindowNumber } from '../../drone/numbers';
import { formatClock } from '../format';
import { screenWords, type ScreenWords } from '../screen-words';

/** The title of the page and of its title row ("Drone simulator"). */
export const DRONE_TITLE = 'Drone';
/** The few words after the dot of the title row: how the drone is flown. */
export const DRONE_ROBOT_WORD = 'manual or coded';

/** The points a restart costs, as a positive number (5). */
const RESTART_POINTS = -DRONE.POINTS.restart;
/** How many balls of each colour stand on the rail (3 and 3). */
const RED_BALLS = BALLS.filter((ball) => ball.colour === 'red').length;
const BLUE_BALLS = BALLS.length - RED_BALLS;
const FIRST_WINDOW = DRONE.WINDOWS[0].n;
const LAST_WINDOW = DRONE.WINDOWS[DRONE.WINDOWS.length - 1].n;

/** "1", "1 and 2", "1, 2 and 3". */
export function listWithAnd(words: readonly string[]): string {
  return words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}`;
}

export const DRONE_WORDS = {
  loading: 'Getting the field and the drone ready…',
  /** whose members the examples are for (the shared Examples window builds its sentences with it) */
  organisation: 'MakeX Lebanon',
  rulesButton: 'Rules',
  rulesHint: 'The rules in short, and what this simulator assumes',

  kind: {
    group: 'How this run is flown',
    manual: 'Manual',
    coded: 'Coded',
    manualHint: 'You fly the drone with the keys or the two sticks.',
    codedHint: 'Your blocks fly the drone. If nobody steers, the score is doubled.',
  },
  speed: {
    group: 'Speed of a coded run',
    option: (n: number): string => `${n}×`,
    // (the name a screen reader or voice control uses begins with the word on the button: "say 2×")
    optionLabel: (n: number): string => (n === 1 ? '1×, normal speed' : `${n}×, ${n} times faster`),
  },
  camera: {
    group: 'Camera',
    pilot: 'Pilot',
    chase: 'Chase',
    pilotLabel: 'Pilot view: from the pilot box, as in a real run',
    chaseLabel: 'Chase view, for practice: from behind the drone',
  },
  buttons: {
    go: 'Go',
    goHint: 'The start signal: the clock starts and the run begins.',
    /** Go while running needs a code that is not there (from 12 December 2026): a press opens the code field */
    goNeedsCode: 'Go – needs your code',
    /** Go while the code is being checked */
    goChecking: 'Checking your code…',
    finished: 'Finished',
    finishedHint: 'Say "Finished": the run ends now and is scored as it is.',
    newRun: 'New run',
    newRunHint: `The drone goes back to the start pad and the clock to ${formatClock(DRONE.RUN_SECONDS)}.`,
    takeOff: 'Take off',
    takeOffHint:
      `Start the motors and climb to ${DRONE.TAKEOFF_HEIGHT} cm above the floor, ` +
      `or at least ${DRONE.TAKEOFF_MIN_CLIMB} cm higher from the top of a frame or the rail (key T).`,
    land: 'Land',
    landHint: 'Go straight down and stop the motors (key L).',
    // (while the program flies the drone, or will at Go: a coded run nobody has steered)
    landHintCoded: 'Go straight down and stop the motors (key L). It never costs the doubling.',
    stop: 'Stop',
    // (true in every state: Stop holds a flying drone where it is, but a take-off ends at its height, a landing goes on and a
    // drone on the ground stays there; in the pilot's hands Stop lets go of the sticks, while the program flies it stops the program)
    stopHint: 'Stop (key Esc): a take-off ends at its height, a flying drone hovers where it is, a landing goes on. The run goes on.',
    stopHintCoded: 'Stop (key Esc): the program stops; a take-off ends at its height, a flying drone hovers, a landing goes on. It never costs the doubling.',
    restart: 'Restart',
    restartBadge: `−${RESTART_POINTS}`,
    restartHint: `Back to the start pad, ${RESTART_POINTS} points off; the clock keeps running. Only when the drone is not flying.`,
  },
  clockLabel: (left: string): string => `Run clock: ${left} left`,
  pointsLabel: (total: number, max: number, doubled: boolean): string => `Score: ${total} of ${max} points${doubled ? ', doubled' : ''}`,
  doubledBadge: `×${DRONE.CODED_FACTOR}`,
  stage: {
    region: 'The field',
    canvasPilot: 'The field and the drone, seen from the pilot box',
    canvasChase: 'The field and the drone, seen from behind the drone',
    gauge: 'Height of the drone',
    gaugeValue: (cm: number): string => `${Math.round(cm)} cm`,
    gaugeBalls: 'balls',
    /** the letter on the start pad of the map from above (the helipad has its H) */
    startLetter: 'S',
  },
  sticks: { left: 'Up, down, turn', right: 'Forward, back, sideways' },
  keysHint: 'Keys: W S up and down · A D turn · arrows fly · T take off · L land · Shift slow · Esc stop',
  keysHintCoded: 'In a coded run, a flight key, or T on the ground, makes you the pilot: the run is then no longer doubled.',
  banner: {
    // (a red ball falls from the air of the propellers: the drone hovers just above it - the Rules window has the numbers)
    readyManual: 'Manual run: press Go, then T (or Take off). Fly through the windows, hover just above the red balls, land on the H.',
    readyManualTouch: 'Manual run: press Go, then Take off. Fly with the two sticks through the windows, hover just above the red balls, land on the H.',
    readyCoded: 'Coded run: press Go and your blocks fly the drone. If nobody steers, the score is doubled.',
    onPad: 'Take off with T (or the Take off button).',
    onPadTouch: 'Press Take off.',
    // (back on the start pad after a take-off - a restart, or a landing there: a restart would only cost points)
    onPadAgain: 'Take off again with T (or the Take off button).',
    onPadAgainTouch: 'Press Take off to fly again.',
    flying: `Fly through windows ${FIRST_WINDOW} to ${LAST_WINDOW} in order, hover just above each red ball, then land on the H (key L, or Land).`,
    flyingTouch: `Fly through windows ${FIRST_WINDOW} to ${LAST_WINDOW} in order, hover just above each red ball, then land on the H (Land).`,
    onGround: `On the ground. Take off again, or press Restart (−${RESTART_POINTS} points).`,
    onRest: `The drone rests on a frame or the rail. Take off again, or press Restart (−${RESTART_POINTS} points).`,
    programFlies: 'Your program flies the drone. Land and Stop (for safety) are always allowed: they keep the doubling.',
    // (the program has ended by itself: the drone hovers, lands, or stands)
    programEndedFlying: 'Your program has ended and the drone hovers. Land it, or press Finished.',
    programEndedLanding: 'Your program has ended and the drone lands.',
    programEndedGround: `Your program has ended. Press Finished, or Restart to run it again from the start pad (−${RESTART_POINTS} points).`,
    // (the pilot stopped the program with Stop or Land: the same three cases)
    stopped: 'Stopped: the program has ended and the drone hovers. Land it, or press Finished.',
    stoppedLanding: 'Stopped: the program has ended and the drone lands.',
    // (the drone stands with its motors stopped: on the floor, on a pad, or on a frame or the rail)
    stoppedGround: `Stopped: the program has ended. Press Finished, or Restart to run it again (−${RESTART_POINTS} points).`,
    runOver: (total: number, doubled: boolean, subtotal: number): string =>
      `Score: ${total} points${doubled ? ` (${subtotal} doubled)` : ''}. Press New run to fly again.`,
  },
  notes: {
    goFirst: 'Press Go first: the clock starts at Go.',
    // (a flight key aimed at the block editor while the pilot flies: the blocks have the keys there)
    keysElsewhere: 'The keys now go to the blocks: click the field to fly with them.',
    // (Stop in the pilot's hands: the sticks let go, and a key still held flies again only when pressed again)
    pilotStopped: 'Stopped: the drone hovers where it is. Steer again to fly on.',
    restartFlying: 'Restart works only when the drone is not flying: land first.',
    nothingToRun: 'Nothing to run yet: snap blocks under "when the run starts", or choose Manual.',
    editorLoading: 'The block editor is still loading. Try again in a moment.',
    changesNextRun: 'Your changes count from the next run: a program may not change during a run.',
    exampleLoaded: (title: string): string => `Example loaded: ${title}. Press Go to watch it fly.`,
    exampleLoadedDuringRun: (title: string): string => `Example loaded: ${title}. It flies in the next coded run.`,
    fileOpened: (name: string): string => `Opened ${name}.`,
    fileOpenedFrom: (name: string, game: string): string => `Opened ${name}. It was saved in the ${game} simulator.`,
    foreign: (count: number, groups: string): string =>
      `${count} of its blocks ${count === 1 ? 'is' : 'are'} for parts the drone does not have (${groups}): ${count === 1 ? 'it does' : 'they do'} nothing here.`,
    fileNotRead: 'This file could not be opened: it is not a program file of the simulator.',
    programNotShown: 'This program could not be shown. Your blocks were not changed.',
    programSaved: 'Program saved to your downloads.',
    blockGone: 'That block is no longer in your workspace.',
  },
  program: {
    region: 'Your program',
    replaceConfirm: (what: string): string => `Replace the blocks in your workspace with ${what}?\n(You can get them back with Undo.)`,
    newWhat: 'a new, empty program',
    exampleWhat: (title: string): string => `the example "${title}"`,
    fileWhat: (name: string): string => `the program from "${name}"`,
    emptyWorkspace: (canLoad: boolean): string =>
      `Build your program here: open Drone on the left and snap blocks under "when the run starts". Then choose Coded and press Go.${canLoad ? ' Or open one of the Examples.' : ''}`,
  },
  sections: { score: 'Score sheet', console: 'Console' },
  flightRegion: 'Flight',
};

/** The words the shared score sheet takes (the rest stays the default, unused here). */
export function droneSheetWords(coded: boolean): ScreenWords {
  return screenWords({
    match: 'run',
    goal: 'mission',
    goals: 'missions',
    goalsShort: 'done',
    sheetNotesHeading: coded ? 'Penalties and doubling' : 'Penalties',
    // (the time row: a run that ends anywhere but on the helipad has the full run time, as the Rules window says)
    sheetNote:
      'The score is what the field is worth right now; the balls count as they are when the run ends. It never goes below 0. ' +
      `A run that does not end on the helipad has a time of ${formatClock(DRONE.RUN_SECONDS)}.`,
  });
}

// =============================================================================================
// The field in words (design 6.8, 6.10b): the description of the 3D view for a screen reader
// =============================================================================================

/** What the description of the 3D view reads (made from the run by ./run-state.ts fieldViewOf). */
export interface FieldView {
  /** where the drone stands with its motors stopped (the pads: its whole round body on them), or 'air' */
  where: 'start-pad' | 'helipad' | 'floor' | 'obstacle' | 'air';
  /** its centre, cm from the left net and from the front net */
  x: number;
  y: number;
  /** the height of its underside above the floor, cm */
  height: number;
  /** the windows that scored, in their order */
  windows: WindowNumber[];
  /** the balls that have fallen, of each colour */
  red: number;
  blue: number;
}

const PLACE_WORDS: Readonly<Record<Exclude<FieldView['where'], 'air'>, string>> = {
  'start-pad': 'The drone stands on the start pad.',
  helipad: 'The drone stands on the helipad.',
  floor: 'The drone stands on the floor.',
  obstacle: 'The drone rests on a frame or the rail.',
};

/** For a screen reader: where the drone is and what is done (the description of the 3D view). */
export function fieldInWords(view: FieldView): string {
  const cm = (value: number): number => Math.max(0, Math.round(Number.isFinite(value) ? value : 0));
  const place =
    view.where === 'air'
      ? `The drone flies ${cm(view.height)} cm above the floor, ${cm(view.x)} cm from the left net and ${cm(view.y)} cm from the front net.`
      : PLACE_WORDS[view.where];
  const windows = view.windows.length === 0 ? 'none' : listWithAnd(view.windows.map(String));
  return `${place} Windows passed: ${windows}. Red balls down: ${view.red} of ${RED_BALLS}. Blue balls down: ${view.blue} of ${BLUE_BALLS}.`;
}
