'use client';

/**
 * The real 3D view of the stage, laid over the canvas of StageCanvas.tsx.
 *
 * The stage has always had two pictures, both drawn on one 2D canvas: seen from above, and tilted
 * (the "3D view" of ../relief.ts). This layer is a third one for a browser that can draw with the
 * graphics card (WebGL 2): where the student has chosen the 3D view it covers the tilted picture
 * with a real 3D picture of the same match - a robot that looks like the robot, light and
 * shadow, and a camera that can be moved. It shows what the simulation holds and changes nothing
 * in it.
 *
 * What it puts on the stage:
 *   - a holder for the WebGL canvas, which lets every pointer through: the 2D canvas under it stays
 *     the one that is pressed, focused and named, so dragging the robot, the wheel and the keyboard
 *     work as they always did (StageCanvas asks this layer which point of the floor is under the
 *     pointer: see Stage3DHandle);
 *   - a short column of camera buttons on the right edge of the mat.
 *
 * The 3D code itself (three.js, the models) is in ./world3d.ts and is fetched only when this
 * layer first needs it; until it has arrived, and whenever the graphics card gives up, the tilted
 * picture under the layer is what the student sees. A student on a slow device can go back to
 * that picture with the last button of the column; the choice is remembered on the device
 * (./availability.ts).
 *
 * When it goes wrong there are two cases. The browser cannot make the 3D picture at all (no
 * renderer, or a frame that throws): the layer says so to StageCanvas, which takes it off the
 * stage, and no stage of this visit tries again. The picture was there and went away (the
 * graphics card took it back, or the 3D code could not be fetched): the tilted picture is shown,
 * and the last button of the column makes a new 3D picture when the student presses it.
 *
 * The words of the buttons come from the word table (../text): this file has none of its own.
 */
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode, type Ref, type RefObject } from 'react';
import type { Vec2 } from '../../core/geometry';
import type { Pose, Simulation, ZoneOverlay } from '../../core/types';
import type { StageOptions } from '../render';
import { useScreenText } from '../text/context';
import type { Trail } from '../trail';
import { loadStage3DChoice, prefersReducedMotion, report3DFailed, saveStage3DChoice, type Stage3DChoice } from './availability';
import type { CameraMode } from './camera-modes';
import type { World3D } from './world3d';

/** What StageCanvas asks of the 3D view (all of it answers "no" while the 3D picture is not on the screen). */
export interface Stage3DHandle {
  /** true while the 3D picture is what the student sees */
  shown(): boolean;
  /** the point of the floor under a point of the stage (pixels from its top-left corner), or null when it shows no floor */
  floorPoint(x: number, y: number): Vec2 | null;
  /**
   * Is a robot that stands at `pose` under a point of the stage (pixels from its top-left corner)?
   * It is asked by the pixel, not by the point of the floor: seen from low down, the upper part
   * of the robot stands against the sky, where the pointer has no floor under it.
   */
  robotAt(pose: Pose, x: number, y: number, tolerance: number): boolean;
  /** the point of the stage (pixels) where a robot at `pose` stands on the floor; null when that place is not in front of the camera */
  footPixel(pose: Pose): Vec2 | null;
  /** from which side of the mat the camera looks, in quarter turns: 0 = its lower edge, 1 = its right edge, 2 = its upper edge, 3 = its left edge */
  quarter(): number;
  /**
   * A mouse was pressed on the stage where there is nothing to take hold of: from now on it
   * turns the camera. Answers true when it does (the caller then keeps the pointer for it).
   */
  turnStart(pointerId: number, pointerType: string, clientX: number, clientY: number): boolean;
  /** the pointer moved; true when it is the one that turns the camera */
  turnMove(pointerId: number, clientX: number, clientY: number): boolean;
  /** the pointer was let go; true when it was the one that turned the camera */
  turnEnd(pointerId: number): boolean;
  /**
   * The robot is held by the pointer (true) or was let go (false). While it is held the camera
   * stays where it is: a camera that follows the robot would move the floor under the pointer.
   */
  hold(on: boolean): void;
}

