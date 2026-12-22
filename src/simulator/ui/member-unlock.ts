/**
 * The browser's side of the Examples window: ask the website's server which examples this
 * visitor may see and open, and read its answer.
 *
 * Nothing about the examples is part of the simulator the browser downloads: no program, no
 * description, no title, no list. All of it arrives here, in the server's answer - the cards
 * this visitor may see, the headings they stand under, and the examples this visitor may open
 * (the server's side is ../members/unlock.ts). The window draws exactly what the answer holds.
 *
 * Plain TypeScript (no DOM, no React), so it can be unit-tested under Node with a pretend server.
 */
import type { ProgramJson } from '../core/types';
import { CODE_EXAMPLE, formatCode, maskCode, normalizeCode } from '../members/code-format.mjs';
import { RUN_LOCK_FROM } from '../members/run-lock-date';
import { isProgramJson } from './program-file';
import { isRecord, storageKey } from './storage';

// =============================================================================================
// Examples
// =============================================================================================

/** A heading of the Examples window, with the cards of one level below it. */
export interface ExampleLevel {
  /** the name the cards refer to */
  id: string;
  /** the word on the coloured label */
  title: string;
  /** the few words after it */
  about: string;
}

/** An example this visitor may see: enough to draw its card. */
export interface ExampleCard {
  id: string;
  title: string;
  /** the id of the level it stands under */
  level: string;
}

/** An example the server has handed out: it can be read and loaded. */
export interface ExampleProgram extends ExampleCard {
  /** what the program does and when it works, in a few plain sentences */
  description: string;
  program: ProgramJson;
}

/** What one answer of the server puts into the Examples window. */
export interface ExampleShelf {
  /** the headings, in the order of the window */
  levels: ExampleLevel[];
  /** every example this visitor may see, in the order of the window */
  cards: ExampleCard[];
  /** the ones of them this visitor may open */
  examples: ExampleProgram[];
}

/** A text that says something (not empty, not absurdly long). */
function isWords(value: unknown, longest: number): value is string {
  return typeof value === 'string' && value.trim() !== '' && value.length <= longest;
}

function readLevel(value: unknown): ExampleLevel | null {
  if (!isRecord(value)) return null;
  const { id, title, about } = value;
  if (!isWords(id, 40) || !isWords(title, 60) || typeof about !== 'string' || about.length > 200) return null;
  return { id, title, about };
}

function readCard(value: unknown): ExampleCard | null {
  if (!isRecord(value)) return null;
  const { id, title, level } = value;
  if (!isWords(id, 80) || !isWords(title, 200) || !isWords(level, 40)) return null;
  return { id, title, level };
}

function readExample(value: unknown): ExampleProgram | null {
  const card = readCard(value);
  if (!card || !isRecord(value)) return null;
  const { description, program } = value;
  if (typeof description !== 'string') return null;
  if (!isRecord(program) || !isProgramJson(program)) return null;
  return { ...card, description, program };
}

/** The readable items of a list, each id once (the first one counts). */
function readList<T extends { id: string }>(items: unknown[], read: (value: unknown) => T | null, keep: (item: T) => boolean = () => true): T[] {
  const list: T[] = [];
  for (const value of items) {
    const item = read(value);
    if (item && keep(item) && !list.some((other) => other.id === item.id)) list.push(item);
  }
  return list;
}

// =============================================================================================
// Asking the server
// =============================================================================================

/**
 * The games the server has examples for, by the names a request gives them. (They are the ids
 * of the games - `Game.id` - but a page says which examples it wants by itself: see
 * ExamplesSource.)
 */
export const EXAMPLES_GAMES = ['fire-rescue', 'fire-chief', 'warehouse-sort', 'locker-room', 'fire-cadet', 'fire-fighter', 'robot-en-fete', 'logistique-intelligente', 'drone'] as const;
export type ExamplesGame = (typeof EXAMPLES_GAMES)[number];

/** Where to ask for examples, and for which game's. */
export interface ExamplesSource {
  /** address on this website that hands out the examples (see src/app/api/simulator/unlock/route.ts) */
  unlockUrl: string;
  /**
   * The game whose examples are wanted. The examples of every game are behind the one address,
   * and each request must say which game it is about: a request that does not say gets the
   * examples of Fire Rescue (that is how its page asked while it was the only game).
   */
  game: ExamplesGame;
}

