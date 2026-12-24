/**
 * The marks of the 3D stage: what the three switches under the mat show - Zones, Path, Sensors -
 * and, while the robot may still be placed, the start zone and the red outline of a start pose
 * that is not allowed.
 *
 * They say what the view from above says (../render.ts), with its colours, its conditions and
 * its words; only where a mark lies is decided here, because the 3D picture has heights:
 *
 *   on the floor    the areas of the zones and their names, the start zone, the driven path, the
 *                   outline of a refused start pose. They lie a fraction of a millimetre above
 *                   the mat and are pulled towards the viewer a little more (polygonOffset), so
 *                   that they never flicker with it. None of them hides another: the order they
 *                   are painted in is their renderOrder.
 *   at its height   the beam of the ultrasonic sensor, flat, as high as the sensor is
 *                   (RobotConfig.ultrasonic.height: the engine sees what reaches that height),
 *                   with a low band at its end where it met something, and the distance beside
 *                   that end, upright, facing the viewer. The air of a fan, flat as well.
 *   seen through    the reach of a colour sensor fixed to the front: at the height of the sensor,
 *   the robot       where it is - and, faintly, also where something hides it, since a robot that
 *                   faces away from the viewer would hide all of it. And the four dots of the
 *                   line sensor: on the mat under the front of the robot, where the sensor reads
 *                   it - and, faintly, also where something hides them, which the robot nearly
 *                   always does.
 *
 * The view from above measures its line widths and its letters in screen dots. A 3D picture has
 * no dot of one size (the viewer comes closer and goes away), so they are millimetres on the mat
 * here: as large as a dot is on a stage of the usual size that shows the whole field (dotOf).
 *
 * How it stays cheap: a part is made the first time its switch is on, and a switch that is off
 * only hides it. The zones and their names are made again only when the zones are other ones;
 * the path only gets its new points (into buffers that grow by doubling); what follows the robot
 * is moved, not made again, and its few numbers are written into buffers that are already there.
 * Nothing here casts or receives a shadow. The marks are signs, not things: their materials take
 * no light (MeshBasicMaterial), so a colour given here is the colour seen, also in a shadow.
 *
 * Every part has a name (Object3D.name) that a test, or the stage, can ask the root for:
 * 'zones', 'zone-names', 'start-zone', 'path', 'ghost', 'beam' (its fan; the bands across its end
 * are a part of it, 'beam/end'), 'distance', 'probes' (a group: the dots, and once more for where
 * they are hidden), 'colour-sight' (a group: its edge and its colour, each once more for where it
 * is hidden) and 'fan-air'.
 *
 * Usable under Node: no canvas is touched here. Letters are painted through Kit.picture, which
 * answers null where there is no canvas - then the names of the zones and the distance are left
 * out, and everything else is as in the browser.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  GreaterDepth,
  Group,
  LessEqualDepth,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  MeshBasicMaterial,
  SRGBColorSpace,
  ShapeUtils,
  Sprite,
  SpriteMaterial,
  Vector2,
  type Camera,
  type Texture,
  type WebGLRenderer,
} from 'three';
import { rayBoxDistance } from '../../core/engine-collide';
import { DEG, obbCorners, type Rect, type Vec2 } from '../../core/geometry';
import { robotShapesAt } from '../../core/robot';
import { PROBE_NAMES, type FixedWall, type Pose, type RobotConfig, type SensorSnapshot, type ZoneOverlay } from '../../core/types';
import { FONT, STAGE_MARGIN, beamOf, colourSight, haloText, placeZoneLabels, roundRect } from '../render';
import { SENSOR_COLOR_CSS } from '../robot-parts';
import type { Trail } from '../trail';
import type { Covered } from './camera';
import type { Kit, MarksInput, MarksModel, Sim3D } from './contract';
import { placeAhead, placeOf, turnOf, type Point3 } from './space';

// =============================================================================================
// Sizes
// =============================================================================================

/**
 * The width, in screen dots, of the stage whose dot the marks are measured in. The stage of the
 * simulator is some 400 to 600 dots wide, and the 3D picture of the whole field shows the middle
 * of the mat a little smaller than the view from above does: 460 makes a line about as thick in
 * that picture as the view from above draws it on a stage 540 dots wide. (A larger number makes
 * every line thinner and every letter smaller.)
 */
const USUAL_STAGE = 460;

/**
 * How many millimetres a screen dot of the view from above is on a stage of the usual size
 * that shows this mat and the strip of table around it: 2.9 mm on a mat of 1250 mm. Every
 * "dots" below is multiplied by it.
 */
function dotOf(mat: { width: number; height: number }): number {
  return (Math.max(mat.width, mat.height) + 2 * STAGE_MARGIN) / USUAL_STAGE;
}

/** How far above the mat a mark of the floor lies (mm). */
const FLOOR_LIFT = 0.3;

/**
 * The order the marks are painted in. Those of the floor come before everything else that is
 * see-through (a pane of a wall, the Team Box: they are 0), as the floor is under everything;
 * the others after it. The numbers of the view from above, read down its drawStage: areas, start
 * zone, path - and the names after the path, so that the path never strikes a name through.
 */
const ORDER = { zones: -60, start: -55, path: -50, names: -45, ghost: -40, beam: 10, air: 12, sight: 20, probes: 26, distance: 30 } as const;

/** A corner sharper than this is not drawn to its point (the limit of the mitre, as a multiple of half the line width). */
const MITRE_LIMIT = 3;

// ---- zones (drawZoneAreas, drawZoneNames)
const ZONE_LINE_DOTS = 2;
const ZONE_DASH_DOTS = [6, 4] as const;
const ZONE_FILL = 0.3;
const ZONE_FILL_START = 0.1;
/** how many straight pieces the outline of a round zone has */
const ELLIPSE_STEPS = 64;
/** (the view from above writes them 10 dots high; lying on the floor a letter is seen less high than it is, so they are a little higher here) */
const NAME_FONT_DOTS = 12;
const NAME_GAP_DOTS = 5;
/** a wall that runs along an edge of the mat, at most this far from it (mm), has no name written under it or beyond it */
const NAME_WALL_EDGE = 60;
const NAME_HALO_DOTS = 3;
/**
 * A viewer who has the whole field in the picture looks at it from over the middle of its width -
 * from the lower edge or, with the names turned round, from the upper one -, the eye about this
 * many times the longer side of the mat above the table ('field' of camera.ts on a picture that
 * is wider than high: 1.1 to 1.25). From that viewer a wall hides a strip of the floor on its
 * side away from the middle of the mat: a name is kept out of that strip as well (see nameRoom).
 */
const NAME_EYE_HEIGHT = 1.2;
const NAME_INK = '#0f172a';
const NAME_HALO = 'rgba(255, 255, 255, 0.92)';
/** the picture all names are painted into: its width, the height of its letters, the room round a name (pixels) */
const NAMES_WIDTH = 1024;
const NAMES_FONT = 40;
const NAMES_PAD = 12;
/** the height of the strip one name gets, in letter heights: 0.4 above the letters, the letters, 0.4 below */
const NAMES_STRIP = 1.8;

// ---- path (drawTrail)
const PATH_EDGE_DOTS = 4.5;
const PATH_CORE_DOTS = 2.5;
const PATH_COLOUR = '#c026d3';
const PATH_EDGE_ALPHA = 0.75;
/** the pieces the buffers of the path have room for at first; they double when they are full */
const PATH_ROOM = 256;
/** how many dots the little picture across the ribbon has */
const PATH_TEXELS = 32;

// ---- start zone and refused pose (drawStartZone, drawGhost)
const START_LINE_DOTS = 2.5;
/** the two colours take turns along the outline: this many dots of the first, then of the second */
const START_DASH_DOTS = [6, 9] as const;
const GHOST_LINE_DOTS = 2.5;
const GHOST_DASH_DOTS = [7, 4] as const;
const RED = '#dc2626';

// ---- sensors (drawUltrasonicBeam, drawUltrasonicLabel, drawProbes, drawColourSight, drawFanAir)
const BEAM_COLOUR = '#0ea5e9';
const BEAM_END_COLOUR = '#0284c7';
const BEAM_SEEN_ALPHA = 0.26;
const BEAM_EMPTY_ALPHA = 0.22;
const BEAM_STEPS = 16;
const BEAM_END_DOTS = 3;
/** the band that stands at the end of a beam that met something: this high (mm), half above and half below the beam */
const BEAM_BAND = 10;
/**
 * The flat fan of the beam is all there for a viewer who looks down on it at this angle or a
 * steeper one, and is nearly gone (this part of it is left) at this angle or a flatter one - for
 * a viewer in front of the robot only: see Beam.
 */
const BEAM_OPEN_DEG = 40;
const BEAM_EDGE_ON_DEG = 8;
const BEAM_EDGE_ON_LEFT = 0.1;
const DISTANCE_FONT_DOTS = 11;
const DISTANCE_ASIDE_DOTS = 24;
const DISTANCE_INK = '#075985';
const DISTANCE_HALO = 'rgba(255, 255, 255, 0.95)';
/**
 * The plate the distance is written on, in letter heights: how high it is, how far it goes on
 * beyond the first and the last letter, how round its corners are. (The view from above gives
 * every letter a halo of its own, 3.5 dots wide. Seen large, on a dark mat, such halos leave a
 * dark notch between the number and its "cm": here one plate lies behind all of the letters.)
 */
const DISTANCE_PLATE_HEIGHT = 1.25;
const DISTANCE_PLATE_BEYOND = 0.3;
const DISTANCE_PLATE_ROUND = 0.4;
/** the picture of the distance: its size and the height of its letters (pixels) */
const DISTANCE_WIDTH = 256;
const DISTANCE_HEIGHT = 88;
const DISTANCE_FONT = 48;
/** the middle of the number is this far above the beam (mm), so that it does not stand in the mat */
const DISTANCE_RISE = 12;
/**
 * The letters of the distance are never lower on the screen than this (dots of the screen): the
 * view from above writes them 11 high on a stage of any size. And they never grow to more than
 * this many times their size on the mat, however far away the viewer goes.
 */
const DISTANCE_MIN_SCREEN = 12;
const DISTANCE_MAX_GROWTH = 6;
/**
 * ... and never higher than this: to a viewer who is a hand's width away, letters as large as
 * they are on the mat would fill the picture - and the picture they are painted in is only
 * DISTANCE_FONT dots sharp.
 */
const DISTANCE_MAX_SCREEN = 22;
/** the plate of the distance keeps this far from the edge of the picture (dots of the screen) */
const DISTANCE_EDGE_SCREEN = 4;
const PROBE_RADII = [6.6, 5.6, 3.9] as const;
const PROBE_EDGE = '#0f172a';
const PROBE_ON_LINE = '#f97316';
const PROBE_OFF_LINE = '#ffffff';
const PROBE_STEPS = 20;
/** how much of the dots of the line sensor shows where something hides them (the robot itself, nearly always) */
const PROBE_HIDDEN_ALPHA = 0.4;
/**
 * The reach of the colour sensor is as wide at its end as the view from above draws it on a
 * stage with this many dots per millimetre (colourSight takes the same number): 12 mm.
 */
const SIGHT_DOTS_PER_MM = 0.8;
/** at the face of the sensor it is this wide (mm): the eye of the sensor */
const SIGHT_NEAR_WIDTH = 5;
/** the band that stands across its end is this high (mm), half above and half below the sensor */
const SIGHT_BAND = 6;
/** the dark line round it: this wide (mm), and this much there */
const SIGHT_LINE = 1;
const SIGHT_EDGE = '#0f172a';
const SIGHT_EDGE_ALPHA = 0.8;
const SIGHT_NONE = '#ffffff';
/** how much of its colour is there: while the sensor reads none (light that falls on nothing), and while it reads a colour */
const SIGHT_NONE_ALPHA = 0.3;
const SIGHT_SEEN_ALPHA = 0.92;
/** how much of the reach shows where something hides it */
const SIGHT_HIDDEN_ALPHA = 0.4;
const AIR_COLOUR = '#64748b';
const AIR_NEAR_ALPHA = 0.42;
const AIR_FAR_ALPHA = 0.1;
const AIR_EDGE_COLOUR = '#475569';
const AIR_EDGE_ALPHA = 0.55;
const AIR_EDGE_DOTS = 1;
const AIR_RAYS = 21;
const AIR_WAVES = 4;
const AIR_WAVE_LIGHT = '#ffffff';
const AIR_WAVE_DARK = '#334155';
const AIR_WAVE_LIGHT_DOTS = 4;
const AIR_WAVE_DARK_DOTS = 1.8;
/** one line of air needs this long (seconds of the match) from the fan to the end of its reach */
const AIR_WAVE_SECONDS = 0.6;
/** a line of air is this part of the cone wide */
const AIR_WAVE_PART = 0.8;
/** where the air of a fan is drawn when nothing says how high the fan is: at this part of the robot's height */
const AIR_HEIGHT_PART = 2 / 3;

