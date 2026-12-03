/**
 * The drone's robot (./io.ts, design 4.6): what each member does - the drone blocks' DroneIO
 * (take off, land, fly, turn, the "until done", set speed, hover, height, flying?) and the rest of
 * the RobotIO an mBot2 program may call on the drone's page - with every sentence it says, and the
 * block it says it about. A request answers true for a new command, false when there was nothing
 * to do (the command under way goes on). The robot is asked directly here, as the blocks ask it;
 * the flight model moves the drone in between (one tick: the command's velocity, the step, the
 * command checked, as ./sim.ts does).
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { makeRng } from '../core/geometry';
import type { DroneIO } from '../core/io';
import { DEFAULT_ROBOT_CONFIG } from '../core/robot';
import { droneFly, droneTakeOff, program, script, whenRunStarts } from '../vm/builder';
import { createWorld, heightOf, startLanding, stepFlight, updateCommand, wantedForCommand, type DroneWorld } from './flight';
import { DRONE_ROBOT_CONFIG, IO_WORDS, createDroneIO, type DroneRobotIO } from './io';
import { DRONE } from './numbers';
import { createDroneSim } from './sim';
import { airborneWorld, tickUntil } from './test-helpers';

const DT = DRONE.DT;

interface Rig {
  world: DroneWorld;
  io: DroneRobotIO;
  drone: DroneIO;
  /** what the robot said, as "level: text" */
  logs: string[];
}

function rig(world: DroneWorld = createWorld()): Rig {
  const logs: string[] = [];
  const io = createDroneIO({ world, time: () => world.tick * DT, log: (level, text, blockId) => logs.push(`${level}: ${text}${blockId ? ` [${blockId}]` : ''}`) });
  return { world, io, drone: io.drone, logs };
}

/** One tick of a coded run without the interpreter. */
function tick(r: Rig): ReturnType<typeof updateCommand> {
  stepFlight(r.world, wantedForCommand(r.world.drone, r.world.command, r.world.speed));
  const state = updateCommand(r.world);
  r.world.tick++;
  return state;
}

/** Ticks until the last command is done; returns how many. */
function untilDone(r: Rig, limit = 3000): number {
  let n = 0;
  while (!r.drone.moveDone()) {
    tick(r);
    assert.ok(++n < limit, 'the command never ends');
  }
  return n;
}

const pose = (world: DroneWorld): number[] => [world.drone.x, world.drone.y, world.drone.z, world.drone.yaw];

