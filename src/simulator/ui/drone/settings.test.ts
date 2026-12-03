/**
 * What the browser remembers of the Drone simulator (./settings.ts, design 6.9): the two keys, the
 * settings of a first visit, and readSettings, which takes any value read back from the browser
 * (an older page, a hand-edited value, another tab) and keeps each field that is right, the
 * default for every other one - a new object every time, the defaults never changed.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { DRONE } from '../../drone/numbers';
import { isRecord, loadJson, saveJson } from '../storage';
import { DEFAULT_SETTINGS, SETTINGS_KEY, WORKSPACE_KEY, readSettings, type DroneSettings } from './settings';
import { CAMERA_NAMES } from './view3d';

/** Run `body` with a localStorage of its own (Node has none). */
function withStorage(body: (store: Map<string, string>) => void): void {
  const store = new Map<string, string>();
  const before = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const storage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, String(value)),
    removeItem: (key: string) => void store.delete(key),
  };
  Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true, writable: true });
  try {
    body(store);
  } finally {
    if (before) Object.defineProperty(globalThis, 'localStorage', before);
    else delete (globalThis as { localStorage?: unknown }).localStorage;
  }
}

const GOOD: DroneSettings = { kind: 'coded', camera: 'chase', speed: 4, open: { score: false, console: true } };

test('the two keys of the drone: its settings, and the blocks the block editor writes', () => {
  assert.equal(SETTINGS_KEY, 'mbot2-sim:drone:settings');
  assert.equal(WORKSPACE_KEY, 'mbot2-sim:drone:workspace');
});

test('a first visit: a manual run seen from the pilot box at 1x, the score sheet open, the console closed - and nobody changes that', () => {
  assert.deepEqual(DEFAULT_SETTINGS, { kind: 'manual', camera: 'pilot', speed: 1, open: { score: true, console: false } });
  assert.ok(Object.isFrozen(DEFAULT_SETTINGS) && Object.isFrozen(DEFAULT_SETTINGS.open));
  // (Reflect.set answers false on a frozen object, in strict code and in sloppy code alike)
  assert.equal(Reflect.set(DEFAULT_SETTINGS, 'kind', 'coded'), false);
  assert.equal(Reflect.set(DEFAULT_SETTINGS.open, 'score', false), false);
  assert.equal(DEFAULT_SETTINGS.kind, 'manual');
  assert.equal(DEFAULT_SETTINGS.open.score, true);
});

test('nothing kept, or something that is no settings at all: the settings of a first visit, a new object every time', () => {
  for (const value of [undefined, null, 0, 1, '', 'coded', true, [], [GOOD], () => GOOD, Number.NaN]) {
    const settings = readSettings(value);
    assert.deepEqual(settings, DEFAULT_SETTINGS, String(value));
    assert.notEqual(settings, DEFAULT_SETTINGS);
    assert.notEqual(settings.open, DEFAULT_SETTINGS.open);
    assert.ok(!Object.isFrozen(settings));
  }
  // what the screen does with what it got never reaches the defaults or the next reading
  const first = readSettings(null);
  first.kind = 'coded';
  first.open.console = true;
  assert.deepEqual(readSettings(null), DEFAULT_SETTINGS);
  assert.deepEqual(DEFAULT_SETTINGS.open, { score: true, console: false });
});

test('right settings are kept as they are: every kind, camera, speed and open section', () => {
  assert.deepEqual(DRONE.CODED_SPEEDS, [1, 2, 4]);
  assert.deepEqual(CAMERA_NAMES, ['pilot', 'chase']);
  let count = 0;
  for (const kind of ['manual', 'coded'] as const) {
    for (const camera of CAMERA_NAMES) {
      for (const speed of DRONE.CODED_SPEEDS) {
        for (const score of [false, true]) {
          for (const consoleOpen of [false, true]) {
            const settings: DroneSettings = { kind, camera, speed, open: { score, console: consoleOpen } };
            // (as saveJson writes them and loadJson reads them back: through JSON)
            const back = readSettings(JSON.parse(JSON.stringify(settings)));
            assert.deepEqual(back, settings);
            assert.notEqual(back, settings);
            count++;
          }
        }
      }
    }
  }
  assert.equal(count, 48);
});

