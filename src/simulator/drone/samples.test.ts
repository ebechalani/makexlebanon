/**
 * The examples of the Drone simulator (samples.ts): six block programs, run for real (design 8.4):
 *
 *   block program (builder)  ->  the shared interpreter  ->  the drone's robot  ->  the flight model  ->  the referee
 *
 *   - THE LIST: six examples, three starters, two intermediate, one advanced; ids of their own
 *     ("drone-"), different from every id of every other game, from the class names of the screen
 *     and from its storage keys;
 *   - THE RUNS, AS MEASURED (./play.ts, the same run as the screen's, Finished 1 s after the
 *     program has ended and the drone stands still): 20, 60, 80, 110, 120 and 300 points of 300,
 *     doubled; the end and its time to the hundredth; the windows in the order they scored, with
 *     their times; the balls; every sentence of the referee, with its time; no bump, no give-up,
 *     no warning;
 *   - THE PATHS: how close the drone comes to a frame, the rail or a holder (never closer than
 *     15.85 cm), and to a blue ball at the height of the air rule (never closer than 30 cm);
 *     where it lands;
 *   - THE DESCRIPTIONS: every number in them is a measured one (a time as the score sheet writes
 *     it, the hundredths cut off), and every try they suggest does what they say;
 *   - THE PROGRAMS: only blocks of the drone's palette, one script under "when the run starts",
 *     the notes the design asks for, numbers taken from the field;
 *   - the block editor loads them, and what it saves flies the same run;
 *   - the privacy counts of ../members/members.test.ts, and the sentences the client guard looks
 *     for;
 *   - they stay on the server.
 *
 * Times are raw floats (tick x 0.01: 21.490000000000002), so they are compared with toFixed(2) or
 * with clock(), never as floats.
 */
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { BLOCKS, BUILTIN_BLOCK_TYPES } from '../blocks/catalog';
import { createEditor, type BlocklyApi } from '../blocks/register';
import { paletteBlockTypes } from '../blocks/toolbox';
import type { BlockJson, ProgramJson } from '../core/types';
import { ALL_GAMES } from '../members/all-examples';
import { foreignBlocks, hasRunnableScript, isProgramJson } from '../ui/program-file';
import { storageKey } from '../ui/storage';
import { supportsBlock } from '../vm';
import * as B from '../vm/builder';
import { BALLS, OBSTACLES, START_POSE, WINDOWS, onHelipad, type Box } from './field';
import { IO_WORDS } from './io';
import { DRONE, DRONE_GAME_ID } from './numbers';
import { playProgram, type PlayResult } from './play';
import { REFEREE_WORDS, clock } from './referee';
import { EXAMPLE_LEVELS, SAMPLE_CATALOG, exampleCard } from './sample-catalog';
import * as Samples from './samples';
import { SAMPLE_PROGRAMS, getSampleProgram, type SampleProgram } from './samples';
import { createDroneSim, type DroneEndReason } from './sim';

/** The folder of this file. */
const HERE = path.dirname(fileURLToPath(import.meta.url));

function sample(id: string): SampleProgram {
  const s = getSampleProgram(id);
  assert.ok(s, id);
  return s;
}

/** Every block of a program: the script and everything inside it (the bubbles too). */
function blocksOf(blocks: ProgramJson): BlockJson[] {
  const out: BlockJson[] = [];
  const visit = (block: BlockJson | undefined): void => {
    if (!block) return;
    out.push(block);
    for (const slot of Object.values(block.inputs ?? {})) {
      visit(slot.shadow);
      visit(slot.block);
    }
    visit(block.next?.block);
  };
  (blocks.blocks?.blocks ?? []).forEach(visit);
  return out;
}

/** The note on a block (its "?" icon), or ''. */
const noteOf = (block: BlockJson): string => (block.icons as { comment?: { text?: string } } | undefined)?.comment?.text ?? '';

/** The notes a student reads on the blocks of a program, in order. */
const notesOf = (blocks: ProgramJson): string[] => blocksOf(blocks).map(noteOf).filter((text) => text !== '');

/** The blocks under the hat, in order (the bubbles left out): "drone_fly forward 200" ... */
function stackOf(blocks: ProgramJson): string[] {
  return blocksOf(blocks)
    .filter((block) => block.type !== 'math_number')
    .map((block) => [block.type, block.fields?.DIRECTION, block.inputs?.DISTANCE?.shadow?.fields?.NUM ?? block.inputs?.ANGLE?.shadow?.fields?.NUM ?? block.inputs?.SPEED?.shadow?.fields?.NUM].filter((part) => part !== undefined).join(' '));
}

/** A copy of a program in which `change` has changed something (what a "Try ..." of a description asks for). */
function changed(blocks: ProgramJson, change: (all: BlockJson[]) => void): ProgramJson {
  const copy = JSON.parse(JSON.stringify(blocks)) as ProgramJson;
  change(blocksOf(copy));
  return copy;
}

/** A program of these blocks under "when the run starts". */
const prog = (...blocks: B.BlockNode[]): ProgramJson => B.program([B.script(B.whenRunStarts(), blocks)]);

/** A run of a program as design 8.4 plays it: "Finished" 1 s after the program has ended and the drone stands still. */
const run = (blocks: ProgramJson): PlayResult => playProgram(blocks, { finishAfterProgram: 1 });

/** A time as the score sheet and the referee write it, without the minutes: 18.56 -> "18.5" (the hundredths cut off). */
function sheetSeconds(seconds: number): string {
  const tenths = Math.floor(seconds * 10 + 1e-6);
  const written = `${Math.floor(tenths / 10)}.${tenths % 10}`;
  assert.equal(clock(seconds), `0:${written.padStart(4, '0')}`, 'the same digits as clock()');
  return written;
}

/** The windows of a run in the order they scored: "1 at 6.36". */
const windowsOf = (r: PlayResult): string[] => r.windows.map((w) => `${w.n} at ${w.time.toFixed(2)}`);

/** The points of every line of the score sheet, by its id. */
const pointsOf = (r: PlayResult): Record<string, number> => Object.fromEntries(r.score.lines.map((line) => [line.id, line.points]));

// =============================================================================================
// The list
// =============================================================================================

/** The class names of the drone's screen (design 8.1): no id may be one of them. */
const SCREEN_CLASSES = [
  'drone-app',
  'drone-screen',
  'drone-left',
  'drone-options',
  'drone-flight',
  'drone-buttons',
  'drone-stage',
  'drone-banner',
  'drone-pad-left',
  'drone-pad-right',
  'drone-pad',
  'drone-knob',
  'drone-keys',
  'drone-sections',
  'drone-program',
  'drone-chip',
  'drone-gauge',
  'drone-inset',
];

