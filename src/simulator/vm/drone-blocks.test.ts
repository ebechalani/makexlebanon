/**
 * The drone blocks (blocks/catalog.ts, category Drone) in the interpreter (vm/handlers.ts,
 * vm/index.ts), against a pretend drone. The real drone is the Drone simulator's (drone/io.ts):
 * here only what a block asks of it, and when the block lets the next one run.
 *
 *  - On a robot that has no drone (every mBot2 page: every block is known in every game) a drone
 *    block says once that it is for the drone and does nothing: the next block runs in the same
 *    tick, its values are 0 and false, and the robot's own motors are left alone.
 *  - With a drone: take off, land, fly and turn ask the drone once, with the values of the block
 *    and the block's id, and wait until it is done (also when it gave up) - never in the tick of the
 *    command - or until another block takes the drive; a request the drone has nothing to do with
 *    (it answers false) waits one tick and leaves the drive alone; set speed does not wait; height
 *    and flying? give what the drone says, the height to 0.1 cm.
 *  - "stop all" (and vm.stopAll()) calls stopWheel('all'), which the drone's robot reads as hover.
 *  - The hat "when the run starts" starts its script at every start(), as "when CyberPi starts up".
 *
 * The pretend drone is attached to the pretend robot of ./fake-io.ts with Object.assign (never a
 * spread: the time of the pretend robot is a getter). One tick here is a tick of the Drone
 * simulator: the program, then the drone, then the clock (0.01 s).
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { BLOCKS, getBlockDef } from '../blocks/catalog';
import type { DroneDirection, DroneIO } from '../core/io';
import type { BlockJson, ProgramJson, VM, Wheel } from '../core/types';
import { hasRunnableScript } from '../ui/program-file';
import * as B from './builder';
import { createFakeIO, runTicks, runUntilDone, type FakeIO } from './fake-io';
import { blockRole, createVM } from './index';

/** What a drone block says on a robot that has no drone (vm/handlers.ts; its French: ui/text/fr-console.tsx). */
const NOT_A_DRONE = 'This block is for the drone. This robot cannot fly, so here the block does nothing.';

/** The tick of the Drone simulator, s (core SIM_DT). */
const DT = 0.01;

/** The pretend drone gives a command up after this many ticks without progress: 1 second, as the real drone (D4). */
const GIVE_UP_TICKS = 100;

// =============================================================================================
// The pretend drone
// =============================================================================================

/**
 * A pretend drone. It writes down every call ("move left 30", "turn -90") with the tick it came
 * in and the block that asked, and carries a command out in simulated time: a take-off climbs to
 * 80 cm, a landing goes down to the floor, a fly goes its distance and a turn its angle - all at
 * the speed set (50 per second at first: cm, or degrees for a turn; with ticks of 0.01 s every step
 * is exact). A request with nothing to do (a take-off with the motors running, a landing or a fly
 * on the ground) changes nothing and answers false, as the real drone's; a new command answers
 * true and replaces the one in progress; hover() cancels it. In front of a wall (`blocked`) a
 * command makes no progress and gives up after 1 second.
 */
class PretendDrone implements DroneIO {
  /** what the blocks asked, in order, each with the tick it was asked in */
  readonly asked: Array<{ tick: number; call: string }> = [];
  /** the block that asked each call, in the same order */
  readonly askedBy: Array<string | undefined> = [];
  /** the underside above the floor, cm (heightCm), and whether the motors run (flying) */
  height = 0;
  motors = false;
  /** per second, of every command (setSpeed: 10 .. 100) */
  speed = 50;
  /** the calls that run into a wall */
  blocked: string[] = [];
  /** how many commands gave up */
  gaveUp = 0;
  private command: { left: number; blocked: boolean; still: number; end: () => void } | null = null;

  constructor(private readonly io: FakeIO) {}

  /** the calls, without their ticks */
  get calls(): string[] {
    return this.asked.map((entry) => entry.call);
  }

  takeOff(blockId?: string): boolean {
    this.ask('takeOff', blockId);
    if (this.motors) return false;
    this.motors = true;
    this.begin('takeOff', 80 - this.height, () => (this.height = 80));
    return true;
  }

  land(blockId?: string): boolean {
    this.ask('land', blockId);
    if (!this.motors) return false;
    this.begin('land', this.height, () => {
      this.height = 0;
      this.motors = false;
    });
    return true;
  }