describe('the drone blocks\' DroneIO', () => {
  test('take off on the ground starts the motors at once (a new command: true); the block\'s wait ends 0.3 s after the drone hovers at 80 cm (2.99 s); it then holds that hover point', () => {
    const r = rig();
    assert.ok(r.drone.moveDone(), 'nothing asked yet');
    assert.equal(r.drone.takeOff(), true);
    assert.equal(r.world.drone.mode, 'taking-off');
    assert.equal(r.world.command.kind, 'take-off');
    assert.ok(!r.drone.moveDone());
    assert.equal(untilDone(r), 299);
    assert.equal(r.world.drone.mode, 'flying');
    assert.deepEqual(r.world.command, { kind: 'hold', target: { x: 110, y: 100, z: 82.5, yaw: 0 } });
    assert.ok(Math.abs(r.drone.heightCm() - 80) < 0.5);
    tick(r);
    assert.deepEqual(r.logs, []);
  });

  test('take off while the motors run - taking off (even still on the floor, spinning up), flying, landing - does nothing: "The motors are already running" (info); it answers false (nothing new: its block does not wait), and the command under way goes on, its own block still waiting for it', () => {
    const r = rig();
    assert.equal(r.drone.takeOff(), true);
    tick(r);
    assert.equal(heightOf(r.world.drone), 0, 'still on the floor, spinning up');
    const command = r.world.command;
    assert.equal(r.drone.takeOff(), false);
    assert.equal(r.world.command, command, 'the take-off under way goes on');
    assert.ok(!r.drone.moveDone(), 'the block of the take-off under way still waits for it');
    assert.deepEqual(r.logs, [`info: ${IO_WORDS.alreadyFlying}`]);
    const flying = rig(airborneWorld());
    assert.equal(flying.drone.takeOff(), false);
    assert.ok(flying.drone.moveDone());
    startLanding(flying.world.drone);
    assert.equal(flying.drone.takeOff(), false);
    assert.equal(flying.world.drone.mode, 'landing', 'a landing goes on');
    assert.deepEqual(flying.logs, [`info: ${IO_WORDS.alreadyFlying}`, `info: ${IO_WORDS.alreadyFlying}`]);
  });

  test('land in the air goes down and the wait ends when the motors have stopped; land while landing waits with it, silently (a land command again); land on the ground is done at once, silently (nothing new)', () => {
    const r = rig(airborneWorld({ x: 300, y: 50, height: 50 }));
    assert.equal(r.drone.land(), true);
    assert.equal(r.world.drone.mode, 'landing');
    assert.equal(r.world.command.kind, 'land');
    tick(r);
    // another script's land block: it waits with it
    assert.equal(r.drone.land(), true);
    assert.ok(!r.drone.moveDone());
    assert.equal(untilDone(r), 137);
    assert.equal(r.world.drone.mode, 'landed');
    assert.ok(!r.drone.flying());
    assert.equal(r.drone.land(), false);
    assert.ok(r.drone.moveDone());
    assert.deepEqual(r.logs, []);
  });

  test('fly and turn while flying go to their target (true); on the ground they are skipped ("take off first", warn), while taking off or landing too ("this block was skipped"): false, the drone does not move, and the command under way goes on', () => {
    const r = rig(airborneWorld({ x: 300, y: 50 }));
    assert.equal(r.drone.move('right', 40), true);
    assert.equal(r.world.command.kind, 'move');
    assert.ok(!r.drone.moveDone());
    untilDone(r);
    assert.ok(Math.hypot(r.world.drone.x - 340, r.world.drone.y - 50) < 0.5);
    const ground = rig();
    const before = pose(ground.world);
    assert.equal(ground.drone.move('forward', 50), false);
    assert.ok(ground.drone.moveDone());
    assert.equal(ground.drone.turn(90), false);
    assert.ok(ground.drone.moveDone());
    for (let i = 0; i < 10; i++) tick(ground);
    assert.deepEqual(pose(ground.world), before);
    assert.deepEqual(ground.logs, [`warn: ${IO_WORDS.onGround}`, `warn: ${IO_WORDS.onGround}`]);
    const busy = rig();
    busy.drone.takeOff();
    assert.equal(busy.drone.move('up', 20), false);
    assert.ok(!busy.drone.moveDone(), 'the take-off is still under way');
    assert.equal(busy.world.command.kind, 'take-off', 'the take-off goes on');
    const landing = rig(airborneWorld());
    landing.drone.land();
    assert.equal(landing.drone.turn(-45), false);
    assert.equal(landing.world.command.kind, 'land');
    assert.ok(!landing.drone.moveDone(), 'the landing is still under way');
    assert.deepEqual([...busy.logs, ...landing.logs], [`warn: ${IO_WORDS.busy}`, `warn: ${IO_WORDS.busy}`]);
  });

  test('moveDone: false while the last command given is under way; true once it is done, replaced by another, cancelled (hover); a request with nothing to do changes nothing', () => {
    const r = rig(airborneWorld({ x: 300, y: 50 }));
    r.drone.move('forward', 100);
    tick(r);
    assert.ok(!r.drone.moveDone());
    r.drone.move('back', 10);
    assert.ok(!r.drone.moveDone(), 'the new command is under way');
    r.drone.hover();
    assert.ok(r.drone.moveDone(), 'cancelled');
    r.drone.turn(30);
    assert.ok(!r.drone.moveDone());
    const asked = r.world.command;
    // (a take off while flying: nothing new, the turn goes on)
    assert.equal(r.drone.takeOff(), false);
    assert.equal(r.world.command, asked);
    assert.ok(!r.drone.moveDone());
    untilDone(r);
    assert.ok(asked.kind === 'move' && asked.done && !asked.gaveUp);
  });

  test('what the drone says about a block goes to the console with the id of that block: a fly on the ground, a take off with the motors running, a speed out of range', () => {
    const r = rig();
    assert.equal(r.drone.move('forward', 50, 'b9'), false);
    assert.equal(r.drone.turn(90, 'b10'), false);
    assert.equal(r.drone.land('b11'), false);
    r.drone.setSpeed(150, 'b12');
    r.drone.takeOff('b13');
    assert.equal(r.drone.takeOff('b14'), false);
    assert.equal(r.drone.move('left', 10, 'b15'), false);
    assert.deepEqual(r.logs, [
      `warn: ${IO_WORDS.onGround} [b9]`,
      `warn: ${IO_WORDS.onGround} [b10]`,
      `warn: ${IO_WORDS.speedClamped(150, 100)} [b12]`,
      `info: ${IO_WORDS.alreadyFlying} [b14]`,
      `warn: ${IO_WORDS.busy} [b15]`,
    ]);
    // the command keeps the id of its block, for the line of a give-up (./sim.ts)
    assert.equal(r.world.command.kind === 'take-off' ? r.world.command.blockId : null, 'b13');
  });

  test('where the next fly starts: from the target of the one before when it arrived (no error adds up), from where the drone stopped after a hover', () => {
    const r = rig(airborneWorld({ x: 300, y: 50 }));
    r.drone.move('forward', 30);
    untilDone(r);
    r.drone.move('right', 30);
    const next = r.world.command;
    assert.ok(next.kind === 'move');
    assert.deepEqual([next.target.x, next.target.y], [330, 80], 'exactly from the target, not from where the drone hovers');
    for (let i = 0; i < 50; i++) tick(r);
    r.drone.hover();
    for (let i = 0; i < 100; i++) tick(r);
    const stopped = { x: r.world.drone.x, y: r.world.drone.y };
    assert.ok(stopped.x > 300 && stopped.x < 330, 'it stopped on its way');
    r.drone.move('forward', 20);
    const after = r.world.command;
    assert.ok(after.kind === 'move');
    assert.ok(Math.abs(after.target.x - stopped.x) < 1e-9 && Math.abs(after.target.y - (stopped.y + 20)) < 1e-9);
  });

  test('a turn keeps its sign and its size: left 90 is -90, a turn of 0 to the left (-0) only hovers its 0.3 s', () => {
    const r = rig(airborneWorld({ x: 300, y: 50 }));
    r.drone.turn(-90);
    const turn = r.world.command;
    assert.ok(turn.kind === 'move' && turn.turnLeft === -90 && turn.target.yaw === 270);
    untilDone(r);
    assert.ok(Math.abs(r.world.drone.yaw - 270) < 0.01);
    r.drone.turn(-0);
    const zero = r.world.command;
    assert.ok(zero.kind === 'move' && Math.abs(zero.target.yaw - 270) < 1e-9);
    assert.equal(untilDone(r), 30);
    assert.ok(Math.abs(r.world.drone.yaw - 270) < 0.01);
    assert.deepEqual(r.logs, []);
  });

  test('set speed: the fly blocks go at it from now on, 10 to 100 cm/s; outside, the drone flies at the nearest and says so (warn); turns stay at 60 degrees per second', () => {
    const r = rig(airborneWorld({ x: 300, y: 50 }));
    assert.equal(r.world.speed, 50);
    r.drone.setSpeed(80);
    assert.equal(r.world.speed, 80);
    r.drone.setSpeed(150);
    assert.equal(r.world.speed, 100);
    r.drone.setSpeed(5);
    assert.equal(r.world.speed, 10);
    r.drone.setSpeed(-20);
    assert.equal(r.world.speed, 10);
    r.drone.setSpeed(100);
    r.drone.setSpeed(10);
    assert.deepEqual(r.logs, [`warn: ${IO_WORDS.speedClamped(150, 100)}`, `warn: ${IO_WORDS.speedClamped(5, 10)}`, `warn: ${IO_WORDS.speedClamped(-20, 10)}`]);
    assert.equal(IO_WORDS.speedClamped(150, 100), 'A speed of 150 cm/s is outside 10 to 100 cm/s: the drone flies at 100 cm/s.');
    // at 10 cm/s a fly of 20 cm takes more than 2 s; the speed of a turn does not change
    r.drone.move('forward', 20);
    let fastest = 0;
    let ticks = 0;
    while (!r.drone.moveDone()) {
      tick(r);
      ticks++;
      fastest = Math.max(fastest, Math.hypot(r.world.drone.vx, r.world.drone.vy));
    }
    assert.ok(fastest <= 10 + 1e-9 && ticks > 200, `${fastest} ${ticks}`);
    r.drone.turn(90);
    let quickest = 0;
    while (!r.drone.moveDone()) {
      tick(r);
      quickest = Math.max(quickest, r.world.drone.yawRate);
    }
    assert.equal(quickest, DRONE.TURN_RATE);
  });

  test('hover() cancels the command: the drone brakes and stays where it stops; stopWheel("all") - "stop all" and vm.stopAll() - is a hover, silently', () => {
    const r = rig(airborneWorld({ x: 300, y: 50 }));
    r.drone.move('forward', 100);
    for (let i = 0; i < 100; i++) tick(r);
    r.io.stopWheel('all');
    assert.deepEqual(r.world.command, { kind: 'hold', target: null });
    for (let i = 0; i < 100; i++) tick(r);
    const at = pose(r.world);
    for (let i = 0; i < 100; i++) tick(r);
    assert.deepEqual(pose(r.world), at, 'it stays');
    assert.ok(r.world.drone.y < 150);
    assert.deepEqual(r.logs, []);
  });

  test('heightCm is the height of the underside (0 on the floor, 80 after the take-off); flying() from the take-off until the motors stop', () => {
    const r = rig();
    assert.deepEqual([r.drone.heightCm(), r.drone.flying()], [0, false]);
    r.drone.takeOff();
    assert.ok(r.drone.flying());
    untilDone(r);
    assert.ok(Math.abs(r.drone.heightCm() - 80) < 0.5);
    r.drone.land();
    assert.ok(r.drone.flying());
    untilDone(r);
    assert.deepEqual([r.drone.heightCm(), r.drone.flying()], [0, false]);
  });
});

