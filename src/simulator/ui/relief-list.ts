/**
 * The tilted 3D view of the stage ("relief"): what is painted, and in which order.
 *
 * reliefList() turns one moment of a match into a plain list of things to paint, already in the
 * order they are painted. Every decision is taken here - what is shown, where, in which colour,
 * what covers what - so that the painter only carries the list out, and so that all of it is
 * tested under Node: no canvas is used in this file. (The arithmetic of the view - its numbers,
 * the way to the screen, the solids and their order - is in relief.ts.)
 *
 * The layers, from the bottom up (RELIEF_LAYERS):
 *    table     the table the mat lies on
 *    mat       the mat: a dark rectangle a little to the side of it, a white one, its picture
 *    zones     the coloured areas of the zones, if Zones is on
 *    start     the outline of the start zone, while the robot may still be placed
 *    path      the path the robot has driven, if Path is on
 *    shadows   every shadow, as ONE item: one fill, so shadows that overlap do not get darker
 *    beam      the cone of the ultrasonic sensor on the floor, if Sensors is on
 *    marks     the dashed mark on the floor straight under a thing the claw holds up
 *    solids    walls, game elements, the robot, what the referee holds - in the order of
 *              relief.ts, each with its side faces, its top, and what is written on it
 *    sensors   what the view from above paints over the robot: the air of the fan, the colour
 *              sensor's reach and the line sensor's dots, at the height of the robot's top - over
 *              every solid; the four layers below come after them. (The dots are painted with
 *              the robot instead, in 'solids', while something the claw carries is painted
 *              after the robot: they must not lie across what is in front.)
 *    outlines  thin outlines over every solid: of what the claw holds, then of the two fingers -
 *              and after them the letter on a thing in the claw, where one of these outlines
 *              would strike it through and nothing stands in front of the letter (where
 *              something does, the letter stays in 'solids', hidden as the top it is written on)
 *    names     the names of the zones (placed by the painter: it knows how wide the letters are)
 *    distance  the distance the ultrasonic sensor reads, beside the end of its beam: after the
 *              solids, the outlines and the names (a number that is half covered is read as
 *              another number) - only the ghost comes later
 *    ghost     the red outline of a start pose that is not allowed, flat on the floor
 * The ruler is not here: while it is on, the stage shows the view from above (stage-view.ts).
 *
 * Every item has a `key`: unique in its list, and the same from one picture to the next for the
 * same thing (it is made of the thing's own id, never of its place in the order).
 */
import { obbCorners, type OBB, type Rect, type Vec2 } from '../core/geometry';
import type { Body, Pose, RGB, SensorSnapshot, ZoneOverlay } from '../core/types';
import { inkOn, parseHex, rgbCss, shade } from './format';
import {
  FLAME_EDGE,
  TALL_WALL_SHADOW,
  convexHull,
  flameHeight,
  overlapDepth,
  paintingOrder,
  project,
  segmentMeetsBox,
  shadowHull,
  sideFaces,
  solidsOf,
  type ReliefView,
  type Solid,
} from './relief';
import { CUBE_KIND, FIRE_KIND, TABLE_COLOR, beamOf, colourSight, liftFraction, placeZoneLabels, ridersOfHeld, type Beam, type StageScene } from './render';

// =============================================================================================
// The items
// =============================================================================================

export type ReliefLayer = 'table' | 'mat' | 'zones' | 'start' | 'path' | 'shadows' | 'beam' | 'marks' | 'solids' | 'sensors' | 'outlines' | 'names' | 'distance' | 'ghost';

/** The layers in the order they are painted. */
export const RELIEF_LAYERS: readonly ReliefLayer[] = ['table', 'mat', 'zones', 'start', 'path', 'shadows', 'beam', 'marks', 'solids', 'sensors', 'outlines', 'names', 'distance', 'ghost'];

interface ItemBase {
  key: string;
  layer: ReliefLayer;
}