/** One colour object for every conversion from a CSS colour to the numbers a buffer wants. */
const INK = new Color();
/** ... and one pair of numbers for the size of the canvas. */
const SCREEN = new Vector2();

// =============================================================================================
// Flat drawings: triangles that lie at one height
// =============================================================================================

/**
 * Collects triangles that lie flat, `lift` mm above the mat, each corner with a colour and a
 * see-through of its own. Points are given as on the mat (x to the right, y down the mat).
 */
class FlatPaint {
  readonly positions: number[] = [];
  readonly colours: number[] = [];
  private r = 1;
  private g = 1;
  private b = 1;
  private a = 1;

  constructor(private readonly lift: number) {}

  /** the colour of what is added from now on */
  ink(css: string, alpha: number): void {
    INK.set(css);
    this.r = INK.r;
    this.g = INK.g;
    this.b = INK.b;
    this.a = alpha;
  }

  /** how many corners have been added */
  get corners(): number {
    return this.positions.length / 3;
  }

  triangle(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): void {
    this.positions.push(...placeOf(ax, ay, this.lift), ...placeOf(bx, by, this.lift), ...placeOf(cx, cy, this.lift));
    for (let i = 0; i < 3; i++) this.colours.push(this.r, this.g, this.b, this.a);
  }

  /** a four-sided piece; its corners in order round it */
  quad(a: Vec2, b: Vec2, c: Vec2, d: Vec2): void {
    this.triangle(a.x, a.y, b.x, b.y, c.x, c.y);
    this.triangle(a.x, a.y, c.x, c.y, d.x, d.y);
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(this.positions), 3));
    geometry.setAttribute('color', new BufferAttribute(new Float32Array(this.colours), 4));
    return geometry;
  }
}

/** The material of a flat drawing on the floor: the colours of its corners, see-through, never in the way of the depth of a thing. */
function floorMaterial(): MeshBasicMaterial {
  return new MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
}

/** The points of a closed outline without a point that is written twice in a row (or at both ends). */
function cleanLoop(points: readonly Vec2[]): Vec2[] {
  const out: Vec2[] = [];
  for (const p of points) {
    const last = out[out.length - 1];
    if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1e-6) out.push(p);
  }
  while (out.length > 1 && Math.hypot(out[0].x - out[out.length - 1].x, out[0].y - out[out.length - 1].y) <= 1e-6) out.pop();
  return out;
}

/** The unit vector across the line from a to b (to its right-hand side on the mat). */
function across(a: Vec2, b: Vec2): Vec2 {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length = Math.hypot(dx, dy) || 1;
  return { x: -dy / length, y: dx / length };
}

/** A closed outline as a band `width` wide around its line, its corners drawn to a point (as a canvas strokes it). */
function strokeLoop(paint: FlatPaint, loop: readonly Vec2[], width: number): void {
  const pts = cleanLoop(loop);
  const n = pts.length;
  if (n < 2) return;
  const half = width / 2;
  const inner: Vec2[] = [];
  const outer: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const n0 = across(pts[(i + n - 1) % n], p);
    const n1 = across(p, pts[(i + 1) % n]);
    let mx = n0.x + n1.x;
    let my = n0.y + n1.y;
    const length = Math.hypot(mx, my);
    if (length < 1e-6) {
      mx = n1.x;
      my = n1.y;
    } else {
      mx /= length;
      my /= length;
    }
    const reach = half / Math.max(mx * n1.x + my * n1.y, 1 / MITRE_LIMIT);
    inner.push({ x: p.x - mx * reach, y: p.y - my * reach });
    outer.push({ x: p.x + mx * reach, y: p.y + my * reach });
  }
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    paint.quad(inner[i], outer[i], outer[j], inner[j]);
  }
}

/**
 * A closed outline in dashes: `on` long, then `off` long, measured along the outline from its
 * first point, and begun `offset` into that pattern (lineDashOffset of a canvas). A dash that
 * ends at a corner goes half a width further, so that the corner is closed.
 */
function dashLoop(paint: FlatPaint, loop: readonly Vec2[], width: number, on: number, off: number, offset = 0): void {
  const pts = cleanLoop(loop);
  const n = pts.length;
  const period = on + off;
  if (n < 2 || !(period > 0) || !(on > 0)) return;
  const half = width / 2;
  let walked = 0;
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (!(length > 1e-9)) continue;
    const dx = (b.x - a.x) / length;
    const dy = (b.y - a.y) / length;
    const nx = -dy * half;
    const ny = dx * half;
    let at = 0;
    while (at < length - 1e-9) {
      const phase = (((walked + at + offset) % period) + period) % period;
      const isOn = phase < on;
      const run = Math.min(length - at, (isOn ? on : period) - phase);
      if (isOn) {
        const from = at <= 1e-9 ? -half : at;
        const to = at + run >= length - 1e-9 ? length + half : at + run;
        const p = { x: a.x + dx * from, y: a.y + dy * from };
        const q = { x: a.x + dx * to, y: a.y + dy * to };
        paint.quad({ x: p.x - nx, y: p.y - ny }, { x: p.x + nx, y: p.y + ny }, { x: q.x + nx, y: q.y + ny }, { x: q.x - nx, y: q.y - ny });
      }
      // (a run is never shorter than this: a pattern of a few thousandths of a millimetre would never end)
      at += Math.max(run, 1e-6);
    }
    walked += length;
  }
}

/** The inside of a closed outline of any shape (it may have corners that point inwards). */
function fillLoop(paint: FlatPaint, loop: readonly Vec2[]): void {
  const pts = cleanLoop(loop);
  if (pts.length < 3) return;
  const contour = pts.map((p) => new Vector2(p.x, p.y));
  for (const [a, b, c] of ShapeUtils.triangulateShape(contour, [])) {
    paint.triangle(contour[a].x, contour[a].y, contour[b].x, contour[b].y, contour[c].x, contour[c].y);
  }
}

/** The four corners of a rectangle of the mat, round it. */
function rectLoop(rect: Rect): Vec2[] {
  return [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.w, y: rect.y },
    { x: rect.x + rect.w, y: rect.y + rect.h },
    { x: rect.x, y: rect.y + rect.h },
  ];
}

/** The ellipse that fills a rectangle, as an outline of straight pieces. */
function ellipseLoop(rect: Rect): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < ELLIPSE_STEPS; i++) {
    const a = (i / ELLIPSE_STEPS) * Math.PI * 2;
    out.push({ x: rect.x + rect.w / 2 + (Math.cos(a) * rect.w) / 2, y: rect.y + rect.h / 2 + (Math.sin(a) * rect.h) / 2 });
  }
  return out;
}

// =============================================================================================
// Zones: the coloured areas and their names
// =============================================================================================

/** True when two zones are drawn alike (the same area, colour, kind and name). */
function sameZone(a: ZoneOverlay, b: ZoneOverlay): boolean {
  if (a === b) return true;
  if (a.label !== b.label || a.color !== b.color || a.kind !== b.kind || a.shape !== b.shape) return false;
  if (a.rect.x !== b.rect.x || a.rect.y !== b.rect.y || a.rect.w !== b.rect.w || a.rect.h !== b.rect.h) return false;
  const p = a.outline;
  const q = b.outline;
  if (p === q) return true;
  if (!p || !q || p.length !== q.length) return false;
  for (let i = 0; i < p.length; i++) if (p[i].x !== q[i].x || p[i].y !== q[i].y) return false;
  return true;
}

/** The areas of all zones as one flat drawing: each filled see-through, with its outline (dashed for a delivery zone). */
function zoneAreas(overlays: readonly ZoneOverlay[], dot: number): BufferGeometry {
  const paint = new FlatPaint(FLOOR_LIFT);
  const line = ZONE_LINE_DOTS * dot;
  for (const zone of overlays) {
    const turned = zone.outline !== undefined && zone.outline.length >= 3;
    const round = !turned && zone.shape === 'ellipse';
    const loop = turned ? (zone.outline as readonly Vec2[]) : round ? ellipseLoop(zone.rect) : rectLoop(zone.rect);
    // (a round zone is never the start zone: the view from above fills it like any other)
    paint.ink(zone.color, !round && zone.kind === 'start' ? ZONE_FILL_START : ZONE_FILL);
    if (turned) fillLoop(paint, loop);
    else if (round) {
      const cx = zone.rect.x + zone.rect.w / 2;
      const cy = zone.rect.y + zone.rect.h / 2;
      for (let i = 0; i < loop.length; i++) {
        const next = loop[(i + 1) % loop.length];
        paint.triangle(cx, cy, loop[i].x, loop[i].y, next.x, next.y);
      }
    } else paint.quad(loop[0], loop[1], loop[2], loop[3]);
    paint.ink(zone.color, 1);
    if (!round && zone.kind === 'delivery') dashLoop(paint, loop, line, ZONE_DASH_DOTS[0] * dot, ZONE_DASH_DOTS[1] * dot);
    else strokeLoop(paint, loop, line);
  }
  return paint.geometry();
}

/** A name in the picture of all names: where its strip is (pixels) and how wide its letters came out. */
interface NameCell {
  x: number;
  y: number;
  w: number;
  /** the width of the letters as they were painted (pixels); 0 until they are */
  text: number;
}

/**
 * Where each name gets its strip in the picture of all names, shelf by shelf. The width of a
 * name is not known before a canvas has measured it, so every strip is as wide as the name
 * could be at most (letters as wide as they are high are not to be met in a bold sans serif);
 * a name that still comes out wider is squeezed into its strip.
 */
function nameCells(overlays: readonly ZoneOverlay[]): { cells: NameCell[]; height: number } {
  const strip = Math.ceil(NAMES_FONT * NAMES_STRIP);
  const cells: NameCell[] = [];
  let x = 0;
  let y = 0;
  for (const zone of overlays) {
    const w = Math.min(NAMES_WIDTH, Math.ceil(zone.label.length * NAMES_FONT * 0.72) + 2 * NAMES_PAD);
    if (x + w > NAMES_WIDTH) {
      x = 0;
      y += strip;
    }
    cells.push({ x, y, w, text: 0 });
    x += w;
  }
  return { cells, height: y + strip };
}

/**
 * What a name of a zone must stay on: the mat and the strip of table the view from above shows
 * round it, less `edge` for the halo of the letters. A name lies on the floor here, so it cannot
 * be written across a wall as the view from above does it: where a wall runs along an edge of
 * the mat (the frame of Logistique intelligente, the outer walls of Fire Chief), the stage ends
 * at the inner side of that wall.
 */
function nameStage(mat: { width: number; height: number }, walls: readonly FixedWall[] | undefined, edge: number): Rect {
  let left = -STAGE_MARGIN;
  let top = -STAGE_MARGIN;
  let right = mat.width + STAGE_MARGIN;
  let bottom = mat.height + STAGE_MARGIN;
  for (const wall of walls ?? []) {
    const corners = obbCorners(wall);
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    if (x1 - x0 >= y1 - y0) {
      // it runs across the mat: along the far edge or the near one?
      if (y0 < NAME_WALL_EDGE) top = Math.max(top, y1);
      if (y1 > mat.height - NAME_WALL_EDGE) bottom = Math.min(bottom, y0);
    } else {
      if (x0 < NAME_WALL_EDGE) left = Math.max(left, x1);
      if (x1 > mat.width - NAME_WALL_EDGE) right = Math.min(right, x0);
    }
  }
  return { x: left + edge, y: top + edge, w: Math.max(0, right - left - 2 * edge), h: Math.max(0, bottom - top - 2 * edge) };
}

