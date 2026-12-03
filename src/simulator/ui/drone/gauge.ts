/**
 * The height gauge of the Drone simulator (design 7.5): a strip along the left edge of the stage,
 * 0 cm at the bottom to the roof of the net at the top, with the heights that matter marked on it -
 * the four windows (from the bottom edge of the opening to its top edge) and the line of the balls
 * (from the holder tops to the ball tops). The drone is a bar from its height to its height plus
 * its own height: inside a window's band, it fits that window from top to bottom.
 *
 * ./HeightGauge.tsx draws it; the marks come from the field (../../drone/field.ts), so they move
 * with the windows.
 *
 * Plain TypeScript (no DOM, no React), so the tests read it under Node.
 */
import { WINDOWS } from '../../drone/field';
import { DRONE } from '../../drone/numbers';
import { DRONE_WORDS } from './words';

/** A band of heights marked on the gauge, cm. */
export interface GaugeMark {
  label: string;
  from: number;
  to: number;
  kind: 'window' | 'balls';
}

/** The top of the gauge: the roof of the net, cm. */
export const GAUGE_TOP: number = DRONE.NET.z;

/** The four windows (labels "1" to "4", from the bottom edge to the top edge of the opening), then the line of the balls. */
export const GAUGE_MARKS: readonly GaugeMark[] = Object.freeze([
  ...WINDOWS.map((w): GaugeMark => Object.freeze({ label: String(w.n), from: w.bottom, to: w.top, kind: 'window' })),
  Object.freeze({
    label: DRONE_WORDS.stage.gaugeBalls,
    from: DRONE.HOLDER_TOP,
    to: DRONE.HOLDER_TOP + DRONE.BALL_SEAT + DRONE.BALL_DIAMETER / 2,
    kind: 'balls',
  } satisfies GaugeMark),
]);

/** Where a height is drawn on a gauge `pixels` tall: 0 at the top (GAUGE_TOP), `pixels` at the floor; outside 0..GAUGE_TOP it stays at the end. */
export function gaugeY(height: number, pixels: number): number {
  const h = Number.isFinite(height) ? Math.min(GAUGE_TOP, Math.max(0, height)) : 0;
  return (pixels * (GAUGE_TOP - h)) / GAUGE_TOP;
}
