/**
 * The robot of the 3D stage: a Makeblock mBot2 with what this game's robot carries.
 *
 * What it looks like is the real robot: a body of blue anodised aluminium with rows of round
 * holes, two black wheels with a honeycomb hub at the rear and a ball caster under the front,
 * the smoky clear case of the mBot2 Shield with its battery, the CyberPi on top (screen,
 * joystick, two buttons, five lights), the ultrasonic sensor with its two ringed eyes, the Quad
 * RGB sensor under the front - and, on a robot that has them, the gripper of the Smart World
 * add-on pack (two perforated fingers on an arm that a servo lifts) or the fan and the colour
 * sensor of the Fire Chief robot.
 *
 * Where everything is, is the physics (../../core/robot.ts): every measure that the engine
 * knows is read from the RobotConfig, never written here a second time.
 *
 *   - The origin is the turning centre on the mat (the midpoint of the drive axle, height 0);
 *     the robot faces -Z and its right-hand side is +X (./space.ts).
 *   - Everything but the gripper stays inside the box the engine collides with (chassisRear ..
 *     chassisFront, chassisWidth, chassisHeight). The wheels are inside that width, as in the
 *     view from above. The eyes of the ultrasonic sensor are on the front face of that box at
 *     the height of the beam, the fan and a fixed colour sensor where the config puts them.
 *   - The two fingers are exactly the engine's two boxes, for every gap and every height. The
 *     engine lifts them straight up, without an arc, and closes them parallel. So the arm here
 *     is the one mechanism that does just that, the mast of a fork-lift: two upright beams on
 *     the front of the body, a carriage that slides on them, and the lift servo beside it whose
 *     horn carries a lever; a short rod hangs from the lever and holds the carriage. The lever
 *     turns exactly with the servo. (With the config's own numbers the rod keeps its length to
 *     within a millimetre over the whole travel; it is drawn from pin to pin, so nothing ever
 *     comes apart.) The fingers slide on the rail of the carriage, and the claw servo rides on
 *     the carriage, beside the body, where nothing a robot can grip ever is.
 *   - Nothing of the carriage lies between the fingers except the thin rail behind them: an
 *     object the robot has driven against stands flush with the front of the body, and the
 *     picture must not put a servo where the engine has that object.
 *
 * Built once per game: the still parts of each rigid group are merged into one mesh per
 * material, so a robot is a few dozen draw calls and about 30,000 triangles. update() only
 * moves groups and changes colours; the picture of the screen is redrawn when its text changed
 * and at no other time. Nothing here needs a browser: a picture is asked of the kit, and where
 * the kit has none (tests under Node) the screen simply shows whether it is lit.
 */
import {
  AdditiveBlending,
  BoxGeometry,
  type BufferGeometry,
  CircleGeometry,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  type Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  type Object3D,
  Path,
  PlaneGeometry,
  Shape,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  type Texture,
  TorusGeometry,
  Vector2,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RobotConfig, RobotState, ScreenLabel } from '../../core/types';
import { wrapScreenLines } from '../format';
import type { Kit, RobotModel } from './contract';

const DEG = Math.PI / 180;
const TURN = Math.PI * 2;

// =============================================================================================
// What the parts are made of
// =============================================================================================

/** The colours of the real robot (the stage uses no tone mapping: these are the colours seen). */
const LOOK = {
  /** blue anodised aluminium: the body, the beams, the fingers */
  blue: '#1c86e2',
  /** what is seen through a hole of the body */
  hollow: '#0a1626',
  /** black plastic: servos, the bar of the ultrasonic sensor, the CyberPi */
  black: '#16181d',
  /** the tyres */
  rubber: '#0c0d0f',
  tread: '#25282d',
  /** the hub of a wheel, and the floor of its honeycomb */
  hub: '#22252b',
  hubFloor: '#08090b',
  /** screws, pins, axles, the ball of the caster, the motor of the fan */
  steel: '#c5ccd6',
  /** white plastic: servo horns, the colour sensor, the housing of the caster */
  white: '#e9eef4',
  /** the clear smoky case of the mBot2 Shield */
  smoke: '#8fa6bc',
  /** the boards inside the case and under the front */
  board: '#12324a',
  battery: '#273244',
  /** the glass over the screen, and the knobs of the CyberPi */
  glass: '#05070b',
  knob: '#9ca3af',
  /** the wire mesh in the eyes of the ultrasonic sensor, and the light around them */
  mesh: '#8b939e',
  eyeLight: '#3b9dff',
  /** the small light on the shield that says the robot is switched on */
  powerLight: '#34d399',
  /** a light that is off */
  ledOff: '#374151',
  /** the screen: off, and lit behind its words */
  screenOff: '#020617',
  screenOn: '#0a2540',
  screenLine: '#ffffff',
  screenLabel: '#d3f2ff',
  /** the fan: its guard and blades at rest and while it blows (the colours of the view from above) */
  guard: '#cbd5e1',
  guardOn: '#38bdf8',
  blade: '#94a3b8',
  bladeOn: '#7dd3fc',
  air: '#bae6fd',
} as const;

/** The three colours of the eye of a colour sensor (so that it is not taken for a third eye of the ultrasonic sensor). */
const SENSOR_EYE = ['#ef4444', '#22c55e', '#3b82f6'] as const;

// ---- the CyberPi's screen, as ../CyberPiPanel.tsx writes it
/** The real screen is 128 x 128 pixels; the picture has twice as many, so that the words stay sharp. */
const SCREEN_PIXELS = 128;
const SCREEN_SHARPNESS = 2;
/** Height of one printed line, in screen pixels. */
const SCREEN_LINE_HEIGHT = 16;
/** Characters that fit on one line of the screen; longer lines continue on the next row. */
const SCREEN_COLUMNS = 18;
const SCREEN_FONT = 'ui-monospace, Menlo, Consolas, monospace';
/** A light counts as lit above this sum of its three channels (as in the view from above). */
const LED_LIT_FROM = 24;
/** The blades of the fan make one turn in this many seconds (as in the view from above). */
const FAN_TURN_SECONDS = 0.3;

// =============================================================================================
// Building: geometry is made once, merged per material, and remembered for dispose()
// =============================================================================================

/** Everything the model made and must free again. */
interface Keep {
  geometries: BufferGeometry[];
  materials: Material[];
  textures: Texture[];
}

type Axis = 'x' | 'y' | 'f';
/** Round holes of a plate: [across, up, radius] in the plate's own two axes. */
type Hole = readonly [number, number, number];

const scratch = new Matrix4();

/**
 * The still parts of one rigid group. Every part is given in the robot's own words - x to the
 * right, y up, f FORWARD (f = -Z) - relative to the group's origin; into() merges what shares a
 * material into one mesh.
 */
class Batch {
  private readonly lists = new Map<Material, BufferGeometry[]>();

  constructor(private readonly keep: Keep) {}

  /** any geometry, moved by `matrix` */
  add(material: Material, geometry: BufferGeometry, matrix?: Matrix4): void {
    // (merging needs every part in the same form: no index, and position + normal + uv)
    const plain = geometry.index ? geometry.toNonIndexed() : geometry;
    if (plain !== geometry) geometry.dispose();
    plain.clearGroups();
    if (matrix) plain.applyMatrix4(matrix);
    const list = this.lists.get(material);
    if (list) list.push(plain);
    else this.lists.set(material, [plain]);
  }

