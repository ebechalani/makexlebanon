/**
 * The Rules window of the Drone simulator (./rules.ts, design 6.12) against the simulator:
 *   - two parts, the rules and "What this simulator assumes", every heading once;
 *   - every number of every sentence is a number of DRONE (../../drone/numbers.ts) or of the field
 *     (../../drone/field.ts), or worked out from them (18 = 2 x 9, the 3 minutes, 3:00, the
 *     shares 60% / 25% / 100%), a window or mission number, a small count, or
 *     one of the two constants of rules.ts (the season and the date of the rules); a number that is
 *     on no list here fails the test;
 *   - part 1 holds only the rules: no sentence begins with "Here", no number the simulator chose;
 *   - what part 2 says is what the simulator does, tried on the flight model and on runs (the
 *     take-off, the landing on a frame, the air of the propellers, Stop, the closed net);
 *   - no sentence gives an example of any game away; rules.ts reaches nothing outside ui/drone/ and
 *     drone/ (not ../SimulatorApp.tsx, not even for a type);
 *   - short sentences.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { BALLS, WINDOWS } from '../../drone/field';
import { HOLD, createWorld, heightOf, startLanding, startTakeOff, stepFlight, wantedFromSticks } from '../../drone/flight';
import { DRONE } from '../../drone/numbers';
import { REFEREE_WORDS } from '../../drone/referee';
import { createDroneSim } from '../../drone/sim';
import { airborneWorld, tickUntil } from '../../drone/test-helpers';
import { ALL_GAMES } from '../../members/all-examples';
import * as B from '../../vm/builder';
import { DRONE_ASSUMPTIONS, DRONE_RULES, DRONE_RULES_TEXT_LABEL, RULES_DATE, SEASON, type DroneRulesPart } from './rules';

const sentencesOf = (part: DroneRulesPart): string[] => [part.title, ...(part.note ? [part.note] : []), ...part.sections.flatMap((s) => [s.title, ...s.items])];
const itemsOf = (part: DroneRulesPart): string[] => part.sections.flatMap((s) => s.items);
const ALL = [DRONE_RULES_TEXT_LABEL, ...sentencesOf(DRONE_RULES), ...sentencesOf(DRONE_ASSUMPTIONS)];
const RULES_TEXT = itemsOf(DRONE_RULES).join('\n');
const ASSUMED_TEXT = itemsOf(DRONE_ASSUMPTIONS).join('\n');
const read = (file: string): string => readFileSync(fileURLToPath(new URL(file, import.meta.url)), 'utf8');

/** Every number a sentence of the window may hold, each with where it comes from. */
const ALLOWED: ReadonlyArray<[number, string]> = [
  [DRONE.NET.x, 'NET.x'],
  [DRONE.NET.y, 'NET.y'],
  [DRONE.NET.z, 'NET.z'],
  [DRONE.START_PAD.size, 'START_PAD.size'],
  [DRONE.HELIPAD.size, 'HELIPAD.size'],
  [DRONE.PILOT_BOX.x1 - DRONE.PILOT_BOX.x0, 'the width of PILOT_BOX'],
  [DRONE.PILOT_BOX.y1 - DRONE.PILOT_BOX.y0, 'the depth of PILOT_BOX'],
  [-DRONE.PILOT_BOX.y1, 'PILOT_BOX: in front of the net'],
  ...DRONE.RULE_BOX.map((n): [number, string] => [n, 'RULE_BOX']),
  [DRONE.WINDOW_ROW_Y, 'WINDOW_ROW_Y'],
  ...WINDOWS.flatMap((w): Array<[number, string]> => [
    [w.n, `window ${w.n}`],
    [w.opening, `window ${w.n}: opening`],
    [w.bottom, `window ${w.n}: bottom`],
    [w.points, `window ${w.n}: points`],
  ]),
  [DRONE.WINDOW_ROW_Y - DRONE.RAIL.y, 'the rail in front of the window row'],
  [DRONE.BALL_DIAMETER, 'BALL_DIAMETER'],
  [DRONE.HOLDER_TOP, 'HOLDER_TOP'],
  [DRONE.HOLDERS_X[1] - DRONE.HOLDERS_X[0], 'the holders apart'],
  [DRONE.POINTS.takeOff, 'POINTS.takeOff'],
  [DRONE.POINTS.redBall, 'POINTS.redBall'],
  [-DRONE.POINTS.blueBall, 'POINTS.blueBall'],
  [DRONE.POINTS.landing, 'POINTS.landing'],
  [DRONE.POINTS.bonus, 'POINTS.bonus'],
  [-DRONE.POINTS.restart, 'POINTS.restart'],
  [DRONE.MAX_MANUAL, 'MAX_MANUAL'],
  [DRONE.MAX_CODED, 'MAX_CODED'],
  [DRONE.RUN_SECONDS, 'RUN_SECONDS'],
  [DRONE.RUN_SECONDS / 60, 'RUN_SECONDS in minutes'],
  [0, 'never below 0; 3:00; 0 to 25 cm'],
  [DRONE.FRAME_BAR, 'FRAME_BAR'],
  [DRONE.RAIL.strip, 'RAIL.strip (and RAIL.leg)'],
  [2 * DRONE.DRONE_RADIUS, 'the drone across: 2 x DRONE_RADIUS'],
  [DRONE.DRONE_HEIGHT, 'DRONE_HEIGHT'],
  [DRONE.MAX_SPEED, 'MAX_SPEED'],
  [DRONE.MAX_CLIMB, 'MAX_CLIMB'],
  [DRONE.MAX_YAW_RATE, 'MAX_YAW_RATE'],
  [DRONE.KEY_SHARE * 100, 'KEY_SHARE in %'],
  [DRONE.FINE_SHARE * 100, 'FINE_SHARE in %'],
  [100, 'a full stick in %'],
  [DRONE.SPIN_UP, 'SPIN_UP'],
  [DRONE.TAKEOFF_HEIGHT, 'TAKEOFF_HEIGHT'],
  [DRONE.TAKEOFF_MIN_CLIMB, 'TAKEOFF_MIN_CLIMB'],
  [DRONE.LANDING_SPEED, 'LANDING_SPEED'],
  [DRONE.WASH_RADIUS, 'WASH_RADIUS'],
  [DRONE.WASH_HEIGHT, 'WASH_HEIGHT'],
  [DRONE.WASH_DWELL, 'WASH_DWELL'],
  [DRONE.PILOT_EYE.z, 'PILOT_EYE.z'],
  ...DRONE.CODED_SPEEDS.map((n): [number, string] => [n, 'CODED_SPEEDS']),
  [SEASON, 'SEASON'],
  ...(RULES_DATE.match(/\d+/g) ?? []).map((n): [number, string] => [Number(n), 'RULES_DATE']),
];

