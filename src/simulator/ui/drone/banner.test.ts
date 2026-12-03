/**
 * The banner of the Drone simulator (./banner.ts, design 6.7): ONE sentence, first match wins -
 * a note of the screen, then a sentence of the referee, then what is going on - tried in every
 * state of real runs (../../drone/sim.ts): before Go, a manual run on the pad, in the air and on the
 * ground, a coded run while its program flies, after it ended by itself and after the pilot stopped
 * it - hovering, landing and on the ground -, after a takeover, and at the end.
 *
 * Run with:  npm run test:sim
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NO_STICKS } from '../../drone/flight';
import { DRONE } from '../../drone/numbers';
import { REFEREE_WORDS } from '../../drone/referee';
import { createDroneSim, type DroneSim } from '../../drone/sim';
import { tickUntil } from '../../drone/test-helpers';
import * as B from '../../vm/builder';
import { NOTE_SECONDS, SAY_SECONDS, bannerSentence, showFor, stillShown } from './banner';
import { snapshotOf } from './run-state';
import { DRONE_WORDS } from './words';

const W = DRONE_WORDS.banner;

/** The banner of a run as it is now (no note, no sentence of the referee shown). */
const bannerOf = (sim: DroneSim, touch = false, note: string | null = null, say: string | null = null): string =>
  bannerSentence({ snapshot: snapshotOf(sim), touch, note, say });

/** A coded run of one script under "when the run starts" (and more scripts, each a list of blocks). */
function coded(...scripts: B.BlockNode[][]): DroneSim {
  const sim = createDroneSim({ kind: 'coded', program: B.program(scripts.map((blocks) => B.script(B.whenRunStarts(), blocks))) });
  sim.go();
  return sim;
}
/** A manual run after Go. */
function manual(): DroneSim {
  const sim = createDroneSim({ kind: 'manual' });
  sim.go();
  return sim;
}
const mode = (m: string) => (sim: DroneSim): boolean => sim.world.drone.mode === m;

test('the times: a note and a sentence of the referee are shown for 4 s of the page\'s clock (ms), then no more', () => {
  assert.deepEqual([NOTE_SECONDS, SAY_SECONDS], [4, 4]);
  const timed = showFor('Press Go first: the clock starts at Go.', NOTE_SECONDS, 1000);
  assert.deepEqual(timed, { text: 'Press Go first: the clock starts at Go.', until: 5000 });
  assert.equal(stillShown(timed, 1000), timed.text);
  assert.equal(stillShown(timed, 4999.9), timed.text);
  assert.equal(stillShown(timed, 5000), null);
  assert.equal(stillShown(null, 0), null);
});

test('first match wins: a note of the screen before the referee\'s sentence, the referee\'s sentence before the state', () => {
  const sim = manual();
  const say = REFEREE_WORDS.go('manual');
  assert.equal(bannerOf(sim, false, DRONE_WORDS.notes.goFirst, say), DRONE_WORDS.notes.goFirst);
  assert.equal(bannerOf(sim, false, null, say), say);
  assert.equal(bannerOf(sim), W.onPad);
  // in every state, also before Go and after the end
  const ready = createDroneSim({ kind: 'coded' });
  assert.equal(bannerOf(ready, false, 'A note.', 'A sentence.'), 'A note.');
  assert.equal(bannerOf(ready, false, null, 'A sentence.'), 'A sentence.');
  sim.act('finish');
  assert.equal(bannerOf(sim, true, null, 'A sentence.'), 'A sentence.');
});

test('before Go: the manual run says how to start with the keys or the sticks, the coded run that the blocks fly', () => {
  assert.equal(bannerOf(createDroneSim({ kind: 'manual' })), W.readyManual);
  assert.equal(bannerOf(createDroneSim({ kind: 'manual' }), true), W.readyManualTouch);
  assert.equal(bannerOf(createDroneSim({ kind: 'coded' })), W.readyCoded);
  assert.equal(bannerOf(createDroneSim({ kind: 'coded' }), true), W.readyCoded);
});

