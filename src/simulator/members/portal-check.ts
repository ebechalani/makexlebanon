/**
 * The website's server asks the registration portal's server about a student's code: "is this
 * code good, for this game?" (design 4.2 and 7). The portal answers with one word - "ok",
 * "unknown" or "paused" - and never with a name, a club, a reason, a level or a date.
 *
 *   POST https://make-x2026.vercel.app/api/registration/simulator/check
 *   Authorization: Bearer <SIMULATOR_CHECK_SECRET>
 *   Content-Type: application/json
 *
 *   {"code":"7K2M9QXD","game":"fire-chief"}      the 8 characters of the code, and the game
 *
 * What comes back is read as one of five verdicts:
 *
 *   ok           the code belongs to a student of an approved school or club
 *   unknown      no student has this code (never made, replaced or removed)
 *   paused       the code is known, but its school or club is not approved (or its codes are stopped)
 *   unreachable  anything else: no answer within PORTAL_TIMEOUT_MS, a broken connection, a status
 *                that is not 200 (nor 429), an answer that is not one of the three words - and a
 *                secret that is missing or too weak on this side (then nothing is sent at all)
 *   busy         this copy of the server is asking the portal too much just now (PortalBudget), or
 *                the portal says so itself (429): the visitor is asked to wait a moment. Also a
 *                question that cannot be asked (a game whose name does not fit): never a "yes"
 *
 * One try, no retry. The secret is read inside askPortal, on every call, and never written
 * anywhere: not in a log line, not in an answer. A log line names what went wrong
 * ("timeout", "status 401" ...), never the code or the secret.
 *
 * The portal's address is written here, so production cannot be pointed elsewhere by mistake.
 * SIMULATOR_CHECK_URL and SIMULATOR_RUN_LOCK_FROM are read only when VERCEL is not set: on a
 * private copy of the site, for the test of the whole chain.
 *
 * The question and every answer are also written down in ./simulator-check-contract.json, which
 * the registration portal is to hold too, byte for byte. Each side's tests are to pin its SHA-256
 * (the site's do; the portal's copy and pin are still to come): a change of the file is a
 * deliberate change, made in both copies and both pins together.
 *
 * A code the portal said "ok" to is not asked about again for a few minutes (RecentOk).
 *
 * Server only: nothing of the simulator screen may import it (members/client-guard.test.ts),
 * and it imports nothing of ./unlock.ts.
 */
import { createHmac, randomBytes } from 'node:crypto';
import { normalizeCode } from './code-format.mjs';
import { RUN_LOCK_FROM } from './run-lock-date';

/** Where the portal answers. */
export const PORTAL_CHECK_URL = 'https://make-x2026.vercel.app/api/registration/simulator/check';
/** How long the portal may take to answer, in milliseconds (the browser waits 15 s for the whole answer). */
export const PORTAL_TIMEOUT_MS = 5_000;
/** How many questions this copy of the server may have on their way to the portal at once (see PortalBudget). */
export const PORTAL_PLACES = 20;

export type PortalVerdict = 'ok' | 'unknown' | 'paused' | 'unreachable' | 'busy';

/** What a game is called in a request to the portal (design 7.1). */
const GAME_NAME = /^[a-z0-9-]{2,40}$/;

/** True when VERCEL is not set: a private copy of the site (the test of the whole chain), never a deployment. */
function onPrivateCopy(): boolean {
  return !process.env.VERCEL;
}

/**
 * The moment from which running a simulator needs a code (ms). RUN_LOCK_FROM - or, on a private
 * copy only (VERCEL not set), the time written in SIMULATOR_RUN_LOCK_FROM (an ISO time).
 */
export function runLockFrom(): number {
  const written = onPrivateCopy() ? process.env.SIMULATOR_RUN_LOCK_FROM?.trim() : undefined;
  if (written) {
    const at = Date.parse(written);
    if (Number.isFinite(at)) return at;
  }
  return RUN_LOCK_FROM;
}

/** True when the organiser has switched the lock off in an emergency: SIMULATOR_RUN_LOCK=off (design 13.5). */
export function runLockSwitchedOff(): boolean {
  return process.env.SIMULATOR_RUN_LOCK === 'off';
}

