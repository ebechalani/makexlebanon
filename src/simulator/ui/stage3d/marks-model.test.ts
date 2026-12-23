/**
 * The marks of the 3D stage (./marks-model.ts): what the three switches under the mat show, the
 * start zone and the outline of a start pose that is not allowed.
 *
 *   - what is switched off is not there, and what is not there was never made;
 *   - Zones: one area for every zone of the game, inside its rectangle, in its colour, as
 *     see-through as the view from above fills it; a delivery zone outlined in dashes; a round
 *     zone and a zone with an outline of its own filled to their true shapes;
 *   - the names of the zones (with a kit that can paint): where placeZoneLabels of the view from
 *     above puts them, and turned round for a viewer on the far side of the table;
 *   - Path: a ribbon that passes through every stored point, a gap that stays a gap, new points
 *     written into the buffers that are there, new buffers only when the old ones are full, a
 *     full trail that drops its oldest points, a cleared trail;
 *   - Sensors: the beam starts at the sensor, at the sensor's height, looks where the robot looks
 *     and is as long as beamOf says; the dots of the line sensor; the reach of a colour sensor
 *     fixed to the front, which ends where its range ends; the distance, written beside the beam;
 *   - the air of a fan: whenever it blows, whatever is switched on, cut off at the walls exactly
 *     as the view from above cuts it;
 *   - the start zone while the robot may be placed, the footprint of a refused start pose;
 *   - what it costs: a second picture of the same moment makes nothing, a picture in which only
 *     the robot moved makes nothing, and dispose leaves nothing behind.
 *
 * Under Node there is no canvas: the kit of most tests answers null for a picture, as the kit of
 * the stage does there. The worlds are the games' own, the robot is driven by small scripts
 * through the engine - no example program is opened.
 *
 * Run with:  npx tsx --test src/simulator/ui/stage3d/marks-model.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BufferGeometry,
  Color,
  Material,
  MeshBasicMaterial,
  Object3D,
  PerspectiveCamera,
  SRGBColorSpace,
  Texture,
  Vector3,
  type BufferAttribute,
  type Mesh,
  type Sprite,
  type WebGLRenderer,
} from 'three';
import { createEngineSimulation } from '../../core/engine';
import { DEG, localToWorld, obbCorners, type Rect, type Vec2 } from '../../core/geometry';
import { robotShapesAt } from '../../core/robot';
import { drive, forever, scripted, turn, type Script } from '../../core/test-helpers';
import { PROBE_NAMES, type Game, type Pose, type SensorSnapshot, type Simulation } from '../../core/types';
import { fireChiefGame } from '../../fire-chief/game';
import { fireRescueGame } from '../../fire-rescue/game';
import { lockerRoomGame } from '../../locker-room/game';
import { logistiqueGame } from '../../logistique-intelligente/game';
import { warehouseSortGame } from '../../warehouse-sort/game';
import { STAGE_MARGIN, beamOf, placeZoneLabels, sightPolygon, type StageOptions } from '../render';
import { SENSOR_COLOR_CSS } from '../robot-parts';
import { Trail } from '../trail';
import type { Kit, MarksInput, MarksModel } from './contract';
import { createMarksModel } from './marks-model';

// =============================================================================================
// Matches, and what the marks are asked to show
// =============================================================================================

/** The kit of the stage under Node: it cannot paint. */
const NO_KIT: Kit = { picture: () => null, anisotropy: 1 };

const OFF: StageOptions = { overlays: false, sensors: false, trail: false };
const ZONES: StageOptions = { ...OFF, overlays: true };
const PATH: StageOptions = { ...OFF, trail: true };
const SENSORS: StageOptions = { ...OFF, sensors: true };
const ALL: StageOptions = { overlays: true, sensors: true, trail: true };

const FIRE_RESCUE = fireRescueGame as Game<unknown>;
const FIRE_CHIEF = fireChiefGame as Game<unknown>;
const LOCKER_ROOM = lockerRoomGame as Game<unknown>;
const LOGISTIQUE = logistiqueGame as Game<unknown>;
const WAREHOUSE = warehouseSortGame as Game<unknown>;

interface Match {
  sim: Simulation<unknown>;
  scenario: unknown;
  /** the match runs until the script has ended */
  played(): void;
  /** ... or for this many ticks more */
  ticks(count: number): void;
}

/** A match on a field, not started yet: it plays `play` (left out: nothing). */
function matchOn(game: Game<unknown>, play?: Script): Match {
  let done = false;
  const program = scripted(function* (io) {
    if (play) yield* play(io);
    done = true;
    yield* forever();
  });
  const scenario = game.defaultScenario();
  const sim = createEngineSimulation({ game, scenario, program: {} }, program.factory);
  const run = (until: () => boolean): void => {
    if (sim.status === 'ready') sim.start();
    for (let tick = 0; tick < 6000 && !until(); tick++) {
      sim.step(1);
      sim.drainEvents();
    }
    assert.equal(sim.status, 'running', `${game.id}: the match is still on`);
  };
  return {
    sim,
    scenario,
    played: () => run(() => done),
    ticks(count) {
      let left = count;
      run(() => left-- <= 0);
    },
  };
}

/** What the stage hands to the marks for one picture of `match` (the sensors are read only while their switch is on, as the stage does it). */
function inputOf(match: Match, options: StageOptions, more: Partial<Pick<MarksInput, 'trail' | 'placing' | 'ghost' | 'overlays'>> = {}): MarksInput {
  return {
    sim: match.sim,
    options,
    overlays: more.overlays ?? match.sim.game.overlays(match.scenario),
    trail: more.trail ?? new Trail(),
    placing: more.placing ?? false,
    ghost: more.ghost ?? null,
    sensors: options.sensors ? match.sim.readSensors() : null,
  };
}

// =============================================================================================
// Reading a model
// =============================================================================================

type Drawn = Mesh<BufferGeometry, MeshBasicMaterial>;

/** The part with this name (it must be there). */
function part(marks: MarksModel, name: string): Drawn {
  const found = marks.root.getObjectByName(name);
  assert.ok(found, `the marks have a part called "${name}"`);
  return found as Drawn;
}

const has = (marks: MarksModel, name: string): boolean => marks.root.getObjectByName(name) !== undefined;

/** One of the buffers of a part. */
const bufferOf = (mesh: Drawn, name: 'position' | 'color' | 'uv'): BufferAttribute => mesh.geometry.getAttribute(name) as BufferAttribute;

/** The names of everything that would be drawn: meshes and sprites that are visible, and whose parents all are. */
function shown(marks: MarksModel): string[] {
  const names: string[] = [];
  marks.root.traverseVisible((object) => {
    const kind = object as Partial<Mesh & Sprite>;
    if (kind.isMesh || kind.isSprite) names.push(object.name);
  });
  return names.sort();
}

