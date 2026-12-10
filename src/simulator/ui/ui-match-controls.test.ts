/**
 * Tests for what the match controls and the status line SAY in every state of a match
 * (ready, running, paused, stopped, finished). The two components are drawn to plain HTML text
 * here - no browser needed - and the text is checked.
 *
 * What these tests protect: from every state there is one obvious way back to a fresh field
 * ("Reset field"), and after a stop or the end of a match the screen says what happened and what
 * to press next.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { ScoreReport } from '../core/types';
import { ControlBar, type ControlBarProps } from './ControlBar';
import { StatusLine, type StatusLineProps } from './ScoreSheet';
import { EXAMPLES_WORDS } from './examples-words';
import { useSimulation, type RunState, type SimulationController } from './useSimulation';
import { warehouseSortGame } from '../warehouse-sort/game';
import { WAREHOUSE_SORT_ROBOT } from '../warehouse-sort/robot';

const STATES: RunState[] = ['ready', 'running', 'paused', 'stopped', 'finished'];

const SCORE: ScoreReport = {
  lines: [
    { id: 'bucket:red', label: 'Red bucket to building A', points: 20, max: 20, ok: true, detail: 'delivered' },
    { id: 'person:red', label: 'Red person onto rescue tower RR', points: 0, max: 20, ok: false, detail: 'still waiting' },
    { id: 'bonus', label: 'Bonus', points: 0, max: 20, ok: false, detail: '' },
    { id: 'restarts', label: 'Restarts', points: 0, max: 0, ok: true, detail: 'no restarts' },
  ],
  total: 20,
  max: 180,
  complete: false,
};

const nothing = (): void => undefined;

function controlBar(runState: RunState, runLocked?: ControlBarProps['runLocked']): string {
  const props: ControlBarProps = {
    runLocked,
    runState,
    canStart: true,
    timeLeft: 170,
    score: SCORE,
    restartPenalty: 5,
    speed: 1,
    onSpeed: nothing,
    onStart: nothing,
    onStop: nothing,
    onPause: nothing,
    onResume: nothing,
    onRestart: nothing,
    onFinished: nothing,
    onReset: nothing,
  };
  return renderToStaticMarkup(createElement(ControlBar, props));
}

function statusLine(runState: RunState, extra: Partial<StatusLineProps> = {}): string {
  const props: StatusLineProps = {
    runState,
    finishReason: runState === 'finished' ? 'program-ended' : null,
    score: SCORE,
    time: 10,
    readyHint: 'Ready. Drag the robot inside the Fire Station.',
    placingProblem: null,
    onShowSheet: nothing,
    ...extra,
  };
  return renderToStaticMarkup(createElement(StatusLine, props));
}

/** The opening tag of the button whose text or aria-label contains `name`. */
function buttonTag(html: string, name: string): string {
  const buttons = html.match(/<button\b[^>]*>[\s\S]*?<\/button>/g) ?? [];
  const found = buttons.find((b) => b.includes(`aria-label="${name}"`) || b.replace(/<[^>]+>/g, '').trim().startsWith(name));
  assert.ok(found, `there is a "${name}" button`);
  return found.slice(0, found.indexOf('>') + 1);
}

const isDisabled = (tag: string): boolean => /\sdisabled(=""|\s|>)/.test(tag);
/** What a reader sees: the tags taken out, quotation marks back as typed. */
const text = (html: string): string =>
  html
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ');

test('"Reset field" works in every state except the fresh field itself', () => {
  for (const state of STATES) {
    const reset = buttonTag(controlBar(state), 'Reset field');
    assert.equal(isDisabled(reset), state === 'ready', `Reset field in state "${state}"`);
  }
});

test('"Reset field" stands out once the match was stopped or is over', () => {
  for (const state of STATES) {
    const reset = buttonTag(controlBar(state), 'Reset field');
    // (the tint is the website's accent colour, "brand": see button.accent in widgets.tsx)
    const standsOut = reset.includes('bg-brand-50');
    assert.equal(standsOut, state === 'stopped' || state === 'finished', `Reset field in state "${state}"`);
    // one look at a time: the tinted button is not white as well
    if (standsOut) assert.ok(!reset.includes('bg-white'));
  }
});

test('Start is offered whenever no match is on; Stop, Restart and Finished only during a match', () => {
  for (const state of STATES) {
    const html = controlBar(state);
    const matchOn = state === 'running' || state === 'paused';
    assert.equal(isDisabled(buttonTag(html, 'Start')), matchOn, `Start in state "${state}"`);
    for (const name of ['Stop', 'Restart', 'Finished']) {
      assert.equal(isDisabled(buttonTag(html, name)), !matchOn, `${name} in state "${state}"`);
    }
  }
});

