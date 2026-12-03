/**
 * The field of the Drone simulator seen from above (design 7.5, 7.6, lead decisions D1 and D7):
 *
 *   - the small map on the stage (the inset, bottom right): the only direct picture of depth from
 *     the pilot box - where the drone is, and the way its front points;
 *   - the picture of the simulator's card on the website (paintCardPicture, 1280 x 1280: the field
 *     with the pilot box is exactly square), drawn in a browser and saved as public/simulator/drone/mat.webp:
 *     the steps are in the README, "What to change, and where" of the Drone simulator.
 *
 * As the rules' Figure 1: the pilot at the bottom, y growing upwards, x to the right. Drawn with the
 * 2-D context's own calls only (fillRect, strokeRect, arc, lines), so a recording context checks it
 * under Node.
 *
 * Plain TypeScript, no DOM.
 */
import { BALLS, REST_Z, START_POSE, WINDOWS } from '../../drone/field';
import { DRONE } from '../../drone/numbers';
import { FRAME_COLOURS, HELIPAD_H, SCENE_COLOURS, windowLabel, type SceneState } from './view3d';
import { DRONE_WORDS } from './words';

export interface TopViewOptions {
  /** the picture, pixels */
  width: number;
  height: number;
  /** the field from the back net to the back of the pilot box (the card picture), or the net alone (the inset) */
  pilotBox: boolean;
  /** the S of the start pad and the numbers of the windows */
  labels: boolean;
}

/** The card picture is this many pixels wide and high. */
export const CARD_PICTURE_SIZE = 1280;

// (read once: the inset is painted on every frame)
const { NET, PILOT_BOX, START_PAD, HELIPAD, WINDOW_ROW_Y, FRAME_BAR, RAIL, BALL_DIAMETER } = DRONE;
const R = DRONE.DRONE_RADIUS;

/** The colours of the picture from above (the site's ink scale, src/app/globals.css); the rest is the 3D view's. */
export const TOP_COLOURS = Object.freeze({
  outside: '#ffffff',
  floor: '#e9edf4', // ink-100
  grid: '#d3dae7', // ink-200
  net: '#5a6a89', // ink-500
  pilotBox: '#7d8daa', // ink-400
  ink: '#0a1020', // ink-900
});

/** The grid of the floor: a line every 100 cm. */
const GRID = 100;
/** Half the angle of the drone's front wedge, radians (70 degrees across). */
const WEDGE = (35 * Math.PI) / 180;
/**
 * The S of the start pad and the numbers of the windows: this tall, cm; a number stands this far behind its frame, and the S
 * this far in front of its pad (towards the pilot) - on the pad, the drone at rest covered it at every start.
 */
const NUMBER_SIZE = 22;
const NUMBER_GAP = 16;

/**
 * Field cm to picture pixels: x_px = ox + x * scale, y_px = oy - y * scale (y grows upwards). The
 * field shown (x 0..600; y 0..400, or -200..400 with the pilot box) is as large as the picture
 * allows, in the middle of it.
 */
export function topViewTransform(options: TopViewOptions): { scale: number; ox: number; oy: number } {
  const y0 = options.pilotBox ? PILOT_BOX.y0 : 0;
  const spanX = NET.x;
  const spanY = NET.y - y0;
  const scale = Math.min(options.width / spanX, options.height / spanY);
  const ox = (options.width - spanX * scale) / 2;
  // (the field's y0 at the bottom of the shown area, which sits in the middle of the picture)
  const oy = (options.height + spanY * scale) / 2 + y0 * scale;
  return { scale, ox, oy };
}

/** The scene of the card picture: the drone on the start pad, facing the windows; every ball up, every window as usual. */
const CARD_SCENE: SceneState = {
  drone: { x: START_POSE.x, y: START_POSE.y, z: REST_Z, yaw: START_POSE.yaw, flying: false },
  fallen: BALLS.map(() => false),
  windows: WINDOWS.map(() => 'idle'),
};

