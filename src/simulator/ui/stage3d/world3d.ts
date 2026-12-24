/**
 * The 3D stage itself: the table, the mat, the light, and the three parts that stand on them -
 * the robot (./robot-model.ts), the game elements (./things-model.ts) and the marks of the
 * switches under the mat (./marks-model.ts) - seen through the camera of ./camera.ts and painted
 * with three.js.
 *
 * It shows the match the simulator plays and changes nothing in it: every frame it reads the same
 * `world` the view from above reads. It makes its own canvas inside the holder it is given, so
 * that it can let go of the graphics card completely when it is closed (Stage3DLayer.tsx opens
 * and closes it, and is the only file that imports this one - with import(), so that three.js is
 * fetched only by a student who looks at the 3D view).
 *
 * A frame is painted only when there is something new to see: the simulation changed, the screen
 * asked for it, the camera is still on its way, or the size of the stage changed. An idle stage
 * costs nothing.
 *
 * Slow devices: the stage watches how long its frames take while a match runs. When they take
 * too long (on average over a second or so - or a few frames in a row that each take a quarter
 * of a second) it steps down through QUALITY below: fewer pixels and smaller shadows, then no
 * shadows, then fewer pixels still. It never goes back up while this stage lives, so the picture
 * does not flicker between two looks; a new stage (after the view from above, or after the simple
 * picture) starts at the best look again.
 */
