/**
 * The one table of the Drone simulator (./numbers.ts) against the organiser's rules (27 November
 * 2026, their figures and §11) and against the blocks that show its numbers: the defaults of the
 * fly, turn and set speed blocks, and the hover texts of the eight drone blocks in English and in
 * French (blocks/catalog.ts, blocks/fr.ts) - they are written by hand, so this test is what keeps
 * them equal to the table.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { getBlockDef, valueInputs } from '../blocks/catalog';
import { FR_BLOCKS } from '../blocks/fr';
import { SIM_DT } from '../core/engine';
import { DRONE, DRONE_GAME_ID } from './numbers';

const DRONE_BLOCKS = ['drone_when_start', 'drone_take_off', 'drone_land', 'drone_fly', 'drone_turn', 'drone_set_speed', 'drone_height', 'drone_flying'];

/** The default of a number slot of a block of the catalog. */
function slotDefault(type: string, slot: string): number | string | undefined {
  const def = getBlockDef(type);
  assert.ok(def, `${type} is in the catalog`);
  return valueInputs(def).find((arg) => arg.name === slot)?.shadow?.value;
}

/** The English hover text of a drone block. */
function tooltip(type: string): string {
  const text = getBlockDef(type)?.tooltip;
  assert.ok(typeof text === 'string' && text.length > 0, `${type} has a hover text`);
  return text;
}

test("the game is 'drone'; one tick is the engine's tick, 0.01 s; a run lasts 3 minutes (180 s) and its clock turns red at 30 s", () => {
  assert.equal(DRONE_GAME_ID, 'drone');
  assert.equal(DRONE.DT, SIM_DT);
  assert.equal(DRONE.DT, 0.01);
  assert.equal(DRONE.RUN_SECONDS, 180);
  assert.equal(DRONE.RUN_SECONDS / 60, 3);
  assert.equal(DRONE.CLOCK_RED_SECONDS, 30);
  assert.deepEqual(DRONE.CODED_SPEEDS, [1, 2, 4]);
});

test('the field of the figures: the net 600 x 400 (250 high), the pilot box 300 x 100 centred 100 cm in front of it, the start pad 50 cm at (110, 100), the helipad 70 cm at (250, 100), the window row at y 250', () => {
  assert.deepEqual(DRONE.NET, { x: 600, y: 400, z: 250 });
  const box = DRONE.PILOT_BOX;
  assert.equal(box.x1 - box.x0, 300);
  assert.equal(box.y1 - box.y0, 100);
  assert.equal((box.x0 + box.x1) / 2, DRONE.NET.x / 2);
  assert.equal(box.y1, -100);
  // the pilot's eye: in the middle of the box, 150 cm up
  assert.deepEqual(DRONE.PILOT_EYE, { x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, z: 150 });
  assert.deepEqual(DRONE.START_PAD, { x: 110, y: 100, size: 50 });
  assert.deepEqual(DRONE.HELIPAD, { x: 250, y: 100, size: 70 });
  assert.equal(DRONE.WINDOW_ROW_Y, 250);
  // (rules §2, shown in the Rules window: the simulated drone fits the box of a real one)
  assert.deepEqual(DRONE.RULE_BOX, [22, 22, 10]);
  assert.ok(2 * DRONE.DRONE_RADIUS <= DRONE.RULE_BOX[0] && DRONE.DRONE_HEIGHT <= DRONE.RULE_BOX[2]);
});

test('the four windows: centres at x 110 / 230 / 350 / 470, openings 80 / 70 / 60 / 50, bottom edges 25 / 55 / 85 / 115, centres 65 / 90 / 115 / 140 high (bottom + opening / 2), 10 / 15 / 20 / 25 points', () => {
  assert.deepEqual(
    DRONE.WINDOWS.map((w) => w.n),
    [1, 2, 3, 4],
  );
  assert.deepEqual(
    DRONE.WINDOWS.map((w) => w.x),
    [110, 230, 350, 470],
  );
  assert.deepEqual(
    DRONE.WINDOWS.map((w) => w.opening),
    [80, 70, 60, 50],
  );
  assert.deepEqual(
    DRONE.WINDOWS.map((w) => w.bottom),
    [25, 55, 85, 115],
  );
  assert.deepEqual(
    DRONE.WINDOWS.map((w) => w.bottom + w.opening / 2),
    [65, 90, 115, 140],
  );
  assert.deepEqual(
    DRONE.WINDOWS.map((w) => w.points),
    [10, 15, 20, 25],
  );
  // smaller and higher from window 1 to window 4 (rules §3)
  for (let i = 1; i < 4; i++) {
    assert.ok(DRONE.WINDOWS[i].opening < DRONE.WINDOWS[i - 1].opening);
    assert.ok(DRONE.WINDOWS[i].bottom > DRONE.WINDOWS[i - 1].bottom);
  }
});