  move(direction: DroneDirection, cm: number, blockId?: string): boolean {
    const call = `move ${direction} ${cm}`;
    this.ask(call, blockId);
    if (!this.motors) return false;
    const climb = direction === 'up' ? cm : direction === 'down' ? -cm : 0;
    this.begin(call, cm, () => (this.height += climb));
    return true;
  }

  turn(degreesClockwise: number, blockId?: string): boolean {
    const call = `turn ${degreesClockwise}`;
    this.ask(call, blockId);
    if (!this.motors) return false;
    this.begin(call, degreesClockwise, () => undefined);
    return true;
  }

  moveDone(): boolean {
    return this.command === null;
  }

  setSpeed(cmPerSecond: number, blockId?: string): void {
    this.ask(`setSpeed ${cmPerSecond}`, blockId);
    this.speed = Math.min(100, Math.max(10, cmPerSecond));
  }

  hover(): void {
    this.ask('hover');
    this.command = null;
  }

  heightCm(): number {
    return this.height;
  }

  flying(): boolean {
    return this.motors;
  }

  /** One tick of the drone: the command goes on at the speed set - or, in front of a wall, gives up after 1 second. */
  step(dt: number): void {
    const command = this.command;
    if (!command) return;
    if (command.blocked) {
      if (++command.still >= GIVE_UP_TICKS) {
        this.command = null;
        this.gaveUp++;
      }
      return;
    }
    command.left -= Math.min(command.left, this.speed * dt);
    if (command.left <= 0) {
      this.command = null;
      command.end();
    }
  }

  private ask(call: string, blockId?: string): void {
    this.asked.push({ tick: this.io.tick, call });
    this.askedBy.push(blockId);
  }

  private begin(call: string, amount: number, end: () => void): void {
    this.command = { left: Math.abs(amount), blocked: this.blocked.includes(call), still: 0, end };
  }
}

/**
 * The pretend robot with a pretend drone. As the drone's own robot does (drone/io.ts), it reads
 * stopWheel('all') - what "stop all" and vm.stopAll() call - as hover.
 */
function droneRobot(): { io: FakeIO; drone: PretendDrone } {
  const io = createFakeIO({ dt: DT });
  const drone = new PretendDrone(io);
  const stopWheel = io.stopWheel;
  Object.assign(io, {
    drone,
    stopWheel(which: Wheel | 'all') {
      stopWheel(which);
      if (which === 'all') drone.hover();
    },
  });
  return { io, drone };
}

/** Start a program on the pretend robot with a pretend drone. */
function boot(program: ProgramJson): { io: FakeIO; vm: VM; drone: PretendDrone } {
  const { io, drone } = droneRobot();
  const vm = createVM(program, io);
  vm.start();
  return { io, vm, drone };
}

/**
 * Run ticks as the Drone simulator does - the program, then the drone, then the clock - this many,
 * or (`untilDone`) until no script runs any more. Gives back what was printed, each line with its tick.
 */
function play(vm: VM, io: FakeIO, drone: PretendDrone, ticks: number, untilDone = false): Array<{ tick: number; line: string }> {
  const printed: Array<{ tick: number; line: string }> = [];
  for (let i = 0; i < ticks && (!untilDone || vm.running); i++) {
    const before = io.lines.length;
    vm.step();
    for (const line of io.lines.slice(before)) printed.push({ tick: io.tick, line });
    drone.step(io.dt);
    io.advance();
  }
  return printed;
}

/** A block of a program by its id (a top block or one below it). */
function blockById(program: ProgramJson, id: string): BlockJson {
  for (let block: BlockJson | undefined = program.blocks?.blocks?.[0]; block; block = block.next?.block) if (block.id === id) return block;
  throw new Error(`no block ${id}`);
}

// =============================================================================================
// The blocks
// =============================================================================================