describe('the list of the examples', () => {
  test('six examples - three starters, two intermediate, one advanced - with ids of their own, in the order of the catalog', () => {
    assert.deepEqual(
      SAMPLE_CATALOG.map((card) => `${card.id} ${card.level}`),
      [
        'drone-first-hop starter',
        'drone-hop-helipad starter',
        'drone-window-one starter',
        'drone-two-windows intermediate',
        'drone-red-hover intermediate',
        'drone-every-window advanced',
      ],
    );
    assert.deepEqual(
      SAMPLE_PROGRAMS.map((s) => s.id),
      SAMPLE_CATALOG.map((card) => card.id),
      'samples.ts has a program for every card, in the same order',
    );
    for (const s of SAMPLE_PROGRAMS) {
      assert.deepEqual({ id: s.id, title: s.title, level: s.level }, exampleCard(s.id), 'title and level come from the catalog');
      assert.equal(getSampleProgram(s.id), s);
      assert.deepEqual(Object.keys(s).sort(), ['description', 'id', 'level', 'program', 'title']);
    }
    assert.equal(getSampleProgram('logi-ligne-croix'), undefined, 'an example of another game is no example here');
    assert.throws(() => exampleCard('drone-loop'), /not on the list/);
  });

  test('the titles and the headings are those of the design (8.1): no colon, no level word, none inside another', () => {
    assert.deepEqual(
      SAMPLE_CATALOG.map((card) => card.title),
      ['First hop off the start pad', 'Hop over to the helipad', 'Through window 1 and back', 'Two windows and a landing', 'Hover over each red ball', 'Every window, every red ball'],
    );
    assert.deepEqual(
      EXAMPLE_LEVELS.map((level) => [level.id, level.title, level.about]),
      [
        ['starter', 'Starter', 'take off, land, one window'],
        ['intermediate', 'Intermediate', 'two windows, three red balls'],
        ['advanced', 'Advanced', 'every mission and the bonus'],
      ],
    );
    for (const card of SAMPLE_CATALOG) {
      assert.ok(!card.title.includes(':'), `${card.title}: no "head" before a colon`);
      assert.ok(!/starter|intermediate|advanced/i.test(card.title), card.title);
      assert.ok(card.title.length >= 4 && card.title.length <= 40, card.title);
      for (const other of SAMPLE_CATALOG) if (other !== card) assert.ok(!other.title.toLowerCase().includes(card.title.toLowerCase()), `${card.title} in ${other.title}`);
    }
  });

  test('every id starts with "drone-", is no class name of the screen and no storage key; no id, title or words after a heading is used by another game', () => {
    const others = ALL_GAMES.filter((game) => game.game !== DRONE_GAME_ID);
    assert.equal(others.length, ALL_GAMES.length - 1, 'the Drone is on the server list');
    assert.ok(ALL_GAMES.some((game) => game.game === DRONE_GAME_ID && game.examples.length === SAMPLE_PROGRAMS.length));
    const otherExamples = others.flatMap((game) => game.examples);
    assert.equal(otherExamples.length, 49, 'the forty-nine examples of the eight other games');
    const ids = new Set<string>();
    const titles = new Set<string>();
    for (const card of [...otherExamples, ...SAMPLE_CATALOG]) {
      assert.ok(!ids.has(card.id), `the id ${card.id} is used twice`);
      assert.ok(!titles.has(card.title.toLowerCase()), `the title "${card.title}" is used twice`);
      ids.add(card.id);
      titles.add(card.title.toLowerCase());
    }
    const keys = ['workspace', 'settings', 'member-code'].map((name) => storageKey(DRONE_GAME_ID, name));
    for (const card of SAMPLE_CATALOG) {
      assert.match(card.id, /^drone-[a-z0-9]+(-[a-z0-9]+)*$/, card.id);
      assert.ok(!SCREEN_CLASSES.includes(card.id), `${card.id} is a class name of the screen`);
      assert.ok(!keys.some((key) => key.includes(card.id)), `${card.id} in a storage key`);
    }
    for (const card of otherExamples) assert.ok(!card.id.startsWith('drone-'), card.id);
    const otherAbouts = new Set(others.flatMap((game) => game.levels.map((level) => level.about)));
    for (const level of EXAMPLE_LEVELS) assert.ok(!otherAbouts.has(level.about), level.about);
    // (the level ids and headings are the ones every English game uses)
    for (const game of others.filter((other) => other.levels[0].title === 'Starter')) {
      assert.deepEqual(
        game.levels.map((level) => [level.id, level.title]),
        EXAMPLE_LEVELS.map((level) => [level.id, level.title]),
        game.game,
      );
    }
  });
});

// =============================================================================================
// The runs, as measured
// =============================================================================================

interface Expected {
  end: DroneEndReason;
  /** run seconds at the end, to the hundredth */
  time: string;
  /** the lines of the score sheet before the doubling, and the total */
  subtotal: number;
  total: number;
  /** the windows in the order they scored */
  windows: string[];
  red: number;
  blue: number;
  /** what the referee says, in order, with the run time of each sentence */
  said: string[];
}

const C = REFEREE_WORDS;
/** A sentence of the referee at a moment of the run. */
const at = (time: string, sentence: string): string => `${time} ${sentence}`;

/** What each example does, measured (design 8.2: WP2 measured the same numbers). */
const RESULTS: Record<string, Expected> = {
  'drone-first-hop': {
    end: 'finished',
    time: '12.97',
    subtotal: 10,
    total: 20,
    windows: [],
    red: 0,
    blue: 0,
    said: [
      at('0.00', C.go('coded')),
      at('0.62', C.takeOff(0.62)),
      at('11.96', C.landedFloor(true)),
      at('11.97', C.programEnded),
      at('12.97', C.endFinished(12.97)),
      at('12.97', C.doubledTotal(10, 20)),
    ],
  },
  'drone-hop-helipad': {
    end: 'landed',
    time: '8.80',
    subtotal: 30,
    total: 60,
    windows: [],
    red: 0,
    blue: 0,
    said: [at('0.00', C.go('coded')), at('0.62', C.takeOff(0.62)), at('8.80', C.landedHelipad(8.8)), at('8.80', C.doubledTotal(30, 60))],
  },
  'drone-window-one': {
    end: 'landed',
    time: '18.56',
    subtotal: 40,
    total: 80,
    windows: ['1 at 6.36'],
    red: 0,
    blue: 0,
    said: [
      at('0.00', C.go('coded')),
      at('0.62', C.takeOff(0.62)),
      at('6.36', C.windowPassed(1, 10)),
      at('9.25', C.windowAgain(1)),
      at('18.56', C.landedHelipad(18.56)),
      at('18.56', C.doubledTotal(40, 80)),
    ],
  },
  'drone-two-windows': {
    end: 'landed',
    time: '19.44',
    subtotal: 55,
    total: 110,
    windows: ['1 at 6.36', '2 at 12.52'],
    red: 0,
    blue: 0,
    said: [
      at('0.00', C.go('coded')),
      at('0.62', C.takeOff(0.62)),
      at('6.36', C.windowPassed(1, 10)),
      at('12.52', C.windowPassed(2, 15)),
      at('19.44', C.landedHelipad(19.44)),
      at('19.44', C.doubledTotal(55, 110)),
    ],
  },
  'drone-red-hover': {
    end: 'landed',
    time: '34.00',
    subtotal: 60,
    total: 120,
    windows: [],
    red: 3,
    blue: 0,
    said: [
      at('0.00', C.go('coded')),
      at('0.62', C.takeOff(0.62)),
      at('11.46', C.redFell(1)),
      at('17.30', C.redFell(2)),
      at('23.14', C.redFell(3)),
      at('34.00', C.landedHelipad(34)),
      at('34.00', C.doubledTotal(60, 120)),
    ],
  },
  'drone-every-window': {
    end: 'landed',
    time: '42.27',
    subtotal: 150,
    total: 300,
    windows: ['1 at 4.86', '2 at 10.40', '3 at 16.25', '4 at 22.10'],
    red: 3,
    blue: 0,
    said: [
      at('0.00', C.go('coded')),
      at('0.62', C.takeOff(0.62)),
      at('4.86', C.windowPassed(1, 10)),
      at('10.40', C.windowPassed(2, 15)),
      at('16.25', C.windowPassed(3, 20)),
      at('22.10', C.windowPassed(4, 25)),
      at('25.70', C.redFell(1)),
      at('30.24', C.redFell(2)),
      at('34.82', C.redFell(3)),
      at('42.27', C.landedHelipad(42.27)),
      at('42.27', C.bonus),
      at('42.27', C.doubledTotal(150, 300)),
    ],
  },
};

/** What a run looks like tick by tick: its sentences with their times, the balls, and how close the drone comes to things. */
interface Watched {
  said: string[];
  /** the balls that fell: "350 red air at 11.46" */
  falls: string[];
  /** the box of the field the drone comes closest to, and how close (cm, the gap between the drone and the box) */
  closest: { what: string; cm: number };
  /** the closest the drone's middle comes to a blue ball, seen from above, while its underside is no higher than the air rule reaches (Infinity: never) */
  blue: number;
  /** where the drone ends */
  end: { x: number; y: number; height: number; landed: boolean };
}

/** The gap between the drone (an upright cylinder 18 cm across and 5 cm high, centred at x, y, z) and a box; 0 or less: they touch. */
function gap(box: Box, x: number, y: number, z: number): number {
  const half = DRONE.DRONE_HEIGHT / 2;
  const across = Math.hypot(Math.max(box.x0 - x, 0, x - box.x1), Math.max(box.y0 - y, 0, y - box.y1)) - DRONE.DRONE_RADIUS;
  const up = Math.max(box.z0 - (z + half), z - half - box.z1);
  return across > 0 && up > 0 ? Math.hypot(across, up) : Math.max(across, up);
}

