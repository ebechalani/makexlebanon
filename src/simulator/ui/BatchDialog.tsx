'use client';

/**
 * "Test on many combinations": run the current program on a whole list of starting
 * arrangements without drawing anything, and show how often each mission succeeds.
 *
 * Every match is played by the same engine, interpreter and referee as the match on the stage
 * (core/batch.ts runMatch). The matches run in short slices with a pause in between, so the
 * page keeps reacting: the progress bar moves and "Cancel" works.
 *
 * The window is the same for every game. What differs comes from the game:
 *   - its words (./screen-words.ts): Fire Chief tests "mazes", not "combinations";
 *   - its ready-made lists (`presets`) and, if it wants, its own way to draw the random lists
 *     (`random`) - also several kinds of them, chosen beside the seed (Fire Chief: competition
 *     mazes with 13 or with 16 inner walls);
 *   - a game whose referee writes times down (Game.createReferee) gets, for every run, the time
 *     at which its points were reached - a ranking by time uses it - and the referee's own
 *     sentence about the end (./batch-words.ts). Fire Rescue has no such referee: its table
 *     shows the time of the end and the reason, as it always did.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { runMatch, summarize, type BatchResult } from '../core/batch';
import { makeRng } from '../core/geometry';
import type { Game, MatSampler, Pose, ProgramJson, RobotConfig } from '../core/types';
import { bestAndWorst, compareRuns } from './batch-words';
import { DiceIcon, TestIcon } from './icons';
import { capital, DEFAULT_WORDS, type ScreenWords } from './screen-words';
import { useScreenText } from './text/context';
import { button, Modal } from './widgets';

/** A ready-made list of combinations offered next to the random draws. */
export interface BatchPreset<S> {
  id: string;
  label: string;
  /** one sentence under the choice */
  hint: string;
  /** the combinations to play; `current` is the combination on the stage */
  scenarios: (current: S) => S[];
  /**
   * One more sentence for the combination that is on the stage right now, shown while this list
   * is chosen - or null when there is nothing to add. (Fire Chief: the maze on the stage is one
   * for practice only.)
   */
  note?: (current: S) => string | null;
}

/** One kind of random list, where a game has several (Fire Chief: "13 inner walls", "16 inner walls (corridors only)"). */
export interface BatchRandomKind<S> {
  id: string;
  /** the words beside its radio button */
  label: string;
  /** `count` different combinations of this kind - the same list every time for the same seed */
  draw: (count: number, seed: number) => S[];
}

/**
 * How a game ranks two runs with the same points, where that is not "the shorter time to reach
 * them" (ScoreReport.time, Fire Chief). Warehouse Sort ranks them by the number of cubes in the
 * right bay, then by the time of the last of those deliveries. Its column takes the place of
 * "Time of the points".
 */
export interface BatchTieBreak {
  /** the heading of its column: "Last delivery" */
  label: string;
  /** what the column means, said when the pointer rests on its heading */
  hint: string;
  /** the time the column shows for a run (seconds), or undefined for a run that has none */
  timeOf: (result: BatchResult) => number | undefined;
  /** what a screen reader hears for a run without that time: "no cube in the right bay" */
  none: string;
  /**
   * The words before that time under "Best run" and "Worst run" - "last step at" - where a plain
   * "at" would read as the moment the points were reached (Locker Room: the tokens count at the
   * end, after the last step with a time). Left out: "at".
   */
  tileWords?: string;
  /** which of two runs ranks higher: negative when `a` does, positive when `b` does, 0 when they are equal */
  compare: (a: BatchResult, b: BatchResult) => number;
}

/** How a game draws its random lists, when it does not leave everything to chance. */
export interface BatchRandom<S> {
  /** `count` different combinations - the same list every time for the same seed (with `kinds`: the first kind) */
  draw: (count: number, seed: number) => S[];
  /** one sentence about these lists, shown while one of them is chosen */
  note?: string;
  /** what the random lists hold, where the game's word for a combination says too little: "10 random competition mazes" */
  name?: string;
  /**
   * Several kinds of random lists to choose from. The choice stands beside the seed while a
   * random list is chosen, and the first kind is chosen at the beginning. Left out: one kind.
   */
  kinds?: BatchRandomKind<S>[];
  /** the few words in front of that choice: "Competition mazes with" */
  kindsLegend?: string;
}

