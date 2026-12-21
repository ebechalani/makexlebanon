/**
 * The view from above, held fast: one fingerprint (sha256) of the whole drawing of the stage for
 * each of the eight games that share the general screen, in several states.
 *
 * Why: render.ts is shared by every one of these games. Whatever is changed in it - a painter
 * taken apart, or opened to another view of the stage that wants to use it - the view from above
 * must stay what it is, call for call. The tests beside this one compare parts of the drawing
 * (render-painters.test.ts, render-stacks.test.ts); this one pins all of it at once.
 *
 * How: the stage is drawn into the recording 2-D context of render-painters.test.ts (a Proxy that
 * writes down every call and every setting, in order). Three things are added here, so that
 * nothing of the picture is left out:
 *   - the mat is painted by the real MatPainter, not by a stand-in;
 *   - the pictures that are kept in a canvas of their own (the mat, the fixed walls) are drawn
 *     into the same log, their entries marked 'kept:';
 *   - the dashes of a dashed line are written down as numbers.
 * The worlds are the games' own (their bodies, walls, zones and referees), driven by a small
 * script through the engine - no example program is opened.
 *
 * A fingerprint that changes means the view from above is drawn differently. If that was meant,
 * the failed test prints the new fingerprints of its game: they replace the old ones below.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { TABLE_MARGIN, createEngineSimulation } from '../core/engine';
import type { RobotIO } from '../core/io';
import { liftAngleForHeight } from '../core/robot';
import { drive, forever, scripted, sleep, turn, waitUntil, type Script } from '../core/test-helpers';
import type { Game, Pose, RGB, Simulation } from '../core/types';
import { fireChiefGame } from '../fire-chief/game';
import { SQUARE_MIDDLES } from '../fire-fighter/field';
import { cubeId, fireFighterGame, flapId } from '../fire-fighter/game';
import { fireRescueJuniorGame } from '../fire-rescue-junior/game';
import { juniorScenarioFromIndex } from '../fire-rescue-junior/scenario';
import { fireRescueGame } from '../fire-rescue/game';
import { PROP_CARD, PROP_TEAM_BOX, lockerRoomGame } from '../locker-room/game';
import { logistiqueGame } from '../logistique-intelligente/game';
import { robotEnFeteGame } from '../robot-en-fete/game';
import { warehouseSortGame } from '../warehouse-sort/game';
import { MatPainter, STAGE_MARGIN, drawStage, fitView, type StageOptions, type StageScene } from './render';
import { rulerLabels, type Ruler } from './ruler';
import { poseFits } from './start-pose';
import { FR_STAGE_TEXT } from './text/fr-stage';
import { Trail } from './trail';

// =============================================================================================
// The recording context
// =============================================================================================

/**
 * One entry per call or setting: its name and its arguments. An object is written as its kind -
 * but a list (the dashes of a line) as what is in it, so that other dashes are another picture.
 */