/** The same run as `r` (playProgram), played again tick by tick and watched. */
function watch(blocks: ProgramJson, r: PlayResult): Watched {
  const sim = createDroneSim({ kind: 'coded', program: blocks });
  sim.go();
  const said: string[] = [];
  const drain = (): void => {
    for (const event of sim.drainEvents()) if (event.type === 'say') said.push(at(event.time.toFixed(2), event.text));
  };
  let closest = { what: '', cm: Infinity };
  let blue = Infinity;
  const ballTop = DRONE.HOLDER_TOP + DRONE.BALL_SEAT + DRONE.BALL_DIAMETER / 2;
  while (sim.status === 'running' && sim.world.tick < r.ticks) {
    sim.step(1);
    drain();
    const d = sim.world.drone;
    if (d.mode === 'landed') continue;
    for (const box of OBSTACLES) {
      const cm = gap(box, d.x, d.y, d.z);
      // (two boxes at the same gap: the first by name, whatever the order of OBSTACLES - the rail's left leg and its strip are both 88.61 cm from drone-hop-helipad)
      if (cm < closest.cm - 1e-9 || (cm <= closest.cm + 1e-9 && box.what < closest.what)) closest = { what: box.what, cm: Math.min(cm, closest.cm) };
    }
    if (d.z - DRONE.DRONE_HEIGHT / 2 <= ballTop + DRONE.WASH_HEIGHT) {
      for (const ball of BALLS) if (ball.colour === 'blue') blue = Math.min(blue, Math.hypot(d.x - ball.x, d.y - ball.y));
    }
  }
  if (r.endReason === 'finished') assert.ok(sim.act('finish'));
  drain();
  assert.equal(sim.endReason, r.endReason, 'the watched run is the same run');
  assert.equal(sim.score().total, r.score.total, 'the watched run is the same run');
  const falls = sim.world.balls.flatMap((ball, i) => (ball.fallen ? [`${BALLS[i].x} ${BALLS[i].colour} ${ball.why} at ${ball.time?.toFixed(2)}`] : []));
  const d = sim.world.drone;
  return { said, falls, closest, blue, end: { x: d.x, y: d.y, height: d.z - DRONE.DRONE_HEIGHT / 2, landed: d.mode === 'landed' } };
}

/** Every example played once (the tests below read these runs). */
const PLAYED = new Map(SAMPLE_PROGRAMS.map((s) => [s.id, run(s.program)]));
const played = (id: string): PlayResult => {
  const r = PLAYED.get(id);
  assert.ok(r, id);
  return r;
};

describe('the runs, as measured: 20, 60, 80, 110, 120 and 300 points of 300, doubled', () => {
  for (const s of SAMPLE_PROGRAMS) {
    const e = RESULTS[s.id];
    test(`${s.id}: ${e.subtotal} points, doubled ${e.total}; it ends "${e.end}" at ${e.time} s; windows ${e.windows.join(', ') || 'none'}; ${e.red} red and ${e.blue} blue down; no bump, give-up or warning`, () => {
      const r = played(s.id);
      assert.equal(r.score.total, e.total, s.id);
      assert.equal(r.score.max, DRONE.MAX_CODED, `${s.id}: of 300`);
      assert.equal(r.doubled, true, `${s.id}: nobody steered`);
      assert.equal(r.endReason, e.end, s.id);
      assert.equal(r.time.toFixed(2), e.time, s.id);
      assert.equal(r.ticks, Math.round(Number(e.time) / DRONE.DT), s.id);
      // the time of the score: the landing's, or 3:00 for a run that does not end on the helipad (rules §12)
      assert.equal(r.score.time?.toFixed(2), e.end === 'landed' ? e.time : DRONE.RUN_SECONDS.toFixed(2), s.id);
      assert.equal(r.landedOnHelipad, e.end === 'landed', s.id);
      assert.equal(r.score.complete, e.total === DRONE.MAX_CODED, s.id);
      assert.deepEqual(windowsOf(r), e.windows, `${s.id}: the windows in the order they scored`);
      assert.deepEqual([r.red, r.blue], [e.red, e.blue], `${s.id}: red and blue balls down`);
      assert.equal(r.restarts, 0, s.id);
      // the doubling line holds the lines above it
      assert.equal(pointsOf(r).doubled, e.subtotal, s.id);
      assert.equal(e.total, 2 * e.subtotal);
      // no bump, no give-up, no warning ("warn: ...", "event: Bumped into ..."): the console has no line at all
      const consoleLines: readonly string[] = r.logs;
      assert.ok(!consoleLines.some((line) => /^(warn|event|error):/.test(line) || line.includes(IO_WORDS.gaveUp)), `${s.id}: ${consoleLines.join(' | ')}`);
      assert.deepEqual(r.logs, [], `${s.id}: the console`);
      // every sentence of the referee, in order, with its time
      const w = watch(s.program, r);
      assert.deepEqual(w.said, e.said, `${s.id}: what the referee says, when`);
      assert.deepEqual(r.said, e.said.map((line) => line.slice(line.indexOf(' ') + 1)), `${s.id}: the same sentences in the result of play.ts`);
    });
  }

  test('the score sheets, line by line', () => {
    const lines = (taken: number, windows: number[], red: number, landing: number, bonus: number): Record<string, number> => ({
      'take-off': taken,
      'window-1': windows[0],
      'window-2': windows[1],
      'window-3': windows[2],
      'window-4': windows[3],
      'red-balls': red,
      landing,
      bonus,
      'blue-balls': 0,
      restarts: 0,
      doubled: taken + windows.reduce((a, b) => a + b, 0) + red + landing + bonus,
    });
    const P = DRONE.POINTS;
    const W = WINDOWS.map((spec) => spec.points);
    assert.deepEqual(pointsOf(played('drone-first-hop')), lines(P.takeOff, [0, 0, 0, 0], 0, 0, 0));
    assert.deepEqual(pointsOf(played('drone-hop-helipad')), lines(P.takeOff, [0, 0, 0, 0], 0, P.landing, 0));
    assert.deepEqual(pointsOf(played('drone-window-one')), lines(P.takeOff, [W[0], 0, 0, 0], 0, P.landing, 0));
    assert.deepEqual(pointsOf(played('drone-two-windows')), lines(P.takeOff, [W[0], W[1], 0, 0], 0, P.landing, 0));
    assert.deepEqual(pointsOf(played('drone-red-hover')), lines(P.takeOff, [0, 0, 0, 0], 3 * P.redBall, P.landing, 0));
    assert.deepEqual(pointsOf(played('drone-every-window')), lines(P.takeOff, W, 3 * P.redBall, P.landing, P.bonus));
    // (the two penalty lines give 0, not -0)
    for (const r of PLAYED.values()) for (const id of ['blue-balls', 'restarts']) assert.ok(Object.is(pointsOf(r)[id], 0));
  });

  test('drone-two-windows is the rules\' second worked example: take-off 10, windows 1 and 2, landing 20 - 55, doubled 110', () => {
    const r = played('drone-two-windows');
    assert.equal(RESULTS['drone-two-windows'].subtotal, DRONE.POINTS.takeOff + WINDOWS[0].points + WINDOWS[1].points + DRONE.POINTS.landing);
    assert.equal(r.score.total, 110);
    // the same blocks as the worked example of design 5.9, block for block
    assert.deepEqual(stackOf(sample('drone-two-windows').program), [
      'drone_when_start',
      'drone_take_off',
      'drone_fly forward 200',
      'drone_fly right 120',
      'drone_fly back 200',
      'drone_fly right 20',
      'drone_land',
    ]);
  });

  test('every example is a run of its own: the ladder of the lead (D5) - take off and land, the helipad, window 1, windows 1 and 2, the red balls, everything', () => {
    assert.deepEqual(
      SAMPLE_PROGRAMS.map((s) => played(s.id).score.total),
      [20, 60, 80, 110, 120, 300],
    );
    // nothing waits for the clock: the slowest ends after 42.27 s of the 180
    for (const r of PLAYED.values()) assert.ok(r.time < 60, r.time.toFixed(2));
  });
});

// =============================================================================================
// The paths
// =============================================================================================

