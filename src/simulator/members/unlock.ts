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
 *  - the codes themselves are never kept, only their fingerprints (./code-fingerprint.mjs) - and,
 *    for a few minutes, a keyed hash of a student's code the portal said "ok" to (see
 *    UnlockSetup.recentOk), for a minute one of a code refused without counting (see
 *    UnlockSetup.recentRefusals);
 *  - no database, no cookies, nothing is remembered about a visitor.
 *
 * Server only: it uses "node:crypto". Nothing of the simulator screen may import it.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { FINGERPRINT_PATTERN, fingerprintOf } from './code-fingerprint.mjs';
import { normalizeCode } from './code-format.mjs';

/**
 * What the registration portal said about a student's code (see askPortal in ./portal-check.ts,
 * which this file does not import: the route hands it over in UnlockSetup.askPortal).
 */
export type PortalAnswer = 'ok' | 'unknown' | 'paused' | 'unreachable' | 'busy';

/**
 * The codes the portal said "ok" to a moment ago (RecentOk in ./portal-check.ts, which the route
 * hands over in UnlockSetup.recentOk). `code` is a code or its 8 characters, `game` the name of a
 * game, `now` a time in milliseconds.
 */
export interface RecentPortalOk {
  /** true when the portal said "ok" to this code, for this game, a moment ago */
  has(code: string, game: string, now: number): boolean;
  /** the portal has just said "ok" */
  add(code: string, game: string, now: number): void;
  /** the portal has just said "unknown" or "paused": the code's "ok" stands no more, in any game */
  forget(code: string): void;
}

/** A "no" that does not count, as RecentRefusals keeps it: a member code from the date, a paused code. */
export type QuietRefusal = 'invalid-code' | 'code-paused';

/**
 * The codes refused a moment ago without counting (RecentRefusals below, which the route hands
 * over in UnlockSetup.recentRefusals). `characters` are the 8 characters of a code (normalizeCode),
 * `now` a time in milliseconds.
 */
export interface RecentQuietRefusals {
  /** the "no" this code got a moment ago, or null */
  get(characters: string, now: number): QuietRefusal | null;
  /** this code has just been refused without counting; its request came at `now` */
  add(characters: string, refusal: QuietRefusal, now: number): void;
  /** the portal has just said "ok" or "unknown" about this code: its "no" stands no more */
  forget(characters: string): void;
}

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
 *    rather than letting all such visitors share one count;
 *  - an IPv6 address is counted by its network, its first 64 bits (see addressToCount): within
 *    its /64 a machine can take a new address at will, and each would start a new count.
 *
 * The count belongs to an address and to nothing else. The simulator has several games behind
 * the one address of the server, and a wrong code is a wrong code in all of them: whichever
 * game a request is about, it draws on the same tries.
 *
 * It remembers `maxClients` addresses at most. When a new one comes and there is no room, the
 * counts whose window is over are dropped; and when that is not enough, a tenth of the counts of
 * addresses still under the limit, the oldest first. A count in the slow lane goes only when
 * every count is in the slow lane, and then only the one oldest count, to make room for the new
 * address: dropping such a count gives its address `limit` new tries at full speed - and whoever
 * can send wrong codes from enough addresses would otherwise wipe every count, their own with it.
 */
export class AttemptLimiter {
  private readonly clients = new Map<string, { tries: number; since: number; nextSlowTurn: number }>();