type Entry = Array<string | number | boolean | null>;
const flat = (value: unknown): string | number | boolean | null => {
  if (value === null || typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') return value;
  return Array.isArray(value) ? JSON.stringify(value) : `<${typeof value}>`;
};

/** The log of the picture that is being drawn now. */
let drawing: Entry[] = [];

/**
 * A 2-D context that writes down every call and every setting (render-painters.test.ts) into the
 * log of the picture that is being drawn now. `mark` is put before the name of every entry: ''
 * for the stage itself, 'kept:' for a picture that is kept in a canvas of its own.
 */
function recordingContext(canvas: { width: number; height: number }, mark = ''): CanvasRenderingContext2D {
  const state: Record<string, unknown> = { canvas };
  const write = (name: string, args: unknown[]): void => void drawing.push([mark + name, ...args.map(flat)]);
  const gradient = { addColorStop: (...args: unknown[]) => write('addColorStop', args) };
  return new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        write(key, args);
        if (key === 'measureText') return { width: String(args[0]).length * 5 };
        if (key === 'createLinearGradient' || key === 'createRadialGradient') return gradient;
        if (key === 'getImageData') return { data: new Uint8ClampedArray(4) };
        return undefined;
      };
    },
    set(target, key: string, value) {
      write(`=${key}`, [value]);
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

/**
 * What the stand-in document hands out for a canvas: its size and everything drawn into it go
 * into the log of the picture that is being drawn now. (The stage keeps the canvas of its walls
 * from one picture to the next, so the canvas must not be tied to one log.)
 */
function keptCanvas(): unknown {
  const size = { width: 0, height: 0 };
  const canvas = {
    get width(): number {
      return size.width;
    },
    set width(value: number) {
      size.width = value;
      drawing.push(['kept:=width', value]);
    },
    get height(): number {
      return size.height;
    },
    set height(value: number) {
      size.height = value;
      drawing.push(['kept:=height', value]);
    },
    getContext: () => recordingContext(canvas, 'kept:'),
  };
  return canvas;
}

const sha256 = (log: Entry[]): string => createHash('sha256').update(JSON.stringify(log)).digest('hex');

// =============================================================================================
// A match on a field
// =============================================================================================

/** Open or close the claw, and wait until it has. */
function* claw(io: RobotIO, closed: boolean): Generator<void, void, void> {
  const g = io.config.gripper;
  io.setServo(g.clawServo, closed ? g.clawClosedAngle : g.clawOpenAngle);
  yield* waitUntil(() => io.servoDone(g.clawServo));
}

/** Bring the underside of the claw to `height` mm above the mat, and wait until it is there. */
function* lift(io: RobotIO, height: number): Generator<void, void, void> {
  const g = io.config.gripper;
  io.setServo(g.liftServo, liftAngleForHeight(g, height));
  yield* waitUntil(() => io.servoDone(g.liftServo));
}

/**
 * Take the thing that stands `ahead` mm in front of the open claw, `z` mm above the mat (a bucket
 * on a tower: 50), lift it as high as the arm goes, back off by `back` mm and turn by `degrees`.
 */
const take = (ahead: number, z: number, back: number, degrees: number): Script =>
  function* (io) {
    yield* claw(io, false);
    if (z > 0) yield* lift(io, z + 3);
    yield* drive(io, ahead, 40);
    yield* claw(io, true);
    yield* lift(io, io.config.gripper.liftUpHeight);
    yield* drive(io, -back);
    yield* turn(io, degrees);
  };

/** The five LEDs of the CyberPi in the second part of a match: four lit, each in a colour of its own, the middle one dark. */
const LEDS: ReadonlyArray<RGB | null> = [{ r: 239, g: 68, b: 68 }, { r: 34, g: 197, b: 94 }, null, { r: 59, g: 130, b: 246 }, { r: 255, g: 255, b: 255 }];

/** The second part of every match: lights on, a word on the screen, and a little further (the wheels roll, the path grows). */
function* lightsOn(io: RobotIO): Generator<void, void, void> {
  LEDS.forEach((colour, i) => {
    if (colour) io.setLed(i, colour);
  });
  io.print('MakeX');
  yield* drive(io, 60, 40);
}

interface Field {
  game: Game<unknown>;
  /** left out: the first setup of the game */
  scenario?: unknown;
  /** the strip of table that the screen of this game shows around the mat (its stageMargin), mm */
  margin: number;
  /** the numbers of the ruler in the words of the screen: French on the two French screens */
  rulerLabels: typeof rulerLabels;
  /** where the robot stands when the played match begins (left out: the game's start pose) */
  from?: Pose;
  /** the first part of the played match */
  play: Script;
  /** what the first part ends with: 'holding' = the claw is up and holds this body; 'fan' = the fan blows */
  ends: { holding: string } | 'fan';
  /** one more state that only this game has: its name and its picture */
  also?: (field: Field) => [state: string, log: Entry[]];
}

/** A match on a field: its simulation, the path the robot has driven, `on()` = play the next part of it, `until()` = let it run on. */
interface Match {
  sim: Simulation<unknown>;
  trail: Trail;
  on(): void;
  until(reached: () => boolean): void;
}

/**
 * A new match on `field`, not started yet. `parts`: what is played, one part for each call of
 * on(). `from`: where the robot stands (left out: the game's start pose).
 */
function matchOn(field: Field, parts: Script[] = [], from?: Pose): Match {
  let played = 0;
  let wanted = 0;
  const program = scripted(function* (io) {
    for (const part of parts) {
      yield* waitUntil(() => wanted > played);
      yield* part(io);
      played++;
    }
    yield* forever();
  });
  const sim = createEngineSimulation({ game: field.game, scenario: field.scenario ?? field.game.defaultScenario(), program: {}, startPose: from }, program.factory);
  const trail = new Trail();
  trail.add(sim.world.robot.pose.x, sim.world.robot.pose.y);
  const until = (reached: () => boolean): void => {
    if (sim.status === 'ready') sim.start();
    for (let tick = 0; tick < 5000 && !reached(); tick++) {
      sim.step(1);
      sim.drainEvents();
      trail.add(sim.world.robot.pose.x, sim.world.robot.pose.y);
    }
    assert.ok(reached(), `${field.game.id}: the match came to where the picture is taken`);
    assert.equal(sim.status, 'running', `${field.game.id}: the match is still on`);
  };
  return {
    sim,
    trail,
    until,
    on() {
      wanted = played + 1;
      until(() => played === wanted);
    },
  };
}

// =============================================================================================
// One picture
// =============================================================================================

interface Picture {
  /** the side of the (square) stage in CSS pixels, and device pixels per CSS pixel */
  size?: number;
  dpr?: number;
  /** what is switched on under the mat (left out: nothing) */
  options?: Partial<StageOptions>;
  placing?: boolean;
  ghost?: Pose;
  ruler?: Ruler;
  /** the mat is its loaded picture (a stand-in for the image), not the drawn version */
  loaded?: boolean;
}

/** Draw the stage of `match` once, as the screen of its game does, and return the log. */
function draw(field: Field, match: Match, picture: Picture = {}): Entry[] {
  const { sim, trail } = match;
  const size = picture.size ?? 800;
  const dpr = picture.dpr ?? 1;
  const mat = sim.game.mat;
  // (a new view and a new painter of the mat for every picture: nothing is taken from the picture before)
  const view = fitView(size, size, mat.width, mat.height, dpr, field.margin);
  const painter = new MatPainter(mat.vector);
  if (picture.loaded) painter.setImage({} as HTMLImageElement);
  const parts = {
    sim,
    view,
    options: { overlays: false, sensors: false, trail: false, ...picture.options },
    mat: painter,
    trail,
    overlays: sim.game.overlays(sim.scenario),
    placing: picture.placing ?? false,
    ghost: picture.ghost ?? null,
  };
  const scene: StageScene = picture.ruler ? { ...parts, ruler: picture.ruler, text: { rulerLabels: field.rulerLabels } } : { ...parts, ruler: null };
  drawing = [];
  const had = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { value: { createElement: keptCanvas }, configurable: true, writable: true });
  try {
    drawStage(recordingContext({ width: size * dpr, height: size * dpr }), scene);
  } finally {
    if (had) Object.defineProperty(globalThis, 'document', had);
    else delete (globalThis as { document?: unknown }).document;
  }
  return drawing;
}

