'use client';

/**
 * The examples on the simulator screen: which ones this visitor may see and load, which code is
 * saved on this device, and whether the server accepted it.
 *
 * The screen itself knows nothing about the examples - no list, no title. Everything comes from
 * the website's server, which answers with the cards this visitor may see and the examples they
 * may open:
 *
 *  - without a code: the cards for a visitor, of which the ones the owner has opened to everyone
 *    can be loaded (often none). The screen asks for them once, when it starts;
 *  - with a code that the server accepts: the cards for that code, all of them ready to load.
 *
 * The window draws what the latest answer holds, and nothing else. Until the server has
 * answered there are no cards at all.
 *
 * A code that the server accepted is remembered in the browser, so a member types it once per
 * device. But a remembered code opens nothing by itself: at the start of every visit it is
 * checked with the server again, and the examples stay locked until the server has said yes -
 * also when the server cannot be reached. That is how a code that was cancelled stops working.
 * And when the server says that the remembered code is not accepted any more (not merely
 * "paused"), the browser forgets it, so that it is not sent again at every visit (see
 * dropsSavedCode in ./member-unlock.ts).
 *
 * The code is remembered in one place for all games of the simulator (SAVED_CODE_KEY in
 * ./member-unlock.ts): a code typed in one game is there on the next visit of any other, and
 * "forget" forgets it for all of them. What it opens is asked game by game, on each game's page.
 * Other tabs of the same browser that have the simulator open are told at once (the browser's
 * "storage" event): when the code is forgotten in one tab, every other tab locks what the code
 * opened, and when a code is accepted in one tab, the others ask the server what it opens in
 * their game.
 *
 * Only the tab in which a code was typed writes it into the browser's memory. A tab that
 * follows another tab takes the code for its saved one - exactly as if the page had just been
 * loaded with that code in the memory - and never writes it back; and an answer about the
 * saved code counts only while the memory still holds that code. So a tab whose answer comes
 * late cannot bring back a code that was forgotten meanwhile, and several tabs cannot go on
 * asking each other (see followSavedCode and codeAnswerUse in ./member-unlock.ts).
 *
 * Somebody whose examples are open can type a different code in the place of the one in use.
 * Nothing changes until the server has accepted the different code: when it is refused, or the
 * server cannot be reached, the saved code and the open examples stay exactly as they were.
 *
 * From 12 December 2026 running a simulator needs an accepted code as well (design 4.5). The
 * server's "yes" says so ("lock"); `run` tells the screens whether a run may start now ('yes'),
 * not without a code ('no'), or once the code being checked is accepted ('checking') - see
 * runGate in ./member-unlock.ts. A press on a locked Start (or GO, Go, Restart, "Test on
 * many...") calls `askToRun`, and the screen opens the Examples window at its code field.
 * `?lock=preview` in the address shows the lock before its day; it opens nothing.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACCEPTED_KEY,
  acceptedRecently,
  codeAnswerUse,
  dropsSavedCode,
  followSavedCode,
  isAcceptedNote,
  isSavedCode,
  lockPreview,
  noteAfterYes,
  requestUnlock,
  requestUnlockPatiently,
  SAVED_CODE_KEY,
  runGate,
  savedCodeChange,
  tidyCode,
  type AcceptedNote,
  type CodeAsked,
  type ExampleCard,
  type ExampleLevel,
  type ExampleProgram,
  type ExampleShelf,
  type ExamplesSource,
  type RunGate,
  type SavedCodeChange,
} from './member-unlock';
import { loadJson, removeKey, saveJson } from './storage';

/**
 * What a category hands to the simulator screen about its examples: the address that hands them
 * out and the game they belong to (`unlockUrl` and `game`, see ExamplesSource), and whose
 * members they are for.
 */
export interface ExamplesConfig extends ExamplesSource {
  /** whose members the examples are for, e.g. "MakeX Lebanon" */
  organisation: string;
}