/**
 * 'flat': one painter of the view from above, run under floorMatrix(z) of relief.ts - what it
 * draws in millimetres on the mat then lies flat at height z. Which painter, and what it needs:
 *    mat          the picture of the mat (MatPainter.paint with the depth of the view)
 *    zones        drawZoneAreas
 *    startZone    drawStartZone; `illegal`: the wanted start pose is not allowed (red)
 *    trail        drawTrail
 *    beam         drawUltrasonicBeam
 *    bodyTop      drawBody with no shadow (devicePerMm 0): the top of a game element, as it is
 *                 seen from above. `body` has no label (the label is a text item, upright)
 *    arm          the neck and the palm of the claw, as drawRobot draws them, in `fill`
 *    robotTop     the base plate of the robot (round corners of CHASSIS_CORNER mm) and, on it,
 *                 drawRobotDeck without glow
 *    fanAir       drawFanAir
 *    colourSight  drawColourSight
 *    probes       drawProbes
 *    ghost        drawGhost at `pose`
 */
export type FlatItem = ItemBase & { kind: 'flat'; z: number } & (
    | { painter: 'mat' | 'zones' | 'trail' | 'robotTop' | 'fanAir' }
    | { painter: 'startZone'; illegal: boolean }
    | { painter: 'beam'; beam: Beam }
    | { painter: 'bodyTop'; body: Body; minEdge: number }
    | { painter: 'arm'; fill: string }
    | { painter: 'colourSight' | 'probes'; sensors: SensorSnapshot }
    | { painter: 'ghost'; pose: Pose }
  );

/** One zone as the names are placed: its name and its rectangle in CSS pixels from the corner of the mat, as it is seen (squeezed). */
export interface ZoneToName {
  label: string;
  rect: Rect;
}

/** A text that a name must not be written across: its middle (CSS pixels from the corner of the mat) and the height of its letters (CSS pixels). */
export interface TextToAvoid {
  text: string;
  x: number;
  y: number;
  size: number;
}

export type ZoneNamesItem = ItemBase & {
  kind: 'zoneNames';
  zones: ZoneToName[];
  /** the corner of the mat on the canvas (CSS pixels): what the places of the names are counted from */
  origin: Vec2;
  /** what the picture shows, less a little room for the halo of the letters - in CSS pixels from the corner of the mat */
  stage: Rect;
  /** height of the letters and distance between an area and its name (CSS pixels) */
  fontSize: number;
  gap: number;
  ink: string;
  halo: string;
  haloWidth: number;
  /** the labels of what stands on top of the robot: a name that would lie across one is left out of this picture */
  avoid: TextToAvoid[];
};

/**
 * A text the painter has to find room for (the name of the referee's card): see textPlace. Its
 * numbers are CSS pixels from the corner of the mat, as for the names of the zones.
 */
export interface TextFit {
  /** the corner of the mat on the canvas (CSS pixels) */
  origin: Vec2;
  /** what the picture shows, less a little room for the halo of the letters */
  stage: Rect;
  /** the labels of what stands on top of the robot: the text is not written across one */
  avoid: TextToAvoid[];
}

export type TextItem = ItemBase & { kind: 'text'; text: string; x: number; y: number; size: number; ink: string; halo?: string; haloWidth?: number; fit?: TextFit };

/**
 * One thing to paint. Positions are CSS pixels on the canvas unless said otherwise.
 *    table      the whole canvas in one colour
 *    flat       see FlatItem
 *    upright    drawUltrasonicLabel, given uprightView(anchorY, z) and its transform: the letters
 *               are not squeezed, and the text is beside the end of the beam on the floor
 *    shadows    `hulls` (mm on the mat) as one path under floorMatrix(0), filled once
 *    poly       a closed outline: filled, stroked `width` wide (dashed with `dash`), or both;
 *               `alpha` for both
 *    text       bold, centred on (x, y), `size` pixels high; with `halo` an outline round the letters;
 *               with `fit` centred where textPlace says
 *    flame      the sign of a fire, standing on (x, y), `height` tall, its white edge `edge` wide
 *    zoneNames  the names of the zones: see zoneNamePlaces
 */
export type ReliefItem =
  | (ItemBase & { kind: 'table'; fill: string })
  | FlatItem
  | (ItemBase & { kind: 'upright'; painter: 'ultrasonicLabel'; anchorY: number; z: number; sensors: SensorSnapshot; beam: Beam })
  | (ItemBase & { kind: 'shadows'; hulls: Vec2[][]; fill: string })
  | (ItemBase & { kind: 'poly'; pts: Vec2[]; fill?: string; stroke?: string; width?: number; alpha?: number; dash?: number[] })
  | TextItem
  | (ItemBase & { kind: 'flame'; x: number; y: number; height: number; edge: number })
  | ZoneNamesItem;