test('two parts: the rules in short, then "What this simulator assumes", each under its own words', () => {
  assert.equal(DRONE_RULES.title, 'Rules');
  assert.equal(DRONE_ASSUMPTIONS.title, 'What this simulator assumes');
  assert.equal(DRONE_RULES_TEXT_LABEL, 'The rules of the drone run, and what this simulator assumes');
  assert.equal(
    DRONE_RULES.note,
    // (rules v2: "The run time, scoring, penalties and ranking below are proposed" - the penalties too, review)
    'MakeX Lebanon 2027, Drone, open to all ages: the draft rules of 27 November 2026 in short. The run time, the scoring, the penalties and the ranking are proposals the organiser has not confirmed yet.',
  );
  assert.deepEqual([SEASON, RULES_DATE], [2027, '27 November 2026']);
  assert.equal(DRONE_ASSUMPTIONS.note, 'The rules leave these open, or a simulator has to fix them. They are not rules.');
  assert.deepEqual(
    DRONE_RULES.sections.map((s) => s.title),
    ['The field', 'The drone', 'Windows and balls', 'Manual run or coded run', 'The three missions', 'Touching and restarts', 'The run and the score'],
  );
  assert.deepEqual(
    DRONE_ASSUMPTIONS.sections.map((s) => s.title),
    ['The net and the field', 'The drone', 'Windows', 'Balls', 'Landing', 'The run', 'The view', 'Not in this simulator'],
  );
});

