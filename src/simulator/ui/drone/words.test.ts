/**
 * Every word of the Drone simulator's screen (./words.ts, design 6.11), and that the screen never
 * says more than the simulator does:
 *   - the table of 6.11 word for word (the banner's rules are banner.test.ts's, the Rules window's
 *     words rules.test.ts's), with the three banner sentences and the two hints that design-b left
 *     open: they say what is true in every state of the drone (Stop: a landing goes on);
 *   - every number of the words is the number of DRONE (../../drone/numbers.ts) or of the field;
 *   - the key hint names exactly the keys of ./keys.ts, each for what it does;
 *   - the field in words (design 6.8, 6.10b), on real runs: on the start pad, in the air, on the
 *     helipad, on a frame, with windows passed and balls down;
 *   - short sentences (140 characters; 230 a bullet);
 *   - no text of the screen, and no file of this folder, gives an example away: no title, head, id,
 *     level or sentence of a description of any game (../../members/all-examples.ts ALL_GAMES), as
 *     the examples' guard looks for them (../../members/client-guard.test.ts).
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { BALLS, WINDOWS } from '../../drone/field';
import { createWorld, startLanding, stepFlight, HOLD } from '../../drone/flight';
import { DRONE } from '../../drone/numbers';
import { createDroneSim, type DroneSim } from '../../drone/sim';
import { airborneWorld, tickUntil } from '../../drone/test-helpers';
import { ALL_GAMES } from '../../members/all-examples';
import * as B from '../../vm/builder';
import { formatClock } from '../format';
import { DEFAULT_WORDS, scoreSheetSummary } from '../screen-words';
import { ACTION_KEYS, FINE_KEYS, FLIGHT_KEYS, actionOf, keySticks } from './keys';
import { fieldViewOf, snapshotOf } from './run-state';
import { DRONE_ROBOT_WORD, DRONE_TITLE, DRONE_WORDS, droneSheetWords, fieldInWords, listWithAnd, type FieldView } from './words';

const here = (name: string): string => fileURLToPath(new URL(name, import.meta.url));
const W = DRONE_WORDS;
const RESTART = -DRONE.POINTS.restart;

/** A coded run of a program, ticked until `done` (or its end). */
function codedRun(blocks: B.BlockNode[], done: (sim: DroneSim) => boolean = () => false): DroneSim {
  const sim = createDroneSim({ kind: 'coded', program: B.program([B.script(B.whenRunStarts(), blocks)]) });
  sim.go();
  tickUntil(sim, (s) => s.status !== 'running' || done(s));
  return sim;
}

/**
 * Every text of words.ts: the strings of DRONE_WORDS, and its sentence makers called with values of
 * a real run - each with what it is, for the messages.
 */
function everyText(): Array<[string, string]> {
  const out: Array<[string, string]> = [];
  const walk = (value: unknown, path: string): void => {
    if (typeof value === 'string') out.push([path, value]);
    else if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) walk(inner, `${path}.${key}`);
  };
  walk(W, 'DRONE_WORDS');
  out.push(
    ['speed.option', W.speed.option(4)],
    ['speed.optionLabel(1)', W.speed.optionLabel(1)],
    ['speed.optionLabel(2)', W.speed.optionLabel(2)],
    ['clockLabel', W.clockLabel(formatClock(83))],
    ['pointsLabel', W.pointsLabel(110, DRONE.MAX_CODED, true)],
    ['stage.gaugeValue', W.stage.gaugeValue(79.5)],
    ['banner.runOver', W.banner.runOver(DRONE.MAX_CODED, true, DRONE.MAX_MANUAL)],
    ['notes.exampleLoaded', W.notes.exampleLoaded('An example')],
    ['notes.exampleLoadedDuringRun', W.notes.exampleLoadedDuringRun('An example')],
    ['notes.fileOpened', W.notes.fileOpened('drone-program-2027-03-14.json')],
    ['notes.fileOpenedFrom', W.notes.fileOpenedFrom('fire-rescue-program-2027-03-14.json', 'Fire Rescue')],
    ['notes.foreign(1)', W.notes.foreign(1, 'wheels')],
    ['notes.foreign(3)', W.notes.foreign(3, 'wheels, sensors')],
    ['program.replaceConfirm', W.program.replaceConfirm(W.program.newWhat)],
    ['program.exampleWhat', W.program.exampleWhat('An example')],
    ['program.fileWhat', W.program.fileWhat('drone-program-2027-03-14.json')],
    ['program.emptyWorkspace(true)', W.program.emptyWorkspace(true)],
    ['program.emptyWorkspace(false)', W.program.emptyWorkspace(false)],
  );
  for (const coded of [false, true]) {
    const sheet = droneSheetWords(coded);
    for (const key of ['match', 'goal', 'goals', 'goalsShort', 'sheetNotesHeading', 'sheetNote'] as const) out.push([`droneSheetWords(${coded}).${key}`, sheet[key] ?? '']);
  }
  const start = createDroneSim({ kind: 'manual' });
  out.push(['fieldInWords(start)', fieldInWords(snapshotOf(start).field)]);
  out.push(['fieldInWords(air)', fieldInWords({ where: 'air', x: 230, y: 250, height: 80, windows: [1, 2, 3], red: 2, blue: 1 })]);
  out.push([DRONE_TITLE, DRONE_TITLE], [DRONE_ROBOT_WORD, DRONE_ROBOT_WORD]);
  return out;
}