import {
  BoxGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  HemisphereLight,
  LinearMipmapLinearFilter,
  Mesh,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  WebGLRenderer,
  type Texture,
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { TABLE_MARGIN } from '../../core/engine';
import type { Vec2 } from '../../core/geometry';
import type { Pose, RobotConfig, ZoneOverlay } from '../../core/types';
import { paintMatVector, TABLE_COLOR, type StageOptions } from '../render';
import type { Trail } from '../trail';
import {
  CAMERA_MODES,
  cameraMoving,
  dragged,
  eased,
  floorAt,
  lookingAs,
  pixelOf,
  pointerOnRobot,
  startOf,
  turned,
  viewOf,
  type Covered,
  zoomed,
  ZOOM_STEP,
  type CameraMode,
  type CameraState,
  type ViewNow,
} from './camera';
import type { Kit, MarksModel, RobotModel, Sim3D, ThingsModel } from './contract';
import { createMarksModel } from './marks-model';
import { bucketPiece, disposePieces, personPiece } from './pieces';
import { createRobotModel } from './robot-model';
import { turnOf } from './space';
import { createThingsModel } from './things-model';

/** What the stage shows in one frame: what the view from above is given too. */
export interface FrameInput {
  sim: Sim3D;
  options: StageOptions;
  overlays: readonly ZoneOverlay[];
  trail: Trail;
  placing: boolean;
  ghost: Pose | null;
  /** how much of the table round the mat the whole-mat camera keeps in the picture (mm) */
  margin: number;
}

export interface World3DOptions {
  /** where the camera stands at first */
  mode: CameraMode;
  /** the system asks for less motion: the camera goes to its place at once instead of gliding there */
  reducedMotion: boolean;
  /** the graphics card took the picture away (the stage does not wait for it to come back: Stage3DLayer offers the student a new one) */
  onLost: () => void;
}

// ---- the look of the room

/** What is seen beyond the table: a dark room, so that the lit table stands out. */
const ROOM_COLOR = '#131a2e';
/** The low rim round the table, where the robot is stopped (the engine's table wall): a little lighter than the table. */
const RIM_COLOR = '#3a4a70';
/** How high and how thick that rim is (mm): low enough to hide nothing. */
const RIM_HEIGHT = 10;
const RIM_THICKNESS = 12;
/** How thick the table is drawn (mm). */
const TABLE_THICKNESS = 26;
/** The mat lies this far above the table top (mm), so that the two never flicker into each other. */
const MAT_LIFT = 0.6;

// ---- the light
/** Light from everywhere (the sky of the room, and what the floor throws back) ... */
const SKY_LIGHT = 0.95;
/** ... and one lamp that throws the shadows, from the upper left of the mat towards the viewer. */
const LAMP_LIGHT = 2.1;
/** How much of the room is mirrored in shiny parts (the metal of the robot). */
const ROOM_SHINE = 0.35;

// ---- slow devices
/**
 * The looks the stage steps down through, best first: the most device pixels painted for one
 * pixel of the page, and the size of the shadow picture (0 = no shadows).
 */
const QUALITY: ReadonlyArray<{ pixels: number; shadow: number }> = [
  { pixels: 2, shadow: 2048 },
  { pixels: 1.25, shadow: 1024 },
  { pixels: 1, shadow: 0 },
  { pixels: 0.75, shadow: 0 },
];
/** A frame that takes longer than this (ms) is a slow frame ... */
const SLOW_FRAME_MS = 36;
/** ... and after this many frames in a row whose average is slow, the stage steps down. */
const SLOW_FRAMES = 40;
/** Two calls of frame() further apart than this (ms) are not "in a row": the tab was hidden, the page was busy with something else ... */
const FRAME_GAP_MS = 250;
/** ... unless it happens this many times one after the other while a match runs: then the stage itself needs that long for every frame, and it steps down at once. */
const LONG_GAPS = 3;
/** The mat picture until the real one has loaded: the drawn mat, this many pixels wide. */
const DRAWN_MAT_PIXELS = 1024;
/** The strip of the stage the camera buttons lie on (pixels from its right edge): the whole-mat camera keeps the mat out of it, and the distance the sensor reads is not written under it. */
const BUTTON_STRIP = 30;
const COVERED: Covered = { right: BUTTON_STRIP };

export class World3D {
  /** where the camera stands (read by the button that changes it) */
  get mode(): CameraMode {
    return this.state.mode;
  }

  private readonly holder: HTMLElement;
  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(35, 1, 10, 10000);
  private readonly lamp = new DirectionalLight(0xffffff, LAMP_LIGHT);
  private readonly room: Texture;
  private readonly kit: Kit;
  private readonly things: ThingsModel;
  private readonly marks: MarksModel;
  private readonly observer: ResizeObserver;
  private readonly reducedMotion: boolean;
  private readonly onLost: () => void;

  // ---- what depends on the game
  private sim: Sim3D | null = null;
  private robot: RobotModel | null = null;
  private robotKey = '';
  private table: Mesh[] = [];
  private mat: Mesh | null = null;
  private matMaterial: MeshStandardMaterial | null = null;
  private matKey = '';
  /** the height of the tallest thing of this field as it starts (mm): the whole-mat camera keeps it in the picture */
  private tall = 0;
  /** the height of the top of what rides on the robot now (mm; 0 = nothing): the close camera keeps it in the picture */
  private load = 0;

  // ---- the camera
  private state: CameraState;
  private shown: ViewNow | null = null;
  /** the robot is held by the pointer: the camera stays where it is */
  private held = false;
  private margin = 0;

  // ---- painting
  private width = 1;
  private height = 1;
  private dirty = true;
  private jump = true;
  /** the size of the stage, or the step of QUALITY, is not what the canvas was last set to: the next painted frame sets it (see applyQuality) */
  private resized = true;
  private lastFrame = 0;
  private quality = 0;
  private slow = { frames: 0, total: 0, long: 0 };
  private closed = false;

  constructor(holder: HTMLElement, options: World3DOptions) {
    this.holder = holder;
    this.reducedMotion = options.reducedMotion;
    this.onLost = options.onLost;
    this.state = startOf(options.mode);

    const canvas = document.createElement('canvas');
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    this.canvas = canvas;
    // (a renderer that cannot be made throws: Stage3DLayer then shows the tilted picture)
    const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false });
    this.renderer = renderer;
    renderer.outputColorSpace = SRGBColorSpace;
    // (no tone mapping: the printed colours of the mat stay the colours of the mat)
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = PCFShadowMap;
    canvas.addEventListener('webglcontextlost', this.lost);
    holder.appendChild(canvas);

    // ---- the room and its light
    this.scene.background = new Color(ROOM_COLOR);
    const pmrem = new PMREMGenerator(renderer);
    const roomScene = new RoomEnvironment();
    this.room = pmrem.fromScene(roomScene, 0.04).texture;
    roomScene.dispose();
    pmrem.dispose();
    this.scene.environment = this.room;
    this.scene.environmentIntensity = ROOM_SHINE;
    this.scene.add(new HemisphereLight(0xffffff, 0x8892a6, SKY_LIGHT));
    this.lamp.castShadow = true;
    this.lamp.shadow.bias = -0.0004;
    this.lamp.shadow.normalBias = 1.2;
    this.scene.add(this.lamp, this.lamp.target);

    // ---- what the parts need of the browser
    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    this.kit = {
      anisotropy,
      picture(width, height, draw) {
        const picture = document.createElement('canvas');
        picture.width = Math.max(1, Math.round(width));
        picture.height = Math.max(1, Math.round(height));
        const ctx = picture.getContext('2d');
        if (!ctx) return null;
        draw(ctx);
        const texture = new CanvasTexture(picture);
        texture.colorSpace = SRGBColorSpace;
        texture.anisotropy = anisotropy;
        return texture;
      },
    };
    // (the bucket and the person of Fire Rescue are the organiser's own drawings: the kinds are KIND_BUCKET and KIND_PERSON of fire-rescue/game.ts)
    this.things = createThingsModel(this.kit, { bucket: bucketPiece(), person: personPiece() });
    this.marks = createMarksModel(this.kit);
    this.scene.add(this.things.root, this.marks.root);

    // ---- follow the size of the stage and the pixel density of the screen
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(holder);
    window.addEventListener('resize', this.resize);
    this.resize();
  }

  // =============================================================================================
  // The camera, as the student moves it
  // =============================================================================================

  /** The camera goes to the next of its three places; answers which. */
  nextMode(): CameraMode {
    const next = CAMERA_MODES[(CAMERA_MODES.indexOf(this.state.mode) + 1) % CAMERA_MODES.length]!;
    this.state = lookingAs(this.state, next);
    this.dirty = true;
    return next;
  }

  /** One press of a turn button: +1 = the viewer walks a step to the right round the table, -1 = to the left. */
  turnBy(steps: number): void {
    this.state = turned(this.state, steps);
    this.dirty = true;
  }

  /** One press of a zoom button: +1 = further away, -1 = closer. */
  zoomStep(steps: number): void {
    this.state = zoomed(this.state, -steps);
    this.dirty = true;
  }

  /** Two fingers moved apart or together: the distance of the camera times `factor` (above 1 = further away). */
  zoomBy(factor: number): void {
    // (while the robot is held the camera stays where it is: a second finger must not move the floor under the first)
    if (this.held || !(factor > 0) || !Number.isFinite(factor)) return;
    this.state = zoomed(this.state, -Math.log(factor) / Math.log(ZOOM_STEP));
    this.dirty = true;
  }

  /** The pointer (or two fingers) dragged the field by this many pixels: the camera turns and tilts. */
  dragBy(dx: number, dy: number): void {
    if (this.held) return;
    this.state = dragged(this.state, dx, dy);
    // (the field goes with the hand: no gliding behind it)
    this.jump = true;
    this.dirty = true;
  }

  /** The robot is held by the pointer (true) or let go (false): while it is held, the camera stays where it is. */
  hold(on: boolean): void {
    this.held = on;
    this.dirty = true;
  }

  /**
   * From which side of the mat the camera looks, in quarter turns: 0 = from its lower edge (as the
   * view from above shows it), 1 = from its right edge, 2 = from its upper edge, 3 = from its
   * left edge. The arrow keys move the robot the way the student sees the arrows point.
   */
  quarter(): number {
    return this.shown ? ((Math.round(this.shown.round / 90) % 4) + 4) % 4 : 0;
  }

  // =============================================================================================
  // The pointer
  // =============================================================================================

  /** The point of the floor under a point of the stage (pixels from its top-left corner), or null where no floor is seen. */
  floorPoint(x: number, y: number): Vec2 | null {
    return this.shown ? floorAt(this.shown, x, y) : null;
  }

  /**
   * Is a robot at `pose` under a point of the stage (pixels from its top-left corner)? Asked by
   * the pixel and not by the point of the floor under it: a camera that looks from low down shows
   * the upper part of the robot against the sky, where the pointer has no floor under it.
   */
  robotAt(config: RobotConfig, pose: Pose, x: number, y: number, tolerance: number): boolean {
    if (!this.shown) return false;
    const gripper = this.sim?.world.robot.gripper;
    return pointerOnRobot(this.shown, x, y, { config, pose, gripper: gripper ? { height: gripper.height, gap: gripper.gap } : undefined }, tolerance);
  }

  /** The point of the stage (pixels from its top-left corner) where a robot at `pose` stands on the floor, or null when that place is behind the camera. */
  footPixel(pose: Pose): Vec2 | null {
    return this.shown ? pixelOf(this.shown, pose.x, pose.y) : null;
  }


  // =============================================================================================
  // A frame
  // =============================================================================================

  /**
   * Called on every animation frame. `changed`: the simulation, or what the screen asks the
   * stage to show, is not what it was at the last call. Paints when there is something new to see.
   */
  frame(input: FrameInput, changed: boolean): void {
    if (this.closed) return;
    const now = performance.now();
    // (the time since the last call, painted or not: a stage that only waits for the student is not a slow stage)
    const gap = this.lastFrame === 0 ? Infinity : now - this.lastFrame;
    const seconds = this.lastFrame === 0 ? 0 : Math.min(0.25, gap / 1000);
    this.lastFrame = now;

    const sim = input.sim;
    const fresh = sim !== this.sim;
    if (fresh) this.adopt(sim);
    if (input.margin !== this.margin) {
      this.margin = input.margin;
      this.dirty = true;
    }
    if (changed || fresh) {
      // (what the referee put on the robot: the Team Box of Locker Room)
      let load = 0;
      for (const prop of sim.world.props ?? []) if (prop.frame === 'robot') load = Math.max(load, prop.z + prop.h);
      this.load = load;
    }

    // ---- where the camera is wanted, and where it is shown
    const pose = sim.world.robot.pose;
    const wanted = viewOf(this.state, {
      matWidth: sim.game.mat.width,
      matHeight: sim.game.mat.height,
      margin: this.margin,
      robot: pose,
      width: this.width,
      height: this.height,
      robotConfig: sim.robotConfig,
      covered: COVERED,
      tall: this.tall,
      load: this.load,
    });
    const before = this.shown;
    const view = this.held && before && !this.jump ? before : eased(before, wanted, seconds, this.jump || this.reducedMotion);
    this.jump = false;
    // (a camera on its way is painted until it has arrived: its last, smallest step too, or it would stop just short of its place)
    const gliding = view !== before && view !== wanted;
    const cameraChanged = !before || gliding || (view !== before && (cameraMoving(before, view) || view.width !== before.width || view.height !== before.height));
    if (!changed && !fresh && !this.dirty && !cameraChanged) {
      // (frames that were not painted are not frames in a row)
      this.slow.frames = 0;
      this.slow.total = 0;
      this.slow.long = 0;
      return;
    }
    // (a new size or a new step of QUALITY empties the canvas: it is set here, in the call that paints it again)
    if (this.resized) this.applyQuality();
    this.dirty = false;
    this.shown = view;

    // ---- the match
    if (changed || fresh) {
      const robot = this.robot!;
      robot.root.position.set(pose.x, 0, pose.y);
      robot.root.rotation.y = turnOf(pose.heading);
      // (the time of the match, as in the view from above: a fan turns as fast as the match runs)
      robot.update(sim.world.robot, sim.world.time);
      this.things.sync(sim);
      this.marks.sync({
        sim,
        options: input.options,
        overlays: input.overlays,
        trail: input.trail,
        placing: input.placing,
        ghost: input.ghost,
        sensors: input.options.sensors ? sim.readSensors() : null,
        covered: COVERED,
      });
    }

    // ---- the camera
    const camera = this.camera;
    camera.position.set(view.eye[0], view.eye[1], view.eye[2]);
    camera.up.set(0, 1, 0);
    camera.lookAt(view.target[0], view.target[1], view.target[2]);
    if (camera.fov !== view.fov || camera.near !== view.near || camera.far !== view.far || camera.aspect !== view.width / view.height) {
      camera.fov = view.fov;
      camera.aspect = view.width / view.height;
      camera.near = view.near;
      camera.far = view.far;
      camera.updateProjectionMatrix();
    }
    this.things.seeOverWalls(view.eye);

    this.renderer.render(this.scene, camera);
    this.watchSpeed(gap, changed);
  }

  /** Closes the stage: everything it made is let go of, and its canvas is taken off the page. */
  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    this.observer.disconnect();
    window.removeEventListener('resize', this.resize);
    this.canvas.removeEventListener('webglcontextlost', this.lost);
    this.robot?.dispose();
    this.things.dispose();
    this.marks.dispose();
    disposePieces();
    this.dropField();
    this.room.dispose();
    this.lamp.shadow.dispose();
    this.renderer.dispose();
    // (the graphics card is given back at once, not when the browser gets round to it)
    this.renderer.forceContextLoss();
    this.canvas.remove();
  }

  // =============================================================================================
  // Inside
  // =============================================================================================

  /** A new simulation (Start, Reset, another combination, another game): what depends on it is made again where it differs. */
  private adopt(sim: Sim3D): void {
    this.sim = sim;
    const mat = sim.game.mat;

    // ---- the robot of this game
    const robotKey = JSON.stringify(sim.robotConfig);
    if (robotKey !== this.robotKey || !this.robot) {
      if (this.robot) {
        this.scene.remove(this.robot.root);
        this.robot.dispose();
      }
      this.robot = createRobotModel(sim.robotConfig, this.kit);
      this.robotKey = robotKey;
      this.scene.add(this.robot.root);
    }

    // ---- the table and the mat of this game
    const matKey = `${mat.width}x${mat.height}:${mat.imageUrl}`;
    if (matKey !== this.matKey) {
      this.dropField();
      this.matKey = matKey;
      this.buildField(sim);
    }

    // ---- the tallest thing, as the field starts (a thing the claw lifts does not move the camera)
    let tall = 0;
    for (const body of sim.world.bodies) tall = Math.max(tall, body.home.z + body.h);
    for (const wall of sim.world.walls ?? []) tall = Math.max(tall, wall.h);
    this.tall = tall;
  }

  private buildField(sim: Sim3D): void {
    const mat = sim.game.mat;
    const cx = mat.width / 2;
    const cz = mat.height / 2;
    const wide = mat.width + 2 * TABLE_MARGIN;
    const deep = mat.height + 2 * TABLE_MARGIN;

    // the table: as far as the robot can go (the engine's table wall), with a low rim there
    const tableMaterial = new MeshStandardMaterial({ color: TABLE_COLOR, roughness: 0.92, metalness: 0 });
    const top = new Mesh(new BoxGeometry(wide, TABLE_THICKNESS, deep), tableMaterial);
    top.position.set(cx, -MAT_LIFT - TABLE_THICKNESS / 2, cz);
    top.receiveShadow = true;
    const rimMaterial = new MeshStandardMaterial({ color: RIM_COLOR, roughness: 0.8, metalness: 0 });
    const rimY = -MAT_LIFT + RIM_HEIGHT / 2 - TABLE_THICKNESS / 2;
    const rimTall = RIM_HEIGHT + TABLE_THICKNESS;
    const rims: Array<[number, number, number, number]> = [
      [cx, cz - deep / 2 - RIM_THICKNESS / 2, wide + 2 * RIM_THICKNESS, RIM_THICKNESS],
      [cx, cz + deep / 2 + RIM_THICKNESS / 2, wide + 2 * RIM_THICKNESS, RIM_THICKNESS],
      [cx - wide / 2 - RIM_THICKNESS / 2, cz, RIM_THICKNESS, deep],
      [cx + wide / 2 + RIM_THICKNESS / 2, cz, RIM_THICKNESS, deep],
    ];
    this.table = [top];
    for (const [x, z, w, d] of rims) {
      const rim = new Mesh(new BoxGeometry(w, rimTall, d), rimMaterial);
      rim.position.set(x, rimY, z);
      rim.castShadow = true;
      rim.receiveShadow = true;
      this.table.push(rim);
    }

    // the mat: the drawn one at once, the printed picture as soon as it has loaded
    const drawn = this.kit.picture(DRAWN_MAT_PIXELS, (DRAWN_MAT_PIXELS * mat.height) / mat.width, (ctx) => {
      ctx.scale(DRAWN_MAT_PIXELS / mat.width, DRAWN_MAT_PIXELS / mat.width);
      paintMatVector(ctx, mat.vector);
    });
    const material = new MeshStandardMaterial({ color: 0xffffff, map: drawn, roughness: 0.88, metalness: 0 });
    const sheet = new Mesh(new PlaneGeometry(mat.width, mat.height), material);
    sheet.rotation.x = -Math.PI / 2;
    sheet.position.set(cx, 0, cz);
    sheet.receiveShadow = true;
    this.mat = sheet;
    this.matMaterial = material;
    this.scene.add(sheet, ...this.table);

    const key = this.matKey;
    new TextureLoader().load(mat.imageUrl, (picture) => {
      // (the stage was closed, or shows another game by now)
      if (this.closed || key !== this.matKey || this.matMaterial !== material) {
        picture.dispose();
        return;
      }
      picture.colorSpace = SRGBColorSpace;
      picture.anisotropy = this.kit.anisotropy;
      picture.minFilter = LinearMipmapLinearFilter;
      material.map?.dispose();
      material.map = picture;
      material.needsUpdate = true;
      this.dirty = true;
    });

    // the lamp: its shadows cover the whole table
    const reach = Math.hypot(wide, deep) / 2 + 60;
    this.lamp.position.set(cx - 0.62 * reach, 1.05 * reach + 300, cz - 0.36 * reach);
    this.lamp.target.position.set(cx, 0, cz);
    this.lamp.target.updateMatrixWorld();
    const shadow = this.lamp.shadow.camera;
    shadow.left = -reach;
    shadow.right = reach;
    shadow.top = reach;
    shadow.bottom = -reach;
    shadow.near = 50;
    shadow.far = 3.2 * reach + 600;
    shadow.updateProjectionMatrix();
    this.applyQuality();
  }

  /** Lets go of the table and the mat (another game is shown, or the stage is closed). */
  private dropField(): void {
    for (const mesh of [...this.table, ...(this.mat ? [this.mat] : [])]) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    }
    const materials = new Set(this.table.map((mesh) => mesh.material as MeshStandardMaterial));
    for (const material of materials) material.dispose();
    this.matMaterial?.map?.dispose();
    this.matMaterial?.dispose();
    this.table = [];
    this.mat = null;
    this.matMaterial = null;
    this.matKey = '';
  }

  private readonly resize = (): void => {
    if (this.closed) return;
    const rect = this.holder.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return;
    const pixels = Math.min(window.devicePixelRatio || 1, QUALITY[this.quality]!.pixels);
    if (rect.width === this.width && rect.height === this.height && pixels === this.renderer.getPixelRatio()) return;
    this.width = rect.width;
    this.height = rect.height;
    // (the canvas itself is set by the next frame, which paints it at once: set here, it would be shown empty until then)
    this.resized = true;
    // (a stage of another size is another picture at once: nothing glides there)
    this.jump = true;
    this.dirty = true;
  };

  /** Sets what the present step of QUALITY says: how many pixels are painted, and the shadows. Called where a frame is painted right after it. */
  private applyQuality(): void {
    this.resized = false;
    const quality = QUALITY[this.quality]!;
    const renderer = this.renderer;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.pixels));
    renderer.setSize(this.width, this.height, false);
    const shadows = quality.shadow > 0;
    if (this.lamp.castShadow !== shadows) {
      this.lamp.castShadow = shadows;
      // (every material is compiled with or without shadows)
      this.scene.traverse((thing) => {
        const material = (thing as Mesh).material;
        if (Array.isArray(material)) for (const one of material) one.needsUpdate = true;
        else if (material) material.needsUpdate = true;
      });
    }
    if (shadows && this.lamp.shadow.mapSize.x !== quality.shadow) {
      this.lamp.shadow.mapSize.set(quality.shadow, quality.shadow);
      this.lamp.shadow.map?.dispose();
      this.lamp.shadow.map = null;
    }
    this.dirty = true;
  }

  /**
   * Counts slow frames while a match runs, and steps the look down when they go on (see QUALITY).
   * `gap`: the time since the call of frame() before this one (ms).
   *
   * One gap longer than FRAME_GAP_MS is a pause (a hidden tab, a busy page) and is left out. A
   * few of them one after the other are no pause: that is a stage that needs so long for every
   * frame - the slowest devices, the ones the steps are for - and it steps down at once.
   */
  private watchSpeed(gap: number, running: boolean): void {
    const slow = this.slow;
    if (!running || !Number.isFinite(gap) || this.quality >= QUALITY.length - 1) {
      slow.frames = 0;
      slow.total = 0;
      slow.long = 0;
      return;
    }
    let down: boolean;
    if (gap > FRAME_GAP_MS) {
      // (a pause is left out of the count, which goes on after it: frames that take now a little less and now a little more than this are slow frames all the same)
      down = ++slow.long >= LONG_GAPS;
      if (!down) return;
    } else {
      slow.long = 0;
      slow.frames++;
      slow.total += gap;
      if (slow.frames < SLOW_FRAMES) return;
      down = slow.total / slow.frames > SLOW_FRAME_MS;
    }
    slow.frames = 0;
    slow.total = 0;
    slow.long = 0;
    if (down) {
      // (the next frame sets it, and paints)
      this.quality++;
      this.resized = true;
      this.dirty = true;
    }
  }

  private readonly lost = (event: Event): void => {
    // (the stage would be black from here on: the tilted picture is shown instead, and a new 3D picture is made when the student asks for it)
    event.preventDefault();
    if (this.closed) return;
    this.onLost();
  };
}