test('every heading once in its part, every section with a heading and at least one line, no line twice', () => {
  for (const part of [DRONE_RULES, DRONE_ASSUMPTIONS]) {
    assert.equal(new Set(part.sections.map((s) => s.title)).size, part.sections.length, part.title);
    for (const section of part.sections) {
      assert.ok(section.title.length > 0 && section.items.length > 0, section.title);
      assert.equal(new Set(section.items).size, section.items.length, section.title);
    }
  }
  // (the two parts share the heading "The drone": each under the heading of its part, as the window shows them)
  const both = [...DRONE_RULES.sections, ...DRONE_ASSUMPTIONS.sections].map((s) => s.title);
  assert.deepEqual(both.filter((title, i) => both.indexOf(title) !== i), ['The drone']);
});

test('every number in the Rules window is a number of the drone or of the field (a new number needs its constant here)', () => {
  const allowed = new Map(ALLOWED.map(([n, what]) => [n, what]));
  const unknown: string[] = [];
  let found = 0;
  for (const sentence of ALL) {
    // ("3:00": the time of a run that does not end on the helipad - RUN_SECONDS as the sheet writes it)
    for (const match of sentence.replace(/\b3:00\b/, '').matchAll(/(?<![\w.])\d+(?:\.\d+)?/g)) {
      found++;
      if (!allowed.has(Number(match[0]))) unknown.push(`${match[0]} in: ${sentence}`);
    }
  }
  assert.deepEqual(unknown, []);
  // (89 numbers today: the check must see them, not pass on a window without numbers)
  assert.ok(found >= 85, `${found} numbers checked`);
  assert.equal(`${DRONE.RUN_SECONDS / 60}:${String(DRONE.RUN_SECONDS % 60).padStart(2, '0')}`, '3:00');
  // the shares of a full stick are 60 % and 25 %
  assert.deepEqual([DRONE.KEY_SHARE * 100, DRONE.FINE_SHARE * 100], [60, 25]);
});

