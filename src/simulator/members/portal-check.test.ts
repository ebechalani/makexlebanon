/**
 * The website's server asks the registration portal about a student's code (portal-check.ts):
 * what it sends, how it reads every kind of answer, the budget of questions, the two settings
 * that only a private copy reads, and that no log line ever holds the code or the secret.
 *
 * Every secret and every code here is made up for the test. No request leaves this process:
 * the portal is a pretend `fetch`.
 */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { EXAMPLES_GAMES } from '../ui/member-unlock';
import { ALL_GAMES } from './all-examples';
import { CODE_ALPHABET, CODE_LENGTH } from './code-format.mjs';
import { askPortal, beirutDay, PORTAL_CHECK_URL, PORTAL_PLACES, PORTAL_TIMEOUT_MS, PortalBudget, RECENT_OK_MS, RecentOk, runLockFrom, runLockSwitchedOff, strongSecret, type PortalVerdict } from './portal-check';
import { RUN_LOCK_FROM } from './run-lock-date';
import { GAME_NAME_PATTERN, mistakesInSetup, type PortalAnswer, type RecentPortalOk } from './unlock';

const HERE = path.dirname(fileURLToPath(import.meta.url));

/** A made-up secret that meets the rule (and a made-up code of the right shape). */
const SECRET = 'test-only-secret-0123456789-abcdefghjkmnpq';
const CODE = 'FIRE-7K2M-9QXD';

/** The two names of a verdict must stay the same list: unlock.ts cannot import portal-check.ts. */
const sameVerdicts: [PortalVerdict] extends [PortalAnswer] ? ([PortalAnswer] extends [PortalVerdict] ? true : never) : never = true;

interface Call {
  url: string;
  init: RequestInit;
}

/** A pretend portal: answers every question with `answer`, and writes down what it was asked. */
function portal(answer: (call: Call) => Response | Promise<Response>): { fetch: typeof fetch; calls: Call[] } {
  const calls: Call[] = [];
  const fake = (async (url: string | URL | Request, init?: RequestInit) => {
    const call = { url: String(url), init: init ?? {} };
    calls.push(call);
    return answer(call);
  }) as typeof fetch;
  return { fetch: fake, calls };
}

const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

/** Everything written to the console while `run` runs. */
async function logsOf<T>(run: () => Promise<T>): Promise<{ result: T; lines: string[] }> {
  const lines: string[] = [];
  const keep = (...parts: unknown[]) => void lines.push(parts.map(String).join(' '));
  const spies = (['log', 'info', 'warn', 'error'] as const).map((name) => mock.method(console, name, keep));
  try {
    return { result: await run(), lines };
  } finally {
    for (const spy of spies) spy.mock.restore();
  }
}

const SETTINGS = ['SIMULATOR_CHECK_SECRET', 'SIMULATOR_CHECK_URL', 'SIMULATOR_RUN_LOCK_FROM', 'SIMULATOR_RUN_LOCK', 'VERCEL'] as const;
let before: Record<string, string | undefined> = {};
beforeEach(() => {
  before = Object.fromEntries(SETTINGS.map((name) => [name, process.env[name]]));
  for (const name of SETTINGS) delete process.env[name];
  process.env.SIMULATOR_CHECK_SECRET = SECRET;
});
afterEach(() => {
  for (const name of SETTINGS) {
    if (before[name] === undefined) delete process.env[name];
    else process.env[name] = before[name];
  }
});