export interface ReliefList {
  /** in the order they are painted */
  items: ReliefItem[];
  /** how many solids there are, and how often their order had to be cut (see paintingOrder) */
  solids: number;
  cuts: number;
}

// =============================================================================================
// Colours and sizes of the look
// =============================================================================================

const INK = '#0f172a';
/** The blue of the robot's base plate, and the edge of the plate (drawRobot in render.ts). */
const CHASSIS_FILL = '#38bdf8';
/** The colour of the arm and the fingers with the arm down (drawRobot); it gets lighter as the arm goes up. */
const ARM_RGB: RGB = { r: 51, g: 65, b: 85 };
const SHADOW_FILL = 'rgba(15, 23, 42, 0.22)';
/** The mat lies on the table: a dark rectangle this far (mm) to the right of it and below it shows that it has an edge. */
const MAT_SHADOW: Readonly<Vec2> = { x: 3, y: 5 };
/** The outline of a side face (CSS pixels). */
const FACE_EDGE = 1.1;
/** How see-through a tall wall is, and what stands on the robot (the Team Box). */
const PANE_ALPHA = 0.42;
const GLASS_ALPHA = 0.4;
/**
 * The room a bold capital letter or a digit takes, as parts of the height of its font: how wide
 * one is, and how high its ink is. (The list has no canvas to measure with. Both are a little
 * large: a letter taken for bigger than it is does no harm.)
 */
const LETTER_WIDE = 0.7;
const LETTER_HIGH = 0.8;
/** A wheel is a disc with this many corners; its hub is this part of it. */
const WHEEL_CORNERS = 14;
const HUB_PART = 0.38;

const css = (colour: RGB, amount: number): string => rgbCss(shade(colour, amount));

/**
 * The colour of the letters on a game element: the rule of drawBody in render.ts (the label is
 * written upright here, by a text item, so the rule is needed again). relief-list.test.ts holds
 * the two together.
 */
export function bodyInk(body: Body): string {
  const fill = parseHex(body.fill);
  if (body.platform && body.kind !== CUBE_KIND) return inkOn(shade(fill, 0.35));
  if (body.kind === 'person') return rgbCss(shade(fill, -0.2));
  if (body.kind === CUBE_KIND) return body.platform ? inkOn(shade(fill, 0.18)) : '#ffffff';
  if (body.grippable) return '#ffffff';
  return inkOn(fill);
}

/** The room the letters of a text take on the screen: a box round its middle (LETTER_WIDE, LETTER_HIGH). */
function letterRoom(label: Pick<TextItem, 'text' | 'x' | 'y' | 'size'>): OBB {
  return { x: label.x, y: label.y, w: label.text.length * label.size * LETTER_WIDE, l: label.size * LETTER_HIGH, angle: 0 };
}

/**
 * Does one of these lines run through the room of a text? Each line is a closed outline, drawn
 * `width` pixels wide: it reaches half of that to each side.
 */
export function struck(label: Pick<TextItem, 'text' | 'x' | 'y' | 'size'>, lines: ReadonlyArray<{ pts: Vec2[]; width?: number }>): boolean {
  const room = letterRoom(label);
  return lines.some((line) => line.pts.some((p, i) => segmentMeetsBox(p, line.pts[(i + 1) % line.pts.length], room, (line.width ?? 0) / 2)));
}

// =============================================================================================
// The list
// =============================================================================================

/**
 * Everything the tilted view paints for `scene`, in order. `view`: fitRelief of scene.view.
 * (With Sensors on it reads the sensors of the robot once, as the view from above does: the items
 * that show a reading carry it.)
 */