// =============================================================================================
// The table of design 6.11
// =============================================================================================

test('6.11: the title row, the loading screen, the run-kind switch, the speed switch and the camera switch', () => {
  assert.equal(DRONE_TITLE, 'Drone');
  assert.equal(DRONE_ROBOT_WORD, 'manual or coded');
  assert.equal(W.loading, 'Getting the field and the drone ready…');
  assert.equal(W.organisation, 'MakeX Lebanon');
  assert.deepEqual([W.rulesButton, W.rulesHint], ['Rules', 'The rules in short, and what this simulator assumes']);
  assert.deepEqual(W.kind, {
    group: 'How this run is flown',
    manual: 'Manual',
    coded: 'Coded',
    manualHint: 'You fly the drone with the keys or the two sticks.',
    codedHint: 'Your blocks fly the drone. If nobody steers, the score is doubled.',
  });
  assert.equal(W.speed.group, 'Speed of a coded run');
  assert.deepEqual(DRONE.CODED_SPEEDS.map(W.speed.option), ['1×', '2×', '4×']);
  // (review C, WCAG 2.5.3 "label in name": each name begins with the word on its button, so "click 2×" works by voice)
  assert.deepEqual(DRONE.CODED_SPEEDS.map(W.speed.optionLabel), ['1×, normal speed', '2×, 2 times faster', '4×, 4 times faster']);
  for (const n of DRONE.CODED_SPEEDS) assert.ok(W.speed.optionLabel(n).startsWith(W.speed.option(n)), `${n}`);
  assert.deepEqual(W.camera, {
    group: 'Camera',
    pilot: 'Pilot',
    chase: 'Chase',
    pilotLabel: 'Pilot view: from the pilot box, as in a real run',
    chaseLabel: 'Chase view, for practice: from behind the drone',
  });
});