/**
 * Where a wall stands on the mat - the rectangle along the edges of the mat that holds its foot -
 * and how far the letters of a name must keep from it on its left and on its right (mm).
 */
interface Foot extends Rect {
  left: number;
  right: number;
}

/**
 * The feet of the walls of a field. Letters keep the room of their halo from a foot; on the side
 * of a wall that is away from the middle of the mat they keep as far as the wall hides the floor
 * from a viewer over that middle (NAME_EYE_HEIGHT), when that is more.
 */
function feetOf(walls: readonly FixedWall[], mat: { width: number; height: number }, halo: number): Foot[] {
  const eye = NAME_EYE_HEIGHT * Math.max(mat.width, mat.height);
  return walls.map((wall) => {
    const corners = obbCorners(wall);
    const xs = corners.map((c) => c.x);
    const ys = corners.map((c) => c.y);
    const x = Math.min(...xs);
    const y = Math.min(...ys);
    const w = Math.max(...xs) - x;
    const fromMiddle = x + w / 2 - mat.width / 2;
    // (the line from the eye over the top of the wall comes down this far beyond its foot)
    const hidden = Math.max(halo, (Math.abs(fromMiddle) * wall.h) / Math.max(1, eye - wall.h));
    return { x, y, w, h: Math.max(...ys) - y, left: fromMiddle < 0 ? hidden : halo, right: fromMiddle > 0 ? hidden : halo };
  });
}

/**
 * A name lies on the floor, and a wall stands on the floor: a name that is wider than the room
 * its area is in (Fire Chief: 'Living room (fire)') would run under the foot of the wall and come
 * out in the next room. This says where the letters of one name can lie instead.
 *
 * `left` and `right`: where placeZoneLabels put the letters; `top` and `bottom`: the strip of the
 * mat they lie in. `hold` is the place that must stay in the same room as the name: the middle of
 * the area for a name above or below it (`side` 0); for a name beside its area the edge of the
 * name that is next to the area (`side` 1: the name is on the right of its area, -1: on the left) -
 * such a name is not moved towards its area either. The room is what is free in that strip round
 * `hold`: up to the nearest foot of a wall on each side, less what letters keep from it (see
 * feetOf; `halo` is the room of the letters' halo), and not beyond the stage. A name that fits is
 * moved sideways into it; one that does not is put in the middle of it and made smaller -
 * `factor`, for its width and its height alike - so that it ends where the room ends. Where there
 * is no room at all it stays as it was.
 */
function nameRoom(
  left: number,
  right: number,
  top: number,
  bottom: number,
  hold: number,
  side: -1 | 0 | 1,
  feet: readonly Foot[],
  stage: Rect,
  halo: number,
): { centre: number; factor: number } {
  const width = right - left;
  const asItIs = { centre: (left + right) / 2, factor: 1 };
  let free0 = side > 0 ? left : stage.x;
  let free1 = side < 0 ? right : stage.x + stage.w;
  for (const foot of feet) {
    // (a wall that does not come into the strip of the name is not in its way)
    if (foot.y + foot.h <= top - halo || foot.y >= bottom + halo) continue;
    if (foot.x + foot.w <= hold) free0 = Math.max(free0, foot.x + foot.w + foot.right);
    else if (foot.x >= hold) free1 = Math.min(free1, foot.x - foot.left);
    // (a wall that stands on that very place: no place sideways is better than another)
    else return asItIs;
  }
  const room = free1 - free0;
  if (!(room > 0) || !(width > 0)) return asItIs;
  if (width <= room) return { centre: Math.max(free0 + width / 2, Math.min(free1 - width / 2, asItIs.centre)), factor: 1 };
  return { centre: (free0 + free1) / 2, factor: room / width };
}

