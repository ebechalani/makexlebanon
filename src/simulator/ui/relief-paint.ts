/**
 * The tilted 3D view of the stage ("relief"): the painter.
 *
 * drawStageRelief() paints one picture of the stage in the tilted view. It decides nothing:
 * relief-list.ts says what is painted, where, in which colour and in which order, and this file
 * carries that list out on the canvas, item by item. Whatever lies flat - the mat, the zones, the
 * driven path, the top of a tower, the top of the robot - is painted by the painters of the view
 * from above (render.ts), unchanged, under a transform that lays their drawing flat at its height.
 *
 * Two rules of this view:
 *   - no blurred shadow anywhere (they are the slowest thing a canvas does on an old computer):
 *     every shadow is one flat fill, and a lit LED has its colour without a glow;
 *   - every item is painted between a save and its restore, so nothing of one item reaches the
 *     next, and after the picture the canvas is set as it was before it. A student who switches
 *     back then gets the view from above exactly as it always was.
 */
import { widestClawGap } from '../core/robot';
import { CHASSIS_CORNER, floorMatrix, uprightMatrix, uprightView, type ReliefView } from './relief';
import { reliefList, textPlace, zoneNamePlaces, type FlatItem, type ReliefItem } from './relief-list';
import {
  FONT,
  drawBody,
  drawColourSight,
  drawFanAir,
  drawGhost,
  drawProbes,
  drawRobotDeck,
  drawStage,
  drawStartZone,
  drawTrail,
  drawUltrasonicBeam,
  drawUltrasonicLabel,
  drawZoneAreas,
  flamePath,
  haloText,
  polygon,
  roundRect,
  type MatPainter,
  type StageScene,
} from './render';

/**
 * Paint the stage in the tilted view.
 *
 * `scene`: the same scene drawStage gets (scene.view is the view from above).
 * `view`:  the tilted view that belongs to it - fitRelief(scene.view, ...) of relief.ts. The
 *          pointer uses the same one (reliefToMat, reliefRobotHit), so that a click means what
 *          is seen.
 * `mat`:   a MatPainter of this view's own. A painter keeps one copy of the mat, at the depth it
 *          was last asked for: with a second one, switching between the two views never makes a
 *          copy again. (scene.mat stays the painter of the view from above.)
 *
 * Two things this view cannot show, and such a scene is painted from above here, as drawStage
 * paints it: a game's own drawings (they are made for the view from above), and the ruler (it
 * measures on the floor, which a tilted picture does not show truthfully). Who draws the stage
 * asks showsRelief() of stage-view.ts and does not come here with such a scene - this is the
 * second lock on the same door.
 */
export function drawStageRelief(ctx: CanvasRenderingContext2D, scene: StageScene, view: ReliefView, mat: MatPainter): void {
  if (scene.painters !== undefined || scene.ruler !== null) {
    drawStage(ctx, scene);
    return;
  }
  for (const item of reliefList(scene, view).items) {
    ctx.save();
    paintItem(ctx, scene, view, mat, item);
    ctx.restore();
  }
}

/** One item of the list. (Each kind sets the transform it draws under: nothing is taken from the item before.) */
function paintItem(ctx: CanvasRenderingContext2D, scene: StageScene, view: ReliefView, mat: MatPainter, item: ReliefItem): void {
  const dpr = view.dpr;
  switch (item.kind) {
    case 'table':
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = item.fill;
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      break;

    case 'flat':
      // millimetres on the mat, flat at the height of the item
      ctx.setTransform(...floorMatrix(view, item.z));
      paintFlat(ctx, scene, view, mat, item);
      break;

    case 'upright':
      // millimetres on the mat, not squeezed: the letters keep their shape
      ctx.setTransform(...uprightMatrix(view, item.anchorY, item.z));
      drawUltrasonicLabel(ctx, scene.sim, item.sensors, item.beam, uprightView(view, item.anchorY, item.z));
      break;

    case 'shadows':
      // every shadow in ONE path, filled once: where two shadows overlap, the floor is not darker
      ctx.setTransform(...floorMatrix(view, 0));
      ctx.beginPath();
      for (const hull of item.hulls) {
        hull.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.closePath();
      }
      ctx.fillStyle = item.fill;
      ctx.fill();
      break;

    case 'poly':
      // from here on: CSS pixels on the canvas
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      polygon(ctx, item.pts);
      if (item.alpha !== undefined) ctx.globalAlpha = item.alpha;
      if (item.fill) {
        ctx.fillStyle = item.fill;
        ctx.fill();
      }
      if (item.stroke) {
        // (round corners: a pointed corner of a thin face would stick out as a spike)
        ctx.lineJoin = 'round';
        ctx.lineWidth = item.width ?? 1;
        ctx.strokeStyle = item.stroke;
        if (item.dash) ctx.setLineDash(item.dash);
        ctx.stroke();
      }
      break;

    case 'text': {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const font = `700 ${item.size}px ${FONT}`;
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // (a text that has to find its room - the name of the referee's card: the list says where,
      // once it is told how wide the letters are)
      const at = item.fit ? textPlace(item, textWidths(ctx, font)) : item;
      if (item.halo) {
        haloText(ctx, item.text, at.x, at.y, item.ink, item.halo, item.haloWidth ?? 3);
      } else {
        ctx.fillStyle = item.ink;
        ctx.fillText(item.text, at.x, at.y);
      }
      break;
    }

    case 'flame': {
      // The sign of the fire, standing on (x, y): the shape of the view from above in two flat
      // colours, with a white edge that keeps it visible on the wall behind it - no glow, no gradient
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const middle = item.y - item.height / 2;
      flamePath(ctx, item.x, middle, item.height);
      ctx.lineJoin = 'round';
      ctx.lineWidth = item.edge;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();
      ctx.fillStyle = '#f97316';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = '#7c2d12';
      ctx.stroke();
      // its bright heart
      flamePath(ctx, item.x, middle + item.height * 0.14, item.height * 0.62);
      ctx.fillStyle = '#fde68a';
      ctx.fill();
      break;
    }

    case 'zoneNames': {
      // The names of the zones, upright, after everything that stands on the field. Where each
      // one goes needs the width of its letters, which only the canvas knows: the list hands over
      // the areas, and zoneNamePlaces decides with the measure given here.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const font = `700 ${item.fontSize}px ${FONT}`;
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      for (const name of zoneNamePlaces(item, textWidths(ctx, font))) {
        haloText(ctx, name.label, name.x, name.y, item.ink, item.halo, item.haloWidth);
      }
      break;
    }
  }
}