export interface BatchDialogProps<S> {
  game: Game<S>;
  robotConfig: RobotConfig;
  /** the blocks as they are right now (null while the editor is loading) */
  getProgram: () => ProgramJson | null;
  startPose: Pose;
  getSampler: () => MatSampler | undefined;
  currentScenario: S;
  presets?: BatchPreset<S>[];
  /** the game's own random lists (left out: `count` draws of game.randomScenario) */
  random?: BatchRandom<S>;
  /**
   * false: the window offers no random lists, only the ready-made ones (`presets`), and the first
   * of those is chosen at the beginning. For a game with so few arrangements that a test plays
   * them all (Warehouse Sort: 24). Left out: the random lists are offered, as always.
   */
  randomLists?: boolean;
  /** how runs with equal points are ranked, where it is not by the time of the points (left out: as Fire Chief, see BatchTieBreak) */
  tieBreak?: BatchTieBreak;
  /**
   * The name of a line in "How often each line of the score sheet succeeds", where the game's
   * label of the line changes from one combination to the next (Warehouse Sort: "Pick up cube
   * W1 (red)" - the colour is the arrangement's). null: the line is left out of that list - a
   * line that is neither a goal nor a penalty (Warehouse Sort: the time for a tie). Left out:
   * the label of every line.
   */
  summaryLabel?: (line: { id: string; label: string }) => string | null;
  /**
   * The place of a line in that list: lower numbers first, lines with the same number in the
   * order they first came. For a game whose runs do not all have the same lines (Warehouse Sort:
   * the warehouse of the blue cube has no pick-up line in that run, so the lines of the warehouse
   * that is blue in the first run would otherwise come last, after the penalties). Left out: the
   * order in which the lines first came.
   */
  summaryOrder?: (line: { id: string }) => number;
  /** the game's words (left out: the words of Fire Rescue) */
  words?: ScreenWords;
  /** the student wants to watch this combination on the stage */
  onPick: (scenario: S) => void;
  onClose: () => void;
  /**
   * May the program run now? From 12 December 2026 running needs a code (see runGate in
   * ./member-unlock.ts). false: "Run" starts nothing and calls `onLocked` instead. Left out: yes.
   */
  mayRun?: boolean;
  /** called instead of a run that `mayRun` refused */
  onLocked?: () => void;
}

interface Row<S> {
  index: number;
  scenario: S;
  result: BatchResult;
}

const RANDOM_COUNTS = [10, 50, 200] as const;
/** Work for about this long, then give the page a turn (ms). */
const SLICE_MS = 30;

/** `count` different combinations, the same list every time for the same seed. */
function drawCombinations<S>(game: Game<S>, count: number, seed: number): S[] {
  const rng = makeRng(seed);
  const wanted = Math.min(count, game.scenarioCount());
  const seen = new Set<string>();
  const out: S[] = [];
  for (let tries = 0; out.length < wanted && tries < wanted * 50 + 100; tries++) {
    const scenario = game.randomScenario(rng);
    const code = game.encodeScenario(scenario);
    if (seen.has(code)) continue;
    seen.add(code);
    out.push(scenario);
  }
  return out;
}

function StatTile({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-card border border-slate-200 bg-white px-3 py-2.5">
      <p className="text-xs font-medium text-ink-500">{label}</p>
      <p className="text-2xl font-semibold text-ink-900">{value}</p>
      {note && <p className="text-xs text-ink-500">{note}</p>}
    </div>
  );
}

