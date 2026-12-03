/**
 * What the "Rules" button of the Drone simulator shows (design 6.12). Two parts, kept clearly apart:
 *
 *   1. DRONE_RULES - the organiser's draft rules of 27 November 2026 in short (one mission, manual
 *      or coded by the team's choice): nothing else. No sentence of it begins with "Here".
 *   2. DRONE_ASSUMPTIONS - "What this simulator assumes": where the rules are open, and every
 *      number the simulator had to choose (lead decisions D1 to D9, design sections 3 and 4).
 *
 * Every number is written from the one table, DRONE (../../drone/numbers.ts), or from the field
 * worked out of it (../../drone/field.ts), or is one of the two constants below (the season and
 * the date of the rules); rules.test.ts checks every number of every sentence.
 *
 * The two small interfaces have the shape of RulesSection and RulesPart of ../SimulatorApp.tsx but
 * are declared here: the drone page must not reach SimulatorApp.tsx, not even through a type. So
 * this file imports nothing outside ui/drone/ and drone/ (and nothing of ui/drone/ either).
 *
 * Plain TypeScript (no DOM, no React), so the tests read it under Node.
 */
import { BALLS, WINDOWS } from '../../drone/field';
import { DRONE } from '../../drone/numbers';

/** One section of the window: its heading and its lines. */
export interface DroneRulesSection {
  title: string;
  items: string[];
}

/** One part of the window, with a heading of its own and one sentence under it. */
export interface DroneRulesPart {
  title: string;
  note?: string;
  sections: DroneRulesSection[];
}

/** The season of the rules. */
export const SEASON = 2027;
/** The date of the organiser's draft rules. */
export const RULES_DATE = '27 November 2026';

/** The name a screen reader gives the text of the window. */
export const DRONE_RULES_TEXT_LABEL = 'The rules of the drone run, and what this simulator assumes';

// ---------------------------------------------------------------------------------------------
// Numbers as the sentences write them
// ---------------------------------------------------------------------------------------------

const P = DRONE.POINTS;
/** A number of points with its sign as the rules print it: −10 (U+2212). */
const signed = (points: number): string => (points < 0 ? `−${-points}` : `${points}`);
/** A share of a full stick: 0.6 -> "60%". */
const percent = (share: number): string => `${Math.round(share * 100)}%`;
/** A small count as a word: "three" red balls, "six" sides. */
const COUNT_WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const inWords = (n: number): string => COUNT_WORDS[n] ?? String(n);
const capitalised = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);
/** "1, 2, 3 and 4", or with "or": "2 or 4". */
const listWith = (words: readonly string[], last: 'and' | 'or'): string =>
  words.length <= 1 ? words.join('') : `${words.slice(0, -1).join(', ')} ${last} ${words[words.length - 1]}`;
const listWithAnd = (words: readonly string[]): string => listWith(words, 'and');
/** The rules' three missions: windows, balls, landing. */
const MISSIONS = 3;

