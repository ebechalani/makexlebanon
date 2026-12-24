/**
 * The organiser's drawings on the 3D stage (./pieces.ts, ./pieces-data.ts) and how the model of
 * the game elements shows them (./things-model.ts):
 *
 *   - a drawing is a whole solid, standing on the table, with the measures of the 3D-printing file;
 *   - the places where its letter is written lie on its surface, upright, and can be read;
 *   - a bucket and a person of Fire Rescue are shown as drawn: at the true size of the drawing,
 *     where the box of the physics stands, turned and lifted with it - and everything else on the
 *     field is exactly what it is without drawings;
 *   - a drawing whose foot does not stand on the footprint of a body is not used;
 *   - the model disposes of what it made, never of the drawing it was lent.
 *
 * No canvas and no WebGL are needed. Run with:  npx tsx --test src/simulator/ui/stage3d/pieces.test.ts
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Texture, Vector3, type BufferGeometry, type Mesh, type MeshStandardMaterial } from 'three';
import { createEngineSimulation } from '../../core/engine';
import { forever, scripted } from '../../core/test-helpers';
import type { Game, Simulation } from '../../core/types';
import { fireRescueJuniorGame } from '../../fire-rescue-junior/game';
import { BUCKET_HEIGHT, BUCKET_SIZE, PERSON_HEIGHT, PERSON_SIZE } from '../../fire-rescue/field';
import { KIND_BUCKET, KIND_PERSON, fireRescueGame } from '../../fire-rescue/game';
import { lockerRoomGame } from '../../locker-room/game';
import type { Kit, ThingsModel } from './contract';
import { bucketPiece, disposePieces, personPiece, type Piece, type PieceSide } from './pieces';
import { BUCKET_PIECE, PERSON_PIECE, type PieceData } from './pieces-data';
import { createThingsModel } from './things-model';

const NO_CANVAS: Kit = { picture: () => null, anisotropy: 1 };

/** A kit without a canvas that gives pictures all the same, and writes down every text painted on them - and, picture by picture, the ink of each text. */
function writingKit(): { kit: Kit; texts: string[]; sizes: Array<[number, number]>; inks: Map<Texture, string[]> } {
  const texts: string[] = [];
  const sizes: Array<[number, number]> = [];
  const inks = new Map<Texture, string[]>();
  const kit: Kit = {
    anisotropy: 4,
    picture(width, height, draw) {
      const kept: Record<string | symbol, unknown> = {};
      const used: string[] = [];
      const ctx = new Proxy(kept, {
        get(target, key) {
          if (key in target) return target[key];
          if (key === 'measureText') return (text: string) => ({ width: text.length * 6 });
          if (key === 'fillText') return (text: string) => void (texts.push(text), used.push(String(target.fillStyle)));
          return () => ({ addColorStop: () => undefined });
        },
        set(target, key, value) {
          target[key] = value;
          return true;
        },
      });
      draw(ctx as unknown as CanvasRenderingContext2D);
      sizes.push([width, height]);
      const picture = new Texture();
      inks.set(picture, used);
      return picture;
    },
  };
  return { kit, texts, sizes, inks };
}

function matchOn(game: Game<unknown>): Simulation<unknown> {
  const program = scripted(function* () {
    yield* forever();
  });
  return createEngineSimulation({ game, scenario: game.defaultScenario(), program: {} }, program.factory);
}

const DRAWINGS = (): Record<string, Piece> => ({ [KIND_BUCKET]: bucketPiece(), [KIND_PERSON]: personPiece() });
const objectOf = (model: ThingsModel, name: string): Mesh => model.root.children.find((o) => o.name === name) as Mesh;

// =============================================================================================
// The drawings themselves
// =============================================================================================

