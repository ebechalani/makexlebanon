'use client';

/**
 * The stage: a canvas that shows the mat, the game elements and the robot.
 *
 * It redraws on the animation frames of the run loop (useSimulation) and reads the simulation
 * directly, so it never waits for React. It is sharp on high-resolution screens
 * (devicePixelRatio) and follows the size of its container.
 *
 * Before the start signal the robot can be placed with the pointer: drag = move, mouse wheel on
 * the robot = turn (hold Shift for 1 degree steps). With the keyboard: arrow keys move, Q / E turn.
 * On a touch screen a finger on the robot drags it; a finger anywhere else on the stage scrolls
 * the page as usual.
 *
 * While the ruler is on (props.ruler is not null) the pointer belongs to the ruler instead: a
 * click or a tap on the mat sets a point, a point can be dragged, and the robot stays where it
 * is - otherwise a click on the robot could not start a measurement there. The wheel and the
 * keyboard still move the robot. What the points mean, and the rules of the pointer (when a
 * press takes hold of a point and when it sets a new one), are in ./ruler.ts.
 *
 * The stage has two views: seen from above, as it always was (drawStage in ./render.ts), and
 * tilted - the "3D view" (drawStageRelief in ./relief-paint.ts) - when the screen asks for it
 * with options.relief. Which of the two is shown is decided in one place, showsRelief() in
 * ./stage-view.ts: a screen that asks for nothing, the ruler while it is on, and a game with
 * drawings of its own all get the view from above. In the tilted view the pointer means the point
 * of the FLOOR under it, and the robot is taken hold of on its picture, which stands above its
 * place on the floor (./relief.ts). The keyboard is the same in both views: the arrow keys move
 * the robot along the mat.
 *
 * A browser that can draw with the graphics card shows the 3D view as a real 3D picture, with a
 * camera that can be moved (./stage3d/Stage3DLayer.tsx): a layer over this canvas, which stays
 * the one that is pressed, focused and named. While that layer shows its picture, nothing is
 * painted here, and the pointer asks the layer which point of the floor it is over and whether
 * the robot is under it; a mouse that is pressed where there is nothing to take hold of turns the
 * camera, and the arrow keys move the robot the way the student sees the arrows point, from
 * whichever side of the mat the camera looks. Without such a browser, while the 3D code is on
 * its way, and whenever the graphics card gives up, the tilted picture is what is seen - as it
 * always was.
 */
