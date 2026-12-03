/**
 * Which control of the Drone simulator's screen is shown and enabled (./run-state.ts, design 6.3),
 * row by row of the table, in every column - before Go, while the program flies (on the ground,
 * in the air, landing, after its end), while the pilot flies (in the air, landed; a manual run and a
 * coded run after a takeover), and at the end - on real runs; and the snapshot the screen reads
 * (design 6.6), which says what the sim says.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { heightOf, NO_STICKS } from '../../drone/flight';
import { DRONE } from '../../drone/numbers';
import { createDroneSim, type DroneSim, type RunKind } from '../../drone/sim';
import { tickUntil } from '../../drone/test-helpers';
import * as B from '../../vm/builder';
import { PRESS_SETTLE_MS, consoleOpensBySelf, controlsFor, keyHintShown, pressTooSoon, snapshotOf, type ClockSpeed, type Controls } from './run-state';

const PROGRAM: B.BlockNode[] = [B.droneTakeOff(), B.droneFly('forward', 50), B.droneLand()];

function ready(kind: RunKind): DroneSim {
  return createDroneSim({ kind, program: kind === 'coded' ? B.program([B.script(B.whenRunStarts(), PROGRAM)]) : undefined });
}
function going(kind: RunKind): DroneSim {
  const sim = ready(kind);
  sim.go();
  return sim;
}
const mode = (m: string) => (sim: DroneSim): boolean => sim.world.drone.mode === m;

/** The columns of the table, each with the runs that stand in it. */
const COLUMNS: Record<string, Array<[string, () => DroneSim]>> = {
  ready: [
    ['a manual run', () => ready('manual')],
    ['a coded run', () => ready('coded')],
  ],
  'running, program flies': [
    ['on the ground at Go', () => going('coded')],
    ['in the spin-up', () => {
      const sim = going('coded');
      sim.step(10);
      return sim;
    }],
    ['flying', () => {
      const sim = going('coded');
      tickUntil(sim, (s) => s.world.command.kind === 'move');
      return sim;
    }],
    ['landing', () => {
      const sim = going('coded');
      tickUntil(sim, mode('landing'));
      return sim;
    }],
    ['on the ground after its program', () => {
      const sim = going('coded');
      tickUntil(sim, (s) => s.programEnded);
      return sim;
    }],
    ['hovering after Stop', () => {
      const sim = going('coded');
      tickUntil(sim, (s) => s.world.command.kind === 'move');
      sim.act('stop');
      return sim;
    }],
  ],
  'running, pilot, drone in the air': [
    ['a manual run taking off', () => {
      const sim = going('manual');
      sim.act('take-off');
      return sim;
    }],
    ['a manual run flying', () => {
      const sim = going('manual');
      sim.act('take-off');
      tickUntil(sim, mode('flying'));
      return sim;
    }],
    ['a manual run landing', () => {
      const sim = going('manual');
      sim.act('take-off');
      tickUntil(sim, mode('flying'));
      sim.act('land');
      return sim;
    }],
    ['a coded run after a takeover', () => {
      const sim = going('coded');
      tickUntil(sim, (s) => s.world.command.kind === 'move');
      sim.setSticks({ ...NO_STICKS, roll: -0.3 });
      return sim;
    }],
  ],
  'running, pilot, drone landed': [
    ['a manual run on the pad', () => going('manual')],
    ['a manual run landed', () => {
      const sim = going('manual');
      sim.act('take-off');
      tickUntil(sim, mode('flying'));
      sim.act('land');
      tickUntil(sim, mode('landed'));
      return sim;
    }],
    ['a coded run landed after a takeover', () => {
      const sim = going('coded');
      tickUntil(sim, (s) => s.world.command.kind === 'move');
      sim.setSticks({ ...NO_STICKS, roll: -0.3 });
      sim.setSticks(NO_STICKS);
      sim.act('land');
      tickUntil(sim, mode('landed'));
      return sim;
    }],
  ],
  finished: [
    ['a manual run', () => {
      const sim = going('manual');
      sim.act('finish');
      return sim;
    }],
    ['a coded run', () => {
      const sim = going('coded');
      sim.step(100);
      sim.act('finish');
      return sim;
    }],
    ['a coded run taken over', () => {
      const sim = going('coded');
      sim.setSticks({ ...NO_STICKS, throttle: 0.5 });
      sim.act('finish');
      return sim;
    }],
  ],
};

/** The controls of every run of a column (with touch, at the speed 4x chosen). */
function column(name: string, touch = true, speed: ClockSpeed = 4): Array<[string, DroneSim, Controls]> {
  return COLUMNS[name].map(([what, make]) => {
    const sim = make();
    return [what, sim, controlsFor(snapshotOf(sim), touch, speed)];
  });
}