test('the ball rail from x 335 to 515 at y 150, 100 cm in front of the windows; six holders 30 cm apart from 350 to 500, their tops 95 cm high; red, blue, red, blue, red, blue; balls of 7 cm', () => {
  assert.equal(DRONE.RAIL.y, 150);
  assert.equal(DRONE.WINDOW_ROW_Y - DRONE.RAIL.y, 100);
  assert.equal(DRONE.RAIL.x0, 335);
  assert.equal(DRONE.RAIL.x1, 515);
  assert.deepEqual(DRONE.HOLDERS_X, [350, 380, 410, 440, 470, 500]);
  for (let i = 1; i < DRONE.HOLDERS_X.length; i++) assert.equal(DRONE.HOLDERS_X[i] - DRONE.HOLDERS_X[i - 1], 30);
  // the rail runs in front of windows 3 and 4 and holds every holder
  assert.ok(DRONE.RAIL.x0 < DRONE.HOLDERS_X[0] && DRONE.HOLDERS_X[5] < DRONE.RAIL.x1);
  assert.equal(DRONE.HOLDER_TOP, 95);
  assert.deepEqual(DRONE.BALL_COLOURS, ['red', 'blue', 'red', 'blue', 'red', 'blue']);
  assert.equal(DRONE.BALL_DIAMETER, 7);
  // the seat: the middle of a ball 98 cm high, its top at 101.5
  assert.equal(DRONE.HOLDER_TOP + DRONE.BALL_SEAT, 98);
  assert.equal(DRONE.HOLDER_TOP + DRONE.BALL_SEAT + DRONE.BALL_DIAMETER / 2, 101.5);
});

test('the maxima: take-off 10 + windows 10 + 15 + 20 + 25 + three red balls 30 + landing 20 + bonus 20 = 150 for a manual run, doubled to 300 for a coded run', () => {
  const P = DRONE.POINTS;
  assert.deepEqual(P, { takeOff: 10, redBall: 10, blueBall: -10, landing: 20, bonus: 20, restart: -5 });
  const red = DRONE.BALL_COLOURS.filter((colour) => colour === 'red').length;
  assert.equal(red, 3);
  const windows = DRONE.WINDOWS.reduce((sum, w) => sum + w.points, 0);
  assert.equal(windows, 70);
  assert.equal(P.takeOff + windows + red * P.redBall + P.landing + P.bonus, 150);
  assert.equal(DRONE.MAX_MANUAL, 150);
  assert.equal(DRONE.CODED_FACTOR, 2);
  assert.equal(DRONE.MAX_CODED, DRONE.MAX_MANUAL * DRONE.CODED_FACTOR);
  assert.equal(DRONE.MAX_CODED, 300);
});

test('the flight numbers of the design: 100 cm/s, 60 cm/s up or down, 90 degrees per second, keys at 60 % and 25 % with Shift; take-off to 80 cm at 50 cm/s after 0.5 s, landing at 40 cm/s; give-up after 1 s', () => {
  assert.equal(DRONE.MAX_SPEED, 100);
  assert.equal(DRONE.MAX_CLIMB, 60);
  assert.equal(DRONE.MAX_YAW_RATE, 90);
  assert.equal(DRONE.KEY_SHARE * DRONE.MAX_SPEED, 60);
  assert.equal(DRONE.FINE_SHARE * DRONE.MAX_SPEED, 25);
  assert.equal(DRONE.SPIN_UP, 0.5);
  assert.equal(DRONE.TAKEOFF_HEIGHT, 80);
  assert.equal(DRONE.TAKEOFF_SPEED, 50);
  assert.equal(DRONE.LANDING_SPEED, 40);
  assert.equal(DRONE.GIVE_UP, 1);
  assert.equal(DRONE.SETTLE, 0.3);
  // the times are whole numbers of ticks
  for (const seconds of [DRONE.SPIN_UP, DRONE.SETTLE, DRONE.GIVE_UP, DRONE.WASH_DWELL, DRONE.RUN_SECONDS]) {
    assert.ok(Math.abs(seconds / DRONE.DT - Math.round(seconds / DRONE.DT)) < 1e-9, `${seconds} s is a whole number of ticks`);
  }
  // the speed of a fly block stays within the speeds of the sticks
  assert.ok(DRONE.MIN_MOVE_SPEED < DRONE.MOVE_SPEED && DRONE.MOVE_SPEED < DRONE.MAX_MOVE_SPEED);
  assert.equal(DRONE.MAX_MOVE_SPEED, DRONE.MAX_SPEED);
  assert.ok(DRONE.TURN_RATE <= DRONE.MAX_YAW_RATE);
});