import { memo, useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react';
import type { Vec2 } from '../core/geometry';
import type { Pose, Simulation, ZoneOverlay } from '../core/types';
import { fitRelief, project, reliefRobotHit, reliefToMat, type ReliefView } from './relief';
import { drawStageRelief } from './relief-paint';
import { drawStage, fitView, MatPainter, robotHit, STAGE_MARGIN, viewToMat, type StageOptions, type StagePainters, type StageScene, type StageView } from './render';
import { addRulerPoint, dragRulerPoint, isRulerClick, rulerClick, rulerHold, type Ruler, type RulerHold, type RulerPointer } from './ruler';
import { canShow3D } from './stage3d/availability';
import { Stage3DLayer, type Stage3DHandle } from './stage3d/Stage3DLayer';
import { showsRelief } from './stage-view';
import { useScreenText } from './text/context';
import type { Trail } from './trail';

export interface StageCanvasProps {
  simRef: RefObject<Simulation<unknown>>;
  trail: Trail;
  subscribeFrame: (listener: (changed: boolean) => void) => () => void;
  options: StageOptions;
  overlays: ZoneOverlay[];
  /** the robot may be placed (before the start signal) */
  placing: boolean;
  /** a wanted start pose that is not allowed (drawn as a red outline), or null */
  ghost: Pose | null;
  /** the student moved the robot to `pose`; `phase` is 'end' when the pointer was released */
  onPlace: (pose: Pose, phase: 'move' | 'end') => void;
  /** the student turned the robot by this many degrees (clockwise positive) */
  onRotate: (degrees: number) => void;
  /** the measuring line while the ruler is on; null while it is off */
  ruler: Ruler | null;
  /** the student set or moved a point of the ruler */
  onRuler: (ruler: Ruler) => void;
  /**
   * How much of the table around the mat the stage shows, in mm (left out: STAGE_MARGIN in
   * ./render.ts). A game in which the robot can drive off the mat shows the whole strip of table
   * on which it can still move.
   */
  margin?: number;
  /** the game's own drawings of the robot, the elements, the walls and the ground (left out: the mBot2 games' drawings) */
  painters?: StagePainters;
}

/** How far outside the robot (mm) a click still grabs it - fingers are thicker than a mouse pointer. */
const GRAB_TOLERANCE = 14;
/** Wheel movement (pixels) that counts as one turning step: less than one notch of any mouse wheel. */
const WHEEL_STEP = 30;
/** Shortest time between two turning steps (ms), so that a trackpad swipe does not spin the robot. */
const WHEEL_PAUSE = 90;
/** A half-finished wheel movement is forgotten after this long (ms). */
const WHEEL_FORGET = 300;

/** The three pictures of the stage: from above, tilted (drawn by hand), and the real 3D view. */
type StageViewKind = 'top' | 'tilted' | '3d';

/** The robot while the pointer holds it (see dragRef in the stage). */
interface HeldRobot {
  pointerId: number;
  /** in the two drawn views: from the place of the robot to the point of the mat under the pointer (mm) */
  dx: number;
  dy: number;
  /** in the real 3D view: from the place where the robot stands in the picture to the pointer (screen pixels) */
  px: number;
  py: number;
  heading: number;
  /** the view the distance above was taken in */
  view: StageViewKind;
  /** where the pointer was last seen (pixels of the page) */
  clientX: number;
  clientY: number;
  /** the place last asked for */
  x: number;
  y: number;
}

/** What the ruler takes a pointer for: a mouse is exact, everything else (finger, pen) is a finger. */
function rulerPointer(pointerType: string): RulerPointer {
  return pointerType === 'mouse' ? 'mouse' : 'finger';
}

/**
 * A press on the stage while the ruler is on, from pointer down to pointer up:
 *   'tap'   a finger on free mat: it sets a point when it is lifted without having moved (it may be scrolling the page);
 *   'hold'  the pointer is on a point of the line: the point is dragged once the pointer moves,
 *           and a press that does not move is a click (see rulerClick in ./ruler.ts);
 *   'drag'  the point is being dragged.
 */
interface RulerPress {
  pointerId: number;
  pointer: RulerPointer;
  kind: 'tap' | 'hold' | 'drag';
  /** the point that is held or dragged (not used for a tap) */
  hold: RulerHold;
  /** where the pointer came down, in pixels of the window */
  x: number;
  y: number;
}

function StageCanvasImpl(props: StageCanvasProps) {
  const { simRef, trail, subscribeFrame } = props;
  const margin = props.margin ?? STAGE_MARGIN;
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewRef = useRef<StageView | null>(null);
  /**
   * The tilted view that goes with the view from above in viewRef, from the moment it is first
   * asked for (see reliefNow). It is kept together with what it was made from: where the tilted
   * mat sits depends on the size of the stage and on what stands on the field (fitRelief in
   * ./relief.ts), so a new size and a new simulation each get a new one.
   */
  const reliefRef = useRef<{ top: StageView; sim: Simulation<unknown>; view: ReliefView } | null>(null);
  /** true when the picture must be redrawn although the simulation did not change */
  const dirtyRef = useRef(true);
  /**
   * The robot while it is held: how far the point under the pointer is from its place (dx, dy, in
   * mm on the mat) - or, in the real 3D view, how far the pointer is from the place where the
   * robot stands on the floor of the picture (px, py, in screen pixels: see holdFrom) - and, for
   * a change of view during the drag (see sameView), the view that distance was taken in, where
   * the pointer was last seen (screen pixels) and the place last asked for.
   */
  const dragRef = useRef<HeldRobot | null>(null);
  const wheelRef = useRef({ travelled: 0, lastEvent: 0, lastStep: 0 });
  /**
   * The ruler as it is at this very moment. The pointer can move again before React has drawn
   * the screen with the point that was just set, so the handlers below read the ruler here and
   * not in the props.
   */
  const rulerRef = useRef<Ruler | null>(props.ruler);
  /** the press that is going on while the ruler is on (pointer down, not yet up) */
  const rulerPressRef = useRef<RulerPress | null>(null);
  /** the real 3D view, while its layer is on the stage (see stage3dNow) */
  const stage3dRef = useRef<Stage3DHandle>(null);
  /**
   * Can this browser draw the real 3D view? Asked once the page is up - never while the page is
   * made on the server, so that both make the same first picture.
   */
  const [can3d, setCan3d] = useState(false);
  useEffect(() => setCan3d(canShow3D()), []);
  /** The layer found that this browser cannot make the 3D picture after all: it is taken off the stage, and the tilted picture stays. */
  const onFailed3d = useCallback(() => setCan3d(false), []);
  /** true while the real 3D picture is what the student sees (the layer says so) */
  const [shown3d, setShown3d] = useState(false);
  const onShown3d = useCallback((shown: boolean) => {
    setShown3d(shown);
    // (the picture under the layer is painted again as soon as the layer is gone)
    dirtyRef.current = true;
  }, []);

  // (the numbers of the ruler on the mat are written in the words of the screen)
  const text = useScreenText();
  const propsRef = useRef(props);
  const textRef = useRef(text);
  useEffect(() => {
    propsRef.current = props;
    textRef.current = text;
    rulerRef.current = props.ruler;
    dirtyRef.current = true;
  });

  const [painter] = useState(() => new MatPainter(simRef.current.game.mat.vector));
  /**
   * The mat painter of the tilted view, made when that view is first drawn. A painter keeps one
   * copy of the mat picture, in the size it was last asked for: with a painter for each view, a
   * switch between the two never makes a copy again. (A screen that never shows the tilted view
   * never makes this one.)
   */
  const reliefPainterRef = useRef<MatPainter | null>(null);
  /** the mat picture once it has loaded: a painter that is made later gets it at once */
  const matImageRef = useRef<HTMLImageElement | null>(null);
  const reliefPainter = useCallback((): MatPainter => {
    let made = reliefPainterRef.current;
    if (!made) {
      made = new MatPainter(simRef.current.game.mat.vector);
      if (matImageRef.current) made.setImage(matImageRef.current);
      reliefPainterRef.current = made;
    }
    return made;
  }, [simRef]);

  // ---- the mat picture (until it has loaded, the drawn version of the mat is shown)
  const imageUrl = simRef.current.game.mat.imageUrl;
  useEffect(() => {
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      matImageRef.current = image;
      painter.setImage(image);
      reliefPainterRef.current?.setImage(image);
      dirtyRef.current = true;
    };
    image.src = imageUrl;
    return () => {
      image.onload = null;
    };
  }, [imageUrl, painter]);

  // ---- follow the size of the container and the pixel density of the screen
  useEffect(() => {
    const wrap = wrapRef.current;
    const canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const resize = () => {
      const rect = wrap.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      const dpr = window.devicePixelRatio || 1;
      const w = Math.max(1, Math.round(rect.width * dpr));
      const h = Math.max(1, Math.round(rect.height * dpr));
      if (canvas.width !== w) canvas.width = w;
      if (canvas.height !== h) canvas.height = h;
      const mat = simRef.current.game.mat;
      viewRef.current = fitView(rect.width, rect.height, mat.width, mat.height, dpr, margin);
      dirtyRef.current = true;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);
    // zooming the page or moving the window to another screen changes devicePixelRatio
    window.addEventListener('resize', resize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', resize);
    };
  }, [simRef, margin]);

  // ---- which of the two views
  /**
   * The tilted view while the stage is shown in it; null while the stage is seen from above, as
   * it always was. The painter and the pointer both ask here, so that a click always means what
   * is seen at that moment. (When the tilted view is shown is decided in ./stage-view.ts.)
   */
  const reliefNow = useCallback((): ReliefView | null => {
    const p = propsRef.current;
    const top = viewRef.current;
    if (!top || !showsRelief(p.options, rulerRef.current !== null, p.painters !== undefined)) {
      // (nothing of a match that is over is kept for a view that is not shown)
      reliefRef.current = null;
      return null;
    }
    const sim = simRef.current;
    const kept = reliefRef.current;
    if (kept && kept.top === top && kept.sim === sim) return kept.view;
    const view = fitRelief(top, sim.game.mat.height, sim);
    reliefRef.current = { top, sim, view };
    return view;
  }, [simRef]);

  /**
   * The real 3D view while it is what the student sees; null otherwise. It is only ever shown
   * in place of the tilted view, so everything that asks reliefNow asks here first.
   */
  const stage3dNow = useCallback((): Stage3DHandle | null => {
    const layer = stage3dRef.current;
    return layer && layer.shown() && reliefNow() !== null ? layer : null;
  }, [reliefNow]);

  /** Which of the three pictures is shown at this moment. */
  const viewKind = useCallback((): StageViewKind => (stage3dNow() ? '3d' : reliefNow() ? 'tilted' : 'top'), [reliefNow, stage3dNow]);

  // ---- draw
  useEffect(
    () =>
      subscribeFrame((changed) => {
        if (!changed && !dirtyRef.current) return;
        const canvas = canvasRef.current;
        const view = viewRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !view || !ctx) return;
        dirtyRef.current = false;
        // (the real 3D view paints itself, over this canvas: nothing is drawn under it)
        if (stage3dNow()) return;
        const p = propsRef.current;
        const scene: StageScene = {
          sim: simRef.current,
          view,
          options: p.options,
          mat: painter,
          trail,
          overlays: p.overlays,
          placing: p.placing,
          ghost: p.ghost,
          ruler: rulerRef.current,
          painters: p.painters,
          text: textRef.current,
        };
        const relief = reliefNow();
        if (relief) drawStageRelief(ctx, scene, relief, reliefPainter());
        else drawStage(ctx, scene);
      }),
    [painter, reliefNow, reliefPainter, simRef, stage3dNow, subscribeFrame, trail],
  );

  // ---- placing the robot
  /** The point of the mat under the pointer. In the tilted view and in the real 3D view: the point of the FLOOR under it. */
  const matPoint = useCallback(
    (clientX: number, clientY: number): Vec2 | null => {
      const canvas = canvasRef.current;
      const view = viewRef.current;
      if (!canvas || !view) return null;
      const rect = canvas.getBoundingClientRect();
      // (in the real 3D view the layer knows where its camera stands: null where the pointer is over no floor)
      const layer = stage3dNow();
      if (layer) return layer.floorPoint(clientX - rect.left, clientY - rect.top);
      const relief = reliefNow();
      return relief ? reliefToMat(relief, clientX - rect.left, clientY - rect.top) : viewToMat(view, clientX - rect.left, clientY - rect.top);
    },
    [reliefNow, stage3dNow],
  );

  /** The size of one screen pixel on the mat (mm), at the size the mat is shown now. */
  const mmPerPixel = useCallback((): number => {
    const view: StageView | null = viewRef.current;
    return view ? 1 / view.scale : 0;
  }, []);

  /**
   * Is `point` (a point of the mat, as matPoint gives it) on a robot that stands at `pose`? For
   * the two views drawn on this canvas. Seen from above: inside the outline of the robot. In the
   * tilted view the robot is drawn as high as it is, so its picture stands above its place on the
   * floor: the pointer is on the robot when it is anywhere on that picture - its top, its sides -
   * although the point of the floor under the pointer may then lie behind the robot
   * (reliefRobotHit in ./relief.ts).
   */
  const hitsRobot = useCallback(
    (pose: Pose, point: Vec2, tolerance = 0): boolean => {
      const config = simRef.current.robotConfig;
      const relief = reliefNow();
      if (!relief) return robotHit(config, pose, point, tolerance);
      // (back to the pixel the point was read from: the picture of the robot is asked about that pixel)
      const pixel = project(relief, point.x, point.y);
      return reliefRobotHit(config, pose, relief, pixel.x, pixel.y, tolerance);
    },
    [reliefNow, simRef],
  );

  /**
   * Is a robot that stands at `pose` under the pointer? `point` is the point of the mat under the
   * pointer, as matPoint gives it. The real 3D view is asked about the pixel itself: its camera
   * can look from so low that the upper part of the robot stands against the sky, where the
   * pointer has no point of the floor under it (`point` is null there).
   */
  const pointerOnRobot = useCallback(
    (pose: Pose, clientX: number, clientY: number, point: Vec2 | null, tolerance = 0): boolean => {
      const canvas = canvasRef.current;
      const layer = stage3dNow();
      if (layer && canvas) {
        const rect = canvas.getBoundingClientRect();
        return layer.robotAt(pose, clientX - rect.left, clientY - rect.top, tolerance);
      }
      return point !== null && hitsRobot(pose, point, tolerance);
    },
    [hitsRobot, stage3dNow],
  );

  /**
   * The pose under the pointer that can be grabbed: the red outline first, then the robot itself.
   * (The red outline is the robot as it would stand there: it is taken hold of as the robot is.)
   */
  const grabbable = useCallback(
    (clientX: number, clientY: number, point: Vec2 | null): Pose | null => {
      const p = propsRef.current;
      if (!p.placing) return null;
      if (p.ghost && pointerOnRobot(p.ghost, clientX, clientY, point, GRAB_TOLERANCE)) return p.ghost;
      const pose = simRef.current.world.robot.pose;
      return pointerOnRobot(pose, clientX, clientY, point, GRAB_TOLERANCE) ? pose : null;
    },
    [pointerOnRobot, simRef],
  );

  // Touch screens: a finger that lands on the robot is kept for dragging it (the page must not
  // scroll away under it); a finger anywhere else scrolls the page as usual. Saying "do not
  // scroll" is only possible in a listener that is registered as not passive, which React's
  // own onTouchStart is not.
  // While the ruler is on, the same goes for a finger that lands on a point of the ruler.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (!touch || !event.cancelable) return;
      const point = matPoint(touch.clientX, touch.clientY);
      const ruler = rulerRef.current;
      const keep = ruler ? point !== null && rulerHold(ruler, point, 'finger', mmPerPixel()) !== null : grabbable(touch.clientX, touch.clientY, point) !== null;
      if (keep) event.preventDefault();
    };
    canvas.addEventListener('touchstart', onTouchStart, { passive: false });
    return () => canvas.removeEventListener('touchstart', onTouchStart);
  }, [grabbable, matPoint, mmPerPixel]);

  // ---- the ruler
  const changeRuler = (next: Ruler) => {
    if (next === rulerRef.current) return;
    rulerRef.current = next;
    dirtyRef.current = true;
    propsRef.current.onRuler(next);
  };

  /** The pose of the robot when `point` is on the robot, else null: a first ruler point set there snaps to its turning centre. */
  const robotUnder = (point: Vec2): Pose | null => {
    const pose = simRef.current.world.robot.pose;
    return hitsRobot(pose, point) ? { ...pose } : null;
  };

  /**
   * A press that takes hold of nothing. In the real 3D view a mouse turns the camera with it,
   * until its button is let go; in the other views, and for a finger (which scrolls the page),
   * nothing happens.
   */
  const turnCamera = (event: PointerEvent<HTMLCanvasElement>) => {
    const layer = stage3dNow();
    if (!layer || !layer.turnStart(event.pointerId, event.pointerType, event.clientX, event.clientY)) return;
    event.preventDefault();
    const canvas = event.currentTarget;
    // (preventDefault also keeps the focus where it was: the stage takes it, as for any other press on it)
    canvas.focus({ preventScroll: true });
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // the pointer is already gone: the turn simply ends at the edge of the stage
    }
    canvas.style.cursor = 'grabbing';
  };

  const onPointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0 && event.pointerType === 'mouse') return;
    const point = matPoint(event.clientX, event.clientY);
    const canvas = event.currentTarget;

    const ruler = rulerRef.current;
    if (ruler) {
      // (the ruler lies on the view from above, where every pixel of the stage is a point of the mat)
      if (!point) return;
      // the keyboard focus comes to the stage, so that Escape (take the last point away) is heard here
      canvas.focus({ preventScroll: true });
      const pointer = rulerPointer(event.pointerType);
      const press = { pointerId: event.pointerId, pointer, x: event.clientX, y: event.clientY };
      const hold = rulerHold(ruler, point, pointer, mmPerPixel());
      if (hold) {
        // on a point: nothing changes yet. If the pointer moves, the point is dragged; if not, this was a click - see endRuler
        rulerPressRef.current = { ...press, kind: 'hold', hold };
      } else if (pointer === 'finger') {
        // a finger (or a pen) may be starting to scroll the page: only a tap sets a point - see endRuler
        rulerPressRef.current = { ...press, kind: 'tap', hold: { index: -1, dx: 0, dy: 0 } };
        return;
      } else {
        // a mouse sets the point at once and keeps hold of it, so that it can be put exactly before the button is let go
        const next = addRulerPoint(ruler, point, robotUnder(point), simRef.current.game.mat);
        if (next === ruler) return;
        changeRuler(next);
        rulerPressRef.current = { ...press, kind: 'drag', hold: { index: next.points.length - 1, dx: 0, dy: 0 } };
      }
      event.preventDefault();
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // the pointer is already gone: the drag simply ends at the edge of the stage
      }
      canvas.style.cursor = 'grabbing';
      return;
    }

    // How far the pointer is from the place of the robot is kept, and while the pointer moves
    // the robot keeps that distance: it does not jump at the first move. In the tilted view this
    // matters most - a pointer on the top of the robot is over a point of the floor some 50 mm
    // behind the place where the robot stands.
    const pose = grabbable(event.clientX, event.clientY, point);
    const drag: HeldRobot | null = pose && { pointerId: event.pointerId, dx: 0, dy: 0, px: 0, py: 0, heading: pose.heading, view: viewKind(), clientX: event.clientX, clientY: event.clientY, x: pose.x, y: pose.y };
    if (!drag || !holdFrom(drag)) {
      // (nothing to take hold of here: in the real 3D view a mouse then turns the camera)
      turnCamera(event);
      return;
    }
    event.preventDefault();
    // (preventDefault also keeps the focus where it was - on a button, very often: the stage takes it, so that the arrow keys and Q / E go on from here)
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    canvas.style.cursor = 'grabbing';
    // (a camera that follows the robot stands still while the robot is held: see Stage3DHandle.hold)
    stage3dRef.current?.hold(true);
    dragRef.current = drag;
  };

  /**
   * Takes the distance between the pointer and the held robot, in the view that is shown now:
   * the pointer where it was last seen, the robot where it was last put. In the two drawn views
   * it is the distance on the mat between the point under the pointer and the place of the robot.
   * In the real 3D view it is the distance on the SCREEN between the pointer and the place where
   * the robot stands on the floor of the picture: a pointer on the upper part of the robot may
   * have no floor under it at all (see pointerOnRobot), but the robot's own place has. Answers
   * false, and changes nothing, where there is no such distance to take.
   */
  const holdFrom = (drag: HeldRobot): boolean => {
    const canvas = canvasRef.current;
    const layer = stage3dNow();
    if (layer && canvas) {
      const foot = layer.footPixel({ x: drag.x, y: drag.y, heading: drag.heading });
      if (!foot) return false;
      const rect = canvas.getBoundingClientRect();
      drag.px = drag.clientX - rect.left - foot.x;
      drag.py = drag.clientY - rect.top - foot.y;
      drag.dx = 0;
      drag.dy = 0;
    } else {
      const point = matPoint(drag.clientX, drag.clientY);
      if (!point) return false;
      drag.px = 0;
      drag.py = 0;
      drag.dx = point.x - drag.x;
      drag.dy = point.y - drag.y;
    }
    drag.view = viewKind();
    return true;
  };

  /**
   * The view can change while the robot is held: the view button pressed with a second finger or
   * with the keyboard, the ruler switched on. The same pixel then means another point of the
   * floor, and with the old distance the robot would jump although the pointer did not move. So
   * the distance is taken again in the view that is shown now, at the pixel where the pointer was
   * last seen, from the place the robot was last put: it stays where it is, and follows the
   * pointer from there. (While the view stays the same nothing is changed here.)
   */
  const sameView = (drag: HeldRobot): void => {
    if (viewKind() === drag.view) return;
    // (a 3D layer that came onto the stage after the robot was taken hold of does not know that it is held: it is told, so that its camera stands still too)
    stage3dRef.current?.hold(true);
    holdFrom(drag);
  };

  /**
   * The place of the held robot for a pointer at this pixel of the page - kept, with the pixel,
   * for sameView. Null where the picture has no floor for it (the sky of the real 3D view): the
   * robot then stays where it was last put.
   */
  const dragTo = (drag: HeldRobot, clientX: number, clientY: number): Pose | null => {
    sameView(drag);
    drag.clientX = clientX;
    drag.clientY = clientY;
    const point = matPoint(clientX - drag.px, clientY - drag.py);
    if (!point) return null;
    drag.x = point.x - drag.dx;
    drag.y = point.y - drag.dy;
    return { x: drag.x, y: drag.y, heading: drag.heading };
  };

  /** The held robot is let go: at `place`, or (null) where it was last put. The match is always told, or the red outline would stay. */
  const letGo = (drag: HeldRobot, canvas: HTMLCanvasElement, place: Pose | null): void => {
    dragRef.current = null;
    stage3dRef.current?.hold(false);
    canvas.style.cursor = 'grab';
    propsRef.current.onPlace(place ?? { x: drag.x, y: drag.y, heading: drag.heading }, 'end');
  };

  const onPointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    // (The button was let go where this page could not see it - over a menu, in another window:
    // the turn is over. Without this the camera would follow a mouse that only passes by.)
    if (event.pointerType === 'mouse' && event.buttons === 0 && stage3dRef.current?.turnEnd(event.pointerId)) event.currentTarget.style.cursor = 'default';
    // (a mouse that turns the camera of the real 3D view does nothing else)
    if (stage3dRef.current?.turnMove(event.pointerId, event.clientX, event.clientY)) return;
    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId) {
      const place = dragTo(drag, event.clientX, event.clientY);
      if (place) propsRef.current.onPlace(place, 'move');
      return;
    }
    const point = matPoint(event.clientX, event.clientY);
    const ruler = rulerRef.current;
    if (ruler) {
      // (the ruler lies on the view from above, where every pixel of the stage is a point of the mat)
      if (!point) return;
      const press = rulerPressRef.current;
      if (press && press.pointerId === event.pointerId) {
        if (event.pointerType === 'mouse' && event.buttons === 0) {
          // The button was let go where this page could not see it (over a menu, in another
          // window): the press is over. Without this the point would follow a mouse that only passes by.
          rulerPressRef.current = null;
          try {
            event.currentTarget.releasePointerCapture(event.pointerId);
          } catch {
            // the canvas no longer holds the pointer: nothing to give back
          }
        } else {
          if (press.kind === 'hold' && !isRulerClick(Math.hypot(event.clientX - press.x, event.clientY - press.y), press.pointer)) press.kind = 'drag';
          if (press.kind === 'drag') changeRuler(dragRulerPoint(ruler, press.hold, point, robotUnder, simRef.current.game.mat));
          return;
        }
      }
      const onPoint = rulerHold(ruler, point, rulerPointer(event.pointerType), mmPerPixel()) !== null;
      event.currentTarget.style.cursor = onPoint ? 'grab' : 'crosshair';
      return;
    }
    event.currentTarget.style.cursor = grabbable(event.clientX, event.clientY, point) ? 'grab' : 'default';
  };

  /** The pointer was let go (`cancelled`: the browser took it away, for example to scroll the page). */
  const endRuler = (event: PointerEvent<HTMLCanvasElement>, cancelled: boolean): boolean => {
    const press = rulerPressRef.current;
    if (!press || press.pointerId !== event.pointerId) return false;
    rulerPressRef.current = null;
    if (press.kind !== 'tap') event.currentTarget.style.cursor = 'grab';
    // a press that did not move is a click or a tap: it sets a point (a dragged point is already where it belongs)
    const ruler = rulerRef.current;
    const point = matPoint(event.clientX, event.clientY);
    const still = isRulerClick(Math.hypot(event.clientX - press.x, event.clientY - press.y), press.pointer);
    if (ruler && point && still && !cancelled && press.kind !== 'drag') {
      changeRuler(rulerClick(ruler, point, press.pointer, mmPerPixel(), robotUnder(point), simRef.current.game.mat));
    }
    return true;
  };

  /** The browser took the pointer away without a "pointer up" (it does that for some menus and gestures): the press is over. */
  const onLostPointerCapture = (event: PointerEvent<HTMLCanvasElement>) => {
    if (rulerPressRef.current?.pointerId === event.pointerId) rulerPressRef.current = null;
    stage3dRef.current?.turnEnd(event.pointerId);
    // (a robot that is still held - after a "pointer up" it no longer is - is let go where it was last put)
    const drag = dragRef.current;
    if (drag && drag.pointerId === event.pointerId) letGo(drag, event.currentTarget, null);
  };

  const endDrag = (event: PointerEvent<HTMLCanvasElement>) => {
    if (stage3dRef.current?.turnEnd(event.pointerId)) {
      event.currentTarget.style.cursor = 'default';
      return;
    }
    if (endRuler(event, event.type === 'pointercancel')) return;
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    letGo(drag, event.currentTarget, dragTo(drag, event.clientX, event.clientY));
  };

  // the wheel listener must be able to stop the page from scrolling, which React's onWheel cannot
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      const p = propsRef.current;
      if (!p.placing) return;
      const point = matPoint(event.clientX, event.clientY);
      const onRobot =
        pointerOnRobot(simRef.current.world.robot.pose, event.clientX, event.clientY, point, GRAB_TOLERANCE) ||
        (p.ghost !== null && pointerOnRobot(p.ghost, event.clientX, event.clientY, point, GRAB_TOLERANCE));
      if (!onRobot) return;
      event.preventDefault();
      // with Shift held some browsers report the wheel as sideways scrolling
      const raw = event.deltaY !== 0 ? event.deltaY : event.deltaX;
      const pixels = event.deltaMode === 1 ? raw * 33 : event.deltaMode === 2 ? raw * 300 : raw;
      const wheel = wheelRef.current;
      const now = performance.now();
      if (now - wheel.lastEvent > WHEEL_FORGET) wheel.travelled = 0;
      wheel.lastEvent = now;
      wheel.travelled += pixels;
      // one notch of a mouse wheel = one step; a long trackpad swipe = a few steps
      if (Math.abs(wheel.travelled) < WHEEL_STEP || now - wheel.lastStep < WHEEL_PAUSE) return;
      const direction = Math.sign(wheel.travelled);
      wheel.travelled = 0;
      wheel.lastStep = now;
      p.onRotate(direction * (event.shiftKey ? 1 : 15));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [matPoint, pointerOnRobot, simRef]);

  const onKeyDown = (event: KeyboardEvent<HTMLCanvasElement>) => {
    const p = propsRef.current;
    if (!p.placing) return;
    const step = event.shiftKey ? 1 : 5;
    const base = p.ghost ?? simRef.current.world.robot.pose;
    const moves: Record<string, [number, number]> = {
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
    };
    const move = moves[event.key];
    if (move) {
      event.preventDefault();
      // In the real 3D view the camera may look from another side of the mat: the arrows move
      // the robot the way the student sees them point (the nearest quarter turn of the camera).
      const quarter = stage3dNow()?.quarter() ?? 0;
      const [dx, dy] = quarter === 1 ? [move[1], -move[0]] : quarter === 2 ? [-move[0], -move[1]] : quarter === 3 ? [-move[1], move[0]] : move;
      p.onPlace({ x: base.x + dx, y: base.y + dy, heading: base.heading }, 'end');
      return;
    }
    const key = event.key.toLowerCase();
    if (key === 'q' || key === 'e') {
      event.preventDefault();
      p.onRotate((key === 'q' ? -1 : 1) * (event.shiftKey ? 1 : 15));
    }
  };

  // what the canvas is, for a screen reader: it names the view that is shown (the question reliefNow asks)
  const tilted = showsRelief(props.options, props.ruler !== null, props.painters !== undefined);
  const real3d = tilted && shown3d;
  const canvasName = props.ruler
    ? text.matRuler
    : props.placing
      ? real3d
        ? text.mat3dPlacing
        : tilted
          ? text.matReliefPlacing
          : text.matPlacing
      : real3d
        ? text.mat3dWatching
        : tilted
          ? text.matReliefWatching
          : text.matWatching;
  // The layer of the real 3D view is on the stage as long as the student's choice is the 3D view
  // (also while the ruler shows the view from above for a moment: the layer then keeps what it
  // has made and shows nothing), on a screen without drawings of its own, in a browser that can
  // draw it.
  const layer3d = can3d && props.options.relief === true && props.painters === undefined;

  return (
    <div ref={wrapRef} className="relative h-full w-full overflow-hidden rounded-card bg-ink-600 shadow-inner">
      <canvas
        ref={canvasRef}
        tabIndex={0}
        role="img"
        aria-label={canvasName}
        // (the frame around the stage clips whatever is drawn outside the canvas, so the focus ring is drawn inside its edge)
        // ("peer": the layer of the real 3D view, which covers this canvas, draws the same ring while the focus is here)
        className="peer absolute inset-0 h-full w-full rounded-card focus-visible:outline-4 focus-visible:-outline-offset-4 focus-visible:outline-brand-400"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onLostPointerCapture={onLostPointerCapture}
        onKeyDown={onKeyDown}
      />
      {layer3d && (
        <Stage3DLayer
          handle={stage3dRef}
          simRef={simRef}
          trail={trail}
          subscribeFrame={subscribeFrame}
          options={props.options}
          overlays={props.overlays}
          placing={props.placing}
          ghost={props.ghost}
          margin={margin}
          active={tilted}
          surface={canvasRef}
          onShown={onShown3d}
          onFailed={onFailed3d}
        />
      )}
    </div>
  );
}

export const StageCanvas = memo(StageCanvasImpl);