describe('the rest of the robot (an mBot2 program on the drone\'s page)', () => {
  test('the robot: one tick of 0.01 s, the time of the run, the standard config without a gripper and without a colour sensor at the front', () => {
    const r = rig();
    assert.equal(r.io.dt, 0.01);
    r.world.tick = 1234;
    assert.ok(Math.abs(r.io.time - 12.34) < 1e-9);
    assert.equal(r.io.config, DRONE_ROBOT_CONFIG);
    assert.equal(DRONE_ROBOT_CONFIG.gripper.enabled, false);
    assert.deepEqual(DRONE_ROBOT_CONFIG.frontColorSensor, { enabled: false, rangeMm: 0 });
    assert.deepEqual({ ...DRONE_ROBOT_CONFIG, gripper: DEFAULT_ROBOT_CONFIG.gripper, frontColorSensor: DEFAULT_ROBOT_CONFIG.frontColorSensor }, DEFAULT_ROBOT_CONFIG);
  });

  test('timer() counts from the last resetTimer() (the interpreter resets it at the start); random() gives the same numbers in every run', () => {
    const r = rig();
    r.world.tick = 500;
    r.io.resetTimer();
    r.world.tick = 750;
    assert.ok(Math.abs(r.io.timer() - 2.5) < 1e-9);
    const a = rig();
    const b = rig();
    const rng = makeRng(1);
    const first = [a.io.random(), a.io.random(), a.io.random()];
    assert.deepEqual([b.io.random(), b.io.random(), b.io.random()], first);
    assert.deepEqual([rng(), rng(), rng()], first);
    assert.deepEqual([...a.logs, ...b.logs, ...r.logs], []);
  });

  test('what the interpreter asks by itself answers as an idle robot, silently: dcMotorPower 0, motionDone and servoDone true, resetTimer', () => {
    const r = rig();
    assert.equal(r.io.dcMotorPower('M1'), 0);
    assert.equal(r.io.dcMotorPower('M2'), 0);
    assert.equal(r.io.motionDone(), true);
    assert.equal(r.io.servoDone('S1'), true);
    r.io.resetTimer();
    r.io.stopWheel('all');
    r.io.log('info', 'a line of the program', 'b7');
    assert.deepEqual(r.logs, ['info: a line of the program [b7]']);
  });

  test('every other mBot2 and CyberPi member does nothing and gives a neutral value; the first one of a run says once that the drone has none of these parts', () => {
    const r = rig(airborneWorld({ x: 300, y: 200 }));
    const before = JSON.stringify(r.world);
    const io = r.io;
    io.setWheelRpm('left', 50);
    io.setWheelPower('right', 50);
    io.stopWheel('left');
    io.startMotion(360, 360, 50);
    assert.equal(io.wheelAngle('left'), 0);
    io.resetWheelAngle('all');
    assert.equal(io.wheelRpm('left'), 0);
    assert.equal(io.wheelPower('right'), 0);
    io.setServo('S1', 90);
    assert.equal(io.servoAngle('S1'), 0);
    assert.deepEqual(io.probe('L1'), { rgb: { r: 0, g: 0, b: 0 }, light: 0, gray: 100, onLine: false, color: 'black' });
    assert.equal(io.lineStatus(), 0);
    assert.equal(io.lineOffset(), 0);
    assert.equal(io.ultrasonicCm(), DRONE_ROBOT_CONFIG.ultrasonic.maxRangeCm);
    assert.equal(io.frontColor(), 'none');
    assert.equal(io.yawDeg(), 0);
    io.resetYaw();
    io.setDcMotor('M1', 100);
    io.stopDcMotor('all');
    assert.equal(io.buttonDown('a'), false);
    io.setLed('all', { r: 255, g: 0, b: 0 });
    io.print('hello');
    io.showLabel('hi', 0, 0, 16);
    io.clearScreen();
    io.tone(440, 1);
    assert.deepEqual(r.logs, [`warn: ${IO_WORDS.notOnTheDrone}`]);
    assert.equal(JSON.stringify(r.world), before, 'the drone and the field did not change');
    // a new run says it again, once
    const again = rig();
    again.io.print('x');
    again.io.print('y');
    assert.deepEqual(again.logs, [`warn: ${IO_WORDS.notOnTheDrone}`]);
  });

  test('every sentence of the drone\'s robot, word for word (design 4.6)', () => {
    assert.equal(IO_WORDS.onGround, 'The drone is on the ground: take off first. This block was skipped.');
    assert.equal(IO_WORDS.busy, 'The drone is taking off or landing: this block was skipped.');
    assert.equal(IO_WORDS.alreadyFlying, 'The motors are already running: take off does nothing.');
    assert.equal(IO_WORDS.speedClamped(5, 10), 'A speed of 5 cm/s is outside 10 to 100 cm/s: the drone flies at 10 cm/s.');
    assert.equal(IO_WORDS.gaveUp, 'The drone could not get there: something is in the way. The next block starts from where the drone is.');
    assert.equal(
      IO_WORDS.notOnTheDrone,
      'This program has blocks for the mBot2 (wheels, sensors, CyberPi): the drone has none of these parts, so those blocks do nothing.',
    );
  });
});