/** Paint the field from above; `scene` null: the field without the drone (every ball up, every window as usual). */
export function paintTopView(ctx: CanvasRenderingContext2D, scene: SceneState | null, options: TopViewOptions): void {
  const { scale, ox, oy } = topViewTransform(options);
  const X = (x: number): number => ox + x * scale;
  const Y = (y: number): number => oy - y * scale;
  /** a rectangle of the field: x0..x1, y0..y1 cm */
  const fill = (x0: number, y0: number, x1: number, y1: number, colour: string): void => {
    ctx.fillStyle = colour;
    ctx.fillRect(X(x0), Y(y1), (x1 - x0) * scale, (y1 - y0) * scale);
  };
  const line = Math.max(1, scale * 0.8);

  ctx.clearRect(0, 0, options.width, options.height);
  // (the card picture: white outside the net; the inset shows its own background there)
  if (options.pilotBox) {
    ctx.fillStyle = TOP_COLOURS.outside;
    ctx.fillRect(0, 0, options.width, options.height);
  }
  // the floor and its grid
  fill(0, 0, NET.x, NET.y, TOP_COLOURS.floor);
  ctx.strokeStyle = TOP_COLOURS.grid;
  ctx.lineWidth = line;
  ctx.beginPath();
  for (let x = GRID; x < NET.x; x += GRID) {
    ctx.moveTo(X(x), Y(0));
    ctx.lineTo(X(x), Y(NET.y));
  }
  for (let y = GRID; y < NET.y; y += GRID) {
    ctx.moveTo(X(0), Y(y));
    ctx.lineTo(X(NET.x), Y(y));
  }
  ctx.stroke();
  // the net
  ctx.strokeStyle = TOP_COLOURS.net;
  ctx.lineWidth = Math.max(1, 1.5 * line);
  ctx.strokeRect(X(0), Y(NET.y), NET.x * scale, NET.y * scale);
  // the pilot box (the card picture), dashed
  if (options.pilotBox) {
    ctx.strokeStyle = TOP_COLOURS.pilotBox;
    ctx.lineWidth = Math.max(1, 1.5 * line);
    ctx.setLineDash([6 * line, 4 * line]);
    ctx.strokeRect(X(PILOT_BOX.x0), Y(PILOT_BOX.y1), (PILOT_BOX.x1 - PILOT_BOX.x0) * scale, (PILOT_BOX.y1 - PILOT_BOX.y0) * scale);
    ctx.setLineDash([]);
  }
  // the pads: the start pad, and the helipad with its H
  const pad = (c: { x: number; y: number; size: number }, colour: string): void => {
    const h = c.size / 2;
    fill(c.x - h, c.y - h, c.x + h, c.y + h, colour);
    ctx.strokeStyle = SCENE_COLOURS.padEdge;
    ctx.lineWidth = line;
    ctx.strokeRect(X(c.x - h), Y(c.y + h), c.size * scale, c.size * scale);
  };
  pad(START_PAD, SCENE_COLOURS.startPad);
  pad(HELIPAD, SCENE_COLOURS.helipad);
  for (const [x0, y0, x1, y1] of HELIPAD_H) fill(HELIPAD.x + x0, HELIPAD.y + y0, HELIPAD.x + x1, HELIPAD.y + y1, SCENE_COLOURS.helipadH);

  const text = (words: string, x: number, y: number, sizeCm: number, colour: string): void => {
    ctx.font = `700 ${Math.max(8, Math.round(sizeCm * scale))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colour;
    ctx.fillText(words, X(x), Y(y));
  };
  if (options.labels) text(DRONE_WORDS.stage.startLetter, START_PAD.x, START_PAD.y - START_PAD.size / 2 - NUMBER_GAP, NUMBER_SIZE, TOP_COLOURS.ink);

  // the windows: the frame across its whole width, the opening in its lighter colour, the number above
  for (const w of WINDOWS) {
    const look = scene?.windows[w.n - 1] ?? 'idle';
    const colours = FRAME_COLOURS[look];
    const half = w.opening / 2;
    const y0 = WINDOW_ROW_Y - FRAME_BAR / 2;
    const y1 = WINDOW_ROW_Y + FRAME_BAR / 2;
    fill(w.x - half - FRAME_BAR, y0, w.x + half + FRAME_BAR, y1, colours.outer);
    fill(w.x - half, y0, w.x + half, y1, colours.inner);
    if (options.labels) {
      const colour = look === 'scored' ? SCENE_COLOURS.frameScored.outer : look === 'closed' ? SCENE_COLOURS.frameClosed.inner : TOP_COLOURS.ink;
      text(windowLabel(w.n, look), w.x, y1 + NUMBER_GAP, NUMBER_SIZE, colour);
    }
  }

  // the rail, and its six balls (a fallen one: a hollow circle where it stood)
  fill(RAIL.x0, RAIL.y - RAIL.strip / 2, RAIL.x1, RAIL.y + RAIL.strip / 2, SCENE_COLOURS.railStrip);
  const ballRadius = Math.max(2, (BALL_DIAMETER / 2) * scale);
  for (const b of BALLS) {
    const colour = b.colour === 'red' ? SCENE_COLOURS.red : SCENE_COLOURS.blue;
    ctx.beginPath();
    ctx.arc(X(b.x), Y(b.y), ballRadius, 0, 2 * Math.PI);
    if (scene?.fallen[b.index]) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = Math.max(1, ballRadius / 3);
      ctx.stroke();
    } else {
      ctx.fillStyle = colour;
      ctx.fill();
    }
  }

  // the drone: a white circle, and an orange wedge for its front
  if (scene) {
    const d = scene.drone;
    const r = Math.max(3, R * scale);
    const cx = X(d.x);
    const cy = Y(d.y);
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 2 * Math.PI);
    ctx.fillStyle = SCENE_COLOURS.body;
    ctx.fill();
    ctx.strokeStyle = TOP_COLOURS.ink;
    ctx.lineWidth = Math.max(1, r / 6);
    ctx.stroke();
    // (yaw 0 points up the picture, and grows clockwise: the canvas angle of the front is yaw - 90 degrees)
    const front = ((d.yaw - 90) * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, r, front - WEDGE, front + WEDGE);
    ctx.closePath();
    ctx.fillStyle = SCENE_COLOURS.guardFront;
    ctx.fill();
  }
}

/** The card picture of the website (design 7.6): the field and the pilot box from above, 1280 x 1280, the drone on the start pad. */
export function paintCardPicture(ctx: CanvasRenderingContext2D): void {
  paintTopView(ctx, CARD_SCENE, { width: CARD_PICTURE_SIZE, height: CARD_PICTURE_SIZE, pilotBox: true, labels: true });
}