/**
 * Where things stand with the code that was asked about last:
 *
 *   none          no code was typed (and none is saved, unless a different code is about to be typed)
 *   checking      the server is being asked
 *   unlocked      the server said yes: every card can be loaded
 *   rejected      the server said no
 *   busy          the server asks to wait (too many wrong codes from this network, or too many codes to check just now)
 *   unreachable   the server could not be asked: nothing is known about the code
 */
export type CodePhase = 'none' | 'checking' | 'unlocked' | 'rejected' | 'busy' | 'unreachable';

export interface CodeStatus {
  phase: CodePhase;
  /** which code this is about: one just typed, or the one saved on this device */
  about: CodeAsked;
  /** with 'busy': for how many seconds the server asks to wait, when it said so */
  waitSeconds?: number;
  /** with 'unlocked': true when this code took the place of another one that was in use */
  replaced?: boolean;
  /** with 'rejected': true when the code is known but paused for now (its school or club) */
  paused?: boolean;
}

/**
 * Where things stand with what a visitor without a code gets:
 *
 *   loading       the server is being asked
 *   ready         the server has answered (the answer may well be "nothing")
 *   unreachable   the server could not be asked
 */
export type OpenListState = 'loading' | 'ready' | 'unreachable';

export interface MemberExamples {
  config: ExamplesConfig;
  /** the headings of the Examples window, in its order; none until the server has answered */
  levels: readonly ExampleLevel[];
  /** the cards this visitor may see, in the order of the window; none until the server has answered */
  cards: readonly ExampleCard[];
  /** the examples that can be loaded right now, by id */
  available: Record<string, ExampleProgram>;
  /** true while the cards on the screen are the ones a code opened */
  unlocked: boolean;
  /** true while somebody whose examples are open is typing a different code (`status` is then about that one) */
  changing: boolean;
  status: CodeStatus;
  openList: OpenListState;
  /** the code saved on this device (FIRE-7K2M-9QXD), or null */
  savedCode: string | null;
  /** false when the browser refused to remember the accepted code (it will be asked for again) */
  remembered: boolean;
  /**
   * What is written in the code field right now. It is kept here and not in the Examples
   * window, so that closing the window by accident does not throw away a half-typed code, and
   * a message about a code ("That code did not open the examples") is never shown without it.
   */
  draft: string;
  setDraft: (text: string) => void;
  /** check a code that was just typed */
  submit: (typed: string) => void;
  /** check the saved code once more */
  retry: () => void;
  /** forget the saved code on this device and lock the examples again */
  forget: () => void;
  /** the examples are open: show the field for a different code */
  startChange: () => void;
  /** ... and put it away again, leaving everything as it is */
  cancelChange: () => void;
  /** ask once more what a visitor without a code gets (after the server could not be reached) */
  refreshOpenList: () => void;
  /**
   * The Examples window is being opened: whatever the server could not be asked earlier is
   * asked again now - the saved code, or what a visitor without a code gets - so that a
   * connection that was down for a moment does not leave the window empty.
   */
  askAgainIfNotReached: () => void;
  /** may a run start now: 'yes', 'no' (a code is needed), or 'checking' (the code is being checked) - see runGate */
  run: RunGate;
  /** the code saved on this device was accepted here in the last 14 days (it runs while the website cannot be reached) */
  acceptedHere: boolean;
  /** counted up at every press on a locked run button: the screen opens the Examples window at the code field */
  runAsked: number;
  /** a run button was pressed while `run` is not 'yes' */
  askToRun: () => void;
}

const NO_LEVELS: readonly ExampleLevel[] = [];
const NO_CARDS: readonly ExampleCard[] = [];
const NO_EXAMPLES: Record<string, ExampleProgram> = {};

/** One answer of the server, ready for the window. */
export interface Shelf {
  levels: readonly ExampleLevel[];
  cards: readonly ExampleCard[];
  available: Record<string, ExampleProgram>;
}