export interface Stage3DLayerProps {
  simRef: RefObject<Simulation<unknown>>;
  trail: Trail;
  subscribeFrame: (listener: (changed: boolean) => void) => () => void;
  options: StageOptions;
  overlays: ZoneOverlay[];
  placing: boolean;
  ghost: Pose | null;
  /** how much of the table round the mat is shown, in mm (as the view from above) */
  margin: number;
  /** false while the stage must show another view (the ruler is on): the layer keeps what it has and shows nothing */
  active: boolean;
  /** the 2D canvas of the stage: the one the pointer presses (two fingers on it move the camera) */
  surface: RefObject<HTMLCanvasElement | null>;
  /** told whenever the 3D picture comes on the screen or leaves it */
  onShown: (shown: boolean) => void;
  /** told when this browser turns out not to be able to make the 3D picture: the stage then takes the layer away for good */
  onFailed: () => void;
  handle: Ref<Stage3DHandle>;
}

/** The look of a camera button: the buttons that lie on the mat (MAT_BUTTON in ../SimulatorApp.tsx), square. */
const CAMERA_BUTTON =
  'relative inline-flex h-6 w-6 select-none items-center justify-center rounded-lg bg-ink-950/80 text-white shadow-md ring-1 ring-inset ring-white/30 transition hover:bg-ink-950 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-400 pointer-coarse:h-7 pointer-coarse:w-7';

/** A small picture for a button (16 x 16, drawn with the colour of the text). */
function Icon(props: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {props.children}
    </svg>
  );
}

/** The picture of each place of the camera: the whole mat, behind the robot, close to it. */
const MODE_ICON: Record<CameraMode, ReactNode> = {
  field: (
    <>
      <path d="M2.5 5.5 5 3h6l2.5 2.5v6.5h-11z" />
      <path d="M2.5 8.5h11M8 3v9" strokeWidth="1" />
    </>
  ),
  follow: (
    <>
      <rect x="5" y="7.5" width="6" height="5.5" rx="1" />
      <path d="M8 6V2.5M6 4.2 8 2.3l2 1.9" />
    </>
  ),
  close: (
    <>
      <circle cx="7" cy="7" r="4" />
      <path d="m10 10 3.5 3.5M5.4 7h3.2M7 5.4v3.2" />
    </>
  ),
};

