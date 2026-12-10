'use client';

/**
 * The frame loop of the Drone simulator (design 6.6): one run of the drone (../../drone/sim.ts) in
 * a ref, driven by requestAnimationFrame while it runs, and what React draws of it.
 *
 *   newRun(kind)    a fresh ready run (the drone on the start pad, the clock at 3:00, no points);
 *                   the console is kept
 *   go(program)     the run's own sim, made now (a coded run captures its program here: a restart
 *                   starts that one again, and edits count from the next run), and its start; the
 *                   console is cleared, and the referee's Go sentence is its first line
 *   act / setSticks the pilot's actions and sticks, handed to the sim as they come
 *
 * THE LOOP (the shape of ../useSimulation.ts): while the run runs, every animation frame
 *   - adds the real time since the last frame (at most FRAME_CAP_SECONDS: a hidden tab or a long
 *     task does not make the drone jump) times the speed of the clock to a debt of ticks, and pays
 *     whole ticks in chunks of 2 as long as the frame has time (FRAME_BUDGET_MS); a backlog over
 *     the budget is dropped, not carried on. The speed is the chosen 1x, 2x or 4x only while the
 *     program flies a coded run: a manual run, and a coded run after a takeover, run at 1x;
 *   - drains the sim's events: every log line and every sentence of the referee goes into the
 *     console (appendLog, which merges a line that repeats), the last sentence also into the
 *     banner (for SAY_SECONDS of the page's clock);
 *   - tells the stage to draw (subscribeFrame);
 *   - every UI_INTERVAL_MS hands React a new snapshot (and the console's lines, when they changed),
 *     every HIGHLIGHT_INTERVAL_MS the blocks that run now (onActiveBlocks).
 * When the run ends the loop stops itself, after a last snapshot. Nothing runs between runs: the
 * stage draws itself again when something it shows changes (./DroneStage.tsx).
 */
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { ProgramJson } from '../../core/types';
import type { Sticks } from '../../drone/flight';
import { DRONE } from '../../drone/numbers';
import { createDroneSim, type DroneEvent, type DroneSim, type PilotAction, type RunKind } from '../../drone/sim';
import { appendLog, type LogLine } from '../format';
import { SAY_SECONDS, showFor, type TimedText } from './banner';
import { snapshotOf, type ClockSpeed, type DroneSnapshot } from './run-state';

export type { ClockSpeed, DroneSnapshot } from './run-state';

/** The longest stretch of real time one frame makes up for, s. */
export const FRAME_CAP_SECONDS = 0.1;
/** The longest time one frame spends on the flight, ms. */
export const FRAME_BUDGET_MS = 12;
/** The time between two snapshots for React, ms (about 15 a second). */
export const UI_INTERVAL_MS = 66;
/** The time between two looks at the running blocks, ms (about 10 a second). */
export const HIGHLIGHT_INTERVAL_MS = 100;

/** Ticks of the flight between two looks at the frame's clock. */
const CHUNK_TICKS = 2;
// (read once: the loop runs on every frame)
const { DT } = DRONE;

export interface UseDroneSimOptions {
  /** the kind of the first ready run (the saved setting); left out: manual */
  kind?: RunKind;
  /** the speed of a coded run chosen at first (the saved setting); left out: 1 */
  speed?: ClockSpeed;
  /** the blocks that run now, about 10 times a second while the run runs, and [] when it ends */
  onActiveBlocks?: (ids: string[]) => void;
  /**
   * May a run start now? Asked by go, at the moment it is called (left out: always). From
   * 12 December 2026 running needs a code (see runGate in ../member-unlock.ts): on false no run
   * starts and `onLocked` is called instead. The referee's Restart inside a run is part of that
   * run, and is not asked.
   */
  mayStart?: () => boolean;
  /** called instead of a go that `mayStart` refused */
  onLocked?: () => void;
}