test('6.11: the run buttons and their hints - Stop and Take off say what is true wherever the drone is', () => {
  const b = W.buttons;
  assert.deepEqual([b.go, b.finished, b.newRun, b.takeOff, b.land, b.stop, b.restart], ['Go', 'Finished', 'New run', 'Take off', 'Land', 'Stop', 'Restart']);
  assert.equal(b.goHint, 'The start signal: the clock starts and the run begins.');
  assert.equal(b.finishedHint, 'Say "Finished": the run ends now and is scored as it is.');
  assert.equal(b.newRunHint, 'The drone goes back to the start pad and the clock to 3:00.');
  assert.equal(formatClock(DRONE.RUN_SECONDS), '3:00');
  // (from the floor 80 cm; from the top of a frame or the rail at least 20 cm higher: flight.ts startTakeOff)
  assert.equal(b.takeOffHint, 'Start the motors and climb to 80 cm above the floor, or at least 20 cm higher from the top of a frame or the rail (key T).');
  // two hints for Land as for Stop (review C): in a manual run there is no doubling to speak of
  assert.equal(b.landHint, 'Go straight down and stop the motors (key L).');
  assert.equal(b.landHintCoded, 'Go straight down and stop the motors (key L). It never costs the doubling.');
  assert.doesNotMatch(b.landHint, /program|doubl/);
  // (design-b, open point: "hover where you are" was true only in the air - Stop leaves a landing alone, and a drone on the ground stays there)
  // two hints, as the key hints (review): the pilot's Stop lets go of the sticks - no program, no doubling to speak of
  // (review C: a Stop during the take-off does not hover at once - the take-off ends at its height, then the drone hovers)
  assert.equal(b.stopHint, 'Stop (key Esc): a take-off ends at its height, a flying drone hovers where it is, a landing goes on. The run goes on.');
  assert.equal(b.stopHintCoded, 'Stop (key Esc): the program stops; a take-off ends at its height, a flying drone hovers, a landing goes on. It never costs the doubling.');
  for (const hint of [b.stopHint, b.stopHintCoded]) assert.doesNotMatch(hint, /hover where you are/);
  assert.doesNotMatch(b.stopHint, /program|doubl/);
  assert.equal(b.restartBadge, '−5');
  assert.equal(b.restartBadge, `−${RESTART}`);
  assert.equal(b.restartHint, 'Back to the start pad, 5 points off; the clock keeps running. Only when the drone is not flying.');
});

test('6.11: the chips, the stage, the sticks, the key hints and the regions', () => {
  assert.equal(W.clockLabel('2:15'), 'Run clock: 2:15 left');
  assert.equal(W.pointsLabel(80, DRONE.MAX_MANUAL, false), 'Score: 80 of 150 points');
  assert.equal(W.pointsLabel(110, DRONE.MAX_CODED, true), 'Score: 110 of 300 points, doubled');
  assert.equal(W.doubledBadge, '×2');
  assert.deepEqual(
    { ...W.stage, gaugeValue: W.stage.gaugeValue(79.5) },
    {
      region: 'The field',
      canvasPilot: 'The field and the drone, seen from the pilot box',
      canvasChase: 'The field and the drone, seen from behind the drone',
      gauge: 'Height of the drone',
      gaugeValue: '80 cm',
      gaugeBalls: 'balls',
      startLetter: 'S',
    },
  );
  assert.deepEqual(W.sticks, { left: 'Up, down, turn', right: 'Forward, back, sideways' });
  assert.equal(W.keysHint, 'Keys: W S up and down · A D turn · arrows fly · T take off · L land · Shift slow · Esc stop');
  assert.equal(W.keysHintCoded, 'In a coded run, a flight key, or T on the ground, makes you the pilot: the run is then no longer doubled.');
  assert.deepEqual(W.sections, { score: 'Score sheet', console: 'Console' });
  assert.equal(W.flightRegion, 'Flight');
});

