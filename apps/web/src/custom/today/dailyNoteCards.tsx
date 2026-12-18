// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Checkbox } from "~/components/ui/checkbox";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { Skeleton } from "~/components/ui/skeleton";

import { type Board, type Column, doneProps, movedProps, nextUp } from "../board";
import {
  type DailyItem,
  type DailyList,
  type DailyNote,
  isoDate,
  plainText,
  shortDate,
  strikeLine,
} from "../dailyNote";
import { type Task, priorityTask } from "../tasks";
import { CardError, ColumnPicker, Empty, RowText, TodayCard, rowClick } from "../TodayCard";
import type { DailyNoteState } from "../useDailyNote";
import type { TaskBoardState } from "../useTaskBoard";
import { editDailyNote, inOrder, openNote, setTaskNote } from "../vault";

/** The daily note and the task board, read once by the page and shared by the cards built on them. */
export interface DailyNoteShared {
  readonly daily: { readonly state: DailyNoteState; readonly reload: () => Promise<void> };
  readonly taskBoard: { readonly state: TaskBoardState; readonly reload: () => Promise<void> };
}

/** How many items the priorities card keeps open: struck ones are refilled from the board. */
const KEEP_OPEN = 3;

function noteLabel(note: DailyNote): string {
  return note.isToday
    ? "Today's daily note"
    : `No note yet today · showing ${shortDate(note.date)}`;
}

/** Opens a note in Obsidian and reports a failure to `onError`. */
function openIn(place: Parameters<typeof openNote>[0], onError: (message: string) => void) {
  void openNote(place).then((result) => {
    if (!result.ok) onError(result.error);
  });
}

/** What every card needs from the page: the data it shows and how to reread it. */
interface CardData {
  readonly note: DailyNote;
  readonly tasks: TaskBoardState;
  readonly reloadNote: () => Promise<void>;
  readonly reloadTasks: () => Promise<void>;
}

function CheckBox({
  label,
  hint,
  checked,
  disabled,
  onCheck,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onCheck: () => void;
}) {
  return (
    <SharedTooltipTrigger
      label={hint}
      disabled={disabled}
      render={
        <Checkbox
          className="mt-0.5"
          aria-label={label}
          checked={checked}
          disabled={disabled}
          onCheckedChange={onCheck}
        />
      }
    />
  );
}

/**
 * A daily-note list with a checkbox on each open item. Ticking closes the item's open task, then
 * strikes the line; an item whose task was closed elsewhere is struck on the next read. Struck
 * items and items whose task is closed drop off the card; the note keeps them.
 */
