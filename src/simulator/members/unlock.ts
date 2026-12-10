/**
 * The server's side of the Examples window: decide what a visitor may see and what they may open.
 *
 * A visitor's browser holds no example at all - no program, no text that explains one, not even
 * a title. It gets all of that only from here, and how much depends on what the request carries:
 *
 *   - no code: the cards of the examples a visitor may SEE, and - to open - the examples the
 *     owner has opened to everyone ("examplesOpenToEveryone" in content/simulator-codes.ts);
 *   - a member code that is on the list ("simulatorCodes"): the same cards, all of them open;
 *   - an advanced code that is on its list ("advancedSimulatorCodes"): every example;
 *   - a student's code from the registration portal (asked through ./portal-check.ts): the
 *     same as a member code - the answer is a member answer, field for field.
 *
 * From the day running needs a code (UnlockSetup.runLockFrom: 12 December 2026, 00:00 in
 * Beirut), every "yes" says so ("lock": true) and the page then lets a run start only with an
 * accepted code. From that day the member codes of the list no longer open anything: the
 * students' codes of the portal take their place. Before that day every answer is what it
 * always was, except that a student's code opens what a member code opens.
 *
 * An example the owner keeps for advanced codes only ("examplesForAdvancedCodesOnly") is left
 * out of the first two answers altogether: not its card, not its title, not the heading of its
 * level when no other card stands under it. Nothing in those answers says that anything was
 * left out, or that a second kind of code exists: the answer to a member code and the answer to
 * an advanced code are made of the very same fields.
 *
 * The simulator has more than one game, and each game has examples of its own. They all leave
 * the server through this one door, by the same rule and with the same codes: a request says
 * which game it is about, and its answer holds the examples of that game and not a word about
 * another one. The code is the same for every game - there is no code "for a game" - and so is
 * the count of wrong codes (see AttemptLimiter): asking about another game gives no new tries.
 * The answer to a request that names its game names that game again ("game"), so that a page can
 * tell that it got what it asked for: a server from before there was a second game knows
 * nothing of "game" and answers every request with the examples of Fire Rescue.
 *
 * It is written as one plain function, handleUnlockRequest(), that gets everything it needs as
 * arguments (the lists of fingerprints, the examples, the clock), so the tests can try every
 * case without a web server. The address of the website that calls it is
 * src/app/api/simulator/unlock/route.ts.
 *
 * What it promises:
 *  - a code that is on neither list gets "no" and nothing else - never an example, never a title;
 *  - that "no" is the same few words whatever was wrong with the code: nobody can learn from
 *    the answers whether a code was close, or which numbers exist;
 *  - the codes themselves are never kept, only their fingerprints (./code-fingerprint.mjs);
 *  - no database, no cookies, nothing is remembered about a visitor.
 *
 * Server only: it uses "node:crypto". Nothing of the simulator screen may import it.
 */
import { timingSafeEqual } from 'node:crypto';
import { FINGERPRINT_PATTERN, fingerprintOf } from './code-fingerprint.mjs';
import { normalizeCode } from './code-format.mjs';

/**
 * What the registration portal said about a student's code (see askPortal in ./portal-check.ts,
 * which this file does not import: the route hands it over in UnlockSetup.askPortal).
 */
export type PortalAnswer = 'ok' | 'unknown' | 'paused' | 'unreachable' | 'busy';

// =============================================================================================
// The list of codes
// =============================================================================================

/** One line of content/simulator-codes.ts. */
export interface CodeEntry {
  /** the number of the code, as in the owner's list (1, 2, 3 ...) */
  no: number;
  /** the fingerprint of the code: 64 hex digits */
  fingerprint: string;
}

/** The fingerprints of a list as bytes; lines that are not a fingerprint (a slip while editing) are left out. */
const parsedLists = new WeakMap<readonly CodeEntry[], Buffer[]>();

function fingerprintBytes(codes: readonly CodeEntry[]): Buffer[] {
  let list = parsedLists.get(codes);
  if (!list) {
    list = codes
      .filter((entry) => typeof entry?.fingerprint === 'string' && FINGERPRINT_PATTERN.test(entry.fingerprint))
      .map((entry) => Buffer.from(entry.fingerprint, 'hex'));
    parsedLists.set(codes, list);
  }
  return list;
}