const ALL_ON: StageOptions = { overlays: true, sensors: true, trail: true };

// =============================================================================================
// The eight fields
// =============================================================================================

/** (how far in front of the middle of the axle the claw grips: RobotConfig.gripper.gripForward of every robot here) */
const GRIP_FORWARD = 142;
/** A robot that stands south of a thing at (x, y) and faces it, the thing `ahead` mm in front of the open claw. */
const southOf = (x: number, y: number, ahead: number): Pose => ({ x, y: y + GRIP_FORWARD + ahead, heading: 0 });

/** Fire Fighter alone: a cube stands in tower M, so the flap of the tower shows its letter (a prop with letters as high as on the mat). */
function letterShows(field: Field): [string, Entry[]] {
  const match = matchOn(field);
  const cube = match.sim.world.bodies.find((body) => body.id === cubeId('red-left-upper'));
  assert.ok(cube);
  // (put down right in the middle of the tower, as ./fire-fighter/screen.test.ts does)
  Object.assign(cube, { x: SQUARE_MIDDLES.M.x, y: SQUARE_MIDDLES.M.y });
  const flap = (): string | undefined => (match.sim.world.props ?? []).find((prop) => prop.id === flapId('M'))?.label;
  match.until(() => flap() === 'M');
  return ['a letter shows', draw(field, match)];
}

