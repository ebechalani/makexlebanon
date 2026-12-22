/**
 * The browser's side of the Examples window (member-unlock.ts): reading the server's answer and
 * handling a code as it is typed, shown and remembered. The server is a pretend one here; its
 * real answers come from ../members/unlock.ts, so the two are also checked against each other.
 *
 * Every request names the game it is about. Most tests ask about Fire Rescue (RESCUE below);
 * "two games behind one address" asks about both.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { before, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { readCards } from '../fire-cadet/cards';
import { ALL_GAMES, DRONE, FIRE_CADET, FIRE_CHIEF, FIRE_FIGHTER, FIRE_RESCUE, LOCKER_ROOM, LOGISTIQUE_INTELLIGENTE, ROBOT_EN_FETE, WAREHOUSE_SORT } from '../members/all-examples';
import { fingerprintOf } from '../members/code-fingerprint.mjs';
import { normalizeCode } from '../members/code-format.mjs';
import { RUN_LOCK_FROM } from '../members/run-lock-date';
import { GAME_WHEN_NONE_IS_NAMED, handleUnlockRequest, type UnlockSetup } from '../members/unlock';
import { blankProgram } from './program-file';
import {
  acceptedNote,
  acceptedRecently,
  answerIsAbout,
  codeAnswerUse,
  dropsSavedCode,
  followSavedCode,
  deviceDay,
  hiddenCode,
  isAcceptedNote,
  isSavedCode,
  lockPreview,
  noteAfterYes,
  readUnlockAnswer,
  requestUnlock,
  requestUnlockPatiently,
  runGate,
  savedCodeChange,
  savedCodeIn,
  savedCodeNow,
  tidyCode,
  ACCEPTED_DAYS,
  ACCEPTED_KEY,
  CODE_LOOKS_LIKE,
  CODE_PLACEHOLDER,
  EXAMPLES_GAMES,
  GAME_OF_AN_UNNAMED_ANSWER,
  SAVED_CODE_KEY,
  type CodeAnswerUse,
  type CodeAsked,
  type ExamplesSource,
  type SavedCodeChange,
  type UnlockOutcome,
} from './member-unlock';
import { loadJson, removeKey, saveJson, storageKey } from './storage';

const CODE = 'FIRE-AAAA-2222';

/** The seven examples of Fire Rescue, which most of these tests ask for. */
const ALL_EXAMPLES = FIRE_RESCUE.examples;
/** Where the simulator asks, and for which game: a made-up address, Fire Rescue - and the same address, Fire Chief. */
const RESCUE: ExamplesSource = { unlockUrl: '/u', game: 'fire-rescue' };
const CHIEF: ExamplesSource = { unlockUrl: '/u', game: 'fire-chief' };
const SORT: ExamplesSource = { unlockUrl: '/u', game: 'warehouse-sort' };
const LOCKER: ExamplesSource = { unlockUrl: '/u', game: 'locker-room' };
const CADET: ExamplesSource = { unlockUrl: '/u', game: 'fire-cadet' };
const FIGHTER: ExamplesSource = { unlockUrl: '/u', game: 'fire-fighter' };
const FETE: ExamplesSource = { unlockUrl: '/u', game: 'robot-en-fete' };
const LOGI: ExamplesSource = { unlockUrl: '/u', game: 'logistique-intelligente' };
/** (DRONE is the Drone's examples on the server, ../members/all-examples.ts) */
const DRONE_SOURCE: ExamplesSource = { unlockUrl: '/u', game: 'drone' };

const STARTER = { id: 'starter', title: 'Starter', about: 'first steps' };
const HARDER = { id: 'harder', title: 'Harder', about: 'one whole mission' };

const card = (id: string, level = 'starter') => ({ id, title: `Title of ${id}`, level });
const example = (id: string, level = 'starter') => ({ ...card(id, level), description: `What ${id} does.`, program: blankProgram() });

/** An answer of the server: the headings, the cards to see, the examples to open. */
const answer = (member: boolean, cards: unknown[], examples: unknown[], levels: unknown[] = [STARTER, HARDER]) => ({ ok: true, member, levels, cards, examples });

describe('reading the server\'s answer', () => {
  test('with an accepted code: the headings, the cards and every example that was sent, with description and program', () => {
    const outcome = readUnlockAnswer(200, answer(true, [card('a'), card('b', 'harder')], [example('a'), example('b', 'harder')]));
    assert.equal(outcome.kind, 'examples');
    assert.ok(outcome.kind === 'examples');
    assert.equal(outcome.member, true);
    assert.deepEqual(outcome.levels, [STARTER, HARDER]);
    assert.deepEqual(outcome.cards, [card('a'), card('b', 'harder')]);
    assert.deepEqual(
      outcome.examples.map((e) => e.id),
      ['a', 'b'],
    );
    assert.equal(outcome.examples[0].description, 'What a does.');
    assert.deepEqual(outcome.examples[0].program, blankProgram());
  });

  test('no code: the cards a visitor may see, and the examples that are open to everyone - often none', () => {
    assert.deepEqual(readUnlockAnswer(200, answer(false, [card('hello')], [])), { kind: 'examples', member: false, levels: [STARTER], cards: [card('hello')], examples: [], lock: false });
    const some = readUnlockAnswer(200, answer(false, [card('hello'), card('locked', 'harder')], [example('hello')]));
    assert.ok(some.kind === 'examples' && !some.member && some.cards.length === 2 && some.examples.length === 1);
    // no card at all is an answer too (the website has nothing to show to this visitor)
    assert.deepEqual(readUnlockAnswer(200, answer(false, [], [], [])), { kind: 'examples', member: false, levels: [], cards: [], examples: [], lock: false });
  });

  test('the window is drawn from the answer alone: the levels are whatever the server names, in its order', () => {
    const levels = [
      { id: 'z', title: 'Last year', about: '' },
      { id: 'a', title: 'New', about: 'made this season' },
    ];
    const outcome = readUnlockAnswer(200, answer(true, [card('one', 'a'), card('two', 'z')], [example('one', 'a'), example('two', 'z')], levels));
    assert.ok(outcome.kind === 'examples');
    assert.deepEqual(outcome.levels, levels);
    assert.deepEqual(
      outcome.cards.map((c) => `${c.level}/${c.id}`),
      ['a/one', 'z/two'],
    );
  });

  test('what is damaged is left out: a card without a heading, an example without a card, a heading without a card', () => {
    const outcome = readUnlockAnswer(
      200,
      answer(
        true,
        [card('fine'), card('fine'), card('nowhere', 'no-such-level'), { ...card('x'), id: 7 }, { ...card('no-title'), title: '' }, null, 'text', card('locked')],
        [example('fine'), example('fine'), example('no-card'), example('nowhere', 'no-such-level')],
        [STARTER, STARTER, HARDER, { id: 'broken' }, { id: '', title: 'Empty', about: '' }, null],
      ),
    );
    assert.ok(outcome.kind === 'examples');
    assert.deepEqual(outcome.levels, [STARTER], 'each heading once, and none without a card');
    assert.deepEqual(outcome.cards, [card('fine'), card('locked')], 'the same id twice counts once');
    assert.deepEqual(
      outcome.examples.map((e) => e.id),
      ['fine'],
    );
  });

  test('examples that are damaged are left out; an answer to a code that names examples of which none can be read is not a "yes"', () => {
    const damaged = [
      null,
      'text',
      { ...example('no-program'), program: undefined },
      { ...example('bad-program'), program: 'blocks' },
      { ...example('bad-blocks'), program: { blocks: { blocks: 'none' } } },
      { ...example('no-description'), description: undefined },
      { ...example('bad-level'), level: 'expert' },
      { ...example('x'), id: 7 },
      example('fine'),
      example('fine'), // the same id twice counts once
    ];
    const cards = ['no-program', 'bad-program', 'bad-blocks', 'no-description', 'fine'].map((id) => card(id));
    const outcome = readUnlockAnswer(200, answer(true, cards, damaged));
    assert.ok(outcome.kind === 'examples');
    assert.deepEqual(
      outcome.examples.map((e) => e.id),
      ['fine'],
    );
    assert.equal(outcome.cards.length, 5, 'the cards of the damaged examples are still there, locked');
    assert.deepEqual(readUnlockAnswer(200, answer(true, [card('a')], [])), { kind: 'unreachable' });
    assert.deepEqual(readUnlockAnswer(200, answer(true, [card('a')], [null])), { kind: 'unreachable' });
    assert.deepEqual(readUnlockAnswer(200, answer(true, [], [example('a')])), { kind: 'unreachable' }, 'an example without its card');
    assert.deepEqual(readUnlockAnswer(200, answer(true, [card('a')], [example('a')], [])), { kind: 'unreachable' }, 'cards without a heading');
    // an accepted code for which the website has nothing at all is a "yes" all the same
    assert.deepEqual(readUnlockAnswer(200, answer(true, [], [], [])), { kind: 'examples', member: true, levels: [], cards: [], examples: [], lock: false });
  });

  test('"no" is a refusal of the code; "wait" is busy', () => {
    assert.deepEqual(readUnlockAnswer(403, { ok: false, reason: 'invalid-code' }), { kind: 'rejected', wrong: true });
    assert.deepEqual(readUnlockAnswer(400, { ok: false, reason: 'bad-request' }), { kind: 'rejected' });
    assert.deepEqual(readUnlockAnswer(413, { ok: false, reason: 'too-large' }), { kind: 'rejected' });
    assert.deepEqual(readUnlockAnswer(429, { ok: false, reason: 'too-many-attempts' }), { kind: 'busy' });
  });

  test('everything else means "nothing is known": the examples stay locked, but the code is not called wrong', () => {
    const good = answer(true, [card('a')], [example('a')]);
    assert.equal(readUnlockAnswer(200, good).kind, 'examples', 'the answer the others are made from is a good one');
    const unclear: Array<[number, unknown]> = [
      [200, null],
      [200, 'ok'],
      [200, []],
      [200, {}],
      [200, { ok: true }],
      [200, { ...good, member: undefined }], // does not say whether a code was accepted
      [200, { ...good, member: 'yes' }],
      [200, { ...good, examples: 'all' }],
      [200, { ...good, cards: undefined }], // an answer of the old kind: examples, but no cards to draw
      [200, { ...good, cards: 'all' }],
      [200, { ...good, levels: undefined }],
      [201, good],
      [403, good],
      [200, { ok: false, reason: 'invalid-code' }],
      [403, { ok: false }],
      [403, { ok: false, reason: 'something-new' }],
      [400, { ok: false, reason: 'unknown-game' }], // the server has no examples for the game that was named: the code was not even looked at
      [405, { ok: false, reason: 'method-not-allowed' }],
      [404, { error: 'not found' }],
      [500, { ok: false, reason: 'invalid-code' }],
      [502, null],
    ];
    for (const [status, body] of unclear) {
      assert.deepEqual(readUnlockAnswer(status, body), { kind: 'unreachable' }, `${status} ${JSON.stringify(body)}`);
    }
  });
});