/**
 * The game an answer is about when it does not say: Fire Rescue. A server from before there was
 * a second game does not know "game" - it ignores the name in the request, answers with the
 * examples of Fire Rescue and says no name back. (The same name as GAME_WHEN_NONE_IS_NAMED in
 * ../members/unlock.ts, which is the server's and cannot be imported here; a test holds the two
 * together.)
 */
export const GAME_OF_AN_UNNAMED_ANSWER: ExamplesGame = 'fire-rescue';

/**
 * True when an answer of the server is about the game that was asked for.
 *
 * The server says the game of the request back ("game" in its answer). An answer that names
 * another game is not an answer to this question. An answer that names no game comes from a
 * server of before the second game (a tab that stayed open while the website was put back to an
 * older state): it holds the examples of Fire Rescue, so only the page of Fire Rescue may take
 * it. Without this check the page of another game would show the cards of Fire Rescue and load
 * its programs - for a robot this game does not have.
 */
export function answerIsAbout(answer: unknown, game: ExamplesGame): boolean {
  const named = isRecord(answer) ? answer.game : undefined;
  return named === undefined ? game === GAME_OF_AN_UNNAMED_ANSWER : named === game;
}

/** How long an answer may take before the question is given up, in milliseconds. */
export const UNLOCK_TIMEOUT_MS = 15_000;

/**
 * What came of asking the server:
 *
 *   examples      the server answered: `member` says whether a code was accepted, `cards` and
 *                 `levels` hold what this visitor may see, and `examples` what they may open
 *                 (with an accepted code: every card). `lock`: running a simulator needs an
 *                 accepted code (from 12 December 2026; true only when the answer says exactly that)
 *   rejected      the server says no: the code is not (or no longer) accepted. `paused`: the code
 *                 is known, but paused for now (its school or club is not approved, or suspended).
 *                 `wrong`: the server looked at the code and does not accept it ("invalid-code") -
 *                 not said when it refused the request without looking at the code
 *   busy          the server asks to wait a moment: too many wrong codes came from this network,
 *                 or it has too many codes to check just now (`waitSeconds`: for how long, when
 *                 the server said so)
 *   unreachable   no answer, an answer that makes no sense, or an answer about another game
 *                 than the one that was asked for - nothing is known
 */
export type UnlockOutcome =
  | ({ kind: 'examples'; member: boolean; lock: boolean } & ExampleShelf)
  | { kind: 'rejected'; paused?: true; wrong?: true }
  | { kind: 'busy'; waitSeconds?: number }
  | { kind: 'unreachable' };

/**
 * The reasons with which the server refuses a code as such (see UnlockRefusal in ../members/unlock.ts).
 *
 * "unknown-game" is not one of them, on purpose: the server then did not look at the code at
 * all, so nothing is known about it. It is read like every answer that makes no sense
 * ("unreachable"), and a code that may well be right is not called wrong.
 */
const REFUSED_CODE = new Set(['invalid-code', 'code-paused', 'bad-request', 'too-large']);

/** Read the server's answer. Anything that is not clearly "yes" or "no" counts as "unreachable". */
export function readUnlockAnswer(status: number, answer: unknown): UnlockOutcome {
  if (!isRecord(answer)) return { kind: 'unreachable' };
  if (status === 200 && answer.ok === true && typeof answer.member === 'boolean' && Array.isArray(answer.levels) && Array.isArray(answer.cards) && Array.isArray(answer.examples)) {
    // a card needs a heading to stand under, and an example needs its card: whatever is damaged is left out
    const levels = readList(answer.levels, readLevel);
    const cards = readList(answer.cards, readCard, (card) => levels.some((level) => level.id === card.level));
    const examples = readList(answer.examples, readExample, (example) => cards.some((card) => card.id === example.id));
    // an accepted code opens examples: an answer that names some, of which not one can be read, is a broken answer and not a "yes"
    if (answer.member && examples.length === 0 && (answer.examples.length > 0 || answer.cards.length > 0)) return { kind: 'unreachable' };
    return { kind: 'examples', member: answer.member, lock: answer.lock === true, levels: levels.filter((level) => cards.some((card) => card.level === level.id)), cards, examples };
  }
  if (answer.ok !== false) return { kind: 'unreachable' };
  if (status === 429 || answer.reason === 'too-many-attempts') return { kind: 'busy' };
  if (status >= 400 && status < 500 && typeof answer.reason === 'string' && REFUSED_CODE.has(answer.reason)) {
    if (answer.reason === 'code-paused') return { kind: 'rejected', paused: true };
    // (the server looked at the code and does not accept it: see dropsSavedCode)
    if (answer.reason === 'invalid-code') return { kind: 'rejected', wrong: true };
    return { kind: 'rejected' };
  }
  return { kind: 'unreachable' };
}

