/**
 * The website's server asks the registration portal about a student's code (portal-check.ts):
 * what it sends, how it reads every kind of answer, the budget of questions, the two settings
 * that only a private copy reads, and that no log line ever holds the code or the secret.
 *
 * Every secret and every code here is made up for the test. No request leaves this process:
 * the portal is a pretend `fetch`.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, mock, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { askPortal, PORTAL_CHECK_URL, PORTAL_TIMEOUT_MS, PortalBudget, runLockFrom, runLockSwitchedOff, strongSecret, type PortalVerdict } from './portal-check';
import { RUN_LOCK_FROM } from './run-lock-date';
import type { PortalAnswer } from './unlock';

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

  test('the rule for a secret: 32 characters, 12 different ones, not "makex" in any letter case', () => {
    assert.equal(strongSecret(SECRET), true);
    assert.equal(strongSecret(undefined), false);
    assert.equal(strongSecret('0123456789abcdefghijk0123456789'), false, '31 characters');
    assert.equal(strongSecret('0123456789abcdefghijk0123456789a'), true, '32 characters');
    assert.equal(strongSecret('0123456789a0123456789a0123456789a'), false, '11 different characters');
    assert.equal(strongSecret('0123456789ab0123456789ab0123456789ab'), true, '12 different characters');
    for (const word of ['makex', 'MakeX', 'MAKEX', 'mAkEx']) assert.equal(strongSecret(`0123456789abcdefghijk-${word}-0123456789`), false, word);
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

  test('a question of the wrong shape is never sent', async () => {
    for (const [code, game] of [
      ['not a code', 'fire-chief'],
      [CODE, 'Fire Chief'],
      [CODE, 'x'],
      [CODE, ''],
    ]) {
      const { fetch, calls } = portal(() => json(200, { verdict: 'ok' }));
      const { result } = await logsOf(() => askPortal(code, game, fetch, new PortalBudget()));
      assert.equal(result, 'unreachable', `${code} ${game}`);
      assert.equal(calls.length, 0);
    }
  });
});

describe('the budget of questions to the portal', () => {
  test('at most 20 questions waiting at once: the 21st is "busy", and nothing is sent', async () => {
    const budget = new PortalBudget();
    assert.equal(budget.maxInFlight, 20);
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
    const outside = source.replace(/export async function askPortal[\s\S]*$/, '');
    assert.ok(!/process\.env\.SIMULATOR_CHECK_SECRET/.test(outside), 'not outside askPortal');
    assert.equal(source.split('process.env.SIMULATOR_CHECK_SECRET').length, 2, 'read once');
    assert.doesNotMatch(source, /from '\.\/unlock'/, 'it imports nothing of unlock.ts');
    const dateFile = readFileSync(path.join(HERE, 'run-lock-date.ts'), 'utf8');
    assert.doesNotMatch(dateFile, /^\s*import\b/m, 'run-lock-date.ts imports nothing');
  });
});