test('after a stop the status line says who stopped, that there is no final score, and what to press', () => {
  const line = text(statusLine('stopped'));
  assert.match(line, /Stopped by you at 0:10\.0/);
  assert.match(line, /no final score \(so far 20 \/ 180\)/);
  assert.match(line, /Start tries again/);
  assert.match(line, /Reset puts the field back/);
  assert.match(line, /Score sheet/, 'the score sheet is one click away');
});

test('after the end of a match the status line gives the reason, the time and the final score', () => {
  assert.match(text(statusLine('finished')), /Match over\. The program ended at 0:10\.0\. Final score: 20 \/ 180/);
  assert.match(text(statusLine('finished', { finishReason: 'time', time: 180 })), /Time is up at 3:00\.0/);
  assert.match(text(statusLine('finished', { finishReason: 'declared', restarts: 2, restartPenalty: 5 })), /You declared "Finished".*\(2 restarts: -10 points\)/);
});

test('while a match is on the status line says so; before it, how to get ready or what is wrong', () => {
  assert.match(text(statusLine('running')), /Match running\. 1 of 2 missions complete\./);
  assert.match(text(statusLine('paused')), /Paused at 0:10\.0/);
  assert.match(text(statusLine('ready')), /Ready\. Drag the robot/);
  assert.match(text(statusLine('ready', { placingProblem: 'Not allowed: outside.' })), /Not allowed: outside\./);
});

test('the status line is never squeezed below its text (it sits in a column that can run out of height)', () => {
  for (const state of STATES) {
    const html = statusLine(state);
    const box = html.slice(0, html.indexOf('>') + 1);
    assert.ok(box.includes('shrink-0'), `state "${state}"`);
  }
});

// =============================================================================================
// From 12 December 2026 a run needs a code (design 4.4): the padlock, and the guards behind it
// =============================================================================================

/** The attributes and the inside of the button that carries `data-x="value"` (or of the first one whose words are `words`). */
function buttonWith(html: string, words: string): { attributes: string; inside: string } {
  for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) {
    if (m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().startsWith(words)) return { attributes: m[1], inside: m[2] };
  }
  throw new Error(`no button "${words}"`);
}

test('Start and Restart need a code: a padlock and their own words, never off; "checking" says so; null is today', () => {
  for (const state of STATES) {
    assert.equal(controlBar(state, null), controlBar(state), `${state}: null changes nothing`);
    assert.doesNotMatch(controlBar(state), /data-run-locked/);
  }
  // ready: Start keeps its word and colour, shows a padlock, and can be pressed (a press opens the code field)
  const open = buttonWith(controlBar('ready'), 'Start');
  const locked = buttonWith(controlBar('ready', 'no'), 'Start');
  assert.match(locked.attributes, /data-run-locked="no"/);
  assert.match(locked.attributes, new RegExp(`title="${EXAMPLES_WORDS.startNeedsCode}"`));
  assert.match(locked.attributes, new RegExp(`aria-label="${EXAMPLES_WORDS.startNeedsCode}"`));
  assert.doesNotMatch(locked.attributes, /\sdisabled=""/);
  assert.equal(locked.attributes.match(/class="[^"]*"/)?.[0], open.attributes.match(/class="[^"]*"/)?.[0], 'the same colour');
  assert.equal((locked.inside.match(/<svg/g) ?? []).length, (open.inside.match(/<svg/g) ?? []).length + 1, 'one picture more: the padlock');
  // Restart, during a match
  const restart = buttonWith(controlBar('running', 'no'), 'Restart');
  assert.match(restart.attributes, new RegExp(`title="${EXAMPLES_WORDS.restartNeedsCode}"`));
  assert.match(restart.attributes, /data-run-locked="no"/);
  assert.doesNotMatch(restart.attributes, /\sdisabled=""/);
  // checking: no padlock; the title says the code is being checked
  const checking = buttonWith(controlBar('ready', 'checking'), 'Start');
  assert.match(checking.attributes, new RegExp(`title="${EXAMPLES_WORDS.checkingCode}"`));
  assert.equal((checking.inside.match(/<svg/g) ?? []).length, (open.inside.match(/<svg/g) ?? []).length);
  // a match that is going on: Stop, Pause and Finished are never locked
  for (const state of ['running', 'paused'] as const) {
    const lockedHtml = controlBar(state, 'no');
    for (const words of ['Stop', 'Finished']) assert.doesNotMatch(buttonWith(lockedHtml, words).attributes, /data-run-locked/, `${state}: ${words}`);
  }
});