  constructor(
    /** wrong codes from one address that are checked at full speed ... */
    readonly limit = 100,
    /** ... within this many milliseconds */
    readonly windowMs = 10 * 60 * 1000,
    /** addresses remembered at most (when there would be more, some counts are dropped: see above) */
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

  /** Make room for a new address (see the end of the explanation above). */
  private forgetOld(now: number): void {
    for (const [client, entry] of this.clients) {
      if (now - entry.since >= this.windowMs) this.clients.delete(client);
    }
    // that made room: nothing else goes
    if (this.clients.size < this.maxClients) return;
    // still full of fresh counts: a tenth of those of addresses still under the limit go, the oldest
    // first, rather than growing without end - a tenth at once, so that a full memory is not looked
    // through again for every new address. (The map is in the order in which the counts began: a
    // count that begins again is written anew.)
    let excess = this.clients.size - this.maxClients + Math.max(1, Math.floor(this.maxClients / 10));
    for (const [client, entry] of this.clients) {
      if (excess <= 0) break;
      if (entry.tries < this.limit) {
        this.clients.delete(client);
        excess--;
      }
    }
    // every count in the slow lane: the oldest goes - one, the room the new address needs
    for (const client of this.clients.keys()) {
      if (this.clients.size < this.maxClients) return;
      this.clients.delete(client);
    }
  }
}

/** An IPv4 address, written as usual: four numbers from 0 to 255, a port after it left out ("203.0.113.7"); null when it is not one. */
function ipv4Of(text: string): string | null {
  const parts = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::\d{1,5})?$/.exec(text);
  if (!parts) return null;
  const numbers = parts.slice(1).map(Number);
  return numbers.every((n) => n <= 255) ? numbers.join('.') : null;
}

/** The eight 16-bit groups of an IPv6 address ("2001:db8::7", "[2001:db8::7]:443", "fe80::1%eth0", "::ffff:203.0.113.7"); null when it is not one. */
function ipv6Groups(text: string): number[] | null {
  let address = text;
  // in brackets, perhaps with a port after them
  const bracketed = /^\[([^\]]*)\](?::\d{1,5})?$/.exec(address);
  if (bracketed) address = bracketed[1];
  // the zone of a local address
  const zone = address.indexOf('%');
  if (zone >= 0) address = address.slice(0, zone);
  if (!address.includes(':') || address.length > 45) return null;
  // the last 32 bits may be written as an IPv4 address
  let tail: number[] = [];
  const v4 = /^(.*:)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(address);
  if (v4) {
    const dotted = ipv4Of(v4[2]);
    if (dotted === null) return null;
    const [a, b, c, d] = dotted.split('.').map(Number);
    tail = [(a << 8) | b, (c << 8) | d];
    address = v4[1].endsWith('::') ? v4[1] : v4[1].slice(0, -1);
  }
  const halves = address.split('::');
  if (halves.length > 2) return null;
  const groupsOf = (part: string): number[] | null => {
    if (part === '') return [];
    const groups: number[] = [];
    for (const group of part.split(':')) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return null;
      groups.push(parseInt(group, 16));
    }
    return groups;
  };
  const head = groupsOf(halves[0]);
  const rest = halves.length === 2 ? groupsOf(halves[1]) : [];
  if (head === null || rest === null) return null;
  const written = head.length + rest.length + tail.length;
  if (halves.length === 1) return written === 8 ? [...head, ...tail] : null;
  // "::" stands for one group of zeros at least
  if (written > 7) return null;
  return [...head, ...new Array<number>(8 - written).fill(0), ...rest, ...tail];
}

/**
 * The address a request came from, as the courtesy limit counts it (see AttemptLimiter):
 *
 *   203.0.113.7                    an IPv4 address, as it is (a port after it left out)
 *   2001:db8:7:1::/64              an IPv6 address: its network, the first 64 bits
 *   203.0.113.7                    ... except an IPv4 address written as IPv6 (::ffff:203.0.113.7)
 *
 * A home, a school, a phone or a rented server gets at least a whole /64 from its provider, and
 * within it a machine can take a new address at will: counted address by address, each of them
 * would start with `limit` new tries. An IPv4 address is counted alone: a whole school often
 * shares one, and two schools must not share a count. Brackets, a port and a zone ("%eth0") are
 * left out; small and capital letters are the same. A text that is no address is counted as it
 * is, cut to 64 characters.
 */