export function reliefList(scene: StageScene, view: ReliefView): ReliefList {
  const { sim, options } = scene;
  const config = sim.robotConfig;
  const g = config.gripper;
  const robot = sim.world.robot;
  const pose = robot.pose;
  const mat = sim.game.mat;
  const items: ReliefItem[] = [];
  const at = (p: Vec2, z: number): Vec2 => project(view, p.x, p.y, z);
  const raised = (pts: Vec2[], z: number): Vec2[] => pts.map((p) => at(p, z));

  // ---- the ground
  items.push({ kind: 'table', key: 'table', layer: 'table', fill: TABLE_COLOR });
  const corners: Vec2[] = [{ x: 0, y: 0 }, { x: mat.width, y: 0 }, { x: mat.width, y: mat.height }, { x: 0, y: mat.height }];
  items.push({ kind: 'poly', key: 'mat/shadow', layer: 'mat', pts: raised(corners.map((p) => ({ x: p.x + MAT_SHADOW.x, y: p.y + MAT_SHADOW.y })), 0), fill: 'rgba(15, 23, 42, 0.45)' });
  items.push({ kind: 'poly', key: 'mat/paper', layer: 'mat', pts: raised(corners, 0), fill: '#ffffff' });
  items.push({ kind: 'flat', key: 'mat', layer: 'mat', painter: 'mat', z: 0 });
  if (options.overlays) items.push({ kind: 'flat', key: 'zones', layer: 'zones', painter: 'zones', z: 0 });
  if (scene.placing) items.push({ kind: 'flat', key: 'start-zone', layer: 'start', painter: 'startZone', z: 0, illegal: scene.ghost !== null });
  if (options.trail) items.push({ kind: 'flat', key: 'trail', layer: 'path', painter: 'trail', z: 0 });

  // ---- the shadows, all in one item
  const solids = solidsOf(sim, view);
  const hulls: Vec2[][] = [];
  for (const s of solids) {
    const what = s.what;
    // (what the referee holds casts none; a kerb casts none: it stands for a wall that would throw a long one)
    if (what.type === 'prop' || (what.type === 'wall' && what.look === 'kerb')) continue;
    // a tall wall: only the shadow of a low one - a line at its foot that shows where it stands
    const tall = what.type === 'wall' && what.look !== 'low';
    hulls.push(shadowHull(s.draw, s.z0, tall ? Math.min(s.z1, TALL_WALL_SHADOW) : s.z1));
  }
  items.push({ kind: 'shadows', key: 'shadows', layer: 'shadows', hulls, fill: SHADOW_FILL });

  // ---- on the floor: the beam, and the mark under what the claw holds up
  const sensors = options.sensors ? sim.readSensors() : null;
  const beam = sensors ? beamOf(sim, sensors) : null;
  if (beam) items.push({ kind: 'flat', key: 'beam', layer: 'beam', painter: 'beam', z: 0, beam });

  const held = robot.gripper.holding === null ? undefined : solids.find((s) => s.what.type === 'body' && s.what.body.id === robot.gripper.holding);
  if (held && held.z0 > 1) {
    // Without perspective "higher" and "further up the mat" look the same: the mark shows where the thing really is
    const foot = raised(held.pts, 0);
    items.push({ kind: 'poly', key: 'drop-mark/fill', layer: 'marks', pts: foot, fill: 'rgba(15, 23, 42, 0.28)' });
    items.push({ kind: 'poly', key: 'drop-mark/light', layer: 'marks', pts: foot, stroke: 'rgba(255, 255, 255, 0.9)', width: 2.2 });
    items.push({ kind: 'poly', key: 'drop-mark/dark', layer: 'marks', pts: foot, stroke: 'rgba(15, 23, 42, 0.8)', width: 1.1, dash: [4, 3] });
  }

  // ---- the solids
  const { order, cuts } = paintingOrder(solids);
  const lift = liftFraction(config, robot.gripper.height);
  const armRgb = shade(ARM_RGB, lift * 0.45);
  const armFill = rgbCss(armRgb);
  /** the side faces the viewer sees: the further a face looks to the right, the darker (the light comes from the left) */
  const faces = (s: Solid, colour: RGB, alpha?: number): void => {
    for (const face of sideFaces(s.draw, s.z0, s.z1, view)) {
      items.push({ kind: 'poly', key: `${s.key}/face${face.edge}`, layer: 'solids', pts: face.quad, fill: css(colour, -0.2 - 0.16 * face.nx), stroke: css(colour, -0.5), width: FACE_EDGE, ...(alpha === undefined ? {} : { alpha }) });
    }
  };
  const top = (s: Solid): Vec2[] => raised(s.draw, s.z1);
  /** the labels of what stands on top of the robot (the words on the Team Box): the names of the zones keep clear of them */
  const riding: TextToAvoid[] = [];

  // What the claw carries: the thing it holds and what stands on that (a stack of Logistique).
  const holding = robot.gripper.holding;
  const riders = ridersOfHeld(sim.world.bodies, holding);
  const carried = new Set<string>(holding === null ? [] : [holding, ...riders.map((b) => b.id)]);
  /** (a carried thing with another one standing on it: its letter is under that one) */
  const covered = new Set<string | null>(riders.map((b) => b.restingOn));
  // ---- thin outlines over every solid (painted after the solids: they are made here because the letters need them)
  const outlines: Array<Extract<ReliefItem, { kind: 'poly' }>> = [];
  // what the claw holds is never lost behind the fingers ...
  if (held) outlines.push({ kind: 'poly', key: 'held-outline', layer: 'outlines', pts: top(held), stroke: '#ffffff', width: 1.5, alpha: 0.55 });
  // ... and the claw is never lost behind the robot: with the robot facing up the mat - its start
  // heading in nearly every game - the lowered claw is behind the body
  if (g.enabled) {
    for (const s of solids) {
      if (s.what.type !== 'finger') continue;
      outlines.push({ kind: 'poly', key: `${s.key}/outline-light`, layer: 'outlines', pts: top(s), stroke: '#ffffff', width: 2.4, alpha: 0.75 });
      outlines.push({ kind: 'poly', key: `${s.key}/outline`, layer: 'outlines', pts: top(s), stroke: INK, width: 1, alpha: 0.9 });
    }
  }
  // An outline that is drawn over every solid is drawn over the letter on a thing in the claw
  // too, and a letter with a line through it reads as another letter (struck()). Such a letter
  // is written after the outlines - but only where nothing stands in front of it: written last,
  // it would be written on that thing (a cube held low right behind a stack had its number on
  // the stack). What is painted after the carried thing is in front of it wherever the two meet
  // on the screen, and the picture of a solid is the outline round its base and its top. The
  // fingers and what the claw carries do not count: their outlines are what the letter is
  // written after.
  const behind = (label: TextItem, thing: Solid): boolean => {
    const room = obbCorners(letterRoom(label));
    const inFront = order.slice(order.indexOf(thing) + 1).filter((s) => s.what.type !== 'finger' && !(s.what.type === 'body' && carried.has(s.what.body.id)));
    return inFront.some((s) => overlapDepth(convexHull([...raised(s.draw, s.z0), ...top(s)]), room) > 0);
  };
  const lettersOver: TextItem[] = [];
  // The dots of the line sensor are painted over the solids, as the view from above paints them
  // over the robot. But a thing in the claw that is painted after the robot is nearer to the
  // viewer and higher: the dots would lie across it (and across what stands on it). Then they
  // are painted with the robot.
  const dotsWithRobot = sensors !== null && held !== undefined && order.indexOf(held) > order.findIndex((s) => s.what.type === 'chassis');

  for (const s of order) {
    const what = s.what;
    if (what.type === 'wall') {
      const colour = parseHex(what.wall.fill);
      if (what.look === 'pane') {
        // a dark line where the wall meets the floor, the pane, and its solid top edge
        items.push({ kind: 'poly', key: `${s.key}/foot`, layer: 'solids', pts: raised(s.draw, 0), fill: css(colour, -0.55) });
        faces(s, colour, PANE_ALPHA);
      } else {
        faces(s, colour);
      }
      items.push({ kind: 'poly', key: `${s.key}/top`, layer: 'solids', pts: top(s), fill: what.wall.fill, stroke: css(colour, -0.55), width: 1 });
    } else if (what.type === 'body') {
      const body = what.body;
      const colour = parseHex(body.fill);
      faces(s, colour);
      // (the top of the view from above has round corners: a plain lid in the colour of its edge closes the notches they leave)
      items.push({ kind: 'poly', key: `${s.key}/lid`, layer: 'solids', pts: top(s), fill: css(colour, -0.45) });
      const fire = body.kind === FIRE_KIND;
      // (the fire is small: its outline is at least 1.25 pixels thick, as in the view from above)
      items.push({ kind: 'flat', key: `${s.key}/top`, layer: 'solids', painter: 'bodyTop', z: s.z1, body: body.label ? { ...body, label: '' } : body, minEdge: fire ? 1.25 / view.scale : 0 });
      const middle = project(view, body.x, body.y, s.z1);
      if (fire) items.push({ kind: 'flame', key: `${s.key}/flame`, layer: 'solids', x: middle.x, y: middle.y, height: flameHeight(view.scale), edge: FLAME_EDGE });
      if (body.label) {
        // the letters of drawBody, at their size on the screen
        const size = Math.min(body.w, body.l);
        const fontSize = (body.platform && body.kind !== CUBE_KIND ? size * 0.34 : size * 0.44) * view.scale;
        const label: TextItem = { kind: 'text', key: `${s.key}/label`, layer: 'solids', text: body.label, x: middle.x, y: middle.y + fontSize * 0.06, size: fontSize, ink: bodyInk(body) };
        if (carried.has(body.id) && !covered.has(body.id) && struck(label, outlines) && !behind(label, s)) lettersOver.push({ ...label, key: `${s.key}/label-over`, layer: 'outlines' });
        else items.push(label);
      }
    } else if (what.type === 'chassis') {
      // The arm of the claw is no solid (relief.ts): it is painted with the chassis - before it
      // when the claw points away from the viewer, after it when the claw points towards the viewer
      const away = Math.cos(pose.heading) > 0;
      const arm: ReliefItem = { kind: 'flat', key: 'robot:arm', layer: 'solids', painter: 'arm', z: robot.gripper.height + g.fingerHeight, fill: armFill };
      if (g.enabled && away) items.push(arm);
      faces(s, parseHex(CHASSIS_FILL));
      wheels(items, scene, view);
      items.push({ kind: 'poly', key: `${s.key}/lid`, layer: 'solids', pts: top(s), fill: CHASSIS_FILL });
      items.push({ kind: 'flat', key: `${s.key}/top`, layer: 'solids', painter: 'robotTop', z: config.chassisHeight });
      if (g.enabled && !away) items.push(arm);
      if (sensors && dotsWithRobot) items.push({ kind: 'flat', key: `${s.key}/probes`, layer: 'solids', painter: 'probes', z: config.chassisHeight, sensors });
    } else if (what.type === 'finger') {
      faces(s, armRgb);
      items.push({ kind: 'poly', key: `${s.key}/top`, layer: 'solids', pts: top(s), fill: armFill, stroke: lift > 0.5 ? INK : '#e2e8f0', width: 1 });
    } else {
      const prop = what.prop;
      const colour = parseHex(prop.fill);
      const edge = css(colour, -0.45);
      // (over the robot: see-through; held up in front of it, or standing on the mat: solid - as in the view from above)
      const onTop = prop.frame === 'robot' && prop.z > 0;
      if (onTop) {
        // the Team Box: glass - light faces with firm edges, so that it reads as a box and the
        // screen and the lights of the robot still show under it
        for (const face of sideFaces(s.draw, s.z0, s.z1, view)) {
          items.push({ kind: 'poly', key: `${s.key}/face${face.edge}`, layer: 'solids', pts: face.quad, fill: css(colour, -0.2 - 0.16 * face.nx), alpha: GLASS_ALPHA });
          items.push({ kind: 'poly', key: `${s.key}/edge${face.edge}`, layer: 'solids', pts: face.quad, stroke: edge, width: 1.4 });
        }
        items.push({ kind: 'poly', key: `${s.key}/top`, layer: 'solids', pts: top(s), fill: prop.fill, alpha: GLASS_ALPHA });
        items.push({ kind: 'poly', key: `${s.key}/top-edge`, layer: 'solids', pts: top(s), stroke: edge, width: 1.4 });
      } else {
        faces(s, colour);
        items.push({ kind: 'poly', key: `${s.key}/top`, layer: 'solids', pts: top(s), fill: prop.fill, stroke: edge, width: 1.25 });
      }
      // its name, upright: 11 pixels high, or as high as the prop says in mm of the mat (a tower's letter)
      const middle = project(view, what.box.x, what.box.y, s.z1);
      const fontSize = prop.labelMm === undefined ? 11 : prop.labelMm * view.scale;
      // (a card is too thin for letters: its name stands over its top edge, in the words of the view from above - drawProps in render.ts)
      const text = what.thin ? `${prop.label} card` : prop.label;
      if (text) {
        const y = what.thin ? middle.y - fontSize : middle.y;
        const label: TextItem = { kind: 'text', key: `${s.key}/label`, layer: 'solids', text, x: middle.x, y, size: fontSize, ink: INK, halo: what.thin ? 'rgba(255, 255, 255, 0.92)' : 'rgba(255, 255, 255, 0.85)', haloWidth: 3 };
        // (the card is shown at the edge of the table, to a robot with the Team Box on its back:
        // its name has to stay on the picture and clear of the words on the box - textPlace.
        // `riding` is given as it is: it is complete when the list is, whichever of the two comes first)
        if (what.thin) label.fit = { origin: { x: view.originX, y: view.originY }, stage: stageOf(view, 3), avoid: riding };
        items.push(label);
        if (onTop) riding.push({ text, x: middle.x - view.originX, y: y - view.originY, size: fontSize });
      }
    }
  }

  // ---- what the view from above paints over the robot
  // (the air of the fan: when drawFanAir draws it)
  const fan = config.fan;
  if (fan && fan.enabled && robot.fanOn === true && fan.reachMm > 0) items.push({ kind: 'flat', key: 'fan-air', layer: 'sensors', painter: 'fanAir', z: config.chassisHeight });
  if (sensors && beam) {
    if (colourSight(config, pose, view.scale)) items.push({ kind: 'flat', key: 'colour-sight', layer: 'sensors', painter: 'colourSight', z: config.chassisHeight, sensors });
    if (!dotsWithRobot) items.push({ kind: 'flat', key: 'probes', layer: 'sensors', painter: 'probes', z: config.chassisHeight, sensors });
  }

  // ---- the thin outlines, over every solid - and the letters they would strike through
  items.push(...outlines, ...lettersOver);

  // ---- the names of the zones; the distance, after all of the above; the ghost
  if (options.overlays) items.push(zoneNames(scene.overlays, riding, view));
  // (the distance is written beside the END of the beam: there the upright text agrees with the floor)
  if (sensors && beam && beam.sees) {
    items.push({ kind: 'upright', key: 'ultrasonic-label', layer: 'distance', painter: 'ultrasonicLabel', anchorY: beam.origin.y + beam.range * Math.sin(beam.centre), z: 0, sensors, beam });
  }
  if (scene.ghost) items.push({ kind: 'flat', key: 'ghost', layer: 'ghost', painter: 'ghost', z: 0, pose: scene.ghost });

  return { items, solids: solids.length, cuts };
}

