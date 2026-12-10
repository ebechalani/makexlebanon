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
 *                that is not 200, an answer that is not one of the three words - and a secret that
 *                is missing or too weak on this side (then nothing is sent at all)
 *   busy         this copy of the server is asking the portal too much just now (PortalBudget):
 *                nothing is sent, and the visitor is asked to wait a moment
 *
 * One try, no retry. The secret is read inside askPortal, on every call, and never written
 * anywhere: not in a log line, not in an answer. A log line names what went wrong
 * ("timeout", "status 401" ...), never the code or the secret.
 *
 * The portal's address is written here, so production cannot be pointed elsewhere by mistake.
 * SIMULATOR_CHECK_URL and SIMULATOR_RUN_LOCK_FROM are read only when VERCEL is not set: on a
 * private copy of the site, for the test of the whole chain.
 *
 * Server only: nothing of the simulator screen may import it (members/client-guard.test.ts),
 * and it imports nothing of ./unlock.ts.
 */
import { normalizeCode } from './code-format.mjs';
import { RUN_LOCK_FROM } from './run-lock-date';

/** Where the portal answers. */
export const PORTAL_CHECK_URL = 'https://make-x2026.vercel.app/api/registration/simulator/check';
/** How long the portal may take to answer, in milliseconds (the browser waits 15 s for the whole answer). */
export const PORTAL_TIMEOUT_MS = 5_000;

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

/**
 * The rule a secret must meet, the same on both sides: at least 32 characters, at least 12
 * different ones, and not the word "makex" in any letter case. A weaker value counts as missing.
 */
export function strongSecret(value: string | undefined): value is string {
  if (typeof value !== 'string' || value.length < 32) return false;
  if (new Set(value).size < 12) return false;
  return !/makex/i.test(value);
}

/**
 * How much this copy of the server may ask the portal: at most `maxInFlight` questions waiting
 * for their answer at once, and at most `maxPerSecond` new questions in one second. Over that
 * the visitor hears "wait a moment" (429) - never "the portal could not be reached", which would
 * let the code in: somebody who floods the site cannot open the lock for everyone that way.
 */
export class PortalBudget {
  private inFlight = 0;
  private windowStart = -Infinity;
  private inWindow = 0;

  constructor(
    readonly maxInFlight = 20,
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

/** The missing secret is said once per copy of the server, not at every question. */
let missingSecretSaid = false;

function failed(why: string): 'unreachable' {
  console.error(`[simulator] portal check failed: ${why}`);
  return 'unreachable';
}

/**
 * Ask the portal about one code, for one game. Never throws.
 *
 * @param code  the code; its 8 characters are sent (FIRE, dashes and small letters do not matter)
 * @param game  the name of the game ("fire-chief")
 */
export async function askPortal(code: string, game: string, fetchImpl: typeof fetch = fetch, budget: PortalBudget = SHARED_BUDGET): Promise<PortalVerdict> {
  const secret = process.env.SIMULATOR_CHECK_SECRET;
  if (!strongSecret(secret)) {
    if (!missingSecretSaid) {
      missingSecretSaid = true;
      console.error('[simulator] portal check failed: SIMULATOR_CHECK_SECRET is missing or too weak, nothing was sent');
    }
    return 'unreachable';
  }
  const characters = normalizeCode(code);
  // (the route only ever asks with a code and a game of the right shape: this is a safety net, nothing is sent)
  if (characters === null || !GAME_NAME.test(game)) return failed('bad question');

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