/** The corners of triangle `t` of a drawing in the frame of the picture (mm): X across, Y up, Z down the mat. */
function cornersOf(data: PieceData, t: number): [Vector3, Vector3, Vector3] {
  const corner = (k: number): Vector3 => {
    const at = data.faces[t * 3 + k]! * 3;
    return new Vector3(data.points[at]! / 100, data.points[at + 2]! / 100, -data.points[at + 1]! / 100);
  };
  return [corner(0), corner(1), corner(2)];
}

/** How far along `along` (a unit vector) a ray from `from` first meets a drawing, mm; Infinity: never. */
function firstMeeting(data: PieceData, from: Vector3, along: Vector3): number {
  let nearest = Infinity;
  const edge1 = new Vector3();
  const edge2 = new Vector3();
  const p = new Vector3();
  const s = new Vector3();
  const q = new Vector3();
  for (let t = 0; t < data.faces.length / 3; t++) {
    const [a, b, c] = cornersOf(data, t);
    edge1.subVectors(b, a);
    edge2.subVectors(c, a);
    p.crossVectors(along, edge2);
    const det = edge1.dot(p);
    if (Math.abs(det) < 1e-9) continue;
    s.subVectors(from, a);
    const u = s.dot(p) / det;
    if (u < -1e-9 || u > 1 + 1e-9) continue;
    q.crossVectors(s, edge1);
    const v = along.dot(q) / det;
    if (v < -1e-9 || u + v > 1 + 1e-9) continue;
    const far = edge2.dot(q) / det;
    if (far > 1e-6) nearest = Math.min(nearest, far);
  }
  return nearest;
}

const OUT: Record<PieceSide, Vector3> = { front: new Vector3(0, 0, -1), back: new Vector3(0, 0, 1), left: new Vector3(-1, 0, 0), right: new Vector3(1, 0, 0) };

test('a drawing is a whole solid that stands on the table, with the measures of the 3D-printing file', () => {
  for (const [name, data, triangles] of [['bucket', BUCKET_PIECE, 44], ['person', PERSON_PIECE, 1830]] as const) {
    assert.equal(data.faces.length, triangles * 3, `${name}: its triangles`);
    assert.equal(data.points.length % 3, 0);
    for (const at of data.faces) assert.ok(Number.isInteger(at) && at >= 0 && at < data.points.length / 3, `${name}: a corner that exists`);
    // every edge is shared by exactly two triangles, once in each direction: closed, and turned outside out
    const edges = new Map<string, number>();
    for (let t = 0; t < triangles; t++) {
      for (let k = 0; k < 3; k++) {
        const a = data.faces[t * 3 + k]!;
        const b = data.faces[t * 3 + ((k + 1) % 3)]!;
        assert.notEqual(a, b, `${name}: no squeezed triangle`);
        edges.set(`${a}>${b}`, (edges.get(`${a}>${b}`) ?? 0) + 1);
      }
    }
    for (const [edge, times] of edges) {
      const [a, b] = edge.split('>');
      assert.equal(times, 1, `${name}: edge ${edge} once`);
      assert.equal(edges.get(`${b}>${a}`), 1, `${name}: edge ${edge} has its other side`);
    }
    // its volume is that of a real thing (outside out: positive)
    let six = 0;
    for (let t = 0; t < triangles; t++) {
      const [a, b, c] = cornersOf(data, t);
      six += a.dot(new Vector3().crossVectors(b, c));
    }
    assert.ok(six / 6 > 1000, `${name}: ${six / 6} mm3`);
  }
  const bucket = bucketPiece();
  const person = personPiece();
  assert.deepEqual(bucket.size, { halfWidth: 20, height: 50, halfDepth: 25, footWidth: 40, footDepth: 40 });
  assert.deepEqual(person.size, { halfWidth: 25, height: 76, halfDepth: 15, footWidth: 40, footDepth: 30 });
  // the foot of each stands on the footprint the rule book gives it: the drawing can take the place of the box
  assert.ok(bucket.size.footWidth <= BUCKET_SIZE && bucket.size.footDepth <= BUCKET_SIZE);
  assert.ok(person.size.footWidth <= PERSON_SIZE && person.size.footDepth <= PERSON_SIZE);
  // (what the README says of the difference between the drawing and the box)
  assert.equal(bucket.size.height - BUCKET_HEIGHT, 10);
  assert.equal(person.size.height - PERSON_HEIGHT, 16);
  for (const piece of [bucket, person]) {
    const box = piece.geometry.boundingBox;
    assert.ok(box);
    assert.equal(box.min.y, 0, 'it stands on the table');
    assert.ok(Math.abs(box.max.y - piece.size.height) < 1e-4);
    const normals = piece.geometry.getAttribute('normal');
    assert.equal(normals.count, piece.geometry.getAttribute('position').count);
    const n = new Vector3();
    for (let i = 0; i < normals.count; i++) assert.ok(Math.abs(n.fromBufferAttribute(normals, i).length() - 1) < 1e-4, 'a normal of length 1');
  }
  // one drawing, made once
  assert.equal(bucketPiece(), bucket);
  disposePieces();
  assert.notEqual(bucketPiece(), bucket, 'after disposePieces it is made again');
  disposePieces();
});

