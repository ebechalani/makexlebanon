'use client';

/**
 * The two touch pads (design 6.5): the drone's two sticks on a phone or a tablet (mode 2).
 *
 *   left pad:  across = turn, up and down = climb and sink
 *   right pad: across = sideways, up and down = forward and back
 *
 * A finger put down on a pad takes that pointer (setPointerCapture), so the knob follows it even
 * when it slides off the pad; each pad follows its own finger (two thumbs at once). The knob stays
 * within `radius = (pad - knob) / 2` of the middle, and its place is the stick (./sticks.ts
 * knobToStick, shaped by padSticks). When the finger lifts - pointerup, pointercancel, or the
 * capture lost - the knob springs back to the middle (at once with "reduce motion": drone.css).
 * Leaving the window (blur, the page hidden) lets go of both pads, as of the keys.
 *
 * StickPads renders the two pads as two items of the flight's grid (.drone-pad-left and
 * .drone-pad-right). They are aria-hidden: keyboard and screen-reader users fly with the keys, and
 * Take off and Land are the run buttons.
 */
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { NO_STICKS, type Sticks } from '../../drone/flight';
import { knobToStick, padSticks } from './sticks';
import { DRONE_WORDS } from './words';

/** The sizes of drone.css (--drone-pad, --drone-knob), px: for a document that lays nothing out. */
const PAD_PX = 132;
const KNOB_PX = 52;

type Side = 'left' | 'right';
interface Knob {
  /** px right of the middle */
  dx: number;
  /** px down from the middle */
  dy: number;
}
const MIDDLE: Knob = { dx: 0, dy: 0 };
const STILL = { x: 0, y: 0 };

export interface StickPadsProps {
  /** the pads fly (the pilot flies a running run); a disabled pad does not take a finger */
  enabled: boolean;
  /** the two pads as the drone's sticks (shaped), on every change */
  onSticks: (sticks: Sticks) => void;
}

interface PadProps {
  side: Side;
  enabled: boolean;
  knob: Knob;
  onMove: (side: Side, knob: Knob, radius: number) => void;
  onRelease: (side: Side) => void;
}

function Pad({ side, enabled, knob, onMove, onRelease }: PadProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  /** the finger this pad follows, or null */
  const pointerRef = useRef<number | null>(null);

  // a pad that is switched off lets go of its finger
  useEffect(() => {
    if (!enabled) pointerRef.current = null;
  }, [enabled]);

  const follow = (event: ReactPointerEvent<HTMLDivElement>): void => {
    const pad = padRef.current;
    if (!pad) return;
    const box = pad.getBoundingClientRect();
    // (a document that lays nothing out - the tests - has boxes of 0: the sizes of drone.css then)
    const size = box.width || PAD_PX;
    const knobSize = knobRef.current?.offsetWidth || KNOB_PX;
    const radius = Math.max(1, (size - knobSize) / 2);
    let dx = event.clientX - (box.left + size / 2);
    let dy = event.clientY - (box.top + size / 2);
    const far = Math.hypot(dx, dy);
    if (far > radius) {
      dx = (dx * radius) / far;
      dy = (dy * radius) / far;
    }
    onMove(side, { dx, dy }, radius);
  };
  const letGo = (event: ReactPointerEvent<HTMLDivElement>): void => {
    if (event.pointerId !== pointerRef.current) return;
    pointerRef.current = null;
    onRelease(side);
  };

  return (
    <div className={side === 'left' ? 'drone-pad-left' : 'drone-pad-right'} aria-hidden="true">
      <div
        ref={padRef}
        className="drone-pad"
        data-pad={side}
        data-enabled={enabled ? '' : undefined}
        data-held={knob.dx !== 0 || knob.dy !== 0 ? '' : undefined}
        onPointerDown={(event) => {
          if (!enabled || pointerRef.current !== null) return;
          pointerRef.current = event.pointerId;
          const pad = event.currentTarget;
          try {
            if (typeof pad.setPointerCapture === 'function') pad.setPointerCapture(event.pointerId);
          } catch {
            // (a pointer the browser already let go of: the pad follows it as long as it moves over the pad)
          }
          event.preventDefault();
          follow(event);
        }}
        onPointerMove={(event) => {
          if (event.pointerId === pointerRef.current) follow(event);
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onLostPointerCapture={letGo}
      >
        <div ref={knobRef} className="drone-knob" style={{ transform: `translate(${knob.dx}px, ${knob.dy}px)` }} />
      </div>
      <span>{side === 'left' ? DRONE_WORDS.sticks.left : DRONE_WORDS.sticks.right}</span>
    </div>
  );
}

export function StickPads({ enabled, onSticks }: StickPadsProps) {
  const [knobs, setKnobs] = useState<Record<Side, Knob>>({ left: MIDDLE, right: MIDDLE });
  /** the two pads as stick values (-1..1, y up) */
  const values = useRef<Record<Side, { x: number; y: number }>>({ left: STILL, right: STILL });
  const onSticksRef = useRef(onSticks);
  useEffect(() => {
    onSticksRef.current = onSticks;
  });

  const send = useCallback(() => onSticksRef.current(padSticks(values.current.left, values.current.right)), []);
  const onMove = useCallback(
    (side: Side, knob: Knob, radius: number) => {
      values.current = { ...values.current, [side]: knobToStick(knob.dx, knob.dy, radius) };
      setKnobs((now) => ({ ...now, [side]: knob }));
      send();
    },
    [send],
  );
  const onRelease = useCallback(
    (side: Side) => {
      values.current = { ...values.current, [side]: STILL };
      setKnobs((now) => ({ ...now, [side]: MIDDLE }));
      send();
    },
    [send],
  );
  const releaseBoth = useCallback(() => {
    const v = values.current;
    if (v.left.x === 0 && v.left.y === 0 && v.right.x === 0 && v.right.y === 0) return;
    values.current = { left: STILL, right: STILL };
    setKnobs({ left: MIDDLE, right: MIDDLE });
    send();
  }, [send]);

  // switched off (the run has ended, a program flies): both knobs back to the middle
  useEffect(() => {
    if (!enabled) releaseBoth();
  }, [enabled, releaseBoth]);
  // leaving the window lets go of both pads, as of the keys (./keys.ts)
  useEffect(() => {
    const onHidden = (): void => releaseBoth();
    window.addEventListener('blur', onHidden);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('blur', onHidden);
      document.removeEventListener('visibilitychange', onHidden);
    };
  }, [releaseBoth]);
  // gone from the screen: no stick stays pushed
  useEffect(
    () => () => {
      const v = values.current;
      if (v.left.x !== 0 || v.left.y !== 0 || v.right.x !== 0 || v.right.y !== 0) onSticksRef.current(NO_STICKS);
    },
    [],
  );

  return (
    <>
      <Pad side="left" enabled={enabled} knob={knobs.left} onMove={onMove} onRelease={onRelease} />
      <Pad side="right" enabled={enabled} knob={knobs.right} onMove={onMove} onRelease={onRelease} />
    </>
  );
}
