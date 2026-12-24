/**
 * What the parts of the 3D stage promise each other.
 *
 * The 3D stage shows the very match the simulator plays: it reads the same `world` the view
 * from above reads, and changes nothing in it. It is made of four parts, each in a file of its
 * own, and the stage itself (./world3d.ts) puts them together:
 *
 *   ./robot-model.ts    the robot: an mBot2 with what this game's robot carries
 *   ./things-model.ts   what stands on the field: game elements, walls, what the referee holds
 *   ./marks-model.ts    what the three switches under the mat show: zones, path, sensors -
 *                       and the outline of a start pose that is not allowed
 *   ./camera.ts         where the viewer stands (plain numbers, no three.js)
 *
 * Every part is built in the frame of ./space.ts: millimetres, X to the right, Y up, Z down the
 * mat. A part never looks at the game's id: like the painters of the view from above, it reads
 * what a thing IS (Body.kind, its sizes, its colour, RobotConfig) and draws that.
 *
 * Types only: nothing here runs.
 */
import type { Group, Texture } from 'three';
import type { Pose, RobotConfig, RobotState, SensorSnapshot, Simulation, ZoneOverlay } from '../../core/types';
import type { StageOptions } from '../render';
import type { Trail } from '../trail';
import type { Covered } from './camera';

/** The simulation as the stage reads it (what the painters of the view from above read too). */
export type Sim3D = Pick<Simulation<unknown>, 'world' | 'robotConfig' | 'game' | 'status' | 'readSensors'>;

/**
 * Helpers every part gets from the stage. They exist because a part must also be buildable
 * under Node, in a test, where there is no canvas: a part asks the kit for anything that needs
 * the browser, and must work (without lettering) when the kit answers null.
 */
export interface Kit {
  /**
   * A picture drawn with the 2D canvas, as a texture: `draw` gets a context of `width` x
   * `height` pixels. Null where no canvas can be made (tests under Node): the part then leaves
   * the lettering out. The part owns the texture and disposes of it.
   */
  picture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): Texture | null;
  /** the best anisotropy the graphics card offers (1 under Node); for textures seen at a flat angle */
  anisotropy: number;
}

/** The robot of one game, built once and then moved every frame. */
export interface RobotModel {
  /**
   * The whole robot. Its origin is the robot's turning centre ON THE MAT (the midpoint of the
   * drive axle, at height 0), it faces -Z and its right-hand side is +X: the stage only sets
   * root.position and root.rotation.y.
   */
  readonly root: Group;
  /**
   * Shows the robot as it is now: wheels turned, arm and claw where the physics has them,
   * lights, screen, fan. `seconds` is the time of the picture (for what moves by itself, such
   * as the blades of a fan). It does not place the robot on the field: the stage does that.
   */
  update(robot: RobotState, seconds: number): void;
  /** frees everything the model made (geometries, materials, textures) */
  dispose(): void;
}

/** What stands on the field. */
export interface ThingsModel {
  readonly root: Group;
  /**
   * Makes the picture agree with the field: a mesh for every body, wall and referee's prop
   * that is there now, each where it is now. Called every frame that something changed; it
   * must be cheap when nothing appeared or went (no new geometry, no new texture then).
   */
  sync(sim: Sim3D): void;
  /**
   * Lets the viewer see over the walls that stand between the camera and the field: `eye` is
   * where the camera is, [X, Y, Z]. A model whose field has no tall wall does nothing here.
   */
  seeOverWalls(eye: readonly [number, number, number]): void;
  dispose(): void;
}

/** What the marks need to know at one moment. */
export interface MarksInput {
  sim: Sim3D;
  options: StageOptions;
  overlays: readonly ZoneOverlay[];
  trail: Trail;
  /** the robot may be placed (before the start signal) */
  placing: boolean;
  /** a wanted start pose that is not allowed, or null */
  ghost: Pose | null;
  /** what the sensors read now (asked for once a frame by the stage, only while options.sensors is on; otherwise null) */
  sensors: SensorSnapshot | null;
  /** strips of the picture that buttons lie on, in CSS pixels from each edge: what is written for the viewer keeps out of them (left out: none) */
  covered?: Covered;
}

/** Zones, path, what the sensors see, the start zone and the refused start pose. */
export interface MarksModel {
  readonly root: Group;
  sync(input: MarksInput): void;
  dispose(): void;
}

/** How each part is made. (The three functions are exported by the three files named above.) */
export type CreateRobotModel = (config: RobotConfig, kit: Kit) => RobotModel;
export type CreateThingsModel = (kit: Kit) => ThingsModel;
export type CreateMarksModel = (kit: Kit) => MarksModel;
