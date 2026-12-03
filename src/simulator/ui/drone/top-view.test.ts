/**
 * The field from above (./top-view.ts, design 7.5 and 7.6): the small map of the stage and the
 * card picture of the website, drawn into a recording 2-D context - every rectangle, circle and
 * text where the field has it: the windows in their looks, the rail and its balls (a fallen one
 * hollow), the drone and the wedge of its front; the card picture 1280 x 1280 with the pilot box.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALLS, START_POSE, WINDOWS } from '../../drone/field';
import { DRONE } from '../../drone/numbers';
import type { WindowLook } from '../../drone/referee';
import { CARD_PICTURE_SIZE, TOP_COLOURS, paintCardPicture, paintTopView, topViewTransform, type TopViewOptions } from './top-view';
import { FRAME_COLOURS, SCENE_COLOURS, type SceneState } from './view3d';
import { DRONE_WORDS } from './words';

/** One drawing call of a 2-D context, with the colours and the dash set when it was made (and the font, for a text). */
interface Call {
  name: string;
  args: unknown[];
  fill: unknown;
  stroke: unknown;
  dash: number[];
  font?: unknown;
}

function recordingContext(calls: Call[]): CanvasRenderingContext2D {
  const state: Record<string, unknown> = { fillStyle: '#000', strokeStyle: '#000' };
  let dash: number[] = [];
  return new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        if (key === 'setLineDash') dash = [...(args[0] as number[])];
        calls.push({ name: key, args, fill: target.fillStyle, stroke: target.strokeStyle, dash, ...(key === 'fillText' ? { font: target.font } : {}) });
      };
    },
    set(target, key: string, value) {
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const INSET: TopViewOptions = { width: 440, height: 300, pilotBox: false, labels: true };
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
const scene = (over: Partial<SceneState> = {}): SceneState => ({
  drone: { x: 230, y: 180, z: 92.5, yaw: 90, flying: true },
  fallen: [false, false, false, false, false, false],
  windows: ['idle', 'idle', 'idle', 'idle'],
  ...over,
});
function paint(s: SceneState | null, options: TopViewOptions = INSET): Call[] {
  const calls: Call[] = [];
  paintTopView(recordingContext(calls), s, options);
  return calls;
}

test('the transform: the net as large as the picture allows, in its middle; with the pilot box the field is exactly square', () => {
  // the inset: 600 x 400 cm in 440 x 300 pixels (the height is the limit: 0.75 px per cm), the pilot at the bottom
  const inset = topViewTransform(INSET);
  assert.ok(near(inset.scale, 0.73333333333) || near(inset.scale, 440 / 600));
  assert.equal(inset.scale, Math.min(440 / 600, 300 / 400));
  assert.ok(near(inset.ox, 0) && near(inset.oy, 300 - (300 - 400 * inset.scale) / 2), JSON.stringify(inset));
  // y grows upwards: the back net at the top
  assert.ok(near(inset.oy - DRONE.NET.y * inset.scale, (300 - 400 * inset.scale) / 2));
  // the card: x 0..600 and y -200..400 on 1280 x 1280, nothing left over
  const card = topViewTransform({ width: CARD_PICTURE_SIZE, height: CARD_PICTURE_SIZE, pilotBox: true, labels: true });
  assert.equal(CARD_PICTURE_SIZE, 1280);
  assert.ok(near(card.scale, 1280 / 600) && near(card.ox, 0));
  assert.ok(near(card.oy - DRONE.NET.y * card.scale, 0), 'the back net at the top edge');
  assert.ok(near(card.oy - DRONE.PILOT_BOX.y0 * card.scale, 1280), 'the back of the pilot box at the bottom edge');
  assert.equal(DRONE.NET.y - DRONE.PILOT_BOX.y0, DRONE.NET.x, 'the field with the pilot box is square');
});

test('the windows: the frame across its whole width in its outer colour, the opening in its lighter colour, by its look; the number above', () => {
  const looks: WindowLook[] = ['scored', 'closed', 'inside', 'idle'];
  const calls = paint(scene({ windows: looks }));
  const { scale, ox, oy } = topViewTransform(INSET);
  const rects = calls.filter((c) => c.name === 'fillRect');
  for (const w of WINDOWS) {
    const colours = FRAME_COLOURS[looks[w.n - 1]];
    const half = w.opening / 2;
    const top = oy - (DRONE.WINDOW_ROW_Y + DRONE.FRAME_BAR / 2) * scale;
    const frame = rects.find((c) => near(c.args[0] as number, ox + (w.x - half - DRONE.FRAME_BAR) * scale) && near(c.args[1] as number, top));
    assert.ok(frame, `window ${w.n}`);
    assert.equal(frame.fill, colours.outer);
    assert.ok(near(frame.args[2] as number, (w.opening + 2 * DRONE.FRAME_BAR) * scale) && near(frame.args[3] as number, DRONE.FRAME_BAR * scale));
    const opening = rects.find((c) => near(c.args[0] as number, ox + (w.x - half) * scale) && near(c.args[1] as number, top));
    assert.ok(opening && opening.fill === colours.inner && near(opening.args[2] as number, w.opening * scale), `window ${w.n}`);
  }
  const texts = calls.filter((c) => c.name === 'fillText').map((c) => c.args[0]);
  assert.deepEqual(texts, [DRONE_WORDS.stage.startLetter, '1 ✓', '2', '3', '4']);
  // the numbers stand above their windows (behind the row, up the picture), over their middles
  for (const w of WINDOWS) {
    const t = calls.find((c) => c.name === 'fillText' && String(c.args[0]).startsWith(String(w.n)));
    assert.ok(t && near(t.args[1] as number, ox + w.x * scale) && (t.args[2] as number) < oy - DRONE.WINDOW_ROW_Y * scale);
  }
});

test('the rail and its six balls: red, blue, ...; a fallen ball is a hollow circle where it stood', () => {
  const fallen = [true, false, false, true, false, false];
  const calls = paint(scene({ fallen }));
  const { scale, ox, oy } = topViewTransform(INSET);
  const strip = calls.find((c) => c.name === 'fillRect' && c.fill === SCENE_COLOURS.railStrip);
  assert.ok(strip);
  assert.ok(near(strip.args[0] as number, ox + DRONE.RAIL.x0 * scale) && near(strip.args[2] as number, (DRONE.RAIL.x1 - DRONE.RAIL.x0) * scale));
  const arcs = calls.map((c, i) => [c, i] as const).filter(([c]) => c.name === 'arc');
  for (const b of BALLS) {
    const found = arcs.find(([c]) => near(c.args[0] as number, ox + b.x * scale) && near(c.args[1] as number, oy - b.y * scale));
    assert.ok(found, `ball ${b.index}`);
    const [, i] = found;
    const next = calls.slice(i + 1).find((c) => c.name === 'fill' || c.name === 'stroke');
    const colour = b.colour === 'red' ? SCENE_COLOURS.red : SCENE_COLOURS.blue;
    if (fallen[b.index]) assert.deepEqual([next?.name, next?.stroke], ['stroke', colour], `ball ${b.index}: hollow`);
    else assert.deepEqual([next?.name, next?.fill], ['fill', colour], `ball ${b.index}: on its holder`);
  }
});

test('the drone: a white circle where it is, and its orange wedge pointing the way its front points', () => {
  const { scale, ox, oy } = topViewTransform(INSET);
  for (const yaw of [0, 90, 180, 270, 45]) {
    const calls = paint(scene({ drone: { x: 230, y: 180, z: 92.5, yaw, flying: true } }));
    const cx = ox + 230 * scale;
    const cy = oy - 180 * scale;
    const body = calls.find((c) => c.name === 'arc' && near(c.args[0] as number, cx) && near(c.args[1] as number, cy) && c.args[3] === 0);
    assert.ok(body, `yaw ${yaw}`);
    assert.ok(near(body.args[2] as number, Math.max(3, DRONE.DRONE_RADIUS * scale)));
    // the wedge: from the centre, an arc around the front - yaw 0 points up the picture (-90 degrees on the canvas), 90 to the right
    const wedge = calls.find((c) => c.name === 'arc' && near(c.args[0] as number, cx) && c.args[3] !== 0);
    assert.ok(wedge);
    const middle = (((wedge.args[3] as number) + (wedge.args[4] as number)) / 2) * (180 / Math.PI);
    assert.ok(near(middle, yaw - 90), `yaw ${yaw}: ${middle}`);
    const filled = calls.slice(calls.indexOf(wedge)).find((c) => c.name === 'fill');
    assert.equal(filled?.fill, SCENE_COLOURS.guardFront);
  }
  // no scene: the field without a drone
  assert.equal(paint(null).filter((c) => c.name === 'arc').length, BALLS.length);
});

test('the S of the start pad stands in front of the pad, over its middle, in ink: the drone at rest on the pad never covers it (review C)', () => {
  const card: Call[] = [];
  paintCardPicture(recordingContext(card));
  const atStart = paint(scene({ drone: { x: START_POSE.x, y: START_POSE.y, z: 2.5, yaw: START_POSE.yaw, flying: false } }));
  for (const [what, calls, options] of [
    ['the card picture', card, { width: CARD_PICTURE_SIZE, height: CARD_PICTURE_SIZE, pilotBox: true, labels: true }],
    ['the small map', atStart, INSET],
  ] as const) {
    const { scale, ox, oy } = topViewTransform(options);
    const s = calls.find((c) => c.name === 'fillText' && c.args[0] === DRONE_WORDS.stage.startLetter);
    assert.ok(s, what);
    assert.equal(s.fill, TOP_COLOURS.ink, `${what}: in ink, on the floor`);
    assert.ok(near(s.args[1] as number, ox + DRONE.START_PAD.x * scale), `${what}: over the middle of the pad`);
    // its letter, from its middle (textBaseline middle) half its font size up and down, in cm of the field
    const px = Number(/(\d+)px/.exec(String(s.font))?.[1]);
    assert.ok(px >= 8, `${what}: ${String(s.font)}`);
    const middle = (oy - (s.args[2] as number)) / scale;
    const half = px / 2 / scale;
    const front = DRONE.START_PAD.y - DRONE.START_PAD.size / 2;
    assert.ok(middle + half < front, `${what}: the S (up to ${middle + half} cm) stands in front of the pad's front edge (${front} cm)`);
    assert.ok(middle - half > 0, `${what}: ... and inside the net (from ${middle - half} cm)`);
    // the drone at rest on the pad (its round body around START_POSE) is far from it
    assert.ok(START_POSE.y - DRONE.DRONE_RADIUS > middle + half, what);
  }
});

test('the inset: no pilot box and nothing outside the net filled; without labels no text', () => {
  const calls = paint(scene());
  assert.deepEqual(calls[0], { name: 'clearRect', args: [0, 0, INSET.width, INSET.height], fill: '#000', stroke: '#000', dash: [] });
  assert.ok(!calls.some((c) => c.name === 'fillRect' && c.args[0] === 0 && c.args[1] === 0), 'the picture is not filled: its own background shows around the net');
  assert.ok(!calls.some((c) => c.dash.length > 0), 'nothing dashed');
  const { scale, ox, oy } = topViewTransform(INSET);
  const floor = calls.find((c) => c.name === 'fillRect' && c.fill === TOP_COLOURS.floor);
  assert.deepEqual(floor?.args.map((v) => Math.round((v as number) * 1e6) / 1e6), [ox, oy - DRONE.NET.y * scale, DRONE.NET.x * scale, DRONE.NET.y * scale].map((v) => Math.round(v * 1e6) / 1e6));
  assert.equal(paint(scene(), { ...INSET, labels: false }).filter((c) => c.name === 'fillText').length, 0);
});

test('the card picture: 1280 x 1280, white outside the net, the pilot box dashed, S, the H, the window numbers, the drone on the start pad facing the windows', () => {
  const calls: Call[] = [];
  paintCardPicture(recordingContext(calls));
  assert.deepEqual(calls[0].args, [0, 0, 1280, 1280]);
  assert.deepEqual([calls[1].name, calls[1].args, calls[1].fill], ['fillRect', [0, 0, 1280, 1280], TOP_COLOURS.outside]);
  const { scale, ox, oy } = topViewTransform({ width: 1280, height: 1280, pilotBox: true, labels: true });
  const box = calls.find((c) => c.name === 'strokeRect' && c.dash.length > 0);
  assert.ok(box, 'the pilot box, dashed');
  const expected = [ox + DRONE.PILOT_BOX.x0 * scale, oy - DRONE.PILOT_BOX.y1 * scale, (DRONE.PILOT_BOX.x1 - DRONE.PILOT_BOX.x0) * scale, (DRONE.PILOT_BOX.y1 - DRONE.PILOT_BOX.y0) * scale];
  assert.ok(box.args.every((v, i) => near(v as number, expected[i])), JSON.stringify(box.args));
  assert.equal(box.stroke, TOP_COLOURS.pilotBox);
  assert.deepEqual(expected.map((v) => Math.round(v)), [320, 1067, 640, 213]);
  // the H: three white rectangles on the helipad
  const helipad = calls.findIndex((c) => c.name === 'fillRect' && c.fill === SCENE_COLOURS.helipad);
  assert.equal(calls.filter((c, i) => i > helipad && c.name === 'fillRect' && c.fill === SCENE_COLOURS.helipadH).length, 3);
  // the only texts: S and the four numbers (no word of an example)
  assert.deepEqual(calls.filter((c) => c.name === 'fillText').map((c) => c.args[0]), ['S', '1', '2', '3', '4']);
  // the drone on the start pad, its front up the picture (towards the windows)
  const body = calls.find((c) => c.name === 'arc' && near(c.args[0] as number, ox + START_POSE.x * scale) && near(c.args[1] as number, oy - START_POSE.y * scale) && c.args[3] === 0);
  assert.ok(body);
  const wedge = calls.find((c) => c.name === 'arc' && c.args[3] !== 0);
  assert.ok(wedge && near(((wedge.args[3] as number) + (wedge.args[4] as number)) / 2, -Math.PI / 2));
});
