// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import type { NoteStatus, Task } from "./tasks";

/**
 * A board column. `slug` is what a task note's `column` key holds and never changes; `label` is
 * what the board shows. Exactly one column is the Done column.
 */
export interface Column {
  readonly slug: string;
  readonly label: string;
  readonly done?: boolean;
}

export const DEFAULT_COLUMNS: ReadonlyArray<Column> = [
  { slug: "todo", label: "To do" },
  { slug: "doing", label: "Doing" },
  { slug: "done", label: "Done", done: true },
];

/** The order given to the cards in each open column: column slug to task IDs, top first. */
export type TaskOrder = Readonly<Record<string, ReadonlyArray<string>>>;

export interface Board {
  readonly columns: ReadonlyArray<Column>;
  /** The open tasks in each column, in board order. The Done column holds none. */
  readonly cards: Readonly<Record<string, ReadonlyArray<Task>>>;
}

/** The first column that isn't Done: where open tasks with no column sit. */
function homeColumn(columns: ReadonlyArray<Column>): Column | undefined {
  return columns.find((column) => !column.done);
}

/**
 * The columns, plus one for any column a task names that the columns don't have (placed before
 * Done), so a task can never fall off the board.
 */
export function withTaggedColumns(
  columns: ReadonlyArray<Column>,
  tasks: ReadonlyArray<Task>,
): ReadonlyArray<Column> {
  const known = new Set(columns.map((column) => column.slug));
  const extra = [
    ...new Set(tasks.flatMap((task) => (task.col && !known.has(task.col) ? [task.col] : []))),
  ].map((slug) => ({ slug, label: slug }));
  if (extra.length === 0) return columns;
  const doneAt = columns.findIndex((column) => column.done);
  const at = doneAt < 0 ? columns.length : doneAt;
  return [...columns.slice(0, at), ...extra, ...columns.slice(at)];
}

/** The slug of the column a task belongs in. */
export function columnOf(task: Task, columns: ReadonlyArray<Column>): string | undefined {
  const done = columns.find((column) => column.done);
  if (task.status === "done" && done) return done.slug;
  if (task.col && columns.some((column) => column.slug === task.col && !column.done)) {
    return task.col;
  }
  if (task.status === "doing" && columns.some((column) => column.slug === "doing")) return "doing";
  return homeColumn(columns)?.slug;
}

const PRIORITY_RANK = { highest: 0, high: 1, medium: 2, low: 3 } as const;

/** Open tasks in their usual order: due date, then priority, then ID. */
export function sortOpen(a: Task, b: Task): number {
  return (
    (a.due ?? "9999").localeCompare(b.due ?? "9999") ||
    PRIORITY_RANK[a.priority ?? "medium"] - PRIORITY_RANK[b.priority ?? "medium"] ||
    a.id.localeCompare(b.id)
  );
}

/**
 * `list` with the tasks named in `ids` first, in that order. Tasks not in it follow in their
 * usual order.
 */
function applyOrder(list: ReadonlyArray<Task>, ids: ReadonlyArray<string> | undefined): Task[] {
  if (!ids?.length) return [...list];
  const rank = new Map(ids.map((id, index) => [id, index]));
  const ranked = list
    .filter((task) => rank.has(task.id))
    .toSorted((a, b) => (rank.get(a.id) ?? 0) - (rank.get(b.id) ?? 0));
  return [...ranked, ...list.filter((task) => !rank.has(task.id))];
}

/** The open tasks in their columns, each column sorted and then put in the saved order. */
export function placeTasks(
  columns: ReadonlyArray<Column>,
  tasks: ReadonlyArray<Task>,
  order: TaskOrder = {},
): Board {
  const all = withTaggedColumns(columns, tasks);
  const cards: Record<string, Task[]> = Object.fromEntries(all.map((column) => [column.slug, []]));
  for (const task of tasks) {
    if (task.status === "done") continue;
    const slug = columnOf(task, all);
    if (slug !== undefined) cards[slug]?.push(task);
  }
  for (const [slug, list] of Object.entries(cards)) {
    cards[slug] = applyOrder(list.toSorted(sortOpen), order[slug]);
  }
  return { columns: all, cards };
}

/**
 * The open tasks to work on next, `count` at most: the Doing column's in board order, then the
 * To do column's. Other columns (Icebox, On hold) are skipped, and so are tasks in `exclude`.
 * To do is found by name, not position, because an Icebox column may come first.
 */
export function nextUp(board: Board, exclude: ReadonlySet<string>, count: number): Task[] {
  if (count <= 0) return [];
  const named = (slug: string, label: RegExp) =>
    board.columns.find(
      (column) => !column.done && (column.slug === slug || label.test(column.label)),
    );
  const slugs = [named("doing", /^doing$/i)?.slug, named("todo", /^to ?do$/i)?.slug].filter(
    (slug, index, all): slug is string => !!slug && all.indexOf(slug) === index,
  );
  return slugs
    .flatMap((slug) => board.cards[slug] ?? [])
    .filter((task) => task.status !== "done" && !exclude.has(task.id))
    .slice(0, count);
}

/** Frontmatter keys written to a task note; `null` removes the key. */
export interface NoteProps {
  readonly status?: NoteStatus;
  readonly column?: string | null;
  readonly closed?: string | null;
}

/**
 * What a task note's frontmatter becomes when it moves to `target`. Done closes it. The Doing
 * and Waiting columns set the matching status, any other column leaves it open, and the first
 * open column needs no `column` key.
 */
export function movedProps(
  target: Column,
  columns: ReadonlyArray<Column>,
  today: string,
): NoteProps {
  if (target.done) return doneProps(today);
  const status =
    target.slug === "doing" ? "in-progress" : target.slug === "waiting" ? "waiting" : "open";
  return {
    status,
    closed: null,
    column: target.slug === homeColumn(columns)?.slug ? null : target.slug,
  };
}

/** What closing a task writes to its note, the same as moving it to the Done column. */
export function doneProps(today: string): NoteProps {
  return { status: "done", closed: today, column: null };
}
