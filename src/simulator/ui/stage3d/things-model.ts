/**
 * What stands on the field, in the 3D picture: the game elements (World.bodies), the fixed walls
 * (World.walls) and what the referee holds or has put on the robot (World.props).
 *
 * WHAT A THING IS. In the physics every thing is an upright box: a footprint `w` (across) x `l`
 * (along its heading) centred on (x, y), turned by `angle`, from `z` to `z + h` above the mat.
 * That box is the outer measure of what is drawn here: nothing is drawn larger than its box, and
 * its base and its top are where the box has them, because things are stacked on tops and gripped
 * at their sides. INSIDE the box each kind of thing gets the shape of the real object:
 *
 *   a platform that is no cube   a tower: a pedestal with a foot and a cap (Fire Rescue)
 *   kind 'person'                a figure: a stand, a body, shoulders and a round white head
 *   kind 'cube'                  a block with round edges, its letter on the top and on its sides
 *   kind 'fire-target'           the wooden flame of Fire Chief on its foot
 *   kind 'tower-support'         a slab of plywood (a side of a letter tower of Fire Fighter)
 *   anything else one can grip   a bucket: round, open, darker inside
 *   anything else                a clean block in its own colour
 *
 * THE ORGANISER'S DRAWINGS. Whoever makes the model can hand it drawings (./pieces.ts), by kind of
 * body. A body of such a kind is then shown as its drawing, at the true size of the drawing and
 * standing where the box stands - also where the drawing is larger than the box (the real bucket
 * of Fire Rescue is higher than the box the rule book gives it). That is the one case in which
 * something is drawn outside its box: the picture then shows more than the physics touches. A
 * drawing whose foot does not fit on the footprint of the body is not used.
 *
 * The kind is decided as drawBody decides it in ../render.ts (the view from above), in the same
 * order, from Body.kind and its flags - never from the game. A wall is a board or a beam in its
 * own colour; a referee's prop is a glass box when it rides on top of the robot (the Team Box:
 * the robot must still be seen under it), a card when it is thin, and a block otherwise (the
 * letter flap of a tower).
 *
 * LETTERS. A student knows every thing from the view from above, so the top of a thing is painted
 * by the very painter of that view (drawBody, into a picture from the kit) and laid on from above:
 * seen from straight above, a thing looks as it always did. Towers, cubes, buckets, cards, flaps
 * and the box on the robot carry their name on their sides too: a low camera sees no top, and what
 * stands on a tower covers the name on it. Where the kit has no canvas (a test under Node) the
 * lettering is left out and everything else is as always.
 *
 * WHAT IS KEPT. One object per thing, child of `root`, named 'body:<id>', 'wall:<id>' or
 * 'prop:<id>', its origin at the middle of the thing's base. It is kept for as long as a thing
 * with that id and the same look is on the field - also when the simulation object is replaced at
 * Start and Reset. Geometries, materials and pictures are shared between things that look the same
 * and are counted: what nothing uses any more is disposed of at the end of the sync() in which the
 * last thing that used it went. A sync() in which nothing appeared, went or changed its look only
 * moves what has moved.
 *
 * TALL WALLS. A wall taller than 100 mm (the maze of Fire Chief: 150 mm) hides the field behind
 * it. seeOverWalls(eye) gives such a wall one of three looks, by where the camera is:
 *
 *   a wall    all of wood - as long as it hides no more than a hand's breadth of the mat;
 *   a pane    its foot stays a line of wood on the mat and its top edge a thin line, so that one
 *             still sees where it stands and how high it is; between the two, its face is no more
 *             than a breath of its colour, and the mat behind it keeps its own colours;
 *   a frame   the two lines and no face at all - when the eye is very near to it (its face would
 *             lie over much of the picture), and when it stands in front of the robot (where the
 *             robot is, sync() has read): the robot and the floor round it are always seen in
 *             their true colours.
 *
 * The thin line of the top fades out where it comes near to the eye: a hand's breadth in front of
 * the lens the thinnest line is a bar across the picture. In all three looks a wall casts its
 * whole shadow.
 *
 * Buildable under Node: nothing here touches window, document or a canvas; everything that needs
 * one goes through the kit.
 */
import { BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, RepeatWrapping, ShapeUtils, Vector2, type Material, type Texture } from 'three';
import type { Body, FixedWall, RefereeProp, RobotConfig } from '../../core/types';
import { inkOn, parseHex, rgbCss, shade } from '../format';
import { SEE_THROUGH_FROM } from '../relief';
import { bodyInk } from '../relief-list';
import { CUBE_KIND, FIRE_KIND, FONT, drawBody, haloText } from '../render';
import type { Kit, Sim3D, ThingsModel } from './contract';
import type { Piece, PieceSide } from './pieces';
import { placeAhead, placeOf, turnOf } from './space';

// =============================================================================================
// The words and numbers of the look
// =============================================================================================

/** The kind of body that is a person (KIND_PERSON in fire-rescue/game.ts; drawBody tests the same word). */
export const PERSON_KIND = 'person';
/** The kind of body that is one side of a letter tower (KIND_SUPPORT in fire-fighter/game.ts - a test keeps the two words the same). */
export const SUPPORT_KIND = 'tower-support';

/** The corners of a footprint are round, as drawBody draws them: 5 mm for a tower, 6 mm for everything else. */
const TOWER_CORNER = 5;
const CORNER = 6;
/** Half a round corner is made of this many straight pieces. */
const CORNER_STEPS = 3;
/** A rounded top edge is made of this many rows. */
const ROUND_STEPS = 3;
/** A round thing (a bucket, a body, a head) has this many sides. */
const AROUND = 28;

/** A picture has this many pixels per millimetre of the thing, but no more than LARGEST_PICTURE pixels on its longer side. */
const PIXELS_PER_MM = 5;
const LARGEST_PICTURE = 320;

/**
 * The picture of the view from above is laid on a top a little large, so that the dark outline
 * drawBody draws round a footprint (1.6 mm wide, half of it inside) falls off the edge: in the
 * view from above it parts a thing from the mat, here the thing has sides that do that.
 */
const TOP_PART = 0.96;

/** The ink and the halo of the words on what the referee holds (drawProps in ../render.ts). */
const PROP_INK = '#0f172a';
const PROP_HALO = 'rgba(255, 255, 255, 0.85)';

/** The inner flames of the fire: the colours of the flame sign of the view from above. */
const FLAME_MIDDLE = '#f97316';
const FLAME_HEART = '#fbbf24';

/** A prop thinner than this is a card: it has two faces and no top to write on. */
const CARD_THICKNESS = 5;
/**
 * How see-through the glass of a box on the robot is: a tint of its colour and no more. (A low
 * camera sees it before the dark round the table: a third of orange on that is brown, and the box
 * a block.)
 */
const GLASS_OPACITY = 0.2;
/**
 * How see-through the face of a pane (a tall wall the camera looks over) is: a breath of the
 * wall's colour. Through two panes, one behind the other, a white mat is still white.
 */
const PANE_OPACITY = 0.1;
/** What is left of the top edge of a pane: a line this high (mm). */
const TOP_LINE = 3;
/**
 * That line fades out near the eye: nothing of it is left LINE_GONE mm from the eye, and all of
 * it from LINE_WHOLE on. (The camera that stands close to the robot is as high as the walls of
 * Fire Chief: without this, the line of a wall it passes would be a bar across the picture.)
 */
const LINE_GONE = 50;
const LINE_WHOLE = 180;
/**
 * A tall wall becomes a pane when it hides more than HIDES_FROM mm of the mat behind it, and a
 * wall again when it hides less than HIDES_UNTIL (two numbers, here and below, so that a camera
 * that rests at a limit does not make the wall flicker).
 */
const HIDES_FROM = 45;
const HIDES_UNTIL = 30;
/** "Behind the wall" is looked at this far from its face: is that still on the mat? */
const BEHIND = 40;
/**
 * A tall wall is a frame - no face at all - while the eye is nearer to it than NEAR_FROM mm
 * (NEAR_UNTIL to have its face again). An eye that is lower than its top cannot look over it, and
 * sees all that is behind it through its face: for such an eye the limits are LOW_FROM and
 * LOW_UNTIL.
 */
const NEAR_FROM = 250;
const NEAR_UNTIL = 290;
const LOW_FROM = 420;
const LOW_UNTIL = 460;
/**
 * ... and while it stands in front of the robot: it hides some of the robot, or of the floor
 * within ROOM_FROM mm of it (ROOM_UNTIL to have its face again).
 */
const ROOM_FROM = 15;
const ROOM_UNTIL = 45;
/**
 * An eye that is no higher than the top of a wall cannot look over it: what that wall hides of the
 * floor has no end. (For the arithmetic it ends this many times as far from the eye as the wall is.)
 */
const NO_END = 1e4;

const DEG = Math.PI / 180;

// =============================================================================================
// Shapes: outlines seen from above, raised row by row
// =============================================================================================

/** A point of an outline seen from above: where it is, which way its wall looks (length 1), and how far across its face it is (0 .. 1, for the letters on a side). */
interface OutlinePoint {
  x: number;
  z: number;
  nx: number;
  nz: number;
  u: number;
}
/** A piece of an outline with no sharp corner in it. The pieces of one outline follow each other round it. */
type Run = OutlinePoint[];

/**
 * The footprint of a box with round corners, in four pieces - the faces that look to +X, +Z, -X
 * and -Z - each from the middle of one corner to the middle of the next, so that each face can
 * carry its own letter. `u` runs from left to right for someone who looks at the face; one unit
 * of it is the longer side of the footprint, so that a letter keeps its shape on every face.
 */