/**
 * What a typed text is:
 *
 *   'advanced'   a code of the list of advanced codes
 *   'member'     a code of the list of member codes
 *   null         neither (not on a list, cancelled, or not a code at all)
 */
export type CodeKind = 'advanced' | 'member' | null;

/**
 * Look a typed code up in the two lists.
 *
 * The fingerprint of the typed code is worked out once and then compared with EVERY fingerprint
 * of BOTH lists, each time with a comparison that takes the same time whether the two agree or
 * not: how long the answer takes says nothing about the lists, nor about which list a code is on.
 * A code that is (by a slip while editing) on both lists counts as an advanced code.
 */
export async function kindOfCode(typed: unknown, memberCodes: readonly CodeEntry[], advancedCodes: readonly CodeEntry[]): Promise<CodeKind> {
  const characters = normalizeCode(typed);
  if (characters === null) return null;
  const mine = Buffer.from(await fingerprintOf(characters), 'hex');
  let member = false;
  let advanced = false;
  for (const theirs of fingerprintBytes(memberCodes)) {
    if (timingSafeEqual(mine, theirs)) member = true;
  }
  for (const theirs of fingerprintBytes(advancedCodes)) {
    if (timingSafeEqual(mine, theirs)) advanced = true;
  }
  return advanced ? 'advanced' : member ? 'member' : null;
}

/** No code at all: for the answers that look at one list only. */
const NO_CODES: readonly CodeEntry[] = [];

/** True when the typed text is a code of this one list (see kindOfCode). */
export async function isMemberCode(typed: unknown, codes: readonly CodeEntry[]): Promise<boolean> {
  return (await kindOfCode(typed, codes, NO_CODES)) === 'member';
}

// =============================================================================================
// A courtesy limit on wrong codes
// =============================================================================================

/** What the limiter answers to "may a code from this address be checked now?". */
export interface Turn {
  /** 0: yes, check it now. Otherwise: the seconds after which this address may ask again */
  wait: number;
  /** to be called when the code turned out to be RIGHT: a right code does not count */
  giveBack: () => void;
}

const NOTHING_TO_GIVE_BACK = (): void => {};

/** For a request the limiter does not look at. */
const FREE_TURN: Turn = { wait: 0, giveBack: NOTHING_TO_GIVE_BACK };

/**
 * Slows down wrong codes that come from one address - without ever shutting an address out for a time.
 *
 * This is a courtesy, not a wall, and it is best effort only. The count lives in the memory of
 * one running copy of the server; on Vercel (serverless) there can be several copies, they come
 * and go, and each one counts for itself - so the real limit is "about this many, per copy".
 * That is enough for what it is for: checking a code costs computing time on purpose (see
 * ./code-fingerprint.mjs), and a script that tries codes in a loop must not be able to use up
 * the server with it. Guessing a code is hopeless without it as well (31^8 possibilities).
 *
 * How it works:
 *  - an address may have `limit` wrong codes checked at full speed within `windowMs`. A try is
 *    counted the moment its check begins - so a thousand requests sent in the same instant
 *    cannot all slip through before the first one is counted - and it is given back when the
 *    code turns out to be right;
 *  - an address that has used up its tries is NOT locked out. It goes into a slow lane: one
 *    code is checked every `slowEveryMs`, and in between the answer is "wait a moment" (429),
 *    which costs no computing time. A right code that gets its turn opens the examples like
 *    any other, and does not use the turn up.
 *
 * So it cannot stand in the way of a member for long, and it cannot be turned against others:
 *  - only WRONG codes count. A right code never counts, and a request without a code is never
 *    even looked at by the limiter;
 *  - the limit is far above "a few typing mistakes": a whole classroom behind one school address
 *    can type its codes, mistakes included, without reaching it;
 *  - when an address did reach it - a script, or a room full of browsers that still send a
 *    cancelled code on every visit - a member there waits a second, not ten minutes: there is
 *    no penalty time that somebody could keep going with a handful of wrong codes. (Only while
 *    a script at the very same address goes on sending wrong codes, faster than one a second,
 *    does it take most of the turns; a second after it stops, the member is in.)
 *  - the count of an address starts again after `windowMs`;
 *  - a request whose address is not known is not limited at all (see handleUnlockRequest),
 *    rather than letting all such visitors share one count.
 *
 * The count belongs to an address and to nothing else. The simulator has several games behind
 * the one address of the server, and a wrong code is a wrong code in all of them: whichever
 * game a request is about, it draws on the same tries.
 */