test('every run stands in its column', () => {
  for (const [, sim] of column('ready')) assert.equal(sim.status, 'ready');
  for (const [what, sim] of column('running, program flies')) assert.deepEqual([sim.status, sim.control], ['running', 'program'], what);
  for (const [what, sim] of column('running, pilot, drone in the air')) assert.deepEqual([sim.status, sim.control, sim.world.drone.mode !== 'landed'], ['running', 'pilot', true], what);
  for (const [what, sim] of column('running, pilot, drone landed')) assert.deepEqual([sim.status, sim.control, sim.world.drone.mode], ['running', 'pilot', 'landed'], what);
  for (const [, sim] of column('finished')) assert.equal(sim.status, 'finished');
  // the program-flies column holds all four modes of the drone
  assert.deepEqual(new Set(column('running, program flies').map(([, sim]) => sim.world.drone.mode)), new Set(['landed', 'taking-off', 'flying', 'landing']));
});

test('6.3, the run-kind switch: locked while the run runs; enabled before Go and at the end', () => {
  for (const name of Object.keys(COLUMNS)) {
    for (const [what, sim, c] of column(name)) assert.equal(c.kindLocked, sim.status === 'running', `${name}: ${what}`);
  }
});

test('6.3, the primary button: Go, then Finished while the run runs, then New run', () => {
  const expected: Record<string, Controls['primary']> = {
    ready: 'go',
    'running, program flies': 'finished',
    'running, pilot, drone in the air': 'finished',
    'running, pilot, drone landed': 'finished',
    finished: 'new-run',
  };
  for (const [name, primary] of Object.entries(expected)) for (const [what, , c] of column(name)) assert.equal(c.primary, primary, `${name}: ${what}`);
});

test('6.3, Take off: shown in manual before Go and at the end (disabled); hidden while the program flies; the pilot\'s, enabled only on the ground', () => {
  for (const [what, sim, c] of [...column('ready'), ...column('finished')]) assert.deepEqual(c.takeOff, { shown: sim.kind === 'manual', enabled: false }, what);
  for (const [what, , c] of column('running, program flies')) assert.deepEqual(c.takeOff, { shown: false, enabled: false }, what);
  for (const [what, , c] of column('running, pilot, drone in the air')) assert.deepEqual(c.takeOff, { shown: true, enabled: false }, what);
  for (const [what, , c] of column('running, pilot, drone landed')) assert.deepEqual(c.takeOff, { shown: true, enabled: true }, what);
});

test('6.3, Land: while the program flies, enabled while it takes off or flies; the pilot\'s, in the air; never on the ground, before Go or at the end', () => {
  for (const [what, , c] of [...column('ready'), ...column('finished'), ...column('running, pilot, drone landed')]) assert.equal(c.land.enabled, false, what);
  for (const [what, sim, c] of column('running, program flies')) {
    assert.equal(c.land.enabled, sim.world.drone.mode === 'taking-off' || sim.world.drone.mode === 'flying', `${what}: ${sim.world.drone.mode}`);
  }
  for (const [what, , c] of column('running, pilot, drone in the air')) assert.equal(c.land.enabled, true, what);
});

test('6.3, Stop: enabled while the run runs, in every state of the drone', () => {
  for (const name of Object.keys(COLUMNS)) for (const [what, sim, c] of column(name)) assert.equal(c.stop.enabled, sim.status === 'running', `${name}: ${what}`);
});

test('6.3, Restart (−5): only while the run runs and the drone is landed - the program\'s or the pilot\'s', () => {
  for (const name of Object.keys(COLUMNS)) {
    for (const [what, sim, c] of column(name)) assert.equal(c.restart.enabled, sim.status === 'running' && sim.world.drone.mode === 'landed', `${name}: ${what}`);
  }
  // (and the sim agrees: a restart while flying is refused)
  for (const [, sim, c] of column('running, pilot, drone in the air')) assert.equal(c.restart.enabled || sim.act('restart'), false);
});

test('6.3, the speed switch: a coded run\'s, before Go, while its program flies and at the end; hidden and 1x for the pilot', () => {
  for (const speed of DRONE.CODED_SPEEDS) {
    for (const name of ['ready', 'running, program flies', 'finished']) {
      for (const [what, sim] of column(name)) {
        const c = controlsFor(snapshotOf(sim), false, speed);
        if (sim.kind === 'coded' && !(sim.status === 'running' && sim.control === 'pilot')) assert.deepEqual(c.speed, { shown: true, enabled: true, value: speed }, `${name}: ${what}`);
        else assert.deepEqual(c.speed, { shown: false, enabled: false, value: 1 }, `${name}: ${what}`);
      }
    }
    for (const name of ['running, pilot, drone in the air', 'running, pilot, drone landed']) {
      for (const [what, sim] of column(name)) assert.deepEqual(controlsFor(snapshotOf(sim), true, speed).speed, { shown: false, enabled: false, value: 1 }, `${name}: ${what}`);
    }
  }
});