/**
 * Ask the server what this visitor may see and open in one game: with a code, or with `null`
 * for what a visitor without a code gets. Never throws: a broken connection, a timeout and a
 * server error all come back as "unreachable".
 *
 * The request is `{ "game": "fire-chief" }` or `{ "game": "fire-chief", "code": "FIRE-..." }`:
 * the game is always named, the code only when there is one.
 */
export async function requestUnlock(
  from: ExamplesSource,
  code: string | null,
  fetchImpl: typeof fetch = fetch,
  timeoutMs: number = UNLOCK_TIMEOUT_MS,
): Promise<UnlockOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(from.unlockUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(code === null ? { game: from.game } : { game: from.game, code }),
      cache: 'no-store',
      signal: controller.signal,
    });
    let answer: unknown = null;
    try {
      answer = await response.json();
    } catch {
      // not JSON: an error page of the server or of something in between
    }
    const outcome = readUnlockAnswer(response.status, answer);
    // the answer must fit the question: "member" for a code, "not a member" without one ...
    if (outcome.kind === 'examples' && outcome.member !== (code !== null)) return { kind: 'unreachable' };
    // ... and about the game that was asked for (see answerIsAbout)
    if (outcome.kind === 'examples' && !answerIsAbout(answer, from.game)) return { kind: 'unreachable' };
    if (outcome.kind === 'busy') {
      // how long to wait is in the "Retry-After" header of the answer, in seconds
      const wait = Number(response.headers?.get('Retry-After'));
      if (Number.isFinite(wait) && wait > 0) return { kind: 'busy', waitSeconds: wait };
    }
    return outcome;
  } catch {
    return { kind: 'unreachable' };
  } finally {
    clearTimeout(timer);
  }
}

/** A "wait" of at most this many seconds is simply waited out, without bothering the visitor ... */
export const PATIENCE_SECONDS = 5;
/** ... but the server is asked at most this many times for one code. */
export const PATIENT_TRIES = 3;

const realSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Ask the server about a code, and wait out a short "wait".
 *
 * When very many wrong codes came from one network (a classroom whose browsers all still send
 * a cancelled code, say), the server checks the codes from that network one after the other
 * and answers "wait a second" in between - also to a member whose code is right. Rather than
 * telling that member about wrong codes somebody else typed, the question is asked again after
 * the time the server named, up to PATIENT_TRIES times in all. A longer wait, or a "wait" that
 * names no time, is passed on at once.
 *
 * @param sleep  waits so many milliseconds (the tests bring their own)
 */
export async function requestUnlockPatiently(
  from: ExamplesSource,
  code: string,
  fetchImpl: typeof fetch = fetch,
  sleep: (ms: number) => Promise<void> = realSleep,
  timeoutMs: number = UNLOCK_TIMEOUT_MS,
): Promise<UnlockOutcome> {
  for (let attempt = 1; ; attempt++) {
    const outcome = await requestUnlock(from, code, fetchImpl, timeoutMs);
    if (outcome.kind !== 'busy' || outcome.waitSeconds === undefined || outcome.waitSeconds > PATIENCE_SECONDS || attempt >= PATIENT_TRIES) return outcome;
    // (a little longer than asked, and not the same for everybody: a room full of browsers must not all come back in the same instant)
    await sleep(outcome.waitSeconds * 1000 + Math.random() * 400);
  }
}

// =============================================================================================
// The code as it is typed, shown and remembered
// =============================================================================================

/** What a code looks like, for the text field. */
export const CODE_PLACEHOLDER = 'FIRE-XXXX-XXXX';
/** A made-up code for messages ("a code looks like ..."). */
export const CODE_LOOKS_LIKE = CODE_EXAMPLE;

/** A typed code in its handed-out form (FIRE-7K2M-9QXD), or null when it cannot be a code. */
export function tidyCode(typed: string): string | null {
  const characters = normalizeCode(typed);
  return characters === null ? null : formatCode(characters);
}

