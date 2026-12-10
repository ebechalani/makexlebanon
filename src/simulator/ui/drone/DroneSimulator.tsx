'use client';

/**
 * The Drone simulator (MakeX Lebanon, Season 2027, open to all ages): a screen of its own
 * (design 6), not the general block screen (../SimulatorApp.tsx). The drone flies in a field in
 * 3D, through four windows, past six balls on a rail, onto a helipad - by hand (a manual run: the
 * keys, or two sticks on a touch screen) or by a program of blocks (a coded run, doubled if nobody
 * steers).
 *
 * Its parts: useDroneSim.ts (the run and the frame loop), DroneStage.tsx (the 3D view, the map from
 * above, HeightGauge.tsx, the chips and the camera switch), RunBar.tsx (the switches, the run
 * buttons, the chips), Sticks.tsx (the touch pads), RulesWindow.tsx; the keyboard in keys.ts;
 * which control is shown and enabled in run-state.ts; the banner's sentence in banner.ts; every
 * word in words.ts (and rules.ts); the layout and the sizes in drone.css. The run itself is the
 * game's own (../../drone/sim.ts): the same flight, interpreter and referee as the tests. The
 * banner shows the referee's own sentences, the score sheet the referee's own lines.
 *
 * As in every game, nothing about the examples is in this file or anything it imports - no
 * program, no description, no title: they come from the server (/api/simulator/unlock), and the
 * shared Examples window, which the editor's toolbar opens (../EditorToolbar.tsx), shows them.
 */
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import type { ProgramJson } from '../../core/types';
import { NO_STICKS, type Sticks } from '../../drone/flight';
import { DRONE_GAME_ID } from '../../drone/numbers';
import type { RunKind } from '../../drone/sim';
import { BlocklyEditor, type BlocklyEditorHandle, type EditorStatus } from '../BlocklyEditor';
import { ConsolePanel } from '../ConsolePanel';
import { EditorToolbar } from '../EditorToolbar';
import { formatRefereeTime } from '../format';
import { RulesIcon } from '../icons';
import type { ExampleProgram } from '../member-unlock';
import { PAGE_FRAME } from '../page-frame';
import { foreignBlocks, gameName, hasRunnableScript, parseProgramFile, programFileName, serializeProgramFile, withoutRetiredBlocks } from '../program-file';
import { ScoreSheet } from '../ScoreSheet';
import { scoreSheetSummary } from '../screen-words';
import { loadJson, saveJson } from '../storage';
import { useScreenText } from '../text/context';
import { TitleBar, titleBarButton } from '../TitleBar';
import { useMemberExamples, type ExamplesConfig } from '../useMemberExamples';
import { Section } from '../widgets';
import { NOTE_SECONDS, bannerSentence, noteAfterSticks, showFor, stillShown, type TimedText } from './banner';
import { blankDroneProgram } from './blank-program';
import { DroneStage } from './DroneStage';
import { attachKeys, type KeyListeners } from './keys';
import { RulesWindow } from './RulesWindow';
import { RunButtons, RunKindSwitch, SpeedSwitch } from './RunBar';
import { consoleOpensBySelf, controlsFor, keyHintShown } from './run-state';
import { SETTINGS_KEY, WORKSPACE_KEY, readSettings, scoreSheetOpen, type DroneSettings } from './settings';
import { StickPads } from './Sticks';
import { addSticks } from './sticks';
import { useDroneSim } from './useDroneSim';
import type { CameraName } from './view3d';
import { DRONE_WORDS, droneSheetWords, listWithAnd } from './words';
// The look of the shared block editor travels with it: ../simulator.css holds its rules, all under
// .mbot2-blockly (the glow of running blocks, the red flash of a block the console points to, the
// scrollbar of a closed palette kept hidden, the window that asks for a variable's name). Its other
// rules are for classes of the general screen, which nothing on this screen carries.
import '../simulator.css';
// The screen's own stylesheet travels with the screen.
import './drone.css';