export class AttemptLimiter {
  private readonly clients = new Map<string, { tries: number; since: number; nextSlowTurn: number }>();

  constructor(
    /** wrong codes from one address that are checked at full speed ... */
    readonly limit = 100,
    /** ... within this many milliseconds */
    readonly windowMs = 10 * 60 * 1000,
    /** addresses remembered at most (when there are more, the oldest counts are dropped) */
    readonly maxClients = 5000,
    /** an address over its limit gets one code checked every so many milliseconds */
    readonly slowEveryMs = 1000,
  ) {}

  /**
   * Ask for a turn: may a code from this address be checked now? Asking takes the turn, so
   * call it once per code, and call `giveBack()` of the answer when the code was right.
   */
  admit(client: string, now: number): Turn {
    let entry = this.clients.get(client);
    if (entry && now - entry.since >= this.windowMs) {
      this.clients.delete(client);
      entry = undefined;
    }
    if (!entry) {
      if (this.clients.size >= this.maxClients) this.forgetOld(now);
      entry = { tries: 0, since: now, nextSlowTurn: 0 };
      this.clients.set(client, entry);
    }
    const count = entry;

    // ---- under the limit: at full speed
    if (count.tries < this.limit) {
      count.tries++;
      let given = false;
      return {
        wait: 0,
        giveBack: () => {
          if (given) return;
          given = true;
          count.tries--;
          // nothing left to remember about this address
          if (count.tries === 0 && this.clients.get(client) === count) this.clients.delete(client);
        },
      };
    }

    // ---- over the limit: the slow lane, one code every `slowEveryMs`
    if (now >= count.nextSlowTurn) {
      const before = count.nextSlowTurn;
      const mine = now + this.slowEveryMs;
      count.nextSlowTurn = mine;
      return {
        wait: 0,
        giveBack: () => {
          // (unless somebody else has taken a turn in the meantime)
          if (count.nextSlowTurn === mine) count.nextSlowTurn = before;
        },
      };
    }
    return { wait: Math.max(1, Math.ceil((count.nextSlowTurn - now) / 1000)), giveBack: NOTHING_TO_GIVE_BACK };
  }

  private forgetOld(now: number): void {
    for (const [client, entry] of this.clients) {
      if (now - entry.since >= this.windowMs) this.clients.delete(client);
    }
    // still full of fresh counts: start again rather than grow without end
    if (this.clients.size >= this.maxClients) this.clients.clear();
  }
}

// =============================================================================================
// The request
// =============================================================================================

/** A request may be this large at most (a code in JSON is about 30 bytes). */
export const MAX_BODY_BYTES = 512;

/** The heading over the cards of one level, as it is sent to the browser. */
export interface LevelHeading {
  /** the name the cards refer to: "starter" */
  id: string;
  /** the word on the coloured label: "Starter" */
  title: string;
  /** the few words after it: what the examples of this level are about */
  about: string;
}

/** A card as it is sent to the browser: an example this visitor may see. */
export interface VisibleCard {
  id: string;
  title: string;
  /** the id of its level (see LevelHeading) */
  level: string;
}

/** An example as it is sent to the browser: one this visitor may open. */
export interface UnlockedExample extends VisibleCard {
  /** what the program does and when it works */
  description: string;
  /** the blocks (what Blockly.serialization.workspaces.save() writes) - or, in Fire Cadet, the row of coding cards (fire-cadet/cards.ts) */
  program: unknown;
}

/**
 * Why a request was refused. Deliberately few and vague:
 *
 *   invalid-code        the code is on neither list (never typed right, cancelled, or not a code at all), and
 *                       the portal does not know it either - or it is a member code, from the day running needs a code
 *   code-paused         the portal knows the code, but it is paused for now (its school or club is not approved, or suspended)
 *   bad-request         the request is not `{ "game": "...", "code": "..." }` (each of the two may be left out), or it does not say that it is JSON
 *   unknown-game        the request names a game, and it is not a game this server has examples for
 *   too-large           the request is larger than MAX_BODY_BYTES
 *   too-many-attempts   too many wrong codes from this address: wait a moment (see Retry-After) and try again
 *   method-not-allowed  anything but POST
 *
 * "unknown-game" says that much and no more: the answer does not list the games there are.
 */