/** Locker Room alone: the referee holds the colour card in front of the robot (a prop of 2 mm: drawn thicker, its name beside it), the Team Box still on it. */
function cardShown(field: Field): [string, Entry[]] {
  // straight into the Scan Station, and stop there
  const match = matchOn(field, [(io) => drive(io, 982)]);
  match.on();
  const props = (): string[] => (match.sim.world.props ?? []).map((prop) => prop.id);
  match.until(() => props().includes(PROP_CARD));
  assert.deepEqual(props(), [PROP_TEAM_BOX, PROP_CARD]);
  return ['the referee shows the card', draw(field, match, { options: ALL_ON })];
}

const FIELDS: Field[] = [
  // Fire Rescue Senior: the red bucket taken off tower W1
  { game: fireRescueGame as Game<unknown>, margin: STAGE_MARGIN, rulerLabels, from: southOf(420.85, 426.5, 60), play: take(60, 50, 70, 115), ends: { holding: 'bucket:red' } },
  // Fire Rescue Junior, with one of its own 24 draws of the buckets: the green person taken from the mat, from the west
  {
    game: fireRescueJuniorGame as Game<unknown>,
    scenario: juniorScenarioFromIndex(17),
    margin: STAGE_MARGIN,
    rulerLabels,
    from: { x: 1050.1 - GRIP_FORWARD - 40, y: 1134.7, heading: Math.PI / 2 },
    play: take(40, 0, 80, -60),
    ends: { holding: 'person:green' },
  },
  // Fire Chief (no claw: a fan): out of the START cell, then the fan blows
  {
    game: fireChiefGame as Game<unknown>,
    margin: STAGE_MARGIN,
    rulerLabels,
    play: function* (io) {
      yield* drive(io, 330);
      io.setDcMotor('M1', 100);
      yield* sleep(30);
    },
    ends: 'fan',
  },
  // Fire Fighter: the yellow cube
  {
    game: fireFighterGame as Game<unknown>,
    margin: TABLE_MARGIN,
    rulerLabels,
    from: southOf(633.713, 827.638, 30),
    play: take(30, 0, 60, 90),
    ends: { holding: 'cube:yellow' },
    also: letterShows,
  },
  // Locker Room: the token of zone A, the Team Box on the robot
  {
    game: lockerRoomGame as Game<unknown>,
    margin: TABLE_MARGIN,
    rulerLabels,
    from: southOf(130.835, 776.325, 40),
    play: take(40, 0, 50, 70),
    ends: { holding: 'token:A' },
    also: cardShown,
  },
  // Warehouse Sort: the cube of W3, from the east
  {
    game: warehouseSortGame as Game<unknown>,
    margin: TABLE_MARGIN,
    rulerLabels,
    from: { x: 125.61 + GRIP_FORWARD + 40, y: 1105.335, heading: -Math.PI / 2 },
    play: take(40, 0, 90, 50),
    ends: { holding: 'cube:W3' },
  },
  // Logistique intelligente: a stack of two cubes taken by its bottom cube (cube 10 rides on cube 5, over the fingers)
  {
    game: logistiqueGame as Game<unknown>,
    margin: TABLE_MARGIN,
    rulerLabels: FR_STAGE_TEXT.rulerLabels,
    play: take(1123.5 - 652 - GRIP_FORWARD, 0, 120, 35),
    ends: { holding: 'cube:5' },
  },
  // Robot en fête (Tri d'entrepôt): the cube of E2
  {
    game: robotEnFeteGame as Game<unknown>,
    margin: TABLE_MARGIN,
    rulerLabels: FR_STAGE_TEXT.rulerLabels,
    from: southOf(1125.555, 134.315, 40),
    play: take(40, 0, 100, -130),
    ends: { holding: 'cube:W2' },
  },
];