test("the blocks' defaults are the table's: fly 50 cm (FLY_DEFAULT), turn 90 degrees (TURN_DEFAULT), set speed 50 cm/s (MOVE_SPEED)", () => {
  assert.equal(slotDefault('drone_fly', 'DISTANCE'), DRONE.FLY_DEFAULT);
  assert.equal(slotDefault('drone_turn', 'ANGLE'), DRONE.TURN_DEFAULT);
  assert.equal(slotDefault('drone_set_speed', 'SPEED'), DRONE.MOVE_SPEED);
  assert.deepEqual([DRONE.FLY_DEFAULT, DRONE.TURN_DEFAULT, DRONE.MOVE_SPEED], [50, 90, 50]);
});

test('the hover texts name the numbers of the table: take off to 80 cm (from the top of a frame or the rail at least 20 cm higher), fly gives up after 1 second, set speed 10 to 100 cm/s (50 at the start; up and down at most 60), turns at 60 degrees per second - in English and in French', () => {
  assert.match(tooltip('drone_take_off'), new RegExp(`up to ${DRONE.TAKEOFF_HEIGHT} cm above the floor \\(from the top of a frame or the rail: at least ${DRONE.TAKEOFF_MIN_CLIMB} cm higher\\)`));
  assert.match(tooltip('drone_fly'), new RegExp(`gives up after ${DRONE.GIVE_UP} second without getting closer`));
  assert.match(tooltip('drone_set_speed'), new RegExp(`${DRONE.MIN_MOVE_SPEED} to ${DRONE.MAX_MOVE_SPEED} cm/s \\(${DRONE.MOVE_SPEED} at the start of a run\\), up and down at most ${DRONE.MAX_CLIMB} cm/s`));
  assert.match(tooltip('drone_set_speed'), new RegExp(`${DRONE.TURN_RATE} degrees per second`));
  assert.match(FR_BLOCKS.drone_take_off.tooltip ?? '', new RegExp(`jusqu’à ${DRONE.TAKEOFF_HEIGHT} cm au-dessus du sol \\(depuis le haut d’un cadre ou du rail\u00a0: au moins ${DRONE.TAKEOFF_MIN_CLIMB} cm plus haut\\)`));
  assert.match(FR_BLOCKS.drone_fly.tooltip ?? '', new RegExp(`après ${DRONE.GIVE_UP} seconde sans se rapprocher`));
  assert.match(FR_BLOCKS.drone_set_speed.tooltip ?? '', new RegExp(`de ${DRONE.MIN_MOVE_SPEED} à ${DRONE.MAX_MOVE_SPEED} cm/s \\(${DRONE.MOVE_SPEED} au début d’une manche\\), au plus ${DRONE.MAX_CLIMB} cm/s vers le haut ou vers le bas`));
  assert.match(FR_BLOCKS.drone_set_speed.tooltip ?? '', new RegExp(`${DRONE.TURN_RATE} degrés par seconde`));
  // (the speed of a fly block counts for the fly under way too, so not "the next" ones only)
  assert.doesNotMatch(tooltip('drone_set_speed'), /next/);
  assert.doesNotMatch(FR_BLOCKS.drone_set_speed.tooltip ?? '', /prochains/);
  // and no other number: every number of the sixteen texts is one of these (or the 0 of the height on the floor)
  const allowed = new Set([0, DRONE.TAKEOFF_HEIGHT, DRONE.TAKEOFF_MIN_CLIMB, DRONE.GIVE_UP, DRONE.MIN_MOVE_SPEED, DRONE.MAX_MOVE_SPEED, DRONE.MOVE_SPEED, DRONE.MAX_CLIMB, DRONE.TURN_RATE]);
  for (const type of DRONE_BLOCKS) {
    for (const text of [tooltip(type), FR_BLOCKS[type]?.tooltip ?? '']) {
      assert.ok(text.length > 0, `${type} has a French hover text`);
      for (const number of text.match(/\d+(?:[.,]\d+)?/g) ?? []) assert.ok(allowed.has(Number(number.replace(',', '.'))), `${type}: ${number} in "${text}"`);
    }
  }
});