function boxOutline(w: number, l: number, radius: number): Run[] {
  const r = Math.max(0, Math.min(radius, w / 2, l / 2));
  const span = Math.max(w, l);
  const runs: Run[] = [];
  for (let face = 0; face < 4; face++) {
    const phi = face * 90 * DEG;
    const tx = -Math.sin(phi);
    const tz = Math.cos(phi);
    const run: Run = [];
    // the second half of the corner before the face, then the first half of the corner after it
    for (const from of [phi - 45 * DEG, phi]) {
      const middle = from === phi ? phi + 45 * DEG : phi - 45 * DEG;
      const cx = Math.sign(Math.cos(middle)) * (w / 2 - r);
      const cz = Math.sign(Math.sin(middle)) * (l / 2 - r);
      for (let i = 0; i <= CORNER_STEPS; i++) {
        const a = from + (i / CORNER_STEPS) * 45 * DEG;
        const nx = Math.cos(a);
        const nz = Math.sin(a);
        const x = cx + r * nx;
        const z = cz + r * nz;
        run.push({ x, z, nx, nz, u: 0.5 - (x * tx + z * tz) / span });
      }
    }
    runs.push(run);
  }
  return runs;
}

/** A circle of radius 1 round the middle, in one piece (a row with inset 1 - R makes it a circle of radius R). `u` runs once round it. */
function circleOutline(): Run[] {
  const run: Run = [];
  for (let i = 0; i <= AROUND; i++) {
    const a = (i / AROUND) * 2 * Math.PI;
    run.push({ x: Math.cos(a), z: Math.sin(a), nx: Math.cos(a), nz: Math.sin(a), u: 1 - i / AROUND });
  }
  return [run];
}

/** Any closed outline: a new piece begins wherever it turns by more than `sharp` (radians) at a point. */
function polygonOutline(points: ReadonlyArray<readonly [number, number]>, sharp: number): Run[] {
  const n = points.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    area += a[0] * b[1] - b[0] * a[1];
  }
  const out = area > 0 ? 1 : -1;
  /** the direction the edge from point i to the next one looks in */
  const edge = (i: number): [number, number] => {
    const a = points[((i % n) + n) % n];
    const b = points[(((i + 1) % n) + n) % n];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(out * (b[1] - a[1])) / length, (-out * (b[0] - a[0])) / length];
  };
  const isSharp = (i: number): boolean => {
    const before = edge(i - 1);
    const after = edge(i);
    return before[0] * after[0] + before[1] * after[1] < Math.cos(sharp);
  };
  let first = 0;
  while (first < n && !isSharp(first)) first++;
  first %= n;
  const runs: Run[] = [];
  let run: Run = [];
  for (let k = 0; k <= n; k++) {
    const i = (first + k) % n;
    const before = edge(i - 1);
    const after = edge(i);
    const [x, z] = points[i];
    if (k > 0 && (isSharp(i) || k === n)) {
      // the piece ends here, looking the way of its last edge ...
      run.push({ x, z, nx: before[0], nz: before[1], u: 0 });
      runs.push(run);
      run = [];
      if (k === n) break;
    }
    if (run.length === 0) {
      // ... and the next one begins, looking the way of its first
      run.push({ x, z, nx: after[0], nz: after[1], u: 0 });
    } else {
      const length = Math.hypot(before[0] + after[0], before[1] + after[1]) || 1;
      run.push({ x, z, nx: (before[0] + after[0]) / length, nz: (before[1] + after[1]) / length, u: 0 });
    }
  }
  return runs;
}

/** One level of a shape: the outline drawn `inset` mm inside itself at height `y`; `tilt` says how its surface looks there: 0 sideways, 1 straight up, -1 straight down. */
interface Row {
  inset: number;
  y: number;
  tilt: number;
}

/** How a picture lies on a surface. */
type Lay =
  /** the letters of a side: across the face, upright, from y0 (the bottom of the picture) to y1 */
  | { on: 'face'; y0: number; y1: number }
  /** the picture of the view from above, laid on from above: it covers w x l round the middle (`part` of it: the middle only) */
  | { on: 'top'; w: number; l: number; part?: number }
  /** the layers of plywood: stripes `period` mm apart, across X (or across Z) */
  | { on: 'plies'; period: number; alongZ: boolean };

interface Slot {
  position: number[];
  normal: number[];
  uv: number[];
  index: number[];
  count: number;
}

/**
 * A shape in the making. Its surfaces are collected in numbered slots: slot k is painted with the
 * k-th material of the thing. Every triangle is turned so that it looks the way its corners say
 * (their normals), so a shape never has to care in which sense an outline runs.
 */
class Form {
  private readonly slots: Slot[] = [];
  /**
   * `lying`: the part being made is an outline cut out of a board that stands upright - what is
   * "up" for the rows is the depth of the thing (Z), and the outline's own z runs DOWN the board
   * from `lift` (as a canvas counts, so the outline of a drawing can be used as it is).
   */
  private lying = false;
  private lift = 0;

  stand(): void {
    this.lying = false;
  }

  lie(lift: number): void {
    this.lying = true;
    this.lift = lift;
  }

  private slot(k: number): Slot {
    while (this.slots.length <= k) this.slots.push({ position: [], normal: [], uv: [], index: [], count: 0 });
    return this.slots[k];
  }

  private point(s: Slot, x: number, y: number, z: number, nx: number, ny: number, nz: number, lay: Lay, u: number): number {
    let pu = 0;
    let pv = 0;
    if (lay.on === 'face') {
      pu = u;
      pv = (y - lay.y0) / (lay.y1 - lay.y0);
    } else if (lay.on === 'top') {
      const part = lay.part ?? 1;
      pu = 0.5 + (x / lay.w) * part;
      pv = 0.5 - (z / lay.l) * part;
    } else {
      pu = (lay.alongZ ? z : x) / lay.period;
      pv = y / lay.period;
    }
    if (this.lying) {
      s.position.push(x, this.lift - z, y);
      s.normal.push(nx, -nz, ny);
    } else {
      s.position.push(x, y, z);
      s.normal.push(nx, ny, nz);
    }
    s.uv.push(pu, pv);
    return s.count++;
  }

  private triangle(s: Slot, a: number, b: number, c: number): void {
    const p = s.position;
    const n = s.normal;
    const ux = p[3 * b] - p[3 * a];
    const uy = p[3 * b + 1] - p[3 * a + 1];
    const uz = p[3 * b + 2] - p[3 * a + 2];
    const vx = p[3 * c] - p[3 * a];
    const vy = p[3 * c + 1] - p[3 * a + 1];
    const vz = p[3 * c + 2] - p[3 * a + 2];
    const fx = uy * vz - uz * vy;
    const fy = uz * vx - ux * vz;
    const fz = ux * vy - uy * vx;
    // (a triangle without area - where an outline has closed to a point - is left out)
    if (fx * fx + fy * fy + fz * fz < 1e-12) return;
    const looks = fx * (n[3 * a] + n[3 * b] + n[3 * c]) + fy * (n[3 * a + 1] + n[3 * b + 1] + n[3 * c + 1]) + fz * (n[3 * a + 2] + n[3 * b + 2] + n[3 * c + 2]);
    if (looks >= 0) s.index.push(a, b, c);
    else s.index.push(a, c, b);
  }

  /**
   * The surface between rows: the outline at each row, joined to the next. `slot`: one slot for
   * all pieces of the outline, or one for each. `facing` -1: the surface looks inwards (the
   * inside of a bucket).
   */
  loft(slot: number | readonly number[], runs: readonly Run[], rows: readonly Row[], lay: Lay, facing: 1 | -1 = 1): void {
    runs.forEach((run, r) => {
      const s = this.slot(typeof slot === 'number' ? slot : slot[r]);
      const base = s.count;
      for (const row of rows) {
        const c = Math.cos(row.tilt * 90 * DEG) * facing;
        const up = Math.sin(row.tilt * 90 * DEG);
        for (const p of run) this.point(s, p.x - row.inset * p.nx, row.y, p.z - row.inset * p.nz, p.nx * c, up, p.nz * c, lay, p.u);
      }
      const n = run.length;
      for (let j = 0; j + 1 < rows.length; j++) {
        for (let i = 0; i + 1 < n; i++) {
          const a = base + j * n + i;
          this.triangle(s, a, a + 1, a + n + 1);
          this.triangle(s, a, a + n + 1, a + n);
        }
      }
    });
  }

  /** A flat lid over the whole outline (drawn `inset` mm inside itself) at height `y`, looking up (1) or down (-1). */
  lid(slot: number, runs: readonly Run[], inset: number, y: number, up: 1 | -1, lay: Lay): void {
    const s = this.slot(slot);
    const contour: Vector2[] = [];
    for (const run of runs) {
      for (const p of run) {
        const x = p.x - inset * p.nx;
        const z = p.z - inset * p.nz;
        const last = contour[contour.length - 1];
        if (last && Math.abs(last.x - x) < 1e-6 && Math.abs(last.y - z) < 1e-6) continue;
        contour.push(new Vector2(x, z));
      }
    }
    const first = contour[0];
    const last = contour[contour.length - 1];
    if (contour.length > 1 && Math.abs(first.x - last.x) < 1e-6 && Math.abs(first.y - last.y) < 1e-6) contour.pop();
    if (contour.length < 3) return;
    const base = s.count;
    for (const p of contour) this.point(s, p.x, y, p.y, 0, up, 0, lay, 0);
    for (const [a, b, c] of ShapeUtils.triangulateShape(contour, [])) this.triangle(s, base + a, base + b, base + c);
  }

  /** A ball, or one pressed flat: half sizes rx, ry, rz round (cx, cy, cz). */
  ball(slot: number, cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, stacks: number, lay: Lay): void {
    const s = this.slot(slot);
    const base = s.count;
    for (let j = 0; j <= stacks; j++) {
      const phi = (j / stacks) * Math.PI;
      const ring = Math.sin(phi);
      const y = Math.cos(phi);
      for (let i = 0; i <= AROUND; i++) {
        const a = (i / AROUND) * 2 * Math.PI;
        const x = ring * Math.cos(a);
        const z = ring * Math.sin(a);
        const length = Math.hypot(x / rx, y / ry, z / rz) || 1;
        this.point(s, cx + rx * x, cy + ry * y, cz + rz * z, x / rx / length, y / ry / length, z / rz / length, lay, 1 - i / AROUND);
      }
    }
    const n = AROUND + 1;
    for (let j = 0; j < stacks; j++) {
      for (let i = 0; i < AROUND; i++) {
        const a = base + j * n + i;
        this.triangle(s, a, a + 1, a + n + 1);
        this.triangle(s, a, a + n + 1, a + n);
      }
    }
  }