describe('asking the server', () => {
  /** A pretend fetch that answers like the website's server, and notes what it was asked. */
  function pretendServer(setup: UnlockSetup): { fetch: typeof fetch; asked: Array<{ url: string; body: unknown; method: string | undefined }> } {
    const asked: Array<{ url: string; body: unknown; method: string | undefined }> = [];
    const pretend = async (input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> => {
      const body = typeof init?.body === 'string' ? init.body : '';
      asked.push({ url: String(input), body: JSON.parse(body), method: init?.method });
      // (the content type is the one the simulator really sends: the server refuses a text that does not say it is JSON)
      const contentType = new Headers(init?.headers).get('content-type');
      const answer = await handleUnlockRequest({ method: init?.method ?? 'GET', body, contentType, client: 'test' }, setup);
      return Response.json(answer.body, { status: answer.status, headers: answer.headers });
    };
    return { fetch: pretend as typeof fetch, asked };
  }

  const ADVANCED_CODE = 'FIRE-DDDD-5555';
  const HIDDEN = ['smart-bucket', 'full-mission'];
  const FOR_MEMBERS = ALL_EXAMPLES.map((e) => e.id).filter((id) => !HIDDEN.includes(id));

  let setup: UnlockSetup;
  before(async () => {
    setup = {
      codes: [{ no: 1, fingerprint: await fingerprintOf(normalizeCode(CODE) as string) }],
      advancedCodes: [{ no: 1, fingerprint: await fingerprintOf(normalizeCode(ADVANCED_CODE) as string) }],
      games: ALL_GAMES,
      openToEveryone: [],
      advancedOnly: [],
    };
  });

  test('with a code of the list: all seven examples arrive, each with its card and its program', async () => {
    const server = pretendServer(setup);
    const outcome = await requestUnlock({ unlockUrl: '/api/simulator/unlock', game: 'fire-rescue' }, CODE, server.fetch);
    assert.ok(outcome.kind === 'examples' && outcome.member);
    assert.equal(outcome.examples.length, 7);
    assert.deepEqual(
      outcome.examples.map((e) => e.id),
      ALL_EXAMPLES.map((e) => e.id),
    );
    assert.deepEqual(
      outcome.cards.map((c) => c.id),
      ALL_EXAMPLES.map((e) => e.id),
    );
    assert.deepEqual(
      outcome.levels.map((level) => level.title),
      ['Starter', 'Intermediate', 'Advanced'],
    );
    for (const [i, e] of outcome.examples.entries()) {
      assert.equal(e.description, ALL_EXAMPLES[i].description);
      assert.deepEqual(e.program, ALL_EXAMPLES[i].program);
    }
    assert.deepEqual(server.asked, [{ url: '/api/simulator/unlock', body: { game: 'fire-rescue', code: CODE }, method: 'POST' }]);
  });

  test('without a code: every card but nothing to open while no example is open to everyone, then exactly the open ones', async () => {
    const closed = await requestUnlock(RESCUE, null, pretendServer(setup).fetch);
    assert.ok(closed.kind === 'examples' && !closed.member);
    assert.equal(closed.cards.length, 7);
    assert.deepEqual(closed.examples, []);

    const server = pretendServer({ ...setup, openToEveryone: ['hello'] });
    const open = await requestUnlock(RESCUE, null, server.fetch);
    assert.ok(open.kind === 'examples' && !open.member);
    assert.deepEqual(
      open.examples.map((e) => e.id),
      ['hello'],
    );
    assert.equal(open.cards.length, 7);
    assert.deepEqual(server.asked[0].body, { game: 'fire-rescue' }, 'the game is named, and no code is sent');
  });

  test('examples for advanced codes only: the browser of a visitor and of a member never gets a word about them', async () => {
    const server = pretendServer({ ...setup, openToEveryone: ['hello', 'line-follow', 'gripper-demo'], advancedOnly: HIDDEN });
    const titles = (outcome: Awaited<ReturnType<typeof requestUnlock>>): string[] => (outcome.kind === 'examples' ? outcome.levels.map((level) => level.title) : []);

    const visitor = await requestUnlock(RESCUE, null, server.fetch);
    assert.ok(visitor.kind === 'examples' && !visitor.member);
    assert.deepEqual(
      visitor.cards.map((c) => c.id),
      FOR_MEMBERS,
    );
    assert.deepEqual(
      visitor.examples.map((e) => e.id),
      ['hello', 'line-follow', 'gripper-demo'],
    );
    assert.deepEqual(titles(visitor), ['Starter', 'Intermediate']);

    const member = await requestUnlock(RESCUE, CODE, server.fetch);
    assert.ok(member.kind === 'examples' && member.member);
    assert.deepEqual(
      member.cards.map((c) => c.id),
      FOR_MEMBERS,
    );
    assert.deepEqual(
      member.examples.map((e) => e.id),
      FOR_MEMBERS,
    );
    assert.deepEqual(titles(member), ['Starter', 'Intermediate']);

    for (const [who, outcome] of [
      ['a visitor', visitor],
      ['a member', member],
    ] as const) {
      const got = JSON.stringify(outcome);
      for (const secret of [...HIDDEN, 'Smart bucket', 'Full mission', 'dvanced', 'whole match']) assert.ok(!got.includes(secret), `${who} does not get "${secret}"`);
    }

    const advanced = await requestUnlock(RESCUE, ADVANCED_CODE, server.fetch);
    assert.ok(advanced.kind === 'examples' && advanced.member);
    assert.equal(advanced.cards.length, 7);
    assert.equal(advanced.examples.length, 7);
    assert.deepEqual(titles(advanced), ['Starter', 'Intermediate', 'Advanced']);
    // what the browser was told about the two kinds of code is the same: "member", and a list
    assert.deepEqual(Object.keys(member).sort(), Object.keys(advanced).sort());
  });

  test('a wrong code is rejected; too many wrong codes is "busy"', async () => {
    assert.deepEqual(await requestUnlock(RESCUE, 'FIRE-CCCC-4444', pretendServer(setup).fetch), { kind: 'rejected', wrong: true });
    const busy = (async () => Response.json({ ok: false, reason: 'too-many-attempts' }, { status: 429 })) as unknown as typeof fetch;
    assert.deepEqual(await requestUnlock(RESCUE, CODE, busy), { kind: 'busy' });
  });

  test('an answer that does not fit the question is not trusted', async () => {
    const notAMember = (async () => Response.json(answer(false, [card('a')], []))) as unknown as typeof fetch;
    assert.equal((await requestUnlock(RESCUE, null, notAMember)).kind, 'examples', 'the right answer to "no code"');
    assert.deepEqual(await requestUnlock(RESCUE, CODE, notAMember), { kind: 'unreachable' }, 'a code was sent, "not a member" came back');
    const member = (async () => Response.json(answer(true, [card('a')], [example('a')]))) as unknown as typeof fetch;
    assert.equal((await requestUnlock(RESCUE, CODE, member)).kind, 'examples', 'the right answer to a code');
    assert.deepEqual(await requestUnlock(RESCUE, null, member), { kind: 'unreachable' }, 'no code was sent, "member" came back');
  });

  test('no connection, an error page, a timeout: "unreachable", and never an exception', async () => {
    const offline = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    assert.deepEqual(await requestUnlock(RESCUE, CODE, offline), { kind: 'unreachable' });

    const errorPage = (async () => new Response('<html>502 Bad Gateway</html>', { status: 502 })) as unknown as typeof fetch;
    assert.deepEqual(await requestUnlock(RESCUE, CODE, errorPage), { kind: 'unreachable' });

    const never = ((_input: unknown, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      })) as unknown as typeof fetch;
    const started = Date.now();
    assert.deepEqual(await requestUnlock(RESCUE, CODE, never, 30), { kind: 'unreachable' });
    assert.ok(Date.now() - started < 2000, 'given up after the timeout');
  });
});