/** A corner of a drawing: where it is on the mat (x, y), how high above it, and its colour as the buffer has it. */
interface Corner extends Vec2 {
  height: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

/** Every corner of a part, in the order of its buffers, where the stage would draw it. */
function cornersOf(mesh: Drawn): Corner[] {
  mesh.updateWorldMatrix(true, false);
  const position = mesh.geometry.getAttribute('position');
  const colour = mesh.geometry.getAttribute('color') as ReturnType<BufferGeometry['getAttribute']> | undefined;
  const v = new Vector3();
  const out: Corner[] = [];
  for (let i = 0; i < position.count; i++) {
    v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
    out.push({
      x: v.x,
      y: v.z,
      height: v.y,
      r: colour ? colour.getX(i) : 1,
      g: colour ? colour.getY(i) : 1,
      b: colour ? colour.getZ(i) : 1,
      a: colour && colour.itemSize === 4 ? colour.getW(i) : 1,
    });
  }
  return out;
}

type Triangle = [Corner, Corner, Corner];

/** The triangles of a drawing whose buffers list three corners for each. */
function trianglesOf(corners: Corner[]): Triangle[] {
  const out: Triangle[] = [];
  for (let i = 0; i + 2 < corners.length; i += 3) out.push([corners[i], corners[i + 1], corners[i + 2]]);
  return out;
}

const areaOf = ([a, b, c]: Triangle): number => Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
const sum = (values: number[]): number => values.reduce((total, value) => total + value, 0);
const close = (actual: number, expected: number, eps: number, what: string): void =>
  assert.ok(Math.abs(actual - expected) <= eps, `${what}: ${actual} is not within ${eps} of ${expected}`);

/** True when a corner has this colour (a CSS colour, as the view from above names it) and this see-through. */
function coloured(corner: Corner, css: string, alpha: number): boolean {
  const c = new Color(css);
  return Math.abs(corner.r - c.r) < 1e-4 && Math.abs(corner.g - c.g) < 1e-4 && Math.abs(corner.b - c.b) < 1e-4 && Math.abs(corner.a - alpha) < 1e-4;
}

/** The area of a closed outline. */
function areaOfLoop(points: readonly Vec2[]): number {
  let twice = 0;
  points.forEach((p, i) => {
    const q = points[(i + 1) % points.length];
    twice += p.x * q.y - q.x * p.y;
  });
  return Math.abs(twice) / 2;
}

/**
 * How many geometries, materials, textures and objects three.js has numbered so far. (Asking
 * makes one of each: two answers in a row differ by one when nothing else was made in between.)
 */
function made(): { geometries: number; materials: number; textures: number; objects: number } {
  const geometry = new BufferGeometry();
  const material = new MeshBasicMaterial();
  const texture = new Texture();
  const answer = { geometries: geometry.id, materials: material.id, textures: texture.id, objects: new Object3D().id };
  geometry.dispose();
  material.dispose();
  texture.dispose();
  return answer;
}

/** Runs `act` and says that it made no geometry, no material, no texture and no object. */
function makesNothing(act: () => void, what: string): void {
  const before = made();
  act();
  const after = made();
  assert.deepEqual(
    { geometries: after.geometries - before.geometries, materials: after.materials - before.materials, textures: after.textures - before.textures, objects: after.objects - before.objects },
    { geometries: 1, materials: 1, textures: 1, objects: 1 },
    what,
  );
}

/** Everything a model holds that must be freed, each with a note of whether it was. */
function resourcesOf(marks: MarksModel): Array<{ what: string; freed: boolean }> {
  const seen = new Map<object, { what: string; freed: boolean }>();
  const watch = (thing: BufferGeometry | Material | Texture | null | undefined, what: string): void => {
    if (!thing || seen.has(thing)) return;
    const entry = { what, freed: false };
    seen.set(thing, entry);
    (thing as BufferGeometry).addEventListener('dispose', () => {
      entry.freed = true;
    });
  };
  marks.root.traverse((object) => {
    const drawn = object as Partial<Drawn>;
    // (every sprite there is shares one geometry, which belongs to three.js: it is not the marks' to free)
    if (!(object as Partial<Sprite>).isSprite) watch(drawn.geometry, `the geometry of ${object.name}`);
    const material = drawn.material;
    watch(material, `the material of ${object.name}`);
    watch(material?.map, `the picture of ${object.name}`);
  });
  return [...seen.values()];
}

// =============================================================================================
// Off is off
// =============================================================================================

test('with every switch off and no robot to place, nothing is shown - and nothing was made', () => {
  const match = matchOn(FIRE_RESCUE);
  const marks = createMarksModel(NO_KIT);
  assert.equal(marks.root.children.length, 0, 'a new model is empty');
  makesNothing(() => marks.sync(inputOf(match, OFF)), 'a picture with nothing switched on makes nothing');
  assert.deepEqual(shown(marks), []);
  assert.equal(marks.root.children.length, 0);
  marks.dispose();
});

test('a switch that goes off hides its part, and the same part is back when it goes on again', () => {
  const match = matchOn(FIRE_RESCUE);
  const marks = createMarksModel(NO_KIT);
  const trail = new Trail();
  trail.add(100, 100);
  trail.add(200, 100);
  marks.sync(inputOf(match, ALL, { trail, placing: true }));
  assert.deepEqual(shown(marks), ['beam', 'path', 'probes', 'start-zone', 'zones']);
  const parts = ['zones', 'path', 'beam', 'probes', 'start-zone'].map((name) => part(marks, name));
  const geometries = parts.map((mesh) => mesh.geometry);

  makesNothing(() => marks.sync(inputOf(match, OFF, { trail })), 'switching everything off makes nothing');
  assert.deepEqual(shown(marks), []);

  makesNothing(() => marks.sync(inputOf(match, ALL, { trail, placing: true })), 'switching everything on again makes nothing');
  assert.deepEqual(shown(marks), ['beam', 'path', 'probes', 'start-zone', 'zones']);
  parts.forEach((mesh, i) => {
    assert.equal(part(marks, mesh.name), mesh, `${mesh.name} is the same object`);
    assert.equal(mesh.geometry, geometries[i], `${mesh.name} has the same geometry`);
  });

  // each switch on its own
  marks.sync(inputOf(match, ZONES, { trail }));
  assert.deepEqual(shown(marks), ['zones']);
  marks.sync(inputOf(match, PATH, { trail }));
  assert.deepEqual(shown(marks), ['path']);
  marks.sync(inputOf(match, SENSORS, { trail }));
  assert.deepEqual(shown(marks), ['beam', 'probes']);
  marks.dispose();
});

test('nothing of the marks casts or receives a shadow, and what lies on the floor never writes into the depth of the picture', () => {
  const match = matchOn(FIRE_CHIEF, function* (io) {
    io.setDcMotor('M1', 100);
    yield;
  });
  match.played();
  const marks = createMarksModel(NO_KIT);
  const trail = new Trail();
  trail.add(100, 100);
  trail.add(200, 100);
  marks.sync(inputOf(match, ALL, { trail, placing: true, ghost: { x: 300, y: 300, heading: 1 } }));
  let count = 0;
  marks.root.traverse((object) => {
    assert.equal(object.castShadow, false, `${object.name} casts no shadow`);
    assert.equal(object.receiveShadow, false, `${object.name} receives no shadow`);
    const material = (object as Partial<Drawn>).material;
    if (!material) return;
    count++;
    assert.equal(material.depthWrite, false, `${object.name} does not write depth`);
    assert.equal(material.transparent, true, `${object.name} is painted after the things`);
  });
  assert.ok(count >= 9, 'every part was looked at');
  for (const name of ['zones', 'start-zone', 'path', 'ghost']) {
    const mesh = part(marks, name);
    assert.equal(mesh.material.polygonOffset, true, `${name} is pulled towards the viewer`);
    assert.ok(mesh.renderOrder < 0, `${name} is painted before every other see-through thing`);
    // (of the ribbon only the pieces that are drawn: the rest of its buffers is room for later)
    const corners = name === 'path' ? piecesOf(marks).flat() : cornersOf(mesh);
    assert.ok(corners.length > 0, `${name} has something to show`);
    for (const corner of corners) assert.ok(corner.height > 0 && corner.height < 1, `${name} lies a fraction of a millimetre above the mat`);
  }
  marks.dispose();
});

// =============================================================================================
// Zones
// =============================================================================================

/** The triangles of the zones, zone by zone: the see-through ones fill the area, those that are not are its outline. */
function areasOf(marks: MarksModel): Array<{ fill: Triangle[]; line: Triangle[] }> {
  const areas: Array<{ fill: Triangle[]; line: Triangle[] }> = [];
  for (const triangle of trianglesOf(cornersOf(part(marks, 'zones')))) {
    const filling = triangle[0].a < 1;
    const last = areas[areas.length - 1];
    if (filling && (!last || last.line.length > 0)) areas.push({ fill: [triangle], line: [] });
    else if (filling) last.fill.push(triangle);
    else last.line.push(triangle);
  }
  return areas;
}

const inRect = (p: Vec2, rect: Rect, eps: number): boolean => p.x >= rect.x - eps && p.x <= rect.x + rect.w + eps && p.y >= rect.y - eps && p.y <= rect.y + rect.h + eps;

for (const game of [FIRE_RESCUE, LOCKER_ROOM, LOGISTIQUE, WAREHOUSE, FIRE_CHIEF]) {
  test(`Zones on ${game.id}: one area for every zone, inside its rectangle, filled and outlined as the view from above does it`, () => {
    const match = matchOn(game);
    const marks = createMarksModel(NO_KIT);
    const input = inputOf(match, ZONES);
    marks.sync(input);
    assert.deepEqual(shown(marks), ['zones'], 'no names where nothing can paint letters');
    const zones = input.overlays;
    const areas = areasOf(marks);
    assert.equal(areas.length, zones.length, 'one area for every zone');

    /** the width of the outline: read off the first zone that is a plain rectangle with a whole outline */
    let lineWidth = NaN;
    zones.forEach((zone, i) => {
      const { fill, line } = areas[i];
      const what = `${game.id} ${zone.id}`;
      const turned = zone.outline !== undefined && zone.outline.length >= 3;
      const round = !turned && zone.shape === 'ellipse';
      const alpha = !round && zone.kind === 'start' ? 0.1 : 0.3;
      for (const corner of fill.flat()) {
        assert.ok(coloured(corner, zone.color, alpha), `${what}: filled in its colour, ${alpha} see-through`);
        assert.ok(inRect(corner, zone.rect, 1e-3), `${what}: filled inside its rectangle`);
      }
      // the true shape: the rectangle, the ellipse that fills it (drawn with many straight pieces), or the zone's own outline
      const steps = 64;
      const wanted = turned ? areaOfLoop(zone.outline as readonly Vec2[]) : round ? (steps / 2) * Math.sin((2 * Math.PI) / steps) * (zone.rect.w / 2) * (zone.rect.h / 2) : zone.rect.w * zone.rect.h;
      close(sum(fill.map(areaOf)), wanted, wanted * 2e-3, `${what}: the area that is filled`);

      assert.ok(line.length > 0, `${what}: it has an outline`);
      for (const corner of line.flat()) {
        assert.ok(coloured(corner, zone.color, 1), `${what}: outlined in its colour`);
        assert.ok(inRect(corner, zone.rect, 12), `${what}: its outline stays at its rectangle`);
      }
      const perimeter = turned ? sum((zone.outline as readonly Vec2[]).map((p, k, all) => Math.hypot(all[(k + 1) % all.length].x - p.x, all[(k + 1) % all.length].y - p.y))) : 2 * (zone.rect.w + zone.rect.h);
      const painted = sum(line.map(areaOf));
      if (round) return;
      const dashed = zone.kind === 'delivery';
      if (!dashed && !turned && Number.isNaN(lineWidth)) {
        lineWidth = painted / perimeter;
        assert.ok(lineWidth > 2 && lineWidth < 12, `${what}: the outline is a few millimetres wide (${lineWidth})`);
      }
      if (Number.isNaN(lineWidth)) return;
      if (dashed) {
        // dashes of 6 with gaps of 4 (and every corner closed): well over half of the outline, and clearly not all of it
        assert.ok(painted > 0.5 * perimeter * lineWidth && painted < 0.85 * perimeter * lineWidth, `${what}: a delivery zone is outlined in dashes (${painted / (perimeter * lineWidth)})`);
      } else {
        close(painted, perimeter * lineWidth, perimeter * lineWidth * 0.02, `${what}: a whole outline of the same width`);
      }
    });
    assert.ok(!Number.isNaN(lineWidth), 'the game has a zone that is a plain rectangle');
    marks.dispose();
  });
}

test('Zones: the shapes the games bring are all there - a round pad, a turned rectangle, a cross', () => {
  const kinds = (game: Game<unknown>) => game.overlays(game.defaultScenario());
  assert.ok(kinds(WAREHOUSE).some((zone) => zone.shape === 'ellipse'), 'Warehouse Sort has round zones');
  assert.ok(kinds(LOCKER_ROOM).some((zone) => zone.outline?.length === 4 && zone.kind === 'delivery'), 'Locker Room has a turned delivery zone');
  assert.ok(kinds(LOGISTIQUE).some((zone) => (zone.outline?.length ?? 0) > 4), 'Logistique has a zone with corners that point inwards');
});

test('Zones are made once: the same zones in a new list (or in new objects) keep the drawing, other zones replace it', () => {
  const match = matchOn(FIRE_RESCUE);
  const marks = createMarksModel(NO_KIT);
  const zones = match.sim.game.overlays(match.scenario);
  marks.sync(inputOf(match, ZONES, { overlays: zones }));
  const first = part(marks, 'zones');
  const geometry = first.geometry;
  let freed = false;
  geometry.addEventListener('dispose', () => {
    freed = true;
  });

  makesNothing(() => marks.sync(inputOf(match, ZONES, { overlays: zones })), 'the same list again');
  makesNothing(() => marks.sync(inputOf(match, ZONES, { overlays: [...zones] })), 'a new list of the same zones');
  const copies = zones.map((zone) => ({ ...zone, rect: { ...zone.rect } }));
  makesNothing(() => marks.sync(inputOf(match, ZONES, { overlays: copies })), 'new objects that say the same');
  assert.equal(part(marks, 'zones').geometry, geometry);
  assert.equal(freed, false);

  // one zone moved: a new drawing, and the old one is freed
  const moved = zones.map((zone, i) => (i === 3 ? { ...zone, rect: { ...zone.rect, x: zone.rect.x + 40 } } : zone));
  marks.sync(inputOf(match, ZONES, { overlays: moved }));
  assert.notEqual(part(marks, 'zones').geometry, geometry);
  assert.equal(freed, true, 'the drawing of the old zones is freed');
  assert.equal(areasOf(marks).length, zones.length);
  assert.ok(areasOf(marks)[3].fill.flat().every((corner) => inRect(corner, moved[3].rect, 1e-3)), 'the zone is drawn where it is now');

  // no zones at all: nothing to draw
  marks.sync(inputOf(match, ZONES, { overlays: [] }));
  assert.deepEqual(shown(marks), []);
  marks.dispose();
});

// ---- the names (they need a kit that can paint)

/** What a painter wrote: the text, where (pixels of its picture), with which font. */
interface Written {
  text: string;
  x: number;
  y: number;
  font: string;
}

/**
 * A kit that "paints" on paper: its canvas takes every instruction and keeps what was written.
 * A letter is 0.6 of the font's height wide. Its pictures can be painted again, as the pictures
 * of a canvas can.
 */
function paperKit(): { kit: Kit; written: Written[]; pictures: Texture[] } {
  const written: Written[] = [];
  const pictures: Texture[] = [];
  const state: Record<string, unknown> = { font: '10px sans-serif' };
  const fontSize = (): number => Number(/(\d+(?:\.\d+)?)px/.exec(String(state.font))?.[1] ?? 10);
  const context = new Proxy(state, {
    get(target, key) {
      if (key === 'measureText') return (text: string) => ({ width: text.length * fontSize() * 0.6 });
      if (key === 'fillText') return (text: string, x: number, y: number) => void written.push({ text, x, y, font: String(target.font) });
      if (typeof key === 'string' && key in target) return target[key];
      return () => undefined;
    },
    set(target, key, value) {
      target[String(key)] = value;
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
  const kit: Kit = {
    anisotropy: 1,
    picture(width, height, draw) {
      draw(context);
      const picture = new Texture({ width, height, getContext: () => context } as unknown as HTMLCanvasElement);
      // (a picture from a canvas is stored upside down)
      picture.flipY = true;
      pictures.push(picture);
      return picture;
    },
  };
  return { kit, written, pictures };
}

/** A camera that stands on one side of the table and looks at its middle from `tilt` degrees above it: 'near' = at the lower edge of the mat. */
function cameraAt(side: 'near' | 'far' | 'right', tilt = 55): PerspectiveCamera {
  const camera = new PerspectiveCamera(35, 1, 10, 10000);
  const t = tilt * DEG;
  const reach = 2000;
  const flat = reach * Math.cos(t);
  if (side === 'near') camera.position.set(600, reach * Math.sin(t), 600 + flat);
  else if (side === 'far') camera.position.set(600, reach * Math.sin(t), 600 - flat);
  else camera.position.set(600 + flat, reach * Math.sin(t), 600);
  camera.lookAt(600, 0, 600);
  camera.updateMatrixWorld(true);
  return camera;
}

test('the names of the zones lie on the floor where the view from above would put them, tried below their areas first', () => {
  const match = matchOn(FIRE_RESCUE);
  const { kit, written, pictures } = paperKit();
  const marks = createMarksModel(kit);
  const input = inputOf(match, ZONES);
  marks.sync(input);
  assert.deepEqual(shown(marks), ['zone-names', 'zones']);
  const zones = input.overlays;
  assert.deepEqual(
    written.map((w) => w.text),
    zones.map((zone) => zone.label),
    'every name is painted once, in the words of the game',
  );
  assert.equal(pictures.length, 1, 'all names are in one picture');
  const names = part(marks, 'zone-names');
  assert.equal(names.material.map, pictures[0]);
  assert.ok(names.renderOrder > part(marks, 'zones').renderOrder, 'the names are painted after the areas');

  // each name is a four-sided piece of the floor; the letters' box is in its middle
  const corners = cornersOf(names);
  assert.equal(corners.length, zones.length * 2 * 4, 'a piece for every name, and one more for a viewer on the far side');
  const piece = (slot: number): { x: number; y: number; w: number; h: number } => {
    const four = corners.slice(slot * 4, slot * 4 + 4);
    const xs = four.map((c) => c.x);
    const ys = four.map((c) => c.y);
    return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2, w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  };
  // the height of the letters on the mat: a strip is 1.8 letter heights high
  const fontSize = piece(0).h / 1.8;
  assert.ok(fontSize > 20 && fontSize < 45, `letters of a few centimetres (${fontSize})`);
  const paintedFont = Number(/(\d+)px/.exec(written[0].font)?.[1]);
  const textWidth = (label: string): number => ((label.length * paintedFont * 0.6) / paintedFont) * fontSize;
  const gapOf = (below: boolean, i: number, box: { y: number }): number => (below ? box.y - (zones[i].rect.y + zones[i].rect.h) : zones[i].rect.y - (box.y + fontSize));
  // the gap between an area and its name: read off the first name, which has nothing in its way
  const firstBox = { y: piece(0).y - fontSize / 2 };
  const gap = gapOf(true, 0, firstBox);
  assert.ok(gap > 5 && gap < 25, `a name keeps a little away from its area (${gap})`);
  const mat = match.sim.game.mat;
  const stageOf = (edge: number): Rect => ({ x: -STAGE_MARGIN + edge, y: -STAGE_MARGIN + edge, w: mat.width + 2 * (STAGE_MARGIN - edge), h: mat.height + 2 * (STAGE_MARGIN - edge) });
  // (the room of the halo at the edge of the stage is a quarter of a letter height: 3 dots of 12)
  const near = placeZoneLabels(zones, textWidth, fontSize, gap, stageOf(fontSize / 4), 'below');
  zones.forEach((zone, i) => {
    const box = near[i].box as Rect;
    close(piece(i).x, box.x + box.w / 2, 0.01, `${zone.label}: its middle`);
    close(piece(i).y, box.y + box.h / 2, 0.01, `${zone.label}: its height on the mat`);
    assert.ok(piece(i).w > textWidth(zone.label), `${zone.label}: the piece holds all of its letters`);
  });
  for (const corner of corners) assert.ok(corner.height > 0 && corner.height < 1, 'the names lie on the floor');

  // a viewer at the lower edge of the mat reads the first set of pieces ...
  const count = zones.length * 6;
  const look = (camera: PerspectiveCamera): void => names.onBeforeRender(null as never, null as never, camera, names.geometry, names.material, null as never);
  look(cameraAt('near'));
  assert.deepEqual({ ...names.geometry.drawRange }, { start: 0, count });
  // ... one on the far side the second: the same names turned round, tried above their areas first
  look(cameraAt('far'));
  assert.deepEqual({ ...names.geometry.drawRange }, { start: count, count });
  const far = placeZoneLabels(zones, textWidth, fontSize, gap, stageOf(fontSize / 4));
  const uv = names.geometry.getAttribute('uv');
  zones.forEach((zone, i) => {
    const top = far[i].below ? far[i].y - fontSize * 0.72 : far[i].y - fontSize;
    close(piece(zones.length + i).x, far[i].x, 0.01, `${zone.label}, from the far side: its middle`);
    close(piece(zones.length + i).y, top + fontSize / 2, 0.01, `${zone.label}, from the far side: its height on the mat`);
    // turned round: the corner of the picture that was at the left is at the right, the top at the bottom
    const a = i * 4;
    const b = (zones.length + i) * 4;
    close(uv.getX(b), uv.getX(a + 1), 1e-6, 'left and right change places');
    close(uv.getY(b), uv.getY(a + 2), 1e-6, 'top and bottom change places');
    assert.ok(uv.getY(a) > uv.getY(a + 2), 'the top of a name is the top of its strip in a picture that is stored upside down');
  });
  // seen from the side nothing changes, whichever way it was
  look(cameraAt('right'));
  assert.deepEqual({ ...names.geometry.drawRange }, { start: count, count });
  look(cameraAt('near'));
  look(cameraAt('right'));
  assert.deepEqual({ ...names.geometry.drawRange }, { start: 0, count });
  // ... and from straight above, north up, they read as on the view from above
  look(cameraAt('far'));
  look(cameraAt('near', 89.9));
  assert.deepEqual({ ...names.geometry.drawRange }, { start: 0, count });

  makesNothing(() => marks.sync(input), 'the names are not painted again for the next picture');
  assert.equal(written.length, zones.length);
  const resources = resourcesOf(marks);
  marks.dispose();
  assert.deepEqual(resources.filter((r) => !r.freed), [], 'the picture of the names is freed too');
});

test('a name is not written under a wall that runs along the edge of the mat', () => {
  // Logistique intelligente: the start zone is at the lower edge, and the frame of the field stands there
  const match = matchOn(LOGISTIQUE);
  const { kit } = paperKit();
  const marks = createMarksModel(kit);
  const input = inputOf(match, ZONES);
  marks.sync(input);
  const start = input.overlays.findIndex((zone) => zone.kind === 'start');
  const zone = input.overlays[start];
  assert.ok(zone.rect.y + zone.rect.h >= match.sim.game.mat.height - 1, 'the start zone reaches the lower edge of the mat');
  const walls = match.sim.world.walls ?? [];
  assert.ok(walls.some((wall) => obbCorners(wall).some((corner) => corner.y > match.sim.game.mat.height - 60)), 'a wall runs along that edge');
  const corners = cornersOf(part(marks, 'zone-names')).slice(start * 4, start * 4 + 4);
  for (const corner of corners) assert.ok(corner.y < zone.rect.y, `the name is above the start zone (${corner.y})`);
  marks.dispose();
});

// =============================================================================================
// Path
// =============================================================================================

/** The pieces of the ribbon that are drawn: for each, its four corners (start left, start right, end left, end right). */
function piecesOf(marks: MarksModel): Corner[][] {
  const path = part(marks, 'path');
  const corners = cornersOf(path);
  const { start, count } = path.geometry.drawRange;
  assert.equal(start % 6, 0);
  assert.equal(count % 6, 0);
  const index = path.geometry.getIndex();
  assert.ok(index, 'the ribbon has a list of its triangles');
  const out: Corner[][] = [];
  for (let s = start / 6; s < (start + count) / 6; s++) {
    // (two triangles for every piece, of its own four corners)
    const used = new Set<number>();
    for (let k = 0; k < 6; k++) used.add(index.getX(s * 6 + k));
    assert.deepEqual([...used].sort((a, b) => a - b), [s * 4, s * 4 + 1, s * 4 + 2, s * 4 + 3]);
    out.push(corners.slice(s * 4, s * 4 + 4));
  }
  return out;
}

const middle = (a: Vec2, b: Vec2): Vec2 => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const apart = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);

/** Says that the ribbon follows the trail: a piece from every point to the next, and nothing across a gap. */
function followsTrail(marks: MarksModel, trail: Trail, what: string): void {
  const pieces = piecesOf(marks);
  const pts = trail.points;
  assert.equal(pieces.length, Math.max(0, trail.length - 1), `${what}: a piece for every step of the trail`);
  pieces.forEach((piece, i) => {
    const from = { x: pts[2 * i], y: pts[2 * i + 1] };
    const to = { x: pts[2 * i + 2], y: pts[2 * i + 3] };
    if (Number.isNaN(from.x) || Number.isNaN(to.x)) {
      assert.ok(piece.every((corner) => apart(corner, piece[0]) === 0), `${what}: piece ${i} crosses a gap and is nothing`);
      return;
    }
    assert.ok(apart(middle(piece[0], piece[1]), from) < 1e-2, `${what}: piece ${i} starts at its point`);
    assert.ok(apart(middle(piece[2], piece[3]), to) < 1e-2, `${what}: piece ${i} ends at the next point`);
    assert.ok(apart(piece[0], piece[1]) > 4 && apart(piece[2], piece[3]) > 4, `${what}: piece ${i} is a ribbon, not a hair`);
    for (const corner of piece) assert.ok(corner.height > 0 && corner.height < 1, `${what}: the ribbon lies on the floor`);
  });
}

test('Path: the ribbon passes through every point of the trail, bends in one piece, and a gap stays a gap', () => {
  const match = matchOn(FIRE_RESCUE);
  const marks = createMarksModel(NO_KIT);
  const trail = new Trail();
  // nothing to draw yet: the view from above draws no path of fewer than two points either
  trail.add(100, 100);
  marks.sync(inputOf(match, PATH, { trail }));
  assert.equal(piecesOf(marks).length, 0);

  trail.add(150, 100);
  trail.add(200, 100);
  trail.add(200, 160); // a right-angled bend
  trail.breakLine(); // the robot was lifted to another place
  trail.add(400, 400);
  trail.add(440, 430);
  marks.sync(inputOf(match, PATH, { trail }));
  assert.deepEqual(shown(marks), ['path']);
  followsTrail(marks, trail, 'six steps');
  const pieces = piecesOf(marks);
  assert.equal(pieces.length, 6);

  // straight on, the ribbon is as wide as it is; at the bend the two pieces share their corners on the line that halves the bend
  const width = apart(pieces[0][0], pieces[0][1]);
  assert.ok(width > 6 && width < 20, `a ribbon of a few millimetres (${width})`);
  close(apart(pieces[0][2], pieces[0][3]), width, 1e-3, 'straight on: no wider');
  assert.ok(apart(pieces[0][2], pieces[1][0]) < 1e-3 && apart(pieces[0][3], pieces[1][1]) < 1e-3, 'two pieces in a line share their corners');
  close(apart(pieces[2][0], pieces[2][1]), width * Math.SQRT2, 1e-2, 'the bend: the corner is drawn to its point');
  assert.ok(apart(pieces[1][2], pieces[2][0]) < 1e-3 && apart(pieces[1][3], pieces[2][1]) < 1e-3, 'the two pieces of the bend share their corners');
  // the gap: nothing joins (200, 160) and (400, 400)
  const drawn = sum(pieces.map((piece) => areaOf([piece[0], piece[1], piece[2]]) + areaOf([piece[1], piece[2], piece[3]])));
  const steps = [50, 50, 60, 50];
  assert.ok(drawn < sum(steps) * width * 1.05, 'the area of the ribbon is that of its four steps, and no more');
  assert.ok(drawn > sum(steps) * width * 0.95);

  // the colour of the view from above, with its white edge, comes from a small picture across the ribbon
  const picture = part(marks, 'path').material.map;
  assert.ok(picture, 'the ribbon has a picture');
  const data = (picture.image as { data: Uint8Array; width: number }).data;
  const texels = data.length / 4;
  const at = (i: number): number[] => [...data.slice(i * 4, i * 4 + 4)];
  assert.deepEqual(at(texels / 2), [0xc0, 0x26, 0xd3, 255], 'the middle of the ribbon is the colour of the path');
  assert.deepEqual(at(2), [255, 255, 255, Math.round(0.75 * 255)], 'its edge is white, three quarters there');
  assert.equal(at(0)[3], 0, 'and it ends softly');
  assert.equal(at(texels - 1)[3], 0);
  assert.equal(picture.colorSpace, SRGBColorSpace);
  marks.dispose();
});

test('Path: new points are written into the buffers that are there; new buffers come only when the old ones are full, and are twice as large', () => {
  const match = matchOn(FIRE_RESCUE);
  const marks = createMarksModel(NO_KIT);
  const trail = new Trail();
  const step = (i: number): void => void trail.add(50 + i * 5, 300 + 40 * Math.sin(i / 7));
  for (let i = 0; i < 40; i++) step(i);
  marks.sync(inputOf(match, PATH, { trail }));
  const path = part(marks, 'path');
  const geometry = path.geometry;
  const buffer = geometry.getAttribute('position').array;
  const room = geometry.getAttribute('position').count / 4;
  assert.equal(room, 256, 'room for 256 pieces at first');
  followsTrail(marks, trail, '40 points');

  // the same trail again: nothing is written
  const version = bufferOf(path, 'position').version;
  makesNothing(() => marks.sync(inputOf(match, PATH, { trail })), 'a picture of the same path');
  assert.equal(bufferOf(path, 'position').version, version, 'nothing is sent to the graphics card again');

  // point after point, as in a match: always the same buffers, until they are full
  for (let i = 40; i <= 256; i++) {
    step(i);
    makesNothing(() => marks.sync(inputOf(match, PATH, { trail })), `point ${i} goes into the buffers that are there`);
  }
  assert.equal(trail.length, 257);
  assert.equal(path.geometry, geometry);
  assert.equal(geometry.getAttribute('position').array, buffer);
  assert.equal(geometry.drawRange.count, 256 * 6, 'the buffers are full');
  followsTrail(marks, trail, '257 points');
  // (only what is new goes to the graphics card: one range, from the piece before the new one)
  const ranges = bufferOf(path, 'position').updateRanges;
  assert.equal(ranges.length, 1, 'what waits to be sent is one range, however many pictures were not taken');

  let freed = false;
  geometry.addEventListener('dispose', () => {
    freed = true;
  });
  step(257);
  marks.sync(inputOf(match, PATH, { trail }));
  assert.notEqual(path.geometry, geometry, 'the 257th piece needs new buffers');
  assert.equal(freed, true, 'the old buffers are freed');
  assert.equal(path.geometry.getAttribute('position').count / 4, 512, 'twice the room');
  assert.equal(part(marks, 'path'), path, 'the ribbon itself stays');
  followsTrail(marks, trail, '258 points, in new buffers');
  const grown = path.geometry;
  for (let i = 258; i < 400; i++) step(i);
  marks.sync(inputOf(match, PATH, { trail }));
  assert.equal(path.geometry, grown, 'many points in one picture: the same buffers while they fit');
  followsTrail(marks, trail, '400 points');
  marks.dispose();
});

test('Path: a cleared trail empties the ribbon, and the next path starts again at the front of the same buffers', () => {
  const match = matchOn(FIRE_RESCUE);
  const marks = createMarksModel(NO_KIT);
  const trail = new Trail();
  for (let i = 0; i < 30; i++) trail.add(100 + i * 10, 200);
  marks.sync(inputOf(match, PATH, { trail }));
  const geometry = part(marks, 'path').geometry;
  assert.equal(piecesOf(marks).length, 29);

  trail.clear();
  makesNothing(() => marks.sync(inputOf(match, PATH, { trail })), 'clearing makes nothing');
  assert.equal(geometry.drawRange.count, 0, 'nothing of the old path is drawn');

  // cleared and driven on before the next picture: as many changes as before, and still not the old path
  for (let i = 0; i < 30; i++) trail.add(100 + i * 10, 200);
  marks.sync(inputOf(match, PATH, { trail }));
  trail.clear();
  for (let i = 0; i < 31; i++) trail.add(900 - i * 10, 700);
  marks.sync(inputOf(match, PATH, { trail }));
  assert.equal(part(marks, 'path').geometry, geometry);
  assert.equal(geometry.drawRange.start, 0);
  followsTrail(marks, trail, 'the path after a clearing');

  // another trail altogether (a new match): the ribbon is that one's
  const other = new Trail();
  other.add(10, 10);
  other.add(60, 10);
  other.add(60, 70);
  marks.sync(inputOf(match, PATH, { trail: other }));
  followsTrail(marks, other, 'another trail');
  marks.dispose();
});

test('Path: a full trail drops its oldest point for every new one - the ribbon lets go of its oldest piece and keeps its buffers', () => {
  const match = matchOn(FIRE_RESCUE);
  const marks = createMarksModel(NO_KIT);
  const trail = new Trail();
  let n = 0;
  const step = (): void => {
    // a zigzag across the mat, 5 mm for every point
    const lane = Math.floor(n / 200);
    const along = n % 200;
    assert.ok(trail.add(100 + (lane % 2 === 0 ? along : 199 - along) * 5, 100 + lane * 6 + (along === 0 ? 0 : 0.01 * along)), 'the point is stored');
    n++;
  };
  while (trail.length < 30000) step();
  marks.sync(inputOf(match, PATH, { trail }));
  const path = part(marks, 'path');
  const geometry = path.geometry;
  const room = geometry.getAttribute('position').count / 4;
  assert.equal(room, 32768, 'room for a whole match');
  assert.equal(geometry.drawRange.count, 29999 * 6);

  // ten points more: the trail is as long as before, its first ten points are gone
  const first = { x: trail.points[0], y: trail.points[1] };
  for (let i = 0; i < 10; i++) step();
  assert.equal(trail.length, 30000, 'the trail keeps 30000 points');
  assert.notDeepEqual({ x: trail.points[0], y: trail.points[1] }, first);
  makesNothing(() => marks.sync(inputOf(match, PATH, { trail })), 'ten points more on a full trail');
  assert.deepEqual({ ...geometry.drawRange }, { start: 10 * 6, count: 29999 * 6 }, 'the ten oldest pieces are no longer drawn; nothing was moved');
  const check = (what: string): void => {
    const pieces = piecesOf(marks);
    const pts = trail.points;
    for (const i of [0, 1, 2, 14999, 29997, 29998]) {
      assert.ok(apart(middle(pieces[i][0], pieces[i][1]), { x: pts[2 * i], y: pts[2 * i + 1] }) < 1e-2, `${what}: piece ${i} starts at point ${i} of the trail as it is now`);
      assert.ok(apart(middle(pieces[i][2], pieces[i][3]), { x: pts[2 * i + 2], y: pts[2 * i + 3] }) < 1e-2, `${what}: piece ${i} ends at point ${i + 1}`);
    }
  };
  check('after ten more');

  // on and on: when the end of the buffers is reached everything moves to their front - still the same buffers
  for (let i = 0; i < 3000; i++) step();
  makesNothing(() => marks.sync(inputOf(match, PATH, { trail })), 'three thousand points more');
  assert.equal(path.geometry, geometry);
  assert.deepEqual({ ...geometry.drawRange }, { start: 0, count: 29999 * 6 });
  check('after three thousand more');
  for (let i = 0; i < 5; i++) step();
  marks.sync(inputOf(match, PATH, { trail }));
  assert.deepEqual({ ...geometry.drawRange }, { start: 5 * 6, count: 29999 * 6 });
  check('and five more');
  marks.dispose();
});

// =============================================================================================
// Sensors
// =============================================================================================

/** The corners at the end of the beam's fan (the first corner of the drawing is the sensor). */
function beamOfMarks(marks: MarksModel): { sensor: Corner; end: Corner[]; drawn: number } {
  const mesh = part(marks, 'beam');
  const corners = cornersOf(mesh);
  const index = mesh.geometry.getIndex();
  assert.ok(index);
  // the fan: triangles (sensor, end j, end j + 1)
  const end: Corner[] = [];
  let fan = 0;
  while (fan * 3 < index.count && index.getX(fan * 3) === 0) {
    if (fan === 0) end.push(corners[index.getX(1)]);
    end.push(corners[index.getX(fan * 3 + 2)]);
    fan++;
  }
  return { sensor: corners[0], end, drawn: mesh.geometry.drawRange.count / 3 - fan };
}

test('Sensors: the beam starts at the sensor, as high as the sensor is, and is as long as the distance it reads', () => {
  // out of the start zone, turned towards the tower on the left: the sensor sees it
  const match = matchOn(FIRE_RESCUE, function* (io) {
    yield* drive(io, 60);
    yield* turn(io, -52);
    yield* drive(io, 40);
  });
  match.played();
  const marks = createMarksModel(NO_KIT);
  const input = inputOf(match, SENSORS);
  const sensors = input.sensors as SensorSnapshot;
  const u = match.sim.robotConfig.ultrasonic;
  const pose = match.sim.world.robot.pose;
  assert.ok(sensors.ultrasonicCm < 30, `the tower is in front of the sensor (${sensors.ultrasonicCm} cm)`);
  assert.ok(Math.abs(pose.heading) > 0.5, 'the robot is turned');
  marks.sync(input);
  assert.deepEqual(shown(marks), ['beam', 'probes'], 'no number where nothing can paint letters');

  const reading = beamOf(match.sim, sensors);
  const beam = beamOfMarks(marks);
  const origin = localToWorld(pose, u.forward, 0);
  assert.ok(apart(beam.sensor, origin) < 1e-3, 'the beam starts at the face of the sensor');
  close(beam.sensor.height, u.height, 1e-4, 'at the height of the sensor');
  assert.equal(beam.end.length, 17);
  for (const corner of beam.end) {
    close(apart(corner, origin), sensors.ultrasonicCm * 10, 1e-2, 'every ray of the beam is as long as the distance');
    close(apart(corner, origin), reading.range, 1e-2, '... which is the length beamOf gives');
    close(corner.height, u.height, 1e-4, 'the beam is level');
    assert.ok(coloured(corner, '#0ea5e9', 0.26), 'the colour of the beam of the view from above');
  }
  // it looks where the robot looks, half its opening to each side
  assert.ok(apart(beam.end[8], localToWorld(pose, u.forward + reading.range, 0)) < 1e-2, 'its middle ray points straight ahead of the robot');
  const edgeOf = (sign: number): Vec2 => ({ x: origin.x + reading.range * Math.sin(pose.heading + sign * u.halfAngleDeg * DEG), y: origin.y - reading.range * Math.cos(pose.heading + sign * u.halfAngleDeg * DEG) });
  assert.ok(apart(beam.end[0], edgeOf(-1)) < 1e-2, 'its first ray is half the opening to the left');
  assert.ok(apart(beam.end[16], edgeOf(1)) < 1e-2, 'its last ray half the opening to the right');
  // where it met something its end is marked: a band that lies flat and one that stands
  assert.equal(beam.drawn, 64, 'two bands of 16 steps across the end');
  const bands = cornersOf(part(marks, 'beam')).slice(18);
  assert.ok(bands.every((corner) => coloured(corner, '#0284c7', 1)), 'the end is drawn in the darker blue of the view from above');
  assert.ok(bands.every((corner) => apart(corner, origin) <= reading.range + 1e-2), 'nothing of the beam is beyond its end');
  assert.ok(bands.some((corner) => corner.height > u.height + 1) && bands.some((corner) => corner.height < u.height - 1), 'a band stands at the end, to be seen from the side');

  // the robot drives on: the same drawing, moved and reshaped
  const mesh = part(marks, 'beam');
  const geometry = mesh.geometry;
  match.ticks(20);
  const next = inputOf(match, SENSORS);
  makesNothing(() => marks.sync(next), 'a new reading makes nothing');
  assert.equal(part(marks, 'beam'), mesh);
  assert.equal(mesh.geometry, geometry);
  const later = beamOf(match.sim, next.sensors as SensorSnapshot);
  for (const corner of beamOfMarks(marks).end) close(apart(corner, later.origin), later.range, 1e-2, 'the beam is as long as the new distance');
  marks.dispose();
});

test('Sensors: a beam that meets nothing is as long as the view from above draws it, fades away and has no end', () => {
  const match = matchOn(WAREHOUSE);
  const marks = createMarksModel(NO_KIT);
  const input = inputOf(match, SENSORS);
  const sensors = input.sensors as SensorSnapshot;
  const u = match.sim.robotConfig.ultrasonic;
  assert.equal(sensors.ultrasonicCm, u.maxRangeCm, 'nothing in front of the robot');
  marks.sync(input);
  const reading = beamOf(match.sim, sensors);
  assert.equal(reading.sees, false);
  assert.equal(reading.range, 420);
  const beam = beamOfMarks(marks);
  for (const corner of beam.end) {
    close(apart(corner, reading.origin), 420, 1e-2, 'the length of a beam that sees nothing');
    assert.ok(coloured(corner, '#0ea5e9', 0), 'gone at its end');
  }
  assert.ok(coloured(beam.sensor, '#0ea5e9', 0.22), 'clearest at the sensor');
  assert.equal(beam.drawn, 0, 'no band: it ends nowhere');
  marks.dispose();
});

test('Sensors: the four dots of the line sensor ride over the robot, above where the probes are, in the colours of the view from above', () => {
  // a few centimetres ahead of the start pose the two inner probes are on the black line
  const match = matchOn(FIRE_RESCUE, function* (io) {
    yield* drive(io, 120);
  });
  match.played();
  const marks = createMarksModel(NO_KIT);
  const input = inputOf(match, SENSORS);
  const sensors = input.sensors as SensorSnapshot;
  marks.sync(input);
  const config = match.sim.robotConfig;
  const pose = match.sim.world.robot.pose;
  const mesh = part(marks, 'probes');
  assert.equal(mesh.material.depthTest, false, 'the dots are painted over the robot');
  const triangles = trianglesOf(cornersOf(mesh));
  const perDisc = triangles.length / (PROBE_NAMES.length * 3);
  assert.ok(Number.isInteger(perDisc) && perDisc >= 12, 'three round discs for every probe');
  const readings = PROBE_NAMES.map((name) => sensors.probes[name]);
  assert.ok(readings.some((reading) => reading.onLine) && readings.some((reading) => !reading.onLine), 'some probes are on the line and some are not');
  PROBE_NAMES.forEach((name, i) => {
    const reading = sensors.probes[name];
    const spot = localToWorld(pose, config.quadRgb.forward, config.quadRgb.probeOffsets[i]);
    const rgb = new Color().setRGB(reading.rgb.r / 255, reading.rgb.g / 255, reading.rgb.b / 255, SRGBColorSpace);
    const discs = [
      { radius: 6.6, css: '#0f172a' },
      { radius: 5.6, css: reading.onLine ? '#f97316' : '#ffffff' },
      { radius: 3.9, css: `#${rgb.getHexString()}` },
    ];
    discs.forEach((disc, d) => {
      const own = triangles.slice((i * 3 + d) * perDisc, (i * 3 + d + 1) * perDisc);
      for (const triangle of own) {
        assert.ok(apart(triangle[0], spot) < 1e-2, `${name}: a disc round the place of the probe`);
        close(apart(triangle[1], spot), disc.radius, 1e-2, `${name}: disc ${d} is as large as the view from above draws it`);
        for (const corner of triangle) {
          assert.ok(coloured(corner, disc.css, 1), `${name}: disc ${d} is ${disc.css}`);
          assert.ok(corner.height > config.chassisHeight && corner.height < config.chassisHeight + 10, `${name}: just above the robot's top`);
        }
      }
    });
  });

  // the next picture with the same reading writes nothing; another reading writes colours into the same buffer
  const colours = bufferOf(mesh, 'color');
  const version = colours.version;
  makesNothing(() => marks.sync(input), 'the same reading again');
  assert.equal(colours.version, version, 'the same colours are not written again');
  const flipped: SensorSnapshot = { ...sensors, probes: { ...sensors.probes, L2: { ...sensors.probes.L2, onLine: !sensors.probes.L2.onLine } } };
  makesNothing(() => marks.sync({ ...input, sensors: flipped }), 'another reading');
  assert.ok(colours.version > version, 'the new colours are written');
  marks.dispose();
});

test('Sensors: the reach of a colour sensor fixed to the front ends exactly where its range ends; a robot without such a sensor has none', () => {
  const rescue = matchOn(FIRE_RESCUE);
  const without = createMarksModel(NO_KIT);
  without.sync(inputOf(rescue, SENSORS));
  assert.equal(rescue.sim.robotConfig.frontColorSensor.mount, undefined, 'the colour sensor of Fire Rescue is at the claw');
  assert.equal(has(without, 'colour-sight'), false);
  without.dispose();

  const match = matchOn(FIRE_CHIEF, function* (io) {
    yield* drive(io, 200);
    yield* turn(io, 35);
  });
  match.played();
  const marks = createMarksModel(NO_KIT);
  const input = inputOf(match, SENSORS);
  marks.sync(input);
  const sensor = match.sim.robotConfig.frontColorSensor;
  const mount = sensor.mount;
  assert.ok(mount, 'the colour sensor of Fire Chief is fixed to the front');
  const pose = match.sim.world.robot.pose;
  const names = ['colour-sight/edge', 'colour-sight/colour', 'colour-sight/edge-behind', 'colour-sight/colour-behind'];
  assert.deepEqual(shown(marks).filter((name) => name.startsWith('colour-sight')), [...names].sort());
  /** how far ahead of the middle of the axle, and how far to its right, a corner is */
  const ahead = (corner: Corner): number => (corner.x - pose.x) * Math.sin(pose.heading) - (corner.y - pose.y) * Math.cos(pose.heading);
  const aside = (corner: Corner): number => (corner.x - pose.x) * Math.cos(pose.heading) + (corner.y - pose.y) * Math.sin(pose.heading);
  const edge = cornersOf(part(marks, 'colour-sight/edge'));
  const colour = cornersOf(part(marks, 'colour-sight/colour'));
  close(Math.max(...edge.map(ahead)), mount.forward + sensor.rangeMm, 1e-3, 'the far side of the dark edge is the end of the range');
  close(Math.min(...edge.map(ahead)), mount.forward, 1e-3, 'it starts at the face of the sensor');
  assert.ok(Math.max(...colour.map(ahead)) < mount.forward + sensor.rangeMm, 'the colour is inside its edge');
  assert.ok(Math.min(...colour.map(ahead)) >= mount.forward - 1e-3);
  close(Math.max(...edge.map(aside)), -Math.min(...edge.map(aside)), 1e-3, 'it is in the middle of the robot');
  assert.ok(Math.max(...edge.map(aside)) >= 6, 'the bar across the end is wide enough to be seen');
  close((Math.max(...edge.map((c) => c.height)) + Math.min(...edge.map((c) => c.height))) / 2, mount.height, 1e-3, 'at the height of the sensor');
  assert.ok(Math.max(...colour.map((c) => c.height)) < Math.max(...edge.map((c) => c.height)), 'the colour is inside its edge from every side');

  // drawn as the thing it is, and once more, faintly, only where something hides it
  for (const name of names) {
    const mesh = part(marks, name);
    const behind = name.endsWith('-behind');
    assert.equal(mesh.material.opacity < 1, behind, `${name}: ${behind ? 'faint' : 'plain'}`);
    assert.equal(mesh.geometry, part(marks, name.replace('-behind', '')).geometry, `${name}: the same shape`);
  }
  assert.notEqual(part(marks, 'colour-sight/edge').material.depthFunc, part(marks, 'colour-sight/edge-behind').material.depthFunc);

  // white while it reads none, the colour it reads otherwise - on the drawing that is there
  const tint = (name: string): string => `#${part(marks, name).material.color.getHexString()}`;
  assert.equal((input.sensors as SensorSnapshot).frontColor, 'none');
  assert.equal(tint('colour-sight/colour'), '#ffffff');
  assert.equal(tint('colour-sight/edge'), '#0f172a');
  makesNothing(() => marks.sync({ ...input, sensors: { ...(input.sensors as SensorSnapshot), frontColor: 'red' } }), 'another colour');
  assert.equal(tint('colour-sight/colour'), SENSOR_COLOR_CSS.red);
  assert.equal(tint('colour-sight/colour-behind'), SENSOR_COLOR_CSS.red);
  assert.equal(tint('colour-sight/edge'), '#0f172a');
  marks.dispose();
});

test('Sensors: the distance is written beside the end of the beam, in the words of the view from above, and painted again only for another number', () => {
  const match = matchOn(FIRE_RESCUE, function* (io) {
    yield* drive(io, 60);
    yield* turn(io, -52);
    yield* drive(io, 40);
  });
  match.played();
  const { kit, written, pictures } = paperKit();
  const marks = createMarksModel(kit);
  const input = inputOf(match, SENSORS);
  const sensors = input.sensors as SensorSnapshot;
  marks.sync(input);
  assert.deepEqual(shown(marks), ['beam', 'distance', 'probes']);
  assert.deepEqual(written.map((w) => w.text), [`${Math.round(sensors.ultrasonicCm)} cm`]);
  const sprite = marks.root.getObjectByName('distance') as Sprite;
  assert.equal(sprite.isSprite, true, 'the number always faces the viewer');
  assert.equal(sprite.material.depthTest, false, 'and is painted over everything');
  assert.equal(sprite.material.map, pictures[0]);

  // to the right of where the beam ends, clear of it; a little above the beam
  const u = match.sim.robotConfig.ultrasonic;
  const pose = match.sim.world.robot.pose;
  const reading = beamOf(match.sim, sensors);
  const at = { x: sprite.position.x, y: sprite.position.z };
  const ahead = (at.x - pose.x) * Math.sin(pose.heading) - (at.y - pose.y) * Math.cos(pose.heading);
  const aside = (at.x - pose.x) * Math.cos(pose.heading) + (at.y - pose.y) * Math.sin(pose.heading);
  close(ahead, u.forward + reading.range, 1e-3, 'as far ahead as the beam ends');
  const clear = aside - reading.range * Math.tan(reading.half);
  assert.ok(clear > 30 && clear < 120, `beside the beam, a few centimetres clear of it (${clear})`);
  assert.ok(sprite.position.y >= u.height && sprite.position.y < u.height + 40, 'at the height of the beam');
  // as large as the picture it shows, letters of a few centimetres
  close(sprite.scale.x / sprite.scale.y, 256 / 88, 1e-6, 'the picture is not squeezed');
  const letters = (sprite.scale.y * 48) / 88;
  assert.ok(letters > 20 && letters < 45, `letters of a few centimetres (${letters})`);

  // the same number: nothing is painted; another number: painted into the same picture
  makesNothing(() => marks.sync(input), 'the same distance again');
  assert.equal(written.length, 1);
  const version = pictures[0].version;
  makesNothing(() => marks.sync({ ...input, sensors: { ...sensors, ultrasonicCm: Math.round(sensors.ultrasonicCm) + 0.4 } }), 'a few millimetres more: the same number');
  assert.equal(written.length, 1);
  makesNothing(() => marks.sync({ ...input, sensors: { ...sensors, ultrasonicCm: 123.4 } }), 'another distance');
  assert.deepEqual(written.map((w) => w.text), [`${Math.round(sensors.ultrasonicCm)} cm`, '123 cm']);
  assert.equal(pictures.length, 1, 'the picture that is there is painted again');
  assert.ok(pictures[0].version > version, '... and sent to the graphics card again');

  // nothing in front of the sensor: no number (the view from above writes none)
  marks.sync({ ...input, sensors: { ...sensors, ultrasonicCm: u.maxRangeCm } });
  assert.deepEqual(shown(marks), ['beam', 'probes']);
  marks.dispose();
});

test('Sensors: the distance is never written smaller than the view from above writes it', () => {
  const match = matchOn(FIRE_RESCUE);
  const { kit } = paperKit();
  const marks = createMarksModel(kit);
  const input = inputOf(match, SENSORS);
  assert.ok((input.sensors as SensorSnapshot).ultrasonicCm < 100, 'something is in front of the robot at the start');
  marks.sync(input);
  const sprite = marks.root.getObjectByName('distance') as Sprite;
  marks.root.updateMatrixWorld(true);
  const onMat = sprite.scale.y;
  const lettersOnMat = (onMat * 48) / 88;

  /** a picture `height` dots high, taken with a 35 degree lens from `far` mm away */
  const take = (height: number, far: number): void => {
    const camera = new PerspectiveCamera(35, 1, 10, 10000);
    camera.position.set(sprite.position.x, sprite.position.y + far * Math.sin(55 * DEG), sprite.position.z + far * Math.cos(55 * DEG));
    camera.lookAt(sprite.position);
    camera.updateMatrixWorld(true);
    const renderer = { getSize: (target: { x: number; y: number }) => Object.assign(target, { x: height, y: height }) } as unknown as WebGLRenderer;
    sprite.onBeforeRender(renderer, null as never, camera, null as never, sprite.material, null as never);
  };
  /** how high the letters come out in that picture, in dots */
  const onScreen = (height: number, far: number): number => (((sprite.scale.y * 48) / 88) * (height / 2)) / Math.tan((35 * DEG) / 2) / far;

  // a large picture from close by: the number is as large as it is on the mat
  take(1200, 900);
  close(sprite.scale.y, onMat, 1e-9, 'large enough as it is');
  assert.ok(onScreen(1200, 900) > 12);
  // a small stage that shows the whole field: the number is made larger, to 12 dots
  take(400, 2600);
  assert.ok(lettersOnMat * (200 / Math.tan((35 * DEG) / 2) / 2600) < 12, 'on the mat it would be too small to read');
  close(onScreen(400, 2600), 12, 0.1, 'it is written 12 dots high');
  close(sprite.scale.x / sprite.scale.y, 256 / 88, 1e-6, 'the picture is not squeezed');
  // and where it grew, it keeps further away from the beam it is written beside
  const before = sprite.position.clone();
  marks.sync(input);
  assert.ok(sprite.position.distanceTo(before) > 10, 'the larger number moved away from the end of the beam');
  // back to a large picture: back to its size on the mat
  take(1200, 900);
  close(sprite.scale.y, onMat, 1e-9, 'as on the mat again');
  marks.dispose();
});

// =============================================================================================
// The air of a fan
// =============================================================================================

test('the air of a fan is shown whenever the fan blows, whatever is switched on, and is cut off at the walls as the view from above cuts it', () => {
  // out of the START cell, turned towards a wall, and the fan on
  const match = matchOn(FIRE_CHIEF, function* (io) {
    yield* drive(io, 330);
    yield* turn(io, -70);
    yield* drive(io, 200);
  });
  match.played();
  const marks = createMarksModel(NO_KIT);
  marks.sync(inputOf(match, ALL));
  assert.equal(match.sim.world.robot.fanOn, false);
  assert.equal(has(marks, 'fan-air'), false, 'a fan that does not blow has no air - and none was made');

  const blowing = matchOn(FIRE_CHIEF, function* (robot) {
    yield* drive(robot, 330);
    yield* turn(robot, -70);
    yield* drive(robot, 200);
    robot.setDcMotor('M1', 100);
    yield;
    yield;
  });
  blowing.played();
  const sim = blowing.sim;
  assert.equal(sim.world.robot.fanOn, true, 'the fan blows');
  marks.sync(inputOf(blowing, OFF));
  assert.deepEqual(shown(marks), ['fan-air'], 'the air is shown with every switch off');

  const fan = sim.robotConfig.fan;
  assert.ok(fan);
  const pose = sim.world.robot.pose;
  const origin = localToWorld(pose, fan.forward, 0);
  const outline = sightPolygon(origin, pose.heading, fan.coneHalfAngleDeg * DEG, fan.reachMm, sim.world.walls, 21);
  const mesh = part(marks, 'fan-air');
  const corners = cornersOf(mesh).slice(0, mesh.geometry.drawRange.count);
  // the cone: twenty triangles (the fan, the end of one ray, the end of the next)
  for (let k = 0; k < 20; k++) {
    const [apex, one, two] = corners.slice(k * 3, k * 3 + 3);
    assert.ok(apart(apex, origin) < 1e-2, 'the air starts at the fan');
    assert.ok(apart(one, outline[k + 1]) < 1e-2, `ray ${k} ends where the view from above ends it`);
    assert.ok(apart(two, outline[k + 2]) < 1e-2, `ray ${k + 1} ends where the view from above ends it`);
    assert.ok(coloured(apex, '#64748b', 0.42), 'darkest at the fan');
    const reach = apart(one, origin);
    close(one.a, 0.42 + (0.1 - 0.42) * (reach / fan.reachMm), 1e-4, 'fainter the further from the fan');
  }
  const reaches = outline.slice(1).map((p) => apart(p, origin));
  assert.ok(Math.min(...reaches) < fan.reachMm - 50, 'a wall cuts some of the air off');
  // (the thin line round the cone is a rectangle along each side: its far corners are a hair further away than the side is long)
  for (const corner of corners) assert.ok(apart(corner, origin) <= fan.reachMm + 0.1, `nothing of the air is beyond its reach (${apart(corner, origin)})`);
  // level, at the height the fixed colour sensor has (the fan blows at what that sensor reads)
  const height = sim.robotConfig.frontColorSensor.mount?.height;
  assert.ok(height !== undefined);
  for (const corner of corners) close(corner.height, height, 1e-3, 'the air is level');

  // the lines of air move: the next moment the same buffers hold another drawing
  const geometry = mesh.geometry;
  const before = Array.from(geometry.getAttribute('position').array as Float32Array);
  blowing.ticks(7);
  makesNothing(() => marks.sync(inputOf(blowing, OFF)), 'the next moment of the air');
  assert.equal(mesh.geometry, geometry);
  assert.notDeepEqual(Array.from(geometry.getAttribute('position').array as Float32Array), before, 'the lines have moved');

  // the fan stops: the air is gone
  marks.sync(inputOf(match, OFF));
  assert.deepEqual(shown(marks), []);
  marks.dispose();
});

test('the lines of air stay inside the cone and in front of the walls', () => {
  const match = matchOn(FIRE_CHIEF, function* (io) {
    yield* drive(io, 330);
    yield* turn(io, -70);
    yield* drive(io, 200);
    io.setDcMotor('M1', 100);
    yield;
  });
  match.played();
  const sim = match.sim;
  const fan = sim.robotConfig.fan;
  assert.ok(fan);
  const marks = createMarksModel(NO_KIT);
  let lines = 0;
  let cut = false;
  for (let moment = 0; moment < 12; moment++) {
    match.ticks(5);
    marks.sync(inputOf(match, OFF));
    const pose = sim.world.robot.pose;
    const origin = localToWorld(pose, fan.forward, 0);
    const half = fan.coneHalfAngleDeg * DEG;
    const outline = sightPolygon(origin, pose.heading, half, fan.reachMm, sim.world.walls, 21);
    const mesh = part(marks, 'fan-air');
    const corners = cornersOf(mesh).slice(0, mesh.geometry.drawRange.count);
    // after the cone (20 triangles) and its outline (22 bands of two triangles) come the lines
    const waves = corners.slice(20 * 3 + 22 * 6);
    lines += waves.length;
    for (const corner of waves) {
      const reach = apart(corner, origin);
      const angle = Math.atan2((corner.x - origin.x) * Math.cos(pose.heading) + (corner.y - origin.y) * Math.sin(pose.heading), (corner.x - origin.x) * Math.sin(pose.heading) - (corner.y - origin.y) * Math.cos(pose.heading));
      // (a thick stroke close to the fan starts at the fan itself: a corner there has no angle)
      assert.ok(reach < 1e-3 || Math.abs(angle) <= half * 0.8 + 1e-3, `a line is narrower than the cone (${angle / DEG} degrees at ${reach} mm)`);
      if (reach < 1e-3) continue;
      // every corner of a line is on one of the rays of the cone, and no further from the fan than that ray reaches
      const ray = ((angle + half) / (2 * half)) * 20;
      const k = Math.round(ray);
      close(ray, k, 1e-3, 'a corner of a line is on a ray of the cone');
      const most = apart(outline[k + 1], origin);
      assert.ok(reach <= most + 1e-2, `a line ends where a wall cut the cone off (${reach} > ${most})`);
      cut ||= reach < fan.reachMm - 50 && Math.abs(reach - most) < 1e-2;
    }
  }
  assert.ok(lines > 0, 'there were lines to look at');
  assert.ok(cut, 'and one of them was cut off at a wall');
  marks.dispose();
});

// =============================================================================================
// Placing the robot
// =============================================================================================

test('while the robot may be placed the start zone is outlined: white and dark by turns, two reds when the wanted pose is not allowed', () => {
  for (const game of [FIRE_RESCUE, FIRE_CHIEF, LOCKER_ROOM]) {
    const match = matchOn(game);
    const marks = createMarksModel(NO_KIT);
    marks.sync(inputOf(match, OFF, { placing: true }));
    assert.deepEqual(shown(marks), ['start-zone'], game.id);
    const zone = match.sim.game.startZone;
    const mesh = part(marks, 'start-zone');
    const corners = cornersOf(mesh);
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    // a band on the outline of the zone, half of it on each side
    const half = zone.x - Math.min(...xs);
    assert.ok(half > 1 && half < 8, `${game.id}: a line of a few millimetres (${2 * half})`);
    close(Math.max(...xs), zone.x + zone.w + half, 1e-2, `${game.id}: the right side`);
    close(Math.min(...ys), zone.y - half, 1e-2, `${game.id}: the far side`);
    close(Math.max(...ys), zone.y + zone.h + half, 1e-2, `${game.id}: the near side`);
    const inner: Rect = { x: zone.x + half + 0.01, y: zone.y + half + 0.01, w: zone.w - 2 * half - 0.02, h: zone.h - 2 * half - 0.02 };
    assert.ok(!corners.some((corner) => inRect(corner, inner, 0)), `${game.id}: nothing of it is inside the zone`);

    const triangles = trianglesOf(corners);
    const light = triangles.filter((t) => coloured(t[0], '#ffffff', 0.95));
    const dark = triangles.filter((t) => coloured(t[0], '#0f172a', 0.75));
    assert.equal(light.length + dark.length, triangles.length, `${game.id}: white and dark, nothing else`);
    // 6 dots of white, 9 of dark, all round the zone without a gap
    const share = sum(light.map(areaOf)) / sum(triangles.map(areaOf));
    assert.ok(share > 0.35 && share < 0.45, `${game.id}: two fifths of the line are white (${share})`);
    assert.ok(sum(triangles.map(areaOf)) >= 2 * (zone.w + zone.h) * 2 * half * 0.99, `${game.id}: the line goes all round the zone`);

    // a wanted pose that is not allowed: the same drawing in red and pale red
    const geometry = mesh.geometry;
    const buffer = geometry.getAttribute('color').array;
    // (the first refused pose there ever is makes its own outline; from then on nothing is made)
    marks.sync(inputOf(match, OFF, { placing: true, ghost: { x: 300, y: 300, heading: 0 } }));
    marks.sync(inputOf(match, OFF, { placing: true }));
    makesNothing(() => marks.sync(inputOf(match, OFF, { placing: true, ghost: { x: 300, y: 300, heading: 0 } })), `${game.id}: turning red makes nothing`);
    assert.equal(mesh.geometry, geometry);
    assert.equal(geometry.getAttribute('color').array, buffer);
    const red = trianglesOf(cornersOf(mesh));
    assert.equal(red.filter((t) => coloured(t[0], '#dc2626', 1)).length, light.length, `${game.id}: red where it was white`);
    assert.equal(red.filter((t) => coloured(t[0], '#fecaca', 1)).length, dark.length, `${game.id}: pale red where it was dark`);
    // ... and back
    marks.sync(inputOf(match, OFF, { placing: true }));
    assert.equal(trianglesOf(cornersOf(mesh)).filter((t) => coloured(t[0], '#ffffff', 0.95)).length, light.length);

    // the match has begun: no start zone
    marks.sync(inputOf(match, OFF));
    assert.deepEqual(shown(marks), [], game.id);
    marks.dispose();
  }
});

test('a start pose that is not allowed is outlined in red where it is: the footprint of the robot, its claw open', () => {
  for (const game of [FIRE_RESCUE, FIRE_CHIEF]) {
    const match = matchOn(game);
    const marks = createMarksModel(NO_KIT);
    const ghost: Pose = { x: 700, y: 560, heading: 0.6 };
    marks.sync(inputOf(match, OFF, { placing: true, ghost }));
    assert.deepEqual(shown(marks), ['ghost', 'start-zone'], game.id);
    const mesh = part(marks, 'ghost');
    const config = match.sim.robotConfig;
    const shapes = robotShapesAt(config, ghost);
    assert.equal(shapes.length, config.gripper.enabled ? 3 : 1, `${game.id}: the body, and with a claw its two fingers`);
    const triangles = trianglesOf(cornersOf(mesh));
    const fill = triangles.filter((t) => coloured(t[0], '#dc2626', 0.22));
    const line = triangles.filter((t) => coloured(t[0], '#dc2626', 1));
    assert.equal(fill.length + line.length, triangles.length, `${game.id}: red, filled see-through and outlined`);
    assert.equal(fill.length, shapes.length * 2);
    for (const shape of shapes) {
      for (const corner of obbCorners(shape)) {
        assert.ok(fill.flat().some((c) => apart(c, corner) < 1e-2), `${game.id}: a corner of the footprint at (${corner.x}, ${corner.y})`);
      }
    }
    close(sum(fill.map(areaOf)), sum(shapes.map((shape) => shape.w * shape.l)), 0.5, `${game.id}: the area of the footprint`);
    // the outline: dashes of 7 with gaps of 4 (corners closed)
    const perimeter = sum(shapes.map((shape) => 2 * (shape.w + shape.l)));
    const width = (mesh.geometry.boundingBox ?? (mesh.geometry.computeBoundingBox(), mesh.geometry.boundingBox))!.max.x - config.chassisWidth / 2;
    assert.ok(width > 1 && width < 8, `${game.id}: half a line of a few millimetres beyond the body (${width})`);
    const painted = sum(line.map(areaOf)) / (perimeter * 2 * width);
    assert.ok(painted > 0.55 && painted < 0.95, `${game.id}: outlined in dashes (${painted})`);

    // the pointer moves on: the same drawing, moved and turned
    const geometry = mesh.geometry;
    const next: Pose = { x: 240, y: 900, heading: -2.2 };
    makesNothing(() => marks.sync(inputOf(match, OFF, { placing: true, ghost: next })), `${game.id}: another refused pose makes nothing`);
    assert.equal(mesh.geometry, geometry);
    const moved = trianglesOf(cornersOf(mesh)).filter((t) => coloured(t[0], '#dc2626', 0.22));
    for (const shape of robotShapesAt(config, next)) {
      for (const corner of obbCorners(shape)) assert.ok(moved.flat().some((c) => apart(c, corner) < 1e-2), `${game.id}: the footprint is at the new pose`);
    }

    // a pose that is allowed: no outline
    marks.sync(inputOf(match, OFF, { placing: true }));
    assert.deepEqual(shown(marks), ['start-zone'], game.id);
    marks.dispose();
  }
});

// =============================================================================================
// What it costs
// =============================================================================================

test('a second picture of the same moment makes no geometry, no material and no texture - with everything switched on', () => {
  for (const game of [FIRE_RESCUE, LOCKER_ROOM, LOGISTIQUE, WAREHOUSE]) {
    const match = matchOn(game);
    for (const kit of [NO_KIT, paperKit().kit]) {
      const marks = createMarksModel(kit);
      const trail = new Trail();
      for (let i = 0; i < 50; i++) trail.add(100 + i * 6, 300);
      const input = inputOf(match, ALL, { trail, placing: true, ghost: { x: 400, y: 400, heading: 0.3 } });
      marks.sync(input);
      makesNothing(() => marks.sync(input), `${game.id}: the same input again`);
      makesNothing(() => marks.sync(input), `${game.id}: and again`);
      // (the stage reads the sensors anew for every picture, and may hand over a new list of the same zones)
      makesNothing(() => marks.sync(inputOf(match, ALL, { trail, placing: true, ghost: { x: 400, y: 400, heading: 0.3 } })), `${game.id}: the same moment, asked anew`);
      marks.dispose();
    }
  }
});

test('a match that runs with everything switched on makes nothing after its first picture: the robot is followed, the path grows', () => {
  // Fire Chief: every part there is - the fan blows, the colour sensor is fixed to the front
  const match = matchOn(FIRE_CHIEF, function* (io) {
    io.setDcMotor('M1', 100);
    yield* drive(io, 330);
    yield* turn(io, -70);
    yield* drive(io, 200);
  });
  const { kit, pictures } = paperKit();
  const marks = createMarksModel(kit);
  const trail = new Trail();
  const pose = match.sim.world.robot.pose;
  trail.add(pose.x, pose.y);
  match.ticks(3);
  trail.add(pose.x, pose.y);
  marks.sync(inputOf(match, ALL, { trail }));
  assert.deepEqual(shown(marks), ['beam', 'colour-sight/colour', 'colour-sight/colour-behind', 'colour-sight/edge', 'colour-sight/edge-behind', 'distance', 'fan-air', 'path', 'probes', 'zone-names', 'zones']);
  const parts = marks.root.children.slice();
  const before = made();
  let pictureCount = 0;
  for (let frame = 0; frame < 120; frame++) {
    match.ticks(2);
    trail.add(pose.x, pose.y);
    marks.sync(inputOf(match, ALL, { trail }));
    pictureCount++;
  }
  const after = made();
  assert.ok(trail.length > 40 && trail.length < 250, `the robot drove (${trail.length} points)`);
  assert.deepEqual(
    { geometries: after.geometries - before.geometries, materials: after.materials - before.materials, textures: after.textures - before.textures, objects: after.objects - before.objects },
    { geometries: 1, materials: 1, textures: 1, objects: 1 },
    `${pictureCount} pictures of a running match made nothing`,
  );
  assert.deepEqual(marks.root.children, parts, 'the same parts as in the first picture');
  assert.equal(pictures.length, 2, 'one picture for all names, one for the distance');
  marks.dispose();
});

test('dispose leaves nothing: every geometry, material and picture is freed, and the root is empty', () => {
  const match = matchOn(FIRE_CHIEF, function* (io) {
    io.setDcMotor('M1', 100);
    yield* drive(io, 100);
  });
  match.played();
  for (const kit of [NO_KIT, paperKit().kit]) {
    const marks = createMarksModel(kit);
    const trail = new Trail();
    for (let i = 0; i < 300; i++) trail.add(100 + i * 5, 300);
    marks.sync(inputOf(match, ALL, { trail, placing: true, ghost: { x: 400, y: 400, heading: 0.3 } }));
    const names = ['beam', 'colour-sight', 'fan-air', 'ghost', 'path', 'probes', 'start-zone', 'zones'];
    for (const name of names) assert.ok(has(marks, name), `${name} is there`);
    const resources = resourcesOf(marks);
    // the geometry and the material of every part, the shapes two parts share counted once, and the pictures
    assert.ok(resources.length >= 20, `there is something to free (${resources.length})`);
    assert.ok(resources.some((r) => r.what === 'the picture of path'), 'the picture across the ribbon is one of them');
    marks.dispose();
    assert.deepEqual(resources.filter((r) => !r.freed).map((r) => r.what), [], 'everything is freed');
    assert.equal(marks.root.children.length, 0, 'the root is empty');
    assert.deepEqual(shown(marks), []);
    // a second time does no harm, and the model can be used again
    marks.dispose();
    marks.sync(inputOf(match, ALL, { trail }));
    assert.ok(has(marks, 'zones') && has(marks, 'path') && has(marks, 'beam'));
    const again = resourcesOf(marks);
    marks.dispose();
    assert.deepEqual(again.filter((r) => !r.freed), []);
    assert.equal(marks.root.children.length, 0);
  }
  // a model that never showed anything
  const empty = createMarksModel(NO_KIT);
  empty.dispose();
  assert.equal(empty.root.children.length, 0);
});