test('6.3, the pads: on a touch screen only; a manual run\'s before Go and at the end (disabled); the pilot\'s while the run runs (enabled)', () => {
  for (const [what, sim, c] of [...column('ready'), ...column('finished')]) assert.deepEqual(c.pads, { shown: sim.kind === 'manual', enabled: false }, what);
  for (const [what, , c] of column('running, program flies')) assert.deepEqual(c.pads, { shown: false, enabled: false }, what);
  for (const name of ['running, pilot, drone in the air', 'running, pilot, drone landed']) {
    for (const [what, , c] of column(name)) assert.deepEqual(c.pads, { shown: true, enabled: true }, what);
  }
  // no touch, no pads
  for (const name of Object.keys(COLUMNS)) for (const [what, , c] of column(name, false)) assert.deepEqual(c.pads, { shown: false, enabled: false }, `${name}: ${what}`);
});

test('6.3, the flight keys: "go first" before Go, live while the run runs (a takeover while the program flies), off at the end', () => {
  for (const [what, , c] of column('ready')) assert.equal(c.keys, 'go-first', what);
  for (const name of ['running, program flies', 'running, pilot, drone in the air', 'running, pilot, drone landed']) for (const [what, , c] of column(name)) assert.equal(c.keys, 'live', what);
  for (const [what, , c] of column('finished')) assert.equal(c.keys, 'off', what);
});

test('the snapshot says what the sim says', () => {
  const sim = going('coded');
  tickUntil(sim, (s) => s.world.command.kind === 'move');
  sim.step(37);
  const s = snapshotOf(sim);
  assert.deepEqual(
    [s.status, s.kind, s.control, s.doubled, s.time, s.timeLeft, s.mode, s.programRunning, s.programEnded, s.programStopped, s.restarts, s.endReason, s.endText],
    [sim.status, sim.kind, sim.control, sim.doubled, sim.time, sim.timeLeft, sim.world.drone.mode, sim.programRunning, sim.programEnded, sim.programStopped, sim.restarts, sim.endReason, sim.endText],
  );
  assert.equal(s.height, heightOf(sim.world.drone));
  assert.equal(s.onGround, false);
  assert.deepEqual(s.score, sim.score());
  assert.deepEqual(s.windowLooks, sim.windowLooks());
  assert.deepEqual([s.field.where, s.field.x, s.field.y, s.field.height], ['air', sim.world.drone.x, sim.world.drone.y, s.height]);
  assert.equal(snapshotOf(going('manual')).onGround, true);
  // the windows of the field are the referee's, by its lines: forward through window 1
  const through = createDroneSim({ kind: 'coded', program: B.program([B.script(B.whenRunStarts(), [B.droneTakeOff(), B.droneFly('forward', 200)])]) });
  through.go();
  tickUntil(through, (t) => t.programEnded);
  assert.deepEqual(snapshotOf(through).field.windows, [1]);
  assert.deepEqual(snapshotOf(through).windowLooks, ['scored', 'idle', 'idle', 'idle']);
});

// =============================================================================================
// What the screen decides beside the table (review C): a second press too soon, the console, the key hint
// =============================================================================================

test('a press within PRESS_SETTLE_MS of the face\'s change (or of the last Restart) is the second half of a double click: let go', () => {
  assert.equal(PRESS_SETTLE_MS, 500);
  // never changed, never pressed: every press counts
  assert.equal(pressTooSoon(0, null), false);
  assert.equal(pressTooSoon(123456, null), false);
  // a double click (about 100 to 250 ms apart) and a quick double tap are let go; a deliberate second press is not
  for (const gap of [0, 1, 100, 150, 250, 499.9]) assert.equal(pressTooSoon(10000 + gap, 10000), true, `${gap} ms`);
  for (const gap of [500, 501, 900, 5000]) assert.equal(pressTooSoon(10000 + gap, 10000), false, `${gap} ms`);
});

test('the console opens by itself at the first problem of a run, not again with each problem after it, never without one', () => {
  assert.equal(consoleOpensBySelf(false, 1), true, 'the first error of a run');
  assert.equal(consoleOpensBySelf(false, 3), true, 'three at once, where there were none');
  assert.equal(consoleOpensBySelf(true, 2), false, 'a second error: the student may have closed it again');
  assert.equal(consoleOpensBySelf(false, 0), false, 'no error');
  assert.equal(consoleOpensBySelf(true, 0), false, 'the errors cleared');
});

test('the key hint: shown with a mouse or a pen, and on a device without a touch screen; hidden on a touch screen alone', () => {
  // [fine pointer, coarse pointer] -> shown
  const table: Array<[boolean, boolean, boolean]> = [
    [true, true, true], // a laptop with a touch screen, a tablet with a pen
    [false, true, false], // a phone, a tablet: touch alone
    [true, false, true], // a computer with a mouse
    [false, false, true], // the browser cannot tell (no pointer reported): the keys may still be there
  ];
  for (const [fine, coarse, shown] of table) assert.equal(keyHintShown(fine, coarse), shown, `fine ${fine}, coarse ${coarse}`);
});