/**
 * A dark wheel with a hub on each long side of the robot that faces the viewer: a disc that
 * stands on the floor, flat against the side, round the middle of the axle. (The robot facing
 * straight up or down the mat shows no long side, and no wheel.)
 */
function wheels(items: ReliefItem[], scene: StageScene, view: ReliefView): void {
  const config = scene.sim.robotConfig;
  const pose = scene.sim.world.robot.pose;
  const r = config.wheelDiameter / 2;
  const out = config.chassisWidth / 2 + 0.5;
  const sin = Math.sin(pose.heading);
  const cos = Math.cos(pose.heading);
  for (const side of [-1, 1] as const) {
    // the side looks towards (side * cos, side * sin) on the mat: towards the viewer when that points south
    if (side * sin <= 0.05) continue;
    const disc = (radius: number): Vec2[] => {
      const pts: Vec2[] = [];
      for (let k = 0; k < WHEEL_CORNERS; k++) {
        const angle = (k / WHEEL_CORNERS) * Math.PI * 2;
        const forward = radius * Math.cos(angle);
        pts.push(project(view, pose.x + forward * sin + side * out * cos, pose.y - forward * cos + side * out * sin, r + radius * Math.sin(angle)));
      }
      return pts;
    };
    const name = side < 0 ? 'left' : 'right';
    items.push({ kind: 'poly', key: `robot:wheel-${name}`, layer: 'solids', pts: disc(r), fill: '#1f2937', stroke: '#0b1220', width: 1 });
    items.push({ kind: 'poly', key: `robot:hub-${name}`, layer: 'solids', pts: disc(r * HUB_PART), fill: '#6b7280' });
  }
}

