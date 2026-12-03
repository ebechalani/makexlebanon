/**
 * The 3D view of the Drone simulator (./view3d.ts, design 7.1 to 7.4): the cameras, the projection,
 * the clipping at the near plane, and above all the ORDER of the display list - checked under
 * Node by the keys of its items, as the prototype's order-check.ts did:
 *   - the drone in front of, half way through and behind window 3, and in front of and behind the
 *     rail, seen from the pilot box; the chase camera looking back towards the pilot;
 *   - the front of the net is a slab like the others: painted last from the pilot box, first when
 *     the chase camera looks towards the pilot;
 *   - what is behind the eye is not drawn; a bar along the view tapers; a window shows its look;
 *   - the chase camera never leaves the net; the painter paints the sky first.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALLS, WINDOWS } from '../../drone/field';
import { isFlying } from '../../drone/flight';
import { DRONE } from '../../drone/numbers';
import type { WindowLook } from '../../drone/referee';
import { createDroneSim } from '../../drone/sim';
import { tickUntil } from '../../drone/test-helpers';
import * as B from '../../vm/builder';
import {
  CAMERA_NAMES,
  FRAME_COLOURS,
  NEAR,
  PILOT_CAMERA,
  SCENE_COLOURS,
  buildList,
  cameraFor,
  chaseCamera,
  makeView,
  paintList,
  project,
  sceneOf,
  windowLabel,
  type Item,
  type SceneState,
  type V3,
} from './view3d';

const IDLE: WindowLook[] = ['idle', 'idle', 'idle', 'idle'];
const UP = [false, false, false, false, false, false];
/** The drone at window 3's x and centre height, its front away from the pilot (the prototype's cases). */
const at = (y: number, yaw = 0, over: Partial<SceneState['drone']> = {}): SceneState => ({
  drone: { x: 350, y, z: 115, yaw, flying: true, ...over },
  fallen: UP,
  windows: IDLE,
});
const pilotView = (w = 960, h = 540) => makeView(PILOT_CAMERA, w, h);
const keysOf = (scene: SceneState, chase = false): string[] =>
  buildList(chase ? makeView(chaseCamera(scene.drone), 960, 540) : pilotView(), scene).map((item) => item.key);

const PARTS = ['guard-front', 'guard-rear', 'body'] as const;
const RAIL_KEYS = ['rail', 'holder', ...BALLS.map((b) => `ball${b.index}`)];

/** Where each part of the drone is painted against a group of keys: wholly before them ("behind"), wholly after ("in front"), or mixed. */
function against(keys: string[], group: readonly string[]): string {
  const where = keys.map((k, i) => (group.includes(k) ? i : -1)).filter((i) => i >= 0);
  const first = Math.min(...where);
  const last = Math.max(...where);
  return PARTS.map((part) => {
    const mine = keys.map((k, i) => (k === part ? i : -1)).filter((i) => i >= 0);
    assert.ok(mine.length > 0, part);
    if (Math.max(...mine) < first) return 'behind';
    if (Math.min(...mine) > last) return 'in front';
    return 'MIXED';
  }).join('/');
}

test('the cameras: the pilot\'s eye in the middle of the pilot box, 150 cm up; the views focus by the field of view', () => {
  assert.deepEqual([...PILOT_CAMERA.eye], [DRONE.PILOT_EYE.x, DRONE.PILOT_EYE.y, DRONE.PILOT_EYE.z]);
  assert.deepEqual([...PILOT_CAMERA.target], [300, 220, 85]);
  assert.equal(PILOT_CAMERA.fovX, 84);
  assert.deepEqual(CAMERA_NAMES, ['pilot', 'chase']);
  const view = pilotView();
  assert.ok(Math.abs(view.focal - 480 / Math.tan((42 * Math.PI) / 180)) < 1e-9);
  // the target is in the middle of the picture
  const mid = project(view, PILOT_CAMERA.target);
  assert.ok(mid && Math.abs(mid.x - 480) < 1e-9 && Math.abs(mid.y - 270) < 1e-9, JSON.stringify(mid));
  // the chase camera: 90 cm behind, 35 cm above, looking 60 cm ahead, 80 degrees
  const d = { x: 300, y: 200, z: 100, yaw: 90 };
  const chase = chaseCamera(d);
  assert.deepEqual([chase.eye.map((v) => Math.round(v * 1e9) / 1e9), chase.target.map((v) => Math.round(v * 1e9) / 1e9), chase.fovX], [[210, 200, 135], [360, 200, 100], 80]);
  assert.deepEqual(cameraFor('chase', d), chase);
  assert.equal(cameraFor('pilot', d), PILOT_CAMERA);
  // (up is up: a point above the target is drawn higher)
  const above = project(view, [300, 220, 120]);
  assert.ok(above && mid && above.y < mid.y);
});