describe('two games behind one address', () => {
  /** A pretend fetch that answers like the website's server, and notes the text of every request. */
  function pretendServer(setup: UnlockSetup): { fetch: typeof fetch; sent: string[] } {
    const sent: string[] = [];
    const pretend = async (_input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> => {
      const body = typeof init?.body === 'string' ? init.body : '';
      sent.push(body);
      const answer = await handleUnlockRequest({ method: init?.method ?? 'GET', body, contentType: new Headers(init?.headers).get('content-type'), client: 'test' }, setup);
      return Response.json(answer.body, { status: answer.status, headers: answer.headers });
    };
    return { fetch: pretend as typeof fetch, sent };
  }

  const ADVANCED_CODE = 'FIRE-DDDD-5555';
  const ids = (list: ReadonlyArray<{ id: string }>): string[] => list.map((item) => item.id);

  /** The rule of both games: the starters open to everyone, the advanced examples for advanced codes only. One list of codes of each kind. */
  let setup: UnlockSetup;
  before(async () => {
    setup = {
      codes: [{ no: 1, fingerprint: await fingerprintOf(normalizeCode(CODE) as string) }],
      advancedCodes: [{ no: 1, fingerprint: await fingerprintOf(normalizeCode(ADVANCED_CODE) as string) }],
      games: ALL_GAMES,
      openToEveryone: ALL_GAMES.flatMap((game) => game.examples.filter((example) => example.level === 'starter').map((example) => example.id)),
      advancedOnly: ALL_GAMES.flatMap((game) => game.examples.filter((example) => example.level === 'advanced').map((example) => example.id)),
    };
  });

  test('every request names its game, with the code when there is one - and nothing else', async () => {
    const server = pretendServer(setup);
    await requestUnlock(RESCUE, null, server.fetch);
    await requestUnlock(RESCUE, CODE, server.fetch);
    await requestUnlock(CHIEF, null, server.fetch);
    await requestUnlock(CHIEF, CODE, server.fetch);
    await requestUnlockPatiently(CHIEF, CODE, server.fetch);
    assert.deepEqual(server.sent, [
      '{"game":"fire-rescue"}',
      `{"game":"fire-rescue","code":"${CODE}"}`,
      '{"game":"fire-chief"}',
      `{"game":"fire-chief","code":"${CODE}"}`,
      `{"game":"fire-chief","code":"${CODE}"}`,
    ]);
    // the names a page can ask with are the names the server knows
    assert.deepEqual(
      [...EXAMPLES_GAMES],
      ALL_GAMES.map((game) => game.game),
    );
  });

  test('Fire Chief: a visitor gets 5 cards and 3 to open, a member code opens all 5, an advanced code shows 6 - and never a word of Fire Rescue', async () => {
    const server = pretendServer(setup);
    const visitor = await requestUnlock(CHIEF, null, server.fetch);
    const member = await requestUnlock(CHIEF, CODE, server.fetch);
    const advanced = await requestUnlock(CHIEF, ADVANCED_CODE, server.fetch);
    assert.ok(visitor.kind === 'examples' && !visitor.member);
    assert.ok(member.kind === 'examples' && member.member);
    assert.ok(advanced.kind === 'examples' && advanced.member);
    const all = ids(FIRE_CHIEF.examples);
    assert.deepEqual(ids(visitor.cards), all.slice(0, 5));
    assert.deepEqual(ids(visitor.examples), all.slice(0, 3));
    assert.deepEqual(ids(member.cards), all.slice(0, 5));
    assert.deepEqual(ids(member.examples), all.slice(0, 5));
    assert.deepEqual(ids(advanced.cards), all);
    assert.deepEqual(ids(advanced.examples), all);
    assert.deepEqual(advanced.examples, [...FIRE_CHIEF.examples], 'every example arrives whole: its card, its description, its program');
    assert.deepEqual(advanced.levels, [...FIRE_CHIEF.levels]);
    for (const [who, outcome] of [
      ['a visitor', visitor],
      ['a member', member],
    ] as const) {
      assert.deepEqual(
        outcome.levels.map((level) => level.title),
        ['Starter', 'Intermediate'],
        who,
      );
      const got = JSON.stringify(outcome);
      for (const secret of ['chief-full-mission', FIRE_CHIEF.examples[5].title, 'dvanced', FIRE_CHIEF.levels[2].about]) assert.ok(!got.includes(secret), `${who} does not get "${secret}"`);
    }
    for (const outcome of [visitor, member, advanced]) {
      const got = JSON.stringify(outcome);
      for (const example of FIRE_RESCUE.examples) assert.ok(!got.includes(`"${example.id}"`) && !got.includes(example.title), `nothing about ${example.id} of Fire Rescue`);
    }
  });

  test('Warehouse Sort: the page names its game; a visitor gets 5 cards and 3 to open, a member code opens all 5, an advanced code shows 6 - and never a word of another game', async () => {
    const server = pretendServer(setup);
    const counts: string[] = [];
    for (const code of [null, CODE, ADVANCED_CODE]) {
      const outcome = await requestUnlock(SORT, code, server.fetch);
      assert.ok(outcome.kind === 'examples');
      assert.equal(outcome.member, code !== null);
      counts.push(`${outcome.cards.length} / ${outcome.examples.length}`);
      const got = JSON.stringify(outcome);
      for (const example of [...FIRE_RESCUE.examples, ...FIRE_CHIEF.examples]) assert.ok(!got.includes(`"${example.id}"`) && !got.includes(example.title), `nothing about ${example.id}`);
      if (code !== ADVANCED_CODE) {
        for (const secret of ['sort-all-cubes', WAREHOUSE_SORT.examples[5].title, 'dvanced', WAREHOUSE_SORT.levels[2].about]) assert.ok(!got.includes(secret), `${code ?? 'a visitor'} does not get "${secret}"`);
      }
    }
    assert.deepEqual(counts, ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual(server.sent, ['{"game":"warehouse-sort"}', `{"game":"warehouse-sort","code":"${CODE}"}`, `{"game":"warehouse-sort","code":"${ADVANCED_CODE}"}`]);
    // an answer about another game - or one without a name, from a server of before the second game - is no answer for this page
    for (const named of [{ game: 'fire-rescue' }, { game: 'fire-chief' }, {}]) {
      const other = (async () => Response.json({ ...answer(false, [], []), ...named })) as unknown as typeof fetch;
      assert.deepEqual(await requestUnlock(SORT, null, other), { kind: 'unreachable' }, JSON.stringify(named));
    }
    // the code is kept in the one place of every game: there is nothing of its own to type in Warehouse Sort
    assert.equal(SAVED_CODE_KEY, storageKey('fire-rescue', 'member-code'));
  });

  test('Locker Room: the page names its game; a visitor gets 5 cards and 3 to open, a member code opens all 5, an advanced code shows 6 - and never a word of another game', async () => {
    const server = pretendServer(setup);
    const counts: string[] = [];
    for (const code of [null, CODE, ADVANCED_CODE]) {
      const outcome = await requestUnlock(LOCKER, code, server.fetch);
      assert.ok(outcome.kind === 'examples');
      assert.equal(outcome.member, code !== null);
      counts.push(`${outcome.cards.length} / ${outcome.examples.length}`);
      const got = JSON.stringify(outcome);
      for (const example of [...FIRE_RESCUE.examples, ...FIRE_CHIEF.examples, ...WAREHOUSE_SORT.examples]) assert.ok(!got.includes(`"${example.id}"`) && !got.includes(example.title), `nothing about ${example.id}`);
      if (code !== ADVANCED_CODE) {
        for (const secret of ['locker-whole-mission', LOCKER_ROOM.examples[5].title, 'dvanced', LOCKER_ROOM.levels[2].about]) assert.ok(!got.includes(secret), `${code ?? 'a visitor'} does not get "${secret}"`);
      }
    }
    assert.deepEqual(counts, ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual(server.sent, ['{"game":"locker-room"}', `{"game":"locker-room","code":"${CODE}"}`, `{"game":"locker-room","code":"${ADVANCED_CODE}"}`]);
    // an answer about another game - or one without a name - is no answer for this page
    for (const named of [{ game: 'fire-rescue' }, { game: 'fire-chief' }, { game: 'warehouse-sort' }, {}]) {
      const other = (async () => Response.json({ ...answer(false, [], []), ...named })) as unknown as typeof fetch;
      assert.deepEqual(await requestUnlock(LOCKER, null, other), { kind: 'unreachable' }, JSON.stringify(named));
    }
    // a server of before Locker Room does not know the game: "unknown-game" is no "wrong code"
    const before = (async () => Response.json({ ok: false, reason: 'unknown-game' }, { status: 400 })) as unknown as typeof fetch;
    assert.deepEqual(await requestUnlock(LOCKER, CODE, before), { kind: 'unreachable' });
    // the code is kept in the one place of every game: a code typed in another game works here too
    assert.equal(SAVED_CODE_KEY, storageKey('fire-rescue', 'member-code'));
  });

  test('Fire Cadet: the page names its game; a visitor gets 5 cards and 3 to open, a member code opens all 5, an advanced code shows 6 - and never a word of another game', async () => {
    const server = pretendServer(setup);
    const counts: string[] = [];
    for (const code of [null, CODE, ADVANCED_CODE]) {
      const outcome = await requestUnlock(CADET, code, server.fetch);
      assert.ok(outcome.kind === 'examples');
      assert.equal(outcome.member, code !== null);
      counts.push(`${outcome.cards.length} / ${outcome.examples.length}`);
      const got = JSON.stringify(outcome);
      for (const example of [...FIRE_RESCUE.examples, ...FIRE_CHIEF.examples, ...WAREHOUSE_SORT.examples, ...LOCKER_ROOM.examples]) {
        assert.ok(!got.includes(`"${example.id}"`) && !got.includes(example.title), `nothing about ${example.id}`);
      }
      if (code !== ADVANCED_CODE) {
        for (const secret of ['cadet-all-four', FIRE_CADET.examples[5].title, 'dvanced', FIRE_CADET.levels[2].about]) assert.ok(!got.includes(secret), `${code ?? 'a visitor'} does not get "${secret}"`);
      }
      // a row of cards survives the door: every opened example reads back, with readCards, to the row of samples.ts - and keeps its map
      for (const opened of outcome.examples) {
        const original = FIRE_CADET.examples.find((example) => example.id === opened.id);
        assert.ok(original, opened.id);
        const row = readCards(original.program);
        assert.ok(row.length > 0, opened.id);
        assert.deepEqual(readCards(opened.program), row, `${opened.id}: the same row of cards`);
        assert.equal(opened.program.field, (original.program as { field?: unknown }).field, `${opened.id}: the same map`);
        assert.deepEqual(opened.program, original.program, `${opened.id}: the program, as it is`);
      }
    }
    assert.deepEqual(counts, ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual(server.sent, ['{"game":"fire-cadet"}', `{"game":"fire-cadet","code":"${CODE}"}`, `{"game":"fire-cadet","code":"${ADVANCED_CODE}"}`]);
    // an answer about another game - or one without a name - is no answer for this page
    for (const named of [{ game: 'fire-rescue' }, { game: 'fire-chief' }, { game: 'warehouse-sort' }, { game: 'locker-room' }, {}]) {
      const other = (async () => Response.json({ ...answer(false, [], []), ...named })) as unknown as typeof fetch;
      assert.deepEqual(await requestUnlock(CADET, null, other), { kind: 'unreachable' }, JSON.stringify(named));
    }
    // a server of before Fire Cadet does not know the game: "unknown-game" is no "wrong code"
    const before = (async () => Response.json({ ok: false, reason: 'unknown-game' }, { status: 400 })) as unknown as typeof fetch;
    assert.deepEqual(await requestUnlock(CADET, CODE, before), { kind: 'unreachable' });
    const beforeCadet = pretendServer({ ...setup, games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM] });
    for (const code of [CODE, ADVANCED_CODE, 'FIRE-CCCC-4444', null]) assert.deepEqual(await requestUnlock(CADET, code, beforeCadet.fetch), { kind: 'unreachable' }, String(code));
    // the code is kept in the one place of every game: a code typed in another game works here too
    assert.equal(SAVED_CODE_KEY, storageKey('fire-rescue', 'member-code'));
  });

  test('Fire Fighter: the page names its game; a visitor gets 5 cards and 3 to open, a member code opens all 5, an advanced code shows 6 - and never a word of another game', async () => {
    const server = pretendServer(setup);
    const counts: string[] = [];
    const all = ids(FIRE_FIGHTER.examples);
    for (const code of [null, CODE, ADVANCED_CODE]) {
      const outcome = await requestUnlock(FIGHTER, code, server.fetch);
      assert.ok(outcome.kind === 'examples');
      assert.equal(outcome.member, code !== null);
      counts.push(`${outcome.cards.length} / ${outcome.examples.length}`);
      // the cards and the examples of the organiser's rule: the three starters open to everyone, the advanced one for advanced codes only
      assert.deepEqual(ids(outcome.cards), code === ADVANCED_CODE ? all : all.slice(0, 5));
      assert.deepEqual(ids(outcome.examples), code === null ? all.slice(0, 3) : code === CODE ? all.slice(0, 5) : all);
      const got = JSON.stringify(outcome);
      for (const example of [...FIRE_RESCUE.examples, ...FIRE_CHIEF.examples, ...WAREHOUSE_SORT.examples, ...LOCKER_ROOM.examples, ...FIRE_CADET.examples]) {
        assert.ok(!got.includes(`"${example.id}"`) && !got.includes(example.title), `nothing about ${example.id}`);
      }
      if (code !== ADVANCED_CODE) {
        for (const secret of ['fighter-whole-mission', FIRE_FIGHTER.examples[5].title, 'dvanced', FIRE_FIGHTER.levels[2].about]) assert.ok(!got.includes(secret), `${code ?? 'a visitor'} does not get "${secret}"`);
        assert.deepEqual(
          outcome.levels.map((level) => level.title),
          ['Starter', 'Intermediate'],
        );
      }
      // every opened example arrives whole: its card, its description, and its blocks as samples.ts wrote them
      for (const opened of outcome.examples) assert.deepEqual(opened, FIRE_FIGHTER.examples.find((example) => example.id === opened.id), opened.id);
    }
    assert.deepEqual(counts, ['5 / 3', '5 / 5', '6 / 6']);
    assert.deepEqual(server.sent, ['{"game":"fire-fighter"}', `{"game":"fire-fighter","code":"${CODE}"}`, `{"game":"fire-fighter","code":"${ADVANCED_CODE}"}`]);
    // an answer about another game - or one without a name - is no answer for this page
    for (const named of [{ game: 'fire-rescue' }, { game: 'fire-chief' }, { game: 'warehouse-sort' }, { game: 'locker-room' }, { game: 'fire-cadet' }, {}]) {
      const other = (async () => Response.json({ ...answer(false, [], []), ...named })) as unknown as typeof fetch;
      assert.deepEqual(await requestUnlock(FIGHTER, null, other), { kind: 'unreachable' }, JSON.stringify(named));
    }
    // a server of before Fire Fighter does not know the game: "unknown-game" is no "wrong code"
    const before = (async () => Response.json({ ok: false, reason: 'unknown-game' }, { status: 400 })) as unknown as typeof fetch;
    assert.deepEqual(await requestUnlock(FIGHTER, CODE, before), { kind: 'unreachable' });
    const beforeFighter = pretendServer({ ...setup, games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET] });
    for (const code of [CODE, ADVANCED_CODE, null]) assert.deepEqual(await requestUnlock(FIGHTER, code, beforeFighter.fetch), { kind: 'unreachable' }, String(code));
    // ... and the other five pages are answered by that server as by today's
    for (const from of [RESCUE, CHIEF, SORT, LOCKER, CADET]) {
      for (const code of [null, CODE, ADVANCED_CODE]) assert.deepEqual(await requestUnlock(from, code, beforeFighter.fetch), await requestUnlock(from, code, server.fetch), `${from.game}, ${code ?? 'no code'}`);
    }
    // the code is kept in the one place of every game: a code typed in another game works here too
    assert.equal(SAVED_CODE_KEY, storageKey('fire-rescue', 'member-code'));
  });

  test('Robot en fête 2027: the page names its game; a visitor gets 5 cards and 3 to open, a member code opens all 5, an advanced code shows 6 - the same codes as Warehouse Sort, and never a word of another game', async () => {
    const server = pretendServer(setup);
    const counts: string[] = [];
    const all = ids(ROBOT_EN_FETE.examples);
    for (const code of [null, CODE, ADVANCED_CODE]) {
      const outcome = await requestUnlock(FETE, code, server.fetch);
      assert.ok(outcome.kind === 'examples');
      assert.equal(outcome.member, code !== null);
      counts.push(`${outcome.cards.length} / ${outcome.examples.length}`);
      // the organiser's rule, as in Warehouse Sort: the three starters open to everyone, the advanced one for advanced codes only
      assert.deepEqual(ids(outcome.cards), code === ADVANCED_CODE ? all : all.slice(0, 5));
      assert.deepEqual(ids(outcome.examples), code === null ? all.slice(0, 3) : code === CODE ? all.slice(0, 5) : all);
      // a code opens here what it opens in Warehouse Sort: the same places of the same list
      const sort = await requestUnlock(SORT, code, server.fetch);
      assert.ok(sort.kind === 'examples');
      assert.deepEqual(
        outcome.examples.map((example) => example.id.replace(/^fete-/, '')),
        sort.examples.map((example) => example.id.replace(/^sort-/, '')),
        `${code ?? 'a visitor'}: the same examples as in Warehouse Sort`,
      );
      const got = JSON.stringify(outcome);
      for (const example of [...FIRE_RESCUE.examples, ...FIRE_CHIEF.examples, ...WAREHOUSE_SORT.examples, ...LOCKER_ROOM.examples, ...FIRE_CADET.examples, ...FIRE_FIGHTER.examples]) {
        assert.ok(!got.includes(`"${example.id}"`) && !got.includes(example.title), `nothing about ${example.id}`);
      }
      // ... and the answers about Warehouse Sort hold nothing of the French examples
      for (const example of ROBOT_EN_FETE.examples) assert.ok(!JSON.stringify(sort).includes(`"${example.id}"`) && !JSON.stringify(sort).includes(example.title), `Warehouse Sort: nothing about ${example.id}`);
      if (code !== ADVANCED_CODE) {
        for (const secret of ['fete-all-cubes', ROBOT_EN_FETE.examples[5].title, 'Avancé', 'dvanced', ROBOT_EN_FETE.levels[2].about]) assert.ok(!got.includes(secret), `${code ?? 'a visitor'} does not get "${secret}"`);
        assert.deepEqual(
          outcome.levels.map((level) => level.title),
          ['Premiers pas', 'Intermédiaire'],
        );
      }
      // every opened example arrives whole: its card, its description, and its blocks as samples.ts wrote them
      for (const opened of outcome.examples) assert.deepEqual(opened, ROBOT_EN_FETE.examples.find((example) => example.id === opened.id), opened.id);
    }
    assert.deepEqual(counts, ['5 / 3', '5 / 5', '6 / 6']);
    // (each request of this page, then the same one of the Warehouse Sort page)
    assert.deepEqual(server.sent, [
      '{"game":"robot-en-fete"}',
      '{"game":"warehouse-sort"}',
      `{"game":"robot-en-fete","code":"${CODE}"}`,
      `{"game":"warehouse-sort","code":"${CODE}"}`,
      `{"game":"robot-en-fete","code":"${ADVANCED_CODE}"}`,
      `{"game":"warehouse-sort","code":"${ADVANCED_CODE}"}`,
    ]);
    // a wrong code is a wrong code here too
    assert.deepEqual(await requestUnlock(FETE, 'FIRE-CCCC-4444', server.fetch), { kind: 'rejected', wrong: true });
    // an answer about another game - Warehouse Sort above all - or one without a name is no answer for this page
    for (const named of [{ game: 'fire-rescue' }, { game: 'fire-chief' }, { game: 'warehouse-sort' }, { game: 'locker-room' }, { game: 'fire-cadet' }, { game: 'fire-fighter' }, {}]) {
      const other = (async () => Response.json({ ...answer(false, [], []), ...named })) as unknown as typeof fetch;
      assert.deepEqual(await requestUnlock(FETE, null, other), { kind: 'unreachable' }, JSON.stringify(named));
    }
    // a server of before Robot en fête 2027 does not know the game: "unknown-game" is no "wrong code"
    const before = (async () => Response.json({ ok: false, reason: 'unknown-game' }, { status: 400 })) as unknown as typeof fetch;
    assert.deepEqual(await requestUnlock(FETE, CODE, before), { kind: 'unreachable' });
    const beforeFete = pretendServer({ ...setup, games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET, FIRE_FIGHTER] });
    for (const code of [CODE, ADVANCED_CODE, null]) assert.deepEqual(await requestUnlock(FETE, code, beforeFete.fetch), { kind: 'unreachable' }, String(code));
    // ... and the other six pages are answered by that server as by today's
    for (const from of [RESCUE, CHIEF, SORT, LOCKER, CADET, FIGHTER]) {
      for (const code of [null, CODE, ADVANCED_CODE]) assert.deepEqual(await requestUnlock(from, code, beforeFete.fetch), await requestUnlock(from, code, server.fetch), `${from.game}, ${code ?? 'no code'}`);
    }
    // the code is kept in the one place of every game: a code typed in Warehouse Sort works here too
    assert.equal(SAVED_CODE_KEY, storageKey('fire-rescue', 'member-code'));
  });

  test('Logistique intelligente: the page names its game; a visitor gets 5 cards and 3 to open, a member code opens all 5, an advanced code shows 6 - the same codes as every game, and never a word of another game', async () => {
    const server = pretendServer(setup);
    const counts: string[] = [];
    const all = ids(LOGISTIQUE_INTELLIGENTE.examples);
    for (const code of [null, CODE, ADVANCED_CODE]) {
      const outcome = await requestUnlock(LOGI, code, server.fetch);
      assert.ok(outcome.kind === 'examples');
      assert.equal(outcome.member, code !== null);
      counts.push(`${outcome.cards.length} / ${outcome.examples.length}`);
      // the organiser's rule, as in every game: the three starters open to everyone, the advanced one for advanced codes only
      assert.deepEqual(ids(outcome.cards), code === ADVANCED_CODE ? all : all.slice(0, 5));
      assert.deepEqual(ids(outcome.examples), code === null ? all.slice(0, 3) : code === CODE ? all.slice(0, 5) : all);
      const got = JSON.stringify(outcome);
      for (const example of [...FIRE_RESCUE.examples, ...FIRE_CHIEF.examples, ...WAREHOUSE_SORT.examples, ...LOCKER_ROOM.examples, ...FIRE_CADET.examples, ...FIRE_FIGHTER.examples, ...ROBOT_EN_FETE.examples]) {
        assert.ok(!got.includes(`"${example.id}"`) && !got.includes(example.title), `nothing about ${example.id}`);
      }
      // ... and the answers about Tri d'entrepôt, the other French page, hold nothing of these examples
      const fete = await requestUnlock(FETE, code, server.fetch);
      assert.ok(fete.kind === 'examples');
      for (const example of LOGISTIQUE_INTELLIGENTE.examples) assert.ok(!JSON.stringify(fete).includes(`"${example.id}"`) && !JSON.stringify(fete).includes(example.title), `Tri d'entrepôt: nothing about ${example.id}`);
      if (code !== ADVANCED_CODE) {
        for (const secret of ['logi-toute-mission', LOGISTIQUE_INTELLIGENTE.examples[5].title, 'Toute la mission', 'Avancé', 'dvanced', LOGISTIQUE_INTELLIGENTE.levels[2].about]) {
          assert.ok(!got.includes(secret), `${code ?? 'a visitor'} does not get "${secret}"`);
        }
        assert.deepEqual(
          outcome.levels.map((level) => level.title),
          ['Premiers pas', 'Intermédiaire'],
        );
      }
      // every opened example arrives whole: its card, its description, and its blocks as samples.ts wrote them
      for (const opened of outcome.examples) assert.deepEqual(opened, LOGISTIQUE_INTELLIGENTE.examples.find((example) => example.id === opened.id), opened.id);
    }
    assert.deepEqual(counts, ['5 / 3', '5 / 5', '6 / 6']);
    // (each request of this page, then the same one of the Tri d'entrepôt page)
    assert.deepEqual(server.sent, [
      '{"game":"logistique-intelligente"}',
      '{"game":"robot-en-fete"}',
      `{"game":"logistique-intelligente","code":"${CODE}"}`,
      `{"game":"robot-en-fete","code":"${CODE}"}`,
      `{"game":"logistique-intelligente","code":"${ADVANCED_CODE}"}`,
      `{"game":"robot-en-fete","code":"${ADVANCED_CODE}"}`,
    ]);
    // a wrong code is a wrong code here too
    assert.deepEqual(await requestUnlock(LOGI, 'FIRE-CCCC-4444', server.fetch), { kind: 'rejected', wrong: true });
    // an answer about another game - the other French page above all - or one without a name is no answer for this page
    for (const named of [{ game: 'fire-rescue' }, { game: 'fire-chief' }, { game: 'warehouse-sort' }, { game: 'locker-room' }, { game: 'fire-cadet' }, { game: 'fire-fighter' }, { game: 'robot-en-fete' }, {}]) {
      const other = (async () => Response.json({ ...answer(false, [], []), ...named })) as unknown as typeof fetch;
      assert.deepEqual(await requestUnlock(LOGI, null, other), { kind: 'unreachable' }, JSON.stringify(named));
    }
    // a server of before Logistique intelligente does not know the game: "unknown-game" is no "wrong code"
    const before = (async () => Response.json({ ok: false, reason: 'unknown-game' }, { status: 400 })) as unknown as typeof fetch;
    assert.deepEqual(await requestUnlock(LOGI, CODE, before), { kind: 'unreachable' });
    const beforeLogi = pretendServer({ ...setup, games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET, FIRE_FIGHTER, ROBOT_EN_FETE] });
    for (const code of [CODE, ADVANCED_CODE, null]) assert.deepEqual(await requestUnlock(LOGI, code, beforeLogi.fetch), { kind: 'unreachable' }, String(code));
    // ... and the other seven pages are answered by that server as by today's
    for (const from of [RESCUE, CHIEF, SORT, LOCKER, CADET, FIGHTER, FETE]) {
      for (const code of [null, CODE, ADVANCED_CODE]) assert.deepEqual(await requestUnlock(from, code, beforeLogi.fetch), await requestUnlock(from, code, server.fetch), `${from.game}, ${code ?? 'no code'}`);
    }
    // the code is kept in the one place of every game: a code typed in another game works here too
    assert.equal(SAVED_CODE_KEY, storageKey('fire-rescue', 'member-code'));
  });

  test('the Drone: the page names its game; a visitor gets 5 cards and 3 to open, a member code opens all 5, an advanced code shows 6 - the same codes as every game, and never a word of another game', async () => {
    const server = pretendServer(setup);
    const counts: string[] = [];
    const all = ids(DRONE.examples);
    const others = ALL_GAMES.filter((game) => game !== DRONE);
    assert.equal(others.length, 8);
    for (const code of [null, CODE, ADVANCED_CODE]) {
      const outcome = await requestUnlock(DRONE_SOURCE, code, server.fetch);
      assert.ok(outcome.kind === 'examples');
      assert.equal(outcome.member, code !== null);
      counts.push(`${outcome.cards.length} / ${outcome.examples.length}`);
      // the organiser's rule, as in every game: the three starters open to everyone, the advanced one for advanced codes only
      assert.deepEqual(ids(outcome.cards), code === ADVANCED_CODE ? all : all.slice(0, 5));
      assert.deepEqual(ids(outcome.examples), code === null ? all.slice(0, 3) : code === CODE ? all.slice(0, 5) : all);
      const got = JSON.stringify(outcome);
      for (const example of others.flatMap((game) => game.examples)) {
        assert.ok(!got.includes(`"${example.id}"`) && !got.includes(example.title), `nothing about ${example.id}`);
      }
      // ... and the answers to the other pages hold nothing of these examples - not even the word "drone"
      for (const page of [RESCUE, CADET, FIGHTER, LOGI]) {
        const theirs = await requestUnlock(page, code, server.fetch);
        assert.ok(theirs.kind === 'examples');
        const text = JSON.stringify(theirs);
        for (const example of DRONE.examples) assert.ok(!text.includes(`"${example.id}"`) && !text.includes(example.title), `${page.game}: nothing about ${example.id}`);
        assert.ok(!/drone/i.test(text), `${page.game}: not a word about a drone`);
      }
      if (code !== ADVANCED_CODE) {
        for (const secret of ['drone-every-window', DRONE.examples[5].title, 'dvanced', DRONE.levels[2].about]) {
          assert.ok(!got.includes(secret), `${code ?? 'a visitor'} does not get "${secret}"`);
        }
        assert.deepEqual(
          outcome.levels.map((level) => level.title),
          ['Starter', 'Intermediate'],
        );
      }
      // every opened example arrives whole: its card, its description, and its blocks as samples.ts wrote them
      for (const opened of outcome.examples) assert.deepEqual(opened, DRONE.examples.find((example) => example.id === opened.id), opened.id);
    }
    assert.deepEqual(counts, ['5 / 3', '5 / 5', '6 / 6']);
    // (each request of this page names the game, then come the same requests of four other pages)
    assert.deepEqual(
      server.sent.filter((sent) => sent.includes('"drone"')),
      ['{"game":"drone"}', `{"game":"drone","code":"${CODE}"}`, `{"game":"drone","code":"${ADVANCED_CODE}"}`],
    );
    assert.equal(server.sent.length, 3 * 5);
    // a wrong code is a wrong code here too
    assert.deepEqual(await requestUnlock(DRONE_SOURCE, 'FIRE-CCCC-4444', server.fetch), { kind: 'rejected', wrong: true });
    // an answer about another game, or one without a name, is no answer for this page
    for (const named of [...others.map((game) => ({ game: game.game })), {}]) {
      const other = (async () => Response.json({ ...answer(false, [], []), ...named })) as unknown as typeof fetch;
      assert.deepEqual(await requestUnlock(DRONE_SOURCE, null, other), { kind: 'unreachable' }, JSON.stringify(named));
    }
    // a server of before the Drone does not know the game: "unknown-game" is no "wrong code"
    const before = (async () => Response.json({ ok: false, reason: 'unknown-game' }, { status: 400 })) as unknown as typeof fetch;
    assert.deepEqual(await requestUnlock(DRONE_SOURCE, CODE, before), { kind: 'unreachable' });
    const beforeDrone = pretendServer({ ...setup, games: [FIRE_RESCUE, FIRE_CHIEF, WAREHOUSE_SORT, LOCKER_ROOM, FIRE_CADET, FIRE_FIGHTER, ROBOT_EN_FETE, LOGISTIQUE_INTELLIGENTE] });
    for (const code of [CODE, ADVANCED_CODE, null]) assert.deepEqual(await requestUnlock(DRONE_SOURCE, code, beforeDrone.fetch), { kind: 'unreachable' }, String(code));
    // ... and the other eight pages are answered by that server as by today's
    for (const from of [RESCUE, CHIEF, SORT, LOCKER, CADET, FIGHTER, FETE, LOGI]) {
      for (const code of [null, CODE, ADVANCED_CODE]) assert.deepEqual(await requestUnlock(from, code, beforeDrone.fetch), await requestUnlock(from, code, server.fetch), `${from.game}, ${code ?? 'no code'}`);
    }
    // the code is kept in the one place of every game: a code typed in another game works here too
    assert.equal(SAVED_CODE_KEY, storageKey('fire-rescue', 'member-code'));
  });

  test('Fire Rescue is answered as before: 5 cards and 3 to open, 5 and 5, 7 and 7 - and never a word of Fire Chief', async () => {
    const server = pretendServer(setup);
    const counts: string[] = [];
    for (const code of [null, CODE, ADVANCED_CODE]) {
      const outcome = await requestUnlock(RESCUE, code, server.fetch);
      assert.ok(outcome.kind === 'examples');
      counts.push(`${outcome.cards.length} / ${outcome.examples.length}`);
      const got = JSON.stringify(outcome);
      for (const example of FIRE_CHIEF.examples) assert.ok(!got.includes(`"${example.id}"`) && !got.includes(example.title), `nothing about ${example.id} of Fire Chief`);
    }
    assert.deepEqual(counts, ['5 / 3', '5 / 5', '7 / 7']);
  });

  test('a wrong code is rejected in both games; a server that does not know the game says nothing about the code', async () => {
    const server = pretendServer(setup);
    assert.deepEqual(await requestUnlock(CHIEF, 'FIRE-CCCC-4444', server.fetch), { kind: 'rejected', wrong: true });
    assert.deepEqual(await requestUnlock(RESCUE, 'FIRE-CCCC-4444', server.fetch), { kind: 'rejected', wrong: true });
    // a server that has the examples of Fire Rescue alone, asked about Fire Chief: "nothing is known",
    // with a right code, a wrong one and none - never "your code is wrong", and never the examples of the other game
    const rescueOnly = pretendServer({ ...setup, games: [FIRE_RESCUE] });
    for (const code of [CODE, 'FIRE-CCCC-4444', null]) assert.deepEqual(await requestUnlock(CHIEF, code, rescueOnly.fetch), { kind: 'unreachable' }, String(code));
    assert.deepEqual(readUnlockAnswer(400, { ok: false, reason: 'unknown-game' }), { kind: 'unreachable' });
  });

  /**
   * A pretend server of BEFORE the second game - what a browser tab talks to when it stayed open
   * while the website was put back to an older state. It does not look at "game": it has the
   * examples of Fire Rescue alone, answers every request with them, and says no game back.
   */
  function serverOfBefore(setup: UnlockSetup): typeof fetch {
    const pretend = async (_input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> => {
      const sent = JSON.parse(typeof init?.body === 'string' ? init.body : '{}') as Record<string, unknown>;
      delete sent.game;
      const answer = await handleUnlockRequest(
        { method: 'POST', body: JSON.stringify(sent), contentType: 'application/json', client: 'test' },
        { ...setup, games: [FIRE_RESCUE] },
      );
      return Response.json(answer.body, { status: answer.status, headers: answer.headers });
    };
    return pretend as typeof fetch;
  }

  test('the page of Fire Chief does not take the examples of Fire Rescue from a server of before the second game: "nothing is known"', async () => {
    const before = serverOfBefore(setup);
    // without a code, with a member code, with an advanced code: never a card of Fire Rescue on the Fire Chief page
    for (const code of [null, CODE, ADVANCED_CODE]) {
      assert.deepEqual(await requestUnlock(CHIEF, code, before), { kind: 'unreachable' }, `Fire Chief, ${code ?? 'no code'}`);
    }
    // ... also when a short wait is waited out
    assert.deepEqual(await requestUnlockPatiently(CHIEF, CODE, before), { kind: 'unreachable' });
    // a wrong code is still a wrong code: that answer is the same in every game
    assert.deepEqual(await requestUnlock(CHIEF, 'FIRE-CCCC-4444', before), { kind: 'rejected', wrong: true });
    // the page of Fire Rescue goes on working with that server, exactly as it did: its answer names no game, and is about Fire Rescue
    const counts: string[] = [];
    for (const code of [null, CODE, ADVANCED_CODE]) {
      const outcome = await requestUnlock(RESCUE, code, before);
      assert.ok(outcome.kind === 'examples', `Fire Rescue, ${code ?? 'no code'}`);
      counts.push(`${outcome.cards.length} / ${outcome.examples.length}`);
    }
    assert.deepEqual(counts, ['5 / 3', '5 / 5', '7 / 7']);
  });

  test('an answer about another game than the one that was asked for is not taken, in either direction', async () => {
    const server = pretendServer(setup);
    // a server (or something in between) that answers every question with the answer about the other game
    const crossed = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
      const sent = JSON.parse(String(init?.body)) as { game: string };
      const other = sent.game === 'fire-chief' ? 'fire-rescue' : 'fire-chief';
      return server.fetch(input, { ...init, body: JSON.stringify({ ...sent, game: other }) });
    }) as typeof fetch;
    for (const from of [RESCUE, CHIEF]) {
      for (const code of [null, CODE, ADVANCED_CODE]) {
        assert.deepEqual(await requestUnlock(from, code, crossed), { kind: 'unreachable' }, `${from.game}, ${code ?? 'no code'}`);
      }
    }
    // the server of today says the game back, and both pages take its answers
    for (const from of [RESCUE, CHIEF]) assert.equal((await requestUnlock(from, null, server.fetch)).kind, 'examples', from.game);
  });

  test('which game an answer is about: the one it names, or - when it names none - Fire Rescue', () => {
    assert.ok(answerIsAbout({ ok: true, game: 'fire-chief' }, 'fire-chief'));
    assert.ok(answerIsAbout({ ok: true, game: 'fire-rescue' }, 'fire-rescue'));
    assert.ok(!answerIsAbout({ ok: true, game: 'fire-rescue' }, 'fire-chief'));
    assert.ok(!answerIsAbout({ ok: true, game: 'fire-chief' }, 'fire-rescue'));
    // no name: a server of before the second game, which only ever had Fire Rescue
    assert.ok(answerIsAbout({ ok: true }, 'fire-rescue'));
    assert.ok(!answerIsAbout({ ok: true }, 'fire-chief'));
    // a name that is no name is not "no name"
    for (const game of [null, '', 'Fire-Chief', 7, ['fire-chief'], { game: 'fire-chief' }]) {
      for (const page of EXAMPLES_GAMES) assert.ok(!answerIsAbout({ ok: true, game }, page), `${JSON.stringify(game)} for ${page}`);
    }
    for (const nothing of [null, undefined, 'fire-chief', []]) assert.ok(!answerIsAbout(nothing, 'fire-chief'), String(nothing));
    // the browser and the server mean the same game by "no name"
    assert.equal(GAME_OF_AN_UNNAMED_ANSWER, GAME_WHEN_NONE_IS_NAMED);
  });
});