function CheckList({
  data,
  id,
  title,
  noun,
  list,
  ordered = false,
  showCount = false,
  empty,
  done: allDone,
  fillFromBoard = false,
}: {
  data: CardData;
  id: string;
  title: string;
  /** What one item is called in labels: "priority", "quick win". */
  noun: string;
  list: DailyList;
  ordered?: boolean;
  showCount?: boolean;
  empty: string;
  /** Shown when every item is checked off. */
  done: string;
  /** Fills the list up to KEEP_OPEN open items with the next tasks on the board. */
  fillFromBoard?: boolean;
}) {
  const { note, reloadNote, reloadTasks } = data;
  // `null` until the task notes are read, and in a vault whose tasks are checkbox lines in the
  // Task Inbox: the bridge cannot close those, so ticking only strikes the line and the task
  // controls are hidden.
  const tasks = data.tasks.kind === "ready" ? data.tasks.tasks : null;
  const columns = data.tasks.kind === "ready" ? data.tasks.columns : [];
  const board = data.tasks.kind === "ready" ? data.tasks.board : null;
  /** The line number of the item being written, while a write runs. */
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState("");
  // Until the task notes are read, a tick could strike a line without closing the task it names.
  const disabled = !note.isToday || busy !== null || data.tasks.kind !== "ready";

  /** Lines already sent to be struck, so a failed or unseen write is not retried on every read. */
  const tried = useRef(new Set<string>());

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- strikes items whose task was closed on the board or in Obsidian; neither tells this page
  useEffect(() => {
    if (!note.isToday || !tasks || busy !== null) return;
    const edits = list.items.flatMap((item) => {
      if (item.struck || tried.current.has(item.raw)) return [];
      if (!priorityTask(item.text, tasks)?.closed) return [];
      tried.current.add(item.raw);
      return [{ before: item.raw, after: strikeLine(item.raw) }];
    });
    if (edits.length === 0) return;
    void editDailyNote(note.path, edits).then((result) =>
      result.ok ? reloadNote() : setError(result.error),
    );
  }, [note, list, tasks, busy, reloadNote]);

  const strike = (item: DailyItem) => () =>
    editDailyNote(note.path, [{ before: item.raw, after: strikeLine(item.raw) }]);

  /** Runs the writes for one item, then rereads the note and the tasks. */
  const write = (item: DailyItem, writes: Parameters<typeof inOrder>[0]) => {
    setBusy(item.line);
    setError("");
    void inOrder(writes)
      .then((failure) => {
        if (failure) setError(failure);
        return Promise.all([reloadNote(), reloadTasks()]);
      })
      .finally(() => setBusy(null));
  };

  /** Ticking closes the item's task (if it has an open one) and strikes the line. */
  const check = (item: DailyItem) => {
    const named = priorityTask(item.text, tasks);
    write(item, [
      ...(named && !named.closed
        ? [() => setTaskNote(named.id, doneProps(isoDate(new Date())))]
        : []),
      strike(item),
    ]);
  };

  /** Moves the item's task to `column`; the Done column strikes the line as ticking does. */
  const move = (item: DailyItem, task: Task, column: Column) => {
    write(item, [
      () => setTaskNote(task.id, movedProps(column, columns, isoDate(new Date()))),
      ...(column.done ? [strike(item)] : []),
    ]);
  };

  const shown = list.items.filter(
    (item) => !item.struck && !priorityTask(item.text, tasks)?.closed,
  );
  const named = new Set(list.items.flatMap((item) => priorityTask(item.text, tasks)?.id ?? []));
  const List = ordered ? "ol" : "ul";

  return (
    <TodayCard
      id={id}
      title={title}
      count={showCount ? shown.length : undefined}
      note={noteLabel(note)}
      onOpen={() => openIn({ file: note.path, heading: list.heading }, setError)}
      openLabel="Open in the daily note"
      onReload={() => Promise.all([reloadNote(), reloadTasks()])}
    >
      {shown.length === 0 ? (
        <Empty>{list.items.length > 0 ? allDone : empty}</Empty>
      ) : (
        <List className="divide-y divide-border/50">
          {shown.map((item) => {
            const position = list.items.indexOf(item) + 1;
            const task = priorityTask(item.text, tasks);
            const open = task && !task.closed ? task.task : null;
            const openRow = () =>
              openIn(
                task
                  ? { file: task.task.path }
                  : { file: note.path, line: item.line, heading: list.heading },
                setError,
              );
            return (
              <li
                key={item.line}
                {...rowClick(openRow)}
                className="flex cursor-pointer gap-3 rounded-sm py-2 first:pt-0 last:pb-0 hover:bg-accent/40"
              >
                {ordered ? (
                  <span className="w-4 shrink-0 text-right font-semibold text-primary tabular-nums">
                    {position}
                  </span>
                ) : null}
                <CheckBox
                  label={open ? `Close ${open.id}` : `Strike ${noun} ${position} through`}
                  hint={
                    open
                      ? `Close ${open.id}: mark it done and strike it through`
                      : `Strike ${noun} ${position} through`
                  }
                  checked={busy === item.line}
                  disabled={disabled}
                  onCheck={() => check(item)}
                />
                <span className="min-w-0 flex-1 text-foreground">
                  {open && columns.length > 0 ? (
                    <ColumnPicker
                      task={open}
                      columns={columns}
                      disabled={disabled}
                      onPick={(column) => move(item, open, column)}
                    />
                  ) : null}
                  <RowText action={openRow}>{plainText(item.text)}</RowText>
                </span>
              </li>
            );
          })}
        </List>
      )}
      {fillFromBoard && note.isToday && board ? (
        <NextUp
          board={board}
          need={KEEP_OPEN - shown.length}
          named={named}
          reloadTasks={reloadTasks}
        />
      ) : null}
      {data.tasks.kind === "error" ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Task notes could not be read: {data.tasks.message}
        </p>
      ) : null}
      {data.tasks.kind === "ready" && data.tasks.boardError ? (
        <p className="mt-3 text-xs text-muted-foreground">
          The board could not be read: {data.tasks.boardError}
        </p>
      ) : null}
      {error ? <CardError>{error}</CardError> : null}
    </TodayCard>
  );
}

/**
 * Tasks from the top of the board, one for each priority already done, so three things stay
 * open: Doing first in board order, then To do. Ticking one closes it as the board's Done does.
 */