describe('the paths: clear of every bar, holder and the rail; never in the air of a blue ball; down where they should', () => {
  /** The closest each example comes to a box of the field (the gap between the drone and the box, cm), and to a blue ball at the height of the air rule. */
  const CLEAR: Record<string, { closest: [string, string]; blue: string }> = {
    'drone-first-hop': { closest: ['w1-bottom', '137.75'], blue: '274.6' },
    'drone-hop-helipad': { closest: ['rail-leg-left', '88.61'], blue: '139.3' },
    'drone-window-one': { closest: ['w1-top', '20.00'], blue: '139.3' },
    'drone-two-windows': { closest: ['w1-top', '20.00'], blue: '139.3' },
    'drone-red-hover': { closest: ['holder-3', '19.99'], blue: '30.0' },
    'drone-every-window': { closest: ['w4-left', '15.85'], blue: '30.0' },
  };
  /** The red balls that fall, by the air of the propellers, and when. */
  const FALLS: Record<string, string[]> = {
    'drone-red-hover': ['350 red air at 11.46', '410 red air at 17.30', '470 red air at 23.14'],
    'drone-every-window': ['350 red air at 34.82', '410 red air at 30.24', '470 red air at 25.70'],
  };

  for (const s of SAMPLE_PROGRAMS) {
    const c = CLEAR[s.id];
    test(`${s.id}: never closer than ${c.closest[1]} cm to a bar, a holder or the rail (${c.closest[0]}); its middle never within ${c.blue} cm of a blue ball at the height of the balls`, () => {
      const w = watch(s.program, played(s.id));
      assert.deepEqual([w.closest.what, w.closest.cm.toFixed(2)], c.closest, s.id);
      assert.ok(w.closest.cm >= 15, `${s.id}: at least 15 cm from everything`);
      assert.equal(w.blue.toFixed(1), c.blue, s.id);
      // (30 cm, the distance between two balls: 2.5 times the reach of the air rule; 29.9987 cm at the closest, the drone still settling)
      assert.ok(w.blue > 29.99 && w.blue > 2.5 * DRONE.WASH_RADIUS - 0.01, `${s.id}: ${w.blue} cm from a blue ball`);
      assert.deepEqual(w.falls, FALLS[s.id] ?? [], `${s.id}: the balls that fall`);
      // it lands where it should, on its middle: the helipad, or back on the start pad
      assert.ok(w.end.landed, s.id);
      const pad = s.id === 'drone-first-hop' ? START_POSE : DRONE.HELIPAD;
      assert.ok(Math.hypot(w.end.x - pad.x, w.end.y - pad.y) < 0.01, `${s.id}: ${w.end.x.toFixed(3)}, ${w.end.y.toFixed(3)}`);
      assert.equal(onHelipad(w.end.x, w.end.y), s.id !== 'drone-first-hop', s.id);
    });
  }

  test('the windows are flown through near their middle, with the drone\'s underside at 80, 90, 115 and 140 cm - inside each window\'s room', () => {
    // where the drone may be to fit window n (design 3): |x - cx| <= opening/2 - 9 and bottom <= height <= top - 5
    const heights = [80, 90, 115, 140];
    WINDOWS.forEach((spec, i) => {
      assert.ok(heights[i] >= spec.bottom && heights[i] <= spec.top - DRONE.DRONE_HEIGHT, `window ${spec.n}: ${heights[i]}`);
      // the margins: 20 cm or more above and below in windows 1 to 3; in window 4, 25 cm below and 20 cm above
      assert.ok(Math.min(heights[i] - spec.bottom, spec.top - DRONE.DRONE_HEIGHT - heights[i]) >= 20, `window ${spec.n}`);
    });
    // the take-off height and the climbs of the advanced example make those heights
    const climbs = stackOf(sample('drone-every-window').program).filter((block) => /^drone_fly (up|down)/.test(block));
    assert.deepEqual(climbs, ['drone_fly up 10', 'drone_fly up 25', 'drone_fly up 25', 'drone_fly down 25']);
    assert.deepEqual([DRONE.TAKEOFF_HEIGHT, DRONE.TAKEOFF_HEIGHT + 10, DRONE.TAKEOFF_HEIGHT + 35, DRONE.TAKEOFF_HEIGHT + 60], heights);
  });
});

// =============================================================================================
// The descriptions
// =============================================================================================

/** Every number written in a text, in order ("8.8", "140" ...). */
const numbersIn = (text: string): string[] => text.match(/\d+(?:\.\d+)?/g) ?? [];