/** The code the browser's memory holds right now, in its handed-out form (FIRE-7K2M-9QXD), or null. */
function codeInMemory(): string | null {
  const saved = loadJson(SAVED_CODE_KEY, isSavedCode);
  return saved ? tidyCode(saved.code) : null;
}

/** What the window draws from one answer of the server: its headings, its cards, and the examples that can be loaded, by id. */
export function shelfOf(answer: ExampleShelf): Shelf {
  const available: Record<string, ExampleProgram> = {};
  for (const example of answer.examples) available[example.id] = example;
  return { levels: answer.levels, cards: answer.cards, available };
}

/**
 * @param config  the examples of this category: one object that stays the same between renders
 */
export function useMemberExamples(config: ExamplesConfig): MemberExamples {
  const { unlockUrl, game } = config;
  /** where to ask, and for which game's examples (the same object as long as the two stay the same) */
  const source = useMemo<ExamplesSource>(() => ({ unlockUrl, game }), [unlockUrl, game]);
  // (the code is remembered in one place for every game, so there is no place to choose here: see SAVED_CODE_KEY)
  const [savedCode, setSavedCode] = useState<string | null>(codeInMemory);
  const [status, setStatus] = useState<CodeStatus>(() => ({ phase: savedCode ? 'checking' : 'none', about: 'saved' }));
  /** what the accepted code opened; null while no code is accepted */
  const [forCode, setForCode] = useState<Shelf | null>(null);
  /** what a visitor without a code gets; null until the server has said */
  const [forVisitor, setForVisitor] = useState<Shelf | null>(null);
  const [openList, setOpenList] = useState<OpenListState>('loading');
  const [remembered, setRemembered] = useState(true);
  const [draft, setDraft] = useState('');
  /** the `lock` of the latest "yes" of the server, of either kind; null before any */
  const [lock, setLock] = useState<boolean | null>(null);
  /** `?lock=preview` in the address (read once, in the browser) */
  const [preview, setPreview] = useState(false);
  /** what ACCEPTED_KEY holds: the code accepted on this device last, and on which day */
  const [accepted, setAccepted] = useState<AcceptedNote | null>(() => loadJson(ACCEPTED_KEY, isAcceptedNote));
  const [runAsked, setRunAsked] = useState(0);

  /** Only the answer to the latest question of each kind counts (and none after the screen is gone). */
  const codeQuestion = useRef(0);
  const openQuestion = useRef(0);
  /** true once the server has said what a visitor without a code gets */
  const openListKnown = useRef(false);
  /** the code that is in use right now (the one whose examples are open), or null */
  const codeInUse = useRef<string | null>(null);
  /**
   * The code this tab takes for the saved one: the same as `savedCode`, but known at once - to
   * the next "storage" event too, which can come before the screen has been drawn again.
   */
  const savedNow = useRef(savedCode);
  const setSaved = useCallback((code: string | null) => {
    savedNow.current = code;
    setSavedCode(code);
  }, []);
  /** what to do when the browser's memory turns out to hold another code than this tab, or none (set below: see followMemory) */
  const follow = useRef<(change: SavedCodeChange) => void>(() => {});

  const unlocked = forCode !== null;
  const changing = unlocked && status.phase !== 'unlocked';

  const askOpenList = useCallback(() => {
    const mine = ++openQuestion.current;
    setOpenList('loading');
    void requestUnlock(source, null).then((outcome) => {
      if (openQuestion.current !== mine) return;
      if (outcome.kind === 'examples') {
        openListKnown.current = true;
        setForVisitor(shelfOf(outcome));
        setLock(outcome.lock);
        setOpenList('ready');
      } else {
        setOpenList('unreachable');
      }
    });
  }, [source]);

  const askCode = useCallback(
    (code: string, about: CodeAsked) => {
      const mine = ++codeQuestion.current;
      // (what an earlier code opened stays open while this one is checked, and when it is refused)
      setStatus({ phase: 'checking', about });
      // the server could not be reached earlier: this is a new try, so ask for the visitor's cards again as well
      if (!openListKnown.current) askOpenList();
      // (a short "wait" of the server is waited out: see requestUnlockPatiently)
      void requestUnlockPatiently(source, code).then((outcome) => {
        if (codeQuestion.current !== mine) return;
        // An answer about the saved code counts only while the browser's memory still holds that
        // code: it may have been forgotten, or replaced, in another tab while the server was asked.
        const use = codeAnswerUse(about, code, codeInMemory());
        if (use.kind === 'drop') {
          follow.current(use.change);
          return;
        }
        if (outcome.kind === 'examples') {
          // (said to somebody who typed a different code: it has taken the place of the one that was in use)
          const replaced = codeInUse.current !== null && codeInUse.current !== code;
          codeInUse.current = code;
          setForCode(shelfOf(outcome));
          setSaved(code);
          // Only a code that was typed here is written into the browser's memory (which tells the
          // other tabs). The saved code is there already: a tab that only follows never writes it.
          setRemembered(use.save ? saveJson(SAVED_CODE_KEY, { code }) : true);
          setLock(outcome.lock);
          // From the date, this device saw the code accepted today (see ACCEPTED_KEY: it runs while the
          // website cannot be reached). A "yes" without the lock notes nothing (see noteAfterYes).
          const after = noteAfterYes(outcome.lock, code, Date.now(), loadJson(ACCEPTED_KEY, isAcceptedNote));
          if (after.kind === 'write') {
            saveJson(ACCEPTED_KEY, after.note);
            setAccepted(after.note);
          } else if (after.kind === 'remove') {
            removeKey(ACCEPTED_KEY);
            setAccepted(null);
          }
          setDraft('');
          setStatus(replaced ? { phase: 'unlocked', about, replaced } : { phase: 'unlocked', about });
        } else if (outcome.kind === 'busy') {
          setStatus({ phase: 'busy', about, waitSeconds: outcome.waitSeconds });
        } else if (outcome.kind === 'rejected') {
          // a refused code no longer counts as accepted on this device
          const note = loadJson(ACCEPTED_KEY, isAcceptedNote);
          if (note && tidyCode(note.code) === code) {
            removeKey(ACCEPTED_KEY);
            setAccepted(null);
          }
          // The saved code is not accepted any more: it is taken out of the browser's memory (which
          // tells the other tabs), so that no visit sends it again (see dropsSavedCode). The message
          // about it stays on the screen; there is no "Saved on this device" below it any more.
          if (dropsSavedCode(about, outcome)) {
            removeKey(SAVED_CODE_KEY);
            setSaved(null);
          }
          setStatus(outcome.paused ? { phase: 'rejected', about, paused: true } : { phase: 'rejected', about });
        } else {
          setStatus({ phase: outcome.kind, about });
        }
      });
    },
    [askOpenList, setSaved, source],
  );

  // at the start of a visit: ask what a visitor gets, and check the saved code again
  const firstCode = useRef(savedCode);
  useEffect(() => {
    if (firstCode.current) askCode(firstCode.current, 'saved');
    else askOpenList();
    return () => {
      codeQuestion.current++;
      openQuestion.current++;
    };
  }, [askCode, askOpenList]);

  const submit = useCallback(
    (typed: string) => {
      const code = tidyCode(typed);
      if (code === null) {
        // not even the shape of a code: no need to ask the server
        codeQuestion.current++;
        setStatus({ phase: 'rejected', about: 'typed' });
        return;
      }
      askCode(code, 'typed');
    },
    [askCode],
  );

  const retry = useCallback(() => {
    if (savedCode) askCode(savedCode, 'saved');
  }, [askCode, savedCode]);

  /** Lock what the code opened and know no code any more. (The browser's memory is not touched here.) */
  const lockAgain = useCallback(() => {
    codeQuestion.current++;
    codeInUse.current = null;
    setSaved(null);
    setRemembered(true);
    setForCode(null);
    setStatus({ phase: 'none', about: 'saved' });
  }, [setSaved]);

  const forget = useCallback(() => {
    removeKey(SAVED_CODE_KEY);
    removeKey(ACCEPTED_KEY);
    setAccepted(null);
    setDraft('');
    lockAgain();
  }, [lockAgain]);

  // Another tab of this browser forgot the code, or had another one accepted: the code is saved
  // once for all games, so what happens to it there happens here too (see savedCodeChange).
  // Forgetting must not wait for this tab to be loaded again: on a shared computer the examples
  // the code opened - advanced ones included - would stay open for the next person.
  const followMemory = useCallback(
    (change: SavedCodeChange) => {
      const follows = followSavedCode(change);
      if (follows === null) return;
      // what a code opened here is locked in both cases: the code that opened it is no longer the saved one
      lockAgain();
      if (follows.savedCode !== null) {
        // From here on this tab stands as it does at the start of a visit with that code in the
        // browser's memory: the code is its saved code ("Saved on this device", "Try again" and
        // asking again when the window is opened all work), and it opens nothing until the
        // server has said so for this game. This tab does not write the code: it is saved already.
        setSaved(follows.savedCode);
        askCode(follows.savedCode, 'saved');
      }
    },
    [askCode, lockAgain, setSaved],
  );
  useEffect(() => {
    follow.current = followMemory;
  }, [followMemory]);
  useEffect(() => {
    const onStorage = (event: StorageEvent): void => followMemory(savedCodeChange(event.key, event.newValue, savedNow.current));
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [followMemory]);

  const startChange = useCallback(() => {
    if (!unlocked) return;
    codeQuestion.current++;
    setDraft('');
    setStatus({ phase: 'none', about: 'typed' });
  }, [unlocked]);

  const cancelChange = useCallback(() => {
    if (!unlocked) return;
    // (an answer about the different code that is still on its way no longer counts)
    codeQuestion.current++;
    setDraft('');
    setStatus({ phase: 'unlocked', about: 'saved' });
  }, [unlocked]);

  const refreshOpenList = useCallback(() => {
    if (openList !== 'loading') askOpenList();
  }, [askOpenList, openList]);

  const askAgainIfNotReached = useCallback(() => {
    // (the saved code first: asking about it asks for the visitor's cards as well, when they are not known)
    if (!unlocked && savedCode && status.about === 'saved' && status.phase === 'unreachable') askCode(savedCode, 'saved');
    else if (openList === 'unreachable') askOpenList();
  }, [askCode, askOpenList, openList, savedCode, status.about, status.phase, unlocked]);

  // ?lock=preview: read once, after the first drawing (the server's page knows no address bar)
  useEffect(() => {
    setPreview(lockPreview(window.location.search));
  }, []);

  const askToRun = useCallback(() => setRunAsked((n) => n + 1), []);

  // what the window shows: the answer to the accepted code, or else the answer for a visitor
  const shelf = forCode ?? forVisitor;
  const levels = shelf?.levels ?? NO_LEVELS;
  const cards = shelf?.cards ?? NO_CARDS;
  const available = shelf?.available ?? NO_EXAMPLES;

  // may a run start? (a code whose examples are open runs, also while a different code is being typed)
  const deviceNow = Date.now();
  const acceptedHere = acceptedRecently(accepted, savedCode, deviceNow);
  const run = runGate({ preview, lock, phase: unlocked ? 'unlocked' : status.phase, openList, acceptedRecently: acceptedHere, deviceNow });

  return useMemo(
    () => ({ config, levels, cards, available, unlocked, changing, status, openList, savedCode, remembered, draft, setDraft, submit, retry, forget, startChange, cancelChange, refreshOpenList, askAgainIfNotReached, run, acceptedHere, runAsked, askToRun }),
    [config, levels, cards, available, unlocked, changing, status, openList, savedCode, remembered, draft, submit, retry, forget, startChange, cancelChange, refreshOpenList, askAgainIfNotReached, run, acceptedHere, runAsked, askToRun],
  );
}