  geometry(): BufferGeometry {
    const position: number[] = [];
    const normal: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    const geometry = new BufferGeometry();
    let before = 0;
    this.slots.forEach((s, k) => {
      geometry.addGroup(index.length, s.index.length, k);
      for (const i of s.index) index.push(before + i);
      for (const v of s.position) position.push(v);
      for (const v of s.normal) normal.push(v);
      for (const v of s.uv) uv.push(v);
      before += s.count;
    });
    geometry.setIndex(index);
    geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}

/** The rows of a top edge rounded by `round` mm: from the upright wall at y1 - round over to the flat top at y1. */
function roundedEdge(y1: number, round: number): Row[] {
  const rows: Row[] = [];
  for (let k = 0; k <= ROUND_STEPS; k++) {
    const a = (k / ROUND_STEPS) * 90 * DEG;
    rows.push({ inset: round * (1 - Math.cos(a)), y: y1 - round + round * Math.sin(a), tilt: k / ROUND_STEPS });
  }
  return rows;
}

interface BlockParts {
  w: number;
  l: number;
  y0: number;
  y1: number;
  /** the radius of the upright corners */
  corner: number;
  /** how far the top edge is rounded (0: a sharp edge) */
  round: number;
  /** how far the bottom edge is cut back (0: a sharp edge) */
  foot: number;
  /** the slot of the sides: one, or one for each of the faces +X, +Z, -X, -Z */
  side: number | readonly number[];
  /** the slot of the top (its rounded edge and its lid) */
  top: number;
  /** what lies on the sides and on the top */
  sideLay: Lay;
  topLay: Lay;
  /** which lids it has (left out: both) */
  lids?: 'both' | 'top' | 'bottom' | 'none';
}

/** An upright block on the footprint of a box with round corners: the plain shape most things are made of. */
function block(form: Form, o: BlockParts): void {
  const runs = boxOutline(o.w, o.l, o.corner);
  const round = Math.min(o.round, o.corner, (o.y1 - o.y0) / 2);
  const foot = Math.min(o.foot, o.corner, (o.y1 - o.y0) / 2);
  const lids = o.lids ?? 'both';
  const under = typeof o.side === 'number' ? o.side : o.side[0];
  if (foot > 0) {
    form.loft(o.side, runs, [
      { inset: foot, y: o.y0, tilt: -0.5 },
      { inset: 0, y: o.y0 + foot, tilt: -0.5 },
    ], o.sideLay);
  }
  form.loft(o.side, runs, [
    { inset: 0, y: o.y0 + foot, tilt: 0 },
    { inset: 0, y: o.y1 - round, tilt: 0 },
  ], o.sideLay);
  if (round > 0) form.loft(o.top, runs, roundedEdge(o.y1, round), o.topLay);
  if (lids === 'both' || lids === 'top') form.lid(o.top, runs, round, o.y1, 1, o.topLay);
  if (lids === 'both' || lids === 'bottom') form.lid(under, runs, foot, o.y0, -1, o.sideLay);
}

/** A card: slot 0 its two faces (with its name), slot 1 its edges. */
function cardShape(w: number, l: number, h: number): BufferGeometry {
  const form = new Form();
  // (its faces are the long sides of its footprint)
  const side = l < w ? [1, 0, 1, 0] : [0, 1, 0, 1];
  const lay: Lay = { on: 'face', y0: 0, y1: h };
  block(form, { w, l, y0: 0, y1: h, corner: 0.6, round: 0.4, foot: 0, side, top: 1, sideLay: lay, topLay: lay });
  return form.geometry();
}

/** A cube, or any plain block: slot 0 its sides (with its letter), slot 1 its top (the picture of the view from above, or - `part` left out - a picture of its own that fits it). */
function blockShape(w: number, l: number, h: number, corner: number, round: number, part = 1): BufferGeometry {
  const form = new Form();
  block(form, { w, l, y0: 0, y1: h, corner, round, foot: Math.min(0.8, round), side: 0, top: 1, sideLay: { on: 'face', y0: 0, y1: h }, topLay: { on: 'top', w, l, part } });
  return form.geometry();
}

/** The foot and the cap of a tower, as parts of its height - and where the middle of the shaft between them is. */
const TOWER_FOOT = 0.16;
const TOWER_CAP = 0.2;
const TOWER_SHAFT_MIDDLE = (TOWER_FOOT + 1 - TOWER_CAP) / 2;

/**
 * A tower: a pedestal - a foot, a shaft that is a little slimmer, a cap - with a flat top at the
 * full height of its box, where things are put. Slot 0 its sides, slot 1 its top.
 */
function towerShape(w: number, l: number, h: number): BufferGeometry {
  const form = new Form();
  const runs = boxOutline(w, l, TOWER_CORNER);
  const size = Math.min(w, l);
  const step = Math.min(2.5, size * 0.04, TOWER_CORNER);
  const foot = h * TOWER_FOOT;
  const cap = h * TOWER_CAP;
  const round = Math.min(2, h * 0.04);
  const side: Lay = { on: 'face', y0: 0, y1: h };
  const top: Lay = { on: 'top', w, l, part: TOP_PART };
  const rows = (...levels: Array<[number, number, number]>): Row[] => levels.map(([inset, y, tilt]) => ({ inset, y, tilt }));
  form.loft(0, runs, rows([0.8, 0, -0.5], [0, 0.8, -0.5]), side);
  form.loft(0, runs, rows([0, 0.8, 0], [0, foot, 0]), side);
  form.loft(0, runs, rows([0, foot, 0.5], [step, foot + step, 0.5]), side);
  form.loft(0, runs, rows([step, foot + step, 0], [step, h - cap - step, 0]), side);
  form.loft(0, runs, rows([step, h - cap - step, -0.5], [0, h - cap, -0.5]), side);
  form.loft(0, runs, rows([0, h - cap, 0], [0, h - round, 0]), side);
  form.loft(1, runs, roundedEdge(h, round), top);
  form.lid(1, runs, round, h, 1, top);
  form.lid(0, runs, 0.8, 0, -1, side);
  return form.geometry();
}

/**
 * A person, as the view from above shows one - shoulders and a round white head - on a stand
 * that is the footprint. Slot 0 the stand and the body, slot 1 the shoulders, slot 2 the head
 * (with the letter on its crown, laid on from above).
 */
function personShape(w: number, l: number, h: number): BufferGeometry {
  const form = new Form();
  const size = Math.min(w, l);
  /** (the sizes of drawBody: the head, and the shoulders across and from front to back) */
  const head = Math.min(size * 0.29, h / 4);
  const across = size * 0.42;
  const deep = size * 0.27;
  const stand = Math.min(4, h * 0.07);
  const plain: Lay = { on: 'face', y0: 0, y1: h };
  block(form, { w, l, y0: 0, y1: stand, corner: CORNER, round: 1, foot: 0.6, side: 0, top: 0, sideLay: plain, topLay: plain });
  // the body: wide below, slim at the neck
  const circle = circleOutline();
  const neck = h - 2 * head;
  const wide = size * 0.33;
  const slim = size * 0.21;
  const lean = Math.atan2(wide - slim, neck - stand) / (90 * DEG);
  form.loft(0, circle, [
    { inset: 1 - wide, y: stand, tilt: lean },
    { inset: 1 - slim, y: neck, tilt: lean },
  ], plain);
  form.ball(1, 0, neck - h * 0.03, 0, across, h * 0.1, deep, 8, plain);
  // The head: round below, and flat on its crown - there the letter of the view from above is
  // written, and on a ball it would run down the sides. (The picture is laid on a little small,
  // so that the dark line round the head of the view from above stays off it.)
  const crown: Lay = { on: 'top', w, l, part: 0.9 };
  const middle = h - head;
  const edge = head * 0.42;
  const chin: Row[] = [];
  for (let k = 0; k <= 6; k++) {
    const a = (-90 + k * 15) * DEG;
    chin.push({ inset: 1 - head * Math.cos(a), y: middle + head * Math.sin(a), tilt: -1 + k / 6 });
  }
  form.loft(2, circle, chin, crown);
  form.loft(2, circle, [
    { inset: 1 - head, y: middle, tilt: 0 },
    { inset: 1 - head, y: h - edge, tilt: 0 },
  ], crown);
  form.loft(2, circle, roundedEdge(h, edge).map((row) => ({ ...row, inset: 1 - head + row.inset })), crown);
  form.lid(2, circle, 1 - head + edge, h, 1, crown);
  return form.geometry();
}

/** A letter plate lies this far off the side it is on, mm: far enough not to flicker with it, too near to be seen as a plate. */
const PLATE_PROUD = 0.15;

/** The way each side of a piece looks, in the frame of the picture (a thing that is not turned faces -Z). */
const SIDE_OUT: Record<PieceSide, readonly [number, number]> = { front: [0, -1], back: [0, 1], left: [-1, 0], right: [1, 0] };

/** The drawings a model shows in the place of its own shapes, by kind of body (Body.kind). */
export type DrawnPieces = Readonly<Record<string, Piece>>;

/** Does the foot of a drawing stand on a footprint of `w` x `l` mm? (Half a millimetre is forgiven.) */
function standsOn(piece: Piece, w: number, l: number): boolean {
  return piece.size.footWidth <= w + 0.5 && piece.size.footDepth <= l + 0.5;
}

/**
 * A drawing of the organiser's, as it is: slot 0. With `lettered`, a square at each of its letter
 * places, a hair off the surface, on which the letter is printed: slot 1. The geometry made here
 * is a copy: the drawing itself is shared and is not this model's to dispose of.
 */
function drawnShape(piece: Piece, lettered: boolean): BufferGeometry {
  const from = piece.geometry;
  const places = from.getAttribute('position');
  const ways = from.getAttribute('normal');
  const count = places.count;
  const plates = lettered ? piece.plates : [];
  const position = new Float32Array((count + plates.length * 6) * 3);
  const normal = new Float32Array(position.length);
  const uv = new Float32Array((count + plates.length * 6) * 2);
  for (let i = 0; i < count; i++) {
    position[i * 3] = places.getX(i);
    position[i * 3 + 1] = places.getY(i);
    position[i * 3 + 2] = places.getZ(i);
    normal[i * 3] = ways.getX(i);
    normal[i * 3 + 1] = ways.getY(i);
    normal[i * 3 + 2] = ways.getZ(i);
  }
  const half = piece.plateSize / 2;
  /** (the corners of a plate as its reader sees them: left to right, bottom to top) */
  const corners: ReadonlyArray<readonly [number, number]> = [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]];
  plates.forEach((plate, k) => {
    const [nx, nz] = SIDE_OUT[plate.side];
    // (the reader's right, looking at the side from outside: up x out)
    const rx = nz;
    const rz = -nx;
    const far = plate.out + PLATE_PROUD;
    corners.forEach(([u, v], c) => {
      const at = count + k * 6 + c;
      const across = (u * 2 - 1) * half;
      position[at * 3] = nx * far + rx * across;
      position[at * 3 + 1] = plate.height + (v * 2 - 1) * half;
      position[at * 3 + 2] = nz * far + rz * across;
      normal[at * 3] = nx;
      normal[at * 3 + 1] = 0;
      normal[at * 3 + 2] = nz;
      uv[at * 2] = u;
      uv[at * 2 + 1] = v;
    });
  });
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(position, 3));
  geometry.setAttribute('normal', new Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  geometry.addGroup(0, count, 0);
  if (plates.length > 0) geometry.addGroup(count, plates.length * 6, 1);
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * A bucket: round, wider at its rim than at its foot, open, filled nearly to the rim. Slot 0 its
 * wall (with its letter four times round it), slot 1 what is inside (the dark round of the view
 * from above, with the letter).
 */
function bucketShape(w: number, l: number, h: number): BufferGeometry {
  const form = new Form();
  const size = Math.min(w, l);
  const rim = size / 2;
  const base = rim * 0.8;
  /** (the dark inside of drawBody, with the light ring round it) */
  const mouth = size * 0.37 + 0.6;
  const level = h - Math.min(5, h * 0.14);
  const circle = circleOutline();
  const wall: Lay = { on: 'face', y0: 0, y1: h };
  const at = (radius: number, y: number, tilt: number): Row => ({ inset: 1 - radius, y, tilt });
  const lean = -Math.atan2(rim - base, h) / (90 * DEG);
  form.loft(0, circle, [at(base - 0.8, 0, -0.5), at(base, 0.8, -0.5)], wall);
  form.loft(0, circle, [at(base, 0.8, lean), at(rim, h - 1, lean)], wall);
  form.loft(0, circle, [at(rim, h - 1, 0), at(rim - 0.3, h - 0.3, 0.5), at(rim - 1, h, 1)], wall);
  form.loft(0, circle, [at(rim - 1, h, 1), at(mouth + 0.6, h, 1)], wall);
  form.loft(0, circle, [at(mouth + 0.6, h, 1), at(mouth, h - 0.6, 1)], wall);
  form.loft(0, circle, [at(mouth, h - 0.6, 0), at(mouth - 0.4, level, 0)], wall, -1);
  form.lid(1, circle, 1 - (mouth - 0.4), level, 1, { on: 'top', w, l });
  form.lid(0, circle, 1 - (base - 0.8), 0, -1, wall);
  return form.geometry();
}

/**
 * The outline of a flame, as flamePath draws it in ../render.ts (the flame sign of the view from
 * above; a test holds the two together): the start, then six curves, each two handles and an
 * end. Numbers are parts of the height: the tip is at -0.5, the round base at +0.5, and it is
 * 0.37 wide to each side.
 */
export const FLAME_START: readonly [number, number] = [0.03, -0.5];
export const FLAME_CURVES: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  [0.08, -0.26, 0.37, -0.12, 0.37, 0.17],
  [0.37, 0.37, 0.21, 0.5, 0, 0.5],
  [-0.21, 0.5, -0.37, 0.37, -0.37, 0.17],
  [-0.37, 0.03, -0.29, -0.08, -0.22, -0.2],
  [-0.2, -0.1, -0.16, -0.05, -0.1, -0.03],
  [-0.13, -0.22, -0.07, -0.39, 0.03, -0.5],
];
const FLAME_HALF_WIDTH = 0.37;
/** Each curve of the flame is made of this many straight pieces. */
const FLAME_STEPS = 7;