test('the screen asks for the code at Start and at "Test on many...", and hands the gate to the run loop and the many-runs window', () => {
  const read = (name: string): string => readFileSync(new URL(name, import.meta.url), 'utf8');
  const app = read('./SimulatorApp.tsx');
  assert.match(app, /mayStart: \(\) => examples\.run === 'yes',\s*onLocked: examples\.askToRun,/);
  assert.match(app, /const start = \(\) => \{\s*\/\/[^\n]*\n\s*if \(examples\.run !== 'yes'\) \{\s*examples\.askToRun\(\);\s*return;\s*\}/);
  assert.match(app, /if \(examples\.run !== 'yes'\) examples\.askToRun\(\);\s*else setBatchOpen\(true\);/);
  assert.match(app, /data-run-locked=\{examples\.run === 'yes' \? undefined : examples\.run\}/);
  assert.match(app, /aria-label=\{examples\.run === 'no' \? text\.examplesWords\.testNeedsCode : undefined\}/);
  assert.match(app, /runLocked=\{examples\.run === 'yes' \? null : examples\.run\}/);
  assert.match(app, /mayRun=\{examples\.run === 'yes'\}\s*onLocked=\{\(\) => \{\s*setBatchOpen\(false\);\s*examples\.askToRun\(\);\s*\}\}/);
  // the many-runs window refuses on its own, before it reads the program
  const batch = read('./BatchDialog.tsx');
  assert.match(batch, /const run = useCallback\(\(\) => \{\s*if \(!mayRun\) \{\s*onLocked\?\.\(\);\s*return;\s*\}\s*const program = getProgram\(\);/);
  // the lock never goes into `disabled` (the Start button's own reasons stay its own)
  assert.match(read('./ControlBar.tsx'), /disabled=\{active \|\| !props\.canStart\}/);
});

/** Node with a stand-in document (jsdom), for a hook; null without jsdom. */
function withDom(): boolean {
  let JSDOM: new (html: string, options?: object) => { window: Window & typeof globalThis };
  try {
    ({ JSDOM } = createRequire(import.meta.url)('jsdom') as { JSDOM: typeof JSDOM });
  } catch {
    return false;
  }
  const win = new JSDOM('<!DOCTYPE html><div id="root"></div>', { pretendToBeVisual: true }).window;
  for (const name of ['window', 'document', 'navigator', 'Node', 'Element', 'HTMLElement', 'Image', 'HTMLImageElement', 'HTMLCanvasElement', 'Event']) {
    const value = name === 'window' ? win : (win as unknown as Record<string, unknown>)[name];
    if (value !== undefined) Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  Object.defineProperty(globalThis, 'requestAnimationFrame', { value: (): number => 1, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'cancelAnimationFrame', { value: nothing, configurable: true, writable: true });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  return true;
}

test('the run loop refuses Start and Restart on its own while running needs a code - and a match that is going on goes on', async (t) => {
  if (!withDom()) {
    t.skip('jsdom is not installed');
    return;
  }
  const { act } = await import('react');
  const { createRoot } = await import('react-dom/client');
  let allowed = false;
  let asked = 0;
  let programAsked = 0;
  let sim: SimulationController<ReturnType<typeof warehouseSortGame.defaultScenario>> | null = null;
  const scenario = warehouseSortGame.defaultScenario();
  function Host() {
    sim = useSimulation({
      game: warehouseSortGame,
      robotConfig: WAREHOUSE_SORT_ROBOT,
      scenario,
      initialStartPose: warehouseSortGame.defaultStartPose,
      getProgram: () => {
        programAsked++;
        return { blocks: { languageVersion: 0, blocks: [] } };
      },
      mayStart: () => allowed,
      onLocked: () => void asked++,
    });
    return null;
  }
  const loop = () => {
    assert.ok(sim);
    return sim;
  };
  const root = createRoot(document.getElementById('root') as HTMLElement);
  await act(async () => root.render(createElement(Host)));
  let started: boolean | null = null;
  await act(async () => void (started = loop().start()));
  assert.equal(started, false, 'nothing started');
  assert.equal(asked, 1, 'the screen was told, so that it can open the code field');
  assert.equal(programAsked, 0, 'not even the program was read');
  assert.equal(loop().snapshot.runState, 'ready');
  // the gate is read at the press: with a code, Start starts
  allowed = true;
  await act(async () => void (started = loop().start()));
  assert.equal(started, true);
  assert.equal(loop().snapshot.runState, 'running');
  // the code is forgotten in another tab: Restart is refused, and the match goes on as it was
  allowed = false;
  const restarts = loop().snapshot.restarts;
  await act(async () => loop().restart());
  assert.equal(asked, 2);
  assert.equal(loop().snapshot.restarts, restarts, 'no restart counted');
  assert.equal(loop().snapshot.runState, 'running', 'the match goes on');
  // Pause, Resume and Stop are never asked
  await act(async () => loop().pause());
  assert.equal(loop().snapshot.runState, 'paused');
  await act(async () => loop().resume());
  assert.equal(loop().snapshot.runState, 'running');
  await act(async () => loop().stop());
  assert.equal(loop().snapshot.runState, 'stopped');
  assert.equal(asked, 2);
  await act(async () => root.unmount());
});