export type UnlockRefusal = 'invalid-code' | 'code-paused' | 'bad-request' | 'unknown-game' | 'too-large' | 'too-many-attempts' | 'method-not-allowed';

export type UnlockAnswer =
  | {
      ok: true;
      /**
       * The game this answer is about - the name the request gave it. It is there when the
       * request named its game, and only then: the answer to a request without "game" is, field
       * for field, what it was while Fire Rescue was the only game.
       */
      game?: string;
      /** true: the code is on a list. false: there was no code */
      member: boolean;
      /** the headings of the levels that have a card below, in the order of the Examples window */
      levels: LevelHeading[];
      /** every example this visitor may SEE, in the order of the Examples window: enough to draw its card */
      cards: VisibleCard[];
      /** the examples this visitor may OPEN: with a code every card, without one those open to everyone (often none) */
      examples: UnlockedExample[];
      /**
       * true from the day running needs a code (and unless the organiser switched that off): the
       * page lets a run start only with an accepted code. Not there before that day.
       */
      lock?: true;
    }
  | { ok: false; reason: UnlockRefusal };

export interface UnlockRequest {
  /** the HTTP method */
  method: string;
  /** the text of the request; null when it was larger than MAX_BODY_BYTES and was not read to the end */
  body: string | null;
  /** what the request says its text is (the "Content-Type" header); null when it does not say */
  contentType: string | null;
  /** where the request came from (an address), for the courtesy limit; null when that is not known */
  client: string | null;
}

export interface UnlockResponse {
  status: number;
  headers: Record<string, string>;
  body: UnlockAnswer;
}

/** The examples of one game of the simulator, as the server holds them. */
export interface GameExamples {
  /** the name of the game, as a request writes it: "fire-rescue" */
  game: string;
  /** every example of the game with its description and its program, in the order of the Examples window */
  examples: readonly UnlockedExample[];
  /** the headings of the levels, in the order of the Examples window */
  levels: readonly LevelHeading[];
}

/**
 * The game a request is about when it names none.
 *
 * While Fire Rescue was the only game, its page asked with `{}` or `{ "code": "..." }`. A page
 * that was loaded then goes on asking like that for as long as its browser tab stays open - and
 * it must go on getting the examples of Fire Rescue, not a refusal. Every page written since
 * names its game, so this is never the way to ask for another game.
 */
export const GAME_WHEN_NONE_IS_NAMED = 'fire-rescue';

export interface UnlockSetup {
  /** the list of member codes ("simulatorCodes" in content/simulator-codes.ts): they work in every game */
  codes: readonly CodeEntry[];
  /** the list of advanced codes ("advancedSimulatorCodes"): they work in every game too */
  advancedCodes: readonly CodeEntry[];
  /**
   * The examples of every game. A request names one of these games and is answered from its
   * examples alone. The ids of the examples must be different across ALL games, because the
   * two lists below name an example by its id and nothing else (see mistakesInSetup).
   */
  games: readonly GameExamples[];
  /** ids of the examples anyone may open without a code ("examplesOpenToEveryone"), of any game; ids that do not exist are ignored */
  openToEveryone: readonly string[];
  /**
   * ids of the examples that only an advanced code shows ("examplesForAdvancedCodesOnly"), of
   * any game; ids that do not exist are ignored. An id that is also in `openToEveryone` stays
   * hidden: the stricter rule wins.
   */
  advancedOnly: readonly string[];
  /** counts the wrong codes of an address - one count for all games */
  limiter?: AttemptLimiter;
  /** the clock, in milliseconds (the tests bring their own) */
  now?: () => number;
  /**
   * From this moment (ms) running a simulator needs a code (RUN_LOCK_FROM in ./run-lock-date.ts):
   * the member codes of the list stop working, every "yes" carries "lock": true, and when the
   * portal cannot answer a student's code is let in. Left out: never (the answers of before).
   */
  runLockFrom?: number;
  /** true: the organiser switched the lock off (SIMULATOR_RUN_LOCK=off) - no "lock" in the answers; the member codes stay off */
  runLockOff?: () => boolean;
  /** asks the registration portal about a code that is on neither list: its 8 characters and the game. Left out: such a code is wrong */
  askPortal?: (code: string, game: string) => Promise<PortalAnswer>;
}