describe('the eight drone blocks', () => {
  it('come first in the catalog, in the Drone category, with the shapes, menus and default values of the design', () => {
    const drone = BLOCKS.slice(0, 8);
    assert.deepEqual(
      drone.map((def) => [def.type, def.shape, def.category]),
      [
        ['drone_when_start', 'hat', 'drone'],
        ['drone_take_off', 'statement', 'drone'],
        ['drone_land', 'statement', 'drone'],
        ['drone_fly', 'statement', 'drone'],
        ['drone_turn', 'statement', 'drone'],
        ['drone_set_speed', 'statement', 'drone'],
        ['drone_height', 'reporter', 'drone'],
        ['drone_flying', 'boolean', 'drone'],
      ],
    );
    assert.equal(BLOCKS.filter((def) => def.category === 'drone').length, 8);
    assert.deepEqual(
      drone.map((def) => def.message),
      ['when the run starts', 'take off', 'land', 'fly %1 %2 cm', 'turn %1 %2 °', 'set speed to %1 cm/s', 'height (cm)', 'flying?'],
    );
    assert.deepEqual(getBlockDef('drone_fly')?.args, [
      { type: 'field_dropdown', name: 'DIRECTION', options: [['forward', 'forward'], ['back', 'back'], ['left', 'left'], ['right', 'right'], ['up', 'up'], ['down', 'down']] },
      { type: 'input_value', name: 'DISTANCE', shadow: { kind: 'number', value: 50 } },
    ]);
    assert.deepEqual(getBlockDef('drone_turn')?.args, [
      { type: 'field_dropdown', name: 'DIRECTION', options: [['left', 'left'], ['right', 'right']] },
      { type: 'input_value', name: 'ANGLE', shadow: { kind: 'number', value: 90 } },
    ]);
    assert.deepEqual(getBlockDef('drone_set_speed')?.args, [{ type: 'input_value', name: 'SPEED', shadow: { kind: 'number', value: 50 } }]);
    // the four groups of the palette: the hat; take off, land; fly, turn; set speed; height, flying?
    assert.deepEqual(
      drone.filter((def) => def.gapBefore).map((def) => def.type),
      ['drone_take_off', 'drone_fly', 'drone_set_speed', 'drone_height'],
    );
    // the interpreter runs every one of them, in the role of its shape
    for (const def of drone) assert.equal(blockRole(def.type), def.shape === 'boolean' ? 'reporter' : def.shape, def.type);
  });

  it('the builder writes them as the editor saves them: menus, white bubbles, a value block in a slot', () => {
    const program = B.program([
      B.script(B.whenRunStarts(), [B.droneTakeOff(), B.droneFly('left', 30), B.droneTurn('right', B.droneHeight()), B.droneSpeed(25), B.ifThen(B.droneFlying(), [B.droneLand()])]),
    ]);
    const hat = program.blocks!.blocks![0];
    assert.equal(hat.type, 'drone_when_start');
    const takeOff = hat.next!.block!;
    assert.deepEqual(takeOff, { type: 'drone_take_off', id: 'b2', next: takeOff.next });
    const fly = takeOff.next!.block!;
    assert.deepEqual(fly.fields, { DIRECTION: 'left' });
    assert.deepEqual(fly.inputs, { DISTANCE: { shadow: { type: 'math_number', id: 'b4', fields: { NUM: 30 } } } });
    const turn = fly.next!.block!;
    assert.deepEqual(turn.fields, { DIRECTION: 'right' });
    assert.equal(turn.inputs!.ANGLE.shadow!.fields!.NUM, 90, 'the default bubble stays under the value block');
    assert.equal(turn.inputs!.ANGLE.block!.type, 'drone_height');
    const speed = turn.next!.block!;
    assert.deepEqual(speed.inputs, { SPEED: { shadow: { type: 'math_number', id: speed.inputs!.SPEED.shadow!.id, fields: { NUM: 25 } } } });
    const ifFlying = speed.next!.block!;
    assert.equal(ifFlying.inputs!.CONDITION.block!.type, 'drone_flying');
    assert.equal(ifFlying.inputs!.SUBSTACK.block!.type, 'drone_land');
    // the builder checks them against the catalog like any block
    assert.throws(() => B.b('drone_fly', { fields: { DIRECTION: 'sideways' } }), /not a choice/);
    assert.throws(() => B.b('drone_turn', { inputs: { DEGREES: 5 } }), /no value slot "DEGREES"/);
    assert.throws(() => B.script(B.droneTakeOff(), []), /must start with a hat/);
    assert.throws(() => B.ifThen(B.droneHeight(), []), /round value block/);
  });
});

// =============================================================================================
// On a robot that has no drone
// =============================================================================================