describe('the descriptions', () => {
  test('every number of a description is a measured one, a number of its blocks or of the field - in the order the text gives them', () => {
    const r = (id: string): PlayResult => played(id);
    const sub = (id: string): number => RESULTS[id].subtotal;
    const S = Samples;
    const expected: Record<string, Array<number | string>> = {
      // the take-off 10, doubled 20
      'drone-first-hop': [DRONE.POINTS.takeOff, r('drone-first-hop').score.total],
      // fly right 140 (twice), 30 doubled 60 at 8.8 s; the tries 120, 160 (instead of 140) and 100
      'drone-hop-helipad': [S.TO_THE_HELIPAD_CM, DRONE.HELIPAD.x - DRONE.START_PAD.x, sub('drone-hop-helipad'), r('drone-hop-helipad').score.total, sheetSeconds(r('drone-hop-helipad').time), 120, 160, S.TO_THE_HELIPAD_CM, 100],
      // forward 200 through window 1, 40 doubled 80 in 18.5 s; 80 cm fits windows 1 and 2; the try: the take-off and window 1, 20 doubled 40
      'drone-window-one': [S.THROUGH_THE_ROW_CM, 1, 1, sub('drone-window-one'), r('drone-window-one').score.total, sheetSeconds(r('drone-window-one').time), DRONE.TAKEOFF_HEIGHT, 1, 2, 1, DRONE.POINTS.takeOff + WINDOWS[0].points, 2 * (DRONE.POINTS.takeOff + WINDOWS[0].points)],
      // window 1, 120 to the right, window 2, 20 more; windows 1 and 2; 55 doubled 110 in 19.4 s; the try: window 3 - fly right 120, up 35, forward 200
      'drone-two-windows': [1, S.WINDOW_TO_WINDOW_CM, 2, S.WINDOW_2_TO_HELIPAD_CM, 1, 2, sub('drone-two-windows'), r('drone-two-windows').score.total, sheetSeconds(r('drone-two-windows').time), 3, S.WINDOW_TO_WINDOW_CM, S.OVER_THE_BALLS_CM, S.THROUGH_THE_ROW_CM],
      // a climb of 35; 60 doubled 120 in 34.0 s; the try: 60 instead of 35
      'drone-red-hover': [S.OVER_THE_BALLS_CM, sub('drone-red-hover'), r('drone-red-hover').score.total, sheetSeconds(r('drone-red-hover').time), 60, S.OVER_THE_BALLS_CM],
      // at 100 cm/s; 150 doubled 300 in 42.2 s; the try: 50 cm/s (the speed at Go), 300 in 51.3 s (measured below)
      'drone-every-window': [S.FULL_SPEED, sub('drone-every-window'), r('drone-every-window').score.total, sheetSeconds(r('drone-every-window').time), DRONE.MOVE_SPEED, 300, '51.3'],
    };
    for (const s of SAMPLE_PROGRAMS) assert.deepEqual(numbersIn(s.description), expected[s.id].map(String), s.id);
    // the times, as the score sheet writes them: 8.8, 18.5, 19.4, 34.0 and 42.2 seconds (the hundredths cut off: 18.56 is 0:18.5)
    assert.deepEqual(
      ['drone-hop-helipad', 'drone-window-one', 'drone-two-windows', 'drone-red-hover', 'drone-every-window'].map((id) => clock(played(id).time)),
      ['0:08.8', '0:18.5', '0:19.4', '0:34.0', '0:42.2'],
    );
    for (const id of ['drone-hop-helipad', 'drone-window-one', 'drone-two-windows', 'drone-red-hover', 'drone-every-window']) {
      assert.match(sample(id).description, new RegExp(` ${sheetSeconds(played(id).time).replace('.', '\\.')} seconds\\.`), id);
    }
  });

  test('every description is one paragraph of short sentences: what the blocks do, what they score, and a try', () => {
    for (const s of SAMPLE_PROGRAMS) {
      assert.ok(s.description.length >= 250 && s.description.length <= 500, `${s.id}: ${s.description.length} characters`);
      assert.ok(!/\s{2,}|\n/.test(s.description), `${s.id}: one paragraph, single blanks`);
      assert.match(s.description, /\.$/, `${s.id} ends with a full sentence`);
      assert.match(s.description, /\bpoints\b/, `${s.id} says what it scores`);
      assert.match(s.description, /(^|\. )Try /, `${s.id} says what to try`);
      assert.ok(!/"| |…|\t/.test(s.description), `${s.id}: plain text`);
      for (const sentence of s.description.split(/(?<=[.?!])\s+/)) assert.ok(sentence.length <= 160, `${s.id}: "${sentence.slice(0, 50)}..." (${sentence.length})`);
      // the score it promises is the measured one, doubled
      assert.match(s.description, new RegExp(`doubled to ${played(s.id).score.total}\\b`), s.id);
    }
  });

  test('no description or note holds a title, a level word, the words after a heading or a sentence the drone or the referee says', () => {
    const titles = SAMPLE_CATALOG.map((card) => card.title.toLowerCase());
    const abouts = ALL_GAMES.flatMap((game) => game.levels.map((level) => level.about));
    const sentences = [
      ...Object.values(REFEREE_WORDS).filter((word): word is string => typeof word === 'string'),
      ...Object.values(IO_WORDS).filter((word): word is string => typeof word === 'string'),
      // (and the ones with a number or a name in them, as a run says them)
      C.go('coded'),
      C.go('manual'),
      C.windowAgain(1),
      C.windowMissed(1),
      C.windowSkipped(1, 2),
      C.landedBeside(false),
      C.landedBeside(true),
      C.landedFloor(false),
      C.landedFloor(true),
      C.landedOnObstacle('the ball rail', false),
      C.landedOnObstacle('the ball rail', true),
      C.takeover(1),
      C.restart(1),
      C.endFinished(1),
      IO_WORDS.speedClamped(200, 100),
    ];
    for (const s of SAMPLE_PROGRAMS) {
      for (const text of [s.description, ...notesOf(s.program)]) {
        for (const title of titles) assert.ok(!text.toLowerCase().includes(title), `${s.id}: "${title}" in "${text}"`);
        assert.ok(!/\b(starter|intermediate|advanced)\b/i.test(text), `${s.id}: a level word in "${text}"`);
        for (const about of abouts) assert.ok(!text.toLowerCase().includes(about.toLowerCase()), `${s.id}: "${about}" in "${text}"`);
        for (const sentence of sentences) {
          for (const piece of sentence.split(/(?<=[.!?:])\s+/).filter((part) => part.split(/\s+/).length >= 6)) {
            assert.ok(!text.includes(piece.replace(/[.!?:]+$/, '')), `${s.id}: "${piece}" is a sentence of the drone or the referee`);
          }
        }
      }
    }
  });

  test('no sentence of a description is in a file of the drone, of its blocks or of the screen - and none is in two descriptions', () => {
    const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const markers = SAMPLE_PROGRAMS.flatMap((s) =>
      s.description
        .split(/(?<=[.!?:])\s+/)
        .map((sentence) => sentence.replace(/[.!?:]+$/, '').trim().split(/\s+/))
        .filter((words) => words.length >= 6)
        .map((words) => ({ id: s.id, marker: new RegExp(words.map(escape).join('\\s+'), 'i') })),
    );
    // (the guard of the server, ../members/client-guard.test.ts, looks for these in every file the browser gets)
    for (const s of SAMPLE_PROGRAMS) assert.ok(markers.filter((m) => m.id === s.id).length >= 2, `${s.id}: at least two sentences of six words or more`);
    const read = (folder: string): Array<[string, string]> => {
      const full = path.join(HERE, folder);
      let entries: string[] = [];
      try {
        entries = readdirSync(full);
      } catch {
        return [];
      }
      return entries
        .filter((file) => /\.(ts|tsx|css)$/.test(file) && !/\.test\.ts$/.test(file) && file !== 'samples.ts' && file !== 'sample-catalog.ts')
        .map((file): [string, string] => [`${folder}/${file}`, readFileSync(path.join(full, file), 'utf8')]);
    };
    const files = [...read('.'), ...read('../blocks'), ...read('../ui/drone'), ...read('../vm')];
    assert.ok(files.some(([file]) => file === './referee.ts') && files.some(([file]) => file === '../blocks/catalog.ts'));
    for (const [file, text] of files) {
      const found = markers.find(({ marker }) => marker.test(text));
      assert.equal(found, undefined, `${file} holds a sentence of the description of ${found?.id}: ${found?.marker}`);
    }
    for (const { id, marker } of markers) {
      for (const other of SAMPLE_PROGRAMS) if (other.id !== id) assert.ok(!marker.test(other.description), `${id} and ${other.id} share ${marker}`);
    }
  });
});

// =============================================================================================
// The tries of the descriptions
// =============================================================================================

describe('the tries of the descriptions', () => {
  test('drone-first-hop: a turn to the left, or a wait in the air before the landing - the same 20 points, back on the start pad', () => {
    for (const tried of [
      prog(B.droneTakeOff(), B.droneTurn('left', 360), B.droneLand()),
      prog(B.droneTakeOff(), B.droneTurn('right', 360), B.wait(2), B.droneLand()),
    ]) {
      const r = run(tried);
      assert.equal(r.score.total, 20);
      assert.ok(r.said.includes(C.landedFloor(true)));
      assert.deepEqual(r.logs, []);
    }
    // (the wait is a block of the drone's palette too)
    assert.ok(paletteBlockTypes(DRONE_GAME_ID).includes('control_wait'));
  });

  test('drone-hop-helipad: 120 or 160 instead of 140 still land completely on the helipad; 100 lands only partly on it and scores nothing', () => {
    const withDistance = (cm: number): ProgramJson =>
      changed(sample('drone-hop-helipad').program, (all) => {
        const fly = all.filter((block) => block.type === 'drone_fly');
        assert.equal(fly.length, 1);
        assert.equal(fly[0].inputs?.DISTANCE?.shadow?.fields?.NUM, Samples.TO_THE_HELIPAD_CM);
        fly[0].inputs!.DISTANCE.shadow!.fields!.NUM = cm;
      });
    for (const [cm, time] of [
      [120, '8.40'],
      [160, '9.20'],
    ] as const) {
      const r = run(withDistance(cm));
      assert.deepEqual([r.score.total, r.endReason, r.time.toFixed(2)], [60, 'landed', time], `${cm} cm`);
    }
    const partly = run(withDistance(100));
    assert.equal(partly.score.total, 20);
    assert.equal(partly.endReason, 'finished', 'the run goes on');
    assert.ok(partly.said.includes(C.landedBeside(true)));
    // (completely on it from 114 to 165 cm: the drone's middle within 26 cm of the helipad's)
    assert.equal(run(withDistance(114)).score.total, 60);
    assert.equal(run(withDistance(165)).score.total, 60);
    assert.equal(run(withDistance(113)).score.total, 20);
    assert.equal(run(withDistance(166)).score.total, 20);
  });

  test('drone-window-one: a landing right after the flight through window 1 comes down on the floor behind the window - 20 points, doubled 40', () => {
    const r = run(prog(B.droneTakeOff(), B.droneFly('forward', Samples.THROUGH_THE_ROW_CM), B.droneLand()));
    assert.deepEqual([r.score.total, r.endReason, windowsOf(r)], [40, 'finished', ['1 at 6.36']]);
    assert.ok(r.said.includes(C.landedFloor(true)));
    assert.deepEqual(r.logs, []);
  });

  test('drone-two-windows: window 3 next - in place of the last two blocks, fly right 120, up 35 and forward 200 cm (a red ball falls on the way); without the climb the ball rail is in the way', () => {
    const before = [B.droneTakeOff(), B.droneFly('forward', Samples.THROUGH_THE_ROW_CM), B.droneFly('right', Samples.WINDOW_TO_WINDOW_CM), B.droneFly('back', Samples.THROUGH_THE_ROW_CM)];
    const tried = prog(...before, B.droneFly('right', Samples.WINDOW_TO_WINDOW_CM), B.droneFly('up', Samples.OVER_THE_BALLS_CM), B.droneFly('forward', Samples.THROUGH_THE_ROW_CM));
    // the blocks of the example, its last two (fly right 20, land) replaced by the three the description names
    const example = stackOf(sample('drone-two-windows').program);
    assert.deepEqual(example.slice(-2), ['drone_fly right 20', 'drone_land']);
    assert.deepEqual(stackOf(tried), [...example.slice(0, -2), 'drone_fly right 120', 'drone_fly up 35', 'drone_fly forward 200']);
    const climbed = run(tried);
    assert.deepEqual(windowsOf(climbed), ['1 at 6.36', '2 at 12.52', '3 at 24.30']);
    assert.deepEqual([climbed.red, climbed.blue, climbed.score.total, climbed.endReason], [1, 0, 130, 'finished']);
    // the red ball falls on the way, before window 3 scores
    const fell = climbed.said.indexOf(C.redFell(1));
    assert.ok(fell > 0 && fell < climbed.said.indexOf(C.windowPassed(3, WINDOWS[2].points)), climbed.said.join('\n'));
    assert.deepEqual(climbed.logs, []);
    const flat = run(prog(...before, B.droneFly('right', Samples.WINDOW_TO_WINDOW_CM), B.droneFly('forward', Samples.THROUGH_THE_ROW_CM)));
    assert.deepEqual(windowsOf(flat), ['1 at 6.36', '2 at 12.52']);
    assert.ok(flat.logs.includes(`event: ${C.bump('the ball rail')}`), flat.logs.join('\n'));
    assert.ok(flat.logs.includes(`warn: ${IO_WORDS.gaveUp}`));
  });

  test('drone-red-hover: a climb of 60 cm instead of 35 is too high - no ball falls', () => {
    const higher = changed(sample('drone-red-hover').program, (all) => {
      const up = all.filter((block) => block.type === 'drone_fly' && block.fields?.DIRECTION === 'up');
      assert.equal(up.length, 1);
      up[0].inputs!.DISTANCE.shadow!.fields!.NUM = 60;
    });
    const r = run(higher);
    assert.deepEqual([r.red, r.blue, r.score.total, r.endReason], [0, 0, 60, 'landed']);
    // 140 cm: the underside 38.5 cm above the tops of the balls, the air rule reaches 25
    assert.equal(DRONE.TAKEOFF_HEIGHT + 60 - (DRONE.HOLDER_TOP + DRONE.BALL_SEAT + DRONE.BALL_DIAMETER / 2), 38.5);
    // (and flying along the rail at 115 cm, over every ball, blows two blue balls off too)
    const alongTheRail = run(prog(B.droneTakeOff(), B.droneFly('up', 35), B.droneFly('right', 240), B.droneFly('forward', 50), B.droneFly('right', 120), B.droneFly('back', 50), B.droneFly('left', 220), B.droneLand()));
    assert.deepEqual([alongTheRail.red, alongTheRail.blue, alongTheRail.score.total], [3, 2, 80]);
  });

  test('drone-every-window: without the set speed block, at 50 cm/s, the same 300 points in 51.3 seconds', () => {
    const slow = changed(sample('drone-every-window').program, (all) => {
      const takeOff = all.find((block) => block.type === 'drone_take_off');
      const speed = takeOff?.next?.block;
      assert.equal(speed?.type, 'drone_set_speed');
      takeOff!.next = speed!.next;
    });
    assert.ok(!blocksOf(slow).some((block) => block.type === 'drone_set_speed'));
    const r = run(slow);
    assert.deepEqual([r.score.total, r.endReason, r.time.toFixed(2), sheetSeconds(r.time)], [300, 'landed', '51.39', '51.3']);
    assert.deepEqual(windowsOf(r), ['1 at 6.36', '2 at 13.60', '3 at 21.17', '4 at 28.75']);
    assert.deepEqual(r.logs, []);
    assert.equal(DRONE.MOVE_SPEED, 50, 'the speed at Go');
  });
});

// =============================================================================================
// The programs
// =============================================================================================

describe('the programs', () => {
  test('only blocks of the drone\'s palette (and the number bubbles), which the interpreter knows; one script under "when the run starts"', () => {
    const allowed = new Set([...paletteBlockTypes(DRONE_GAME_ID), 'math_number']);
    for (const s of SAMPLE_PROGRAMS) {
      const types = new Set(blocksOf(s.program).map((block) => block.type));
      for (const type of types) {
        assert.ok(allowed.has(type), `${s.id} uses ${type}`);
        assert.ok(supportsBlock(type), `${s.id}: the interpreter knows ${type}`);
      }
      // only Drone blocks: no Control block is needed to fly any of them
      for (const type of types) assert.ok(type === 'math_number' || BLOCKS.find((def) => def.type === type)?.category === 'drone', `${s.id}: ${type}`);
      assert.ok(BUILTIN_BLOCK_TYPES.includes('math_number'));
      const tops = s.program.blocks?.blocks ?? [];
      assert.deepEqual(tops.map((top) => top.type), ['drone_when_start'], `${s.id}: one script`);
      assert.deepEqual(s.program.variables, [], s.id);
      assert.ok(isProgramJson(s.program), s.id);
      assert.ok(hasRunnableScript(s.program), s.id);
      assert.deepEqual(foreignBlocks(s.program, DRONE_GAME_ID), { count: 0, groups: [] }, `${s.id}: nothing for parts the drone does not have`);
      // every block has an id of its own
      const ids = blocksOf(s.program).map((block) => block.id);
      assert.equal(new Set(ids).size, ids.length, s.id);
    }
  });

  test('the blocks of each example, in order', () => {
    assert.deepEqual(stackOf(sample('drone-first-hop').program), ['drone_when_start', 'drone_take_off', 'drone_turn right 360', 'drone_land']);
    assert.deepEqual(stackOf(sample('drone-hop-helipad').program), ['drone_when_start', 'drone_take_off', 'drone_fly right 140', 'drone_land']);
    assert.deepEqual(stackOf(sample('drone-window-one').program), ['drone_when_start', 'drone_take_off', 'drone_fly forward 200', 'drone_fly back 200', 'drone_fly right 140', 'drone_land']);
    assert.deepEqual(stackOf(sample('drone-red-hover').program), [
      'drone_when_start',
      'drone_take_off',
      'drone_fly up 35',
      'drone_fly right 240',
      ...['drone_fly forward 50', 'drone_fly back 50', 'drone_fly right 60', 'drone_fly forward 50', 'drone_fly back 50', 'drone_fly right 60', 'drone_fly forward 50', 'drone_fly back 50'],
      'drone_fly left 220',
      'drone_land',
    ]);
    assert.deepEqual(stackOf(sample('drone-every-window').program), [
      'drone_when_start',
      'drone_take_off',
      'drone_set_speed 100',
      ...['drone_fly forward 200', 'drone_fly right 120', 'drone_fly up 10', 'drone_fly back 100'],
      ...['drone_fly right 120', 'drone_fly up 25', 'drone_fly forward 100', 'drone_fly right 120', 'drone_fly up 25', 'drone_fly back 100'],
      ...['drone_fly down 25', 'drone_fly back 50', 'drone_fly forward 30', 'drone_fly left 60', 'drone_fly back 30', 'drone_fly forward 30', 'drone_fly left 60', 'drone_fly back 30'],
      ...['drone_fly left 100', 'drone_fly back 50'],
      'drone_land',
    ]);
  });

  test('the distances the programs share come from the field', () => {
    const numbers = Object.entries(Samples)
      .filter(([, value]) => typeof value === 'number')
      .sort(([a], [b]) => a.localeCompare(b));
    assert.deepEqual(numbers, [
      ['FULL_SPEED', 100],
      ['OVER_THE_BALLS_CM', 35],
      ['RED_BACK_TO_HELIPAD_CM', 220],
      ['RED_TO_RED_CM', 60],
      ['THROUGH_THE_ROW_CM', 200],
      ['TO_THE_FIRST_RED_CM', 240],
      ['TO_THE_HELIPAD_CM', 140],
      ['TO_THE_RAIL_CM', 50],
      ['WINDOW_2_TO_HELIPAD_CM', 20],
      ['WINDOW_TO_WINDOW_CM', 120],
    ]);
    const [w1, w2, w3] = WINDOWS;
    const [red1, , red2, , red3] = BALLS;
    assert.equal(Samples.TO_THE_HELIPAD_CM, DRONE.HELIPAD.x - DRONE.START_PAD.x);
    // the row of windows is 150 cm beyond the start pad; 200 takes the whole drone through it, 50 cm past it
    assert.equal(Samples.THROUGH_THE_ROW_CM, DRONE.WINDOW_ROW_Y - DRONE.START_PAD.y + 50);
    assert.ok(DRONE.START_PAD.y + Samples.THROUGH_THE_ROW_CM - DRONE.DRONE_RADIUS > DRONE.WINDOW_ROW_Y + DRONE.FRAME_BAR / 2);
    assert.equal(Samples.WINDOW_TO_WINDOW_CM, w2.x - w1.x);
    assert.equal(Samples.WINDOW_TO_WINDOW_CM, w3.x - w2.x);
    assert.equal(Samples.WINDOW_2_TO_HELIPAD_CM, DRONE.HELIPAD.x - w2.x);
    assert.equal(Samples.TO_THE_FIRST_RED_CM, red1.x - DRONE.START_PAD.x);
    assert.equal(Samples.TO_THE_RAIL_CM, DRONE.RAIL.y - DRONE.START_PAD.y);
    assert.equal(Samples.RED_TO_RED_CM, red2.x - red1.x);
    assert.equal(Samples.RED_BACK_TO_HELIPAD_CM, red3.x - DRONE.HELIPAD.x);
    assert.deepEqual([red1.colour, red2.colour, red3.colour], ['red', 'red', 'red']);
    // 115 cm: the underside 13.5 cm above the tops of the balls, inside the reach of the air rule (0 to 25 cm)
    const ballTop = DRONE.HOLDER_TOP + DRONE.BALL_SEAT + DRONE.BALL_DIAMETER / 2;
    assert.equal(DRONE.TAKEOFF_HEIGHT + Samples.OVER_THE_BALLS_CM - ballTop, 13.5);
    assert.equal(Samples.FULL_SPEED, DRONE.MAX_MOVE_SPEED);
  });

  test('the notes: three or more on each starter, two or more of its own on drone-two-windows after the blocks it shares with drone-window-one; each one short', () => {
    const counts = Object.fromEntries(SAMPLE_PROGRAMS.map((s) => [s.id, notesOf(s.program).length]));
    assert.deepEqual(counts, {
      'drone-first-hop': 3,
      'drone-hop-helipad': 3,
      'drone-window-one': 5,
      'drone-two-windows': 6,
      'drone-red-hover': 8,
      'drone-every-window': 11,
    });
    // drone-two-windows: notes on the blocks after take off and forward 200 (the opening of drone-window-one)
    const blocks = blocksOf(sample('drone-two-windows').program).filter((block) => block.type !== 'math_number');
    assert.ok(blocks.slice(3).filter((block) => noteOf(block) !== '').length >= 2);
    const all = SAMPLE_PROGRAMS.flatMap((s) => notesOf(s.program));
    for (const text of all) {
      assert.ok(text.length >= 16 && text.length <= 220, `"${text}" (${text.length})`);
      assert.ok(/^[A-Z0-9]/.test(text) && /[.]$/.test(text), `"${text}": a sentence`);
    }
    assert.equal(new Set(all).size, all.length, 'no note twice');
  });

  test('every number in a note is a number of its block, of the field or of the drone', () => {
    const ballTop = DRONE.HOLDER_TOP + DRONE.BALL_SEAT + DRONE.BALL_DIAMETER / 2;
    const field = new Set<string>(
      [
        DRONE.TAKEOFF_HEIGHT,
        DRONE.TURN_RATE,
        DRONE.MAX_CLIMB,
        DRONE.MAX_MOVE_SPEED,
        DRONE.POINTS.takeOff,
        DRONE.POINTS.landing,
        ...WINDOWS.flatMap((spec) => [spec.n, spec.bottom, spec.top, spec.points]),
        // heights: 90, 115 and 140 cm; 13.5 cm above the balls
        DRONE.TAKEOFF_HEIGHT + 10,
        DRONE.TAKEOFF_HEIGHT + 35,
        DRONE.TAKEOFF_HEIGHT + 60,
        DRONE.TAKEOFF_HEIGHT + 35 - ballTop,
        // the row of windows 150 cm beyond the start pad; forward 200 ends 50 cm past it
        DRONE.WINDOW_ROW_Y - DRONE.START_PAD.y,
        Samples.THROUGH_THE_ROW_CM - (DRONE.WINDOW_ROW_Y - DRONE.START_PAD.y),
        // the take-off, the two windows and the landing of drone-two-windows
        RESULTS['drone-two-windows'].subtotal,
      ].map(String),
    );
    for (const s of SAMPLE_PROGRAMS) {
      // (the distances, the angle and the speed of the blocks of this program)
      const own = new Set(blocksOf(s.program).flatMap((block) => (block.type === 'math_number' ? [String(block.fields?.NUM)] : [])));
      for (const block of blocksOf(s.program)) {
        for (const n of numbersIn(noteOf(block))) assert.ok(own.has(n) || field.has(n), `${s.id}: ${n} in "${noteOf(block)}"`);
      }
    }
  });
});

// =============================================================================================
// In the block editor
// =============================================================================================

/** Give Node the few browser globals Blockly needs to draw blocks, then load Blockly (as the other games' tests do). */
async function loadBlocklyWithDom(): Promise<BlocklyApi> {
  const require = createRequire(import.meta.url);
  const { JSDOM } = require('jsdom') as { JSDOM: new (html: string, options?: object) => { window: Record<string, unknown> } };
  const dom = new JSDOM('<!DOCTYPE html><div id="editor" style="width: 900px; height: 600px"></div>', { pretendToBeVisual: true });
  const names = ['window', 'document', 'navigator', 'Element', 'HTMLElement', 'SVGElement', 'Node', 'DOMParser', 'XMLSerializer',
    'MouseEvent', 'PointerEvent', 'KeyboardEvent', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'MutationObserver']; // prettier-ignore
  // jsdom has no canvas; Blockly only uses it to measure how wide a text is
  const canvas = dom.window.HTMLCanvasElement as { prototype: { getContext: unknown } };
  canvas.prototype.getContext = () => ({ font: '', measureText: (text: string) => ({ width: text.length * 7 }) });
  for (const name of names) {
    const value = name === 'window' ? dom.window : dom.window[name];
    if (value !== undefined) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  return (await import('blockly')) as unknown as BlocklyApi;
}

describe('the examples in the block editor', () => {
  test('every example loads into the drone\'s editor, its notes arrive, and what Blockly saves flies the same run', async () => {
    const Blockly = await loadBlocklyWithDom();
    const workspace = createEditor(Blockly, 'editor', { sounds: false, palette: DRONE_GAME_ID });
    for (const s of SAMPLE_PROGRAMS) {
      workspace.clear();
      Blockly.serialization.workspaces.load(s.program as never, workspace);
      const drawn = workspace.getAllBlocks(false);
      assert.equal(
        drawn.filter((block) => !block.isShadow()).length,
        blocksOf(s.program).filter((block) => block.type !== 'math_number').length,
        `${s.id}: every block drawn`,
      );
      for (const block of drawn) assert.ok(supportsBlock(block.type), `${s.id}: ${block.type}`);
      assert.deepEqual(
        workspace.getTopBlocks(false).map((block) => block.type),
        ['drone_when_start'],
        `${s.id}: one stack`,
      );
      const notes = drawn.map((block) => block.getCommentText() ?? '').filter((text) => text !== '');
      assert.deepEqual([...notes].sort(), [...notesOf(s.program)].sort(), `${s.id}: the notes`);
      const saved = Blockly.serialization.workspaces.save(workspace) as ProgramJson;
      const fromEditor = run(saved);
      const fromBuilder = played(s.id);
      assert.deepEqual(
        { total: fromEditor.score.total, end: fromEditor.endReason, time: fromEditor.time.toFixed(2), said: fromEditor.said, logs: fromEditor.logs },
        { total: fromBuilder.score.total, end: fromBuilder.endReason, time: fromBuilder.time.toFixed(2), said: fromBuilder.said, logs: fromBuilder.logs },
        s.id,
      );
    }
    workspace.dispose();
  });
});

// =============================================================================================
// What the server hands out: the privacy counts of members.test.ts
// =============================================================================================

describe('the privacy counts of ../members/members.test.ts: every example has enough of its own', () => {
  /** A text as it stands inside an answer: with its quotes and line breaks written the JSON way. */
  const asInJson = (text: string): string => JSON.stringify(text).slice(1, -1);
  /** Every text of 16 characters or more inside a program. */
  const textsIn = (value: unknown, found: string[] = []): string[] => {
    if (typeof value === 'string') {
      if (value.length >= 16) found.push(value);
    } else if (Array.isArray(value)) value.forEach((item) => textsIn(item, found));
    else if (typeof value === 'object' && value !== null) Object.values(value).forEach((item) => textsIn(item, found));
    return found;
  };
  /** members.test.ts piecesOf: the sentences of 30 characters or more of the description; the texts of the program and the program cut into stretches of 120 characters. */
  const piecesOf = (example: SampleProgram): { description: string[]; program: string[] } => {
    const description = example.description
      .split(/(?<=[.?!])\s+/)
      .filter((sentence) => sentence.length >= 30)
      .map(asInJson);
    const written = JSON.stringify(example.program);
    const program = textsIn(example.program).map(asInJson);
    for (let at = 0; at + 120 <= written.length; at += 120) program.push(written.slice(at, at + 120));
    return { description, program };
  };
  /** The pieces of an example that are not in the examples a visitor may open. */
  const ownPieces = (example: SampleProgram, open: readonly SampleProgram[]): { description: number; program: number } => {
    const mayHold = JSON.stringify(open);
    const pieces = piecesOf(example);
    return { description: pieces.description.filter((piece) => !mayHold.includes(piece)).length, program: pieces.program.filter((piece) => !mayHold.includes(piece)).length };
  };
  const ofLevel = (...levels: string[]): SampleProgram[] => SAMPLE_PROGRAMS.filter((s) => levels.includes(s.level));

  test('every example: 7 or more pieces of program and 3 or more sentences of 30 characters or more', () => {
    for (const s of SAMPLE_PROGRAMS) {
      const pieces = piecesOf(s);
      assert.ok(pieces.program.length >= 7, `${s.id}: ${pieces.program.length} pieces`);
      assert.ok(pieces.description.length >= 3, `${s.id}: ${pieces.description.length} sentences`);
    }
  });

  test('an intermediate example has 7 pieces and 3 sentences that are not in the three starters; the advanced one has them outside the five others', () => {
    for (const s of ofLevel('intermediate')) {
      const own = ownPieces(s, ofLevel('starter'));
      assert.ok(own.program >= 7 && own.description >= 3, `${s.id}: ${JSON.stringify(own)}`);
    }
    for (const s of ofLevel('advanced')) {
      for (const open of [ofLevel('starter'), ofLevel('starter', 'intermediate')]) {
        const own = ownPieces(s, open);
        assert.ok(own.program >= 7 && own.description >= 3, `${s.id}: ${JSON.stringify(own)}`);
      }
    }
    // (with the numbers of today: plenty to spare)
    assert.deepEqual(ownPieces(sample('drone-two-windows'), ofLevel('starter')), { description: 5, program: 18 });
    assert.deepEqual(ownPieces(sample('drone-red-hover'), ofLevel('starter')), { description: 4, program: 34 });
    assert.deepEqual(ownPieces(sample('drone-every-window'), ofLevel('starter', 'intermediate')), { description: 4, program: 54 });
  });

  test('the answers of the other games hold nothing of a drone example, and the drone\'s answers nothing of theirs', () => {
    for (const game of ALL_GAMES.filter((other) => other.game !== DRONE_GAME_ID)) {
      const mayHold = JSON.stringify(game.examples);
      for (const s of SAMPLE_PROGRAMS) {
        const pieces = piecesOf(s);
        assert.ok(pieces.program.filter((piece) => !mayHold.includes(piece)).length >= 7, `${s.id} in ${game.game}`);
        assert.ok(pieces.description.filter((piece) => !mayHold.includes(piece)).length >= 3, `${s.id} in ${game.game}`);
      }
      // nor their name: "drone" is in no example of another game
      assert.ok(!mayHold.includes(DRONE_GAME_ID), game.game);
    }
    // the drone's examples name no other game
    const ours = JSON.stringify(SAMPLE_PROGRAMS);
    for (const game of ALL_GAMES.filter((other) => other.game !== DRONE_GAME_ID)) assert.ok(!ours.includes(game.game), game.game);
    // ... and the name of the game itself, as an answer writes it ("game":"drone"), stands in none of its examples
    assert.ok(!ours.includes(JSON.stringify(DRONE_GAME_ID)));
  });
});

// =============================================================================================
// The server-only rule
// =============================================================================================

describe('the examples of the Drone stay on the server, like the ones of the other games', () => {
  // (the folder is worked out with path, not with new URL(..., import.meta.url): the guard of the
  // server, ../members/client-guard.test.ts, reads such a URL as an import of a file)
  const SRC = path.resolve(HERE, '../..');
  const CATALOG = 'simulator/drone/sample-catalog.ts';
  const SAMPLES = 'simulator/drone/samples.ts';
  // the only file that may import them
  const SERVER_LIST = 'simulator/members/all-examples.ts';

  /** Every source file below src/ that is not a test: its path from src/ and its text. */
  const files = new Map<string, string>();
  const walk = (folder: string): void => {
    for (const entry of readdirSync(path.join(SRC, folder), { withFileTypes: true })) {
      const relative = folder === '' ? entry.name : `${folder}/${entry.name}`;
      if (entry.isDirectory()) walk(relative);
      else if (/\.(ts|tsx|mjs|js|jsx|css|json)$/.test(entry.name) && !/\.test\.[a-z]+$/.test(entry.name)) {
        files.set(relative, readFileSync(path.join(SRC, relative), 'utf8'));
      }
    }
  };
  walk('');

  /** The files a file imports from (as paths from src/, without extension). */
  const importsOf = (file: string, text: string): string[] =>
    [...text.matchAll(/(?:from\s+|import\s*\(\s*|import\s+)['"]([^'"]+)['"]/g)].map((match) => {
      const specifier = match[1];
      if (specifier.startsWith('@/')) return specifier.slice(2);
      if (specifier.startsWith('.')) return path.posix.join(path.posix.dirname(file), specifier);
      return specifier;
    });

  test('the list of titles imports nothing; the programs import the builder, the list and a type', () => {
    const catalog = files.get(CATALOG);
    const samples = files.get(SAMPLES);
    assert.ok(catalog && samples);
    assert.deepEqual(importsOf(CATALOG, catalog), []);
    assert.deepEqual(importsOf(SAMPLES, samples).sort(), ['simulator/core/types', 'simulator/drone/sample-catalog', 'simulator/vm/builder']);
    // every entry of the list is one short line: { id, title, level }
    const entries = catalog.match(/^ {2}\{ id: .* level: .*\},$/gm) ?? [];
    assert.equal(entries.length, SAMPLE_CATALOG.length);
    for (const entry of entries) assert.match(entry.trim(), /^\{ id: 'drone-[a-z0-9-]+', title: '[^']{4,80}', level: '(starter|intermediate|advanced)' \},$/);
  });

  test("nothing but the server's list of all examples may import them - no file of the simulator screen, no page (and the tests)", () => {
    assert.ok(files.size > 80, `${files.size} source files read`);
    const importers = (target: string): string[] =>
      [...files]
        .filter(([file, text]) => importsOf(file, text).includes(target.replace(/\.ts$/, '')))
        .map(([file]) => file)
        .sort();
    assert.deepEqual(importers(CATALOG), [SAMPLES, SERVER_LIST]);
    assert.deepEqual(importers(SAMPLES), [SERVER_LIST]);
  });

  test('no other file holds a title, an id or the words after a heading of these examples', () => {
    const escape = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const words = (text: string): RegExp => new RegExp(`(?<!\\w)${text.trim().split(/\s+/).map(escape).join('\\s+')}(?!\\w)`, 'i');
    const telling: RegExp[] = [
      ...SAMPLE_CATALOG.map((card) => words(card.title)),
      ...SAMPLE_CATALOG.map((card) => new RegExp(`(?<![\\w-])${escape(card.id)}(?![\\w-])`, 'i')),
      ...EXAMPLE_LEVELS.map((level) => new RegExp(escape(level.about))),
    ];
    for (const [file, text] of files) {
      if (file === CATALOG || file === SAMPLES || file === SERVER_LIST) continue;
      const found = telling.find((marker) => marker.test(text));
      assert.equal(found, undefined, `${file} says "${found?.exec(text)?.[0]}"`);
    }
    // the markers see a title in capitals and over two lines, and not a longer word
    assert.ok(words(SAMPLE_CATALOG[2].title).test('THROUGH WINDOW 1\n  AND BACK') && !words(SAMPLE_CATALOG[2].title).test('through window 1 and backwards'));
  });
});