test('the places of the letter lie flat on the outside of the drawing, and nothing of the drawing is in front of them', () => {
  for (const [name, data, piece] of [['bucket', BUCKET_PIECE, bucketPiece()], ['person', PERSON_PIECE, personPiece()]] as const) {
    assert.ok(piece.plates.length >= 2, `${name} has its letter on more than one side`);
    assert.ok(piece.plateSize >= 12, `${name}: a letter that can be read`);
    const half = piece.plateSize / 2;
    for (const plate of piece.plates) {
      const out = OUT[plate.side];
      const right = new Vector3(0, 1, 0).cross(out);
      // the middle, the corners and the middles of the edges, a hair inside the plate
      for (const u of [-1, 0, 1]) {
        for (const v of [-1, 0, 1]) {
          const on = new Vector3(0, plate.height + v * (half - 0.05), 0).addScaledVector(right, u * (half - 0.05));
          const from = on.clone().addScaledVector(out, 200);
          const far = firstMeeting(data, from, out.clone().negate());
          assert.ok(Math.abs(200 - far - plate.out) < 1e-6, `${name}, ${plate.side} (${u}, ${v}): the surface is ${200 - far} mm out, the plate says ${plate.out}`);
        }
      }
      assert.ok(plate.height - half > 0 && plate.height + half < piece.size.height);
    }
    assert.equal(new Set(piece.plates.map((p) => p.side)).size, piece.plates.length, `${name}: one plate a side`);
  }
  disposePieces();
});

// =============================================================================================
// The drawings on the field
// =============================================================================================

/** The bounds of an object in the frame of its thing: across (X), up (Y) and down the mat (Z), from the middle of its base. */
function boundsOf(object: Mesh): { x: [number, number]; y: [number, number]; z: [number, number] } {
  const position = object.geometry.getAttribute('position');
  const b = { x: [Infinity, -Infinity], y: [Infinity, -Infinity], z: [Infinity, -Infinity] } as { x: [number, number]; y: [number, number]; z: [number, number] };
  const p = new Vector3();
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i);
    for (const axis of ['x', 'y', 'z'] as const) {
      b[axis][0] = Math.min(b[axis][0], p[axis]);
      b[axis][1] = Math.max(b[axis][1], p[axis]);
    }
  }
  return b;
}

const near = (a: number, b: number, eps = 0.2): boolean => Math.abs(a - b) <= eps;