describe('the code as it is typed, shown and remembered', () => {
  test('a typed code is brought into its handed-out form, or is no code', () => {
    assert.equal(tidyCode('  fire 7k2m 9qxd '), 'FIRE-7K2M-9QXD');
    assert.equal(tidyCode('7K2M9QXD'), 'FIRE-7K2M-9QXD');
    assert.equal(tidyCode('FIRE-7K2M-9QX'), null);
    assert.equal(tidyCode('hello'), null);
    assert.equal(tidyCode(''), null);
  });

  test('the saved code is shown with its second half hidden', () => {
    assert.equal(hiddenCode('FIRE-7K2M-9QXD'), 'FIRE-7K2M-••••');
    assert.equal(hiddenCode('nonsense'), '');
  });

  test('only a real code is read back from the browser', () => {
    assert.ok(isSavedCode({ code: 'FIRE-7K2M-9QXD' }));
    for (const value of [null, 'FIRE-7K2M-9QXD', {}, { code: 7 }, { code: 'FIRE-7K2M' }, { code: '<script>' }, []]) {
      assert.ok(!isSavedCode(value), JSON.stringify(value));
    }
  });

  test('the code is kept in one place for every game: the place where Fire Rescue has always kept it', () => {
    // (a browser that saved a code before there was a second game has it under this very name: changing it would lose every saved code)
    assert.equal(SAVED_CODE_KEY, 'mbot2-sim:fire-rescue:member-code');
    assert.equal(SAVED_CODE_KEY, storageKey('fire-rescue', 'member-code'));
    // it is not the place a game's own things are kept in, for any other game
    assert.notEqual(SAVED_CODE_KEY, storageKey('fire-chief', 'member-code'));
  });

  test('another tab forgot the code, or had another one accepted: this tab is told what to do', () => {
    const mine = 'FIRE-7K2M-9QXD';
    const other = 'FIRE-BBBB-3333';
    const saved = (code: string): string => JSON.stringify({ code });
    // "Forget this code on this device" in another tab: the key is taken out
    assert.deepEqual(savedCodeChange(SAVED_CODE_KEY, null, mine), { kind: 'forgotten' });
    // the browser's whole memory for this website was cleared (the event then names no key)
    assert.deepEqual(savedCodeChange(null, null, mine), { kind: 'forgotten' });
    // what stands there now is no code any more: the next visit would find none
    for (const damaged of ['', 'not json', '{}', '{"code":7}', '{"code":"FIRE-7K2M"}', '[]', 'null']) {
      assert.deepEqual(savedCodeChange(SAVED_CODE_KEY, damaged, mine), { kind: 'forgotten' }, damaged);
    }
    // a tab that has no code has nothing to lock
    assert.deepEqual(savedCodeChange(SAVED_CODE_KEY, null, null), { kind: 'none' });
    assert.deepEqual(savedCodeChange(null, null, null), { kind: 'none' });
    // another code was accepted in another tab: ask the server about it - in its handed-out form, however it was written
    assert.deepEqual(savedCodeChange(SAVED_CODE_KEY, saved(other), mine), { kind: 'code', code: other });
    assert.deepEqual(savedCodeChange(SAVED_CODE_KEY, saved(other), null), { kind: 'code', code: other });
    assert.deepEqual(savedCodeChange(SAVED_CODE_KEY, saved('fire bbbb 3333'), null), { kind: 'code', code: other });
    // the code this tab already has: nothing to do (so two tabs never keep asking each other)
    assert.deepEqual(savedCodeChange(SAVED_CODE_KEY, saved(mine), mine), { kind: 'none' });
    assert.deepEqual(savedCodeChange(SAVED_CODE_KEY, saved('fire-7k2m-9qxd'), mine), { kind: 'none' });
    // other things the simulator keeps in the browser are nobody's code
    for (const key of [storageKey('fire-rescue', 'workspace'), storageKey('fire-chief', 'settings'), storageKey('fire-chief', 'member-code'), 'something-else']) {
      assert.deepEqual(savedCodeChange(key, null, mine), { kind: 'none' }, key);
      assert.deepEqual(savedCodeChange(key, saved(other), mine), { kind: 'none' }, key);
    }
  });

  test('the code in the browser\'s memory is read in its handed-out form, and what is no code is no code', () => {
    assert.equal(savedCodeIn(JSON.stringify({ code: 'FIRE-7K2M-9QXD' })), 'FIRE-7K2M-9QXD');
    assert.equal(savedCodeIn(JSON.stringify({ code: 'fire 7k2m 9qxd' })), 'FIRE-7K2M-9QXD');
    for (const nothing of [null, '', 'not json', '{}', '{"code":7}', '{"code":"FIRE-7K2M"}', '[]', 'null', '"FIRE-7K2M-9QXD"']) assert.equal(savedCodeIn(nothing), null, String(nothing));
    // the memory against a tab: the same code is no news, no code is "forgotten", another code is that code
    assert.deepEqual(savedCodeNow('FIRE-7K2M-9QXD', 'FIRE-7K2M-9QXD'), { kind: 'none' });
    assert.deepEqual(savedCodeNow(null, null), { kind: 'none' });
    assert.deepEqual(savedCodeNow(null, 'FIRE-7K2M-9QXD'), { kind: 'forgotten' });
    assert.deepEqual(savedCodeNow('FIRE-BBBB-3333', 'FIRE-7K2M-9QXD'), { kind: 'code', code: 'FIRE-BBBB-3333' });
    assert.deepEqual(savedCodeNow('FIRE-BBBB-3333', null), { kind: 'code', code: 'FIRE-BBBB-3333' });
  });

  test('the texts that show what a code looks like have the shape of a code', () => {
    assert.equal(CODE_PLACEHOLDER, 'FIRE-XXXX-XXXX');
    assert.equal(tidyCode(CODE_LOOKS_LIKE), CODE_LOOKS_LIKE);
  });
});

