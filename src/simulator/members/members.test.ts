/**
 * Member codes, advanced codes and the server's side of the Examples window.
 *
 *   - how a typed code is tidied up (code-format.mjs)
 *   - the fingerprint of a code (code-fingerprint.mjs), against a value worked out independently
 *   - what the server answers (unlock.ts): no code, a right code, a wrong one, a broken request,
 *     a request that is too large, a cancelled code, examples that are open to everyone
 *   - who sees what: a visitor, a member code and an advanced code - and that an example kept
 *     for advanced codes only is in no answer but the one to an advanced code
 *   - nine games behind one address: each game's examples for each kind of visitor, nothing of
 *     another game in an answer, a request that names no game, one that names an unknown
 *     one, and the count of wrong codes across the games
 *   - the courtesy limit on wrong codes, what it keeps when its memory is full, and the address
 *     it counts (an IPv6 address by its network, its /64)
 *   - the owner's file (content/simulator-codes.ts) and the list of examples
 *   - the address of the website itself (src/app/api/simulator/unlock/route.ts), with the owner's lists
 *   - from 12 December 2026: the students' codes of the registration portal - and the ones it
 *     said "ok" to a moment ago, let in again for five minutes without asking it
 *   - the script that makes new codes (scripts/generate-simulator-codes.mjs): its fingerprints
 *     are the server's, it never writes a code into the repository, it changes one list of
 *     codes at a time and leaves everything else in the file alone
 */
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, mock, test, type TestContext } from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  advancedSimulatorCodes,
  examplesForAdvancedCodesOnly,
  examplesOpenToEveryone,
  nextAdvancedSimulatorCodeNumber,
  nextSimulatorCodeNumber,
  simulatorCodes,
} from '../../../content/simulator-codes';
import { addToListFile, emptyListFile, freshListFile, main as generateCodes, makeCodes, readListFile } from '../../../scripts/generate-simulator-codes.mjs';
import { GET as routeGet, POST as routePost } from '../../app/api/simulator/unlock/route';
import { DRONE_GAME_ID } from '../drone/numbers';
import { EXAMPLE_LEVELS as DRONE_LEVELS, SAMPLE_CATALOG as DRONE_CATALOG } from '../drone/sample-catalog';
import { SAMPLE_PROGRAMS as DRONE_PROGRAMS } from '../drone/samples';
import { readCards, rowProblem } from '../fire-cadet/cards';
import { fireCadetGame } from '../fire-cadet/game';
import { EXAMPLE_LEVELS as CADET_LEVELS, SAMPLE_CATALOG as CADET_CATALOG } from '../fire-cadet/sample-catalog';
import { SAMPLE_PROGRAMS as CADET_PROGRAMS } from '../fire-cadet/samples';
import { practiceMapNumber, readMapCode } from '../fire-cadet/scenario';
import { fireChiefGame } from '../fire-chief/game';
import { EXAMPLE_LEVELS as CHIEF_LEVELS, SAMPLE_CATALOG as CHIEF_CATALOG } from '../fire-chief/sample-catalog';
import { SAMPLE_PROGRAMS as CHIEF_PROGRAMS } from '../fire-chief/samples';
import { fireFighterGame } from '../fire-fighter/game';
import { EXAMPLE_LEVELS as FIGHTER_LEVELS, SAMPLE_CATALOG as FIGHTER_CATALOG } from '../fire-fighter/sample-catalog';
import { SAMPLE_PROGRAMS as FIGHTER_PROGRAMS } from '../fire-fighter/samples';
import { fireRescueGame } from '../fire-rescue/game';
import { EXAMPLE_LEVELS, SAMPLE_CATALOG } from '../fire-rescue/sample-catalog';
import { FULL_MISSION_SAMPLE, SAMPLE_PROGRAMS } from '../fire-rescue/samples';
import { lockerRoomGame } from '../locker-room/game';
import { EXAMPLE_LEVELS as LOCKER_LEVELS, SAMPLE_CATALOG as LOCKER_CATALOG } from '../locker-room/sample-catalog';
import { SAMPLE_PROGRAMS as LOCKER_PROGRAMS } from '../locker-room/samples';
import { logistiqueGame } from '../logistique-intelligente/game';
import { EXAMPLE_LEVELS as LOGI_LEVELS, SAMPLE_CATALOG as LOGI_CATALOG } from '../logistique-intelligente/sample-catalog';
import { SAMPLE_PROGRAMS as LOGI_PROGRAMS } from '../logistique-intelligente/samples';
import { robotEnFeteGame } from '../robot-en-fete/game';
import { EXAMPLE_LEVELS as FETE_LEVELS, SAMPLE_CATALOG as FETE_CATALOG } from '../robot-en-fete/sample-catalog';
import { SAMPLE_PROGRAMS as FETE_PROGRAMS } from '../robot-en-fete/samples';
import { EXAMPLES_GAMES } from '../ui/member-unlock';
import { warehouseSortGame } from '../warehouse-sort/game';
import { EXAMPLE_LEVELS as SORT_LEVELS, SAMPLE_CATALOG as SORT_CATALOG } from '../warehouse-sort/sample-catalog';
import { SAMPLE_PROGRAMS as SORT_PROGRAMS } from '../warehouse-sort/samples';
import { ALL_GAMES, DRONE, FIRE_CADET, FIRE_CHIEF, FIRE_FIGHTER, FIRE_RESCUE, LOCKER_ROOM, LOGISTIQUE_INTELLIGENTE, ROBOT_EN_FETE, WAREHOUSE_SORT } from './all-examples';
import { FINGERPRINT_BYTES, FINGERPRINT_PATTERN, FINGERPRINT_ROUNDS, FINGERPRINT_SALT, fingerprintOf } from './code-fingerprint.mjs';
import { CODE_ALPHABET, CODE_EXAMPLE, CODE_LENGTH, CODE_PREFIX, formatCode, maskCode, normalizeCode } from './code-format.mjs';
import { PORTAL_PLACES, RECENT_OK_MS, RecentOk } from './portal-check';
import { RUN_LOCK_FROM } from './run-lock-date';
import {
  addressToCount,
  AttemptLimiter,
  FingerprintCap,
  GAME_WHEN_NONE_IS_NAMED,
  handleUnlockRequest,
  isMemberCode,
  kindOfCode,
  MAX_BODY_BYTES,
  mistakesInSetup,
  PortalShare,
  RECENT_REFUSAL_MS,
  RecentRefusals,
  type CodeEntry,
  type GameExamples,
  type PortalAnswer,
  type RecentPortalOk,
  type RecentQuietRefusals,
  type UnlockedExample,
  type UnlockRequest,
  type UnlockResponse,
  type UnlockSetup,
} from './unlock';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/**
 * Most tests of this file were written while Fire Rescue was the only game, and they still try
 * every rule on its seven examples: ALL_EXAMPLES, ALL_LEVELS, MENU_ORDER, ALL_CARDS and
 * ALL_HEADINGS are Fire Rescue's, and a setup made with rescueOnly() knows no other game.
 * What more games change is tried in "nine games behind one address", further down, and in
 * the tests of the owner's file and of the website's address, which go through every game.
 */
const ALL_EXAMPLES = FIRE_RESCUE.examples;
const ALL_LEVELS = FIRE_RESCUE.levels;

/** The "games" of a setup that has Fire Rescue alone - with all its examples, or with the ones given. */
const rescueOnly = (examples: readonly UnlockedExample[] = ALL_EXAMPLES): GameExamples[] => [{ game: 'fire-rescue', examples, levels: ALL_LEVELS }];

const MENU_ORDER = ['hello', 'line-follow', 'gripper-demo', 'one-bucket', 'one-person', 'smart-bucket', 'full-mission'];

/** Every card and every heading, as the server sends them when nothing is hidden. */
const ALL_CARDS = SAMPLE_CATALOG.map(({ id, title, level }) => ({ id, title, level }));
const ALL_HEADINGS = EXAMPLE_LEVELS.map(({ id, title, about }) => ({ id, title, about }));

// =============================================================================================
// What a code looks like
// =============================================================================================

describe('member codes: format', () => {
  test('the alphabet has no look-alikes', () => {
    assert.equal(CODE_ALPHABET.length, 31);
    assert.equal(new Set(CODE_ALPHABET).size, 31, 'no character twice');
    for (const lookAlike of '0O1IL') assert.ok(!CODE_ALPHABET.includes(lookAlike), `no "${lookAlike}"`);
    assert.match(CODE_ALPHABET, /^[2-9A-Z]+$/);
    assert.equal(CODE_LENGTH, 8);
    assert.equal(CODE_PREFIX, 'FIRE');
  });

  test('a typed code is tidied up: trimmed, capitals, no spaces or dashes, the word FIRE optional', () => {
    const same = [
      'FIRE-7K2M-9QXD',
      'fire-7k2m-9qxd',
      '  FIRE-7K2M-9QXD  ',
      '\tFIRE-7K2M-9QXD\n',
      'FIRE 7K2M 9QXD',
      'fire7k2m9qxd',
      '7K2M9QXD',
      '7k2m-9qxd',
      ' 7K2M 9QXD ',
      'F I R E - 7 K 2 M - 9 Q X D',
      'FIRE–7K2M—9QXD', // an en dash and an em dash, as a phone keyboard or a text program writes them
      'FIRE 7K2M 9QXD', // no-break spaces, as copied from a web page
      'FIRE-7K2M-9QXD​', // an invisible character a chat app added
    ];
    for (const typed of same) assert.equal(normalizeCode(typed), '7K2M9QXD', JSON.stringify(typed));
  });

  test('what cannot be a code gives null', () => {
    const notCodes: unknown[] = [
      '',
      '   ',
      'FIRE',
      'FIRE-7K2M',
      'FIRE-7K2M-9QX', // one short
      'FIRE-7K2M-9QXDD', // one long
      'FIRE-7K2M-9QX0', // a zero
      'FIRE-7K2M-9QXO', // the letter O
      'FIRE-1K2M-9QXD', // a one
      'FIRE-IK2M-9QXD', // the letter I
      'FIRE-LK2M-9QXD', // the letter L
      'FIRE-7K2M-9QX!',
      'FIRE-7K2M-9QXÉ',
      'WATER-7K2M-9QXD',
      'FIREFIRE7K2M9QXD',
      'x'.repeat(65),
      `FIRE-7K2M-9QXD${' '.repeat(60)}`, // longer than anything that is looked at
      null,
      undefined,
      12345678,
      ['FIRE-7K2M-9QXD'],
      { code: 'FIRE-7K2M-9QXD' },
    ];
    for (const typed of notCodes) assert.equal(normalizeCode(typed), null, JSON.stringify(typed));
  });

  test('a code is written FIRE-XXXX-XXXX, and shown with its second half hidden', () => {
    assert.equal(formatCode('7K2M9QXD'), 'FIRE-7K2M-9QXD');
    assert.equal(normalizeCode(formatCode('7K2M9QXD')), '7K2M9QXD');
    assert.equal(maskCode('7K2M9QXD'), 'FIRE-7K2M-••••');
    assert.ok(!maskCode('7K2M9QXD').includes('9QXD'));
    assert.equal(formatCode(normalizeCode(CODE_EXAMPLE) ?? ''), CODE_EXAMPLE, 'the example in the texts has the shape of a code');
  });
});

// =============================================================================================
// The fingerprint
// =============================================================================================

describe('member codes: fingerprint', () => {
  test('known answers (PBKDF2-HMAC-SHA256, worked out separately with Python hashlib)', async () => {
    // hashlib.pbkdf2_hmac('sha256', b'7K2M9QXD', b'makexlebanon.com/simulator/member-code/v1', 200000, 32).hex()
    assert.equal(await fingerprintOf('7K2M9QXD'), '706124f397b70655ede618cd5f4a62d8f4c4279a037fcb05a2693fd934e2b65b');
    assert.equal(await fingerprintOf('ABCDEFGH'), 'ec75359bdb85f7821089f6d1e3964dde082c2ec772b9f7ca683452b3d043ff68');
  });

  test('the salt, the rounds and the length are the ones every handed-out code was made with', () => {
    // Changing one of these makes every member code stop working. If that is really meant,
    // make new codes with the script (--replace), hand them out again, and change this test.
    assert.equal(FINGERPRINT_SALT, 'makexlebanon.com/simulator/member-code/v1');
    assert.equal(FINGERPRINT_ROUNDS, 200_000);
    assert.ok(FINGERPRINT_ROUNDS >= 100_000);
    assert.equal(FINGERPRINT_BYTES, 32);
  });

  test('a fingerprint is 64 hex digits, the same every time, and different for every code', async () => {
    const one = await fingerprintOf('7K2M9QXD');
    assert.match(one, FINGERPRINT_PATTERN);
    assert.match(one, /^[0-9a-f]{64}$/);
    assert.equal(await fingerprintOf('7K2M9QXD'), one);
    assert.notEqual(await fingerprintOf('7K2M9QXE'), one);
    assert.ok(!one.toUpperCase().includes('7K2M9QXD'));
  });

  test('only the 8 tidied-up characters are accepted: what was typed must go through normalizeCode first', async () => {
    for (const bad of ['FIRE-7K2M-9QXD', '7k2m9qxd', '7K2M9QX', '7K2M9QX0', '', 42, null]) {
      await assert.rejects(fingerprintOf(bad as string), TypeError, JSON.stringify(bad));
    }
  });
});

// =============================================================================================
// The list of examples
// =============================================================================================

describe('the list of examples', () => {
  test('the catalog lists the seven examples in the order of the Examples window, with id, title and level only', () => {
    assert.deepEqual(
      SAMPLE_CATALOG.map((card) => card.id),
      MENU_ORDER,
    );
    for (const card of SAMPLE_CATALOG) {
      assert.deepEqual(Object.keys(card).sort(), ['id', 'level', 'title'], `${card.id}: nothing but id, title and level`);
      assert.ok(card.title.length > 3);
      assert.ok(['starter', 'intermediate', 'advanced'].includes(card.level));
    }
    assert.deepEqual(
      SAMPLE_CATALOG.map((card) => card.level),
      ['starter', 'starter', 'starter', 'intermediate', 'intermediate', 'advanced', 'advanced'],
    );
    assert.equal(new Set(SAMPLE_CATALOG.map((card) => card.title)).size, 7, 'no title twice');
  });

  test('every level has a heading, in the order of the Examples window', () => {
    assert.deepEqual(
      EXAMPLE_LEVELS.map((level) => level.id),
      ['starter', 'intermediate', 'advanced'],
    );
    for (const level of EXAMPLE_LEVELS) {
      assert.deepEqual(Object.keys(level).sort(), ['about', 'id', 'title'], `${level.id}: nothing but id, title and about`);
      assert.ok(level.title.length > 3 && level.about.length > 3, level.id);
    }
    assert.deepEqual(
      EXAMPLE_LEVELS.map((level) => level.title),
      ['Starter', 'Intermediate', 'Advanced'],
    );
    for (const card of SAMPLE_CATALOG) assert.ok(EXAMPLE_LEVELS.some((level) => level.id === card.level), `${card.id} stands under a heading`);
    assert.equal(ALL_LEVELS, EXAMPLE_LEVELS, 'the server hands out these headings');
  });

  test('every example of the catalog has its program and description on the server, and the titles agree', () => {
    assert.deepEqual(
      ALL_EXAMPLES.map((example) => example.id),
      MENU_ORDER,
    );
    assert.deepEqual(new Set(ALL_EXAMPLES), new Set([...SAMPLE_PROGRAMS, FULL_MISSION_SAMPLE]), 'the six samples and the full mission, nothing else');
    ALL_EXAMPLES.forEach((example, i) => {
      assert.equal(example.title, SAMPLE_CATALOG[i].title);
      assert.equal(example.level, SAMPLE_CATALOG[i].level);
      assert.ok(example.description.length > 40, example.id);
      assert.ok((example.program.blocks?.blocks ?? []).length > 0, example.id);
    });
  });

  test('the full mission says honestly what it is', () => {
    assert.match(FULL_MISSION_SAMPLE.title, /^Full mission/);
    assert.match(FULL_MISSION_SAMPLE.title, /default combination/);
    assert.match(FULL_MISSION_SAMPLE.description, /complete solution/i);
    assert.match(FULL_MISSION_SAMPLE.description, /180 ONLY on the default combination/);
  });

  test('the server holds the examples of nine games, each under the name of its game', () => {
    assert.deepEqual(ALL_GAMES, [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET, FIRE_FIGHTER, ROBOT_EN_FETE, LOGISTIQUE_INTELLIGENTE, DRONE]);
    assert.deepEqual(
      ALL_GAMES.map((game) => game.game),
      ['fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-cadet', 'fire-fighter', 'robot-en-fete', 'logistique-intelligente', 'drone'],
    );
    // the name in a request is the id of the game (what its page is built around)
    assert.equal(FIRE_RESCUE.game, fireRescueGame.id);
    assert.equal(FIRE_CHIEF.game, fireChiefGame.id);
    assert.equal(WAREHOUSE_SORT.game, warehouseSortGame.id);
    assert.equal(LOCKER_ROOM.game, lockerRoomGame.id);
    assert.equal(FIRE_CADET.game, fireCadetGame.id);
    assert.equal(FIRE_FIGHTER.game, fireFighterGame.id);
    assert.equal(ROBOT_EN_FETE.game, robotEnFeteGame.id);
    assert.equal(LOGISTIQUE_INTELLIGENTE.game, logistiqueGame.id);
    // (the Drone has no game.ts: its id is DRONE_GAME_ID, the name of its palette, its examples and its storage keys)
    assert.equal(DRONE.game, DRONE_GAME_ID);
    // the names a page of the website can ask with are exactly these
    assert.deepEqual([...EXAMPLES_GAMES], ['fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-cadet', 'fire-fighter', 'robot-en-fete', 'logistique-intelligente', 'drone']);
    // a request that names no game is about Fire Rescue: pages loaded before there was a second game ask like that
    assert.equal(GAME_WHEN_NONE_IS_NAMED, 'fire-rescue');
    assert.ok(ALL_GAMES.some((game) => game.game === GAME_WHEN_NONE_IS_NAMED));
  });

  test('Fire Chief: its six examples in the order of its catalog, with program and description, under headings of its own', () => {
    assert.deepEqual(
      FIRE_CHIEF.examples.map((example) => example.id),
      ['chief-first-wall', 'chief-count-lines', 'chief-flame-fan', 'chief-wall-follow', 'chief-face-flame', 'chief-full-mission'],
    );
    assert.deepEqual(
      FIRE_CHIEF.examples.map((example) => example.level),
      ['starter', 'starter', 'starter', 'intermediate', 'intermediate', 'advanced'],
    );
    assert.deepEqual(new Set(FIRE_CHIEF.examples), new Set(CHIEF_PROGRAMS), 'the six programs of samples.ts, nothing else');
    FIRE_CHIEF.examples.forEach((example, i) => {
      assert.equal(example.id, CHIEF_CATALOG[i].id);
      assert.equal(example.title, CHIEF_CATALOG[i].title);
      assert.equal(example.level, CHIEF_CATALOG[i].level);
      assert.ok(example.description.length > 40, example.id);
      assert.ok((example.program.blocks?.blocks ?? []).length > 0, example.id);
    });
    assert.equal(FIRE_CHIEF.levels, CHIEF_LEVELS, 'the server hands out the headings of Fire Chief');
    assert.deepEqual(
      CHIEF_LEVELS.map((level) => level.title),
      ['Starter', 'Intermediate', 'Advanced'],
    );
    for (const level of CHIEF_LEVELS) assert.deepEqual(Object.keys(level).sort(), ['about', 'id', 'title'], level.id);
    for (const card of CHIEF_CATALOG) {
      assert.deepEqual(Object.keys(card).sort(), ['id', 'level', 'title'], `${card.id}: nothing but id, title and level`);
      assert.ok(CHIEF_LEVELS.some((level) => level.id === card.level), `${card.id} stands under a heading`);
    }
  });

  test('Warehouse Sort: its six examples in the order of its catalog, with program and description, under headings of its own', () => {
    assert.deepEqual(
      WAREHOUSE_SORT.examples.map((example) => example.id),
      ['sort-leave-start', 'sort-white-line', 'sort-cube-colour', 'sort-one-cube', 'sort-two-cubes', 'sort-all-cubes'],
    );
    assert.deepEqual(
      WAREHOUSE_SORT.examples.map((example) => example.level),
      ['starter', 'starter', 'starter', 'intermediate', 'intermediate', 'advanced'],
    );
    assert.deepEqual(new Set(WAREHOUSE_SORT.examples), new Set(SORT_PROGRAMS), 'the six programs of samples.ts, nothing else');
    WAREHOUSE_SORT.examples.forEach((example, i) => {
      assert.equal(example.id, SORT_CATALOG[i].id);
      assert.equal(example.title, SORT_CATALOG[i].title);
      assert.equal(example.level, SORT_CATALOG[i].level);
      assert.ok(example.description.length > 40, example.id);
      assert.ok((example.program.blocks?.blocks ?? []).length > 0, example.id);
    });
    assert.equal(WAREHOUSE_SORT.levels, SORT_LEVELS, 'the server hands out the headings of Warehouse Sort');
    assert.deepEqual(
      SORT_LEVELS.map((level) => level.title),
      ['Starter', 'Intermediate', 'Advanced'],
    );
    for (const level of SORT_LEVELS) assert.deepEqual(Object.keys(level).sort(), ['about', 'id', 'title'], level.id);
    for (const card of SORT_CATALOG) {
      assert.deepEqual(Object.keys(card).sort(), ['id', 'level', 'title'], `${card.id}: nothing but id, title and level`);
      assert.ok(SORT_LEVELS.some((level) => level.id === card.level), `${card.id} stands under a heading`);
      assert.match(card.id, /^sort-/, 'every id of Warehouse Sort begins with "sort-"');
    }
  });

  test('Locker Room: its six examples in the order of its catalog, with program and description, under headings of its own', () => {
    assert.deepEqual(
      LOCKER_ROOM.examples.map((example) => example.id),
      ['locker-to-station', 'locker-follow-line', 'locker-read-card', 'locker-team-cube', 'locker-two-tokens', 'locker-whole-mission'],
    );
    assert.deepEqual(
      LOCKER_ROOM.examples.map((example) => example.level),
      ['starter', 'starter', 'starter', 'intermediate', 'intermediate', 'advanced'],
    );
    assert.deepEqual(new Set(LOCKER_ROOM.examples), new Set(LOCKER_PROGRAMS), 'the six programs of samples.ts, nothing else');
    LOCKER_ROOM.examples.forEach((example, i) => {
      assert.equal(example.id, LOCKER_CATALOG[i].id);
      assert.equal(example.title, LOCKER_CATALOG[i].title);
      assert.equal(example.level, LOCKER_CATALOG[i].level);
      assert.ok(example.description.length > 40, example.id);
      assert.ok((example.program.blocks?.blocks ?? []).length > 0, example.id);
    });
    assert.equal(LOCKER_ROOM.levels, LOCKER_LEVELS, 'the server hands out the headings of Locker Room');
    assert.deepEqual(
      LOCKER_LEVELS.map((level) => level.title),
      ['Starter', 'Intermediate', 'Advanced'],
    );
    for (const level of LOCKER_LEVELS) assert.deepEqual(Object.keys(level).sort(), ['about', 'id', 'title'], level.id);
    for (const card of LOCKER_CATALOG) {
      assert.deepEqual(Object.keys(card).sort(), ['id', 'level', 'title'], `${card.id}: nothing but id, title and level`);
      assert.ok(LOCKER_LEVELS.some((level) => level.id === card.level), `${card.id} stands under a heading`);
      assert.match(card.id, /^locker-/, 'every id of Locker Room begins with "locker-"');
    }
  });

  test('Fire Cadet: its six examples in the order of its catalog, each a row of cards for one practice map with its description, under headings of its own', () => {
    assert.deepEqual(
      FIRE_CADET.examples.map((example) => example.id),
      ['cadet-three-forward', 'cadet-there-and-back', 'cadet-turn-around', 'cadet-two-rescues', 'cadet-round-the-sign', 'cadet-all-four'],
    );
    assert.deepEqual(
      FIRE_CADET.examples.map((example) => example.level),
      ['starter', 'starter', 'starter', 'intermediate', 'intermediate', 'advanced'],
    );
    assert.deepEqual(new Set(FIRE_CADET.examples), new Set(CADET_PROGRAMS), 'the six programs of samples.ts, nothing else');
    FIRE_CADET.examples.forEach((example, i) => {
      assert.equal(example.id, CADET_CATALOG[i].id);
      assert.equal(example.title, CADET_CATALOG[i].title);
      assert.equal(example.level, CADET_CATALOG[i].level);
      assert.ok(example.description.length > 40, example.id);
      // its program is a row of mTiny coding cards, not blocks: valid as it stands, and made for one practice map
      const program = example.program as { format?: unknown; cards?: unknown; field?: unknown; blocks?: unknown };
      assert.equal(program.format, 'mtiny-cards', example.id);
      assert.equal(program.blocks, undefined, `${example.id}: no blocks`);
      const row = readCards(program);
      assert.ok(row.length > 0, `${example.id}: a row of cards`);
      assert.deepEqual(row, program.cards, `${example.id}: read back unchanged, so the row is valid`);
      assert.equal(rowProblem(row), null, example.id);
      const map = readMapCode(String(program.field));
      assert.ok(map.ok && practiceMapNumber(map.scenario) !== null, `${example.id}: "field" is a practice map`);
    });
    assert.equal(FIRE_CADET.levels, CADET_LEVELS, 'the server hands out the headings of Fire Cadet');
    assert.deepEqual(
      CADET_LEVELS.map((level) => level.title),
      ['Starter', 'Intermediate', 'Advanced'],
    );
    for (const level of CADET_LEVELS) assert.deepEqual(Object.keys(level).sort(), ['about', 'id', 'title'], level.id);
    for (const card of CADET_CATALOG) {
      assert.deepEqual(Object.keys(card).sort(), ['id', 'level', 'title'], `${card.id}: nothing but id, title and level`);
      assert.ok(CADET_LEVELS.some((level) => level.id === card.level), `${card.id} stands under a heading`);
      assert.match(card.id, /^cadet-/, 'every id of Fire Cadet begins with "cadet-"');
    }
  });

  test('Fire Fighter: its six examples in the order of its catalog, each a block program with its description, under headings of its own', () => {
    assert.deepEqual(
      FIRE_FIGHTER.examples.map((example) => example.id),
      ['fighter-first-grab', 'fighter-line-to-t', 'fighter-yellow-x', 'fighter-left-bay', 'fighter-right-bay', 'fighter-whole-mission'],
    );
    assert.deepEqual(
      FIRE_FIGHTER.examples.map((example) => example.level),
      ['starter', 'starter', 'starter', 'intermediate', 'intermediate', 'advanced'],
    );
    assert.deepEqual(new Set(FIRE_FIGHTER.examples), new Set(FIGHTER_PROGRAMS), 'the six programs of samples.ts, nothing else');
    FIRE_FIGHTER.examples.forEach((example, i) => {
      assert.equal(example.id, FIGHTER_CATALOG[i].id);
      assert.equal(example.title, FIGHTER_CATALOG[i].title);
      assert.equal(example.level, FIGHTER_CATALOG[i].level);
      assert.ok(example.description.length > 40, example.id);
      // its program is a program of blocks, as the block editor saves it
      const program = example.program as { blocks?: { blocks?: unknown[] }; format?: unknown };
      assert.ok(Array.isArray(program.blocks?.blocks) && program.blocks.blocks.length > 0, `${example.id}: blocks`);
      assert.equal(program.format, undefined, `${example.id}: not a row of cards`);
    });
    assert.equal(FIRE_FIGHTER.levels, FIGHTER_LEVELS, 'the server hands out the headings of Fire Fighter');
    assert.deepEqual(
      FIGHTER_LEVELS.map((level) => level.title),
      ['Starter', 'Intermediate', 'Advanced'],
    );
    for (const level of FIGHTER_LEVELS) assert.deepEqual(Object.keys(level).sort(), ['about', 'id', 'title'], level.id);
    for (const card of FIGHTER_CATALOG) {
      assert.deepEqual(Object.keys(card).sort(), ['id', 'level', 'title'], `${card.id}: nothing but id, title and level`);
      assert.ok(FIGHTER_LEVELS.some((level) => level.id === card.level), `${card.id} stands under a heading`);
      assert.match(card.id, /^fighter-/, 'every id of Fire Fighter begins with "fighter-"');
    }
  });

  test('Robot en fête 2027: its six examples - those of Warehouse Sort, in French - in the order of its catalog, each a block program with its description, under French headings of its own', () => {
    assert.deepEqual(
      ROBOT_EN_FETE.examples.map((example) => example.id),
      ['fete-leave-start', 'fete-white-line', 'fete-cube-colour', 'fete-one-cube', 'fete-two-cubes', 'fete-all-cubes'],
    );
    // the examples of Warehouse Sort, place by place and level by level: "sort-" there is "fete-" here
    assert.deepEqual(
      ROBOT_EN_FETE.examples.map((example) => `${example.id.replace(/^fete-/, '')} ${example.level}`),
      WAREHOUSE_SORT.examples.map((example) => `${example.id.replace(/^sort-/, '')} ${example.level}`),
    );
    assert.deepEqual(new Set(ROBOT_EN_FETE.examples), new Set(FETE_PROGRAMS), 'the six programs of samples.ts, nothing else');
    ROBOT_EN_FETE.examples.forEach((example, i) => {
      assert.equal(example.id, FETE_CATALOG[i].id);
      assert.equal(example.title, FETE_CATALOG[i].title);
      assert.equal(example.level, FETE_CATALOG[i].level);
      assert.ok(example.description.length > 40, example.id);
      // its program is a program of blocks, the blocks of its twin in Warehouse Sort
      const program = example.program as { blocks?: { blocks?: Array<{ type: string }> }; format?: unknown };
      const twin = WAREHOUSE_SORT.examples[i].program as { blocks?: { blocks?: Array<{ type: string }> } };
      assert.ok(Array.isArray(program.blocks?.blocks) && program.blocks.blocks.length > 0, `${example.id}: blocks`);
      assert.deepEqual(program.blocks.blocks.map((block) => block.type), twin.blocks?.blocks?.map((block) => block.type), `${example.id}: the stacks of Warehouse Sort`);
      assert.equal(program.format, undefined, `${example.id}: not a row of cards`);
      // in French: no title, description or program of Warehouse Sort
      assert.notEqual(example.title, WAREHOUSE_SORT.examples[i].title);
      assert.notEqual(example.description, WAREHOUSE_SORT.examples[i].description);
      assert.notDeepEqual(example.program, WAREHOUSE_SORT.examples[i].program);
    });
    assert.equal(ROBOT_EN_FETE.levels, FETE_LEVELS, 'the server hands out the headings of Robot en fête 2027');
    assert.deepEqual(
      FETE_LEVELS.map((level) => [level.id, level.title]),
      [
        ['starter', 'Premiers pas'],
        ['intermediate', 'Intermédiaire'],
        ['advanced', 'Avancé'],
      ],
    );
    for (const level of FETE_LEVELS) assert.deepEqual(Object.keys(level).sort(), ['about', 'id', 'title'], level.id);
    for (const card of FETE_CATALOG) {
      assert.deepEqual(Object.keys(card).sort(), ['id', 'level', 'title'], `${card.id}: nothing but id, title and level`);
      assert.ok(FETE_LEVELS.some((level) => level.id === card.level), `${card.id} stands under a heading`);
      assert.match(card.id, /^fete-/, 'every id of Robot en fête 2027 begins with "fete-"');
    }
  });

  test('Logistique intelligente: its six examples in the order of its catalog, each a block program with its description, under French headings of its own', () => {
    assert.deepEqual(
      LOGISTIQUE_INTELLIGENTE.examples.map((example) => `${example.id} ${example.level}`),
      [
        'logi-ligne-croix starter',
        'logi-cube-dessus starter',
        'logi-un-cube-e8 starter',
        'logi-pile-e7 intermediate',
        'logi-empiler-e6 intermediate',
        'logi-toute-mission advanced',
      ],
    );
    assert.deepEqual(new Set(LOGISTIQUE_INTELLIGENTE.examples), new Set(LOGI_PROGRAMS), 'the six programs of samples.ts, nothing else');
    LOGISTIQUE_INTELLIGENTE.examples.forEach((example, i) => {
      assert.equal(example.id, LOGI_CATALOG[i].id);
      assert.equal(example.title, LOGI_CATALOG[i].title);
      assert.equal(example.level, LOGI_CATALOG[i].level);
      assert.ok(example.description.length > 40, example.id);
      const program = example.program as { blocks?: { blocks?: Array<{ type: string }> }; format?: unknown };
      assert.ok(Array.isArray(program.blocks?.blocks) && program.blocks.blocks.length > 0, `${example.id}: blocks`);
      assert.equal(program.format, undefined, `${example.id}: not a row of cards`);
    });
    // its headings are the French words of Tri d'entrepôt, with words after them of its own
    assert.equal(LOGISTIQUE_INTELLIGENTE.levels, LOGI_LEVELS, 'the server hands out the headings of Logistique intelligente');
    assert.deepEqual(
      LOGI_LEVELS.map((level) => [level.id, level.title]),
      FETE_LEVELS.map((level) => [level.id, level.title]),
    );
    for (const level of LOGI_LEVELS) {
      assert.deepEqual(Object.keys(level).sort(), ['about', 'id', 'title'], level.id);
      assert.ok(!FETE_LEVELS.some((other) => other.about === level.about), `${level.id}: the words after the heading are its own`);
    }
    for (const card of LOGI_CATALOG) {
      assert.deepEqual(Object.keys(card).sort(), ['id', 'level', 'title'], `${card.id}: nothing but id, title and level`);
      assert.ok(LOGI_LEVELS.some((level) => level.id === card.level), `${card.id} stands under a heading`);
      assert.match(card.id, /^logi-/, 'every id of Logistique intelligente begins with "logi-"');
    }
  });

  test('the Drone: its six examples in the order of its catalog, each a block program with its description, under headings of its own', () => {
    assert.deepEqual(
      DRONE.examples.map((example) => `${example.id} ${example.level}`),
      [
        'drone-first-hop starter',
        'drone-hop-helipad starter',
        'drone-window-one starter',
        'drone-two-windows intermediate',
        'drone-red-hover intermediate',
        'drone-every-window advanced',
      ],
    );
    assert.deepEqual(new Set(DRONE.examples), new Set(DRONE_PROGRAMS), 'the six programs of samples.ts, nothing else');
    DRONE.examples.forEach((example, i) => {
      assert.equal(example.id, DRONE_CATALOG[i].id);
      assert.equal(example.title, DRONE_CATALOG[i].title);
      assert.equal(example.level, DRONE_CATALOG[i].level);
      assert.ok(example.description.length > 40, example.id);
      // a program of blocks under the drone's own hat, "when the run starts"
      const program = example.program as { blocks?: { blocks?: Array<{ type: string }> }; format?: unknown };
      assert.deepEqual(program.blocks?.blocks?.map((block) => block.type), ['drone_when_start'], `${example.id}: one script`);
      assert.equal(program.format, undefined, `${example.id}: not a row of cards`);
    });
    // its headings are the English words of every English game, with words after them of its own
    assert.equal(DRONE.levels, DRONE_LEVELS, 'the server hands out the headings of the Drone');
    assert.deepEqual(
      DRONE_LEVELS.map((level) => [level.id, level.title]),
      FIGHTER_LEVELS.map((level) => [level.id, level.title]),
    );
    for (const level of DRONE_LEVELS) {
      assert.deepEqual(Object.keys(level).sort(), ['about', 'id', 'title'], level.id);
      assert.ok(!ALL_GAMES.some((game) => game !== DRONE && game.levels.some((other) => other.about === level.about)), `${level.id}: the words after the heading are its own`);
    }
    for (const card of DRONE_CATALOG) {
      assert.deepEqual(Object.keys(card).sort(), ['id', 'level', 'title'], `${card.id}: nothing but id, title and level`);
      assert.ok(DRONE_LEVELS.some((level) => level.id === card.level), `${card.id} stands under a heading`);
      assert.match(card.id, /^drone-/, 'every id of the Drone begins with "drone-"');
    }
  });

  test('no id and no title is used twice across the games: the owner\'s lists name an example by its id alone', () => {
    const seen = new Map<string, string>();
    for (const { game, examples } of ALL_GAMES) {
      for (const example of examples) {
        for (const name of [`the id '${example.id}'`, `the title "${example.title.toLowerCase()}"`]) {
          assert.equal(seen.get(name), undefined, `${name} is used in ${seen.get(name)} and in ${game}: one line of content/simulator-codes.ts would decide about both examples`);
          seen.set(name, game);
        }
      }
    }
    assert.equal(seen.size, 2 * (7 + 6 + 6 + 6 + 6 + 6 + 6 + 6 + 6));
    // (the website is not built with such a double either: see mistakesInSetup)
    assert.deepEqual(mistakesInSetup({ games: ALL_GAMES, advancedOnly: [] }), []);
  });
});

// =============================================================================================
// The server's answers
// =============================================================================================

/** Made-up codes: the first two are on the list of member codes, the third is on no list, the last two are advanced codes where a test says so. */
const CODE_A = 'FIRE-AAAA-2222';
const CODE_B = 'FIRE-BBBB-3333';
const CODE_NOT_LISTED = 'FIRE-CCCC-4444';
const CODE_ADVANCED = 'FIRE-DDDD-5555';
const CODE_ADVANCED_2 = 'FIRE-EEEE-6666';

/** One line of a list for a made-up code. */
async function entryFor(no: number, code: string): Promise<CodeEntry> {
  return { no, fingerprint: await fingerprintOf(normalizeCode(code) as string) };
}

/** Sentences and texts that exist only inside descriptions and programs: no refusal may carry them. */
const SECRETS = ['Hello MakeX!', 'Person here - other square', 'Mission complete!', 'A first program', 'reads its colour with the colour sensor', 'A complete solution'];

/** A request as the simulator's page sends it: POST, JSON, from one address. */
function post(body: unknown, client: string | null = '10.0.0.1', contentType: string | null = 'application/json'): UnlockRequest {
  return { method: 'POST', body: typeof body === 'string' || body === null ? body : JSON.stringify(body), contentType, client };
}

/** What names an example or a heading, of any game: every title, every id, the headings and the words after them - and the names of the games. */
const NAMES_OF_EVERYTHING = [
  ...ALL_GAMES.flatMap((game) => game.examples.flatMap((example) => [example.title, `"${example.id}"`])),
  ...ALL_GAMES.flatMap((game) => game.levels.flatMap((level) => [level.title, level.about])),
  ...ALL_GAMES.map((game) => game.game),
];

/**
 * The beginning of the description of an example, as a test looks for it in an answer that must
 * not hold it: its first 60 characters - or, where the description of another example begins the
 * same way, its first sentence of 30 characters or more that stands in no other description. (The
 * line followers of Warehouse Sort and Locker Room begin with the same two sentences: an answer
 * that holds one of them holds the other's first 60 characters too, and gives nothing away.)
 * Written as it stands inside an answer, with its quotes and line breaks the JSON way.
 */
function descriptionMark(example: UnlockedExample): string {
  const inJson = (text: string): string => JSON.stringify(text).slice(1, -1);
  const others = ALL_GAMES.flatMap((game) => game.examples).filter((other) => other.id !== example.id);
  const head = example.description.slice(0, 60);
  if (!others.some((other) => other.description.includes(head))) return inJson(head);
  const own = example.description
    .split(/(?<=[.?!])\s+/)
    .find((sentence) => sentence.length >= 30 && !others.some((other) => other.description.includes(sentence)));
  assert.ok(own, `${example.id}: a sentence of its description that is its own`);
  return inJson(own);
}

/** A refusal: `{ ok: false, reason }` and not a word about an example, a heading or a game. */
function assertNoExampleData(response: UnlockResponse, why: string): void {
  assert.equal(response.body.ok, false, why);
  assert.deepEqual(Object.keys(response.body).sort(), ['ok', 'reason'], `${why}: nothing but ok and reason`);
  const text = JSON.stringify(response);
  for (const word of ['examples', 'cards', 'levels', 'description', 'program', 'blocks', ...SECRETS, ...NAMES_OF_EVERYTHING]) {
    assert.ok(!text.includes(word), `${why}: the answer does not contain "${word}"`);
  }
  assert.equal(response.headers['Cache-Control'], 'no-store', why);
}

describe('POST /api/simulator/unlock (handleUnlockRequest)', () => {
  let codes: CodeEntry[];
  let setup: UnlockSetup;

  before(async () => {
    codes = [
      { no: 1, fingerprint: await fingerprintOf(normalizeCode(CODE_A) as string) },
      { no: 2, fingerprint: await fingerprintOf(normalizeCode(CODE_B) as string) },
    ];
    // (nothing is open to everyone and nothing is kept for advanced codes: the simplest case)
    setup = { codes, advancedCodes: [], games: rescueOnly(), openToEveryone: [], advancedOnly: [] };
  });

  test('no code: 200, not a member, every card to see - and no example to open while nothing is open to everyone', async () => {
    for (const body of [{}, { code: '' }, { code: '   ' }, { code: null }, { other: 'field' }, '', '  \n']) {
      const response = await handleUnlockRequest(post(body), setup);
      assert.equal(response.status, 200, JSON.stringify(body));
      assert.deepEqual(response.body, { ok: true, member: false, levels: ALL_HEADINGS, cards: ALL_CARDS, examples: [] }, JSON.stringify(body));
      assert.equal(response.headers['Cache-Control'], 'no-store');
      // a card is an id, a title and a level - never a description or a program
      for (const secret of [...SECRETS, 'description', 'program', 'blocks']) assert.ok(!JSON.stringify(response).includes(secret), secret);
    }
  });

  test('a code of the list: 200, member, all seven examples with description and program, in menu order', async () => {
    const response = await handleUnlockRequest(post({ code: CODE_A }), setup);
    assert.equal(response.status, 200);
    assert.equal(response.headers['Cache-Control'], 'no-store');
    assert.ok(response.body.ok);
    assert.equal(response.body.member, true);
    assert.deepEqual(Object.keys(response.body).sort(), ['cards', 'examples', 'levels', 'member', 'ok']);
    assert.deepEqual(response.body.levels, ALL_HEADINGS);
    assert.deepEqual(response.body.cards, ALL_CARDS);
    assert.deepEqual(
      response.body.examples.map((example) => example.id),
      MENU_ORDER,
    );
    response.body.examples.forEach((example, i) => {
      assert.deepEqual(Object.keys(example).sort(), ['description', 'id', 'level', 'program', 'title']);
      assert.equal(example.title, SAMPLE_CATALOG[i].title);
      assert.equal(example.level, SAMPLE_CATALOG[i].level);
      assert.equal(example.description, ALL_EXAMPLES[i].description);
      assert.deepEqual(example.program, ALL_EXAMPLES[i].program);
    });
    // it is what a browser can read: plain JSON
    assert.deepEqual(JSON.parse(JSON.stringify(response.body)), response.body);
  });

  test('a code is accepted however it is typed', async () => {
    for (const typed of ['fire-aaaa-2222', '  FIRE AAAA 2222 ', 'AAAA2222', 'aaaa-2222', CODE_B]) {
      const response = await handleUnlockRequest(post({ code: typed }), setup);
      assert.equal(response.status, 200, typed);
      assert.ok(response.body.ok && response.body.member && response.body.examples.length === 7, typed);
    }
  });

  test('a code that is not on the list: 403 "invalid-code" and nothing else', async () => {
    const response = await handleUnlockRequest(post({ code: CODE_NOT_LISTED }), setup);
    assert.equal(response.status, 403);
    assert.deepEqual(response.body, { ok: false, reason: 'invalid-code' });
    assertNoExampleData(response, 'a wrong code');
  });

  test('the answer is the same whatever is wrong with the code: close to a real one, or not a code at all', async () => {
    const wrong = [
      CODE_NOT_LISTED,
      'FIRE-AAAA-2223', // one character off a real code
      'FIRE-AAAA-222', // too short
      'FIRE-AAAA-22222', // too long
      'FIRE-AAAA-2220', // a character that is in no code
      'hello',
      '1',
      'FIRE',
      'x'.repeat(100),
    ];
    const answers = new Set<string>();
    for (const typed of wrong) {
      const response = await handleUnlockRequest(post({ code: typed }), setup);
      assert.equal(response.status, 403, typed);
      assertNoExampleData(response, typed);
      answers.add(JSON.stringify(response));
    }
    assert.equal(answers.size, 1, 'one and the same answer');
  });

  test('a request that is not { "code": "..." }: 400 "bad-request"', async () => {
    for (const body of ['garbage', '{', '[]', '"FIRE-AAAA-2222"', '123', 'null', 'true', '{"code":123}', '{"code":["FIRE-AAAA-2222"]}', '{"code":{"a":1}}', '{"code":true}']) {
      const response = await handleUnlockRequest(post(body), setup);
      assert.equal(response.status, 400, body);
      assert.deepEqual(response.body, { ok: false, reason: 'bad-request' }, body);
      assertNoExampleData(response, body);
    }
  });

  test('a request with a text must say that it is JSON - so that no other website can make its visitors\' browsers try codes', async () => {
    // what a page on another website can send without the browser asking this server first
    for (const contentType of [null, '', 'text/plain', 'text/plain;charset=UTF-8', 'application/x-www-form-urlencoded', 'multipart/form-data; boundary=x', 'application/jsonp', 'text/json', 'application/xml']) {
      for (const body of [{ code: CODE_A }, { code: CODE_NOT_LISTED }, {}, 'garbage']) {
        const response = await handleUnlockRequest(post(body, '10.0.0.1', contentType), setup);
        assert.equal(response.status, 415, `${contentType} ${JSON.stringify(body)}`);
        assert.deepEqual(response.body, { ok: false, reason: 'bad-request' });
        assertNoExampleData(response, `content type ${contentType}`);
      }
    }
    // such a request is turned away before the code is looked at: it does not use up a try either
    const limiter = new AttemptLimiter(2, 60_000);
    for (let i = 0; i < 10; i++) await handleUnlockRequest(post({ code: CODE_NOT_LISTED }, 'school', 'text/plain'), { ...setup, limiter, now: () => 1_000 });
    assert.equal((await handleUnlockRequest(post({ code: CODE_NOT_LISTED }, 'school'), { ...setup, limiter, now: () => 1_000 })).status, 403, 'still at full speed');

    // JSON is JSON however it is spelt
    for (const contentType of ['application/json', 'Application/JSON', 'application/json; charset=utf-8', 'application/json;charset=UTF-8', '  application/json  ']) {
      const response = await handleUnlockRequest(post({ code: CODE_A }, '10.0.0.1', contentType), setup);
      assert.equal(response.status, 200, contentType);
    }
    // a request without any text is "no code" and has nothing to describe
    for (const contentType of [null, 'text/plain']) {
      const response = await handleUnlockRequest(post('', '10.0.0.1', contentType), setup);
      assert.deepEqual(response.body, { ok: true, member: false, levels: ALL_HEADINGS, cards: ALL_CARDS, examples: [] });
    }
  });

  test('a request that is too large: 413 "too-large", also when it holds a right code', async () => {
    const padded = JSON.stringify({ code: CODE_A, padding: 'x'.repeat(MAX_BODY_BYTES) });
    for (const body of [padded, 'x'.repeat(MAX_BODY_BYTES + 1), 'é'.repeat(MAX_BODY_BYTES / 2 + 1), null]) {
      const response = await handleUnlockRequest(post(body), setup);
      assert.equal(response.status, 413);
      assert.deepEqual(response.body, { ok: false, reason: 'too-large' });
      assertNoExampleData(response, 'too large');
    }
    // right at the limit it is still read
    const atLimit = JSON.stringify({ code: CODE_A, p: '' });
    const fits = `${atLimit.slice(0, -2)}${'x'.repeat(MAX_BODY_BYTES - atLimit.length)}"}`;
    assert.equal(Buffer.byteLength(fits), MAX_BODY_BYTES);
    assert.equal((await handleUnlockRequest(post(fits), setup)).status, 200);
  });

  test('any method but POST: 405 with "Allow: POST", whatever the request holds', async () => {
    for (const method of ['GET', 'HEAD', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'post']) {
      const response = await handleUnlockRequest({ ...post({ code: CODE_A }), method }, setup);
      assert.equal(response.status, 405, method);
      assert.equal(response.headers.Allow, 'POST');
      assert.deepEqual(response.body, { ok: false, reason: 'method-not-allowed' });
      assertNoExampleData(response, method);
    }
  });

  test('a cancelled code - its line removed from the list - opens nothing any more; the others still work', async () => {
    assert.equal((await handleUnlockRequest(post({ code: CODE_A }), setup)).status, 200);
    const afterCancelling: UnlockSetup = { ...setup, codes: codes.filter((entry) => entry.no !== 1) };
    const cancelled = await handleUnlockRequest(post({ code: CODE_A }), afterCancelling);
    assert.equal(cancelled.status, 403);
    assertNoExampleData(cancelled, 'a cancelled code');
    assert.equal((await handleUnlockRequest(post({ code: CODE_B }), afterCancelling)).status, 200);
    // an empty list: no code works
    assert.equal((await handleUnlockRequest(post({ code: CODE_B }), { ...setup, codes: [] })).status, 403);
  });

  test('lines that are not a fingerprint (a slip while editing) are ignored, and never match', async () => {
    const sloppy = [{ no: 1, fingerprint: '' }, { no: 2, fingerprint: 'not hex' }, { no: 3 }, null, ...codes] as CodeEntry[];
    assert.equal(await isMemberCode(CODE_A, sloppy), true);
    assert.equal(await isMemberCode(CODE_NOT_LISTED, sloppy), false);
    assert.equal(await isMemberCode('', sloppy), false);
  });

  test('examplesOpenToEveryone: without a code, exactly the listed examples - with description and program', async () => {
    const open = await handleUnlockRequest(post({}), { ...setup, openToEveryone: ['hello'] });
    assert.equal(open.status, 200);
    assert.ok(open.body.ok);
    assert.equal(open.body.member, false);
    assert.deepEqual(open.body.cards, ALL_CARDS, 'the cards are the same: only what can be opened changes');
    assert.equal(open.body.examples.length, 1);
    assert.deepEqual(open.body.examples[0], {
      id: 'hello',
      title: 'Hello, mBot2',
      level: 'starter',
      description: ALL_EXAMPLES[0].description,
      program: ALL_EXAMPLES[0].program,
    });
    const text = JSON.stringify(open);
    assert.ok(text.includes('Hello MakeX!'));
    for (const secret of ['Person here - other square', 'Mission complete!', 'A complete solution', 'Line follower', 'Got it!']) {
      assert.ok(!text.includes(secret), `the other examples stay on the server ("${secret}")`);
    }

    // in menu order whatever the order in the file; ids that do not exist, and doubles, open nothing more
    const several = await handleUnlockRequest(post({}), { ...setup, openToEveryone: ['gripper-demo', 'no-such-example', 'hello', 'hello', 'HELLO', ''] });
    assert.ok(several.body.ok);
    assert.deepEqual(
      several.body.examples.map((example) => example.id),
      ['hello', 'gripper-demo'],
    );
    assert.equal(several.body.member, false);

    // a member gets all seven all the same, and a wrong code still gets nothing
    const member = await handleUnlockRequest(post({ code: CODE_A }), { ...setup, openToEveryone: ['hello'] });
    assert.ok(member.body.ok && member.body.member && member.body.examples.length === 7);
    const wrong = await handleUnlockRequest(post({ code: CODE_NOT_LISTED }), { ...setup, openToEveryone: ['hello'] });
    assert.equal(wrong.status, 403);
    assertNoExampleData(wrong, 'a wrong code, with an example open to everyone');
  });
});

// =============================================================================================
// Who sees what: a visitor, a member code, an advanced code
// =============================================================================================

describe('who sees what: a visitor, a member code and an advanced code', () => {
  const STARTERS = ['hello', 'line-follow', 'gripper-demo'];
  const FOR_MEMBERS = ['hello', 'line-follow', 'gripper-demo', 'one-bucket', 'one-person'];
  const HIDDEN = ['smart-bucket', 'full-mission'];

  /** The owner's choice: the starters are open to everyone, the two advanced examples are for advanced codes only. */
  let setup: UnlockSetup;

  before(async () => {
    setup = {
      codes: [await entryFor(1, CODE_A), await entryFor(2, CODE_B)],
      advancedCodes: [await entryFor(1, CODE_ADVANCED), await entryFor(2, CODE_ADVANCED_2)],
      games: rescueOnly(),
      openToEveryone: STARTERS,
      advancedOnly: HIDDEN,
    };
  });

  const ask = (code: string | null, with_: Partial<UnlockSetup> = {}) => handleUnlockRequest(post(code === null ? {} : { code }), { ...setup, ...with_ });

  /** The "yes" of an answer, or a failed test. */
  function yes(response: UnlockResponse) {
    assert.equal(response.status, 200);
    assert.ok(response.body.ok);
    assert.equal(response.headers['Cache-Control'], 'no-store');
    assert.deepEqual(Object.keys(response.body).sort(), ['cards', 'examples', 'levels', 'member', 'ok'], 'the same five fields in every "yes"');
    return response.body;
  }

  const ids = (list: Array<{ id: string }>): string[] => list.map((item) => item.id);

  /** Everything that would give a hidden example away: its id, its title, its texts, its program, and the heading of a level nobody else sees. */
  function assertNothingAbout(hiddenIds: string[], response: UnlockResponse, who: string): void {
    const text = JSON.stringify(response);
    for (const example of ALL_EXAMPLES.filter((e) => hiddenIds.includes(e.id))) {
      assert.ok(!text.includes(`"${example.id}"`), `${who}: the answer does not hold the id "${example.id}"`);
      assert.ok(!text.includes(example.title), `${who}: the answer does not hold the title "${example.title}"`);
      assert.ok(!text.includes(example.description.slice(0, 60)), `${who}: the answer does not hold the description of ${example.id}`);
      assert.ok(!text.includes(JSON.stringify(example.program).slice(0, 200)), `${who}: the answer does not hold the program of ${example.id}`);
    }
    for (const level of EXAMPLE_LEVELS) {
      const shown = ALL_EXAMPLES.some((e) => e.level === level.id && !hiddenIds.includes(e.id));
      if (shown) continue;
      for (const word of [`"${level.id}"`, level.title, level.about]) assert.ok(!text.includes(word), `${who}: the answer does not hold "${word}"`);
    }
  }

  test('no code: the starters to open, the members\' cards to see - and nothing at all about the advanced examples', async () => {
    const response = await ask(null);
    const body = yes(response);
    assert.equal(body.member, false);
    assert.deepEqual(ids(body.cards), FOR_MEMBERS, 'five cards, in menu order');
    assert.deepEqual(ids(body.examples), STARTERS, 'three of them can be opened');
    assert.deepEqual(
      body.levels.map((level) => level.title),
      ['Starter', 'Intermediate'],
      'no "Advanced" heading',
    );
    for (const card of body.cards) assert.deepEqual(Object.keys(card).sort(), ['id', 'level', 'title']);
    for (const example of body.examples) assert.deepEqual(example, ALL_EXAMPLES.find((e) => e.id === example.id));
    assertNothingAbout(HIDDEN, response, 'a visitor');
    // the intermediate examples are cards only: a title, no description, no program
    for (const secret of ['Person here - other square', 'driving by distance only', 'Mission complete!', 'A complete solution', '9216', 'Smart', 'smart', 'Full mission', 'dvanced']) {
      assert.ok(!JSON.stringify(response).includes(secret), `a visitor's answer does not hold "${secret}"`);
    }
  });

  test('a member code: the five examples for members, all open - and nothing at all about the advanced examples', async () => {
    for (const code of [CODE_A, CODE_B, 'fire bbbb 3333']) {
      const response = await ask(code);
      const body = yes(response);
      assert.equal(body.member, true);
      assert.deepEqual(ids(body.cards), FOR_MEMBERS);
      assert.deepEqual(ids(body.examples), FOR_MEMBERS, 'every card can be opened');
      assert.deepEqual(
        body.levels.map((level) => level.title),
        ['Starter', 'Intermediate'],
      );
      for (const example of body.examples) assert.deepEqual(example, ALL_EXAMPLES.find((e) => e.id === example.id));
      assertNothingAbout(HIDDEN, response, 'a member');
      for (const secret of ['Mission complete!', 'A complete solution', '9216', 'Smart', 'smart', 'Full mission', 'dvanced', 'tier', 'kind', 'hidden']) {
        assert.ok(!JSON.stringify(response).includes(secret), `a member's answer does not hold "${secret}"`);
      }
    }
  });

  test('an advanced code: all seven examples, with the "Advanced" heading', async () => {
    for (const code of [CODE_ADVANCED, CODE_ADVANCED_2, ' dddd-5555 ']) {
      const body = yes(await ask(code));
      assert.equal(body.member, true);
      assert.deepEqual(ids(body.cards), MENU_ORDER);
      assert.deepEqual(ids(body.examples), MENU_ORDER);
      assert.deepEqual(body.levels, ALL_HEADINGS);
      assert.deepEqual(body.cards, ALL_CARDS);
      body.examples.forEach((example, i) => assert.deepEqual(example, { ...ALL_CARDS[i], description: ALL_EXAMPLES[i].description, program: ALL_EXAMPLES[i].program }));
    }
  });

  test('nothing in an answer says that examples were left out, or that another kind of code exists', async () => {
    // a website that simply HAS only the five examples answers a visitor and a member in exactly the same way
    const onlyFive: Partial<UnlockSetup> = { games: rescueOnly(ALL_EXAMPLES.filter((e) => !HIDDEN.includes(e.id))), advancedOnly: [], advancedCodes: [] };
    assert.deepEqual(await ask(null), await ask(null, onlyFive), 'a visitor');
    assert.deepEqual(await ask(CODE_A), await ask(CODE_A, onlyFive), 'a member');
    // a member's answer and an advanced answer are made of the same fields, and say "member" alike
    const member = yes(await ask(CODE_A));
    const advanced = yes(await ask(CODE_ADVANCED));
    assert.deepEqual(Object.keys(member), Object.keys(advanced));
    assert.equal(member.member, advanced.member);
    assert.deepEqual(Object.keys(member.cards[0]), Object.keys(advanced.cards[0]));
    assert.deepEqual(Object.keys(member.examples[0]), Object.keys(advanced.examples[0]));
    // and what both may open is the same, example for example
    assert.deepEqual(member.examples, advanced.examples.slice(0, 5));
  });

  test('a code on neither list: 403 and nothing else, also when it is close to an advanced code', async () => {
    const answers = new Set<string>();
    for (const code of [CODE_NOT_LISTED, 'FIRE-DDDD-5556', 'FIRE-DDDD-555', 'advanced', 'ADVANCED-DDDD-5555']) {
      const response = await ask(code);
      assert.equal(response.status, 403, code);
      assert.deepEqual(response.body, { ok: false, reason: 'invalid-code' });
      assertNoExampleData(response, code);
      answers.add(JSON.stringify(response));
    }
    assert.equal(answers.size, 1, 'one and the same answer');
  });

  test('a cancelled advanced code opens nothing any more - not even what a member code opens; the other codes still work', async () => {
    const afterCancelling: Partial<UnlockSetup> = { advancedCodes: setup.advancedCodes.filter((entry) => entry.no !== 1) };
    const cancelled = await ask(CODE_ADVANCED, afterCancelling);
    assert.equal(cancelled.status, 403);
    assertNoExampleData(cancelled, 'a cancelled advanced code');
    assert.deepEqual(ids(yes(await ask(CODE_ADVANCED_2, afterCancelling)).examples), MENU_ORDER);
    assert.deepEqual(ids(yes(await ask(CODE_A, afterCancelling)).examples), FOR_MEMBERS);
    // no advanced code at all: the advanced examples are hidden from everybody
    assert.equal((await ask(CODE_ADVANCED, { advancedCodes: [] })).status, 403);
    assertNothingAbout(HIDDEN, await ask(CODE_A, { advancedCodes: [] }), 'a member, with no advanced code on the list');
    // and a cancelled member code does not touch the advanced codes
    assert.equal((await ask(CODE_A, { codes: [] })).status, 403);
    assert.deepEqual(ids(yes(await ask(CODE_ADVANCED, { codes: [] })).examples), MENU_ORDER);
  });

  test('the two lists are told apart by the code alone: a hit on the advanced list wins', async () => {
    assert.equal(await kindOfCode(CODE_A, setup.codes, setup.advancedCodes), 'member');
    assert.equal(await kindOfCode(CODE_ADVANCED, setup.codes, setup.advancedCodes), 'advanced');
    assert.equal(await kindOfCode(CODE_NOT_LISTED, setup.codes, setup.advancedCodes), null);
    for (const notACode of ['', 'hello', null, 42, undefined]) assert.equal(await kindOfCode(notACode, setup.codes, setup.advancedCodes), null);
    // a code that is on both lists (a slip while editing) is an advanced code
    const both = [...setup.codes, await entryFor(3, CODE_ADVANCED)];
    assert.equal(await kindOfCode(CODE_ADVANCED, both, setup.advancedCodes), 'advanced');
    assert.deepEqual(ids(yes(await ask(CODE_ADVANCED, { codes: both })).examples), MENU_ORDER);
    // lines that are not a fingerprint are ignored in both lists
    const sloppy = [{ no: 1, fingerprint: '' }, { no: 2, fingerprint: 'not hex' }, { no: 3 }, null] as CodeEntry[];
    assert.equal(await kindOfCode(CODE_ADVANCED, [...sloppy, ...setup.codes], [...sloppy, ...setup.advancedCodes]), 'advanced');
    assert.equal(await kindOfCode(CODE_A, [...sloppy, ...setup.codes], [...sloppy, ...setup.advancedCodes]), 'member');
    assert.equal(await kindOfCode(CODE_NOT_LISTED, sloppy, sloppy), null);
    // looked at as ONE list, an advanced code is no member code
    assert.equal(await isMemberCode(CODE_ADVANCED, setup.codes), false);
    assert.equal(await isMemberCode(CODE_ADVANCED, setup.advancedCodes), true);
  });

  test('"examplesForAdvancedCodesOnly" empty: nothing is hidden, and an advanced code opens exactly what a member code opens', async () => {
    const nothingHidden: Partial<UnlockSetup> = { advancedOnly: [] };
    const visitor = yes(await ask(null, nothingHidden));
    assert.deepEqual(ids(visitor.cards), MENU_ORDER, 'a visitor sees all seven cards');
    assert.deepEqual(ids(visitor.examples), STARTERS);
    assert.deepEqual(visitor.levels, ALL_HEADINGS);
    const member = await ask(CODE_A, nothingHidden);
    assert.deepEqual(ids(yes(member).examples), MENU_ORDER);
    assert.deepEqual(await ask(CODE_ADVANCED, nothingHidden), member, 'the very same answer');
  });

  test('an example that is on both lists stays hidden: the stricter rule wins', async () => {
    const both: Partial<UnlockSetup> = { openToEveryone: [...STARTERS, 'full-mission'], advancedOnly: HIDDEN };
    const visitor = await ask(null, both);
    assert.deepEqual(ids(yes(visitor).cards), FOR_MEMBERS);
    assert.deepEqual(ids(yes(visitor).examples), STARTERS, '"full-mission" is not opened to everyone');
    assertNothingAbout(HIDDEN, visitor, 'a visitor');
    assertNothingAbout(HIDDEN, await ask(CODE_A, both), 'a member');
    assert.deepEqual(ids(yes(await ask(CODE_ADVANCED, both)).examples), MENU_ORDER);
    // also a starter can be hidden - then it is hidden from visitors too, whatever the other list says
    const starterHidden: Partial<UnlockSetup> = { advancedOnly: ['hello'] };
    const withoutHello = MENU_ORDER.filter((id) => id !== 'hello');
    assert.deepEqual(ids(yes(await ask(null, starterHidden)).cards), withoutHello);
    assert.deepEqual(ids(yes(await ask(null, starterHidden)).examples), ['line-follow', 'gripper-demo']);
    assert.deepEqual(ids(yes(await ask(CODE_A, starterHidden)).examples), withoutHello);
    assertNothingAbout(['hello'], await ask(null, starterHidden), 'a visitor');
    assert.deepEqual(ids(yes(await ask(CODE_ADVANCED, starterHidden)).examples), MENU_ORDER);
  });

  test('ids that do not exist, doubles and wrong capitals hide nothing', async () => {
    const sloppy: Partial<UnlockSetup> = { advancedOnly: ['no-such-example', 'FULL-MISSION', 'full mission', '', 'smart-bucket', 'smart-bucket'] };
    const visitor = yes(await ask(null, sloppy));
    assert.deepEqual(
      ids(visitor.cards),
      MENU_ORDER.filter((id) => id !== 'smart-bucket'),
      'only the id that is spelt right is hidden',
    );
    assert.deepEqual(visitor.levels, ALL_HEADINGS, '"Advanced" still has a card: the full mission');
    assert.deepEqual(
      ids(yes(await ask(CODE_A, sloppy)).examples),
      MENU_ORDER.filter((id) => id !== 'smart-bucket'),
    );
  });

  test('a line of "examplesForAdvancedCodesOnly" that is no example is a mistake that must not go live: the website refuses to be built with it', () => {
    // (answering a request, such a line hides nothing - see the test above - which is exactly why the site must not be built with one)
    assert.deepEqual(mistakesInSetup(setup), [], 'the two advanced examples: all is well');
    assert.deepEqual(mistakesInSetup({ ...setup, advancedOnly: [] }), [], 'nothing hidden is a choice, not a mistake');
    assert.deepEqual(mistakesInSetup({ ...setup, advancedOnly: MENU_ORDER }), [], 'everything hidden too');
    assert.deepEqual(mistakesInSetup({ ...setup, advancedOnly: ['full-mission', 'full-mission'] }), [], 'a line written twice hides the same example');
    for (const slip of ['smart-buckett', 'Smart-Bucket', 'smart bucket', 'smartbucket', ' full-mission', 'advanced', '']) {
      const mistakes = mistakesInSetup({ ...setup, advancedOnly: ['full-mission', slip] });
      assert.equal(mistakes.length, 1, JSON.stringify(slip));
      assert.ok(mistakes[0].includes(`'${slip}'`) && mistakes[0].includes('examplesForAdvancedCodesOnly') && mistakes[0].includes('NOT be hidden'), mistakes[0]);
      // the text names what the owner wrote, and no example: it ends up in a build log
      // (what the owner wrote is taken out first: 'smart-buckett' holds the id it was meant to be)
      const besidesTheSlip = mistakes[0].split(`'${slip}'`).join('');
      for (const example of ALL_EXAMPLES) {
        assert.ok(!mistakes[0].includes(example.title), example.title);
        if (example.id.includes('-')) assert.ok(!besidesTheSlip.includes(example.id), example.id);
      }
    }
    assert.equal(mistakesInSetup({ ...setup, advancedOnly: ['a', 'b', 'hello'] }).length, 2, 'every such line is named');
    // an example that was given a new id in the catalog, while the owner's list still has the old one
    const renamed = ALL_EXAMPLES.map((example) => (example.id === 'full-mission' ? { ...example, id: 'whole-match' } : example));
    assert.equal(mistakesInSetup({ games: rescueOnly(renamed), advancedOnly: HIDDEN }).length, 1);
    // a list that is no list any more (a slip that TypeScript does not always see)
    assert.equal(mistakesInSetup({ games: rescueOnly(), advancedOnly: 'full-mission' as unknown as string[] }).length, 1);
    assert.equal(mistakesInSetup({ games: rescueOnly(), advancedOnly: [null as unknown as string] }).length, 1);
  });

  test('a heading is sent only together with a card of its level', async () => {
    // one advanced example left for members: the heading is there, and the card is locked for a visitor
    const oneLeft = yes(await ask(null, { advancedOnly: ['full-mission'] }));
    assert.deepEqual(oneLeft.levels, ALL_HEADINGS);
    assert.ok(ids(oneLeft.cards).includes('smart-bucket') && !ids(oneLeft.examples).includes('smart-bucket'));
    // a whole level in the middle hidden: its heading is gone, the others stay in order
    const noIntermediate = yes(await ask(CODE_A, { advancedOnly: ['one-bucket', 'one-person'] }));
    assert.deepEqual(
      noIntermediate.levels.map((level) => level.id),
      ['starter', 'advanced'],
    );
    assertNothingAbout(['one-bucket', 'one-person'], await ask(CODE_A, { advancedOnly: ['one-bucket', 'one-person'] }), 'a member');
  });

  test('every example for advanced codes only: a visitor and a member get an honest, empty answer', async () => {
    const all: Partial<UnlockSetup> = { advancedOnly: MENU_ORDER };
    assert.deepEqual((await ask(null, all)).body, { ok: true, member: false, levels: [], cards: [], examples: [] });
    assert.deepEqual((await ask(CODE_A, all)).body, { ok: true, member: true, levels: [], cards: [], examples: [] });
    assert.deepEqual(ids(yes(await ask(CODE_ADVANCED, all)).examples), MENU_ORDER);
    // and with no example at all on the website, everybody does
    assert.deepEqual((await ask(CODE_ADVANCED, { games: rescueOnly([]) })).body, { ok: true, member: true, levels: [], cards: [], examples: [] });
  });

  test('an advanced code is a right code for the courtesy limit: it never counts, and it waits its turn like any other', async () => {
    const limiter = new AttemptLimiter(2, 60_000, 5000, 1_000);
    let clock = 1_000;
    const from = (code: string) => handleUnlockRequest(post({ code }, 'school'), { ...setup, limiter, now: () => clock });
    for (let i = 0; i < 12; i++) assert.equal((await from(CODE_ADVANCED)).status, 200);
    assert.equal((limiter as unknown as { clients: Map<string, unknown> }).clients.size, 0, 'nothing is remembered about this address');
    for (let i = 0; i < 3; i++) assert.equal((await from(CODE_NOT_LISTED)).status, 403);
    // over the limit: nothing is looked at until the second is over - not a member code, not an advanced code
    for (const code of [CODE_ADVANCED, CODE_A]) {
      const waiting = await from(code);
      assert.equal(waiting.status, 429);
      assertNoExampleData(waiting, 'a right code that was not looked at');
    }
    clock = 2_000;
    assert.deepEqual(ids(yes(await from(CODE_ADVANCED)).examples), MENU_ORDER);
    assert.deepEqual(ids(yes(await from(CODE_A)).examples), FOR_MEMBERS, 'the advanced code did not use the turn up');
  });
});

// =============================================================================================
// Nine games behind one address
// =============================================================================================

describe('nine games behind one address: Fire Rescue, Fire Chief, Warehouse Sort, Locker Room, Fire Cadet, Fire Fighter, Tri d’entrepôt (robot-en-fete), Logistique intelligente and the Drone', () => {
  /**
   * The rule, the same in every game: the starter examples are open to everyone, the
   * intermediate ones open with a member code or an advanced code, and the advanced ones are
   * shown to an advanced code only. Written out example by example, so that the test says
   * what a visitor gets and does not work it out the way the server does.
   */
  const RULE = [
    {
      game: FIRE_RESCUE,
      starters: ['hello', 'line-follow', 'gripper-demo'],
      forMembers: ['hello', 'line-follow', 'gripper-demo', 'one-bucket', 'one-person'],
      all: ['hello', 'line-follow', 'gripper-demo', 'one-bucket', 'one-person', 'smart-bucket', 'full-mission'],
    },
    {
      game: FIRE_CHIEF,
      starters: ['chief-first-wall', 'chief-count-lines', 'chief-flame-fan'],
      forMembers: ['chief-first-wall', 'chief-count-lines', 'chief-flame-fan', 'chief-wall-follow', 'chief-face-flame'],
      all: ['chief-first-wall', 'chief-count-lines', 'chief-flame-fan', 'chief-wall-follow', 'chief-face-flame', 'chief-full-mission'],
    },
    {
      game: WAREHOUSE_SORT,
      starters: ['sort-leave-start', 'sort-white-line', 'sort-cube-colour'],
      forMembers: ['sort-leave-start', 'sort-white-line', 'sort-cube-colour', 'sort-one-cube', 'sort-two-cubes'],
      all: ['sort-leave-start', 'sort-white-line', 'sort-cube-colour', 'sort-one-cube', 'sort-two-cubes', 'sort-all-cubes'],
    },
    {
      game: LOCKER_ROOM,
      starters: ['locker-to-station', 'locker-follow-line', 'locker-read-card'],
      forMembers: ['locker-to-station', 'locker-follow-line', 'locker-read-card', 'locker-team-cube', 'locker-two-tokens'],
      all: ['locker-to-station', 'locker-follow-line', 'locker-read-card', 'locker-team-cube', 'locker-two-tokens', 'locker-whole-mission'],
    },
    {
      game: FIRE_CADET,
      starters: ['cadet-three-forward', 'cadet-there-and-back', 'cadet-turn-around'],
      forMembers: ['cadet-three-forward', 'cadet-there-and-back', 'cadet-turn-around', 'cadet-two-rescues', 'cadet-round-the-sign'],
      all: ['cadet-three-forward', 'cadet-there-and-back', 'cadet-turn-around', 'cadet-two-rescues', 'cadet-round-the-sign', 'cadet-all-four'],
    },
    {
      game: FIRE_FIGHTER,
      starters: ['fighter-first-grab', 'fighter-line-to-t', 'fighter-yellow-x'],
      forMembers: ['fighter-first-grab', 'fighter-line-to-t', 'fighter-yellow-x', 'fighter-left-bay', 'fighter-right-bay'],
      all: ['fighter-first-grab', 'fighter-line-to-t', 'fighter-yellow-x', 'fighter-left-bay', 'fighter-right-bay', 'fighter-whole-mission'],
    },
    {
      game: ROBOT_EN_FETE,
      starters: ['fete-leave-start', 'fete-white-line', 'fete-cube-colour'],
      forMembers: ['fete-leave-start', 'fete-white-line', 'fete-cube-colour', 'fete-one-cube', 'fete-two-cubes'],
      all: ['fete-leave-start', 'fete-white-line', 'fete-cube-colour', 'fete-one-cube', 'fete-two-cubes', 'fete-all-cubes'],
    },
    {
      game: LOGISTIQUE_INTELLIGENTE,
      starters: ['logi-ligne-croix', 'logi-cube-dessus', 'logi-un-cube-e8'],
      forMembers: ['logi-ligne-croix', 'logi-cube-dessus', 'logi-un-cube-e8', 'logi-pile-e7', 'logi-empiler-e6'],
      all: ['logi-ligne-croix', 'logi-cube-dessus', 'logi-un-cube-e8', 'logi-pile-e7', 'logi-empiler-e6', 'logi-toute-mission'],
    },
    {
      game: DRONE,
      starters: ['drone-first-hop', 'drone-hop-helipad', 'drone-window-one'],
      forMembers: ['drone-first-hop', 'drone-hop-helipad', 'drone-window-one', 'drone-two-windows', 'drone-red-hover'],
      all: ['drone-first-hop', 'drone-hop-helipad', 'drone-window-one', 'drone-two-windows', 'drone-red-hover', 'drone-every-window'],
    },
  ] as const;

  /** The owner's choice for every game, with made-up codes: one list of member codes and one of advanced codes, for all games. */
  let setup: UnlockSetup;

  before(async () => {
    setup = {
      codes: [await entryFor(1, CODE_A), await entryFor(2, CODE_B)],
      advancedCodes: [await entryFor(1, CODE_ADVANCED), await entryFor(2, CODE_ADVANCED_2)],
      games: ALL_GAMES,
      openToEveryone: RULE.flatMap((rule) => rule.starters),
      advancedOnly: RULE.flatMap((rule) => rule.all.filter((id) => !(rule.forMembers as readonly string[]).includes(id))),
    };
  });

  /** A request about a game (`undefined`: the request names none), with a code or without one. */
  const ask = (game: unknown, code: string | null, with_: Partial<UnlockSetup> = {}, client = '10.0.0.1') =>
    handleUnlockRequest(post({ ...(game === undefined ? {} : { game }), ...(code === null ? {} : { code }) }, client), { ...setup, ...with_ });

  const ids = (list: ReadonlyArray<{ id: string }>): string[] => list.map((item) => item.id);

  /** The "yes" of an answer, or a failed test. */
  function yes(response: UnlockResponse) {
    assert.equal(response.status, 200);
    assert.ok(response.body.ok);
    assert.equal(response.headers['Cache-Control'], 'no-store');
    // the same five fields as ever, in every game - and, in front of them, the name of the game when the request gave one
    const fields = Object.keys(response.body);
    assert.deepEqual(fields.filter((field) => field !== 'game').sort(), ['cards', 'examples', 'levels', 'member', 'ok']);
    if (fields.includes('game')) assert.deepEqual(fields.slice(0, 2), ['ok', 'game'], 'the name of the game stands right after "ok"');
    return response.body;
  }

  /** An answer without the name of its game: what the same answer is to a request that names no game. */
  function withoutGame(response: UnlockResponse): UnlockResponse {
    if (!response.body.ok) return response;
    const { game: _named, ...rest } = response.body;
    return { ...response, body: rest };
  }

  /** A text as it stands inside an answer: with its quotes and line breaks written the JSON way. */
  const asInJson = (text: string): string => JSON.stringify(text).slice(1, -1);

  /** Every text of some length inside a program: the notes on its blocks, what it says and shows, its names. */
  function textsIn(value: unknown, found: string[] = []): string[] {
    if (typeof value === 'string') {
      if (value.length >= 16) found.push(value);
    } else if (Array.isArray(value)) value.forEach((item) => textsIn(item, found));
    else if (typeof value === 'object' && value !== null) Object.values(value).forEach((item) => textsIn(item, found));
    return found;
  }

  /** A row of mTiny coding cards (the programs of Fire Cadet): no blocks, a list of card names. */
  const isCardRow = (program: unknown): program is { format: 'mtiny-cards'; cards: string[] } =>
    typeof program === 'object' && program !== null && (program as { format?: unknown }).format === 'mtiny-cards' && Array.isArray((program as { cards?: unknown }).cards);

  /**
   * What would give an example away beyond its id and its title: the sentences of its
   * description, and pieces of its program - every text in it, and the program itself cut into
   * stretches of 120 characters, as it is written into an answer. A row of cards (Fire Cadet) is
   * short and holds no text: the row itself, as it is written into an answer, is the piece that
   * gives it away.
   */
  function piecesOf(example: UnlockedExample): { description: string[]; program: string[] } {
    const description = example.description
      .split(/(?<=[.?!])\s+/)
      .filter((sentence) => sentence.length >= 30)
      .map(asInJson);
    if (isCardRow(example.program)) return { description, program: [`"cards":${JSON.stringify(example.program.cards)}`] };
    const written = JSON.stringify(example.program);
    const program = textsIn(example.program).map(asInJson);
    for (let at = 0; at + 120 <= written.length; at += 120) program.push(written.slice(at, at + 120));
    return { description, program };
  }

  /**
   * An answer holds what this visitor may have in this game, and NOTHING else of either game:
   *
   *   - of an example that is no card of theirs - every example of the other game among them -
   *     not the id, not the title;
   *   - of an example they may not open, not a sentence of its description and not a piece of
   *     its program;
   *   - of a level without a card of theirs, not its name, its heading or the words after it;
   *     and of the other game's headings not the words after them.
   *
   * (Two examples can share a sentence - "It needs the robot at its default start position." -
   * or a run of plain blocks. Such a piece gives nothing away, so only the pieces that stand
   * in none of the examples this visitor may open are looked for - and the test makes sure
   * that every example has plenty of those.)
   */
  function assertOnlyTheirs(response: UnlockResponse, game: GameExamples, cards: readonly string[], open: readonly string[], who: string): void {
    const text = JSON.stringify(response);
    const mayHold = JSON.stringify(game.examples.filter((example) => open.includes(example.id)));
    for (const other of ALL_GAMES) {
      for (const example of other.examples) {
        const about = `${who}, ${game.game}: the answer does not hold`;
        const isCard = other === game && cards.includes(example.id);
        const isOpen = other === game && open.includes(example.id);
        if (!isCard) {
          assert.ok(!text.includes(`"${example.id}"`), `${about} the id "${example.id}"`);
          assert.ok(!text.includes(asInJson(example.title)), `${about} the title "${example.title}"`);
        }
        if (!isOpen) {
          const pieces = piecesOf(example);
          const telling = { description: pieces.description.filter((piece) => !mayHold.includes(piece)), program: pieces.program.filter((piece) => !mayHold.includes(piece)) };
          assert.ok(telling.description.length >= 3, `${example.id}: ${telling.description.length} sentences of its description are its own`);
          // (the shortest block programs, the first starters of Warehouse Sort and Locker Room, have 7 pieces of their own:
          //  some blocks of the one are blocks of the other, and an answer that holds one of them holds those too.
          //  The examples of Robot en fête 2027 are those of Warehouse Sort - the same blocks - with French words: where an
          //  answer holds the twin of an example, that example has only its words of its own, 6 pieces for the first starter.
          //  A row of cards is one piece: the whole row, which no other example has)
          const twin = /^(sort|fete)-/.test(example.id) ? example.id.replace(/^(sort|fete)-/, (prefix) => (prefix === 'sort-' ? 'fete-' : 'sort-')) : undefined;
          const twinIsHeld = other !== game && twin !== undefined && open.includes(twin);
          assert.ok(telling.program.length >= (isCardRow(example.program) ? 1 : twinIsHeld ? 6 : 7), `${example.id}: ${telling.program.length} pieces of its program are its own`);
          for (const piece of telling.description) assert.ok(!text.includes(piece), `${about} this sentence of the description of ${example.id}: "${piece}"`);
          for (const piece of telling.program) assert.ok(!text.includes(piece), `${about} this piece of the program of ${example.id}: ${piece}`);
        }
      }
      for (const level of other.levels) {
        const shown = other === game && game.examples.some((example) => example.level === level.id && cards.includes(example.id));
        if (shown) continue;
        // (the levels have the same names and headings in both games; the words after a heading are a game's own)
        const words = other === game ? [`"${level.id}"`, level.title, level.about] : [level.about];
        for (const word of words) assert.ok(!text.includes(word), `${who}, ${game.game}: the answer does not hold "${word}" of ${other.game}`);
      }
    }
    // (nor the name of another game: an answer is about the game that was asked for, and does not say which others there are.
    //  Its own game it names once at most - the name the request gave, said back in "game" - and nowhere else. The name of
    //  the Drone is also a word of its own examples - "the drone" of its texts, its blocks drone_..., its ids drone-... - so
    //  in an answer about the Drone its name is looked for as "game" writes it: "drone", with its quotes.)
    for (const other of ALL_GAMES) {
      const times = text.split(other === game && other === DRONE ? JSON.stringify(other.game) : other.game).length - 1;
      if (other !== game) assert.equal(times, 0, `${who}, ${game.game}: the answer does not name the game "${other.game}"`);
      else {
        const named = response.body.ok && response.body.game !== undefined;
        assert.equal(times, named ? 1 : 0, `${who}, ${game.game}: the answer names its own game ${named ? 'once, in "game"' : 'nowhere: the request named none'}`);
      }
    }
  }

  /** The three headings, in the words of a game: the same in every English game, French in the two games of Robot en fête 2027. */
  const HEADINGS = (game: GameExamples): string[] =>
    game === ROBOT_EN_FETE || game === LOGISTIQUE_INTELLIGENTE ? ['Premiers pas', 'Intermédiaire', 'Avancé'] : ['Starter', 'Intermediate', 'Advanced'];

  for (const rule of RULE) {
    const { game } = rule;
    const name = game.game;
    const exampleOf = (id: string) => game.examples.find((example) => example.id === id);
    const hiddenLevels = game.levels.filter((level) => !game.examples.some((example) => example.level === level.id && (rule.forMembers as readonly string[]).includes(example.id)));

    test(`${name}, no code: ${rule.forMembers.length} cards, the ${rule.starters.length} starters to open - and nothing else of either game`, async () => {
      const response = await ask(name, null);
      const body = yes(response);
      assert.equal(body.game, name, 'the answer says which game it is about: the one the request named');
      assert.equal(body.member, false);
      assert.deepEqual(ids(body.cards), rule.forMembers);
      assert.deepEqual(ids(body.examples), rule.starters);
      assert.deepEqual(body.cards, rule.forMembers.map((id) => ({ id, title: exampleOf(id)?.title, level: exampleOf(id)?.level })), 'a card is an id, a title and a level');
      assert.deepEqual(body.examples, rule.starters.map(exampleOf), 'an example is its card, its description and its program');
      assert.deepEqual(
        body.levels,
        game.levels.filter((level) => !hiddenLevels.includes(level)),
        'the headings of this game that have a card below',
      );
      assert.deepEqual(
        body.levels.map((level) => level.title),
        HEADINGS(game).slice(0, 2),
      );
      assertOnlyTheirs(response, game, rule.forMembers, rule.starters, 'a visitor');
    });

    test(`${name}, a code on neither list: 403 and nothing else, the same answer as in the other game`, async () => {
      for (const code of [CODE_NOT_LISTED, 'FIRE-AAAA-2223', 'FIRE-DDDD-5556', 'not a code', 'chief', name]) {
        const response = await ask(name, code);
        assert.equal(response.status, 403, code);
        assert.deepEqual(response.body, { ok: false, reason: 'invalid-code' }, code);
        assertNoExampleData(response, `${name}, the wrong code ${code}`);
        assert.deepEqual(response, await ask(undefined, code), 'a wrong code is answered alike whatever game the request is about');
      }
    });

    test(`${name}, a member code: the same ${rule.forMembers.length} cards, all of them open - and nothing else of either game`, async () => {
      for (const code of [CODE_A, CODE_B, 'fire bbbb 3333']) {
        const response = await ask(name, code);
        const body = yes(response);
        assert.equal(body.game, name);
        assert.equal(body.member, true);
        assert.deepEqual(ids(body.cards), rule.forMembers);
        assert.deepEqual(ids(body.examples), rule.forMembers, 'every card can be opened');
        assert.deepEqual(body.examples, rule.forMembers.map(exampleOf));
        assert.deepEqual(
          body.levels.map((level) => level.title),
          HEADINGS(game).slice(0, 2),
        );
        assertOnlyTheirs(response, game, rule.forMembers, rule.forMembers, 'a member');
      }
    });

    test(`${name}, an advanced code: all ${rule.all.length} examples of this game - and nothing of the other game`, async () => {
      for (const code of [CODE_ADVANCED, CODE_ADVANCED_2, ' dddd-5555 ']) {
        const response = await ask(name, code);
        const body = yes(response);
        assert.equal(body.game, name);
        assert.equal(body.member, true);
        assert.deepEqual(ids(body.cards), rule.all);
        assert.deepEqual(ids(body.examples), rule.all);
        assert.deepEqual(body.examples, [...game.examples]);
        assert.deepEqual(body.levels, [...game.levels]);
        assert.deepEqual(
          body.levels.map((level) => level.title),
          HEADINGS(game),
        );
        assertOnlyTheirs(response, game, rule.all, rule.all, 'an advanced code');
      }
    });

    test(`${name}: nothing in an answer says that examples were left out, or that another game or another kind of code exists`, async () => {
      // a website that simply HAS only this game, and of it only the examples for members, answers a visitor and a member in exactly the same way
      const onlyThese: Partial<UnlockSetup> = {
        games: [{ game: name, examples: game.examples.filter((example) => (rule.forMembers as readonly string[]).includes(example.id)), levels: game.levels }],
        advancedOnly: [],
        advancedCodes: [],
      };
      assert.deepEqual(await ask(name, null), await ask(name, null, onlyThese), 'a visitor');
      assert.deepEqual(await ask(name, CODE_A), await ask(name, CODE_A, onlyThese), 'a member');
      // and one that has only this game answers an advanced code in exactly the same way
      assert.deepEqual(await ask(name, CODE_ADVANCED), await ask(name, CODE_ADVANCED, { games: [game] }), 'an advanced code');
      // a member's answer and an advanced answer are made of the same fields, and say "member" alike
      const member = yes(await ask(name, CODE_A));
      const advanced = yes(await ask(name, CODE_ADVANCED));
      assert.deepEqual(Object.keys(member), Object.keys(advanced));
      assert.equal(member.member, advanced.member);
      assert.deepEqual(member.examples, advanced.examples.slice(0, member.examples.length));
    });
  }

  test('the check on the answers notices every kind of leak: an id, a title, a sentence, a piece of a program, a heading - of either game', async () => {
    // (so that "nothing else of either game" in the tests above is not an empty promise)
    const good = await ask('fire-chief', null);
    const check = (response: UnlockResponse): void => assertOnlyTheirs(response, FIRE_CHIEF, RULE[1].forMembers, RULE[1].starters, 'a visitor');
    check(good);
    const hidden = FIRE_CHIEF.examples[5];
    const locked = FIRE_CHIEF.examples[3];
    const otherGame = FIRE_RESCUE.examples[0];
    assert.deepEqual([hidden.id, locked.id, otherGame.id], ['chief-full-mission', 'chief-wall-follow', 'hello']);
    const sentence = (example: UnlockedExample, n: number): string => example.description.split(/(?<=[.?!])\s+/).filter((one) => one.length >= 30)[n];
    const leaks: Array<[string, unknown]> = [
      ['the id of the example for advanced codes only', { id: hidden.id }],
      ['its title', hidden.title],
      ['one sentence of its description', sentence(hidden, 2)],
      ['its program', hidden.program],
      ['one block of its program', (hidden.program as { blocks: { blocks: unknown[] } }).blocks.blocks[1]],
      ['one text of its program', textsIn(hidden.program).filter((text) => text.includes(' '))[3]],
      ['a sentence of the description of a card this visitor may not open', sentence(locked, 1)],
      ['the program of a card this visitor may not open', locked.program],
      ['the id of an example of the other game', { id: otherGame.id }],
      ['the title of an example of the other game', otherGame.title],
      ['a sentence of an example of the other game', sentence(otherGame, 0)],
      ['the program of an example of the other game', otherGame.program],
      ['the name of the level nobody else sees', { level: 'advanced' }],
      ['its heading', 'Advanced'],
      ['the words after its heading', FIRE_CHIEF.levels[2].about],
      ['the words after a heading of the other game', FIRE_RESCUE.levels[0].about],
      ['the name of the other game', 'fire-rescue'],
      ['the name of this game', { game: 'fire-chief' }],
    ];
    for (const [what, extra] of leaks) {
      assert.ok(extra !== undefined, what);
      const leaking = { ...good, body: { ...good.body, extra } } as unknown as UnlockResponse;
      assert.throws(() => check(leaking), assert.AssertionError, `an answer that also holds ${what} does not pass`);
    }
    // what is theirs does not trip it: a card of theirs, an example of theirs, said twice
    check({ ...good, body: { ...good.body, extra: [FIRE_CHIEF.examples[0], { id: locked.id, title: locked.title }] } } as unknown as UnlockResponse);
  });

  test('... and in Fire Cadet, whose programs are rows of cards: the row of an example a visitor may not open is a leak, a row of theirs is not', async () => {
    const good = await ask('fire-cadet', null);
    const check = (response: UnlockResponse): void => assertOnlyTheirs(response, FIRE_CADET, RULE[4].forMembers, RULE[4].starters, 'a visitor');
    check(good);
    const hidden = FIRE_CADET.examples[5];
    const locked = FIRE_CADET.examples[3];
    assert.deepEqual([hidden.id, locked.id], ['cadet-all-four', 'cadet-two-rescues']);
    const cardsOf = (example: UnlockedExample): unknown => (example.program as { cards: unknown }).cards;
    const leaks: Array<[string, unknown]> = [
      ['the id of the example for advanced codes only', { id: hidden.id }],
      ['its title', hidden.title],
      ['its program', hidden.program],
      ['its row of cards alone', { cards: cardsOf(hidden) }],
      ['the row of a card this visitor may not open', { cards: cardsOf(locked) }],
      ['the program of an example of another game', FIRE_CHIEF.examples[0].program],
      ['the words after the heading nobody else sees', FIRE_CADET.levels[2].about],
    ];
    for (const [what, extra] of leaks) {
      const leaking = { ...good, body: { ...good.body, extra } } as unknown as UnlockResponse;
      assert.throws(() => check(leaking), assert.AssertionError, `an answer that also holds ${what} does not pass`);
    }
    // a row of theirs, and a row of no example at all, do not trip it
    check({ ...good, body: { ...good.body, extra: [FIRE_CADET.examples[0], { cards: ['forward', 'x2'] }] } } as unknown as UnlockResponse);
  });

  test('... and in the Drone, whose name is a word of its own examples: "the drone" of a text is no leak, the name of the game said a second time is', async () => {
    const good = await ask('drone', null);
    const check = (response: UnlockResponse): void => assertOnlyTheirs(response, DRONE, RULE[8].forMembers, RULE[8].starters, 'a visitor');
    check(good);
    // (its open examples say "drone" in their texts, their blocks and their ids, many times over)
    assert.ok(JSON.stringify(good).split('drone').length - 1 > 20);
    const hidden = DRONE.examples[5];
    const locked = DRONE.examples[3];
    assert.deepEqual([hidden.id, locked.id], ['drone-every-window', 'drone-two-windows']);
    const sentence = (example: UnlockedExample, n: number): string => example.description.split(/(?<=[.?!])\s+/).filter((one) => one.length >= 30)[n];
    const leaks: Array<[string, unknown]> = [
      ['the id of the example for advanced codes only', { id: hidden.id }],
      ['its title', hidden.title],
      ['one sentence of its description', sentence(hidden, 1)],
      ['its program', hidden.program],
      ['one note of its program', textsIn(hidden.program).filter((text) => text.includes(' '))[2]],
      ['a sentence of the description of a card this visitor may not open', sentence(locked, 2)],
      ['the program of a card this visitor may not open', locked.program],
      ['the name of the game, said again', { game: 'drone' }],
      ['the heading nobody else sees', 'Advanced'],
      ['the words after it', DRONE.levels[2].about],
      ['the name of another game', 'fire-fighter'],
    ];
    for (const [what, extra] of leaks) {
      assert.ok(extra !== undefined, what);
      const leaking = { ...good, body: { ...good.body, extra } } as unknown as UnlockResponse;
      assert.throws(() => check(leaking), assert.AssertionError, `an answer that also holds ${what} does not pass`);
    }
    // what is theirs does not trip it: an open example said twice, a card of theirs, the word "drone" in a text
    check({ ...good, body: { ...good.body, extra: [DRONE.examples[0], { id: locked.id, title: locked.title }, 'the drone, drones, drone_fly'] } } as unknown as UnlockResponse);
  });

  test('the numbers: Fire Rescue 5 cards / 3 open, 5 / 5, 7 / 7 - Fire Chief, Warehouse Sort, Locker Room, Fire Cadet, Fire Fighter, Tri d’entrepôt, Logistique intelligente and the Drone 5 / 3, 5 / 5, 6 / 6', async () => {
    const counts = async (game: string, code: string | null): Promise<string> => {
      const body = yes(await ask(game, code));
      return `${body.cards.length} / ${body.examples.length}`;
    };
    assert.deepEqual([await counts('fire-rescue', null), await counts('fire-rescue', CODE_A), await counts('fire-rescue', CODE_ADVANCED)], ['5 / 3', '5 / 5', '7 / 7']);
    assert.deepEqual([await counts('fire-chief', null), await counts('fire-chief', CODE_A), await counts('fire-chief', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('warehouse-sort', null), await counts('warehouse-sort', CODE_A), await counts('warehouse-sort', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('locker-room', null), await counts('locker-room', CODE_A), await counts('locker-room', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('fire-cadet', null), await counts('fire-cadet', CODE_A), await counts('fire-cadet', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('fire-fighter', null), await counts('fire-fighter', CODE_A), await counts('fire-fighter', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('robot-en-fete', null), await counts('robot-en-fete', CODE_A), await counts('robot-en-fete', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('logistique-intelligente', null), await counts('logistique-intelligente', CODE_A), await counts('logistique-intelligente', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('drone', null), await counts('drone', CODE_A), await counts('drone', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
  });

  test('a request that names no game is about Fire Rescue - as every request was before there was a second game', async () => {
    // what a server that knows Fire Rescue alone answers: the answers of before
    const before: Partial<UnlockSetup> = { games: rescueOnly() };
    for (const [who, code] of [
      ['a visitor', null],
      ['a member', CODE_A],
      ['an advanced code', CODE_ADVANCED],
      ['a wrong code', CODE_NOT_LISTED],
    ] as const) {
      const unnamed = await ask(undefined, code);
      const named = await ask('fire-rescue', code);
      // (the one difference: a request that names its game gets the name said back; a request without one does not)
      assert.deepEqual(unnamed, withoutGame(named), `${who}: no "game" is the same as "fire-rescue"`);
      if (unnamed.body.ok) {
        assert.ok(!('game' in unnamed.body), `${who}: the answer to a request without "game" has no "game"`);
        assert.ok(named.body.ok && named.body.game === 'fire-rescue', `${who}: the answer to "fire-rescue" says "fire-rescue"`);
      } else assert.deepEqual(unnamed, named, `${who}: a "no" is the same with and without "game"`);
      assert.deepEqual(unnamed, await ask(undefined, code, before), `${who}: the answer of before, to the letter`);
      assert.equal(JSON.stringify(unnamed), JSON.stringify(await ask(undefined, code, before)), `${who}: also in the order of its fields`);
      // (a "no" is the same in every game; a "yes" is about Fire Rescue and not about Fire Chief or Warehouse Sort)
      if (unnamed.body.ok) assert.notDeepEqual(unnamed, await ask('fire-chief', code), `${who}: and not the answer about Fire Chief`);
      if (unnamed.body.ok) assert.notDeepEqual(unnamed, await ask('warehouse-sort', code), `${who}: and not the answer about Warehouse Sort`);
      if (unnamed.body.ok) assert.notDeepEqual(unnamed, await ask('locker-room', code), `${who}: and not the answer about Locker Room`);
      if (unnamed.body.ok) assert.notDeepEqual(unnamed, await ask('fire-cadet', code), `${who}: and not the answer about Fire Cadet`);
      if (unnamed.body.ok) assert.notDeepEqual(unnamed, await ask('fire-fighter', code), `${who}: and not the answer about Fire Fighter`);
      if (unnamed.body.ok) assert.notDeepEqual(unnamed, await ask('robot-en-fete', code), `${who}: and not the answer about Robot en fête 2027`);
      if (unnamed.body.ok) assert.notDeepEqual(unnamed, await ask('logistique-intelligente', code), `${who}: and not the answer about Logistique intelligente`);
      if (unnamed.body.ok) assert.notDeepEqual(unnamed, await ask('drone', code), `${who}: and not the answer about the Drone`);
    }
    // the requests an open page of the live site sends, as its browser writes them - and an empty one
    const visitor = yes(withoutGame(await ask('fire-rescue', null)));
    for (const body of ['{}', '', '  \n', '{"code":null}', '{"code":""}', '{"other":"field"}']) {
      assert.deepEqual((await handleUnlockRequest(post(body), setup)).body, visitor, body);
    }
    const member = yes(withoutGame(await ask('fire-rescue', CODE_A)));
    assert.deepEqual((await handleUnlockRequest(post(`{"code":"${CODE_A}"}`), setup)).body, member);
    // such an answer holds nothing of Fire Chief
    assertOnlyTheirs(await ask(undefined, null), FIRE_RESCUE, RULE[0].forMembers, RULE[0].starters, 'a visitor who names no game');
    assertOnlyTheirs(await ask(undefined, CODE_A), FIRE_RESCUE, RULE[0].forMembers, RULE[0].forMembers, 'a member who names no game');
    assertOnlyTheirs(await ask(undefined, CODE_ADVANCED), FIRE_RESCUE, RULE[0].all, RULE[0].all, 'an advanced code that names no game');
  });

  test('a game that is not one of the nine: 400 "unknown-game" - one and the same answer, with no list of the games there are', async () => {
    const unknown: unknown[] = [
      'fire',
      'chief',
      'fire-chief-2',
      'smart-logistics',
      'sort',
      'warehouse',
      'inspire',
      'Warehouse-Sort', // capitals
      'warehouse sort',
      'warehouse_sort',
      'warehouse-sort ',
      'warehouse-sort,fire-chief',
      'locker',
      'lockerroom',
      'Locker-Room', // capitals
      'locker room',
      'locker_room',
      'locker-room ',
      ' locker-room',
      'locker-room,warehouse-sort',
      'capelli-starter',
      'cadet',
      'firecadet',
      'Fire-Cadet', // capitals
      'fire cadet',
      'fire_cadet',
      'fire-cadet ',
      ' fire-cadet',
      'fire-cadet,fire-rescue',
      'mtiny',
      'rescue-city',
      'fighter',
      'firefighter',
      'Fire-Fighter', // capitals
      'fire fighter',
      'fire_fighter',
      'fire-fighter ',
      ' fire-fighter',
      'fire-fighters',
      'fire-fighter,fire-cadet',
      'makex',
      'fire-city',
      'robot',
      'fete',
      'robot-en-fête', // the name with its accent is not the name
      'Robot-en-fete', // capitals
      'ROBOT-EN-FETE',
      'robot en fete',
      'robot_en_fete',
      'robotenfete',
      'robot-en-fete ',
      ' robot-en-fete',
      'robot-en-fete-2027',
      'robot-en-fete,warehouse-sort',
      'warehouse-sort-fr',
      'logistique',
      'logi',
      'Logistique-intelligente', // capitals
      'LOGISTIQUE-INTELLIGENTE',
      'logistique intelligente',
      'logistique_intelligente',
      'logistiqueintelligente',
      'logistique-intelligente ',
      ' logistique-intelligente',
      'logistique-intelligente-2027',
      'logistique-intelligente,robot-en-fete',
      'smart-logistics',
      'Drone', // capitals
      'DRONE',
      'drones',
      'drone ',
      ' drone',
      'drone-2027',
      'drone,fire-rescue',
      'drone-simulator',
      'drone-first-hop', // an example is no game
      'quadcopter',
      'Fire-Chief', // capitals
      'FIRE-RESCUE',
      ' fire-chief', // blanks
      'fire-chief ',
      'fire chief',
      'fire_chief',
      'fire-rescue,fire-chief',
      '*',
      '',
      '   ',
      // what is no text at all
      null,
      0,
      1,
      true,
      false,
      [],
      ['fire-chief'],
      {},
      { game: 'fire-chief' },
      // names that every object answers to
      '__proto__',
      'constructor',
      'toString',
      'hasOwnProperty',
      'x'.repeat(200),
    ];
    const answers = new Set<string>();
    for (const game of unknown) {
      for (const code of [null, CODE_A, CODE_ADVANCED, CODE_NOT_LISTED, 'not a code']) {
        const response = await ask(game, code);
        const what = `${JSON.stringify(game)} with ${code === null ? 'no code' : code}`;
        assert.equal(response.status, 400, what);
        assert.deepEqual(response.body, { ok: false, reason: 'unknown-game' }, what);
        assert.deepEqual(response.headers, { 'Cache-Control': 'no-store' }, what);
        assertNoExampleData(response, what);
        answers.add(JSON.stringify(response));
      }
    }
    assert.equal(answers.size, 1, 'one and the same answer: with a right code, a wrong one and none');
    // the answer names no game (assertNoExampleData looks for both names) and holds no list
    assert.equal([...answers][0], '{"status":400,"headers":{"Cache-Control":"no-store"},"body":{"ok":false,"reason":"unknown-game"}}');

    // the games are the ones of the setup: a server that has Fire Rescue alone does not know Fire Chief
    assert.deepEqual((await ask('fire-chief', null, { games: rescueOnly() })).body, { ok: false, reason: 'unknown-game' });
    assert.equal((await ask('fire-rescue', null, { games: rescueOnly() })).status, 200);
    // ... and one without Fire Rescue cannot answer a request that names no game
    assert.deepEqual((await ask(undefined, null, { games: [FIRE_CHIEF] })).body, { ok: false, reason: 'unknown-game' });
    // a server from before Warehouse Sort does not know it either - and still answers the other two as before
    const beforeSort: Partial<UnlockSetup> = { games: [FIRE_RESCUE, FIRE_CHIEF] };
    assert.deepEqual((await ask('warehouse-sort', null, beforeSort)).body, { ok: false, reason: 'unknown-game' });
    for (const game of [undefined, 'fire-rescue', 'fire-chief']) {
      for (const code of [null, CODE_A, CODE_ADVANCED, CODE_NOT_LISTED]) {
        assert.equal(JSON.stringify(await ask(game, code)), JSON.stringify(await ask(game, code, beforeSort)), `${game} with ${code}: the same answer, letter for letter, as without a third game`);
      }
    }
    // ... and a server from before Locker Room (the three games of before) does not know Locker Room - and answers the other three as before
    const beforeLocker: Partial<UnlockSetup> = { games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT] };
    assert.deepEqual((await ask('locker-room', null, beforeLocker)).body, { ok: false, reason: 'unknown-game' });
    for (const game of [undefined, 'fire-rescue', 'fire-chief', 'warehouse-sort']) {
      for (const code of [null, CODE_A, CODE_B, CODE_ADVANCED, CODE_ADVANCED_2, CODE_NOT_LISTED, 'not a code']) {
        assert.equal(JSON.stringify(await ask(game, code)), JSON.stringify(await ask(game, code, beforeLocker)), `${game} with ${code}: the same answer, letter for letter, as without a fourth game`);
      }
    }
    // ... and a server from before Fire Cadet (the four games of before) does not know Fire Cadet - and answers the other four as before
    const beforeCadet: Partial<UnlockSetup> = { games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM] };
    assert.deepEqual((await ask('fire-cadet', null, beforeCadet)).body, { ok: false, reason: 'unknown-game' });
    for (const game of [undefined, 'fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room']) {
      for (const code of [null, CODE_A, CODE_B, CODE_ADVANCED, CODE_ADVANCED_2, CODE_NOT_LISTED, 'not a code']) {
        assert.equal(JSON.stringify(await ask(game, code)), JSON.stringify(await ask(game, code, beforeCadet)), `${game} with ${code}: the same answer, letter for letter, as without a fifth game`);
      }
    }
    // ... and a server from before Fire Fighter (the five games of before) does not know Fire Fighter - and answers the other five as before
    const beforeFighter: Partial<UnlockSetup> = { games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET] };
    assert.deepEqual((await ask('fire-fighter', null, beforeFighter)).body, { ok: false, reason: 'unknown-game' });
    for (const game of [undefined, 'fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-cadet']) {
      for (const code of [null, CODE_A, CODE_B, CODE_ADVANCED, CODE_ADVANCED_2, CODE_NOT_LISTED, 'not a code']) {
        assert.equal(JSON.stringify(await ask(game, code)), JSON.stringify(await ask(game, code, beforeFighter)), `${game} with ${code}: the same answer, letter for letter, as without a sixth game`);
      }
    }
    // ... and a server from before Robot en fête 2027 (the six games of before) does not know it - and answers the other six as before
    const beforeFete: Partial<UnlockSetup> = { games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET, FIRE_FIGHTER] };
    assert.deepEqual((await ask('robot-en-fete', null, beforeFete)).body, { ok: false, reason: 'unknown-game' });
    for (const game of [undefined, 'fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-cadet', 'fire-fighter']) {
      for (const code of [null, CODE_A, CODE_B, CODE_ADVANCED, CODE_ADVANCED_2, CODE_NOT_LISTED, 'not a code']) {
        assert.equal(JSON.stringify(await ask(game, code)), JSON.stringify(await ask(game, code, beforeFete)), `${game} with ${code}: the same answer, letter for letter, as without a seventh game`);
      }
    }
    // ... and a server from before Logistique intelligente (the seven games of before) does not know it - and answers the other seven as before
    const beforeLogi: Partial<UnlockSetup> = { games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET, FIRE_FIGHTER, ROBOT_EN_FETE] };
    assert.deepEqual((await ask('logistique-intelligente', null, beforeLogi)).body, { ok: false, reason: 'unknown-game' });
    for (const game of [undefined, 'fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-cadet', 'fire-fighter', 'robot-en-fete']) {
      for (const code of [null, CODE_A, CODE_B, CODE_ADVANCED, CODE_ADVANCED_2, CODE_NOT_LISTED, 'not a code']) {
        assert.equal(JSON.stringify(await ask(game, code)), JSON.stringify(await ask(game, code, beforeLogi)), `${game} with ${code}: the same answer, letter for letter, as without an eighth game`);
      }
    }
    // ... and a server from before the Drone (the eight games of before) does not know it - and answers the other eight as before
    const beforeDrone: Partial<UnlockSetup> = { games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET, FIRE_FIGHTER, ROBOT_EN_FETE, LOGISTIQUE_INTELLIGENTE] };
    assert.deepEqual((await ask('drone', null, beforeDrone)).body, { ok: false, reason: 'unknown-game' });
    for (const game of [undefined, 'fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-cadet', 'fire-fighter', 'robot-en-fete', 'logistique-intelligente']) {
      for (const code of [null, CODE_A, CODE_B, CODE_ADVANCED, CODE_ADVANCED_2, CODE_NOT_LISTED, 'not a code']) {
        assert.equal(JSON.stringify(await ask(game, code)), JSON.stringify(await ask(game, code, beforeDrone)), `${game} with ${code}: the same answer, letter for letter, as without a ninth game`);
      }
    }

    // what is not such a request at all is still "bad-request", whatever game it names
    for (const body of ['{"game":"fire-chief","code":123}', '{"game":"nonsense","code":["FIRE-AAAA-2222"]}', '["fire-chief"]', '"fire-chief"', 'fire-chief']) {
      const response = await handleUnlockRequest(post(body), setup);
      assert.equal(response.status, 400, body);
      assert.deepEqual(response.body, { ok: false, reason: 'bad-request' }, body);
    }
    // and the game is named in the request's text, nowhere else
    const noJson = await handleUnlockRequest(post({ game: 'fire-chief' }, '10.0.0.1', 'text/plain'), setup);
    assert.equal(noJson.status, 415);
    assertNoExampleData(noJson, 'a request that does not say it is JSON');
  });

  test('a request about an unknown game is turned away before its code is looked at: it uses up no try', async () => {
    const limiter = new AttemptLimiter(2, 60_000, 5000, 1_000);
    const from = (game: unknown, code: string) => handleUnlockRequest(post({ game, code }, 'school'), { ...setup, limiter, now: () => 1_000 });
    for (let i = 0; i < 10; i++) assert.equal((await from('no-such-game', CODE_NOT_LISTED)).status, 400);
    assert.equal((limiter as unknown as { clients: Map<string, unknown> }).clients.size, 0, 'nothing is remembered about this address');
    assert.equal((await from('fire-chief', CODE_NOT_LISTED)).status, 403, 'the first wrong code is still checked at full speed');
    assert.equal((await from('fire-rescue', CODE_NOT_LISTED)).status, 403, 'and the second');
  });

  test('one code for every game: what it is does not depend on the game', async () => {
    for (const { game } of RULE) {
      assert.equal(yes(await ask(game.game, CODE_A)).member, true, `${game.game}: a member code`);
      assert.equal(yes(await ask(game.game, CODE_ADVANCED)).member, true, `${game.game}: an advanced code`);
      // a cancelled code is cancelled in every game, and the others go on working in every game
      const cancelled: Partial<UnlockSetup> = { codes: setup.codes.filter((entry) => entry.no !== 1), advancedCodes: setup.advancedCodes.filter((entry) => entry.no !== 1) };
      for (const code of [CODE_A, CODE_ADVANCED]) {
        const response = await ask(game.game, code, cancelled);
        assert.equal(response.status, 403, `${game.game}: ${code}`);
        assertNoExampleData(response, `${game.game}: a cancelled code`);
      }
      assert.equal(yes(await ask(game.game, CODE_B, cancelled)).cards.length, 5);
      assert.equal(yes(await ask(game.game, CODE_ADVANCED_2, cancelled)).cards.length, game.examples.length);
    }
    // the setup has two lists of codes and no third: there is no code that works in one game only
    assert.deepEqual(Object.keys(setup).sort(), ['advancedCodes', 'advancedOnly', 'codes', 'games', 'openToEveryone']);
    for (const game of ALL_GAMES) assert.deepEqual(Object.keys(game).sort(), ['examples', 'game', 'levels'], 'a game has examples and headings, no codes of its own');
  });

  test('the owner\'s lists hold the ids of both games together: a line opens or hides the example of the game it belongs to, and nothing in the other', async () => {
    // a Fire Chief starter locked again, a Fire Rescue intermediate example opened to everyone
    const moved: Partial<UnlockSetup> = { openToEveryone: ['hello', 'line-follow', 'gripper-demo', 'one-bucket', 'chief-first-wall', 'chief-count-lines'] };
    assert.deepEqual(ids(yes(await ask('fire-rescue', null, moved)).examples), ['hello', 'line-follow', 'gripper-demo', 'one-bucket']);
    assert.deepEqual(ids(yes(await ask('fire-chief', null, moved)).examples), ['chief-first-wall', 'chief-count-lines']);
    assert.deepEqual(ids(yes(await ask('fire-chief', null, moved)).cards), RULE[1].forMembers, 'the locked starter is still a card');
    // "full-mission" is the example of Fire Rescue: hiding it alone leaves the one of Fire Chief for every member
    const oneHidden: Partial<UnlockSetup> = { advancedOnly: ['full-mission'] };
    assert.deepEqual(ids(yes(await ask('fire-rescue', CODE_A, oneHidden)).cards), RULE[0].all.filter((id) => id !== 'full-mission'));
    assert.deepEqual(ids(yes(await ask('fire-chief', CODE_A, oneHidden)).cards), RULE[1].all);
    assert.deepEqual(ids(yes(await ask('fire-chief', null, oneHidden)).cards), RULE[1].all, 'a visitor sees its card too, with a lock');
    // and the other way round
    const otherHidden: Partial<UnlockSetup> = { advancedOnly: ['chief-full-mission'] };
    assert.deepEqual(ids(yes(await ask('fire-rescue', CODE_A, otherHidden)).cards), RULE[0].all);
    assert.deepEqual(ids(yes(await ask('fire-chief', CODE_A, otherHidden)).cards), RULE[1].forMembers);
    assert.deepEqual(ids(yes(await ask('warehouse-sort', CODE_A, otherHidden)).cards), RULE[2].all, 'and nothing changes in Warehouse Sort');
    // a line of Warehouse Sort decides about Warehouse Sort alone
    const sortMoved: Partial<UnlockSetup> = { openToEveryone: [...setup.openToEveryone, 'sort-one-cube'], advancedOnly: ['sort-two-cubes'] };
    assert.deepEqual(ids(yes(await ask('warehouse-sort', null, sortMoved)).examples), [...RULE[2].starters, 'sort-one-cube']);
    assert.deepEqual(ids(yes(await ask('warehouse-sort', null, sortMoved)).cards), ['sort-leave-start', 'sort-white-line', 'sort-cube-colour', 'sort-one-cube', 'sort-all-cubes']);
    for (const rule of RULE.filter((other) => other.game !== WAREHOUSE_SORT)) {
      assert.deepEqual(ids(yes(await ask(rule.game.game, null, sortMoved)).examples), rule.starters, rule.game.game);
      assert.deepEqual(ids(yes(await ask(rule.game.game, CODE_A, sortMoved)).cards), rule.all, `${rule.game.game}: nothing hidden there`);
    }
    // a line of Locker Room decides about Locker Room alone
    const lockerMoved: Partial<UnlockSetup> = { openToEveryone: [...setup.openToEveryone, 'locker-team-cube'], advancedOnly: ['locker-two-tokens'] };
    assert.deepEqual(ids(yes(await ask('locker-room', null, lockerMoved)).examples), [...RULE[3].starters, 'locker-team-cube']);
    assert.deepEqual(ids(yes(await ask('locker-room', null, lockerMoved)).cards), ['locker-to-station', 'locker-follow-line', 'locker-read-card', 'locker-team-cube', 'locker-whole-mission']);
    assert.deepEqual(ids(yes(await ask('locker-room', CODE_ADVANCED, lockerMoved)).cards), RULE[3].all);
    for (const rule of RULE.filter((other) => other.game !== LOCKER_ROOM)) {
      assert.deepEqual(ids(yes(await ask(rule.game.game, null, lockerMoved)).examples), rule.starters, rule.game.game);
      assert.deepEqual(ids(yes(await ask(rule.game.game, CODE_A, lockerMoved)).cards), rule.all, `${rule.game.game}: nothing hidden there`);
    }
    // the advanced example of Locker Room is hidden by its own line: hiding the advanced examples of the other games hides nothing here
    const othersHidden: Partial<UnlockSetup> = { advancedOnly: ['smart-bucket', 'full-mission', 'chief-full-mission', 'sort-all-cubes', 'cadet-all-four', 'fighter-whole-mission', 'fete-all-cubes', 'logi-toute-mission', 'drone-every-window'] };
    assert.deepEqual(ids(yes(await ask('locker-room', CODE_A, othersHidden)).cards), RULE[3].all);
    assert.deepEqual(ids(yes(await ask('locker-room', null, othersHidden)).cards), RULE[3].all, 'a visitor sees its card too, with a lock');
    // a line of Fire Cadet decides about Fire Cadet alone
    const cadetMoved: Partial<UnlockSetup> = { openToEveryone: [...setup.openToEveryone, 'cadet-two-rescues'], advancedOnly: ['cadet-round-the-sign'] };
    assert.deepEqual(ids(yes(await ask('fire-cadet', null, cadetMoved)).examples), [...RULE[4].starters, 'cadet-two-rescues']);
    assert.deepEqual(ids(yes(await ask('fire-cadet', null, cadetMoved)).cards), ['cadet-three-forward', 'cadet-there-and-back', 'cadet-turn-around', 'cadet-two-rescues', 'cadet-all-four']);
    assert.deepEqual(ids(yes(await ask('fire-cadet', CODE_ADVANCED, cadetMoved)).cards), RULE[4].all);
    for (const rule of RULE.filter((other) => other.game !== FIRE_CADET)) {
      assert.deepEqual(ids(yes(await ask(rule.game.game, null, cadetMoved)).examples), rule.starters, rule.game.game);
      assert.deepEqual(ids(yes(await ask(rule.game.game, CODE_A, cadetMoved)).cards), rule.all, `${rule.game.game}: nothing hidden there`);
    }
    // the advanced example of Fire Cadet is hidden by its own line: hiding the advanced examples of the other games hides nothing here
    const notCadet: Partial<UnlockSetup> = { advancedOnly: ['smart-bucket', 'full-mission', 'chief-full-mission', 'sort-all-cubes', 'locker-whole-mission', 'fighter-whole-mission', 'fete-all-cubes', 'logi-toute-mission', 'drone-every-window'] };
    assert.deepEqual(ids(yes(await ask('fire-cadet', CODE_A, notCadet)).cards), RULE[4].all);
    assert.deepEqual(ids(yes(await ask('fire-cadet', null, notCadet)).cards), RULE[4].all, 'a visitor sees its card too, with a lock');
    // a line of Fire Fighter decides about Fire Fighter alone
    const fighterMoved: Partial<UnlockSetup> = { openToEveryone: [...setup.openToEveryone, 'fighter-left-bay'], advancedOnly: ['fighter-right-bay'] };
    assert.deepEqual(ids(yes(await ask('fire-fighter', null, fighterMoved)).examples), [...RULE[5].starters, 'fighter-left-bay']);
    assert.deepEqual(ids(yes(await ask('fire-fighter', null, fighterMoved)).cards), ['fighter-first-grab', 'fighter-line-to-t', 'fighter-yellow-x', 'fighter-left-bay', 'fighter-whole-mission']);
    assert.deepEqual(ids(yes(await ask('fire-fighter', CODE_ADVANCED, fighterMoved)).cards), RULE[5].all);
    for (const rule of RULE.filter((other) => other.game !== FIRE_FIGHTER)) {
      assert.deepEqual(ids(yes(await ask(rule.game.game, null, fighterMoved)).examples), rule.starters, rule.game.game);
      assert.deepEqual(ids(yes(await ask(rule.game.game, CODE_A, fighterMoved)).cards), rule.all, `${rule.game.game}: nothing hidden there`);
    }
    // the advanced example of Fire Fighter is hidden by its own line: hiding the advanced examples of the other games hides nothing here
    const notFighter: Partial<UnlockSetup> = { advancedOnly: ['smart-bucket', 'full-mission', 'chief-full-mission', 'sort-all-cubes', 'locker-whole-mission', 'cadet-all-four', 'fete-all-cubes', 'logi-toute-mission', 'drone-every-window'] };
    assert.deepEqual(ids(yes(await ask('fire-fighter', CODE_A, notFighter)).cards), RULE[5].all);
    assert.deepEqual(ids(yes(await ask('fire-fighter', null, notFighter)).cards), RULE[5].all, 'a visitor sees its card too, with a lock');
    // a line of Robot en fête 2027 decides about Robot en fête 2027 alone - and not about Warehouse Sort, whose examples are its twins
    const feteMoved: Partial<UnlockSetup> = { openToEveryone: [...setup.openToEveryone, 'fete-one-cube'], advancedOnly: ['fete-two-cubes'] };
    assert.deepEqual(ids(yes(await ask('robot-en-fete', null, feteMoved)).examples), [...RULE[6].starters, 'fete-one-cube']);
    assert.deepEqual(ids(yes(await ask('robot-en-fete', null, feteMoved)).cards), ['fete-leave-start', 'fete-white-line', 'fete-cube-colour', 'fete-one-cube', 'fete-all-cubes']);
    assert.deepEqual(ids(yes(await ask('robot-en-fete', CODE_ADVANCED, feteMoved)).cards), RULE[6].all);
    for (const rule of RULE.filter((other) => other.game !== ROBOT_EN_FETE)) {
      assert.deepEqual(ids(yes(await ask(rule.game.game, null, feteMoved)).examples), rule.starters, rule.game.game);
      assert.deepEqual(ids(yes(await ask(rule.game.game, CODE_A, feteMoved)).cards), rule.all, `${rule.game.game}: nothing hidden there`);
    }
    // the advanced example of Robot en fête 2027 is hidden by its own line: hiding the one of Warehouse Sort (and of the others) hides nothing here
    const notFete: Partial<UnlockSetup> = { advancedOnly: ['smart-bucket', 'full-mission', 'chief-full-mission', 'sort-all-cubes', 'locker-whole-mission', 'cadet-all-four', 'fighter-whole-mission', 'logi-toute-mission', 'drone-every-window'] };
    assert.deepEqual(ids(yes(await ask('robot-en-fete', CODE_A, notFete)).cards), RULE[6].all);
    assert.deepEqual(ids(yes(await ask('robot-en-fete', null, notFete)).cards), RULE[6].all, 'a visitor sees its card too, with a lock');
    assert.deepEqual(ids(yes(await ask('warehouse-sort', CODE_A, notFete)).cards), RULE[2].forMembers, 'while the one of Warehouse Sort is hidden');
    // a line of Logistique intelligente decides about Logistique intelligente alone - and not about Tri d'entrepôt, the other French page
    const logiMoved: Partial<UnlockSetup> = { openToEveryone: [...setup.openToEveryone, 'logi-pile-e7'], advancedOnly: ['logi-empiler-e6'] };
    assert.deepEqual(ids(yes(await ask('logistique-intelligente', null, logiMoved)).examples), [...RULE[7].starters, 'logi-pile-e7']);
    assert.deepEqual(ids(yes(await ask('logistique-intelligente', null, logiMoved)).cards), ['logi-ligne-croix', 'logi-cube-dessus', 'logi-un-cube-e8', 'logi-pile-e7', 'logi-toute-mission']);
    assert.deepEqual(ids(yes(await ask('logistique-intelligente', CODE_ADVANCED, logiMoved)).cards), RULE[7].all);
    for (const rule of RULE.filter((other) => other.game !== LOGISTIQUE_INTELLIGENTE)) {
      assert.deepEqual(ids(yes(await ask(rule.game.game, null, logiMoved)).examples), rule.starters, rule.game.game);
      assert.deepEqual(ids(yes(await ask(rule.game.game, CODE_A, logiMoved)).cards), rule.all, `${rule.game.game}: nothing hidden there`);
    }
    // the advanced example of Logistique intelligente is hidden by its own line: hiding the ones of the other games hides nothing here
    const notLogi: Partial<UnlockSetup> = { advancedOnly: ['smart-bucket', 'full-mission', 'chief-full-mission', 'sort-all-cubes', 'locker-whole-mission', 'cadet-all-four', 'fighter-whole-mission', 'fete-all-cubes', 'drone-every-window'] };
    assert.deepEqual(ids(yes(await ask('logistique-intelligente', CODE_A, notLogi)).cards), RULE[7].all);
    assert.deepEqual(ids(yes(await ask('logistique-intelligente', null, notLogi)).cards), RULE[7].all, 'a visitor sees its card too, with a lock');
    assert.deepEqual(ids(yes(await ask('robot-en-fete', CODE_A, notLogi)).cards), RULE[6].forMembers, 'while the one of Tri d’entrepôt is hidden');
    // a line of the Drone decides about the Drone alone
    const droneMoved: Partial<UnlockSetup> = { openToEveryone: [...setup.openToEveryone, 'drone-two-windows'], advancedOnly: ['drone-red-hover'] };
    assert.deepEqual(ids(yes(await ask('drone', null, droneMoved)).examples), [...RULE[8].starters, 'drone-two-windows']);
    assert.deepEqual(ids(yes(await ask('drone', null, droneMoved)).cards), ['drone-first-hop', 'drone-hop-helipad', 'drone-window-one', 'drone-two-windows', 'drone-every-window']);
    assert.deepEqual(ids(yes(await ask('drone', CODE_ADVANCED, droneMoved)).cards), RULE[8].all);
    for (const rule of RULE.filter((other) => other.game !== DRONE)) {
      assert.deepEqual(ids(yes(await ask(rule.game.game, null, droneMoved)).examples), rule.starters, rule.game.game);
      assert.deepEqual(ids(yes(await ask(rule.game.game, CODE_A, droneMoved)).cards), rule.all, `${rule.game.game}: nothing hidden there`);
    }
    // the advanced example of the Drone is hidden by its own line: hiding the ones of the other games hides nothing here
    const notDrone: Partial<UnlockSetup> = { advancedOnly: ['smart-bucket', 'full-mission', 'chief-full-mission', 'sort-all-cubes', 'locker-whole-mission', 'cadet-all-four', 'fighter-whole-mission', 'fete-all-cubes', 'logi-toute-mission'] };
    assert.deepEqual(ids(yes(await ask('drone', CODE_A, notDrone)).cards), RULE[8].all);
    assert.deepEqual(ids(yes(await ask('drone', null, notDrone)).cards), RULE[8].all, 'a visitor sees its card too, with a lock');
    assert.deepEqual(ids(yes(await ask('logistique-intelligente', CODE_A, notDrone)).cards), RULE[7].forMembers, 'while the one of Logistique intelligente is hidden');
  });

  test('the website is not built while "examplesForAdvancedCodesOnly" names something that is an example of neither game', () => {
    assert.deepEqual(mistakesInSetup(setup), [], 'the advanced examples of both games: all is well');
    assert.deepEqual(mistakesInSetup({ games: ALL_GAMES, advancedOnly: ALL_GAMES.flatMap((game) => game.examples.map((example) => example.id)) }), [], 'every example of both games is an example');
    for (const slip of ['chief-full-misson', 'chief-fullmission', 'Chief-Full-Mission', 'cheif-full-mission', 'chief-', 'full-mission-chief', 'first-wall', 'fire-chief', 'fire-rescue', 'chief full mission']) {
      const mistakes = mistakesInSetup({ ...setup, advancedOnly: ['full-mission', 'chief-full-mission', slip] });
      assert.equal(mistakes.length, 1, JSON.stringify(slip));
      // the sentence says which file, which list and which line, what goes wrong, and where the right ids are
      for (const part of ['content/simulator-codes.ts', '"examplesForAdvancedCodesOnly"', `'${slip}'`, 'not the id of an example of any game', 'NOT be hidden', 'letter by letter', 'at the top of that file']) {
        assert.ok(mistakes[0].includes(part), `${JSON.stringify(slip)}: the sentence says "${part}": ${mistakes[0]}`);
      }
      // it names what the owner wrote, and no example: it ends up in a build log
      const besidesTheSlip = mistakes[0].split(`'${slip}'`).join('');
      for (const example of ALL_GAMES.flatMap((game) => game.examples)) {
        assert.ok(!mistakes[0].includes(example.title), example.title);
        if (example.id.includes('-')) assert.ok(!besidesTheSlip.includes(example.id), example.id);
      }
    }
    // an id is looked for in EVERY game: with one game alone, the id of another is a mistake
    assert.equal(mistakesInSetup({ games: rescueOnly(), advancedOnly: ['chief-full-mission'] }).length, 1);
    assert.equal(mistakesInSetup({ games: [FIRE_RESCUE, FIRE_CHIEF], advancedOnly: ['sort-all-cubes'] }).length, 1);
    assert.deepEqual(mistakesInSetup({ games: ALL_GAMES, advancedOnly: ['sort-all-cubes'] }), []);
    assert.equal(mistakesInSetup({ games: ALL_GAMES, advancedOnly: ['sort-all-cube'] }).length, 1, 'a misspelt id of Warehouse Sort stops the build too');
    assert.equal(mistakesInSetup({ games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT], advancedOnly: ['locker-whole-mission'] }).length, 1);
    assert.deepEqual(mistakesInSetup({ games: ALL_GAMES, advancedOnly: ['locker-whole-mission'] }), []);
    for (const slip of ['locker-whole-misson', 'locker-wholemission', 'Locker-Whole-Mission', 'locker-room', 'whole-mission', 'locker-']) {
      assert.equal(mistakesInSetup({ games: ALL_GAMES, advancedOnly: [slip] }).length, 1, `a misspelt id of Locker Room stops the build too: ${slip}`);
    }
    assert.equal(mistakesInSetup({ games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM], advancedOnly: ['cadet-all-four'] }).length, 1);
    assert.deepEqual(mistakesInSetup({ games: ALL_GAMES, advancedOnly: ['cadet-all-four'] }), []);
    for (const slip of ['cadet-all-for', 'cadet-allfour', 'Cadet-All-Four', 'fire-cadet', 'all-four', 'cadet-', 'cadet-all-four ']) {
      assert.equal(mistakesInSetup({ games: ALL_GAMES, advancedOnly: [slip] }).length, 1, `a misspelt id of Fire Cadet stops the build too: ${JSON.stringify(slip)}`);
    }
    assert.equal(mistakesInSetup({ games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET], advancedOnly: ['fighter-whole-mission'] }).length, 1);
    assert.deepEqual(mistakesInSetup({ games: ALL_GAMES, advancedOnly: ['fighter-whole-mission'] }), []);
    for (const slip of ['fighter-whole-misson', 'fighter-wholemission', 'Fighter-Whole-Mission', 'fire-fighter', 'whole-mission', 'fighter-', 'fighter-whole-mission ', 'fire-fighter-whole-mission']) {
      assert.equal(mistakesInSetup({ games: ALL_GAMES, advancedOnly: [slip] }).length, 1, `a misspelt id of Fire Fighter stops the build too: ${JSON.stringify(slip)}`);
    }
    assert.equal(mistakesInSetup({ games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET, FIRE_FIGHTER], advancedOnly: ['fete-all-cubes'] }).length, 1);
    assert.deepEqual(mistakesInSetup({ games: ALL_GAMES, advancedOnly: ['fete-all-cubes'] }), []);
    for (const slip of ['fete-all-cube', 'fete-allcubes', 'Fete-All-Cubes', 'fête-all-cubes', 'robot-en-fete', 'all-cubes', 'fete-', 'fete-all-cubes ', 'robot-en-fete-all-cubes']) {
      assert.equal(mistakesInSetup({ games: ALL_GAMES, advancedOnly: [slip] }).length, 1, `a misspelt id of Robot en fête 2027 stops the build too: ${JSON.stringify(slip)}`);
    }
    assert.equal(mistakesInSetup({ games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET, FIRE_FIGHTER, ROBOT_EN_FETE], advancedOnly: ['logi-toute-mission'] }).length, 1);
    assert.deepEqual(mistakesInSetup({ games: ALL_GAMES, advancedOnly: ['logi-toute-mission'] }), []);
    for (const slip of ['logi-toute-missions', 'logi-toutemission', 'Logi-Toute-Mission', 'logi-toute-mission ', 'logistique-intelligente', 'toute-mission', 'logi-', 'logistique-toute-mission', 'logi-toute-la-mission']) {
      assert.equal(mistakesInSetup({ games: ALL_GAMES, advancedOnly: [slip] }).length, 1, `a misspelt id of Logistique intelligente stops the build too: ${JSON.stringify(slip)}`);
    }
    assert.equal(mistakesInSetup({ games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET, FIRE_FIGHTER, ROBOT_EN_FETE, LOGISTIQUE_INTELLIGENTE], advancedOnly: ['drone-every-window'] }).length, 1);
    assert.deepEqual(mistakesInSetup({ games: ALL_GAMES, advancedOnly: ['drone-every-window'] }), []);
    for (const slip of ['drone-every-windows', 'drone-everywindow', 'Drone-Every-Window', 'drone-every-window ', 'drone', 'every-window', 'drone-', 'drone-whole-run', 'drone-every-window-every-red-ball']) {
      assert.equal(mistakesInSetup({ games: ALL_GAMES, advancedOnly: [slip] }).length, 1, `a misspelt id of the Drone stops the build too: ${JSON.stringify(slip)}`);
    }
    assert.equal(mistakesInSetup({ games: [FIRE_CHIEF], advancedOnly: ['full-mission'] }).length, 1);
    assert.deepEqual(mistakesInSetup({ games: [FIRE_CHIEF], advancedOnly: ['chief-full-mission'] }), []);
    assert.equal(mistakesInSetup({ games: [], advancedOnly: ['full-mission'] }).length, 1, 'no game, no example');
    assert.deepEqual(mistakesInSetup({ games: [], advancedOnly: [] }), []);
  });

  test('two games with the same id for an example: the website is not built with that either', async () => {
    const twin: GameExamples = { game: 'fire-chief', examples: FIRE_CHIEF.examples.map((example) => (example.id === 'chief-first-wall' ? { ...example, id: 'hello' } : example)), levels: FIRE_CHIEF.levels };
    const mistakes = mistakesInSetup({ games: [FIRE_RESCUE, twin], advancedOnly: ['full-mission', 'chief-full-mission'] });
    assert.equal(mistakes.length, 1);
    for (const part of ['"fire-rescue" and "fire-chief"', 'the same id', 'content/simulator-codes.ts', 'sample-catalog.ts', 'members.test.ts']) assert.ok(mistakes[0].includes(part), `${part}: ${mistakes[0]}`);
    // it names the two games and no example
    assert.ok(!mistakes[0].includes("'hello'") && !mistakes[0].includes('Hello'), mistakes[0]);
    // two doubles between the same two games are one thing to put right; the same id twice in ONE game is not this function's business
    const twins: GameExamples = { ...twin, examples: twin.examples.map((example) => (example.id === 'chief-count-lines' ? { ...example, id: 'one-bucket' } : example)) };
    assert.equal(mistakesInSetup({ games: [FIRE_RESCUE, twins], advancedOnly: [] }).length, 1);
    assert.deepEqual(mistakesInSetup({ games: [{ ...FIRE_RESCUE, examples: [...FIRE_RESCUE.examples, FIRE_RESCUE.examples[0]] }], advancedOnly: [] }), []);
    // and what such a double would do if it went live: one line of the owner's list opens an example in each game
    const live: Partial<UnlockSetup> = { games: [FIRE_RESCUE, twin], openToEveryone: ['hello'] };
    const openIn = async (game: string): Promise<string[]> => {
      const response = await handleUnlockRequest(post({ game }), { ...setup, ...live });
      assert.ok(response.body.ok);
      return response.body.examples.map((example) => example.id);
    };
    assert.deepEqual(await openIn('fire-rescue'), ['hello']);
    assert.deepEqual(await openIn('fire-chief'), ['hello'], 'which is why the build stops');
  });

  describe('wrong codes are counted per address, across all games', () => {
    /** Wrong codes that all have the shape of a code (so that each one is really checked). */
    const wrongCode = (i: number): string => formatCode(`VVVV${[...String(i).padStart(4, '2')].map((d) => CODE_ALPHABET[Number(d)]).join('')}`);

    test('switching the game gives no new tries: the tries of both games draw on one count', async () => {
      const limiter = new AttemptLimiter(4, 60_000, 5000, 1_000);
      let clock = 1_000;
      const from = (game: unknown, code: string | null, client = 'school') => ask(game, code, { limiter, now: () => clock }, client);

      // four wrong codes at full speed: two in each game, turn and turn about
      assert.equal((await from('fire-rescue', wrongCode(1))).status, 403);
      assert.equal((await from('fire-chief', wrongCode(2))).status, 403);
      assert.equal((await from('fire-rescue', wrongCode(3))).status, 403);
      assert.equal((await from('fire-chief', wrongCode(4))).status, 403);
      // the limit is reached - for the address, in every game. One code goes through the slow lane ...
      assert.equal((await from('fire-chief', wrongCode(5))).status, 403, 'the one turn of the slow lane');
      // ... and until the second is over nothing is checked, in no game and not without a game either
      for (const game of [...EXAMPLES_GAMES, undefined]) {
        for (const code of [wrongCode(6), CODE_A, CODE_ADVANCED]) {
          const waiting = await from(game, code);
          assert.equal(waiting.status, 429, `${game}: ${code}`);
          assert.deepEqual(waiting.body, { ok: false, reason: 'too-many-attempts' });
          assert.equal(waiting.headers['Retry-After'], '1');
          assertNoExampleData(waiting, `${game}: too many attempts`);
        }
      }
      // a request without a code is always answered, in both games, and another address is not affected
      assert.equal((await from('fire-rescue', null)).status, 200);
      assert.equal((await from('fire-chief', null)).status, 200);
      assert.equal((await from('fire-chief', CODE_A, 'somewhere else')).status, 200);

      // a second later: one turn, for the address - not one per game
      clock = 2_000;
      assert.equal((await from('fire-rescue', wrongCode(7))).status, 403);
      assert.equal((await from('fire-chief', wrongCode(8))).status, 429, 'the turn of this second was used in the other game');
      // a right code waits its turn like any other, opens its game, and does not use the turn up
      clock = 3_000;
      assert.deepEqual(ids(yes(await from('fire-chief', CODE_A)).examples), RULE[1].forMembers);
      assert.deepEqual(ids(yes(await from('fire-rescue', CODE_ADVANCED)).examples), RULE[0].all);
      assert.equal((await from('fire-chief', wrongCode(9))).status, 403);
      assert.equal((await from('fire-rescue', CODE_A)).status, 429);

      // when the time is over, the address is back at full speed - in both games
      clock = 1_000 + 60_000;
      for (let i = 0; i < 4; i++) assert.equal((await from(i % 2 === 0 ? 'fire-chief' : 'fire-rescue', wrongCode(20 + i))).status, 403);
      assert.equal((await from('fire-chief', CODE_A)).status, 200);
    });

    test('all the tries used up in one game leave none at full speed in the other - and none for a request that names no game', async () => {
      for (const [first, then] of [
        ['fire-rescue', 'fire-chief'],
        ['fire-chief', 'fire-rescue'],
        ['fire-chief', undefined],
        [undefined, 'fire-chief'],
      ] as const) {
        const limiter = new AttemptLimiter(3, 60_000, 5000, 1_000);
        const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 5_000 });
        for (let i = 0; i < 3; i++) assert.equal((await from(first, wrongCode(i))).status, 403);
        assert.equal((await from(then, wrongCode(3))).status, 403, `${first} then ${then}: the slow lane`);
        assert.equal((await from(then, wrongCode(4))).status, 429, `${first} then ${then}: no fresh tries in the other game`);
        assert.equal((await from(first, wrongCode(5))).status, 429);
        // the limiter remembers the address and nothing about a game
        const remembered = (limiter as unknown as { clients: Map<string, unknown> }).clients;
        assert.deepEqual([...remembered.keys()], ['10.0.0.1']);
      }
    });

    test('Warehouse Sort draws on the same count: tries used in the other two games leave none at full speed there, and the other way round', async () => {
      for (const [first, then] of [
        ['fire-rescue', 'warehouse-sort'],
        ['fire-chief', 'warehouse-sort'],
        [undefined, 'warehouse-sort'],
        ['warehouse-sort', 'fire-rescue'],
        ['warehouse-sort', 'fire-chief'],
        ['warehouse-sort', undefined],
      ] as const) {
        const limiter = new AttemptLimiter(3, 60_000, 5000, 1_000);
        const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 5_000 });
        for (let i = 0; i < 3; i++) assert.equal((await from(first, wrongCode(i))).status, 403);
        assert.equal((await from(then, wrongCode(3))).status, 403, `${first} then ${then}: the slow lane`);
        assert.equal((await from(then, wrongCode(4))).status, 429, `${first} then ${then}: no fresh tries in the other game`);
        assert.equal((await from(then, CODE_A)).status, 429, `${first} then ${then}: a right code waits its turn too`);
        assert.deepEqual([...(limiter as unknown as { clients: Map<string, unknown> }).clients.keys()], ['10.0.0.1']);
      }
      // the three games in turn: one count of four
      const limiter = new AttemptLimiter(4, 60_000, 5000, 1_000);
      const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 7_000 });
      const games = ['fire-rescue', 'fire-chief', 'warehouse-sort', undefined];
      for (let i = 0; i < 4; i++) assert.equal((await from(games[i], wrongCode(10 + i))).status, 403);
      assert.equal((await from('warehouse-sort', wrongCode(14))).status, 403, 'the one turn of the slow lane');
      for (const game of games) assert.equal((await from(game, wrongCode(15))).status, 429, `${game}: waits`);
    });

    test('Locker Room draws on the same count: tries used in the other three games leave none at full speed there, and the other way round', async () => {
      for (const [first, then] of [
        ['fire-rescue', 'locker-room'],
        ['fire-chief', 'locker-room'],
        ['warehouse-sort', 'locker-room'],
        [undefined, 'locker-room'],
        ['locker-room', 'fire-rescue'],
        ['locker-room', 'fire-chief'],
        ['locker-room', 'warehouse-sort'],
        ['locker-room', undefined],
      ] as const) {
        const limiter = new AttemptLimiter(3, 60_000, 5000, 1_000);
        const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 5_000 });
        for (let i = 0; i < 3; i++) assert.equal((await from(first, wrongCode(i))).status, 403);
        assert.equal((await from(then, wrongCode(3))).status, 403, `${first} then ${then}: the slow lane`);
        assert.equal((await from(then, wrongCode(4))).status, 429, `${first} then ${then}: no fresh tries in the other game`);
        assert.equal((await from(then, CODE_A)).status, 429, `${first} then ${then}: a right code waits its turn too`);
        assert.deepEqual([...(limiter as unknown as { clients: Map<string, unknown> }).clients.keys()], ['10.0.0.1']);
      }
      // the four games before Fire Cadet and a request without a game in turn: one count of five
      const limiter = new AttemptLimiter(5, 60_000, 5000, 1_000);
      const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 7_000 });
      const games = ['fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', undefined];
      for (let i = 0; i < 5; i++) assert.equal((await from(games[i], wrongCode(10 + i))).status, 403);
      assert.equal((await from('locker-room', wrongCode(15))).status, 403, 'the one turn of the slow lane');
      for (const game of games) assert.equal((await from(game, wrongCode(16))).status, 429, `${game}: waits`);
      // a second later the slow lane gives one turn, to a right code of Locker Room as to any other
      const later = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 8_001 });
      assert.equal((await later('locker-room', CODE_A)).status, 200, 'a right code in the slow lane opens the examples');
    });

    test('Fire Cadet draws on the same count: tries used in the other four games leave none at full speed there, and the other way round', async () => {
      for (const [first, then] of [
        ['fire-rescue', 'fire-cadet'],
        ['fire-chief', 'fire-cadet'],
        ['warehouse-sort', 'fire-cadet'],
        ['locker-room', 'fire-cadet'],
        [undefined, 'fire-cadet'],
        ['fire-cadet', 'fire-rescue'],
        ['fire-cadet', 'fire-chief'],
        ['fire-cadet', 'warehouse-sort'],
        ['fire-cadet', 'locker-room'],
        ['fire-cadet', undefined],
      ] as const) {
        const limiter = new AttemptLimiter(3, 60_000, 5000, 1_000);
        const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 5_000 });
        for (let i = 0; i < 3; i++) assert.equal((await from(first, wrongCode(i))).status, 403);
        assert.equal((await from(then, wrongCode(3))).status, 403, `${first} then ${then}: the slow lane`);
        assert.equal((await from(then, wrongCode(4))).status, 429, `${first} then ${then}: no fresh tries in the other game`);
        assert.equal((await from(then, CODE_A)).status, 429, `${first} then ${then}: a right code waits its turn too`);
        assert.deepEqual([...(limiter as unknown as { clients: Map<string, unknown> }).clients.keys()], ['10.0.0.1']);
      }
      // the five games before Fire Fighter and a request without a game in turn: one count of six
      const limiter = new AttemptLimiter(6, 60_000, 5000, 1_000);
      const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 7_000 });
      const games = ['fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-cadet', undefined];
      for (let i = 0; i < 6; i++) assert.equal((await from(games[i], wrongCode(10 + i))).status, 403);
      assert.equal((await from('fire-cadet', wrongCode(16))).status, 403, 'the one turn of the slow lane');
      for (const game of games) assert.equal((await from(game, wrongCode(17))).status, 429, `${game}: waits`);
      // a second later the slow lane gives one turn, to a right code of Fire Cadet as to any other
      const later = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 8_001 });
      assert.equal((await later('fire-cadet', CODE_ADVANCED)).status, 200, 'a right code in the slow lane opens the examples');
    });

    test('Fire Fighter draws on the same count: tries used in the other five games leave none at full speed there, and the other way round', async () => {
      for (const [first, then] of [
        ['fire-rescue', 'fire-fighter'],
        ['fire-chief', 'fire-fighter'],
        ['warehouse-sort', 'fire-fighter'],
        ['locker-room', 'fire-fighter'],
        ['fire-cadet', 'fire-fighter'],
        [undefined, 'fire-fighter'],
        ['fire-fighter', 'fire-rescue'],
        ['fire-fighter', 'fire-chief'],
        ['fire-fighter', 'warehouse-sort'],
        ['fire-fighter', 'locker-room'],
        ['fire-fighter', 'fire-cadet'],
        ['fire-fighter', undefined],
      ] as const) {
        const limiter = new AttemptLimiter(3, 60_000, 5000, 1_000);
        const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 5_000 });
        for (let i = 0; i < 3; i++) assert.equal((await from(first, wrongCode(i))).status, 403);
        assert.equal((await from(then, wrongCode(3))).status, 403, `${first} then ${then}: the slow lane`);
        assert.equal((await from(then, wrongCode(4))).status, 429, `${first} then ${then}: no fresh tries in the other game`);
        assert.equal((await from(then, CODE_A)).status, 429, `${first} then ${then}: a right code waits its turn too`);
        assert.deepEqual([...(limiter as unknown as { clients: Map<string, unknown> }).clients.keys()], ['10.0.0.1']);
      }
      // the six games before Robot en fête 2027 and a request without a game in turn: one count of seven
      const limiter = new AttemptLimiter(7, 60_000, 5000, 1_000);
      const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 7_000 });
      const games = ['fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-cadet', 'fire-fighter', undefined];
      for (let i = 0; i < 7; i++) assert.equal((await from(games[i], wrongCode(10 + i))).status, 403);
      assert.equal((await from('fire-fighter', wrongCode(17))).status, 403, 'the one turn of the slow lane');
      for (const game of games) assert.equal((await from(game, wrongCode(18))).status, 429, `${game}: waits`);
      // a second later the slow lane gives one turn, to a right code of Fire Fighter as to any other
      const later = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 8_001 });
      assert.equal((await later('fire-fighter', CODE_A)).status, 200, 'a right code in the slow lane opens the examples');
    });

    test('Robot en fête 2027 draws on the same count: tries used in Warehouse Sort - or in any other game - leave none at full speed there, and the other way round', async () => {
      for (const [first, then] of [
        ['warehouse-sort', 'robot-en-fete'],
        ['robot-en-fete', 'warehouse-sort'],
        ['fire-rescue', 'robot-en-fete'],
        ['fire-fighter', 'robot-en-fete'],
        [undefined, 'robot-en-fete'],
        ['robot-en-fete', undefined],
        ['robot-en-fete', 'fire-cadet'],
      ] as const) {
        const limiter = new AttemptLimiter(3, 60_000, 5000, 1_000);
        const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 5_000 });
        for (let i = 0; i < 3; i++) assert.equal((await from(first, wrongCode(i))).status, 403);
        assert.equal((await from(then, wrongCode(3))).status, 403, `${first} then ${then}: the slow lane`);
        assert.equal((await from(then, wrongCode(4))).status, 429, `${first} then ${then}: no fresh tries in the other game`);
        assert.equal((await from(then, CODE_A)).status, 429, `${first} then ${then}: a right code waits its turn too`);
        assert.deepEqual([...(limiter as unknown as { clients: Map<string, unknown> }).clients.keys()], ['10.0.0.1']);
      }
      // the seven games and a request without a game in turn: one count of eight
      const limiter = new AttemptLimiter(8, 60_000, 5000, 1_000);
      const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 7_000 });
      const games = ['fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-cadet', 'fire-fighter', 'robot-en-fete', undefined];
      for (let i = 0; i < 8; i++) assert.equal((await from(games[i], wrongCode(10 + i))).status, 403);
      assert.equal((await from('robot-en-fete', wrongCode(18))).status, 403, 'the one turn of the slow lane');
      for (const game of games) assert.equal((await from(game, wrongCode(19))).status, 429, `${game}: waits`);
      // a second later the slow lane gives one turn, to a right code of Robot en fête 2027 as to any other
      const later = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 8_001 });
      assert.equal((await later('robot-en-fete', CODE_A)).status, 200, 'a right code in the slow lane opens the examples');
    });

    test('Logistique intelligente draws on the same count: tries used in Tri d’entrepôt - or in any other game - leave none at full speed there, and the other way round', async () => {
      for (const [first, then] of [
        ['robot-en-fete', 'logistique-intelligente'],
        ['logistique-intelligente', 'robot-en-fete'],
        ['warehouse-sort', 'logistique-intelligente'],
        ['fire-rescue', 'logistique-intelligente'],
        [undefined, 'logistique-intelligente'],
        ['logistique-intelligente', undefined],
        ['logistique-intelligente', 'fire-chief'],
      ] as const) {
        const limiter = new AttemptLimiter(3, 60_000, 5000, 1_000);
        const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 5_000 });
        for (let i = 0; i < 3; i++) assert.equal((await from(first, wrongCode(i))).status, 403);
        assert.equal((await from(then, wrongCode(3))).status, 403, `${first} then ${then}: the slow lane`);
        assert.equal((await from(then, wrongCode(4))).status, 429, `${first} then ${then}: no fresh tries in the other game`);
        assert.equal((await from(then, CODE_A)).status, 429, `${first} then ${then}: a right code waits its turn too`);
        assert.deepEqual([...(limiter as unknown as { clients: Map<string, unknown> }).clients.keys()], ['10.0.0.1']);
      }
      // the eight games and a request without a game in turn: one count of nine
      const limiter = new AttemptLimiter(9, 60_000, 5000, 1_000);
      const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 7_000 });
      const games = ['fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-cadet', 'fire-fighter', 'robot-en-fete', 'logistique-intelligente', undefined];
      for (let i = 0; i < 9; i++) assert.equal((await from(games[i], wrongCode(10 + i))).status, 403);
      assert.equal((await from('logistique-intelligente', wrongCode(19))).status, 403, 'the one turn of the slow lane');
      for (const game of games) assert.equal((await from(game, wrongCode(20))).status, 429, `${game}: waits`);
      // a second later the slow lane gives one turn, to a right code of Logistique intelligente as to any other
      const later = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 8_001 });
      assert.equal((await later('logistique-intelligente', CODE_A)).status, 200, 'a right code in the slow lane opens the examples');
    });

    test('the Drone draws on the same count: tries used in any other game leave none at full speed there, and the other way round', async () => {
      for (const [first, then] of [
        ['fire-rescue', 'drone'],
        ['drone', 'fire-rescue'],
        ['logistique-intelligente', 'drone'],
        ['drone', 'logistique-intelligente'],
        ['fire-cadet', 'drone'],
        [undefined, 'drone'],
        ['drone', undefined],
      ] as const) {
        const limiter = new AttemptLimiter(3, 60_000, 5000, 1_000);
        const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 5_000 });
        for (let i = 0; i < 3; i++) assert.equal((await from(first, wrongCode(i))).status, 403);
        assert.equal((await from(then, wrongCode(3))).status, 403, `${first} then ${then}: the slow lane`);
        assert.equal((await from(then, wrongCode(4))).status, 429, `${first} then ${then}: no fresh tries in the other game`);
        assert.equal((await from(then, CODE_A)).status, 429, `${first} then ${then}: a right code waits its turn too`);
        assert.deepEqual([...(limiter as unknown as { clients: Map<string, unknown> }).clients.keys()], ['10.0.0.1']);
      }
      // the nine games and a request without a game in turn: one count of ten
      const limiter = new AttemptLimiter(10, 60_000, 5000, 1_000);
      const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 7_000 });
      const games = ['fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-cadet', 'fire-fighter', 'robot-en-fete', 'logistique-intelligente', 'drone', undefined];
      for (let i = 0; i < 10; i++) assert.equal((await from(games[i], wrongCode(10 + i))).status, 403);
      assert.equal((await from('drone', wrongCode(20))).status, 403, 'the one turn of the slow lane');
      for (const game of games) assert.equal((await from(game, wrongCode(21))).status, 429, `${game}: waits`);
      // a second later the slow lane gives one turn, to a right code of the Drone as to any other
      const later = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 8_001 });
      assert.equal((await later('drone', CODE_A)).status, 200, 'a right code in the slow lane opens the examples');
    });

    test('right codes never count, whichever game they are for', async () => {
      const limiter = new AttemptLimiter(2, 60_000, 5000, 1_000);
      const from = (game: unknown, code: string) => ask(game, code, { limiter, now: () => 9_000 });
      for (let i = 0; i < 6; i++) {
        assert.equal((await from('fire-rescue', CODE_A)).status, 200);
        assert.equal((await from('fire-chief', CODE_A)).status, 200);
        assert.equal((await from('fire-chief', CODE_ADVANCED)).status, 200);
        assert.equal((await from('warehouse-sort', CODE_A)).status, 200);
        assert.equal((await from('warehouse-sort', CODE_ADVANCED)).status, 200);
        assert.equal((await from('locker-room', CODE_A)).status, 200);
        assert.equal((await from('locker-room', CODE_ADVANCED)).status, 200);
        assert.equal((await from('fire-cadet', CODE_A)).status, 200);
        assert.equal((await from('fire-cadet', CODE_ADVANCED)).status, 200);
        assert.equal((await from('fire-fighter', CODE_A)).status, 200);
        assert.equal((await from('fire-fighter', CODE_ADVANCED)).status, 200);
        assert.equal((await from('robot-en-fete', CODE_A)).status, 200);
        assert.equal((await from('robot-en-fete', CODE_ADVANCED)).status, 200);
        assert.equal((await from('logistique-intelligente', CODE_A)).status, 200);
        assert.equal((await from('logistique-intelligente', CODE_ADVANCED)).status, 200);
        assert.equal((await from('drone', CODE_A)).status, 200);
        assert.equal((await from('drone', CODE_ADVANCED)).status, 200);
      }
      assert.equal((limiter as unknown as { clients: Map<string, unknown> }).clients.size, 0, 'nothing is remembered about this address');
      assert.equal((await from('fire-chief', wrongCode(1))).status, 403);
      assert.equal((await from('fire-rescue', wrongCode(2))).status, 403, 'two wrong codes at full speed, as the limit says');
    });
  });
});

// =============================================================================================
// The courtesy limit
// =============================================================================================

describe('the courtesy limit on wrong codes', () => {
  let setup: UnlockSetup;
  let clock = 0;

  before(async () => {
    setup = {
      codes: [{ no: 1, fingerprint: await fingerprintOf(normalizeCode(CODE_A) as string) }],
      advancedCodes: [],
      games: rescueOnly(),
      openToEveryone: [],
      advancedOnly: [],
      now: () => clock,
    };
  });

  /** Wrong codes that all have the shape of a code (so that each one is really checked). */
  const wrongCode = (i: number): string => formatCode(`WWWW${[...String(i).padStart(4, '2')].map((d) => CODE_ALPHABET[Number(d)]).join('')}`);

  /** What the limiter remembers (looked at from outside, for the tests only). */
  const remembered = (limiter: AttemptLimiter): Map<string, unknown> => (limiter as unknown as { clients: Map<string, unknown> }).clients;
  /** what a FingerprintCap holds: the places at work, and the codes waiting for one */
  const capState = (cap: FingerprintCap): { working: number; waiting: number } => {
    const inside = cap as unknown as { working: number; line: unknown[] };
    return { working: inside.working, waiting: inside.line.length };
  };

  test('a right code typed after a few typing mistakes is accepted', async () => {
    const limiter = new AttemptLimiter();
    clock = 1_000;
    // five mistakes, the sixth try is right
    for (let i = 0; i < 5; i++) {
      assert.equal((await handleUnlockRequest(post({ code: wrongCode(i) }), { ...setup, limiter })).status, 403);
    }
    const sixth = await handleUnlockRequest(post({ code: CODE_A }), { ...setup, limiter });
    assert.equal(sixth.status, 200);
    assert.ok(sixth.body.ok && sixth.body.member);
    // and after a few more
    for (let i = 5; i < 13; i++) {
      assert.equal((await handleUnlockRequest(post({ code: wrongCode(i) }), { ...setup, limiter })).status, 403);
    }
    assert.equal((await handleUnlockRequest(post({ code: CODE_A }), { ...setup, limiter })).status, 200);
  });

  test('the default limit is far above a few typing mistakes, and the slow lane is a matter of a second', () => {
    const limiter = new AttemptLimiter();
    assert.ok(limiter.limit >= 50);
    assert.ok(limiter.windowMs <= 15 * 60 * 1000);
    assert.ok(limiter.slowEveryMs <= 2_000);
  });

  test('right codes and requests without a code never count, however many', async () => {
    const limiter = new AttemptLimiter(3, 60_000);
    clock = 5_000;
    for (let i = 0; i < 12; i++) {
      assert.equal((await handleUnlockRequest(post({ code: CODE_A }), { ...setup, limiter })).status, 200);
      assert.equal((await handleUnlockRequest(post({}), { ...setup, limiter })).status, 200);
    }
    assert.equal(remembered(limiter).size, 0, 'nothing is remembered about this address');
    // two mistakes, then right codes again: still two tries used, not more
    for (let i = 0; i < 2; i++) await handleUnlockRequest(post({ code: wrongCode(i) }), { ...setup, limiter });
    for (let i = 0; i < 12; i++) assert.equal((await handleUnlockRequest(post({ code: CODE_A }), { ...setup, limiter })).status, 200);
    assert.equal((await handleUnlockRequest(post({ code: wrongCode(2) }), { ...setup, limiter })).status, 403, 'the third wrong code is still checked at full speed');
  });

  test('after too many wrong codes an address is slowed down, never locked out: a right code waits a second, not ten minutes', async () => {
    const limiter = new AttemptLimiter(3, 60_000, 5000, 1_000);
    const withLimiter = { ...setup, limiter };
    const from = (code: string | null, client = 'school') => handleUnlockRequest(post(code === null ? {} : { code }, client), withLimiter);

    // (a script, or a room full of browsers that still send a cancelled code on every visit)
    clock = 10_000;
    for (let i = 0; i < 3; i++) assert.equal((await from(wrongCode(i))).status, 403);

    // over the limit: one code per second is still checked ...
    assert.equal((await from(wrongCode(3))).status, 403, 'the first one in the slow lane is checked');
    // ... and until the second is over, nothing is: not a wrong code, not a right one
    const waiting = await from(wrongCode(4));
    assert.equal(waiting.status, 429);
    assert.deepEqual(waiting.body, { ok: false, reason: 'too-many-attempts' });
    assert.equal(waiting.headers['Retry-After'], '1');
    assertNoExampleData(waiting, 'too many attempts');
    const tooSoon = await from(CODE_A);
    assert.equal(tooSoon.status, 429);
    assertNoExampleData(tooSoon, 'a right code that was not looked at');
    clock = 10_400;
    assert.equal((await from(CODE_A)).headers['Retry-After'], '1');

    // a request without a code is always answered, and another address is not affected
    assert.equal((await from(null)).status, 200);
    assert.equal((await from(CODE_A, 'somewhere else')).status, 200);

    // one second later the member is in - and a right code does not use the turn up
    clock = 11_000;
    for (let i = 0; i < 5; i++) {
      const response = await from(CODE_A);
      assert.equal(response.status, 200, `right code number ${i + 1} in the same moment`);
      assert.ok(response.body.ok && response.body.member && response.body.examples.length === 7);
    }
    // a wrong one does
    assert.equal((await from(wrongCode(5))).status, 403);
    assert.equal((await from(CODE_A)).status, 429);
    clock = 12_000;
    assert.equal((await from(CODE_A)).status, 200);

    // there is no penalty time: however many wrong codes came, the wait never grows
    for (let i = 0; i < 200; i++) await from(wrongCode(100 + i));
    assert.equal((await from(wrongCode(6))).headers['Retry-After'], '1');
    clock = 13_000;
    assert.equal((await from(CODE_A)).status, 200);

    // when the time is over, the address is back at full speed
    clock = 10_000 + 60_000;
    for (let i = 0; i < 3; i++) assert.equal((await from(wrongCode(i))).status, 403);
    assert.equal((await from(CODE_A)).status, 200);
  });

  test('wrong codes sent all in the same instant are counted before they are checked: no burst gets past the limit', async () => {
    const limiter = new AttemptLimiter(5, 60_000, 5000, 1_000);
    clock = 30_000;
    // one right code and 49 wrong ones, all at once from one address
    const all = await Promise.all([
      handleUnlockRequest(post({ code: CODE_A }, 'burst'), { ...setup, limiter }),
      ...Array.from({ length: 49 }, (_, i) => handleUnlockRequest(post({ code: wrongCode(i) }, 'burst'), { ...setup, limiter })),
    ]);
    const statuses = all.map((response) => response.status);
    assert.equal(statuses[0], 200, 'the right code');
    // checked: four at full speed (the right code held the fifth place while it was checked) and one in the slow lane
    assert.equal(statuses.filter((status) => status === 403).length, 5);
    assert.equal(statuses.filter((status) => status === 429).length, 44, 'the others were turned away without being checked');
    for (const response of all.slice(1)) assertNoExampleData(response, 'a wrong code of the burst');
  });

  test('a request whose address is not known is not limited (never one count for all visitors)', async () => {
    const limiter = new AttemptLimiter(2, 60_000);
    clock = 40_000;
    for (let i = 0; i < 10; i++) {
      assert.equal((await handleUnlockRequest(post({ code: wrongCode(i) }, null), { ...setup, limiter })).status, 403);
    }
    assert.equal((await handleUnlockRequest(post({ code: CODE_A }, null), { ...setup, limiter })).status, 200);
    assert.equal(remembered(limiter).size, 0);
  });

  test('a flood of addresses does not make it grow without end, and it keeps working afterwards', () => {
    const limiter = new AttemptLimiter(3, 60_000, 10, 1_000);
    for (let i = 0; i < 500; i++) limiter.admit(`address-${i}`, 1_000 + i);
    assert.ok(remembered(limiter).size <= 10, `${remembered(limiter).size} addresses remembered`);
    for (let i = 0; i < 3; i++) assert.equal(limiter.admit('again', 3_000).wait, 0);
    assert.equal(limiter.admit('again', 3_000).wait, 0, 'the first turn in the slow lane');
    assert.equal(limiter.admit('again', 3_000).wait, 1);
    assert.equal(limiter.admit('again', 3_999).wait, 1);
    assert.equal(limiter.admit('again', 4_000).wait, 0);
    assert.equal(limiter.admit('somebody else', 3_000).wait, 0);
  });

  test('a flood of new addresses does not wipe the count of an address in the slow lane: it stays slowed down', () => {
    const limiter = new AttemptLimiter(3, 60_000, 10, 1_000);
    // an address over its limit ...
    for (let i = 0; i < 4; i++) assert.equal(limiter.admit('guesser', 1_000).wait, 0);
    assert.equal(limiter.admit('guesser', 1_000).wait, 1);
    // ... then five hundred new addresses, a wrong code each: the memory is full again and again
    for (let i = 0; i < 500; i++) {
      limiter.admit(`address-${i}`, 1_000 + i);
      assert.ok(remembered(limiter).size <= 10, `${remembered(limiter).size} addresses remembered`);
    }
    assert.ok(remembered(limiter).has('guesser'), 'its count is kept');
    assert.equal(limiter.admit('guesser', 1_500).wait, 1, 'no new tries at full speed');
    assert.equal(limiter.admit('guesser', 2_000).wait, 0, 'its next turn in the slow lane');
    assert.equal(limiter.admit('guesser', 2_000).wait, 1);
    // the newest of the flood are still counted, the oldest went first
    assert.ok(remembered(limiter).has('address-499'));
    assert.ok(!remembered(limiter).has('address-0'));
  });

  test('when the memory is full, the counts whose time is over go first; then those under the limit, the oldest first; and only when every count is in the slow lane, the oldest of those', () => {
    const limiter = new AttemptLimiter(3, 60_000, 4, 1_000);
    for (let i = 0; i < 3; i++) limiter.admit('slow', 1_000);
    limiter.admit('one', 1_001);
    limiter.admit('two', 1_002);
    limiter.admit('two', 1_002);
    limiter.admit('three', 1_003);
    // full: the oldest count under the limit goes ("slow" is older, and stays)
    limiter.admit('four', 1_004);
    assert.deepEqual([...remembered(limiter).keys()], ['slow', 'two', 'three', 'four']);
    // the time of "slow", "two" and "three" is over: they go, and nothing else does
    limiter.admit('five', 61_003);
    assert.deepEqual([...remembered(limiter).keys()], ['four', 'five']);

    // every count in the slow lane: the oldest goes
    const full = new AttemptLimiter(1, 60_000, 4, 1_000);
    for (const [i, client] of ['a', 'b', 'c', 'd'].entries()) full.admit(client, 1_000 + i);
    full.admit('e', 1_010);
    assert.deepEqual([...remembered(full).keys()], ['b', 'c', 'd', 'e']);

    // a large memory makes room for a tenth at once, not for one address at a time
    const large = new AttemptLimiter(3, 60_000, 100, 1_000);
    for (let i = 0; i < 101; i++) large.admit(`address-${i}`, 1_000);
    assert.equal(remembered(large).size, 91);
    assert.ok(!remembered(large).has('address-9') && remembered(large).has('address-10'));
  });

  test('when the counts whose time is over make room, nothing else goes: a fresh count is never dropped while an old one could go instead', () => {
    // a large memory: one count whose time will be over, 99 fresh ones (each with a wrong code or two)
    const limiter = new AttemptLimiter(3, 60_000, 100, 1_000);
    limiter.admit('old', 1_000);
    for (let i = 0; i < 99; i++) {
      limiter.admit(`fresh-${i}`, 30_000);
      limiter.admit(`fresh-${i}`, 30_000);
    }
    // a new address once the time of "old" is over: "old" goes, and that is room enough
    limiter.admit('new', 61_000);
    assert.equal(remembered(limiter).size, 100);
    assert.ok(!remembered(limiter).has('old'));
    for (let i = 0; i < 99; i++) assert.ok(remembered(limiter).has(`fresh-${i}`), `fresh-${i} keeps its count`);
    // so each fresh address still has one try at full speed left, not three
    assert.equal(limiter.admit('fresh-0', 61_001).wait, 0);
    assert.equal(limiter.admit('fresh-0', 61_001).wait, 0, 'its one turn in the slow lane');
    assert.equal(limiter.admit('fresh-0', 61_001).wait, 1);
  });

  test('a new address never costs more than one count in the slow lane - and none while a count under the limit can go', () => {
    const limiter = new AttemptLimiter(2, 60_000, 100, 1_000);
    // 99 addresses in the slow lane, one under the limit
    for (let i = 0; i < 99; i++) {
      limiter.admit(`slow-${i}`, 1_000);
      limiter.admit(`slow-${i}`, 1_000);
    }
    limiter.admit('under', 1_000);
    const slowLeft = () => [...remembered(limiter).keys()].filter((client) => client.startsWith('slow-')).length;
    // a new address: the count under the limit goes, not one of the slow lane
    limiter.admit('new-1', 1_001);
    assert.equal(slowLeft(), 99);
    assert.ok(!remembered(limiter).has('under'));
    // the next one: "new-1" is under the limit, it goes
    limiter.admit('new-2', 1_002);
    assert.equal(slowLeft(), 99);
    // all in the slow lane: one goes for each new address, the oldest
    limiter.admit('new-2', 1_002);
    limiter.admit('new-3', 1_003);
    assert.equal(slowLeft(), 98);
    assert.ok(!remembered(limiter).has('slow-0') && remembered(limiter).has('slow-1'));
    assert.equal(limiter.admit('slow-1', 1_004).wait, 0, 'its turn of the slow lane');
    assert.equal(limiter.admit('slow-1', 1_004).wait, 1, 'still in the slow lane');
    assert.equal(remembered(limiter).size, 100);
  });

  test('a turn given back after its count was dropped (the memory was full) does not touch the new count of that address', () => {
    const limiter = new AttemptLimiter(2, 60_000, 2, 1_000);
    const old = limiter.admit('a', 1_000);
    // two other addresses: "a" (under the limit, the oldest) is dropped
    limiter.admit('b', 1_001);
    limiter.admit('c', 1_002);
    assert.ok(!remembered(limiter).has('a'));
    // "a" comes back with a wrong code: a new count, one try used
    limiter.admit('a', 1_003);
    old.giveBack();
    assert.ok(remembered(limiter).has('a'), 'the new count stays');
    assert.equal(limiter.admit('a', 1_003).wait, 0, 'its second try at full speed');
    assert.equal(limiter.admit('a', 1_003).wait, 0, 'the slow lane: the old turn gave nothing back to it');
    assert.equal(limiter.admit('a', 1_003).wait, 1);
  });

  test('at most so many fingerprints at once on this copy of the server (FingerprintCap), and a short line of codes waiting for a place: one more is "wait a moment" (429, Retry-After 1), the code not looked at, the try given back', async () => {
    assert.equal(new FingerprintCap().max, 8);
    assert.equal(new FingerprintCap().maxWaiting, 32);
    const cap = new FingerprintCap(2, 1);
    const limiter = new AttemptLimiter(100, 60_000, 5000, 1_000);
    clock = 50_000;
    const withCap = { ...setup, limiter, fingerprints: cap };
    // five codes at the same moment, each from an address of its own: two are looked at, one waits for a place and is
    // looked at next, the last two are one too many
    const all = await Promise.all([0, 1, 2, 3, 4].map((i) => handleUnlockRequest(post({ code: i === 0 ? CODE_A : wrongCode(i) }, `cap-${i}`), withCap)));
    assert.deepEqual(
      all.map((response) => response.status),
      [200, 403, 403, 429, 429],
    );
    for (const response of all.slice(3)) {
      assert.deepEqual(response.body, { ok: false, reason: 'too-many-attempts' });
      assert.equal(response.headers['Retry-After'], '1');
    }
    // the two told to wait used up no try (nothing is remembered about their addresses); the wrong codes that were looked at count
    assert.equal(remembered(limiter).get('cap-3'), undefined);
    assert.equal(remembered(limiter).get('cap-4'), undefined);
    assert.equal((remembered(limiter).get('cap-1') as { tries: number }).tries, 1);
    assert.equal((remembered(limiter).get('cap-2') as { tries: number }).tries, 1);
    assert.deepEqual(capState(cap), { working: 0, waiting: 0 });
    // once they are done, the places are free again: nothing stays taken, whatever the answer was
    const again = await Promise.all([handleUnlockRequest(post({ code: CODE_A }, 'cap-5'), withCap), handleUnlockRequest(post({ code: wrongCode(9) }, 'cap-6'), withCap)]);
    assert.deepEqual(
      again.map((response) => response.status),
      [200, 403],
    );
    // no code, and text that is no code, need no fingerprint: never "wait"
    const third = await Promise.all([0, 1, 2, 3, 4].map((i) => handleUnlockRequest(post(i % 2 === 0 ? {} : { code: 'hello' }, `cap-x${i}`), withCap)));
    assert.deepEqual(
      third.map((response) => response.status),
      [200, 403, 200, 403, 200],
    );
    assert.deepEqual(capState(cap), { working: 0, waiting: 0 });
  });

  test('the line of FingerprintCap: a place goes to the code that has waited longest, never more than "max" are at work, and a place given back twice is given back once', async () => {
    const cap = new FingerprintCap(2, 3);
    let atWork = 0;
    let most = 0;
    const started: string[] = [];
    const gates = new Map<string, () => void>();
    /** one code: takes a place (or not), and is done when the test opens its gate */
    const work = async (name: string): Promise<string> => {
      const gate = new Promise<void>((open) => gates.set(name, open));
      const done = await cap.take();
      if (done === null) return `${name}: wait a moment`;
      atWork++;
      most = Math.max(most, atWork);
      started.push(name);
      await gate;
      atWork--;
      done();
      // (a second call changes nothing: it hands no second place to the line)
      done();
      return `${name}: done`;
    };
    const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

    // six codes at once: a and b at work, c, d and e in the line, f one too many
    const runs = ['a', 'b', 'c', 'd', 'e', 'f'].map(work);
    assert.equal(await runs[5], 'f: wait a moment');
    await settle();
    assert.deepEqual(started, ['a', 'b']);
    assert.deepEqual(capState(cap), { working: 2, waiting: 3 });
    // b is done first: its place goes to c, the first in the line - and to nobody else
    gates.get('b')!();
    assert.equal(await runs[1], 'b: done');
    await settle();
    assert.deepEqual(started, ['a', 'b', 'c']);
    assert.deepEqual(capState(cap), { working: 2, waiting: 2 });
    // a code that comes now joins the end of the line, behind d and e
    const late = work('g');
    await settle();
    assert.deepEqual(capState(cap), { working: 2, waiting: 3 });
    // and the line is full again: one more is told to wait a moment at once
    assert.equal(await work('h'), 'h: wait a moment');
    for (const [name, next] of [['a', 'd'], ['c', 'e'], ['d', 'g']] as const) {
      gates.get(name)!();
      await settle();
      assert.equal(started.at(-1), next);
    }
    gates.get('e')!();
    gates.get('g')!();
    assert.deepEqual(await Promise.all([...runs.slice(0, 5), late]), ['a: done', 'b: done', 'c: done', 'd: done', 'e: done', 'g: done']);
    assert.deepEqual(started, ['a', 'b', 'c', 'd', 'e', 'g']);
    assert.equal(most, 2);
    // all done: every place is free, nobody waits
    assert.deepEqual(capState(cap), { working: 0, waiting: 0 });
    const first = await cap.take();
    const second = await cap.take();
    assert.ok(first && second, 'two places at once, as at the start');
    first();
    second();
    assert.deepEqual(capState(cap), { working: 0, waiting: 0 });
  });

  test('the line of FingerprintCap is shared between networks: alone, a network may fill it; when another network comes, the network with the most codes waiting gives up its newest one - never so far that it ends with fewer than the other', async () => {
    const cap = new FingerprintCap(2, 4);
    const started: string[] = [];
    const gates = new Map<string, () => void>();
    /** one code of `network`: takes a place (or not), and is done when the test opens its gate */
    const work = async (name: string, network: string): Promise<string> => {
      const gate = new Promise<void>((open) => gates.set(name, open));
      const done = await cap.take(network);
      if (done === null) return `${name}: wait a moment`;
      started.push(name);
      await gate;
      done();
      return `${name}: done`;
    };
    const settle = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
    /** what `run` has come to once nothing else is left to do now - or "still waiting" (so that a test of a broken line fails, rather than waits for ever) */
    const soon = (run: Promise<string>): Promise<string> => Promise.race([run, settle().then(() => 'still waiting')]);
    /** the network of each code in the line, the first first */
    const line = (): string[] => (cap as unknown as { line: Array<{ network: string }> }).line.map((code) => code.network);

    // one network alone: two at work, four in the line - the whole line - and the seventh is one too many
    const a = ['a1', 'a2', 'a3', 'a4', 'a5', 'a6', 'a7'].map((name) => work(name, 'school-a'));
    assert.equal(await soon(a[6]), 'a7: wait a moment');
    assert.deepEqual(line(), ['school-a', 'school-a', 'school-a', 'school-a']);
    // a code of another network: the newest code of school-a gives its place in the line up
    const b1 = work('b1', 'school-b');
    assert.equal(await soon(a[5]), 'a6: wait a moment');
    assert.deepEqual(line(), ['school-a', 'school-a', 'school-a', 'school-b']);
    // once more: school-a had three waiting, school-b one
    const b2 = work('b2', 'school-b');
    assert.equal(await soon(a[4]), 'a5: wait a moment');
    assert.deepEqual(line(), ['school-a', 'school-a', 'school-b', 'school-b']);
    // two each: neither gives up a place for the other - a new code of either is told to wait
    assert.equal(await soon(work('b3', 'school-b')), 'b3: wait a moment');
    assert.equal(await soon(work('a8', 'school-a')), 'a8: wait a moment');
    // a third network, with none waiting: of the two with the most, the one whose code came first gives one up
    const c1 = work('c1', 'school-c');
    assert.equal(await soon(a[3]), 'a4: wait a moment');
    assert.deepEqual(line(), ['school-a', 'school-b', 'school-b', 'school-c']);
    // the places still go in the order the codes came, whatever their network
    for (const [name, next] of [['a1', 'a3'], ['a2', 'b1'], ['a3', 'b2'], ['b1', 'c1']] as const) {
      gates.get(name)!();
      await settle();
      assert.equal(started.at(-1), next);
    }
    gates.get('b2')!();
    gates.get('c1')!();
    assert.deepEqual(await Promise.all([a[0], a[1], a[2], b1, b2, c1]), ['a1: done', 'a2: done', 'a3: done', 'b1: done', 'b2: done', 'c1: done']);
    assert.deepEqual(started, ['a1', 'a2', 'a3', 'b1', 'b2', 'c1']);
    assert.deepEqual(capState(cap), { working: 0, waiting: 0 });
    // and a request whose address is not known counts as one network of its own
    const unknown = ['u1', 'u2', 'u3', 'u4', 'u5', 'u6'].map((name) => work(name, ''));
    const d1 = work('d1', 'school-d');
    assert.equal(await soon(unknown[5]), 'u6: wait a moment');
    assert.deepEqual(line(), ['', '', '', 'school-d']);
    for (const name of ['u1', 'u2', 'u3', 'u4', 'u5', 'd1']) gates.get(name)!();
    assert.deepEqual(await Promise.all([...unknown.slice(0, 5), d1]), ['u1: done', 'u2: done', 'u3: done', 'u4: done', 'u5: done', 'd1: done']);
    assert.deepEqual(capState(cap), { working: 0, waiting: 0 });
    // one more code waiting than the newcomer's network is not enough: giving it up would only turn the two round
    const small = new FingerprintCap(1, 3);
    const x = Array.from({ length: 3 }, () => small.take('school-x'));
    const y1 = small.take('school-y');
    const y2 = await Promise.race([small.take('school-y'), new Promise<string>((resolve) => setImmediate(() => resolve('in the line')))]);
    assert.equal(y2, null, 'school-x has two waiting, school-y one: the newcomer waits a moment');
    assert.deepEqual(
      (small as unknown as { line: Array<{ network: string }> }).line.map((code) => code.network),
      ['school-x', 'school-x', 'school-y'],
    );
    // (everybody done, in the order of the line)
    for (const next of [x[0], x[1], x[2], y1]) {
      const done = await next;
      assert.ok(done);
      done();
    }
    assert.deepEqual(capState(small), { working: 0, waiting: 0 });
  });

  test('the address that is counted: an IPv6 address by its network (its first 64 bits), an IPv4 address alone - however it is written', () => {
    const cases: Array<[string, string]> = [
      ['203.0.113.7', '203.0.113.7'],
      [' 203.0.113.7 ', '203.0.113.7'],
      ['203.0.113.7:51234', '203.0.113.7'],
      ['203.000.113.007', '203.0.113.7'],
      ['0.0.0.0', '0.0.0.0'],
      ['255.255.255.255', '255.255.255.255'],
      ['2001:db8:7:1:a:b:c:d', '2001:db8:7:1::/64'],
      ['2001:db8:7:1:ffff:ffff:ffff:ffff', '2001:db8:7:1::/64'],
      ['2001:0DB8:0007:0001:000A:000B:000C:000D', '2001:db8:7:1::/64'],
      ['2001:db8:7:1::d', '2001:db8:7:1::/64'],
      ['2001:db8:7:1::', '2001:db8:7:1::/64'],
      ['2001:db8::7:1', '2001:db8:0:0::/64'],
      ['2001:db8:7::', '2001:db8:7:0::/64'],
      ['::2:3:4:5:6:7:8', '0:2:3:4::/64'],
      ['1:2:3:4:5:6:7::', '1:2:3:4::/64'],
      ['::1', '0:0:0:0::/64'],
      ['::', '0:0:0:0::/64'],
      ['[2001:db8:7:1::d]', '2001:db8:7:1::/64'],
      ['[2001:db8:7:1::d]:443', '2001:db8:7:1::/64'],
      ['fe80::1%eth0', 'fe80:0:0:0::/64'],
      ['[fe80::1%25eth0]:443', 'fe80:0:0:0::/64'],
      ['2001:db8:7:1::203.0.113.7', '2001:db8:7:1::/64'],
      ['2001:db8:7:1:0:0:203.0.113.7', '2001:db8:7:1::/64'],
      // an IPv4 address written as IPv6 is the IPv4 address
      ['::ffff:203.0.113.7', '203.0.113.7'],
      ['::FFFF:203.0.113.7', '203.0.113.7'],
      ['::ffff:cb00:7107', '203.0.113.7'],
      ['0:0:0:0:0:ffff:203.0.113.7', '203.0.113.7'],
      ['[::ffff:203.0.113.7]:443', '203.0.113.7'],
      // what is no address is counted as it is, at most 64 characters
      ['256.0.113.7', '256.0.113.7'],
      ['203.0.113', '203.0.113'],
      ['unknown', 'unknown'],
      ['1:2:3:4:5:6:7:8:9', '1:2:3:4:5:6:7:8:9'],
      ['1:2:3:4:5:6:7', '1:2:3:4:5:6:7'],
      ['1:2:3:4:5:6:7::8', '1:2:3:4:5:6:7::8'],
      ['2001:db8::7::1', '2001:db8::7::1'],
      ['12345::1', '12345::1'],
      ['2001:db8:7:1::g', '2001:db8:7:1::g'],
      [':1:2:3:4:5:6:7', ':1:2:3:4:5:6:7'],
      [':::', ':::'],
      ['::ffff:256.0.113.7', '::ffff:256.0.113.7'],
      ['x'.repeat(100), 'x'.repeat(64)],
      [`2001:db8:7:1::${'0'.repeat(60)}`, `2001:db8:7:1::${'0'.repeat(60)}`.slice(0, 64)],
    ];
    for (const [address, counted] of cases) assert.equal(addressToCount(address), counted, address);
    // two machines of one network share a count; two networks do not, nor two IPv4 addresses side by side
    assert.equal(addressToCount('2001:db8:7:1::a'), addressToCount('2001:db8:7:1:ffff::b'));
    assert.notEqual(addressToCount('2001:db8:7:1::a'), addressToCount('2001:db8:7:2::a'));
    assert.notEqual(addressToCount('203.0.113.7'), addressToCount('203.0.113.8'));
  });

  test('giving a turn back twice, or after the count started again, changes nothing', () => {
    const limiter = new AttemptLimiter(2, 60_000, 5000, 1_000);
    const first = limiter.admit('a', 1_000);
    limiter.admit('a', 1_000);
    first.giveBack();
    first.giveBack();
    assert.equal(limiter.admit('a', 1_000).wait, 0, 'one place was given back, once');
    assert.equal(limiter.admit('a', 1_000).wait, 0, 'the slow lane');
    assert.equal(limiter.admit('a', 1_000).wait, 1);
    // a turn of the old count, given back after the count started again
    const old = limiter.admit('b', 1_000);
    limiter.admit('b', 70_000);
    old.giveBack();
    limiter.admit('b', 70_000);
    assert.equal(limiter.admit('b', 70_000).wait, 0, 'the slow lane: both places of the new count are still taken');
    assert.equal(limiter.admit('b', 70_000).wait, 1);
  });
});

// =============================================================================================
// The codes refused a moment ago without counting
// =============================================================================================

describe('the codes refused a moment ago without counting (RecentRefusals)', () => {
  /** What a RecentRefusals holds (for the tests only): the keyed hash of a code -> its "no", and when. */
  const held = (memory: RecentRefusals): Map<string, { refusal: string; at: number }> => (memory as unknown as { codes: Map<string, { refusal: string; at: number }> }).codes;
  /** Made-up 8 characters of a code, one for each number: 0 -> "22222222", 1 -> "22222223" ... */
  const charactersOf = (i: number): string => [...String(i).padStart(CODE_LENGTH, '0')].map((digit) => CODE_ALPHABET[Number(digit)]).join('');
  const T = 1_000_000;

  test('it is what handleUnlockRequest expects (RecentQuietRefusals), and a "no" stands for a minute, in a memory of 5000 codes at most', () => {
    const memory: RecentQuietRefusals = new RecentRefusals();
    assert.equal(RECENT_REFUSAL_MS, 60 * 1000);
    assert.equal(new RecentRefusals().keepMs, RECENT_REFUSAL_MS);
    assert.equal(new RecentRefusals().maxCodes, 5000);
    assert.equal(memory.get('7K2M9QXE', T), null, 'nothing before a "no"');
  });

  test('a "no" stands for its code, with its kind, from its request until keepMs later; a clock that went back ends it', () => {
    const memory = new RecentRefusals(60_000);
    memory.add('7K2M9QXE', 'code-paused', T);
    memory.add('AAAA2222', 'invalid-code', T);
    assert.equal(memory.get('7K2M9QXE', T), 'code-paused');
    assert.equal(memory.get('AAAA2222', T + 59_999), 'invalid-code');
    assert.equal(memory.get('7K2M9QXE', T + 59_999), 'code-paused');
    assert.equal(memory.get('7K2M9QXF', T), null, 'another code');
    assert.equal(memory.get('7K2M9QXE', T + 60_000), null, 'a minute later');
    assert.equal(held(memory).size, 1, 'and it is gone');
    // a clock that went back
    memory.add('7K2M9QXE', 'code-paused', T);
    assert.equal(memory.get('7K2M9QXE', T - 1), null);
    assert.equal(memory.get('7K2M9QXE', T), null, 'gone for good');
  });

  test('asking again does not make it longer; a new "no" starts it again, of its own kind; "forget" ends it at once', () => {
    const memory = new RecentRefusals(60_000);
    memory.add('7K2M9QXE', 'code-paused', T);
    for (let at = T; at < T + 60_000; at += 10_000) assert.equal(memory.get('7K2M9QXE', at), 'code-paused', String(at - T));
    assert.equal(memory.get('7K2M9QXE', T + 60_000), null);
    memory.add('7K2M9QXE', 'code-paused', T + 60_000);
    assert.equal(memory.get('7K2M9QXE', T + 119_999), 'code-paused');
    memory.add('7K2M9QXE', 'invalid-code', T + 100_000);
    assert.equal(memory.get('7K2M9QXE', T + 159_999), 'invalid-code');
    memory.forget('7K2M9QXE');
    assert.equal(memory.get('7K2M9QXE', T + 100_000), null);
    // nothing to forget: nothing happens
    memory.forget('7K2M9QXE');
    assert.equal(held(memory).size, 0);
  });

  test('no code is kept in plain text: only a keyed hash of its 8 characters, with a key of its own in every RecentRefusals', () => {
    const one = new RecentRefusals();
    const two = new RecentRefusals();
    one.add('7K2M9QXE', 'code-paused', T);
    two.add('7K2M9QXE', 'code-paused', T);
    const [keyOne] = held(one).keys();
    const [keyTwo] = held(two).keys();
    assert.match(keyOne, /^[A-Za-z0-9_-]{43}$/);
    assert.notEqual(keyOne, keyTwo);
    assert.ok(!JSON.stringify([...held(one)]).includes('7K2M9QXE'));
  });

  test('at most maxCodes codes: those whose "no" is over go first - and when that is room enough, nothing else goes; otherwise a tenth at once, the oldest first', () => {
    // all of them standing: a tenth goes at once (10 of 100), the oldest
    const large = new RecentRefusals(60_000, 100);
    for (let i = 0; i < 101; i++) large.add(charactersOf(i), 'code-paused', T + i);
    assert.equal(held(large).size, 91);
    for (let i = 0; i < 10; i++) assert.equal(large.get(charactersOf(i), T + 200), null, `${i}: one of the oldest tenth`);
    for (let i = 10; i < 101; i++) assert.equal(large.get(charactersOf(i), T + 200), 'code-paused', String(i));
    // one "no" is over: it goes, and that is room enough - no "no" that still stands goes with it
    const mixed = new RecentRefusals(60_000, 100);
    mixed.add(charactersOf(0), 'code-paused', T);
    for (let i = 1; i < 100; i++) mixed.add(charactersOf(i), 'invalid-code', T + 30_000);
    mixed.add(charactersOf(100), 'code-paused', T + 60_000);
    assert.equal(held(mixed).size, 100);
    assert.equal(mixed.get(charactersOf(0), T + 60_001), null, 'over: gone');
    for (let i = 1; i < 100; i++) assert.equal(mixed.get(charactersOf(i), T + 60_001), 'invalid-code', String(i));
    assert.equal(mixed.get(charactersOf(100), T + 60_001), 'code-paused');
  });

  test('a code written again into a full memory makes its own room: nothing else goes, and it is the newest from then on', () => {
    const full = new RecentRefusals(60_000, 10);
    for (let i = 0; i < 10; i++) full.add(charactersOf(i), 'code-paused', T + i);
    full.add(charactersOf(5), 'invalid-code', T + 20);
    assert.equal(held(full).size, 10);
    for (let i = 0; i < 10; i++) assert.notEqual(full.get(charactersOf(i), T + 21), null, String(i));
    // nine new codes: the nine others go, the oldest first - the code written again last of all
    for (let i = 10; i < 19; i++) full.add(charactersOf(i), 'code-paused', T + 30 + i);
    assert.equal(full.get(charactersOf(5), T + 60), 'invalid-code', 'written again: the last to go');
    for (const i of [0, 1, 2, 3, 4, 6, 7, 8, 9]) assert.equal(full.get(charactersOf(i), T + 60), null, String(i));
    full.add(charactersOf(19), 'code-paused', T + 61);
    assert.equal(full.get(charactersOf(5), T + 62), null, 'and now it goes');
  });

  test('a "no" to a request that came a while ago is written down at the moment of its request - without pushing out the "no"s given since', () => {
    const memory = new RecentRefusals(60_000, 10);
    for (let i = 0; i < 10; i++) memory.add(charactersOf(i), 'code-paused', T + 1_000 * i);
    // a request that came at T + 500, refused only now (after its fingerprint, or the portal's answer): the memory is full, and only the oldest goes
    memory.add(charactersOf(10), 'code-paused', T + 500);
    assert.equal(held(memory).size, 10);
    assert.equal(memory.get(charactersOf(0), T + 10_000), null, 'the oldest went');
    for (let i = 1; i <= 10; i++) assert.equal(memory.get(charactersOf(i), T + 10_000), 'code-paused', String(i));
    // and its "no" stands a minute from its request
    assert.equal(memory.get(charactersOf(10), T + 60_499), 'code-paused');
    assert.equal(memory.get(charactersOf(10), T + 60_500), null);
  });
});

describe('each network\'s share of the questions to the portal (PortalShare)', () => {
  /** What a PortalShare holds (for the tests only): the network -> its questions on their way ... */
  const asking = (share: PortalShare): Map<string, number> => (share as unknown as { asking: Map<string, number> }).asking;
  /** ... and how many questions of all networks are on their way. */
  const onTheWay = (share: PortalShare): number => (share as unknown as { onTheWay: number }).onTheWay;
  /** `count` questions of one network at once: what the share answers to each. */
  const takeMany = (share: PortalShare, network: string, count: number) => Array.from({ length: count }, () => share.take(network));

  test('as the route has it: a network alone has up to 15 of the 20 places, so 5 stay free; another network has its own 5, all of them', () => {
    const share = new PortalShare(PORTAL_PLACES);
    assert.deepEqual([share.places, share.ownPlaces, share.keepFree], [20, 5, 5]);
    const flood = takeMany(share, '198.51.100.7', 15);
    assert.ok(flood.every((release) => release !== null), '15 at once: yes');
    assert.equal(share.take('198.51.100.7'), null, 'a 16th: no - 5 places stay free for the others');
    const other = takeMany(share, '2001:db8:1:2::/64', 5);
    assert.ok(other.every((release) => release !== null), 'another network: its own 5');
    assert.equal(share.take('2001:db8:1:2::/64'), null, 'and no more: 15 or more are on their way');
    // (the share gives a network its own places whatever the others hold: the portal's budget may still say "wait")
    assert.notEqual(share.take('203.0.113.9'), null, 'a third network: its own places too');
    const unknown = takeMany(share, '', 5);
    assert.ok(unknown.every((release) => release !== null), 'an address that is not known is a network too ...');
    assert.equal(share.take(''), null, '... with its own 5 places, like any other');
    assert.equal(onTheWay(share), 26);
    flood[0]?.();
    assert.equal(share.take('198.51.100.7'), null, 'one answer in, with 25 still on their way: no more for the first network');
  });

  test('a network over its own 5 places takes more only while 5 of the 20 stay free - the places the other networks hold count too', () => {
    const share = new PortalShare(20);
    const others = [...takeMany(share, '10.0.0.1', 4), ...takeMany(share, '10.0.0.2', 4)];
    assert.ok(others.every((release) => release !== null));
    const mine = takeMany(share, '10.0.0.3', 7);
    assert.ok(mine.every((release) => release !== null), '5 of its own and 2 more: 15 on their way');
    assert.equal(onTheWay(share), 15);
    assert.equal(share.take('10.0.0.3'), null, 'over its own 5, with 15 on their way: no');
    assert.notEqual(share.take('10.0.0.1'), null, 'a fifth of its own: yes, though 15 are on their way');
    assert.equal(share.take('10.0.0.1'), null, 'a sixth: no');
    others[0]?.();
    assert.equal(onTheWay(share), 15);
    assert.equal(share.take('10.0.0.3'), null, 'one answer in, 15 still on their way: no');
    others[1]?.();
    assert.equal(onTheWay(share), 14);
    assert.notEqual(share.take('10.0.0.3'), null, '14 on their way: one more');
    assert.equal(share.take('10.0.0.3'), null, 'and then no more');
  });

  test('an answer gives its place back once, however often it says so - and a network with no question on its way is not kept', () => {
    const share = new PortalShare(20);
    const given = takeMany(share, '203.0.113.9', 15);
    const [first] = given;
    assert.ok(first && given.every((release) => release !== null));
    first();
    first();
    first();
    assert.equal(asking(share).get('203.0.113.9'), 14, 'one place given back, not three');
    assert.equal(onTheWay(share), 14);
    const last = share.take('203.0.113.9');
    assert.ok(last, 'one more');
    assert.equal(share.take('203.0.113.9'), null, '15 on their way again: no');
    for (const release of [...given, last]) {
      release?.();
      release?.();
    }
    assert.equal(asking(share).size, 0, 'nothing on its way: nothing kept');
    assert.equal(onTheWay(share), 0);
    assert.ok(takeMany(share, '203.0.113.9', 15).every((release) => release !== null), 'all its places again');
    assert.equal(share.take('203.0.113.9'), null);
  });

  test('a thousand networks each have their own 5 places, whatever the others hold - and nothing of them stays once their answers are in', () => {
    const share = new PortalShare(20);
    const networks = Array.from({ length: 1000 }, (_, i) => `10.1.${i >> 8}.${i & 255}`);
    const releases = networks.flatMap((network) => takeMany(share, network, 5));
    assert.ok(releases.every((release) => release !== null));
    assert.ok(networks.every((network) => share.take(network) === null), 'a sixth each: no');
    assert.equal(asking(share).size, 1000);
    assert.equal(onTheWay(share), 5000);
    for (const release of releases) release?.();
    assert.equal(asking(share).size, 0);
    assert.equal(onTheWay(share), 0);
  });
});

// =============================================================================================
// The owner's file
// =============================================================================================

describe('content/simulator-codes.ts', () => {
  const file = path.join(REPO_ROOT, 'content', 'simulator-codes.ts');
  const text = readFileSync(file, 'utf8');
  /** the ids of the examples of every game: the two lists of examples hold them together */
  const exampleIds = ALL_GAMES.flatMap((game) => game.examples.map((example) => example.id));

  for (const [name, codes, next] of [
    ['simulatorCodes (the member codes)', simulatorCodes, nextSimulatorCodeNumber],
    ['advancedSimulatorCodes (the advanced codes)', advancedSimulatorCodes, nextAdvancedSimulatorCodeNumber],
  ] as const) {
    test(`${name}: every line is a number and a fingerprint; no number and no fingerprint twice`, () => {
      assert.ok(Array.isArray(codes));
      for (const entry of codes) {
        assert.ok(Number.isInteger(entry.no) && entry.no >= 1, `number ${entry.no}`);
        assert.match(entry.fingerprint, FINGERPRINT_PATTERN, `the fingerprint of number ${entry.no}`);
      }
      assert.equal(new Set(codes.map((entry) => entry.no)).size, codes.length, 'no number twice');
      assert.equal(new Set(codes.map((entry) => entry.fingerprint)).size, codes.length, 'no fingerprint twice');
      const highest = Math.max(0, ...codes.map((entry) => entry.no));
      assert.ok(Number.isInteger(next) && next > highest, 'the next number is above every number on the list');
    });
  }

  test('no code is on both lists: a member code is not an advanced code as well', () => {
    const advanced = new Map(advancedSimulatorCodes.map((entry) => [entry.fingerprint, entry.no]));
    const onBoth = simulatorCodes.filter((entry) => advanced.has(entry.fingerprint)).map((entry) => `member code ${entry.no} = advanced code A${advanced.get(entry.fingerprint)}`);
    assert.deepEqual(onBoth, [], 'a line was copied from one list to the other: take it out of one of them');
  });

  test('the script can read the file, and sees the same two lists', () => {
    for (const [kind, codes, next] of [
      ['member', simulatorCodes, nextSimulatorCodeNumber],
      ['advanced', advancedSimulatorCodes, nextAdvancedSimulatorCodeNumber],
    ] as const) {
      const info = readListFile(text, kind);
      assert.ok(info, `the list of ${kind} codes has the shape the script writes`);
      assert.equal(info.active, codes.length, kind);
      assert.equal(info.nextNumber, next, kind);
      for (const entry of codes) assert.ok(info.fingerprints.has(entry.fingerprint));
    }
    // the two lists are two different places in the file
    const member = readListFile(text, 'member');
    const advanced = readListFile(text, 'advanced');
    assert.ok(member && advanced && (member.listTo <= advanced.listFrom || advanced.listTo <= member.listFrom));
  });

  test('every line of the advanced list ends with its number as the CSV file writes it ("// A7"), so that it is not mistaken for a member code', () => {
    const info = readListFile(text, 'advanced');
    assert.ok(info);
    const lines = text
      .slice(info.listFrom, info.listTo)
      .split('\n')
      .filter((line) => line.includes('fingerprint'));
    for (const line of lines) {
      const no = /\{ no: (\d+),/.exec(line)?.[1];
      assert.ok(no && line.trimEnd().endsWith(`// A${no}`), `the line of advanced code A${no} ends with "// A${no}"`);
    }
  });

  test('examplesOpenToEveryone and examplesForAdvancedCodesOnly name only examples that exist', () => {
    for (const [name, list] of [
      ['examplesOpenToEveryone', examplesOpenToEveryone],
      ['examplesForAdvancedCodesOnly', examplesForAdvancedCodesOnly],
    ] as const) {
      assert.ok(Array.isArray(list), name);
      for (const id of list) {
        assert.ok(exampleIds.includes(id), `${name}: "${id}" is not an example, so this line does nothing. The ids are: ${exampleIds.join(', ')}`);
      }
      assert.equal(new Set(list).size, list.length, `${name}: no id twice`);
    }
  });

  test('the two lists hold what the organiser decided: the starters of every game open to everyone, the advanced examples of every game for advanced codes only', () => {
    assert.deepEqual(examplesOpenToEveryone, [
      'hello',
      'line-follow',
      'gripper-demo',
      'chief-first-wall',
      'chief-count-lines',
      'chief-flame-fan',
      'sort-leave-start',
      'sort-white-line',
      'sort-cube-colour',
      'locker-to-station',
      'locker-follow-line',
      'locker-read-card',
      'cadet-three-forward',
      'cadet-there-and-back',
      'cadet-turn-around',
      'fighter-first-grab',
      'fighter-line-to-t',
      'fighter-yellow-x',
      'fete-leave-start',
      'fete-white-line',
      'fete-cube-colour',
      'logi-ligne-croix',
      'logi-cube-dessus',
      'logi-un-cube-e8',
      'drone-first-hop',
      'drone-hop-helipad',
      'drone-window-one',
    ]);
    assert.deepEqual(examplesForAdvancedCodesOnly, [
      'smart-bucket',
      'full-mission',
      'chief-full-mission',
      'sort-all-cubes',
      'locker-whole-mission',
      'cadet-all-four',
      'fighter-whole-mission',
      'fete-all-cubes',
      'logi-toute-mission',
      'drone-every-window',
    ]);
    // which is the rule "starter / intermediate / advanced", in every game
    for (const game of ALL_GAMES) {
      for (const example of game.examples) {
        assert.equal(examplesOpenToEveryone.includes(example.id), example.level === 'starter', `${example.id} (${example.level}) and "examplesOpenToEveryone"`);
        assert.equal(examplesForAdvancedCodesOnly.includes(example.id), example.level === 'advanced', `${example.id} (${example.level}) and "examplesForAdvancedCodesOnly"`);
      }
    }
  });

  test('the explanation above list 1 names every example of every game - its id, its title and its level - and no other', () => {
    // (the build stops at a misspelt id and sends the owner to "the ids listed at the top" of this file: they must be right)
    const lines = text.slice(text.indexOf('//  1. EXAMPLES OPEN TO EVERYONE'), text.indexOf('export const examplesOpenToEveryone')).split('\n');
    const listed: Array<{ id: string; title: string; level: string | undefined }> = [];
    lines.forEach((line, i) => {
      const entry = /^ \* {5}'([a-z0-9-]+)' +(.*)$/.exec(line);
      if (!entry) return;
      // "Title   (level)" on one line - or, below a long title, the level on a line of its own
      const withLevel = /^(.*?) +\((starter|intermediate|advanced)[^)]*\)$/.exec(entry[2]);
      const below = /^ \* +\((starter|intermediate|advanced)[^)]*\)$/.exec(lines[i + 1] ?? '');
      listed.push({ id: entry[1], title: withLevel ? withLevel[1] : entry[2].trim(), level: withLevel ? withLevel[2] : below?.[1] });
    });
    assert.deepEqual(
      listed,
      ALL_GAMES.flatMap((game) => game.examples.map(({ id, title, level }) => ({ id, title, level }))),
      'game by game, in the order of the Examples windows',
    );
    assert.ok(
      lines.includes(' *   Fire Rescue (seven)') &&
        lines.includes(' *   Fire Chief (six)') &&
        lines.includes(' *   Warehouse Sort (six)') &&
        lines.includes(' *   Locker Room (six)') &&
        lines.includes(' *   Fire Cadet (six)') &&
        lines.includes(' *   Fire Fighter (six)') &&
        lines.includes(' *   Tri d’entrepôt (Robot en fête 2027) (six)') &&
        lines.includes(' *   Logistique intelligente (Robot en fête 2027) (six)') &&
        lines.includes(' *   Drone (six)'),
      'under the name of their game',
    );
  });

  test('no example is on both lists: open to everyone AND for advanced codes only', () => {
    const onBoth = examplesOpenToEveryone.filter((id) => examplesForAdvancedCodesOnly.includes(id));
    assert.deepEqual(
      onBoth,
      [],
      `\n\n${onBoth.map((id) => `'${id}'`).join(', ')} ${onBoth.length === 1 ? 'is' : 'are'} on "examplesOpenToEveryone" and on "examplesForAdvancedCodesOnly".\n` +
        'The stricter rule wins - the example is hidden from everybody without an advanced code - but one of the two lines is a mistake.\n' +
        'Take the id out of one of the two lists in content/simulator-codes.ts.\n',
    );
  });

  for (const game of ALL_GAMES) {
    test(`${game.game}, with the owner's lists: an example for advanced codes only is in no answer but the one to an advanced code`, async () => {
      const setup: UnlockSetup = {
        codes: [await entryFor(1, CODE_A)],
        advancedCodes: [await entryFor(1, CODE_ADVANCED)],
        games: ALL_GAMES,
        openToEveryone: examplesOpenToEveryone,
        advancedOnly: examplesForAdvancedCodesOnly,
      };
      const hidden = game.examples.filter((example) => examplesForAdvancedCodesOnly.includes(example.id));
      const shown = game.examples.filter((example) => !examplesForAdvancedCodesOnly.includes(example.id));
      const otherGames = ALL_GAMES.filter((other) => other !== game).flatMap((other) => other.examples);
      for (const [who, code] of [
        ['a visitor', null],
        ['a member', CODE_A],
      ] as const) {
        const response = await handleUnlockRequest(post(code === null ? { game: game.game } : { game: game.game, code }), setup);
        assert.ok(response.body.ok, who);
        assert.deepEqual(
          response.body.cards.map((card) => card.id),
          shown.map((example) => example.id),
          `${who} sees the examples of this game that are not for advanced codes only`,
        );
        const answer = JSON.stringify(response);
        for (const example of [...hidden, ...otherGames]) {
          for (const secret of [`"${example.id}"`, example.title, descriptionMark(example)]) {
            assert.ok(!answer.includes(secret), `${who}: the answer does not hold ${secret}`);
          }
        }
        // every card stands under a heading, and no heading stands alone
        assert.deepEqual(
          response.body.levels.map((level) => level.id),
          game.levels.map((level) => level.id).filter((id) => shown.some((example) => example.level === id)),
          who,
        );
        // a visitor can open exactly what is open to everyone, a member every card
        assert.deepEqual(
          response.body.examples.map((example) => example.id),
          shown.filter((example) => code !== null || examplesOpenToEveryone.includes(example.id)).map((example) => example.id),
          who,
        );
      }
      const advanced = await handleUnlockRequest(post({ game: game.game, code: CODE_ADVANCED }), setup);
      assert.ok(advanced.body.ok);
      assert.deepEqual(
        advanced.body.examples.map((example) => example.id),
        game.examples.map((example) => example.id),
        'an advanced code opens every example of this game',
      );
      const answer = JSON.stringify(advanced);
      for (const example of otherGames) assert.ok(!answer.includes(`"${example.id}"`) && !answer.includes(example.title), `an advanced code: nothing about ${example.id}, which belongs to another game`);
    });
  }

  test('with the owner\'s lists, the numbers are: Fire Rescue 5 cards / 3 open, 5 / 5, 7 / 7 - Fire Chief, Warehouse Sort, Locker Room, Fire Cadet, Fire Fighter, Tri d’entrepôt, Logistique intelligente and the Drone 5 / 3, 5 / 5, 6 / 6', async () => {
    const setup: UnlockSetup = {
      codes: [await entryFor(1, CODE_A)],
      advancedCodes: [await entryFor(1, CODE_ADVANCED)],
      games: ALL_GAMES,
      openToEveryone: examplesOpenToEveryone,
      advancedOnly: examplesForAdvancedCodesOnly,
    };
    const counts = async (game: string, code: string | null): Promise<string> => {
      const response = await handleUnlockRequest(post(code === null ? { game } : { game, code }), setup);
      assert.ok(response.body.ok, `${game} ${code}`);
      return `${response.body.cards.length} / ${response.body.examples.length}`;
    };
    assert.deepEqual([await counts('fire-rescue', null), await counts('fire-rescue', CODE_A), await counts('fire-rescue', CODE_ADVANCED)], ['5 / 3', '5 / 5', '7 / 7']);
    assert.deepEqual([await counts('fire-chief', null), await counts('fire-chief', CODE_A), await counts('fire-chief', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('warehouse-sort', null), await counts('warehouse-sort', CODE_A), await counts('warehouse-sort', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('locker-room', null), await counts('locker-room', CODE_A), await counts('locker-room', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('fire-cadet', null), await counts('fire-cadet', CODE_A), await counts('fire-cadet', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('fire-fighter', null), await counts('fire-fighter', CODE_A), await counts('fire-fighter', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('robot-en-fete', null), await counts('robot-en-fete', CODE_A), await counts('robot-en-fete', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('logistique-intelligente', null), await counts('logistique-intelligente', CODE_A), await counts('logistique-intelligente', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual([await counts('drone', null), await counts('drone', CODE_A), await counts('drone', CODE_ADVANCED)], ['5 / 3', '5 / 5', '6 / 6']);
  });

  test('there is no code in the file - only the made-up one that shows what a code looks like', () => {
    const found = text.match(/FIRE[- ]?[2-9A-Z]{4}[- ]?[2-9A-Z]{4}/g) ?? [];
    assert.deepEqual([...new Set(found)], [CODE_EXAMPLE]);
  });

  test('the made-up code of the texts is neither a member code nor an advanced code', async () => {
    assert.equal(await kindOfCode(CODE_EXAMPLE, simulatorCodes, advancedSimulatorCodes), null);
  });
});

// =============================================================================================
// The address itself
// =============================================================================================

describe('src/app/api/simulator/unlock/route.ts, with the owner\'s lists', () => {
  // The clock of these tests is a day before the date from which running needs a code: the
  // answers they pin are the ones of before. The date itself is tried at the end, with a clock of its own.
  const DAY_BEFORE = RUN_LOCK_FROM - 24 * 3600 * 1000;
  let clock: { mock: { restore: () => void } } | null = null;
  before(() => {
    clock = mock.method(Date, 'now', () => DAY_BEFORE);
  });
  after(() => clock?.mock.restore());

  const ask = (body: string, contentType: string | null = 'application/json'): Promise<Response> =>
    routePost(new Request('http://localhost/api/simulator/unlock', { method: 'POST', headers: contentType === null ? {} : { 'Content-Type': contentType }, body }));

  /** What the website's address answers to a visitor without a code, for one game: the text of the answer, and the answer. */
  async function visitorAnswer(body: string): Promise<{ text: string; body: { ok: boolean; game?: string; member: boolean; levels: Array<{ id: string; about: string }>; cards: Array<{ id: string }>; examples: Array<{ id: string }> } }> {
    const response = await ask(body);
    assert.equal(response.status, 200, body);
    assert.equal(response.headers.get('Cache-Control'), 'no-store');
    const text = await response.text();
    return { text, body: JSON.parse(text) };
  }

  for (const game of ALL_GAMES) {
    test(`${game.game}, no code: the cards and the examples the owner's two lists allow - and not a word about an example for advanced codes only, or about another game`, async () => {
      const { text, body } = await visitorAnswer(JSON.stringify({ game: game.game }));
      assert.deepEqual(Object.keys(body), ['ok', 'game', 'member', 'levels', 'cards', 'examples']);
      assert.equal(body.ok, true);
      assert.equal(body.game, game.game, 'the answer says which game it is about');
      assert.equal(body.member, false);
      const shown = game.examples.map((example) => example.id).filter((id) => !examplesForAdvancedCodesOnly.includes(id));
      assert.deepEqual(
        body.cards.map((card) => card.id),
        shown,
        'every example of this game that is not on "examplesForAdvancedCodesOnly"',
      );
      assert.deepEqual(
        body.examples.map((example) => example.id),
        shown.filter((id) => examplesOpenToEveryone.includes(id)),
        'to open: the ones on "examplesOpenToEveryone"',
      );
      // the organiser's rule, as the live site answers it: five cards, the three starters open, no "Advanced"
      assert.equal(body.cards.length, 5);
      assert.equal(body.examples.length, 3);
      assert.deepEqual(
        body.levels.map((level) => level.id),
        ['starter', 'intermediate'],
      );
      assert.deepEqual(
        body.levels.map((level) => level.about),
        game.levels.slice(0, 2).map((level) => level.about),
        'under the headings of this game',
      );
      const notTheirs = [...game.examples.filter((e) => examplesForAdvancedCodesOnly.includes(e.id)), ...ALL_GAMES.filter((other) => other !== game).flatMap((other) => other.examples)];
      assert.equal(notTheirs.length, 55 - 5);
      for (const example of notTheirs) {
        for (const secret of [`"${example.id}"`, example.title, descriptionMark(example)]) assert.ok(!text.includes(secret), `the answer does not hold ${secret}`);
      }
      assert.ok(!text.includes('dvanced'), 'not the word "Advanced"');
    });
  }

  test('a request that names no game gets the answer about Fire Rescue, letter for letter - and without "game", as before there was a second game', async () => {
    const named = await visitorAnswer('{"game":"fire-rescue"}');
    assert.deepEqual(
      named.body.cards.map((card) => card.id),
      MENU_ORDER.filter((id) => !examplesForAdvancedCodesOnly.includes(id)),
    );
    // the answer to a request that names its game says the name back, right after "ok" - and is the same in everything else
    assert.ok(named.text.startsWith('{"ok":true,"game":"fire-rescue","member":false,'));
    const unnamedText = named.text.replace('"game":"fire-rescue",', '');
    // what the page of Fire Rescue sent before there was a second game, and an empty request
    for (const body of ['{}', '', '{"code":null}']) {
      const unnamed = await visitorAnswer(body);
      assert.equal(unnamed.text, unnamedText, JSON.stringify(body));
      assert.deepEqual(Object.keys(unnamed.body), ['ok', 'member', 'levels', 'cards', 'examples'], 'the five fields of before, in their order');
    }
    assert.notEqual((await visitorAnswer('{"game":"fire-chief"}')).text.replace('"game":"fire-chief",', ''), unnamedText);
    assert.notEqual((await visitorAnswer('{"game":"warehouse-sort"}')).text.replace('"game":"warehouse-sort",', ''), unnamedText);
    assert.notEqual((await visitorAnswer('{"game":"locker-room"}')).text.replace('"game":"locker-room",', ''), unnamedText);
    assert.notEqual((await visitorAnswer('{"game":"fire-cadet"}')).text.replace('"game":"fire-cadet",', ''), unnamedText);
    assert.notEqual((await visitorAnswer('{"game":"fire-fighter"}')).text.replace('"game":"fire-fighter",', ''), unnamedText);
    assert.notEqual((await visitorAnswer('{"game":"robot-en-fete"}')).text.replace('"game":"robot-en-fete",', ''), unnamedText);
    assert.notEqual((await visitorAnswer('{"game":"logistique-intelligente"}')).text.replace('"game":"logistique-intelligente",', ''), unnamedText);
    assert.notEqual((await visitorAnswer('{"game":"drone"}')).text.replace('"game":"drone",', ''), unnamedText);
  });

  test('a code that is on no list, and what is not such a request, are refused as before - in every game', async () => {
    for (const sent of [
      { code: CODE_EXAMPLE },
      { game: 'fire-rescue', code: CODE_EXAMPLE },
      { game: 'fire-chief', code: CODE_EXAMPLE },
      { game: 'warehouse-sort', code: CODE_EXAMPLE },
      { game: 'locker-room', code: CODE_EXAMPLE },
      { game: 'fire-cadet', code: CODE_EXAMPLE },
      { game: 'fire-fighter', code: CODE_EXAMPLE },
      { game: 'robot-en-fete', code: CODE_EXAMPLE },
      { game: 'logistique-intelligente', code: CODE_EXAMPLE },
      { game: 'drone', code: CODE_EXAMPLE },
    ]) {
      const wrong = await ask(JSON.stringify(sent));
      assert.equal(wrong.status, 403, JSON.stringify(sent));
      assert.equal(wrong.headers.get('Cache-Control'), 'no-store');
      assert.deepEqual(await wrong.json(), { ok: false, reason: 'invalid-code' });
    }
    assert.equal((await ask('garbage')).status, 400);
    assert.equal((await ask(JSON.stringify({ code: CODE_EXAMPLE }), 'text/plain')).status, 415);
    assert.equal((await ask(JSON.stringify({ game: 'fire-chief' }), 'text/plain')).status, 415);
    assert.equal((await ask(JSON.stringify({ code: CODE_EXAMPLE, padding: 'x'.repeat(MAX_BODY_BYTES) }))).status, 413);
    assert.equal((await ask(JSON.stringify({ game: 'fire-chief', padding: 'x'.repeat(MAX_BODY_BYTES) }))).status, 413);
    const get = await routeGet(new Request('http://localhost/api/simulator/unlock'));
    assert.equal(get.status, 405);
    assert.equal(get.headers.get('Allow'), 'POST');
    assert.deepEqual(await get.json(), { ok: false, reason: 'method-not-allowed' });
  });

  test('a game that is not one of the nine is refused with "unknown-game", and the answer lists no game', async () => {
    for (const sent of [
      { game: 'fire' },
      { game: 'Fire-Chief' },
      { game: 'Warehouse-Sort' },
      { game: 'sort' },
      { game: 'Locker-Room' },
      { game: 'locker' },
      { game: 'locker_room' },
      { game: 'Fire-Cadet' },
      { game: 'cadet' },
      { game: 'fire_cadet' },
      { game: 'Fire-Fighter' },
      { game: 'fighter' },
      { game: 'fire_fighter' },
      { game: 'Robot-en-fete' },
      { game: 'robot-en-fête' },
      { game: 'fete' },
      { game: 'robot_en_fete' },
      { game: 'Logistique-intelligente' },
      { game: 'logistique' },
      { game: 'logistique_intelligente' },
      { game: 'smart-logistics' },
      { game: 'Drone' },
      { game: 'drones' },
      { game: 'quadcopter' },
      { game: '' },
      { game: null },
      { game: 7 },
      { game: ['fire-chief'] },
      { game: 'no-such-game', code: CODE_EXAMPLE },
    ]) {
      const response = await ask(JSON.stringify(sent));
      assert.equal(response.status, 400, JSON.stringify(sent));
      assert.equal(response.headers.get('Cache-Control'), 'no-store');
      assert.equal(await response.text(), '{"ok":false,"reason":"unknown-game"}', JSON.stringify(sent));
    }
  });

  /**
   * `count` requests: the first hundred in groups that this copy of the server takes all at once (as many as it works out
   * and lets wait for a place: see FingerprintCap), the rest in the same instant. The answers in the order of `send`.
   */
  async function inGroups(count: number, send: (i: number) => Promise<Response>): Promise<Response[]> {
    const atOnce = new FingerprintCap().max + new FingerprintCap().maxWaiting;
    const answers: Response[] = [];
    const group = async (start: number, end: number): Promise<void> => {
      answers.push(...(await Promise.all(Array.from({ length: end - start }, (_, k) => send(start + k)))));
    };
    for (let start = 0; start < Math.min(count, 100); start += atOnce) await group(start, Math.min(start + atOnce, count, 100));
    if (count > 100) await group(100, count);
    return answers;
  }

  test('more codes in the same instant than this copy of the server works out and lets wait (FingerprintCap): the others are told to wait a moment, and use up no try', async () => {
    const from = (sent: object, address: string): Promise<Response> =>
      routePost(new Request('http://localhost/api/simulator/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': address }, body: JSON.stringify(sent) }));
    const wrongCode = (i: number): string => formatCode(`TTTT${[...String(i).padStart(4, '2')].map((d) => CODE_ALPHABET[Number(d)]).join('')}`);
    const atOnce = new FingerprintCap().max + new FingerprintCap().maxWaiting;
    // (each from an address of its own, from a range kept for examples, so that no other test of this file shares a count)
    const all = await Promise.all(Array.from({ length: atOnce + 5 }, (_, i) => from({ game: 'fire-chief', code: wrongCode(i) }, `198.51.100.${i + 1}`)));
    assert.deepEqual(
      all.map((response) => response.status),
      [...Array(atOnce).fill(403), ...Array(5).fill(429)],
    );
    for (const response of all.slice(atOnce)) {
      assert.equal(response.headers.get('Retry-After'), '1');
      assert.deepEqual(await response.json(), { ok: false, reason: 'too-many-attempts' });
    }
    // a moment later the places are free again: the same five are looked at
    const again = await Promise.all(Array.from({ length: 5 }, (_, k) => from({ game: 'fire-chief', code: wrongCode(atOnce + k) }, `198.51.100.${atOnce + k + 1}`)));
    assert.deepEqual(
      again.map((response) => response.status),
      [403, 403, 403, 403, 403],
    );
  });

  test('the wrong codes of one address are counted across all games: a hundred at full speed, then one a second - whichever game they name', async () => {
    // (an address of its own, from the range kept for examples, so that no other test of this file shares its count)
    const from = (sent: object, address = '203.0.113.77'): Promise<Response> =>
      routePost(new Request('http://localhost/api/simulator/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': address }, body: JSON.stringify(sent) }));
    const wrongCode = (i: number): string => formatCode(`UUUU${[...String(i).padStart(4, '2')].map((d) => CODE_ALPHABET[Number(d)]).join('')}`);
    const GAMES = [{ game: 'fire-rescue' }, { game: 'fire-chief' }, { game: 'warehouse-sort' }, { game: 'locker-room' }, { game: 'fire-cadet' }, { game: 'fire-fighter' }, { game: 'robot-en-fete' }, { game: 'logistique-intelligente' }, { game: 'drone' }, {}];
    // 104 wrong codes, in turn about Fire Rescue, Fire Chief, Warehouse Sort, Locker Room, Fire Cadet, Fire Fighter, Robot en fête 2027, Logistique intelligente, the Drone and without a game:
    // a hundred as fast as this copy of the server takes them (as many at once as it works out and lets wait: see FingerprintCap), then the last four in the same instant.
    // They are counted before they are checked, so however the checks overlap: 100 at full speed, 1 in the slow lane, 3 turned away
    const all = await inGroups(104, (i) => from({ ...GAMES[i % GAMES.length], code: wrongCode(i) }));
    const statuses = all.map((response) => response.status);
    assert.equal(statuses.filter((status) => status === 403).length, 101, 'checked: a hundred, and the one turn of the slow lane');
    assert.equal(statuses.filter((status) => status === 429).length, 3, 'three were turned away without being looked at');
    assert.deepEqual(statuses.slice(100), [403, 429, 429, 429]);
    const waiting = all.find((response) => response.status === 429);
    assert.ok(waiting);
    assert.equal(waiting.headers.get('Retry-After'), '1');
    assert.deepEqual(await waiting.json(), { ok: false, reason: 'too-many-attempts' });
    // with a count per game there would have been 11 wrong codes in each, all under a limit of a hundred, and none turned away
    assert.ok(Math.ceil(104 / GAMES.length) < 100);
    // a request without a code is still answered at once, in every game - and another address has all its tries
    assert.equal((await from({ game: 'fire-rescue' })).status, 200);
    assert.equal((await from({ game: 'fire-chief' })).status, 200);
    assert.equal((await from({ game: 'warehouse-sort' })).status, 200);
    assert.equal((await from({ game: 'locker-room' })).status, 200);
    assert.equal((await from({ game: 'fire-cadet' })).status, 200);
    assert.equal((await from({ game: 'fire-fighter' })).status, 200);
    assert.equal((await from({ game: 'robot-en-fete' })).status, 200);
    assert.equal((await from({ game: 'logistique-intelligente' })).status, 200);
    assert.equal((await from({ game: 'drone' })).status, 200);
    assert.equal((await from({ game: 'fire-chief', code: wrongCode(500) }, '203.0.113.78')).status, 403);
  });

  test('the machines of one IPv6 network (its /64) share one count of wrong codes, whatever address each takes - another network, and an IPv4 address, have tries of their own', async () => {
    // (a network of its own, from the range kept for examples, so that no other test of this file shares its count)
    const from = (sent: object, address: string): Promise<Response> =>
      routePost(new Request('http://localhost/api/simulator/unlock', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-forwarded-for': address }, body: JSON.stringify(sent) }));
    const wrongCode = (i: number): string => formatCode(`VVVV${[...String(i).padStart(4, '2')].map((d) => CODE_ALPHABET[Number(d)]).join('')}`);
    // 104 wrong codes, each from an address of its own - all of them in 2001:db8:5:5::/64 (sent as in the test before)
    const all = await inGroups(104, (i) => from({ code: wrongCode(i) }, `2001:db8:5:5:${(i + 1).toString(16)}::${(7 * i + 3).toString(16)}`));
    const statuses = all.map((response) => response.status);
    assert.equal(statuses.filter((status) => status === 403).length, 101, 'a hundred, and the one turn of the slow lane');
    assert.equal(statuses.filter((status) => status === 429).length, 3, 'one count for the whole network');
    // one more machine of that network, its address written another way: it waits too
    assert.equal((await from({ code: wrongCode(200) }, '2001:DB8:5:5:0:0:0:ABCD')).status, 429);
    // the next network, and an IPv4 address: tries of their own
    assert.equal((await from({ code: wrongCode(201) }, '2001:db8:5:6::1')).status, 403);
    assert.equal((await from({ code: wrongCode(202) }, '203.0.113.79')).status, 403);
  });

  test('the website is not built while "examplesForAdvancedCodesOnly" names something that is an example of neither game', () => {
    // the owner's lists as they are: nothing to complain about (or this very file could not have been loaded)
    assert.deepEqual(mistakesInSetup({ games: ALL_GAMES, advancedOnly: examplesForAdvancedCodesOnly }), []);
    // the route asks once, where the file is loaded - that is: while the site is built - and stops there
    const source = readFileSync(path.join(REPO_ROOT, 'src/app/api/simulator/unlock/route.ts'), 'utf8');
    const check = source.indexOf('\nconst mistakes = mistakesInSetup(SETUP);\nif (mistakes.length > 0) throw new Error(');
    assert.ok(check > 0, 'route.ts checks the owner\'s lists and throws');
    assert.ok(check > source.indexOf('\nconst SETUP: UnlockSetup = {') && check < source.indexOf('\nexport async function POST('), 'outside every function, so that it runs when the site is built');
  });

  test('each of the owner\'s four lists is handed to the place it belongs to, with the examples of every game and one count of wrong codes', () => {
    // (the plain codes are not in the repository, so the two lists of codes cannot be tried out here: this reads the file instead)
    const source = readFileSync(path.join(REPO_ROOT, 'src/app/api/simulator/unlock/route.ts'), 'utf8');
    for (const line of [
      'codes: simulatorCodes,',
      'advancedCodes: advancedSimulatorCodes,',
      'games: ALL_GAMES,',
      'openToEveryone: examplesOpenToEveryone,',
      'advancedOnly: examplesForAdvancedCodesOnly,',
      'limiter,',
    ]) {
      assert.equal(source.split(`\n  ${line}\n`).length, 2, `route.ts says "${line}" once`);
    }
    // one limiter for the whole address, made once: not one per game, and not one per request
    assert.equal(source.split('new AttemptLimiter(').length, 2);
    assert.ok(source.includes('\nconst limiter = new AttemptLimiter();\n'));
  });

  test('the day running needs a code, the emergency switch and the portal are handed over too - and a request may take 15 seconds at most', () => {
    const source = readFileSync(path.join(REPO_ROOT, 'src/app/api/simulator/unlock/route.ts'), 'utf8');
    for (const line of ['runLockFrom: runLockFrom(),', 'runLockOff: runLockSwitchedOff,', 'askPortal: (code, game) => askPortal(code, game),']) {
      assert.equal(source.split(`\n  ${line}\n`).length, 2, `route.ts says "${line}" once`);
    }
    assert.ok(source.includes('\nexport const maxDuration = 15;\n'));
  });

  test('the codes the portal said "ok" to a moment ago, and those refused without counting, are kept in one place each for the whole address, made once and handed over - and the address counted is the one of addressToCount', () => {
    const source = readFileSync(path.join(REPO_ROOT, 'src/app/api/simulator/unlock/route.ts'), 'utf8');
    assert.equal(source.split('\n  recentOk,\n').length, 2, 'route.ts says "recentOk," once');
    // one for the whole address, made once: not one per game, and not one per request
    assert.equal(source.split('new RecentOk(').length, 2);
    assert.ok(source.includes('\nconst recentOk = new RecentOk();\n'));
    assert.equal(source.split('\n  recentRefusals,\n').length, 2, 'route.ts says "recentRefusals," once');
    assert.equal(source.split('new RecentRefusals(').length, 2);
    assert.ok(source.includes('\nconst recentRefusals = new RecentRefusals();\n'));
    assert.ok(source.includes("\n  return address === '' ? null : addressToCount(address);\n"));
    // and one cap on fingerprints at once, with its default
    assert.equal(source.split('\n  fingerprints,\n').length, 2, 'route.ts says "fingerprints," once');
    assert.equal(source.split('new FingerprintCap(').length, 2);
    assert.ok(source.includes('\nconst fingerprints = new FingerprintCap();\n'));
    // and one share of the questions to the portal for each network, of the places askPortal has
    assert.equal(source.split('\n  portalShare,\n').length, 2, 'route.ts says "portalShare," once');
    assert.equal(source.split('new PortalShare(').length, 2);
    assert.ok(source.includes('\nconst portalShare = new PortalShare(PORTAL_PLACES);\n'), 'with the places askPortal has');
    // ... the number of portal-check.ts, and askPortal with its own budget: the route makes no share or budget of its own
    // (this reads the text: it pins the plain ways of writing it, not every way)
    assert.ok(source.includes("\nimport { askPortal, PORTAL_PLACES, RecentOk, runLockFrom, runLockSwitchedOff } from '@/simulator/members/portal-check';\n"), 'askPortal and PORTAL_PLACES come from portal-check.ts, under their own names');
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
    assert.equal(code.split('PORTAL_PLACES').length, 3, 'named only where it is imported and where PortalShare gets it');
    assert.equal(code.split('askPortal(').length, 2, 'askPortal is asked in one place: the line of SETUP');
    assert.equal(code.split('portalShare').length, 3, 'portalShare: made once, handed over once');
    assert.equal(code.split('PortalShare').length, 3, 'PortalShare: imported, and made once');
    assert.ok(!code.includes('PortalBudget'), 'no budget of the route\'s own: askPortal asks with its own');
  });

  test('from the date: "lock": true in the answer to a visitor - and, while the portal cannot be asked (here: no secret), a code of the right shape is let in', async () => {
    const secret = process.env.SIMULATOR_CHECK_SECRET;
    delete process.env.SIMULATOR_CHECK_SECRET;
    clock?.mock.restore();
    const onTheDay = mock.method(Date, 'now', () => RUN_LOCK_FROM + 60_000);
    const quiet = mock.method(console, 'error', () => {});
    try {
      const visitor = await ask(JSON.stringify({ game: 'fire-chief' }));
      assert.equal(visitor.status, 200);
      const seen = await visitor.json();
      assert.equal(seen.lock, true);
      assert.equal(seen.member, false);
      const student = await ask(JSON.stringify({ game: 'fire-chief', code: 'FIRE-7K2M-9QXD' }));
      assert.equal(student.status, 200);
      const opened = await student.json();
      assert.equal(opened.member, true);
      assert.equal(opened.lock, true);
      assert.deepEqual(
        opened.examples.map((example: { id: string }) => example.id),
        FIRE_CHIEF.examples.map((example) => example.id).filter((id) => !examplesForAdvancedCodesOnly.includes(id)),
        'the members\' examples, never more',
      );
    } finally {
      quiet.mock.restore();
      onTheDay.mock.restore();
      clock = mock.method(Date, 'now', () => DAY_BEFORE);
      if (secret !== undefined) process.env.SIMULATOR_CHECK_SECRET = secret;
    }
  });
});

// =============================================================================================
// The day running needs a code: students' codes from the portal, the old member codes, "lock"
// =============================================================================================

describe('from 12 December 2026: the students\' codes of the portal, the member codes off, and "lock" in every "yes"', () => {
  const FOR_MEMBERS = ['hello', 'line-follow', 'gripper-demo', 'one-bucket', 'one-person'];
  const STARTERS = ['hello', 'line-follow', 'gripper-demo'];
  const HIDDEN = ['smart-bucket', 'full-mission'];
  /** A made-up student's code: on neither list, the pretend portal knows it. */
  const STUDENT = 'FIRE-7K2M-9QXD';
  const BEFORE = RUN_LOCK_FROM - 1;
  const ON_THE_DAY = RUN_LOCK_FROM;
  const LATER = RUN_LOCK_FROM + 30 * 24 * 3600 * 1000;

  let base: UnlockSetup;
  before(async () => {
    base = {
      codes: [await entryFor(1, CODE_A), await entryFor(2, CODE_B)],
      advancedCodes: [await entryFor(1, CODE_ADVANCED)],
      games: rescueOnly(),
      openToEveryone: STARTERS,
      advancedOnly: HIDDEN,
    };
  });

  /** A pretend portal that answers `verdict` to every question, and writes the questions down. */
  function portal(verdict: PortalAnswer | ((code: string) => PortalAnswer)) {
    const asked: Array<[string, string]> = [];
    return {
      asked,
      askPortal: async (code: string, game: string): Promise<PortalAnswer> => {
        asked.push([code, game]);
        return typeof verdict === 'function' ? verdict(code) : verdict;
      },
    };
  }

  /** The setup with the lock date and a clock at `at`, a limiter of its own, and the portal given. */
  function setupAt(at: number, ask?: UnlockSetup['askPortal'], more: Partial<UnlockSetup> = {}): UnlockSetup {
    return { ...base, limiter: new AttemptLimiter(3, 60_000), now: () => at, runLockFrom: RUN_LOCK_FROM, ...(ask ? { askPortal: ask } : {}), ...more };
  }

  /** How many wrong codes the address 10.0.0.1 has used up (read from the limiter's own count). */
  function triesUsed(setup: UnlockSetup): number {
    const counts = (setup.limiter as unknown as { clients: Map<string, { tries: number }> }).clients;
    return counts.get('10.0.0.1')?.tries ?? 0;
  }

  const body = (response: UnlockResponse) => {
    assert.ok(response.body.ok, JSON.stringify(response.body));
    return response.body;
  };
  const ids = (list: Array<{ id: string }>): string[] => list.map((item) => item.id);

  test('the date is Friday 11 December 2026, 22:00 UTC: Saturday 12 December, 00:00 in Beirut', () => {
    assert.equal(new Date(RUN_LOCK_FROM).toISOString(), '2026-12-11T22:00:00.000Z');
  });

  test('before the date: every answer is the one of today, field for field - no "lock", member codes work, advanced codes work', async () => {
    const plain: UnlockSetup = { ...base };
    for (const request of [{}, { code: CODE_A }, { code: CODE_ADVANCED }, { game: 'fire-rescue' }, { game: 'fire-rescue', code: CODE_B }, { code: CODE_NOT_LISTED }, { code: 'nonsense' }]) {
      const today = await handleUnlockRequest(post(request), plain);
      const withLock = await handleUnlockRequest(post(request), setupAt(BEFORE, portal('unknown').askPortal));
      assert.deepEqual(withLock, today, JSON.stringify(request));
      if (today.body.ok) assert.ok(!('lock' in today.body), 'no "lock" before the date');
    }
  });

  test('before the date: a student\'s code the portal says "ok" to opens what a member code opens - the same answer, field for field', async () => {
    const { askPortal, asked } = portal('ok');
    const student = await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setupAt(BEFORE, askPortal));
    const member = await handleUnlockRequest(post({ game: 'fire-rescue', code: CODE_A }), setupAt(BEFORE, askPortal));
    assert.equal(student.status, 200);
    assert.deepEqual(student, member);
    assert.deepEqual(asked, [['7K2M9QXD', 'fire-rescue']], 'the 8 characters and the game: the member code did not reach the portal');
    assert.deepEqual(ids(body(student).examples), FOR_MEMBERS);
  });

  test('before the date: the portal cannot answer - the code is refused, and counts as a wrong code', async () => {
    const setup = setupAt(BEFORE, portal('unreachable').askPortal);
    const response = await handleUnlockRequest(post({ code: STUDENT }), setup);
    assert.equal(response.status, 403);
    assert.deepEqual(response.body, { ok: false, reason: 'invalid-code' });
    assert.equal(triesUsed(setup), 1);
  });

  test('from the date: "lock": true in every "yes" - no code, a student\'s code, an advanced code, with and without "game"', async () => {
    const { askPortal } = portal('ok');
    for (const at of [ON_THE_DAY, LATER]) {
      for (const request of [{}, { game: 'fire-rescue' }, { code: STUDENT }, { game: 'fire-rescue', code: STUDENT }, { code: CODE_ADVANCED }, { game: 'fire-rescue', code: CODE_ADVANCED }]) {
        const response = await handleUnlockRequest(post(request), setupAt(at, askPortal));
        assert.equal(response.status, 200, JSON.stringify(request));
        assert.equal(body(response).lock, true, JSON.stringify(request));
        assert.equal(Object.keys(response.body).at(-1), 'lock', 'the last field');
      }
    }
  });

  test('from the date: no code - the same cards and starters as before, with "lock"', async () => {
    const before_ = await handleUnlockRequest(post({}), setupAt(BEFORE));
    const after_ = await handleUnlockRequest(post({}), setupAt(ON_THE_DAY));
    assert.deepEqual(after_.body, { ...before_.body, lock: true });
  });

  test('from the date: a member code of the list is refused as a wrong code - the portal is not asked, and the try is given back', async () => {
    const { askPortal, asked } = portal('ok');
    const setup = setupAt(ON_THE_DAY, askPortal);
    for (const code of [CODE_A, CODE_B, 'aaaa2222']) {
      const response = await handleUnlockRequest(post({ game: 'fire-rescue', code }), setup);
      assert.equal(response.status, 403, code);
      assert.deepEqual(response.body, { ok: false, reason: 'invalid-code' });
    }
    assert.deepEqual(asked, [], 'the portal was not asked');
    assert.equal(triesUsed(setup), 0, 'they never count');
  });

  test('from the date: a network that keeps sending a code that never counts - an old member code, a paused code - cannot keep a student of another network out of the line of fingerprints', async () => {
    /** a made-up student's code whose school is paused */
    const PAUSED = 'FIRE-7K2M-9QXE';
    for (const flood of [CODE_A, PAUSED]) {
      const { askPortal, asked } = portal((code) => (code === '7K2M9QXD' ? 'ok' : 'paused'));
      const limiter = new AttemptLimiter(100, 60_000);
      const setup = setupAt(ON_THE_DAY, askPortal, { limiter, fingerprints: new FingerprintCap(2, 4) });
      // seven of the flood in the same instant from one network: two are worked out, four wait - the whole line - and one is
      // told to wait; then a student of another network, in the same instant
      const flooding = Array.from({ length: 7 }, () => handleUnlockRequest(post({ game: 'fire-rescue', code: flood }, '198.51.100.7'), setup));
      const student = handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }, '203.0.113.9'), setup);
      // the newest of the flood gave its place in the line up to the student
      assert.deepEqual(
        (await Promise.all(flooding)).map((response) => response.status),
        [403, 403, 403, 403, 403, 429, 429],
        flood,
      );
      const answer = await student;
      assert.equal(answer.status, 200, flood);
      assert.equal(body(answer).lock, true);
      assert.deepEqual(ids(body(answer).examples), FOR_MEMBERS);
      // the portal heard the student's code (and each paused code that was looked at); nothing of the flood counts
      assert.equal(asked.filter(([code]) => code === '7K2M9QXD').length, 1);
      assert.equal(asked.length, flood === PAUSED ? 6 : 1);
      assert.equal((limiter as unknown as { clients: Map<string, unknown> }).clients.size, 0, 'no try used up, by either network');
    }
  });

  test('from the date: an advanced code opens every example, without the portal - also when the portal is down - and the log line holds no code', async () => {
    for (const verdict of ['ok', 'unreachable', 'busy'] as const) {
      const { askPortal, asked } = portal(verdict);
      const lines: string[] = [];
      const spy = mock.method(console, 'info', (line: string) => void lines.push(line));
      const response = await handleUnlockRequest(post({ game: 'fire-rescue', code: CODE_ADVANCED }), setupAt(ON_THE_DAY, askPortal));
      spy.mock.restore();
      assert.equal(response.status, 200);
      assert.deepEqual(ids(body(response).examples), MENU_ORDER);
      assert.equal(body(response).lock, true);
      assert.deepEqual(asked, []);
      assert.deepEqual(lines, ['[simulator] advanced code used']);
    }
  });

  test('from the date: "ok" - the members\' examples, not one card of the advanced ones, in the very shape of a member answer', async () => {
    const { askPortal } = portal('ok');
    const response = await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setupAt(ON_THE_DAY, askPortal));
    const student = body(response);
    assert.equal(student.member, true);
    assert.deepEqual(ids(student.cards), FOR_MEMBERS);
    assert.deepEqual(ids(student.examples), FOR_MEMBERS);
    const text = JSON.stringify(response);
    for (const id of HIDDEN) assert.ok(!text.includes(`"${id}"`), id);
    assert.ok(!text.includes('dvanced'));
    // what a member code got the day before, with "lock"
    const member = await handleUnlockRequest(post({ game: 'fire-rescue', code: CODE_A }), setupAt(BEFORE));
    assert.deepEqual(response.body, { ...member.body, lock: true });
    assert.deepEqual(response.headers, member.headers);
  });

  test('from the date: "paused" - 403 "code-paused", nothing else, and the try is given back', async () => {
    const setup = setupAt(ON_THE_DAY, portal('paused').askPortal);
    const response = await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup);
    assert.equal(response.status, 403);
    assert.deepEqual(response.body, { ok: false, reason: 'code-paused' });
    assertNoExampleData(response, 'a paused code');
    assert.equal(triesUsed(setup), 0);
  });

  test('"paused" before the date too: refused, as "code-paused"', async () => {
    const response = await handleUnlockRequest(post({ code: STUDENT }), setupAt(BEFORE, portal('paused').askPortal));
    assert.deepEqual(response.body, { ok: false, reason: 'code-paused' });
  });

  test('from the date: "unknown" - 403 "invalid-code", and it counts as a wrong code', async () => {
    const setup = setupAt(ON_THE_DAY, portal('unknown').askPortal);
    const response = await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup);
    assert.equal(response.status, 403);
    assert.deepEqual(response.body, { ok: false, reason: 'invalid-code' });
    assertNoExampleData(response, 'an unknown code');
    assert.equal(triesUsed(setup), 1);
  });

  test('from the date: "busy" - 429 "too-many-attempts", Retry-After 2, and the try is given back', async () => {
    const setup = setupAt(ON_THE_DAY, portal('busy').askPortal);
    const response = await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup);
    assert.equal(response.status, 429);
    assert.deepEqual(response.body, { ok: false, reason: 'too-many-attempts' });
    assert.equal(response.headers['Retry-After'], '2');
    assert.equal(triesUsed(setup), 0);
  });

  test('from the date: the portal cannot answer - the code is let in with the members\' examples (a student is stopped only by a clear "no")', async () => {
    const setup = setupAt(ON_THE_DAY, portal('unreachable').askPortal);
    const response = await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup);
    assert.equal(response.status, 200);
    assert.deepEqual(ids(body(response).examples), FOR_MEMBERS);
    assert.equal(body(response).lock, true);
    assert.equal(triesUsed(setup), 0);
  });

  test('from the date, without a portal to ask: a code on neither list is refused, as today', async () => {
    const setup = setupAt(ON_THE_DAY);
    const response = await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup);
    assert.equal(response.status, 403);
    assert.deepEqual(response.body, { ok: false, reason: 'invalid-code' });
  });

  test('switched off (SIMULATOR_RUN_LOCK=off): no "lock" in any answer - and the member codes stay off', async () => {
    const off = { runLockOff: () => true };
    const { askPortal } = portal('ok');
    for (const request of [{}, { code: STUDENT }, { code: CODE_ADVANCED }]) {
      const response = await handleUnlockRequest(post(request), setupAt(ON_THE_DAY, askPortal, off));
      assert.equal(response.status, 200);
      assert.ok(!('lock' in response.body), JSON.stringify(request));
    }
    const member = await handleUnlockRequest(post({ code: CODE_A }), setupAt(ON_THE_DAY, askPortal, off));
    assert.deepEqual(member.body, { ok: false, reason: 'invalid-code' });
  });

  test('the portal is asked with the 8 characters, however the code was typed, and with the game the request named', async () => {
    const { askPortal, asked } = portal('ok');
    await handleUnlockRequest(post({ game: 'fire-rescue', code: ' fire 7k2m-9qxd ' }), setupAt(ON_THE_DAY, askPortal));
    await handleUnlockRequest(post({ code: '7K2M9QXD' }), setupAt(ON_THE_DAY, askPortal));
    assert.deepEqual(asked, [
      ['7K2M9QXD', 'fire-rescue'],
      ['7K2M9QXD', 'fire-rescue'],
    ]);
    // not a code at all: nobody is asked
    await handleUnlockRequest(post({ code: 'hello' }), setupAt(ON_THE_DAY, askPortal));
    assert.equal(asked.length, 2);
  });

  // ---- the students' codes the portal said "ok" to a moment ago (UnlockSetup.recentOk)

  /** A setup with a clock that can be moved on and a RecentOk of its own (as the route has one). */
  function withRecentOk(start: number, ask: UnlockSetup['askPortal'], more: Partial<UnlockSetup> = {}): { clock: { at: number }; setup: UnlockSetup } {
    const clock = { at: start };
    return { clock, setup: { ...setupAt(start, ask, { recentOk: new RecentOk(), ...more }), now: () => clock.at } };
  }

  /** The same setup, with a count of the times the list of member codes was read: once per code looked up (a fingerprint worked out). */
  function countingLookUps(setup: UnlockSetup): { setup: UnlockSetup; lookUps: () => number } {
    let read = 0;
    const counted = { ...setup };
    Object.defineProperty(counted, 'codes', {
      enumerable: true,
      get: () => {
        read++;
        return setup.codes;
      },
    });
    return { setup: counted, lookUps: () => read };
  }

  /** A RecentPortalOk that keeps nothing and writes down what it was asked. */
  function recording(): { calls: string[]; recentOk: RecentPortalOk } {
    const calls: string[] = [];
    return {
      calls,
      recentOk: {
        has: (code, game, now) => (calls.push(`has ${code} ${game} ${now}`), false),
        add: (code, game, now) => void calls.push(`add ${code} ${game} ${now}`),
        forget: (code) => void calls.push(`forget ${code}`),
      },
    };
  }

  test('a student\'s code the portal said "ok" to is let in again for five minutes - however it is typed - without asking the portal and without looking it up; then the portal is asked again', async () => {
    const { askPortal, asked } = portal('ok');
    const made = withRecentOk(ON_THE_DAY, askPortal);
    const { setup, lookUps } = countingLookUps(made.setup);
    const first = await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup);
    assert.equal(first.status, 200);
    assert.equal(asked.length, 1);
    assert.equal(lookUps(), 1);
    for (const typed of [STUDENT, ' fire 7k2m-9qxd ', '7K2M9QXD', 'fire-7K2M 9qxd']) {
      assert.deepEqual(await handleUnlockRequest(post({ game: 'fire-rescue', code: typed }), setup), first, typed);
    }
    made.clock.at = ON_THE_DAY + RECENT_OK_MS - 1;
    assert.deepEqual(await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup), first);
    assert.equal(asked.length, 1, 'five minutes less a millisecond: the portal was asked once');
    assert.equal(lookUps(), 1, 'and the code was looked up once');
    made.clock.at = ON_THE_DAY + RECENT_OK_MS;
    assert.deepEqual(await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup), first);
    assert.equal(asked.length, 2, 'after five minutes the portal is asked again');
    assert.equal(lookUps(), 2);
    // its new "ok" stands five minutes from then - asking in between did not make the first one last longer
    made.clock.at = ON_THE_DAY + 2 * RECENT_OK_MS - 1;
    await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup);
    assert.equal(asked.length, 2);
    // another code is asked about as always
    await handleUnlockRequest(post({ game: 'fire-rescue', code: 'FIRE-7K2M-9QXE' }), setup);
    assert.deepEqual(asked.at(-1), ['7K2M9QXE', 'fire-rescue']);
  });

  test('the "yes" given from those five minutes is the portal\'s "yes", field for field: with and without "game", before the date and from it, and switched off', async () => {
    for (const at of [BEFORE, ON_THE_DAY, LATER]) {
      for (const more of [{}, { runLockOff: () => true }]) {
        for (const request of [{ code: STUDENT }, { game: 'fire-rescue', code: STUDENT }]) {
          const what = JSON.stringify({ at, off: 'runLockOff' in more, request });
          const { askPortal, asked } = portal('ok');
          const { setup } = withRecentOk(at, askPortal, more);
          const fromPortal = await handleUnlockRequest(post(request), setup);
          const fromMemory = await handleUnlockRequest(post(request), setup);
          assert.equal(asked.length, 1, what);
          assert.equal(fromMemory.status, 200, what);
          assert.deepEqual(fromMemory, fromPortal, what);
          // ... and what a setup that keeps nothing answers to the portal's "ok"
          assert.deepEqual(fromMemory, await handleUnlockRequest(post(request), setupAt(at, portal('ok').askPortal, more)), what);
        }
      }
    }
    // kept after a request that named the game, asked for without one: the answer to a request without "game"
    const { askPortal, asked } = portal('ok');
    const { setup } = withRecentOk(ON_THE_DAY, askPortal);
    await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup);
    const withoutGame = await handleUnlockRequest(post({ code: STUDENT }), setup);
    assert.equal(asked.length, 1);
    assert.ok(!('game' in withoutGame.body));
    assert.deepEqual(withoutGame, await handleUnlockRequest(post({ code: STUDENT }), setupAt(ON_THE_DAY, portal('ok').askPortal)));
  });

  test('such a code comes before the courtesy limit: on a network in the slow lane the student is in at once, and the count and the turn of the network stay as they were', async () => {
    const verdicts = portal((code) => (code === '7K2M9QXD' ? 'ok' : 'unknown'));
    const made = withRecentOk(ON_THE_DAY, verdicts.askPortal);
    const { setup, lookUps } = countingLookUps(made.setup);
    assert.equal((await handleUnlockRequest(post({ code: STUDENT }), setup)).status, 200);
    // the limit of this setup (three wrong codes), and the one turn of the slow lane
    for (const wrong of ['FIRE-CCCC-4444', 'FIRE-CCCC-5555', 'FIRE-CCCC-6666', 'FIRE-CCCC-7777']) {
      assert.equal((await handleUnlockRequest(post({ code: wrong }), setup)).status, 403, wrong);
    }
    assert.equal(triesUsed(setup), 3);
    assert.equal((await handleUnlockRequest(post({ code: 'FIRE-CCCC-8888' }), setup)).status, 429, 'the network waits');
    const [askedBefore, lookedUpBefore] = [verdicts.asked.length, lookUps()];
    for (let i = 0; i < 5; i++) {
      const response = await handleUnlockRequest(post({ code: STUDENT }), setup);
      assert.equal(response.status, 200, `the student, time ${i + 1}`);
      assert.deepEqual(ids(body(response).examples), FOR_MEMBERS);
    }
    assert.equal(verdicts.asked.length, askedBefore, 'no question to the portal');
    assert.equal(lookUps(), lookedUpBefore, 'no fingerprint worked out');
    // the slow lane is as it was: the next wrong code still waits, the count did not move
    const still = await handleUnlockRequest(post({ code: 'FIRE-CCCC-9999' }), setup);
    assert.equal(still.status, 429);
    assert.equal(still.headers['Retry-After'], '1');
    assert.equal(triesUsed(setup), 3);
    // and a code the portal has not said "ok" to waits like any other
    assert.equal((await handleUnlockRequest(post({ code: 'FIRE-7K2M-9QXE' }), setup)).status, 429);
  });

  test('only the portal\'s own "ok" is kept - not "unreachable" even when it lets the code in, not "busy", not a member code, not an advanced code - and "paused" and "unknown" take the code out', async () => {
    const S = `7K2M9QXD fire-rescue`;
    const cases: Array<[PortalAnswer, number, string[]]> = [
      ['ok', ON_THE_DAY, [`has ${S} ${ON_THE_DAY}`, `add ${S} ${ON_THE_DAY}`]],
      ['ok', BEFORE, [`has ${S} ${BEFORE}`, `add ${S} ${BEFORE}`]],
      // (the portal's "paused" or "unknown" is about the code, whatever the game: it goes for every game)
      ['paused', ON_THE_DAY, [`has ${S} ${ON_THE_DAY}`, 'forget 7K2M9QXD']],
      ['paused', BEFORE, [`has ${S} ${BEFORE}`, 'forget 7K2M9QXD']],
      ['unknown', ON_THE_DAY, [`has ${S} ${ON_THE_DAY}`, 'forget 7K2M9QXD']],
      ['unknown', BEFORE, [`has ${S} ${BEFORE}`, 'forget 7K2M9QXD']],
      ['busy', ON_THE_DAY, [`has ${S} ${ON_THE_DAY}`]],
      ['unreachable', ON_THE_DAY, [`has ${S} ${ON_THE_DAY}`]],
      ['unreachable', BEFORE, [`has ${S} ${BEFORE}`]],
    ];
    for (const [verdict, at, expected] of cases) {
      const { calls, recentOk } = recording();
      const response = await handleUnlockRequest(post({ code: STUDENT }), setupAt(at, portal(verdict).askPortal, { recentOk }));
      assert.deepEqual(calls, expected, `${verdict}, ${at === BEFORE ? 'before' : 'from'} the date`);
      if (verdict === 'unreachable' && at === ON_THE_DAY) assert.equal(response.status, 200, 'let in - and still not kept');
    }
    // a member code and an advanced code: looked up in the lists as always, never asked about, never kept
    for (const [code, at, status] of [
      [CODE_A, ON_THE_DAY, 403],
      [CODE_A, BEFORE, 200],
      [CODE_ADVANCED, ON_THE_DAY, 200],
      [CODE_ADVANCED, BEFORE, 200],
    ] as const) {
      const { calls, recentOk } = recording();
      const { askPortal, asked } = portal('ok');
      const response = await handleUnlockRequest(post({ code }), setupAt(at, askPortal, { recentOk }));
      assert.equal(response.status, status, code);
      assert.deepEqual(calls, [`has ${normalizeCode(code)} fire-rescue ${at}`], code);
      assert.deepEqual(asked, []);
    }
    // no code, and what cannot be a code: nothing to look for
    for (const request of [{}, { code: 'hello' }, { code: '' }]) {
      const { calls, recentOk } = recording();
      await handleUnlockRequest(post(request), setupAt(ON_THE_DAY, portal('ok').askPortal, { recentOk }));
      assert.deepEqual(calls, [], JSON.stringify(request));
    }
  });

  test('per game: the portal\'s "ok" for one game opens nothing of another - a request without "game" is about Fire Rescue', async () => {
    const { askPortal, asked } = portal('ok');
    const { setup } = withRecentOk(ON_THE_DAY, askPortal, { games: [...rescueOnly(), FIRE_CHIEF] });
    for (const request of [{ game: 'fire-rescue', code: STUDENT }, { game: 'fire-chief', code: STUDENT }, { game: 'fire-chief', code: STUDENT }, { code: STUDENT }]) {
      assert.equal((await handleUnlockRequest(post(request), setup)).status, 200, JSON.stringify(request));
    }
    assert.deepEqual(asked, [
      ['7K2M9QXD', 'fire-rescue'],
      ['7K2M9QXD', 'fire-chief'],
    ]);
  });

  test('a code the organiser pauses or takes away is refused at the latest five minutes after the portal\'s last "ok" - and let in again once it is back', async () => {
    let verdict: PortalAnswer = 'ok';
    const { askPortal, asked } = portal(() => verdict);
    const { clock, setup } = withRecentOk(ON_THE_DAY, askPortal);
    const send = () => handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup);
    assert.equal((await send()).status, 200);
    verdict = 'paused';
    clock.at = ON_THE_DAY + RECENT_OK_MS - 1;
    assert.equal((await send()).status, 200, 'within the five minutes');
    clock.at = ON_THE_DAY + RECENT_OK_MS;
    assert.deepEqual((await send()).body, { ok: false, reason: 'code-paused' });
    assert.deepEqual((await send()).body, { ok: false, reason: 'code-paused' }, 'asked again: nothing kept');
    verdict = 'unknown';
    assert.deepEqual((await send()).body, { ok: false, reason: 'invalid-code' });
    verdict = 'ok';
    assert.equal((await send()).status, 200);
    assert.equal((await send()).status, 200);
    assert.equal(asked.length, 5);
  });

  test('two questions about one code at the same moment: when the portal says "ok" to the first and "paused" or "unknown" to the second, the code is not kept', async () => {
    for (const last of ['paused', 'unknown'] as const) {
      const waiting: Array<(verdict: PortalAnswer) => void> = [];
      let straightAway: PortalAnswer | null = null;
      const askPortal = (): Promise<PortalAnswer> => (straightAway !== null ? Promise.resolve(straightAway) : new Promise<PortalAnswer>((answer) => void waiting.push(answer)));
      const { setup } = withRecentOk(ON_THE_DAY, askPortal);
      const both = [handleUnlockRequest(post({ code: STUDENT }), setup), handleUnlockRequest(post({ code: STUDENT }), setup)];
      // (each works out its fingerprint first - which one asks first is not known: wait until both have asked)
      for (let i = 0; waiting.length < 2; i++) {
        assert.ok(i < 2000, 'both requests reach the portal');
        await new Promise((resolve) => setTimeout(resolve, 5));
      }
      // the portal's "ok" comes first ...
      waiting[0]('ok');
      assert.equal((await Promise.race(both)).status, 200);
      // ... then its other answer
      waiting[1](last);
      assert.deepEqual((await Promise.all(both)).map((response) => response.status).sort(), [200, 403]);
      // the portal still says so: the code is asked about again, not let in from memory
      straightAway = last;
      const third = await handleUnlockRequest(post({ code: STUDENT }), setup);
      assert.deepEqual(third.body, { ok: false, reason: last === 'paused' ? 'code-paused' : 'invalid-code' }, last);
    }
  });

  // ---- the codes refused a moment ago without counting (UnlockSetup.recentRefusals)

  /** A setup with a clock that can be moved on and a RecentRefusals of its own (as the route has one). */
  function withRecentRefusals(start: number, ask: UnlockSetup['askPortal'], more: Partial<UnlockSetup> = {}): { clock: { at: number }; setup: UnlockSetup } {
    const clock = { at: start };
    return { clock, setup: { ...setupAt(start, ask, { recentRefusals: new RecentRefusals(), ...more }), now: () => clock.at } };
  }

  /** A RecentQuietRefusals that keeps nothing and writes down what it was asked. */
  function recordingRefusals(): { calls: string[]; recentRefusals: RecentQuietRefusals } {
    const calls: string[] = [];
    return {
      calls,
      recentRefusals: {
        get: (characters, now) => (calls.push(`get ${characters} ${now}`), null),
        add: (characters, refusal, now) => void calls.push(`add ${characters} ${refusal} ${now}`),
        forget: (characters) => void calls.push(`forget ${characters}`),
      },
    };
  }

  test('a code the portal said "paused" to, and a member code from the date, get the same "no" again for a minute - however it is typed, with "game" or without - with no fingerprint, no question and no try used up; then they are looked at anew', async () => {
    const PAUSED = 'FIRE-7K2M-9QXE';
    for (const [code, reason, questions] of [
      [PAUSED, 'code-paused', 1],
      [CODE_A, 'invalid-code', 0],
    ] as const) {
      const { askPortal, asked } = portal('paused');
      const made = withRecentRefusals(ON_THE_DAY, askPortal);
      const { setup, lookUps } = countingLookUps(made.setup);
      const first = await handleUnlockRequest(post({ game: 'fire-rescue', code }), setup);
      assert.deepEqual(first.body, { ok: false, reason }, code);
      // what a setup that keeps nothing answers, field for field
      assert.deepEqual(first, await handleUnlockRequest(post({ game: 'fire-rescue', code }), setupAt(ON_THE_DAY, portal('paused').askPortal)), code);
      assert.equal(asked.length, questions, code);
      assert.equal(lookUps(), 1, code);
      const characters = normalizeCode(code);
      assert.ok(characters);
      for (const typed of [code, code.toLowerCase(), ` ${code.replace(/-/g, ' ')} `, characters]) {
        for (const request of [{ game: 'fire-rescue', code: typed }, { code: typed }]) {
          assert.deepEqual(await handleUnlockRequest(post(request), setup), first, JSON.stringify(request));
        }
      }
      made.clock.at = ON_THE_DAY + RECENT_REFUSAL_MS - 1;
      assert.deepEqual(await handleUnlockRequest(post({ code }), setup), first);
      assert.equal(asked.length, questions, 'a minute less a millisecond: no new question');
      assert.equal(lookUps(), 1, 'and no new fingerprint');
      assert.equal(triesUsed(setup), 0, 'and no try used up');
      made.clock.at = ON_THE_DAY + RECENT_REFUSAL_MS;
      assert.deepEqual(await handleUnlockRequest(post({ code }), setup), first);
      assert.equal(lookUps(), 2, 'a minute later it is looked at anew: asking in between did not make the "no" last longer');
      assert.equal(asked.length, 2 * questions);
      // its new "no" stands a minute from then
      made.clock.at = ON_THE_DAY + 2 * RECENT_REFUSAL_MS - 1;
      assert.deepEqual(await handleUnlockRequest(post({ code }), setup), first);
      assert.equal(lookUps(), 2);
      assert.equal(triesUsed(setup), 0);
    }
  });

  test('only "paused" and a member code from the date are kept - not "unknown", "busy" or "unreachable", not an advanced code, not a member code before the date - and "ok" and "unknown" take the code out', async () => {
    const S = '7K2M9QXD';
    const cases: Array<[PortalAnswer, number, string[]]> = [
      ['paused', ON_THE_DAY, [`get ${S} ${ON_THE_DAY}`, `add ${S} code-paused ${ON_THE_DAY}`]],
      ['paused', BEFORE, [`get ${S} ${BEFORE}`, `add ${S} code-paused ${BEFORE}`]],
      ['ok', ON_THE_DAY, [`get ${S} ${ON_THE_DAY}`, `forget ${S}`]],
      ['ok', BEFORE, [`get ${S} ${BEFORE}`, `forget ${S}`]],
      ['unknown', ON_THE_DAY, [`get ${S} ${ON_THE_DAY}`, `forget ${S}`]],
      ['busy', ON_THE_DAY, [`get ${S} ${ON_THE_DAY}`]],
      ['unreachable', ON_THE_DAY, [`get ${S} ${ON_THE_DAY}`]],
      ['unreachable', BEFORE, [`get ${S} ${BEFORE}`]],
    ];
    for (const [verdict, at, expected] of cases) {
      const { calls, recentRefusals } = recordingRefusals();
      await handleUnlockRequest(post({ code: STUDENT }), setupAt(at, portal(verdict).askPortal, { recentRefusals }));
      assert.deepEqual(calls, expected, `${verdict}, ${at === BEFORE ? 'before' : 'from'} the date`);
    }
    // the lists: a member code from the date is kept as a wrong code - with the lock switched off too; before the date it opens, and an advanced code always does
    const member = normalizeCode(CODE_A);
    const advanced = normalizeCode(CODE_ADVANCED);
    const lists: Array<[string, number, Partial<UnlockSetup>, string[]]> = [
      [CODE_A, ON_THE_DAY, {}, [`get ${member} ${ON_THE_DAY}`, `add ${member} invalid-code ${ON_THE_DAY}`]],
      [CODE_A, ON_THE_DAY, { runLockOff: () => true }, [`get ${member} ${ON_THE_DAY}`, `add ${member} invalid-code ${ON_THE_DAY}`]],
      [CODE_A, BEFORE, {}, [`get ${member} ${BEFORE}`]],
      [CODE_ADVANCED, ON_THE_DAY, {}, [`get ${advanced} ${ON_THE_DAY}`]],
      [CODE_ADVANCED, BEFORE, {}, [`get ${advanced} ${BEFORE}`]],
    ];
    for (const [code, at, more, expected] of lists) {
      const { calls, recentRefusals } = recordingRefusals();
      const { askPortal, asked } = portal('ok');
      const info = mock.method(console, 'info', () => {});
      await handleUnlockRequest(post({ code }), setupAt(at, askPortal, { recentRefusals, ...more }));
      info.mock.restore();
      assert.deepEqual(calls, expected, `${code}, ${at === BEFORE ? 'before' : 'from'} the date`);
      assert.deepEqual(asked, []);
    }
    // no code, and what cannot be a code: nothing to look for
    for (const request of [{}, { code: 'hello' }, { code: '' }]) {
      const { calls, recentRefusals } = recordingRefusals();
      await handleUnlockRequest(post(request), setupAt(ON_THE_DAY, portal('paused').askPortal, { recentRefusals }));
      assert.deepEqual(calls, [], JSON.stringify(request));
    }
  });

  test('such a "no" comes after the courtesy limit: on a network in the slow lane it waits like any code that is not let in - and when it gets its turn, the turn is given back', async () => {
    const verdicts = portal((code) => (code === '7K2M9QXE' ? 'paused' : 'unknown'));
    const made = withRecentRefusals(ON_THE_DAY, verdicts.askPortal);
    const { setup, lookUps } = countingLookUps(made.setup);
    assert.deepEqual((await handleUnlockRequest(post({ code: 'FIRE-7K2M-9QXE' }), setup)).body, { ok: false, reason: 'code-paused' });
    // the limit of this setup (three wrong codes), and the one turn of the slow lane
    for (const wrong of ['FIRE-CCCC-4444', 'FIRE-CCCC-5555', 'FIRE-CCCC-6666', 'FIRE-CCCC-7777']) {
      assert.equal((await handleUnlockRequest(post({ code: wrong }), setup)).status, 403, wrong);
    }
    assert.equal(triesUsed(setup), 3);
    // the network waits - the paused code too: a "no" does not go ahead of the limit
    const waits = await handleUnlockRequest(post({ code: 'FIRE-7K2M-9QXE' }), setup);
    assert.equal(waits.status, 429);
    assert.equal(waits.headers['Retry-After'], '1');
    // a second later, the turn of the slow lane: the same "no", with no question and no fingerprint ...
    made.clock.at = ON_THE_DAY + 1_000;
    const [askedBefore, lookedUpBefore] = [verdicts.asked.length, lookUps()];
    assert.deepEqual((await handleUnlockRequest(post({ code: 'FIRE-7K2M-9QXE' }), setup)).body, { ok: false, reason: 'code-paused' });
    assert.equal(verdicts.asked.length, askedBefore);
    assert.equal(lookUps(), lookedUpBefore);
    // ... and the turn is given back: the next code of the network still has it
    assert.equal((await handleUnlockRequest(post({ code: 'FIRE-CCCC-8888' }), setup)).status, 403);
    assert.equal((await handleUnlockRequest(post({ code: 'FIRE-CCCC-9999' }), setup)).status, 429, 'and that one took it');
    assert.equal(triesUsed(setup), 3);
  });

  test('from the date: once its first "no" is in, a code that never counts, sent again and again from many networks at once, is answered from memory - one fingerprint and at most one question a minute - and a student of yet another network is in at once', async () => {
    const PAUSED = 'FIRE-7K2M-9QXE';
    for (const flood of [CODE_A, PAUSED]) {
      const { askPortal, asked } = portal((code) => (code === '7K2M9QXD' ? 'ok' : 'paused'));
      const limiter = new AttemptLimiter(100, 60_000);
      const made = withRecentRefusals(ON_THE_DAY, askPortal, { limiter, fingerprints: new FingerprintCap(2, 4) });
      const { setup, lookUps } = countingLookUps(made.setup);
      assert.equal((await handleUnlockRequest(post({ game: 'fire-rescue', code: flood }, '198.51.100.1'), setup)).status, 403, flood);
      // fifty more of the flood in the same instant, from fifty networks - and a student of another one
      const flooding = Array.from({ length: 50 }, (_, i) => handleUnlockRequest(post({ game: 'fire-rescue', code: flood }, `198.51.100.${i + 2}`), setup));
      const student = handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }, '203.0.113.9'), setup);
      assert.deepEqual(
        (await Promise.all(flooding)).map((response) => response.status),
        Array.from({ length: 50 }, () => 403),
        flood,
      );
      assert.equal((await student).status, 200, flood);
      assert.equal(lookUps(), 2, 'two fingerprints: the first of the flood, and the student\'s');
      assert.equal(asked.length, flood === PAUSED ? 2 : 1, 'a question about the first of the flood (when it is paused) and one about the student');
      assert.equal((limiter as unknown as { clients: Map<string, unknown> }).clients.size, 0, 'no try used up');
    }
  });

  test('a stored "no" runs from its request, not from its answer: a code whose answer took seconds - the portal\'s, or the fingerprint\'s - is looked at anew a minute after its request', async () => {
    // the portal answers "paused" four seconds after it was asked
    const clock = { at: ON_THE_DAY };
    const questions: number[] = [];
    const slowPortal = async (): Promise<PortalAnswer> => {
      questions.push(clock.at);
      clock.at += 4_000;
      return 'paused';
    };
    const paused: UnlockSetup = { ...setupAt(ON_THE_DAY, slowPortal, { recentRefusals: new RecentRefusals() }), now: () => clock.at };
    const sendPaused = () => handleUnlockRequest(post({ game: 'fire-rescue', code: 'FIRE-7K2M-9QXE' }), paused);
    assert.deepEqual((await sendPaused()).body, { ok: false, reason: 'code-paused' });
    assert.equal(clock.at, ON_THE_DAY + 4_000);
    clock.at = ON_THE_DAY + RECENT_REFUSAL_MS - 1;
    assert.deepEqual((await sendPaused()).body, { ok: false, reason: 'code-paused' });
    assert.equal(questions.length, 1, 'within the minute of its request: from memory');
    clock.at = ON_THE_DAY + RECENT_REFUSAL_MS;
    assert.deepEqual((await sendPaused()).body, { ok: false, reason: 'code-paused' });
    assert.equal(questions.length, 2, 'a minute after its request - not a minute after its answer: asked anew');
    // a member code whose fingerprint took three seconds
    clock.at = ON_THE_DAY;
    let lookUps = 0;
    const made = setupAt(ON_THE_DAY, portal('ok').askPortal, { recentRefusals: new RecentRefusals() });
    const member: UnlockSetup = { ...made, now: () => clock.at };
    Object.defineProperty(member, 'codes', {
      enumerable: true,
      get: () => {
        lookUps++;
        clock.at += 3_000;
        return made.codes;
      },
    });
    const sendMember = () => handleUnlockRequest(post({ game: 'fire-rescue', code: CODE_A }), member);
    assert.deepEqual((await sendMember()).body, { ok: false, reason: 'invalid-code' });
    clock.at = ON_THE_DAY + RECENT_REFUSAL_MS - 1;
    await sendMember();
    assert.equal(lookUps, 1, 'within the minute of its request: from memory');
    clock.at = ON_THE_DAY + RECENT_REFUSAL_MS;
    await sendMember();
    assert.equal(lookUps, 2, 'a minute after its request: looked up anew');
  });

  test('the game does not count: a code refused in one game gets the same "no" in another - with no fingerprint and no question', async () => {
    for (const [code, reason] of [
      ['FIRE-7K2M-9QXE', 'code-paused'],
      [CODE_A, 'invalid-code'],
    ] as const) {
      const { askPortal, asked } = portal('paused');
      const made = withRecentRefusals(ON_THE_DAY, askPortal, { games: [...rescueOnly(), FIRE_CHIEF] });
      const { setup, lookUps } = countingLookUps(made.setup);
      assert.deepEqual((await handleUnlockRequest(post({ game: 'fire-rescue', code }), setup)).body, { ok: false, reason }, code);
      const [askedBefore, lookedUpBefore] = [asked.length, lookUps()];
      for (const request of [{ game: 'fire-chief', code }, { code }]) {
        assert.deepEqual((await handleUnlockRequest(post(request), setup)).body, { ok: false, reason }, JSON.stringify(request));
      }
      assert.equal(asked.length, askedBefore, code);
      assert.equal(lookUps(), lookedUpBefore, code);
    }
  });

  /**
   * A pretend portal that keeps its answers until told to give them, so that the questions on their
   * way can be counted: `verdictOf` says what it answers to each code (its 8 characters). Once the
   * test `t` is over - passed or failed - it answers every question, then and from then on: nothing
   * the code under test does can wait for it for ever and keep the test file from ending.
   */
  function heldPortal(t: TestContext, verdictOf: (code: string) => PortalAnswer) {
    const onTheWay: Array<() => void> = [];
    const asked: string[] = [];
    let holding = true;
    const askPortal = (code: string): Promise<PortalAnswer> =>
      new Promise((answer) => {
        asked.push(code);
        if (holding) onTheWay.push(() => answer(verdictOf(code)));
        else answer(verdictOf(code));
      });
    const answerAll = () => {
      for (const answer of onTheWay.splice(0)) answer();
    };
    t.after(() => {
      holding = false;
      answerAll();
    });
    /** Wait until `done` (each fingerprint is worked out for real: a busy machine may take seconds). */
    const until = async (done: () => boolean) => {
      for (let i = 0; i < 1500 && !done(); i++) await new Promise((wake) => setTimeout(wake, 10));
      assert.ok(done(), 'still waiting');
    };
    /**
     * The answer to a request that must not reach this portal. One that is asked about after all
     * fails the test at once - and one with no answer after the time `until` gives fails too -
     * rather than leave the test waiting for an answer that never comes.
     */
    const answeredWithoutAsking = async <T>(send: () => Promise<T>, what: string): Promise<T> => {
      const askedBefore = asked.length;
      let answered = false;
      const answer = send().finally(() => {
        answered = true;
      });
      for (let i = 0; i < 1500 && !answered; i++) {
        assert.equal(asked.length, askedBefore, `${what}: asked about after all`);
        await new Promise((wake) => setTimeout(wake, 10));
      }
      assert.ok(answered, `${what}: still waiting`);
      assert.equal(asked.length, askedBefore, `${what}: asked about after all`);
      return answer;
    };
    return { askPortal, asked, onTheWay, answerAll, until, answeredWithoutAsking };
  }

  /** A made-up paused code, one for each number from 0 to 29 (on neither list). */
  const pausedCode = (i: number) => `FIRE-7K2M-9Q${CODE_ALPHABET[i]}${CODE_ALPHABET[i + 1]}`;

  /** What a PortalShare holds (for the tests only): the network -> its questions on their way. */
  const asking = (share: PortalShare): Map<string, number> => (share as unknown as { asking: Map<string, number> }).asking;

  test('a network has 5 places for its questions to the portal, and up to 15 while 5 of the 20 stay free (PortalShare, as the route has it): over that a code of it - many different paused codes, one after the other, in any game - is asked to wait a moment, not asked about, its try given back; a student of another network is asked about at once', async (t) => {
    const { askPortal, asked, onTheWay, answerAll, until, answeredWithoutAsking } = heldPortal(t, (code) => (code === '7K2M9QXD' ? 'ok' : 'paused'));
    const share = new PortalShare(PORTAL_PLACES);
    // (a courtesy limit of 100 tries: sixteen codes on their way at once are no more than it allows)
    const setup = setupAt(ON_THE_DAY, askPortal, { portalShare: share, recentRefusals: new RecentRefusals(), limiter: new AttemptLimiter(100, 60_000), games: [...rescueOnly(), FIRE_CHIEF] });
    const first = Array.from({ length: 15 }, (_, i) => handleUnlockRequest(post({ game: i % 2 ? 'fire-chief' : 'fire-rescue', code: pausedCode(i) }), setup));
    await until(() => onTheWay.length === 15);
    const triesBefore = triesUsed(setup);
    for (const game of ['fire-rescue', 'fire-chief']) {
      const over = await answeredWithoutAsking(() => handleUnlockRequest(post({ game, code: pausedCode(15) }), setup), `the sixteenth code, in ${game}`);
      assert.equal(over.status, 429, game);
      assert.deepEqual(over.body, { ok: false, reason: 'too-many-attempts' });
      assert.equal(over.headers['Retry-After'], '2');
    }
    assert.equal(asked.length, 15, 'the sixteenth code is not asked about, in either game');
    assert.equal(triesUsed(setup), triesBefore, 'its try is given back');
    // a student of another network: asked about at once
    const student = handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }, '198.51.100.20'), setup);
    await until(() => onTheWay.length === 16);
    answerAll();
    for (const answer of await Promise.all(first)) assert.deepEqual(answer.body, { ok: false, reason: 'code-paused' });
    assert.equal((await student).status, 200);
    // the answers are in: the network has its places again
    const again = handleUnlockRequest(post({ game: 'fire-chief', code: pausedCode(15) }), setup);
    await until(() => onTheWay.length === 1);
    answerAll();
    assert.deepEqual((await again).body, { ok: false, reason: 'code-paused' });
    assert.equal(asked.length, 17);
    assert.equal(asking(share).size, 0, 'nothing on its way: nothing kept');
  });

  test('a network\'s places count in every game: with 15 questions on their way - its own 5 in one game, and 10 of another network - its next code, in another game, is asked to wait a moment, and so is the other network\'s', async (t) => {
    const { askPortal, asked, onTheWay, answerAll, until, answeredWithoutAsking } = heldPortal(t, () => 'paused');
    const share = new PortalShare(PORTAL_PLACES);
    const setup = setupAt(ON_THE_DAY, askPortal, { portalShare: share, recentRefusals: new RecentRefusals(), limiter: new AttemptLimiter(100, 60_000), games: [...rescueOnly(), FIRE_CHIEF] });
    const mine = Array.from({ length: 5 }, (_, i) => handleUnlockRequest(post({ game: 'fire-rescue', code: pausedCode(i) }), setup));
    await until(() => onTheWay.length === 5);
    const theirs = Array.from({ length: 10 }, (_, i) => handleUnlockRequest(post({ game: 'fire-rescue', code: pausedCode(i + 5) }, '198.51.100.30'), setup));
    await until(() => onTheWay.length === 15);
    const over = await answeredWithoutAsking(() => handleUnlockRequest(post({ game: 'fire-chief', code: pausedCode(15) }), setup), 'its next code');
    assert.equal(over.status, 429, 'its own 5 are on their way, and 15 in all: in another game too');
    assert.equal(over.headers['Retry-After'], '2');
    const theirsOver = await answeredWithoutAsking(() => handleUnlockRequest(post({ game: 'fire-chief', code: pausedCode(16) }, '198.51.100.30'), setup), 'the other network\'s next code');
    assert.equal(theirsOver.status, 429, 'the other network: over its own 5, with 15 on their way');
    assert.equal(asked.length, 15);
    answerAll();
    for (const answer of await Promise.all([...mine, ...theirs])) assert.deepEqual(answer.body, { ok: false, reason: 'code-paused' });
    assert.equal(asking(share).size, 0);
  });

  test('the place in the share is given back whatever the portal answers - "busy", "unknown", "paused", "unreachable", "ok" - or when the question ends in an error', async () => {
    const verdicts: PortalAnswer[] = ['busy', 'unknown', 'paused', 'unreachable', 'ok'];
    const codes = verdicts.map((_, i) => pausedCode(i));
    // (and "ok" to a student's code)
    const { askPortal, asked } = portal((code) => verdicts[codes.findIndex((typed) => normalizeCode(typed) === code)] ?? 'ok');
    // (one place for each network, and none to take over it)
    const share = new PortalShare(1, 1, 1);
    const setup = setupAt(ON_THE_DAY, askPortal, { portalShare: share });
    const statuses: number[] = [];
    for (const code of codes) statuses.push((await handleUnlockRequest(post({ game: 'fire-rescue', code }), setup)).status);
    assert.deepEqual(statuses, [429, 403, 403, 200, 200]);
    assert.equal(asked.length, 5, 'each code was asked about: the place came back after every answer');
    assert.equal(asking(share).size, 0);
    // an error
    const failing: UnlockSetup = {
      ...setup,
      askPortal: async () => {
        throw new Error('the pretend portal broke');
      },
    };
    await assert.rejects(handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), failing), /the pretend portal broke/);
    assert.equal((await handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup)).status, 200);
    assert.equal(asked.length, 6, 'the network had its place back');
  });

  test('requests whose address is not known share the places of one network', async (t) => {
    const { askPortal, asked, onTheWay, answerAll, until, answeredWithoutAsking } = heldPortal(t, (code) => (code === '7K2M9QXD' ? 'ok' : 'paused'));
    const share = new PortalShare(1, 1, 1);
    const setup = setupAt(ON_THE_DAY, askPortal, { portalShare: share, recentRefusals: new RecentRefusals() });
    const first = handleUnlockRequest(post({ game: 'fire-rescue', code: pausedCode(0) }, null), setup);
    await until(() => onTheWay.length === 1);
    const second = await answeredWithoutAsking(() => handleUnlockRequest(post({ game: 'fire-rescue', code: pausedCode(1) }, null), setup), 'a second code with no known address');
    assert.equal(second.status, 429, 'a second code with no known address, while the first is on its way');
    assert.equal(asked.length, 1);
    const known = handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }, '198.51.100.20'), setup);
    await until(() => onTheWay.length === 2);
    answerAll();
    assert.deepEqual((await first).body, { ok: false, reason: 'code-paused' });
    assert.equal((await known).status, 200, 'a known address has its own place');
    assert.equal(asking(share).size, 0);
  });

  test('with both memories, as the route has them: a paused code is let in again at most a minute after the portal says "ok" again (its fee paid)', async () => {
    let verdict: PortalAnswer = 'paused';
    const { askPortal, asked } = portal(() => verdict);
    const clock = { at: ON_THE_DAY };
    const setup: UnlockSetup = { ...setupAt(ON_THE_DAY, askPortal, { recentOk: new RecentOk(), recentRefusals: new RecentRefusals() }), now: () => clock.at };
    const send = () => handleUnlockRequest(post({ game: 'fire-rescue', code: STUDENT }), setup);
    assert.deepEqual((await send()).body, { ok: false, reason: 'code-paused' });
    verdict = 'ok';
    clock.at = ON_THE_DAY + RECENT_REFUSAL_MS - 1;
    assert.deepEqual((await send()).body, { ok: false, reason: 'code-paused' }, 'within the minute: the "no" of a moment ago');
    assert.equal(asked.length, 1);
    clock.at = ON_THE_DAY + RECENT_REFUSAL_MS;
    assert.equal((await send()).status, 200, 'a minute later: asked again, and in');
    assert.equal((await send()).status, 200, 'and from then on from the "ok" of a moment ago');
    assert.equal(asked.length, 2);
    // paused again: refused at the latest five minutes after that "ok" - and for a minute from that "no"
    verdict = 'paused';
    clock.at = ON_THE_DAY + RECENT_REFUSAL_MS + RECENT_OK_MS;
    assert.deepEqual((await send()).body, { ok: false, reason: 'code-paused' });
    assert.deepEqual((await send()).body, { ok: false, reason: 'code-paused' });
    assert.equal(asked.length, 3);
  });
});

// =============================================================================================
// The script that makes new codes
// =============================================================================================

type ListKind = 'member' | 'advanced';

/** The lines of one list of a list file that count (not the cancelled ones). */
function entriesOf(listText: string, kind: ListKind = 'member'): CodeEntry[] {
  const info = readListFile(listText, kind);
  assert.ok(info, `the file has a list of ${kind} codes`);
  const entries: CodeEntry[] = [];
  for (const line of listText.slice(info.listFrom, info.listTo).split('\n')) {
    // (a line of the advanced list ends with its number as the CSV file writes it)
    const match = kind === 'member' ? /^ {2}\{ no: (\d+), fingerprint: '([0-9a-f]{64})' \},$/.exec(line) : /^ {2}\{ no: (\d+), fingerprint: '([0-9a-f]{64})' \}, \/\/ A(\d+)$/.exec(line);
    if (!match) continue;
    if (kind === 'advanced') assert.equal(match[3], match[1], 'the number at the end of the line is the number of the line');
    entries.push({ no: Number(match[1]), fingerprint: match[2] });
  }
  return entries;
}

/** The lines of one list exactly as they stand in the file. */
function linesOf(listText: string, kind: ListKind): string {
  const info = readListFile(listText, kind);
  assert.ok(info);
  return listText.slice(info.listFrom, info.listTo);
}

/** The rows of a CSV file written by the script. `label` is the number as it is written ("12", "A12"), `no` the number in it. */
function rowsOf(csv: string): Array<{ no: number; label: string; code: string; givenTo: string }> {
  const [header, ...lines] = csv.split('\r\n').filter((line) => line !== '');
  assert.equal(header, 'No,Code,Given to');
  return lines.map((line) => {
    const [label, code, givenTo] = line.split(',');
    return { no: Number(label.replace(/^A/, '')), label, code, givenTo };
  });
}

/** Everything in a list file except the lines of the two lists and the two next numbers. */
function restOf(listText: string): string {
  return emptyListFile(emptyListFile(listText, 'member'), 'advanced');
}

/** The ids on one of the two lists of examples of a list file, read from its text (a line that is cancelled with "//" does not count). */
function exampleListOf(listText: string, name: 'examplesOpenToEveryone' | 'examplesForAdvancedCodesOnly'): string[] {
  const list = new RegExp(`^export const ${name}: string\\[\\] = \\[\\n([\\s\\S]*?)\\n\\];`, 'm').exec(listText);
  assert.ok(list, `the file has the list "${name}"`);
  return [...list[1].matchAll(/^[ \t]*'([^']*)',/gm)].map((line) => line[1]);
}

/** A list file with nothing between the brackets of its two lists of examples: what is left is the explanations (and the codes). */
function withoutExampleLists(listText: string): string {
  return listText.replace(/^(export const examples(?:OpenToEveryone|ForAdvancedCodesOnly): string\[\] = \[)\n[\s\S]*?\n\];/gm, '$1];');
}

describe('scripts/generate-simulator-codes.mjs', () => {
  let folder: string;
  let list: string;
  const printed: string[] = [];
  const print = (line: string): void => {
    printed.push(line);
  };
  const run = (...args: string[]): Promise<void> => generateCodes(['--list', list, ...args], print);

  before(() => {
    folder = mkdtempSync(path.join(tmpdir(), 'makex-codes-test-'));
    list = path.join(folder, 'simulator-codes.ts');
  });
  after(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  test('new codes: a CSV file with No, Code, Given to - and fingerprints that are the server\'s', async () => {
    const csv = path.join(folder, 'first.csv');
    await run('--count', '3', '--out', csv);

    const rows = rowsOf(readFileSync(csv, 'utf8'));
    assert.deepEqual(
      rows.map((row) => row.no),
      [1, 2, 3],
    );
    for (const row of rows) {
      assert.match(row.code, /^FIRE-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/);
      assert.equal(row.givenTo, '');
    }
    assert.equal(new Set(rows.map((row) => row.code)).size, 3);
    assert.deepEqual(
      rows.map((row) => row.label),
      ['1', '2', '3'],
      'member codes are numbered with plain numbers',
    );
    assert.match(printed.join('\n'), /Making 3 member codes/);
    assert.match(printed.join('\n'), /Done: 3 new member codes, numbers 1 to 3\./);
    assert.doesNotMatch(printed.join('\n'), /new advanced code/);

    const listText = readFileSync(list, 'utf8');
    const entries = entriesOf(listText);
    assert.deepEqual(
      entries.map((entry) => entry.no),
      [1, 2, 3],
    );
    // the fingerprint the script wrote for a code is the one the server works out for it
    for (const row of rows) {
      const characters = normalizeCode(row.code);
      assert.ok(characters);
      assert.equal(entries[row.no - 1].fingerprint, await fingerprintOf(characters), `code number ${row.no}`);
    }
    // ... so the server accepts every new code, and only those
    const setup: UnlockSetup = { codes: entries, advancedCodes: [], games: rescueOnly(), openToEveryone: [], advancedOnly: [] };
    for (const row of rows) {
      const response = await handleUnlockRequest(post({ code: row.code }), setup);
      assert.ok(response.status === 200 && response.body.ok && response.body.member, row.code);
    }
    assert.equal((await handleUnlockRequest(post({ code: CODE_NOT_LISTED }), setup)).status, 403);

    // no code in the list file, none on the screen
    for (const row of rows) {
      assert.ok(!listText.includes(row.code) && !listText.includes(normalizeCode(row.code) as string), 'the list holds no code');
      assert.ok(!printed.join('\n').includes(row.code) && !printed.join('\n').includes(row.code.slice(5)), 'no code was printed');
    }
    assert.equal(readListFile(listText)?.nextNumber, 4);
    assert.equal(listText.replace(/^  \{ no: .*\n/gm, '').replace('= 4;', '= 1;'), freshListFile(), 'a new file is the template plus the lines');
  });

  test('more codes are added at the end, numbered on - also after a line was cancelled or deleted', async () => {
    // cancel number 2 with two slashes, delete number 3
    const edited = readFileSync(list, 'utf8')
      .replace(/^  (\{ no: 2, .*)$/m, '  // $1')
      .replace(/^  \{ no: 3, .*\n/m, '');
    writeFileSync(list, edited);
    assert.deepEqual(
      entriesOf(edited).map((entry) => entry.no),
      [1],
    );
    const before = readFileSync(list, 'utf8');

    const csv = path.join(folder, 'second.csv');
    await run('--count', '2', '--out', csv);
    const rows = rowsOf(readFileSync(csv, 'utf8'));
    assert.deepEqual(
      rows.map((row) => row.no),
      [4, 5],
      'number 3 is not given out a second time',
    );
    const listText = readFileSync(list, 'utf8');
    assert.deepEqual(
      entriesOf(listText).map((entry) => entry.no),
      [1, 4, 5],
    );
    assert.ok(listText.includes('  // { no: 2, fingerprint:'), 'the cancelled line is still there, still cancelled');
    assert.equal(readListFile(listText)?.nextNumber, 6);
    assert.equal(restOf(listText), restOf(before), 'nothing but the list and the next number changed');
    // the first CSV file was not touched
    assert.equal(rowsOf(readFileSync(path.join(folder, 'first.csv'), 'utf8')).length, 3);
  });

  test('"examplesOpenToEveryone" is never touched: not when codes are added, not with --replace', async () => {
    // (the owner's own edit of list 1: only two examples open, one of them with a remark)
    const opened = readFileSync(list, 'utf8').replace(
      /export const examplesOpenToEveryone: string\[\] = \[\n[\s\S]*?\n\];/,
      "export const examplesOpenToEveryone: string[] = [\n  'hello',\n  'line-follow', // for the open day\n];",
    );
    assert.ok(opened.includes("'line-follow', // for the open day"));
    assert.ok(!opened.includes("'gripper-demo',\n  // Fire Chief: the three starter examples"), 'the list of the template was replaced');
    writeFileSync(list, opened);
    const untouched = (textNow: string): void => {
      assert.ok(textNow.includes("export const examplesOpenToEveryone: string[] = [\n  'hello',\n  'line-follow', // for the open day\n];"));
      assert.equal(restOf(textNow), restOf(opened));
    };

    await run('--count', '1', '--out', path.join(folder, 'third.csv'));
    untouched(readFileSync(list, 'utf8'));
    assert.deepEqual(
      entriesOf(readFileSync(list, 'utf8')).map((entry) => entry.no),
      [1, 4, 5, 6],
    );

    const oldCodes = [...rowsOf(readFileSync(path.join(folder, 'first.csv'), 'utf8')), ...rowsOf(readFileSync(path.join(folder, 'second.csv'), 'utf8'))];
    await run('--count', '2', '--replace', '--out', path.join(folder, 'fourth.csv'));
    const replaced = readFileSync(list, 'utf8');
    untouched(replaced);
    const entries = entriesOf(replaced);
    assert.deepEqual(
      entries.map((entry) => entry.no),
      [1, 2],
      '--replace starts again at number 1',
    );
    assert.ok(!replaced.includes('// { no: 2, fingerprint:'), 'the cancelled line is gone too');
    assert.equal(readListFile(replaced)?.nextNumber, 3);
    // the codes handed out before no longer work, the new ones do
    for (const row of oldCodes) assert.equal(await isMemberCode(row.code, entries), false, `old code number ${row.no}`);
    for (const row of rowsOf(readFileSync(path.join(folder, 'fourth.csv'), 'utf8'))) assert.equal(await isMemberCode(row.code, entries), true);
  });

  test('it refuses to write the codes inside the repository, and then changes nothing', async () => {
    const before = readFileSync(list, 'utf8');
    for (const inside of ['codes.csv', 'content/codes.csv', 'public/downloads/codes.csv', 'scripts/../codes.csv']) {
      const target = path.join(REPO_ROOT, inside);
      assert.ok(!existsSync(target), `${inside} must not exist before this test`);
      await assert.rejects(run('--count', '1', '--out', target), /inside the website's folder/, inside);
      assert.ok(!existsSync(target), `${inside} was not written`);
    }
    assert.equal(readFileSync(list, 'utf8'), before);
  });

  test('a link does not get the codes into the repository either: not a linked folder, not a linked file name', async (t) => {
    const before = readFileSync(list, 'utf8');
    // a folder outside the repository that is really a folder of it, and
    // a file name outside it that is really a file (not there yet) inside it
    const linkedFolder = path.join(folder, 'looks-outside');
    const linkedFile = path.join(folder, 'linked.csv');
    try {
      symlinkSync(path.join(REPO_ROOT, 'content'), linkedFolder, 'dir');
      symlinkSync(path.join(REPO_ROOT, 'content', 'linked-codes.csv'), linkedFile, 'file');
    } catch {
      t.skip('this computer does not let a program make links');
      return;
    }
    await assert.rejects(run('--count', '1', '--out', path.join(linkedFolder, 'codes.csv')), /inside the website's folder/);
    assert.ok(!existsSync(path.join(REPO_ROOT, 'content', 'codes.csv')));
    await assert.rejects(run('--count', '1', '--out', linkedFile), /already exists/);
    assert.ok(!existsSync(path.join(REPO_ROOT, 'content', 'linked-codes.csv')));
    assert.equal(readFileSync(list, 'utf8'), before);
  });

  test('it never overwrites a CSV file, needs a count and a place, and says no to nonsense', async () => {
    const before = readFileSync(list, 'utf8');
    const firstCsv = readFileSync(path.join(folder, 'first.csv'), 'utf8');
    await assert.rejects(run('--count', '1', '--out', path.join(folder, 'first.csv')), /already exists/);
    assert.equal(readFileSync(path.join(folder, 'first.csv'), 'utf8'), firstCsv);
    await assert.rejects(run('--count', '1'), /how many codes and where/);
    await assert.rejects(run('--out', path.join(folder, 'x.csv')), /how many codes and where/);
    for (const count of ['0', '-1', '1.5', 'many', '5001']) {
      await assert.rejects(run('--count', count, '--out', path.join(folder, 'x.csv')), /whole number/, count);
    }
    await assert.rejects(run('--count', '1', '--out', path.join(folder, 'no-such-folder', 'x.csv')), /does not exist/);
    await assert.rejects(run('--count', '1', '--out', path.join(folder, 'x.csv'), '--everything'), /not an option/);
    assert.ok(!existsSync(path.join(folder, 'x.csv')));
    assert.equal(readFileSync(list, 'utf8'), before);
  });

  test('a list file it cannot read is left alone', async () => {
    const broken = path.join(folder, 'broken.ts');
    writeFileSync(broken, 'export const simulatorCodes = [];\n');
    for (const extra of [[], ['--replace']]) {
      await assert.rejects(generateCodes(['--list', broken, '--count', '1', '--out', path.join(folder, 'y.csv'), ...extra], print), /does not look like the list/);
    }
    assert.equal(readFileSync(broken, 'utf8'), 'export const simulatorCodes = [];\n');
    assert.ok(!existsSync(path.join(folder, 'y.csv')));
  });

  test('the codes are shown on the screen only when asked with --print-codes', async () => {
    printed.length = 0;
    await run('--count', '2', '--out', path.join(folder, 'quiet.csv'));
    const quiet = rowsOf(readFileSync(path.join(folder, 'quiet.csv'), 'utf8'));
    assert.ok(!/FIRE-[2-9A-Z]{4}-[2-9A-Z]{4}/.test(printed.join('\n')), 'nothing that looks like a code');
    for (const row of quiet) assert.ok(!printed.join('\n').includes(row.code.slice(5)));

    printed.length = 0;
    await run('--count', '2', '--print-codes', '--out', path.join(folder, 'loud.csv'));
    for (const row of rowsOf(readFileSync(path.join(folder, 'loud.csv'), 'utf8'))) assert.ok(printed.join('\n').includes(row.code));
  });

  test('the helpers change the list and nothing else', () => {
    const fresh = freshListFile();
    assert.deepEqual(readListFile(fresh)?.active, 0);
    assert.equal(readListFile(fresh)?.nextNumber, 1);
    // a new file opens the starter examples of every game to everyone ...
    assert.deepEqual(exampleListOf(fresh, 'examplesOpenToEveryone'), [
      'hello',
      'line-follow',
      'gripper-demo',
      'chief-first-wall',
      'chief-count-lines',
      'chief-flame-fan',
      'sort-leave-start',
      'sort-white-line',
      'sort-cube-colour',
      'locker-to-station',
      'locker-follow-line',
      'locker-read-card',
      'cadet-three-forward',
      'cadet-there-and-back',
      'cadet-turn-around',
      'fighter-first-grab',
      'fighter-line-to-t',
      'fighter-yellow-x',
      'fete-leave-start',
      'fete-white-line',
      'fete-cube-colour',
      'logi-ligne-croix',
      'logi-cube-dessus',
      'logi-un-cube-e8',
      'drone-first-hop',
      'drone-hop-helipad',
      'drone-window-one',
    ]);
    // ... and keeps the advanced examples of every game for advanced codes: starting over never shows them to everybody
    assert.deepEqual(exampleListOf(fresh, 'examplesForAdvancedCodesOnly'), [
      'smart-bucket',
      'full-mission',
      'chief-full-mission',
      'sort-all-cubes',
      'locker-whole-mission',
      'cadet-all-four',
      'fighter-whole-mission',
      'fete-all-cubes',
      'logi-toute-mission',
      'drone-every-window',
    ]);
    assert.deepEqual(readListFile(fresh, 'advanced')?.active, 0);
    assert.equal(readListFile(fresh, 'advanced')?.nextNumber, 1);
    for (const game of ALL_GAMES) for (const { id } of game.examples) assert.ok(fresh.includes(`'${id}'`), `the explanation lists '${id}'`);
    const fingerprint = 'ab'.repeat(32);
    const added = addToListFile(fresh, [{ no: 1, fingerprint }]);
    assert.deepEqual(entriesOf(added), [{ no: 1, fingerprint }]);
    assert.deepEqual(entriesOf(added, 'advanced'), [], 'the other list is not touched');
    assert.equal(emptyListFile(added), fresh);
    assert.equal(readListFile('nothing of the kind'), null);
    // the same for the advanced list, whose lines end with "// A<number>"
    const other = 'cd'.repeat(32);
    const both = addToListFile(added, [{ no: 7, fingerprint: other }], 'advanced');
    assert.ok(both.includes(`  { no: 7, fingerprint: '${other}' }, // A7\n`));
    assert.deepEqual(entriesOf(both, 'advanced'), [{ no: 7, fingerprint: other }]);
    assert.deepEqual(entriesOf(both), [{ no: 1, fingerprint }], 'the member list is not touched');
    assert.equal(readListFile(both, 'advanced')?.nextNumber, 8);
    assert.equal(readListFile(both, 'member')?.nextNumber, 2);
    assert.equal(emptyListFile(both, 'advanced'), added);
    assert.equal(emptyListFile(emptyListFile(both, 'member'), 'advanced'), fresh);
    assert.equal(readListFile('nothing of the kind', 'advanced'), null);
  });

  // ------------------------------------------------------------------------------------------
  // A list file made anew (the template), and every game of the simulator
  // ------------------------------------------------------------------------------------------

  test('a list file the script makes anew hides, in every game, every example the real file hides - from a visitor and from a member code', async () => {
    // (the script writes a new file from its template when there is none: a list in a place of its own)
    const anew = path.join(folder, 'made-anew.ts');
    assert.ok(!existsSync(anew));
    const csv = path.join(folder, 'made-anew.csv');
    await generateCodes(['--list', anew, '--count', '1', '--out', csv], print);
    const listText = readFileSync(anew, 'utf8');
    const memberCode = rowsOf(readFileSync(csv, 'utf8'))[0].code;
    const openToEveryone = exampleListOf(listText, 'examplesOpenToEveryone');
    const advancedOnly = exampleListOf(listText, 'examplesForAdvancedCodesOnly');
    // the website would be built with this file ...
    assert.deepEqual(mistakesInSetup({ games: ALL_GAMES, advancedOnly }), []);
    const setup: UnlockSetup = { codes: entriesOf(listText), advancedCodes: [], games: ALL_GAMES, openToEveryone, advancedOnly };

    assert.ok(ALL_GAMES.length >= 3, 'every game');
    for (const game of ALL_GAMES) {
      // ... so it must hide what the owner's file hides, and whatever a game calls "advanced"
      const mustBeHidden = game.examples.filter((example) => examplesForAdvancedCodesOnly.includes(example.id) || example.level === 'advanced');
      assert.ok(mustBeHidden.length > 0, `${game.game} has an example that is kept for advanced codes`);
      const mayBeSeen = game.examples.filter((example) => !mustBeHidden.includes(example));
      for (const [who, code] of [
        ['a visitor', null],
        ['a member', memberCode],
      ] as const) {
        const response = await handleUnlockRequest(post(code === null ? { game: game.game } : { game: game.game, code }), setup);
        assert.ok(response.body.ok, `${game.game}, ${who}`);
        assert.deepEqual(
          response.body.cards.map((card) => card.id),
          mayBeSeen.map((example) => example.id),
          `${game.game}, ${who}: the cards`,
        );
        assert.ok(!response.body.levels.some((level) => level.id === 'advanced'), `${game.game}, ${who}: no heading "Advanced"`);
        const answer = JSON.stringify(response);
        for (const example of mustBeHidden) {
          for (const secret of [`"${example.id}"`, example.title, descriptionMark(example)]) {
            assert.ok(!answer.includes(secret), `${game.game}, ${who}: the answer does not hold ${secret}`);
          }
        }
      }
    }
  });

  test('the template for a new list file follows the organiser\'s rule in every game: starter examples open to everyone, advanced examples for advanced codes only', () => {
    const fresh = freshListFile();
    const everyExample = ALL_GAMES.flatMap((game) => game.examples);
    assert.deepEqual(
      exampleListOf(fresh, 'examplesOpenToEveryone'),
      everyExample.filter((example) => example.level === 'starter').map((example) => example.id),
      'list 1 of a new file: the starter examples of every game, and no other',
    );
    assert.deepEqual(
      exampleListOf(fresh, 'examplesForAdvancedCodesOnly'),
      everyExample.filter((example) => example.level === 'advanced').map((example) => example.id),
      'list 2 of a new file: the advanced examples of every game, and no other',
    );
  });

  test('the template explains the two lists of examples in the very words of the real file - so it names every example of every game', () => {
    const real = readFileSync(path.join(REPO_ROOT, 'content', 'simulator-codes.ts'), 'utf8');
    // the real file with its code lines taken out and its two next numbers back at 1 ...
    const realWithoutCodes = emptyListFile(emptyListFile(real, 'member'), 'advanced');
    // ... is the template, letter for letter - but for what stands on the two lists of examples,
    // which the owner may change in the real file (the test before this one holds the template's)
    assert.equal(withoutExampleLists(freshListFile()), withoutExampleLists(realWithoutCodes));
    assert.notEqual(withoutExampleLists(freshListFile()), freshListFile(), 'the comparison did leave the lists out');
    // and no text of the script speaks of one game only any more
    const script = readFileSync(path.join(REPO_ROOT, 'scripts', 'generate-simulator-codes.mjs'), 'utf8');
    assert.ok(!script.includes('the Fire Rescue simulator'), 'the script is about the codes of every game');
    assert.ok(
      !/\bseven ready-made\b|The seven ids|the same seven\b|the same thirteen\b|the same nineteen\b|the same twenty-five\b|the same thirty-one\b|the same thirty-seven\b|the same forty-three\b|the same forty-nine\b/.test(script),
      'not "seven", "thirteen", "nineteen", "twenty-five", "thirty-one", "thirty-seven", "forty-three" or "forty-nine" examples: there are fifty-five',
    );
    assert.ok(
      !/\bboth games\b|\ball three games\b|\ball three of its games\b|\bin all three\b|\ball four games\b|\ball four of its games\b|\bin all four\b|\ball five games\b|\ball five of its games\b|\bin all five\b|\ball six games\b|\ball six of its games\b|\bin all six\b|\bALL SIX GAMES\b|\ball seven games\b|\ball seven of its games\b|\bin all seven\b|\bALL SEVEN GAMES\b|\ball eight games\b|\ball eight of its games\b|\bin all eight\b|\bALL EIGHT GAMES\b/.test(script),
      'not "both games", "all three games", "all four games", "all five games", "all six games", "all seven games" or "all eight games": there are nine',
    );
    assert.match(script, /the same fifty-five as above/);
  });

  test('--help says that the codes are for all nine games', async () => {
    const shown: string[] = [];
    await generateCodes(['--help'], (line: string) => shown.push(line));
    assert.match(
      shown.join('\n'),
      /all nine games, Fire Rescue, Fire Chief, Warehouse Sort, Locker Room, Fire Cadet, Fire Fighter, Tri d’entrepôt \(Robot en fête 2027\), Logistique intelligente \(Robot en fête 2027\) and Drone/,
    );
  });

  // ------------------------------------------------------------------------------------------
  // Advanced codes (--advanced)
  // ------------------------------------------------------------------------------------------

  test('--advanced: a CSV file numbered A1, A2, A3, lines in the advanced list only - and the server takes the codes as advanced codes', async () => {
    const before = readFileSync(list, 'utf8');
    printed.length = 0;
    const csv = path.join(folder, 'advanced-first.csv');
    await run('--advanced', '--count', '3', '--out', csv);

    const rows = rowsOf(readFileSync(csv, 'utf8'));
    assert.deepEqual(
      rows.map((row) => row.label),
      ['A1', 'A2', 'A3'],
      'advanced codes are numbered with an A in front',
    );
    for (const row of rows) {
      assert.match(row.code, /^FIRE-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/, 'the same shape as a member code');
      assert.equal(row.givenTo, '');
    }

    // the screen says which kind was made, and shows no code
    const screen = printed.join('\n');
    assert.match(screen, /Making 3 advanced codes/);
    assert.match(screen, /Done: 3 new advanced codes, numbers A1 to A3\./);
    assert.match(screen, /3 advanced codes on the list now/);
    assert.doesNotMatch(screen, /new member code/);
    assert.ok(!/FIRE-[2-9A-Z]{4}-[2-9A-Z]{4}/.test(screen), 'nothing that looks like a code');

    // only the advanced list changed
    const listText = readFileSync(list, 'utf8');
    const advanced = entriesOf(listText, 'advanced');
    assert.deepEqual(
      advanced.map((entry) => entry.no),
      [1, 2, 3],
    );
    assert.equal(readListFile(listText, 'advanced')?.nextNumber, 4);
    assert.equal(linesOf(listText, 'member'), linesOf(before, 'member'), 'not one line of the member list changed');
    assert.equal(readListFile(listText, 'member')?.nextNumber, readListFile(before, 'member')?.nextNumber);
    assert.equal(restOf(listText), restOf(before), 'nothing but the advanced list and its next number changed');
    assert.equal(emptyListFile(listText, 'advanced'), emptyListFile(before, 'advanced'));
    for (const row of rows) assert.ok(!listText.includes(row.code) && !listText.includes(normalizeCode(row.code) as string), 'the list holds no code');

    // the fingerprints are the server's, and the server tells the two kinds apart
    const members = entriesOf(listText, 'member');
    assert.ok(members.length > 0);
    for (const row of rows) {
      assert.equal(advanced[row.no - 1].fingerprint, await fingerprintOf(normalizeCode(row.code) as string), row.label);
      assert.equal(await kindOfCode(row.code, members, advanced), 'advanced', row.label);
    }
    const setup: UnlockSetup = { codes: members, advancedCodes: advanced, games: rescueOnly(), openToEveryone: ['hello'], advancedOnly: ['smart-bucket', 'full-mission'] };
    const opened = await handleUnlockRequest(post({ code: rows[0].code }), setup);
    assert.ok(opened.body.ok && opened.body.member && opened.body.examples.length === 7 && opened.body.cards.length === 7);
    // a member code of the same file opens five, and sees five
    const memberCode = rowsOf(readFileSync(path.join(folder, 'loud.csv'), 'utf8'))[0].code;
    assert.equal(await kindOfCode(memberCode, members, advanced), 'member');
    const member = await handleUnlockRequest(post({ code: memberCode }), setup);
    assert.ok(member.body.ok && member.body.member && member.body.examples.length === 5 && member.body.cards.length === 5);
  });

  test('--advanced: more codes are numbered on, also after a line was cancelled; --print-codes shows them with their A', async () => {
    const edited = readFileSync(list, 'utf8').replace(/^  (\{ no: 2, .* \/\/ A2)$/m, '  // $1');
    assert.ok(edited.includes("  // { no: 2, fingerprint: '"));
    writeFileSync(list, edited);
    assert.deepEqual(
      entriesOf(edited, 'advanced').map((entry) => entry.no),
      [1, 3],
    );

    printed.length = 0;
    const csv = path.join(folder, 'advanced-second.csv');
    await run('--advanced', '--count', '1', '--print-codes', '--out', csv);
    const rows = rowsOf(readFileSync(csv, 'utf8'));
    assert.deepEqual(
      rows.map((row) => row.label),
      ['A4'],
    );
    const listText = readFileSync(list, 'utf8');
    assert.deepEqual(
      entriesOf(listText, 'advanced').map((entry) => entry.no),
      [1, 3, 4],
    );
    assert.ok(/^ {2}\/\/ \{ no: 2, fingerprint: '[0-9a-f]{64}' \}, \/\/ A2$/m.test(listText), 'the cancelled line is still there, still cancelled');
    assert.equal(linesOf(listText, 'member'), linesOf(edited, 'member'));
    assert.match(printed.join('\n'), /Done: 1 new advanced code, number A4\./);
    assert.ok(printed.some((line) => /^ {2}A4 +FIRE-/.test(line) && line.includes(rows[0].code)), 'shown with its number A4');
    // the cancelled code is no code any more, the others are advanced codes
    const first = rowsOf(readFileSync(path.join(folder, 'advanced-first.csv'), 'utf8'));
    const advanced = entriesOf(listText, 'advanced');
    assert.equal(await kindOfCode(first[1].code, entriesOf(listText), advanced), null, 'A2 was cancelled');
    assert.equal(await kindOfCode(first[2].code, entriesOf(listText), advanced), 'advanced');
    assert.equal(await kindOfCode(rows[0].code, entriesOf(listText), advanced), 'advanced');
  });

  test('--replace empties ONLY the list it is aimed at: with --advanced the advanced codes, without it the member codes', async () => {
    const before = readFileSync(list, 'utf8');
    const memberLines = linesOf(before, 'member');
    assert.ok(entriesOf(before).length > 0 && entriesOf(before, 'advanced').length > 0);

    // ---- the advanced list
    printed.length = 0;
    await run('--advanced', '--replace', '--count', '2', '--out', path.join(folder, 'advanced-third.csv'));
    const afterAdvanced = readFileSync(list, 'utf8');
    const rows = rowsOf(readFileSync(path.join(folder, 'advanced-third.csv'), 'utf8'));
    assert.deepEqual(
      rows.map((row) => row.label),
      ['A1', 'A2'],
      'the advanced numbers start again at A1',
    );
    assert.deepEqual(
      entriesOf(afterAdvanced, 'advanced').map((entry) => entry.no),
      [1, 2],
    );
    assert.ok(!afterAdvanced.includes('// { no: 2, fingerprint:'), 'the cancelled advanced line is gone too');
    assert.equal(linesOf(afterAdvanced, 'member'), memberLines, 'not one line of the member list changed');
    assert.equal(readListFile(afterAdvanced, 'member')?.nextNumber, readListFile(before, 'member')?.nextNumber);
    assert.equal(restOf(afterAdvanced), restOf(before));
    assert.match(printed.join('\n'), /The list of advanced codes was started again/);
    const oldAdvanced = [...rowsOf(readFileSync(path.join(folder, 'advanced-first.csv'), 'utf8')), ...rowsOf(readFileSync(path.join(folder, 'advanced-second.csv'), 'utf8'))];
    for (const row of oldAdvanced) assert.equal(await kindOfCode(row.code, entriesOf(afterAdvanced), entriesOf(afterAdvanced, 'advanced')), null, `old advanced code ${row.label}`);
    for (const row of rows) assert.equal(await kindOfCode(row.code, entriesOf(afterAdvanced), entriesOf(afterAdvanced, 'advanced')), 'advanced');

    // ---- the member list
    printed.length = 0;
    const advancedLines = linesOf(afterAdvanced, 'advanced');
    await run('--replace', '--count', '2', '--out', path.join(folder, 'member-again.csv'));
    const afterMember = readFileSync(list, 'utf8');
    assert.deepEqual(
      entriesOf(afterMember).map((entry) => entry.no),
      [1, 2],
    );
    assert.equal(linesOf(afterMember, 'advanced'), advancedLines, 'not one line of the advanced list changed');
    assert.equal(readListFile(afterMember, 'advanced')?.nextNumber, 3);
    assert.equal(restOf(afterMember), restOf(before));
    assert.match(printed.join('\n'), /The list of member codes was started again/);
    for (const row of rows) assert.equal(await kindOfCode(row.code, entriesOf(afterMember), entriesOf(afterMember, 'advanced')), 'advanced', 'the advanced codes still work');
  });

  test('a new code is never one that is on either list already: it is thrown away and drawn again', async () => {
    const onMemberList = 'MEMBER22';
    const onAdvancedList = 'ADVANCE2';
    const fresh = ['FRESH222', 'FRESH333'];
    const taken = new Set([await fingerprintOf(onMemberList), await fingerprintOf(onAdvancedList)]);
    // (the 8 characters of the made-up code of the texts are never handed out either)
    const drawn = [onMemberList, onAdvancedList, normalizeCode(CODE_EXAMPLE) as string, fresh[0], fresh[0], onMemberList, fresh[1]];
    let draws = 0;
    const made = await makeCodes(2, 41, taken, undefined, () => drawn[draws++]);
    assert.deepEqual(
      made.map((code: { code: string }) => code.code),
      fresh.map((characters) => formatCode(characters)),
    );
    assert.deepEqual(
      made.map((code: { no: number }) => code.no),
      [41, 42],
      'the numbers have no gaps',
    );
    assert.equal(draws, drawn.length);

    // ---- the script itself looks at BOTH lists, whichever kind it makes
    const aMemberCode = normalizeCode(rowsOf(readFileSync(path.join(folder, 'member-again.csv'), 'utf8'))[0].code) as string;
    const anAdvancedCode = normalizeCode(rowsOf(readFileSync(path.join(folder, 'advanced-third.csv'), 'utf8'))[0].code) as string;
    const drawing = (characters: string[]) => {
      let next = 0;
      return () => characters[next++];
    };
    const onlyCodeOf = (file: string): string => {
      const rows = rowsOf(readFileSync(path.join(folder, file), 'utf8'));
      assert.equal(rows.length, 1);
      return rows[0].code;
    };
    // an advanced code that would be a member code as well is drawn again ...
    await generateCodes(['--list', list, '--advanced', '--count', '1', '--out', path.join(folder, 'no-double-1.csv')], print, drawing([aMemberCode, anAdvancedCode, 'FRESH444']));
    assert.equal(onlyCodeOf('no-double-1.csv'), 'FIRE-FRES-H444');
    // ... and so is a member code that would be an advanced code as well
    await generateCodes(['--list', list, '--count', '1', '--out', path.join(folder, 'no-double-2.csv')], print, drawing([anAdvancedCode, aMemberCode, 'FRESH555']));
    assert.equal(onlyCodeOf('no-double-2.csv'), 'FIRE-FRES-H555');
    // --replace does not hand out again a code of the list it empties
    await generateCodes(['--list', list, '--advanced', '--replace', '--count', '1', '--out', path.join(folder, 'no-double-3.csv')], print, drawing([anAdvancedCode, aMemberCode, 'FRESH666']));
    assert.equal(onlyCodeOf('no-double-3.csv'), 'FIRE-FRES-H666');

    const listText = readFileSync(list, 'utf8');
    const all = [...entriesOf(listText), ...entriesOf(listText, 'advanced')].map((entry) => entry.fingerprint);
    assert.equal(new Set(all).size, all.length, 'no fingerprint is on both lists of the file');
    assert.equal(await kindOfCode('FIRE-FRES-H555', entriesOf(listText), entriesOf(listText, 'advanced')), 'member');
    assert.equal(await kindOfCode('FIRE-FRES-H666', entriesOf(listText), entriesOf(listText, 'advanced')), 'advanced');
    assert.equal(await kindOfCode('FIRE-FRES-H444', entriesOf(listText), entriesOf(listText, 'advanced')), null, 'A3 went with the list that was started again');
  });

  test('--advanced needs a file with a list of advanced codes; without --advanced an older file with one list still works', async () => {
    // a list file from before there were advanced codes: the member list and its next number only
    const older = path.join(folder, 'older.ts');
    const olderText = "export const examplesOpenToEveryone: string[] = [\n];\n\nexport const simulatorCodes: { no: number; fingerprint: string }[] = [\n];\n\nexport const nextSimulatorCodeNumber = 1;\n";
    writeFileSync(older, olderText);
    await assert.rejects(generateCodes(['--list', older, '--advanced', '--count', '1', '--out', path.join(folder, 'z.csv')], print), /list of advanced codes .* is missing or damaged/s);
    await assert.rejects(generateCodes(['--list', older, '--advanced', '--replace', '--count', '1', '--out', path.join(folder, 'z.csv')], print), /list of advanced codes/);
    assert.equal(readFileSync(older, 'utf8'), olderText, 'nothing was changed');
    assert.ok(!existsSync(path.join(folder, 'z.csv')), 'and no CSV file was written');

    await generateCodes(['--list', older, '--count', '1', '--out', path.join(folder, 'older.csv')], print);
    assert.deepEqual(
      entriesOf(readFileSync(older, 'utf8')).map((entry) => entry.no),
      [1],
    );
  });

  test('advanced codes obey the same safety rules: outside the repository only, and never over an existing file', async () => {
    const before = readFileSync(list, 'utf8');
    const inside = path.join(REPO_ROOT, 'content', 'advanced-codes.csv');
    assert.ok(!existsSync(inside));
    await assert.rejects(run('--advanced', '--count', '1', '--out', inside), /inside the website's folder/);
    assert.ok(!existsSync(inside));
    await assert.rejects(run('--advanced', '--count', '1', '--out', path.join(folder, 'advanced-first.csv')), /already exists/);
    await assert.rejects(run('--advanced', '--count', '1', '--out', path.join(folder, 'first.csv')), /already exists/, 'not over a file of member codes either');
    await assert.rejects(run('--advanced', '--count', '0', '--out', path.join(folder, 'w.csv')), /whole number/);
    await assert.rejects(run('--advanced', '--out', path.join(folder, 'w.csv')), /how many codes and where/);
    assert.ok(!existsSync(path.join(folder, 'w.csv')));
    assert.equal(readFileSync(list, 'utf8'), before);
  });

  // ------------------------------------------------------------------------------------------
  // A list file that was damaged by a slip while editing
  // ------------------------------------------------------------------------------------------

  /** A list file with two member codes and two advanced codes (made-up fingerprints). */
  const twoAndTwo = (): string => {
    const members = addToListFile(freshListFile(), [
      { no: 1, fingerprint: '1a'.repeat(32) },
      { no: 2, fingerprint: '2b'.repeat(32) },
    ]);
    return addToListFile(
      members,
      [
        { no: 1, fingerprint: '3c'.repeat(32) },
        { no: 2, fingerprint: '4d'.repeat(32) },
      ],
      'advanced',
    );
  };
  /** The same file with the line that closes the list of member codes ("];") written differently. */
  const withMemberListClosedBy = (closing: string): string => {
    const good = twoAndTwo();
    const info = readListFile(good, 'member');
    assert.ok(info && good.slice(info.listTo, info.listTo + 3) === '\n];');
    return `${good.slice(0, info.listTo)}${closing}${good.slice(info.listTo + 3)}`;
  };

  test('a list is never read on into the next one: with a damaged "];" a member code cannot end up among the advanced codes', async () => {
    const good = twoAndTwo();
    const advancedLines = linesOf(good, 'advanced');

    // ---- slips after which the file still builds: a blank in front of "];", a lost ";", a remark behind it
    let nth = 0;
    for (const closing of ['\n  ];', '\n]', '\n ] ;', '\n]; // end of the member codes']) {
      const damaged = withMemberListClosedBy(closing);
      const file = path.join(folder, `slip-${++nth}.ts`);
      writeFileSync(file, damaged);
      // the two lists are still two places in the file
      const member = readListFile(damaged, 'member');
      const advanced = readListFile(damaged, 'advanced');
      assert.ok(member && advanced && member.listTo < advanced.listFrom, JSON.stringify(closing));
      assert.equal(member.active, 2, 'the member list holds its two codes, not the advanced ones as well');
      assert.equal(member.fingerprints.size, 2);

      // a new member code goes into the member list ...
      const csv = path.join(folder, `slip-${nth}.csv`);
      await generateCodes(['--list', file, '--count', '1', '--out', csv], print);
      const now = readFileSync(file, 'utf8');
      const code = rowsOf(readFileSync(csv, 'utf8'))[0].code;
      assert.equal(linesOf(now, 'advanced'), advancedLines, `${JSON.stringify(closing)}: not one line of the advanced list changed`);
      assert.equal(readListFile(now, 'advanced')?.active, 2);
      assert.equal(readListFile(now, 'member')?.active, 3);
      assert.ok(linesOf(now, 'member').includes(await fingerprintOf(normalizeCode(code) as string)), 'the new line is in the member list');
      assert.ok(!linesOf(now, 'advanced').includes(await fingerprintOf(normalizeCode(code) as string)));
      // ... and --replace empties the member list only
      await generateCodes(['--list', file, '--replace', '--count', '1', '--out', path.join(folder, `slip-${nth}-again.csv`)], print);
      const replaced = readFileSync(file, 'utf8');
      assert.equal(linesOf(replaced, 'advanced'), advancedLines, `${JSON.stringify(closing)}: --replace left the advanced list alone`);
      assert.equal(readListFile(replaced, 'member')?.active, 1);
      assert.equal(readListFile(replaced, 'advanced')?.nextNumber, 3);
    }

    // ---- slips the script cannot make sense of: it refuses, and writes nothing at all
    const unreadable: Array<[string, string]> = [
      ['the closing line is gone', withMemberListClosedBy('')],
      ['the closing line is a wrong bracket', withMemberListClosedBy('\n}')],
      ['a line that is no code stands in the list', good.replace(/^( {2}\{ no: 2, fingerprint: '2b.*)$/m, '$1\n  somebody@example.com')],
      ['a line of the list lost its quotes', good.replace(`'${'2b'.repeat(32)}'`, `"${'2b'.repeat(32)}"`)],
      ['a line of the list lost its end', good.replace(/^( {2}\{ no: 2, fingerprint: '2b[0-9a-f]+)' \},$/m, '$1')],
      ['two lists of member codes', `${good}\nexport const simulatorCodes: { no: number; fingerprint: string }[] = [\n];\n`],
      ['the list was put on one line', good.replace(/(export const simulatorCodes: .* = \[)\n[^]*?\n\];/, '$1];')],
    ];
    for (const [what, damaged] of unreadable) {
      assert.notEqual(damaged, good, what);
      assert.equal(readListFile(damaged, 'member'), null, what);
      const file = path.join(folder, `unreadable-${++nth}.ts`);
      const csv = path.join(folder, `unreadable-${nth}.csv`);
      for (const extra of [[], ['--replace'], ['--advanced'], ['--advanced', '--replace']]) {
        writeFileSync(file, damaged);
        await assert.rejects(generateCodes(['--list', file, '--count', '1', '--out', csv, ...extra], print), /does not look like the list/, `${what} ${extra.join(' ')}`);
        assert.equal(readFileSync(file, 'utf8'), damaged, `${what}: the file was left alone`);
        assert.ok(!existsSync(csv), `${what}: no CSV file was written`);
      }
    }
  });

  test('a damaged list of advanced codes stops the script too - also when member codes are asked for', async () => {
    const good = twoAndTwo();
    const damagedOnes: Array<[string, string]> = [
      ['a line of the advanced list lost its quotes', good.replace(`'${'4d'.repeat(32)}'`, `"${'4d'.repeat(32)}"`)],
      ['the advanced list lost its closing line', good.replace(/(\/\/ A2)\n\];/, '$1')],
      ['the next advanced number is gone', good.replace(/^export const nextAdvancedSimulatorCodeNumber = \d+;\n/m, '')],
    ];
    let nth = 0;
    for (const [what, damaged] of damagedOnes) {
      assert.notEqual(damaged, good, what);
      assert.equal(readListFile(damaged, 'advanced'), null, what);
      const file = path.join(folder, `advanced-damaged-${++nth}.ts`);
      const csv = path.join(folder, `advanced-damaged-${nth}.csv`);
      for (const extra of [[], ['--replace'], ['--advanced'], ['--advanced', '--replace']]) {
        writeFileSync(file, damaged);
        await assert.rejects(generateCodes(['--list', file, '--count', '1', '--out', csv, ...extra], print), /list of advanced codes .* is missing or damaged/s, `${what} ${extra.join(' ')}`);
        assert.equal(readFileSync(file, 'utf8'), damaged, `${what}: the file was left alone`);
        assert.ok(!existsSync(csv), `${what}: no CSV file was written`);
      }
    }
    // a remark and an empty line between the codes are no damage
    const withRemarks = good.replace(/^( {2}\{ no: 2, fingerprint: '4d.*)$/m, '\n  // for the coaches:\n$1');
    assert.equal(readListFile(withRemarks, 'advanced')?.active, 2);
    assert.equal(readListFile(withRemarks, 'member')?.active, 2);
  });

  test('with the owner\'s real file: neither kind of run changes a letter of the other list, of the lists of examples or of the explanations', async () => {
    const real = readFileSync(path.join(REPO_ROOT, 'content/simulator-codes.ts'), 'utf8');
    const copy = path.join(folder, 'copy-of-the-real-file.ts');
    /** The file cut in three: everything before the list of that kind, the list with its next number, everything after. */
    const cut = (textOf: string, kind: ListKind): [string, string, string] => {
      const name = kind === 'member' ? 'simulatorCodes' : 'advancedSimulatorCodes';
      const next = kind === 'member' ? 'nextSimulatorCodeNumber' : 'nextAdvancedSimulatorCodeNumber';
      const from = textOf.indexOf(`export const ${name}:`);
      const nextAt = textOf.indexOf(`export const ${next} = `);
      const to = textOf.indexOf('\n', nextAt) + 1;
      assert.ok(from > 0 && nextAt > from && to > nextAt);
      return [textOf.slice(0, from), textOf.slice(from, to), textOf.slice(to)];
    };
    const memberPart = cut(real, 'member')[1];
    const advancedPart = cut(real, 'advanced')[1];
    assert.equal((memberPart.match(/^ {2}\{ no: \d+, fingerprint: '[0-9a-f]{64}' \},$/gm) ?? []).length, simulatorCodes.length);

    let nth = 0;
    for (const [args, changed] of [
      [['--advanced'], 'advanced'],
      [['--advanced', '--replace'], 'advanced'],
      [[], 'member'],
      [['--replace'], 'member'],
    ] as const) {
      writeFileSync(copy, real);
      await generateCodes(['--list', copy, '--count', '2', '--out', path.join(folder, `real-${++nth}.csv`), ...args], print);
      const now = readFileSync(copy, 'utf8');
      assert.notEqual(now, real);
      const [before, mine, afterwards] = cut(now, changed);
      const [realBefore, realMine, realAfterwards] = cut(real, changed);
      assert.equal(before, realBefore, `${args.join(' ')}: everything in front of the ${changed} list is as it was`);
      assert.equal(afterwards, realAfterwards, `${args.join(' ')}: everything behind the ${changed} list is as it was`);
      assert.notEqual(mine, realMine);
      // the other list, byte for byte
      if (changed === 'advanced') assert.equal(cut(now, 'member')[1], memberPart, `${args.join(' ')}: all ${simulatorCodes.length} member lines are byte for byte the same`);
      else assert.equal(cut(now, 'advanced')[1], advancedPart, `${args.join(' ')}: the advanced lines are byte for byte the same`);
    }
    // (and the real file itself was never written to)
    assert.equal(readFileSync(path.join(REPO_ROOT, 'content/simulator-codes.ts'), 'utf8'), real);
  });
});