test('order, seen from the pilot box (the prototype\'s cases): the drone before, in and behind window 3, before and behind the rail', () => {
  const cases: Array<[number, string, string]> = [
    // y of the drone: front guards / rear guards / body against window 3, and against the rail
    [200, 'in front/in front/in front', 'behind/behind/behind'],
    [248, 'behind/in front/in front', 'behind/behind/behind'],
    [252, 'behind/in front/behind', 'behind/behind/behind'],
    [300, 'behind/behind/behind', 'behind/behind/behind'],
    [120, 'in front/in front/in front', 'in front/in front/in front'],
  ];
  for (const [y, window3, rail] of cases) {
    const keys = keysOf(at(y));
    assert.equal(against(keys, ['w3']), window3, `y ${y}: window 3`);
    assert.equal(against(keys, RAIL_KEYS), rail, `y ${y}: the rail`);
  }
});

test('order, the chase camera at y 330 looking back towards the pilot: the drone in front of window 3 and of the rail; the front net first', () => {
  const scene = at(330, 180);
  const camera = chaseCamera(scene.drone);
  assert.equal(camera.eye[1], DRONE.NET.y - 5, 'the eye held 5 cm inside the back net');
  const keys = keysOf(scene, true);
  assert.equal(against(keys, ['w3']), 'in front/in front/in front');
  assert.equal(against(keys, RAIL_KEYS), 'in front/in front/in front');
  // the front of the net is the farthest slab now: painted before the drone, the rail and the windows
  const net = keys.lastIndexOf('net-front');
  assert.ok(net >= 0);
  assert.ok(net < keys.indexOf('rail') && net < keys.indexOf('w1') && net < keys.indexOf('guard-front') && net < keys.indexOf('body'));
  // from the pilot box it is the nearest: painted last of all
  const pilot = keysOf(at(200));
  assert.deepEqual(pilot.slice(-4), ['net-front', 'net-front', 'net-front', 'net-front']);
});

test('order: the floor layer first, then the side walls of the net, then the slabs (the back net first from the pilot box)', () => {
  const keys = keysOf(at(200));
  const layer = ['floor', 'grid', 'start', 'helipad', 'H', 'shadow', 'drone-shadow'];
  const firstSlab = keys.indexOf('net-back');
  // the floor layer in its order, then the walls, then the slabs
  const order = keys.slice(0, keys.indexOf('net-side')).filter((k, i, all) => all.indexOf(k) === i);
  assert.deepEqual(order, layer);
  assert.ok(keys.lastIndexOf('net-side') < firstSlab);
  for (const k of layer) assert.ok(keys.lastIndexOf(k) < keys.indexOf('net-side'), k);
  // the frames' shadows: one stripe under each window and one under the rail; the H in three pieces
  assert.equal(keys.filter((k) => k === 'shadow').length, WINDOWS.length + 1);
  assert.equal(keys.filter((k) => k === 'H').length, 3);
  // every window: eight bars (outer, then the core) and its number
  for (const w of WINDOWS) {
    assert.equal(keys.filter((k) => k === `w${w.n}`).length, 8, `w${w.n}`);
    assert.equal(keys.filter((k) => k === `w${w.n}-label`).length, 1);
  }
  // the four guards, the body, the drop line (two strokes) and the shadow of a flying drone
  assert.equal(keys.filter((k) => k === 'guard-front').length, 2);
  assert.equal(keys.filter((k) => k === 'guard-rear').length, 2);
  assert.deepEqual([keys.filter((k) => k === 'body').length, keys.filter((k) => k === 'drop').length, keys.filter((k) => k === 'drone-shadow').length], [1, 2, 1]);
  // a drone on the floor has no drop line
  assert.equal(keysOf(at(100, 0, { z: DRONE.DRONE_HEIGHT / 2, flying: false })).filter((k) => k === 'drop').length, 0);
  // the windows of the row, far to near across it: seen from x 300, window 1 (x 110) is the farthest
  const row = keys.filter((k) => /^w\d$/.test(k)).filter((k, i, all) => all.indexOf(k) === i);
  assert.deepEqual(row, ['w1', 'w4', 'w2', 'w3']);
});