/**
 * A flat item: one painter of the view from above. `ctx` is in millimetres on the mat, flat at
 * the height of the item. (The painters take the view for sizes that are meant in screen pixels,
 * such as the width of a line: the tilted view has the scale of the view from above.)
 */
function paintFlat(ctx: CanvasRenderingContext2D, scene: StageScene, view: ReliefView, mat: MatPainter, item: FlatItem): void {
  const { sim } = scene;
  const config = sim.robotConfig;
  const pose = sim.world.robot.pose;
  switch (item.painter) {
    case 'mat':
      // (the copy that is kept has exactly the pixels the tilted mat takes on the screen)
      mat.paint(ctx, view, view.depth);
      break;
    case 'zones':
      drawZoneAreas(ctx, scene.overlays, view);
      break;
    case 'startZone':
      drawStartZone(ctx, sim, view, item.illegal);
      break;
    case 'trail':
      drawTrail(ctx, scene.trail, view);
      break;
    case 'beam':
      drawUltrasonicBeam(ctx, item.beam, view);
      break;
    case 'bodyTop':
      // the game element as the view from above draws it, with no shadow (0 device pixels per mm)
      drawBody(ctx, item.body, 0, item.minEdge);
      break;
    case 'arm': {
      // the neck and the palm of the claw, as drawRobot of render.ts draws them (relief-paint.test.ts holds the two together)
      const g = config.gripper;
      const fingerRear = g.gripForward - g.fingerLength / 2;
      const palmHalf = widestClawGap(config) / 2 + g.fingerThickness;
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.heading);
      ctx.fillStyle = item.fill;
      roundRect(ctx, -8, -fingerRear, 16, Math.max(6, fingerRear - config.chassisFront + 6), 3);
      ctx.fill();
      roundRect(ctx, -palmHalf, -fingerRear, 2 * palmHalf, Math.min(9, Math.max(4, fingerRear - config.chassisFront)), 3);
      ctx.fill();
      break;
    }
    case 'robotTop': {
      // the base plate with its outline, as drawRobot draws it, and on it the deck - without the glow of the LEDs
      const half = config.chassisWidth / 2;
      ctx.translate(pose.x, pose.y);
      ctx.rotate(pose.heading);
      roundRect(ctx, -half, -config.chassisFront, 2 * half, config.chassisFront + config.chassisRear, CHASSIS_CORNER);
      ctx.fillStyle = '#38bdf8';
      ctx.fill();
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#075985';
      ctx.stroke();
      drawRobotDeck(ctx, sim, view.scale * view.dpr, false);
      break;
    }
    case 'fanAir':
      drawFanAir(ctx, sim, view);
      break;
    case 'colourSight':
      drawColourSight(ctx, sim, item.sensors, view);
      break;
    case 'probes':
      drawProbes(ctx, sim, item.sensors);
      break;
    case 'ghost':
      drawGhost(ctx, config, item.pose, view);
      break;
  }
}

/**
 * The widths of the texts that were measured so far, for each font they were measured in.
 *
 * Placing the names of the zones needs the width of every name, and during a match the stage is
 * painted sixty times a second while the names stay what they are: a name is measured once and
 * its width is kept. The widths hold as long as the letters do - one letter as wide as before
 * (it changes once, when the website's font has loaded; the ruler of the view from above keeps
 * its numbers by the same sign).
 */
const measured = new Map<string, { letter: number; widths: Map<string, number> }>();
/** (two fonts are measured in: the names of the zones and the name of the card. Should there ever be many, the kept widths start again.) */
const FONTS_KEPT = 8;

/** The measure for texts written in `font`, which `ctx` is set to: the width of a text, from the kept ones where it is there. */
function textWidths(ctx: CanvasRenderingContext2D, font: string): (text: string) => number {
  const letter = ctx.measureText('0').width;
  let kept = measured.get(font);
  if (!kept || kept.letter !== letter) {
    if (measured.size >= FONTS_KEPT) measured.clear();
    kept = { letter, widths: new Map() };
    measured.set(font, kept);
  }
  const { widths } = kept;
  return (text) => {
    let width = widths.get(text);
    if (width === undefined) {
      width = ctx.measureText(text).width;
      widths.set(text, width);
    }
    return width;
  };
}