/** The flame, `wide` x `high` mm, round (cx, cy), as a drawing counts (y down). */
function flameOutline(cx: number, cy: number, wide: number, high: number): Run[] {
  const sx = wide / (2 * FLAME_HALF_WIDTH);
  const points: Array<[number, number]> = [];
  let [x0, y0] = FLAME_START;
  for (const [ax, ay, bx, by, x1, y1] of FLAME_CURVES) {
    for (let k = 0; k < FLAME_STEPS; k++) {
      const t = k / FLAME_STEPS;
      const s = 1 - t;
      const x = s * s * s * x0 + 3 * s * s * t * ax + 3 * s * t * t * bx + t * t * t * x1;
      const y = s * s * s * y0 + 3 * s * s * t * ay + 3 * s * t * t * by + t * t * t * y1;
      points.push([cx + x * sx, cy + y * high]);
    }
    x0 = x1;
    y0 = y1;
  }
  return polygonOutline(points, 50 * DEG);
}

/**
 * The wooden flame: a flame cut out of a board, standing upright on a foot, with two smaller
 * flames laid on each of its faces - as wide and as high as its box, and with the heart of the
 * flame as deep. Slot 0 the foot and the flame, slot 1 the middle flame, slot 2 its heart.
 */
function flameShape(w: number, l: number, h: number): BufferGeometry {
  const form = new Form();
  const plain: Lay = { on: 'face', y0: 0, y1: h };
  block(form, { w, l, y0: 0, y1: Math.min(8, h * 0.07), corner: 2, round: 1, foot: 0.6, side: 0, top: 0, sideLay: plain, topLay: plain });
  form.lie(h / 2);
  const board = (slot: number, runs: Run[], depth: number): void => {
    form.loft(slot, runs, [
      { inset: 0, y: -depth / 2, tilt: 0 },
      { inset: 0, y: depth / 2, tilt: 0 },
    ], plain);
    form.lid(slot, runs, 0, depth / 2, 1, plain);
    form.lid(slot, runs, 0, -depth / 2, -1, plain);
  };
  // (the smaller flames sit lower, as the bright heart of the flame sign does)
  board(0, flameOutline(0, 0, w, h), l * 0.4);
  board(1, flameOutline(0, h * 0.1, w * 0.74, h * 0.74), l * 0.7);
  board(2, flameOutline(0, h * 0.19, w * 0.46, h * 0.5), l);
  form.stand();
  return form.geometry();
}

/** The layers of a slab of plywood are this far apart (mm). */
const PLY = 4.5;

/**
 * One side of a letter tower: a slab of plywood. Slot 0 its two wide faces, slot 1 its edges and
 * its top, where the layers of the wood show.
 */
function supportShape(w: number, l: number, h: number): BufferGeometry {
  const form = new Form();
  // (the layers lie along the wide faces: across the thinner side of the footprint)
  const alongZ = l < w;
  const plies: Lay = { on: 'plies', period: PLY, alongZ };
  const side = alongZ ? [1, 0, 1, 0] : [0, 1, 0, 1];
  block(form, { w, l, y0: 0, y1: h, corner: 1.2, round: 0.8, foot: 0.5, side, top: 1, sideLay: plies, topLay: plies });
  return form.geometry();
}

/**
 * A wall. A low one is one piece (slot 0). A tall one is three: slot 0 its foot, slot 1 its face -
 * what a pane and a frame see through -, slot 2 the thin line of its top edge.
 */
function wallShape(w: number, l: number, h: number, tall: boolean): BufferGeometry {
  const form = new Form();
  const thick = Math.min(w, l);
  const corner = Math.min(3, thick * 0.2);
  const round = Math.min(1.5, thick * 0.2);
  const side: Lay = { on: 'face', y0: 0, y1: h };
  const top: Lay = { on: 'top', w, l };
  if (!tall) {
    block(form, { w, l, y0: 0, y1: h, corner, round, foot: Math.min(1, thick * 0.1), side: 0, top: 0, sideLay: side, topLay: top });
  } else {
    const foot = Math.min(4, h * 0.03);
    const edge = Math.min(TOP_LINE, h * 0.05);
    block(form, { w, l, y0: 0, y1: foot, corner, round: 0, foot: 0, side: 0, top: 0, sideLay: side, topLay: top });
    block(form, { w, l, y0: foot, y1: h - edge, corner, round: 0, foot: 0, side: 1, top: 1, sideLay: side, topLay: top, lids: 'none' });
    block(form, { w, l, y0: h - edge, y1: h, corner, round, foot: 0, side: 2, top: 2, sideLay: side, topLay: top });
  }
  return form.geometry();
}

/**
 * A glass box (what rides on top of the robot): slot 0 its frame - the four round corners and a
 * rail round the bottom and the top -, slot 1 the glass of its four sides, slot 2 its lid (glass
 * too, with its name on it).
 *
 * The frame has an inside as well as an outside, and the box has no floor: through the glass of
 * the near sides one sees the far corners and rails, from every height - a cage of glass. (Glass
 * with nothing behind it but the dark round the table looks like a block of its own colour.) The
 * glass itself is seen from outside only, so that the far sides lay no second tint, and no name
 * the wrong way round, over what is in the box.
 */