describe('a give-up, in a run', () => {
  test('a take-off on the floor under the bottom bar of window 1 gives up after 1 s without rising; the run says so once; the drone holds where it is and the next fly starts from there', () => {
    const sim = createDroneSim({ kind: 'coded', program: program([script(whenRunStarts(), [droneTakeOff(), droneFly('right', 30)])]) });
    // (the drone carried under the frame before Go)
    Object.assign(sim.world.drone, { x: 110, y: 250 });
    sim.go();
    tickUntil(sim, (s) => s.programEnded, 10);
    const logs = sim.drainEvents().flatMap((e) => (e.type === 'log' ? [[e.level, e.text, Math.round(e.time * 100)]] : []));
    // (it gave up 2.48 s after Go, in the tick that began at 2.47; on the way it bumped its head three times)
    assert.deepEqual(
      logs.filter(([level]) => level !== 'event'),
      [['warn', IO_WORDS.gaveUp, 247]],
    );
    assert.deepEqual(
      logs.filter(([level]) => level === 'event').map(([, text]) => text),
      ['Bumped into the frame of window 1.', 'Bumped into the frame of window 1.', 'Bumped into the frame of window 1.'],
    );
    const d = sim.world.drone;
    assert.ok(d.takeOffGaveUp);
    assert.ok(Math.abs(heightOf(d) - 13.5) < 1e-9);
    assert.ok(Math.abs(d.x - 140) < 0.5 && Math.abs(d.y - 250) < 1e-9, `${d.x} ${d.y}`);
  });
});
