/**
 * One run of the Drone simulator (./sim.ts, design 4.2 and 4.7): the order of a tick, manual and
 * coded runs, the takeover (any stick, a take-off by the team), the pilot's Land, Stop, Restart and
 * Finished, refused actions, the three ends, "the program has ended", and the console lines.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import type { ProgramJson } from '../core/types';
import * as B from '../vm/builder';
import { NO_STICKS, heightOf } from './flight';
import { IO_WORDS } from './io';
import { DRONE } from './numbers';
import { REFEREE_WORDS, clock } from './referee';
import { createDroneSim, type DroneEvent, type DroneSim } from './sim';
import { tickUntil, waypointPilot } from './test-helpers';

const DT = DRONE.DT;

/** A program of one script under "when the run starts". */
const prog = (...blocks: B.BlockNode[]): ProgramJson => B.program([B.script(B.whenRunStarts(), blocks)]);

function coded(program: ProgramJson): DroneSim {
  const sim = createDroneSim({ kind: 'coded', program });
  sim.go();
  return sim;
}

function manual(): DroneSim {
  const sim = createDroneSim({ kind: 'manual' });
  sim.go();
  return sim;
}

/** What the referee said (the 'say' events) since the last drain. */
const said = (sim: DroneSim): string[] => sim.drainEvents().flatMap((e) => (e.type === 'say' ? [e.text] : []));

/** A coded run that has taken off and is flying a long fly block (forward 200 cm). */
function codedInTheAir(): DroneSim {
  const sim = coded(prog(B.droneTakeOff(), B.droneFly('forward', 200), B.droneLand()));
  tickUntil(sim, (s) => s.world.command.kind === 'move', 5);
  sim.step(50);
  sim.drainEvents();
  return sim;
}

describe('a tick', () => {
  test('a block\'s command moves the drone in the same tick: the take-off of the first block has begun after the first tick, a fly block\'s drone is already moving in the tick it begins', () => {
    const sim = coded(prog(B.droneTakeOff(), B.droneFly('forward', 50)));
    assert.equal(sim.world.drone.mode, 'landed', 'nothing before the first tick');
    sim.step(1);
    assert.equal(sim.world.tick, 1);
    assert.equal(sim.world.drone.mode, 'taking-off');
    assert.ok(Math.abs(sim.world.drone.modeTime - DT) < 1e-12, 'it spun up during that tick');
    tickUntil(sim, (s) => s.world.command.kind === 'move', 5);
    assert.ok(sim.world.drone.vy > 0, 'moving already');
    // the take-off block's wait ended the tick after its command was done (2.99 s): the fly began at 3.00 s
    assert.equal(sim.world.tick, 300);
  });

  test('the referee watches after the clock has counted the tick: the take-off is scored at 0.62 s, the tick in which the drone rose 1 cm', () => {
    const sim = coded(prog(B.droneTakeOff()));
    sim.step(61);
    assert.deepEqual(said(sim), [REFEREE_WORDS.go('coded')]);
    sim.step(1);
    const events = sim.drainEvents();
    assert.deepEqual(events, [{ type: 'say', time: 62 * DT, text: REFEREE_WORDS.takeOff(62 * DT) }]);
    const line = sim.score().lines.find((l) => l.id === 'take-off');
    assert.equal(line?.time, 62 * DT);
    assert.ok(heightOf(sim.world.drone) >= 1);
  });
});