function glassShape(w: number, l: number, h: number): BufferGeometry {
  const form = new Form();
  const runs = boxOutline(w, l, CORNER);
  const rail = Math.min(3, h * 0.05);
  const side: Lay = { on: 'face', y0: 0, y1: h };
  const top: Lay = { on: 'top', w, l };
  // (each face is half a corner, the flat of the face, half a corner)
  const corners: Run[] = runs.flatMap((run) => [run.slice(0, CORNER_STEPS + 1), run.slice(CORNER_STEPS + 1)]);
  const flats: Run[] = runs.map((run) => [run[CORNER_STEPS], run[CORNER_STEPS + 1]]);
  for (const facing of [1, -1] as const) {
    form.loft(0, runs, [{ inset: 0, y: 0, tilt: 0 }, { inset: 0, y: rail, tilt: 0 }], side, facing);
    form.loft(0, corners, [{ inset: 0, y: rail, tilt: 0 }, { inset: 0, y: h - rail, tilt: 0 }], side, facing);
    form.loft(0, runs, [{ inset: 0, y: h - rail, tilt: 0 }, { inset: 0, y: h, tilt: 0 }], side, facing);
  }
  // the rim of the top, seen from above, and the rim of the bottom, seen from below
  form.loft(0, runs, [{ inset: 0, y: h, tilt: 1 }, { inset: rail, y: h, tilt: 1 }], side);
  form.loft(0, runs, [{ inset: 0, y: 0, tilt: -1 }, { inset: rail, y: 0, tilt: -1 }], side);
  form.loft(1, flats, [{ inset: 0, y: rail, tilt: 0 }, { inset: 0, y: h - rail, tilt: 0 }], side);
  form.lid(2, runs, rail, h, 1, top);
  return form.geometry();
}

// =============================================================================================
// What is shared, and counted
// =============================================================================================

/** Things of one sort (geometries, materials, pictures), each under a name, with the number of things that use it. */
class Pool<T extends { dispose(): void }> {
  private readonly items = new Map<string, { item: T; uses: number }>();

  /** the one with this name, if there is one (it counts no user) */
  find(key: string): T | undefined {
    return this.items.get(key)?.item;
  }

  /** the one with this name, made now if there is none; it counts one more user */
  take(key: string, make: () => T): T {
    let entry = this.items.get(key);
    if (!entry) {
      entry = { item: make(), uses: 0 };
      this.items.set(key, entry);
    }
    entry.uses++;
    return entry.item;
  }

  drop(key: string): void {
    const entry = this.items.get(key);
    if (entry) entry.uses--;
  }

  /** disposes of what nothing uses any more */
  sweep(): void {
    for (const [key, entry] of this.items) {
      if (entry.uses > 0) continue;
      entry.item.dispose();
      this.items.delete(key);
    }
  }

  clear(): void {
    for (const entry of this.items.values()) entry.item.dispose();
    this.items.clear();
  }
}

type AnyPool = Pool<BufferGeometry> | Pool<Material> | Pool<Texture>;
/** What one thing took from the pools: given back when the thing goes. */
type Taken = Array<{ pool: AnyPool; key: string }>;

/** The three looks of a tall wall (see the head of this file). */
type WallLook = 'wall' | 'pane' | 'frame';

/** How a tall wall stands to the camera (see seeOverWalls). */
interface Sight {
  /** the middle of the wall, and the direction across its thin side (length 1) */
  x: number;
  z: number;
  nx: number;
  nz: number;
  /** half its thickness, half its length, and its height */
  half: number;
  along: number;
  h: number;
  /** is there mat behind it, for someone who stands on its +n side - and on its -n side */
  matBehindFromPlus: boolean;
  matBehindFromMinus: boolean;
  /** what the camera found the last time: the wall hides the mat, the eye is very near to it, it stands in front of the robot */
  hides: boolean;
  near: boolean;
  inFront: boolean;
  /** ... and the look that follows from the three */
  look: WallLook;
  /** the wall in the picture, and its three looks: all of one material (one draw), or foot, face and top line each of its own */
  mesh: Mesh;
  solidLook: Material;
  paneLook: Material[];
  frameLook: Material[];
}

/**
 * The fragment program of a line that fades out near the eye, made from the one three.js has for
 * a standard material: before the colour is written, it is made see-through by how near to the
 * eye the point is, and where nothing of it is left, nothing is written at all - no depth either,
 * so that it cuts nothing out of what is behind it. (In that program vViewPosition is where the
 * point is, seen from the eye.)
 */
export function fadingNearTheEye(fragmentProgram: string): string {
  const fade = `diffuseColor.a *= smoothstep( ${LINE_GONE.toFixed(1)}, ${LINE_WHOLE.toFixed(1)}, length( vViewPosition ) );\n\tif ( diffuseColor.a < 0.02 ) discard;`;
  return fragmentProgram.replace('#include <opaque_fragment>', `${fade}\n\t#include <opaque_fragment>`);
}

/** One thing of the field and its object in the picture. */
interface Entry {
  object: Mesh;
  taken: Taken;
  /** the number of the sync() that last met it */
  seen: number;
  // ---- what its look was made from
  kind: string;
  w: number;
  l: number;
  h: number;
  fill: string;
  label: string;
  flags: number;
  labelMm: number;
  // ---- where it was put last: its own numbers, and (for what rides on the robot) those of the robot
  x: number;
  y: number;
  z: number;
  angle: number;
  robotX: number;
  robotY: number;
  robotHeading: number;
  /** a tall wall only */
  sight: Sight | null;
}

const PLATFORM = 1;
const GRIPPABLE = 2;
const ON_TOP = 1;
const bodyFlags = (body: Body): number => (body.platform ? PLATFORM : 0) | (body.grippable ? GRIPPABLE : 0);
/** (over the robot: see-through; held up in front of it, or standing on the mat: solid - as in the view from above) */
const propFlags = (prop: RefereeProp): number => (prop.frame === 'robot' && prop.z > 0 ? ON_TOP : 0);

const NO_WALLS: readonly FixedWall[] = [];
const NO_PROPS: readonly RefereeProp[] = [];

/** How a surface takes the light: its roughness (nothing here is of metal). */
type Finish = 'plastic' | 'foam' | 'wood' | 'wet' | 'paint';
const ROUGHNESS: Record<Finish, number> = { plastic: 0.5, foam: 0.92, wood: 0.78, wet: 0.28, paint: 0.62 };

class Things implements ThingsModel {
  readonly root = new Group();
  private readonly geometries = new Pool<BufferGeometry>();
  private readonly materials = new Pool<Material>();
  private readonly pictures = new Pool<Texture>();
  private readonly bodies = new Map<string, Entry>();
  private readonly walls = new Map<string, Entry>();
  private readonly props = new Map<string, Entry>();
  /** the walls that can become panes and frames */
  private tall: Sight[] = [];
  /** the list of walls and the mat that `walls` was made from */
  private wallList: readonly FixedWall[] | null = null;
  private matWidth = 0;
  private matHeight = 0;
  /** where the camera was when it was last told (seeOverWalls): walls that appear later are looked at from there */
  private readonly eye: [number, number, number] = [0, 0, 0];
  private eyeKnown = false;
  /** the robot at the last sync(): which one, and its pose; from them, the four corners in the picture (X, Z of each) of the box the robot fills on the floor */
  private robotConfig: RobotConfig | null = null;
  private poseX = Number.NaN;
  private poseY = Number.NaN;
  private poseHeading = Number.NaN;
  private readonly robotBox = new Float64Array(8);
  /** room for the arithmetic of standsInFront(): eight points in the frame of a wall */
  private readonly outline = new Float64Array(16);
  private stamp = 0;

  constructor(
    private readonly kit: Kit,
    private readonly drawn: DrawnPieces,
  ) {
    this.root.name = 'things';
  }

  // ---------------------------------------------------------------------------------------------
  // The three calls
  // ---------------------------------------------------------------------------------------------