test('6.11: the banner, with a sentence for every state of the drone after the program (design-b: landing, and stopped on the ground)', () => {
  const b = W.banner;
  assert.equal(b.readyManual, 'Manual run: press Go, then T (or Take off). Fly through the windows, hover just above the red balls, land on the H.');
  assert.equal(b.readyManualTouch, 'Manual run: press Go, then Take off. Fly with the two sticks through the windows, hover just above the red balls, land on the H.');
  assert.equal(b.readyCoded, 'Coded run: press Go and your blocks fly the drone. If nobody steers, the score is doubled.');
  assert.equal(b.onPad, 'Take off with T (or the Take off button).');
  assert.equal(b.onPadTouch, 'Press Take off.');
  assert.equal(b.onPadAgain, 'Take off again with T (or the Take off button).');
  assert.equal(b.onPadAgainTouch, 'Press Take off to fly again.');
  assert.equal(b.flying, 'Fly through windows 1 to 4 in order, hover just above each red ball, then land on the H (key L, or Land).');
  assert.equal(b.flyingTouch, 'Fly through windows 1 to 4 in order, hover just above each red ball, then land on the H (Land).');
  assert.equal(b.onGround, 'On the ground. Take off again, or press Restart (−5 points).');
  assert.equal(b.onRest, 'The drone rests on a frame or the rail. Take off again, or press Restart (−5 points).');
  // (the rules: "Pressing Land or Stop for safety is always allowed" - review C)
  assert.equal(b.programFlies, 'Your program flies the drone. Land and Stop (for safety) are always allowed: they keep the doubling.');
  assert.equal(b.programEndedFlying, 'Your program has ended and the drone hovers. Land it, or press Finished.');
  assert.equal(b.programEndedLanding, 'Your program has ended and the drone lands.');
  assert.equal(b.programEndedGround, 'Your program has ended. Press Finished, or Restart to run it again from the start pad (−5 points).');
  assert.equal(b.stopped, 'Stopped: the program has ended and the drone hovers. Land it, or press Finished.');
  assert.equal(b.stoppedLanding, 'Stopped: the program has ended and the drone lands.');
  // (the drone may stand on a pad, the floor, a frame or the rail - or not have taken off at all: no "on the ground", no "has landed")
  assert.equal(b.stoppedGround, 'Stopped: the program has ended. Press Finished, or Restart to run it again (−5 points).');
  assert.equal(b.runOver(110, true, 55), 'Score: 110 points (55 doubled). Press New run to fly again.');
  assert.equal(b.runOver(80, false, 80), 'Score: 80 points. Press New run to fly again.');
  // how a red ball falls, said where the pilot reads what to do (review: the screen never said it): hover just above it
  for (const text of [b.readyManual, b.readyManualTouch, b.flying, b.flyingTouch]) assert.match(text, /hover just above (the red balls|each red ball)/);
  // "hovers" only in the two sentences of a drone that hovers
  for (const [key, text] of Object.entries(b)) {
    if (typeof text !== 'string' || !/hovers/.test(text)) continue;
    assert.ok(['programEndedFlying', 'stopped'].includes(key), key);
  }
});

test('6.11: the notes and the program column', () => {
  const n = W.notes;
  assert.equal(n.goFirst, 'Press Go first: the clock starts at Go.');
  assert.equal(n.keysElsewhere, 'The keys now go to the blocks: click the field to fly with them.');
  assert.equal(n.pilotStopped, 'Stopped: the drone hovers where it is. Steer again to fly on.');
  assert.equal(n.restartFlying, 'Restart works only when the drone is not flying: land first.');
  assert.equal(n.nothingToRun, 'Nothing to run yet: snap blocks under "when the run starts", or choose Manual.');
  assert.equal(n.editorLoading, 'The block editor is still loading. Try again in a moment.');
  assert.equal(n.changesNextRun, 'Your changes count from the next run: a program may not change during a run.');
  assert.equal(n.exampleLoaded('X'), 'Example loaded: X. Press Go to watch it fly.');
  assert.equal(n.exampleLoadedDuringRun('X'), 'Example loaded: X. It flies in the next coded run.');
  assert.equal(n.fileOpened('a.json'), 'Opened a.json.');
  assert.equal(n.fileOpenedFrom('a.json', 'Fire Rescue'), 'Opened a.json. It was saved in the Fire Rescue simulator.');
  assert.equal(n.foreign(1, 'wheels'), '1 of its blocks is for parts the drone does not have (wheels): it does nothing here.');
  assert.equal(n.foreign(4, 'wheels, sensors'), '4 of its blocks are for parts the drone does not have (wheels, sensors): they do nothing here.');
  assert.equal(n.fileNotRead, 'This file could not be opened: it is not a program file of the simulator.');
  assert.equal(n.programNotShown, 'This program could not be shown. Your blocks were not changed.');
  assert.equal(n.programSaved, 'Program saved to your downloads.');
  assert.equal(n.blockGone, 'That block is no longer in your workspace.');
  const p = W.program;
  assert.equal(p.region, 'Your program');
  assert.equal(p.replaceConfirm(p.newWhat), 'Replace the blocks in your workspace with a new, empty program?\n(You can get them back with Undo.)');
  assert.equal(p.exampleWhat('X'), 'the example "X"');
  assert.equal(p.fileWhat('a.json'), 'the program from "a.json"');
  assert.equal(
    p.emptyWorkspace(true),
    'Build your program here: open Drone on the left and snap blocks under "when the run starts". Then choose Coded and press Go. Or open one of the Examples.',
  );
  assert.equal(p.emptyWorkspace(false), 'Build your program here: open Drone on the left and snap blocks under "when the run starts". Then choose Coded and press Go.');
});