describe('the question to the portal', () => {
  test('one POST to the portal\'s address, with the secret as a bearer, JSON, the 8 characters and the game - nothing else', async () => {
    assert.equal(sameVerdicts, true);
    assert.equal(PORTAL_CHECK_URL, 'https://make-x2026.vercel.app/api/registration/simulator/check');
    const { fetch, calls } = portal(() => json(200, { verdict: 'ok' }));
    assert.equal(await askPortal(CODE, 'fire-chief', fetch, new PortalBudget()), 'ok');
    assert.equal(calls.length, 1);
    const [{ url, init }] = calls;
    assert.equal(url, PORTAL_CHECK_URL);
    assert.equal(init.method, 'POST');
    assert.deepEqual(init.headers, { Authorization: `Bearer ${SECRET}`, 'Content-Type': 'application/json' });
    assert.equal(init.body, '{"code":"7K2M9QXD","game":"fire-chief"}');
    assert.equal(init.redirect, 'manual', 'a page that sends us on is not an answer');
    assert.ok(init.signal instanceof AbortSignal);
  });

  test('a code typed in small letters, with spaces or without FIRE, goes as its 8 capitals', async () => {
    for (const typed of ['fire 7k2m 9qxd', '7K2M9QXD', ' FIRE-7K2M-9QXD ']) {
      const { fetch, calls } = portal(() => json(200, { verdict: 'unknown' }));
      assert.equal(await askPortal(typed, 'drone', fetch, new PortalBudget()), 'unknown');
      assert.equal(calls[0].init.body, '{"code":"7K2M9QXD","game":"drone"}', typed);
    }
  });

  test('each of the three words of the portal is read as it is', async () => {
    for (const verdict of ['ok', 'unknown', 'paused'] as const) {
      const { fetch } = portal(() => json(200, { verdict }));
      assert.equal(await askPortal(CODE, 'fire-cadet', fetch, new PortalBudget()), verdict);
    }
  });

  test('anything else is "unreachable": 401, 400, 405, 413, 415, 500, 503, a page of HTML, an unknown word, no word, not JSON, a redirect', async () => {
    const answers: Array<[string, () => Response]> = [
      ['401', () => json(401, { error: 'This request was refused.' })],
      ['400', () => json(400, { error: 'This request was refused.' })],
      ['405', () => new Response(null, { status: 405 })],
      ['413', () => json(413, { error: 'The request is too large.' })],
      ['415', () => json(415, { error: 'Send the data as JSON.' })],
      ['500', () => json(500, { error: 'Something went wrong. Please try again.' })],
      ['503', () => json(503, { error: 'Registration is not set up yet.' })],
      ['HTML', () => new Response('<!doctype html><title>Just a moment...</title>', { status: 200, headers: { 'Content-Type': 'text/html' } })],
      ['unknown word', () => json(200, { verdict: 'maybe' })],
      ['no word', () => json(200, { ok: true })],
      ['a list', () => json(200, ['ok'])],
      ['the word alone', () => json(200, 'ok')],
      ['redirect', () => new Response(null, { status: 302, headers: { Location: 'https://example.invalid/' } })],
    ];
    for (const [why, answer] of answers) {
      const { fetch } = portal(answer);
      const { result, lines } = await logsOf(() => askPortal(CODE, 'fire-chief', fetch, new PortalBudget()));
      assert.equal(result, 'unreachable', why);
      assert.equal(lines.length, 1, `${why}: one log line`);
      assert.match(lines[0], /^\[simulator\] portal check failed: (status \d{3}|bad answer)$/, why);
    }
  });

  test('the portal\'s own "too many questions" (429) - or a firewall\'s - is "busy": a moment to wait, never "unreachable"', async () => {
    for (const answer of [() => json(429, { error: 'Too many requests.' }), () => new Response('<!doctype html><title>Slow down</title>', { status: 429, headers: { 'Retry-After': '30' } })]) {
      const { fetch } = portal(answer);
      const { result, lines } = await logsOf(() => askPortal(CODE, 'fire-chief', fetch, new PortalBudget()));
      assert.equal(result, 'busy');
      assert.deepEqual(lines, ['[simulator] portal check failed: status 429']);
    }
  });

  test('a broken connection is "unreachable", and the log says "network"', async () => {
    const { fetch } = portal(() => {
      throw new TypeError('fetch failed');
    });
    const { result, lines } = await logsOf(() => askPortal(CODE, 'fire-chief', fetch, new PortalBudget()));
    assert.equal(result, 'unreachable');
    assert.deepEqual(lines, ['[simulator] portal check failed: network']);
  });

  test(`no answer within ${PORTAL_TIMEOUT_MS / 1000} s: the question is given up, "unreachable", and the log says "timeout"`, async () => {
    assert.equal(PORTAL_TIMEOUT_MS, 5_000);
    mock.timers.enable({ apis: ['setTimeout'] });
    try {
      let aborted = false;
      const { fetch } = portal(
        ({ init }) =>
          new Promise<Response>((_resolve, reject) => {
            init.signal?.addEventListener('abort', () => {
              aborted = true;
              reject(new DOMException('aborted', 'AbortError'));
            });
          }),
      );
      const lines: string[] = [];
      const spy = mock.method(console, 'error', (line: string) => void lines.push(line));
      const asked = askPortal(CODE, 'fire-chief', fetch, new PortalBudget());
      await Promise.resolve();
      mock.timers.tick(PORTAL_TIMEOUT_MS - 1);
      await Promise.resolve();
      assert.equal(aborted, false, 'not before 5 s');
      mock.timers.tick(1);
      assert.equal(await asked, 'unreachable');
      spy.mock.restore();
      assert.equal(aborted, true);
      assert.deepEqual(lines, ['[simulator] portal check failed: timeout']);
    } finally {
      mock.timers.reset();
    }
  });

  test('no secret, or a weak one: nothing is sent, "unreachable" - and the secret is never written anywhere', async () => {
    for (const weak of [undefined, '', 'short-secret', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 'abababababababababababababababab12', `${SECRET}-MakeX`]) {
      if (weak === undefined) delete process.env.SIMULATOR_CHECK_SECRET;
      else process.env.SIMULATOR_CHECK_SECRET = weak;
      const { fetch, calls } = portal(() => json(200, { verdict: 'ok' }));
      const { result, lines } = await logsOf(() => askPortal(CODE, 'fire-chief', fetch, new PortalBudget()));
      assert.equal(result, 'unreachable', String(weak));
      assert.equal(calls.length, 0, `${String(weak)}: nothing is sent`);
      for (const line of lines) {
        assert.ok(!line.includes('7K2M') && !line.includes('9QXD'), 'no code in a log line');
        if (weak) assert.ok(!line.includes(weak), 'no secret in a log line');
      }
    }
  });

  test('spaces and line breaks around the secret are not sent: the portal gets exactly the secret', async () => {
    for (const written of [`${SECRET}\n`, `  ${SECRET}  `, `\t${SECRET}\r\n`, `\r\n\t ${SECRET} \t\n`]) {
      process.env.SIMULATOR_CHECK_SECRET = written;
      const { fetch, calls } = portal(() => json(200, { verdict: 'ok' }));
      assert.equal(await askPortal(CODE, 'fire-chief', fetch, new PortalBudget()), 'ok', JSON.stringify(written));
      assert.equal((calls[0].init.headers as Record<string, string>).Authorization, `Bearer ${SECRET}`);
    }
  });

  test('nothing else is taken off the ends: a secret pasted with a no-break space, a byte order mark, a vertical tab, a form feed or another space of Unicode is weak - nothing is sent, rather than a secret changed', async () => {
    for (const odd of ['\u00a0', '\ufeff', '\u000b', '\u000c', '\u3000', '\u2028', '\u2029', '\u0085', '\u200b']) {
      for (const written of [`${SECRET}${odd}`, `${odd}${SECRET}`, `\n${SECRET}${odd}\n`]) {
        process.env.SIMULATOR_CHECK_SECRET = written;
        assert.equal(strongSecret(written), false, JSON.stringify(written));
        const { fetch, calls } = portal(() => json(200, { verdict: 'ok' }));
        const { result } = await logsOf(() => askPortal(CODE, 'fire-chief', fetch, new PortalBudget()));
        assert.equal(result, 'unreachable', JSON.stringify(written));
        assert.equal(calls.length, 0, `${JSON.stringify(written)}: nothing is sent`);
      }
    }
  });

  test('the rule for a secret: 32 characters, 12 different ones, not "makex" in any letter case', () => {
    assert.equal(strongSecret(SECRET), true);
    assert.equal(strongSecret(undefined), false);
    assert.equal(strongSecret('0123456789abcdefghijk0123456789'), false, '31 characters');
    assert.equal(strongSecret('0123456789abcdefghijk0123456789a'), true, '32 characters');
    assert.equal(strongSecret('0123456789a0123456789a0123456789a'), false, '11 different characters');
    assert.equal(strongSecret('0123456789ab0123456789ab0123456789ab'), true, '12 different characters');
    for (const word of ['makex', 'MakeX', 'MAKEX', 'mAkEx']) assert.equal(strongSecret(`0123456789abcdefghijk-${word}-0123456789`), false, word);
  });

  test('... made of printable ASCII only, once the spaces and line breaks at both ends are taken off: anything else cannot travel in the header unchanged', () => {
    // at both ends: they do not count - tabs, spaces, CR and LF, and nothing else
    assert.equal(strongSecret('  0123456789abcdefghijk0123456789a\n'), true);
    assert.equal(strongSecret('\t\r\n 0123456789abcdefghijk0123456789a \r\n\t'), true);
    assert.equal(strongSecret('  0123456789abcdefghijk0123456789 \n'), false, '31 characters once they are taken off');
    for (const odd of ['\u00a0', '\ufeff', '\u000b', '\u000c', '\u3000', '\u2028']) {
      assert.equal(strongSecret(`0123456789abcdefghijk0123456789a${odd}`), false, `${JSON.stringify(odd)} at the end stays, and is no printable ASCII`);
      assert.equal(strongSecret(`${odd}0123456789abcdefghijk0123456789a`), false, `${JSON.stringify(odd)} at the start stays, and is no printable ASCII`);
    }
    // inside: a space is fine; a tab, a line break, an emoji, an Arabic letter, a letter with an accent are not, however long the rest
    assert.equal(strongSecret('0123456789ab 0123456789ab 0123456789ab'), true);
    for (const odd of ['\t', '\n', '\u{1F600}', '\u0645', '\u00e9', '\u00a0', '\u007f']) {
      assert.equal(strongSecret(`0123456789abcdefghijk${odd}0123456789abcdefghijk`), false, JSON.stringify(odd));
    }
    // the Kelvin sign: toLowerCase() makes a k of it - and it is not ASCII either
    assert.equal('MA\u212AEX'.toLowerCase(), 'makex');
    assert.equal(strongSecret('0123456789abcdefghijk-ma\u212Aex-0123456789'), false);
    // why: fetch refuses a character above 255 in a header - which would look like a broken connection
    assert.throws(() => new Headers({ Authorization: 'Bearer 0123456789abcdefghijk\u{1F600}' }), TypeError);
  });

  test('a log line never holds the code or the secret, whatever went wrong', async () => {
    const answers: Array<() => Response> = [() => json(401, {}), () => json(200, { verdict: 'nope' }), () => new Response('not json', { status: 200 })];
    for (const answer of answers) {
      const { fetch } = portal(answer);
      const { lines } = await logsOf(() => askPortal(CODE, 'fire-chief', fetch, new PortalBudget()));
      for (const line of lines) {
        for (const secret of [SECRET, '7K2M9QXD', '7K2M', '9QXD', CODE]) assert.ok(!line.includes(secret), `"${line}" holds nothing secret`);
      }
    }
  });

  test('a question of the wrong shape is never sent - and it is "busy", never "unreachable": a mistake of this side must not let a code in', async () => {
    for (const [code, game] of [
      ['not a code', 'fire-chief'],
      [CODE, 'Fire Chief'],
      [CODE, 'x'],
      [CODE, ''],
      [CODE, 'robot-en-f\u00eate'],
    ]) {
      const { fetch, calls } = portal(() => json(200, { verdict: 'ok' }));
      const { result, lines } = await logsOf(() => askPortal(code, game, fetch, new PortalBudget()));
      assert.equal(result, 'busy', `${code} ${game}`);
      assert.equal(calls.length, 0);
      assert.deepEqual(lines, ['[simulator] portal check failed: bad question']);
    }
  });
});