const RED_BALLS = BALLS.filter((ball) => ball.colour === 'red').length;
const BLUE_BALLS = BALLS.length - RED_BALLS;
const RUN_MINUTES = DRONE.RUN_SECONDS / 60;
/** The time of a run that does not end on the helipad, as the score sheet writes it: "3:00". */
const FULL_TIME = `${Math.floor(DRONE.RUN_SECONDS / 60)}:${String(DRONE.RUN_SECONDS % 60).padStart(2, '0')}`;
const NET = DRONE.NET;
const PILOT_BOX_WIDTH = DRONE.PILOT_BOX.x1 - DRONE.PILOT_BOX.x0;
const PILOT_BOX_DEPTH = DRONE.PILOT_BOX.y1 - DRONE.PILOT_BOX.y0;
/** The pilot box stands this far in front of the net (the net's front side is y 0). */
const PILOT_BOX_GAP = -DRONE.PILOT_BOX.y1;
const [BOX_W, BOX_L, BOX_H] = DRONE.RULE_BOX;
const FIRST_WINDOW = WINDOWS[0];
const LAST_WINDOW = WINDOWS[WINDOWS.length - 1];
const WINDOW_NUMBERS = listWithAnd(WINDOWS.map((w) => String(w.n)));
/** The rail stands this far in front of the window row, in front of the windows whose centre is within its length. */
const RAIL_TO_WINDOWS = DRONE.WINDOW_ROW_Y - DRONE.RAIL.y;
const WINDOWS_BEHIND_RAIL = listWithAnd(WINDOWS.filter((w) => w.x >= DRONE.RAIL.x0 && w.x <= DRONE.RAIL.x1).map((w) => String(w.n)));
const HOLDER_GAP = DRONE.HOLDERS_X[1] - DRONE.HOLDERS_X[0];
const BALL_ORDER = DRONE.BALL_COLOURS.join(', ');
const DRONE_WIDTH = 2 * DRONE.DRONE_RADIUS;

// =============================================================================================
// Part 1: the rules in short
// =============================================================================================

export const DRONE_RULES: DroneRulesPart = {
  title: 'Rules',
  note:
    `MakeX Lebanon ${SEASON}, Drone, open to all ages: the draft rules of ${RULES_DATE} in short. ` +
    'The run time, the scoring, the penalties and the ranking are proposals the organiser has not confirmed yet.',
  sections: [
    {
      title: 'The field',
      items: [
        `The flight zone is ${NET.x} × ${NET.y} cm, inside a safety net at least ${NET.z} cm high.`,
        `The start pad is ${DRONE.START_PAD.size} × ${DRONE.START_PAD.size} cm. The helipad is ${DRONE.HELIPAD.size} × ${DRONE.HELIPAD.size} cm, marked with a large H.`,
        `The pilot stands in the pilot box, ${PILOT_BOX_WIDTH} × ${PILOT_BOX_DEPTH} cm, ${PILOT_BOX_GAP} cm in front of the net.`,
      ],
    },
    {
      title: 'The drone',
      items: [
        `With its propeller guards on, the drone fits in a box of ${BOX_W} × ${BOX_L} × ${BOX_H} cm.`,
        'Nothing may be added to the drone to reach the balls.',
      ],
    },
    {
      title: 'Windows and balls',
      items: [
        `${capitalised(inWords(WINDOWS.length))} square windows stand in one row, ${DRONE.WINDOW_ROW_Y} cm from the front net. ` +
          `From window ${FIRST_WINDOW.n} to window ${LAST_WINDOW.n} they get smaller and higher.`,
        ...WINDOWS.map(
          (w) => `Window ${w.n}: opening ${w.opening} × ${w.opening} cm, bottom edge ${w.bottom} cm above the floor.`,
        ),
        `The ball rail stands ${RAIL_TO_WINDOWS} cm in front of windows ${WINDOWS_BEHIND_RAIL}. ` +
          `${capitalised(inWords(BALLS.length))} balls of ${DRONE.BALL_DIAMETER} cm sit on holders ${DRONE.HOLDER_TOP} cm high, ${HOLDER_GAP} cm apart.`,
        `From left to right, as the pilot sees them: ${BALL_ORDER}.`,
      ],
    },
    {
      title: 'Manual run or coded run',
      items: [
        'Before each run you choose: Manual (you fly the drone) or Coded (your program flies it).',
        'In a coded run nobody steers after Go. If somebody steers, the run goes on as a manual run and is not doubled.',
        'Pressing Land or Stop for safety is always allowed.',
        'The score of a coded run is doubled.',
      ],
    },
    {
      title: `The ${inWords(MISSIONS)} missions`,
      items: [
        `Mission 1: fly through windows ${WINDOW_NUMBERS}, in this order. The whole drone must pass through the opening while flying; either direction counts.`,
        'Each window scores once. A window may be skipped, but after a later window has scored it cannot score any more.',
        `Mission 2: make the ${inWords(RED_BALLS)} red balls fall; the ${inWords(BLUE_BALLS)} blue balls must stay on their holders. The balls are counted when the run ends.`,
        'Mission 3: land on the helipad and stop the motors. The run ends when the landing scores.',
      ],
    },
    {
      title: 'Touching and restarts',
      items: [
        'Touching the net, a frame, the rail or a ball costs nothing. A drone on the floor may take off again from where it is.',
        `When the drone is not flying you may restart: it goes back to the start pad and the clock keeps running. Each restart costs ${-P.restart} points.`,
        'Points stay and fallen balls are not put back. In a coded run the program starts again from its first block.',
      ],
    },
    {
      title: 'The run and the score',
      items: [
        `A run lasts ${DRONE.RUN_SECONDS} seconds (${RUN_MINUTES} minutes). It ends when the landing scores, when the time is up or when you say Finished.`,
        `Take-off from the start pad ${P.takeOff} points. Windows ${FIRST_WINDOW.n} to ${LAST_WINDOW.n}: ${listWithAnd(WINDOWS.map((w) => String(w.points)))}. ` +
          `Each red ball ${P.redBall}, each blue ball ${signed(P.blueBall)}.`,
        `Landing on the helipad ${P.landing}. Bonus for all ${inWords(MISSIONS)} missions ${P.bonus}. Each restart ${signed(P.restart)}.`,
        `A manual run scores ${DRONE.MAX_MANUAL} at most; a coded run, doubled, ${DRONE.MAX_CODED}. A run score is never below 0.`,
        `The better of a team's ${inWords(2)} runs counts. With equal points the shorter time is first; a run that does not end on the helipad has a time of ${FULL_TIME}.`,
      ],
    },
  ],
};