describe('manual and coded runs', () => {
  test('a manual run: Go starts the clock, T takes off, the sticks fly (60 % forward: 60 cm/s), released they hold; nothing is doubled (150 at most)', () => {
    const sim = createDroneSim({ kind: 'manual' });
    assert.deepEqual([sim.status, sim.kind, sim.control, sim.time, sim.timeLeft, sim.doubled], ['ready', 'manual', 'pilot', 0, 180, false]);
    sim.go();
    assert.equal(sim.status, 'running');
    assert.deepEqual(said(sim), [REFEREE_WORDS.go('manual')]);
    assert.ok(sim.act('take-off'));
    tickUntil(sim, (s) => s.world.drone.mode === 'flying', 5);
    const y = sim.world.drone.y;
    sim.setSticks({ ...NO_STICKS, pitch: DRONE.KEY_SHARE });
    sim.step(100);
    assert.ok(Math.abs(sim.world.drone.vy - 60) < 1e-9);
    assert.ok(sim.world.drone.y - y > 40);
    sim.setSticks(NO_STICKS);
    sim.step(100);
    assert.equal(sim.world.drone.vy, 0);
    assert.deepEqual([sim.control, sim.doubled, sim.score().max, sim.programRunning, sim.programEnded], ['pilot', false, 150, false, false]);
    assert.equal(sim.activeBlockIds().length, 0);
    assert.ok(Math.abs(sim.timeLeft - (180 - sim.time)) < 1e-9);
  });

  test('a coded run: Go starts the program, which flies the drone; doubled while nobody steers (300 at most); the blocks running are highlighted', () => {
    const takeOff = B.withId(B.droneTakeOff(), 'up');
    const sim = coded(prog(takeOff, B.droneFly('right', 140), B.droneLand()));
    assert.deepEqual(said(sim), [REFEREE_WORDS.go('coded')]);
    assert.deepEqual([sim.control, sim.doubled, sim.programRunning, sim.score().max], ['program', true, true, 300]);
    sim.step(10);
    assert.deepEqual(sim.activeBlockIds(), ['up']);
    tickUntil(sim, (s) => s.status === 'finished', 20);
    assert.equal(sim.endReason, 'landed');
    assert.equal(sim.score().total, 60);
  });

  test('windowLooks: what the screen draws of the windows while the run goes on - window 1 amber while the drone flies through it, then green', () => {
    const sim = coded(prog(B.droneTakeOff(), B.droneFly('forward', 200)));
    assert.deepEqual(sim.windowLooks(), ['idle', 'idle', 'idle', 'idle']);
    tickUntil(sim, (s) => s.windowLooks()[0] === 'inside', 10);
    assert.ok(sim.world.drone.y > 237.75 && sim.world.drone.y < 262.25, 'in the frame');
    tickUntil(sim, (s) => s.windowLooks()[0] !== 'inside', 10);
    assert.deepEqual(sim.windowLooks(), ['scored', 'idle', 'idle', 'idle']);
    assert.equal(sim.time.toFixed(2), '6.36');
  });

  test('a coded run plays only the program it was given: a run without a program, or with no script under a hat, has nothing to run', () => {
    const empty = coded({});
    empty.step(1);
    assert.deepEqual(said(empty), [REFEREE_WORDS.go('coded'), REFEREE_WORDS.programEnded]);
    assert.ok(!empty.programRunning && empty.programEnded);
    const loose = coded(B.program([]));
    loose.step(1);
    assert.ok(loose.programEnded);
  });
});

describe('the takeover', () => {
  test('any stick that is not 0 in a coded run is a takeover - throttle, turn, forward or sideways, a key\'s 60 % as a touch pad\'s 1 %: the program stops, the pilot flies, the run is not doubled', () => {
    for (const axis of ['throttle', 'yaw', 'pitch', 'roll'] as const) {
      for (const value of [DRONE.KEY_SHARE, -0.01]) {
        const sim = codedInTheAir();
        const time = sim.time;
        sim.setSticks({ ...NO_STICKS, [axis]: value });
        assert.deepEqual(said(sim), [REFEREE_WORDS.takeover(time)], `${axis} ${value}`);
        assert.deepEqual([sim.control, sim.doubled, sim.programRunning, sim.programStopped], ['pilot', false, false, false]);
        assert.equal(sim.score().max, 150);
        assert.equal(sim.score().lines.find((l) => l.id === 'doubled')?.detail, `Not doubled: the drone was flown by hand at ${clock(time)}.`);
        // the pilot flies from now on
        sim.step(50);
        if (axis === 'throttle') assert.ok(sim.world.drone.vz !== 0);
      }
    }
  });

  test('released sticks (all 0) are no takeover; nor are sticks before Go or after the end', () => {
    const sim = codedInTheAir();
    sim.setSticks(NO_STICKS);
    sim.setSticks({ throttle: 0, yaw: -0, pitch: 0, roll: 0 });
    assert.deepEqual([sim.control, sim.doubled], ['program', true]);
    const ready = createDroneSim({ kind: 'coded', program: prog(B.droneTakeOff()) });
    ready.setSticks({ ...NO_STICKS, pitch: 1 });
    assert.equal(ready.world.sticks, NO_STICKS);
    ready.go();
    assert.deepEqual([ready.control, ready.doubled], ['program', true]);
    assert.ok(ready.act('finish'));
    ready.setSticks({ ...NO_STICKS, pitch: 1 });
    assert.ok(ready.doubled);
  });

  test('T while the drone is on the ground is a take-off by the team: a takeover, then the take-off', () => {
    const sim = coded(prog(B.wait(5), B.droneTakeOff()));
    sim.step(100);
    said(sim);
    assert.ok(sim.act('take-off'));
    assert.deepEqual(said(sim), [REFEREE_WORDS.takeover(1)]);
    assert.deepEqual([sim.control, sim.doubled, sim.programRunning, sim.world.drone.mode], ['pilot', false, false, 'taking-off']);
  });

  test('T while the program flies the drone is refused: nothing happens, nothing is said, the program goes on and the run stays doubled', () => {
    const sim = codedInTheAir();
    const command = sim.world.command;
    assert.equal(sim.act('take-off'), false);
    assert.deepEqual(sim.drainEvents(), []);
    assert.deepEqual([sim.control, sim.doubled, sim.programRunning], ['program', true, true]);
    assert.equal(sim.world.command, command);
  });

  test('a takeover is for good: after it a restart does not start the program again, and T on the ground just takes off', () => {
    const sim = coded(prog(B.droneTakeOff(), B.droneFly('forward', 40), B.droneLand()));
    tickUntil(sim, (s) => s.world.command.kind === 'move', 5);
    sim.setSticks({ ...NO_STICKS, throttle: -1 });
    tickUntil(sim, (s) => s.world.drone.z <= 2.5 + 1e-9, 5);
    assert.ok(sim.act('land'));
    tickUntil(sim, (s) => s.world.drone.mode === 'landed', 5);
    said(sim);
    assert.ok(sim.act('restart'));
    assert.deepEqual(said(sim), [REFEREE_WORDS.restart(1)]);
    assert.deepEqual([sim.control, sim.programRunning, sim.doubled], ['pilot', false, false]);
    assert.ok(sim.act('take-off'));
    assert.deepEqual(said(sim), []);
  });
});