test('a bucket and a person of Fire Rescue are shown as drawn, at their true size, where the box of the physics stands', () => {
  for (const game of [fireRescueGame, fireRescueJuniorGame]) {
    const sim = matchOn(game as Game<unknown>);
    const model = createThingsModel(NO_CANVAS, DRAWINGS());
    const plain = createThingsModel(NO_CANVAS);
    model.sync(sim);
    plain.sync(sim);
    const buckets = sim.world.bodies.filter((b) => b.kind === KIND_BUCKET);
    const people = sim.world.bodies.filter((b) => b.kind === KIND_PERSON);
    assert.ok(buckets.length >= 4, `${game.id}: its buckets`);
    if (game === fireRescueGame) assert.equal(people.length, 4);
    assert.equal(model.root.children.length, plain.root.children.length, 'one object per thing, with or without drawings');

    for (const body of sim.world.bodies) {
      const object = objectOf(model, `body:${body.id}`);
      const bounds = boundsOf(object);
      const piece = body.kind === KIND_BUCKET ? bucketPiece() : body.kind === KIND_PERSON ? personPiece() : null;
      if (!piece) {
        // everything else is exactly what it is without drawings
        const other = objectOf(plain, `body:${body.id}`);
        assert.deepEqual(bounds, boundsOf(other), `${body.id} is not changed by the drawings`);
        assert.equal(object.geometry.getAttribute('position').count, other.geometry.getAttribute('position').count);
        continue;
      }
      const what = `${game.id}, ${body.id}`;
      // the true size of the drawing (the letter plates lie a hair off its sides)
      assert.ok(near(bounds.x[0], -piece.size.halfWidth) && near(bounds.x[1], piece.size.halfWidth), `${what} across: ${bounds.x}`);
      assert.ok(near(bounds.z[0], -piece.size.halfDepth) && near(bounds.z[1], piece.size.halfDepth), `${what} along: ${bounds.z}`);
      assert.equal(bounds.y[0], 0, `${what} stands on its base`);
      assert.ok(near(bounds.y[1], piece.size.height, 1e-3), `${what} is as high as it was drawn: ${bounds.y[1]}`);
      assert.ok(bounds.y[1] > body.h, `${what}: higher than the box of the physics (${body.h})`);
      // where the box stands: the middle of its base (X = x of the mat, Y = height, Z = y of the mat)
      const at = new Vector3().setFromMatrixPosition(object.matrix);
      assert.ok(near(at.x, body.x, 1e-6) && near(at.y, body.z, 1e-6) && near(at.z, body.y, 1e-6), `${what} stands at ${at.toArray()}`);
      assert.equal(object.castShadow, true);
    }

    // turned and lifted with its body
    const bucket = buckets[0]!;
    const object = objectOf(model, `body:${bucket.id}`);
    bucket.angle = Math.PI / 2;
    bucket.z = 75;
    bucket.x += 31;
    model.sync(sim);
    assert.equal(objectOf(model, `body:${bucket.id}`), object, 'the very same object is moved');
    const at = new Vector3().setFromMatrixPosition(object.matrix);
    assert.ok(near(at.x, bucket.x, 1e-6) && near(at.y, 75, 1e-6) && near(at.z, bucket.y, 1e-6));
    // a quarter turn to the right: what looked up the mat (-Z) now looks to the right (+X), so the lips (25 mm) lie across
    const lip = new Vector3(0, 49, -25).applyMatrix4(object.matrix);
    assert.ok(near(lip.x, bucket.x + 25, 1e-6) && near(lip.z, bucket.y, 1e-6), `the lip is at ${lip.toArray()}`);

    model.dispose();
    plain.dispose();
  }
  disposePieces();
});

