export type TaskStatus = "todo" | "doing" | "done";

/** The `status` a task note's frontmatter can hold. */
export type NoteStatus = "open" | "in-progress" | "waiting" | "done" | "cancelled";

export interface Task {
  readonly id: string;
  readonly title: string;
  readonly status: TaskStatus;
  readonly due: string | undefined;
  /** The `closed` date of a done task. */
  readonly done: string | undefined;
  readonly priority: "highest" | "high" | "medium" | "low" | undefined;
  /** The board column the task was moved to, if any. */
  readonly col: string | undefined;
  /** The note's path in the vault. */
  readonly path: string;
  /** The `status` as written in the frontmatter, which tells waiting from open. */
  readonly noteStatus: NoteStatus;
}

/** One task note as the `task_notes` bridge command returns it. */
export interface TaskNote {
  readonly path: string;
  readonly text: string;
}

/** A frontmatter value as written: unquoted, or a JSON string in double quotes. */
function scalar(raw: string): string {
  const value = raw.trim();
  if (value.length > 1 && value.startsWith('"') && value.endsWith('"')) {
    try {
      return String(JSON.parse(value));
    } catch {
      return value.slice(1, -1);
    }
  }
  return value.length > 1 && value.startsWith("'") && value.endsWith("'")
    ? value.slice(1, -1).replace(/''/g, "'")
    : value;
}

/** The top-level `key: value` pairs of a note's frontmatter. */
export function frontmatter(text: string): Record<string, string> | undefined {
  const lines = text.split("\n");
  if (lines[0]?.trim() !== "---") return undefined;
  const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
  if (end < 0) return undefined;
  const props: Record<string, string> = {};
  for (const line of lines.slice(1, end)) {
    const pair = /^([A-Za-z_]+):\s*(.*)$/.exec(line);
    if (pair?.[1] !== undefined) props[pair[1]] = scalar(pair[2] ?? "");
  }
  return props;
}

const NOTE_STATUS: Record<string, TaskStatus> = {
  open: "todo",
  waiting: "todo",
  "in-progress": "doing",
  done: "done",
};
const NOTE_PRIORITY: Record<string, Task["priority"]> = {
  highest: "highest",
  high: "high",
  medium: "medium",
  low: "low",
  lowest: "low",
};
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * A task note as a task, or nothing when the note is not marked `type: task`, has no ID, or is
 * cancelled. A waiting task with no `column` sits in the `waiting` column.
 */
export function parseTaskNote({ path, text }: TaskNote): Task | undefined {
  const props = frontmatter(text);
  if (props?.type !== "task") return undefined;
  const id = props.id?.match(/^[A-Z]-\d{4}$/)?.[0];
  const status = NOTE_STATUS[props.status ?? ""];
  if (!id || !status) return undefined;
  const date = (value: string | undefined) => (value && ISO_DATE.test(value) ? value : undefined);
  return {
    id,
    title: props.title || id,
    status,
    due: date(props.due),
    done: date(props.closed),
    priority: NOTE_PRIORITY[props.priority ?? ""],
    col: props.column || (props.status === "waiting" ? "waiting" : undefined),
    path,
    noteStatus: props.status as NoteStatus,
  };
}

/** The first task ID in a line of text: one capital letter, a dash and four digits (`M-0122`). */
export function taskIdIn(text: string): string | undefined {
  return text.match(/\b[A-Z]-\d{4}\b/)?.[0];
}

/** The task a daily-note item names, and whether that task is closed. */
export interface ItemTask {
  readonly id: string;
  readonly task: Task;
  readonly closed: boolean;
}

/**
 * The task a daily-note item names, found among `tasks` (every task note that isn't
 * cancelled), or `null` when it names none the vault has.
 */
export function priorityTask(text: string, tasks: ReadonlyArray<Task> | null): ItemTask | null {
  const id = taskIdIn(text);
  if (!id || !tasks) return null;
  const open = tasks.find((task) => task.id === id && task.status !== "done");
  if (open) return { id, task: open, closed: false };
  const closed = tasks.find((task) => task.id === id);
  return closed ? { id, task: closed, closed: true } : null;
}