describe('Land, Stop, Restart and Finished', () => {
  test('Land in a coded run stops the program and lands the drone; the run stays doubled; L on a landed drone is refused, silently, and the program goes on', () => {
    const sim = codedInTheAir();
    assert.ok(sim.act('land'));
    assert.deepEqual(said(sim), [REFEREE_WORDS.pilotLand]);
    assert.deepEqual([sim.programStopped, sim.programRunning, sim.world.drone.mode, sim.doubled, sim.control], [true, false, 'landing', true, 'program']);
    tickUntil(sim, (s) => s.world.drone.mode === 'landed', 5);
    assert.equal(sim.act('land'), false);
    sim.step(200);
    assert.deepEqual(said(sim), [REFEREE_WORDS.landedFloor], 'and no "program has ended": the pilot stopped it');
    assert.ok(!sim.programEnded);
    assert.ok(sim.doubled);
    // a restart starts the program stopped by Land again, from its first block
    assert.ok(sim.act('restart'));
    assert.deepEqual([sim.programRunning, sim.programStopped, sim.control, sim.doubled], [true, false, 'program', true]);
    sim.step(1);
    assert.equal(sim.world.drone.mode, 'taking-off');
    const waiting = coded(prog(B.wait(5), B.droneTakeOff()));
    waiting.step(10);
    said(waiting);
    assert.equal(waiting.act('land'), false);
    assert.deepEqual(waiting.drainEvents(), []);
    assert.ok(waiting.programRunning);
    tickUntil(waiting, (s) => s.world.drone.mode === 'taking-off', 6);
  });

  test('Stop in a coded run stops the program; the drone brakes and hovers where it is; the run goes on and stays doubled - a take-off or a landing under way goes on', () => {
    const sim = codedInTheAir();
    assert.ok(sim.act('stop'));
    assert.deepEqual(said(sim), [REFEREE_WORDS.pilotStop]);
    assert.deepEqual(sim.world.command, { kind: 'hold', target: null });
    sim.step(100);
    const at = [sim.world.drone.x, sim.world.drone.y, sim.world.drone.z];
    sim.step(300);
    assert.deepEqual([sim.world.drone.x, sim.world.drone.y, sim.world.drone.z], at, 'it hovers');
    assert.deepEqual([sim.status, sim.doubled, sim.programStopped, sim.programEnded], ['running', true, true, false]);
    // during the take-off
    const rising = coded(prog(B.droneTakeOff(), B.droneFly('up', 50)));
    rising.step(100);
    assert.ok(rising.act('stop'));
    tickUntil(rising, (s) => s.world.drone.mode === 'flying', 5);
    rising.step(200);
    assert.ok(Math.abs(heightOf(rising.world.drone) - 80) < 1, 'the take-off ended at its height, the fly never began');
  });

  test('Stop in a manual run releases the sticks; it never ends a run', () => {
    const sim = manual();
    sim.act('take-off');
    tickUntil(sim, (s) => s.world.drone.mode === 'flying', 5);
    sim.setSticks({ ...NO_STICKS, roll: 1 });
    sim.step(20);
    assert.ok(sim.act('stop'));
    assert.equal(sim.world.sticks, NO_STICKS);
    sim.step(100);
    assert.equal(sim.world.drone.vx, 0);
    assert.equal(sim.status, 'running');
    said(sim);
  });

  test('Restart is refused while the drone flies; on the ground the drone goes back to the start pad (-5), the clock goes on, fallen balls stay, and a coded program starts again from its first block', () => {
    const sim = coded(prog(B.droneTakeOff(), B.droneFly('forward', 40), B.droneLand()));
    tickUntil(sim, (s) => s.world.drone.mode === 'flying', 5);
    assert.equal(sim.act('restart'), false);
    tickUntil(sim, (s) => s.programEnded, 10);
    sim.world.balls[1].fallen = true;
    sim.world.balls[2].wash = 0.2;
    const time = sim.time;
    said(sim);
    assert.ok(sim.act('restart'));
    assert.deepEqual(said(sim), [REFEREE_WORDS.restart(1)]);
    const d = sim.world.drone;
    assert.deepEqual([d.x, d.y, d.z, d.yaw, d.mode, d.restOn, d.vx, d.vy, d.vz], [110, 100, 2.5, 0, 'landed', 'floor', 0, 0, 0]);
    assert.equal(sim.time, time, 'the clock keeps running from where it was');
    assert.deepEqual([sim.restarts, sim.programRunning, sim.programStopped, sim.programEnded, sim.control], [1, true, false, false, 'program']);
    assert.ok(sim.world.balls[1].fallen, 'a fallen ball stays down');
    assert.equal(sim.world.balls[2].wash, 0, 'the air timer of every ball starts again');
    assert.equal(sim.world.speed, DRONE.MOVE_SPEED);
    sim.step(1);
    assert.equal(sim.world.drone.mode, 'taking-off', 'the program from its first block');
    tickUntil(sim, (s) => s.programEnded, 10);
    assert.deepEqual(said(sim), [REFEREE_WORDS.landedFloor, REFEREE_WORDS.programEnded], 'no second take-off points');
    assert.equal(sim.score().total, (10 - 5) * 2);
  });

  test('Finished ends the run at once: the drone stays where it is; the score and the end sentence are final', () => {
    const sim = codedInTheAir();
    const at = { ...sim.world.drone };
    assert.ok(sim.act('finish'));
    assert.deepEqual([sim.status, sim.endReason, sim.programRunning], ['finished', 'finished', false]);
    const end = REFEREE_WORDS.endFinished(sim.time);
    assert.equal(sim.endText, `${end} ${REFEREE_WORDS.doubledTotal(10, 20)}`);
    assert.deepEqual(said(sim), [end, REFEREE_WORDS.doubledTotal(10, 20)]);
    sim.step(100);
    assert.deepEqual(sim.world.drone, at, 'nothing moves any more');
    for (const action of ['take-off', 'land', 'stop', 'restart', 'finish'] as const) assert.equal(sim.act(action), false, action);
    assert.equal(sim.score().time, 180);
  });
});