test('the score sheet\'s words: a "run" of "missions", "Penalties" - "and doubling" in a coded run - and the note under the sheet', () => {
  const manual = droneSheetWords(false);
  const coded = droneSheetWords(true);
  assert.equal(manual.sheetNotesHeading, 'Penalties');
  assert.equal(coded.sheetNotesHeading, 'Penalties and doubling');
  for (const words of [manual, coded]) {
    assert.deepEqual([words.match, words.goal, words.goals, words.goalsShort], ['run', 'mission', 'missions', 'done']);
    // (review: after "You said Finished at 0:13.5" the time row said 3:00.0 with no reason - the note under it says why)
    assert.equal(
      words.sheetNote,
      'The score is what the field is worth right now; the balls count as they are when the run ends. It never goes below 0. ' +
        'A run that does not end on the helipad has a time of 3:00.',
    );
    assert.ok(words.sheetNote?.endsWith(`a time of ${formatClock(DRONE.RUN_SECONDS)}.`));
    // (the rest is the shared default, unused on this screen)
    assert.equal(words.cleanLine, DEFAULT_WORDS.cleanLine);
  }
  // the closed sheet: "0 / 150 points · 0 of 7 done" (the seven lines with points, the bonus apart: design 5.7)
  const score = createDroneSim({ kind: 'manual' }).score();
  const goals = score.lines.filter((line) => line.max > 0 && line.id !== 'bonus');
  assert.equal(goals.length, 7);
  assert.equal(scoreSheetSummary(score, 0, goals.length, manual), '0 / 150 points · 0 of 7 done');
  // the note is true: a total below 0 is not written
  assert.equal(DRONE.POINTS.restart < 0, true);
});

// =============================================================================================
// Numbers and keys
// =============================================================================================

test('every number in the words is a number of DRONE or of the field (a new number needs its constant here)', () => {
  const known = new Map<number, string>([
    [DRONE.TAKEOFF_HEIGHT, 'TAKEOFF_HEIGHT'],
    [DRONE.TAKEOFF_MIN_CLIMB, 'TAKEOFF_MIN_CLIMB'],
    [RESTART, '-POINTS.restart'],
    [DRONE.CODED_FACTOR, 'CODED_FACTOR'],
    [WINDOWS[0].n, 'the first window'],
    [WINDOWS[WINDOWS.length - 1].n, 'the last window'],
    [0, 'never below 0'],
  ]);
  const unknown: string[] = [];
  let found = 0;
  // the strings of the table itself (its sentence makers are checked one by one above, with their values)
  const strings: Array<[string, string]> = [];
  const walk = (value: unknown, path: string): void => {
    if (typeof value === 'string') strings.push([path, value]);
    else if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) walk(inner, `${path}.${key}`);
  };
  walk(W, 'DRONE_WORDS');
  for (const [path, text] of strings) {
    // ("3:00" is the clock of a run: formatClock(RUN_SECONDS), checked above)
    for (const match of text.replace(formatClock(DRONE.RUN_SECONDS), '').matchAll(/(?<![\w.])\d+(?:\.\d+)?/g)) {
      found++;
      if (!known.has(Number(match[0]))) unknown.push(`${match[0]} in ${path}: "${text}"`);
    }
  }
  assert.deepEqual(unknown, []);
  assert.ok(found >= 10, `${found} numbers checked`);
  // where each one stands
  assert.match(W.buttons.takeOffHint, new RegExp(`climb to ${DRONE.TAKEOFF_HEIGHT} cm above the floor, or at least ${DRONE.TAKEOFF_MIN_CLIMB} cm higher`));
  assert.ok(W.buttons.newRunHint.endsWith(`the clock to ${formatClock(DRONE.RUN_SECONDS)}.`));
  for (const text of [W.buttons.restartBadge, W.banner.onGround, W.banner.onRest, W.banner.programEndedGround, W.banner.stoppedGround]) assert.ok(text.includes(`−${RESTART}`), text);
  assert.ok(W.buttons.restartHint.includes(`${RESTART} points off`));
  assert.equal(W.doubledBadge, `×${DRONE.CODED_FACTOR}`);
});