export function addressToCount(address: string): string {
  const text = address.trim();
  const v4 = ipv4Of(text);
  if (v4 !== null) return v4;
  const groups = ipv6Groups(text);
  if (groups === null) return text.slice(0, 64);
  if (groups.slice(0, 5).every((group) => group === 0) && groups[5] === 0xffff) {
    return [groups[6] >> 8, groups[6] & 255, groups[7] >> 8, groups[7] & 255].join('.');
  }
  return `${groups
    .slice(0, 4)
    .map((group) => group.toString(16))
    .join(':')}::/64`;
}

/**
 * How many fingerprints (./code-fingerprint.mjs) this copy of the server works out at once.
 *
 * A fingerprint takes time on purpose - a tenth to a fifth of a second of work, as the server goes -
 * and it is worked out by the few threads that Node.js keeps for such work: the same threads that
 * look up the address of the registration portal before a question is sent to it. The courtesy
 * limit counts each network on its own, so codes sent from many networks at once could still
 * queue up so much work that everything else waits behind it, the question to the portal too
 * (and codes that never count - an old member code, a paused code - are not stopped by it at all).
 *
 * So at most `max` are worked out at once. A code over that waits for its place, in the order the
 * codes came, behind at most `maxWaiting - 1` others: a whole class that opens the simulator in the
 * same minute is only a little slower.
 *
 * The line is shared between networks (a network: the address the courtesy limit counts, see
 * addressToCount). While nobody else needs it, one network may fill it alone - a class behind one
 * school address. When it is full and a code of another network comes, the network with the most
 * codes in the line gives up its newest one, as long as it has at least two more there than the
 * network of the new code. So whoever keeps sending codes from one network - codes that never
 * count, too - can slow the others down a little, never keep them out. The price: when codes of
 * many networks want a place at the same moment, each network keeps only a code or two in the line,
 * and the students of a class behind one address may be asked to wait a moment, some more than once.
 *
 * What the line cannot do: codes sent from many networks at once, each with only a code or two in
 * the line, leave no network with codes to give up - such a flood still fills it, and the others are
 * asked to wait, as everybody was before the line was shared. (It takes many addresses, with wrong
 * codes or with many different codes that never count: a code refused a moment ago without counting
 * - a paused code, an old member code - is answered before the line, but only after its first
 * refusal, see RecentRefusals.)
 *
 * A code that finds no place in the line, or gives its place up, is not looked at: "wait a moment"
 * (429, Retry-After 1), and its try is given back. (The page waits that moment out by itself: see
 * requestUnlockPatiently in ../ui/member-unlock.ts.)
 *
 * The line holds no code: for each code that waits, a way to wake it and its network, nothing else,
 * and only while it waits.
 */
export class FingerprintCap {
  /** places in use: fingerprints being worked out */
  private working = 0;
  /** the codes that wait for a place, the first in the line first: the network of each, and a way to wake it (true: its place; false: it gave its place in the line up) */
  private readonly line: Array<{ network: string; wake: (placed: boolean) => void }> = [];

  constructor(
    /** fingerprints worked out at once, at most */
    readonly max = 8,
    /** codes waiting for a place, at most */
    readonly maxWaiting = 32,
  ) {}

  /**
   * A place to work out one fingerprint, for a code from `network` (the address the courtesy limit
   * counts; '' when it is not known): at once while one is free, otherwise once the codes ahead in
   * the line are done. null: no place - do not work it out (the line is full, or this code gave its
   * place in the line up to a code of another network). Otherwise call the result once the
   * fingerprint is done (more calls change nothing): its place goes to the code that has waited
   * longest, or becomes free.
   */
  async take(network = ''): Promise<(() => void) | null> {
    if (this.working < this.max) {
      this.working++;
    } else {
      if (this.line.length >= this.maxWaiting && !this.makeRoomFor(network)) return null;
      // (the place is handed over as it is: `working` stays the same - see the end)
      const placed = await new Promise<boolean>((wake) => this.line.push({ network, wake }));
      if (!placed) return null;
    }
    let done = false;
    return () => {
      if (done) return;
      done = true;
      const next = this.line.shift();
      if (next) next.wake(true);
      else this.working--;
    };
  }