test('field by field: a wrong field takes its default, the right ones are kept', () => {
  const cases: Array<[string, unknown, DroneSettings]> = [
    ['a run kind of no game', { ...GOOD, kind: 'auto' }, { ...GOOD, kind: 'manual' }],
    ['a run kind in capitals', { ...GOOD, kind: 'Coded' }, { ...GOOD, kind: 'manual' }],
    ['a camera that is not there', { ...GOOD, camera: 'top' }, { ...GOOD, camera: 'pilot' }],
    ['a speed of no choice', { ...GOOD, speed: 3 }, { ...GOOD, speed: 1 }],
    ['a speed as text', { ...GOOD, speed: '2' }, { ...GOOD, speed: 1 }],
    ['a speed that is no number', { ...GOOD, speed: null }, { ...GOOD, speed: 1 }],
    ['the speed 2 is kept', { ...GOOD, speed: 2 }, { ...GOOD, speed: 2 }],
    ['open as true', { ...GOOD, open: true }, { ...GOOD, open: { score: true, console: false } }],
    ['open as a list', { ...GOOD, open: [true, false] }, { ...GOOD, open: { score: true, console: false } }],
    ['open as null', { ...GOOD, open: null }, { ...GOOD, open: { score: true, console: false } }],
    ['no open at all', { kind: 'coded', camera: 'chase', speed: 4 }, { ...GOOD, open: { score: true, console: false } }],
    ['one section as text', { ...GOOD, open: { score: 'no', console: true } }, { ...GOOD, open: { score: true, console: true } }],
    ['one section as a number', { ...GOOD, open: { score: false, console: 1 } }, { ...GOOD, open: { score: false, console: false } }],
    ['one section missing', { ...GOOD, open: { console: true } }, { ...GOOD, open: { score: true, console: true } }],
    ['only a camera', { camera: 'chase' }, { ...DEFAULT_SETTINGS, open: { ...DEFAULT_SETTINGS.open }, camera: 'chase' }],
    ['an empty object', {}, { ...DEFAULT_SETTINGS, open: { ...DEFAULT_SETTINGS.open } }],
  ];
  for (const [what, value, expected] of cases) assert.deepEqual(readSettings(value), expected, what);
  // fields of an older or a later page are left out: the screen saves only the four of today
  const extra = readSettings({ ...GOOD, sound: true, open: { ...GOOD.open, rules: true } });
  assert.deepEqual(extra, GOOD);
  assert.deepEqual(Object.keys(extra), ['kind', 'camera', 'speed', 'open']);
  assert.deepEqual(Object.keys(extra.open), ['score', 'console']);
});

test('through the browser: saved under its key, read back the same; nothing saved or no storage at all: the defaults', () => {
  withStorage((store) => {
    assert.deepEqual(readSettings(loadJson(SETTINGS_KEY, isRecord)), DEFAULT_SETTINGS);
    assert.equal(saveJson(SETTINGS_KEY, GOOD), true);
    assert.deepEqual([...store.keys()], ['mbot2-sim:drone:settings']);
    assert.deepEqual(readSettings(loadJson(SETTINGS_KEY, isRecord)), GOOD);
    // a hand-edited value: what is right stays
    store.set(SETTINGS_KEY, '{"kind":"coded","camera":"side","speed":8,"open":{"score":false}}');
    assert.deepEqual(readSettings(loadJson(SETTINGS_KEY, isRecord)), { kind: 'coded', camera: 'pilot', speed: 1, open: { score: false, console: false } });
    // no JSON at all
    store.set(SETTINGS_KEY, '{kind: coded');
    assert.deepEqual(readSettings(loadJson(SETTINGS_KEY, isRecord)), DEFAULT_SETTINGS);
  });
  // (Node has no localStorage, as a browser that blocks it: loadJson gives null, saveJson false)
  if (typeof (globalThis as { localStorage?: unknown }).localStorage === 'undefined') {
    assert.equal(loadJson(SETTINGS_KEY, isRecord), null);
    assert.equal(saveJson(SETTINGS_KEY, GOOD), false);
  }
  assert.deepEqual(readSettings(loadJson(SETTINGS_KEY, isRecord)), DEFAULT_SETTINGS);
});

test('settings.ts is plain TypeScript: no React, no page, no window; it reaches only the drone, the shared storage and its own folder', () => {
  const source = readFileSync(fileURLToPath(new URL('./settings.ts', import.meta.url)), 'utf8');
  const from = [...source.matchAll(/from '([^']+)'/g)].map((m) => m[1]);
  assert.deepEqual(from, ['../../drone/numbers', '../../drone/sim', '../storage', './run-state', './view3d']);
  // (the code without its comments, which may name what it does not use)
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.doesNotMatch(code, /\b(?:react|window|document|localStorage)\b/i);
});