  sync(sim: Sim3D): void {
    const world = sim.world;
    const stamp = ++this.stamp;
    let changed = false;

    // ---- the game elements
    const bodies = world.bodies;
    for (let i = 0; i < bodies.length; i++) {
      const body = bodies[i];
      let entry = this.bodies.get(body.id);
      if (!entry || entry.kind !== body.kind || entry.w !== body.w || entry.l !== body.l || entry.h !== body.h || entry.fill !== body.fill || entry.label !== body.label || entry.flags !== bodyFlags(body)) {
        if (entry) this.retire(entry);
        entry = this.bodyEntry(body);
        this.bodies.set(body.id, entry);
        changed = true;
      }
      if (entry.x !== body.x || entry.y !== body.y || entry.z !== body.z || entry.angle !== body.angle) this.put(entry, body.x, body.y, body.z, body.angle);
      entry.seen = stamp;
    }
    if (this.bodies.size !== bodies.length) changed = this.forget(this.bodies, stamp) || changed;

    // ---- where the robot is: a tall wall that stands in front of it is seen through
    const pose = world.robot.pose;
    const config = sim.robotConfig;
    const moved = config !== this.robotConfig || pose.x !== this.poseX || pose.y !== this.poseY || pose.heading !== this.poseHeading;
    if (moved) {
      this.robotConfig = config;
      this.poseX = pose.x;
      this.poseY = pose.y;
      this.poseHeading = pose.heading;
      // the box of the robot on the floor: from its rear to its front or to the tips of its claw, and as wide as its chassis or its wheels
      const front = config.gripper.enabled ? Math.max(config.chassisFront, config.gripper.gripForward + config.gripper.fingerLength / 2) : config.chassisFront;
      const side = Math.max(config.chassisWidth, config.trackWidth) / 2;
      const sin = Math.sin(pose.heading);
      const cos = Math.cos(pose.heading);
      // (its corners in the picture, one after the other round it: placeAhead of ./space.ts, without making a point)
      for (let corner = 0; corner < 4; corner++) {
        const forward = corner < 2 ? front : -config.chassisRear;
        const right = corner === 1 || corner === 2 ? side : -side;
        this.robotBox[corner * 2] = pose.x + forward * sin + right * cos;
        this.robotBox[corner * 2 + 1] = pose.y - forward * cos + right * sin;
      }
    }

    // ---- the walls: they never move, and the engine makes a new list when one goes
    const walls = world.walls ?? NO_WALLS;
    const mat = sim.game.mat;
    if (walls !== this.wallList || mat.width !== this.matWidth || mat.height !== this.matHeight) {
      this.wallList = walls;
      this.matWidth = mat.width;
      this.matHeight = mat.height;
      this.tall = [];
      for (const wall of walls) {
        let entry = this.walls.get(wall.id);
        if (!entry || entry.w !== wall.w || entry.l !== wall.l || entry.h !== wall.h || entry.fill !== wall.fill) {
          if (entry) this.retire(entry);
          entry = this.wallEntry(wall);
          this.walls.set(wall.id, entry);
          changed = true;
        }
        if (entry.x !== wall.x || entry.y !== wall.y || entry.angle !== wall.angle) this.put(entry, wall.x, wall.y, 0, wall.angle);
        if (entry.sight) {
          this.stand(entry.sight, wall);
          this.tall.push(entry.sight);
        }
        entry.seen = stamp;
      }
      if (this.walls.size !== walls.length) changed = this.forget(this.walls, stamp) || changed;
      if (this.eyeKnown) for (const sight of this.tall) this.lookOver(sight);
    } else if (moved && this.eyeKnown) {
      for (let i = 0; i < this.tall.length; i++) this.lookOver(this.tall[i]);
    }

    // ---- what the referee holds: the engine sets the list again at every tick, so it is read every time
    const props = world.props ?? NO_PROPS;
    for (let i = 0; i < props.length; i++) {
      const prop = props[i];
      let entry = this.props.get(prop.id);
      if (!entry || entry.w !== prop.w || entry.l !== prop.l || entry.h !== prop.h || entry.fill !== prop.fill || entry.label !== prop.label || entry.flags !== propFlags(prop) || entry.labelMm !== (prop.labelMm ?? -1)) {
        if (entry) this.retire(entry);
        entry = this.propEntry(prop);
        this.props.set(prop.id, entry);
        changed = true;
      }
      if (prop.frame === 'robot') {
        // it rides on the robot: x mm ahead of the middle of the axle, y to its right (propBox in ../render.ts)
        if (entry.x !== prop.x || entry.y !== prop.y || entry.z !== prop.z || entry.angle !== prop.angle || entry.robotX !== pose.x || entry.robotY !== pose.y || entry.robotHeading !== pose.heading) {
          const at = placeAhead(pose.x, pose.y, pose.heading, prop.x, prop.y, prop.z);
          entry.object.position.set(at[0], at[1], at[2]);
          entry.object.rotation.y = turnOf(pose.heading + prop.angle);
          entry.object.updateMatrix();
          entry.x = prop.x;
          entry.y = prop.y;
          entry.z = prop.z;
          entry.angle = prop.angle;
          entry.robotX = pose.x;
          entry.robotY = pose.y;
          entry.robotHeading = pose.heading;
        }
      } else if (entry.x !== prop.x || entry.y !== prop.y || entry.z !== prop.z || entry.angle !== prop.angle || !Number.isNaN(entry.robotX)) {
        this.put(entry, prop.x, prop.y, prop.z, prop.angle);
      }
      entry.seen = stamp;
    }
    if (this.props.size !== props.length) changed = this.forget(this.props, stamp) || changed;

    if (changed) this.sweep();
  }

  seeOverWalls(eye: readonly [number, number, number]): void {
    this.eye[0] = eye[0];
    this.eye[1] = eye[1];
    this.eye[2] = eye[2];
    this.eyeKnown = true;
    const tall = this.tall;
    for (let i = 0; i < tall.length; i++) this.lookOver(tall[i]);
  }

  dispose(): void {
    for (const entries of [this.bodies, this.walls, this.props]) {
      for (const entry of entries.values()) this.retire(entry);
      entries.clear();
    }
    this.tall = [];
    this.wallList = null;
    this.robotConfig = null;
    this.geometries.clear();
    this.materials.clear();
    this.pictures.clear();
    this.root.clear();
  }

  // ---------------------------------------------------------------------------------------------
  // Keeping the list
  // ---------------------------------------------------------------------------------------------

  /** Puts a thing where it is: the middle of its base at (x, y) on the mat, `z` above it, turned by `angle`. */
  private put(entry: Entry, x: number, y: number, z: number, angle: number): void {
    const at = placeOf(x, y, z);
    entry.object.position.set(at[0], at[1], at[2]);
    entry.object.rotation.y = turnOf(angle);
    entry.object.updateMatrix();
    entry.x = x;
    entry.y = y;
    entry.z = z;
    entry.angle = angle;
    entry.robotX = Number.NaN;
  }

  /** Takes a thing out of the picture and gives back what it took. */
  private retire(entry: Entry): void {
    this.root.remove(entry.object);
    for (const { pool, key } of entry.taken) pool.drop(key);
    entry.taken.length = 0;
  }

  /** Lets go of every thing that this sync() did not meet. True when one went. */
  private forget(entries: Map<string, Entry>, stamp: number): boolean {
    let went = false;
    for (const [id, entry] of entries) {
      if (entry.seen === stamp) continue;
      this.retire(entry);
      entries.delete(id);
      went = true;
    }
    return went;
  }

  private sweep(): void {
    this.materials.sweep();
    this.pictures.sweep();
    this.geometries.sweep();
  }

  private entry(name: string, taken: Taken, geometry: BufferGeometry, materials: Material | Material[], look: Pick<Entry, 'kind' | 'w' | 'l' | 'h' | 'fill' | 'label' | 'flags' | 'labelMm'>): Entry {
    const object = new Mesh(geometry, materials);
    object.name = name;
    object.castShadow = true;
    object.receiveShadow = true;
    // (it is moved by hand, in put(): three.js need not work out its place again at every picture)
    object.matrixAutoUpdate = false;
    this.root.add(object);
    return { object, taken, seen: 0, ...look, x: Number.NaN, y: Number.NaN, z: Number.NaN, angle: Number.NaN, robotX: Number.NaN, robotY: Number.NaN, robotHeading: Number.NaN, sight: null };
  }

  // ---------------------------------------------------------------------------------------------
  // Taking from the pools
  // ---------------------------------------------------------------------------------------------

  private geometry(taken: Taken, key: string, make: () => BufferGeometry): BufferGeometry {
    taken.push({ pool: this.geometries, key });
    return this.geometries.take(key, make);
  }

  /** A plain material in a colour. `opacity` below 1: see-through (it then writes no depth, so that what is behind it is not cut out). */
  private paint(taken: Taken, colour: string, finish: Finish, opacity = 1, glow = 0): Material {
    const key = `paint|${colour}|${finish}|${opacity}|${glow}`;
    taken.push({ pool: this.materials, key });
    return this.materials.take(key, () => {
      const material = new MeshStandardMaterial({ color: colour, roughness: ROUGHNESS[finish], metalness: 0 });
      if (opacity < 1) {
        material.transparent = true;
        material.opacity = opacity;
        material.depthWrite = false;
      }
      if (glow > 0) {
        material.emissive.set(colour);
        material.emissiveIntensity = glow;
      }
      return material;
    });
  }

  /** A plain material in a colour that fades out near the eye (fadingNearTheEye): further away it is as firm as paint(). */
  private fading(taken: Taken, colour: string, finish: Finish): Material {
    const key = `fading|${colour}|${finish}`;
    taken.push({ pool: this.materials, key });
    return this.materials.take(key, () => {
      const material = new MeshStandardMaterial({ color: colour, roughness: ROUGHNESS[finish], metalness: 0, transparent: true });
      material.onBeforeCompile = (program) => {
        program.fragmentShader = fadingNearTheEye(program.fragmentShader);
      };
      return material;
    });
  }