test('part 1: the rules in short, word for word, each number from its constant', () => {
  const items = itemsOf(DRONE_RULES);
  for (const sentence of [
    'The flight zone is 600 × 400 cm, inside a safety net at least 250 cm high.',
    'The start pad is 50 × 50 cm. The helipad is 70 × 70 cm, marked with a large H.',
    'The pilot stands in the pilot box, 300 × 100 cm, 100 cm in front of the net.',
    'With its propeller guards on, the drone fits in a box of 22 × 22 × 10 cm.',
    'Nothing may be added to the drone to reach the balls.',
    'Four square windows stand in one row, 250 cm from the front net. From window 1 to window 4 they get smaller and higher.',
    'Window 1: opening 80 × 80 cm, bottom edge 25 cm above the floor.',
    'Window 2: opening 70 × 70 cm, bottom edge 55 cm above the floor.',
    'Window 3: opening 60 × 60 cm, bottom edge 85 cm above the floor.',
    'Window 4: opening 50 × 50 cm, bottom edge 115 cm above the floor.',
    'The ball rail stands 100 cm in front of windows 3 and 4. Six balls of 7 cm sit on holders 95 cm high, 30 cm apart.',
    'From left to right, as the pilot sees them: red, blue, red, blue, red, blue.',
    'Before each run you choose: Manual (you fly the drone) or Coded (your program flies it).',
    // (rules v2: "... the run goes on as a manual run and the score is not doubled" - review)
    'In a coded run nobody steers after Go. If somebody steers, the run goes on as a manual run and is not doubled.',
    'Pressing Land or Stop for safety is always allowed.',
    'The score of a coded run is doubled.',
    'Mission 1: fly through windows 1, 2, 3 and 4, in this order. The whole drone must pass through the opening while flying; either direction counts.',
    'Each window scores once. A window may be skipped, but after a later window has scored it cannot score any more.',
    'Mission 2: make the three red balls fall; the three blue balls must stay on their holders. The balls are counted when the run ends.',
    'Mission 3: land on the helipad and stop the motors. The run ends when the landing scores.',
    'Touching the net, a frame, the rail or a ball costs nothing. A drone on the floor may take off again from where it is.',
    'When the drone is not flying you may restart: it goes back to the start pad and the clock keeps running. Each restart costs 5 points.',
    'Points stay and fallen balls are not put back. In a coded run the program starts again from its first block.',
    'A run lasts 180 seconds (3 minutes). It ends when the landing scores, when the time is up or when you say Finished.',
    'Take-off from the start pad 10 points. Windows 1 to 4: 10, 15, 20 and 25. Each red ball 10, each blue ball −10.',
    'Landing on the helipad 20. Bonus for all three missions 20. Each restart −5.',
    'A manual run scores 150 at most; a coded run, doubled, 300. A run score is never below 0.',
    "The better of a team's two runs counts. With equal points the shorter time is first; a run that does not end on the helipad has a time of 3:00.",
  ]) {
    assert.ok(items.includes(sentence), sentence);
  }
  assert.equal(items.length, 28);
  // the points add up to the most a manual run scores, and doubled to the most of a coded run
  const p = DRONE.POINTS;
  const most = p.takeOff + WINDOWS.reduce((sum, w) => sum + w.points, 0) + p.redBall * BALLS.filter((b) => b.colour === 'red').length + p.landing + p.bonus;
  assert.equal(most, DRONE.MAX_MANUAL);
  assert.equal(most * DRONE.CODED_FACTOR, DRONE.MAX_CODED);
  // the rail stands in front of the windows whose centres are within its length
  assert.deepEqual(WINDOWS.filter((w) => w.x >= DRONE.RAIL.x0 && w.x <= DRONE.RAIL.x1).map((w) => w.n), [3, 4]);
  assert.deepEqual([...new Set(DRONE.HOLDERS_X.slice(1).map((x, i) => x - DRONE.HOLDERS_X[i]))], [30]);
});

test('part 1 holds only the rules: no sentence begins with "Here", and none says a number or a choice of the simulator', () => {
  for (const item of [...itemsOf(DRONE_RULES), DRONE_RULES.note ?? '']) {
    for (const sentence of item.split(/(?<=[.!?])\s+/)) assert.doesNotMatch(sentence, /^Here\b/, sentence);
  }
  for (const word of [/\b6\.5\b/, /0\.5 s/, /0\.3 s/, /cm\/s/, /\bassum/i, /\bsimulator\b/i, /\bkeys?\b/i, /\bShift\b/, /\bchase\b/i, /\bnet is closed\b/i, /\bair of the propellers\b/i]) {
    assert.doesNotMatch(RULES_TEXT, word, String(word));
  }
});

