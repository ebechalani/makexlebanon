'use client';

/**
 * The simulator screen: block workspace on the left, stage with its controls and panels on the
 * right (stacked on narrow screens). It works for any Game; what is special about one category
 * (its examples, rules, combination editor, a few words) is passed in as props - see
 * ./fire-rescue/FireRescueSimulator.tsx (Fire Rescue Senior), ./fire-rescue-junior/FireRescueJuniorSimulator.tsx,
 * ./fire-chief/FireChiefSimulator.tsx, ./warehouse-sort/WarehouseSortSimulator.tsx,
 * ./locker-room/LockerRoomSimulator.tsx and ./fire-fighter/FireFighterSimulator.tsx.
 * Fire Cadet has a screen of its own: ./fire-cadet/FireCadetSimulator.tsx.
 *
 * Everything else the screen asks the game, the robot and the simulation:
 *   game.id                 the block palette (../blocks/palettes.ts), the saved work, the program files
 *   game.restartRules,      what the "Restart" button says and when it is off
 *     game.restartPenalty   (with Simulation.restartsLeft)
 *   game.overlays()         the zones of the "Zones" view
 *   game.startZone          where the robot may be put before the start, and - with the game's default
 *                           start position - where the button beside the turning buttons puts it
 *                           (./start-pose.ts: HomeKind)
 *   game.createReferee      how a moment of a match is written (./format.ts: timeTextOf)
 *   robotConfig             which sensors and motors the Sensors panel and the stage show (./robot-parts.ts)
 *   Simulation.world.walls  the walls on the stage
 *   Simulation.world.props  what the referee holds or has put on the robot, on the stage
 *   Simulation.finishDetail the referee's own sentence about the end of a match
 *   ScoreLine.time,         the times on the score sheet
 *     ScoreReport.time
 *
 * The screen is a page of the website: it starts under the site's header and fills the rest of
 * the window (its frame is in ./page-frame.ts, the sizes that follow from it in ./simulator.css).
 */
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { DEG } from '../core/geometry';
import type { GripperVariantId } from '../blocks/gripper-original';
import { paletteCategories } from '../blocks/palettes';
import type { Game, Pose, ProgramJson, RobotConfig, Simulation } from '../core/types';
import { BatchDialog, type BatchPreset, type BatchRandom, type BatchTieBreak } from './BatchDialog';
import { BlocklyEditor, type BlocklyEditorHandle, type EditorStatus } from './BlocklyEditor';
import { CombinationPanel, type RandomDraw } from './CombinationPanel';
import { ConsolePanel } from './ConsolePanel';
import { ControlBar } from './ControlBar';
import { CyberPiPanel, HoldButton } from './CyberPiPanel';
import { EditorToolbar } from './EditorToolbar';
import { GripperCodeDialog } from './GripperCodeDialog';
import { CentreIcon, EnlargeIcon, LockIcon, RotateLeftIcon, RotateRightIcon, RulerIcon, RulesIcon, SensorsIcon, ShrinkIcon, TestIcon, TrailIcon, ZonesIcon } from './icons';
import type { ExampleProgram } from './member-unlock';
import { blankProgram, hasRunnableScript, programFileName, serializeProgramFile, withoutRetiredBlocks } from './program-file';
import type { StageOptions } from './render';
import { robotParts } from './robot-parts';
import { EMPTY_RULER, followRobot, removeLastRulerPoint, startsOnRobot, type Ruler } from './ruler';
import type { CodeReader } from './scenario-code';
import { ScoreSheet, StatusLine } from './ScoreSheet';
import { screenWords, type ScreenWords } from './screen-words';
import { SensorDashboard } from './SensorDashboard';
import { StageCanvas } from './StageCanvas';
import { escapeAction, tabStop } from './stage-view';
import { headingDegrees, homeKind, homePose, isPose, poseFits, rotatedPose } from './start-pose';
import { PAGE_FRAME } from './page-frame';
import { isRecord, loadJson, saveJson, storageKey } from './storage';
import { ScreenTextContext, useScreenText } from './text/context';
import type { ScreenText } from './text/types';
import { TitleBar, titleBarButton } from './TitleBar';
import { useMemberExamples, type ExamplesConfig } from './useMemberExamples';
import { SPEEDS, useSimulation, type Speed } from './useSimulation';
import { button, FOCUSABLE, Section, toggleClass, usePopover } from './widgets';
// The simulator's own stylesheet travels with the simulator: the browser fetches it together with
// this screen, so pages that only link to the simulator never load it.
import './simulator.css';

/** Folder (in /public) with Blockly's own pictures. */
const BLOCKLY_MEDIA = '/blockly-media/';

export interface RulesSection {
  title: string;
  items: string[];
}

/**
 * A second part of the rules window with a heading of its own, under the rules - for what is
 * not a rule: Fire Chief lists there what the simulator assumes where the rules say nothing yet.
 */
export interface RulesPart {
  title: string;
  /** one sentence under the heading that says what kind of list this is */
  note?: string;
  sections: RulesSection[];
}

/**
 * What the closed Score sheet shows beside its heading. With a three-digit score (scoreDigits) it may
 * wrap onto a second line instead of being cut: « 500 / 500 points · cubes : 10/10 » is wider than a
 * 360 px phone has room for. Left out, it is the plain text, as it always was. (An inline style:
 * no stylesheet change.)
 */
function sheetSummary(summary: string, scoreDigits: number | undefined): ReactNode {
  return scoreDigits ? <span style={{ whiteSpace: 'normal' }}>{summary}</span> : summary;
}