test('the key hint names exactly the keys of keys.ts, each for what it does', () => {
  const NAMES: Record<string, string> = {
    KeyW: 'W',
    KeyS: 'S',
    KeyA: 'A',
    KeyD: 'D',
    ArrowUp: 'arrows',
    ArrowDown: 'arrows',
    ArrowLeft: 'arrows',
    ArrowRight: 'arrows',
    KeyT: 'T',
    KeyL: 'L',
    Escape: 'Esc',
    ShiftLeft: 'Shift',
    ShiftRight: 'Shift',
  };
  const codes = [...FLIGHT_KEYS, ...Object.keys(ACTION_KEYS), ...FINE_KEYS];
  assert.deepEqual([...codes].sort(), Object.keys(NAMES).sort(), 'every key of keys.ts has its name in the hint');
  // the hint: "Keys: " and groups "<names> <what they do>" between " · "
  const groups = W.keysHint.replace(/^Keys: /, '').split(' · ');
  const named = new Set<string>();
  const what = new Map<string, string>();
  for (const group of groups) {
    const words = group.split(' ');
    const names = words.filter((word) => Object.values(NAMES).includes(word));
    assert.ok(names.length > 0, group);
    for (const name of names) {
      named.add(name);
      what.set(name, words.slice(names.length).join(' '));
    }
  }
  assert.deepEqual([...named].sort(), [...new Set(Object.values(NAMES))].sort(), 'the hint names no other key, and no key twice');
  // each for what it does
  const sticks = (...held: string[]) => keySticks(new Set(held), false);
  assert.equal(what.get('W'), 'up and down');
  assert.ok(sticks('KeyW').throttle > 0 && sticks('KeyS').throttle < 0);
  assert.equal(what.get('A'), 'turn');
  assert.ok(sticks('KeyA').yaw < 0 && sticks('KeyD').yaw > 0);
  assert.equal(what.get('arrows'), 'fly');
  assert.ok(sticks('ArrowUp').pitch > 0 && sticks('ArrowRight').roll > 0);
  assert.deepEqual([what.get('T'), actionOf('KeyT')], ['take off', 'take-off']);
  assert.deepEqual([what.get('L'), actionOf('KeyL')], ['land', 'land']);
  assert.deepEqual([what.get('Esc'), actionOf('Escape')], ['stop', 'stop']);
  assert.equal(what.get('Shift'), 'slow');
  assert.ok(keySticks(new Set(['ArrowUp']), true).pitch < sticks('ArrowUp').pitch);
  // ... and the hints of the buttons name the same keys
  assert.match(W.buttons.takeOffHint, /\(key T\)/);
  assert.match(W.buttons.landHint, /\(key L\)/);
  assert.match(W.buttons.landHintCoded, /\(key L\)/);
  assert.match(W.buttons.stopHint, /\(key Esc\)/);
  assert.match(W.buttons.stopHintCoded, /\(key Esc\)/);
});

// =============================================================================================
// The field in words (design 6.8, 6.10b)
// =============================================================================================

test('the field in words: on the start pad at Go, in the air after the take-off, on the helipad at the end', () => {
  const start = createDroneSim({ kind: 'manual' });
  assert.equal(fieldInWords(snapshotOf(start).field), 'The drone stands on the start pad. Windows passed: none. Red balls down: 0 of 3. Blue balls down: 0 of 3.');
  // a coded run: take off (80 cm above the floor over the middle of the start pad)
  const up = codedRun([B.droneTakeOff()], (sim) => sim.time >= 5);
  assert.equal(up.status, 'running');
  assert.equal(
    fieldInWords(snapshotOf(up).field),
    'The drone flies 80 cm above the floor, 110 cm from the left net and 100 cm from the front net. Windows passed: none. Red balls down: 0 of 3. Blue balls down: 0 of 3.',
  );
  // take off, 140 cm to the right, land: on the helipad, and the run is over
  const helipad = codedRun([B.droneTakeOff(), B.droneFly('right', 140), B.droneLand()]);
  assert.equal(helipad.endReason, 'landed');
  assert.match(fieldInWords(snapshotOf(helipad).field), /^The drone stands on the helipad\. Windows passed: none\./);
});