describe('drone blocks on a robot that has no drone (every mBot2 page)', () => {
  it('each drone block says once that it is for the drone and does nothing: the next block runs in the same tick; height is 0, flying? false', () => {
    const program = B.program([
      B.script(B.whenRunStarts(), [
        B.withId(B.droneTakeOff(), 'take-off'),
        B.withId(B.droneFly('up', 30), 'fly'),
        B.withId(B.droneTurn('left', 90), 'turn'),
        B.withId(B.droneSpeed(20), 'speed'),
        B.setVar('height', B.withId(B.droneHeight(), 'height')),
        B.setVar('flying', B.withId(B.droneFlying(), 'flying')),
        B.withId(B.droneLand(), 'land'),
        B.print('after'),
      ]),
    ]);
    const io = createFakeIO({ dt: DT });
    const vm = createVM(program, io);
    vm.start();
    runTicks(vm, io, 1);
    // every block ran in the first tick, the last one too
    assert.deepEqual(io.lines, ['after']);
    assert.equal(vm.running, false);
    assert.deepEqual(
      io.logs,
      ['take-off', 'fly', 'turn', 'speed', 'height', 'flying', 'land'].map((blockId) => ({ level: 'warn', text: NOT_A_DRONE, blockId })),
    );
    assert.deepEqual(vm.variables(), { height: 0, flying: false });
    assert.deepEqual(vm.errors(), [], 'a warning, not an error');
    // nothing was asked of the robot: no wheel, no motor
    assert.deepEqual(io.calls, ['print after']);
  });

  it('says it once per block: a block in a loop, or the program started again, says nothing more', () => {
    const program = B.program([
      B.script(B.whenRunStarts(), [B.repeat(3, [B.withId(B.droneFly('forward', 10), 'a'), B.withId(B.droneTurn('right', 90), 'b')]), B.print('end')]),
    ]);
    const io = createFakeIO({ dt: DT });
    const vm = createVM(program, io);
    vm.start();
    runUntilDone(vm, io);
    vm.start();
    runUntilDone(vm, io);
    assert.deepEqual(io.lines, ['end', 'end']);
    assert.deepEqual(
      io.logs.map((log) => log.blockId),
      ['a', 'b'],
    );
  });

  it('leaves the motors of the robot alone: a move "until done" of another script goes on to its end', () => {
    const program = B.program([
      B.script(B.whenStart(), [B.moveCm('forward', 10), B.print('moved')]),
      B.script(B.whenRunStarts(), [B.droneTakeOff(), B.droneFly('forward', 50), B.droneLand(), B.print('drone blocks done')]),
    ]);
    const io = createFakeIO({ dt: DT });
    const vm = createVM(program, io);
    vm.start();
    runTicks(vm, io, 2);
    assert.deepEqual(io.lines, ['drone blocks done'], 'the drone blocks did nothing and did not wait');
    assert.ok(io.motion !== null, 'the move goes on');
    const ticks = runUntilDone(vm, io) / DT;
    assert.deepEqual(io.lines, ['drone blocks done', 'moved']);
    // (10 cm at 50 RPM: about 0.6 s - the move was not cut short)
    assert.ok(ticks > 50, `${ticks} ticks`);
    assert.equal(io.motions.length, 1);
    assert.ok(!io.calls.some((call) => call.startsWith('stopWheel')), io.calls.join(', '));
  });
});

// =============================================================================================
// With a drone
// =============================================================================================