// =============================================================================================
// The states of a game, and their fingerprints
// =============================================================================================

/**
 * The pictures of one game: the name of each state and the log of its drawing. Every state is
 * checked to be what its name says before it is drawn.
 */
function pictures(field: Field): Record<string, Entry[]> {
  const { game } = field;
  const found: Record<string, Entry[]> = {};

  // ---- before the match: the robot may still be placed
  const fresh = matchOn(field);
  const start = fresh.sim.world.robot.pose;
  assert.equal(fresh.sim.status, 'ready');
  found['fresh field'] = draw(field, fresh, { placing: true });

  // a place the student wants for the robot where it does not fit: the red ghost, the start zone in red
  const ghost: Pose = { x: game.mat.width * 0.8, y: game.mat.height * 0.45, heading: 0.6 };
  assert.equal(poseFits(fresh.sim.robotConfig, game.startZone, ghost), false);
  found['refused start pose'] = draw(field, fresh, { placing: true, ghost, options: { overlays: true } });

  // the ruler: from the robot to two points on the mat (and the mat as its loaded picture)
  const ruler: Ruler = {
    points: [
      { x: start.x, y: start.y },
      { x: game.mat.width * 0.3, y: game.mat.height * 0.4 },
      { x: game.mat.width * 0.7, y: game.mat.height * 0.25 },
    ],
    startHeading: start.heading,
  };
  found['ruler on'] = draw(field, fresh, { placing: true, ruler, loaded: true });

  // ---- a match, first part: the claw takes a thing and lifts it (the robot of Fire Chief has a fan instead)
  const match = matchOn(field, [field.play, lightsOn], field.from);
  match.on();
  const robot = match.sim.world.robot;
  if (field.ends === 'fan') {
    assert.equal(robot.fanOn, true);
    found['fan blowing'] = draw(field, match);
  } else {
    assert.equal(robot.gripper.holding, field.ends.holding);
    assert.equal(robot.gripper.height, match.sim.robotConfig.gripper.liftUpHeight);
    found['claw up and holding'] = draw(field, match);
  }

  // ---- second part: lights on, a word on the screen
  match.on();
  assert.deepEqual(robot.leds.map((led) => led.r + led.g + led.b > 24), LEDS.map((colour) => colour !== null));
  assert.ok(robot.screen.lines.length > 0);
  assert.ok(match.trail.length > 10);
  found['LEDs lit'] = draw(field, match);
  found['zones, sensors and path on'] = draw(field, match, { options: ALL_ON });
  // a phone with a sharp screen: thin things are drawn thicker there (walls, the flame sign, a card)
  found['small stage'] = draw(field, match, { options: ALL_ON, size: 320, dpr: 2 });

  if (field.also) {
    const [state, log] = field.also(field);
    found[state] = log;
  }
  return found;
}


/**
 * The fingerprints of the view from above, measured on main ccf2bad, before render.ts was
 * touched for the 3D view: for every game, the name of each state and the sha256 of its picture.
 */