describe('the budget of questions to the portal', () => {
  test('at most 20 questions waiting at once: the 21st is "busy", and nothing is sent', async () => {
    const budget = new PortalBudget();
    assert.equal(budget.maxInFlight, 20);
    assert.equal(PORTAL_PLACES, 20, 'the places the route gives PortalShare (./unlock.ts) are these');
    assert.equal(budget.maxPerSecond, 50);
    const waiting: Array<() => void> = [];
    const { fetch, calls } = portal(() => new Promise<Response>((resolve) => waiting.push(() => resolve(json(200, { verdict: 'ok' })))));
    const asked = Array.from({ length: 20 }, () => askPortal(CODE, 'fire-chief', fetch, budget));
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls.length, 20);
    assert.equal(await askPortal(CODE, 'fire-chief', fetch, budget), 'busy');
    assert.equal(calls.length, 20, 'the 21st was not sent');
    // an answer comes in: a place is free again
    waiting.shift()?.();
    assert.equal(await asked[0], 'ok');
    const next = askPortal(CODE, 'fire-chief', fetch, budget);
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls.length, 21);
    for (const answer of waiting) answer();
    assert.deepEqual(await Promise.all([...asked.slice(1), next]), Array(20).fill('ok'));
  });

  test('askPortal\'s own budget - the one the route asks with - is one for the whole copy of the server and all its games, made once, with these places: the 21st question waiting at once is "busy", in any game, and nothing is sent', async () => {
    const source = readFileSync(path.join(HERE, 'portal-check.ts'), 'utf8');
    assert.equal(source.split('new PortalBudget(').length, 2, 'one budget, made once');
    assert.ok(source.includes('\nconst SHARED_BUDGET = new PortalBudget();\n'), 'with its 20 places and 50 questions a second');
    assert.ok(source.includes('budget: PortalBudget = SHARED_BUDGET): Promise<PortalVerdict> {'), 'and asked with when no budget is given');
    const waiting: Array<() => void> = [];
    const { fetch, calls } = portal(() => new Promise<Response>((resolve) => waiting.push(() => resolve(json(200, { verdict: 'ok' })))));
    // (no budget given, as the route asks - about two games, then a third)
    const asked = Array.from({ length: PORTAL_PLACES }, (_, i) => askPortal(CODE, i % 2 ? 'fire-rescue' : 'fire-chief', fetch));
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls.length, PORTAL_PLACES);
    assert.equal(await askPortal(CODE, 'drone', fetch), 'busy');
    assert.equal(calls.length, PORTAL_PLACES, 'the 21st was not sent');
    for (const answer of waiting) answer();
    assert.deepEqual(await Promise.all(asked), Array(PORTAL_PLACES).fill('ok'));
    // the answers are in: every place is free again
    const again = Array.from({ length: PORTAL_PLACES }, () => askPortal(CODE, 'fire-chief', fetch));
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(calls.length, 2 * PORTAL_PLACES);
    for (const answer of waiting.splice(0)) answer();
    assert.deepEqual(await Promise.all(again), Array(PORTAL_PLACES).fill('ok'));
  });

  test('at most 50 new questions in one second: the 51st is "busy" - and a second later there are 50 more', () => {
    const budget = new PortalBudget();
    const t = 1_000_000;
    for (let i = 0; i < 50; i++) {
      const release = budget.take(t + i);
      assert.ok(release, `question ${i + 1}`);
      release();
    }
    assert.equal(budget.take(t + 999), null, 'the 51st within the second');
    assert.ok(budget.take(t + 1000), 'the next second');
  });

  test('a question that failed gives its place back too; giving back twice changes nothing', async () => {
    const budget = new PortalBudget(1, 50);
    const { fetch } = portal(() => {
      throw new TypeError('fetch failed');
    });
    await logsOf(async () => {
      assert.equal(await askPortal(CODE, 'fire-chief', fetch, budget), 'unreachable');
      assert.equal(await askPortal(CODE, 'fire-chief', fetch, budget), 'unreachable', 'not "busy": the place was given back');
    });
    const release = budget.take(Date.now());
    assert.ok(release);
    release();
    release();
    assert.ok(budget.take(Date.now()), 'one place, free');
    assert.equal(budget.take(Date.now()), null, 'and only one');
  });
});