test('part 2, word for word: the net, the drone, the windows, the balls, the landing, the run, the view', () => {
  const items = itemsOf(DRONE_ASSUMPTIONS);
  for (const sentence of [
    'The net is closed on all six sides, roof and floor included: the drone cannot leave it, so that end of a run never happens here.',
    'The frames are foam bars 6.5 cm thick; their sides stand on the floor. The ball rail is a bar 4 cm thick on two legs.',
    'The balls stand red, blue, red, blue, red, blue in every run.',
    'The drone is a round shape 18 cm across and 5 cm high; its front guards are orange. It never crashes or tips over.',
    'It flies at most 100 cm/s forwards, backwards and sideways, 60 cm/s up or down, and turns 90 degrees per second.',
    'A flight key gives 60% of that, and two keys at once no more; with Shift 25%. The two sticks give up to 100%.',
    'Take off: the motors spin for 0.5 s, then it climbs to 80 cm above the floor. From the top of a frame or the rail it climbs at least 20 cm.',
    'Land: it goes straight down at 40 cm/s and stops its motors when it rests on the floor, a frame or the rail.',
    'There is no wind and no drift: the drone holds its place exactly when nobody moves it.',
    'A window scores when every part of the drone crosses the frame inside the opening while its motors run. Touching the frame on the way costs nothing.',
    'Passing a window again scores nothing. Flying past, over or under a window scores nothing; the drone may try again.',
    'A ball falls when the drone touches it.',
    'It also falls from the air of the propellers: the middle of the drone within 12 cm of it, its bottom 0 to 25 cm above it, for 0.3 s.',
    'A fallen ball stays down for the rest of the run, also after a restart.',
    'A landing scores when the drone stands on the floor with its motors stopped and its whole round shape inside the helipad square.',
    'A drone that lands on a frame or on the rail stays there with its motors stopped: no landing points. Take off again (in a coded run that ends the doubling), or restart.',
    'A drone on the floor with its motors running has not landed: press Land.',
    'Take-off scores 10 the first time the drone lifts off the start pad after Go.',
    'Restart works only when the drone is not flying. In a coded run that is still doubled, the program starts again from its first block.',
    'A restart is instant here; on the field, walking into the net and back takes time from the clock.',
    'When the program of a coded run ends, the run goes on until a landing on the helipad scores, the time is up or you press Finished.',
    'In a coded run, a flight key, or T on the ground, stops the program. The run then goes on as a manual run and is not doubled.',
    'Land, Stop and Restart keep the doubling; T while the drone flies does nothing. On a touch screen the sticks show only when you fly by hand.',
    'In a coded run, a Land you press is never steering: if the drone then lands on the helipad, the landing scores and the run stays doubled.',
    'Stop stops the program: a take-off ends at its height, a flying drone hovers, a landing goes on. Stop does not end the run; Finished ends it.',
    'When the 3 minutes are over the run ends at once, wherever the drone is.',
    'A manual run plays at normal speed. A coded run may also play 2 or 4 times faster; the clock goes faster too.',
    'The pilot view is the eye of a pilot in the middle of the pilot box, 150 cm above the floor.',
    'The chase view, behind the drone, is for practice: in a real manual run the pilot must see the drone directly.',
    'The small map shows the field from above, with the drone and the way its front points.',
    'A window turns amber while the whole flying drone is inside its opening, green once it has scored, grey when it can no longer score.',
    'The gauge at the left edge shows the height of the drone in cm, beside the openings of windows 1 to 4 and the line of the balls.',
    'Batteries, the minute to get ready, the check of the drone, safety glasses and the people in the pilot box.',
    'The second run and the ranking between teams: each run here is one run.',
    'The referee stopping a run for safety, and a window or the rail that falls and is put back: here the frames and the rail never move.',
  ]) {
    assert.ok(items.includes(sentence), sentence);
  }
  // (review C: 30 before - the takeover in two lines, a Land that is no steering, the window colours, the gauge, what else is not here)
  assert.equal(items.length, 35);
  // (review C) the sticks are not on the screen while the program flies: no "a stick" among the ways to take over
  assert.doesNotMatch(ASSUMED_TEXT, /a flight key, a stick/);
  // (design-b, open point: "Stop stops the program and the drone hovers" was true only in the air)
  assert.doesNotMatch(ASSUMED_TEXT, /Stop stops the program and the drone hovers/);
});

// =============================================================================================
// What part 2 says is what the simulator does
// =============================================================================================