/**
 * What is wrong with the lists in a way that must not go live:
 *
 *   - every line of "examplesForAdvancedCodesOnly" that is not the id of an example, of any game;
 *   - two games that each have an example with the same id.
 *
 * Answering a request, a line of the first kind simply hides nothing (see handleUnlockRequest).
 * But that is the dangerous direction: 'smart-buckett' instead of 'smart-bucket' - or an example
 * whose id was changed in a sample-catalog.ts and not here - and the example the owner believes
 * hidden is shown to every visitor. So the website's address
 * (src/app/api/simulator/unlock/route.ts) asks this function once, when the site is built, and
 * refuses to be built while it names anything: the site then stays as it was until the line is
 * put right.
 *
 * The second kind is a slip of whoever writes examples, not of the owner. The owner's lists name
 * an example by its id alone, so with one id in two games a single line would open - or hide -
 * an example in each of them, and the owner would have decided about one only.
 *
 * (A misspelt id in "examplesOpenToEveryone" is harmless - the example stays locked - and an id
 * on both lists stays hidden; the tests point both out, the website is built all the same.)
 *
 * Gives the mistakes in plain words, one text each; none when all is well. The texts name only
 * what the owner wrote and the names of games, never an example: they end up in a build log.
 */
export function mistakesInSetup(setup: Pick<UnlockSetup, 'games' | 'advancedOnly'>): string[] {
  const mistakes: string[] = [];
  /** every id there is, with the game it was seen in first */
  const ids = new Map<string, string>();
  const sharedBy = new Set<string>();
  for (const { game, examples } of setup.games) {
    for (const example of examples) {
      const other = ids.get(example.id);
      if (other === undefined) ids.set(example.id, game);
      else if (other !== game) sharedBy.add(`"${other}" and "${game}"`);
    }
  }
  for (const games of sharedBy) {
    mistakes.push(
      `The examples: the games ${games} each have an example with the same id. Every id must be different across all games, because content/simulator-codes.ts names an example by its id alone: ` +
        'one line there would open or hide an example in both games. Give one of the two examples another id in its sample-catalog.ts (the tests in src/simulator/members/members.test.ts say which id it is).',
    );
  }
  if (!Array.isArray(setup.advancedOnly)) return [...mistakes, 'content/simulator-codes.ts: "examplesForAdvancedCodesOnly" is not a list any more: it must be [ ... ] with one id per line.'];
  for (const id of setup.advancedOnly) {
    if (typeof id !== 'string' || !ids.has(id)) {
      mistakes.push(
        `content/simulator-codes.ts: "examplesForAdvancedCodesOnly" holds ${typeof id === 'string' ? `'${id}'` : 'a line that is not an id in quotes'}, which is not the id of an example of any game - so the example it was meant for would NOT be hidden. ` +
          'Compare it, letter by letter, with the ids listed at the top of that file.',
      );
    }
  }
  return mistakes;
}

/** Never keep an answer anywhere: not in the browser, not in between. */
const NO_STORE = { 'Cache-Control': 'no-store' };

function refuse(status: number, reason: UnlockRefusal, headers: Record<string, string> = {}): UnlockResponse {
  return { status, headers: { ...NO_STORE, ...headers }, body: { ok: false, reason } };
}

/**
 * The answer "yes": what this visitor may see, and what of it they may open.
 *
 * @param visible  the examples whose cards are shown
 * @param open     the ones of them that can be opened (a part of `visible`)
 * @param named    the game as the request named it; undefined when the request named none
 */
function hand(member: boolean, visible: readonly UnlockedExample[], open: readonly UnlockedExample[], levels: readonly LevelHeading[], named: string | undefined, lock: boolean): UnlockResponse {
  return {
    status: 200,
    headers: { ...NO_STORE },
    body: {
      ok: true,
      // (said back only to a request that named its game: see UnlockAnswer.game)
      ...(named === undefined ? {} : { game: named }),
      member,
      // (everything is copied field by field: nothing but these ever leaves the server)
      // a heading goes out only together with a card of its level
      levels: levels.filter((level) => visible.some((example) => example.level === level.id)).map(({ id, title, about }) => ({ id, title, about })),
      cards: visible.map(({ id, title, level }) => ({ id, title, level })),
      examples: open.map(({ id, title, level, description, program }) => ({ id, title, level, description, program })),
      // (from the day running needs a code: see UnlockAnswer.lock)
      ...(lock ? { lock: true as const } : {}),
    },
  };
}