/** What is taken off both ends of the secret: tab, line feed, carriage return and space - the four characters that fetch takes off both ends of a header value. */
const SPACE_AT_THE_ENDS = new Set(['\t', '\n', '\r', ' ']);

/**
 * The secret as askPortal sends it: without the tabs, spaces and line breaks (CR, LF) at both ends,
 * and with nothing else taken off. (Not trim(), which also takes off a no-break space, a byte order
 * mark and more: a secret pasted with one of those must count as weak, not be sent changed.)
 */
function secretAsSent(value: string): string {
  let start = 0;
  let end = value.length;
  while (start < end && SPACE_AT_THE_ENDS.has(value[start])) start++;
  while (end > start && SPACE_AT_THE_ENDS.has(value[end - 1])) end--;
  return value.slice(start, end);
}

/**
 * The rule a secret must meet, the same on both sides (./simulator-check-contract.json shows it
 * with examples). Tabs, spaces and line breaks (CR, LF) at both ends do not count: they are taken
 * off first - the four characters that fetch takes off both ends of a header value - and askPortal
 * sends the secret without them. Nothing else is taken off. What is left
 *
 *   - is made of the printable characters of ASCII only, from the space to "~": no other
 *     character is sure to travel in the Authorization header unchanged (fetch refuses an emoji
 *     or an Arabic letter, which would look like a broken connection, and a letter such as "é"
 *     or a no-break space goes as a single byte that the servers on the way may read otherwise);
 *   - has at least 32 characters, and at least 12 different ones;
 *   - does not hold the word "makex" in any letter case.
 *
 * A weaker value counts as missing: nothing is sent, and the log says so.
 */
export function strongSecret(value: string | undefined): value is string {
  if (typeof value !== 'string') return false;
  const secret = secretAsSent(value);
  if (!/^[\x20-\x7e]*$/.test(secret)) return false;
  if (secret.length < 32) return false;
  if (new Set(secret).size < 12) return false;
  return !secret.toLowerCase().includes('makex');
}

/**
 * How much this copy of the server may ask the portal: at most `maxInFlight` questions waiting
 * for their answer at once, and at most `maxPerSecond` new questions in one second. Over that
 * the visitor hears "wait a moment" (429) - never "the portal could not be reached", which would
 * let the code in: somebody who floods the site cannot open the lock for everyone that way.
 *
 * The budget goes to the questions in the order they come. Before it, PortalShare in ./unlock.ts
 * (as the route sets it up with PORTAL_PLACES) gives one network its 5 places whatever the others
 * hold - this budget may still be full - and more, up to 15, only while 5 stay free for the
 * others: it takes questions from two networks or more to fill this budget, and with a portal that
 * answers slowly the others are then asked to wait a moment. (A code the portal said "paused" to
 * is not asked about again for a minute once that answer is in: RecentRefusals in ./unlock.ts.)
 */
export class PortalBudget {
  private inFlight = 0;
  private windowStart = -Infinity;
  private inWindow = 0;

  constructor(
    readonly maxInFlight = PORTAL_PLACES,
    readonly maxPerSecond = 50,
  ) {}

  /** null: over the budget, ask nothing. Otherwise the question may go; call the result once its answer is in. */
  take(now: number): (() => void) | null {
    if (this.inFlight >= this.maxInFlight) return null;
    if (now - this.windowStart >= 1000) {
      this.windowStart = now;
      this.inWindow = 0;
    }
    if (this.inWindow >= this.maxPerSecond) return null;
    this.inWindow++;
    this.inFlight++;
    let given = false;
    return () => {
      if (given) return;
      given = true;
      this.inFlight--;
    };
  }
}

/** The budget of this copy of the server. */
const SHARED_BUDGET = new PortalBudget();

/** How long an "ok" of the portal stands for its code, in milliseconds (see RecentOk). */
export const RECENT_OK_MS = 5 * 60 * 1000;

/** The day in Beirut ("2026-12-18"), as the portal counts the days on which a code is used. */
const BEIRUT_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Beirut', year: 'numeric', month: '2-digit', day: '2-digit' });
export function beirutDay(ms: number): string {
  return BEIRUT_DAY.format(ms);
}

