'use client';

/**
 * The console: what happened during the run (messages from the program, problems found in the
 * blocks, pick-ups, bumps, restarts). A line that belongs to a block can be clicked: the block
 * is then selected in the workspace.
 */
import { useEffect, useRef } from 'react';
import type { LogLevel, LogLine, TimeText } from './format';
import { useScreenText } from './text/context';
import { button } from './widgets';

/** The colours of each kind of line (its name, for a screen reader, is in the word table: `logLevels`). */
const LEVEL_STYLE: Record<LogLevel, { dot: string; text: string }> = {
  info: { dot: 'bg-brand-500', text: 'text-ink-800' },
  event: { dot: 'bg-slate-400', text: 'text-ink-600' },
  warn: { dot: 'bg-amber-500', text: 'text-amber-900' },
  error: { dot: 'bg-rose-600', text: 'text-rose-800' },
};

export interface ConsolePanelProps {
  logs: LogLine[];
  onClear: () => void;
  /** select the block a line belongs to; false when the block no longer exists */
  onSelectBlock: (blockId: string) => void;
  /** how this game writes a moment of the match (left out: rounded time stamps; see timeTextOf in ./format.ts) */
  timeText?: TimeText;
  /**
   * false: a screen reader is not told each new line (aria-live="off" on the log), for a screen whose
   * own status line already says every sentence the console gets (the Drone's banner); left out: the
   * log announces its new lines, as role="log" does
   */
  announce?: boolean;
}

export function ConsolePanel({ logs, onClear, onSelectBlock, timeText: ownTimeText, announce = true }: ConsolePanelProps) {
  const text = useScreenText();
  // (left out: the times of the word table - the rounded time stamps)
  const timeText = ownTimeText ?? text.moment;
  const listRef = useRef<HTMLDivElement>(null);
  /** keep showing the newest line, unless the student has scrolled up to read */
  const stickRef = useRef(true);

  useEffect(() => {
    const list = listRef.current;
    if (list && stickRef.current) list.scrollTop = list.scrollHeight;
  }, [logs]);

  return (
    <div className="flex flex-col gap-2">
      <div
        ref={listRef}
        onScroll={(event) => {
          const el = event.currentTarget;
          stickRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
        }}
        className="max-h-56 min-h-16 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-1.5 text-xs"
        role="log"
        aria-live={announce ? undefined : 'off'}
        aria-label={text.consoleLabel}
        tabIndex={0}
      >
        {logs.length === 0 ? (
          <p className="p-2 text-ink-500">{text.consoleEmpty}</p>
        ) : (
          <ul className="flex flex-col">
            {logs.map((line) => {
              const style = LEVEL_STYLE[line.level];
              const body = (
                <>
                  <span className="shrink-0 font-mono tabular-nums text-ink-400">{timeText(line.time)}</span>
                  <span className={`mt-1 h-2 w-2 shrink-0 rounded-full ${style.dot}`} aria-hidden="true" />
                  <span className={`min-w-0 flex-1 break-words ${style.text} ${line.level === 'error' ? 'font-semibold' : ''}`}>
                    <span className="sr-only">
                      {text.logLevels[line.level]}
                      {text.levelSeparator}
                    </span>
                    {line.text}
                    {line.count > 1 && <span className="ml-1 rounded bg-slate-200 px-1 font-mono text-[10px] font-bold text-ink-600">×{line.count}</span>}
                  </span>
                </>
              );
              return (
                <li key={line.n}>
                  {line.blockId ? (
                    <button
                      type="button"
                      onClick={() => onSelectBlock(line.blockId as string)}
                      title={text.showBlockHint}
                      className="flex w-full items-start gap-2 rounded px-1.5 py-1 text-left underline decoration-dotted underline-offset-2 hover:bg-white"
                    >
                      {body}
                    </button>
                  ) : (
                    <div className="flex items-start gap-2 px-1.5 py-1">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
      <div className="flex items-center justify-between">
        <p className="text-xs text-ink-500">{text.underlinedHint}</p>
        <button type="button" onClick={onClear} disabled={logs.length === 0} className={`${button.ghost} text-xs`}>
          {text.clearConsole}
        </button>
      </div>
    </div>
  );
}