describe('the end of a run', () => {
  test('a landing on the helipad ends the run in its tick: endReason "landed", the time of the landing', () => {
    const sim = coded(prog(B.droneTakeOff(), B.droneFly('right', 140), B.droneLand()));
    tickUntil(sim, (s) => s.status === 'finished', 20);
    const time = sim.score().time;
    assert.equal(time, sim.time);
    assert.equal(sim.time.toFixed(2), '8.80');
    assert.equal(sim.endText, `${REFEREE_WORDS.landedHelipad(sim.time)} ${REFEREE_WORDS.doubledTotal(30, 60)}`);
    const events: DroneEvent[] = sim.drainEvents();
    assert.deepEqual(
      events.filter((e) => e.type === 'say').map((e) => e.text),
      [REFEREE_WORDS.go('coded'), REFEREE_WORDS.takeOff(0.62), REFEREE_WORDS.landedHelipad(sim.time), REFEREE_WORDS.doubledTotal(30, 60)],
      'the landing sentence once: it is the end sentence',
    );
  });

  test('the time runs out at exactly 180.00 s (18,000 ticks), even in the air: endReason "time", no landing, the drone stays where it is', () => {
    const sim = manual();
    sim.act('take-off');
    sim.step(20000);
    assert.equal(sim.world.tick, 18000);
    assert.equal(sim.time, 180);
    assert.equal(sim.timeLeft, 0);
    assert.deepEqual([sim.status, sim.endReason], ['finished', 'time']);
    assert.equal(sim.world.drone.mode, 'flying');
    assert.equal(sim.endText, REFEREE_WORDS.endTime);
    assert.equal(sim.score().time, 180);
    assert.equal(sim.score().total, 10);
  });

  test('the program ending does not end the run: "Your program has ended" is said once per start of the program, and the run goes on until the time is up', () => {
    const sim = coded(prog(B.droneTakeOff(), B.droneLand()));
    tickUntil(sim, (s) => s.programEnded, 10);
    assert.deepEqual(said(sim), [REFEREE_WORDS.go('coded'), REFEREE_WORDS.takeOff(0.62), REFEREE_WORDS.landedFloor, REFEREE_WORDS.programEnded]);
    sim.step(1000);
    assert.deepEqual(said(sim), []);
    assert.deepEqual([sim.status, sim.programEnded, sim.programRunning], ['running', true, false]);
    sim.act('restart');
    tickUntil(sim, (s) => s.programEnded, 10);
    assert.deepEqual(said(sim), [REFEREE_WORDS.restart(1), REFEREE_WORDS.landedFloor, REFEREE_WORDS.programEnded]);
    sim.step(20000);
    assert.equal(sim.endReason, 'time');
    assert.equal(sim.endText, `${REFEREE_WORDS.endTime} ${REFEREE_WORDS.doubledTotal(5, 10)}`);
  });
});