describe('several tabs of one browser and the one saved code', () => {
  const MEMBER = 'FIRE-AAAA-2222';
  const ADVANCED = 'FIRE-DDDD-5555';

  test('an answer about a code: only a typed code is written into the browser\'s memory, and an answer about the saved code counts only while the memory holds it', () => {
    // typed in this tab: the answer counts, and a "yes" is saved - whatever the memory holds meanwhile
    for (const inMemory of [null, MEMBER, ADVANCED]) assert.deepEqual(codeAnswerUse('typed', MEMBER, inMemory), { kind: 'take', save: true }, String(inMemory));
    // the saved code (start of a visit, "Try again", another tab saved it): it is in the memory already, so it is never written again
    assert.deepEqual(codeAnswerUse('saved', MEMBER, MEMBER), { kind: 'take', save: false });
    // ... it was forgotten while the server was asked: the answer is dropped, and the tab locks
    assert.deepEqual(codeAnswerUse('saved', MEMBER, null), { kind: 'drop', change: { kind: 'forgotten' } });
    // ... another code took its place meanwhile: the answer is dropped, and the tab follows that code
    assert.deepEqual(codeAnswerUse('saved', MEMBER, ADVANCED), { kind: 'drop', change: { kind: 'code', code: ADVANCED } });
  });

  test('the saved code is taken out of the browser\'s memory only when the server looked at it and does not accept it - not a paused one, not one that could not be checked, never a typed one', () => {
    const outcomes: Array<[UnlockOutcome, boolean]> = [
      [{ kind: 'rejected', wrong: true }, true],
      [{ kind: 'rejected', paused: true }, false],
      [{ kind: 'rejected' }, false],
      [{ kind: 'busy' }, false],
      [{ kind: 'busy', waitSeconds: 5 }, false],
      [{ kind: 'unreachable' }, false],
      [{ kind: 'examples', member: true, lock: true, levels: [], cards: [], examples: [] }, false],
    ];
    for (const [outcome, drops] of outcomes) {
      assert.equal(dropsSavedCode('saved', outcome), drops, JSON.stringify(outcome));
      assert.equal(dropsSavedCode('typed', outcome), false, `typed: ${JSON.stringify(outcome)}`);
    }
    // as read from the server's answers: "invalid-code" on a 403 and nothing else
    assert.equal(dropsSavedCode('saved', readUnlockAnswer(403, { ok: false, reason: 'invalid-code' })), true);
    for (const [status, reason] of [
      [403, 'code-paused'],
      [400, 'bad-request'],
      [413, 'too-large'],
      [429, 'too-many-attempts'],
      [403, 'too-many-attempts'],
      [400, 'unknown-game'],
      [405, 'method-not-allowed'],
      [500, 'invalid-code'],
      [200, 'invalid-code'],
      [302, 'invalid-code'],
    ] as const) {
      assert.equal(dropsSavedCode('saved', readUnlockAnswer(status, { ok: false, reason })), false, `${status} ${reason}`);
    }
  });

  test('the screen takes a saved code that is not accepted any more out of the browser\'s memory, in the branch of a refusal, after the answer was found to count', () => {
    const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
    const source = readFileSync(path.join(REPO_ROOT, 'src/simulator/ui/useMemberExamples.ts'), 'utf8');
    const counts = source.indexOf("const use = codeAnswerUse(about, code, codeInMemory());\n        if (use.kind === 'drop') {");
    const refused = source.indexOf("} else if (outcome.kind === 'rejected') {", counts);
    const drop = source.indexOf('          if (dropsSavedCode(about, outcome)) {\n            removeKey(SAVED_CODE_KEY);\n            setSaved(null);\n          }\n', refused);
    const next = source.indexOf('} else {', refused);
    assert.ok(counts > 0 && refused > counts, 'the answer is checked against the memory first (codeAnswerUse)');
    assert.ok(drop > refused && drop < next, 'in the branch of a refusal: the key is removed (the other tabs hear of it) and the tab has no saved code');
    assert.equal(source.split('dropsSavedCode(').length, 2, 'asked in that one place');
  });

  test('a change of the saved code: the tab locks and takes the code in the memory for its saved code at once - before the server has answered', () => {
    assert.equal(followSavedCode({ kind: 'none' }), null);
    // forgotten: locked, and no saved code
    assert.deepEqual(followSavedCode({ kind: 'forgotten' }), { savedCode: null });
    // another tab saved a code: locked, and that code is this tab's saved code from now on (which it asks about)
    assert.deepEqual(followSavedCode({ kind: 'code', code: ADVANCED }), { savedCode: ADVANCED });
    // read from the "storage" event of a tab that had no code, and of one that had another
    for (const mine of [null, MEMBER]) {
      assert.deepEqual(followSavedCode(savedCodeChange(SAVED_CODE_KEY, JSON.stringify({ code: ADVANCED }), mine)), { savedCode: ADVANCED }, String(mine));
    }
    assert.equal(followSavedCode(savedCodeChange(SAVED_CODE_KEY, JSON.stringify({ code: MEMBER }), MEMBER)), null);
    assert.equal(followSavedCode(savedCodeChange('something-else', null, MEMBER)), null);
  });

  // ---------------------------------------------------------------------------------------------
  // A pretend browser: one memory, some tabs, and a server whose answers the test lets through
  // one by one (so that an answer can be held back while something else happens).
  //
  // A tab here does what the simulator screen does with a code (useMemberExamples.ts), step for
  // step, and takes every decision from the functions under test. `Rules` says which ones:
  // TODAY's, or the ones the screen had BEFORE - written out below - with which the three faults
  // of the first version can be played again.
  // ---------------------------------------------------------------------------------------------
  interface Rules {
    /**
     * What a tab does about a change of the saved code: nothing (null); or it locks, takes
     * `savedCode` for its saved code and asks about it (null: no code) - as at the start of a
     * visit; or, as it was before, it only asks about the code (`onlyAsk`).
     */
    follow: (change: SavedCodeChange) => { savedCode: string | null } | { onlyAsk: string } | null;
    answerUse: (about: CodeAsked, code: string, inMemory: string | null) => CodeAnswerUse;
    /** whether a refusal takes the saved code out of the browser's memory */
    dropsSaved: (about: CodeAsked, outcome: UnlockOutcome) => boolean;
  }
  const TODAY: Rules = { follow: followSavedCode, answerUse: codeAnswerUse, dropsSaved: dropsSavedCode };
  /** Before: every tab wrote every accepted code back, no tab looked into the memory again, a code that was only followed was nobody's saved code, and a refused saved code stayed in the memory. */
  const BEFORE: Rules = {
    follow: (change) => (change.kind === 'none' ? null : change.kind === 'forgotten' ? { savedCode: null } : { onlyAsk: change.code }),
    answerUse: () => ({ kind: 'take', save: true }),
    dropsSaved: () => false,
  };

  /** "no": the server does not accept the code ("invalid-code"); "paused": it is paused for now */
  type Reply = 'yes' | 'no' | 'paused' | 'not reached';
  interface Question {
    tab: Tab;
    number: number;
    code: string;
    about: CodeAsked;
  }

  class Browser {
    /** the text under SAVED_CODE_KEY, or null */
    memory: string | null = null;
    readonly tabs: Tab[] = [];
    /** the questions that are on their way to the server, oldest first */
    readonly onTheWay: Question[] = [];
    /** how many questions were sent in all */
    sent = 0;
    constructor(readonly rules: Rules) {}

    open(): Tab {
      const tab = new Tab(this);
      this.tabs.push(tab);
      return tab;
    }
    /** (the browser tells every OTHER tab, and only when something changed) */
    write(by: Tab, code: string): void {
      const text = JSON.stringify({ code });
      if (text === this.memory) return;
      this.memory = text;
      for (const tab of this.tabs) if (tab !== by) tab.onStorage(SAVED_CODE_KEY, text);
    }
    remove(by: Tab): void {
      if (this.memory === null) return;
      this.memory = null;
      for (const tab of this.tabs) if (tab !== by) tab.onStorage(SAVED_CODE_KEY, null);
    }
    get saved(): string | null {
      return savedCodeIn(this.memory);
    }
    /** The answer to the oldest question of this tab arrives. */
    answer(tab: Tab, reply: Reply = 'yes'): void {
      const at = this.onTheWay.findIndex((question) => question.tab === tab);
      assert.ok(at >= 0, 'a question of this tab is on its way');
      const [question] = this.onTheWay.splice(at, 1);
      tab.onAnswer(question, reply);
    }
    /** Every answer arrives, oldest first, until no question is on its way. Gives up after `most` answers: says how many arrived. */
    settle(most = 300): number {
      let arrived = 0;
      while (this.onTheWay.length > 0 && arrived < most) {
        const question = this.onTheWay.shift() as Question;
        question.tab.onAnswer(question, 'yes');
        arrived++;
      }
      return arrived;
    }
  }

  class Tab {
    /** the code this tab takes for the saved one ("Saved on this device", "Try again") */
    saved: string | null;
    /** the code whose examples are open here */
    open: string | null = null;
    phase: 'none' | 'checking' | 'unlocked' | 'rejected' | 'unreachable' = 'none';
    about: CodeAsked = 'saved';
    private latest = 0;

    constructor(private readonly browser: Browser) {
      // the start of a visit: the saved code is checked again
      this.saved = browser.saved;
      if (this.saved !== null) this.ask(this.saved, 'saved');
    }
    /** a code is typed and sent ("Unlock", or "Use this code") */
    type(code: string): void {
      this.ask(code, 'typed');
    }
    /** "Forget this code on this device" */
    forget(): void {
      this.browser.remove(this);
      this.lock();
    }
    /** "Try again" is on the screen (see ExamplesDialog.tsx) ... */
    get offersTryAgain(): boolean {
      return this.saved !== null && this.open === null && this.about === 'saved' && this.phase === 'unreachable';
    }
    /** ... and is pressed */
    tryAgain(): void {
      assert.ok(this.offersTryAgain, '"Try again" is on the screen');
      this.ask(this.saved as string, 'saved');
    }
    onStorage(key: string | null, newValue: string | null): void {
      this.follow(savedCodeChange(key, newValue, this.saved));
    }
    onAnswer(question: Question, reply: Reply): void {
      // (only the answer to the latest question counts)
      if (question.number !== this.latest) return;
      const use = this.browser.rules.answerUse(question.about, question.code, this.browser.saved);
      if (use.kind === 'drop') {
        this.follow(use.change);
        return;
      }
      this.about = question.about;
      if (reply === 'yes') {
        this.open = question.code;
        this.saved = question.code;
        if (use.save) this.browser.write(this, question.code);
        this.phase = 'unlocked';
      } else if (reply === 'not reached') {
        this.phase = 'unreachable';
      } else {
        this.phase = 'rejected';
        const outcome: UnlockOutcome = reply === 'paused' ? { kind: 'rejected', paused: true } : { kind: 'rejected', wrong: true };
        if (this.browser.rules.dropsSaved(question.about, outcome)) {
          this.browser.remove(this);
          this.saved = null;
        }
      }
    }
    private ask(code: string, about: CodeAsked): void {
      this.phase = 'checking';
      this.about = about;
      this.browser.sent++;
      this.browser.onTheWay.push({ tab: this, number: ++this.latest, code, about });
    }
    private lock(): void {
      this.latest++;
      this.open = null;
      this.saved = null;
      this.phase = 'none';
      this.about = 'saved';
    }
    private follow(change: SavedCodeChange): void {
      const follows = this.browser.rules.follow(change);
      if (follows === null) return;
      if ('onlyAsk' in follows) {
        // (before: what was open stayed open, and the code was nobody's saved code while the server was asked)
        this.ask(follows.onlyAsk, 'saved');
        return;
      }
      this.lock();
      if (follows.savedCode !== null) {
        this.saved = follows.savedCode;
        this.ask(follows.savedCode, 'saved');
      }
    }
  }

  /** What the tabs show, and what the memory holds: "open ADVANCED | locked | memory: ADVANCED". */
  const picture = (browser: Browser): string =>
    [...browser.tabs.map((tab) => (tab.open === null ? 'locked' : `open ${tab.open}`)), `memory: ${browser.saved ?? 'nothing'}`].join(' | ');

  /** One code accepted in the first of `count` tabs, and every other tab has followed. */
  function allOpenWith(code: string, count: number, rules: Rules): Browser {
    const browser = new Browser(rules);
    const tabs = Array.from({ length: count }, () => browser.open());
    tabs[0].type(code);
    browser.settle();
    assert.equal(picture(browser), [...tabs.map(() => `open ${code}`), `memory: ${code}`].join(' | '));
    return browser;
  }

  test('"Forget" stays forgotten: a tab that was still asking about the code does not bring it back', () => {
    const play = (rules: Rules): string => {
      const browser = new Browser(rules);
      const [first, second] = [browser.open(), browser.open()];
      // the code is accepted in the first tab; the second tab starts asking about it - and its answer is held back
      first.type(ADVANCED);
      browser.answer(first);
      assert.equal(browser.onTheWay.length, 1, 'the second tab is asking');
      // "Forget this code on this device" in the first tab, right away
      first.forget();
      assert.equal(picture(browser), 'locked | locked | memory: nothing');
      // now the held answer arrives, and whatever follows from it
      browser.settle();
      return picture(browser);
    };
    assert.equal(play(TODAY), 'locked | locked | memory: nothing');
    // (the fault this test is for, played with the rules of before: the code is back in the memory and both tabs are open again)
    assert.equal(play(BEFORE), `open ${ADVANCED} | open ${ADVANCED} | memory: ${ADVANCED}`);
  });

  test('a saved code that the server does not accept any more is forgotten by the browser: every tab locks, and no visit sends it again - a paused code, and one that could not be checked, stay', () => {
    const play = (rules: Rules, reply: Reply): { picture: string; sentLater: number } => {
      const browser = new Browser(rules);
      // a code saved on an earlier visit: each new tab asks about it
      browser.memory = JSON.stringify({ code: MEMBER });
      const [first, second] = [browser.open(), browser.open()];
      assert.equal(browser.onTheWay.length, 2);
      browser.answer(first, reply);
      browser.answer(second, reply);
      // the next visit
      const sent = browser.sent;
      browser.open();
      return { picture: picture(browser), sentLater: browser.sent - sent };
    };
    assert.deepEqual(play(TODAY, 'no'), { picture: 'locked | locked | locked | memory: nothing', sentLater: 0 });
    for (const reply of ['paused', 'not reached'] as const) {
      assert.deepEqual(play(TODAY, reply), { picture: `locked | locked | locked | memory: ${MEMBER}`, sentLater: 1 }, reply);
    }
    // (with the rules of before, a code that is not accepted any more was sent again at every visit, in every game)
    assert.deepEqual(play(BEFORE, 'no'), { picture: `locked | locked | locked | memory: ${MEMBER}`, sentLater: 1 });
  });

  test('a refusal of a TYPED code leaves the saved code alone - in this tab and in the memory', () => {
    const browser = allOpenWith(ADVANCED, 2, TODAY);
    browser.tabs[0].type(MEMBER);
    browser.answer(browser.tabs[0], 'no');
    assert.equal(picture(browser), `open ${ADVANCED} | open ${ADVANCED} | memory: ${ADVANCED}`);
    assert.equal(browser.tabs[0].saved, ADVANCED);
  });

  test('a tab that follows never writes: forgetting in a tab that only followed locks every tab, and nothing comes back', () => {
    const browser = allOpenWith(ADVANCED, 3, TODAY);
    const sent = browser.sent;
    browser.tabs[2].forget();
    assert.equal(picture(browser), 'locked | locked | locked | memory: nothing');
    assert.equal(browser.settle(), 0);
    assert.equal(browser.sent, sent, 'forgetting asks the server nothing');
  });

  test('three tabs and two right codes come to rest: no tab puts an older code over a newer one', () => {
    const play = (rules: Rules): { arrived: number; picture: string } => {
      const browser = allOpenWith(ADVANCED, 3, rules);
      const [first, second, third] = browser.tabs;
      // 1. "Use a different code" in the first tab: the member code. The other two start asking about it
      first.type(MEMBER);
      browser.answer(first);
      // 2. the second tab has followed, and goes back to the advanced code - while the answer to the third tab hangs
      browser.answer(second);
      second.type(ADVANCED);
      browser.answer(second);
      // 3. now the answer to the third tab arrives after all, and every answer after it
      browser.answer(third);
      return { arrived: browser.settle(300), picture: picture(browser) };
    };
    const today = play(TODAY);
    assert.ok(today.arrived <= 3, `${today.arrived} more answers, then nothing is on its way`);
    assert.equal(today.picture, `open ${ADVANCED} | open ${ADVANCED} | open ${ADVANCED} | memory: ${ADVANCED}`);
    // (with the rules of before the tabs never stop asking each other: 300 answers later questions are still on their way)
    assert.equal(play(BEFORE).arrived, 300);
  });

  test('one action, at most one question per other tab - with two, three and four tabs', () => {
    for (const count of [2, 3, 4]) {
      const browser = allOpenWith(MEMBER, count, TODAY);
      // (the first code: one question of the tab it was typed in, one of every other tab)
      assert.equal(browser.sent, count, `${count} tabs: the first code`);
      // "Use a different code" in the last tab
      browser.tabs[count - 1].type(ADVANCED);
      browser.settle();
      assert.equal(browser.sent, 2 * count, `${count} tabs: a different code`);
      assert.equal(picture(browser), [...browser.tabs.map(() => `open ${ADVANCED}`), `memory: ${ADVANCED}`].join(' | '));
      // a wrong code typed in one tab is asked about by that tab alone, and changes nothing anywhere
      browser.tabs[0].type('FIRE-CCCC-4444');
      browser.answer(browser.tabs[0], 'no');
      assert.equal(browser.settle(), 0);
      assert.equal(browser.sent, 2 * count + 1, `${count} tabs: a wrong code`);
      assert.equal(browser.saved, ADVANCED);
      // forgetting: no question at all
      browser.tabs[0].forget();
      assert.equal(browser.settle(), 0);
      assert.equal(browser.sent, 2 * count + 1, `${count} tabs: forgetting`);
      assert.equal(picture(browser), [...browser.tabs.map(() => 'locked'), 'memory: nothing'].join(' | '));
    }
  });

  test('a tab that could not reach the website when another tab\'s code arrived has that code as its saved code: "Try again" is there and works', () => {
    const play = (rules: Rules): { saved: string | null; offersTryAgain: boolean; browser: Browser; second: Tab } => {
      const browser = new Browser(rules);
      const [first, second] = [browser.open(), browser.open()];
      first.type(MEMBER);
      browser.answer(first);
      // the second tab asks about the code, and the website cannot be reached
      browser.answer(second, 'not reached');
      assert.deepEqual([second.phase, second.about, second.open], ['unreachable', 'saved', null]);
      return { saved: second.saved, offersTryAgain: second.offersTryAgain, browser, second };
    };
    const { saved, offersTryAgain, browser, second } = play(TODAY);
    // the state of a tab that was loaded with the code in the memory: the window says "press Try again" and has the button (see examples-words.test.ts)
    assert.equal(saved, MEMBER);
    assert.ok(offersTryAgain);
    second.tryAgain();
    browser.answer(second);
    assert.equal(picture(browser), `open ${MEMBER} | open ${MEMBER} | memory: ${MEMBER}`);
    // (the second tab only followed: it asked twice and wrote nothing, so the first tab was not asked to follow anything)
    assert.equal(browser.sent, 3);
    assert.equal(browser.settle(), 0);
    // while it waits for "Try again", forgetting in the first tab still locks it for good
    const again = play(TODAY);
    again.browser.tabs[0].forget();
    assert.deepEqual([again.second.saved, again.second.offersTryAgain, picture(again.browser)], [null, false, 'locked | locked | memory: nothing']);
    // (the fault, with the rules of before: the tab says "could not be checked" about a saved code it does not have - no button, nothing to ask again)
    const before = play(BEFORE);
    assert.deepEqual([before.saved, before.offersTryAgain], [null, false]);
  });

  test('a tab that follows another code closes what its own code had opened until the website has answered - also when it cannot be reached', () => {
    const browser = allOpenWith(ADVANCED, 2, TODAY);
    const [first, second] = browser.tabs;
    // the advanced code gives way to a member code in the first tab ...
    first.type(MEMBER);
    browser.answer(first);
    // ... and the second tab stands as it would after a load with that code: nothing of the advanced code is open while it asks
    assert.deepEqual([second.open, second.saved, second.phase, second.about], [null, MEMBER, 'checking', 'saved']);
    browser.answer(second, 'not reached');
    assert.deepEqual([second.open, second.saved, second.offersTryAgain], [null, MEMBER, true]);
    second.tryAgain();
    browser.settle();
    assert.equal(picture(browser), `open ${MEMBER} | open ${MEMBER} | memory: ${MEMBER}`);
  });

  test('the saved code was replaced while a tab asked about it at the start of a visit: the tab ends on the code that is saved', () => {
    const browser = new Browser(TODAY);
    const first = browser.open();
    first.type(MEMBER);
    browser.settle();
    // a new tab is loaded and asks about the saved code; meanwhile the first tab changes to the advanced code
    const second = browser.open();
    assert.deepEqual([second.saved, second.phase], [MEMBER, 'checking']);
    first.type(ADVANCED);
    browser.answer(first);
    browser.settle();
    assert.equal(picture(browser), `open ${ADVANCED} | open ${ADVANCED} | memory: ${ADVANCED}`);
    // a tab whose "storage" event got lost finds out when its answer comes: the memory decides
    const third = browser.open();
    browser.memory = null;
    browser.answer(third);
    assert.deepEqual([third.open, third.saved, third.phase], [null, null, 'none']);
  });
});