  /** What is not seen and still throws its shadow: it writes no colour and no depth. (A material that is switched off would throw no shadow.) */
  private unseen(taken: Taken): Material {
    const key = 'unseen';
    taken.push({ pool: this.materials, key });
    return this.materials.take(key, () => new MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  }

  /**
   * A material that shows a picture, `wide` x `high` mm, drawn in millimetres by `draw`. Null
   * where the kit has no canvas: the caller then paints the surface plain. (The shapes lay a
   * picture on with its first row at the top, as three.js hands a canvas to the graphics card
   * when nothing else is asked for: the kit must leave that as it is.)
   */
  private print(taken: Taken, key: string, wide: number, high: number, finish: Finish, draw: (ctx: CanvasRenderingContext2D) => void, glass = false): Material | null {
    let picture = this.pictures.find(key);
    if (!picture) {
      const scale = Math.min(PIXELS_PER_MM, LARGEST_PICTURE / Math.max(wide, high));
      const width = Math.max(4, Math.round(wide * scale));
      const height = Math.max(4, Math.round(high * scale));
      const made = this.kit.picture(width, height, (ctx) => {
        ctx.scale(width / wide, height / high);
        draw(ctx);
      });
      if (!made) return null;
      made.anisotropy = this.kit.anisotropy;
      picture = made;
    }
    const map = this.pictures.take(key, () => picture);
    taken.push({ pool: this.pictures, key });
    const name = `print|${key}|${finish}|${glass}`;
    taken.push({ pool: this.materials, key: name });
    return this.materials.take(name, () => {
      const material = new MeshStandardMaterial({ map, roughness: ROUGHNESS[finish], metalness: 0 });
      // (glass: the picture says how see-through it is)
      if (glass) {
        material.transparent = true;
        material.depthWrite = false;
      }
      return material;
    });
  }

  // ---------------------------------------------------------------------------------------------
  // Game elements
  // ---------------------------------------------------------------------------------------------

  private bodyEntry(body: Body): Entry {
    const taken: Taken = [];
    const { w, l, h, fill } = body;
    const size = Math.min(w, l);
    const sizes = `${w}|${l}|${h}`;
    const look = `${body.kind}|${sizes}|${fill}|${body.label}|${bodyFlags(body)}`;
    /** the top, as the view from above paints it (its edge colour first, under the round corners of that painting) */
    const top = (finish: Finish, plain = fill): Material =>
      this.print(taken, `top|${look}`, w, l, finish, (ctx) => {
        ctx.fillStyle = rgbCss(shade(parseHex(fill), -0.45));
        ctx.fillRect(0, 0, w, l);
        ctx.translate(w / 2, l / 2);
        drawBody(ctx, { ...body, x: 0, y: 0, angle: 0 }, 0);
      }) ?? this.paint(taken, plain, finish);
    /**
     * The ink of a letter that is written on the colour of the thing itself (the letter plates of a
     * drawing, the wall of a bucket): dark on a light colour, white on every other. The view from
     * above writes the letter of a bucket in white, on the dark of its inside; white on the yellow
     * bucket of Fire Rescue itself could not be read.
     */
    const ink = inkOn(parseHex(fill));
    /** the sides, with the letter on each face: `high` mm high, its middle `at` mm above the base */
    const lettered = (finish: Finish, high = Math.min(size, h) * 0.44, at = h / 2): Material => {
      if (!body.label) return this.paint(taken, fill, finish);
      const span = Math.max(w, l);
      return (
        this.print(taken, `side|${look}`, span, h, finish, (ctx) => {
          ctx.fillStyle = fill;
          ctx.fillRect(0, 0, span, h);
          letter(ctx, body.label, span / 2, h - at, high, bodyInk(body));
        }) ?? this.paint(taken, fill, finish)
      );
    };

    let geometry: BufferGeometry;
    let materials: Material[];
    const drawn = this.drawn[body.kind];
    if (drawn && standsOn(drawn, w, l)) {
      // (the organiser's own drawing, at its true size: see the head of this file)
      const lettered = body.label !== '' && drawn.plates.length > 0;
      geometry = this.geometry(taken, `drawn|${body.kind}|${lettered}`, () => drawnShape(drawn, lettered));
      const plain = this.paint(taken, fill, 'plastic');
      const plate = drawn.plateSize;
      materials = lettered
        ? [
            plain,
            this.print(taken, `plate|${look}|${plate}`, plate, plate, 'plastic', (ctx) => {
              ctx.fillStyle = fill;
              ctx.fillRect(0, 0, plate, plate);
              letter(ctx, body.label, plate / 2, plate / 2, plate * 0.82, ink);
            }) ?? plain,
          ]
        : [plain];
    } else if (body.platform && body.kind !== CUBE_KIND) {
      geometry = this.geometry(taken, `tower|${sizes}`, () => towerShape(w, l, h));
      // (its name on its shaft too: what stands on a tower covers the name on its top)
      materials = [lettered('plastic', Math.min(size * 0.24, h * 0.34), h * TOWER_SHAFT_MIDDLE), top('plastic')];
    } else if (body.kind === PERSON_KIND) {
      geometry = this.geometry(taken, `person|${sizes}`, () => personShape(w, l, h));
      const dark = rgbCss(shade(parseHex(fill), -0.25));
      // (without a picture the head is white, as the view from above paints it)
      materials = [this.paint(taken, fill, 'plastic'), this.paint(taken, dark, 'plastic'), top('plastic', '#ffffff')];
    } else if (body.kind === CUBE_KIND) {
      // (a cube others can stand on is of foam - Logistique intelligente; the others are printed plastic)
      const finish: Finish = body.platform ? 'foam' : 'plastic';
      const round = body.platform ? 1.6 : 3;
      geometry = this.geometry(taken, `cube|${sizes}|${round}`, () => blockShape(w, l, h, CORNER, round, TOP_PART));
      materials = [lettered(finish), top(finish)];
    } else if (body.kind === FIRE_KIND) {
      geometry = this.geometry(taken, `flame|${sizes}`, () => flameShape(w, l, h));
      materials = [this.paint(taken, fill, 'paint', 1, 0.12), this.paint(taken, FLAME_MIDDLE, 'paint', 1, 0.3), this.paint(taken, FLAME_HEART, 'paint', 1, 0.45)];
    } else if (body.grippable) {
      geometry = this.geometry(taken, `bucket|${sizes}`, () => bucketShape(w, l, h));
      const round = 2 * Math.PI * (size / 2);
      const wall = body.label
        ? this.print(taken, `round|${look}`, round, h, 'plastic', (ctx) => {
            ctx.fillStyle = fill;
            ctx.fillRect(0, 0, round, h);
            // (four times round it: on the faces that look up, down, left and right of its footprint)
            for (let k = 0; k <= 4; k++) letter(ctx, body.label, (k / 4) * round, h * 0.47, size * 0.4, ink);
          })
        : null;
      materials = [wall ?? this.paint(taken, fill, 'plastic'), top('wet')];
    } else if (body.kind === SUPPORT_KIND) {
      geometry = this.geometry(taken, `support|${sizes}`, () => supportShape(w, l, h));
      const layer = rgbCss(shade(parseHex(fill), -0.2));
      const edge = this.print(taken, `plies|${fill}`, PLY, PLY, 'wood', (ctx) => {
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, PLY, PLY);
        ctx.fillStyle = layer;
        ctx.fillRect(PLY * 0.3, 0, PLY * 0.4, PLY);
      });
      if (edge) {
        const map = (edge as MeshStandardMaterial).map as Texture;
        map.wrapS = RepeatWrapping;
        map.wrapT = RepeatWrapping;
      }
      materials = [this.paint(taken, fill, 'wood'), edge ?? this.paint(taken, fill, 'wood')];
    } else {
      const corner = Math.min(CORNER, size * 0.15);
      geometry = this.geometry(taken, `block|${sizes}`, () => blockShape(w, l, h, corner, Math.min(1.5, corner), TOP_PART));
      materials = [lettered('paint'), body.label ? top('paint') : this.paint(taken, fill, 'paint')];
    }
    return this.entry(`body:${body.id}`, taken, geometry, materials, { kind: body.kind, w, l, h, fill, label: body.label, flags: bodyFlags(body), labelMm: -1 });
  }

  // ---------------------------------------------------------------------------------------------
  // Walls
  // ---------------------------------------------------------------------------------------------

  private wallEntry(wall: FixedWall): Entry {
    const taken: Taken = [];
    const { w, l, h, fill } = wall;
    const tall = h > SEE_THROUGH_FROM;
    const geometry = this.geometry(taken, `wall|${w}|${l}|${h}|${tall}`, () => wallShape(w, l, h, tall));
    const solid = this.paint(taken, fill, 'wood');
    const entry = this.entry(`wall:${wall.id}`, taken, geometry, solid, { kind: '', w, l, h, fill, label: '', flags: 0, labelMm: -1 });
    if (tall) {
      const face = this.paint(taken, fill, 'wood', PANE_OPACITY);
      const line = this.fading(taken, fill, 'wood');
      entry.sight = {
        x: 0,
        z: 0,
        nx: 1,
        nz: 0,
        half: Math.min(w, l) / 2,
        along: Math.max(w, l) / 2,
        h,
        matBehindFromPlus: false,
        matBehindFromMinus: false,
        hides: false,
        near: false,
        inFront: false,
        look: 'wall',
        mesh: entry.object,
        solidLook: solid,
        paneLook: [solid, face, line],
        frameLook: [solid, this.unseen(taken), line],
      };
    }
    return entry;
  }

  /** Where a tall wall stands, and on which of its sides the mat is. */
  private stand(sight: Sight, wall: FixedWall): void {
    // across its thin side: to its right when it is thinner across than along, else ahead of it
    const acrossThin = wall.w <= wall.l;
    const mx = acrossThin ? Math.cos(wall.angle) : Math.sin(wall.angle);
    const my = acrossThin ? Math.sin(wall.angle) : -Math.cos(wall.angle);
    const middle = placeOf(wall.x, wall.y);
    const beside = placeOf(wall.x + mx, wall.y + my);
    sight.x = middle[0];
    sight.z = middle[2];
    sight.nx = beside[0] - middle[0];
    sight.nz = beside[2] - middle[2];
    const reach = sight.half + BEHIND;
    const onMat = (x: number, y: number): boolean => x > 0 && x < this.matWidth && y > 0 && y < this.matHeight;
    sight.matBehindFromPlus = onMat(wall.x - mx * reach, wall.y - my * reach);
    sight.matBehindFromMinus = onMat(wall.x + mx * reach, wall.y + my * reach);
  }

  /**
   * Which look has this wall for the camera where it is now?
   *
   * A wall of height h hides, of the floor behind it, a strip that is h x (how far the camera is
   * in front of it) / (how far the camera is above its top) deep. It is a pane when that strip is
   * deeper than HIDES_FROM and lies on the mat. It is a frame, without a face, when it stands in
   * front of the robot, and when the eye is very near to it - whatever it hides: seen from a
   * hand's breadth, a strip of wood fills the picture.
   */
  private lookOver(sight: Sight): void {
    const eye = this.eye;
    const side = (eye[0] - sight.x) * sight.nx + (eye[2] - sight.z) * sight.nz;
    let look: WallLook = 'wall';
    if (side > 0 ? sight.matBehindFromPlus : sight.matBehindFromMinus) {
      // how far the eye is from the box of the wall: in front of its face, beside its ends, above its top
      const away = Math.max(Math.abs(side) - sight.half, 0);
      const beside = Math.max(Math.abs((eye[2] - sight.z) * sight.nx - (eye[0] - sight.x) * sight.nz) - sight.along, 0);
      const above = eye[1] - sight.h;
      const far = Math.hypot(away, beside, Math.max(above, 0));
      sight.near = far < (above <= 0 ? (sight.near ? LOW_UNTIL : LOW_FROM) : sight.near ? NEAR_UNTIL : NEAR_FROM);
      const hidden = away <= 0 ? 0 : above <= 0 ? Number.POSITIVE_INFINITY : (sight.h * away) / above;
      sight.hides = hidden > (sight.hides ? HIDES_UNTIL : HIDES_FROM);
      sight.inFront = this.standsInFront(sight, sight.inFront ? ROOM_UNTIL : ROOM_FROM);
      look = sight.near || sight.inFront ? 'frame' : sight.hides ? 'pane' : 'wall';
    } else {
      sight.near = false;
      sight.hides = false;
      sight.inFront = false;
    }
    if (look === sight.look) return;
    sight.look = look;
    sight.mesh.material = look === 'wall' ? sight.solidLook : look === 'pane' ? sight.paneLook : sight.frameLook;
  }