describe('what the console gets', () => {
  test('the interpreter\'s warnings reach the events with their block id (a gripper block on the drone), the drone\'s sentences without one; bumps are grey "event" lines', () => {
    // (right 43.25 cm: in front of the middle of the right side of window 1, then forward into it)
    const sim = coded(prog(B.withId(B.gripper('close'), 'claw'), B.droneTakeOff(), B.droneFly('right', 43.25), B.droneFly('forward', 160)));
    tickUntil(sim, (s) => s.programEnded, 15);
    const logs = sim.drainEvents().flatMap((e) => (e.type === 'log' ? [e] : []));
    assert.deepEqual(logs[0], { type: 'log', time: 0, level: 'warn', text: 'This robot has no gripper fitted, so this block does nothing.', blockId: 'claw' });
    assert.ok(logs.some((e) => e.level === 'event' && e.text === REFEREE_WORDS.bump('the frame of window 1') && e.blockId === undefined));
    assert.ok(logs.some((e) => e.level === 'warn' && e.text === IO_WORDS.gaveUp));
  });

  test('a block done at once costs one tick: a fly on the ground is skipped (its sentence at 0:00.0) and the take-off below it begins in the second tick', () => {
    const sim = coded(prog(B.droneFly('forward', 50), B.droneTakeOff()));
    sim.step(1);
    assert.equal(sim.world.drone.mode, 'landed');
    assert.deepEqual(
      sim.drainEvents().filter((e) => e.type === 'log'),
      [{ type: 'log', time: 0, level: 'warn', text: IO_WORDS.onGround }],
    );
    sim.step(1);
    assert.equal(sim.world.drone.mode, 'taking-off');
  });

  test('nothing happens before Go: no tick, no action; Go twice is one Go; drainEvents gives each event once, oldest first', () => {
    const sim = createDroneSim({ kind: 'manual' });
    sim.step(100);
    assert.equal(sim.world.tick, 0);
    for (const action of ['take-off', 'land', 'stop', 'restart', 'finish'] as const) assert.equal(sim.act(action), false, action);
    assert.deepEqual(sim.drainEvents(), []);
    sim.go();
    sim.go();
    assert.deepEqual(sim.drainEvents(), [{ type: 'say', time: 0, text: REFEREE_WORDS.go('manual') }]);
    assert.deepEqual(sim.drainEvents(), []);
  });

  test('two runs with the same inputs are the same, event for event (a manual run flown by the waypoint pilot)', () => {
    const fly = (): string => {
      const sim = manual();
      const pilot = waypointPilot([{ action: 'take-off' }, { to: { x: 110, y: 300, height: 60 } }, { to: { x: 300, y: 300, height: 120 } }, { action: 'land' }]);
      const events: DroneEvent[] = [];
      for (let input = pilot(sim); input !== null && sim.status === 'running'; input = pilot(sim)) {
        sim.setSticks(input.sticks ?? NO_STICKS);
        sim.step(1);
        events.push(...sim.drainEvents());
      }
      return JSON.stringify({ events, world: { ...sim.world, touching: [...sim.world.touching] }, score: sim.score() });
    };
    const first = fly();
    assert.equal(fly(), first);
    assert.match(first, /Window 1 passed/);
  });
});