/** A code with its second half hidden (FIRE-7K2M-••••), for showing which code is saved. */
export function hiddenCode(code: string): string {
  const characters = normalizeCode(code);
  return characters === null ? '' : maskCode(characters);
}

/**
 * Where the browser keeps the code a member typed: ONE place for every game of the simulator.
 *
 * A code is not a code "for a game": it opens the examples of every game. So it is typed once
 * per device, whichever game it was typed in, and forgetting it forgets it for every game.
 *
 * The place is the one where Fire Rescue has kept the code since it was the only game - hence
 * the "fire-rescue" in its name - so that nobody who typed a code then has to type it again,
 * in either game. Do not rename it: every code saved in a browser would be lost.
 */
export const SAVED_CODE_KEY = storageKey('fire-rescue', 'member-code');

/** What is kept in the browser: `{ "code": "FIRE-7K2M-9QXD" }`. */
export function isSavedCode(value: unknown): value is { code: string } {
  return isRecord(value) && typeof value.code === 'string' && normalizeCode(value.code) !== null;
}

/**
 * The code that stands in the browser's memory, read from the text that is kept there: in its
 * handed-out form (FIRE-7K2M-9QXD), or null when there is none - no text, or a text that is no
 * code (the next visit would find none either).
 */
export function savedCodeIn(text: string | null): string | null {
  if (text === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return null;
  }
  return isSavedCode(value) ? tidyCode(value.code) : null;
}

/**
 * What happened to the saved code, seen from one tab:
 *
 *   none        nothing that matters here (another key, or the code this tab already has)
 *   forgotten   the code was taken away ("Forget this code on this device", or the browser's
 *               data was cleared): this tab must lock what the code opened, at once
 *   code        another code was saved (somebody typed one in another tab and the server
 *               accepted it): this tab takes it for its saved code, locks what an earlier code
 *               opened, and asks the server what the new one opens in its own game - exactly
 *               as it would at the start of a visit
 */
export type SavedCodeChange = { kind: 'none' } | { kind: 'forgotten' } | { kind: 'code'; code: string };

/**
 * Compare the code the browser's memory holds with the one a tab has.
 *
 * @param inMemory  the code in the browser's memory (see savedCodeIn), or null
 * @param mine      the code this tab takes for the saved one (FIRE-7K2M-9QXD), or null
 */
export function savedCodeNow(inMemory: string | null, mine: string | null): SavedCodeChange {
  if (inMemory === mine) return { kind: 'none' };
  return inMemory === null ? { kind: 'forgotten' } : { kind: 'code', code: inMemory };
}

/**
 * Read a "storage" event of the browser: it tells every OTHER open tab of this website that
 * something was written to, or taken out of, the browser's memory.
 *
 * The code is saved once for all games, and somebody often has one tab per game open. Without
 * this, "Forget this code on this device" in one tab would leave the examples open in the
 * other one - advanced examples included - until that tab is loaded again: on a shared
 * computer the next person would find them open.
 *
 * @param key       the key of the event; null when the whole memory was cleared
 * @param newValue  what stands under the key now, as text; null when it was taken out
 * @param mine      the code this tab takes for the saved one (FIRE-7K2M-9QXD), or null
 */
export function savedCodeChange(key: string | null, newValue: string | null, mine: string | null): SavedCodeChange {
  // (key null: everything was cleared, the code with it)
  if (key === null) return savedCodeNow(null, mine);
  if (key !== SAVED_CODE_KEY) return { kind: 'none' };
  return savedCodeNow(savedCodeIn(newValue), mine);
}

/**
 * What a tab does about a change of the saved code: nothing (null), or it locks what its own
 * code had opened and from that moment takes `savedCode` for the saved code - the code in the
 * browser's memory, which it then asks the server about; null when there is none.
 *
 * A tab that follows a code another tab saved stands exactly as a tab that was just loaded
 * with that code in the browser's memory: the code is its saved code BEFORE the server has
 * answered, not only after a "yes". So the window shows "Saved on this device", offers "Try
 * again" when the server could not be reached, and asks again when it is opened again - and
 * the tab knows which code it is asking about when that code is forgotten meanwhile.
 */
export function followSavedCode(change: SavedCodeChange): { savedCode: string | null } | null {
  if (change.kind === 'none') return null;
  return { savedCode: change.kind === 'code' ? change.code : null };
}