/**
 * The examples of this game (design 6.10): the address that hands out the cards and the programs,
 * the game they are for, and whose members they are for. One object for the whole visit, as
 * useMemberExamples asks.
 */
export const EXAMPLES: ExamplesConfig = {
  unlockUrl: '/api/simulator/unlock',
  game: DRONE_GAME_ID,
  organisation: DRONE_WORDS.organisation,
};

/** Blockly's own pictures (cursors, sprites), served by the website. */
const BLOCKLY_MEDIA = '/blockly-media/';
/** The device has a touch screen (the pads are shown there: design 6.5). */
const COARSE_POINTER = '(any-pointer: coarse)';
/** ... and a mouse or a pen as well (the key hint is shown then). */
const FINE_POINTER = '(any-pointer: fine)';
/** The desktop layout of drone.css (two columns as tall as the window). */
const DESKTOP = '(min-width: 64rem)';
/** "Reduce motion" is set: the page jumps instead of gliding. */
const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const matches = (query: string): boolean => typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
/** A program loaded by the screen (New, Open, an example) reaches the editor's listener a moment later: no "changes count from the next run" for it. */
const LOAD_SETTLE_MS = 500;

/** A media query, kept up to date (read at mount, renewed on every change); false where the browser cannot ask. */
function useMediaQuery(query: string): boolean {
  const [on, setOn] = useState(() => matches(query));
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(query);
    const update = (): void => setOn(list.matches);
    update();
    list.addEventListener('change', update);
    return () => list.removeEventListener('change', update);
  }, [query]);
  return on;
}