describe('the settings a private copy reads, and only a private copy', () => {
  test('the date: 12 December 2026, 00:00 in Beirut - Friday 11 December, 22:00 UTC', () => {
    assert.equal(new Date(RUN_LOCK_FROM).toISOString(), '2026-12-11T22:00:00.000Z');
    assert.equal(runLockFrom(), RUN_LOCK_FROM);
  });

  test('SIMULATOR_RUN_LOCK_FROM moves the date on a private copy, never on Vercel; nonsense is ignored', () => {
    process.env.SIMULATOR_RUN_LOCK_FROM = '2026-01-01T00:00:00Z';
    assert.equal(runLockFrom(), Date.UTC(2026, 0, 1));
    process.env.SIMULATOR_RUN_LOCK_FROM = 'tomorrow';
    assert.equal(runLockFrom(), RUN_LOCK_FROM);
    process.env.SIMULATOR_RUN_LOCK_FROM = '2026-01-01T00:00:00Z';
    process.env.VERCEL = '1';
    assert.equal(runLockFrom(), RUN_LOCK_FROM);
  });

  test('SIMULATOR_CHECK_URL sends the question elsewhere on a private copy, never on Vercel', async () => {
    process.env.SIMULATOR_CHECK_URL = 'http://localhost:3811/api/registration/simulator/check';
    let ask = portal(() => json(200, { verdict: 'ok' }));
    await askPortal(CODE, 'fire-chief', ask.fetch, new PortalBudget());
    assert.equal(ask.calls[0].url, 'http://localhost:3811/api/registration/simulator/check');
    process.env.VERCEL = '1';
    ask = portal(() => json(200, { verdict: 'ok' }));
    await askPortal(CODE, 'fire-chief', ask.fetch, new PortalBudget());
    assert.equal(ask.calls[0].url, PORTAL_CHECK_URL);
  });

  test('SIMULATOR_RUN_LOCK=off switches the lock off - only that exact word', () => {
    assert.equal(runLockSwitchedOff(), false);
    for (const [value, off] of [
      ['off', true],
      ['OFF', false],
      ['0', false],
      ['', false],
    ] as const) {
      process.env.SIMULATOR_RUN_LOCK = value;
      assert.equal(runLockSwitchedOff(), off, value);
    }
  });

  test('the secret is read inside the function, never at the top of the file, and only portal-check.ts names it', () => {
    const source = readFileSync(path.join(HERE, 'portal-check.ts'), 'utf8');
    // (the function itself, from its first line to the "}" that closes it at the start of a line)
    const inside = /\nexport async function askPortal\([\s\S]*?\n\}\n/.exec(source);
    assert.ok(inside, 'askPortal is in the file');
    const outside = source.replace(inside[0], '\n');
    assert.ok(!/process\.env\.SIMULATOR_CHECK_SECRET/.test(outside), 'not outside askPortal');
    assert.match(inside[0], /process\.env\.SIMULATOR_CHECK_SECRET/);
    assert.equal(source.split('process.env.SIMULATOR_CHECK_SECRET').length, 2, 'read once');
    assert.doesNotMatch(source, /from '\.\/unlock'/, 'it imports nothing of unlock.ts');
    const dateFile = readFileSync(path.join(HERE, 'run-lock-date.ts'), 'utf8');
    assert.doesNotMatch(dateFile, /^\s*import\b/m, 'run-lock-date.ts imports nothing');
  });
});