  /**
   * Does this wall stand in front of the robot: does it hide, from the eye, any of the box of the
   * robot, or any of the floor within `room` mm of that box? (No robot yet: no.)
   *
   * What a wall hides of the floor is its own footprint, the same footprint drawn larger from the
   * point under the eye - as far as the lines that pass over its top come down - and all that lies
   * between the two. (What it hides higher up, of the robot itself, stands on that part of the
   * floor: no more need be asked.) Turned round: the wall hides some of the robot when its
   * footprint meets the box of the robot, the same box drawn towards the eye by as much, or what
   * lies between the two. Two shapes without a hollow do not meet when, seen along one of their
   * edges, they lie apart: that is what is asked here, edge by edge.
   */
  private standsInFront(sight: Sight, room: number): boolean {
    if (!this.robotConfig) return false;
    const eye = this.eye;
    const reach = eye[1] > sight.h ? Math.min(eye[1] / (eye[1] - sight.h), NO_END) : NO_END;
    // in the frame of the wall, from its middle - `a` along it, `b` across it: the eye, and the corners of the robot
    const ea = (eye[2] - sight.z) * sight.nx - (eye[0] - sight.x) * sight.nz;
    const eb = (eye[0] - sight.x) * sight.nx + (eye[2] - sight.z) * sight.nz;
    const side = eb > sight.half ? 1 : eb < -sight.half ? -1 : 0;
    const box = this.robotBox;
    const outline = this.outline;
    let before = Number.POSITIVE_INFINITY;
    for (let corner = 0; corner < 4; corner++) {
      const x = box[corner * 2] - sight.x;
      const z = box[corner * 2 + 1] - sight.z;
      outline[corner * 2] = z * sight.nx - x * sight.nz;
      outline[corner * 2 + 1] = x * sight.nx + z * sight.nz;
      before = Math.min(before, outline[corner * 2 + 1] * side);
    }
    // A wall the whole robot stands before hides none of it, however near to it the robot is: such
    // a wall is behind the robot. (Half a millimetre is forgiven: a robot that pushes against it.)
    if (side !== 0 && before >= sight.half - 0.5) return false;
    // the directions to the right of the robot and ahead of it (length 1)
    let ra = outline[2] - outline[0];
    let rb = outline[3] - outline[1];
    let fa = outline[0] - outline[6];
    let fb = outline[1] - outline[7];
    const wide = Math.hypot(ra, rb) || 1;
    const long = Math.hypot(fa, fb) || 1;
    ra /= wide;
    rb /= wide;
    fa /= long;
    fb /= long;
    // `room` round the box: every corner goes out along both of its edges; and the same corner drawn towards the eye
    for (let corner = 0; corner < 4; corner++) {
      const right = corner === 1 || corner === 2 ? room : -room;
      const ahead = corner < 2 ? room : -room;
      const a = outline[corner * 2] + right * ra + ahead * fa;
      const b = outline[corner * 2 + 1] + right * rb + ahead * fb;
      outline[corner * 2] = a;
      outline[corner * 2 + 1] = b;
      outline[8 + corner * 2] = ea + (a - ea) / reach;
      outline[9 + corner * 2] = eb + (b - eb) / reach;
    }
    // seen along the wall and across it, along the robot and across it, and along each line from the eye to a corner
    if (this.apart(sight, 1, 0) || this.apart(sight, 0, 1) || this.apart(sight, ra, rb) || this.apart(sight, fa, fb)) return false;
    for (let corner = 0; corner < 4; corner++) {
      if (this.apart(sight, eb - outline[corner * 2 + 1], outline[corner * 2] - ea)) return false;
    }
    return true;
  }

  /** Measured in the direction (a, b) of the frame of a wall: do the eight points of `outline` lie apart from the footprint of the wall? (A direction without a length parts nothing.) */
  private apart(sight: Sight, a: number, b: number): boolean {
    const length = Math.hypot(a, b);
    if (length < 1e-9) return false;
    const outline = this.outline;
    let low = Number.POSITIVE_INFINITY;
    let high = Number.NEGATIVE_INFINITY;
    for (let k = 0; k < 16; k += 2) {
      const at = outline[k] * a + outline[k + 1] * b;
      if (at < low) low = at;
      if (at > high) high = at;
    }
    const wall = sight.along * Math.abs(a) + sight.half * Math.abs(b);
    return low > wall || high < -wall;
  }

  // ---------------------------------------------------------------------------------------------
  // What the referee holds
  // ---------------------------------------------------------------------------------------------

  private propEntry(prop: RefereeProp): Entry {
    const taken: Taken = [];
    const { w, l, h, fill, label } = prop;
    const sizes = `${w}|${l}|${h}`;
    const look = `${sizes}|${fill}|${label}|${prop.labelMm ?? -1}`;
    const flags = propFlags(prop);
    const span = Math.max(w, l);
    let geometry: BufferGeometry;
    let materials: Material[];
    let glass = false;
    if (flags & ON_TOP) {
      // the Team Box: glass with a firm frame, so that the screen and the lights of the robot still show under it
      glass = true;
      geometry = this.geometry(taken, `glass|${sizes}`, () => glassShape(w, l, h));
      /** a sheet of the glass, `wide` x `high` mm, with the name of the box in its middle */
      const sheet = (key: string, wide: number, high: number, room: number, size: number): Material =>
        (label
          ? this.print(taken, `${key}|${look}`, wide, high, 'wet', (ctx) => {
              ctx.globalAlpha = GLASS_OPACITY;
              ctx.fillStyle = fill;
              ctx.fillRect(0, 0, wide, high);
              ctx.globalAlpha = 1;
              words(ctx, label, wide / 2, high / 2, room, size);
            }, true)
          : null) ?? this.paint(taken, fill, 'wet', GLASS_OPACITY);
      const size = prop.labelMm ?? Math.min(w, l) * 0.2;
      materials = [this.paint(taken, rgbCss(shade(parseHex(fill), -0.3)), 'plastic'), sheet('glass', span, h, Math.min(w, l) * 0.8, size), sheet('lid', w, l, w * 0.86, size)];
    } else if (Math.min(w, l) < CARD_THICKNESS) {
      // a card: its name on both of its faces
      geometry = this.geometry(taken, `card|${sizes}`, () => cardShape(w, l, h));
      const face = label
        ? this.print(taken, `card|${look}`, span, h, 'paint', (ctx) => {
            ctx.fillStyle = fill;
            ctx.fillRect(0, 0, span, h);
            words(ctx, label, span / 2, h / 2, span * 0.8, prop.labelMm ?? h * 0.22);
          })
        : null;
      materials = [face ?? this.paint(taken, fill, 'paint'), this.paint(taken, fill, 'paint')];
    } else {
      // a block: its name on its top and on its sides (the letter flap of a tower)
      geometry = this.geometry(taken, `prop|${sizes}`, () => blockShape(w, l, h, 2, 1.2));
      const plain = (): Material => this.paint(taken, fill, 'wood');
      const side = label
        ? this.print(taken, `prop-side|${look}`, span, h, 'wood', (ctx) => {
            ctx.fillStyle = fill;
            ctx.fillRect(0, 0, span, h);
            words(ctx, label, span / 2, h / 2, span * 0.8, Math.min(prop.labelMm ?? h * 0.6, h * 0.8));
          })
        : null;
      const top = label
        ? this.print(taken, `prop-top|${look}`, w, l, 'wood', (ctx) => {
            ctx.fillStyle = fill;
            ctx.fillRect(0, 0, w, l);
            words(ctx, label, w / 2, l / 2, w * 0.8, Math.min(prop.labelMm ?? l * 0.6, l * 0.8));
          })
        : null;
      materials = [side ?? plain(), top ?? plain()];
    }
    const entry = this.entry(`prop:${prop.id}`, taken, geometry, materials, { kind: '', w, l, h, fill, label, flags, labelMm: prop.labelMm ?? -1 });
    // (glass throws no shadow: the robot under it would stand in the dark)
    if (glass) entry.object.castShadow = false;
    return entry;
  }
}

// =============================================================================================
// Writing on a picture
// =============================================================================================

/** The letter of a game element, as drawBody writes it: bold, centred on (x, y), `size` mm high. */
function letter(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, ink: string): void {
  ctx.font = `700 ${size}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ink;
  ctx.fillText(text, x, y + size * 0.06);
}

/** The name of what the referee holds, as drawProps writes it (dark, with a light halo): `size` mm high, smaller where it would be wider than `room`. */
function words(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, room: number, size: number): void {
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${size}px ${FONT}`;
  const wide = ctx.measureText(text).width;
  const fitted = wide > room ? (size * room) / wide : size;
  ctx.font = `700 ${fitted}px ${FONT}`;
  haloText(ctx, text, x, y + fitted * 0.06, PROP_INK, PROP_HALO, fitted * 0.16);
}

/** What stands on the field: see the head of this file. `drawn`: the organiser's drawings, by kind of body (left out: none). */
export function createThingsModel(kit: Kit, drawn: DrawnPieces = {}): ThingsModel {
  return new Things(kit, drawn);
}