test('the letter of a drawn element is printed on its plates when there is a canvas, and left out without one', () => {
  const sim = matchOn(fireRescueGame as Game<unknown>);
  const { kit, texts, sizes } = writingKit();
  const model = createThingsModel(kit, DRAWINGS());
  model.sync(sim);
  for (const body of sim.world.bodies.filter((b) => b.kind === KIND_BUCKET || b.kind === KIND_PERSON)) {
    const piece = body.kind === KIND_BUCKET ? bucketPiece() : personPiece();
    const object = objectOf(model, `body:${body.id}`);
    const materials = [object.material].flat() as MeshStandardMaterial[];
    assert.equal(materials.length, 2, `${body.id}: the drawing, and its plates`);
    assert.equal(materials[0]!.map, null, 'the drawing is plain, in the colour of the element');
    assert.equal(`#${materials[0]!.color.getHexString()}`, body.fill.toLowerCase());
    assert.ok(materials[1]!.map, 'the plates carry a picture');
    // the two slots cover the whole geometry: the drawing first, then two triangles a plate
    const groups = object.geometry.groups;
    const drawing = piece.geometry.getAttribute('position').count;
    assert.deepEqual(groups.map((g) => [g.start, g.count, g.materialIndex]), [[0, drawing, 0], [drawing, piece.plates.length * 6, 1]]);
    // every plate is read from outside, upright: its triangles look the way of its side
    const position = object.geometry.getAttribute('position');
    const uv = object.geometry.getAttribute('uv');
    piece.plates.forEach((plate, k) => {
      const first = drawing + k * 6;
      const a = new Vector3().fromBufferAttribute(position, first);
      const b = new Vector3().fromBufferAttribute(position, first + 1);
      const c = new Vector3().fromBufferAttribute(position, first + 2);
      const looks = new Vector3().crossVectors(b.clone().sub(a), c.clone().sub(a)).normalize();
      assert.ok(looks.distanceTo(OUT[plate.side]) < 1e-6, `${body.id}, ${plate.side}: the plate looks outwards`);
      // (the picture's top is up: v grows with the height; its left is the reader's left)
      assert.ok(uv.getY(first + 2) > uv.getY(first) && c.y > a.y);
      const right = new Vector3(0, 1, 0).cross(OUT[plate.side]);
      assert.ok(b.clone().sub(a).normalize().distanceTo(right) < 1e-6 && uv.getX(first + 1) > uv.getX(first));
      // a hair off the side, not a plate one would see
      const off = a.dot(OUT[plate.side]) - plate.out;
      assert.ok(off > 0.05 && off < 0.5, `${off} mm off the side`);
    });
  }
  // the four colours of the buckets and of the people, each written once (things of one look share their picture)
  for (const text of ['R', 'G', 'B', 'Y']) assert.ok(texts.filter((t) => t === text).length >= 2, `the letter ${text} is written`);
  assert.ok(sizes.every(([w, h]) => w >= 4 && h >= 4));
  model.dispose();

  // without a canvas: the same shape, both slots plain
  const bare = createThingsModel(NO_CANVAS, DRAWINGS());
  bare.sync(sim);
  const bucket = sim.world.bodies.find((b) => b.kind === KIND_BUCKET)!;
  const materials = [objectOf(bare, `body:${bucket.id}`).material].flat() as MeshStandardMaterial[];
  assert.ok(materials.length === 2 && materials.every((m) => m.map === null));
  assert.equal(materials[0], materials[1]);
  // a body without a letter has no plates at all
  bucket.label = '';
  bare.sync(sim);
  const unlettered = objectOf(bare, `body:${bucket.id}`);
  assert.equal([unlettered.material].flat().length, 1);
  assert.equal(unlettered.geometry.getAttribute('position').count, bucketPiece().geometry.getAttribute('position').count);
  bare.dispose();
  disposePieces();
});