/**
 * Whose code a question to the server is about: one that was `typed` in this tab just now, or
 * the `saved` one - the code in the browser's memory, which is checked at the start of a visit,
 * with "Try again", and when another tab has saved it.
 */
export type CodeAsked = 'typed' | 'saved';

/**
 * What a tab does with the server's answer about a code:
 *
 *   take   the answer counts. `save`: when it is a "yes", the code is written into the
 *          browser's memory - which tells every other tab (see savedCodeChange)
 *   drop   the answer is about a code that is no longer the saved one: the browser's memory
 *          has moved on while the server was asked. The tab does what `change` says instead
 */
export type CodeAnswerUse = { kind: 'take'; save: boolean } | { kind: 'drop'; change: Exclude<SavedCodeChange, { kind: 'none' }> };

/**
 * The answer to a question about a code has come: what is done with it?
 *
 * Two things keep several tabs from working against each other:
 *
 *  - Only a code that somebody TYPED IN THIS TAB is written into the browser's memory. A tab
 *    that asked about the saved code - because another tab saved it, say - never writes it
 *    back. Otherwise a tab whose answer comes late puts a code back that was forgotten
 *    meanwhile, or puts an older code over a newer one; the other tabs follow that, and with
 *    three tabs and two codes they can go on asking each other without end.
 *  - An answer about the saved code counts only while the browser's memory still holds that
 *    very code. When it does not, the answer is dropped and the tab follows the memory: it
 *    locks when the code is gone, and asks about the other code when there is one.
 *
 * @param about     whose code was asked about (see CodeAsked)
 * @param code      the code that was asked about (FIRE-7K2M-9QXD)
 * @param inMemory  the code the browser's memory holds NOW, when the answer has come
 */
export function codeAnswerUse(about: CodeAsked, code: string, inMemory: string | null): CodeAnswerUse {
  if (about === 'typed') return { kind: 'take', save: true };
  const change = savedCodeNow(inMemory, code);
  return change.kind === 'none' ? { kind: 'take', save: false } : { kind: 'drop', change };
}

/**
 * True when an answer (one that counts: see codeAnswerUse) takes the code saved on this device
 * out of the browser's memory: the server looked at the SAVED code and does not accept it
 * (`wrong`) - a class code that was replaced by a new one, the code of a student who was
 * removed, or an old member code.
 *
 * Otherwise that code would be sent again at the start of every visit, in every game - and a
 * student's code that the portal no longer knows counts each time as a wrong code for the whole
 * network it comes from: the browsers of one class could put their school into the slow lane of
 * the courtesy limit. A code that is paused stays (it works again once its school or club is
 * approved), and so does one that could not be checked; a code that was typed is not in the
 * memory before a "yes" anyway.
 */
export function dropsSavedCode(about: CodeAsked, outcome: UnlockOutcome): boolean {
  return about === 'saved' && outcome.kind === 'rejected' && outcome.wrong === true;
}

// =============================================================================================
// Running needs a code (from 12 December 2026)
// =============================================================================================

/**
 * Where the browser notes that the website accepted a code on this device, and on which day:
 * `{ "code": "FIRE-7K2M-9QXD", "on": "2026-12-12" }` (the device's own date). Written at every
 * accepted answer that carries the lock (see noteAfterYes); taken out when that code is refused,
 * accepted without the lock, and by "Forget this code on this device".
 * It lets a code that was accepted here in the last ACCEPTED_DAYS days run while the website
 * cannot be reached - and nothing else: it opens no example. (SAVED_CODE_KEY is not touched.)
 */
export const ACCEPTED_KEY = storageKey('simulator', 'code-accepted');

/** How many days a code accepted on this device still runs while the website cannot be reached. */
export const ACCEPTED_DAYS = 14;

/** What ACCEPTED_KEY holds. */
export interface AcceptedNote {
  code: string;
  /** the device's date of the last "yes": YYYY-MM-DD */
  on: string;
}

const DAY_TEXT = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isAcceptedNote(value: unknown): value is AcceptedNote {
  return isRecord(value) && typeof value.code === 'string' && normalizeCode(value.code) !== null && typeof value.on === 'string' && DAY_TEXT.test(value.on);
}