test('"Take off: the motors spin for 0.5 s, then it climbs to 80 cm"; "from the top of a frame or the rail at least 20 cm"', () => {
  const world = createWorld();
  assert.ok(startTakeOff(world.drone));
  let lifted: number | null = null;
  for (let tick = 1; tick <= 600 && world.drone.mode === 'taking-off'; tick++) {
    stepFlight(world, HOLD);
    if (lifted === null && heightOf(world.drone) > 1e-9) lifted = tick;
  }
  // (50 ticks of 0.01 s on the floor, the motors running; it rises from the 51st)
  assert.equal(lifted, Math.round(DRONE.SPIN_UP / DRONE.DT) + 1);
  assert.equal(world.drone.mode, 'flying');
  assert.ok(Math.abs(heightOf(world.drone) - DRONE.TAKEOFF_HEIGHT) <= DRONE.ARRIVED_CM, `${heightOf(world.drone)}`);
  // from window 4's top bar (171.5 cm): at least 20 cm higher than it rested
  const high = airborneWorld({ x: 470, y: 250, height: 190 });
  assert.ok(startLanding(high.drone));
  for (let i = 0; i < 2000 && high.drone.mode !== 'landed'; i++) stepFlight(high, HOLD);
  assert.equal(high.drone.restOn, 'w4-top');
  const rest = heightOf(high.drone);
  assert.ok(startTakeOff(high.drone));
  for (let i = 0; i < 2000 && high.drone.mode === 'taking-off'; i++) stepFlight(high, HOLD);
  assert.ok(heightOf(high.drone) >= rest + DRONE.TAKEOFF_MIN_CLIMB - DRONE.ARRIVED_CM, `${rest} -> ${heightOf(high.drone)}`);
});

test('"Land: it goes straight down at 40 cm/s and stops its motors when it rests on the floor, a frame or the rail"', () => {
  const world = airborneWorld({ x: 380, y: 150, height: 160 });
  assert.ok(startLanding(world.drone));
  for (let i = 0; i < 100; i++) stepFlight(world, HOLD);
  assert.ok(Math.abs(world.drone.vz + DRONE.LANDING_SPEED) < 1e-9, `${world.drone.vz}`);
  for (let i = 0; i < 2000 && world.drone.mode !== 'landed'; i++) stepFlight(world, HOLD);
  // (over the second holder: on the rail - its holder)
  assert.equal(world.drone.restOn, 'holder-2');
  assert.deepEqual([world.drone.vx, world.drone.vy, world.drone.vz], [0, 0, 0]);
});

test('"It also falls from the air of the propellers: within 12 cm, 0 to 25 cm above it, for 0.3 s" - and "the net is closed on all six sides"', () => {
  const top = DRONE.HOLDER_TOP + DRONE.BALL_SEAT + DRONE.BALL_DIAMETER / 2;
  const world = airborneWorld({ x: BALLS[0].x + DRONE.WASH_RADIUS, y: BALLS[0].y, height: top + DRONE.WASH_HEIGHT });
  let fell: number | null = null;
  for (let tick = 1; tick <= 100 && fell === null; tick++) if (stepFlight(world, HOLD).some((e) => e.type === 'ball')) fell = tick;
  assert.equal(fell, Math.round(DRONE.WASH_DWELL / DRONE.DT));
  // full sticks up and to the left for 10 s: the drone stays inside the net
  const free = airborneWorld();
  for (let i = 0; i < 1000; i++) stepFlight(free, wantedFromSticks(free.drone, { throttle: 1, yaw: 0, pitch: -1, roll: -1 }));
  const d = free.drone;
  assert.ok(d.x >= DRONE.DRONE_RADIUS - 1e-9 && d.y >= DRONE.DRONE_RADIUS - 1e-9 && d.z <= DRONE.NET.z - DRONE.DRONE_HEIGHT / 2 + 1e-9, JSON.stringify(d));
});