test('the letter on a plate is written in an ink that can be read on the colour of the element: dark on the yellow bucket, white on every other', () => {
  const sim = matchOn(fireRescueGame as Game<unknown>);
  const { kit, inks } = writingKit();
  const model = createThingsModel(kit, DRAWINGS());
  model.sync(sim);
  /** the ink of the letter on the plates of an element */
  const inkOf = (id: string): string => {
    const plates = ([objectOf(model, `body:${id}`).material].flat() as MeshStandardMaterial[])[1]!;
    const used = inks.get(plates.map as Texture) as string[];
    assert.equal(used.length, 1, `${id}: one letter on a plate`);
    return used[0]!;
  };
  const buckets = sim.world.bodies.filter((b) => b.kind === KIND_BUCKET);
  const people = sim.world.bodies.filter((b) => b.kind === KIND_PERSON);
  assert.deepEqual([buckets.map((b) => b.label).sort(), people.map((b) => b.label).sort()], [['B', 'G', 'R', 'Y'], ['B', 'G', 'R', 'Y']]);
  // the yellow bucket is light (#ffe600): white on it is read at 1.3 to 1, the dark ink at 14 to 1
  const yellow = buckets.find((b) => b.label === 'Y')!;
  assert.equal(yellow.fill, '#ffe600');
  assert.equal(inkOf(yellow.id), '#111827', 'the yellow bucket: dark');
  for (const body of [...buckets.filter((b) => b !== yellow), ...people]) assert.equal(inkOf(body.id), '#ffffff', `${body.id} (${body.fill}): white`);
  model.dispose();
  disposePieces();
});

test('a drawing is used only for its own kind, and only where its foot stands on the footprint', () => {
  // no other game has these kinds: with the drawings, their fields are what they are without
  const locker = matchOn(lockerRoomGame as Game<unknown>);
  const a = createThingsModel(NO_CANVAS, DRAWINGS());
  const b = createThingsModel(NO_CANVAS);
  a.sync(locker);
  b.sync(locker);
  for (const body of locker.world.bodies) assert.deepEqual(boundsOf(objectOf(a, `body:${body.id}`)), boundsOf(objectOf(b, `body:${body.id}`)), body.id);
  a.dispose();
  b.dispose();

  // a bucket of another size than the drawing is shown as the model makes buckets, inside its box
  const sim = matchOn(fireRescueGame as Game<unknown>);
  const small = sim.world.bodies.find((body) => body.kind === KIND_BUCKET)!;
  small.w = 30;
  small.l = 30;
  const model = createThingsModel(NO_CANVAS, DRAWINGS());
  model.sync(sim);
  const bounds = boundsOf(objectOf(model, `body:${small.id}`));
  assert.ok(bounds.x[1] <= 15 + 1e-6 && bounds.z[1] <= 15 + 1e-6 && bounds.y[1] <= small.h + 1e-6, 'inside its box');
  // (a larger footprint is fine: the drawing stands on it)
  small.w = 46;
  small.l = 46;
  model.sync(sim);
  assert.ok(near(boundsOf(objectOf(model, `body:${small.id}`)).y[1], 50, 1e-3));
  model.dispose();
  disposePieces();
});

test('the model disposes of what it made of a drawing, and never of the drawing it was lent', () => {
  const sim = matchOn(fireRescueGame as Game<unknown>);
  const drawings = DRAWINGS();
  let lent = 0;
  for (const piece of Object.values(drawings)) piece.geometry.addEventListener('dispose', () => void lent++);
  const model = createThingsModel(NO_CANVAS, drawings);
  model.sync(sim);
  const used = new Set<BufferGeometry>();
  for (const body of sim.world.bodies.filter((b) => b.kind === KIND_BUCKET || b.kind === KIND_PERSON)) used.add(objectOf(model, `body:${body.id}`).geometry);
  // every bucket shares one geometry, every person another - and neither is the drawing itself
  assert.equal(used.size, 2);
  for (const geometry of used) assert.ok(!Object.values(drawings).some((piece) => piece.geometry === geometry), 'a copy, not the drawing');
  const gone = new Map<BufferGeometry, number>();
  for (const geometry of used) geometry.addEventListener('dispose', () => void gone.set(geometry, (gone.get(geometry) ?? 0) + 1));
  model.dispose();
  for (const geometry of used) assert.equal(gone.get(geometry), 1, 'the copy is disposed of once');
  assert.equal(lent, 0, 'the drawing is still whole');
  disposePieces();
  assert.equal(lent, 2, 'until the stage lets go of the drawings');
});