/**
 * The codes the portal said "ok" to a moment ago, on this copy of the server.
 *
 * A student's page asks about its code at the start of every visit, in every game, and again
 * when it follows another tab. Asked again less than `keepMs` after the portal's "ok", for the
 * same game, the code is let in without a question to the portal: handleUnlockRequest
 * (./unlock.ts) asks `has` before the courtesy limit. So the portal is asked less, and a code
 * accepted a moment ago skips the line: it does not wait behind the wrong codes that others type
 * on the same network. (A code asked about for the first time takes its turn like any other.)
 *
 *  - Only a real "ok" of the portal is kept (`add`) - never a code that was let in without an
 *    answer of the portal. "unknown" and "paused" take the code out at once, for every game
 *    (`forget`): the portal's answer is about the code, whatever the game.
 *  - The time runs from that "ok": asking again does not make it longer. So a code the portal
 *    pauses (its school or club is suspended, or its codes are stopped for the fee) or no longer
 *    knows (a class code replaced by a new one, a removed student) gets nothing new here more than `keepMs` after the
 *    portal's last "ok" - the price of the shortcut. (Two questions about one code at the same
 *    moment: the answer that comes last is the one kept. An "ok" that comes after a "paused"
 *    stands all the same, at most `keepMs` from the moment it was asked.)
 *  - The game and the day count: the portal writes down which simulators a student uses, one
 *    line per student, game and day in Beirut. So each game asks about a code at least once, and
 *    an "ok" stands no longer than the day in Beirut on which it was given.
 *  - No code is kept in plain text: only a keyed hash (HMAC-SHA-256 of its 8 characters, with a
 *    key that this object makes for itself and keeps nowhere else). It is quick to work out -
 *    unlike a fingerprint (./code-fingerprint.mjs), which takes time on purpose and is therefore
 *    only ever worked out after the courtesy limit.
 *  - Best effort, like the courtesy limit: every copy of the server keeps its own, `maxCodes`
 *    codes at most; when there would be more, those with no "ok" that can still stand go first;
 *    only when that makes no room, a tenth of them go, the oldest first.
 */
export class RecentOk {
  /** the keyed hash of a code -> for each game, when the portal said "ok" (ms) and on which day in Beirut; the codes in the order they were written */
  private readonly codes = new Map<string, Map<string, { at: number; day: string }>>();
  /** the key of the hash: made here, kept nowhere else, gone with this copy of the server */
  private readonly key = randomBytes(32);

  constructor(
    /** how long an "ok" stands, in milliseconds */
    readonly keepMs = RECENT_OK_MS,
    /** how many codes are kept at most */
    readonly maxCodes = 5000,
  ) {}

  /** The hash a code is kept under, or null when the text is no code (FIRE, dashes and small letters do not matter). */
  private keyOf(code: string): string | null {
    const characters = normalizeCode(code);
    return characters === null ? null : createHmac('sha256', this.key).update(characters).digest('base64url');
  }

  /** True while an "ok" given at `ok.at` stands at `now` (on the day `today` in Beirut): less than `keepMs` later, on the same day (a clock that went back ends it too). */
  private stands(ok: { at: number; day: string }, now: number, today = beirutDay(now)): boolean {
    return now >= ok.at && now - ok.at < this.keepMs && today === ok.day;
  }

  /** True when the portal said "ok" to this code, for this game, less than `keepMs` ago (and today). */
  has(code: string, game: string, now: number): boolean {
    const key = this.keyOf(code);
    if (key === null) return false;
    const games = this.codes.get(key);
    const ok = games?.get(game);
    if (games === undefined || ok === undefined) return false;
    if (this.stands(ok, now)) return true;
    games.delete(game);
    if (games.size === 0) this.codes.delete(key);
    return false;
  }

  /** The portal has just said "ok" to this code, asked about for this game at `now`. */
  add(code: string, game: string, now: number): void {
    const key = this.keyOf(code);
    if (key === null) return;
    const games = this.codes.get(key) ?? new Map<string, { at: number; day: string }>();
    // (written anew at the end, so that the oldest stand first)
    this.codes.delete(key);
    if (this.codes.size >= this.maxCodes) this.forgetOld(now);
    games.set(game, { at: now, day: beirutDay(now) });
    this.codes.set(key, games);
  }

  /** The portal has just said "unknown" or "paused" about this code: no "ok" of it stands any more, in any game. */
  forget(code: string): void {
    const key = this.keyOf(code);
    if (key !== null) this.codes.delete(key);
  }