/** The device's date of a moment, as ACCEPTED_KEY writes it: YYYY-MM-DD. */
export function deviceDay(now: number): string {
  const date = new Date(now);
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** The note to write when the website has accepted `code` at `now`. */
export function acceptedNote(code: string, now: number): AcceptedNote {
  return { code: tidyCode(code) ?? code, on: deviceDay(now) };
}

/**
 * What to do with ACCEPTED_KEY after the website said "yes" to `code`. Only a "yes" that carries
 * the lock is noted: a "yes" before the date (or with the switch off) proves nothing about the
 * code from the date - an old member code is accepted then and refused from the date - so it
 * writes nothing, and takes out a note of that very code. A note of another code is left alone.
 */
export function noteAfterYes(
  lock: boolean,
  code: string,
  now: number,
  note: AcceptedNote | null,
): { kind: 'write'; note: AcceptedNote } | { kind: 'remove' } | { kind: 'keep' } {
  if (lock) return { kind: 'write', note: acceptedNote(code, now) };
  if (note !== null && tidyCode(note.code) === tidyCode(code)) return { kind: 'remove' };
  return { kind: 'keep' };
}

/**
 * True when the note says that this very code was accepted on this device at most ACCEPTED_DAYS
 * days ago (by the device's dates), and not before the day of the lock (by the device's date of
 * RUN_LOCK_FROM): a code accepted before the date may be one that is refused from the date. A
 * note of another code, a note from the future and no note are all "no".
 */
export function acceptedRecently(note: unknown, code: string | null, now: number): boolean {
  if (code === null || !isAcceptedNote(note) || tidyCode(note.code) !== tidyCode(code)) return false;
  if (note.on < deviceDay(RUN_LOCK_FROM)) return false;
  const [, y, m, d] = DAY_TEXT.exec(note.on) as RegExpExecArray;
  const then = new Date(Number(y), Number(m) - 1, Number(d)).getTime();
  const today = new Date(now);
  const days = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - then) / 86_400_000);
  return days >= 0 && days <= ACCEPTED_DAYS;
}

/** True when the address of the page asks to see the lock before its day: `?lock=preview`. It opens nothing. */
export function lockPreview(search: string): boolean {
  try {
    return new URLSearchParams(search).get('lock') === 'preview';
  } catch {
    return false;
  }
}

/** What a run of the simulator may do now: start ('yes'), not without a code ('no'), or wait for the code being checked ('checking'). */
export type RunGate = 'yes' | 'no' | 'checking';

/**
 * May a run start? (design 4.5)
 *
 *   - `?lock=preview` shows the lock whatever the date;
 *   - otherwise the latest "yes" of the website says whether running needs a code (`lock`);
 *   - when the website has not answered yet, the device's clock decides: before the date a run
 *     starts as it always did; from the date the screen waits for the answer ('checking');
 *   - when the website never answered (it cannot be reached), the device's clock decides too.
 * When running needs a code: an accepted code runs; a code being checked waits; a code that
 * could not be checked runs only when this device saw it accepted in the last ACCEPTED_DAYS days;
 * anything else does not run.
 */
export function runGate(i: {
  /** `?lock=preview` in the address */
  preview: boolean;
  /** the `lock` of the latest "yes" of the website; null before any */
  lock: boolean | null;
  /** where things stand with the code (a code whose examples are open counts as 'unlocked') */
  phase: 'none' | 'checking' | 'unlocked' | 'rejected' | 'busy' | 'unreachable';
  /** where things stand with what a visitor without a code gets */
  openList: 'loading' | 'ready' | 'unreachable';
  /** ACCEPTED_KEY holds the code in question, from the last ACCEPTED_DAYS days */
  acceptedRecently: boolean;
  /** the device's clock (ms) */
  deviceNow: number;
}): RunGate {
  let lockOn: boolean;
  if (i.preview) lockOn = true;
  else if (i.lock !== null) lockOn = i.lock;
  else if (i.deviceNow < RUN_LOCK_FROM) return 'yes';
  else if (i.phase === 'checking' || i.openList === 'loading') return 'checking';
  // (the website never answered: the device's clock decides)
  else lockOn = true;
  if (!lockOn) return 'yes';
  if (i.phase === 'unlocked') return 'yes';
  if (i.phase === 'checking') return 'checking';
  if ((i.phase === 'unreachable' || i.phase === 'busy') && i.acceptedRecently) return 'yes';
  return 'no';
}