describe('the codes the portal said "ok" to a moment ago (RecentOk)', () => {
  /** What a RecentOk holds (for the tests only): the keyed hash of a code -> its games. */
  const held = (memory: RecentOk): Map<string, Map<string, unknown>> => (memory as unknown as { codes: Map<string, Map<string, unknown>> }).codes;
  /** Noon in Beirut on 18 December 2026 (UTC+2), so that five minutes either way stay on that day. */
  const NOON = Date.UTC(2026, 11, 18, 10, 0, 0);

  test('it is what handleUnlockRequest expects (RecentPortalOk), and an "ok" stands for five minutes', () => {
    const memory: RecentPortalOk = new RecentOk();
    assert.equal(RECENT_OK_MS, 5 * 60 * 1000);
    assert.equal(new RecentOk().keepMs, RECENT_OK_MS);
    assert.equal(new RecentOk().maxCodes, 5000);
    assert.equal(memory.has(CODE, 'fire-chief', NOON), false, 'nothing before an "ok"');
  });

  test('an "ok" stands for its code, in any way of writing it, for its game, from the moment of the "ok" until keepMs later', () => {
    const memory = new RecentOk();
    memory.add('7K2M9QXD', 'fire-chief', NOON);
    for (const written of [CODE, '7K2M9QXD', 'fire 7k2m 9qxd']) assert.equal(memory.has(written, 'fire-chief', NOON), true, written);
    assert.equal(memory.has(CODE, 'fire-rescue', NOON), false, 'another game asks the portal itself');
    assert.equal(memory.has('FIRE-7K2M-9QXE', 'fire-chief', NOON), false, 'another code');
    assert.equal(memory.has(CODE, 'fire-chief', NOON + RECENT_OK_MS - 1), true, 'the last moment');
    assert.equal(memory.has(CODE, 'fire-chief', NOON + RECENT_OK_MS), false, 'over');
    assert.equal(memory.has(CODE, 'fire-chief', NOON + 1), false, 'and gone: it does not come back with an earlier clock');
    assert.equal(held(memory).size, 0);
  });

  test('asking again does not make it longer: the time runs from the portal\'s "ok" - and a new "ok" starts it again', () => {
    const memory = new RecentOk(1_000);
    memory.add(CODE, 'drone', NOON);
    for (let at = 0; at < 1_000; at += 100) assert.equal(memory.has(CODE, 'drone', NOON + at), true, String(at));
    assert.equal(memory.has(CODE, 'drone', NOON + 1_000), false);
    memory.add(CODE, 'drone', NOON + 1_500);
    assert.equal(memory.has(CODE, 'drone', NOON + 2_499), true);
    assert.equal(memory.has(CODE, 'drone', NOON + 2_500), false);
  });

  test('a clock that went back ends it too', () => {
    const memory = new RecentOk(1_000);
    memory.add(CODE, 'drone', NOON);
    assert.equal(memory.has(CODE, 'drone', NOON - 1), false);
    assert.equal(memory.has(CODE, 'drone', NOON), false, 'gone');
  });

  test('an "ok" stands no longer than the day in Beirut on which it was given: the portal counts a student\'s use per game and day', () => {
    // 23:58 in Beirut (UTC+2 in December), and three minutes later: the next day
    const lateEvening = Date.UTC(2026, 11, 17, 21, 58, 0);
    assert.equal(beirutDay(lateEvening), '2026-12-17');
    assert.equal(beirutDay(lateEvening + 3 * 60_000), '2026-12-18');
    const memory = new RecentOk();
    memory.add(CODE, 'fire-cadet', lateEvening);
    assert.equal(memory.has(CODE, 'fire-cadet', lateEvening + 60_000), true, '23:59');
    assert.equal(memory.has(CODE, 'fire-cadet', lateEvening + 3 * 60_000), false, '00:01 the next day: the portal is asked again');
    // in summer Beirut is UTC+3
    assert.equal(beirutDay(Date.UTC(2027, 6, 1, 20, 59)), '2027-07-01');
    assert.equal(beirutDay(Date.UTC(2027, 6, 1, 21, 0)), '2027-07-02');
  });

  test('"unknown" or "paused" of the portal ends it at once - in every game; text that is no code is never kept', () => {
    const memory = new RecentOk();
    memory.add(CODE, 'fire-chief', NOON);
    memory.add(CODE, 'drone', NOON);
    memory.add('FIRE-7K2M-9QXE', 'drone', NOON);
    assert.equal(held(memory).size, 2, 'one entry per code, its games in it');
    memory.forget('7k2m9qxd');
    assert.equal(memory.has(CODE, 'fire-chief', NOON + 1), false);
    assert.equal(memory.has(CODE, 'drone', NOON + 1), false, 'the portal\'s answer is about the code, whatever the game');
    assert.equal(memory.has('FIRE-7K2M-9QXE', 'drone', NOON + 1), true, 'another code stays');
    memory.add('not a code', 'drone', NOON);
    memory.forget('not a code');
    assert.equal(memory.has('not a code', 'drone', NOON + 1), false);
    assert.equal(held(memory).size, 1);
  });

  test('no code is kept in plain text: only a keyed hash of its 8 characters, with a key of its own in every RecentOk', () => {
    const one = new RecentOk();
    const two = new RecentOk();
    one.add(CODE, 'fire-chief', NOON);
    two.add(CODE, 'fire-chief', NOON);
    const [key] = [...held(one).keys()];
    const [other] = [...held(two).keys()];
    assert.match(key, /^[A-Za-z0-9_-]{43}$/, 'a SHA-256, written in 43 characters');
    assert.notEqual(key, other, 'another key, another hash');
    for (const piece of ['7K2M9QXD', '7K2M', '9QXD', '7k2m']) assert.ok(!key.includes(piece), piece);
    assert.ok(!JSON.stringify([...held(one).values()].map((games) => [...games.entries()])).includes('7K2M'), 'not next to its games either');
    const source = readFileSync(path.join(HERE, 'portal-check.ts'), 'utf8');
    assert.match(source, /createHmac\('sha256', this\.key\)/);
    assert.match(source, /private readonly key = randomBytes\(32\);/);
  });

  test('at most maxCodes codes: those with no "ok" standing go first, then the oldest - a tenth at a time; a code written again is the newest', () => {
    const codes = Array.from({ length: 30 }, (_, i) => `${CODE_ALPHABET[i]}${CODE_ALPHABET[i]}${CODE_ALPHABET[i]}${CODE_ALPHABET[i]}2345`);
    // all of them fresh: the oldest go
    const full = new RecentOk(60_000, 10);
    for (let i = 0; i < 10; i++) full.add(codes[i], 'drone', NOON + i);
    full.add(codes[10], 'drone', NOON + 10);
    assert.equal(full.has(codes[0], 'drone', NOON + 11), false, 'the oldest went');
    for (let i = 1; i <= 10; i++) assert.equal(full.has(codes[i], 'drone', NOON + 11), true, String(i));
    assert.equal(held(full).size, 10);
    // the oldest code gets a new "ok" (another game): it is the newest now, and the next one goes instead
    full.add(codes[1], 'fire-chief', NOON + 12);
    full.add(codes[11], 'drone', NOON + 13);
    assert.equal(full.has(codes[1], 'drone', NOON + 14), true, 'written again: kept');
    assert.equal(full.has(codes[2], 'drone', NOON + 14), false, 'the oldest now');
    // those with no "ok" standing go first, and then nothing else has to go
    const mixed = new RecentOk(100, 10);
    for (let i = 0; i < 5; i++) mixed.add(codes[i], 'drone', NOON);
    for (let i = 5; i < 10; i++) mixed.add(codes[i], 'drone', NOON + 150);
    mixed.add(codes[10], 'drone', NOON + 160);
    assert.equal(held(mixed).size, 6);
    for (let i = 5; i <= 10; i++) assert.equal(mixed.has(codes[i], 'drone', NOON + 161), true, String(i));
    // a flood: it never holds more than maxCodes, and keeps working
    const flood = new RecentOk(60_000, 10);
    for (let i = 0; i < 30; i++) {
      flood.add(codes[i], 'fire-cadet', NOON + i);
      assert.ok(held(flood).size <= 10, `${held(flood).size} kept`);
    }
    assert.equal(flood.has(codes[29], 'fire-cadet', NOON + 30), true);
  });

  /** Made-up codes of the right shape, one for each number: 0 -> "22222222", 1 -> "22222223" ... */
  const codeOf = (i: number): string => [...String(i).padStart(8, '0')].map((digit) => CODE_ALPHABET[Number(digit)]).join('');

  test('a full memory makes room for a tenth at once, the oldest first - but only when no "ok" that is over could go instead', () => {
    // all of them fresh: a tenth goes at once (10 of 100), the oldest
    const large = new RecentOk(60_000, 100);
    for (let i = 0; i < 101; i++) large.add(codeOf(i), 'drone', NOON + i);
    assert.equal(held(large).size, 91);
    for (let i = 0; i < 10; i++) assert.equal(large.has(codeOf(i), 'drone', NOON + 200), false, `${i}: one of the oldest tenth`);
    for (let i = 10; i < 101; i++) assert.equal(large.has(codeOf(i), 'drone', NOON + 200), true, String(i));
    // one "ok" is over: it goes, and that is room enough - no "ok" that still stands goes with it
    const mixed = new RecentOk(60_000, 100);
    mixed.add(codeOf(0), 'drone', NOON);
    for (let i = 1; i < 100; i++) mixed.add(codeOf(i), 'drone', NOON + 30_000);
    mixed.add(codeOf(100), 'drone', NOON + 60_000);
    assert.equal(held(mixed).size, 100);
    assert.equal(mixed.has(codeOf(0), 'drone', NOON + 60_001), false, 'over: gone');
    for (let i = 1; i <= 100; i++) assert.equal(mixed.has(codeOf(i), 'drone', NOON + 60_001), true, String(i));
    // just after midnight in Beirut: an "ok" of the day before, only a minute and a half old, is over too - its day is - and it
    // goes alone, no "ok" of the new day with it
    const midnight = Date.UTC(2026, 11, 17, 22, 0, 30);
    assert.equal(beirutDay(midnight - 90_000), '2026-12-17');
    assert.equal(beirutDay(midnight), '2026-12-18');
    const night = new RecentOk(5 * 60_000, 100);
    night.add(codeOf(0), 'drone', midnight - 90_000);
    for (let i = 1; i < 100; i++) night.add(codeOf(i), 'drone', midnight);
    night.add(codeOf(100), 'drone', midnight + 30_000);
    assert.equal(held(night).size, 100);
    assert.equal(night.has(codeOf(0), 'drone', midnight + 30_001), false, 'the day before: gone');
    for (let i = 1; i <= 100; i++) assert.equal(night.has(codeOf(i), 'drone', midnight + 30_001), true, String(i));
  });

  test('a code written again into a full memory makes its own room: nothing else goes, and it is the newest from then on', () => {
    const full = new RecentOk(60_000, 10);
    for (let i = 0; i < 10; i++) full.add(codeOf(i), 'drone', NOON + i);
    full.add(codeOf(5), 'fire-chief', NOON + 20);
    assert.equal(held(full).size, 10);
    for (let i = 0; i < 10; i++) assert.equal(full.has(codeOf(i), 'drone', NOON + 21), true, String(i));
    // nine new codes: the nine others go, the oldest first - the code written again last of all
    for (let i = 10; i < 19; i++) full.add(codeOf(i), 'drone', NOON + 30 + i);
    assert.equal(full.has(codeOf(5), 'fire-chief', NOON + 60), true, 'written again: the last to go');
    for (const i of [0, 1, 2, 3, 4, 6, 7, 8, 9]) assert.equal(full.has(codeOf(i), 'drone', NOON + 60), false, String(i));
    full.add(codeOf(19), 'drone', NOON + 61);
    assert.equal(full.has(codeOf(5), 'fire-chief', NOON + 62), false, 'and now it goes');
  });

  test('an "ok" to a question asked a while ago is written down at the moment it was asked - without pushing out the "ok"s given since', () => {
    const memory = new RecentOk(60_000, 10);
    for (let i = 0; i < 10; i++) memory.add(codeOf(i), 'drone', NOON + 1_000 * i);
    // a question asked at NOON + 500, answered only now: the memory is full, and only the oldest goes
    memory.add(codeOf(10), 'drone', NOON + 500);
    assert.equal(held(memory).size, 10);
    assert.equal(memory.has(codeOf(0), 'drone', NOON + 10_000), false, 'the oldest went');
    for (let i = 1; i <= 10; i++) assert.equal(memory.has(codeOf(i), 'drone', NOON + 10_000), true, String(i));
    // the same around midnight in Beirut: asked at 23:59:58, answered after the "ok"s of the new day - they stay
    const lateEvening = Date.UTC(2026, 11, 17, 21, 59, 58);
    assert.equal(beirutDay(lateEvening), '2026-12-17');
    const night = new RecentOk(60_000, 10);
    for (let i = 0; i < 10; i++) night.add(codeOf(i), 'drone', lateEvening + 3_000 + i);
    night.add(codeOf(10), 'drone', lateEvening);
    assert.equal(held(night).size, 10);
    for (let i = 1; i <= 9; i++) assert.equal(night.has(codeOf(i), 'drone', lateEvening + 4_000), true, String(i));
    assert.equal(night.has(codeOf(10), 'drone', lateEvening + 4_000), false, 'the late "ok" belongs to the day before: it does not stand on the new day');
  });
});