/** What the picture shows, less `halo` pixels all round for the halo of letters - in CSS pixels from the corner of the mat. */
function stageOf(view: ReliefView, halo: number): Rect {
  return { x: -view.originX + halo, y: -view.originY + halo, w: view.cssWidth - 2 * halo, h: view.cssHeight - 2 * halo };
}

/**
 * What the painter needs to write the names of the zones: the areas as they are seen (squeezed
 * from top to bottom), the stage, the letters - and `avoid`, the labels of what stands on top of
 * the robot, which a name must not lie across.
 */
function zoneNames(overlays: readonly ZoneOverlay[], avoid: TextToAvoid[], view: ReliefView): ZoneNamesItem {
  const s = view.scale;
  // (the halo of the letters needs a little room too: as in the view from above)
  const halo = 3;
  return {
    kind: 'zoneNames',
    key: 'zone-names',
    layer: 'names',
    zones: overlays.map((zone) => ({ label: zone.label, rect: { x: zone.rect.x * s, y: zone.rect.y * s * view.depth, w: zone.rect.w * s, h: zone.rect.h * s * view.depth } })),
    origin: { x: view.originX, y: view.originY },
    stage: stageOf(view, halo),
    fontSize: 10,
    gap: 5,
    ink: INK,
    halo: 'rgba(255, 255, 255, 0.92)',
    haloWidth: halo,
    avoid,
  };
}

