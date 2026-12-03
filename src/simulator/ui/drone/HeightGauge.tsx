'use client';

/**
 * The height gauge (design 7.5, 6.8): a strip along the left edge of the stage, as tall as the
 * stage, 0 cm at the bottom and the roof of the net at the top. On it the heights that matter
 * (./gauge.ts): the four windows, each a band from the bottom edge of its opening to its top edge,
 * side by side in four thin columns with their numbers; the line of the balls; and the drone, a
 * bar from its height to its height plus its own height (white with a dark edge on the ground,
 * orange while its motors run), with its height in cm beside it. Inside a window's band, the drone
 * fits that window from top to bottom.
 *
 * Drawn as SVG in percentages of the strip (no viewBox), so that it is crisp at any size and its
 * numbers are never stretched. For a screen reader it is a meter: "Height of the drone, 62 cm".
 */
import { DRONE } from '../../drone/numbers';
import { GAUGE_MARKS, GAUGE_TOP, gaugeY } from './gauge';
import { FRAME_COLOURS, SCENE_COLOURS } from './view3d';
import { DRONE_WORDS } from './words';

// (read once: the gauge is drawn with every snapshot)
const BODY = DRONE.DRONE_HEIGHT;
/** The ink of the numbers (ink-600 of the site's palette, src/app/globals.css) and of the drone's edge (ink-900). */
const NUMBER_INK = '#2c3a5c';
const EDGE_INK = SCENE_COLOURS.bodyEdge;
const WINDOW_MARKS = GAUGE_MARKS.filter((mark) => mark.kind === 'window');
const BALL_MARK = GAUGE_MARKS.find((mark) => mark.kind === 'balls');
/** The four columns of the windows take the left part of the strip; the drone's bar spans the whole strip. */
const COLUMNS_LEFT = 8;
const COLUMNS_WIDTH = 62;

/** A height as a share of the strip from its top, in % (0 at the roof of the net, 100 at the floor; outside, at the end). */
const fromTop = (height: number): number => gaugeY(height, 100);
const pct = (value: number): string => `${Math.round(value * 100) / 100}%`;

/** Where the "balls" label stands: its baseline, % from the top (just under the line of the balls). */
export const BALL_LABEL_Y = BALL_MARK ? fromTop(BALL_MARK.from) + 4.5 : -100;
/**
 * How tall the drone's number and the "balls" label are, in % of the strip on the smallest stage (206 px on a phone):
 * 9 px and 7 px. Their fonts have a size in pixels while their places are percentages, so on a taller stage they are
 * smaller than this and these keep them apart all the more.
 */
const NUMBER_TALL = 4.4;
const LABEL_TALL = 3.4;
/** The number and the label (each a box above its baseline) overlap. */
const meetsLabel = (y: number): boolean => y > BALL_LABEL_Y - LABEL_TALL && y - NUMBER_TALL < BALL_LABEL_Y;

/**
 * The baseline of the drone's number, % from the top: over its bar - or under it near the roof, and under it while over
 * it it would cover the "balls" label (the take-off height of 80 cm is one of those heights, so the label would be hidden
 * for most of a flight).
 */
export function numberY(barTop: number, barBottom: number): number {
  const over = barTop - 1.5;
  const under = barBottom + 6;
  if (barTop <= 8) return under;
  return meetsLabel(over) && !meetsLabel(under) ? under : over;
}

export function HeightGauge({ height, flying }: { height: number; flying: boolean }) {
  const cm = Number.isFinite(height) ? Math.max(0, height) : 0;
  const shown = Math.round(cm);
  const barTop = fromTop(cm + BODY);
  const barBottom = fromTop(cm);
  const column = COLUMNS_WIDTH / WINDOW_MARKS.length;
  return (
    <div
      className="drone-gauge"
      role="meter"
      aria-label={DRONE_WORDS.stage.gauge}
      aria-valuemin={0}
      aria-valuemax={GAUGE_TOP}
      aria-valuenow={shown}
      aria-valuetext={DRONE_WORDS.stage.gaugeValue(cm)}
    >
      <svg width="100%" height="100%" aria-hidden="true" focusable="false">
        <rect x="0" y="0" width="100%" height="100%" fill="rgba(255,255,255,0.72)" />
        {/* the four windows, from the bottom edge of the opening to its top edge, with their numbers above */}
        {WINDOW_MARKS.map((mark, i) => {
          const x = COLUMNS_LEFT + i * column;
          return (
            <g key={mark.label}>
              <rect x={pct(x + column * 0.18)} y={pct(fromTop(mark.to))} width={pct(column * 0.64)} height={pct(fromTop(mark.from) - fromTop(mark.to))} rx="1" fill={FRAME_COLOURS.idle.inner} />
              <text x={pct(x + column / 2)} y={pct(fromTop(mark.to) - 1)} textAnchor="middle" fontSize="8" fontWeight="700" fill={NUMBER_INK}>
                {mark.label}
              </text>
            </g>
          );
        })}
        {/* the line of the balls: from the tops of the holders to the tops of the balls */}
        {BALL_MARK && (
          <g>
            <rect x="0" y={pct(fromTop(BALL_MARK.to))} width="100%" height={pct(fromTop(BALL_MARK.from) - fromTop(BALL_MARK.to))} fill={SCENE_COLOURS.red} opacity="0.75" />
            <text x="96%" y={pct(BALL_LABEL_Y)} textAnchor="end" fontSize="7" fontWeight="700" fill={NUMBER_INK} data-gauge-balls>
              {BALL_MARK.label}
            </text>
          </g>
        )}
        {/* the drone: a bar as tall as its body, and its height in cm */}
        <rect
          x="0"
          y={pct(barTop)}
          width="100%"
          height={pct(Math.max(1.2, barBottom - barTop))}
          fill={flying ? SCENE_COLOURS.guardFront : '#ffffff'}
          stroke={EDGE_INK}
          strokeWidth="1"
          data-gauge-bar
        />
        <text
          x="50%"
          y={pct(numberY(barTop, barBottom))}
          textAnchor="middle"
          fontSize="9"
          fontWeight="800"
          fill={EDGE_INK}
          stroke="#ffffff"
          strokeWidth="2.5"
          paintOrder="stroke"
          data-gauge-number
        >
          {shown}
        </text>
      </svg>
    </div>
  );
}