export interface DroneSimHandle {
  /** the run as it is now (the stage reads the world from it on every frame) */
  simRef: RefObject<DroneSim>;
  /** what React draws (renewed every UI_INTERVAL_MS while the run runs, and at once after anything the screen did) */
  snapshot: DroneSnapshot;
  /** a listener called on every frame of the loop; returns what takes it off again */
  subscribeFrame: (listener: () => void) => () => void;
  newRun: (kind: RunKind) => void;
  go: (program: ProgramJson | null) => void;
  setSticks: (sticks: Sticks) => void;
  /** false: refused, and nothing happened (../../drone/sim.ts act) */
  act: (action: PilotAction) => boolean;
  logs: LogLine[];
  clearLogs: () => void;
  /** the speed chosen for a coded run (the clock runs at it only while the program flies) */
  speed: ClockSpeed;
  setSpeed: (speed: ClockSpeed) => void;
  /** the referee's last sentence, until when the banner shows it (Date.now's clock), or null */
  say: TimedText | null;
}

/** The speed the clock runs at now: the chosen one while the program flies a coded run, else 1x. */
const appliedSpeed = (sim: DroneSim, chosen: ClockSpeed): number => (sim.kind === 'coded' && sim.control === 'program' ? chosen : 1);

export function useDroneSim(options: UseDroneSimOptions = {}): DroneSimHandle {
  const [firstSim] = useState(() => createDroneSim({ kind: options.kind ?? 'manual' }));
  const simRef = useRef<DroneSim>(firstSim);
  const [snapshot, setSnapshot] = useState<DroneSnapshot>(() => snapshotOf(firstSim));
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [say, setSay] = useState<TimedText | null>(null);
  const [speed, setSpeedState] = useState<ClockSpeed>(options.speed ?? 1);

  const speedRef = useRef(speed);
  const onActiveRef = useRef(options.onActiveBlocks);
  /** the gate on a run, read at the call (see UseDroneSimOptions.mayStart) */
  const gateRef = useRef({ mayStart: options.mayStart, onLocked: options.onLocked });
  useEffect(() => {
    onActiveRef.current = options.onActiveBlocks;
    gateRef.current = { mayStart: options.mayStart, onLocked: options.onLocked };
  });
  const listenersRef = useRef(new Set<() => void>());
  /** the console as the loop has it (React gets it with the next snapshot) */
  const logsRef = useRef<LogLine[]>([]);
  const logsChangedRef = useRef(false);
  /** the referee's last sentence not yet handed to React */
  const saidRef = useRef<string | null>(null);
  const frameRef = useRef(0);
  /** blocks are shown as running (so that the end of the run clears them once) */
  const highlightedRef = useRef(false);

  const subscribeFrame = useCallback((listener: () => void) => {
    const listeners = listenersRef.current;
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);
  const tellStage = useCallback(() => {
    for (const listener of listenersRef.current) listener();
  }, []);

  /** the sim's events into the console and the banner */
  const drain = useCallback((events: readonly DroneEvent[]) => {
    for (const event of events) {
      if (event.type === 'say') {
        logsRef.current = appendLog(logsRef.current, { time: event.time, level: 'info', text: event.text });
        saidRef.current = event.text;
      } else {
        logsRef.current = appendLog(logsRef.current, {
          time: event.time,
          level: event.level,
          text: event.text,
          ...(event.blockId !== undefined ? { blockId: event.blockId } : {}),
        });
      }
      logsChangedRef.current = true;
    }
  }, []);

  /** a new snapshot for React, with the console and the banner's sentence when they changed */
  const publish = useCallback(() => {
    const sim = simRef.current;
    setSnapshot(snapshotOf(sim));
    if (logsChangedRef.current) {
      logsChangedRef.current = false;
      setLogs(logsRef.current);
    }
    if (saidRef.current !== null) {
      setSay(showFor(saidRef.current, SAY_SECONDS, Date.now()));
      saidRef.current = null;
    }
  }, []);

  const clearHighlight = useCallback(() => {
    if (!highlightedRef.current) return;
    highlightedRef.current = false;
    onActiveRef.current?.([]);
  }, []);

  const stopLoop = useCallback(() => {
    if (frameRef.current !== 0) cancelAnimationFrame(frameRef.current);
    frameRef.current = 0;
  }, []);

  const startLoop = useCallback(() => {
    stopLoop();
    let last = performance.now();
    let debt = 0;
    let lastUi = last;
    let lastHighlight = -Infinity;
    const frame = (now: number): void => {
      const sim = simRef.current;
      if (sim.status === 'running') {
        const elapsed = Math.min(FRAME_CAP_SECONDS, Math.max(0, (now - last) / 1000));
        let applied = appliedSpeed(sim, speedRef.current);
        debt += (elapsed * applied) / DT;
        const deadline = performance.now() + FRAME_BUDGET_MS;
        while (debt >= 1 && sim.status === 'running') {
          const ticks = Math.min(CHUNK_TICKS, Math.floor(debt));
          sim.step(ticks);
          debt -= ticks;
          // (a takeover in the middle of the frame: the rest of its time runs at 1x)
          const nowApplied = appliedSpeed(sim, speedRef.current);
          if (nowApplied !== applied) {
            debt = (debt * nowApplied) / applied;
            applied = nowApplied;
          }
          if (performance.now() >= deadline) {
            // too slow to keep up: the backlog is dropped instead of freezing the page
            debt = 0;
            break;
          }
        }
        drain(sim.drainEvents());
      }
      last = now;
      tellStage();
      const running = sim.status === 'running';
      if (running && now - lastHighlight >= HIGHLIGHT_INTERVAL_MS) {
        lastHighlight = now;
        highlightedRef.current = true;
        onActiveRef.current?.(sim.activeBlockIds());
      }
      if (!running || now - lastUi >= UI_INTERVAL_MS) {
        lastUi = now;
        publish();
      }
      if (running) {
        frameRef.current = requestAnimationFrame(frame);
      } else {
        frameRef.current = 0;
        clearHighlight();
      }
    };
    frameRef.current = requestAnimationFrame(frame);
  }, [clearHighlight, drain, publish, stopLoop, tellStage]);

  useEffect(() => stopLoop, [stopLoop]);

  const newRun = useCallback(
    (kind: RunKind) => {
      stopLoop();
      simRef.current = createDroneSim({ kind });
      saidRef.current = null;
      setSay(null);
      clearHighlight();
      publish();
      tellStage();
    },
    [clearHighlight, publish, stopLoop, tellStage],
  );

  const go = useCallback(
    (program: ProgramJson | null) => {
      const { mayStart, onLocked } = gateRef.current;
      if (mayStart && !mayStart()) {
        onLocked?.();
        return;
      }
      stopLoop();
      const kind = simRef.current.kind;
      const sim = createDroneSim(program !== null ? { kind, program } : { kind });
      simRef.current = sim;
      // a new run, a new console: its first line is the referee's Go
      logsRef.current = [];
      logsChangedRef.current = true;
      sim.go();
      drain(sim.drainEvents());
      publish();
      tellStage();
      startLoop();
    },
    [drain, publish, startLoop, stopLoop, tellStage],
  );

  const setSticks = useCallback((sticks: Sticks) => {
    // (a takeover shows at the next snapshot: the loop hands one over every UI_INTERVAL_MS)
    simRef.current.setSticks(sticks);
  }, []);

  const act = useCallback(
    (action: PilotAction) => {
      const sim = simRef.current;
      const done = sim.act(action);
      // the buttons and the banner change at once (the loop, while it runs, stops itself after an end)
      drain(sim.drainEvents());
      publish();
      tellStage();
      return done;
    },
    [drain, publish, tellStage],
  );

  const clearLogs = useCallback(() => {
    logsRef.current = [];
    logsChangedRef.current = false;
    setLogs([]);
  }, []);

  const setSpeed = useCallback((next: ClockSpeed) => {
    speedRef.current = next;
    setSpeedState(next);
  }, []);

  return { simRef, snapshot, subscribeFrame, newRun, go, setSticks, act, logs, clearLogs, speed, setSpeed, say };
}