/** Where one zone name is written: the middle of the text and its baseline, in CSS pixels on the canvas. */
export interface ZoneNamePlace {
  label: string;
  x: number;
  y: number;
}

/**
 * The names of the zones that are written, and where. `textWidth` measures a text at the height
 * of the names' letters (item.fontSize) - the one thing the list cannot know, so the painter
 * calls this with the canvas' own measure.
 *
 * In this view what stands in an area rises over the strip above it, exactly where the view from
 * above writes the name. So a name is tried BELOW its area first, towards the viewer, then on the
 * other sides (placeZoneLabels in render.ts). A name that would lie across the label of what
 * stands on top of the robot (the words on the Team Box) is left out of this picture: the robot
 * drives on, and the name is back.
 */
export function zoneNamePlaces(item: ZoneNamesItem, textWidth: (text: string) => number): ZoneNamePlace[] {
  const places = placeZoneLabels(item.zones, textWidth, item.fontSize, item.gap, item.stage, 'below');
  const taken: Rect[] = item.avoid.map((label) => {
    const w = (textWidth(label.text) * label.size) / item.fontSize;
    return { x: label.x - w / 2, y: label.y - label.size / 2, w, h: label.size };
  });
  const meets = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const names: ZoneNamePlace[] = [];
  item.zones.forEach((zone, i) => {
    const box = places[i].box;
    if (box && taken.some((label) => meets(box, label))) return;
    names.push({ label: zone.label, x: item.origin.x + places[i].x, y: item.origin.y + places[i].y });
  });
  return names;
}