export function BatchDialog<S>(props: BatchDialogProps<S>) {
  const { game, robotConfig, getProgram, startPose, getSampler, currentScenario, presets = [], random, words = DEFAULT_WORDS, onPick, onClose } = props;
  const { tieBreak, summaryLabel, summaryOrder } = props;
  const text = useScreenText();
  const percent = text.percent;
  // (a game that offers no random lists begins with its first ready-made list)
  const offersRandom = props.randomLists !== false || presets.length === 0;

  const [choice, setChoice] = useState<string>(() => (offersRandom ? 'random-50' : presets[0].id));
  const [seed, setSeed] = useState(1);
  /** which kind of random list, where the game has several (the first one at the beginning) */
  const kinds = random?.kinds ?? [];
  const [kindId, setKindId] = useState<string | null>(null);
  const kind = kinds.find((k) => k.id === kindId) ?? kinds[0];
  /** the kind the results on screen come from (null: no choice of kinds was offered for them) - the choice can change after the run */
  const [ranKind, setRanKind] = useState<string | null>(null);
  const [phase, setPhase] = useState<'idle' | 'running' | 'done' | 'cancelled'>('idle');
  const [total, setTotal] = useState(0);
  const [rows, setRows] = useState<Row<S>[]>([]);
  const [problem, setProblem] = useState<string | null>(null);
  const [worstFirst, setWorstFirst] = useState(false);

  const cancelRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // closing the window stops a run in progress
  useEffect(
    () => () => {
      cancelRef.current = true;
      if (timerRef.current) clearTimeout(timerRef.current);
    },
    [],
  );

  const { mayRun = true, onLocked } = props;
  const run = useCallback(() => {
    if (!mayRun) {
      onLocked?.();
      return;
    }
    const program = getProgram();
    if (!program) {
      setProblem(text.editorStillLoading);
      return;
    }
    let scenarios: S[];
    const preset = presets.find((p) => p.id === choice);
    if (preset) scenarios = preset.scenarios(currentScenario);
    else {
      const count = Number(choice.replace('random-', '')) || 10;
      scenarios = kind ? kind.draw(count, seed) : random ? random.draw(count, seed) : drawCombinations(game, count, seed);
    }
    if (scenarios.length === 0) {
      setProblem(text.batchNothingToTest(words.scenario));
      return;
    }

    const sampler = getSampler();
    const collected: Row<S>[] = [];
    cancelRef.current = false;
    setProblem(null);
    setRows([]);
    setRanKind(!preset && kind && kinds.length > 1 ? [random?.kindsLegend, kind.label].filter(Boolean).join(' ') : null);
    setTotal(scenarios.length);
    setPhase('running');

    const slice = () => {
      timerRef.current = null;
      if (cancelRef.current) {
        setPhase('cancelled');
        return;
      }
      const sliceStart = performance.now();
      try {
        // at least one match per slice, then as many as fit into the slice
        do {
          const index = collected.length;
          const result = runMatch({ game, scenario: scenarios[index], robotConfig, program, startPose, sampler, seed: seed + index });
          collected.push({ index, scenario: scenarios[index], result });
        } while (collected.length < scenarios.length && performance.now() - sliceStart < SLICE_MS);
      } catch (err) {
        setProblem(text.batchStopped(err instanceof Error ? err.message : String(err)));
        setRows([...collected]);
        setPhase('cancelled');
        return;
      }
      setRows([...collected]);
      if (collected.length >= scenarios.length) setPhase('done');
      else timerRef.current = setTimeout(slice, 0);
    };
    timerRef.current = setTimeout(slice, 0);
  }, [choice, currentScenario, game, getProgram, getSampler, kind, kinds.length, mayRun, onLocked, presets, random, robotConfig, seed, startPose, words, text]);

  const cancel = () => {
    cancelRef.current = true;
  };

  const summary = useMemo(() => summarize(rows.map((row) => row.result)), [rows]);
  // (the game's own order of the lines, where it has one; Array.prototype.sort keeps equal ones in their order)
  const summaryLines = useMemo(
    () => (summaryOrder ? [...summary.perLine].sort((a, b) => summaryOrder(a) - summaryOrder(b)) : summary.perLine),
    [summary, summaryOrder],
  );
  const penaltyIds = useMemo(() => new Set((rows[0]?.result.lines ?? []).filter((l) => l.max === 0).map((l) => l.id)), [rows]);
  // A game whose referee writes times down ranks by the points and then by the time they were
  // reached: its results show that time and the referee's own words about the end.
  const refereeTimes = game.createReferee !== undefined;
  // (how two runs with equal points are told apart: the game's own way, or the time of the points)
  const rank = tieBreak?.compare ?? compareRuns;
  const shownRows = useMemo(() => {
    if (!worstFirst) return rows;
    // (worst first: fewest points; where the time ranks too, the later time among equal points)
    if (refereeTimes) return [...rows].sort((a, b) => rank(b.result, a.result) || a.index - b.index);
    return [...rows].sort((a, b) => a.result.total - b.result.total || a.index - b.index);
  }, [rows, worstFirst, refereeTimes, rank]);
  const extremes = useMemo(() => (refereeTimes ? bestAndWorst(rows.map((row) => row.result), rank) : null), [rows, refereeTimes, rank]);
  const programErrors = useMemo(() => {
    const seen = new Set<string>();
    // (a sentence of the interpreter, as the console shows it)
    for (const row of rows) for (const e of row.result.errors ?? []) seen.add(text.consoleLine(e.message));
    return [...seen];
  }, [rows, text]);

  const running = phase === 'running';
  const done = rows.length;
  // (how this game writes a moment of a match: see timeTextOf)
  const timeText = useMemo(() => text.timeTextOf(game), [game, text]);
  // what the game adds about the chosen list: about its random lists, or about the combination on the stage
  const randomNote = choice.startsWith('random-') ? (random?.note ?? null) : null;
  const presetNote = presets.find((p) => p.id === choice)?.note?.(currentScenario) ?? null;
  /** "at 0:37.2" under the best and the worst run, where the time of the points ranks (nothing for a run without points) */
  const reachedAt = (result: BatchResult | undefined): string | undefined => {
    const time = result ? text.scoreTimeText(tieBreak ? { scoreTime: tieBreak.timeOf(result) } : result, timeText, '') : '';
    return time === '' ? undefined : text.batchAt(time, tieBreak?.tileWords);
  };

  return (
    <Modal title={text.testOnMany(words.scenarios)} onClose={onClose} widthClass="max-w-4xl">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-600">{words.batchIntro}</p>

        {/* ---------------------------------------------------------------- what to run */}
        <fieldset disabled={running} className="flex flex-col gap-2">
          <legend className="mb-1 text-xs font-bold uppercase tracking-wide text-ink-500">{text.whichScenarios(words.scenarios)}</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {offersRandom && RANDOM_COUNTS.map((count) => (
              <label
                key={count}
                className={`flex cursor-pointer items-start gap-2 rounded-card border px-3 py-2 text-sm ${choice === `random-${count}` ? 'border-brand-500 bg-brand-50' : 'border-slate-200 bg-white hover:bg-slate-50'}`}
              >
                <input
                  type="radio"
                  name="batch-choice"
                  className="mt-1 accent-brand-600"
                  checked={choice === `random-${count}`}
                  onChange={() => setChoice(`random-${count}`)}
                />
                <span>
                  <span className="font-semibold text-ink-800">
                    {count}
                    {text.randomListName(random?.name ?? words.scenarios)}
                  </span>
                  <span className="block text-xs text-ink-500">
                    {text.randomCountHint(count)}
                  </span>
                </span>
              </label>
            ))}
            {presets.map((preset) => (
              <label
                key={preset.id}
                className={`flex cursor-pointer items-start gap-2 rounded-card border px-3 py-2 text-sm ${choice === preset.id ? 'border-brand-500 bg-brand-50' : 'border-slate-200 bg-white hover:bg-slate-50'}`}
              >
                <input
                  type="radio"
                  name="batch-choice"
                  className="mt-1 accent-brand-600"
                  checked={choice === preset.id}
                  onChange={() => setChoice(preset.id)}
                />
                <span>
                  <span className="font-semibold text-ink-800">{preset.label}</span>
                  <span className="block text-xs text-ink-500">{preset.hint}</span>
                </span>
              </label>
            ))}
          </div>

          {/* (a game with kinds of random lists has three things in this row: a little more room between them) */}
          <div className={`flex flex-wrap items-center ${kinds.length > 1 ? 'gap-x-4 gap-y-2' : 'gap-2'}`}>
            {choice.startsWith('random-') && kinds.length > 1 && (
              // which kind of random list: a small choice that belongs to the three random lists above
              <div role="radiogroup" aria-label={random?.kindsLegend ?? text.kindOfRandom(words.scenarios)} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-700" data-batch-kinds>
                {/* (on a phone the words stand on a line of their own, and the choices under them) */}
                {random?.kindsLegend && <span className="w-full font-semibold text-ink-800 sm:w-auto">{random.kindsLegend}</span>}
                {kinds.map((k) => (
                  <label key={k.id} className="flex cursor-pointer items-center gap-1.5">
                    <input type="radio" name="batch-random-kind" className="accent-brand-600" checked={kind?.id === k.id} onChange={() => setKindId(k.id)} />
                    {k.label}
                  </label>
                ))}
              </div>
            )}
            {choice.startsWith('random-') && (
              <label className="flex items-center gap-2 text-sm text-ink-600" title={text.seedHint(words.scenarios)}>
                {text.seed}
                <input
                  type="number"
                  min={0}
                  max={999999}
                  value={seed}
                  onChange={(event) => setSeed(Math.max(0, Math.min(999999, Math.floor(Number(event.target.value) || 0))))}
                  className="w-24 rounded-lg border border-slate-300 px-2 py-1.5 font-mono text-sm"
                />
                <button
                  type="button"
                  className={button.icon}
                  aria-label={text.anotherSeed}
                  title={text.anotherSeedHint(words.scenarios)}
                  onClick={() => setSeed(1 + Math.floor(Math.random() * 99999))}
                >
                  <DiceIcon className="h-4 w-4" />
                </button>
              </label>
            )}
            {randomNote && (
              <p className="min-w-0 flex-1 basis-56 text-xs leading-snug text-ink-600" data-batch-note>
                {randomNote}
              </p>
            )}
            {presetNote && (
              <p className="min-w-0 flex-1 basis-56 rounded-md bg-amber-100 px-2 py-1 text-xs font-semibold leading-snug text-amber-900" data-batch-note>
                {presetNote}
              </p>
            )}
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          {running ? (
            <button type="button" onClick={cancel} className={button.plain}>
              {text.cancel}
            </button>
          ) : (
            <button type="button" onClick={run} className={button.primary}>
              <TestIcon className="h-4 w-4" />
              {phase === 'idle' ? text.runTest : text.runAgain}
            </button>
          )}
          {phase !== 'idle' && (
            <div className="flex min-w-48 flex-1 items-center gap-3">
              <div
                className="h-2 flex-1 overflow-hidden rounded-full bg-brand-100"
                role="progressbar"
                aria-label={text.testProgress}
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={done}
              >
                <div className="h-full rounded-full bg-brand-600 transition-[width] duration-150" style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }} />
              </div>
              <span className="shrink-0 font-mono text-sm tabular-nums text-ink-600" aria-live="polite">
                {done} / {total}
                {phase === 'cancelled' && text.testStoppedNote}
              </span>
            </div>
          )}
          {/* (which kind of random list these results come from: "Competition mazes with 13 inner walls") */}
          {phase !== 'idle' && ranKind && (
            <span className="min-w-0 text-sm text-ink-600" data-batch-ran-kind>
              {ranKind}
            </span>
          )}
        </div>

        {problem && (
          <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {problem}
          </p>
        )}

        {/* ---------------------------------------------------------------- results */}
        {done > 0 && (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <StatTile label={text.averageScoreLabel} value={text.averageScore(summary.average)} note={text.ofPoints(rows[0].result.max)} />
              <StatTile label={text.bestRun} value={String(summary.best)} note={reachedAt(extremes?.best)} />
              <StatTile label={text.worstRun} value={String(summary.worst)} note={reachedAt(extremes?.worst)} />
              <StatTile
                label={text.everyGoal(words.goal, words.goals)}
                value={percent(summary.completeCount / summary.runs)}
                note={text.runsCount(summary.completeCount, summary.runs)}
              />
            </div>

            {programErrors.length > 0 && (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                <span className="font-semibold">{text.programProblem}</span> {programErrors[0]}
                {programErrors.length > 1 && text.moreProblems(programErrors.length - 1)}
              </p>
            )}

            <div>
              <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-ink-500">{text.lineSuccessTitle}</p>
              <ul className="grid grid-cols-1 gap-x-6 gap-y-1.5 md:grid-cols-2">
                {summaryLines.map((line) => {
                  // (the game's own name for a line, where it has one; null: not in this list)
                  const name = summaryLabel ? summaryLabel(line) : line.label;
                  if (name === null) return null;
                  return (
                    <li
                      key={line.id}
                      className="grid grid-cols-[minmax(0,1fr)_6rem_2.75rem] items-center gap-2"
                      title={text.lineSuccessHint(name, percent(line.successRate))}
                    >
                      <span className="text-sm leading-tight text-ink-700">{penaltyIds.has(line.id) ? text.cleanLineName(words.cleanLine, name) : name}</span>
                      <span className="h-2 overflow-hidden rounded-full bg-brand-100" aria-hidden="true">
                        <span className="block h-full rounded-full bg-brand-600" style={{ width: `${line.successRate * 100}%` }} />
                      </span>
                      <span className="text-right font-mono text-sm tabular-nums text-ink-900">{percent(line.successRate)}</span>
                    </li>
                  );
                })}
              </ul>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wide text-ink-500">{text.everyRun}</p>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-ink-600">
                  <input type="checkbox" className="accent-brand-600" checked={worstFirst} onChange={(event) => setWorstFirst(event.target.checked)} />
                  {text.worstFirst}
                </label>
              </div>
              <div className="max-h-72 overflow-auto rounded-card border border-slate-200">
                {/* (the referee's sentence about the end needs more room than a short reason) */}
                <table className={`w-full ${refereeTimes ? 'min-w-[46rem]' : 'min-w-[34rem]'} border-collapse text-left text-sm`}>
                  <thead className="sticky top-0 bg-slate-100 text-xs text-ink-600">
                    <tr>
                      <th scope="col" className="px-2.5 py-2 font-semibold">#</th>
                      <th scope="col" className="px-2.5 py-2 font-semibold">{capital(words.scenario)}</th>
                      <th scope="col" className="px-2.5 py-2 text-right font-semibold">{text.scoreColumn}</th>
                      <th scope="col" className="px-2.5 py-2 font-semibold">{capital(words.goals)}</th>
                      {refereeTimes ? (
                        <>
                          <th scope="col" className="px-2.5 py-2 text-right font-semibold" title={tieBreak ? tieBreak.hint : text.pointsTimeHint}>
                            {tieBreak ? tieBreak.label : text.pointsTime}
                          </th>
                          <th scope="col" className="px-2.5 py-2 font-semibold">{text.howItEnded}</th>
                        </>
                      ) : (
                        <>
                          <th scope="col" className="px-2.5 py-2 text-right font-semibold">{text.timeColumn}</th>
                          <th scope="col" className="px-2.5 py-2 font-semibold">{text.endedColumn}</th>
                        </>
                      )}
                      <th scope="col" className="px-2.5 py-2">
                        <span className="sr-only">{text.watch}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownRows.map((row) => {
                      const missions = row.result.lines.filter((l) => l.max > 0 && !penaltyIds.has(l.id) && l.id !== 'bonus');
                      const okCount = missions.filter((l) => l.ok).length;
                      return (
                        <tr
                          key={row.index}
                          onClick={() => onPick(row.scenario)}
                          className="cursor-pointer border-t border-slate-100 hover:bg-brand-50"
                        >
                          <td className="px-2.5 py-1.5 font-mono text-xs tabular-nums text-ink-500">{row.index + 1}</td>
                          {/* (where the table is wide anyway - the referee's sentence - the code is not broken over two lines) */}
                          <td className={`px-2.5 py-1.5 font-mono text-xs text-ink-800${refereeTimes ? ' whitespace-nowrap' : ''}`}>{row.result.scenarioCode}</td>
                          <td className="px-2.5 py-1.5 text-right font-mono font-semibold tabular-nums text-ink-900">{row.result.total}</td>
                          <td className="px-2.5 py-1.5">
                            <span className="flex items-center gap-1" title={missions.map((l) => `${l.ok ? '✓' : '✗'} ${l.label}`).join('\n')}>
                              {missions.map((l) => (
                                <span
                                  key={l.id}
                                  aria-hidden="true"
                                  className={`h-2.5 w-2.5 rounded-full border ${l.ok ? 'border-brand-600 bg-brand-600' : 'border-slate-400 bg-white'}`}
                                />
                              ))}
                              <span className="ml-1 font-mono text-xs tabular-nums text-ink-600">
                                {okCount}/{missions.length}
                              </span>
                            </span>
                          </td>
                          {refereeTimes ? (
                            <>
                              <td className="px-2.5 py-1.5 text-right font-mono text-xs tabular-nums text-ink-600">
                                {(tieBreak ? tieBreak.timeOf(row.result) : row.result.scoreTime) === undefined ? (
                                  <>
                                    <span aria-hidden="true">-</span>
                                    <span className="sr-only">{tieBreak ? tieBreak.none : text.noPoints}</span>
                                  </>
                                ) : (
                                  text.scoreTimeText(tieBreak ? { scoreTime: tieBreak.timeOf(row.result) } : row.result, timeText)
                                )}
                              </td>
                              <td className="min-w-[16rem] px-2.5 py-1.5 text-xs leading-snug text-ink-600">{text.endSentence(row.result, timeText)}</td>
                            </>
                          ) : (
                            <>
                              <td className="px-2.5 py-1.5 text-right font-mono text-xs tabular-nums text-ink-600">{timeText(row.result.time)}</td>
                              <td className="px-2.5 py-1.5 text-xs text-ink-600">
                                {text.finishText(row.result.finishReason)}
                                {row.result.restarts > 0 && text.runRestarts(row.result.restarts)}
                              </td>
                            </>
                          )}
                          <td className="px-2.5 py-1.5 text-right">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                onPick(row.scenario);
                              }}
                              className="rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-semibold text-ink-700 hover:bg-slate-50"
                              aria-label={text.watchLabel(words.scenario, row.result.scenarioCode)}
                            >
                              {text.watch}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