export interface SimulatorAppProps<S> {
  /**
   * The word table of the screen in another language: the French page (Tri d’entrepôt, Robot en
   * fête 2027) hands in the French table (./text/fr.tsx). It is set above the whole screen, and
   * the frame says the table's language (lang="fr"). Left out: the screen is English, as it always
   * was - no table is set (the English one is the default, ./text/context.tsx) and the frame has no
   * lang of its own. (The page hands the table in, so that this screen does not import it: every
   * English page would download it.)
   */
  text?: ScreenText;
  game: Game<S>;
  robotConfig: RobotConfig;
  /** short name of the category for the header, e.g. "Fire Rescue Senior" */
  title: string;
  /** true: on a phone a title too long for its line wraps instead of being cut off (see TitleBarProps.wrapOnPhone) */
  titleWrapsOnPhone?: boolean;
  /**
   * How much of the table around the mat the stage shows, in mm. Left out: STAGE_MARGIN of
   * ./render.ts (45). A category without walls, in which the robot can drive off the mat, shows
   * the whole strip of table on which it can still move (Warehouse Sort: 100).
   */
  stageMargin?: number;
  /** what the start zone is called in this category, e.g. "Fire Station" */
  startZoneName: string;
  /**
   * The examples of the category: where on this website they are handed out. Neither the
   * programs nor their titles are part of the screen (see ./useMemberExamples.ts).
   * Pass one object that stays the same between renders.
   */
  examples: ExamplesConfig;
  rules: RulesSection[];
  /** one sentence under the heading of the rules, e.g. that they are a draft (left out: no sentence) */
  rulesNote?: string;
  /**
   * A link to a page of this website at the end of that sentence - where the rules file can be
   * downloaded, when the sentence names it (Locker Room). The link ends the sentence, so a full
   * stop is drawn after it. Left out: no link, and the sentence is drawn exactly as it always
   * was. Without `rulesNote` it is not shown.
   */
  rulesNoteLink?: { label: string; href: string };
  /** a second part under the rules, with its own heading (left out: the window ends with the rules) */
  rulesExtra?: RulesPart;
  /**
   * The sentences of the screen that are different in this category (see ./screen-words.ts).
   * Left out, or what is left out of it: the words of Fire Rescue.
   * Pass one object that stays the same between renders.
   */
  words?: Partial<ScreenWords>;
  /** where the robot stands when nothing was saved (must fit the start zone) */
  initialStartPose: Pose;
  /**
   * The corner of the mat that the "Enlarge" button lies on (always on the right): 'top' (left
   * out) or 'bottom'. The button covers a little of the mat, so a category picks the corner
   * where nothing has to be seen - in Fire Rescue the roof of a building at the top, in Fire
   * Chief the bottom (the fire can stand in the top corners).
   * A message of the simulator that is shown on the enlarged mat goes to the other edge: the
   * lower one for 'top', the upper one for 'bottom' (where the button is at the bottom the robot
   * starts at the bottom too, and the message would lie on it).
   */
  enlargeButtonCorner?: 'top' | 'bottom';
  /**
   * True: the head of the closed CyberPi panel shows the last line the program printed on the
   * CyberPi screen. Left out: it lists what the panel holds, as it always did. (For a category
   * whose programs often print what they found and end: the panel is closed until a student
   * opens it, and the message would be said where nobody looks.)
   */
  showLastPrint?: boolean;
  /**
   * false: the match controls have no "Restart" button - for a category whose rules have no
   * restarts (Locker Room). Left out: the button is there, and the game's restart rules say what
   * it does and when it is off.
   */
  restartButton?: boolean;
  /**
   * How many digits the score of the match controls always has room for, from the first second
   * (3: Logistique intelligente, whose score goes 0, 50, 100 … 500 - the number does not make
   * the box grow when it reaches 100). With it, the closed Score sheet's summary may take a
   * second line on a narrow phone instead of being cut (sheetSummary above). Left out by every
   * game before Logistique intelligente: the box and the summary are as they always were.
   */
  scoreDigits?: 3;
  /**
   * What to tell a student who finds the workspace empty, for a category whose students may look
   * here for blocks they made on another page (Fire Rescue Junior: where the blocks of the Fire
   * Rescue page are - ./fire-rescue-junior/earlier-blocks.ts). Called once, when the screen is
   * made; null: nothing to tell. The sentence is said once, as a message at the bottom of the
   * screen, when the editor is ready - and only if the workspace then holds no block but the
   * yellow start block. Left out: nothing is said.
   */
  emptyWorkspaceNote?: () => string | null;
  /**
   * true: this category has ONE setup and nothing is drawn (Fire Fighter). The title row has no
   * "Test on many …" button, and the panel of the combination shows only the category's own
   * editor (renderCombinationEditor): no code, no Random, no Default, no code field, no count.
   * Beside the panel's heading stand the words `words.scenarioSummary` ("one setup") instead of
   * the code. Left out: as always.
   */
  fixedSetup?: boolean;
  /** the category's own editor for a combination */
  renderCombinationEditor: (scenario: S, onChange: (next: S) => void) => ReactNode;
  /**
   * How this category reads a code that was typed in - and the code it saved for the next visit:
   * the combination it stands for, or one plain sentence that says why it is none (see
   * ./scenario-code.ts). Left out: the game decodes it (Game.decodeScenario).
   * Pass one function that stays the same between renders.
   */
  readCode?: CodeReader<S>;
  /**
   * The category's own random draws for the panel of the combination, in the place of the one
   * "Random" button (see ./CombinationPanel.tsx). Left out: that button, with game.randomScenario.
   * Pass one list that stays the same between renders.
   */
  randomDraws?: RandomDraw<S>[];
  /** ready-made lists for "Test on many ..." (left out: random lists only) */
  batchPresets?: BatchPreset<S>[];
  /** the category's own way to draw the random lists of "Test on many ..." (left out: game.randomScenario) */
  batchRandom?: BatchRandom<S>;
  /**
   * false: "Test on many ..." offers no random lists, only `batchPresets` (a category with so few
   * combinations that a test plays them all: Warehouse Sort). Left out: the random lists too.
   */
  batchRandomLists?: boolean;
  /** how "Test on many ..." ranks runs with equal points, where it is not by the time of the points (see BatchTieBreak) */
  batchTieBreak?: BatchTieBreak;
  /** the names of the lines in the summary of "Test on many ...", where a line's label changes with the combination (null: left out) */
  batchSummaryLabel?: (line: { id: string; label: string }) => string | null;
  /** the order of the lines in that summary, where the lines first seen come in a poor order (see BatchDialog summaryOrder; left out: as they first came) */
  batchSummaryOrder?: (line: { id: string }) => number;
}

type SectionId = 'score' | 'combination' | 'sensors' | 'cyberpi' | 'console';

const DEFAULT_OPEN: Record<SectionId, boolean> = {
  score: false,
  combination: true,
  sensors: false,
  cyberpi: false,
  console: false,
};

/**
 * What the stage shows on a first visit. `relief` is the view of the stage: false = seen from
 * above, as it always was; true = tilted, the "3D view" (./relief.ts). This line is the one place
 * where the view of a student who never pressed the view button is chosen. (What a student
 * chooses is remembered with the other choices of the stage: readSettings below.)
 *
 * The README says which of the two it is, in "The 3D view (tilted relief)": its sentence
 * "A first visit shows ..." has to change with this line (relief.test.ts compares the two).
 */
export const DEFAULT_VIEW: StageOptions = { overlays: false, sensors: true, trail: true, relief: false };

const ROTATE_STEPS = [1, 15, 90] as const;

/*
 * The pictures on the Zones / Sensors / Path / Ruler buttons are shown where they fit. The row
 * under the mat measures its own width (it is a "container"), because the stage column is
 * narrow on a tablet although the screen is not:
 *   - from 35rem: the four buttons with their pictures and the buttons that turn the robot fit on one row;
 *   - from 29rem: they fit on one row without the pictures;
 *   - below that the row has two lines anyway, and from 21rem the first line has room for the pictures
 *     (the four buttons are 334 px wide; 21rem is the row of a phone that is 360 px wide).
 * (Written out in full because Tailwind only finds complete class names.)
 */
const VIEW_ICON = 'hidden h-4 w-4 @[21rem]:block @[29rem]:hidden @[35rem]:block';

/*
 * The look of a button that lies on the mat itself: "Enlarge", and the button of the view. Small
 * and tight in its corner: even on the smallest mat (17rem) it covers very little. For a finger
 * the area that answers is larger than the button looks (the "before:" classes).
 * (Written out in full because Tailwind only finds complete class names.)
 */
const MAT_BUTTON = `inline-flex h-6 select-none items-center gap-1 rounded-lg bg-ink-950/80 px-2 text-xs font-bold text-white shadow-md ring-1 ring-inset ring-white/30 transition hover:bg-ink-950 pointer-coarse:before:absolute pointer-coarse:before:-inset-2 pointer-coarse:before:content-['']`;

interface Notice {
  text: string;
  tone: 'info' | 'error';
}