/** The room between two lines of text, one above the other (CSS pixels): their halos just touch. */
const LINE_GAP = 3;

/**
 * Where a text is written: its middle, in CSS pixels on the canvas. A text without `fit` is
 * written where the list says. `textWidth` measures a text at the height of this item's letters -
 * the painter's part, as for the names of the zones.
 *
 * The name of the referee's card stands over the card. The card is shown at the edge of the
 * table, to a robot that carries the Team Box. So the name is moved onto the picture first, and
 * where it would then lie across the words on the box it goes one line above them (below them,
 * where there is no room above).
 */
export function textPlace(item: TextItem, textWidth: (text: string) => number): Vec2 {
  const fit = item.fit;
  if (!fit) return { x: item.x, y: item.y };
  const { stage } = fit;
  const w = textWidth(item.text);
  const h = item.size;
  // (a text wider than the picture starts at its left edge)
  const onto = (middle: number, half: number, from: number, length: number): number => Math.max(Math.min(middle, from + length - half), from + half);
  const x = onto(item.x - fit.origin.x, w / 2, stage.x, stage.w);
  let y = onto(item.y - fit.origin.y, h / 2, stage.y, stage.h);
  for (const label of fit.avoid) {
    const labelWidth = (textWidth(label.text) * label.size) / item.size;
    if (Math.abs(x - label.x) >= (w + labelWidth) / 2 || Math.abs(y - label.y) >= (h + label.size) / 2) continue;
    const clear = (h + label.size) / 2 + LINE_GAP;
    y = label.y - clear - h / 2 >= stage.y ? label.y - clear : label.y + clear;
  }
  return { x: fit.origin.x + x, y: fit.origin.y + y };
}
