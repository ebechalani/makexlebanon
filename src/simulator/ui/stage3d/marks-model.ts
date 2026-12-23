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
 *                   line sensor: their true place is under the robot, where nothing of them could
 *                   be seen, so they ride on the robot's top, as the tilted view decided, and are
 *                   painted over the robot.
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
 * 'zones', 'zone-names', 'start-zone', 'path', 'ghost', 'beam', 'distance', 'probes',
 * 'colour-sight' (a group: its edge and its colour, each once more for where it is hidden) and
 * 'fan-air'.
 *
 * Usable under Node: no canvas is touched here. Letters are painted through Kit.picture, which
 * answers null where there is no canvas - then the names of the zones and the distance are left
 * out, and everything else is as in the browser.
 */
import {
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  FrontSide,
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
import { FONT, STAGE_MARGIN, beamOf, colourSight, haloText, placeZoneLabels, type SightStroke } from '../render';
import { SENSOR_COLOR_CSS } from '../robot-parts';
import type { Trail } from '../trail';
import type { Kit, MarksInput, MarksModel, Sim3D } from './contract';
import { placeAhead, placeOf, turnOf } from './space';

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
const DISTANCE_FONT_DOTS = 11;
const DISTANCE_ASIDE_DOTS = 24;
const DISTANCE_HALO_DOTS = 3.5;
const DISTANCE_INK = '#075985';
const DISTANCE_HALO = 'rgba(255, 255, 255, 0.95)';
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
const PROBE_RADII = [6.6, 5.6, 3.9] as const;
const PROBE_EDGE = '#0f172a';
const PROBE_ON_LINE = '#f97316';
const PROBE_OFF_LINE = '#ffffff';
const PROBE_STEPS = 20;
/** the dots of the line sensor ride this far above the robot's top (mm) */
const PROBE_RISE = 2;
/**
 * The reach of the colour sensor is drawn as fine as on a stage with this many dots per
 * millimetre (colourSight of the view from above takes the same number): thick enough to be
 * found from where the whole field is seen, fine enough to show 15 mm when the viewer is close.
 */
const SIGHT_DOTS_PER_MM = 0.8;
const SIGHT_EDGE = '#0f172a';
const SIGHT_NONE = '#ffffff';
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
    this.writeNames(overlays, nameStage(mat, walls, NAME_HALO_DOTS * dot), dot);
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
   */
  private writeNames(overlays: readonly ZoneOverlay[], stage: Rect, dot: number): void {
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
    const piece = (slot: number, cx: number, top: number, cell: NameCell, turned: boolean): void => {
      const halfW = (cell.text / 2 + NAMES_PAD) * mmPerPixel;
      const halfH = (strip / 2) * mmPerPixel;
      // (the letters' box is in the middle of the strip: turning a name round is turning its piece of the picture round)
      const cy = top + fontSize / 2;
      const corners = [placeOf(cx - halfW, cy - halfH, FLOOR_LIFT), placeOf(cx + halfW, cy - halfH, FLOOR_LIFT), placeOf(cx - halfW, cy + halfH, FLOOR_LIFT), placeOf(cx + halfW, cy + halfH, FLOOR_LIFT)];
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
    overlays.forEach((_, i) => {
      const box = near[i].box;
      piece(i, near[i].x, box ? box.y : near[i].y - fontSize * 0.72, cells[i], false);
      // (tried above first, a place is the baseline of the letters: 0.72 of their height below the top of their box when the name went below its area, the bottom of the box otherwise)
      piece(count + i, far[i].x, far[i].below ? far[i].y - fontSize * 0.72 : far[i].y - fontSize, cells[i], true);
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
 */
class Beam {
  private mesh: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private positions = new Float32Array(0);
  private colours = new Float32Array(0);
  private range = NaN;
  private half = NaN;
  private line = NaN;
  private sees: boolean | null = null;

  constructor(private readonly root: Group) {}

  /** `x`, `y`: where the beam starts on the mat; `height`: how high. */
  show(x: number, y: number, height: number, heading: number, range: number, half: number, sees: boolean, dot: number): void {
    const mesh = this.mesh ?? this.build();
    const line = BEAM_END_DOTS * dot;
    if (range !== this.range || half !== this.half || sees !== this.sees || line !== this.line) this.shape(range, half, sees, line);
    mesh.position.set(x, height, y);
    mesh.rotation.y = turnOf(heading);
    mesh.visible = true;
  }

  hide(): void {
    if (this.mesh) this.mesh.visible = false;
  }

  private build(): Mesh<BufferGeometry, MeshBasicMaterial> {
    const rim = BEAM_STEPS + 1;
    // corners: the sensor, the end of the fan, the inner and the outer edge of the flat band, the foot and the top of the standing band
    const corners = 1 + 5 * rim;
    this.positions = new Float32Array(corners * 3);
    this.colours = new Float32Array(corners * 4);
    const index: number[] = [];
    for (let j = 0; j < BEAM_STEPS; j++) index.push(0, 1 + j, 2 + j);
    for (const base of [1 + rim, 1 + 3 * rim]) {
      for (let j = 0; j < BEAM_STEPS; j++) {
        const a = base + j;
        const b = base + rim + j;
        index.push(a, b, b + 1, a, b + 1, a + 1);
      }
    }
    INK.set(BEAM_END_COLOUR);
    for (let i = 1 + rim; i < corners; i++) this.colours.set([INK.r, INK.g, INK.b, 1], i * 4);
    const geometry = new BufferGeometry();
    const position = new BufferAttribute(this.positions, 3);
    position.setUsage(DynamicDrawUsage);
    const colour = new BufferAttribute(this.colours, 4);
    colour.setUsage(DynamicDrawUsage);
    geometry.setAttribute('position', position);
    geometry.setAttribute('color', colour);
    geometry.setIndex(index);
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide }));
    mesh.name = 'beam';
    mesh.renderOrder = ORDER.beam;
    // (its corners move with every reading)
    mesh.frustumCulled = false;
    this.mesh = mesh;
    this.root.add(mesh);
    return mesh;
  }

  private shape(range: number, half: number, sees: boolean, line: number): void {
    const mesh = this.mesh;
    if (!mesh) return;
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
    const geometry = mesh.geometry;
    (geometry.getAttribute('position') as BufferAttribute).needsUpdate = true;
    (geometry.getAttribute('color') as BufferAttribute).needsUpdate = true;
    // (the bands are for a beam that met something)
    geometry.setDrawRange(0, sees ? BEAM_STEPS * 3 + BEAM_STEPS * 12 : BEAM_STEPS * 3);
    this.range = range;
    this.half = half;
    this.sees = sees;
    this.line = line;
  }

  dispose(): void {
    if (!this.mesh) return;
    this.root.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh = null;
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
 */
class Distance {
  private sprite: Sprite | null = null;
  private picture: Texture | null = null;
  private text = '';
  private cm = NaN;
  private dot = 0;
  /**
   * How many times larger than its size on the mat the number was drawn in the last picture (1:
   * as large as on the mat). What is written beside something keeps that much further from it.
   */
  grown = 1;
  /** no canvas here (a test under Node): nothing is asked for a second time */
  private without = false;
  private readonly paint = (ctx: CanvasRenderingContext2D): void => {
    ctx.clearRect(0, 0, DISTANCE_WIDTH, DISTANCE_HEIGHT);
    ctx.fillStyle = VEIL;
    ctx.fillRect(0, 0, DISTANCE_WIDTH, DISTANCE_HEIGHT);
    ctx.font = `700 ${DISTANCE_FONT}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    haloText(ctx, this.text, DISTANCE_WIDTH / 2, DISTANCE_HEIGHT / 2 + DISTANCE_FONT * 0.06, DISTANCE_INK, DISTANCE_HALO, (DISTANCE_HALO_DOTS / DISTANCE_FONT_DOTS) * DISTANCE_FONT);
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

  /** `cm`: the whole centimetres that are written; the middle of the number is at (x, height, z) of the 3D picture. */
  show(cm: number, x: number, height: number, z: number, dot: number): void {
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
    sprite.position.set(x, height, z);
    sprite.visible = true;
  }

  /**
   * Called when a picture is taken, with the camera of that picture: where the number would be
   * written smaller than the view from above writes it (a small stage, a viewer far away), it is
   * made as large as that. Only then is it known how large it comes out, so it is done here -
   * and for this very picture: the place of the number is worked out again at once.
   */
  private readonly fit = (renderer: WebGLRenderer, _scene: unknown, camera: Camera): void => {
    const sprite = this.sprite;
    if (!sprite) return;
    const at = sprite.matrixWorld.elements;
    const view = camera.matrixWorldInverse.elements;
    const lens = camera.projectionMatrix.elements;
    const depth = -(view[2] * at[12] + view[6] * at[13] + view[10] * at[14] + view[14]);
    // (a lens that makes far things small has 0 here; one that does not - a view without perspective - has 1)
    const far = lens[15] === 0 ? depth : 1;
    if (!(far > 0)) return;
    const dotsPerMm = ((renderer.getSize(SCREEN).y / 2) * lens[5]) / far;
    const onScreen = DISTANCE_FONT_DOTS * this.dot * dotsPerMm;
    const grown = Math.min(DISTANCE_MAX_GROWTH, Math.max(1, DISTANCE_MIN_SCREEN / onScreen));
    if (!(Math.abs(grown - this.grown) > 0.005)) return;
    this.grown = grown;
    const size = Distance.size(this.dot);
    sprite.scale.set(size.width * grown, size.height * grown, 1);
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
    this.without = false;
  }
}

// =============================================================================================
// Sensors: the dots of the line sensor, the reach of a colour sensor at the front
// =============================================================================================

/**
 * The four dots of the line sensor, as drawProbes draws them: a dark edge, a ring that is orange
 * while the probe is on the line and white while it is not, and in the middle the colour the
 * probe reads. They lie flat over the robot's top and are painted over the robot (see the top
 * of this file). The drawing is made once for a robot; a new reading writes colours into it.
 */
class Probes {
  private mesh: Mesh<BufferGeometry, MeshBasicMaterial> | null = null;
  private colours = new Float32Array(0);
  private config: RobotConfig | null = null;
  /** what is written: for each probe, on the line or not, and the three numbers of its colour (-1: nothing yet) */
  private readonly written = new Float32Array(PROBE_NAMES.length * 4).fill(-1);

  constructor(private readonly root: Group) {}

  show(config: RobotConfig, pose: Pose, sensors: SensorSnapshot): void {
    if (!this.mesh || config !== this.config) this.build(config);
    const mesh = this.mesh;
    if (!mesh) return;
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
    if (changed) (mesh.geometry.getAttribute('color') as BufferAttribute).needsUpdate = true;
    mesh.position.set(pose.x, config.chassisHeight + PROBE_RISE, pose.y);
    mesh.rotation.y = turnOf(pose.heading);
    mesh.visible = true;
  }

  hide(): void {
    if (this.mesh) this.mesh.visible = false;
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
      const [cx, , cz] = placeAhead(0, 0, 0, q.forward, q.probeOffsets[probe]);
      PROBE_RADII.forEach((radius) => {
        for (let s = 0; s < PROBE_STEPS; s++) {
          const a0 = (s / PROBE_STEPS) * Math.PI * 2;
          const a1 = ((s + 1) / PROBE_STEPS) * Math.PI * 2;
          positions.set([cx, 0, cz, cx + Math.cos(a0) * radius, 0, cz + Math.sin(a0) * radius, cx + Math.cos(a1) * radius, 0, cz + Math.sin(a1) * radius], o);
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
    // painted over the robot: no question of what is in front (and so the three discs of a dot lie on each other in the order they are written)
    const mesh = new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, transparent: true, depthTest: false, depthWrite: false, side: DoubleSide }));
    mesh.name = 'probes';
    mesh.renderOrder = ORDER.probes;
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

/** Boxes with their sides along the three axes, as one geometry: each is [middle X, Y, Z, size X, Y, Z]. */
function boxes(list: ReadonlyArray<readonly [number, number, number, number, number, number]>): BufferGeometry {
  const positions: number[] = [];
  // the corners of each of the six sides, round it
  const sides = [
    [0, 1, 3, 2],
    [4, 6, 7, 5],
    [0, 4, 5, 1],
    [2, 3, 7, 6],
    [0, 2, 6, 4],
    [1, 5, 7, 3],
  ];
  for (const [cx, cy, cz, sx, sy, sz] of list) {
    const corner = (k: number): [number, number, number] => [cx + (k & 4 ? sx : -sx) / 2, cy + (k & 2 ? sy : -sy) / 2, cz + (k & 1 ? sz : -sz) / 2];
    for (const [a, b, c, d] of sides) positions.push(...corner(a), ...corner(b), ...corner(c), ...corner(a), ...corner(c), ...corner(d));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
  return geometry;
}

/**
 * How far a colour sensor that is fixed to the front reads (colourSight of the view from above):
 * a short bar straight ahead of the sensor, at the sensor's height, with a bar across its end -
 * dark, and inside it the colour the sensor reads now (white while it reads none). Nothing of it
 * is beyond the end of the range. A robot without such a sensor has none.
 *
 * It is drawn twice. Once as the thing it is: what stands in front of it hides it. And once
 * more, faintly, only where something does hide it - the robot itself, whenever it faces away
 * from the viewer: so the reach can be found from every side, and it is plain when it is behind
 * something. (The dark edge is the inside of a box a little larger than the coloured one.)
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
      const css = sensors.frontColor === 'none' ? SIGHT_NONE : SENSOR_COLOR_CSS[sensors.frontColor];
      for (const mesh of this.meshes) if (mesh.userData.reads === true) mesh.material.color.set(css);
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
    /** the bar from the sensor and the bar across its end, as two boxes as thick as the stroke is wide */
    const shape = (stroke: SightStroke): BufferGeometry => {
      const list: Array<[number, number, number, number, number, number]> = [];
      const [from, to] = stroke.stem;
      const [left, right] = stroke.bar;
      const length = Math.abs(to.y - from.y);
      if (length > 1e-6) list.push([...placeOf(from.x, (from.y + to.y) / 2, mount.height), stroke.width, stroke.width, length]);
      list.push([...placeOf((left.x + right.x) / 2, left.y, mount.height), Math.abs(right.x - left.x), stroke.width, stroke.width]);
      return boxes(list);
    };
    const edge = shape(sight.strokes[0]);
    const colour = shape(sight.strokes[1]);
    const part = (name: string, geometry: BufferGeometry, reads: boolean, hidden: boolean, order: number): void => {
      const material = new MeshBasicMaterial({
        color: reads ? SIGHT_NONE : SIGHT_EDGE,
        // (of the larger box only the inside is drawn: it shows as an edge round the coloured one, from every side)
        side: reads ? FrontSide : BackSide,
        transparent: true,
        opacity: hidden ? SIGHT_HIDDEN_ALPHA : 1,
        depthWrite: false,
        depthFunc: hidden ? GreaterDepth : LessEqualDepth,
      });
      const mesh = new Mesh(geometry, material);
      mesh.name = name;
      mesh.renderOrder = order;
      mesh.userData.reads = reads;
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
          // to the right of where the beam ends, so that it covers neither the beam nor what it hit (drawUltrasonicLabel)
          const aside = reading.range * Math.tan(reading.half) + DISTANCE_ASIDE_DOTS * dot * distance.grown;
          const at = placeAhead(pose.x, pose.y, pose.heading, u.forward + reading.range, aside, u.height + DISTANCE_RISE);
          if ((sim.world.walls?.length ?? 0) > 0) {
            // On a field with walls round it the beam very often ends at the edge of the field: the
            // number stays over the mat and the strip of table round it, as in the view from above.
            const half = (Distance.size(dot).width * distance.grown) / 2;
            at[0] = Math.max(-STAGE_MARGIN + half, Math.min(mat.width + STAGE_MARGIN - half, at[0]));
            at[2] = Math.max(-STAGE_MARGIN, Math.min(mat.height + STAGE_MARGIN, at[2]));
          }
          distance.show(Math.round(sensors.ultrasonicCm), at[0], at[1], at[2], dot);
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