export function Stage3DLayer(props: Stage3DLayerProps) {
  const { simRef, trail, subscribeFrame, surface, onShown } = props;
  const text = useScreenText();
  const holderRef = useRef<HTMLDivElement>(null);
  const worldRef = useRef<World3D | null>(null);
  /** the pointer that turns the camera, with the place it was last seen */
  const turnRef = useRef<{ pointerId: number; x: number; y: number } | null>(null);
  /** the robot is held by the pointer (kept here too: the 3D world may be made while it is held) */
  const heldRef = useRef(false);
  /** true when a frame must be painted although the simulation did not change */
  const dirtyRef = useRef(true);
  const propsRef = useRef(props);
  useEffect(() => {
    propsRef.current = props;
    dirtyRef.current = true;
  });

  // The saved choice of this device. (Read once: the first picture of the page is the same on the
  // server and in the browser, because this layer is only put on the stage after the page is up.)
  const [choice, setChoice] = useState(loadStage3DChoice);
  const choiceRef = useRef(choice);
  /** The student chose: remembered on the device where it can be, and on this screen in any case. */
  const choose = useCallback((part: Partial<Stage3DChoice>) => {
    saveStage3DChoice(part);
    choiceRef.current = { ...choiceRef.current, ...part };
    setChoice(choiceRef.current);
  }, []);
  /** the 3D code is here and its world is made */
  const [ready, setReady] = useState(false);
  /** this browser cannot make the 3D picture: the tilted picture stays, for the rest of the visit */
  const [failed, setFailed] = useState(false);
  /** the 3D picture went away (the graphics card took it back, or its code could not be fetched): the tilted picture is shown until the student asks for a new one */
  const [lost, setLost] = useState(false);
  const fail = useCallback(() => {
    // (no stage of this visit tries again: see ./availability.ts)
    report3DFailed();
    setFailed(true);
    propsRef.current.onFailed();
  }, []);

  const wanted = choice.wanted && !failed && !lost;
  const shown = wanted && ready && props.active;

  /** Paints a frame when there is something new to see (`changed`: the simulation is not what it was at the last frame). */
  const paint = useCallback(
    (changed: boolean) => {
      const world = worldRef.current;
      const p = propsRef.current;
      if (!world || !p.active) return;
      const dirty = dirtyRef.current;
      dirtyRef.current = false;
      try {
        world.frame({ sim: simRef.current, options: p.options, overlays: p.overlays, trail, placing: p.placing, ghost: p.ghost, margin: p.margin }, changed || dirty);
      } catch (error) {
        // (a frame that cannot be painted would leave a frozen picture over a match that goes on: the tilted picture is shown instead)
        console.error(error);
        fail();
      }
    },
    [fail, simRef, trail],
  );

  // ---- the 3D world: fetched and made when first wanted, let go of when no longer wanted
  useEffect(() => {
    const holder = holderRef.current;
    if (!wanted || !holder) return;
    let gone = false;
    let world: World3D | null = null;
    const lose = () => {
      if (!gone) setLost(true);
    };
    import('./world3d').then(({ World3D: Make }) => {
      if (gone) return;
      try {
        world = new Make(holder, { mode: choiceRef.current.look, reducedMotion: prefersReducedMotion(), onLost: lose });
      } catch (error) {
        // (the browser said it can draw with the graphics card and then could not)
        console.error(error);
        fail();
        return;
      }
      worldRef.current = world;
      // (a robot that is held at this very moment keeps the camera still from the first picture on)
      if (heldRef.current) world.hold(true);
      // (the first picture is painted before the layer is shown: the stage never shows an empty canvas)
      paint(true);
      setReady(true);
      // (the 3D code could not be fetched - the network, most likely: it can be asked for again)
    }, lose);
    return () => {
      gone = true;
      worldRef.current = null;
      turnRef.current = null;
      world?.dispose();
      setReady(false);
    };
  }, [wanted, paint, fail]);

  // ---- StageCanvas is told whether the 3D picture is on the screen
  useEffect(() => {
    onShown(shown);
    return () => onShown(false);
  }, [shown, onShown]);

  // ---- paint: on the frames of the run loop, as the 2D canvas does
  useEffect(() => subscribeFrame(paint), [paint, subscribeFrame]);

  // ---- two fingers on the stage move the camera: apart and together = closer and further, along = turn and tilt
  // (One finger is left alone: on the robot it drags the robot, anywhere else it scrolls the page.)
  useEffect(() => {
    const canvas = surface.current;
    if (!canvas || !shown) return;
    let last: { x: number; y: number; spread: number } | null = null;
    // (the fingers that are on the stage: one that rests elsewhere on the page does not count)
    const read = (event: TouchEvent) => {
      const a = event.targetTouches[0]!;
      const b = event.targetTouches[1]!;
      return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, spread: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) };
    };
    const onStart = (event: TouchEvent) => {
      // (while one finger holds the robot, a second one does not move the camera: the floor would move under the first)
      if (event.targetTouches.length !== 2 || !worldRef.current || heldRef.current) {
        last = null;
        return;
      }
      if (event.cancelable) event.preventDefault();
      last = read(event);
    };
    const onMove = (event: TouchEvent) => {
      const world = worldRef.current;
      if (heldRef.current) last = null;
      if (!last || !world || event.targetTouches.length !== 2) return;
      if (event.cancelable) event.preventDefault();
      const now = read(event);
      world.dragBy(now.x - last.x, now.y - last.y);
      if (last.spread > 0 && now.spread > 0) world.zoomBy(last.spread / now.spread);
      last = now;
    };
    const onEnd = () => {
      last = null;
    };
    canvas.addEventListener('touchstart', onStart, { passive: false });
    canvas.addEventListener('touchmove', onMove, { passive: false });
    canvas.addEventListener('touchend', onEnd);
    canvas.addEventListener('touchcancel', onEnd);
    return () => {
      canvas.removeEventListener('touchstart', onStart);
      canvas.removeEventListener('touchmove', onMove);
      canvas.removeEventListener('touchend', onEnd);
      canvas.removeEventListener('touchcancel', onEnd);
    };
  }, [surface, shown]);

  // ---- what StageCanvas asks
  const shownRef = useRef(shown);
  useEffect(() => {
    shownRef.current = shown;
  });
  useImperativeHandle(
    props.handle,
    (): Stage3DHandle => {
      const world = () => (shownRef.current ? worldRef.current : null);
      return {
        shown: () => world() !== null,
        floorPoint: (x, y) => world()?.floorPoint(x, y) ?? null,
        robotAt: (pose, x, y, tolerance) => world()?.robotAt(simRef.current.robotConfig, pose, x, y, tolerance) ?? false,
        footPixel: (pose) => world()?.footPixel(pose) ?? null,
        quarter: () => world()?.quarter() ?? 0,
        turnStart: (pointerId, pointerType, clientX, clientY) => {
          // (a finger scrolls the page, a pen writes like a finger: only a mouse turns the camera by dragging)
          if (!world() || pointerType !== 'mouse') return false;
          turnRef.current = { pointerId, x: clientX, y: clientY };
          return true;
        },
        turnMove: (pointerId, clientX, clientY) => {
          const turn = turnRef.current;
          if (!turn || turn.pointerId !== pointerId) return false;
          world()?.dragBy(clientX - turn.x, clientY - turn.y);
          turn.x = clientX;
          turn.y = clientY;
          return true;
        },
        turnEnd: (pointerId) => {
          if (turnRef.current?.pointerId !== pointerId) return false;
          turnRef.current = null;
          return true;
        },
        hold: (on) => {
          heldRef.current = on;
          worldRef.current?.hold(on);
        },
      };
    },
    [simRef],
  );

  // ---- the buttons
  const nextMode = () => {
    const world = worldRef.current;
    if (world) choose({ look: world.nextMode() });
  };
  const press = (act: (world: World3D) => void) => () => {
    const world = worldRef.current;
    if (world) act(world);
  };
  const setWanted = (on: boolean) => () => {
    // (asking for the full picture also asks for a new one after the last one went away)
    if (on) setLost(false);
    choose({ wanted: on });
  };
  const mode = choice.look;
  const modeName = mode === 'field' ? text.cameraWhole : mode === 'follow' ? text.cameraBehind : text.cameraNear;

  return (
    <>
      {/* (the frame the keyboard focus draws round the stage belongs to the 2D canvas under this holder: it is drawn here too, or it would be covered) */}
      {/* (the holder is always there, shown or not: the 3D world keeps its canvas in it) */}
      <div
        ref={holderRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden rounded-card peer-focus-visible:outline-4 peer-focus-visible:-outline-offset-4 peer-focus-visible:outline-brand-400 ${shown ? '' : 'invisible'}`}
      />
      {props.active && !failed && (
        <div role="group" aria-label={text.cameraTools} className="absolute right-0.5 top-1/2 flex -translate-y-1/2 flex-col gap-0.5">
          {shown && (
            <>
              <button type="button" className={CAMERA_BUTTON} onClick={nextMode} aria-label={modeName} title={text.cameraNextHint}>
                <Icon>{MODE_ICON[mode]}</Icon>
              </button>
              <button type="button" className={CAMERA_BUTTON} onClick={press((w) => w.turnBy(-1))} aria-label={text.cameraLeft} title={text.cameraTurnHint}>
                <Icon>
                  <path d="M12.5 11a5 5 0 1 0-9-3" />
                  <path d="M1.8 5.6 3.4 8.2 6 6.8" />
                </Icon>
              </button>
              <button type="button" className={CAMERA_BUTTON} onClick={press((w) => w.turnBy(1))} aria-label={text.cameraRight} title={text.cameraTurnHint}>
                <Icon>
                  <path d="M3.5 11a5 5 0 1 1 9-3" />
                  <path d="M14.2 5.6 12.6 8.2 10 6.8" />
                </Icon>
              </button>
              <button type="button" className={CAMERA_BUTTON} onClick={press((w) => w.zoomStep(-1))} aria-label={text.cameraCloser} title={text.cameraCloser}>
                <Icon>
                  <path d="M8 3.5v9M3.5 8h9" />
                </Icon>
              </button>
              <button type="button" className={CAMERA_BUTTON} onClick={press((w) => w.zoomStep(1))} aria-label={text.cameraFurther} title={text.cameraFurther}>
                <Icon>
                  <path d="M3.5 8h9" />
                </Icon>
              </button>
            </>
          )}
          {choice.wanted && !lost ? (
            <button type="button" className={CAMERA_BUTTON} onClick={setWanted(false)} aria-label={text.plainPicture} title={text.plainPicture}>
              <Icon>
                <path d="M2.5 11.5 5 5h6l2.5 6.5z" />
              </Icon>
            </button>
          ) : (
            <button type="button" className={CAMERA_BUTTON} onClick={setWanted(true)} aria-label={text.fullPicture} title={text.fullPicture}>
              <Icon>
                <path d="M8 2 13.5 5v6L8 14 2.5 11V5z" />
                <path d="M2.5 5 8 8l5.5-3M8 8v6" />
              </Icon>
            </button>
          )}
        </div>
      )}
    </>
  );
}