  /**
   * True when an "ok" given at `ok.at` can no longer stand at `now` or later: `keepMs` have gone by,
   * or its day in Beirut is over. (An "ok" given after `now` - to a question asked later and answered
   * sooner - is not old: `add` may come long after the moment its question was asked.)
   */
  private over(ok: { at: number; day: string }, now: number, today: string): boolean {
    return now - ok.at >= this.keepMs || ok.day < today;
  }

  /**
   * Make room for one more code: the codes with no "ok" that can still stand go first; only when that
   * made no room, a tenth of the codes go, the oldest first (a tenth at once, so that a full memory is
   * not looked through again for every new code).
   */
  private forgetOld(now: number): void {
    const today = beirutDay(now);
    for (const [key, games] of this.codes) {
      if ([...games.values()].every((ok) => this.over(ok, now, today))) this.codes.delete(key);
    }
    if (this.codes.size < this.maxCodes) return;
    let excess = this.codes.size - this.maxCodes + Math.max(1, Math.floor(this.maxCodes / 10));
    for (const key of this.codes.keys()) {
      if (excess <= 0) return;
      this.codes.delete(key);
      excess--;
    }
  }
}

/** The missing secret is said once per copy of the server, not at every question. */
let missingSecretSaid = false;

function failed(why: string): 'unreachable' {
  console.error(`[simulator] portal check failed: ${why}`);
  return 'unreachable';
}

/** A question that went wrong in a way that must never let a code in: the visitor is asked to wait (429), as when the portal is asked too much. */
function waitAMoment(why: string): 'busy' {
  console.error(`[simulator] portal check failed: ${why}`);
  return 'busy';
}

/**
 * Ask the portal about one code, for one game. Never throws.
 *
 * @param code  the code; its 8 characters are sent (FIRE, dashes and small letters do not matter)
 * @param game  the name of the game ("fire-chief")
 */
export async function askPortal(code: string, game: string, fetchImpl: typeof fetch = fetch, budget: PortalBudget = SHARED_BUDGET): Promise<PortalVerdict> {
  const written = process.env.SIMULATOR_CHECK_SECRET;
  if (!strongSecret(written)) {
    if (!missingSecretSaid) {
      missingSecretSaid = true;
      console.error('[simulator] portal check failed: SIMULATOR_CHECK_SECRET is missing or too weak, nothing was sent');
    }
    return 'unreachable';
  }
  // (without the tabs, spaces and line breaks at both ends: see strongSecret)
  const secret = secretAsSent(written);
  const characters = normalizeCode(code);
  // (the route only ever asks with a code and a game of the right shape - mistakesInSetup in ./unlock.ts
  // stops the build of a game whose name does not fit: this is a safety net. Nothing is sent, and it is
  // a "wait", not an unreachable portal: a mistake of this side must not let every code in)
  if (characters === null || !GAME_NAME.test(game)) return waitAMoment('bad question');

  const release = budget.take(Date.now());
  if (release === null) return 'busy';
  const url = (onPrivateCopy() ? process.env.SIMULATOR_CHECK_URL?.trim() : undefined) || PORTAL_CHECK_URL;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, PORTAL_TIMEOUT_MS);
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: { Authorization: `Bearer ${secret}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: characters, game }),
      cache: 'no-store',
      // (a firewall's challenge page or anything else that sends us on: not an answer)
      redirect: 'manual',
      signal: controller.signal,
    });
    // (the portal's own "too many questions" - or a firewall in front of it: a "wait", never a "yes")
    if (response.status === 429) return waitAMoment('status 429');
    if (response.status !== 200) return failed(`status ${response.status}`);
    let answer: unknown;
    try {
      answer = await response.json();
    } catch {
      return failed(timedOut ? 'timeout' : 'bad answer');
    }
    const verdict = typeof answer === 'object' && answer !== null && !Array.isArray(answer) ? (answer as Record<string, unknown>).verdict : undefined;
    if (verdict === 'ok' || verdict === 'unknown' || verdict === 'paused') return verdict;
    return failed('bad answer');
  } catch {
    return failed(timedOut ? 'timeout' : 'network');
  } finally {
    clearTimeout(timer);
    release();
  }
}