describe('the contract with the portal (simulator-check-contract.json)', () => {
  /**
   * The SHA-256 of simulator-check-contract.json, its line ends written as LF (a checkout that
   * writes CRLF changes nothing). The registration portal (MakeX2026) is to hold the same file and
   * pin the same value: a change of the file is a deliberate change, made in both copies and both
   * pins together.
   */
  const CONTRACT_SHA256 = '6446967c90466e45e8ca4976533329da8ac82b6b3d05568ade715c5ea07e1c72';

  interface ContractCase {
    name: string;
    situation: string;
    code: string;
    game: string;
    siteSends: boolean;
    portalSays: { status: number; body: unknown };
    siteReads: PortalVerdict;
  }
  interface Contract {
    contract: string;
    request: { method: string; url: string; headers: Record<string, string>; body: Record<string, string>; bodyKeys: string[]; codeCharacters: string; codeLength: number; gamePattern: string };
    secret: { rule: string; strong: string[]; weak: string[] };
    cases: ContractCase[];
  }
  const bytes = readFileSync(path.join(HERE, 'simulator-check-contract.json'));
  const contract = JSON.parse(bytes.toString('utf8')) as Contract;

  test('the file is the one both sides pinned', () => {
    assert.equal(
      createHash('sha256').update(bytes.toString('utf8').replace(/\r\n/g, '\n')).digest('hex'),
      CONTRACT_SHA256,
      'simulator-check-contract.json changed: change the registration portal\'s copy too, byte for byte, and pin the new SHA-256 on both sides',
    );
    assert.equal(contract.contract, 'simulator-check');
  });

  test('the question is the one askPortal sends: the address, POST, the two headers and exactly the two keys', () => {
    assert.equal(contract.request.url, PORTAL_CHECK_URL);
    assert.equal(contract.request.method, 'POST');
    assert.deepEqual(Object.keys(contract.request.headers), ['Authorization', 'Content-Type']);
    assert.equal(contract.request.headers.Authorization, 'Bearer <SIMULATOR_CHECK_SECRET>');
    assert.equal(contract.request.headers['Content-Type'], 'application/json');
    assert.deepEqual(contract.request.bodyKeys, ['code', 'game']);
    assert.deepEqual(Object.keys(contract.request.body), contract.request.bodyKeys);
    assert.equal(contract.request.codeCharacters, CODE_ALPHABET);
    assert.equal(contract.request.codeLength, CODE_LENGTH);
  });

  test('every game of the simulator has a name the portal accepts - the build checks it (mistakesInSetup) - and a question about it is sent', async () => {
    assert.equal(GAME_NAME_PATTERN.source, contract.request.gamePattern);
    const names = [...new Set([...ALL_GAMES.map((game) => game.game), ...EXAMPLES_GAMES])];
    assert.ok(names.length >= 9);
    for (const name of names) {
      assert.match(name, new RegExp(contract.request.gamePattern), name);
      const { fetch, calls } = portal(() => json(200, { verdict: 'unknown' }));
      assert.equal(await askPortal(CODE, name, fetch, new PortalBudget()), 'unknown', name);
      assert.equal(calls.length, 1, name);
    }
    assert.deepEqual(mistakesInSetup({ games: ALL_GAMES, advancedOnly: [] }), []);
    for (const name of ['robot-en-f\u00eate', 'Fire-Chief', 'fire_chief', 'x', 'x'.repeat(41)]) {
      const mistakes = mistakesInSetup({ games: [{ ...ALL_GAMES[0], game: name }], advancedOnly: [] });
      assert.equal(mistakes.length, 1, name);
      assert.ok(mistakes[0].includes(JSON.stringify(name)), mistakes[0]);
    }
  });

  test('a game is sent exactly when its name fits the contract\'s pattern', async () => {
    const pattern = new RegExp(contract.request.gamePattern);
    for (const game of ['fire-chief', 'drone', 'robot-en-fete', 'ab', 'x'.repeat(40), 'a', 'x'.repeat(41), 'Fire-Chief', 'fire_chief', 'fire chief', '', 'feu-é']) {
      const { fetch, calls } = portal(() => json(200, { verdict: 'unknown' }));
      await logsOf(() => askPortal(CODE, game, fetch, new PortalBudget()));
      assert.equal(calls.length === 1, pattern.test(game), game);
    }
  });

  test('every strong secret of the contract is strong here, and every weak one weak', () => {
    assert.ok(contract.secret.strong.length >= 4 && contract.secret.weak.length >= 10);
    for (const secret of contract.secret.strong) assert.equal(strongSecret(secret), true, JSON.stringify(secret));
    for (const secret of contract.secret.weak) assert.equal(strongSecret(secret), false, JSON.stringify(secret));
  });

  test('every strong secret of the contract travels in the Authorization header unchanged, once the tabs, spaces and line breaks at its ends are taken off - and askPortal sends exactly that', async () => {
    for (const secret of contract.secret.strong) {
      const sent = `Bearer ${secret.replace(/^[\t\n\r ]+|[\t\n\r ]+$/g, '')}`;
      assert.equal(new Headers({ Authorization: sent }).get('authorization'), sent, JSON.stringify(secret));
      process.env.SIMULATOR_CHECK_SECRET = secret;
      const { fetch, calls } = portal(() => json(200, { verdict: 'ok' }));
      assert.equal(await askPortal(CODE, 'fire-chief', fetch, new PortalBudget()), 'ok', JSON.stringify(secret));
      assert.equal((calls[0].init.headers as Record<string, string>).Authorization, sent, JSON.stringify(secret));
    }
  });

  test('the shared examples pin which characters come off the ends: tab, space, CR and LF on the strong side; a no-break space, a byte order mark, a vertical tab and a form feed on the weak side', () => {
    /** the tabs, spaces and line breaks a secret starts and ends with */
    const taken = (secret: string): string[] => [...(/^[\t\n\r ]*/.exec(secret)?.[0] ?? ''), ...(/[\t\n\r ]*$/.exec(secret)?.[0] ?? '')];
    const strongEnds = new Set(contract.secret.strong.flatMap(taken));
    for (const character of ['\t', ' ', '\r', '\n']) assert.ok(strongEnds.has(character), JSON.stringify(character));
    const ends = (secret: string): string[] => [secret.at(0) ?? '', secret.at(-1) ?? ''];
    const weakEnds = new Set(contract.secret.weak.flatMap(ends));
    for (const character of ['\u00a0', '\ufeff', '\u000b', '\u000c']) assert.ok(weakEnds.has(character), JSON.stringify(character));
    // (each of those weak ones is strong without that one character: only the character makes it weak)
    for (const secret of contract.secret.weak.filter((one) => ['\u00a0', '\ufeff', '\u000b', '\u000c', '\u3000', '\u2028'].some((character) => one.startsWith(character) || one.endsWith(character)))) {
      assert.equal(strongSecret(secret.slice(1)) || strongSecret(secret.slice(0, -1)), true, JSON.stringify(secret));
    }
  });

  test('the cases cover each word of the portal, and every case says what the site reads', () => {
    const reads = new Set(contract.cases.map((one) => one.siteReads));
    for (const verdict of ['ok', 'unknown', 'paused', 'unreachable', 'busy']) assert.ok(reads.has(verdict as PortalVerdict), verdict);
    for (const one of contract.cases) assert.ok(['ok', 'unknown', 'paused', 'unreachable', 'busy'].includes(one.siteReads), one.name);
    assert.equal(new Set(contract.cases.map((one) => one.name)).size, contract.cases.length, 'every case has a name of its own');
  });

  for (const one of contract.cases) {
    test(`case "${one.name}": the real askPortal reads "${one.siteReads}"${one.siteSends ? '' : ', and sends nothing'}`, async () => {
      const { fetch, calls } = portal(() => json(one.portalSays.status, one.portalSays.body));
      const { result } = await logsOf(() => askPortal(one.code, one.game, fetch, new PortalBudget()));
      assert.equal(result, one.siteReads);
      assert.equal(calls.length, one.siteSends ? 1 : 0);
      if (!one.siteSends) return;
      const [{ url, init }] = calls;
      assert.equal(url, contract.request.url);
      assert.equal(init.method, contract.request.method);
      assert.deepEqual(init.headers, { Authorization: `Bearer ${SECRET}`, 'Content-Type': contract.request.headers['Content-Type'] });
      const body = JSON.parse(String(init.body)) as Record<string, unknown>;
      assert.deepEqual(Object.keys(body), contract.request.bodyKeys);
      assert.deepEqual(body, { code: one.code, game: one.game });
      assert.equal(String(body.code).length, contract.request.codeLength);
      assert.ok([...String(body.code)].every((character) => contract.request.codeCharacters.includes(character)));
      assert.match(String(body.game), new RegExp(contract.request.gamePattern));
    });
  }
});