// =============================================================================================
// Part 2: what this simulator assumes
// =============================================================================================

export const DRONE_ASSUMPTIONS: DroneRulesPart = {
  title: 'What this simulator assumes',
  note: 'The rules leave these open, or a simulator has to fix them. They are not rules.',
  sections: [
    {
      title: 'The net and the field',
      items: [
        `The net is closed on all ${inWords(6)} sides, roof and floor included: the drone cannot leave it, so that end of a run never happens here.`,
        `The frames are foam bars ${DRONE.FRAME_BAR} cm thick; their sides stand on the floor. The ball rail is a bar ${DRONE.RAIL.strip} cm thick on ${inWords(2)} legs.`,
        `The balls stand ${BALL_ORDER} in every run.`,
      ],
    },
    {
      title: 'The drone',
      items: [
        `The drone is a round shape ${DRONE_WIDTH} cm across and ${DRONE.DRONE_HEIGHT} cm high; its front guards are orange. It never crashes or tips over.`,
        `It flies at most ${DRONE.MAX_SPEED} cm/s forwards, backwards and sideways, ${DRONE.MAX_CLIMB} cm/s up or down, and turns ${DRONE.MAX_YAW_RATE} degrees per second.`,
        `A flight key gives ${percent(DRONE.KEY_SHARE)} of that, and ${inWords(2)} keys at once no more; with Shift ${percent(DRONE.FINE_SHARE)}. ` +
          `The ${inWords(2)} sticks give up to ${percent(1)}.`,
        `Take off: the motors spin for ${DRONE.SPIN_UP} s, then it climbs to ${DRONE.TAKEOFF_HEIGHT} cm above the floor. ` +
          `From the top of a frame or the rail it climbs at least ${DRONE.TAKEOFF_MIN_CLIMB} cm.`,
        `Land: it goes straight down at ${DRONE.LANDING_SPEED} cm/s and stops its motors when it rests on the floor, a frame or the rail.`,
        'There is no wind and no drift: the drone holds its place exactly when nobody moves it.',
      ],
    },
    {
      title: 'Windows',
      items: [
        'A window scores when every part of the drone crosses the frame inside the opening while its motors run. Touching the frame on the way costs nothing.',
        'Passing a window again scores nothing. Flying past, over or under a window scores nothing; the drone may try again.',
      ],
    },
    {
      title: 'Balls',
      items: [
        'A ball falls when the drone touches it.',
        `It also falls from the air of the propellers: the middle of the drone within ${DRONE.WASH_RADIUS} cm of it, its bottom 0 to ${DRONE.WASH_HEIGHT} cm above it, for ${DRONE.WASH_DWELL} s.`,
        'A fallen ball stays down for the rest of the run, also after a restart.',
      ],
    },
    {
      title: 'Landing',
      items: [
        'A landing scores when the drone stands on the floor with its motors stopped and its whole round shape inside the helipad square.',
        // (in a coded run nobody steered, a take-off by the team - T on the ground - is a takeover: lead decisions D4)
        'A drone that lands on a frame or on the rail stays there with its motors stopped: no landing points. ' +
          'Take off again (in a coded run that ends the doubling), or restart.',
        'A drone on the floor with its motors running has not landed: press Land.',
      ],
    },
    {
      title: 'The run',
      items: [
        `Take-off scores ${P.takeOff} the first time the drone lifts off the start pad after Go.`,
        // (lead decisions D9: in a coded run the program starts again from its first block - review C, rules finding 4)
        'Restart works only when the drone is not flying. In a coded run that is still doubled, the program starts again from its first block.',
        'A restart is instant here; on the field, walking into the net and back takes time from the clock.',
        'When the program of a coded run ends, the run goes on until a landing on the helipad scores, the time is up or you press Finished.',
        // (while the program flies the drone the sticks are not on the screen: a flight key or T is how somebody steers)
        'In a coded run, a flight key, or T on the ground, stops the program. The run then goes on as a manual run and is not doubled.',
        'Land, Stop and Restart keep the doubling; T while the drone flies does nothing. On a touch screen the sticks show only when you fly by hand.',
        // (lead decisions D4: Land never costs the doubling - question 4 of the README asks the organiser)
        'In a coded run, a Land you press is never steering: if the drone then lands on the helipad, the landing scores and the run stays doubled.',
        // (true in every state: the referee's four Stop sentences, ../../drone/referee.ts)
        'Stop stops the program: a take-off ends at its height, a flying drone hovers, a landing goes on. Stop does not end the run; Finished ends it.',
        `When the ${RUN_MINUTES} minutes are over the run ends at once, wherever the drone is.`,
        `A manual run plays at normal speed. A coded run may also play ${listWith(DRONE.CODED_SPEEDS.filter((n) => n !== 1).map(String), 'or')} times faster; the clock goes faster too.`,
      ],
    },
    {
      title: 'The view',
      items: [
        `The pilot view is the eye of a pilot in the middle of the pilot box, ${DRONE.PILOT_EYE.z} cm above the floor.`,
        'The chase view, behind the drone, is for practice: in a real manual run the pilot must see the drone directly.',
        'The small map shows the field from above, with the drone and the way its front points.',
        // (the depth aids, lead decisions D1: FRAME_COLOURS of ./view3d.ts, the looks of ../../drone/referee.ts windowLooks)
        'A window turns amber while the whole flying drone is inside its opening, green once it has scored, grey when it can no longer score.',
        `The gauge at the left edge shows the height of the drone in cm, beside the openings of windows ${FIRST_WINDOW.n} to ${LAST_WINDOW.n} and the line of the balls.`,
      ],
    },
    {
      title: 'Not in this simulator',
      items: [
        'Batteries, the minute to get ready, the check of the drone, safety glasses and the people in the pilot box.',
        'The second run and the ranking between teams: each run here is one run.',
        'The referee stopping a run for safety, and a window or the rail that falls and is put back: here the frames and the rail never move.',
      ],
    },
  ],
};