/**
 * One section of the rules window: its heading and its bullets.
 *
 * `asHeading`: the heading is a real heading of the page (<h3>), not a paragraph that only looks
 * like one. A window with two parts - the rules, and under them what is not a rule - is long,
 * and somebody who listens to the page with a screen reader finds a section, and the border
 * between the two parts, by its headings. (A window with one part keeps the markup it always
 * had. Both look the same: the classes are the same, and the website's stylesheet gives a
 * heading no look of its own.)
 */
function rulesSection(section: RulesSection, asHeading: boolean): ReactNode {
  const Heading = asHeading ? 'h3' : 'p';
  return (
    <div key={section.title} className="mt-3">
      <Heading className="text-xs font-bold uppercase tracking-wide text-brand-700">{section.title}</Heading>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-sm leading-snug">
        {section.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

/** What is remembered between visits (besides the blocks, which the editor saves itself). */
interface SavedSettings<S> {
  scenario: S;
  startPose: Pose;
  view: StageOptions;
  open: Record<SectionId, boolean>;
  speed: Speed;
  sound: boolean;
  rotateStep: number;
}

export function readSettings<S>(game: Game<S>, robotConfig: RobotConfig, fallbackPose: Pose, readCode?: CodeReader<S>): SavedSettings<S> {
  const raw = loadJson(storageKey(game.id, 'settings'), isRecord) ?? {};
  // (a category that reads codes its own way reads the saved one that way too: what could be set up before a reload is there after it)
  const decode = (code: string): S | null => {
    if (!readCode) return game.decodeScenario(code);
    const reading = readCode(code);
    return reading.ok ? reading.scenario : null;
  };
  const scenario = (typeof raw.scenario === 'string' ? decode(raw.scenario) : null) ?? game.defaultScenario();
  const safeFallback = poseFits(robotConfig, game.startZone, fallbackPose) ? fallbackPose : game.defaultStartPose;
  const startPose = isPose(raw.startPose) && poseFits(robotConfig, game.startZone, raw.startPose) ? raw.startPose : safeFallback;
  // (what was saved before the stage had two views has no `relief`: it gets the view of a first visit)
  const view = { ...DEFAULT_VIEW };
  if (isRecord(raw.view)) {
    for (const key of ['overlays', 'sensors', 'trail', 'relief'] as const) {
      if (typeof raw.view[key] === 'boolean') view[key] = raw.view[key];
    }
  }
  const open = { ...DEFAULT_OPEN };
  if (isRecord(raw.open)) {
    for (const key of Object.keys(DEFAULT_OPEN) as SectionId[]) {
      if (typeof raw.open[key] === 'boolean') open[key] = raw.open[key];
    }
  }
  const speed = SPEEDS.find((s) => s === raw.speed) ?? 1;
  const rotateStep = ROTATE_STEPS.find((s) => s === raw.rotateStep) ?? 90;
  return { scenario, startPose, view, open, speed, sound: raw.sound !== false, rotateStep };
}

/**
 * The screen, in its language. A table the page hands in is set here, above the screen itself, so
 * that the screen and every hook inside it (useSimulation: the console lines) read it.
 */
export function SimulatorApp<S>(props: SimulatorAppProps<S>) {
  if (props.text) {
    return (
      <ScreenTextContext.Provider value={props.text}>
        <SimulatorScreen {...props} />
      </ScreenTextContext.Provider>
    );
  }
  return <SimulatorScreen {...props} />;
}

function SimulatorScreen<S>(props: SimulatorAppProps<S>) {
  const { game, robotConfig, startZoneName } = props;
  // every text of the screen, in its language (./text: the English table unless the page sets another)
  const text = useScreenText();
  const words = useMemo(() => screenWords(props.words), [props.words]);
  // how this game writes a moment of a match (as its referee does, where the referee writes times down)
  const timeText = useMemo(() => text.timeTextOf(game), [game, text]);
  // what this robot has: the Sensors panel and the stage show only that
  const parts = useMemo(() => robotParts(robotConfig), [robotConfig]);
  // The Gripper blocks are shortcuts mBlock does not have, and the window that shows the real
  // mBlock code behind them belongs to them: a game whose palette has no Gripper group gets
  // neither the button nor the right-click entry nor the window.
  const hasGripperBlocks = useMemo(() => paletteCategories(game.id).includes('gripper'), [game.id]);

  const [saved] = useState(() => readSettings(game, robotConfig, props.initialStartPose, props.readCode));
  // (read once: it may look at what the browser keeps, and it must not change while the student works)
  const [emptyWorkspaceNote] = useState(() => props.emptyWorkspaceNote?.() ?? null);
  const [scenario, setScenario] = useState<S>(saved.scenario);
  const [view, setView] = useState<StageOptions>(saved.view);
  const [open, setOpen] = useState<Record<SectionId, boolean>>(saved.open);
  const [rotateStep, setRotateStep] = useState<number>(saved.rotateStep);
  const [ghost, setGhost] = useState<Pose | null>(null);
  const [batchOpen, setBatchOpen] = useState(false);
  // the window "Inside the Gripper blocks": closed (null), or open at one Gripper block (or at none)
  const [gripperCode, setGripperCode] = useState<{ at: GripperVariantId | null } | null>(null);
  const showGripperCode = useCallback((at: GripperVariantId | null) => setGripperCode({ at }), []);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [editorReady, setEditorReady] = useState(false);
  const [editorStatus, setEditorStatus] = useState<EditorStatus>({ canUndo: false, canRedo: false, blocks: 0 });
  const rules = usePopover<HTMLDivElement>();
  // which examples this visitor may see and load: the website's server says so (more with a code than without)
  const examples = useMemberExamples(props.examples);
  const canLoadExamples = Object.keys(examples.available).length > 0;

  // ------------------------------------------------------------------ the block editor
  const editorRef = useRef<BlocklyEditorHandle | null>(null);
  const onEditorReady = useCallback((handle: BlocklyEditorHandle | null) => {
    editorRef.current = handle;
    setEditorReady(handle !== null);
  }, []);
  const getProgram = useCallback((): ProgramJson | null => editorRef.current?.getProgram() ?? null, []);
  /**
   * True when the workspace was replaced (New, Examples, Open) while a match was on: the robot
   * still runs the program it was started with, which is no longer the one on screen. Blocks
   * of the two programs can carry the same ids, so until the next Start nothing lights up -
   * better than lighting up blocks the robot is not running.
   */
  const replacedDuringMatch = useRef(false);
  const highlightBlocks = useCallback((ids: string[]) => editorRef.current?.highlight(replacedDuringMatch.current ? [] : ids), []);

  // ------------------------------------------------------------------ the simulation
  const sim = useSimulation<S>({
    game,
    robotConfig,
    scenario,
    initialStartPose: saved.startPose,
    getProgram,
    onActiveBlocks: highlightBlocks,
    matchWord: words.match,
    scenarioWord: words.scenario,
    grabbedWord: words.grabbed,
    tableEdgeWord: words.tableEdge,
    // from 12 December 2026 a run needs a code: Start and Restart ask first (see `run` in ./useMemberExamples.ts)
    mayStart: () => examples.run === 'yes',
    onLocked: examples.askToRun,
  });
  const { snapshot, setSpeed, setSoundOn, setStartPose } = sim;
  const runState = snapshot.runState;
  const placing = runState === 'ready';
  const matchOn = runState === 'running' || runState === 'paused';

  // apply the remembered speed and sound once
  useEffect(() => {
    setSpeed(saved.speed);
    setSoundOn(saved.sound);
  }, [saved, setSoundOn, setSpeed]);

  // remember the settings for the next visit
  useEffect(() => {
    saveJson(storageKey(game.id, 'settings'), {
      scenario: game.encodeScenario(scenario),
      startPose: sim.startPose,
      view,
      open,
      speed: sim.speed,
      sound: sim.soundOn,
      rotateStep,
    });
  }, [game, scenario, sim.startPose, view, open, sim.speed, sim.soundOn, rotateStep]);

  // ------------------------------------------------------------------ small messages at the bottom of the screen
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const say = useCallback((text: string, tone: Notice['tone'] = 'info', showFor: number = tone === 'error' ? 6000 : 3500) => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice({ text, tone });
    noticeTimer.current = setTimeout(() => setNotice(null), showFor);
  }, []);
  const hush = useCallback(() => {
    if (noticeTimer.current) clearTimeout(noticeTimer.current);
    setNotice(null);
  }, []);
  // what the editor has to tell about the blocks it kept from the last visit (long enough to be read)
  const onSavedNote = useCallback((text: string) => say(text, 'info', 12000), [say]);
  // what the category tells a student who finds the workspace empty (props.emptyWorkspaceNote): once, when the
  // editor is ready, and only if the workspace holds no block but the start block (three sentences: long enough to be read)
  const emptyNoteSaid = useRef(false);
  useEffect(() => {
    if (!editorReady || emptyNoteSaid.current) return;
    emptyNoteSaid.current = true;
    if (emptyWorkspaceNote && editorStatus.blocks <= 1) say(emptyWorkspaceNote, 'info', 20000);
  }, [editorReady, editorStatus.blocks, emptyWorkspaceNote, say]);
  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current);
    },
    [],
  );

  // ------------------------------------------------------------------ placing the robot
  const notAllowed = text.notAllowed(startZoneName);

  const onPlace = useCallback(
    (pose: Pose, phase: 'move' | 'end') => {
      if (setStartPose(pose)) setGhost(null);
      // while dragging, show where the robot would be; on release it snaps back to the last allowed place
      else setGhost(phase === 'move' ? pose : null);
    },
    [setStartPose],
  );

  const ghostRef = useRef<Pose | null>(null);
  const startPoseRef = useRef(sim.startPose);
  useEffect(() => {
    ghostRef.current = ghost;
    startPoseRef.current = sim.startPose;
  });

  const onRotate = useCallback(
    (degrees: number) => {
      const from = ghostRef.current ?? startPoseRef.current;
      const result = rotatedPose(robotConfig, game.startZone, from, from.heading + degrees * DEG);
      if (result.legal && setStartPose(result.pose)) setGhost(null);
      else setGhost(result.pose);
    },
    [game, robotConfig, setStartPose],
  );

  // The button beside the turning buttons: into the middle of the start zone, or - in a game whose
  // default start position is not the middle - back to that position (see HomeKind in ./start-pose.ts).
  const defaultPose = useMemo(
    () => (poseFits(robotConfig, game.startZone, props.initialStartPose) ? props.initialStartPose : game.defaultStartPose),
    [game, robotConfig, props.initialStartPose],
  );
  const home = useMemo(() => homeKind(robotConfig, game.startZone, defaultPose), [game, robotConfig, defaultPose]);
  const homeWords = text.homeButtonWords(home, startZoneName);

  const centreRobot = () => {
    const from = ghost ?? sim.startPose;
    const pose = homePose(home, robotConfig, game.startZone, defaultPose, from.heading);
    if (setStartPose(pose)) setGhost(null);
    else say(home === 'default' ? notAllowed : text.notAllowedAtAngle(notAllowed), 'error');
  };

  const changeScenario = useCallback((next: S) => {
    setGhost(null);
    setScenario(next);
  }, []);

  // ------------------------------------------------------------------ the ruler
  // (The line is kept while the ruler is switched off, so that the student can drag the robot and
  // come back to the measurement. Nothing of it is saved: after a reload the ruler is off and empty.)
  const [rulerOn, setRulerOn] = useState(false);
  const [ruler, setRuler] = useState<Ruler>(EMPTY_RULER);
  const rulerButtonRef = useRef<HTMLButtonElement>(null);

  // The ruler measures on the floor, which a tilted picture does not show truthfully: while it is
  // on, the stage shows the field from above (showsRelief in ./stage-view.ts), and the 3D view
  // comes back by itself when it goes off. The first time the ruler takes the 3D view away like
  // this, one line says so (two short sentences: long enough to be read).
  const rulerNoticeSaid = useRef(false);
  useEffect(() => {
    if (!rulerOn || !view.relief || rulerNoticeSaid.current) return;
    rulerNoticeSaid.current = true;
    say(text.rulerFromAbove, 'info', 7000);
  }, [rulerOn, view.relief, say, text]);

  // a line that starts on the robot keeps starting on the robot when the robot is put somewhere else
  const rulerPoseRef = useRef(sim.startPose);
  useEffect(() => {
    const from = rulerPoseRef.current;
    rulerPoseRef.current = sim.startPose;
    if (from !== sim.startPose) setRuler((line) => followRobot(line, from, sim.startPose));
  }, [sim.startPose]);

  // A line can be started on the robot wherever it stands - also in the middle of the field,
  // after a match. Once the robot is somewhere else (Reset field puts it back into its start
  // zone) the words must not say "From the robot" any more. The place where the robot starts
  // every match counts as "the robot" all the time: a plan made there is still the robot's plan
  // while it drives.
  const rulerRobotThere = startsOnRobot(ruler, snapshot.pose, sim.startPose);
  const rulerReading = text.rulerText(ruler, rulerRobotThere);

  // ------------------------------------------------------------------ the enlarged stage
  // (How it is laid over the window is in simulator.css, at ".mbot2-stage-head[data-enlarged]".)
  const stageHeadRef = useRef<HTMLDivElement>(null);
  const enlargeButtonRef = useRef<HTMLButtonElement>(null);
  /**
   * Null: normal size. Otherwise the stage covers the window, and `keep` is the height it had in
   * the page: that room is kept free behind it, so that nothing in the page moves and "Shrink"
   * puts the stage back exactly where it was. Not saved: after a reload the stage is normal.
   */
  const [enlarged, setEnlarged] = useState<{ keep: number } | null>(null);
  const isEnlarged = enlarged !== null;
  const enlarge = () => setEnlarged({ keep: stageHeadRef.current?.getBoundingClientRect().height ?? 0 });
  const shrink = () => setEnlarged(null);

  // A long measurement of the ruler scrolls inside its row (simulator.css, .mbot2-ruler-text).
  // After every change - and when the row gets another size - its end is shown: that is where
  // the newest piece and the total are.
  const rulerTextRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    const row = rulerTextRef.current;
    if (row) row.scrollTop = row.scrollHeight;
  }, [rulerReading, rulerOn, isEnlarged]);

  useEffect(() => {
    if (!isEnlarged) return;
    const head = stageHeadRef.current;
    const page = document.documentElement;
    const column = head?.parentElement ?? null;
    // the page behind must not scroll (simulator.css) ...
    page.classList.add('mbot2-enlarged');
    // ... and should a browser let it scroll all the same, it is put back afterwards
    const scrolled = { page: window.scrollY, column: column?.scrollTop ?? 0 };
    const windowWidth = window.innerWidth;
    // the keyboard focus goes into the enlarged stage ...
    head?.focus({ preventScroll: true });
    // ... and Tab stays in it: the rest of the page is covered
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !head) return;
      const items = Array.from(head.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) => item.getClientRects().length > 0);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const active = document.activeElement instanceof HTMLElement ? items.indexOf(document.activeElement) : -1;
      const stop = tabStop(items.length, active, event.shiftKey);
      if (stop === null) return;
      event.preventDefault();
      items[stop].focus();
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      page.classList.remove('mbot2-enlarged');
      if (column && column.scrollTop !== scrolled.column) column.scrollTop = scrolled.column;
      if (window.scrollY !== scrolled.page) window.scrollTo({ top: scrolled.page, behavior: 'instant' });
      // The window got another width while the stage was enlarged (a tablet was turned): the page
      // is laid out differently now, and the old scroll position shows some other part of it.
      // Bring the stage into view. (Otherwise nothing is scrolled: the stage is where it was.)
      if (window.innerWidth !== windowWidth) head?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      // Back at the normal size the focus is on the button that enlarges the stage again. (The
      // button is looked up only now: it stands in another place while the ruler is on, and the
      // ruler may have been switched on or off in the enlarged stage.)
      // eslint-disable-next-line react-hooks/exhaustive-deps
      enlargeButtonRef.current?.focus({ preventScroll: true });
    };
  }, [isEnlarged]);

  // Escape undoes the smallest thing first: the last point of the ruler, then the enlarged
  // stage, then the ruler itself (see escapeAction in ./stage-view.ts).
  const rulerPoints = ruler.points.length;
  useEffect(() => {
    if (!rulerOn && !isEnlarged) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // The key belongs to the stage only while the stage is being used: the focus is in it, or
      // nowhere. (In the block editor Escape closes the block palette and leaves a number field;
      // a window on top of the page takes the key for itself before it gets here.)
      const target = event.target;
      const onStage = isEnlarged || target === document.body || (target instanceof Node && stageHeadRef.current?.contains(target) === true);
      if (!onStage) return;
      const action = escapeAction({ rulerOn, rulerPoints, enlarged: isEnlarged });
      if (!action) return;
      event.preventDefault();
      if (action === 'remove-point') setRuler(removeLastRulerPoint);
      else if (action === 'shrink') setEnlarged(null);
      else {
        // The ruler's row goes away. If the focus is on something in it (Clear, the Enlarge
        // button), it goes to the Ruler button: it must not get lost with the row.
        if (document.activeElement instanceof HTMLElement && document.activeElement.closest('.mbot2-ruler-row')) rulerButtonRef.current?.focus({ preventScroll: true });
        setRulerOn(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [rulerOn, rulerPoints, isEnlarged]);

  // ------------------------------------------------------------------ match buttons
  const start = () => {
    // running needs a code that is not there (yet): the Examples window opens at the code field
    if (examples.run !== 'yes') {
      examples.askToRun();
      return;
    }
    setGhost(null);
    if (!sim.start()) {
      say(text.editorStillLoading, 'error');
      return;
    }
    replacedDuringMatch.current = false;
    // a program with nothing under its yellow block ends in the same moment: say why
    const program = getProgram();
    if (program && !hasRunnableScript(program)) {
      say(text.nothingToRun(canLoadExamples));
    }
  };
  const reset = () => {
    setGhost(null);
    sim.reset();
  };

  // the first problem of a run opens the console, so that it is not missed
  const errorCount = useMemo(() => sim.logs.filter((line) => line.level === 'error').length, [sim.logs]);
  const hadErrors = useRef(false);
  useEffect(() => {
    if (errorCount > 0 && !hadErrors.current) setOpen((o) => ({ ...o, console: true }));
    hadErrors.current = errorCount > 0;
  }, [errorCount]);

  // ------------------------------------------------------------------ program buttons
  const replaceProgram = (program: ProgramJson, what: string): boolean => {
    const editor = editorRef.current;
    if (!editor) return false;
    if (editor.blockCount() > 1 && !window.confirm(text.replaceConfirm(what))) {
      return false;
    }
    if (!editor.loadProgram(program)) {
      say(text.programNotShown, 'error');
      return false;
    }
    if (matchOn) replacedDuringMatch.current = true;
    return true;
  };

  const onNew = () => {
    replaceProgram(blankProgram(), text.newProgramWhat);
  };

  const onExample = (example: ExampleProgram) => {
    if (replaceProgram(example.program, text.exampleWhat(example.title))) say(text.exampleLoaded(example.title));
  };

  const onOpenFile = (fileText: string, fileName: string) => {
    const parsed = text.parseProgramFile(fileText);
    if (!parsed.ok) {
      say(parsed.error, 'error');
      return;
    }
    // (blocks the simulator no longer has are taken out first: Blockly would refuse the whole file for one of them)
    const kept = withoutRetiredBlocks(parsed.program);
    if (!replaceProgram(kept.program, text.fileWhat(fileName))) return;
    // A program made in another game opens here too, but its blocks for parts this robot does
    // not have do not work: say so now, in plain words (and long enough to be read). The same
    // for blocks that were taken out.
    const notes = [text.retiredBlocksNote(kept, 'this program'), text.otherGameNote(kept.program, parsed.game, game.id)].filter((note) => note !== null);
    if (notes.length > 0) say(text.openedWithNotes(fileName, notes), 'info', 12000);
    else say(text.opened(fileName));
  };

  const onSave = () => {
    const program = editorRef.current?.getProgram();
    if (!program) return;
    const blob = new Blob([serializeProgramFile(game.id, program)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = programFileName(game.id);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    say(text.programSaved);
  };

  const selectBlock = useCallback(
    (blockId: string) => {
      if (!editorRef.current?.selectBlock(blockId)) say(text.blockGone, 'error');
    },
    [say, text],
  );

  // ------------------------------------------------------------------ derived texts
  const overlays = useMemo(() => game.overlays(scenario), [game, scenario]);
  const missions = snapshot.score.lines.filter((line) => line.max > 0 && line.id !== 'bonus');
  const missionsDone = missions.filter((line) => line.ok).length;
  const shownPose = ghost ?? sim.startPose;
  const toggleSection = (id: SectionId) => (value: boolean) => setOpen((o) => ({ ...o, [id]: value }));

  /** Open the score sheet and bring it into view. */
  const scoreSheetRef = useRef<HTMLDivElement>(null);
  const showScoreSheet = () => {
    // (the sheet is in the page, behind an enlarged stage)
    setEnlarged(null);
    setOpen((o) => ({ ...o, score: true }));
    requestAnimationFrame(() => scoreSheetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  };
  const toggleView = (key: keyof StageOptions) => () => setView((v) => ({ ...v, [key]: !v[key] }));

  /**
   * The button that enlarges the stage (and shrinks it again). It has two places, and only one
   * at a time:
   *   'mat'  on the top right corner of the mat, like the full-screen button of a video. The rows
   *          around the mat have no room left for it, and it must not cost the mat any size.
   *   'row'  at the end of the ruler's row under the mat, while the ruler is on. A button on the
   *          mat would take the clicks and taps that are meant to set a point there (on a small
   *          phone it covered both squares of the building in that corner), so with the ruler on
   *          nothing lies on the mat at all.
   */
  const sizeLabel = isEnlarged ? text.shrink : text.enlarge;
  /** the edge of the mat that the buttons on the mat lie on (see `enlargeButtonCorner`) */
  const matButtonEdge = props.enlargeButtonCorner === 'bottom' ? 'bottom-0.5' : 'top-0.5';
  const sizeButton = (place: 'mat' | 'row') => (
    <button
      ref={enlargeButtonRef}
      type="button"
      onClick={isEnlarged ? shrink : enlarge}
      aria-label={sizeLabel}
      title={text.sizeButtonHint({ rulerOn, rulerPoints, enlarged: isEnlarged })}
      className={
        place === 'mat'
          ? // small and tight in the corner: even on the smallest mat (17rem) it covers only the roof of the building there
            // (its look: MAT_BUTTON; which corner: see `enlargeButtonCorner`)
            `absolute right-0.5 ${matButtonEdge} ${MAT_BUTTON}`
          : 'inline-flex h-9 min-w-9 shrink-0 select-none items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2 text-xs font-bold text-ink-700 transition hover:bg-slate-50 active:bg-slate-100'
      }
    >
      {isEnlarged ? <ShrinkIcon className={place === 'mat' ? 'h-3.5 w-3.5' : 'h-4 w-4'} /> : <EnlargeIcon className={place === 'mat' ? 'h-3.5 w-3.5' : 'h-4 w-4'} />}
      {/* (in a narrow row only the picture is shown; the name of the button is still "Enlarge" / "Shrink") */}
      <span className={place === 'row' ? 'hidden @[30rem]:inline' : undefined}>{sizeLabel}</span>
    </button>
  );

  /**
   * The button that changes the view of the stage: seen from above, or tilted - the "3D view"
   * (./relief.ts). It lies on the mat as the "Enlarge" button does: on the same edge, with the
   * same look, at the other end. Its word is the view that a click brings ("3D view" while the
   * field is seen from above, "From above" while it is tilted), so it has no "pressed" state.
   * What is chosen is remembered with the other choices of the stage (`view`).
   * While the ruler is on it is not there: nothing may lie on the mat then (see sizeButton), and
   * the ruler shows the field from above whatever was chosen (showsRelief in ./stage-view.ts).
   */
  const viewButton = (
    <button type="button" onClick={toggleView('relief')} title={view.relief ? text.topViewHint : text.reliefViewHint} className={`absolute left-0.5 ${matButtonEdge} ${MAT_BUTTON}`}>
      {view.relief ? text.topView : text.reliefView}
    </button>
  );

  // the rules window: with a second part under the rules, its titles are real headings (see rulesSection)
  const twoPartRules = props.rulesExtra !== undefined;
  const RulesTitle = twoPartRules ? 'h2' : 'p';
  // (a heading of this website is set a little tighter and its lines are balanced: these two titles
  // keep the look they had as plain paragraphs. The title of a window without a second part IS a
  // paragraph, and its classes are what they always were.)
  const rulesTitleLook = `text-base font-bold text-ink-900${twoPartRules ? ' tracking-normal text-wrap' : ''}`;

  /** The small message of the simulator (see `say`). */
  const message = notice && (
    <p
      role={notice.tone === 'error' ? 'alert' : 'status'}
      className={`max-w-xl rounded-card px-4 py-2.5 text-sm font-semibold text-white shadow-xl ${notice.tone === 'error' ? 'bg-rose-700' : 'bg-ink-900'}`}
    >
      {notice.text}
    </p>
  );

  return (
    <div className={`${PAGE_FRAME} text-ink-900`} lang={props.text?.locale}>
      {/* ================================================================ title row (under the site header) */}
      <TitleBar title={props.title} wrapOnPhone={props.titleWrapsOnPhone}>
        {/* (a category with one setup has nothing to test it on many of: see `fixedSetup`) */}
        {!props.fixedSetup && (
          <button
            type="button"
            onClick={() => {
              hush();
              // running needs a code that is not there (yet): the Examples window opens at the code field
              if (examples.run !== 'yes') examples.askToRun();
              else setBatchOpen(true);
            }}
            disabled={!editorReady}
            className={titleBarButton}
            title={examples.run === 'no' ? text.examplesWords.testNeedsCode : examples.run === 'checking' ? text.examplesWords.checkingCode : words.batchHint}
            aria-label={examples.run === 'no' ? text.examplesWords.testNeedsCode : undefined}
            data-run-locked={examples.run === 'yes' ? undefined : examples.run}
          >
            <TestIcon className="h-4 w-4" />
            <span className="hidden md:inline">{text.testOnMany(words.scenarios)}</span>
            <span className="md:hidden">{text.testShort}</span>
            {examples.run === 'no' && <LockIcon className="h-3.5 w-3.5 text-ink-500" />}
          </button>
        )}
        <div className="relative" ref={rules.ref}>
          <button type="button" onClick={() => rules.setOpen(!rules.open)} aria-expanded={rules.open} aria-haspopup="true" className={titleBarButton}>
            <RulesIcon className="h-4 w-4" />
            {text.rulesButton}
          </button>
          {rules.open && (
            <div
              role="region"
              aria-label={text.rulesRegion}
              className="mbot2-rules-panel absolute right-0 top-full z-40 mt-2 w-[min(30rem,calc(100vw-1.5rem))] overflow-y-auto rounded-card border border-slate-200 bg-white p-4 text-ink-800 shadow-2xl"
            >
              {/* (a window with two parts has real headings: see rulesSection) */}
              <RulesTitle className={rulesTitleLook}>{text.rulesTitle(props.title)}</RulesTitle>
              {props.rulesNote && (
                <p className="mt-1 rounded-md bg-amber-100 px-2 py-1 text-xs font-semibold leading-snug text-amber-900">
                  {props.rulesNote}
                  {/* (where the sentence sends the reader: underlined, so that it reads as a link inside the coloured note) */}
                  {props.rulesNoteLink && (
                    <>
                      {' '}
                      <Link href={props.rulesNoteLink.href} className="rounded-sm underline underline-offset-2 hover:text-amber-950" data-rules-note-link>
                        {props.rulesNoteLink.label}
                      </Link>
                      .
                    </>
                  )}
                </p>
              )}
              {props.rules.map((section) => rulesSection(section, twoPartRules))}
              {/* what is not a rule gets its own heading, clearly apart from the rules above it */}
              {props.rulesExtra && (
                <div className="mt-4 border-t-2 border-slate-200 pt-3" data-rules-extra>
                  <h2 className={rulesTitleLook}>{props.rulesExtra.title}</h2>
                  {props.rulesExtra.note && <p className="mt-1 rounded-md bg-sky-100 px-2 py-1 text-xs font-semibold leading-snug text-sky-900">{props.rulesExtra.note}</p>}
                  {props.rulesExtra.sections.map((section) => rulesSection(section, true))}
                </div>
              )}
            </div>
          )}
        </div>
      </TitleBar>

      {/* (the page's <main> is the website's own, in src/app/layout.tsx) */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* ============================================================== blocks */}
        {/* (side by side, the blocks get all the width the stage column does not need: see .mbot2-stage-column in simulator.css) */}
        <section aria-label={text.yourProgram} className="relative flex h-[72dvh] min-h-[26rem] flex-col border-b border-slate-300 bg-white lg:h-auto lg:min-h-0 lg:min-w-0 lg:flex-1 lg:border-b-0 lg:border-r">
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
          <div className="relative isolate min-h-0 flex-1">
            <BlocklyEditor
              storageKey={storageKey(game.id, 'workspace')}
              palette={game.id}
              initialProgram={blankProgram}
              mediaPath={BLOCKLY_MEDIA}
              onReady={onEditorReady}
              onStatus={setEditorStatus}
              onGripperCode={hasGripperBlocks ? showGripperCode : undefined}
              onSavedNote={onSavedNote}
            />
            {/* An empty workspace says how to begin. The note lies under the open block palette
                (which has z-index 20) and lets clicks and drags through; it goes away with the
                first block that is added. Its left edge clears the list of block groups. */}
            {editorReady && editorStatus.blocks <= 1 && (
              <p className="pointer-events-none absolute left-[10.75rem] right-10 top-28 z-10 max-w-sm text-sm leading-relaxed text-ink-500">
                {/* (the last sentence only for a visitor who can open one: the examples are for members) */}
                {text.emptyWorkspace(canLoadExamples)}
              </p>
            )}
          </div>
        </section>

        {/* ============================================================== stage */}
        <section
          aria-label={text.stageRegion}
          data-enlarged={isEnlarged ? '' : undefined}
          className="mbot2-stage-column relative flex min-h-0 flex-col gap-2 p-3 lg:shrink-0 lg:overflow-y-auto"
        >
          {/* while the stage covers the window, this keeps its room in the page free */}
          {enlarged && <div aria-hidden="true" className="shrink-0" style={{ height: enlarged.keep }} />}

          {/* The upper part of the stage: the part that "Enlarge" lays over the whole window (.mbot2-stage-head in simulator.css). */}
          <div
            ref={stageHeadRef}
            // (the scroll margins keep it clear of the site's sticky header when it is brought into view)
            className="mbot2-stage-head flex scroll-mb-3 scroll-mt-24 flex-col gap-2 lg:scroll-mt-3"
            data-enlarged={isEnlarged ? '' : undefined}
            data-ruler={rulerOn ? '' : undefined}
            role={isEnlarged ? 'dialog' : undefined}
            aria-modal={isEnlarged ? true : undefined}
            aria-label={isEnlarged ? text.stageEnlarged : undefined}
            tabIndex={isEnlarged ? -1 : undefined}
          >
          <ControlBar
            runState={runState}
            canStart={editorReady}
            timeLeft={snapshot.timeLeft}
            score={snapshot.score}
            restartPenalty={game.restartPenalty}
            restartRules={game.restartRules}
            restartsLeft={snapshot.restartsLeft}
            restartButton={props.restartButton}
            scoreDigits={props.scoreDigits}
            words={words}
            speed={sim.speed}
            onSpeed={sim.setSpeed}
            onStart={start}
            onStop={sim.stop}
            onPause={sim.pause}
            onResume={sim.resume}
            onRestart={sim.restart}
            onFinished={sim.declareFinished}
            onReset={reset}
            runLocked={examples.run === 'yes' ? null : examples.run}
          />

          <StatusLine
            runState={runState}
            finishReason={snapshot.finishReason}
            finishDetail={snapshot.finishDetail}
            score={snapshot.score}
            time={snapshot.time}
            restarts={snapshot.restarts}
            restartPenalty={game.restartPenalty}
            restartRules={game.restartRules}
            restartsLeft={snapshot.restartsLeft}
            words={words}
            timeText={timeText}
            // (a referee that writes its own sentences can write long ones: the line keeps to their first words)
            briefEnding={game.createReferee !== undefined}
            readyHint={text.readyHint(startZoneName, rulerOn, isEnlarged)}
            placingProblem={placing && ghost ? text.placingProblem(notAllowed) : null}
            onShowSheet={showScoreSheet}
          />

          {/* as large as fits under the controls without scrolling: .mbot2-mat in simulator.css (the width of the column follows this size) */}
          {/* (.mbot2-mat-cell is no box of its own until the stage is enlarged) */}
          <div className="mbot2-mat-cell">
          <div className="mbot2-mat relative mx-auto aspect-square w-full">
            <StageCanvas
              simRef={sim.simRef as RefObject<Simulation<unknown>>}
              trail={sim.trail}
              subscribeFrame={sim.subscribeFrame}
              options={view}
              overlays={overlays}
              placing={placing}
              ghost={placing ? ghost : null}
              onPlace={onPlace}
              onRotate={onRotate}
              ruler={rulerOn ? ruler : null}
              onRuler={setRuler}
              margin={props.stageMargin}
            />
            {/* (while the ruler is on, nothing lies on the mat: the view button is not there ...) */}
            {!rulerOn && viewButton}
            {/* (... and the "Enlarge" button stands in the ruler's row instead: see sizeButton) */}
            {!rulerOn && sizeButton('mat')}
            {/* In the enlarged stage a message of the simulator is shown on the lower edge of the mat:
                at the bottom of the window it would lie on the buttons under the mat. */}
            {/* (where the "Enlarge" button lies on the lower edge, the message is shown on the upper edge: see `enlargeButtonCorner`) */}
            {isEnlarged && message && (
              <div className={`pointer-events-none absolute inset-x-0 ${props.enlargeButtonCorner === 'bottom' ? 'top-3' : 'bottom-3'} z-10 flex justify-center px-3`}>{message}</div>
            )}
          </div>
          </div>

          {/* The measurement of the ruler as text: for screen readers, for copying, and because the numbers on a small mat are hard to read. */}
          {/* (The row measures its own width: the button at its end shows its name only where there is room.) */}
          {rulerOn && (
            <div className="mbot2-ruler-row @container flex items-start gap-2">
              <div className="flex min-h-9 min-w-0 flex-1 items-center gap-2 rounded-lg border border-orange-300 bg-orange-50 py-0.5 pl-2.5 pr-1 text-xs leading-tight text-ink-900">
                {/* A long measurement does not make the row taller and push the buttons below it out of
                    the window: it scrolls inside the row (.mbot2-ruler-text in simulator.css). From two
                    points on, the text can be reached with the Tab key, so that it can be scrolled with
                    the keyboard too. */}
                <p ref={rulerTextRef} aria-live="polite" tabIndex={rulerPoints >= 2 ? 0 : undefined} className="mbot2-ruler-text min-w-0 flex-1 font-medium tabular-nums">
                  <span className="sr-only">{text.rulerPrefix}</span>
                  {rulerReading}
                </p>
                <button
                  type="button"
                  onClick={() => setRuler(EMPTY_RULER)}
                  disabled={rulerPoints === 0}
                  className="inline-flex h-7 shrink-0 select-none items-center rounded-md border border-orange-300 bg-white px-2 text-xs font-semibold text-ink-700 transition hover:bg-orange-100 disabled:cursor-not-allowed disabled:opacity-40"
                  title={text.clearRulerHint}
                >
                  {text.clearRuler}
                </button>
              </div>
              {sizeButton('row')}
            </div>
          )}

          {/* what to show on the stage, and where the robot starts */}
          {/* (the row measures its own width: see VIEW_ICON) */}
          <div className="@container">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <div className="flex items-center gap-1.5" role="group" aria-label={text.showOnStage}>
              <button type="button" aria-pressed={view.overlays} onClick={toggleView('overlays')} className={toggleClass(view.overlays)} title={words.zonesHint}>
                <ZonesIcon className={VIEW_ICON} />
                {text.zones}
              </button>
              <button type="button" aria-pressed={view.sensors} onClick={toggleView('sensors')} className={toggleClass(view.sensors)} title={text.sensorsViewHint(parts)}>
                <SensorsIcon className={VIEW_ICON} />
                {text.sensorsButton}
              </button>
              <button type="button" aria-pressed={view.trail} onClick={toggleView('trail')} className={toggleClass(view.trail)} title={text.pathHint}>
                <TrailIcon className={VIEW_ICON} />
                {text.path}
              </button>
              <button
                ref={rulerButtonRef}
                type="button"
                aria-pressed={rulerOn}
                onClick={() => setRulerOn(!rulerOn)}
                className={toggleClass(rulerOn)}
                title={text.rulerHint}
              >
                <RulerIcon className={VIEW_ICON} />
                {text.rulerButton}
              </button>
            </div>

            {/* during a match the robot cannot be placed any more: its two buttons take that spot, so that
                "when button A pressed" programs can be started while watching the stage */}
            {matchOn && (
              <div className="ml-auto flex items-center gap-1.5" role="group" aria-label={text.cyberPiButtons}>
                <span className="text-xs font-semibold text-ink-600" title={text.cyberPiButtonsHint}>
                  CyberPi
                </span>
                <HoldButton name="a" label={text.buttonA} onButton={sim.setButton} className="h-9 w-9 rounded-full text-sm">
                  A
                </HoldButton>
                <HoldButton name="b" label={text.buttonB} onButton={sim.setButton} className="h-9 w-9 rounded-full text-sm">
                  B
                </HoldButton>
              </div>
            )}

            <div className={matchOn ? 'hidden' : 'ml-auto flex items-center gap-1.5'} role="group" aria-label={text.startPosition}>
              <span className="font-mono text-xs tabular-nums text-ink-600" title={text.headingHint}>
                {headingDegrees(shownPose.heading)}°
              </span>
              <button type="button" onClick={() => onRotate(-rotateStep)} disabled={!placing} className={button.icon} aria-label={text.turnLeftLabel(rotateStep)} title={text.turnLeftHint}>
                <RotateLeftIcon className="h-4 w-4" />
              </button>
              <button type="button" onClick={() => onRotate(rotateStep)} disabled={!placing} className={button.icon} aria-label={text.turnRightLabel(rotateStep)} title={text.turnRightHint}>
                <RotateRightIcon className="h-4 w-4" />
              </button>
              <label className="sr-only" htmlFor="rotate-step">
                {text.turningStep}
              </label>
              <select
                id="rotate-step"
                value={rotateStep}
                disabled={!placing}
                onChange={(event) => setRotateStep(Number(event.target.value))}
                className="h-9 rounded-lg border border-slate-300 bg-white px-1.5 text-xs font-semibold text-ink-700 disabled:opacity-40"
                title={text.turningStepHint}
              >
                {ROTATE_STEPS.map((step) => (
                  <option key={step} value={step}>
                    {step}°
                  </option>
                ))}
              </select>
              <button type="button" onClick={centreRobot} disabled={!placing} className={button.icon} aria-label={homeWords.label} title={homeWords.hint}>
                <CentreIcon className="h-4 w-4" />
              </button>
            </div>

          </div>
          </div>
          </div>

          {/* (stacked, the page itself scrolls to the sheet: keep it clear of the site's sticky header) */}
          <div ref={scoreSheetRef} className="scroll-mb-3 scroll-mt-24 lg:scroll-mt-3">
          <Section
            title={text.scoreSheet}
            summary={sheetSummary(text.scoreSheetSummary(snapshot.score, missionsDone, missions.length, words), props.scoreDigits)}
            open={open.score}
            onToggle={toggleSection('score')}
          >
            {/* (the referee's whole sentence about the end stands on the sheet: the status line shows its first words) */}
            <ScoreSheet score={snapshot.score} words={words} ending={runState === 'finished' ? snapshot.finishDetail : null} />
          </Section>
          </div>

          <Section
            title={words.scenarioTitle}
            summary={props.fixedSetup ? words.scenarioSummary : <span className="font-mono">{game.encodeScenario(scenario)}</span>}
            open={open.combination}
            onToggle={toggleSection('combination')}
          >
            {/* (one setup: the category's own list of it, and nothing to choose - see `fixedSetup`) */}
            {props.fixedSetup ? (
              props.renderCombinationEditor(scenario, changeScenario)
            ) : (
              <CombinationPanel game={game} scenario={scenario} onChange={changeScenario} words={words} readCode={props.readCode} randomDraws={props.randomDraws}>
                {props.renderCombinationEditor(scenario, changeScenario)}
              </CombinationPanel>
            )}
          </Section>

          <Section
            title={text.sensorsTitle}
            summary={text.sensorSummary(parts, snapshot.sensors)}
            open={open.sensors}
            onToggle={toggleSection('sensors')}
          >
            <SensorDashboard snapshot={snapshot} robotConfig={robotConfig} />
            <p className="mt-2 text-xs text-ink-500">
              {sim.realMat ? text.lineSensorReal : text.lineSensorDrawn}
            </p>
          </Section>

          <Section title="CyberPi" summary={text.cyberPiSummary(snapshot.screenLines, props.showLastPrint === true)} open={open.cyberpi} onToggle={toggleSection('cyberpi')}>
            <CyberPiPanel
              lines={snapshot.screenLines}
              labels={snapshot.screenLabels}
              leds={snapshot.leds}
              onButton={sim.setButton}
              soundOn={sim.soundOn}
              onSound={sim.setSoundOn}
            />
          </Section>

          <Section
            title={text.consoleTitle}
            summary={errorCount > 0 ? <span className="font-bold text-rose-700">{text.consoleProblems(errorCount)}</span> : text.consoleMessages(sim.logs.length)}
            open={open.console}
            onToggle={toggleSection('console')}
          >
            <ConsolePanel logs={sim.logs} onClear={sim.clearLogs} onSelectBlock={selectBlock} timeText={timeText} />
          </Section>
        </section>
      </div>

      {/* ================================================================ floating message */}
      {/* (it lets clicks through: a message must never be in the way of a button below it) */}
      {/* (side by side, it sits at the bottom of the block workspace, where it covers no button of the stage) */}
      {/* (while the stage is enlarged, the message is shown on the mat instead: see above) */}
      {message && !isEnlarged && <div className="mbot2-toast pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-3">{message}</div>}

      {batchOpen && (
        <BatchDialog
          game={game}
          robotConfig={robotConfig}
          getProgram={getProgram}
          startPose={sim.startPose}
          getSampler={sim.getSampler}
          currentScenario={scenario}
          presets={props.batchPresets}
          random={props.batchRandom}
          randomLists={props.batchRandomLists}
          tieBreak={props.batchTieBreak}
          summaryLabel={props.batchSummaryLabel}
          summaryOrder={props.batchSummaryOrder}
          words={words}
          onPick={(picked) => {
            setBatchOpen(false);
            changeScenario(picked);
            say(text.scenarioLoaded(words.scenario));
          }}
          onClose={() => setBatchOpen(false)}
          mayRun={examples.run === 'yes'}
          onLocked={() => {
            setBatchOpen(false);
            examples.askToRun();
          }}
        />
      )}

      {hasGripperBlocks && gripperCode && (
        <GripperCodeDialog
          robotConfig={robotConfig}
          at={gripperCode.at}
          getEditor={() => editorRef.current}
          mediaPath={BLOCKLY_MEDIA}
          onConverted={() => {
            // (as after New / Examples / Open: the robot still runs the blocks it was started with)
            if (matchOn) replacedDuringMatch.current = true;
          }}
          onClose={() => setGripperCode(null)}
        />
      )}
    </div>
  );
}