test('the balls: on their holders in the rail\'s slab; a fallen ball on the floor in front of the rail, in its own slab', () => {
  const fallen = [true, false, false, true, false, false];
  const list = buildList(pilotView(), { ...at(300), fallen });
  const keys = list.map((i) => i.key);
  for (const b of BALLS) assert.equal(keys.filter((k) => k === `ball${b.index}`).length, 1, `ball${b.index}`);
  const disc = (i: number) => list.find((item): item is Extract<Item, { kind: 'disc' }> => item.kind === 'disc' && item.key === `ball${i}`);
  assert.equal(disc(0)?.color, SCENE_COLOURS.red);
  assert.equal(disc(3)?.color, SCENE_COLOURS.blue);
  // the fallen red ball lies on the floor: lower in the picture than the one still on its holder next to it
  const onHolder = project(pilotView(), [BALLS[2].x, BALLS[2].y, BALLS[2].z]);
  assert.ok(onHolder && (disc(0)?.c[1] ?? 0) > onHolder.y);
  // (a fallen ball is in front of the rail: painted after it from the pilot box)
  assert.ok(keys.indexOf('ball0') > keys.lastIndexOf('rail'));
});

test('near-plane clipping drops what is behind the eye, and cuts what crosses it', () => {
  // the chase camera over the floor behind the rail, looking away from the pilot: the front net, the pads and the rail are behind it
  const scene = at(300, 0, { x: 300, z: 82.5 });
  const view = makeView(chaseCamera(scene.drone), 960, 540);
  const keys = buildList(view, scene).map((i) => i.key);
  for (const gone of ['net-front', 'start', 'helipad', 'H', 'rail', 'holder', 'ball0']) assert.ok(!keys.includes(gone), gone);
  for (const kept of ['floor', 'w1', 'w4', 'net-back', 'body', 'guard-front']) assert.ok(keys.includes(kept), kept);
  assert.equal(project(view, [300, 0, 0]), null);
  assert.equal(project(view, [300, 205, 117.5]), null, 'nearer than NEAR');
  assert.ok(project(view, [300, 210 + NEAR + 1, 117.5]) !== null);
  // the floor crosses the near plane: cut there, every point a number
  for (const item of buildList(view, scene)) {
    const points = item.kind === 'poly' ? item.pts : item.kind === 'bar' || item.kind === 'line' ? [item.a, item.b] : item.kind === 'disc' ? [item.c] : [item.at];
    for (const p of points) assert.ok(Number.isFinite(p[0]) && Number.isFinite(p[1]), `${item.key}: ${p}`);
  }
  // from the pilot box everything is in front of the eye: all drawn
  assert.ok(keysOf(at(200)).includes('start'));
});

test('bars taper: a bar along the view is wider at its near end (the rail\'s strip seen by a chase camera looking along it)', () => {
  // the chase camera behind a drone that faces +x beside the rail: the strip runs away from the eye
  const scene = at(140, 90, { x: 200, z: 92.5 });
  const view = makeView(chaseCamera(scene.drone), 960, 540);
  const list = buildList(view, scene);
  const strip = list.find((item): item is Extract<Item, { kind: 'bar' }> => item.kind === 'bar' && item.color === SCENE_COLOURS.railStrip);
  assert.ok(strip);
  // its near end (x 337) is wider than its far end (x 513), as 4 cm at each distance
  assert.ok(strip.wa > 1.5 * strip.wb, `${strip.wa} ${strip.wb}`);
  const depth = (p: V3): number => {
    const q = project(view, p);
    assert.ok(q);
    return q.depth;
  };
  const z = DRONE.HOLDER_TOP - DRONE.HOLDER_HEIGHT - DRONE.RAIL.strip / 2;
  assert.ok(Math.abs(strip.wa - (view.focal * DRONE.RAIL.strip) / depth([DRONE.RAIL.x0 + 2, DRONE.RAIL.y, z])) < 1e-6);
  assert.ok(Math.abs(strip.wb - (view.focal * DRONE.RAIL.strip) / depth([DRONE.RAIL.x1 - 2, DRONE.RAIL.y, z])) < 1e-6);
  // seen across, from the pilot box, the strip is as far at both ends (along the view): no taper; a side of a frame,
  // from the floor up, does - the pilot looks down a little, so its foot is the farther end
  const pilot = buildList(pilotView(), at(300));
  const across = pilot.find((item): item is Extract<Item, { kind: 'bar' }> => item.kind === 'bar' && item.color === SCENE_COLOURS.railStrip);
  assert.ok(across && Math.abs(across.wa - across.wb) < 1e-9);
  const bars = pilot.filter((item): item is Extract<Item, { kind: 'bar' }> => item.kind === 'bar' && item.key === 'w3');
  assert.ok(bars[0].wb - bars[0].wa > 0.1, `${bars[0].wa} ${bars[0].wb}`);
  // the front of the net stays thin: at most 3 pixels of a 960-pixel picture
  for (const item of pilot) if (item.kind === 'bar' && item.key === 'net-front') assert.ok(item.wa <= 3 && item.wb <= 3);
  // a frame bar from the pilot box: as wide as 6.5 cm at its distance; its core 55 % of it
  const frameDepth = (pilotView().focal * DRONE.FRAME_BAR) / bars[0].wa;
  assert.ok(frameDepth > 380 && frameDepth < 460, `${frameDepth}`);
  assert.ok(Math.abs(bars[4].wa / bars[0].wa - 0.55) < 1e-9);
});