test('a manual run: on the pad before the take-off, in the air, on the ground elsewhere - and back on the pad after a take-off', () => {
  const sim = manual();
  assert.equal(bannerOf(sim), W.onPad);
  assert.equal(bannerOf(sim, true), W.onPadTouch);
  assert.ok(sim.act('take-off'));
  // the spin-up: the motors run, it is the flight already
  sim.step(1);
  assert.equal(sim.world.drone.mode, 'taking-off');
  assert.equal(bannerOf(sim), W.flying);
  tickUntil(sim, mode('flying'));
  assert.equal(bannerOf(sim), W.flying);
  assert.equal(bannerOf(sim, true), W.flyingTouch);
  // forward 1 s, then land: on the floor in front of the start pad
  sim.setSticks({ ...NO_STICKS, pitch: 1 });
  sim.step(100);
  sim.setSticks(NO_STICKS);
  sim.step(100);
  assert.ok(sim.act('land'));
  assert.equal(bannerOf(sim), W.flying, 'landing: still the pilot\'s flight');
  tickUntil(sim, mode('landed'));
  assert.equal(snapshotOf(sim).field.where, 'floor');
  assert.equal(bannerOf(sim), W.onGround);
  assert.equal(bannerOf(sim, true), W.onGround);
  // a restart: on the start pad again, but the take-off has scored - "take off again"
  assert.ok(sim.act('restart'));
  assert.equal(snapshotOf(sim).field.where, 'start-pad');
  assert.equal(bannerOf(sim), W.onGround);
});

test('a manual run restarted before any take-off is still on the pad before its take-off', () => {
  const sim = manual();
  assert.ok(sim.act('restart'));
  assert.equal(bannerOf(sim), W.onPad);
});

test('a coded run while its program runs: "Your program flies the drone", on the ground and in the air', () => {
  const sim = coded([B.droneTakeOff(), B.droneFly('forward', 50), B.droneLand()]);
  assert.equal(bannerOf(sim), W.programFlies);
  tickUntil(sim, mode('flying'));
  assert.equal(bannerOf(sim), W.programFlies);
  tickUntil(sim, mode('landing'));
  assert.equal(bannerOf(sim), W.programFlies);
  tickUntil(sim, mode('landed'));
  // (the land block ends at the next tick, and with it the program)
  assert.equal(tickUntil(sim, (s) => s.programEnded, 0.05) <= 2, true);
  assert.equal(bannerOf(sim), W.programEndedGround);
});

test('a coded run after its program ended by itself: the drone hovers, lands, or stands on the ground', () => {
  const hovering = coded([B.droneTakeOff()]);
  tickUntil(hovering, (s) => s.programEnded);
  assert.equal(hovering.world.drone.mode, 'flying');
  assert.equal(bannerOf(hovering), W.programEndedFlying);
  // "stop all" in a second script while the first one's land block is landing: the landing goes on
  const landing = coded([B.droneTakeOff(), B.droneLand()], [B.wait(4), B.stop('all')]);
  tickUntil(landing, (s) => s.programEnded);
  assert.equal(landing.world.drone.mode, 'landing');
  assert.equal(bannerOf(landing), W.programEndedLanding);
  tickUntil(landing, mode('landed'));
  assert.equal(bannerOf(landing), W.programEndedGround);
});