  /** a box between two corners */
  box(material: Material, x0: number, x1: number, y0: number, y1: number, f0: number, f1: number): void {
    scratch.makeTranslation((x0 + x1) / 2, (y0 + y1) / 2, -(f0 + f1) / 2);
    this.add(material, new BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(f1 - f0)), scratch);
  }

  /**
   * a cylinder along `axis` from a0 to a1; (u, v) are its two other coordinates in the order
   * x, y, f with the axis left out. `radius1` (at a1) makes a cone of it.
   */
  rod(material: Material, axis: Axis, radius: number, a0: number, a1: number, u: number, v: number, segments = 16, radius1 = radius): void {
    const geometry = new CylinderGeometry(radius1, radius, Math.abs(a1 - a0), segments);
    const mid = (a0 + a1) / 2;
    if (axis === 'x') scratch.makeRotationZ(-Math.PI / 2).setPosition(mid, u, -v);
    else if (axis === 'y') scratch.makeTranslation(u, mid, -v);
    else scratch.makeRotationX(-Math.PI / 2).setPosition(u, v, -mid);
    this.add(material, geometry, scratch);
  }

  /**
   * a plate cut from `shape`, with round holes through it, `thick` mm thick.
   *   'side':  the shape is drawn in (f, y); the plate grows from x = at towards +x
   *   'plan':  the shape is drawn in (x, f); the plate grows from y = at upwards
   *   'front': the shape is drawn in (x, y); the plate grows from f = at towards the rear
   */
  plate(material: Material, facing: 'side' | 'plan' | 'front', shape: Shape, holes: readonly Hole[], thick: number, at: number, segments = 8): void {
    for (const [x, y, r] of holes) {
      const hole = new Path();
      hole.absarc(x, y, r, 0, TURN, true);
      shape.holes.push(hole);
    }
    const geometry = new ExtrudeGeometry(shape, { depth: thick, bevelEnabled: false, curveSegments: segments });
    if (facing === 'side') scratch.makeRotationY(Math.PI / 2).setPosition(at, 0, 0);
    else if (facing === 'plan') scratch.makeRotationX(-Math.PI / 2).setPosition(0, at, 0);
    else scratch.makeTranslation(0, 0, -at);
    this.add(material, geometry, scratch);
  }

  /** the same, with softened edges and no holes (cases and housings) */
  slab(material: Material, facing: 'plan' | 'front', shape: Shape, thick: number, at: number, soft: number): void {
    // (the bevel grows outwards and to both ends: the shape handed in is already that much smaller)
    const geometry = new ExtrudeGeometry(shape, { depth: thick - 2 * soft, bevelEnabled: true, bevelSize: soft, bevelThickness: soft, bevelSegments: 2, curveSegments: 6 });
    if (facing === 'plan') scratch.makeRotationX(-Math.PI / 2).setPosition(0, at + soft, 0);
    else scratch.makeTranslation(0, 0, -at + soft);
    this.add(material, geometry, scratch);
  }

  /**
   * a flat sheet with one face: looking to the right (+x; drawn in (f, y)), to the left (drawn
   * in (-f, y)), up (drawn in (x, f)) or to the rear (drawn in (x, y))
   */
  sheet(material: Material, facing: 'right' | 'left' | 'up' | 'rear', shape: Shape, at: number): void {
    const geometry = new ShapeGeometry(shape, 6);
    if (facing === 'right') scratch.makeRotationY(Math.PI / 2).setPosition(at, 0, 0);
    else if (facing === 'left') scratch.makeRotationY(-Math.PI / 2).setPosition(at, 0, 0);
    else if (facing === 'rear') scratch.makeTranslation(0, 0, -at);
    else scratch.makeRotationX(-Math.PI / 2).setPosition(0, at, 0);
    this.add(material, geometry, scratch);
  }

  /** one mesh per material, into `parent`; returns them */
  into(parent: Object3D): Mesh[] {
    const meshes: Mesh[] = [];
    for (const [material, list] of this.lists) {
      const merged = list.length === 1 ? list[0]! : mergeGeometries(list, false);
      if (list.length > 1) for (const part of list) part.dispose();
      // (never null: every part has a position, a normal and a uv, and none an index)
      if (!merged) continue;
      this.keep.geometries.push(merged);
      const mesh = new Mesh(merged, material);
      // what is see-through or shines by itself neither throws nor takes a shadow
      const solid = !material.transparent && material.userData.glows !== true;
      mesh.castShadow = solid;
      mesh.receiveShadow = solid;
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.lists.clear();
    return meshes;
  }
}

/** A rectangle with rounded corners. */
function roundedRect(x0: number, y0: number, x1: number, y1: number, radius: number): Shape {
  const r = Math.max(0, Math.min(radius, (x1 - x0) / 2, (y1 - y0) / 2));
  const shape = new Shape();
  if (r < 1e-6) {
    shape.moveTo(x0, y0);
    shape.lineTo(x1, y0);
    shape.lineTo(x1, y1);
    shape.lineTo(x0, y1);
    shape.closePath();
    return shape;
  }
  shape.moveTo(x0 + r, y0);
  shape.lineTo(x1 - r, y0);
  shape.absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x1, y1 - r);
  shape.absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  shape.lineTo(x0 + r, y1);
  shape.absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(x0, y0 + r);
  shape.absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return shape;
}

/** A bar with two round ends: from (0, 0) to (length, 0), `radius` to every side. */
function roundedBar(length: number, radius: number): Shape {
  const shape = new Shape();
  shape.moveTo(0, -radius);
  shape.lineTo(length, -radius);
  shape.absarc(length, 0, radius, -Math.PI / 2, Math.PI / 2, false);
  shape.lineTo(0, radius);
  shape.absarc(0, 0, radius, Math.PI / 2, Math.PI * 1.5, false);
  return shape;
}

/** Holes in a row: from `from` to `to` (both ends included when they fall on the pitch), `pitch` apart. */
function holeRow(from: number, to: number, pitch: number, other: number, radius: number, along: 'across' | 'up'): Hole[] {
  const holes: Hole[] = [];
  const count = Math.floor((to - from) / pitch + 1e-6);
  // (the row is centred in the room it has)
  const start = from + (to - from - count * pitch) / 2;
  for (let i = 0; i <= count; i++) holes.push(along === 'across' ? [start + i * pitch, other, radius] : [other, start + i * pitch, radius]);
  return holes;
}

const clamp = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));

// =============================================================================================
// The screen of the CyberPi
// =============================================================================================

/**
 * Paints the screen as the panel beside the stage shows it (../CyberPiPanel.tsx): the printed
 * lines in white, wrapped and scrolled like on the real screen, and the labels where the
 * program put them. A screen with nothing on it is dark; one with words is lit behind them, so
 * that from far away one still sees that it is on (the view from above shows just that).
 */
function paintScreen(ctx: CanvasRenderingContext2D, lines: readonly string[], labels: readonly ScreenLabel[]): void {
  const on = lines.length > 0 || labels.length > 0;
  ctx.save();
  ctx.setTransform(SCREEN_SHARPNESS, 0, 0, SCREEN_SHARPNESS, 0, 0);
  ctx.fillStyle = on ? LOOK.screenOn : LOOK.screenOff;
  ctx.fillRect(0, 0, SCREEN_PIXELS, SCREEN_PIXELS);
  if (on) {
    const rows = wrapScreenLines(lines, SCREEN_COLUMNS).slice(-Math.floor(SCREEN_PIXELS / SCREEN_LINE_HEIGHT));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = LOOK.screenLine;
    ctx.font = `11px ${SCREEN_FONT}`;
    for (let i = 0; i < rows.length; i++) ctx.fillText(rows[i]!, 4, i * SCREEN_LINE_HEIGHT + SCREEN_LINE_HEIGHT / 2);
    ctx.textBaseline = 'top';
    ctx.fillStyle = LOOK.screenLabel;
    for (const label of labels) {
      ctx.font = `${clamp(label.size, 6, 64)}px ${SCREEN_FONT}`;
      ctx.fillText(label.text, label.x, label.y);
    }
  }
  ctx.restore();
}

