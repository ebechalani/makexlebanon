'use client';

/**
 * The stage of the Drone simulator (design 6.2, 7.5, 6.8): the field in 3D, 16:9, with what lies
 * over it -
 *
 *   the height gauge          along the left edge (./HeightGauge.tsx)
 *   the run clock             top left, right of the gauge
 *   the points                top right
 *   the camera switch         bottom left, right of the gauge
 *   the map from above        bottom right (./top-view.ts), redrawn with the 3D view
 *
 * The 3D canvas has as many pixels as its box times the screen's pixel ratio (at most 2), renewed
 * by a ResizeObserver; the camera, the view and the display list are ./view3d.ts's. The stage
 * draws on every frame of the loop while the run runs (subscribeFrame), and otherwise when what
 * it shows changes: a new snapshot, the camera, its size.
 *
 * Guards for a document without layout (jsdom, in the tests): without ResizeObserver the canvas is
 * sized once from its box; without a 2-D context nothing is drawn.
 *
 * For a screen reader the 3D view is a picture named by its camera and described by the field in
 * words (a hidden paragraph renewed with each snapshot: ./words.ts fieldInWords); the map from
 * above is hidden (it shows the same).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import type { DroneSim } from '../../drone/sim';
import { HeightGauge } from './HeightGauge';
import { CameraSwitch, RunClock, RunPoints } from './RunBar';
import type { DroneSnapshot } from './run-state';
import { paintTopView } from './top-view';
import { buildList, cameraFor, makeView, paintList, sceneOf, type CameraName } from './view3d';
import { DRONE_WORDS, fieldInWords } from './words';

export interface DroneStageProps {
  simRef: RefObject<DroneSim>;
  subscribeFrame: (listener: () => void) => () => void;
  snapshot: DroneSnapshot;
  camera: CameraName;
  onCamera: (camera: CameraName) => void;
  /** the id of the hidden paragraph that describes the 3D view (the screen makes it with useId) */
  fieldWordsId: string;
}

/** The most pixels per CSS pixel the canvases get (a sharper picture costs more than it shows). */
const MAX_PIXEL_RATIO = 2;

/** Give a canvas as many pixels as its box shows inside its border (times the pixel ratio); true when it changed. */
function fitCanvas(canvas: HTMLCanvasElement | null, ratio: number): boolean {
  if (!canvas) return false;
  // (clientWidth: without the border - the map from above has one - so the picture is not squeezed into the box)
  const width = Math.max(0, Math.round(canvas.clientWidth * ratio));
  const height = Math.max(0, Math.round(canvas.clientHeight * ratio));
  if (canvas.width === width && canvas.height === height) return false;
  canvas.width = width;
  canvas.height = height;
  return true;
}

/** The 2-D context of a canvas, or null (jsdom has none; a browser out of memory may refuse one). */
function contextOf(canvas: HTMLCanvasElement | null): CanvasRenderingContext2D | null {
  if (!canvas || canvas.width === 0 || canvas.height === 0) return null;
  try {
    return canvas.getContext('2d');
  } catch {
    return null;
  }
}

export function DroneStage({ simRef, subscribeFrame, snapshot, camera, onCamera, fieldWordsId }: DroneStageProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLCanvasElement>(null);
  const insetRef = useRef<HTMLCanvasElement>(null);
  const cameraRef = useRef(camera);

  const paint = useCallback(() => {
    const sim = simRef.current;
    const scene = sceneOf(sim);
    const view3d = viewRef.current;
    const ctx = contextOf(view3d);
    if (view3d && ctx) {
      const view = makeView(cameraFor(cameraRef.current, sim.world.drone), view3d.width, view3d.height);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      paintList(ctx, view, buildList(view, scene));
    }
    const inset = insetRef.current;
    const insetCtx = contextOf(inset);
    if (inset && insetCtx) {
      insetCtx.setTransform(1, 0, 0, 1, 0, 0);
      paintTopView(insetCtx, scene, { width: inset.width, height: inset.height, pilotBox: false, labels: true });
    }
  }, [simRef]);

  // the size of the canvases: from their boxes, renewed when the stage changes size
  useLayoutEffect(() => {
    const fit = (): void => {
      const ratio = Math.min(MAX_PIXEL_RATIO, Math.max(1, window.devicePixelRatio || 1));
      const a = fitCanvas(viewRef.current, ratio);
      const b = fitCanvas(insetRef.current, ratio);
      if (a || b) paint();
    };
    fit();
    const box = boxRef.current;
    if (typeof ResizeObserver !== 'function' || !box) return;
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [paint]);

  // every frame of the loop while the run runs
  useEffect(() => subscribeFrame(paint), [subscribeFrame, paint]);
  // ... and between runs, when what the stage shows changes (while the run runs the frames draw it)
  const running = snapshot.status === 'running';
  useEffect(() => {
    if (!running) paint();
  }, [snapshot, running, paint]);
  // ... and at once with the other camera
  useLayoutEffect(() => {
    cameraRef.current = camera;
    paint();
  }, [camera, paint]);

  return (
    <div ref={boxRef} className="drone-stage" role="group" aria-label={DRONE_WORDS.stage.region}>
      <canvas
        ref={viewRef}
        role="img"
        data-view3d
        aria-label={camera === 'pilot' ? DRONE_WORDS.stage.canvasPilot : DRONE_WORDS.stage.canvasChase}
        aria-describedby={fieldWordsId}
      />
      <HeightGauge height={snapshot.height} flying={snapshot.mode !== 'landed'} />
      <RunClock timeLeft={snapshot.timeLeft} />
      <RunPoints total={snapshot.score.total} max={snapshot.score.max} doubled={snapshot.doubled} />
      <CameraSwitch camera={camera} onCamera={onCamera} />
      <canvas ref={insetRef} className="drone-inset" aria-hidden="true" />
      {/* the field in words: the description of the 3D view (not live: the banner speaks). Hidden, not only out of
          sight: a screen reader reads it as the canvas's description, and not a second time as a paragraph */}
      <p id={fieldWordsId} hidden data-field-words>
        {fieldInWords(snapshot.field)}
      </p>
    </div>
  );
}