/**
 * True when the request says that its text is JSON ("application/json", with or without a
 * charset after it).
 *
 * A request that carries a text must say so. This is not fussiness: a web page on ANOTHER
 * website can make a visitor's browser send plain text or a form to this address without
 * asking, but not JSON - for JSON the browser first asks this server for permission, which it
 * does not get. So no other website can use its visitors' browsers to try codes here (and use
 * up their tries, or the server's computing time). The simulator's own page always says JSON.
 */
function saysJson(contentType: string | null): boolean {
  return contentType !== null && /^application\/json\s*(;|$)/i.test(contentType.trim());
}

/** What a request asks: about which game, and with which code. */
interface Sent {
  /** what stands under "game", as it was sent - whatever it is; undefined when the request names no game */
  game: unknown;
  /** the text of the code; '' when there is none (no "code" at all, null, an empty text or only blanks) */
  code: string;
}

/** What was sent: the game and the code (see Sent), or 'bad' when the request is not of the expected kind. */
function sentRequest(body: string): Sent | 'bad' {
  if (body.trim() === '') return { game: undefined, code: '' };
  let sent: unknown;
  try {
    sent = JSON.parse(body);
  } catch {
    return 'bad';
  }
  if (typeof sent !== 'object' || sent === null || Array.isArray(sent)) return 'bad';
  const { game, code } = sent as Record<string, unknown>;
  if (code === undefined || code === null) return { game, code: '' };
  if (typeof code !== 'string') return 'bad';
  return { game, code: code.trim() };
}

/**
 * Answer one request to /api/simulator/unlock.
 *
 *   POST { "game": "fire-chief" }                      ->  200  { ok: true, game: "fire-chief", member: false, levels, cards, examples }
 *                                                               cards: what a visitor may see; examples: the ones open to everyone
 *   POST { "game": "fire-chief", "code": "FIRE-7K2M-9QXD" }
 *     a member code of the list                        ->  200  { ok: true, game: "fire-chief", member: true, levels, cards, examples }
 *                                                               the same cards, and every one of them as an example
 *     an advanced code of its list                     ->  200  { ok: true, game: "fire-chief", member: true, levels, cards, examples }
 *                                                               every example of that game
 *     a student's code the portal says "ok" to         ->  200  { ok: true, game: "fire-chief", member: true, levels, cards, examples }
 *                                                               exactly what a member code gets
 *     a code on neither list, unknown to the portal    ->  403  { ok: false, reason: "invalid-code" }       never any example
 *     a code the portal says is paused                 ->  403  { ok: false, reason: "code-paused" }
 *     too many wrong codes just now                    ->  429  { ok: false, reason: "too-many-attempts" }  the code was not looked at
 *   a "game" that is not one of the setup's games      ->  400  { ok: false, reason: "unknown-game" }       the code was not looked at
 *   anything that is not such a request                ->  4xx  { ok: false, reason }                        never any example
 *
 * "game" is the name of a game of the setup ("fire-rescue", "fire-chief", "warehouse-sort", "locker-room", "fire-cadet",
 * "fire-fighter", "robot-en-fete", "logistique-intelligente", "drone"), written exactly like that. A request WITHOUT "game" is about Fire Rescue (see GAME_WHEN_NONE_IS_NAMED): `{}` and
 * `{ "code": "..." }` are answered as they always were - without "game" in the answer. A request
 * that names its game gets the name back, so that its page can see that the answer is about the
 * game it asked for.
 *
 * A level is { id, title, about }, a card { id, title, level }, an example
 * { id, title, level, description, program }. Every one of them belongs to the game the
 * request named: an answer never holds anything of another game.
 *
 * The examples kept for advanced codes only are in the third answer and in no other: the first
 * two do not hold their cards, and do not say that there are any. The second and the third
 * answer have the same shape, so nothing in a member's answer gives away that another kind of
 * code exists.
 *
 * From setup.runLockFrom on (design 4.3):
 *   - every "yes" carries "lock": true (not when setup.runLockOff() says the lock is switched off);
 *   - a member code of the list is refused as a wrong code - without asking the portal, and without counting;
 *   - when the portal cannot answer, a code of the right shape is let in with the members' examples:
 *     a student is stopped only by a clear "no" (before that day such a code is refused);
 *   - the portal's own limit ("busy") is a "wait a moment", never a "yes".
 * An advanced code works on either side of the date, without the portal.
 */