test('a coded run stopped by the pilot: Stop in the air (hovers), Stop while landing, Stop on the ground; Land', () => {
  const program: B.BlockNode[] = [B.droneTakeOff(), B.droneFly('forward', 100), B.droneLand()];
  // Stop in the air: the referee's sentence first, then "Stopped ... hovers"
  const air = coded(program);
  tickUntil(air, (s) => s.world.command.kind === 'move');
  air.drainEvents();
  assert.ok(air.act('stop'));
  const said = air.drainEvents().map((e) => (e.type === 'say' ? e.text : ''));
  assert.deepEqual(said, [REFEREE_WORDS.pilotStop]);
  assert.equal(bannerOf(air, false, null, said[0]), REFEREE_WORDS.pilotStop);
  assert.equal(bannerOf(air), W.stopped);
  // ... then Land: it lands, then it stands
  assert.ok(air.act('land'));
  assert.equal(bannerOf(air), W.stoppedLanding);
  tickUntil(air, mode('landed'));
  assert.equal(bannerOf(air), W.stoppedGround);
  // Stop while the program's land block lands: the landing goes on
  const landing = coded(program);
  tickUntil(landing, mode('landing'));
  assert.ok(landing.act('stop'));
  assert.equal(bannerOf(landing), W.stoppedLanding);
  tickUntil(landing, mode('landed'));
  assert.equal(bannerOf(landing), W.stoppedGround);
  // Stop on the ground before the take-off (the safety stop): it stays there
  const ground = createDroneSim({ kind: 'coded', program: B.program([B.script(B.whenRunStarts(), [B.wait(1), ...program])]) });
  ground.go();
  ground.step(10);
  assert.ok(ground.act('stop'));
  assert.equal(ground.world.drone.mode, 'landed');
  assert.equal(bannerOf(ground), W.stoppedGround);
  // Land pressed while the program flies
  const land = coded(program);
  tickUntil(land, (s) => s.world.command.kind === 'move');
  assert.ok(land.act('land'));
  assert.equal(bannerOf(land), W.stoppedLanding);
  // ("hovers" only while the drone hovers)
  for (const text of [W.stoppedLanding, W.stoppedGround, W.programEndedLanding, W.programEndedGround]) assert.doesNotMatch(text, /hovers/);
});

test('a coded run after a takeover: the pilot\'s words (in the air, then on the ground)', () => {
  const sim = coded([B.droneTakeOff(), B.droneFly('forward', 100)]);
  tickUntil(sim, (s) => s.world.command.kind === 'move');
  sim.setSticks({ ...NO_STICKS, yaw: 0.5 });
  assert.equal(sim.control, 'pilot');
  assert.equal(bannerOf(sim), W.flying);
  assert.equal(bannerOf(sim, true), W.flyingTouch);
  sim.setSticks(NO_STICKS);
  assert.ok(sim.act('land'));
  tickUntil(sim, mode('landed'));
  assert.equal(bannerOf(sim), W.onGround);
});

test('the end: the referee\'s end sentence, then the score - doubled in a coded run nobody steered', () => {
  // take off, 140 cm to the right, land: on the helipad, 30 points, doubled to 60
  const helipad = coded([B.droneTakeOff(), B.droneFly('right', 140), B.droneLand()]);
  tickUntil(helipad, (s) => s.status === 'finished');
  assert.equal(helipad.endReason, 'landed');
  const total = helipad.score().total;
  assert.equal(total, 2 * (DRONE.POINTS.takeOff + DRONE.POINTS.landing));
  assert.ok(helipad.endText?.startsWith('Landed on the helipad at '));
  assert.ok(helipad.endText?.endsWith(REFEREE_WORDS.doubledTotal(total / 2, total)));
  assert.equal(bannerOf(helipad), `${helipad.endText} ${W.runOver(total, true, total / 2)}`);
  assert.equal(bannerOf(helipad), `${helipad.endText} Score: 60 points (30 doubled). Press New run to fly again.`);
  // a manual run ended with Finished
  const sim = manual();
  sim.step(150);
  assert.ok(sim.act('finish'));
  assert.equal(sim.endText, REFEREE_WORDS.endFinished(sim.time));
  assert.equal(bannerOf(sim), `${REFEREE_WORDS.endFinished(sim.time)} Score: 0 points. Press New run to fly again.`);
  assert.equal(bannerOf(sim, true), bannerOf(sim));
  // the time is up
  const late = manual();
  late.step(DRONE.RUN_SECONDS / DRONE.DT);
  assert.equal(late.endReason, 'time');
  assert.equal(bannerOf(late), `${REFEREE_WORDS.endTime} Score: 0 points. Press New run to fly again.`);
});