test('a window shows its look: amber inside, green with a tick when it scored, grey when closed, as usual otherwise', () => {
  const looks: WindowLook[] = ['scored', 'closed', 'inside', 'idle'];
  const list = buildList(pilotView(), { ...at(200), windows: looks });
  for (const w of WINDOWS) {
    const look = looks[w.n - 1];
    const bars = list.filter((item): item is Extract<Item, { kind: 'bar' }> => item.kind === 'bar' && item.key === `w${w.n}`);
    assert.deepEqual(bars.map((b) => b.color), [...Array(4).fill(FRAME_COLOURS[look].outer), ...Array(4).fill(FRAME_COLOURS[look].inner)], `w${w.n}`);
    const label = list.find((item): item is Extract<Item, { kind: 'text' }> => item.kind === 'text' && item.key === `w${w.n}-label`);
    assert.equal(label?.text, windowLabel(w.n, look));
  }
  assert.deepEqual(FRAME_COLOURS.inside, { outer: '#b45309', inner: '#fbbf24' });
  assert.deepEqual(FRAME_COLOURS.scored, { outer: '#047857', inner: '#34d399' });
  assert.deepEqual(FRAME_COLOURS.closed, { outer: '#334155', inner: '#94a3b8' });
  assert.deepEqual(FRAME_COLOURS.idle, { outer: '#065881', inner: '#2cc4ff' });
  const label = (n: number) => list.find((item): item is Extract<Item, { kind: 'text' }> => item.kind === 'text' && item.key === `w${n}-label`);
  assert.deepEqual([label(1)?.text, label(1)?.color], ['1 ✓', SCENE_COLOURS.labelScored]);
  assert.deepEqual([label(2)?.text, label(2)?.color], ['2', FRAME_COLOURS.closed.inner]);
  assert.deepEqual([label(3)?.text, label(4)?.color], ['3', SCENE_COLOURS.label]);
});

test('the drone: front guards orange, rear guards light, filled more when its motors run; the body over its centre', () => {
  const flying = buildList(pilotView(), at(200));
  const guards = flying.filter((item): item is Extract<Item, { kind: 'poly' }> => item.kind === 'poly' && item.key.startsWith('guard-'));
  assert.equal(guards.length, 4);
  for (const g of guards) {
    assert.equal(g.stroke, g.key === 'guard-front' ? SCENE_COLOURS.guardFront : SCENE_COLOURS.guardRear);
    assert.equal(g.fill, SCENE_COLOURS.guardFlying);
    assert.equal(g.pts.length, 12);
  }
  const landed = buildList(pilotView(), at(200, 0, { flying: false }));
  assert.ok(landed.filter((item) => item.kind === 'poly' && item.key.startsWith('guard-')).every((g) => g.kind === 'poly' && g.fill === SCENE_COLOURS.guardLanded));
  // turned right: the front guards on the pilot's right (larger x on the picture)
  const right = buildList(pilotView(), at(200, 90));
  const xs = (key: string) => right.filter((item): item is Extract<Item, { kind: 'poly' }> => item.kind === 'poly' && item.key === key).flatMap((g) => g.pts.map((p) => p[0]));
  const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
  assert.ok(mean(xs('guard-front')) > mean(xs('guard-rear')));
});