const PINNED: Record<string, Record<string, string>> = {
  'fire-rescue': {
    'fresh field': '000df9d59a5bad1a18295d50cab6907b3ae1e58665528d0cebf58f504f032c85',
    'refused start pose': 'ec59285c4577fe3481d9864731773e0f580d424b50d9f4567eca5323b0763a82',
    'ruler on': '7fb5b9ec57af16eb13818de4c4daf4d699a51b72384e61b60f1c05bf70a1f6aa',
    'claw up and holding': '2590e185151a5eb839510d671157a1792516aa1a695d12aec56a730ce77f3ad7',
    'LEDs lit': 'c0b236289aeb1c05c3a2cf0bfc5f955ae8d5e72e531232d6b436a460a522193b',
    'zones, sensors and path on': 'b0e002227e08696bace53557b797590972801d88e785a9f0c4518a9984883de9',
    'small stage': '8ce21854f60c3716d97e93443793768da0b72356af0a81fc4d23a1f1f3b8e844',
  },
  'fire-rescue-junior': {
    'fresh field': 'f955c6c0e7d3e922569973d2a368fe67334c91b830094adbb679d341a9195405',
    'refused start pose': 'c950bc2245849e31fd8d76985fdd5eddfbeb4951923907fd468de73896b0c664',
    'ruler on': '02db33c41e3afe7c5e3e7e07a3d18406dc51db5fbf35d31f10d36cb7611fd4e4',
    'claw up and holding': '66dcb994e411ed9e19e81facc3f0417c917e5b4a49a3d8ad500ec2b4838fcb39',
    'LEDs lit': '0d8d3917d8577a22f8fefa7193b4f47b9bc7fc5f8a021459f6a6f893268194be',
    'zones, sensors and path on': 'e5ba5dc98aecb7ea3bc86f822abf3ae37527628ebfb20ad998403967bff72e00',
    'small stage': '57095f36c5e808c2dbeb9ad963197d4642361983076f7f97b8c5c8b2679c80e0',
  },
  'fire-chief': {
    'fresh field': '12476d22a30d1a111262674d903b736ac41db60e47cd6d8746bd26222ac63b33',
    'refused start pose': '385ce6313de3bbf8002cd6a234f9575124ecd7d3cad7bc26ce4e88d284063c2a',
    'ruler on': '1e3706a75fc5b60d826b941a955d3e299be7b9871f67028c8be374fcda1ee692',
    'fan blowing': '3eb59f25859808f971e0131d6d5059ab8ca0d3cfda3720fe9dfcfeb807afa432',
    'LEDs lit': 'cdd51d1029925e5be176ef71dc658f09a85e510c007ecf1edf3ea6b3ea23e94a',
    'zones, sensors and path on': '90ec46b8aa6b90f9040bdc202a17e946f7dfca03e1b49a28783962bed410f74d',
    'small stage': '2d532e5e7e6528cbca85c4b86d5c25bd1a305eebaa5cb9ca89e0ef2c17d5502b',
  },
  'fire-fighter': {
    'fresh field': 'dfd9ac185bd0a0b8dcc7090f5ad80311ad93cbdf16ce02c65f6421f44a674817',
    'refused start pose': 'e842fd37e9b33cc2ad137fec0b630a253f6ab7ddf4b1e0c48480e2564f3ecf84',
    'ruler on': 'a5daad070fb312bac2d6e5911f37cc3d8d5f471f227f082cf2183a7cdd0b473c',
    'claw up and holding': 'f5ff1b013b4956340d7039dd206c42845a4e6840a26829d744458906745d5782',
    'LEDs lit': '417fb07f43a677ba4589e0396a7627364e0e42691aa7889fb51a1148b0c91c3e',
    'zones, sensors and path on': 'af82f98a84dbce9076e657350b1ad45596609c799c2819ec779deeb0c3241411',
    'small stage': '73d9a6517fd10ca6c04573665ea9b8d0b16170550c1f9364b91f42989c67fa7f',
    'a letter shows': '1800e13ae97bdb98242b19a1ca9599c50219c38021e42b7f856340d02715fc60',
  },
  'locker-room': {
    'fresh field': '920af744912b3852d3264fd895a92597f120fb4df45a64336b5a0d6afd2360ff',
    'refused start pose': '03452a25a7b6d5a1017c1d4cbbbbb094a4e2b25eb6da039ca9e4fc4417af7bc4',
    'ruler on': 'f0f36a52a16aba19d338952767eaef90d7cc2e9efccee029f076fe68cc34856a',
    'claw up and holding': 'b45615a00ab010a5b725a8bbe5c8020fefaef19445b16d5cddccfbe4b0f1742e',
    'LEDs lit': 'b4870ea966a2027691a1970d6c53b51b54d3469aa193ae7ecc235ae1df7f118b',
    'zones, sensors and path on': '060a152d79689ecb83c5a86bb4478accc0f477f65a68e2259b54f701ee832b5a',
    'small stage': '5adbb100dcc3da2a931c3970815db7310ac2651ce8b66c94781abe839ea4ff42',
    'the referee shows the card': 'f7f1a55b914b64ea6e9b94bbf9284d8fe3345815ea33ac0e9b4b2dcf7b6c04a5',
  },
  'warehouse-sort': {
    'fresh field': '6c6277bac220789c588826a027a267f793ab0532b521db78e798853b8ff560bb',
    'refused start pose': 'f21875937507236d4a5bd4c82d86db8f9da03d31f0529f9a1a5df0c450d064bc',
    'ruler on': '58127cb56adcdcfe370da370e659a54427a11aa40717feefcb6e3ab8f66b96f6',
    'claw up and holding': '25c82f0371f9cc903463c458e75f17c6a26993fb415a961a5a298d51e9363880',
    'LEDs lit': '69628d7002e1ba6ee1cd6864bda1d20ccbc782c63abae1d6bd3c221690bec05c',
    'zones, sensors and path on': 'c2beb8c43adc2c579ce7830320f2ead4e0e8e3ee76f19fbbb848a2f570a21945',
    'small stage': 'bc3a172c08d296f1143b694a2afddd16ac9645544955aaa10a8eb8d5732bb6bc',
  },
  'logistique-intelligente': {
    'fresh field': '42046a1d75bdaace648e64573f1238b5241545ae13c0c244317369f40985b2b5',
    'refused start pose': '7b49fca6b670261d4b632476d510b7edd8d315f55ccf0e7608980e7e9b76ee47',
    'ruler on': '6ce8d1ab3fa46c4842f18d826e57659f39f2b62b8c795544ed7404303f9c2d09',
    'claw up and holding': '3d2ef09e1151c83260a05f53f72942030d63b3f5170c1bd5b3d63e7e94865d93',
    'LEDs lit': '8c4212299779b5f79979dded4345e1ce35c97468a3a06fb347bbc0f4ebc641cd',
    'zones, sensors and path on': 'dddd21044b8475788784998e1308fcd1baa9d129bf093b42fb61b69fb044701c',
    'small stage': 'd973574ad21fbfcf8f7ba5901a362d186d156cc57dd8163dd29b366040959ea1',
  },
  'robot-en-fete': {
    'fresh field': '526734936bc808db8b53163e7b5b81e140fff7046448e9888387fe2018034d77',
    'refused start pose': 'f41dea9742dcc620e8d601dd633a8a5e05509a6030b4ef763e83bef5fb9d6c74',
    'ruler on': '2567bfe6c76e1c0a34099c12ac1fabdebe742a3b833abd2ea97a4e84ef968397',
    'claw up and holding': 'be02844a5e33cb4e0eee4e56dd0d39176cfbb4b838dca55e238c90efc1bd5c4a',
    'LEDs lit': '27dfce7d099010f0d7966a6b99edd5caf49d188eb4150f642204042cc2e2f2cf',
    'zones, sensors and path on': 'b48981e0bdc940b6114ae570edf1cb24059d7c71c71bec6e2b8a5426e0dd34da',
    'small stage': 'fc79ad5cb1fee12be6d270ea5086d94c405611b7f4e4aa5a1ed99b946a08788e',
  },
};