  /**
   * The line is full and a code of `network` comes: the network with the most codes in the line
   * (the one whose first code came first, when two have as many) gives up its newest code - when it
   * has at least two more codes there than `network`. True when a place in the line was made.
   */
  private makeRoomFor(network: string): boolean {
    const waiting = new Map<string, number>();
    for (const code of this.line) waiting.set(code.network, (waiting.get(code.network) ?? 0) + 1);
    const own = waiting.get(network) ?? 0;
    let most = network;
    let mostWaiting = own;
    for (const [other, count] of waiting) {
      if (count > mostWaiting) {
        most = other;
        mostWaiting = count;
      }
    }
    if (mostWaiting < own + 2) return false;
    const newest = this.line.findLastIndex((code) => code.network === most);
    const [out] = this.line.splice(newest, 1);
    out.wake(false);
    return true;
  }
}

// =============================================================================================
// The codes refused a moment ago without counting
// =============================================================================================

/** How long a "no" that does not count stands for its code, in milliseconds (see RecentRefusals). */
export const RECENT_REFUSAL_MS = 60 * 1000;

/**
 * The codes refused a moment ago without counting, on this copy of the server: a student's code the
 * portal said "paused" to, and - from the day running needs a code - a member code of the list.
 *
 * Such a code gives its try back - it is no guess - so the courtesy limit never slows it down. Sent
 * again and again (by a page that keeps it, or by a script), each one would have its fingerprint
 * worked out anew, and each paused one a question sent to the portal: from enough networks, or with
 * a portal that answers slowly, the others would be kept waiting. Asked about again less than
 * `keepMs` after its "no", the code gets that "no" at once: handleUnlockRequest asks `get` after the
 * courtesy limit (a "no" takes its turn like any code that is not let in) and before the line of
 * fingerprints (FingerprintCap).
 *
 *  - The time runs from the request that got the "no" - not from the portal's answer, which may
 *    come seconds later - and asking again does not make it longer. So when the school or club of a
 *    paused code is approved again (its fee paid), the portal is asked about the code anew at most
 *    `keepMs` later.
 *  - The portal's "ok" or "unknown" about the code takes it out at once (`forget`): its "no" no
 *    longer holds.
 *  - The game does not count: the portal's "paused" is about the code, whatever the game, and a
 *    member code is refused in every game.
 *  - No code is kept in plain text: only a keyed hash, as in RecentOk (./portal-check.ts) -
 *    HMAC-SHA-256 of its 8 characters, with a key that this object makes for itself and keeps
 *    nowhere else.
 *  - Best effort, like the courtesy limit: every copy of the server keeps its own, `maxCodes` codes
 *    at most; when there would be more, those whose "no" no longer stands go first; only when that
 *    makes no room, a tenth of them go, the oldest first.
 *
 * A code is remembered only once its first answer is in: copies of it sent before that are looked
 * at like any code (and many different codes that never count, one after the other, are each looked
 * at once). What keeps the codes of one network from holding all the questions to the portal is
 * PortalShare.
 */
export class RecentRefusals implements RecentQuietRefusals {
  /** the keyed hash of a code -> its "no", and when the request that got it came (ms); the codes in the order they were written */
  private readonly codes = new Map<string, { refusal: QuietRefusal; at: number }>();
  /** the key of the hash: made here, kept nowhere else, gone with this copy of the server */
  private readonly key = randomBytes(32);

  constructor(
    /** how long a "no" stands, in milliseconds */
    readonly keepMs = RECENT_REFUSAL_MS,
    /** how many codes are kept at most */
    readonly maxCodes = 5000,
  ) {}

  /** The hash a code is kept under (its 8 characters, as normalizeCode gives them). */
  private keyOf(characters: string): string {
    return createHmac('sha256', this.key).update(characters).digest('base64url');
  }