/** Text with a halo, as haloText writes it, made narrower when it is wider than `room`. Returns the width it took. */
function fittedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, room: number, ink: string, halo: string, haloWidth: number): number {
  const width = ctx.measureText(text).width;
  if (!(width > room)) {
    haloText(ctx, text, x, y, ink, halo, haloWidth);
    return width;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(room / width, 1);
  haloText(ctx, text, 0, 0, ink, halo, haloWidth);
  ctx.restore();
  return room;
}

/**
 * A veil nobody can see (white, one part in 255) under letters: where a letter's white halo ends,
 * the graphics card mixes it with what is beside it, and beside it would be "black, not there" -
 * a grey rim. With the veil it is "white, hardly there".
 */
const VEIL = 'rgba(255, 255, 255, 0.004)';

class Zones {
  private areas: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private names: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private picture: Texture | null = null;
  /** what the drawing was made from: the list as it was given, its zones, the size of a dot and of the mat, the walls of the field */
  private list: readonly ZoneOverlay[] | null = null;
  private items: ZoneOverlay[] = [];
  private dot = 0;
  private matWidth = 0;
  private matHeight = 0;
  private walls: readonly FixedWall[] | undefined = undefined;

  constructor(
    private readonly root: Group,
    private readonly kit: Kit,
  ) {}

  show(overlays: readonly ZoneOverlay[], mat: { width: number; height: number }, walls: readonly FixedWall[] | undefined, dot: number): void {
    if (!this.unchanged(overlays, mat, walls, dot)) this.build(overlays, mat, walls, dot);
    if (this.areas) this.areas.visible = true;
    if (this.names) this.names.visible = true;
  }

  hide(): void {
    if (this.areas) this.areas.visible = false;
    if (this.names) this.names.visible = false;
  }

  /** True when the drawing that is there shows these zones. (It looks at every zone, and makes nothing.) */
  private unchanged(overlays: readonly ZoneOverlay[], mat: { width: number; height: number }, walls: readonly FixedWall[] | undefined, dot: number): boolean {
    // (the engine makes a new list of walls when one is taken away: the names are placed again then)
    if (this.list === null || dot !== this.dot || mat.width !== this.matWidth || mat.height !== this.matHeight || walls !== this.walls) return false;
    const items = this.items;
    if (overlays.length !== items.length) return false;
    for (let i = 0; i < items.length; i++) {
      if (overlays[i] === items[i]) continue;
      if (!sameZone(overlays[i], items[i])) return false;
      // (the same zone in a new object: a list that is made again for every picture costs nothing more)
      items[i] = overlays[i];
    }
    this.list = overlays;
    return true;
  }

  private build(overlays: readonly ZoneOverlay[], mat: { width: number; height: number }, walls: readonly FixedWall[] | undefined, dot: number): void {
    this.clear();
    this.list = overlays;
    this.items = overlays.slice();
    this.dot = dot;
    this.matWidth = mat.width;
    this.matHeight = mat.height;
    this.walls = walls;
    if (overlays.length === 0) return;

    const areas = new Mesh(zoneAreas(overlays, dot), floorMaterial());
    areas.name = 'zones';
    areas.renderOrder = ORDER.zones;
    this.areas = areas;
    this.root.add(areas);
    const halo = NAME_HALO_DOTS * dot;
    this.writeNames(overlays, nameStage(mat, walls, halo), feetOf(walls ?? [], mat, halo), dot);
  }

  /**
   * The names, flat on the floor. All of them are painted into one picture; each is a four-sided
   * piece of the floor that shows its strip of that picture.
   *
   * Where a name lies is decided by placeZoneLabels of the view from above. A viewer who stands at
   * the lower edge of the mat has what stands in an area in front of the strip above it, so a name
   * is tried below its area first - the decision of the tilted view. A viewer on the other side of
   * the table would read every name upside down, and has the things in front of the other strip:
   * for that viewer there is a second set of pieces, each name turned round and tried above its
   * area first. Which set is painted is decided when the picture is (see the hook below).
   *
   * One thing the view from above need not care about: a name on the floor cannot cross a wall.
   * Every name of both sets is kept in the room its area is in (see nameRoom; `feet`: feetOf).
   */
  private writeNames(overlays: readonly ZoneOverlay[], stage: Rect, feet: readonly Foot[], dot: number): void {
    const { cells, height } = nameCells(overlays);
    const strip = Math.ceil(NAMES_FONT * NAMES_STRIP);
    const picture = this.kit.picture(NAMES_WIDTH, height, (ctx) => {
      ctx.clearRect(0, 0, NAMES_WIDTH, height);
      ctx.fillStyle = VEIL;
      ctx.fillRect(0, 0, NAMES_WIDTH, height);
      ctx.font = `700 ${NAMES_FONT}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      overlays.forEach((zone, i) => {
        const cell = cells[i];
        // the letters stand on the baseline, 0.72 of their height below the top of their box (placeZoneLabels)
        const baseline = cell.y + NAMES_FONT * (0.4 + 0.72);
        cell.text = fittedText(ctx, zone.label, cell.x + cell.w / 2, baseline, cell.w - 2 * NAMES_PAD, NAME_INK, NAME_HALO, (NAME_HALO_DOTS / NAME_FONT_DOTS) * NAMES_FONT);
      });
    });
    if (!picture) return;
    this.picture = picture;

    const fontSize = NAME_FONT_DOTS * dot;
    const mmPerPixel = fontSize / NAMES_FONT;
    const gap = NAME_GAP_DOTS * dot;
    const widthOf = new Map(overlays.map((zone, i) => [zone.label, cells[i].text * mmPerPixel]));
    const textWidth = (label: string): number => widthOf.get(label) ?? 0;
    const near = placeZoneLabels(overlays, textWidth, fontSize, gap, stage, 'below');
    const far = placeZoneLabels(overlays, textWidth, fontSize, gap, stage);

    const count = overlays.length;
    const positions = new Float32Array(count * 2 * 12);
    const uvs = new Float32Array(count * 2 * 8);
    const index = new Uint16Array(count * 2 * 6);
    const halo = NAME_HALO_DOTS * dot;
    /** One name: the middle of its letters, the top of their box, and the zone it is the name of. */
    const piece = (slot: number, cx: number, top: number, cell: NameCell, turned: boolean, zone: ZoneOverlay): void => {
      const half = (cell.text / 2) * mmPerPixel;
      const { x, y, w, h } = zone.rect;
      // which side of its area the name is on: that edge of the name stays where it is when the name is made smaller
      const under = top >= y + h;
      const over = top + fontSize <= y;
      const side = under || over ? 0 : cx > x + w / 2 ? 1 : -1;
      const hold = side === 0 ? x + w / 2 : cx - side * half;
      const room = nameRoom(cx - half, cx + half, top, top + fontSize, hold, side, feet, stage, halo);
      const size = fontSize * room.factor;
      const halfW = (half + NAMES_PAD * mmPerPixel) * room.factor;
      const halfH = (strip / 2) * mmPerPixel * room.factor;
      // (the letters' box is in the middle of the strip: turning a name round is turning its piece of the picture round)
      const cy = under ? top + size / 2 : over ? top + fontSize - size / 2 : top + fontSize / 2;
      const mx = room.centre;
      const corners = [placeOf(mx - halfW, cy - halfH, FLOOR_LIFT), placeOf(mx + halfW, cy - halfH, FLOOR_LIFT), placeOf(mx - halfW, cy + halfH, FLOOR_LIFT), placeOf(mx + halfW, cy + halfH, FLOOR_LIFT)];
      corners.forEach((corner, k) => positions.set(corner, slot * 12 + k * 3));
      const u0 = (cell.x + cell.w / 2 - cell.text / 2 - NAMES_PAD) / NAMES_WIDTH;
      const u1 = (cell.x + cell.w / 2 + cell.text / 2 + NAMES_PAD) / NAMES_WIDTH;
      // (a picture from a canvas is stored upside down unless it says otherwise)
      const v = (row: number): number => (picture.flipY ? 1 - row / height : row / height);
      const v0 = v(cell.y);
      const v1 = v(cell.y + strip);
      const uv = turned ? [u1, v1, u0, v1, u1, v0, u0, v0] : [u0, v0, u1, v0, u0, v1, u1, v1];
      uvs.set(uv, slot * 8);
      const base = slot * 4;
      index.set([base, base + 2, base + 1, base + 1, base + 2, base + 3], slot * 6);
    };
    overlays.forEach((zone, i) => {
      const box = near[i].box;
      piece(i, near[i].x, box ? box.y : near[i].y - fontSize * 0.72, cells[i], false, zone);
      // (tried above first, a place is the baseline of the letters: 0.72 of their height below the top of their box when the name went below its area, the bottom of the box otherwise)
      piece(count + i, far[i].x, far[i].below ? far[i].y - fontSize * 0.72 : far[i].y - fontSize, cells[i], true, zone);
    });

    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
    geometry.setIndex(new BufferAttribute(index, 1));
    geometry.setDrawRange(0, count * 6);
    const material = new MeshBasicMaterial({ map: picture, transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const names = new Mesh(geometry, material);
    names.name = 'zone-names';
    names.renderOrder = ORDER.names;
    // Which way the names are read is the camera's business, and the camera is known only when a
    // picture is taken: the first half of the pieces is for a viewer who looks up the mat, the
    // second half for one who looks down it. The half that is drawn is read at the moment of
    // drawing, so the choice counts for this very picture. Seen from the side, it stays what it was.
    names.onBeforeRender = (_renderer, _scene, camera: Camera) => {
      const e = camera.matrixWorld.elements;
      // (how far "up the screen" points up the mat: the camera's own up and where it looks, both laid on the floor)
      const upTheMat = e[10] - e[6];
      const start = geometry.drawRange.start;
      if (start === 0 && upTheMat < -0.3) geometry.setDrawRange(count * 6, count * 6);
      else if (start !== 0 && upTheMat > 0.3) geometry.setDrawRange(0, count * 6);
    };
    this.names = names;
    this.root.add(names);
  }

  private clear(): void {
    for (const mesh of [this.areas, this.names]) {
      if (!mesh) continue;
      this.root.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.picture?.dispose();
    this.areas = null;
    this.names = null;
    this.picture = null;
    this.list = null;
    this.items = [];
  }

  dispose(): void {
    this.clear();
  }
}

// =============================================================================================
// The start zone, and a start pose that is not allowed
// =============================================================================================

/** The outline of the start zone: two colours that take turns along it (white and dark; two reds when the wanted pose is not allowed). */
class StartZone {
  private mesh: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private x = NaN;
  private y = NaN;
  private w = NaN;
  private h = NaN;
  private dot = 0;
  /** how many corners belong to the first of the two colours */
  private first = 0;
  private illegal: boolean | null = null;

  constructor(private readonly root: Group) {}

  show(zone: Rect, dot: number, illegal: boolean): void {
    if (!this.mesh || zone.x !== this.x || zone.y !== this.y || zone.w !== this.w || zone.h !== this.h || dot !== this.dot) this.build(zone, dot);
    if (illegal !== this.illegal) this.colour(illegal);
    if (this.mesh) this.mesh.visible = true;
  }

  hide(): void {
    if (this.mesh) this.mesh.visible = false;
  }

  private build(zone: Rect, dot: number): void {
    this.dispose();
    this.x = zone.x;
    this.y = zone.y;
    this.w = zone.w;
    this.h = zone.h;
    this.dot = dot;
    const paint = new FlatPaint(FLOOR_LIFT);
    const loop = rectLoop(zone);
    const [one, two] = [START_DASH_DOTS[0] * dot, START_DASH_DOTS[1] * dot];
    // (drawStartZone strokes dashes of 9 with gaps of 6, then the same again begun 9 further: what shows is 6 of the first colour, 9 of the second)
    dashLoop(paint, loop, START_LINE_DOTS * dot, one, two);
    this.first = paint.corners;
    dashLoop(paint, loop, START_LINE_DOTS * dot, two, one, two);
    const mesh = new Mesh(paint.geometry(), floorMaterial());
    mesh.name = 'start-zone';
    mesh.renderOrder = ORDER.start;
    this.mesh = mesh;
    this.illegal = null;
    this.root.add(mesh);
  }

  /** Writes the two colours into the corners that are there (no new buffer). */
  private colour(illegal: boolean): void {
    if (!this.mesh) return;
    const colours = this.mesh.geometry.getAttribute('color') as BufferAttribute;
    const array = colours.array as Float32Array;
    const paintRun = (from: number, to: number, css: string, alpha: number): void => {
      INK.set(css);
      for (let i = from; i < to; i++) {
        array[i * 4] = INK.r;
        array[i * 4 + 1] = INK.g;
        array[i * 4 + 2] = INK.b;
        array[i * 4 + 3] = alpha;
      }
    };
    if (illegal) {
      paintRun(0, this.first, RED, 1);
      paintRun(this.first, colours.count, '#fecaca', 1);
    } else {
      paintRun(0, this.first, '#ffffff', 0.95);
      paintRun(this.first, colours.count, '#0f172a', 0.75);
    }
    colours.needsUpdate = true;
    this.illegal = illegal;
  }

  dispose(): void {
    if (!this.mesh) return;
    this.root.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh = null;
  }
}

/** The robot's footprint (its body and, with a claw, the two fingers of the open claw) in red: filled see-through, outlined in dashes. */
class Ghost {
  private mesh: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private config: RobotConfig | null = null;
  private dot = 0;

  constructor(private readonly root: Group) {}

  show(config: RobotConfig, pose: Pose, dot: number): void {
    if (!this.mesh || config !== this.config || dot !== this.dot) this.build(config, dot);
    const mesh = this.mesh;
    if (!mesh) return;
    // (the drawing was made for a robot at the corner of the mat that faces up it: it is moved and turned, never made again)
    mesh.position.set(pose.x, 0, pose.y);
    mesh.rotation.y = turnOf(pose.heading);
    mesh.visible = true;
  }

  hide(): void {
    if (this.mesh) this.mesh.visible = false;
  }

  private build(config: RobotConfig, dot: number): void {
    this.dispose();
    this.config = config;
    this.dot = dot;
    const paint = new FlatPaint(FLOOR_LIFT);
    for (const shape of robotShapesAt(config, { x: 0, y: 0, heading: 0 })) {
      const loop = obbCorners(shape);
      paint.ink(RED, 0.22);
      paint.quad(loop[0], loop[1], loop[2], loop[3]);
      paint.ink(RED, 1);
      dashLoop(paint, loop, GHOST_LINE_DOTS * dot, GHOST_DASH_DOTS[0] * dot, GHOST_DASH_DOTS[1] * dot);
    }
    const mesh = new Mesh(paint.geometry(), floorMaterial());
    mesh.name = 'ghost';
    mesh.renderOrder = ORDER.ghost;
    this.mesh = mesh;
    this.root.add(mesh);
  }

  dispose(): void {
    if (!this.mesh) return;
    this.root.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh = null;
  }
}

// =============================================================================================
// The driven path
// =============================================================================================

/**
 * What the ribbon looks like from one edge to the other: a white edge, the colour of the path,
 * a white edge - the two strokes of drawTrail - and one dot of nothing at each side, so that
 * the edge of the ribbon is soft. A picture one dot high, made from numbers (no canvas).
 */
function pathPicture(): DataTexture {
  const data = new Uint8Array(PATH_TEXELS * 4);
  // (the numbers of a picture are the colour as it is written: 0xc026d3)
  const written = INK.set(PATH_COLOUR).getHex(SRGBColorSpace);
  const core = [(written >> 16) & 255, (written >> 8) & 255, written & 255];
  const coreHalf = (PATH_CORE_DOTS / PATH_EDGE_DOTS) * (PATH_TEXELS / 2 - 1);
  for (let i = 0; i < PATH_TEXELS; i++) {
    const fromMiddle = Math.abs(i + 0.5 - PATH_TEXELS / 2);
    const outside = i === 0 || i === PATH_TEXELS - 1;
    const inCore = fromMiddle < coreHalf;
    data[i * 4] = inCore ? core[0] : 255;
    data[i * 4 + 1] = inCore ? core[1] : 255;
    data[i * 4 + 2] = inCore ? core[2] : 255;
    data[i * 4 + 3] = outside ? 0 : inCore ? 255 : Math.round(PATH_EDGE_ALPHA * 255);
  }
  const picture = new DataTexture(data, PATH_TEXELS, 1);
  picture.colorSpace = SRGBColorSpace;
  picture.magFilter = LinearFilter;
  picture.minFilter = LinearMipmapLinearFilter;
  picture.generateMipmaps = true;
  picture.needsUpdate = true;
  return picture;
}

/**
 * The path as a ribbon on the floor. Every piece of the path - from one stored point to the
 * next - has four corners of its own in the buffers, at the place of its first point in the
 * trail: so a new point only writes one new piece (and moves the two corners it shares with the
 * piece before it, where the ribbon bends), and a piece across a gap is written as nothing.
 *
 * A trail that is full drops its oldest point for every new one. The ribbon then leaves the
 * oldest piece out of what is drawn, and moves everything to the front of its buffers only when
 * their end is reached.
 */
class PathRibbon {
  private mesh: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private picture: DataTexture | null = null;
  private positions = new Float32Array(0);
  /** how many pieces the buffers have room for */
  private room = 0;
  /** how many pieces at the front of the buffers are no longer drawn */
  private from = 0;
  /** what is in the buffers: this trail, at this version, with this many entries, for a ribbon half this wide */
  private trail: Trail | null = null;
  private version = -1;
  private entries = 0;
  private half = 0;

  constructor(private readonly root: Group) {}

  show(trail: Trail, dot: number): void {
    // (the ribbon is one dot of nothing wider at each side than the two strokes of the view from above)
    const half = ((PATH_EDGE_DOTS * dot) / 2) * (PATH_TEXELS / (PATH_TEXELS - 2));
    if (trail !== this.trail || half !== this.half || trail.version !== this.version) this.follow(trail, half);
    if (this.mesh) this.mesh.visible = true;
  }

  hide(): void {
    if (this.mesh) this.mesh.visible = false;
  }

  private follow(trail: Trail, half: number): void {
    const pts = trail.points;
    const n = trail.length;
    /** the first entry that is not in the buffers yet */
    let fresh = 0;
    if (trail === this.trail && half === this.half) {
      const grown = n - this.entries;
      // every change of a trail adds one to its version: an entry more, an entry more and the
      // oldest one dropped, or everything cleared. So what the versions count more than the
      // entries is what was dropped - and after a clearing that is more than there was.
      const dropped = trail.version - this.version - grown;
      if (dropped === 0 && grown >= 0) {
        fresh = this.entries;
      } else if (dropped > 0 && dropped < this.entries) {
        this.from += dropped;
        fresh = this.entries - dropped;
      } else {
        this.from = 0;
      }
    } else {
      this.from = 0;
    }
    this.trail = trail;
    this.half = half;
    this.version = trail.version;
    this.entries = n;

    const pieces = Math.max(0, n - 1);
    let all = false;
    if (this.from + pieces > this.room || !this.mesh) {
      const kept = Math.max(0, Math.min(fresh, n) - 1);
      if (pieces <= this.room && this.mesh) {
        // the end of the buffers is reached, and there is room at their front: everything moves there
        this.positions.copyWithin(0, this.from * 12, (this.from + kept) * 12);
      } else {
        this.grow(pieces, kept);
      }
      this.from = 0;
      all = true;
    }
    const mesh = this.mesh;
    if (!mesh) return;
    const first = Math.max(0, fresh - 1);
    for (let i = first; i < pieces; i++) this.write(pts, i);
    mesh.geometry.setDrawRange(this.from * 6, pieces * 6);
    const attribute = mesh.geometry.getAttribute('position') as BufferAttribute;
    // (the piece before the first new one has two corners moved: the bend)
    const begin = all ? 0 : (this.from + Math.max(0, first - 1)) * 12;
    const end = (this.from + pieces) * 12;
    if (end > begin) {
      const waiting = attribute.updateRanges[0];
      if (waiting) {
        // (one range that holds all that waits: the list never grows while nobody takes a picture)
        const to = Math.max(waiting.start + waiting.count, end);
        waiting.start = Math.min(waiting.start, begin);
        waiting.count = to - waiting.start;
      } else {
        attribute.addUpdateRange(begin, end - begin);
      }
      attribute.needsUpdate = true;
    }
  }

  /** New buffers with room for `pieces` (the room doubles), holding the first `kept` pieces that are drawn now. */
  private grow(pieces: number, kept: number): void {
    let room = Math.max(PATH_ROOM, this.room);
    while (room < pieces) room *= 2;
    const positions = new Float32Array(room * 12);
    positions.set(this.positions.subarray(this.from * 12, (this.from + kept) * 12));
    // across the ribbon the picture runs from 0 to 1; four corners make two triangles - the same for every piece
    const uvs = new Float32Array(room * 8);
    const index = new Uint32Array(room * 6);
    for (let s = 0; s < room; s++) {
      uvs[s * 8 + 2] = 1;
      uvs[s * 8 + 6] = 1;
      const base = s * 4;
      index.set([base, base + 2, base + 1, base + 1, base + 2, base + 3], s * 6);
    }
    const geometry = new BufferGeometry();
    const attribute = new BufferAttribute(positions, 3);
    attribute.setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', attribute);
    geometry.setAttribute('uv', new BufferAttribute(uvs, 2));
    geometry.setIndex(new BufferAttribute(index, 1));
    this.positions = positions;
    this.room = room;
    if (this.mesh) {
      this.mesh.geometry.dispose();
      this.mesh.geometry = geometry;
      return;
    }
    this.picture = pathPicture();
    const material = new MeshBasicMaterial({ map: this.picture, transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const mesh = new Mesh(geometry, material);
    mesh.name = 'path';
    mesh.renderOrder = ORDER.path;
    // (the path is all over the field, and its buffers change: asking where it is for every picture would cost more than drawing it)
    mesh.frustumCulled = false;
    this.mesh = mesh;
    this.root.add(mesh);
  }

  /** Writes the piece from entry `i` of the trail to the next one - nothing, when one of the two is a gap. */
  private write(pts: readonly number[], i: number): void {
    const p = this.positions;
    const o = (this.from + i) * 12;
    const ax = pts[2 * i];
    const ay = pts[2 * i + 1];
    const bx = pts[2 * i + 2];
    const by = pts[2 * i + 3];
    const dx = bx - ax;
    const dy = by - ay;
    const length = Math.hypot(dx, dy);
    // (a gap is a pair of NaN: no comparison with NaN is true)
    if (!(length > 1e-9)) {
      p.fill(0, o, o + 12);
      return;
    }
    const half = this.half;
    const nx = -dy / length;
    const ny = dx / length;
    let sx = nx * half;
    let sy = ny * half;
    if (i > 0) {
      // where the ribbon bends, the two pieces share their corners: on the line that halves the bend
      const ex = ax - pts[2 * i - 2];
      const ey = ay - pts[2 * i - 1];
      const before = Math.hypot(ex, ey);
      if (before > 1e-9) {
        let mx = nx - ey / before;
        let my = ny + ex / before;
        const m = Math.hypot(mx, my);
        if (m > 1e-6) {
          mx /= m;
          my /= m;
          const cos = mx * nx + my * ny;
          // (a sharper bend than this would give a long point: there the two pieces keep their square ends)
          if (cos >= 1 / MITRE_LIMIT) {
            sx = (mx * half) / cos;
            sy = (my * half) / cos;
            p[o - 6] = ax - sx;
            p[o - 4] = ay - sy;
            p[o - 3] = ax + sx;
            p[o - 1] = ay + sy;
          }
        }
      }
    }
    p[o] = ax - sx;
    p[o + 1] = FLOOR_LIFT;
    p[o + 2] = ay - sy;
    p[o + 3] = ax + sx;
    p[o + 4] = FLOOR_LIFT;
    p[o + 5] = ay + sy;
    p[o + 6] = bx - nx * half;
    p[o + 7] = FLOOR_LIFT;
    p[o + 8] = by - ny * half;
    p[o + 9] = bx + nx * half;
    p[o + 10] = FLOOR_LIFT;
    p[o + 11] = by + ny * half;
  }

  dispose(): void {
    if (this.mesh) {
      this.root.remove(this.mesh);
      this.mesh.geometry.dispose();
      this.mesh.material.dispose();
    }
    this.picture?.dispose();
    this.mesh = null;
    this.picture = null;
    this.positions = new Float32Array(0);
    this.room = 0;
    this.from = 0;
    this.trail = null;
    this.version = -1;
    this.entries = 0;
  }
}

// =============================================================================================
// Sensors: the beam of the ultrasonic sensor and its distance
// =============================================================================================

/**
 * The beam: a flat fan that starts at the sensor and looks up the mat (-Z), with - when it met
 * something - a band across its end, lying flat and standing up, so that the end shows from
 * above and from the side. It is made once; when the reading is another one its corners are
 * moved, and the stage turns and places it.
 *
 * A viewer who stands in front of the robot and low has the fan edge-on between himself and the
 * robot: it would lie over the robot's front like a dark tongue that hangs out under the sensor.
 * For that viewer the fan is nearly taken away (see `fade`). From above, from the side and from
 * behind it is as clear as the view from above paints it. The bands at its end are never taken
 * away - they are what the reading is -, so they are a drawing of their own ('beam/end'): it
 * shares its corners with the fan, and is a part of it, placed and turned and hidden with it.
 */
class Beam {
  private mesh: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private end: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private positions = new Float32Array(0);
  private colours = new Float32Array(0);
  private range = NaN;
  private half = NaN;
  private line = NaN;
  private sees: boolean | null = null;
  /** where the beam looks, on the floor of the 3D picture (X, Z; one long) */
  private aheadX = 0;
  private aheadZ = -1;

  constructor(private readonly root: Group) {}

  /** `x`, `y`: where the beam starts on the mat; `height`: how high. */
  show(x: number, y: number, height: number, heading: number, range: number, half: number, sees: boolean, dot: number): void {
    const mesh = this.mesh ?? this.build();
    const line = BEAM_END_DOTS * dot;
    if (range !== this.range || half !== this.half || sees !== this.sees || line !== this.line) this.shape(range, half, sees, line);
    mesh.position.set(x, height, y);
    mesh.rotation.y = turnOf(heading);
    this.aheadX = Math.sin(heading);
    this.aheadZ = -Math.cos(heading);
    mesh.visible = true;
  }

  hide(): void {
    if (this.mesh) this.mesh.visible = false;
  }

  /**
   * Called when a picture is taken, with the camera of that picture: how much of the fan is left
   * for this viewer. It is all there unless the viewer is in front of the robot (the beam comes
   * towards him) AND looks along it at a flat angle - the more of both, the less is left.
   *
   * It is the material of the fan that is made fainter, not the colours of its corners: numbers
   * that are written into a buffer while a picture is taken reach the graphics card only for the
   * next picture, and the stage paints a view that stands still only once.
   */
  private readonly fade = (_renderer: unknown, _scene: unknown, camera: Camera): void => {
    const mesh = this.mesh;
    if (!mesh) return;
    const eye = camera.matrixWorld.elements;
    let x = eye[12] - mesh.position.x;
    let y = eye[13] - mesh.position.y;
    let z = eye[14] - mesh.position.z;
    if (camera.projectionMatrix.elements[15] !== 0) {
      // (a view without perspective looks at everything from one direction: the way its camera faces)
      x = eye[8];
      y = eye[9];
      z = eye[10];
    }
    const flat = Math.hypot(x, z);
    const steep = Math.abs(y) / (Math.hypot(flat, y) || 1);
    const inFront = flat > 1e-9 ? Math.max(0, (x * this.aheadX + z * this.aheadZ) / flat) : 0;
    const edgeOn = Math.sin(BEAM_EDGE_ON_DEG * DEG);
    const open = Math.max(0, Math.min(1, (steep - edgeOn) / (Math.sin(BEAM_OPEN_DEG * DEG) - edgeOn)));
    mesh.material.opacity = 1 - inFront * (1 - open) * (1 - BEAM_EDGE_ON_LEFT);
  };

  private build(): Mesh<BufferGeometry, MeshBasicMaterial> {
    const rim = BEAM_STEPS + 1;
    // corners: the sensor, the end of the fan, the inner and the outer edge of the flat band, the foot and the top of the standing band
    const corners = 1 + 5 * rim;
    this.positions = new Float32Array(corners * 3);
    this.colours = new Float32Array(corners * 4);
    const fan: number[] = [];
    for (let j = 0; j < BEAM_STEPS; j++) fan.push(0, 1 + j, 2 + j);
    const bands: number[] = [];
    for (const base of [1 + rim, 1 + 3 * rim]) {
      for (let j = 0; j < BEAM_STEPS; j++) {
        const a = base + j;
        const b = base + rim + j;
        bands.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
    INK.set(BEAM_END_COLOUR);
    for (let i = 1 + rim; i < corners; i++) this.colours.set([INK.r, INK.g, INK.b, 1], i * 4);
    const position = new BufferAttribute(this.positions, 3);
    position.setUsage(DynamicDrawUsage);
    const colour = new BufferAttribute(this.colours, 4);
    colour.setUsage(DynamicDrawUsage);
    /** One of the two drawings: these triangles, of the corners the two share. */
    const drawing = (name: string, triangles: number[], order: number): Mesh<BufferGeometry, MeshBasicMaterial> => {
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', position);
      geometry.setAttribute('color', colour);
      geometry.setIndex(triangles);
      const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide }));
      mesh.name = name;
      mesh.renderOrder = order;
      // (its corners move with every reading)
      mesh.frustumCulled = false;
      return mesh;
    };
    const mesh = drawing('beam', fan, ORDER.beam);
    mesh.onBeforeRender = this.fade;
    const end = drawing('beam/end', bands, ORDER.beam + 1);
    mesh.add(end);
    this.mesh = mesh;
    this.end = end;
    this.root.add(mesh);
    return mesh;
  }

  private shape(range: number, half: number, sees: boolean, line: number): void {
    const mesh = this.mesh;
    const end = this.end;
    if (!mesh || !end) return;
    const p = this.positions;
    const rim = BEAM_STEPS + 1;
    const inner = Math.max(0, range - line);
    for (let j = 0; j < rim; j++) {
      const angle = -half + (2 * half * j) / BEAM_STEPS;
      const right = Math.sin(angle);
      const ahead = -Math.cos(angle);
      // the five rows of corners: the end of the fan, the flat band (inner, outer), the standing band (foot, top)
      for (let row = 0; row < 5; row++) {
        const o = (1 + row * rim + j) * 3;
        const radius = row === 1 ? inner : range;
        p[o] = right * radius;
        p[o + 1] = row === 3 ? -BEAM_BAND / 2 : row === 4 ? BEAM_BAND / 2 : 0;
        p[o + 2] = ahead * radius;
      }
    }
    // a beam that met something has one colour all over; one that met nothing fades away from the sensor
    INK.set(BEAM_COLOUR);
    const c = this.colours;
    for (let i = 0; i <= rim; i++) {
      c[i * 4] = INK.r;
      c[i * 4 + 1] = INK.g;
      c[i * 4 + 2] = INK.b;
      c[i * 4 + 3] = sees ? BEAM_SEEN_ALPHA : i === 0 ? BEAM_EMPTY_ALPHA : 0;
    }
    // (the two drawings share these buffers)
    const geometry = mesh.geometry;
    (geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (geometry.getAttribute('color') as BufferAttribute).needsUpdate = true;
    // (the bands are for a beam that met something)
    end.visible = sees;
    this.range = range;
    this.half = half;
    this.sees = sees;
    this.line = line;
  }

  dispose(): void {
    if (!this.mesh) return;
    this.root.remove(this.mesh);
    for (const mesh of [this.mesh, this.end]) {
      mesh?.geometry.dispose();
      mesh?.material.dispose();
    }
    this.mesh = null;
    this.end = null;
    this.range = NaN;
    this.sees = null;
  }
}

/** The 2D context a picture was drawn with, to draw it again - null when the picture is not one of a canvas. */
function contextOf(picture: Texture): CanvasRenderingContext2D | null {
  const image = picture.image as { getContext?: (kind: '2d') => CanvasRenderingContext2D | null } | null | undefined;
  return typeof image?.getContext === 'function' ? image.getContext('2d') : null;
}

/**
 * The distance the ultrasonic sensor reads, written upright beside the end of its beam: a
 * picture that always faces the viewer, painted over everything (the view from above writes the
 * number on top of everything too). The picture is made once; another number is painted into it.
 *
 * How large the number is, and so where exactly it stands, is known only when a picture is taken
 * (see `fit`): the stage tells the marks about the match, not about the camera, and the camera
 * moves while the match stands still. So what sync says is kept here as plain numbers, and the
 * number is placed with them again for every picture.
 */
class Distance {
  private sprite: Sprite | null = null;
  private picture: Texture | null = null;
  private text = '';
  private cm = NaN;
  private dot = 0;
  /**
   * How many times larger than its size on the mat the number was drawn in the last picture (1:
   * as large as on the mat; less for a viewer who is close, more for one far away). What is
   * written beside something keeps that much further from it.
   */
  private grown = 1;
  /** where the beam ends at its right-hand edge, at the height of the number (a point of the 3D picture) */
  private endX = 0;
  private endY = 0;
  private endZ = 0;
  /** the direction to the robot's right, on the floor of the 3D picture (X, Z; one long) */
  private rightX = 1;
  private rightZ = 0;
  /** the number stays over a mat of this size and the strip of table round it (`held`: only then) */
  private held = false;
  private matWidth = 0;
  private matHeight = 0;
  /** how wide the plate of the number is in its picture (pixels); the whole picture until a canvas has measured the letters */
  private inked = DISTANCE_WIDTH;
  /** strips of the picture that buttons lie on (dots from its left, right, upper and lower edge): the number keeps out of them */
  private coverLeft = 0;
  private coverRight = 0;
  private coverTop = 0;
  private coverBottom = 0;
  /** no canvas here (a test under Node): nothing is asked for a second time */
  private without = false;
  private readonly paint = (ctx: CanvasRenderingContext2D): void => {
    ctx.clearRect(0, 0, DISTANCE_WIDTH, DISTANCE_HEIGHT);
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, DISTANCE_WIDTH, DISTANCE_HEIGHT);
    ctx.font = `700 ${DISTANCE_FONT}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // one plate behind the whole number, then the letters on it
    const width = ctx.measureText(this.text).width;
    const plate = width > 0 ? Math.min(DISTANCE_WIDTH - 4, width + 2 * DISTANCE_PLATE_BEYOND * DISTANCE_FONT) : DISTANCE_WIDTH - 4;
    const high = DISTANCE_PLATE_HEIGHT * DISTANCE_FONT;
    this.inked = plate;
    roundRect(ctx, (DISTANCE_WIDTH - plate) / 2, (DISTANCE_HEIGHT - high) / 2, plate, high, DISTANCE_PLATE_ROUND * DISTANCE_FONT);
    ctx.fillStyle = DISTANCE_HALO;
    ctx.fill();
    ctx.fillStyle = DISTANCE_INK;
    ctx.fillText(this.text, DISTANCE_WIDTH / 2, DISTANCE_HEIGHT / 2 + DISTANCE_FONT * 0.06);
  };

  constructor(
    private readonly root: Group,
    private readonly kit: Kit,
  ) {}

  /** How wide and how high the number is on the stage (mm), for a dot of this size. */
  static size(dot: number): { width: number; height: number } {
    const mmPerPixel = (DISTANCE_FONT_DOTS * dot) / DISTANCE_FONT;
    return { width: DISTANCE_WIDTH * mmPerPixel, height: DISTANCE_HEIGHT * mmPerPixel };
  }

  /** Strips of the picture the number keeps out of, in dots from each edge (the stage's camera buttons lie on them). */
  keepOutOf(covered: Covered | undefined): void {
    this.coverLeft = Math.max(0, covered?.left ?? 0);
    this.coverRight = Math.max(0, covered?.right ?? 0);
    this.coverTop = Math.max(0, covered?.top ?? 0);
    this.coverBottom = Math.max(0, covered?.bottom ?? 0);
  }

  /**
   * `cm`: the whole centimetres that are written. (`x`, `height`, `z`): where the beam ends at
   * its right-hand edge, in the 3D picture, at the height the middle of the number has; `heading`:
   * where the robot looks. `stage`: the mat of a field the number must stay on, or null.
   */
  show(cm: number, x: number, height: number, z: number, heading: number, dot: number, stage: { width: number; height: number } | null): void {
    if (this.without) return;
    if (cm !== this.cm || !this.sprite) {
      this.cm = cm;
      this.text = `${cm} cm`;
      this.write();
    }
    const sprite = this.sprite;
    if (!sprite) return;
    if (dot !== this.dot) {
      const size = Distance.size(dot);
      sprite.scale.set(size.width * this.grown, size.height * this.grown, 1);
      this.dot = dot;
    }
    this.endX = x;
    this.endY = height;
    this.endZ = z;
    this.rightX = Math.cos(heading);
    this.rightZ = Math.sin(heading);
    this.held = stage !== null;
    if (stage) {
      this.matWidth = stage.width;
      this.matHeight = stage.height;
    }
    this.place();
    sprite.visible = true;
  }

  /**
   * Puts the number where it belongs while it is `grown` times its size: to the right of where
   * the beam ends, so that it covers neither the beam nor what it hit (drawUltrasonicLabel) -
   * and, where it is held on the stage, over the mat and the strip of table round it, as in the
   * view from above. (No camera is asked: keepInPicture does the rest for the viewer there is.)
   */
  private place(): void {
    const sprite = this.sprite;
    if (!sprite) return;
    const aside = DISTANCE_ASIDE_DOTS * this.dot * this.grown;
    let x = this.endX + this.rightX * aside;
    let z = this.endZ + this.rightZ * aside;
    if (this.held) {
      const half = sprite.scale.x / 2;
      x = Math.max(-STAGE_MARGIN + half, Math.min(this.matWidth + STAGE_MARGIN - half, x));
      z = Math.max(-STAGE_MARGIN, Math.min(this.matHeight + STAGE_MARGIN, z));
    }
    sprite.position.set(x, this.endY, z);
  }

  /**
   * Moves the number, if need be, until all of its plate is in a picture `width` by `height`
   * dots: sideways, and up or down, as the viewer sees it - so it stays as far from the viewer
   * as it was, and as large. A number that is in the picture is not touched, and one at the edge
   * slides along it while the viewer turns: nothing jumps. (A beam that ends outside the picture
   * has its number at the edge it left by.) A strip of the picture that buttons lie on counts as
   * outside it.
   */
  private keepInPicture(camera: Camera, width: number, height: number): void {
    const sprite = this.sprite;
    if (!sprite) return;
    const p = sprite.position;
    const view = camera.matrixWorldInverse.elements;
    const lens = camera.projectionMatrix.elements;
    const x = view[0] * p.x + view[4] * p.y + view[8] * p.z + view[12];
    const y = view[1] * p.x + view[5] * p.y + view[9] * p.z + view[13];
    const z = view[2] * p.x + view[6] * p.y + view[10] * p.z + view[14];
    // (what a place in the picture is divided by: how far away it is, for a lens that makes far things small - 1 for one that does not)
    const w = lens[11] * z + lens[15];
    if (!(w > 0)) return;
    // the middle of the number in the picture, from -1 at its left (lower) edge to 1 at its right (upper) edge; half its plate in the same measure is taken off the room it has
    const across = (lens[0] * x + lens[8] * z + lens[12]) / w;
    const up = (lens[5] * y + lens[9] * z + lens[13]) / w;
    const mmPerPixel = sprite.scale.y / DISTANCE_HEIGHT;
    const halfAcross = ((this.inked / 2) * mmPerPixel * lens[0]) / w;
    const halfUp = (((DISTANCE_PLATE_HEIGHT * DISTANCE_FONT) / 2) * mmPerPixel * lens[5]) / w;
    // the room the middle of the number has: the picture less a few dots at each edge, less a strip that buttons lie on, less half its plate
    const left = -1 + (2 * (DISTANCE_EDGE_SCREEN + this.coverLeft)) / width + halfAcross;
    const rightmost = 1 - (2 * (DISTANCE_EDGE_SCREEN + this.coverRight)) / width - halfAcross;
    const lowest = -1 + (2 * (DISTANCE_EDGE_SCREEN + this.coverBottom)) / height + halfUp;
    const highest = 1 - (2 * (DISTANCE_EDGE_SCREEN + this.coverTop)) / height - halfUp;
    // (a picture too small for the number has it in the middle of the room there is)
    const wantAcross = left <= rightmost ? Math.max(left, Math.min(rightmost, across)) : (left + rightmost) / 2;
    const wantUp = lowest <= highest ? Math.max(lowest, Math.min(highest, up)) : (lowest + highest) / 2;
    const dx = ((wantAcross - across) * w) / lens[0];
    const dy = ((wantUp - up) * w) / lens[5];
    if (dx === 0 && dy === 0) return;
    // (the viewer's own "to the right" and "up", in the 3D picture)
    const eye = camera.matrixWorld.elements;
    p.set(p.x + eye[0] * dx + eye[4] * dy, p.y + eye[1] * dx + eye[5] * dy, p.z + eye[2] * dx + eye[6] * dy);
  }

  /**
   * Called when a picture is taken, with the camera of that picture. Where the number would be
   * written smaller than the view from above writes it (a small stage, a viewer far away), it is
   * made as large as that; where it would be written larger than a label ever is (a viewer who is
   * close), it is made as small as that. Only now is it known how large it comes out, so it is
   * done here - and for this very picture: the number is placed again at once, for its new size
   * and for this viewer.
   *
   * How large the letters come out is asked where the beam ends, not where the number stands:
   * the number stands further aside the larger it is, and a size that followed its own place
   * would not come to rest in one picture.
   *
   * A beam that ends behind the viewer has no number in the picture: it has no size and no place
   * there, and the number would stand where an earlier picture left it, as large as it was
   * there. (Its ink is taken away, which counts for this very picture; the number itself stays
   * shown, so that it is asked again for the next one.)
   */
  private readonly fit = (renderer: WebGLRenderer, _scene: unknown, camera: Camera): void => {
    const sprite = this.sprite;
    if (!sprite) return;
    const view = camera.matrixWorldInverse.elements;
    const lens = camera.projectionMatrix.elements;
    const depth = -(view[2] * this.endX + view[6] * this.endY + view[10] * this.endZ + view[14]);
    // (a lens that makes far things small has 0 here; one that does not - a view without perspective - has 1)
    const far = lens[15] === 0 ? depth : 1;
    sprite.material.opacity = far > 0 ? 1 : 0;
    if (!(far > 0)) return;
    renderer.getSize(SCREEN);
    const dotsPerMm = ((SCREEN.y / 2) * lens[5]) / far;
    const onScreen = DISTANCE_FONT_DOTS * this.dot * dotsPerMm;
    const grown = onScreen > DISTANCE_MAX_SCREEN ? DISTANCE_MAX_SCREEN / onScreen : Math.min(DISTANCE_MAX_GROWTH, Math.max(1, DISTANCE_MIN_SCREEN / onScreen));
    if (Math.abs(grown - this.grown) > 0.005 * this.grown) {
      this.grown = grown;
      const size = Distance.size(this.dot);
      sprite.scale.set(size.width * grown, size.height * grown, 1);
    }
    this.place();
    this.keepInPicture(camera, SCREEN.x, SCREEN.y);
    sprite.updateMatrixWorld();
  };

  hide(): void {
    if (this.sprite) this.sprite.visible = false;
  }

  private write(): void {
    if (this.picture) {
      const ctx = contextOf(this.picture);
      if (ctx) {
        this.paint(ctx);
        this.picture.needsUpdate = true;
        return;
      }
    }
    // (the first number - or a kit whose pictures cannot be painted again: then a new picture for every number)
    const picture = this.kit.picture(DISTANCE_WIDTH, DISTANCE_HEIGHT, this.paint);
    if (!picture) {
      this.without = true;
      return;
    }
    this.picture?.dispose();
    this.picture = picture;
    if (this.sprite) {
      this.sprite.material.map = picture;
      this.sprite.material.needsUpdate = true;
      return;
    }
    const sprite = new Sprite(new SpriteMaterial({ map: picture, transparent: true, depthTest: false, depthWrite: false }));
    sprite.name = 'distance';
    sprite.renderOrder = ORDER.distance;
    // (asked for every picture, also when the end of the beam is outside it: the number is then brought into it)
    sprite.frustumCulled = false;
    sprite.onBeforeRender = this.fit;
    this.sprite = sprite;
    this.dot = 0;
    this.root.add(sprite);
  }

  dispose(): void {
    if (this.sprite) {
      this.root.remove(this.sprite);
      this.sprite.material.dispose();
    }
    this.picture?.dispose();
    this.sprite = null;
    this.picture = null;
    this.text = '';
    this.cm = NaN;
    this.grown = 1;
    this.inked = DISTANCE_WIDTH;
    this.without = false;
  }
}

// =============================================================================================
// Sensors: the dots of the line sensor, the reach of a colour sensor at the front
// =============================================================================================

/**
 * The four dots of the line sensor, as drawProbes draws them: a dark edge, a ring that is orange
 * while the probe is on the line and white while it is not, and in the middle the colour the
 * probe reads. They lie on the mat, each where its probe looks down at it: the very places the
 * engine reads the mat at.
 *
 * The sensor is under the front of the robot, so from nearly everywhere the robot hides them.
 * Like the reach of the colour sensor they are therefore drawn twice: once as what they are, on
 * the floor, behind whatever stands in front of them - and once more, fainter, only where
 * something does hide them. So they show through the robot's own body from above and from
 * behind, and are never painted over a thing as if they lay on it.
 *
 * The drawing is made once for a robot; a new reading writes colours into it.
 */
class Probes {
  private group: Group | null = null;
  private meshes: Array<Mesh<BufferGeometry, MeshBasicMaterial>> = [];
  private colours = new Float32Array(0);
  private config: RobotConfig | null = null;
  /** what is written: for each probe, on the line or not, and the three numbers of its colour (-1: nothing yet) */
  private readonly written = new Float32Array(PROBE_NAMES.length * 4).fill(-1);

  constructor(private readonly root: Group) {}

  show(config: RobotConfig, pose: Pose, sensors: SensorSnapshot): void {
    if (!this.group || config !== this.config) this.build(config);
    const group = this.group;
    if (!group) return;
    let changed = false;
    for (let i = 0; i < PROBE_NAMES.length; i++) {
      const reading = sensors.probes[PROBE_NAMES[i]];
      const w = this.written;
      const onLine = reading.onLine ? 1 : 0;
      if (w[i * 4] === onLine && w[i * 4 + 1] === reading.rgb.r && w[i * 4 + 2] === reading.rgb.g && w[i * 4 + 3] === reading.rgb.b) continue;
      w[i * 4] = onLine;
      w[i * 4 + 1] = reading.rgb.r;
      w[i * 4 + 2] = reading.rgb.g;
      w[i * 4 + 3] = reading.rgb.b;
      INK.set(reading.onLine ? PROBE_ON_LINE : PROBE_OFF_LINE);
      this.fill(i, 1);
      INK.setRGB(reading.rgb.r / 255, reading.rgb.g / 255, reading.rgb.b / 255, SRGBColorSpace);
      this.fill(i, 2);
      changed = true;
    }
    // (the two drawings share their shape and its colours)
    if (changed) (this.meshes[0].geometry.getAttribute('color') as BufferAttribute).needsUpdate = true;
    group.position.set(pose.x, 0, pose.y);
    group.rotation.y = turnOf(pose.heading);
    group.visible = true;
  }

  hide(): void {
    if (this.group) this.group.visible = false;
  }

  /** Writes the colour in INK into every corner of disc `disc` (0 the edge, 1 the ring, 2 the middle) of probe `probe`. */
  private fill(probe: number, disc: number): void {
    const perDisc = PROBE_STEPS * 3;
    const from = (probe * PROBE_RADII.length + disc) * perDisc;
    for (let i = from; i < from + perDisc; i++) {
      this.colours[i * 3] = INK.r;
      this.colours[i * 3 + 1] = INK.g;
      this.colours[i * 3 + 2] = INK.b;
    }
  }

  private build(config: RobotConfig): void {
    this.dispose();
    this.config = config;
    const q = config.quadRgb;
    const perDisc = PROBE_STEPS * 3;
    const corners = PROBE_NAMES.length * PROBE_RADII.length * perDisc;
    const positions = new Float32Array(corners * 3);
    this.colours = new Float32Array(corners * 3);
    this.written.fill(-1);
    let o = 0;
    PROBE_NAMES.forEach((_, probe) => {
      // (in the robot's own frame: it stands at the corner of the mat and faces up it)
      const [cx, cy, cz] = placeAhead(0, 0, 0, q.forward, q.probeOffsets[probe], FLOOR_LIFT);
      PROBE_RADII.forEach((radius) => {
        for (let s = 0; s < PROBE_STEPS; s++) {
          const a0 = (s / PROBE_STEPS) * Math.PI * 2;
          const a1 = ((s + 1) / PROBE_STEPS) * Math.PI * 2;
          positions.set([cx, cy, cz, cx + Math.cos(a0) * radius, cy, cz + Math.sin(a0) * radius, cx + Math.cos(a1) * radius, cy, cz + Math.sin(a1) * radius], o);
          o += 9;
        }
      });
      INK.set(PROBE_EDGE);
      this.fill(probe, 0);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    const colour = new BufferAttribute(this.colours, 3);
    colour.setUsage(DynamicDrawUsage);
    geometry.setAttribute('color', colour);
    const group = new Group();
    group.name = 'probes';
    const part = (name: string, hidden: boolean, order: number): void => {
      // on the floor like every mark of the floor, and pulled towards the viewer like them (so the faint drawing never shows on the bare mat either);
      // the three discs of a dot are at one height and lie on each other in the order they are written
      const material = new MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: hidden ? PROBE_HIDDEN_ALPHA : 1,
        depthWrite: false,
        depthFunc: hidden ? GreaterDepth : LessEqualDepth,
        side: DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2,
      });
      const mesh = new Mesh(geometry, material);
      mesh.name = name;
      mesh.renderOrder = order;
      group.add(mesh);
      this.meshes.push(mesh);
    };
    part('probes/dots', false, ORDER.probes);
    part('probes/dots-behind', true, ORDER.probes + 1);
    this.group = group;
    this.root.add(group);
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      // (the two drawings share their shape: a shape that is thrown away twice is thrown away once)
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    if (this.group) this.root.remove(this.group);
    this.group = null;
    this.meshes = [];
    this.config = null;
  }
}

/** Four-sided pieces as one geometry: each is its four corners in the 3D picture, in order round it. */
function quads(list: ReadonlyArray<readonly [Point3, Point3, Point3, Point3]>): BufferGeometry {
  const positions: number[] = [];
  for (const [a, b, c, d] of list) positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  return geometry;
}

/**
 * How far a colour sensor that is fixed to the front reads (colourSight of the view from above).
 * It is drawn as light, not as a part of the robot - the way the beam of the ultrasonic sensor is
 * drawn: a flat fan from the face of the sensor to the end of its range, at the sensor's height,
 * and a low band that stands across that end, so that the end shows from the side as well. Both
 * have a thin dark line round them (they must be found on a white mat), and inside it the colour
 * the sensor reads now: white and hardly there while it reads none, plain while it reads one.
 * Nothing of it is beyond the end of the range. A robot without such a sensor has none.
 *
 * It is drawn twice. Once as what it is: what stands in front of it hides it. And once more,
 * fainter, only where something does hide it - the robot itself, whenever it faces away from the
 * viewer: so the reach can be found from every side, and it is plain when it is behind something.
 */
class Sight {
  private group: Group | null = null;
  private meshes: Array<Mesh<BufferGeometry, MeshBasicMaterial>> = [];
  private config: RobotConfig | null = null;
  private reads: string | null = null;

  constructor(private readonly root: Group) {}

  show(config: RobotConfig, pose: Pose, sensors: SensorSnapshot): void {
    if (config !== this.config) this.build(config);
    const group = this.group;
    if (!group) return;
    if (sensors.frontColor !== this.reads) {
      this.reads = sensors.frontColor;
      const none = sensors.frontColor === 'none';
      const css = none ? SIGHT_NONE : SENSOR_COLOR_CSS[sensors.frontColor];
      for (const mesh of this.meshes) {
        if (mesh.userData.reads !== true) continue;
        mesh.material.color.set(css);
        mesh.material.opacity = (none ? SIGHT_NONE_ALPHA : SIGHT_SEEN_ALPHA) * (mesh.userData.hidden === true ? SIGHT_HIDDEN_ALPHA : 1);
      }
    }
    group.position.set(pose.x, 0, pose.y);
    group.rotation.y = turnOf(pose.heading);
    group.visible = true;
  }

  hide(): void {
    if (this.group) this.group.visible = false;
  }

  private build(config: RobotConfig): void {
    this.dispose();
    this.config = config;
    const mount = config.frontColorSensor.mount;
    // (for a robot that stands at the corner of the mat and faces up it: the group is moved and turned with the robot)
    const sight = colourSight(config, { x: 0, y: 0, heading: 0 }, SIGHT_DOTS_PER_MM);
    if (!sight || !mount) return;
    const group = new Group();
    group.name = 'colour-sight';

    // a point `ahead` of the middle of the axle, `right` of the middle of the robot, `up` from the height of the sensor
    const at = (ahead: number, right: number, up = 0): Point3 => placeAhead(0, 0, 0, ahead, right, mount.height + up);
    const face = -sight.from.y;
    const end = -sight.to.y;
    const far = Math.abs(sight.right.x - sight.left.x) / 2;
    const near = Math.min(SIGHT_NEAR_WIDTH / 2, far);
    const line = Math.min(SIGHT_LINE, near / 2, SIGHT_BAND / 4);
    const band = SIGHT_BAND / 2;
    // the dark line: along the two sides of the fan, and round the band that stands at its end
    const edge = quads([
      [at(face, -near), at(face, -near + line), at(end, -far + line), at(end, -far)],
      [at(face, near - line), at(face, near), at(end, far), at(end, far - line)],
      [at(end, -far, band - line), at(end, far, band - line), at(end, far, band), at(end, -far, band)],
      [at(end, -far, -band), at(end, far, -band), at(end, far, -band + line), at(end, -far, -band + line)],
      [at(end, -far, -band + line), at(end, -far + line, -band + line), at(end, -far + line, band - line), at(end, -far, band - line)],
      [at(end, far - line, -band + line), at(end, far, -band + line), at(end, far, band - line), at(end, far - line, band - line)],
    ]);
    // the colour: what is inside those lines
    const colour = quads([
      [at(face, -near + line), at(face, near - line), at(end, far - line), at(end, -far + line)],
      [at(end, -far + line, -band + line), at(end, far - line, -band + line), at(end, far - line, band - line), at(end, -far + line, band - line)],
    ]);
    const part = (name: string, geometry: BufferGeometry, reads: boolean, hidden: boolean, order: number): void => {
      const material = new MeshBasicMaterial({
        color: reads ? SIGHT_NONE : SIGHT_EDGE,
        side: DoubleSide,
        transparent: true,
        opacity: (reads ? SIGHT_NONE_ALPHA : SIGHT_EDGE_ALPHA) * (hidden ? SIGHT_HIDDEN_ALPHA : 1),
        depthWrite: false,
        depthFunc: hidden ? GreaterDepth : LessEqualDepth,
      });
      const mesh = new Mesh(geometry, material);
      mesh.name = name;
      mesh.renderOrder = order;
      mesh.userData.reads = reads;
      mesh.userData.hidden = hidden;
      group.add(mesh);
      this.meshes.push(mesh);
    };
    part('colour-sight/edge', edge, false, false, ORDER.sight);
    part('colour-sight/colour', colour, true, false, ORDER.sight + 1);
    part('colour-sight/edge-behind', edge, false, true, ORDER.sight + 2);
    part('colour-sight/colour-behind', colour, true, true, ORDER.sight + 3);
    this.reads = null;
    this.group = group;
    this.root.add(group);
  }

  dispose(): void {
    for (const mesh of this.meshes) {
      // (the two drawings share their two shapes: a shape that is thrown away twice is thrown away once)
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    if (this.group) this.root.remove(this.group);
    this.group = null;
    this.meshes = [];
    this.config = null;
  }
}

// =============================================================================================
// The air of a fan
// =============================================================================================

/**
 * The air of a fan while it blows (drawFanAir): a flat cone in front of the fan, as wide and as
 * long as the robot's configuration says, cut off at the walls, darker near the fan, with a thin
 * outline and a few lines across it that move away from the robot.
 *
 * Its buffers are as large as the drawing can ever be and are written again for every picture
 * while the fan blows (the lines move, and the walls cut another piece off wherever the robot
 * turns); nothing is made then. It is drawn in the robot's own frame and moved with the robot.
 */
class FanAir {
  private mesh: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private positions = new Float32Array(0);
  private colours = new Float32Array(0);
  /** how many corners are written */
  private used = 0;
  /** how far each ray of the cone reaches, and where it points on the mat */
  private readonly reach = new Float32Array(AIR_RAYS);
  private readonly dirX = new Float32Array(AIR_RAYS);
  private readonly dirY = new Float32Array(AIR_RAYS);
  /** the colour of what is written next */
  private r = 0;
  private g = 0;
  private b = 0;

  constructor(private readonly root: Group) {}

  show(sim: Sim3D, dot: number): void {
    const fan = sim.robotConfig.fan;
    const robot = sim.world.robot;
    if (!fan || !fan.enabled || robot.fanOn !== true || !(fan.reachMm > 0)) {
      this.hide();
      return;
    }
    const mesh = this.mesh ?? this.build();
    const pose = robot.pose;
    const config = sim.robotConfig;
    const half = fan.coneHalfAngleDeg * DEG;
    const [x, height, z] = placeAhead(pose.x, pose.y, pose.heading, fan.forward, 0, airHeight(config));
    this.sight(x, z, pose.heading, half, fan.reachMm, sim.world.walls);
    this.used = 0;

    // the cone, darker near the fan
    const reach = this.reach;
    const fade = (AIR_FAR_ALPHA - AIR_NEAR_ALPHA) / fan.reachMm;
    const step = (2 * half) / (AIR_RAYS - 1);
    this.ink(AIR_COLOUR);
    for (let k = 0; k + 1 < AIR_RAYS; k++) {
      this.corner(0, 0, AIR_NEAR_ALPHA);
      this.spoke(-half + step * k, reach[k], AIR_NEAR_ALPHA + fade * reach[k]);
      this.spoke(-half + step * (k + 1), reach[k + 1], AIR_NEAR_ALPHA + fade * reach[k + 1]);
    }
    // its outline: from the fan to the first ray, along the end of the cone, and from the last ray back to the fan
    this.ink(AIR_EDGE_COLOUR);
    const line = AIR_EDGE_DOTS * dot;
    this.band(0, 0, -half, reach[0], line, AIR_EDGE_ALPHA, true);
    for (let k = 0; k + 1 < AIR_RAYS; k++) this.band(-half + step * k, reach[k], -half + step * (k + 1), reach[k + 1], line, AIR_EDGE_ALPHA, true);
    this.band(half, reach[AIR_RAYS - 1], 0, 0, line, AIR_EDGE_ALPHA, true);
    // the lines that move away from the fan: white under dark, fainter the further they are
    const phase = (((sim.world.time / AIR_WAVE_SECONDS) % 1) + 1) % 1;
    for (let wave = 0; wave < AIR_WAVES; wave++) {
      const t = (wave + phase) / AIR_WAVES;
      const radius = fan.reachMm * t;
      if (radius < 6) continue;
      for (let stroke = 0; stroke < 2; stroke++) {
        this.ink(stroke === 0 ? AIR_WAVE_LIGHT : AIR_WAVE_DARK);
        const width = (stroke === 0 ? AIR_WAVE_LIGHT_DOTS : AIR_WAVE_DARK_DOTS) * dot;
        for (let k = 0; k + 1 < AIR_RAYS; k++) {
          const a0 = -half + step * k;
          const a1 = a0 + step;
          // (the lines are narrower than the cone ...)
          if (Math.abs(a0) > half * AIR_WAVE_PART + 1e-9 || Math.abs(a1) > half * AIR_WAVE_PART + 1e-9) continue;
          this.arc(a0, reach[k], a1, reach[k + 1], radius, width, 1 - 0.75 * t);
        }
      }
    }

    const geometry = mesh.geometry;
    geometry.setDrawRange(0, this.used);
    (geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (geometry.getAttribute('color') as BufferAttribute).needsUpdate = true;
    mesh.position.set(x, height, z);
    mesh.rotation.y = turnOf(pose.heading);
    mesh.visible = true;
  }

  hide(): void {
    if (this.mesh) this.mesh.visible = false;
  }

  /**
   * How far each ray of the cone reaches before a wall: the arithmetic of sightPolygon in
   * ../render.ts (which the view from above uses), written into numbers that are already there.
   */
  private sight(x: number, y: number, heading: number, half: number, range: number, walls: readonly FixedWall[] | undefined): void {
    for (let k = 0; k < AIR_RAYS; k++) {
      const angle = heading - half + (2 * half * k) / (AIR_RAYS - 1);
      this.dirX[k] = Math.sin(angle);
      this.dirY[k] = -Math.cos(angle);
      this.reach[k] = range;
    }
    if (!walls) return;
    for (const wall of walls) {
      const sin = Math.sin(wall.angle);
      const cos = Math.cos(wall.angle);
      for (let k = 0; k < AIR_RAYS; k++) {
        const at = rayBoxDistance(x, y, this.dirX[k], this.dirY[k], wall.x, wall.y, wall.w / 2, wall.l / 2, sin, cos);
        if (at >= 0 && at < this.reach[k]) this.reach[k] = at;
      }
    }
  }

  private ink(css: string): void {
    INK.set(css);
    this.r = INK.r;
    this.g = INK.g;
    this.b = INK.b;
  }

  /** One corner, `right` and `ahead` of the fan (mm). */
  private corner(right: number, ahead: number, alpha: number): void {
    const o = this.used;
    if ((o + 1) * 3 > this.positions.length) return;
    this.positions[o * 3] = right;
    this.positions[o * 3 + 1] = 0;
    this.positions[o * 3 + 2] = -ahead;
    this.colours[o * 4] = this.r;
    this.colours[o * 4 + 1] = this.g;
    this.colours[o * 4 + 2] = this.b;
    this.colours[o * 4 + 3] = alpha;
    this.used = o + 1;
  }

  /** One corner on the ray at `angle` (to the right of straight ahead), `radius` from the fan. */
  private spoke(angle: number, radius: number, alpha: number): void {
    this.corner(Math.sin(angle) * radius, Math.cos(angle) * radius, alpha);
  }

  /**
   * A band `width` wide along the line from one point (an angle and a distance from the fan) to
   * another. The points are given from the left of the cone to its right, or round its outline
   * that way: then the inside of the cone is on the right of the line. `inside`: the band lies on
   * that side of the line and never beyond it (the outline); otherwise half of it on each side.
   */
  private band(a0: number, r0: number, a1: number, r1: number, width: number, alpha: number, inside: boolean): void {
    const x0 = Math.sin(a0) * r0;
    const y0 = Math.cos(a0) * r0;
    const x1 = Math.sin(a1) * r1;
    const y1 = Math.cos(a1) * r1;
    const length = Math.hypot(x1 - x0, y1 - y0);
    if (!(length > 1e-6)) return;
    // (to the right of the way from the first point to the second, seen from above)
    const nx = (y1 - y0) / length;
    const ny = -(x1 - x0) / length;
    const out = inside ? 0 : -width / 2;
    const into = inside ? width : width / 2;
    this.corner(x0 + nx * out, y0 + ny * out, alpha);
    this.corner(x1 + nx * out, y1 + ny * out, alpha);
    this.corner(x1 + nx * into, y1 + ny * into, alpha);
    this.corner(x0 + nx * out, y0 + ny * out, alpha);
    this.corner(x1 + nx * into, y1 + ny * into, alpha);
    this.corner(x0 + nx * into, y0 + ny * into, alpha);
  }

  /**
   * A piece of a ring round the fan, between two rays: `width` wide, half of it on each side of
   * `radius`. Its corners are on the two rays, never behind the fan however thick the stroke,
   * and never further than the ray reaches (`reach0`, `reach1`): the view from above cuts its
   * lines of air off at the outline of the cone, and so a wall cuts them off here.
   */
  private arc(a0: number, reach0: number, a1: number, reach1: number, radius: number, width: number, alpha: number): void {
    const inner = Math.max(0, radius - width / 2);
    const outer = radius + width / 2;
    if (inner >= reach0 && inner >= reach1) return;
    const inner0 = Math.min(inner, reach0);
    const outer0 = Math.min(outer, reach0);
    const inner1 = Math.min(inner, reach1);
    const outer1 = Math.min(outer, reach1);
    this.spoke(a0, inner0, alpha);
    this.spoke(a0, outer0, alpha);
    this.spoke(a1, outer1, alpha);
    this.spoke(a0, inner0, alpha);
    this.spoke(a1, outer1, alpha);
    this.spoke(a1, inner1, alpha);
  }

  private build(): Mesh<BufferGeometry, MeshBasicMaterial> {
    // the cone, its outline, and both strokes of every line
    const corners = (AIR_RAYS - 1) * 3 + (AIR_RAYS + 1) * 6 + AIR_WAVES * 2 * (AIR_RAYS - 1) * 6;
    this.positions = new Float32Array(corners * 3);
    this.colours = new Float32Array(corners * 4);
    const geometry = new BufferGeometry();
    const position = new BufferAttribute(this.positions, 3);
    position.setUsage(DynamicDrawUsage);
    const colour = new BufferAttribute(this.colours, 4);
    colour.setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', position);
    geometry.setAttribute('color', colour);
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide }));
    mesh.name = 'fan-air';
    mesh.renderOrder = ORDER.air;
    mesh.frustumCulled = false;
    this.mesh = mesh;
    this.root.add(mesh);
    return mesh;
  }

  dispose(): void {
    if (!this.mesh) return;
    this.root.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh = null;
  }
}

/**
 * How high the air of the fan is drawn. The configuration of a fan has no height. A robot with
 * a colour sensor fixed to its front blows at what that sensor reads, so the air is as high as
 * the sensor; any other robot's is at two thirds of the robot's height.
 */
function airHeight(config: RobotConfig): number {
  return config.frontColorSensor.mount?.height ?? config.chassisHeight * AIR_HEIGHT_PART;
}

// =============================================================================================
// The whole
// =============================================================================================

export function createMarksModel(kit: Kit): MarksModel {
  const root = new Group();
  root.name = 'marks';
  const zones = new Zones(root, kit);
  const startZone = new StartZone(root);
  const path = new PathRibbon(root);
  const ghost = new Ghost(root);
  const beam = new Beam(root);
  const distance = new Distance(root, kit);
  const probes = new Probes(root);
  const sight = new Sight(root);
  const air = new FanAir(root);

  return {
    root,

    sync(input: MarksInput): void {
      const { sim, options } = input;
      const mat = sim.game.mat;
      const dot = dotOf(mat);
      const config = sim.robotConfig;
      const pose = sim.world.robot.pose;

      // ---- on the floor (the conditions of drawStage in ../render.ts)
      if (options.overlays) zones.show(input.overlays, mat, sim.world.walls, dot);
      else zones.hide();
      if (input.placing) startZone.show(sim.game.startZone, dot, input.ghost !== null);
      else startZone.hide();
      if (options.trail) path.show(input.trail, dot);
      else path.hide();
      if (input.ghost) ghost.show(config, input.ghost, dot);
      else ghost.hide();

      // ---- what the sensors read
      const sensors = input.sensors;
      if (sensors) {
        const u = config.ultrasonic;
        const reading = beamOf(sim, sensors);
        beam.show(reading.origin.x, reading.origin.y, u.height, pose.heading, reading.range, reading.half, reading.sees, dot);
        if (reading.sees) {
          // beside the right-hand edge of the beam's end; how far beside it, and where on a field with walls round it, is the number's own business
          const end = placeAhead(pose.x, pose.y, pose.heading, u.forward + reading.range, reading.range * Math.tan(reading.half), u.height + DISTANCE_RISE);
          // (on such a field the beam very often ends at the edge of the field: there the number is held on the stage)
          distance.keepOutOf(input.covered);
          distance.show(Math.round(sensors.ultrasonicCm), end[0], end[1], end[2], pose.heading, dot, (sim.world.walls?.length ?? 0) > 0 ? mat : null);
        } else {
          distance.hide();
        }
        probes.show(config, pose, sensors);
        sight.show(config, pose, sensors);
      } else {
        beam.hide();
        distance.hide();
        probes.hide();
        sight.hide();
      }

      // ---- the air of a fan: whenever it blows, whatever is switched on (drawFanAir)
      air.show(sim, dot);
    },

    dispose(): void {
      for (const part of [zones, startZone, path, ghost, beam, distance, probes, sight, air]) part.dispose();
    },
  };
}