test('"Stop stops the program: a take-off ends at its height, a flying drone hovers, a landing goes on. Stop does not end the run" - the referee says the same', () => {
  const program = B.program([B.script(B.whenRunStarts(), [B.droneTakeOff(), B.droneFly('forward', 100), B.droneLand()])]);
  // in the air: it hovers
  const flying = createDroneSim({ kind: 'coded', program });
  flying.go();
  tickUntil(flying, (s) => s.world.drone.mode === 'flying' && s.world.command.kind === 'move');
  assert.equal(flying.act('stop'), true);
  flying.step(300);
  assert.equal(flying.status, 'running');
  assert.equal(flying.world.drone.mode, 'flying');
  assert.ok(Math.hypot(flying.world.drone.vx, flying.world.drone.vy, flying.world.drone.vz) < 1e-6);
  // landing: it goes on landing
  const landing = createDroneSim({ kind: 'coded', program });
  landing.go();
  tickUntil(landing, (s) => s.world.drone.mode === 'landing');
  landing.drainEvents();
  assert.equal(landing.act('stop'), true);
  assert.deepEqual(landing.drainEvents().map((e) => (e.type === 'say' ? e.text : '')), [REFEREE_WORDS.pilotStopLanding]);
  tickUntil(landing, (s) => s.world.drone.mode === 'landed', 10);
  assert.equal(landing.status, 'running');
  // taking off: the take-off ends at its height, then the drone hovers there (review C)
  const rising = createDroneSim({ kind: 'coded', program });
  rising.go();
  tickUntil(rising, (s) => s.world.drone.mode === 'taking-off' && heightOf(s.world.drone) > 20);
  rising.drainEvents();
  assert.equal(rising.act('stop'), true);
  assert.deepEqual(rising.drainEvents().map((e) => (e.type === 'say' ? e.text : '')), [REFEREE_WORDS.pilotStopTakingOff]);
  tickUntil(rising, (s) => s.world.drone.mode === 'flying', 10);
  rising.step(300);
  assert.ok(Math.abs(heightOf(rising.world.drone) - DRONE.TAKEOFF_HEIGHT) <= DRONE.ARRIVED_CM, `${heightOf(rising.world.drone)}`);
  assert.equal(rising.status, 'running');
  // the referee's sentences say these three things in the same words
  assert.match(REFEREE_WORDS.pilotStop, /the drone hovers/);
  assert.match(REFEREE_WORDS.pilotStopLanding, /the drone goes on landing/);
  assert.match(REFEREE_WORDS.pilotStopTakingOff, /the take-off ends at its height/);
});

test('"In a coded run, a Land you press is never steering: if the drone then lands on the helipad, the landing scores and the run stays doubled" (review C)', () => {
  // the program ends with the drone over the helipad; the team presses Land
  const sim = createDroneSim({ kind: 'coded', program: B.program([B.script(B.whenRunStarts(), [B.droneTakeOff(), B.droneFly('right', 140)])]) });
  sim.go();
  tickUntil(sim, (s) => s.programEnded, 60);
  assert.ok(sim.drainEvents().some((e) => e.type === 'say' && e.text === REFEREE_WORDS.programEnded));
  assert.equal(sim.act('land'), true);
  tickUntil(sim, (s) => s.status !== 'running', 30);
  assert.deepEqual([sim.status, sim.endReason, sim.doubled, sim.control], ['finished', 'landed', true, 'program']);
  const landing = sim.score().lines.find((line) => line.id === 'landing');
  assert.ok(landing?.ok, 'the landing scored');
  assert.equal(sim.score().total, 2 * (DRONE.POINTS.takeOff + DRONE.POINTS.landing));
});

test('"Restart works only when the drone is not flying. In a coded run that is still doubled, the program starts again from its first block" (review C)', () => {
  const program = B.program([B.script(B.whenRunStarts(), [B.droneTakeOff(), B.droneFly('forward', 60), B.droneLand()])]);
  // in the air: no restart
  const sim = createDroneSim({ kind: 'coded', program });
  sim.go();
  tickUntil(sim, (s) => s.world.drone.mode === 'flying');
  assert.equal(sim.act('restart'), false);
  // landed by the program: the restart takes the drone back to the start pad and the program flies again from take off
  tickUntil(sim, (s) => s.programEnded, 60);
  assert.equal(sim.world.drone.mode, 'landed');
  assert.equal(sim.act('restart'), true);
  assert.deepEqual([sim.programRunning, sim.programEnded, sim.doubled], [true, false, true]);
  tickUntil(sim, (s) => s.world.drone.mode === 'taking-off' || s.world.drone.mode === 'flying', 5);
  // after a takeover the run is a manual run: a restart does not start the program again
  const taken = createDroneSim({ kind: 'coded', program });
  taken.go();
  tickUntil(taken, (s) => s.world.drone.mode === 'flying');
  taken.setSticks({ throttle: 0, yaw: 0, pitch: 0.5, roll: 0 });
  taken.step(1);
  taken.setSticks({ throttle: 0, yaw: 0, pitch: 0, roll: 0 });
  assert.equal(taken.doubled, false);
  assert.ok(taken.act('land'));
  tickUntil(taken, (s) => s.world.drone.mode === 'landed', 10);
  assert.equal(taken.act('restart'), true);
  taken.step(100);
  assert.deepEqual([taken.programRunning, taken.world.drone.mode], [false, 'landed']);
});