test('the field in words: a window passed, during the spin-up still on its pad, and the drone resting on a frame', () => {
  // forward 200 from the start pad: through window 1
  const through = codedRun([B.droneTakeOff(), B.droneFly('forward', 200)], (sim) => sim.programEnded);
  assert.match(fieldInWords(snapshotOf(through).field), / Windows passed: 1\. /);
  // the spin-up: the motors run, the drone has not lifted off its pad yet
  const spin = createDroneSim({ kind: 'manual' });
  spin.go();
  assert.equal(spin.act('take-off'), true);
  spin.step(10);
  assert.equal(spin.world.drone.mode, 'taking-off');
  assert.equal(snapshotOf(spin).field.where, 'start-pad');
  // a landing on the bottom bar of window 2: it rests on the frame
  const world = airborneWorld({ x: 230, y: 250, height: 70 });
  assert.ok(startLanding(world.drone));
  for (let i = 0; i < 1000 && world.drone.mode !== 'landed'; i++) stepFlight(world, HOLD);
  assert.equal(world.drone.restOn, 'w2-bottom');
  const sim = createDroneSim({ kind: 'manual' });
  assert.equal(fieldInWords(fieldViewOf(world, sim.score())), 'The drone rests on a frame or the rail. Windows passed: none. Red balls down: 0 of 3. Blue balls down: 0 of 3.');
  // ... and on the floor beside the pads
  const floor = createWorld();
  Object.assign(floor.drone, { x: 400, y: 300 });
  assert.match(fieldInWords(fieldViewOf(floor, sim.score())), /^The drone stands on the floor\./);
});

test('the field in words: the windows passed as a list, the balls down by colour, whole cm', () => {
  const view: FieldView = { where: 'air', x: 349.6, y: 150.2, height: 114.51, windows: [1, 2, 3], red: 2, blue: 1 };
  assert.equal(
    fieldInWords(view),
    'The drone flies 115 cm above the floor, 350 cm from the left net and 150 cm from the front net. Windows passed: 1, 2 and 3. Red balls down: 2 of 3. Blue balls down: 1 of 3.',
  );
  assert.match(fieldInWords({ ...view, windows: [1] }), / Windows passed: 1\. /);
  assert.match(fieldInWords({ ...view, windows: [1, 2] }), / Windows passed: 1 and 2\. /);
  assert.equal(fieldInWords({ ...view, where: 'helipad' }).split('. ')[0], 'The drone stands on the helipad');
  assert.deepEqual([listWithAnd([]), listWithAnd(['1']), listWithAnd(['1', '2', '3', '4'])], ['', '1', '1, 2, 3 and 4']);
  // the counts are the field's: 3 red and 3 blue
  assert.deepEqual([BALLS.filter((b) => b.colour === 'red').length, BALLS.filter((b) => b.colour === 'blue').length], [3, 3]);
});

// =============================================================================================
// Short sentences; nothing of the examples
// =============================================================================================

test('short sentences: none longer than 140 characters, no text longer than 230', () => {
  const texts = everyText();
  assert.ok(texts.length > 100, `${texts.length} texts`);
  for (const [what, text] of texts) {
    assert.ok(text.length <= 230, `${what}: ${text.length}`);
    for (const sentence of text.split(/(?<=[.!?])\s+/)) assert.ok(sentence.length <= 140, `${what}: ${sentence.length}: ${sentence}`);
    assert.equal(text, text.trim(), what);
    assert.doesNotMatch(text, / {2}/, what);
  }
});

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** A text as words of its own, with any blanks between its words (as the guard finds a title). */
const asWords = (text: string, flags = 'i'): RegExp => new RegExp(`(?<!\\w)${text.trim().split(/\s+/).map(escape).join('\\s+')}(?!\\w)`, flags);

/**
 * What would give an example away (../../members/client-guard.test.ts): its title in any letter
 * case; the words before the colon of a title, as written; its id when that has a dash; every
 * sentence of six words or more of its description, in any letter case; the words after the
 * heading of a level, as written.
 */