export async function handleUnlockRequest(request: UnlockRequest, setup: UnlockSetup): Promise<UnlockResponse> {
  if (request.method !== 'POST') return refuse(405, 'method-not-allowed', { Allow: 'POST' });
  if (request.body === null || Buffer.byteLength(request.body, 'utf8') > MAX_BODY_BYTES) return refuse(413, 'too-large');
  // (an empty request - no game, no code - has no text to describe)
  if (request.body.trim() !== '' && !saysJson(request.contentType)) return refuse(415, 'bad-request');

  const sent = sentRequest(request.body);
  if (sent === 'bad') return refuse(400, 'bad-request');

  // ---- which game. Only a request that names NO game means Fire Rescue; whatever else stands
  // there must be the name of a game, letter for letter (null, a number and 'Fire-Chief' are none).
  // This comes before the code is looked at: a request about a game that does not exist costs
  // no computing time, uses up no try, and is answered alike with a right code, a wrong one and none.
  const name = sent.game === undefined ? GAME_WHEN_NONE_IS_NAMED : sent.game;
  const game = setup.games.find((one) => one.game === name);
  if (!game) return refuse(400, 'unknown-game');
  const { code } = sent;
  /** the name to say back: the game's own, and only when the request gave one */
  const named = sent.game === undefined ? undefined : game.game;
  // ---- the day running needs a code
  const now = (setup.now ?? Date.now)();
  const afterDate = setup.runLockFrom !== undefined && now >= setup.runLockFrom;
  const lockOn = afterDate && !(setup.runLockOff?.() ?? false);

  // what everybody without an advanced code may see: every example of this game that is not kept for advanced codes
  const hidden = new Set(setup.advancedOnly);
  const forMembers = game.examples.filter((example) => !hidden.has(example.id));

  // ---- no code: the members' cards, and to open only what the owner has opened to everyone
  if (code === '') {
    const open = new Set(setup.openToEveryone);
    return hand(
      false,
      forMembers,
      forMembers.filter((example) => open.has(example.id)),
      game.levels,
      named,
      lockOn,
    );
  }

  // ---- a code: the examples of its kind, or nothing
  // (text that cannot be a code needs no working out: the answer is the same "no")
  const characters = normalizeCode(code);
  if (characters === null) return refuse(403, 'invalid-code');

  // the courtesy limit (an address that is not known is not limited: see AttemptLimiter).
  // The count belongs to the address, whatever game the request is about.
  const turn = setup.limiter && request.client !== null ? setup.limiter.admit(request.client, now) : FREE_TURN;
  if (turn.wait > 0) return refuse(429, 'too-many-attempts', { 'Retry-After': String(turn.wait) });

  // (a code is looked up in the two lists alone: what it is does not depend on the game)
  const kind = await kindOfCode(code, setup.codes, setup.advancedCodes);
  if (kind === 'advanced') {
    // a right code never counts
    turn.giveBack();
    // (the organiser can see how often one is used - never which one)
    if (setup.runLockFrom !== undefined) console.info('[simulator] advanced code used');
    return hand(true, game.examples, game.examples, game.levels, named, lockOn);
  }
  if (kind === 'member') {
    turn.giveBack();
    // from the day running needs a code the member codes no longer open anything: the students' codes of the portal take their place
    if (afterDate) return refuse(403, 'invalid-code');
    return hand(true, forMembers, forMembers, game.levels, named, lockOn);
  }
  // ---- on neither list: perhaps a student's code of the registration portal
  if (!setup.askPortal) return refuse(403, 'invalid-code');
  const verdict = await setup.askPortal(characters, game.game);
  switch (verdict) {
    case 'ok':
      turn.giveBack();
      return hand(true, forMembers, forMembers, game.levels, named, lockOn);
    case 'paused':
      turn.giveBack();
      return refuse(403, 'code-paused');
    case 'busy':
      // (this copy of the server asks the portal too much just now: the code was not looked at)
      turn.giveBack();
      return refuse(429, 'too-many-attempts', { 'Retry-After': '2' });
    case 'unreachable':
      // a student is stopped only by a clear "no": from the day running needs a code, a code the portal could not be asked about is let in
      if (afterDate) {
        turn.giveBack();
        return hand(true, forMembers, forMembers, game.levels, named, lockOn);
      }
      return refuse(403, 'invalid-code');
    default:
      // 'unknown' - and anything else: a wrong code, which counts
      return refuse(403, 'invalid-code');
  }
}
