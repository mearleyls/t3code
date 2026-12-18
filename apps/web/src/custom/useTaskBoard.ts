import { type Board, type Column, DEFAULT_COLUMNS, type TaskOrder, placeTasks } from "./board";
import { type JarwinResult, invokeJarwin } from "./jarwinBridge";
import { type Task, type TaskNote, parseTaskNote } from "./tasks";
import { usePolled } from "./usePolled";

const REFRESH_MS = 120_000;

export type TaskBoardState =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: string }
  | {
      readonly kind: "ready";
      /**
       * Every task note that isn't cancelled, or `null` when the vault keeps its tasks as checkbox
       * lines in the Task Inbox, which the bridge does not serve.
       */
      readonly tasks: ReadonlyArray<Task> | null;
      /** The board's columns as saved in Jarwin's settings. */
      readonly columns: ReadonlyArray<Column>;
      /**
       * The open tasks placed on the board, or `null` without task notes or when the board's
       * columns or order could not be read.
       */
      readonly board: Board | null;
      /** Why the board's columns or order could not be read, or `null` when both were. */
      readonly boardError: string | null;
    };

/** The task state from the three bridge reads behind it. */
export function taskBoardState(
  notes: JarwinResult<TaskNote[] | null>,
  columns: JarwinResult<Column[] | null>,
  order: JarwinResult<TaskOrder | null>,
): TaskBoardState {
  if (!notes.ok) return { kind: "error", message: notes.error };
  // A failed board read leaves the tasks usable: ticking still closes them. Without the saved
  // columns the column pickers are hidden, and without the order Next up is.
  const saved = columns.ok ? (columns.value ?? DEFAULT_COLUMNS) : [];
  const boardError = !columns.ok ? columns.error : !order.ok ? order.error : null;
  if (notes.value === null) {
    return { kind: "ready", tasks: null, columns: saved, board: null, boardError };
  }
  const tasks = notes.value.flatMap((note) => parseTaskNote(note) ?? []);
  return {
    kind: "ready",
    tasks,
    columns: saved,
    board: columns.ok && order.ok ? placeTasks(saved, tasks, order.value ?? {}) : null,
    boardError,
  };
}

async function readTaskBoard(): Promise<TaskBoardState> {
  const [notes, columns, order] = await Promise.all([
    invokeJarwin<TaskNote[] | null>("task_notes"),
    invokeJarwin<Column[] | null>("board_columns"),
    invokeJarwin<TaskOrder | null>("board_order"),
  ]);
  return taskBoardState(notes, columns, order);
}

/** The vault's task notes and Jarwin's board, reread every two minutes and on `reload`. */
export function useTaskBoard(): { state: TaskBoardState; reload: () => Promise<void> } {
  const { value, reload } = usePolled(readTaskBoard, { kind: "loading" }, REFRESH_MS);
  return { state: value, reload };
}