function NextUp({
  board,
  need,
  named,
  reloadTasks,
}: {
  board: Board;
  need: number;
  named: ReadonlySet<string>;
  reloadTasks: () => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const tasks = nextUp(board, named, need);
  if (tasks.length === 0) return null;

  const run = (task: Task, write: Parameters<typeof inOrder>[0][number]) => {
    setBusy(task.id);
    setError("");
    void inOrder([write])
      .then((failure) => {
        if (failure) setError(failure);
        return reloadTasks();
      })
      .finally(() => setBusy(null));
  };

  return (
    <div className="mt-4">
      <h3 className="mb-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        Next up from the board
      </h3>
      <ul className="divide-y divide-border/50">
        {tasks.map((task) => {
          const openRow = () => openIn({ file: task.path }, setError);
          return (
            <li
              key={task.id}
              {...rowClick(openRow)}
              className="flex cursor-pointer gap-3 rounded-sm py-2 last:pb-0 hover:bg-accent/40"
            >
              <CheckBox
                label={`Close ${task.id}`}
                hint={`Close ${task.id}: mark it done`}
                checked={busy === task.id}
                disabled={busy !== null}
                onCheck={() =>
                  run(task, () => setTaskNote(task.id, doneProps(isoDate(new Date()))))
                }
              />
              <span className="min-w-0 flex-1 text-foreground">
                <ColumnPicker
                  task={task}
                  columns={board.columns}
                  disabled={busy !== null}
                  onPick={(column) =>
                    run(task, () =>
                      setTaskNote(task.id, movedProps(column, board.columns, isoDate(new Date()))),
                    )
                  }
                />
                <RowText action={openRow}>
                  <strong className="font-semibold">{task.id}</strong> · {task.title}
                </RowText>
              </span>
            </li>
          );
        })}
      </ul>
      {error ? <CardError>{error}</CardError> : null}
    </div>
  );
}

function ReadyPrioritiesCard({ data }: { data: CardData }) {
  return (
    <CheckList
      data={data}
      id="priorities"
      title="Top 3 priorities"
      noun="priority"
      list={data.note.priorities}
      ordered
      empty="No priorities in the note."
      done="All three done."
      fillFromBoard
    />
  );
}

function ReadyQuickWinsCard({ data }: { data: CardData }) {
  return (
    <CheckList
      data={data}
      id="quick-wins"
      title="Quick wins & Slack asks"
      noun="quick win"
      list={data.note.quickWins}
      showCount
      empty="Nothing listed."
      done="All done."
    />
  );
}

function ReadyLogCard({ data }: { data: CardData }) {
  const { note } = data;
  const [error, setError] = useState("");
  return (
    <TodayCard
      id="log"
      title="Log"
      note={noteLabel(note)}
      onOpen={() => openIn({ file: note.path, heading: note.logHeading }, setError)}
      openLabel="Open in the daily note"
      onReload={data.reloadNote}
    >
      {note.log.length === 0 ? (
        <Empty>The Log is empty so far.</Empty>
      ) : (
        <div className="columns-[2_17.5rem] gap-x-8">
          {note.log.map((group) => (
            <div key={group.items[0]?.line ?? group.heading} className="mb-4 break-inside-avoid">
              {group.heading ? (
                <h3 className="mb-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                  {plainText(group.heading)}
                </h3>
              ) : null}
              <ul>
                {group.items.map((entry) => {
                  const openRow = () =>
                    openIn(
                      {
                        file: note.path,
                        line: entry.line,
                        heading: group.heading || note.logHeading,
                      },
                      setError,
                    );
                  return (
                    <li
                      key={entry.line}
                      {...rowClick(openRow)}
                      className="flex cursor-pointer gap-3 rounded-sm py-1 text-foreground hover:bg-accent/40"
                    >
                      <span
                        aria-hidden
                        className="mt-2 ml-1 size-1.5 shrink-0 rounded-full bg-muted-foreground/50"
                      />
                      <span className="min-w-0 flex-1">
                        <RowText action={openRow}>{plainText(entry.text)}</RowText>
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </div>
      )}
      {error ? <CardError>{error}</CardError> : null}
    </TodayCard>
  );
}

/**
 * A daily-note card while the note is still loading or could not be read, and the card itself,
 * from `render`, once it is.
 */
function DailyNoteGate({
  shared,
  id,
  title,
  render,
}: {
  shared: DailyNoteShared;
  id: string;
  title: string;
  render: (data: CardData) => ReactNode;
}) {
  const { daily, taskBoard } = shared;
  const state = daily.state;
  if (state.kind === "ready") {
    return render({
      note: state.note,
      tasks: taskBoard.state,
      reloadNote: daily.reload,
      reloadTasks: taskBoard.reload,
    });
  }
  return (
    <TodayCard
      id={id}
      title={title}
      onReload={() => Promise.all([daily.reload(), taskBoard.reload()])}
    >
      {state.kind === "loading" ? (
        <div className="flex flex-col gap-2">
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ) : (
        <>
          <p className="text-destructive-foreground">{state.message}</p>
          {state.unreachable ? (
            <p className="mt-1 text-muted-foreground">Start Jarwin, then refresh.</p>
          ) : null}
        </>
      )}
    </TodayCard>
  );
}

export function PrioritiesCard({ shared }: { shared: DailyNoteShared }) {
  return (
    <DailyNoteGate
      shared={shared}
      id="priorities"
      title="Top 3 priorities"
      render={(data) => <ReadyPrioritiesCard data={data} />}
    />
  );
}

export function QuickWinsCard({ shared }: { shared: DailyNoteShared }) {
  return (
    <DailyNoteGate
      shared={shared}
      id="quick-wins"
      title="Quick wins & Slack asks"
      render={(data) => <ReadyQuickWinsCard data={data} />}
    />
  );
}

export function LogCard({ shared }: { shared: DailyNoteShared }) {
  return (
    <DailyNoteGate
      shared={shared}
      id="log"
      title="Log"
      render={(data) => <ReadyLogCard data={data} />}
    />
  );
}