describe('drone blocks with a drone', () => {
  it('take off, fly, turn and land ask the drone once each, with the values of the block: left and back are directions, a turn to the left is negative, a negative number is kept', () => {
    const { io, vm, drone } = boot(
      B.program([
        B.script(B.whenRunStarts(), [
          B.droneTakeOff(),
          B.droneFly('forward', 50),
          B.droneFly('left', 30),
          B.droneFly('back', -20),
          B.droneFly('up', 12.5),
          B.droneTurn('left', 90),
          B.droneTurn('right', -45),
          B.droneTurn('right', 30),
          B.droneLand(),
          B.print('landed'),
        ]),
      ]),
    );
    play(vm, io, drone, 5000, true);
    assert.deepEqual(drone.calls, ['takeOff', 'move forward 50', 'move left 30', 'move back -20', 'move up 12.5', 'turn -90', 'turn -45', 'turn 30', 'land']);
    assert.deepEqual(io.lines, ['landed']);
    assert.equal(drone.motors, false);
    assert.equal(vm.running, false);
    assert.deepEqual(io.logs, [], 'not a word: the drone is there');
  });

  it('a command block waits until the drone is done: the next block comes in the tick after, and the block is the one shown as running meanwhile', () => {
    const { io, vm, drone } = boot(
      B.program([B.script(B.whenRunStarts(), [B.droneTakeOff(), B.withId(B.droneFly('forward', 50), 'fly'), B.print('there'), B.droneTurn('right', 90), B.print('turned'), B.droneLand(), B.print('landed')])]),
    );
    // at 50 per second, one tick (0.01 s) is 0.5: the take-off to 80 cm takes 160 ticks, the fly of 50 cm 100, the turn of 90 degrees 180, the landing 160
    assert.equal(play(vm, io, drone, 165).length, 0);
    assert.deepEqual(drone.asked, [
      { tick: 0, call: 'takeOff' },
      { tick: 160, call: 'move forward 50' },
    ]);
    assert.deepEqual(vm.activeBlockIds(), ['fly'], 'the fly block is lit while it waits');
    const printed = play(vm, io, drone, 5000, true);
    assert.deepEqual(drone.asked.slice(2), [
      { tick: 260, call: 'turn 90' },
      { tick: 440, call: 'land' },
    ]);
    assert.deepEqual(printed, [
      { tick: 260, line: 'there' },
      { tick: 440, line: 'turned' },
      { tick: 600, line: 'landed' },
    ]);
  });

  it('never lets the next block run in the tick of the command, even when the drone is done at once (a fly on the ground, a take-off with the motors running)', () => {
    const { io, vm, drone } = boot(B.program([B.script(B.whenRunStarts(), [B.droneFly('forward', 50), B.print('skipped'), B.droneLand(), B.print('still on the ground')])]));
    const printed = play(vm, io, drone, 10, true);
    assert.deepEqual(drone.asked, [
      { tick: 0, call: 'move forward 50' },
      { tick: 1, call: 'land' },
    ]);
    assert.deepEqual(printed, [
      { tick: 1, line: 'skipped' },
      { tick: 2, line: 'still on the ground' },
    ]);

    const flying = boot(B.program([B.script(B.whenRunStarts(), [B.droneTakeOff(), B.print('a'), B.droneTakeOff(), B.print('b')])]));
    const lines = play(flying.vm, flying.io, flying.drone, 1000, true);
    assert.deepEqual(lines, [
      { tick: 160, line: 'a' },
      { tick: 161, line: 'b' },
    ]);
    assert.deepEqual(flying.drone.calls, ['takeOff', 'takeOff']);
  });

  it('a fly that runs into something gives up after 1 second without getting closer: the block ends, the next one runs, and the script never waits for ever', () => {
    const { io, vm, drone } = boot(
      B.program([
        B.script(B.whenRunStarts(), [
          B.droneTakeOff(),
          B.droneFly('forward', 50),
          B.print('arrived'),
          B.droneFly('forward', 60),
          B.print('gave up'),
          B.droneTurn('left', 90),
          B.print('turned'),
        ]),
      ]),
    );
    drone.blocked = ['move forward 60'];
    const printed = play(vm, io, drone, 5000, true);
    assert.equal(drone.gaveUp, 1);
    assert.deepEqual(drone.asked, [
      { tick: 0, call: 'takeOff' },
      { tick: 160, call: 'move forward 50' },
      { tick: 260, call: 'move forward 60' },
      { tick: 360, call: 'turn -90' },
    ]);
    assert.deepEqual(printed, [
      { tick: 260, line: 'arrived' },
      { tick: 360, line: 'gave up' },
      { tick: 540, line: 'turned' },
    ]);
    assert.equal(vm.running, false);
  });

  it('set speed does not wait and hands the drone the number of its slot as it is (the drone keeps it within 10 to 100); an impossible number is 0', () => {
    const { io, vm, drone } = boot(
      B.program([
        B.script(B.whenRunStarts(), [B.droneTakeOff(), B.droneSpeed(25), B.droneFly('forward', 50), B.print('slow'), B.droneSpeed(500), B.droneSpeed(B.div(1, 0)), B.print('fast')]),
      ]),
    );
    const printed = play(vm, io, drone, 5000, true);
    // the fly is asked in the tick of the set speed; at 25 cm/s its 50 cm take 200 ticks
    assert.deepEqual(drone.asked, [
      { tick: 0, call: 'takeOff' },
      { tick: 160, call: 'setSpeed 25' },
      { tick: 160, call: 'move forward 50' },
      { tick: 360, call: 'setSpeed 500' },
      { tick: 360, call: 'setSpeed 0' },
    ]);
    assert.deepEqual(printed, [
      { tick: 360, line: 'slow' },
      { tick: 360, line: 'fast' },
    ]);
  });

  it('set speed does not take the drive: the fly of another script goes on, at the new speed', () => {
    const { io, vm, drone } = boot(
      B.program([
        B.script(B.whenRunStarts(), [B.droneTakeOff(), B.droneFly('forward', 100), B.print('there')]),
        B.script(B.whenRunStarts(), [B.wait(2), B.droneSpeed(100), B.print('faster')]),
      ]),
    );
    const printed = play(vm, io, drone, 5000, true);
    // 40 ticks at 50 cm/s (20 cm), then 80 cm at 100 cm/s: 80 ticks
    assert.deepEqual(printed, [
      { tick: 200, line: 'faster' },
      { tick: 280, line: 'there' },
    ]);
    assert.deepEqual(drone.calls, ['takeOff', 'move forward 100', 'setSpeed 100']);
  });

  it('height (cm) is rounded to 0.1 cm and flying? is what the drone says; neither waits', () => {
    const { io, vm, drone } = boot(
      B.program([
        B.script(B.whenRunStarts(), [
          B.setVar('h1', B.droneHeight()),
          B.setVar('f1', B.droneFlying()),
          B.waitUntil(B.droneFlying()),
          B.setVar('h2', B.droneHeight()),
          B.setVar('f2', B.droneFlying()),
          B.setVar('h3', B.round(B.mul(B.droneHeight(), 10))),
          B.print('read'),
        ]),
      ]),
    );
    drone.height = 0.04;
    play(vm, io, drone, 3);
    // (h2, f2 and h3 are not set yet: a variable starts at 0)
    assert.deepEqual(vm.variables(), { h1: 0, f1: false, h2: 0, f2: 0, h3: 0 });
    assert.deepEqual(io.lines, [], 'waits until the drone flies');
    drone.height = 82.46;
    drone.motors = true;
    const printed = play(vm, io, drone, 5);
    assert.deepEqual(vm.variables(), { h1: 0, f1: false, h2: 82.5, f2: true, h3: 825 });
    assert.deepEqual(printed, [{ tick: 3, line: 'read' }]);
    assert.deepEqual(drone.calls, [], 'reading the drone asks nothing of it');
  });

  it('a drone command of another script takes the drive: the waiting block ends and its script goes on', () => {
    const { io, vm, drone } = boot(
      B.program([
        B.script(B.whenRunStarts(), [B.droneTakeOff(), B.droneFly('forward', 100), B.print('first goes on')]),
        B.script(B.whenRunStarts(), [B.wait(2), B.droneTurn('right', 90), B.print('second done')]),
      ]),
    );
    const printed = play(vm, io, drone, 5000, true);
    assert.deepEqual(drone.asked, [
      { tick: 0, call: 'takeOff' },
      { tick: 160, call: 'move forward 100' },
      { tick: 200, call: 'turn 90' },
    ]);
    // the fly's block ends the tick after the turn took over; the turn's block waits for the turn
    assert.deepEqual(printed, [
      { tick: 201, line: 'first goes on' },
      { tick: 380, line: 'second done' },
    ]);
  });

  it('a drone block with nothing to do (here a take off while the motors run) leaves the drive alone: it lets the next block run at the next tick, and the block of another script that waits for the drone goes on waiting', () => {
    const { io, vm, drone } = boot(
      B.program([
        B.script(B.whenRunStarts(), [B.droneTakeOff(), B.droneFly('forward', 100), B.print('there')]),
        B.script(B.whenRunStarts(), [B.wait(2), B.droneTakeOff(), B.print('nothing to do')]),
      ]),
    );
    const printed = play(vm, io, drone, 5000, true);
    assert.deepEqual(drone.asked, [
      { tick: 0, call: 'takeOff' },
      { tick: 160, call: 'move forward 100' },
      { tick: 200, call: 'takeOff' },
    ]);
    // the fly's 100 cm take 200 ticks: it ends at tick 360, as if the second take off had not been asked
    assert.deepEqual(printed, [
      { tick: 201, line: 'nothing to do' },
      { tick: 360, line: 'there' },
    ]);
  });

  it('tells the drone which block asks (what the drone says about a block in the console names it)', () => {
    const { io, vm, drone } = boot(
      B.program([
        B.script(B.whenRunStarts(), [
          B.withId(B.droneTakeOff(), 'up'),
          B.withId(B.droneSpeed(30), 'speed'),
          B.withId(B.droneFly('left', 10), 'fly'),
          B.withId(B.droneTurn('right', 10), 'turn'),
          B.withId(B.droneLand(), 'down'),
          B.withId(B.droneFly('up', 10), 'on the ground'),
        ]),
      ]),
    );
    play(vm, io, drone, 5000, true);
    assert.deepEqual(drone.calls, ['takeOff', 'setSpeed 30', 'move left 10', 'turn 10', 'land', 'move up 10']);
    assert.deepEqual(drone.askedBy, ['up', 'speed', 'fly', 'turn', 'down', 'on the ground']);
  });

  it('"stop all" ends every script and calls stopWheel(\'all\'), which the drone\'s robot reads as hover; vm.stopAll() does the same', () => {
    const { io, vm, drone } = boot(
      B.program([
        B.script(B.whenRunStarts(), [B.droneTakeOff(), B.droneFly('forward', 100), B.print('never')]),
        B.script(B.whenRunStarts(), [B.wait(2), B.stop('all')]),
      ]),
    );
    play(vm, io, drone, 5000, true);
    assert.equal(vm.running, false);
    assert.deepEqual(io.lines, []);
    assert.deepEqual(drone.calls, ['takeOff', 'move forward 100', 'hover']);
    assert.ok(drone.moveDone(), 'the fly was cancelled: the drone hovers where it is');
    assert.deepEqual(io.calls, ['stopWheel all']);
    assert.equal(drone.asked[2].tick, 200);
    // the screen's Land and Stop (vm.stopAll()): the same "stop all"
    vm.stopAll();
    assert.deepEqual(drone.calls, ['takeOff', 'move forward 100', 'hover', 'hover']);
    assert.deepEqual(io.calls, ['stopWheel all', 'stopWheel all']);
  });

  it('"when the run starts" is a hat: its script starts at vm.start(), and again from its first block at the next start(); a script under it can run', () => {
    assert.equal(blockRole('drone_when_start'), 'hat');
    const program = B.program([B.script(B.whenRunStarts(), [B.droneTakeOff(), B.print('up'), B.droneLand(), B.print('down'), B.forever([B.wait(1)])])]);
    assert.equal(hasRunnableScript(program), true);
    // the hat alone (the blank program of the drone's screen) has nothing to run
    assert.equal(hasRunnableScript({ blocks: { languageVersion: 0, blocks: [{ type: 'drone_when_start', id: 'start-hat', x: 40, y: 40 }] }, variables: [] }), false);
    const { io, vm, drone } = boot(program);
    assert.equal(vm.running, true, 'started by vm.start()');
    assert.deepEqual(play(vm, io, drone, 1000), [
      { tick: 160, line: 'up' },
      { tick: 320, line: 'down' },
    ]);
    assert.equal(vm.running, true, 'its loop goes on');
    // started again while it runs (a restart, the drone on the floor): from its first block
    vm.start();
    assert.deepEqual(play(vm, io, drone, 200), [{ tick: 1160, line: 'up' }]);
    assert.deepEqual(drone.calls, ['takeOff', 'land', 'takeOff', 'land']);
  });

  it('a menu value the block does not have (a program file can hold any text) flies forward and turns right; an infinite distance is 0', () => {
    const program = B.program([
      B.script(B.whenRunStarts(), [B.droneTakeOff(), B.withId(B.droneFly('up', 10), 'fly'), B.withId(B.droneTurn('left', 10), 'turn'), B.droneFly('down', B.div(1, 0))]),
    ]);
    blockById(program, 'fly').fields!.DIRECTION = 'sideways';
    blockById(program, 'turn').fields!.DIRECTION = 'backwards';
    const { io, vm, drone } = boot(program);
    play(vm, io, drone, 5000, true);
    assert.deepEqual(drone.calls, ['takeOff', 'move forward 10', 'turn 10', 'move down 0']);
    assert.deepEqual(vm.errors(), []);
  });
});