for (const field of FIELDS) {
  test(`view from above, ${field.game.id}: every state is drawn call for call as it was`, () => {
    const found = pictures(field);
    for (const [state, log] of Object.entries(found)) assert.ok(log.length > 300, `${state}: the stage was drawn (${log.length} entries)`);
    const prints = Object.fromEntries(Object.entries(found).map(([state, log]) => [state, sha256(log)]));
    // (no two states are the same picture: each one adds something to what is pinned)
    assert.equal(new Set(Object.values(prints)).size, Object.keys(prints).length);
    assert.deepEqual(prints, PINNED[field.game.id]);
  });
}

// =============================================================================================
// What the fingerprints cover
// =============================================================================================

const count = (log: Entry[], name: string): number => log.filter((e) => e[0] === name).length;
const fieldOf = (id: string): Field => {
  const field = FIELDS.find((f) => f.game.id === id);
  assert.ok(field, id);
  return field;
};

test('view from above: the kept pictures are part of what is pinned - the mat by the real painter, and every wall with its shadow', () => {
  const chief = fieldOf(fireChiefGame.id);
  const fresh = matchOn(chief);
  const walls = fresh.sim.world.walls ?? [];
  assert.ok(walls.length > 10);
  const log = draw(chief, fresh, { placing: true });
  // the mat: a canvas of its own, as large as the mat is shown, the drawn version painted into it, then copied onto the stage
  const view = fitView(800, 800, chief.game.mat.width, chief.game.mat.height, 1, chief.margin);
  const matPixels = Math.round(chief.game.mat.width * view.scale);
  const sizes = log.filter((e) => e[0] === 'kept:=width' || e[0] === 'kept:=height');
  assert.deepEqual(sizes, [['kept:=width', matPixels], ['kept:=height', matPixels], ['kept:=width', 800], ['kept:=height', 800]], 'the mat, then the walls');
  assert.deepEqual(log.find((e) => e[0] === 'kept:setTransform'), ['kept:setTransform', matPixels / chief.game.mat.width, 0, 0, matPixels / chief.game.mat.height, 0, 0]);
  assert.ok(count(log, 'kept:fillRect') > 0, 'the background of the drawn mat');
  assert.deepEqual(log.filter((e) => e[0] === 'drawImage'), [['drawImage', '<object>', 0, 0, chief.game.mat.width, chief.game.mat.height], ['drawImage', '<object>', 0, 0]]);
  // the walls: each one once with its shadow, once more as a dark edge, once as its top
  assert.equal(log.filter((e) => e[0] === 'kept:=shadowBlur' && Number(e[1]) > 0).length, walls.length);
  const afterMat = log.slice(log.findIndex((e) => e[0] === 'drawImage') + 1);
  assert.equal(count(afterMat, 'kept:fill'), 3 * walls.length);

  // the loaded picture of the mat: copied into the canvas of the mat at the size it is shown
  const loaded = draw(chief, fresh, { placing: true, loaded: true });
  assert.deepEqual(loaded.find((e) => e[0] === 'kept:drawImage'), ['kept:drawImage', '<object>', 0, 0, matPixels, matPixels]);
  assert.equal(count(loaded, 'kept:fillRect'), 0);
});

test('view from above: a picture drawn again has the same log - nothing of it depends on the picture before', () => {
  for (const id of [fireChiefGame.id, logistiqueGame.id]) {
    const field = fieldOf(id);
    const match = matchOn(field, [field.play], field.from);
    match.on();
    const ruler: Ruler = { points: [{ x: 300, y: 300 }, { x: 900, y: 500 }], startHeading: null };
    const first = draw(field, match, { options: ALL_ON, ruler });
    // (another picture in between: the walls and the numbers of the ruler are found again for the next one)
    draw(field, match, { size: 320, dpr: 2 });
    assert.deepEqual(draw(field, match, { options: ALL_ON, ruler }), first);
  }
});