// =============================================================================================
// No example; nothing outside; short sentences
// =============================================================================================

const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const asWords = (text: string, flags = 'i'): RegExp => new RegExp(`(?<!\\w)${text.trim().split(/\s+/).map(escape).join('\\s+')}(?!\\w)`, flags);

test('no sentence of the window gives an example of any game away: no title, head, id, level or sentence of a description', () => {
  const markers: Array<[RegExp, string]> = [];
  for (const game of ALL_GAMES) {
    for (const example of game.examples) {
      markers.push([asWords(example.title), `the title of ${example.id}`]);
      const head = example.title.split(':')[0].trim();
      if (head !== example.title && /\s/.test(head)) markers.push([asWords(head, ''), `the head of ${example.id}`]);
      if (example.id.includes('-')) markers.push([new RegExp(`(?<![\\w-])${escape(example.id)}(?![\\w-])`, 'i'), `the id ${example.id}`]);
      for (const sentence of example.description.split(/(?<=[.!?:])\s+/)) {
        const words = sentence.replace(/[.!?:]+$/, '').trim().split(/\s+/);
        if (words.length >= 6) markers.push([new RegExp(words.map(escape).join('\\s+'), 'i'), `a sentence of ${example.id}`]);
      }
    }
    for (const level of game.levels) {
      markers.push([asWords(level.title), `the heading ${level.id} of ${game.game}`]);
      markers.push([asWords(level.id), `the level ${level.id}`]);
      markers.push([new RegExp(escape(level.about)), `the words of the level ${level.id} of ${game.game}`]);
    }
  }
  const found: string[] = [];
  const text = [...ALL, read('./rules.ts')];
  for (const sentence of text) for (const [marker, what] of markers) if (marker.test(sentence)) found.push(`${what}: "${sentence.slice(0, 80)}"`);
  assert.deepEqual(found, []);
});

test('rules.ts reaches nothing outside ui/drone/ and drone/ (not ../SimulatorApp.tsx, not even for a type)', () => {
  const importsOf = (source: string): string[] => [...source.matchAll(/^\s*(?:import|export)\s[^;]*?from\s+'([^']+)'/gm)].map((m) => m[1]);
  const own = importsOf(read('./rules.ts'));
  assert.ok(own.length > 0);
  for (const specifier of own) assert.match(specifier, /^(\.\/[\w-]+|\.\.\/\.\.\/drone\/[\w-]+)$/, specifier);
  // ... and what those reach stays in drone/
  const seen = new Set<string>();
  const walk = (file: string): void => {
    if (seen.has(file)) return;
    seen.add(file);
    for (const specifier of importsOf(read(file))) {
      assert.match(specifier, /^\.\/[\w-]+$/, `${file} imports ${specifier}`);
      walk(`${file.slice(0, file.lastIndexOf('/') + 1)}${specifier.slice(2)}.ts`);
    }
  };
  for (const specifier of own) if (specifier.startsWith('../../drone/')) walk(`${specifier}.ts`);
  assert.deepEqual([...seen].sort(), ['../../drone/field.ts', '../../drone/numbers.ts']);
});

test('short sentences: none longer than 140 characters, no line longer than 230', () => {
  for (const item of ALL) {
    assert.ok(item.length <= 230, `${item.length}: ${item}`);
    for (const sentence of item.split(/(?<=[.!?])\s+/)) assert.ok(sentence.length <= 140, `${sentence.length}: ${sentence}`);
  }
});