test('the chase camera never leaves the net (5 cm inside it), never stands in front of the drone, and always gives a view', () => {
  let cameras = 0;
  for (let x = DRONE.DRONE_RADIUS; x <= DRONE.NET.x - DRONE.DRONE_RADIUS; x += 97) {
    for (let y = DRONE.DRONE_RADIUS; y <= DRONE.NET.y - DRONE.DRONE_RADIUS; y += 63) {
      for (const z of [2.5, 82.5, 247.5]) {
        for (let yaw = 0; yaw < 360; yaw += 15) {
          const camera = chaseCamera({ x, y, z, yaw });
          const [ex, ey, ez] = camera.eye;
          assert.ok(ex >= 5 && ex <= 595 && ey >= 5 && ey <= 395 && ez >= 5 && ez <= 245, `${x} ${y} ${z} ${yaw}: ${camera.eye}`);
          const s = Math.sin((yaw * Math.PI) / 180);
          const c = Math.cos((yaw * Math.PI) / 180);
          assert.ok((ex - x) * s + (ey - y) * c <= 1e-9, 'behind the drone, or beside it');
          const view = makeView(camera, 960, 540);
          for (const v of [view.f, view.r, view.u]) assert.ok(v.every(Number.isFinite) && Math.abs(Math.hypot(...v) - 1) < 1e-9);
          cameras++;
        }
      }
    }
  }
  assert.ok(cameras > 2000, `${cameras}`);
});

/** One entry per call or setting of a 2-D context: its name and its arguments (an object is written as its kind). */
type Entry = Array<string | number | boolean | null>;
function recordingContext(log: Entry[]): CanvasRenderingContext2D {
  const flat = (value: unknown): string | number | boolean | null =>
    value === null || typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean' ? value : `<${typeof value}>`;
  const state: Record<string, unknown> = {};
  const gradient = { addColorStop: (...args: unknown[]) => log.push(['addColorStop', ...args.map(flat)]) };
  return new Proxy(state, {
    get(target, key: string) {
      if (key in target) return target[key];
      return (...args: unknown[]) => {
        log.push([key, ...args.map(flat)]);
        if (key === 'createLinearGradient') return gradient;
        return undefined;
      };
    },
    set(target, key: string, value) {
      log.push([`=${key}`, flat(value)]);
      target[key] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

test('the painter: the sky first (a gradient from ink-800 to ink-700 over the whole picture), then every item in its order', () => {
  const view = pilotView(1280, 720);
  const list = buildList(view, at(200));
  const log: Entry[] = [];
  paintList(recordingContext(log), view, list);
  assert.deepEqual(log.slice(0, 5), [
    ['createLinearGradient', 0, 0, 0, 720],
    ['addColorStop', 0, SCENE_COLOURS.skyTop],
    ['addColorStop', 1, SCENE_COLOURS.skyBottom],
    ['=fillStyle', '<object>'],
    ['fillRect', 0, 0, 1280, 720],
  ]);
  assert.equal(log.filter((e) => e[0] === 'fillRect').length, 1, 'nothing else covers the picture');
  // one fill or stroke at least for every item, in the order of the list
  const fills = log.filter((e) => e[0] === 'fill' || e[0] === 'stroke' || e[0] === 'fillText').length;
  assert.ok(fills >= list.length, `${fills} >= ${list.length}`);
  const colours = log.filter((e) => e[0] === '=fillStyle' || e[0] === '=strokeStyle').map((e) => e[1]);
  assert.equal(colours[1], SCENE_COLOURS.floor, 'the floor is the first thing drawn on the sky');
  // a bar is one outline: two sides and two round ends, filled once
  const bar = list.findIndex((item) => item.kind === 'bar');
  assert.ok(bar >= 0);
  const one: Entry[] = [];
  paintList(recordingContext(one), view, [list[bar]]);
  assert.deepEqual(one.slice(7).map((e) => e[0]), ['beginPath', 'moveTo', 'lineTo', 'arc', 'lineTo', 'arc', 'closePath', '=fillStyle', 'fill']);
});

test('the scene of a run: the drone where the world has it, the fallen balls and the looks of the referee', () => {
  const sim = createDroneSim({ kind: 'coded', program: B.program([B.script(B.whenRunStarts(), [B.droneTakeOff(), B.droneFly('forward', 200)])]) });
  sim.go();
  tickUntil(sim, (s) => s.programEnded);
  const scene = sceneOf(sim);
  const d = sim.world.drone;
  assert.deepEqual(scene.drone, { x: d.x, y: d.y, z: d.z, yaw: d.yaw, flying: isFlying(d) });
  assert.deepEqual(scene.fallen, sim.world.balls.map((b) => b.fallen));
  assert.deepEqual(scene.windows, ['scored', 'idle', 'idle', 'idle']);
  // a list for it, in a picture of a phone (366 x 206) and of a large screen (1680 x 946)
  for (const [w, h] of [[366, 206], [1680, 946]] as const) {
    for (const name of CAMERA_NAMES) assert.ok(buildList(makeView(cameraFor(name, scene.drone), w, h), scene).length > 100);
  }
  // points behind the pilot are not drawn
  const behind: V3 = [300, -400, 150];
  assert.equal(project(pilotView(), behind), null);
});