export default function DroneSimulator() {
  const text = useScreenText();
  const notes = DRONE_WORDS.notes;

  // ---- what the browser remembers (read once, on the first render)
  const [saved] = useState<DroneSettings>(() => readSettings(loadJson(SETTINGS_KEY, (value): value is unknown => true)));
  const [camera, setCamera] = useState<CameraName>(saved.camera);
  const [open, setOpen] = useState(saved.open);
  // (the score sheet as the student left it; nothing chosen yet: open on the desktop layout of the first render, closed on a phone's)
  const [desktopAtStart] = useState(() => matches(DESKTOP));
  const scoreOpen = scoreSheetOpen(open.score, desktopAtStart);
  const [rulesOpen, setRulesOpen] = useState(false);

  // ---- the block editor
  const editorRef = useRef<BlocklyEditorHandle | null>(null);
  const [editorReady, setEditorReady] = useState(false);
  const [editorStatus, setEditorStatus] = useState<EditorStatus>({ canUndo: false, canRedo: false, blocks: 0 });
  const examples = useMemberExamples(EXAMPLES);
  const canLoadExamples = Object.keys(examples.available).length > 0;

  // ---- the run
  const onActiveBlocks = useCallback((ids: string[]) => editorRef.current?.highlight(ids), []);
  const { simRef, snapshot, subscribeFrame, newRun, go, setSticks, act, logs, clearLogs, speed, setSpeed, say } = useDroneSim({
    kind: saved.kind,
    speed: saved.speed,
    onActiveBlocks,
    // from 12 December 2026 a run needs a code (by hand and with blocks alike): Go asks first (see `run` in ../useMemberExamples.ts)
    mayStart: () => examples.run === 'yes',
    onLocked: examples.askToRun,
  });
  const touch = useMediaQuery(COARSE_POINTER);
  const finePointer = useMediaQuery(FINE_POINTER);
  const controls = controlsFor(snapshot, touch, speed);
  const kind = snapshot.kind;

  useEffect(() => {
    saveJson(SETTINGS_KEY, { kind, camera, speed, open } satisfies DroneSettings);
  }, [kind, camera, speed, open]);

  // ---- what the banner says for a few seconds: a note of the screen (the referee's sentences come with the run)
  const [note, setNote] = useState<TimedText | null>(null);
  /** counted up with each note, so that a screen reader reads a note again even when it is the same as the one before */
  const [announce, setAnnounce] = useState(0);
  const [, redraw] = useState(0);
  const showNote = useCallback((words: string) => {
    setNote(showFor(words, NOTE_SECONDS, Date.now()));
    setAnnounce((n) => n + 1);
  }, []);
  // a sentence goes away when its time is over
  useEffect(() => {
    const until = Math.max(note?.until ?? 0, say?.until ?? 0);
    const wait = until - Date.now();
    if (wait <= 0) return;
    const timer = window.setTimeout(() => redraw((n) => n + 1), wait + 20);
    return () => window.clearTimeout(timer);
  }, [note, say]);

  // ---- the sticks: the pads and the keys together (design 6.5)
  const padSticksRef = useRef<Sticks>(NO_STICKS);
  const keySticksRef = useRef<Sticks>(NO_STICKS);
  const pushSticks = useCallback(() => {
    const sticks = addSticks(padSticksRef.current, keySticksRef.current);
    setSticks(sticks);
    // the pilot steers again: the note of Stop ("... Steer again to fly on") has done its work
    setNote((shown) => noteAfterSticks(shown, sticks));
  }, [setSticks]);
  const onPadSticks = useCallback(
    (sticks: Sticks) => {
      padSticksRef.current = sticks;
      pushSticks();
    },
    [pushSticks],
  );
  /**
   * Stop, by its button or by Escape: in the pilot's hands a flying drone hovers, and the banner says so (the program's Stop
   * the referee says); otherwise a note of the screen gives way to what happens now
   */
  const stop = useCallback(() => {
    const sim = simRef.current;
    const hovers = sim.status === 'running' && sim.control === 'pilot' && sim.world.drone.mode === 'flying';
    const done = act('stop');
    if (hovers) showNote(notes.pilotStopped);
    else if (done) setNote(null);
  }, [act, notes, showNote, simRef]);
  /** Take off or Land, by its button or its key: when done, a note of the screen gives way to what happens now (the referee says it) */
  const pilotAct = useCallback(
    (action: 'take-off' | 'land'): boolean => {
      const done = act(action);
      if (done) setNote(null);
      return done;
    },
    [act],
  );
  // the keyboard (design 6.4): one listener on the document, for as long as the screen is there
  const keysRef = useRef<KeyListeners | null>(null);
  /** when "the keys now go to the blocks" was said last (ms): once a note's time, not with every key */
  const elsewhereSaidRef = useRef(0);
  useEffect(() => {
    const keys = attachKeys(document, {
      running: () => simRef.current.status === 'running',
      sticks: (sticks) => {
        keySticksRef.current = sticks;
        pushSticks();
      },
      action: (action) => {
        if (action === 'stop') stop();
        else pilotAct(action);
      },
      notYet: () => {
        if (simRef.current.status === 'ready') showNote(notes.goFirst);
      },
      elsewhere: () => {
        // (only while the pilot flies: while the program flies, a key there is the blocks' and nothing is lost)
        const sim = simRef.current;
        if (sim.status !== 'running' || sim.control !== 'pilot' || Date.now() - elsewhereSaidRef.current < NOTE_SECONDS * 1000) return;
        elsewhereSaidRef.current = Date.now();
        showNote(notes.keysElsewhere);
      },
    });
    keysRef.current = keys;
    return () => {
      keysRef.current = null;
      keys();
    };
  }, [notes, pilotAct, pushSticks, showNote, simRef, stop]);

  // ---- the run buttons
  const flightRef = useRef<HTMLElement>(null);
  /** "Your changes count from the next run" has been said in this run */
  const changesSaidRef = useRef(false);
  const onPrimary = () => {
    if (controls.primary === 'finished') {
      // (the referee's end sentence, not a note left from before)
      setNote(null);
      act('finish');
      return;
    }
    if (controls.primary === 'new-run') {
      setNote(null);
      newRun(kind);
      return;
    }
    // running needs a code that is not there (yet): the Examples window opens at the code field
    if (examples.run !== 'yes') {
      examples.askToRun();
      return;
    }
    let program: ProgramJson | null = null;
    if (kind === 'coded') {
      const editor = editorRef.current;
      if (!editor || !editorReady) {
        showNote(notes.editorLoading);
        return;
      }
      // the program is captured now: a restart starts this one again, and edits count from the next run
      program = editor.getProgram();
      if (!hasRunnableScript(program)) {
        showNote(notes.nothingToRun);
        return;
      }
    }
    // (a key still down from the run before never counts in this one: it flies when pressed again)
    keysRef.current?.forget();
    padSticksRef.current = NO_STICKS;
    keySticksRef.current = NO_STICKS;
    changesSaidRef.current = false;
    setNote(null);
    go(program);
    // on a phone the flight comes to the top of the window, under the site's header (never on the desktop layout)
    if (!matches(DESKTOP)) flightRef.current?.scrollIntoView({ block: 'start', behavior: matches(REDUCED_MOTION) ? 'auto' : 'smooth' });
    // the focus leaves the button (now Finished) for the flight area: a Space or an Enter meant for the drone does not end the run
    flightRef.current?.focus({ preventScroll: true });
  };
  const onRestart = () => {
    // (the button is off while the drone flies; a press that comes as it takes off is refused all the same)
    if (!act('restart')) {
      if (simRef.current.status === 'running') showNote(notes.restartFlying);
      return;
    }
    // (the referee's restart sentence, not a note left from before)
    setNote(null);
    // the focus leaves the button for the flight area, as at Go: a Space meant for the drone is no second restart (-5 again)
    flightRef.current?.focus({ preventScroll: true });
  };
  /** Take off and Land by their buttons: when done, the focus goes to the flight area, as at Go (the button is off now: the focus would fall to the page) */
  const onFlightButton = (action: 'take-off' | 'land') => {
    if (pilotAct(action)) flightRef.current?.focus({ preventScroll: true });
  };
  const changeKind = (next: RunKind) => {
    if (controls.kindLocked || next === kind) return;
    setNote(null);
    newRun(next);
  };

  // ---- the program buttons (design 6.10)
  const programLoadedAt = useRef(0);
  const onEditorReady = useCallback((handle: BlocklyEditorHandle | null) => {
    editorRef.current = handle;
    setEditorReady(handle !== null);
  }, []);
  const onEditorStatus = useCallback(
    (status: EditorStatus) => {
      setEditorStatus(status);
      // an edit by hand while a coded run runs: it counts from the next run (said once a run)
      const sim = simRef.current;
      if (sim.status !== 'running' || sim.kind !== 'coded' || changesSaidRef.current) return;
      if (Date.now() - programLoadedAt.current < LOAD_SETTLE_MS) return;
      changesSaidRef.current = true;
      showNote(notes.changesNextRun);
    },
    [notes, showNote, simRef],
  );
  const onSavedNote = useCallback((words: string) => showNote(words), [showNote]);

  /** Put a program into the editor (one step of Undo); asks first when the workspace holds more than the start block. */
  const replaceProgram = (program: ProgramJson, what: string): boolean => {
    const editor = editorRef.current;
    if (!editor) return false;
    if (editor.blockCount() > 1 && !window.confirm(DRONE_WORDS.program.replaceConfirm(what))) return false;
    programLoadedAt.current = Date.now();
    if (!editor.loadProgram(program)) {
      showNote(notes.programNotShown);
      return false;
    }
    return true;
  };
  const onNew = () => {
    replaceProgram(blankDroneProgram(), DRONE_WORDS.program.newWhat);
  };
  const onExample = (example: ExampleProgram) => {
    if (!replaceProgram(example.program, DRONE_WORDS.program.exampleWhat(example.title))) return;
    const sim = simRef.current;
    if (sim.status === 'running') {
      // (it changes nothing in this run: that is said now, instead of "your changes count from the next run")
      changesSaidRef.current = true;
      showNote(notes.exampleLoadedDuringRun(example.title));
      return;
    }
    // an example is a program: the next run is a coded one (a new ready run after the end of one)
    if (sim.kind !== 'coded' || sim.status === 'finished') newRun('coded');
    showNote(notes.exampleLoaded(example.title));
  };
  const onOpenFile = (fileText: string, fileName: string) => {
    const parsed = parseProgramFile(fileText);
    if (!parsed.ok) {
      showNote(notes.fileNotRead);
      return;
    }
    // (blocks the simulator no longer has are taken out first: Blockly would refuse the whole file for one of them)
    const kept = withoutRetiredBlocks(parsed.program).program;
    if (!replaceProgram(kept, DRONE_WORDS.program.fileWhat(fileName))) return;
    const opened = parsed.game !== null && parsed.game !== DRONE_GAME_ID ? notes.fileOpenedFrom(fileName, gameName(parsed.game)) : notes.fileOpened(fileName);
    const foreign = foreignBlocks(kept, DRONE_GAME_ID);
    showNote(foreign.count > 0 ? `${opened} ${notes.foreign(foreign.count, listWithAnd(foreign.groups))}` : opened);
  };
  const onSave = () => {
    const program = editorRef.current?.getProgram();
    if (!program) return;
    const blob = new Blob([serializeProgramFile(DRONE_GAME_ID, program)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = programFileName(DRONE_GAME_ID);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showNote(notes.programSaved);
  };
  const selectBlock = useCallback(
    (blockId: string) => {
      if (!editorRef.current?.selectBlock(blockId)) showNote(notes.blockGone);
    },
    [notes, showNote],
  );

  // ---- the console opens by itself at the first problem of a run, so that it is not missed
  const errorCount = useMemo(() => logs.filter((line) => line.level === 'error').length, [logs]);
  const hadErrors = useRef(false);
  useEffect(() => {
    if (consoleOpensBySelf(hadErrors.current, errorCount)) setOpen((o) => ({ ...o, console: true }));
    hadErrors.current = errorCount > 0;
  }, [errorCount]);

  // ---- the Rules window gives the focus back to its button when it closes
  const rulesButtonRef = useRef<HTMLButtonElement>(null);
  const rulesWasOpen = useRef(false);
  useEffect(() => {
    if (rulesWasOpen.current && !rulesOpen) rulesButtonRef.current?.focus({ preventScroll: true });
    rulesWasOpen.current = rulesOpen;
  }, [rulesOpen]);
  const closeRules = useCallback(() => setRulesOpen(false), []);

  // ---- what the screen shows
  const fieldWordsId = useId();
  const sheetWords = useMemo(() => droneSheetWords(kind === 'coded'), [kind]);
  const missions = snapshot.score.lines.filter((line) => line.max > 0 && line.id !== 'bonus');
  const now = Date.now();
  const noteNow = stillShown(note, now);
  const banner = bannerSentence({ snapshot, touch, note: noteNow, say: stillShown(say, now) });
  const tone = noteNow !== null ? 'note' : snapshot.status === 'running' ? 'run' : snapshot.status === 'finished' ? 'end' : 'calm';
  // (the key hint, unless the device has a touch screen and nothing else)
  const keysShown = keyHintShown(finePointer, touch);

  return (
    <div className={`${PAGE_FRAME} drone-app text-ink-900`} data-kind={kind} data-pads={controls.pads.shown ? '' : undefined}>
      <TitleBar title="Drone" robot="manual or coded" wrapOnPhone>
        <button ref={rulesButtonRef} type="button" onClick={() => setRulesOpen(true)} aria-haspopup="dialog" title={DRONE_WORDS.rulesHint} className={titleBarButton}>
          <RulesIcon className="h-4 w-4" />
          {DRONE_WORDS.rulesButton}
        </button>
      </TitleBar>

      <div className="drone-screen">
        <div className="drone-left">
          <div className="drone-options">
            <RunKindSwitch kind={kind} locked={controls.kindLocked} onKind={changeKind} />
            {controls.speed.shown && <SpeedSwitch speed={speed} enabled={controls.speed.enabled} onSpeed={setSpeed} />}
          </div>

          <section ref={flightRef} className="drone-flight" tabIndex={-1} aria-label={DRONE_WORDS.flightRegion}>
            <RunButtons
              controls={controls}
              programFlies={snapshot.doubled}
              onPrimary={onPrimary}
              onTakeOff={() => onFlightButton('take-off')}
              onLand={() => onFlightButton('land')}
              onStop={stop}
              onRestart={onRestart}
              runLocked={examples.run === 'yes' ? null : examples.run}
            />
            <DroneStage simRef={simRef} subscribeFrame={subscribeFrame} snapshot={snapshot} camera={camera} onCamera={setCamera} fieldWordsId={fieldWordsId} />
            <p className="drone-banner" role="status" aria-live="polite" data-tone={tone}>
              <span key={announce}>{banner}</span>
            </p>
            {controls.pads.shown && <StickPads enabled={controls.pads.enabled} onSticks={onPadSticks} />}
          </section>

          {keysShown && (
            <p className="drone-keys">
              {DRONE_WORDS.keysHint}
              {kind === 'coded' && <span className="mt-0.5 block">{DRONE_WORDS.keysHintCoded}</span>}
            </p>
          )}

          <div className="drone-sections">
            <Section
              title={DRONE_WORDS.sections.score}
              summary={scoreSheetSummary(snapshot.score, missions.filter((line) => line.ok).length, missions.length, sheetWords)}
              open={scoreOpen}
              onToggle={(score) => setOpen((o) => ({ ...o, score }))}
            >
              <ScoreSheet score={snapshot.score} words={sheetWords} ending={snapshot.status === 'finished' ? snapshot.endText : null} />
            </Section>
            <Section
              title={DRONE_WORDS.sections.console}
              summary={errorCount > 0 ? <span className="font-bold text-rose-700">{text.consoleProblems(errorCount)}</span> : text.consoleMessages(logs.length)}
              open={open.console}
              onToggle={(isOpen) => setOpen((o) => ({ ...o, console: isOpen }))}
            >
              {/* (the banner, role="status", already says each sentence of the referee: the console does not say it again) */}
              <ConsolePanel logs={logs} onClear={clearLogs} onSelectBlock={selectBlock} timeText={formatRefereeTime} announce={false} />
            </Section>
          </div>
        </div>

        <section className="drone-program" aria-label={DRONE_WORDS.program.region}>
          <EditorToolbar
            ready={editorReady}
            canUndo={editorStatus.canUndo}
            canRedo={editorStatus.canRedo}
            blocks={editorStatus.blocks}
            examples={examples}
            onNew={onNew}
            onExample={onExample}
            onOpenFile={onOpenFile}
            onSave={onSave}
            onUndo={() => editorRef.current?.undo()}
            onRedo={() => editorRef.current?.redo()}
          />
          <div data-drone-editor className="relative isolate min-h-0 flex-1">
            <BlocklyEditor
              storageKey={WORKSPACE_KEY}
              palette={DRONE_GAME_ID}
              initialProgram={blankDroneProgram}
              mediaPath={BLOCKLY_MEDIA}
              onReady={onEditorReady}
              onStatus={onEditorStatus}
              onSavedNote={onSavedNote}
            />
            {/* An empty workspace says how to begin: under the open block palette (z-index 20), letting clicks and drags through,
                gone with the first block added. Its left edge clears the list of block groups. */}
            {editorReady && editorStatus.blocks <= 1 && (
              <p className="pointer-events-none absolute left-[10.75rem] right-10 top-28 z-10 max-w-sm text-sm leading-relaxed text-ink-500">
                {DRONE_WORDS.program.emptyWorkspace(canLoadExamples)}
              </p>
            )}
          </div>
        </section>
      </div>

      {rulesOpen && <RulesWindow onClose={closeRules} />}
    </div>
  );
}