/** The soft round glow that lies over a lit light. */
function paintGlow(ctx: CanvasRenderingContext2D): void {
  const size = ctx.canvas.width;
  const glow = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
  glow.addColorStop(0.35, 'rgba(255, 255, 255, 0.4)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
}

// =============================================================================================
// The robot
// =============================================================================================

export function createRobotModel(config: RobotConfig, kit: Kit): RobotModel {
  const keep: Keep = { geometries: [], materials: [], textures: [] };
  const root = new Group();
  root.name = 'robot';

  // ------------------------------------------------------------------ materials (one of each)
  const material = <M extends Material>(made: M): M => {
    keep.materials.push(made);
    return made;
  };
  const metal = (color: string, roughness: number, metalness: number) => material(new MeshStandardMaterial({ color, roughness, metalness }));
  const blue = metal(LOOK.blue, 0.36, 0.62);
  const steel = metal(LOOK.steel, 0.28, 0.85);
  const hollow = metal(LOOK.hollow, 0.9, 0);
  const black = metal(LOOK.black, 0.55, 0.05);
  const rubber = metal(LOOK.rubber, 0.92, 0);
  const tread = metal(LOOK.tread, 0.85, 0);
  const hub = metal(LOOK.hub, 0.5, 0.1);
  const hubFloor = metal(LOOK.hubFloor, 0.8, 0);
  const white = metal(LOOK.white, 0.55, 0);
  const board = metal(LOOK.board, 0.6, 0.1);
  const battery = metal(LOOK.battery, 0.5, 0.2);
  const glass = metal(LOOK.glass, 0.3, 0.1);
  const knob = metal(LOOK.knob, 0.5, 0.05);
  const wire = metal(LOOK.mesh, 0.45, 0.7);
  const smoke = material(new MeshStandardMaterial({ color: LOOK.smoke, roughness: 0.12, metalness: 0, transparent: true, opacity: 0.4, depthWrite: false }));
  const glowing = (color: string, strength: number) => {
    const made = material(new MeshStandardMaterial({ color: '#000000', emissive: color, emissiveIntensity: strength, roughness: 0.4 }));
    made.userData.glows = true;
    return made;
  };
  const eyeLight = glowing(LOOK.eyeLight, 1);
  const powerLight = glowing(LOOK.powerLight, 1);
  const sensorEye = SENSOR_EYE.map((color) => glowing(color, 0.9));

  // ------------------------------------------------------------------ the measures
  // (everything the engine knows comes from the config; the rest are the proportions of the real robot)
  const g = config.gripper;
  const front = config.chassisFront;
  const rear = config.chassisRear;
  const top = config.chassisHeight;
  const halfWidth = config.chassisWidth / 2;
  const wheelRadius = config.wheelDiameter / 2;
  // the tyres are inside the box the engine collides with: their outer faces are its sides
  const tyreWidth = clamp(2 * (halfWidth - config.trackWidth / 2), 10, 22);
  const wheelX = Math.min(config.trackWidth / 2, halfWidth - tyreWidth / 2);
  /** half the width of the body, which is narrower than the box: it stands between the wheels */
  const bodyHalf = wheelX - tyreWidth / 2 - 4;
  /** the body: its underside, its deck, and how far it reaches (the sensors and the mast take the rest of the box) */
  const bodyBottom = Math.max(6, wheelRadius - 21);
  const deckTop = wheelRadius + 15.5;
  const deck = deckTop - 1.5;
  const bodyFront = front - 12;
  const bodyRear = -(rear - 2);
  const wall = 2.5;
  /** the CyberPi lies on the case of the shield; its top is just under the top of the box */
  const piTop = top - 1.2;
  const piBottom = piTop - 11;
  const hole = 2.3;
  const pitch = 8;

  // =================================================================== the body
  const body = new Group();
  body.name = 'body';
  root.add(body);
  const b = new Batch(keep);

  /** the side of the body, seen from its right: rear end chamfered, front end raked like a prow */
  const rake = 20;
  const bottomAt = (f: number): number => {
    if (f > bodyFront - rake) return bodyBottom + (14 * (f - (bodyFront - rake))) / rake;
    if (f < bodyRear + 7) return bodyBottom + (9 * (bodyRear + 7 - f)) / 7;
    return bodyBottom;
  };
  /** `short`: this much is left off its rear end (the block inside ends where the rear wall begins) */
  const profile = (mirror: boolean, short = 0): Shape => {
    const s = mirror ? -1 : 1;
    const shape = new Shape();
    shape.moveTo(s * (bodyRear + short), bottomAt(bodyRear + short));
    shape.lineTo(s * (bodyRear + 7), bodyBottom);
    shape.lineTo(s * (bodyFront - rake), bodyBottom);
    shape.lineTo(s * bodyFront, bodyBottom + 14);
    shape.lineTo(s * bodyFront, deck);
    shape.lineTo(s * (bodyRear + short), deck);
    shape.closePath();
    return shape;
  };
  // the block of the body, the dark of its inside behind the holes, and the perforated walls: two sides and the rear
  b.plate(blue, 'side', profile(false, wall), [], 2 * (bodyHalf - wall), -(bodyHalf - wall));
  b.sheet(hollow, 'right', profile(false), bodyHalf - wall + 0.05);
  b.sheet(hollow, 'left', profile(true), -(bodyHalf - wall + 0.05));
  b.sheet(hollow, 'rear', roundedRect(-bodyHalf + wall, bottomAt(bodyRear), bodyHalf - wall, deck, 0), bodyRear + wall - 0.05);
  const rearHoles: Hole[] = [];
  for (const y of [deck - 19, deck - 9]) for (const dot of holeRow(-bodyHalf + 9, bodyHalf - 9, pitch, y, hole, 'across')) rearHoles.push(dot);
  b.plate(blue, 'front', roundedRect(-bodyHalf + wall, bottomAt(bodyRear), bodyHalf - wall, deck, 0), rearHoles, wall, bodyRear + wall);
  const sideHoles: Hole[] = [];
  for (const y of [bodyBottom + 9, deck - 9]) {
    for (let f = bodyFront - pitch; f > bodyRear + 4; f -= pitch) {
      // (no hole behind a wheel, where nobody sees it, and none that would cut the raked edge)
      if (Math.abs(f) < wheelRadius - 1) continue;
      if (y - hole - 2.2 < bottomAt(f - hole) || y - hole - 2.2 < bottomAt(f + hole)) continue;
      sideHoles.push([f, y, hole]);
    }
  }
  b.plate(blue, 'side', profile(false), sideHoles, wall, bodyHalf - wall);
  b.plate(blue, 'side', profile(false), sideHoles, wall, -bodyHalf);

  // the deck: a perforated plate where it shows, in front of the case of the shield
  const shieldFront = Math.min(41, bodyFront - 40);
  const shieldRear = bodyRear + 4;
  const deckHoles: Hole[] = [];
  for (let f = bodyFront - 8; f > shieldFront + 6; f -= pitch) {
    for (let x = -Math.floor((bodyHalf - 7) / pitch) * pitch; x <= bodyHalf - 7; x += pitch) deckHoles.push([x, f, hole]);
  }
  b.plate(blue, 'plan', roundedRect(-bodyHalf, bodyRear, bodyHalf, bodyFront, 4), deckHoles, deckTop - deck, deck);
  b.sheet(hollow, 'up', roundedRect(-bodyHalf + 2, shieldFront, bodyHalf - 2, bodyFront - 2, 0), deck + 0.05);

  // the axle stubs between the body and the wheels
  for (const side of [-1, 1]) b.rod(steel, 'x', 3, side * (bodyHalf - 1), side * (wheelX - tyreWidth / 2 + 2), wheelRadius, 0, 12);

  // the ball caster under the front, and the Quad RGB sensor in front of it
  const quadF = config.quadRgb.forward;
  const casterF = Math.min(quadF - 22, bodyFront - rake - 8);
  const ball = Math.min(6, bodyBottom - 2);
  scratch.makeTranslation(0, ball, -casterF);
  b.add(steel, new SphereGeometry(ball, 18, 12), scratch);
  b.rod(white, 'y', ball + 3.2, ball * 0.9, bodyBottom + 0.5, 0, casterF, 20);
  const probes = config.quadRgb.probeOffsets;
  const quadHalf = Math.min(bodyHalf - 6, Math.max(...probes.map((p) => Math.abs(p))) + 8);
  // (a robot whose config puts the probes beyond its own front has no such sensor to show: nothing leaves the box)
  if (quadF + 5.5 <= front && quadF - 5.5 >= -rear) {
    b.box(board, -quadHalf, quadHalf, 4.5, 7.5, quadF - 5.5, quadF + 5.5);
    b.box(black, -Math.min(12, quadHalf), Math.min(12, quadHalf), 7.5, bottomAt(quadF) + 1, quadF - 4, quadF + 4);
    // (the four windows look down at the mat: each is where the engine's probe is)
    for (const x of probes) b.box(white, x - 2.2, x + 2.2, 4.2, 4.5, quadF - 2.2, quadF + 2.2);
  }

  // the mBot2 Shield: the battery and the board, in a clear smoky case
  const caseHalf = bodyHalf - 3;
  const batteryRear = shieldRear + 9;
  const batteryFront = Math.min(batteryRear + 58, shieldFront - 12);
  b.box(battery, -27, 27, deckTop + 1.5, Math.min(deckTop + 17, piBottom - 12), batteryRear, batteryFront);
  b.box(steel, -27.2, 27.2, deckTop + 6, deckTop + 12, batteryRear + 8, batteryRear + 20);
  b.box(board, -caseHalf + 4, caseHalf - 4, piBottom - 7.5, piBottom - 6, shieldRear + 4, shieldFront - 4);
  // (the sockets of the four servo ports and of the motors, on the board)
  for (let i = 0; i < 4; i++) b.box(white, -caseHalf + 8 + i * 7, -caseHalf + 13 + i * 7, piBottom - 6, piBottom - 2.5, shieldFront - 12, shieldFront - 6);
  for (const side of [-1, 1]) b.box(black, side * (caseHalf - 16), side * (caseHalf - 6), piBottom - 6, piBottom - 2, shieldRear + 8, shieldRear + 18);
  b.slab(smoke, 'plan', roundedRect(-caseHalf + 1.2, shieldRear + 1.2, caseHalf - 1.2, shieldFront - 1.2, 7), piBottom - deckTop, deckTop, 1.2);
  // (the ribs moulded into its long sides, and the thicker rim round its foot: what makes clear plastic show)
  for (const side of [-1, 1]) {
    for (let f = shieldRear + 14; f < shieldFront - 10; f += 15) b.box(smoke, side * (caseHalf - 2.2), side * (caseHalf - 0.6), deckTop + 0.5, piBottom - 2, f, f + 3);
    b.box(smoke, side * (caseHalf - 2.6), side * (caseHalf - 0.4), deckTop + 0.3, deckTop + 4.5, shieldRear + 8, shieldFront - 8);
  }
  // (on its rear: the socket for the cable, the power switch and the small light that says it is on)
  b.box(black, -19, -9, deckTop + 7, deckTop + 11, shieldRear - 0.8, shieldRear + 1);
  b.box(white, 7, 14, deckTop + 6.5, deckTop + 11.5, shieldRear - 1.6, shieldRear + 1);
  b.rod(powerLight, 'f', 1.4, shieldRear - 0.6, shieldRear + 1, 22, deckTop + 9, 10);
  b.into(body);

  // =================================================================== the wheels
  const wheelBatch = new Batch(keep);
  {
    const s = wheelRadius / 32;
    const w = tyreWidth;
    // the tyre: its section, turned round the axle (the lathe turns about Y; the axle is X)
    const section: Vector2[] = [
      [21.5, -w / 2 + 1],
      [27, -w / 2],
      [30, -w / 2 + 0.9],
      [31.3, -w / 2 + 2.6],
      [31.65, -w / 2 + 5],
      [31.65, w / 2 - 5],
      [31.3, w / 2 - 2.6],
      [30, w / 2 - 0.9],
      [27, w / 2],
      [21.5, w / 2 - 1],
    ].map(([radius, along]) => new Vector2(radius! * s, along!));
    scratch.makeRotationZ(-Math.PI / 2);
    wheelBatch.add(rubber, new LatheGeometry(section, 40), scratch);
    // the bars of the tread, about as far apart as the lines the view from above rolls over its wheels:
    // they are what the tyre stands on, and what shows that a wheel turns when it is seen from behind
    const bars = Math.max(8, Math.round((TURN * wheelRadius) / 9));
    for (let i = 0; i < bars; i++) {
      const bar = new BoxGeometry(w - 7, 0.9 * s, 1.8);
      bar.translate(0, wheelRadius - 0.45 * s, 0);
      scratch.makeRotationX((i / bars) * TURN);
      wheelBatch.add(tread, bar, scratch);
    }
    // the rim, and on its outer face the honeycomb of the real wheel
    const rim = 22 * s;
    const faceAt = w / 2 - 3.6;
    wheelBatch.rod(hubFloor, 'x', rim, -w / 2 + 1.5, faceAt, 0, 0, 32);
    const cell = 4.7 * s;
    const face = new Shape();
    face.absarc(0, 0, rim, 0, TURN, false);
    const reach = Math.ceil(rim / cell) + 1;
    for (let q = -reach; q <= reach; q++) {
      for (let r = -reach; r <= reach; r++) {
        const cx = cell * (q + r / 2);
        const cy = cell * r * (Math.sqrt(3) / 2);
        const far = Math.hypot(cx, cy);
        if (far < 6 * s || far > rim - 3.2 * s) continue;
        const comb = new Path();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * TURN + Math.PI / 6;
          const px = cx + Math.cos(a) * cell * 0.44;
          const py = cy + Math.sin(a) * cell * 0.44;
          if (k === 0) comb.moveTo(px, py);
          else comb.lineTo(px, py);
        }
        comb.closePath();
        face.holes.push(comb);
      }
    }
    wheelBatch.plate(hub, 'side', face, [], 1.6, faceAt, 32);
    wheelBatch.rod(hub, 'x', 4.4 * s, faceAt, w / 2 - 0.9, 0, 0, 16);
    wheelBatch.rod(steel, 'x', 1.9 * s, w / 2 - 0.9, w / 2 - 0.3, 0, 0, 10);
    // (one small moulded mark on the rim: with it a turning wheel is seen to turn)
    wheelBatch.box(knob, faceAt + 1.6, faceAt + 2, rim - 2.6 * s, rim - 0.9 * s, -1.6, 1.6);
  }
  const wheelRight = new Group();
  wheelRight.name = 'wheel-right';
  wheelRight.position.set(wheelX, wheelRadius, 0);
  const rightMeshes = wheelBatch.into(wheelRight);
  const wheelLeft = new Group();
  wheelLeft.name = 'wheel-left';
  wheelLeft.position.set(-wheelX, wheelRadius, 0);
  // (the same wheel, turned half round so that its honeycomb looks outwards)
  const turned = new Group();
  turned.rotation.y = Math.PI;
  for (const mesh of rightMeshes) turned.add(mesh.clone());
  wheelLeft.add(turned);
  root.add(wheelLeft, wheelRight);

  // =================================================================== the CyberPi
  const pi = new Group();
  pi.name = 'cyberpi';
  /** the middle of the CyberPi is this far ahead of the axle (where the view from above draws it) */
  const piForward = 7;
  const piHalfWidth = Math.min(38, caseHalf - 2);
  const piHalfLength = 23;
  pi.position.set(0, piBottom, -piForward);
  body.add(pi);
  const piHeight = piTop - piBottom;
  const p = new Batch(keep);
  p.slab(black, 'plan', roundedRect(-piHalfWidth + 1, -piHalfLength + 1, piHalfWidth - 1, piHalfLength - 1, 6), piHeight, 0, 1);
  // the glass over the screen; the joystick on the left, buttons A and B on the right (seen from behind the robot)
  const screenSize = 26;
  const screenForward = 4;
  p.box(glass, -screenSize / 2 - 2, screenSize / 2 + 2, piHeight, piHeight + 0.35, screenForward - screenSize / 2 - 2, screenForward + screenSize / 2 + 2);
  const knobX = piHalfWidth * 0.71;
  p.rod(black, 'y', 5.4, piHeight, piHeight + 0.5, -knobX, 3, 18);
  p.rod(knob, 'y', 3.6, piHeight, top - piBottom - 0.15, -knobX, 3, 18, 3);
  p.rod(knob, 'y', 3.1, piHeight, piHeight + 0.8, knobX, 9, 16);
  p.rod(knob, 'y', 3.1, piHeight, piHeight + 0.8, knobX, -2, 16);
  p.into(pi);

  // the screen: a picture where the kit can make one, otherwise a pane that is dark or lit
  let screenTexture = kit.picture(SCREEN_PIXELS * SCREEN_SHARPNESS, SCREEN_PIXELS * SCREEN_SHARPNESS, (ctx) => paintScreen(ctx, [], []));
  if (screenTexture) keep.textures.push(screenTexture);
  // (it shines by itself: its colours are the picture's, whatever the lamps of the stage do)
  const screenMaterial = material(new MeshBasicMaterial(screenTexture ? { map: screenTexture } : { color: LOOK.screenOff }));
  const screenGeometry = new PlaneGeometry(screenSize, screenSize);
  keep.geometries.push(screenGeometry);
  const screen = new Mesh(screenGeometry, screenMaterial);
  screen.name = 'screen';
  // (flat on the CyberPi, the top of the picture towards the front: read from behind the robot, as on the real one)
  screen.rotation.x = -Math.PI / 2;
  screen.position.set(0, piHeight + 0.4, -screenForward);
  pi.add(screen);

  // the strip of five lights, behind the screen
  const glowTexture = kit.picture(64, 64, paintGlow);
  if (glowTexture) keep.textures.push(glowTexture);
  const ledGeometry = new BoxGeometry(6.4, 0.9, 3.4);
  const haloGeometry = new PlaneGeometry(17, 13);
  keep.geometries.push(ledGeometry, haloGeometry);
  const ledPitch = Math.min(9.5, (2 * piHalfWidth - 16) / 5);
  const leds: { lamp: MeshStandardMaterial; halo: Mesh | null; haloMaterial: MeshBasicMaterial | null; r: number; g: number; b: number }[] = [];
  for (let i = 0; i < 5; i++) {
    const lamp = material(new MeshStandardMaterial({ color: LOOK.ledOff, roughness: 0.35, emissive: '#000000' }));
    lamp.userData.glows = true;
    const led = new Mesh(ledGeometry, lamp);
    led.name = `led-${i}`;
    led.position.set((i - 2) * ledPitch, piHeight + 0.45, piHalfLength - 7);
    pi.add(led);
    let halo: Mesh | null = null;
    let haloMaterial: MeshBasicMaterial | null = null;
    if (glowTexture) {
      haloMaterial = material(new MeshBasicMaterial({ map: glowTexture, transparent: true, blending: AdditiveBlending, depthWrite: false, opacity: 0.85 }));
      halo = new Mesh(haloGeometry, haloMaterial);
      halo.rotation.x = -Math.PI / 2;
      halo.position.set(led.position.x, piHeight + 1.1, led.position.z);
      halo.visible = false;
      halo.renderOrder = 2;
      pi.add(halo);
    }
    leds.push({ lamp, halo, haloMaterial, r: 0, g: 0, b: 0 });
  }

  // =================================================================== the ultrasonic sensor
  const sonar = new Group();
  sonar.name = 'ultrasonic';
  // (its origin is where the simulated beam starts: on the front face, at the height of the beam)
  sonar.position.set(0, config.ultrasonic.height, -config.ultrasonic.forward);
  body.add(sonar);
  /** how far the sensor's front is ahead of the front of the body (so its parts are given from the beam's start backwards) */
  const sonarDepth = config.ultrasonic.forward - bodyFront;
  {
    const u = new Batch(keep);
    const eyeRadius = Math.min(9.3, config.ultrasonic.height - 3);
    const eyeX = Math.min(18.5, bodyHalf - 8 - eyeRadius - 3.2);
    const barHalf = eyeX + eyeRadius + 3.2;
    const barHigh = eyeRadius + 2.2;
    const eyeDeep = Math.min(5, sonarDepth * 0.42);
    // the bar: it sits in the front of the body and stands out of it
    u.slab(black, 'front', roundedRect(-barHalf + 0.8, -barHigh + 0.8, barHalf - 0.8, barHigh - 0.8, 6), sonarDepth - eyeDeep + 5, -eyeDeep, 0.8);
    for (const side of [-1, 1]) {
      // each eye: a black tube that ends where the beam starts, wire mesh inside it, and the ring of blue light around it
      // (the tube is turned on the lathe: its inner wall down to the mesh, its rim, its outer wall back to the bar)
      const tube = [new Vector2(eyeRadius - 1.3, eyeDeep * 0.45), new Vector2(eyeRadius - 1.3, 0), new Vector2(eyeRadius, 0), new Vector2(eyeRadius, eyeDeep)];
      scratch.makeRotationX(Math.PI / 2).setPosition(side * eyeX, 0, 0);
      u.add(black, new LatheGeometry(tube, 28), scratch);
      scratch.makeRotationY(Math.PI).setPosition(side * eyeX, 0, eyeDeep * 0.45);
      u.add(wire, new CircleGeometry(eyeRadius - 1.3, 24), scratch);
      scratch.makeRotationY(Math.PI).setPosition(side * eyeX, 0, eyeDeep * 0.45 - 0.1);
      u.add(glass, new CircleGeometry(eyeRadius * 0.3, 16), scratch);
      scratch.makeTranslation(side * eyeX, 0, eyeDeep - 0.1);
      u.add(eyeLight, new TorusGeometry(eyeRadius + 1.1, 0.75, 6, 32), scratch);
    }
    u.into(sonar);
  }

  // =================================================================== a colour sensor fixed to the front, and the fan
  const colourSensor = config.frontColorSensor;
  const fanConfig = config.fan && config.fan.enabled ? config.fan : null;
  /** the three-coloured eye of a colour sensor, looking forward from (x 0, y, f) */
  const sensorEyeAt = (batch: Batch, y: number, f: number): void => {
    for (let part = 0; part < 3; part++) {
      scratch.makeRotationY(Math.PI).setPosition(0, y, -f);
      // (the fan of three colours starts at the top, as in the view from above)
      batch.add(sensorEye[part]!, new CircleGeometry(3.6, 8, Math.PI / 2 + (part * TURN) / 3, TURN / 3), scratch);
    }
  };
  const fanRadius = fanConfig ? Math.min(15.5, (top - deckTop) / 2 - 5) : 0;
  const fanY = top - fanRadius - 0.5;
  if (!g.enabled && ((colourSensor.enabled && colourSensor.mount) || fanConfig)) {
    const f = new Batch(keep);
    const mount = colourSensor.enabled ? colourSensor.mount : undefined;
    // one upright plate on the front of the deck carries both
    const plateTop = fanConfig ? fanY + fanRadius - 2 : (mount?.height ?? deckTop) + 9;
    const plateHalf = fanConfig ? fanRadius + 1.5 : 11;
    f.slab(blue, 'front', roundedRect(-plateHalf + 0.5, deckTop - 0.5, plateHalf - 0.5, plateTop - 0.5, 4), 2.5, bodyFront, 0.5);
    if (mount) {
      // (its face is where the engine has the sensor look out)
      // (with a fan above it, it is clipped to the front of the guard, clear of the blades behind)
      f.box(white, -6.5, 6.5, mount.height - 6.5, mount.height + 4.5, fanConfig ? mount.forward - 5.5 : bodyFront, mount.forward - 0.12);
      if (fanConfig) f.box(white, -2, 2, deckTop, mount.height - 6.5, mount.forward - 5.5, mount.forward - 3.5);
      sensorEyeAt(f, mount.height, mount.forward - 0.06);
    }
    const holder = new Group();
    holder.name = 'front-parts';
    body.add(holder);
    f.into(holder);
  }

  let fanBlades: Group | null = null;
  let fanAir: Mesh | null = null;
  let guardMaterial: MeshStandardMaterial | null = null;
  let bladeMaterial: MeshStandardMaterial | null = null;
  if (fanConfig) {
    const fan = new Group();
    fan.name = 'fan';
    // (its origin: the middle of the guard's front, where the air leaves)
    fan.position.set(0, fanY, -fanConfig.forward);
    body.add(fan);
    guardMaterial = material(new MeshStandardMaterial({ color: LOOK.guard, roughness: 0.45, metalness: 0.3, emissive: LOOK.guardOn, emissiveIntensity: 0 }));
    bladeMaterial = material(new MeshStandardMaterial({ color: LOOK.blade, roughness: 0.5, metalness: 0.1 }));
    const deep = Math.min(12, fanConfig.forward - bodyFront);
    const ring = fanRadius - 1.1;
    const n = new Batch(keep);
    // the guard: a ring in front, a ring behind, bars between them and spokes over the front
    for (const z of [1.1, deep - 1.1]) {
      scratch.makeTranslation(0, 0, z);
      n.add(guardMaterial, new TorusGeometry(ring, 1.1, 6, 32), scratch);
    }
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TURN;
      n.rod(guardMaterial, 'f', 0.7, -deep + 1.1, -1.1, Math.cos(a) * ring, Math.sin(a) * ring, 6);
    }
    scratch.makeTranslation(0, 0, 1.1);
    n.add(guardMaterial, new TorusGeometry(ring * 0.55, 0.6, 5, 24), scratch);
    for (let i = 0; i < 6; i++) {
      scratch.makeRotationZ((i / 6) * TURN).setPosition(0, 0, 1.1);
      const spoke = new BoxGeometry(ring - 2.6, 1, 1);
      spoke.translate((ring + 2.6) / 2, 0, 0);
      n.add(guardMaterial, spoke, scratch);
    }
    n.rod(guardMaterial, 'f', 3, -1.8, 0, 0, 0, 12);
    // the motor behind it, through the plate
    n.rod(steel, 'f', 6, -deep - 16, -deep + 2, 0, 0, 16);
    n.into(fan);

    fanBlades = new Group();
    fanBlades.name = 'fan-blades';
    // (the blades turn at the back of the guard)
    fanBlades.position.z = deep - 3.4;
    const blades = new Batch(keep);
    const sweep = ring - 2.2;
    for (let i = 0; i < 3; i++) {
      // each blade: a thin oval paddle, twisted like a propeller's
      const blade = new CylinderGeometry(sweep * 0.3, sweep * 0.3, 0.9, 14);
      scratch.makeRotationX(Math.PI / 2);
      blade.applyMatrix4(scratch);
      blade.scale(1.42, 0.62, 1);
      blade.rotateX(28 * DEG);
      blade.translate(sweep * 0.56, 0, 0);
      scratch.makeRotationZ((i / 3) * TURN);
      blades.add(bladeMaterial, blade, scratch);
    }
    blades.rod(white, 'f', sweep * 0.2, -2.2, 2.2, 0, 0, 12);
    blades.into(fanBlades);
    fanBlades.rotation.z = 0.5;
    fan.add(fanBlades);

    // while it blows the blades are a blur: a light disc over them
    const airGeometry = new CircleGeometry(sweep, 28);
    keep.geometries.push(airGeometry);
    fanAir = new Mesh(airGeometry, material(new MeshBasicMaterial({ color: LOOK.air, transparent: true, opacity: 0.3, depthWrite: false, side: DoubleSide })));
    fanAir.position.z = deep - 5.8;
    fanAir.visible = false;
    fan.add(fanAir);
  }

  // =================================================================== the gripper
  let arm: Group | null = null;
  let fingerLeft: Group | null = null;
  let fingerRight: Group | null = null;
  let sliderLeft: Group | null = null;
  let sliderRight: Group | null = null;
  let lever: Group | null = null;
  let liftRod: Group | null = null;
  let clawHorn: Group | null = null;
  /** the lift: where the lever turns, how long it is, how far it swings, and where the rod holds the carriage */
  const lift = { pivotY: 0, pivotF: 0, radius: 0, half: 0, pinF: 0, pinUp: 0, rodLength: 1, sense: 1 };
  const fingerRear = g.gripForward - g.fingerLength / 2;
  /**
   * A claw that no servo moves (two fixed sticks, or an arm and a claw whose two ends are the same
   * place): then there is no mast, no lever and no servo to show - only what holds the fingers.
   */
  const moves = g.enabled && g.fixedSticks !== true && (g.liftUpHeight !== g.liftDownHeight || g.clawOpenGap !== g.clawClosedGap);

  if (g.enabled && !moves) {
    const gripper = new Group();
    gripper.name = 'gripper';
    root.add(gripper);
    arm = new Group();
    arm.name = 'arm';
    gripper.add(arm);
    const L = g.fingerLength;
    const H = g.fingerHeight;
    const T = g.fingerThickness;
    const reach = Math.max(g.clawOpenGap, g.clawClosedGap) / 2 + T;
    // the beam that carries them: across the front of the robot, inside the box wherever the fingers leave it room
    const a = new Batch(keep);
    const beamFront = Math.min(front, fingerRear);
    const beamRear = Math.min(bodyFront, beamFront - 6);
    a.box(blue, -Math.min(reach, halfWidth), Math.min(reach, halfWidth), 2, H - 2, beamRear, beamFront);
    a.into(arm);
    const stick = new Batch(keep);
    const tip = Math.min(3, H / 4);
    stick.plate(blue, 'side', roundedRect(-L / 2, -H / 2, L / 2, H / 2, tip), [], T, -T / 2);
    fingerRight = new Group();
    fingerRight.name = 'finger-right';
    const sticks = stick.into(fingerRight);
    fingerLeft = new Group();
    fingerLeft.name = 'finger-left';
    for (const mesh of sticks) fingerLeft.add(mesh.clone());
    for (const finger of [fingerLeft, fingerRight]) {
      finger.position.set(0, H / 2, -g.gripForward);
      arm.add(finger);
    }
  }

  if (moves) {
    const gripper = new Group();
    gripper.name = 'gripper';
    root.add(gripper);
    const still = new Batch(keep);
    const beam = 8;
    const mastOuter = bodyHalf;
    const mastInner = bodyHalf - beam;
    const lowest = Math.min(g.liftDownHeight, g.liftUpHeight);
    const highest = Math.max(g.liftDownHeight, g.liftUpHeight);
    const mastBottom = Math.max(3, lowest - 1);
    const mastTop = highest + g.fingerHeight + 12;

    // ---- the mast: two upright beams on the front of the body (inside the box), and the beam that joins their tops
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? -mastOuter : mastInner;
      still.plate(blue, 'front', roundedRect(x0, mastBottom, x0 + beam, mastTop, 1.5), holeRow(mastBottom + 5, mastTop - 5, pitch, x0 + beam / 2, 2, 'up'), front - bodyFront, front);
    }
    still.plate(blue, 'front', roundedRect(-mastInner, mastTop - beam, mastInner, mastTop, 0), holeRow(-mastInner + 5, mastInner - 5, pitch, mastTop - beam / 2, 2, 'across'), beam, front);

    // ---- the lift: where its parts are
    const sweep = clamp(Math.abs(g.liftUpAngle - g.liftDownAngle), 20, 170) * DEG;
    const travel = highest - lowest;
    lift.half = sweep / 2;
    // (a lever this long, swung by the servo's own angle, moves its tip just as far up as the arm travels)
    lift.radius = clamp(travel / (2 * Math.sin(sweep / 2)), 18, 64);
    lift.sense = g.liftUpAngle >= g.liftDownAngle ? 1 : -1;
    lift.pinF = front - (front - bodyFront) / 2;
    lift.pinUp = g.fingerHeight / 2 + 1;
    // (the lever turns this far behind the rod's pin: then the rod hangs as far forward at the ends of the travel as backward in its middle)
    lift.pivotF = lift.pinF - (lift.radius * (1 + Math.cos(sweep / 2))) / 2;
    const pinMiddle = (lowest + highest) / 2 + lift.pinUp;
    lift.pivotY = Math.min(top - 9, pinMiddle + 30);
    const rodRise = lift.pivotY - pinMiddle;
    lift.rodLength = Math.hypot(rodRise, lift.pinF - lift.pivotF - lift.radius);

    // ---- the frame that carries the lift servo: a beam from each upright back over the deck, and a post under its end
    const shelfTop = lift.pivotY - 6;
    const frameRear = lift.pivotF - 12;
    for (const side of [-1, 1]) {
      const x0 = side < 0 ? -mastOuter : mastInner;
      still.plate(blue, 'side', roundedRect(frameRear, shelfTop - beam, bodyFront, shelfTop, 0), holeRow(frameRear + 4, bodyFront - 4, pitch, shelfTop - beam / 2, 2, 'across'), beam, x0);
      still.plate(blue, 'side', roundedRect(frameRear, deckTop, frameRear + beam, shelfTop - beam, 0), holeRow(deckTop + 4, shelfTop - beam - 4, pitch, frameRear + beam / 2, 2, 'up'), beam, x0);
    }
    // the lift servo, on the left: its body lies on the beam, its shaft points out of the robot
    const servoOut = -(mastOuter + 1.5);
    still.box(black, servoOut, servoOut + 24, shelfTop, shelfTop + 12, lift.pivotF - 12, lift.pivotF + 12);
    still.box(black, servoOut + 5, servoOut + 7, shelfTop, shelfTop + 12, lift.pivotF - 15, lift.pivotF + 16.5);
    still.rod(black, 'x', 5.5, servoOut - 1, servoOut, lift.pivotY, lift.pivotF, 16);
    still.into(gripper);

    // ---- the lever on the servo's horn (it turns with the servo), and the rod that hangs from its tip
    const leverIn = servoOut - 3;
    lever = new Group();
    lever.name = 'lift-lever';
    lever.position.set(0, lift.pivotY, -lift.pivotF);
    gripper.add(lever);
    const l = new Batch(keep);
    l.rod(white, 'x', 7.5, leverIn, servoOut - 1, 0, 0, 20);
    l.plate(blue, 'side', roundedBar(lift.radius, 4.5), holeRow(pitch, lift.radius - pitch, pitch, 0, 2, 'across'), 4, leverIn - 4);
    l.rod(steel, 'x', 2.2, leverIn - 5, leverIn - 4, 0, 0, 10);
    l.rod(steel, 'x', 1.7, leverIn - 8.2, leverIn, 0, lift.radius, 10);
    l.into(lever);
    const rodOut = leverIn - 4.8;
    liftRod = new Group();
    liftRod.name = 'lift-rod';
    gripper.add(liftRod);
    const r = new Batch(keep);
    r.plate(steel, 'side', roundedBar(lift.rodLength, 2.8), [], 2.4, rodOut - 2.4);
    r.into(liftRod);

    // ---- the carriage that slides on the mast: this is what rises (the engine lifts it straight up)
    arm = new Group();
    arm.name = 'arm';
    gripper.add(arm);
    const a = new Batch(keep);
    const railRear = front + 0.5;
    const railDeep = clamp(fingerRear - 3.5 - railRear, 2, beam);
    const railFront = railRear + railDeep;
    const railLow = g.fingerHeight / 2 - 4;
    const railHalf = mastOuter + 2;
    // the rail the fingers slide on, with the holes of a Makeblock beam
    a.plate(blue, 'front', roundedRect(-railHalf, railLow, railHalf, railLow + beam, 1.5), holeRow(-railHalf + 5, railHalf - 5, pitch, railLow + beam / 2, 2, 'across'), railDeep, railFront);
    // the two shoes that hold it on the uprights, and the pin on the left one that the rod pulls on
    for (const side of [-1, 1]) {
      for (const x of [mastInner - 2, mastOuter]) a.box(black, side * x, side * (x + 2), 1, g.fingerHeight + 1, bodyFront + 0.3, railRear);
    }
    a.rod(steel, 'x', 1.7, rodOut - 3.4, -mastOuter - 2, lift.pinUp, lift.pinF, 10);
    // the claw servo, on the right, beside the body: it rides up and down with the carriage
    // (it stands upright, its shaft and horn on top; its front ear is bolted to the end of the rail)
    const clawIn = mastOuter + 2.5;
    const clawRear = railRear - 27.5;
    const clawShaft = clawRear + 17;
    a.box(black, clawIn, clawIn + 12, 1, 22, clawRear, clawRear + 23);
    a.box(black, clawIn, clawIn + 12, 15, 17, clawRear - 4.5, railRear);
    a.rod(black, 'y', 4.6, 22, 23.2, clawIn + 6, clawShaft, 14);
    // the colour sensor at the claw: on the rail, its eye where the fingers begin (where the engine has it look out)
    if (colourSensor.enabled && !colourSensor.mount) {
      a.box(white, -6.5, 6.5, g.fingerHeight / 2 - 5.5, g.fingerHeight / 2 + 5.5, railFront, fingerRear - 0.12);
      sensorEyeAt(a, g.fingerHeight / 2, fingerRear - 0.06);
    }
    a.into(arm);

    clawHorn = new Group();
    clawHorn.name = 'claw-horn';
    clawHorn.position.set(clawIn + 6, 23.2, -clawShaft);
    arm.add(clawHorn);
    const h = new Batch(keep);
    h.rod(white, 'y', 3.4, 0, 1.6, 0, 0, 14);
    h.box(white, -2.1, 2.1, 0, 1.6, -8.5, 8.5);
    h.rod(steel, 'y', 1.5, 1.6, 2.2, 0, 0, 8);
    h.into(clawHorn);

    // ---- the fingers: exactly the engine's two boxes, as perforated plates; behind each the block that slides on the rail
    const fingerBatch = new Batch(keep);
    const L = g.fingerLength;
    const H = g.fingerHeight;
    const T = g.fingerThickness;
    // Each is a channel of bent sheet: a perforated web on the gripping side and a flange above
    // and below, which together fill the engine's box (length x thickness x height) exactly.
    // (Drawn in (f, y) about the middle of the finger, the same at both ends: the left finger
    // is the right one turned half round.)
    const fingerHoles: Hole[] = [];
    const holeRadius = Math.min(2.6, H / 8, L / 14);
    const rows = H >= 14 ? [-H / 4, H / 4] : [0];
    for (const y of rows) for (const dot of holeRow(-L / 2 + 5.5, L / 2 - 5.5, pitch, y, holeRadius, 'across')) fingerHoles.push(dot);
    const tip = Math.min(3, H / 4);
    const web = Math.min(2.6, T / 2);
    const flange = Math.min(2.2, H / 6);
    fingerBatch.plate(blue, 'side', roundedRect(-L / 2, -H / 2, L / 2, H / 2, tip), fingerHoles, web, -T / 2);
    for (const side of [-1, 1]) fingerBatch.box(blue, -T / 2 + web, T / 2, side * (H / 2 - flange), side * (H / 2), -L / 2 + tip, L / 2 - tip);
    fingerRight = new Group();
    fingerRight.name = 'finger-right';
    const plates = fingerBatch.into(fingerRight);
    fingerLeft = new Group();
    fingerLeft.name = 'finger-left';
    for (const mesh of plates) {
      const mirrored = mesh.clone();
      mirrored.rotation.y = Math.PI;
      fingerLeft.add(mirrored);
    }
    const sliderBatch = new Batch(keep);
    sliderBatch.box(black, -T / 2, T / 2, -H / 2 + 3, H / 2 - 3, railRear - g.gripForward - 0.2, -L / 2);
    for (const finger of [fingerLeft, fingerRight]) {
      finger.position.set(0, H / 2, -g.gripForward);
      arm.add(finger);
    }
    // (the block is not part of the finger's box: it is beside the named plate, in a group of its own)
    sliderRight = new Group();
    sliderRight.name = 'slider-right';
    const blocks = sliderBatch.into(sliderRight);
    sliderLeft = new Group();
    sliderLeft.name = 'slider-left';
    for (const mesh of blocks) sliderLeft.add(mesh.clone());
    for (const slider of [sliderLeft, sliderRight]) {
      slider.position.set(0, H / 2, -g.gripForward);
      arm.add(slider);
    }
  }

  // ------------------------------------------------------------------ what update() last showed
  let screenLines: string[] = [];
  let screenLabels: ScreenLabel[] = [];
  let fanWasOn = false;

  /** true when the screen holds other words than the picture shows */
  const screenChanged = (lines: readonly string[], labels: readonly ScreenLabel[]): boolean => {
    if (lines.length !== screenLines.length || labels.length !== screenLabels.length) return true;
    for (let i = 0; i < lines.length; i++) if (lines[i] !== screenLines[i]) return true;
    for (let i = 0; i < labels.length; i++) {
      const now = labels[i]!;
      const was = screenLabels[i]!;
      if (now.text !== was.text || now.x !== was.x || now.y !== was.y || now.size !== was.size) return true;
    }
    return false;
  };

  const showScreen = (lines: readonly string[], labels: readonly ScreenLabel[]): void => {
    screenLines = lines.slice();
    screenLabels = labels.map((label) => ({ ...label }));
    if (!screenTexture) {
      // (no picture to paint on: the pane is lit or dark)
      screenMaterial.color.set(lines.length > 0 || labels.length > 0 ? LOOK.screenOn : LOOK.screenOff);
      return;
    }
    // the picture is a canvas: it is painted over, not made anew
    const canvas = screenTexture.image as { getContext?: (kind: '2d') => CanvasRenderingContext2D | null } | null;
    const ctx = canvas && typeof canvas.getContext === 'function' ? canvas.getContext('2d') : null;
    if (ctx) {
      paintScreen(ctx, lines, labels);
      screenTexture.needsUpdate = true;
      return;
    }
    // (a kit whose picture cannot be painted over: a new picture takes its place)
    const fresh = kit.picture(SCREEN_PIXELS * SCREEN_SHARPNESS, SCREEN_PIXELS * SCREEN_SHARPNESS, (again) => paintScreen(again, lines, labels));
    if (!fresh) return;
    keep.textures[keep.textures.indexOf(screenTexture)] = fresh;
    screenTexture.dispose();
    screenTexture = fresh;
    screenMaterial.map = fresh;
  };

  /** Puts the arm, the fingers, the lever with its rod and the horn of the claw servo where these numbers have them. */
  const placeGripper = (height: number, gap: number, liftAngle: number, clawAngle: number): void => {
    if (!arm || !fingerLeft || !fingerRight) return;
    const aside = gap / 2 + g.fingerThickness / 2;
    arm.position.y = height;
    fingerLeft.position.x = -aside;
    fingerRight.position.x = aside;
    // (a claw that never moves has none of the rest)
    if (!sliderLeft || !sliderRight || !lever || !liftRod || !clawHorn) return;
    sliderLeft.position.x = -aside;
    sliderRight.position.x = aside;
    // the lever turns with the lift servo, from as far below level as it ends above it
    const turned = clamp(lift.sense * (liftAngle - g.liftDownAngle) * DEG, 0, 2 * lift.half);
    const angle = (g.liftUpHeight >= g.liftDownHeight ? 1 : -1) * (turned - lift.half);
    lever.rotation.x = angle;
    // the rod: from the pin at the lever's tip to the pin on the carriage
    const tipY = lift.pivotY + lift.radius * Math.sin(angle);
    const tipF = lift.pivotF + lift.radius * Math.cos(angle);
    const dy = height + lift.pinUp - tipY;
    const df = lift.pinF - tipF;
    liftRod.position.set(0, tipY, -tipF);
    liftRod.rotation.x = Math.atan2(dy, df);
    liftRod.scale.z = Math.hypot(dy, df) / lift.rodLength;
    clawHorn.rotation.y = -(clawAngle - g.clawOpenAngle) * DEG;
  };

  const update = (robot: RobotState, seconds: number): void => {
    // a wheel that rolls the robot forward turns its top towards the front (-Z)
    wheelLeft.rotation.x = -robot.left.angleDeg * DEG;
    wheelRight.rotation.x = -robot.right.angleDeg * DEG;
    if (arm) placeGripper(robot.gripper.height, robot.gripper.gap, robot.servos[g.liftServo].angle, robot.servos[g.clawServo].angle);

    for (let i = 0; i < leds.length; i++) {
      const led = leds[i]!;
      const colour = robot.leds[i];
      const r = colour ? colour.r : 0;
      const gr = colour ? colour.g : 0;
      const bl = colour ? colour.b : 0;
      if (r === led.r && gr === led.g && bl === led.b) continue;
      led.r = r;
      led.g = gr;
      led.b = bl;
      const lit = r + gr + bl > LED_LIT_FROM;
      if (lit) led.lamp.emissive.setRGB(r / 255, gr / 255, bl / 255, SRGBColorSpace);
      else led.lamp.emissive.setRGB(0, 0, 0);
      led.lamp.color.set(lit ? '#000000' : LOOK.ledOff);
      if (led.halo && led.haloMaterial) {
        led.halo.visible = lit;
        if (lit) led.haloMaterial.color.setRGB(r / 255, gr / 255, bl / 255, SRGBColorSpace);
      }
    }

    if (screenChanged(robot.screen.lines, robot.screen.labels)) showScreen(robot.screen.lines, robot.screen.labels);

    if (fanBlades && fanAir && guardMaterial && bladeMaterial) {
      const blowing = robot.fanOn === true;
      if (blowing) fanBlades.rotation.z = ((seconds / FAN_TURN_SECONDS) % 1) * TURN;
      if (blowing !== fanWasOn) {
        fanWasOn = blowing;
        fanAir.visible = blowing;
        guardMaterial.emissiveIntensity = blowing ? 0.55 : 0;
        bladeMaterial.color.set(blowing ? LOOK.bladeOn : LOOK.blade);
      }
    }
  };

  // (until the first update: the arm down and the claw open, as at the start of a match)
  placeGripper(g.liftDownHeight, g.clawOpenGap, g.liftDownAngle, g.clawOpenAngle);

  const dispose = (): void => {
    for (const geometry of keep.geometries) geometry.dispose();
    for (const made of keep.materials) made.dispose();
    for (const texture of keep.textures) texture.dispose();
    keep.geometries.length = 0;
    keep.materials.length = 0;
    keep.textures.length = 0;
    root.clear();
  };

  return { root, update, dispose };
}