describe('from 12 December 2026: running needs a code (the run gate)', () => {
  const DAY = 86_400_000;
  const BEFORE = RUN_LOCK_FROM - 1;
  const ON = RUN_LOCK_FROM;

  test('the answer says whether running needs a code: `lock` counts only when it is exactly true', () => {
    const good = answer(true, [card('a')], [example('a')]);
    const lockOf = (body: unknown): boolean | undefined => {
      const outcome = readUnlockAnswer(200, body);
      return outcome.kind === 'examples' ? outcome.lock : undefined;
    };
    assert.equal(lockOf({ ...good, lock: true }), true);
    for (const notTrue of [undefined, false, 'true', 1, null, {}]) assert.equal(lockOf({ ...good, lock: notTrue }), false, JSON.stringify(notTrue));
    // a visitor's answer carries it too
    assert.equal(lockOf({ ...answer(false, [card('hello')], []), lock: true }), true);
  });

  test('a paused code is a refusal that says so; nothing else is called paused', () => {
    assert.deepEqual(readUnlockAnswer(403, { ok: false, reason: 'code-paused' }), { kind: 'rejected', paused: true });
    assert.deepEqual(readUnlockAnswer(403, { ok: false, reason: 'invalid-code' }), { kind: 'rejected', wrong: true });
    // the reason counts only on a 403, as every other refusal
    assert.deepEqual(readUnlockAnswer(200, { ok: false, reason: 'code-paused' }), { kind: 'unreachable' });
    assert.deepEqual(readUnlockAnswer(500, { ok: false, reason: 'code-paused' }), { kind: 'unreachable' });
  });

  test('the gate: before the date nothing changes for anybody - also while the website has not answered, or never does', () => {
    for (const phase of ['none', 'checking', 'unlocked', 'rejected', 'busy', 'unreachable'] as const) {
      for (const openList of ['loading', 'ready', 'unreachable'] as const) {
        for (const recently of [false, true]) {
          assert.equal(runGate({ preview: false, lock: null, phase, openList, acceptedRecently: recently, deviceNow: BEFORE }), 'yes', `${phase}/${openList}`);
          assert.equal(runGate({ preview: false, lock: false, phase, openList, acceptedRecently: recently, deviceNow: ON + 30 * DAY }), 'yes', `the website says no lock: ${phase}/${openList}`);
        }
      }
    }
  });

  test('the gate when running needs a code (the website says so, or ?lock=preview): an accepted code runs, a code being checked waits, nothing else runs', () => {
    for (const asked of [
      { preview: false, lock: true, deviceNow: BEFORE },
      { preview: true, lock: false, deviceNow: BEFORE },
      { preview: true, lock: null, deviceNow: BEFORE },
    ]) {
      const gate = (phase: Parameters<typeof runGate>[0]['phase'], acceptedHere = false, openList: 'loading' | 'ready' | 'unreachable' = 'ready') =>
        runGate({ ...asked, phase, openList, acceptedRecently: acceptedHere });
      const where = JSON.stringify(asked);
      assert.equal(gate('unlocked'), 'yes', where);
      assert.equal(gate('checking'), 'checking', where);
      assert.equal(gate('none'), 'no', where);
      assert.equal(gate('none', false, 'loading'), 'no', `${where}: the open list being asked for changes nothing once the lock is known`);
      assert.equal(gate('rejected'), 'no', where);
      assert.equal(gate('rejected', true), 'no', `${where}: a refused code never runs, accepted here or not`);
      // could not be checked: runs only when this device saw it accepted in the last 14 days
      for (const phase of ['unreachable', 'busy'] as const) {
        assert.equal(gate(phase), 'no', `${where}: ${phase}`);
        assert.equal(gate(phase, true), 'yes', `${where}: ${phase}, accepted here`);
      }
    }
  });

  test('the gate when the website has not answered yet, from the date: the device clock decides - wait while asking, then locked', () => {
    const gate = (phase: Parameters<typeof runGate>[0]['phase'], openList: 'loading' | 'ready' | 'unreachable', acceptedHere = false) =>
      runGate({ preview: false, lock: null, phase, openList, acceptedRecently: acceptedHere, deviceNow: ON });
    assert.equal(gate('none', 'loading'), 'checking');
    assert.equal(gate('checking', 'ready'), 'checking');
    assert.equal(gate('checking', 'unreachable'), 'checking');
    assert.equal(gate('none', 'unreachable'), 'no');
    assert.equal(gate('unreachable', 'unreachable'), 'no');
    assert.equal(gate('unreachable', 'unreachable', true), 'yes', 'accepted on this device in the last 14 days');
    assert.equal(gate('rejected', 'unreachable', true), 'no');
    // the edge of the date, by the device's clock
    assert.equal(runGate({ preview: false, lock: null, phase: 'none', openList: 'unreachable', acceptedRecently: false, deviceNow: ON - 1 }), 'yes');
  });

  test('?lock=preview in the address: only that exact word, read without ever throwing', () => {
    assert.equal(lockPreview('?lock=preview'), true);
    assert.equal(lockPreview('?a=1&lock=preview'), true);
    for (const other of ['', '?lock=Preview', '?lock=on', '?preview', '?lock=preview2', '?lock']) assert.equal(lockPreview(other), false, other);
  });

  test('"accepted on this device": its own key, the code and the device date; 14 days and not one more', () => {
    assert.equal(ACCEPTED_KEY, 'mbot2-sim:simulator:code-accepted');
    assert.notEqual(ACCEPTED_KEY, SAVED_CODE_KEY);
    assert.equal(ACCEPTED_DAYS, 14);
    const noon = new Date(2026, 11, 12, 12, 0, 0).getTime();
    assert.deepEqual(acceptedNote('fire 7k2m 9qxd', noon), { code: 'FIRE-7K2M-9QXD', on: '2026-12-12' });
    assert.equal(deviceDay(new Date(2026, 0, 5, 23, 59).getTime()), '2026-01-05');
    const note = acceptedNote('FIRE-7K2M-9QXD', noon);
    const daysLater = (days: number, hour = 12) => new Date(2026, 11, 12 + days, hour, 0, 0).getTime();
    assert.equal(acceptedRecently(note, 'FIRE-7K2M-9QXD', noon), true);
    assert.equal(acceptedRecently(note, 'fire-7k2m-9qxd', daysLater(14, 23)), true, 'the 14th day, to its last hour');
    assert.equal(acceptedRecently(note, 'FIRE-7K2M-9QXD', daysLater(15, 0)), false, 'the 15th day');
    assert.equal(acceptedRecently(note, 'FIRE-7K2M-9QXD', daysLater(-1)), false, 'a note from the future');
    assert.equal(acceptedRecently(note, 'FIRE-2222-2222', noon), false, 'another code');
    assert.equal(acceptedRecently(note, null, noon), false, 'no code');
    for (const broken of [null, 'text', {}, { code: 'FIRE-7K2M-9QXD' }, { code: 'no code', on: '2026-12-12' }, { code: 'FIRE-7K2M-9QXD', on: '12/12/2026' }]) {
      assert.equal(isAcceptedNote(broken), false, JSON.stringify(broken));
      assert.equal(acceptedRecently(broken, 'FIRE-7K2M-9QXD', noon), false, JSON.stringify(broken));
    }
  });

  test('"accepted on this device" is noted only for a "yes" that carries the lock: a "yes" before the date notes nothing and takes out a note of that code', () => {
    const now = new Date(2026, 11, 12, 12).getTime();
    // a "yes" with the lock: the note is written
    assert.deepEqual(noteAfterYes(true, 'fire 7k2m 9qxd', now, null), { kind: 'write', note: { code: 'FIRE-7K2M-9QXD', on: '2026-12-12' } });
    // a "yes" without the lock (before the date, or the switch off): nothing is written
    assert.deepEqual(noteAfterYes(false, CODE, now, null), { kind: 'keep' });
    // ... and a note of that very code is taken out
    assert.deepEqual(noteAfterYes(false, CODE, now, { code: CODE, on: '2026-12-09' }), { kind: 'remove' });
    // a note of another code is left alone
    assert.deepEqual(noteAfterYes(false, CODE, now, { code: 'FIRE-7K2M-9QXD', on: '2026-12-12' }), { kind: 'keep' });
  });

  test('"accepted on this device": a note dated before the day of the lock never counts as recent (security-F1)', () => {
    const lockDay = deviceDay(RUN_LOCK_FROM);
    const before = new Date(RUN_LOCK_FROM - 3 * DAY);
    const old = { code: CODE, on: deviceDay(before.getTime()) };
    assert.ok(old.on < lockDay);
    for (const later of [ON, ON + DAY, ON + 10 * DAY]) assert.equal(acceptedRecently(old, CODE, later), false, new Date(later).toISOString());
    // a note of the day of the lock (by this device's date) still counts
    assert.equal(acceptedRecently({ code: CODE, on: lockDay }, CODE, ON + DAY), true);
    // and a code that could not be checked with such an old note does not run
    assert.equal(runGate({ preview: false, lock: null, phase: 'unreachable', openList: 'unreachable', acceptedRecently: acceptedRecently(old, CODE, ON + DAY), deviceNow: ON + DAY }), 'no');
  });

  test('"accepted on this device" is written, read and cleared without ever throwing - also when the browser refuses its storage', () => {
    const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const kept = new Map<string, string>();
    const working = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) };
    const refusing = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    try {
      Object.defineProperty(globalThis, 'localStorage', { value: working, configurable: true, writable: true });
      const noon = new Date(2026, 11, 12, 12).getTime();
      assert.equal(saveJson(ACCEPTED_KEY, acceptedNote(CODE, noon)), true);
      assert.deepEqual(loadJson(ACCEPTED_KEY, isAcceptedNote), { code: CODE, on: '2026-12-12' });
      assert.equal(acceptedRecently(loadJson(ACCEPTED_KEY, isAcceptedNote), CODE, noon), true);
      removeKey(ACCEPTED_KEY);
      assert.equal(loadJson(ACCEPTED_KEY, isAcceptedNote), null);
      assert.equal(kept.size, 0, 'nothing else was written');

      Object.defineProperty(globalThis, 'localStorage', { value: refusing, configurable: true, writable: true });
      assert.equal(saveJson(ACCEPTED_KEY, acceptedNote(CODE, noon)), false);
      assert.equal(loadJson(ACCEPTED_KEY, isAcceptedNote), null);
      assert.doesNotThrow(() => removeKey(ACCEPTED_KEY));
      assert.equal(acceptedRecently(loadJson(ACCEPTED_KEY, isAcceptedNote), CODE, noon), false, 'no note: a code that cannot be checked does not run');
    } finally {
      if (was) Object.defineProperty(globalThis, 'localStorage', was);
      else delete (globalThis as { localStorage?: unknown }).localStorage;
    }
  });
});