function exampleMarkers(): Array<[RegExp, string]> {
  const markers: Array<[RegExp, string]> = [];
  for (const game of ALL_GAMES) {
    for (const example of game.examples) {
      markers.push([asWords(example.title), `the title of ${example.id}`]);
      const head = example.title.split(':')[0].trim();
      if (head !== example.title && /\s/.test(head)) markers.push([asWords(head, ''), `the head of the title of ${example.id}`]);
      if (example.id.includes('-')) markers.push([new RegExp(`(?<![\\w-])${escape(example.id)}(?![\\w-])`, 'i'), `the id ${example.id}`]);
      for (const sentence of example.description.split(/(?<=[.!?:])\s+/)) {
        const words = sentence.replace(/[.!?:]+$/, '').trim().split(/\s+/);
        if (words.length >= 6) markers.push([new RegExp(words.map(escape).join('\\s+'), 'i'), `a sentence of ${example.id}: "${words.join(' ')}"`]);
      }
    }
    for (const level of game.levels) markers.push([new RegExp(escape(level.about)), `the words of the level ${level.id} of ${game.game}`]);
  }
  return markers;
}

/** The names of the levels (their ids and headings, every game's), in any letter case: no text of the screen says one. */
const LEVEL_NAMES = new RegExp(
  `(?<![\\p{L}\\p{N}])(?:${[...new Set(ALL_GAMES.flatMap((game) => game.levels.flatMap((level) => [level.id, level.title])))].map(escape).join('|')})(?![\\p{L}\\p{N}])`,
  'iu',
);

/** The text of a file without its comments (as the guard reads the code of a file: TypeScript's own tokens). */
function codeOnly(text: string): string {
  const source = ts.createSourceFile('file.tsx', text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const parts: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isJSDoc(node)) return;
    const children = node.getChildren(source);
    if (children.length === 0) parts.push(node.getText(source));
    else children.forEach(visit);
  };
  visit(source);
  return parts.join(' ');
}

test('no text of the screen gives an example away: no title, head, id, level or sentence of a description of any game', () => {
  const markers = exampleMarkers();
  assert.ok(markers.length > 150, `${markers.length} markers`);
  const found: string[] = [];
  for (const [what, text] of everyText()) {
    for (const [marker, of] of markers) if (marker.test(text)) found.push(`${of} in ${what}: "${text}"`);
    if (LEVEL_NAMES.test(text)) found.push(`a level name in ${what}: "${text}"`);
  }
  assert.deepEqual(found, []);
  // (the markers do find them: a title in capitals, a sentence of a description, a level's words)
  const probe = (text: string): boolean => markers.some(([marker]) => marker.test(text));
  const game = ALL_GAMES[0];
  assert.equal(probe(`Try "${game.examples[1].title.toUpperCase()}" here.`), true);
  assert.equal(probe(game.examples[0].description), true);
  assert.equal(probe(`(${game.levels[0].about})`), true);
  assert.equal(LEVEL_NAMES.test(`the ${game.levels[2].title.toLowerCase()} one`), true);
  assert.equal(probe('The drone flies through the windows.'), false);
});

test('no file of this folder gives an example away either - comments included, as the guard reads them - and its code names no level', () => {
  const markers = exampleMarkers();
  const files = readdirSync(here('.')).filter((name) => /\.(ts|tsx|css)$/.test(name) && !/\.test\.ts$/.test(name));
  for (const name of ['words.ts', 'rules.ts', 'banner.ts', 'run-state.ts', 'view3d.ts', 'top-view.ts', 'gauge.ts', 'sticks.ts', 'keys.ts', 'settings.ts', 'blank-program.ts']) {
    assert.ok(files.includes(name), name);
  }
  const found: string[] = [];
  for (const name of files) {
    const text = readFileSync(here(name), 'utf8');
    for (const [marker, of] of markers) if (marker.test(text)) found.push(`${of} in ${name}`);
    // the code (not the comments): no level in quotes, no heading of a level
    const code = name.endsWith('.css') ? text : codeOnly(text);
    for (const level of ALL_GAMES.flatMap((game) => game.levels)) {
      if (new RegExp(`['"\`]${escape(level.id)}['"\`]`).test(code)) found.push(`the level ${level.id} in quotes in ${name}`);
      if (new RegExp(`(?<![\\p{L}\\p{N}])${escape(level.title)}(?![\\p{L}\\p{N}])`, 'u').test(code)) found.push(`the heading ${level.title} in ${name}`);
    }
  }
  assert.deepEqual(found, []);
});
