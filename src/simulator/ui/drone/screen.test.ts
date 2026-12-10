/**
 * The screen of the Drone simulator without a browser (design 10.4): its files read as text, its
 * parts drawn to HTML with react-dom/server and, in a stand-in document (jsdom), flown with keys
 * and fingers.
 *
 *   - Words: no file of the folder but ./words.ts and ./rules.ts holds an English sentence; the
 *     stylesheet shows none; no level word and not the general screen's score-width prop
 *     anywhere in the folder, this file included.
 *   - The loader: the screen comes through a dynamic import without the server; the title row as
 *     the site's test reads it.
 *   - Imports: none of the general block screen's parts; following the imports from the loader
 *     (its import() included), the engine of the other games is never reached, and no list of
 *     examples, no example, no code of any game either.
 *   - The stylesheet: every class begins with "drone-", the sizes and the three layouts of 6.2, and
 *     what stands elsewhere on a narrow stage or in a narrow row of buttons; the block editor's
 *     look comes from ../simulator.css, and nothing else of that file reaches the screen.
 *   - The run buttons in every state of the table of 6.3, the switches, the chips, the gauge and
 *     the stage, drawn to HTML.
 *   - In a document (skipped without jsdom): the keys fly a real run; the two pads give sticks and
 *     spring back; the Rules window opens and closes; the frame loop runs the clock at the chosen
 *     speed only while the program flies.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Fragment, createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';
import type { ProgramJson } from '../../core/types';
import { REST_Z, START_POSE } from '../../drone/field';
import { NO_STICKS, heightOf, type Sticks } from '../../drone/flight';
import { DRONE, DRONE_GAME_ID } from '../../drone/numbers';
import { REFEREE_WORDS } from '../../drone/referee';
import { createDroneSim, type DroneSim } from '../../drone/sim';
import { tickUntil } from '../../drone/test-helpers';
import * as B from '../../vm/builder';
import { ConsolePanel } from '../ConsolePanel';
import type { LogLine } from '../format';
import { DroneStage } from './DroneStage';
import { GAUGE_MARKS, GAUGE_TOP } from './gauge';
import { BALL_LABEL_Y, HeightGauge } from './HeightGauge';
import { attachKeys } from './keys';
import { DRONE_ASSUMPTIONS, DRONE_RULES, DRONE_RULES_TEXT_LABEL } from './rules';
import { RulesWindow } from './RulesWindow';
import { CameraSwitch, RunButtons, RunClock, RunKindSwitch, RunPoints, SpeedSwitch } from './RunBar';
import { controlsFor, snapshotOf } from './run-state';
import { padSticks } from './sticks';
import { StickPads } from './Sticks';
import { FRAME_CAP_SECONDS, useDroneSim, type DroneSimHandle } from './useDroneSim';
import { PILOT_CAMERA, SCENE_COLOURS, makeView, project } from './view3d';
import { DRONE_ROBOT_WORD, DRONE_TITLE, DRONE_WORDS, fieldInWords } from './words';

const HERE = path.dirname(fileURLToPath(import.meta.url));
/** The folder of the repository (four folders up: src/simulator/ui/drone). */
const ROOT = path.resolve(HERE, '../../../..');
const here = (name: string): string => path.join(HERE, name);
const read = (name: string): string => readFileSync(here(name), 'utf8');
const fromRoot = (file: string): string => path.join(ROOT, file);
/** A path from the repository's folder, with forward slashes. */
const relative = (file: string): string => path.relative(ROOT, file).split(path.sep).join('/');
const nothing = (): void => undefined;

/** The files of the screen (not its tests). */
const SCREEN_FILES = readdirSync(HERE).filter((name) => /\.(ts|tsx)$/.test(name) && !name.endsWith('.test.ts'));
/** The parts this package added (design 10.4: the loader, the screen, the loop, the stage and what lies on it, the pads, the rules window). */
const PARTS = ['DroneLoader.tsx', 'DroneSimulator.tsx', 'useDroneSim.ts', 'HeightGauge.tsx', 'DroneStage.tsx', 'Sticks.tsx', 'RunBar.tsx', 'RulesWindow.tsx'];

/** What a reader sees: the tags taken out, the quotation marks back as typed. */
const text = (html: string): string =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
const draw = (element: ReactElement): string => renderToStaticMarkup(element);
const labels = (html: string): string[] => [...html.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1].replace(/&#x27;/g, "'").replace(/&quot;/g, '"'));

/** A program of one script under the drone's start block. */
const prog = (...blocks: B.BlockNode[]): ProgramJson => B.program([B.script(B.whenRunStarts(), blocks)]);
/** A coded run's program that takes off and flies on for a while. */
const flight = (): ProgramJson => prog(B.droneTakeOff(), B.droneFly('forward', 200), B.droneLand());

// =============================================================================================
// Words: only words.ts and rules.ts hold English sentences
// =============================================================================================

/** Small words that a class list, a path or a key name never holds, but an English sentence nearly always does. */
const SMALL_WORDS = /^(the|a|an|to|of|and|or|is|are|in|on|it|its|your|you|this|that|with|for|not|no|here|there|first|then|drone|run|fly|window|windows|press|land|points?)$/i;

/** Does this text read as English words (rather than a class list, a path, a colour or a media query)? */
function readsAsEnglish(t: string): boolean {
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length < 2) return false;
  if (/[.!?]$/.test(t) && /[A-Za-z]{2,}/.test(t)) return true;
  if (/(^|\s)[A-Z][a-z]+\s+[A-Za-z]/.test(t)) return true;
  return words.some((w) => SMALL_WORDS.test(w.replace(/[.,:;!?]$/, '')));
}

/** Every text of a source file that a screen could show: string literals, the parts of template literals, and JSX text. */
function shownTexts(name: string, source: string): string[] {
  const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, name.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) {
      if (/[A-Za-z]/.test(node.text)) out.push(`jsx: ${node.text.trim()}`);
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      // (not the names of modules, not the directive 'use client')
      const skip = ts.isImportDeclaration(node.parent) || ts.isExportDeclaration(node.parent) || ts.isExpressionStatement(node.parent);
      if (!skip && readsAsEnglish(node.text.trim())) out.push(node.text.trim());
    } else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
      if (readsAsEnglish(node.text.trim())) out.push(node.text.trim());
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return out;
}

test('the reading of English words works: a sentence, a label and a JSX text are found; class lists, media queries and paths are not', () => {
  const found = shownTexts('X.tsx', `
    const a = 'Press Go first.';
    const b = 'Take off the drone';
    const c = 'inline-flex min-h-11 min-w-11 items-center rounded-xl border-2 px-3 hover:bg-slate-50';
    const d = '(any-pointer: coarse)';
    const e = '/blockly-media/';
    const g = \`\${x} drone-app text-ink-900\`;
    const h = <p className="drone-keys">Fly the drone</p>;
  `);
  assert.deepEqual(found, ['Press Go first.', 'Take off the drone', 'jsx: Fly the drone']);
});

test('every word of the screen is in words.ts or rules.ts: no other file of the folder holds an English sentence (allowed: the title row\'s "Drone" and "manual or coded")', () => {
  // the title row is written out in the loader and the screen, as the site's test reads it (ui/site-section.test.ts): the same words
  assert.equal(DRONE_TITLE, 'Drone');
  assert.equal(DRONE_ROBOT_WORD, 'manual or coded');
  const ALLOWED = new Set([DRONE_TITLE, DRONE_ROBOT_WORD]);
  for (const part of PARTS) assert.ok(SCREEN_FILES.includes(part), part);
  assert.ok(SCREEN_FILES.length >= 19, SCREEN_FILES.join(', '));
  for (const name of SCREEN_FILES) {
    if (name === 'words.ts' || name === 'rules.ts') continue;
    const found = shownTexts(name, read(name)).filter((t) => !ALLOWED.has(t));
    assert.deepEqual(found, [], `${name} holds words of its own`);
  }
  // and the two that do hold them really do
  assert.ok(shownTexts('words.ts', read('words.ts')).length > 40);
  assert.ok(shownTexts('rules.ts', read('rules.ts')).length > 40);
  // the stylesheet shows no words either (no "content", or only the empty one)
  for (const m of read('drone.css').matchAll(/(?:^|[\s;{])content:\s*([^;]+);/g)) assert.equal(m[1].trim(), "''");
});

test("no level word and not the general screen's score-width prop in the folder: not in the code, a comment, the stylesheet or a test", () => {
  // (put together from pieces, so that not even this file holds them whole)
  const LEVEL_WORDS = new RegExp(['star' + 'ter', 'inter' + 'mediate', 'adv' + 'anced'].join('|'), 'i');
  const GENERAL_PROP = 'score' + 'Digits';
  const files = readdirSync(HERE).filter((name) => /\.(ts|tsx|css)$/.test(name));
  assert.ok(files.includes('drone.css') && files.includes('screen.test.ts'));
  for (const name of files) {
    const source = read(name);
    assert.doesNotMatch(source, LEVEL_WORDS, name);
    assert.ok(!source.includes(GENERAL_PROP), `${name}: the general screen's prop`);
  }
});

// =============================================================================================
// The loader, the imports
// =============================================================================================

test('the loader: the screen comes through a dynamic import, without the server; the loading screen and the screen have the same title row', () => {
  const loader = read('DroneLoader.tsx');
  assert.match(loader, /^'use client';\n/);
  assert.ok(loader.includes("dynamic(() => import('./DroneSimulator'), { ssr: false,"), 'the screen is not drawn on the server');
  assert.match(loader, /<TitleBar title="Drone" robot="manual or coded" wrapOnPhone \/>/);
  assert.match(loader, /\{DRONE_WORDS\.loading\}/);
  assert.match(loader, /export function DroneLoader\(\) \{\s*return <DroneSimulator \/>;\s*\}/);
  const screen = read('DroneSimulator.tsx');
  assert.match(screen, /^'use client';\n/);
  assert.match(screen, /export default function DroneSimulator\(\)/);
  assert.match(screen, /<TitleBar title="Drone" robot="manual or coded" wrapOnPhone>/);
  // every part that is a component of its own is a client file too
  for (const part of PARTS) assert.match(read(part), /^'use client';\n/, part);
});

/** An import of a file: what it names, and whether it brings code to the browser. */
interface ImportFound {
  specifier: string;
  /** `import type`, `import { type A }` (every name a type), `export type ... from`, a type written as import('...') */
  typeOnly: boolean;
  /** import('...') */
  dynamic: boolean;
}

/** Every import of a source file, as TypeScript reads it. */
function importsOf(name: string, source: string): ImportFound[] {
  const file = ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true, name.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: ImportFound[] = [];
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const clause = node.importClause;
      const named = clause?.namedBindings;
      const everyNameAType = named !== undefined && ts.isNamedImports(named) && named.elements.length > 0 && named.elements.every((e) => e.isTypeOnly);
      const typeOnly = clause !== undefined && (clause.isTypeOnly || (clause.name === undefined && everyNameAType));
      out.push({ specifier: node.moduleSpecifier.text, typeOnly, dynamic: false });
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier !== undefined && ts.isStringLiteral(node.moduleSpecifier)) {
      const exported = node.exportClause;
      const everyNameAType = exported !== undefined && ts.isNamedExports(exported) && exported.elements.length > 0 && exported.elements.every((e) => e.isTypeOnly);
      out.push({ specifier: node.moduleSpecifier.text, typeOnly: node.isTypeOnly || everyNameAType, dynamic: false });
    } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const first = node.arguments[0];
      assert.ok(first !== undefined && ts.isStringLiteralLike(first), `${name}: an import() that does not name its file`);
      out.push({ specifier: first.text, typeOnly: false, dynamic: true });
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      out.push({ specifier: node.argument.literal.text, typeOnly: true, dynamic: false });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return out;
}