  /** The "no" this code got less than `keepMs` before `now`, or null (a clock that went back ends it too). */
  get(characters: string, now: number): QuietRefusal | null {
    const key = this.keyOf(characters);
    const kept = this.codes.get(key);
    if (kept === undefined) return null;
    if (now >= kept.at && now - kept.at < this.keepMs) return kept.refusal;
    this.codes.delete(key);
    return null;
  }

  /** This code has just been refused without counting, in a request that came at `now`. */
  add(characters: string, refusal: QuietRefusal, now: number): void {
    const key = this.keyOf(characters);
    // (written anew at the end, so that the oldest stand first)
    this.codes.delete(key);
    if (this.codes.size >= this.maxCodes) this.forgetOld(now);
    this.codes.set(key, { refusal, at: now });
  }

  /** The portal has just said "ok" or "unknown" about this code: its "no" stands no more. */
  forget(characters: string): void {
    this.codes.delete(this.keyOf(characters));
  }

  /**
   * Make room for one more code: those whose "no" can no longer stand go first (`keepMs` gone by; a
   * "no" to a request that came after `now` is not old - `add` may come long after its request); only
   * when that made no room, a tenth of the codes go, the oldest first (a tenth at once, so that a full
   * memory is not looked through again for every new code).
   */
  private forgetOld(now: number): void {
    for (const [key, kept] of this.codes) {
      if (now - kept.at >= this.keepMs) this.codes.delete(key);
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

// =============================================================================================
// Each network's share of the questions to the portal
// =============================================================================================

/**
 * How many questions of one network may be on their way to the registration portal at once, on
 * this copy of the server.
 *
 * This copy asks the portal at most `places` questions at once (20: PortalBudget in
 * ./portal-check.ts, which this file does not import - the route gives the number); over that,
 * "wait a moment". Codes that never count - paused codes, many of them, one after the other - are
 * not slowed down by the courtesy limit, and each new one is a question: with a portal that answers
 * slowly, one network could hold all the places and keep the students of every other network
 * waiting. So:
 *
 *  - a network always has `ownPlaces` places (5) - the portal's budget may still say "wait";
 *  - over them, it takes more only while `keepFree` places (5) stay free for the others: one
 *    network holds 15 of the 20 at most, and it takes two networks to hold them all.
 *
 * The places kept free stay free even when nobody else asks: two or three networks with many
 * questions at once usually hold 15 of the 20 between them. That is the price of a place, usually
 * at once, for a network that comes.
 *
 * A code over that is not asked about: "wait a moment" (429, Retry-After 2) - as when the portal is
 * asked too much - and its try is given back.
 *
 * A network is the address the courtesy limit counts (addressToCount): a class behind one school
 * address is one network, and an address that is not known ('') one more. When the students of
 * several classes behind one address each type their own code at the same moment and the portal
 * answers slowly, some are asked to wait a moment: the page asks again by itself a few times
 * (requestUnlockPatiently in ../ui/member-unlock.ts), and a student who is still asked to wait
 * presses the button again a few seconds later. With 75 students within 3 s and a portal that takes
 * 2.5 s, that is about 2 in 5 of them after the page's own tries - twice as many as with no share;
 * with a portal that answers within a second, hardly any.
 *
 * A code the portal said "ok" to a moment ago asks nothing in that game (RecentOk): a class code is
 * asked about at most once for each copy of it sent before its first "ok" is in - with a whole
 * class at once and a slow portal, about as often as the network has places (15), more while copies
 * wait for their fingerprint - and then not again in that game for a few minutes. While the portal
 * does not answer, no "ok" is kept, and every copy asks.
 *
 * Nothing of a code is kept here: for each network with a question on its way, a number, and only
 * while a question is on its way.
 */
export class PortalShare {
  /** the network -> how many of its questions are on their way to the portal */
  private readonly asking = new Map<string, number>();
  /** how many questions of all networks are on their way to the portal */
  private onTheWay = 0;

  constructor(
    /** how many questions this copy of the server may have on their way to the portal at once (the route gives PortalBudget's) */
    readonly places: number,
    /** the places a network always has */
    readonly ownPlaces = 5,
    /** the places a network over its own leaves free for the others */
    readonly keepFree = 5,
  ) {}

  /** null: this network has all the places it may have, ask nothing. Otherwise the question may go; call the result once its answer is in. */
  take(network: string): (() => void) | null {
    const own = this.asking.get(network) ?? 0;
    // (its own places, always; more only while `keepFree` places stay free for the others)
    if (own >= this.ownPlaces && this.onTheWay >= this.places - this.keepFree) return null;
    this.asking.set(network, own + 1);
    this.onTheWay++;
    let given = false;
    return () => {
      if (given) return;
      given = true;
      this.onTheWay--;
      const left = (this.asking.get(network) ?? 1) - 1;
      if (left > 0) this.asking.set(network, left);
      else this.asking.delete(network);
    };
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
 *                       the portal does not know it either - or it is a member code, from the day running needs a code.
 *                       (Before that day, and on a server without a portal, also a code that could not be checked)
 *   code-paused         the portal knows the code, but it is paused for now (its school or club is not approved, or suspended)
 *   bad-request         the request is not `{ "game": "...", "code": "..." }` (each of the two may be left out), or it does not say that it is JSON
 *   unknown-game        the request names a game, and it is not a game this server has examples for
 *   too-large           the request is larger than MAX_BODY_BYTES
 *   too-many-attempts   too many wrong codes from this address - or too many codes at once on this copy of the
 *                       server: wait a moment (see Retry-After) and try again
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

/**
 * What a game may be called: what the registration portal accepts in a question about a code
 * ("gamePattern" in ./simulator-check-contract.json). mistakesInSetup stops the build of a game
 * with another name.
 */
export const GAME_NAME_PATTERN = /^[a-z0-9-]{2,40}$/;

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
  /**
   * The codes the portal said "ok" to a moment ago (RecentPortalOk): such a code is let in again
   * at once, before the courtesy limit, without a question to the portal. Left out: the portal is
   * asked every time.
   */
  recentOk?: RecentPortalOk;
  /**
   * The codes refused a moment ago without counting - a paused code, a member code from the date
   * (RecentRefusals): asked about again within a minute, such a code gets the same "no" at once -
   * after the courtesy limit, but without a fingerprint to work out and without a question to the
   * portal. Left out: such a code is looked at anew every time.
   */
  recentRefusals?: RecentQuietRefusals;
  /** how many fingerprints this copy of the server works out at once, and how many codes wait for a place, in a line shared between networks (FingerprintCap). Left out: no cap */
  fingerprints?: FingerprintCap;
  /** how many questions of one network may be on their way to the portal at once: its own places, and more while some stay free for the others (PortalShare). Left out: no share */
  portalShare?: PortalShare;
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
 * The third kind: a game whose name the registration portal would not accept in a question
 * (GAME_NAME_PATTERN). No student's code could be checked in that game.
 *
 * (A misspelt id in "examplesOpenToEveryone" is harmless - the example stays locked - and an id
 * on both lists stays hidden; the tests point both out, the website is built all the same.)
 *
 * Gives the mistakes in plain words, one text each; none when all is well. The texts name only
 * what the owner wrote and the names of games, never an example: they end up in a build log.
 */
export function mistakesInSetup(setup: Pick<UnlockSetup, 'games' | 'advancedOnly'>): string[] {
  const mistakes: string[] = [];
  for (const { game } of setup.games) {
    if (typeof game !== 'string' || !GAME_NAME_PATTERN.test(game)) {
      mistakes.push(
        `The games: ${JSON.stringify(game)} is not a name the registration portal accepts: small letters from a to z, digits and "-", 2 to 40 of them. ` +
          'Give the game another name in its game.ts: with this one, no student\'s code could be checked in it.',
      );
    }
  }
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
 *       (or too many codes at once on this copy of the server: see FingerprintCap)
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
 *
 * A student's code the portal said "ok" to a moment ago (setup.recentOk) gets the same "yes"
 * again at once: before the courtesy limit, without a question to the portal. A code refused a
 * moment ago without counting - a paused code, a member code from the date (setup.recentRefusals) -
 * gets the same "no" again at once: after the courtesy limit, without a fingerprint and without a
 * question to the portal. A network with all the places it may have for questions on their way to
 * the portal (setup.portalShare) is asked to wait a moment, its try given back.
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

  // ---- a student's code the portal said "ok" to a moment ago (setup.recentOk): the answer to the
  // portal's "ok", at once - before the courtesy limit (a right code never counts, so it does not
  // wait behind the wrong codes of others on its network), with no fingerprint to work out and no
  // question to the portal. Any other code goes on as before: a guess has to take its turn.
  if (setup.recentOk?.has(characters, game.game, now)) return hand(true, forMembers, forMembers, game.levels, named, lockOn);

  // the courtesy limit (an address that is not known is not limited: see AttemptLimiter).
  // The count belongs to the address, whatever game the request is about.
  const turn = setup.limiter && request.client !== null ? setup.limiter.admit(request.client, now) : FREE_TURN;
  if (turn.wait > 0) return refuse(429, 'too-many-attempts', { 'Retry-After': String(turn.wait) });

  // ---- a code refused a moment ago without counting - a paused code, a member code from the date
  // (setup.recentRefusals): the same "no" at once, with no fingerprint to work out and no question to
  // the portal. After the courtesy limit, not before it: only a "yes" goes ahead of the limit.
  const refusedBefore = setup.recentRefusals?.get(characters, now) ?? null;
  if (refusedBefore !== null) {
    turn.giveBack();
    return refuse(403, refusedBefore);
  }

  // a fingerprint takes time on purpose: this copy of the server works out a few at once, and lets a
  // few more wait for their place, shared between networks (see FingerprintCap). Over that, the code
  // is not looked at: "wait a moment", and the try is given back.
  const fingerprinted = setup.fingerprints ? await setup.fingerprints.take(request.client ?? '') : NOTHING_TO_GIVE_BACK;
  if (fingerprinted === null) {
    turn.giveBack();
    return refuse(429, 'too-many-attempts', { 'Retry-After': '1' });
  }
  // (a code is looked up in the two lists alone: what it is does not depend on the game)
  let kind: CodeKind;
  try {
    kind = await kindOfCode(code, setup.codes, setup.advancedCodes);
  } finally {
    fingerprinted();
  }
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
    if (afterDate) {
      setup.recentRefusals?.add(characters, 'invalid-code', now);
      return refuse(403, 'invalid-code');
    }
    return hand(true, forMembers, forMembers, game.levels, named, lockOn);
  }
  // ---- on neither list: perhaps a student's code of the registration portal
  if (!setup.askPortal) return refuse(403, 'invalid-code');
  // (a network has its own places for questions on their way, and more only while some stay free for the others: see PortalShare)
  const shared = setup.portalShare ? setup.portalShare.take(request.client ?? '') : NOTHING_TO_GIVE_BACK;
  if (shared === null) {
    turn.giveBack();
    return refuse(429, 'too-many-attempts', { 'Retry-After': '2' });
  }
  let verdict: PortalAnswer;
  try {
    verdict = await setup.askPortal(characters, game.game);
  } finally {
    shared();
  }
  switch (verdict) {
    case 'ok':
      turn.giveBack();
      // (only the portal's own "ok" is kept: see setup.recentOk)
      setup.recentOk?.add(characters, game.game, now);
      setup.recentRefusals?.forget(characters);
      return hand(true, forMembers, forMembers, game.levels, named, lockOn);
    case 'paused':
      turn.giveBack();
      setup.recentOk?.forget(characters);
      setup.recentRefusals?.add(characters, 'code-paused', now);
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
      setup.recentOk?.forget(characters);
      setup.recentRefusals?.forget(characters);
      return refuse(403, 'invalid-code');
  }
}