/** The file an import leads to (from the repository's folder), or null for a package. */
function resolveImport(from: string, specifier: string): string | null {
  let target: string;
  if (specifier.startsWith('@/')) target = fromRoot(`src/${specifier.slice(2)}`);
  else if (specifier.startsWith('@content/')) target = fromRoot(`content/${specifier.slice('@content/'.length)}`);
  else if (specifier.startsWith('.')) target = path.resolve(path.dirname(fromRoot(from)), specifier);
  else return null;
  for (const candidate of [target, `${target}.ts`, `${target}.tsx`, path.join(target, 'index.ts'), path.join(target, 'index.tsx')]) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return relative(candidate);
  }
  assert.fail(`${from}: '${specifier}' leads to no file`);
}

/** The games' folders, and the files that hold their examples: the list of titles, the programs. */
const GAME_FOLDERS = readdirSync(fromRoot('src/simulator'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
const EXAMPLE_FILES = GAME_FOLDERS.flatMap((game) => ['sample-catalog.ts', 'samples.ts'].map((name) => `src/simulator/${game}/${name}`)).filter((file) => existsSync(fromRoot(file)));
/** What only the server may have (members/client-guard.test.ts): the examples, all of them together, the codes and the code that checks one. */
const SERVER_ONLY: ReadonlySet<string> = new Set([
  ...EXAMPLE_FILES,
  'src/simulator/members/all-examples.ts',
  'src/simulator/members/unlock.ts',
  'content/simulator-codes.ts',
  'src/app/api/simulator/unlock/route.ts',
]);

/**
 * The files reached from `start` by following its imports. `types`: type-only imports too (as the
 * examples' guard follows them); `dynamic`: import() too. A file that only the server may have is
 * named when it is reached, but never opened.
 */
function reachedFrom(start: string, { types, dynamic }: { types: boolean; dynamic: boolean }): Set<string> {
  const seen = new Set<string>([start]);
  const queue = [start];
  while (queue.length > 0) {
    const file = queue.shift() as string;
    if (SERVER_ONLY.has(file) || !/\.(ts|tsx)$/.test(file)) continue;
    for (const found of importsOf(file, readFileSync(fromRoot(file), 'utf8'))) {
      if ((found.typeOnly && !types) || (found.dynamic && !dynamic)) continue;
      const target = resolveImport(file, found.specifier);
      if (target === null || seen.has(target)) continue;
      seen.add(target);
      queue.push(target);
    }
  }
  return seen;
}

const LOADER = 'src/simulator/ui/drone/DroneLoader.tsx';
const SCREEN = 'src/simulator/ui/drone/DroneSimulator.tsx';

test('imports (design 6.1): no file of the screen imports a part of the general block screen', () => {
  const GENERAL = ['useSimulation', 'ControlBar', 'StageCanvas', 'render', 'SimulatorApp', 'CombinationPanel', 'BatchDialog', 'SensorDashboard', 'CyberPiPanel', 'GripperCodeDialog'];
  const general = new Set(GENERAL.flatMap((name) => [`src/simulator/ui/${name}.ts`, `src/simulator/ui/${name}.tsx`]));
  for (const name of SCREEN_FILES) {
    const file = `src/simulator/ui/drone/${name}`;
    for (const found of importsOf(name, read(name))) {
      assert.ok(!GENERAL.some((part) => found.specifier === `../${part}` || found.specifier.endsWith(`/ui/${part}`)), `${name} imports ${found.specifier}`);
      const target = resolveImport(file, found.specifier);
      assert.ok(target === null || !general.has(target), `${name} imports ${target}`);
    }
  }
  // the screen's own parts, the shared ones of 6.1, and its stylesheet
  const screen = importsOf('DroneSimulator.tsx', read('DroneSimulator.tsx')).map((found) => found.specifier);
  for (const own of ['./useDroneSim', './DroneStage', './RunBar', './Sticks', './RulesWindow', './keys', './run-state', './banner', './words', './settings', './blank-program', './drone.css']) {
    assert.ok(screen.includes(own), own);
  }
  for (const shared of ['../EditorToolbar', '../BlocklyEditor', '../useMemberExamples', '../ScoreSheet', '../ConsolePanel', '../widgets', '../TitleBar', '../page-frame', '../program-file']) {
    assert.ok(screen.includes(shared), shared);
  }
  // ... and the stylesheet that holds the shared block editor's look (see "the block editor's look" below)
  assert.ok(screen.includes('../simulator.css'), '../simulator.css');
  assert.ok(!screen.some((s) => /sample|catalog|all-examples|members\//.test(s)), 'nothing of the examples');
});

test('imports (design 6.1): following the code from the loader - its import() included, `import type` left out - the engine of the other games is never reached', () => {
  const reached = reachedFrom(LOADER, { types: false, dynamic: true });
  // loader -> import() -> the screen, the run, its interpreter, the Examples window and what asks the server
  for (const file of [SCREEN, 'src/simulator/drone/sim.ts', 'src/simulator/vm/index.ts', 'src/simulator/ui/ExamplesDialog.tsx', 'src/simulator/ui/member-unlock.ts', 'src/simulator/ui/BlocklyEditor.tsx', 'src/simulator/ui/simulator.css', 'src/simulator/ui/drone/drone.css']) {
    assert.ok(reached.has(file), `the loader reaches ${file}`);
  }
  for (const file of ['src/simulator/core/engine.ts', 'src/simulator/core/simulation.ts', 'src/simulator/ui/useSimulation.ts', 'src/simulator/ui/StageCanvas.tsx', 'src/simulator/ui/render.ts', 'src/simulator/ui/SimulatorApp.tsx', 'src/simulator/ui/ControlBar.tsx']) {
    assert.ok(existsSync(fromRoot(file)), file);
    assert.ok(!reached.has(file), `the loader must not reach ${file}`);
  }
  // the loading screen alone (without the import()) is small: the title row and its words, not the screen, the run or the editor
  const loading = reachedFrom(LOADER, { types: false, dynamic: false });
  assert.ok(loading.has('src/simulator/ui/TitleBar.tsx') && loading.has('src/simulator/ui/drone/words.ts'));
  for (const heavy of [SCREEN, 'src/simulator/drone/sim.ts', 'src/simulator/vm/index.ts', 'src/simulator/ui/BlocklyEditor.tsx']) assert.ok(!loading.has(heavy), `the loading screen brings along ${heavy}`);
});

test('imports: following every import from the loader (types and import() included, as the guard does), no list of examples, no example and no code of any game is reached', () => {
  assert.ok(EXAMPLE_FILES.length >= 18, EXAMPLE_FILES.join(', '));
  assert.ok(EXAMPLE_FILES.includes('src/simulator/drone/sample-catalog.ts') && EXAMPLE_FILES.includes('src/simulator/drone/samples.ts'));
  const reached = reachedFrom(LOADER, { types: true, dynamic: true });
  assert.ok(reached.has(SCREEN) && reached.size > 40, `${reached.size} files`);
  const leaks = [...reached].filter((file) => SERVER_ONLY.has(file));
  assert.deepEqual(leaks, []);
});

// =============================================================================================
// The wiring of the screen (design 6.1 to 6.3, 6.10)
// =============================================================================================

test('the screen: its frame, the order of its parts, the shared editor and examples, the score sheet and the console', () => {
  const screen = read('DroneSimulator.tsx');
  assert.ok(
    screen.includes('<div className={`${PAGE_FRAME} drone-app text-ink-900`} data-kind={kind} data-pads={controls.pads.shown ? \'\' : undefined}>'),
    'the frame of 6.2',
  );
  // the order of the page (= of the Tab key): title row, options, flight, key hint, sections, program, then the Rules window
  const order = ['<TitleBar', 'className="drone-screen"', 'className="drone-left"', 'className="drone-options"', 'className="drone-flight"', '<RunButtons', '<DroneStage', 'className="drone-banner"', '<StickPads', 'className="drone-keys"', 'className="drone-sections"', 'className="drone-program"', '<EditorToolbar', '<BlocklyEditor', '<RulesWindow'];
  // (a tag is its name followed by a blank, ">" or "/": '<BlocklyEditor' is also the start of the type '<BlocklyEditorHandle ...>')
  const at = order.map((part) => (part.startsWith('<') ? screen.search(new RegExp(`${part}[\\s>/]`)) : screen.indexOf(part)));
  assert.ok(at.every((i) => i > 0), order.filter((_, i) => at[i] < 0).join(', '));
  assert.deepEqual([...at].sort((a, b) => a - b), at, 'in the order of 6.2');
  // the banner is the live region; the pads only where controlsFor shows them
  assert.ok(screen.includes('<p className="drone-banner" role="status" aria-live="polite" data-tone={tone}>'));
  assert.ok(screen.includes('{controls.pads.shown && <StickPads enabled={controls.pads.enabled} onSticks={onPadSticks} />}'));
  // the block editor of the drone, and the shared Examples window through the toolbar (design 6.10)
  for (const prop of ['storageKey={WORKSPACE_KEY}', 'palette={DRONE_GAME_ID}', 'initialProgram={blankDroneProgram}', 'mediaPath={BLOCKLY_MEDIA}', 'examples={examples}', '<div data-drone-editor']) {
    assert.ok(screen.includes(prop), prop);
  }
  assert.equal(DRONE_GAME_ID, 'drone');
  assert.match(screen, /const BLOCKLY_MEDIA = '\/blockly-media\/';/);
  assert.match(screen, /const examples = useMemberExamples\(EXAMPLES\);/);
  assert.match(screen, /export const EXAMPLES: ExamplesConfig = \{\s*unlockUrl: '\/api\/simulator\/unlock',\s*game: DRONE_GAME_ID,\s*organisation: DRONE_WORDS\.organisation,\s*\};/);
  // the score sheet with the drone's words and the referee's end sentence, the console with the referee's clock
  assert.ok(screen.includes('<ScoreSheet score={snapshot.score} words={sheetWords} ending={snapshot.status === \'finished\' ? snapshot.endText : null} />'));
  assert.ok(screen.includes('droneSheetWords(kind === \'coded\')'));
  assert.ok(screen.includes('timeText={formatRefereeTime}'));
  // (the seven missions of the summary: the lines with points to win, but the bonus)
  const sim = createDroneSim({ kind: 'manual' });
  assert.equal(sim.score().lines.filter((line) => line.max > 0 && line.id !== 'bonus').length, 7);
  assert.ok(screen.includes("snapshot.score.lines.filter((line) => line.max > 0 && line.id !== 'bonus')"));
});

test('the screen: Go in a coded run captures the program or says why not; the flight comes into view on a phone; a key before Go says "Go first"', () => {
  const screen = read('DroneSimulator.tsx');
  assert.match(screen, /if \(!editor \|\| !editorReady\) \{\s*showNote\(notes\.editorLoading\);\s*return;\s*\}/);
  assert.match(screen, /program = editor\.getProgram\(\);\s*if \(!hasRunnableScript\(program\)\) \{\s*showNote\(notes\.nothingToRun\);\s*return;\s*\}/);
  assert.match(screen, /go\(program\);\s*\/\/[^\n]*\n\s*if \(!matches\(DESKTOP\)\) flightRef\.current\?\.scrollIntoView\(\{ block: 'start', behavior: matches\(REDUCED_MOTION\) \? 'auto' : 'smooth' \}\);/);
  // at Go the focus leaves the first button (now Finished) for the flight area, which takes it without a ring
  // (review: a Space or an Enter meant for the drone ended the run, and a second one wiped it with New run)
  assert.match(screen, /flightRef\.current\?\.scrollIntoView\([^\n]*\n\s*\/\/[^\n]*\n\s*flightRef\.current\?\.focus\(\{ preventScroll: true \}\);\n\s*\};/);
  assert.ok(screen.includes('<section ref={flightRef} className="drone-flight" tabIndex={-1} aria-label={DRONE_WORDS.flightRegion}>'));
  assert.match(withoutComments(read('drone.css')), /\.drone-flight:focus \{\s*outline: none;\s*\}/);
  // ... and the keys still held from the run before are forgotten at Go (they fly again when pressed again)
  assert.match(screen, /keysRef\.current\?\.forget\(\);\s*padSticksRef\.current = NO_STICKS;\s*keySticksRef\.current = NO_STICKS;/);
  assert.match(screen, /const keys = attachKeys\(document, \{[\s\S]*?\}\);\s*keysRef\.current = keys;\s*return \(\) => \{\s*keysRef\.current = null;\s*keys\(\);\s*\};/);
  // a flight key aimed at the block editor while the pilot flies: the banner says where the keys went (once a note's time)
  assert.match(screen, /elsewhere: \(\) => \{[\s\S]*?if \(sim\.status !== 'running' \|\| sim\.control !== 'pilot' \|\| Date\.now\(\) - elsewhereSaidRef\.current < NOTE_SECONDS \* 1000\) return;\s*elsewhereSaidRef\.current = Date\.now\(\);\s*showNote\(notes\.keysElsewhere\);/);
  // Stop by its button or by Escape: in the pilot's hands a flying drone hovers, and the banner says so
  assert.match(screen, /const hovers = sim\.status === 'running' && sim\.control === 'pilot' && sim\.world\.drone\.mode === 'flying';\s*const done = act\('stop'\);\s*if \(hovers\) showNote\(notes\.pilotStopped\);\s*else if \(done\) setNote\(null\);/);
  assert.match(screen, /action: \(action\) => \{\s*if \(action === 'stop'\) stop\(\);\s*else pilotAct\(action\);\s*\}/);
  // (review C) the pilot's own action ends a note of the screen at once, so that the banner says what happens now: Take off and
  // Land (by key or button) when done, Stop, Finished, a restart done; steering again ends the note of Stop (banner.ts noteAfterSticks)
  assert.match(screen, /const pilotAct = useCallback\(\s*\(action: 'take-off' \| 'land'\): boolean => \{\s*const done = act\(action\);\s*if \(done\) setNote\(null\);\s*return done;\s*\}/);
  assert.match(screen, /if \(controls\.primary === 'finished'\) \{\s*\/\/[^\n]*\n\s*setNote\(null\);\s*act\('finish'\);\s*return;\s*\}/);
  assert.match(screen, /const sticks = addSticks\(padSticksRef\.current, keySticksRef\.current\);\s*setSticks\(sticks\);\s*\/\/[^\n]*\n\s*setNote\(\(shown\) => noteAfterSticks\(shown, sticks\)\);/);
  // (review C) Take off and Land by their buttons give the focus to the flight area when done, as Go does: the button is off
  // then, and the focus fell to the page (a screen reader lost its place)
  assert.match(screen, /const onFlightButton = \(action: 'take-off' \| 'land'\) => \{\s*if \(pilotAct\(action\)\) flightRef\.current\?\.focus\(\{ preventScroll: true \}\);\s*\};/);
  assert.ok(screen.includes("onTakeOff={() => onFlightButton('take-off')}") && screen.includes("onLand={() => onFlightButton('land')}"));
  assert.ok(screen.includes('onStop={stop}'));
  // (a coded run nobody has steered - before Go too: the program flies it, and Stop stops the program)
  assert.ok(screen.includes('programFlies={snapshot.doubled}'));
  assert.match(screen, /const DESKTOP = '\(min-width: 64rem\)';/);
  assert.match(screen, /notYet: \(\) => \{\s*if \(simRef\.current\.status === 'ready'\) showNote\(notes\.goFirst\);\s*\}/);
  // the pads and the keys fly together (design 6.5); a restart refused in the air is said
  assert.match(screen, /const sticks = addSticks\(padSticksRef\.current, keySticksRef\.current\);\s*setSticks\(sticks\);/);
  assert.match(screen, /if \(!act\('restart'\)\) \{\s*if \(simRef\.current\.status === 'running'\) showNote\(notes\.restartFlying\);\s*return;\s*\}/);
  // ... and a restart done ends a note of the screen (review C) and gives the focus to the flight area, as Go does (a Space meant
  // for the drone is no second restart)
  assert.match(screen, /showNote\(notes\.restartFlying\);\s*return;\s*\}\s*\/\/[^\n]*\n\s*setNote\(null\);\s*\/\/[^\n]*\n\s*flightRef\.current\?\.focus\(\{ preventScroll: true \}\);\n\s*\};/);
  // the console opens by itself at the first problem of a run, and the key hint shows unless the device is touch alone: the
  // rules of run-state.ts (consoleOpensBySelf, keyHintShown), which run-state.test.ts tries case by case (review C)
  assert.match(screen, /useEffect\(\(\) => \{\s*if \(consoleOpensBySelf\(hadErrors\.current, errorCount\)\) setOpen\(\(o\) => \(\{ \.\.\.o, console: true \}\)\);\s*hadErrors\.current = errorCount > 0;\s*\}, \[errorCount\]\);/);
  assert.match(screen, /const keysShown = keyHintShown\(finePointer, touch\);/);
  assert.match(screen, /const touch = useMediaQuery\(COARSE_POINTER\);\s*const finePointer = useMediaQuery\(FINE_POINTER\);/);
  assert.ok(screen.includes('{keysShown && ('));
  // an edit by hand during a coded run counts from the next run, said once
  assert.match(screen, /changesSaidRef\.current = true;\s*showNote\(notes\.changesNextRun\);/);
});

// =============================================================================================
// The stylesheet (design 6.2)
// =============================================================================================

/** The text of a stylesheet without its comments. */
const withoutComments = (css: string): string => css.replace(/\/\*[\s\S]*?\*\//g, '');

test('the stylesheet: every class begins with "drone-"; the numbers of the screen; the editor has a height of its own in the one column', () => {
  const css = withoutComments(read('drone.css'));
  // every selector (the text before a "{" that is not an at-rule)
  const classes = new Set<string>();
  for (const m of css.matchAll(/([^{}]+)\{/g)) {
    const selector = m[1].trim();
    if (selector.startsWith('@')) continue;
    for (const c of selector.matchAll(/\.([A-Za-z_][\w-]*)/g)) classes.add(c[1]);
  }
  assert.ok(classes.size >= 15, [...classes].join(' '));
  for (const name of classes) assert.ok(name.startsWith('drone-'), `.${name}`);
  // the numbers of the screen, and the wider gauge of the desktop
  assert.match(css, /\.drone-app \{\s*--drone-buttons: 52px;\s*--drone-banner: 47px;\s*--drone-pad: 132px;\s*--drone-knob: 52px;\s*--drone-gauge: 28px;\s*\}/);
  // the banner never grows (a longer sentence would move the pads under the thumbs): two lines of 14 px x 1.3, its padding
  // and its border fit in 47 px; on a phone held upright, with the pads, three lines in 65 px
  assert.match(css, /\.drone-banner \{[^}]*min-height: var\(--drone-banner\);[^}]*padding: 4px 10px;[^}]*border: 1px solid[^}]*font-size: 0\.875rem;[^}]*line-height: 1\.3;/);
  assert.ok(2 * 14 * 1.3 + 2 * 4 + 2 * 1 <= 47 && 3 * 14 * 1.3 + 2 * 4 + 2 * 1 <= 65);
  assert.match(css, /@media \(max-width: 63\.999rem\) \{\s*\.drone-app\[data-pads\] \.drone-banner \{\s*min-height: 65px;\s*\}\s*\}/);
  // the focus ring: dark blue on the light page (brand-700, 5.5 : 1), light blue on the dark stage (brand-400)
  assert.match(css, /\.drone-buttons > button:focus-visible,\s*\.drone-options \[role='radio'\]:focus-visible \{\s*outline: 2px solid var\(--color-brand-700, #00699d\);\s*outline-offset: 2px;\s*\}/);
  assert.match(css, /\.drone-stage \[role='radio'\]:focus-visible \{\s*outline: 2px solid var\(--color-brand-400, #2cc4ff\);\s*outline-offset: 2px;\s*\}/);
  assert.match(css, /@media \(min-width: 64rem\) \{\s*\.drone-app \{\s*--drone-gauge: 36px;\s*\}\s*\}/);
  // below 64rem (the rule outside any media query): the editor's own height
  const program = /^\.drone-program \{([^}]*)\}/m.exec(css)?.[1] ?? '';
  assert.match(program, /display: flex;/);
  assert.match(program, /flex-direction: column;/);
  assert.match(program, /height: 72dvh;/);
  assert.match(program, /min-height: 26rem;/);
  assert.match(css, /\[data-drone-editor\] \{\s*position: relative;\s*flex: 1;\s*min-height: 0;\s*\}/);
  // on a phone the editor's toolbar keeps one row inside the card (no space between its buttons, 2px at its ends)
  assert.match(css, /@media \(max-width: 39\.999rem\) \{\s*\.drone-program \[role='toolbar'\] \{\s*column-gap: 0;\s*padding-left: 2px;\s*padding-right: 2px;\s*\}\s*\}/);
  // the stage 16:9; the clock and the camera switch beside the gauge, not on it
  assert.match(css, /\.drone-stage \{[^}]*aspect-ratio: 16 \/ 9;/);
  assert.match(css, /\.drone-chip\[data-chip='clock'\] \{\s*left: calc\(var\(--drone-gauge\) \+ 6px\);/);
  assert.match(css, /\.drone-stage \[data-camera-switch\] \{[^}]*left: calc\(var\(--drone-gauge\) \+ 6px\);/);
  // ... and on a narrow stage (under 34rem: a phone either way up, a tablet with the pads) the camera switch at the top, right of the clock
  assert.match(css, /\.drone-stage \{[^}]*container-type: inline-size;/);
  assert.match(css, /@container \(max-width: 33\.999rem\) \{\s*\.drone-stage \[data-camera-switch\] \{\s*top: 6px;\s*bottom: auto;\s*left: calc\(var\(--drone-gauge\) \+ 4\.25rem\);\s*\}\s*\}/);
  // a narrow row of run buttons (a phone): the words alone and a little smaller, so that the five buttons stay on one line
  assert.match(css, /@container \(max-width: 30rem\) \{\s*\.drone-buttons > button \{[^}]*padding-left: 6px;[^}]*font-size: 0\.8125rem;[^}]*\}\s*\.drone-buttons > button > svg \{\s*display: none;/);
  // ... and in a row of a phone 360 px wide (336 px) less room inside them, after that rule: Finished is wider than Go (review C:
  // from Go on the row broke into two lines there)
  const narrower = css.indexOf('@container (max-width: 21.5rem) {');
  assert.ok(narrower > css.indexOf('@container (max-width: 30rem) {'), 'after the rule of the narrow row, which it overrules');
  assert.match(css.slice(narrower), /^@container \(max-width: 21\.5rem\) \{\s*\.drone-buttons > button \{\s*padding-left: 4px;\s*padding-right: 4px;\s*\}\s*\}/);
  assert.ok(21.5 * 16 >= 360 - 2 * 12 && 21.5 * 16 < 375 - 2 * 12, 'a row of 336 px (360 - 2 x 12) has it, one of 351 px (375 wide) does not');
  // the flight comes to the top of the window under the site's header
  assert.match(css, /\.drone-flight \{[^}]*scroll-margin-top: var\(--mbot2-site-header\);/);
  // a pad takes the finger: the page does not scroll or select under it
  assert.match(css, /\.drone-pad \{[^}]*touch-action: none;[^}]*user-select: none;/);
});

test("the block editor's look: the shared editor's rules are in ../simulator.css, which the screen loads; no other rule of that file reaches this screen", () => {
  const general = withoutComments(readFileSync(fromRoot('src/simulator/ui/simulator.css'), 'utf8'));
  // Blockly hides the scrollbar of a closed palette with the attribute display="none", which Tailwind's
  // base style (every svg shown as a block) overrules: without this rule a grey bar stayed on the workspace
  assert.match(general, /\.mbot2-blockly svg\[display='none'\] \{\s*display: none;\s*\}/);
  // the glow of running blocks, the red flash of a block the console points to, the window that asks for a name
  assert.match(general, /\.mbot2-blockly \.blocklyHighlighted > \.blocklyPath \{/);
  assert.match(general, /@keyframes mbot2-attention \{/);
  assert.match(general, /:root:has\(\.mbot2-blockly\) dialog\.blocklyDialog \{/);
  // its other classes belong to the general screen: no file the screen reaches carries one of them
  const EDITOR = new Set(['mbot2-blockly', 'mbot2-attention']);
  const others = [...new Set([...general.matchAll(/\.(mbot2-[\w-]+)/g)].map((m) => m[1]))].filter((name) => !EDITOR.has(name));
  assert.ok(others.length >= 8, others.join(' '));
  const reached = [...reachedFrom(SCREEN, { types: false, dynamic: true })].filter((file) => /\.(ts|tsx)$/.test(file) && !SERVER_ONLY.has(file));
  assert.ok(reached.includes('src/simulator/ui/BlocklyEditor.tsx') && reached.length > 30, `${reached.length} files`);
  for (const file of reached) {
    const code = readFileSync(fromRoot(file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    for (const name of others) assert.ok(!new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(code), `${file} carries ${name}, a class of the general screen`);
  }
});

test('why the camera switch moves to the top of a narrow stage: on a phone the pilot view draws the drone at rest where a switch at the bottom left would stand', () => {
  // the stage of a phone held upright (366 x 206) and held sideways (379 x 213); the gauge is 28 px wide there; the switch is 32 px tall
  for (const [w, h] of [
    [366, 206],
    [379, 213],
  ]) {
    const at = project(makeView(PILOT_CAMERA, w, h), [START_POSE.x, START_POSE.y, REST_Z]);
    assert.ok(at, `${w} x ${h}`);
    const gauge = 28;
    // at the bottom left (design 6.2): from gauge + 6 px, 6 px above the bottom, 32 px tall - the drone's middle is inside it
    assert.ok(at.x > gauge + 6 && at.x < gauge + 6 + 60 && at.y > h - 6 - 32 && at.y < h - 6, `${w} x ${h}: the drone at ${at.x}, ${at.y}`);
    // at the top (from 6 px to 38 px from the top edge) nothing of the drone at rest is near
    assert.ok(at.y > 6 + 32 + 100, `${w} x ${h}: the drone at ${at.y}`);
  }
});

test('the stylesheet: the three layouts of 6.2 - one column, the flight deck of a phone held sideways, two columns from 64rem', () => {
  const css = withoutComments(read('drone.css'));
  // one column: the grid areas of the flight
  assert.match(css, /\.drone-flight \{[^}]*grid-template-areas:\s*'buttons buttons'\s*'stage stage'\s*'banner banner'\s*'padl padr';/);
  // a phone held sideways: a pad on each side of the stage, the buttons above it and the banner of 32 px under all three
  // (review: under the stage alone, 361 px wide or less, its two lines cut the end of a run and the takeover sentence)
  const sideways = css.indexOf('@media (max-width: 63.999rem) and (max-height: 34.999rem) and (orientation: landscape) {');
  assert.ok(sideways > 0);
  const deck = css.slice(sideways, css.indexOf('@media', sideways + 10));
  assert.match(deck, /grid-template-areas:\s*'padl buttons padr'\s*'padl stage padr'\s*'banner banner banner';/);
  // (its height stays 32 px also with the pads: the rule of the one column with the pads gives way)
  assert.match(deck, /\.drone-banner,\s*\.drone-app\[data-pads\] \.drone-banner \{\s*height: 32px;\s*min-height: 0;/);
  assert.ok(css.indexOf('min-height: 65px;') < sideways, 'the three-line banner comes before the deck, which overrules it');
  assert.match(deck, /grid-template-columns: var\(--drone-pad\) var\(--drone-deck\) var\(--drone-pad\);/);
  assert.match(deck, /calc\(\(var\(--mbot2-window\) - var\(--drone-buttons\) - 32px - 12px\) \* 16 \/ 9\)/);
  assert.match(deck, /\.drone-banner \{[^}]*height: 32px;/);
  // two columns from 64rem: the left one scrolls by itself, the editor fills the right one; with the pads the stage shrinks
  const desktop = css.lastIndexOf('@media (min-width: 64rem) {');
  assert.ok(desktop > sideways);
  const wide = css.slice(desktop, css.indexOf('@media', desktop + 10));
  assert.match(wide, /--drone-left: min\(60%, calc\(\(var\(--mbot2-window\) - 3rem - 9\.5rem\) \* 16 \/ 9\)\);/);
  assert.match(wide, /grid-template-columns: var\(--drone-left\) minmax\(24rem, 1fr\);/);
  assert.match(wide, /height: calc\(var\(--mbot2-window\) - 3rem\);/);
  assert.match(wide, /\.drone-left \{[^}]*overflow-y: auto;/);
  assert.match(wide, /\.drone-program \{[^}]*height: auto;[^}]*min-height: 0;/);
  assert.match(wide, /\.drone-app\[data-pads\] \.drone-stage \{\s*width: min\(100%, calc\(\(var\(--mbot2-window\) - 25rem\) \* 16 \/ 9\)\);\s*margin-inline: auto;\s*\}/);
  // "reduce motion": the knob jumps back, the banner does not fade
  assert.match(css, /@media \(prefers-reduced-motion: reduce\) \{\s*\.drone-knob \{\s*transition: none;/);
});

// =============================================================================================
// The run buttons in every state of the table (design 6.3), drawn to HTML
// =============================================================================================

/** The buttons of a piece of markup: what tells them apart, their words, and whether they are off. */
function buttonsOf(html: string): { what: string; words: string; disabled: boolean }[] {
  return [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({
    what: /data-(?:primary|action)="([^"]+)"/.exec(m[1])?.[1] ?? '?',
    words: text(m[2]),
    disabled: /\sdisabled=""/.test(m[1]),
  }));
}

/** A run in each column of the table, made by the game itself. */
function runsInEveryState(): Record<string, DroneSim> {
  const readyManual = createDroneSim({ kind: 'manual' });
  const readyCoded = createDroneSim({ kind: 'coded', program: flight() });
  // the program flies: in the air, and on the start pad before its first tick
  const programFlying = createDroneSim({ kind: 'coded', program: flight() });
  programFlying.go();
  tickUntil(programFlying, (s) => s.world.drone.mode === 'flying', 10);
  const programOnGround = createDroneSim({ kind: 'coded', program: flight() });
  programOnGround.go();
  // the pilot: in the air, and landed
  const pilotFlying = createDroneSim({ kind: 'manual' });
  pilotFlying.go();
  assert.ok(pilotFlying.act('take-off'));
  tickUntil(pilotFlying, (s) => s.world.drone.mode === 'flying', 10);
  const pilotLanded = createDroneSim({ kind: 'manual' });
  pilotLanded.go();
  const finishedManual = createDroneSim({ kind: 'manual' });
  finishedManual.go();
  finishedManual.act('finish');
  const finishedCoded = createDroneSim({ kind: 'coded', program: flight() });
  finishedCoded.go();
  finishedCoded.act('finish');
  return { readyManual, readyCoded, programFlying, programOnGround, pilotFlying, pilotLanded, finishedManual, finishedCoded };
}

test('the run buttons in every state of 6.3: the face of the first button, Take off shown or hidden, and which buttons are off', () => {
  const runs = runsInEveryState();
  const b = DRONE_WORDS.buttons;
  const restart = `${b.restart} ${b.restartBadge}`;
  // [the first button, take off (null: hidden), land, stop, restart] - true: enabled
  const expected: Record<string, [string, boolean | null, boolean, boolean, boolean]> = {
    readyManual: [b.go, false, false, false, false],
    readyCoded: [b.go, null, false, false, false],
    programFlying: [b.finished, null, true, true, false],
    programOnGround: [b.finished, null, false, true, true],
    pilotFlying: [b.finished, false, true, true, false],
    pilotLanded: [b.finished, true, false, true, true],
    finishedManual: [b.newRun, false, false, false, false],
    finishedCoded: [b.newRun, null, false, false, false],
  };
  for (const [state, sim] of Object.entries(runs)) {
    const controls = controlsFor(snapshotOf(sim), true, 4);
    const programFlies = snapshotOf(sim).doubled;
    const html = draw(createElement(RunButtons, { controls, programFlies, onPrimary: nothing, onTakeOff: nothing, onLand: nothing, onStop: nothing, onRestart: nothing }));
    const buttons = buttonsOf(html);
    // Stop's hint: the program's Stop while the program flies (or will at Go), the pilot's otherwise
    const stopTitle = /<button [^>]*title="([^"]+)" data-action="stop"/.exec(html)?.[1].replace(/&quot;/g, '"');
    assert.equal(stopTitle, ['readyCoded', 'programFlying', 'programOnGround', 'finishedCoded'].includes(state) ? b.stopHintCoded : b.stopHint, state);
    // ... and so does Land's (review C: "It never costs the doubling" is no word for a manual run)
    const landTitle = /<button [^>]*title="([^"]+)" data-action="land"/.exec(html)?.[1].replace(/&quot;/g, '"');
    assert.equal(landTitle, programFlies ? b.landHintCoded : b.landHint, state);
    const [primary, takeOff, land, stop, again] = expected[state];
    const want = [
      { what: controls.primary, words: primary, disabled: false },
      ...(takeOff === null ? [] : [{ what: 'take-off', words: b.takeOff, disabled: !takeOff }]),
      { what: 'land', words: b.land, disabled: !land },
      { what: 'stop', words: b.stop, disabled: !stop },
      { what: 'restart', words: restart, disabled: !again },
    ];
    assert.deepEqual(buttons, want, state);
    // every button is a plain button with its hint
    assert.equal([...html.matchAll(/<button type="button"[^>]* title="[^"]+"/g)].length, buttons.length, state);
  }
  // the three faces of the first button
  assert.deepEqual(
    ['readyManual', 'pilotLanded', 'finishedManual'].map((state) => controlsFor(snapshotOf(runs[state]), false, 1).primary),
    ['go', 'finished', 'new-run'],
  );
  assert.equal(b.restartBadge, `−${-DRONE.POINTS.restart}`);
});

test('the switches, the chips, the gauge: their names, which choice is on, red in the last 30 seconds, the doubled badge', () => {
  // the run-kind switch: locked while the run runs
  const kinds = draw(createElement(RunKindSwitch, { kind: 'coded', locked: true, onKind: nothing }));
  assert.deepEqual(labels(kinds), [DRONE_WORDS.kind.group]);
  assert.equal(text(kinds), `${DRONE_WORDS.kind.manual} ${DRONE_WORDS.kind.coded}`);
  assert.match(kinds, /role="radio" aria-checked="true" tabindex="0" disabled=""[^>]*>Coded</);
  assert.equal([...kinds.matchAll(/disabled=""/g)].length, 2);
  assert.doesNotMatch(draw(createElement(RunKindSwitch, { kind: 'manual', locked: false, onKind: nothing })), /disabled=""/);
  // the speed switch
  const speed = draw(createElement(SpeedSwitch, { speed: 2, enabled: true, onSpeed: nothing }));
  assert.deepEqual(labels(speed), [DRONE_WORDS.speed.group, '1×, normal speed', '2×, 2 times faster', '4×, 4 times faster']);
  assert.equal(text(speed), '1× 2× 4×');
  assert.match(speed, /aria-checked="true"[^>]*>2×</);
  // the camera switch: always enabled
  const camera = draw(createElement(CameraSwitch, { camera: 'chase', onCamera: nothing }));
  assert.deepEqual(labels(camera), [DRONE_WORDS.camera.group, DRONE_WORDS.camera.pilotLabel, DRONE_WORDS.camera.chaseLabel]);
  assert.match(camera, /data-camera-switch/);
  assert.match(camera, /aria-checked="true"[^>]*>Chase</);
  assert.doesNotMatch(camera, /disabled=""/);
  // the clock: red in the last 30 seconds (the drone's table), not at the end
  assert.equal(DRONE.CLOCK_RED_SECONDS, 30);
  assert.deepEqual(labels(draw(createElement(RunClock, { timeLeft: 167 }))), ['Run clock: 2:47 left']);
  assert.match(draw(createElement(RunClock, { timeLeft: 167 })), /role="timer"/);
  assert.match(draw(createElement(RunClock, { timeLeft: DRONE.CLOCK_RED_SECONDS })), /bg-rose-600/);
  assert.doesNotMatch(draw(createElement(RunClock, { timeLeft: DRONE.CLOCK_RED_SECONDS + 1 })), /bg-rose-600/);
  assert.doesNotMatch(draw(createElement(RunClock, { timeLeft: 0 })), /bg-rose-600/);
  // the points: the badge of a doubled run
  const points = draw(createElement(RunPoints, { total: 40, max: DRONE.MAX_CODED, doubled: true }));
  assert.deepEqual(labels(points), [`Score: 40 of ${DRONE.MAX_CODED} points, doubled`]);
  assert.equal(text(points), `40 / ${DRONE.MAX_CODED} ${DRONE_WORDS.doubledBadge}`);
  assert.equal(text(draw(createElement(RunPoints, { total: 0, max: DRONE.MAX_MANUAL, doubled: false }))), `0 / ${DRONE.MAX_MANUAL}`);
  // the gauge: a meter of the drone's height; the bar white on the ground, orange in the air; the four windows and the balls on it
  const ground = draw(createElement(HeightGauge, { height: 0, flying: false }));
  assert.match(ground, new RegExp(`role="meter" aria-label="${DRONE_WORDS.stage.gauge}" aria-valuemin="0" aria-valuemax="${GAUGE_TOP}" aria-valuenow="0" aria-valuetext="0 cm"`));
  assert.match(ground, /fill="#ffffff"[^>]*data-gauge-bar/);
  const air = draw(createElement(HeightGauge, { height: 62.4, flying: true }));
  assert.match(air, /aria-valuenow="62" aria-valuetext="62 cm"/);
  assert.match(air, new RegExp(`fill="${SCENE_COLOURS.guardFront}"[^>]*data-gauge-bar`));
  assert.match(air, /data-gauge-number="true">62</);
  for (const mark of GAUGE_MARKS) assert.ok(text(air).includes(mark.label), mark.label);
  // (the drone's bar never leaves the strip: below the floor or above the roof, it stays on it)
  assert.match(draw(createElement(HeightGauge, { height: Number.NaN, flying: false })), /aria-valuenow="0"/);
  assert.match(draw(createElement(HeightGauge, { height: GAUGE_TOP + 40, flying: true })), /y="0%"[^>]*data-gauge-bar/);
  // the drone's number stands over its bar, under it near the roof, and under it where over it it would cover the "balls" label
  const placeOf = (height: number): { bar: number; number: number; label: number } => {
    const html = draw(createElement(HeightGauge, { height, flying: true }));
    const y = (re: RegExp): number => Number(re.exec(html)?.[1]);
    return { bar: y(/y="([\d.]+)%"[^>]*data-gauge-bar/), number: y(/y="([\d.]+)%"[^>]*data-gauge-number/), label: y(/y="([\d.]+)%"[^>]*data-gauge-balls/) };
  };
  assert.equal(placeOf(40).label, BALL_LABEL_Y);
  assert.ok(placeOf(40).number < placeOf(40).bar, 'at 40 cm: over the bar');
  assert.ok(placeOf(GAUGE_TOP - 10).number > placeOf(GAUGE_TOP - 10).bar, 'near the roof: under the bar');
  for (let height = 0; height <= GAUGE_TOP; height += 0.5) {
    const at = placeOf(height);
    // (on the smallest stage the number is 4.4 % of the strip tall and the label 3.4 %: their boxes stand above their baselines)
    assert.ok(at.number - 4.4 >= at.label || at.number <= at.label - 3.4, `${height} cm: the number at ${at.number} %, the label at ${at.label} %`);
  }
  assert.ok(placeOf(DRONE.TAKEOFF_HEIGHT).number > placeOf(DRONE.TAKEOFF_HEIGHT).bar, 'at the take-off height: under the bar, clear of the label');
});

test('the stage, drawn to HTML: the 3D view named by its camera and described by the field in words; the gauge, the chips, the camera switch and the map from above lie on it', () => {
  const sim = createDroneSim({ kind: 'manual' });
  const snapshot = snapshotOf(sim);
  const props = { simRef: { current: sim }, subscribeFrame: () => nothing, snapshot, onCamera: nothing, fieldWordsId: 'field-words' };
  const pilot = draw(createElement(DroneStage, { ...props, camera: 'pilot' }));
  assert.match(pilot, new RegExp(`^<div class="drone-stage" role="group" aria-label="${DRONE_WORDS.stage.region}">`));
  assert.match(pilot, new RegExp(`<canvas role="img" data-view3d="true" aria-label="${DRONE_WORDS.stage.canvasPilot}" aria-describedby="field-words">`));
  const words = /<p id="field-words" hidden="" data-field-words="true">([^<]*)<\/p>/.exec(pilot);
  assert.ok(words, 'the hidden description of the 3D view');
  assert.equal(text(words[1]), fieldInWords(snapshot.field));
  assert.match(pilot, /<canvas class="drone-inset" aria-hidden="true">/);
  for (const part of ['role="meter"', 'role="timer"', 'data-chip="points"', 'data-camera-switch']) assert.ok(pilot.includes(part), part);
  // the clock at 3:00, no points yet, the two cameras (the gauge's numbers come first: it lies along the left edge)
  assert.ok(text(pilot).includes(`3:00 0 / ${DRONE.MAX_MANUAL} ${DRONE_WORDS.camera.pilot} ${DRONE_WORDS.camera.chase}`), text(pilot));
  const chase = draw(createElement(DroneStage, { ...props, camera: 'chase' }));
  assert.match(chase, new RegExp(`aria-label="${DRONE_WORDS.stage.canvasChase}"`));
  assert.match(chase, /aria-checked="true"[^>]*>Chase</);
});

// =============================================================================================
// In a document (jsdom): the keys, the pads, the Rules window, the frame loop
// =============================================================================================

type DomWindow = Window & typeof globalThis;
/** The pointer captures the pads asked for, in a stand-in document. */
const captures: Array<[string, number]> = [];

/**
 * Give Node the browser globals React needs to draw into a document, and stand in for what jsdom
 * does not have (design 10.4): pointer capture (setPointerCapture, releasePointerCapture,
 * hasPointerCapture - written down in `captures`) and media queries (matchMedia: only
 * "(any-pointer: coarse)" matches, a touch screen). Null without jsdom (the test is then skipped).
 */
function withDom(): DomWindow | null {
  let JSDOM: new (html: string, options?: object) => { window: DomWindow };
  try {
    ({ JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: typeof JSDOM });
  } catch {
    return null;
  }
  const dom = new JSDOM('<!DOCTYPE html><div id="root"></div>', { pretendToBeVisual: true });
  const win = dom.window;
  const names = ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'HTMLInputElement', 'HTMLFormElement', 'Event', 'MouseEvent', 'KeyboardEvent', 'PointerEvent', 'FocusEvent',
    'InputEvent', 'SubmitEvent', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']; // prettier-ignore
  for (const name of names) {
    const value = name === 'window' ? win : (win as unknown as Record<string, unknown>)[name];
    if (value !== undefined) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const element = win.Element.prototype;
  captures.length = 0;
  element.setPointerCapture = (id: number): void => void captures.push(['set', id]);
  element.releasePointerCapture = (id: number): void => void captures.push(['release', id]);
  element.hasPointerCapture = (): boolean => false;
  const matchMedia = (query: string): MediaQueryList =>
    ({ matches: query === '(any-pointer: coarse)', media: query, onchange: null, addEventListener: nothing, removeEventListener: nothing, addListener: nothing, removeListener: nothing, dispatchEvent: () => false }) as MediaQueryList;
  Object.defineProperty(win, 'matchMedia', { value: matchMedia, configurable: true, writable: true });
  return win;
}
const $ = (selector: string): HTMLElement => {
  const el = document.querySelector<HTMLElement>(selector);
  assert.ok(el, selector);
  return el;
};

test('the keys in a document fly a real run (design 6.4): a key before Go says "Go first", T takes off, W climbs, L lands, Escape stops, Restart only on the ground', async (t) => {
  const win = withDom();
  if (!win) {
    t.skip('jsdom is not installed');
    return;
  }
  document.body.innerHTML = '<div class="drone-left"><p id="flight">flight</p></div><nav><a id="menu" href="#top">menu</a></nav>';
  const sim = createDroneSim({ kind: 'manual' });
  const acted: Array<[string, boolean]> = [];
  let notYet = 0;
  const detach = attachKeys(document, {
    running: () => sim.status === 'running',
    sticks: (sticks) => sim.setSticks(sticks),
    action: (action) => void acted.push([action, sim.act(action)]),
    notYet: () => notYet++,
  });
  const key = (type: 'keydown' | 'keyup', code: string, target: Element = document.body): boolean =>
    target.dispatchEvent(new win.KeyboardEvent(type, { code, bubbles: true, cancelable: true }));

  // before Go: a flight key and T say "Go first" (and an arrow does not scroll the page); nothing flies
  assert.equal(key('keydown', 'ArrowUp'), false, 'the arrow is kept from scrolling the page');
  key('keyup', 'ArrowUp');
  key('keydown', 'KeyT');
  key('keyup', 'KeyT');
  assert.equal(notYet, 2);
  assert.deepEqual(acted, []);
  assert.equal(sim.world.drone.mode, 'landed');

  sim.go();
  // T takes off; while the drone flies, Restart is refused
  key('keydown', 'KeyT');
  key('keyup', 'KeyT');
  assert.deepEqual(acted, [['take-off', true]]);
  tickUntil(sim, (s) => s.world.drone.mode === 'flying', 10);
  assert.equal(sim.act('restart'), false, 'no restart while the drone flies');
  // W (on the flight part) climbs with the keys' share; its keyup lets go wherever it is aimed
  const before = heightOf(sim.world.drone);
  key('keydown', 'KeyW', $('#flight'));
  assert.equal(sim.world.sticks.throttle, DRONE.KEY_SHARE);
  sim.step(100);
  assert.ok(heightOf(sim.world.drone) > before + 20, `climbed from ${before} to ${heightOf(sim.world.drone)}`);
  key('keyup', 'KeyW', $('#menu'));
  assert.deepEqual(sim.world.sticks, NO_STICKS);
  // L lands; Escape on the site's menu is not the flight's
  key('keydown', 'KeyL');
  assert.deepEqual(acted.at(-1), ['land', true]);
  assert.equal(sim.world.drone.mode, 'landing');
  key('keydown', 'Escape', $('#menu'));
  assert.equal(acted.length, 2);
  tickUntil(sim, (s) => s.world.drone.mode === 'landed', 30);
  // Escape stops; on the ground the drone may restart
  key('keydown', 'Escape');
  assert.deepEqual(acted.at(-1), ['stop', true]);
  assert.equal(sim.act('restart'), true);
  assert.equal(sim.restarts, 1);
  detach();
  // taken off: the keys do nothing any more
  key('keydown', 'KeyT');
  assert.equal(acted.length, 3);
});

test('the run buttons in a document (review C): the second half of a double click or tap on Go, Finished, New run or Restart is let go; a held Enter presses once', async (t) => {
  const win = withDom();
  if (!win) {
    t.skip('jsdom is not installed');
    return;
  }
  const { act, useState } = await import('react');
  const { createRoot } = await import('react-dom/client');
  // the page's clock is the test's: the buttons measure the time between two presses on it
  let clock = 1000;
  const realNow = performance.now;
  Object.defineProperty(performance, 'now', { value: () => clock, configurable: true, writable: true });
  t.after(() => Object.defineProperty(performance, 'now', { value: realNow, configurable: true, writable: true }));
  // the three faces of the first button, with the controls of real runs (Restart is on while the pilot's drone is landed)
  type Face = 'go' | 'finished' | 'new-run';
  const runs = runsInEveryState();
  const CONTROLS: Record<Face, ReturnType<typeof controlsFor>> = {
    go: controlsFor(snapshotOf(runs.readyManual), false, 1),
    finished: controlsFor(snapshotOf(runs.pilotLanded), false, 1),
    'new-run': controlsFor(snapshotOf(runs.finishedManual), false, 1),
  };
  const NEXT: Record<Face, Face> = { go: 'finished', finished: 'new-run', 'new-run': 'go' };
  const pressed: string[] = [];
  let setFace: (face: Face) => void = nothing;
  function Host() {
    const [face, set] = useState<Face>('go');
    setFace = set;
    return createElement(RunButtons, {
      controls: CONTROLS[face],
      programFlies: false,
      onPrimary: () => {
        pressed.push(face);
        set(NEXT[face]);
      },
      onTakeOff: nothing,
      onLand: nothing,
      onStop: nothing,
      onRestart: () => void pressed.push('restart'),
    });
  }
  const root = createRoot($('#root'));
  await act(async () => root.render(createElement(Host)));
  const primary = (): HTMLButtonElement => $('[data-primary]') as HTMLButtonElement;
  const restart = (): HTMLButtonElement => $('[data-action="restart"]') as HTMLButtonElement;
  /** a click `after` ms after the one before */
  const click = async (button: () => HTMLButtonElement, after: number) => {
    clock += after;
    await act(async () => button().click());
  };
  const face = async (next: Face, after: number) => {
    clock += after;
    await act(async () => setFace(next));
  };

  // the first press after the screen came counts at once
  await click(primary, 0);
  assert.deepEqual(pressed, ['go']);
  assert.equal(primary().getAttribute('data-primary'), 'finished');
  // a double click on Go: its second click lands on Finished 150 ms later - let go (it ended the run at 0:00)
  await click(primary, 150);
  assert.deepEqual(pressed, ['go']);
  // Finished pressed on purpose, later; then a double click on it: the second click, on New run, is let go (it wiped the result)
  await click(primary, 2000);
  await click(primary, 120);
  assert.deepEqual(pressed, ['go', 'finished']);
  assert.equal(primary().getAttribute('data-primary'), 'new-run');
  // ... a press at PRESS_SETTLE_MS after the new face counts
  await click(primary, 500 - 120);
  assert.deepEqual(pressed, ['go', 'finished', 'new-run']);
  // the run ends by itself (the landing scored) just before a press meant for Finished: the press lands on New run - let go
  await face('finished', 3000);
  await face('new-run', 4000);
  await click(primary, 200);
  assert.deepEqual(pressed, ['go', 'finished', 'new-run']);
  await click(primary, 700);
  assert.deepEqual(pressed, ['go', 'finished', 'new-run', 'new-run']);

  // Restart: a double click restarts once (a second restart cost 5 points more); quick presses after it are let go too
  await face('finished', 3000);
  await click(restart, 1000);
  await click(restart, 100);
  await click(restart, 100);
  assert.deepEqual(pressed.slice(4), ['restart']);
  // ... a deliberate restart later counts
  await click(restart, 600);
  assert.deepEqual(pressed.slice(4), ['restart', 'restart']);

  // a held Enter repeats its press: on the first button and on Restart a repeat presses nothing (its keydown is kept from the button)
  const enter = (button: HTMLButtonElement, repeat: boolean): boolean =>
    button.dispatchEvent(new win.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', repeat, bubbles: true, cancelable: true }));
  let kept = true;
  await act(async () => void (kept = enter(primary(), true)));
  assert.equal(kept, false, 'a repeated Enter on the first button is kept from it');
  await act(async () => void (kept = enter(restart(), true)));
  assert.equal(kept, false, 'a repeated Enter on Restart is kept from it');
  await act(async () => void (kept = enter(primary(), false)));
  assert.equal(kept, true, 'the first Enter presses the button as usual');
  await act(async () => root.unmount());
});

test('the two pads in a document (design 6.5): a finger gives sticks, each pad follows its own finger, and pointerup, pointercancel or a lost capture spring the knob back', async (t) => {
  const win = withDom();
  if (!win) {
    t.skip('jsdom is not installed');
    return;
  }
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const sent: Sticks[] = [];
  const root = createRoot($('#root'));
  const show = (enabled: boolean) => act(async () => root.render(createElement(StickPads, { enabled, onSticks: (sticks) => void sent.push(sticks) })));
  await show(true);
  const pad = (side: 'left' | 'right'): HTMLElement => $(`[data-pad="${side}"]`);
  const knob = (side: 'left' | 'right'): string => (pad(side).querySelector('.drone-knob') as HTMLElement).style.transform;
  const pointer = (type: string, side: 'left' | 'right', pointerId: number, clientX = 66, clientY = 66) =>
    act(async () => void pad(side).dispatchEvent(new win.PointerEvent(type, { pointerId, clientX, clientY, bubbles: true, cancelable: true })));
  const last = (): Sticks => sent[sent.length - 1];
  // (jsdom lays nothing out: a pad is 132 px with its middle at 66, 66, the knob 52 px, so it goes 40 px from the middle)
  const STILL = { x: 0, y: 0 };

  assert.deepEqual(labels(document.body.innerHTML), []);
  assert.equal(document.querySelectorAll('[aria-hidden="true"] .drone-pad').length, 2, 'both pads are hidden from a screen reader');
  assert.deepEqual([...document.querySelectorAll('.drone-pad-left > span, .drone-pad-right > span')].map((el) => el.textContent), [DRONE_WORDS.sticks.left, DRONE_WORDS.sticks.right]);
  assert.ok(pad('left').hasAttribute('data-enabled') && pad('right').hasAttribute('data-enabled'));

  // the right pad pushed up to its edge: full forward, the knob 40 px up
  await pointer('pointerdown', 'right', 1, 66, 26);
  assert.deepEqual(last(), padSticks(STILL, { x: 0, y: 1 }));
  assert.ok(last().pitch > 0.99 && last().roll === 0 && last().throttle === 0 && last().yaw === 0);
  assert.equal(knob('right'), 'translate(0px, -40px)');
  assert.ok(pad('right').hasAttribute('data-held'));
  // dragged far to the right: the knob stays on its circle, full sideways
  await pointer('pointermove', 'right', 1, 66 + 80, 66);
  assert.equal(knob('right'), 'translate(40px, 0px)');
  assert.deepEqual(last(), padSticks(STILL, { x: 1, y: 0 }));
  // a second thumb on the left pad, half up: a slow climb, while the right pad keeps its value
  await pointer('pointerdown', 'left', 2, 66, 66 - 20);
  assert.deepEqual(last(), padSticks({ x: 0, y: 0.5 }, { x: 1, y: 0 }));
  assert.ok(Math.abs(last().throttle - 0.35) < 1e-9, `half a stick climbs at 35 % (${last().throttle})`);
  // a finger the right pad does not follow changes nothing
  const count = sent.length;
  await pointer('pointermove', 'right', 7, 0, 0);
  assert.equal(sent.length, count);
  // the right finger lifts: its knob springs back, the left one still climbs
  await pointer('pointerup', 'right', 1);
  assert.equal(knob('right'), 'translate(0px, 0px)');
  assert.ok(!pad('right').hasAttribute('data-held'));
  assert.deepEqual(last(), padSticks({ x: 0, y: 0.5 }, STILL));
  // the left finger is cancelled (the browser took it for a gesture): back too, no stick pushed
  await pointer('pointercancel', 'left', 2);
  assert.equal(knob('left'), 'translate(0px, 0px)');
  assert.deepEqual(last(), NO_STICKS);
  // a capture lost (another element took the pointer): back as well
  await pointer('pointerdown', 'right', 3, 66 + 20, 66);
  assert.ok(last().roll > 0);
  await pointer('lostpointercapture', 'right', 3);
  assert.equal(knob('right'), 'translate(0px, 0px)');
  assert.deepEqual(last(), NO_STICKS);
  // each finger was captured by its pad
  assert.deepEqual(captures, [['set', 1], ['set', 2], ['set', 3]]);

  // switched off (the run ended, or a program flies): a held knob goes back, and a finger is not taken
  await pointer('pointerdown', 'left', 4, 66, 26);
  assert.ok(last().throttle > 0.99);
  await show(false);
  assert.deepEqual(last(), NO_STICKS);
  assert.equal(knob('left'), 'translate(0px, 0px)');
  assert.ok(!pad('left').hasAttribute('data-enabled'));
  const off = sent.length;
  await pointer('pointerdown', 'right', 5, 66, 26);
  assert.equal(sent.length, off, 'a pad that is off takes no finger');
  assert.equal(knob('right'), 'translate(0px, 0px)');
  // leaving the window lets go of both pads, as of the keys
  await show(true);
  await pointer('pointerdown', 'right', 6, 66, 26);
  assert.ok(last().pitch > 0.99);
  await act(async () => void window.dispatchEvent(new win.Event('blur')));
  assert.deepEqual(last(), NO_STICKS);
  assert.equal(knob('right'), 'translate(0px, 0px)');
  // gone from the screen with a knob pushed: no stick stays pushed
  await pointer('pointerup', 'right', 6);
  await pointer('pointerdown', 'left', 8, 66, 106);
  assert.ok(last().throttle < -0.99);
  await act(async () => root.unmount());
  assert.deepEqual(last(), NO_STICKS);
});

test('the Rules window in a document: it opens with its text taking the keyboard, Tab goes between Close and the text, Escape closes it and the focus goes back to the Rules button', async (t) => {
  if (!withDom()) {
    t.skip('jsdom is not installed');
    return;
  }
  const { act, useState } = await import('react');
  const { createRoot } = await import('react-dom/client');
  const { FOCUSABLE } = await import('../widgets');
  function Host() {
    const [open, setOpen] = useState(false);
    return createElement(
      Fragment,
      null,
      createElement('button', { type: 'button', id: 'rules', onClick: () => setOpen(true) }, DRONE_WORDS.rulesButton),
      open ? createElement(RulesWindow, { onClose: () => setOpen(false) }) : null,
    );
  }
  const root = createRoot($('#root'));
  await act(async () => root.render(createElement(Host)));
  const opener = $('#rules');
  const open = async () => {
    opener.focus();
    await act(async () => opener.click());
  };
  await open();
  const textBox = $('[data-rules-window]');
  assert.equal(textBox.getAttribute('tabindex'), '0');
  assert.equal(textBox.getAttribute('role'), 'document');
  assert.equal(textBox.getAttribute('aria-label'), DRONE_RULES_TEXT_LABEL);
  assert.equal(document.activeElement, textBox, 'the text has the keyboard when the window opens');
  const stops = [...$('[role="dialog"]').querySelectorAll(FOCUSABLE)].map((el) => el.getAttribute('aria-label'));
  assert.deepEqual(stops, ['Close', DRONE_RULES_TEXT_LABEL]);
  // its two parts with real headings: the window's title, then "What this simulator assumes"
  assert.deepEqual([...document.querySelectorAll('[role="dialog"] h2')].map((h) => h.textContent), [DRONE_RULES.title, DRONE_ASSUMPTIONS.title]);
  assert.equal(document.querySelectorAll('[role="dialog"] h3').length, DRONE_RULES.sections.length + DRONE_ASSUMPTIONS.sections.length);
  // Escape closes it; the focus is back on the button that opened it
  await act(async () => void textBox.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true })));
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(document.activeElement, opener);
  // ... and so does Close
  await open();
  await act(async () => ($('[role="dialog"] button[aria-label="Close"]') as HTMLButtonElement).click());
  assert.equal(document.querySelector('[role="dialog"]'), null);
  assert.equal(document.activeElement, opener);
  await act(async () => root.unmount());
});

test('the frame loop in a document (design 6.6): the clock runs at the chosen speed only while the program flies, a long frame counts for at most 0.1 s, and the loop stops itself at the end', async (t) => {
  const win = withDom();
  if (!win) {
    t.skip('jsdom is not installed');
    return;
  }
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  // the browser's frames, by hand: each runs when the test says, at the time the test gives
  const frames = new Map<number, FrameRequestCallback>();
  let lastId = 0;
  Object.defineProperty(globalThis, 'requestAnimationFrame', {
    value: (callback: FrameRequestCallback): number => {
      frames.set(++lastId, callback);
      return lastId;
    },
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, 'cancelAnimationFrame', { value: (id: number): void => void frames.delete(id), configurable: true, writable: true });
  let clock = 0;
  // the page's clock is the test's: the loop measures its frame budget on it, so a busy machine (a cold start, the
  // garbage collector, other test files at the same time) never drops ticks and the pins below hold every time
  const realNow = performance.now;
  Object.defineProperty(performance, 'now', { value: () => clock, configurable: true, writable: true });
  t.after(() => Object.defineProperty(performance, 'now', { value: realNow, configurable: true, writable: true }));
  const frame = async (ms: number) =>
    act(async () => {
      clock += ms;
      const due = [...frames.values()];
      frames.clear();
      for (const callback of due) callback(clock);
    });

  let handle: DroneSimHandle | null = null;
  const active: string[][] = [];
  function Host() {
    handle = useDroneSim({ kind: 'coded', speed: 4, onActiveBlocks: (ids) => void active.push(ids) });
    return null;
  }
  const loop = (): DroneSimHandle => {
    assert.ok(handle);
    return handle;
  };
  const root = createRoot($('#root'));
  await act(async () => root.render(createElement(Host)));
  assert.equal(loop().snapshot.status, 'ready');
  assert.equal(loop().snapshot.kind, 'coded');
  assert.equal(loop().speed, 4);
  assert.equal(frames.size, 0, 'nothing runs before Go');

  // Go: the run's own sim, its first console line the referee's Go, and the loop asks for a frame
  await act(async () => loop().go(flight()));
  const sim = loop().simRef.current;
  assert.equal(sim.status, 'running');
  assert.equal(loop().snapshot.status, 'running');
  assert.equal(loop().logs[0]?.text, REFEREE_WORDS.go('coded'));
  assert.equal(loop().say?.text, REFEREE_WORDS.go('coded'));
  assert.equal(frames.size, 1);
  assert.equal(performance.now(), clock, "the page's clock is the test's");
  // five frames of 50 ms at 4x: one second of the run
  for (let i = 0; i < 5; i++) await frame(50);
  assert.ok(Math.abs(sim.time - 1) <= 2 * DRONE.DT, `4x: ${sim.time} s of the run in 0.25 s`);
  assert.ok(loop().snapshot.time > 0 && loop().snapshot.time <= sim.time);
  assert.ok(active.length > 0 && active[0].length > 0, 'the running blocks are shown');
  // somebody steers: a takeover, and from now on the clock runs at 1x
  await act(async () => loop().setSticks({ throttle: 0, yaw: 0, pitch: 0.2, roll: 0 }));
  assert.equal(sim.control, 'pilot');
  const atTakeover = sim.time;
  for (let i = 0; i < 4; i++) await frame(50);
  assert.ok(Math.abs(sim.time - atTakeover - 0.2) <= DRONE.DT + 1e-9, `1x after the takeover: ${sim.time - atTakeover} s in 0.2 s`);
  // a frame that comes 2 s late (a hidden tab) counts for 0.1 s
  const beforeGap = sim.time;
  await frame(2000);
  assert.ok(Math.abs(sim.time - beforeGap - FRAME_CAP_SECONDS) <= DRONE.DT + 1e-9, `the gap counted ${sim.time - beforeGap} s`);
  // Finished: the buttons change at once, and the next frame is the loop's last
  await act(async () => void assert.equal(loop().act('finish'), true));
  assert.equal(loop().snapshot.status, 'finished');
  await frame(16);
  assert.equal(frames.size, 0, 'the loop has stopped');
  assert.deepEqual(active.at(-1), [], 'no block is shown as running any more');
  // a new run: ready again, of the kind asked for, the console kept
  const lines = loop().logs.length;
  await act(async () => loop().newRun('manual'));
  assert.equal(loop().snapshot.status, 'ready');
  assert.equal(loop().snapshot.kind, 'manual');
  assert.equal(loop().logs.length, lines);
  // a manual run runs at 1x whatever speed is chosen
  await act(async () => loop().go(null));
  const manual = loop().simRef.current;
  assert.equal(manual.kind, 'manual');
  assert.equal(loop().logs[0]?.text, REFEREE_WORDS.go('manual'), 'a new run, a new console');
  for (let i = 0; i < 4; i++) await frame(50);
  assert.ok(Math.abs(manual.time - 0.2) <= 2 * DRONE.DT, `1x: ${manual.time} s in 0.2 s`);
  await act(async () => root.unmount());
  assert.equal(frames.size, 0, 'gone from the screen: no frame is asked for');
});

test('the console says nothing of its own to a screen reader here: the banner (role="status") already says each sentence once (review C)', () => {
  const line: LogLine = { n: 1, time: 0.62, level: 'info', text: REFEREE_WORDS.programEnded, count: 1 };
  const panel = (announce?: boolean): string => draw(createElement(ConsolePanel, { logs: [line], onClear: nothing, onSelectBlock: nothing, announce }));
  // the drone's console: a log that is no live region
  assert.match(panel(false), /role="log" aria-live="off"/);
  // every other game's console, the prop left out: as before, no aria-live (role="log" announces its lines)
  assert.doesNotMatch(panel(), /aria-live/);
  assert.doesNotMatch(panel(true), /aria-live/);
  // the screen passes it, and the banner stays the one live region of the run's sentences
  const screen = withoutComments(read('./DroneSimulator.tsx'));
  assert.match(screen, /<ConsolePanel logs=\{logs\} onClear=\{clearLogs\} onSelectBlock=\{selectBlock\} timeText=\{formatRefereeTime\} announce=\{false\} \/>/);
  assert.match(screen, /role="status"/);
});

// =============================================================================================
// From 12 December 2026 a run needs a code (design 4.4): Go with a padlock, the hook refuses on its own
// =============================================================================================

test('Go needs a code: a padlock, its own words, never off - and only on Go (Finished and New run are never locked)', () => {
  const runs = runsInEveryState();
  const b = DRONE_WORDS.buttons;
  assert.equal(b.goNeedsCode, 'Go – needs your code');
  assert.equal(b.goChecking, 'Checking your code…');
  const drawWith = (sim: DroneSim, runLocked?: 'no' | 'checking' | null): string =>
    draw(createElement(RunButtons, { controls: controlsFor(snapshotOf(sim), true, 4), programFlies: false, onPrimary: nothing, onTakeOff: nothing, onLand: nothing, onStop: nothing, onRestart: nothing, runLocked }));
  for (const ready of [runs.readyManual, runs.readyCoded]) {
    const open = drawWith(ready);
    assert.equal(drawWith(ready, null), open, 'null: as today');
    assert.doesNotMatch(open, /data-run-locked/);
    const locked = drawWith(ready, 'no');
    const go = /<button\b([^>]*)data-primary="go"([^>]*)>([\s\S]*?)<\/button>/.exec(locked);
    assert.ok(go, 'Go is there');
    const attributes = `${go[1]} ${go[2]}`;
    assert.match(attributes, /data-run-locked="no"/);
    assert.match(attributes, new RegExp(`title="${b.goNeedsCode}"`));
    assert.match(attributes, new RegExp(`aria-label="${b.goNeedsCode}"`));
    assert.doesNotMatch(attributes, /\sdisabled=""/, 'never off: a press opens the code field');
    assert.equal(text(go[3]), b.go, 'the same word');
    assert.equal((go[3].match(/<svg/g) ?? []).length, 2, 'its own picture and a small padlock');
    assert.match(go[3], /<svg[^>]*class="drone-lock /, 'the padlock stays on a phone, where the other pictures go');
    assert.deepEqual(buttonsOf(locked).map((x) => [x.what, x.disabled]), buttonsOf(open).map((x) => [x.what, x.disabled]), 'no other button changes');
    // checking: no padlock, the words of checking
    const checking = drawWith(ready, 'checking');
    assert.match(checking, /data-run-locked="checking"/);
    assert.match(checking, new RegExp(`title="${b.goChecking}"`));
    assert.equal((checking.match(/<svg/g) ?? []).length, (open.match(/<svg/g) ?? []).length, 'no padlock while checking');
  }
  for (const state of ['programFlying', 'pilotLanded', 'finishedManual', 'finishedCoded'] as const) {
    assert.equal(drawWith(runs[state], 'no'), drawWith(runs[state]), `${state}: a run in progress, or its end, is never locked`);
  }
  // a phone: the pictures of the buttons go, the padlock stays
  const css = read('./drone.css');
  assert.match(css, /@container \(max-width: 30rem\) \{[\s\S]*?\.drone-buttons > button > svg \{\s*display: none;\s*\}\s*\/\*[^*]*\*\/\s*\.drone-buttons > button > svg\.drone-lock \{\s*display: block;\s*\}/);
});

test('the screen asks for the code at Go, and the hook refuses Go on its own (a run in progress goes on)', async (t) => {
  // the screen: Go asks first, both ways in (the button and the keyboard reach onPrimary), and the hook is handed the gate
  const screen = withoutComments(read('./DroneSimulator.tsx'));
  assert.match(screen, /mayStart: \(\) => examples\.run === 'yes',\s*onLocked: examples\.askToRun,/);
  assert.match(screen, /if \(examples\.run !== 'yes'\) \{\s*examples\.askToRun\(\);\s*return;\s*\}/);
  assert.match(screen, /runLocked=\{examples\.run === 'yes' \? null : examples\.run\}/);
  const win = withDom();
  if (!win) {
    t.skip('jsdom is not installed');
    return;
  }
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  Object.defineProperty(globalThis, 'requestAnimationFrame', { value: (): number => 1, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'cancelAnimationFrame', { value: nothing, configurable: true, writable: true });
  let allowed = false;
  let asked = 0;
  let handle: DroneSimHandle | null = null;
  function Host() {
    handle = useDroneSim({ kind: 'coded', speed: 1, onActiveBlocks: nothing, mayStart: () => allowed, onLocked: () => void asked++ });
    return null;
  }
  const loop = (): DroneSimHandle => {
    assert.ok(handle);
    return handle;
  };
  const root = createRoot($('#root'));
  await act(async () => root.render(createElement(Host)));
  await act(async () => loop().go(flight()));
  assert.equal(loop().snapshot.status, 'ready', 'nothing started');
  assert.equal(loop().simRef.current.status, 'ready');
  assert.equal(asked, 1, 'the screen was told, so that it can open the code field');
  assert.equal(loop().logs.length, 0, 'not a line in the console');
  // the gate is read at the call: once a code is in, Go starts
  allowed = true;
  await act(async () => loop().go(flight()));
  assert.equal(loop().snapshot.status, 'running');
  assert.equal(asked, 1);
  // the code is forgotten (in another tab): the run goes on, and Finished still works
  allowed = false;
  await act(async () => void assert.equal(loop().act('finish'), true));
  assert.equal(loop().snapshot.status, 'finished');
  assert.equal(asked, 1, 'nothing in a run is guarded');
  await act(async () => root.unmount());
});
