// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { type NoteProps, sortOpen } from "../../board";
import { isoDate } from "../../dailyNote";
import { type JarwinResult, invokeJarwin } from "../../jarwinBridge";
import { type NoteStatus, type Task, type TaskNote, frontmatter, parseTaskNote } from "../../tasks";
import { usePolled } from "../../usePolled";

const REFRESH_MS = 120_000;

/** The personal vault's name when Jarwin's settings name no folder for it, as Jarwin assumes. */
export const DEFAULT_PERSONAL_VAULT = "mikevault";

/** An open task of the personal vault, with the project its note names. */
export interface PersonalTask extends Task {
  readonly project: string | undefined;
}

/** The statuses a task note can be given, in the order the status picker lists them. */
export const STATUSES: ReadonlyArray<{ readonly value: NoteStatus; readonly label: string }> = [
  { value: "open", label: "Open" },
  { value: "in-progress", label: "In progress" },
  { value: "waiting", label: "Waiting" },
  { value: "done", label: "Done" },
  { value: "cancelled", label: "Canceled" },
];

/**
 * The vault's name as Obsidian knows it: its folder's name. The folder is read the way Jarwin's
 * Rust side reads it: trimmed, with empty and `.` parts dropped, and no name when it ends in `..`.
 */
export function vaultName(folder: string | undefined, fallback: string): string {
  const last = (folder ?? "")
    .trim()
    .split("/")
    .filter((part) => part !== "" && part !== ".")
    .pop();
  return last && last !== ".." ? last : fallback;
}

/** The `project` key of a task note's frontmatter, unquoted, or nothing when it has none. */
export function noteProject(text: string): string | undefined {
  return frontmatter(text)?.project || undefined;
}

/**
 * The open tasks among the personal vault's task notes, soonest due first; waiting and in-progress
 * tasks count as open. `null` when that vault keeps no task notes.
 */
export function openPersonalTasks(
  notes: ReadonlyArray<TaskNote> | null,
): ReadonlyArray<PersonalTask> | null {
  if (!notes) return null;
  return notes
    .flatMap((note) => {
      const task = parseTaskNote(note);
      return task && task.status !== "done" ? [{ ...task, project: noteProject(note.text) }] : [];
    })
    .toSorted(sortOpen);
}

/**
 * What a personal task note's frontmatter becomes when its status is set to `status`. `done` and
 * `cancelled` close it. That vault has no board, so no column is chosen; a Doing or Waiting column
 * left on the note is removed, since it only fit the status the task had.
 */
export function personalStatusProps(task: Task, status: NoteStatus, today: string): NoteProps {
  if (status === "done" || status === "cancelled") return { status, closed: today, column: null };
  const stale = task.col === "doing" || task.col === "waiting";
  return { status, closed: null, ...(stale ? { column: null } : {}) };
}

export type PersonalTasksState =
  | { readonly kind: "loading" }
  | {
      readonly kind: "error";
      readonly message: string;
      readonly unreachable: boolean;
      /** The personal vault's name, for the card's note. */
      readonly vault: string;
    }
  | {
      readonly kind: "ready";
      /** The open tasks, or `null` when the personal vault keeps no task notes. */
      readonly tasks: ReadonlyArray<PersonalTask> | null;
      /** The personal vault's name, for the card's note and labels. */
      readonly vault: string;
      /** Why Jarwin's settings could not be read, so the vault's name is the default one. */
      readonly settingsError: string | null;
      /** The local date of the read, `YYYY-MM-DD`, against which due dates are overdue. */
      readonly today: string;
    };

/** The card's state from the two bridge reads behind it. */
export function personalTasksState(
  notes: JarwinResult<TaskNote[] | null>,
  settings: JarwinResult<{ readonly personalVault?: string } | null>,
  today: string,
): PersonalTasksState {
  const vault = vaultName(
    settings.ok ? settings.value?.personalVault : undefined,
    DEFAULT_PERSONAL_VAULT,
  );
  if (!notes.ok) {
    return { kind: "error", message: notes.error, unreachable: notes.unreachable, vault };
  }
  return {
    kind: "ready",
    tasks: openPersonalTasks(notes.value),
    vault,
    settingsError: settings.ok ? null : settings.error,
    today,
  };
}

async function readPersonalTasks(): Promise<PersonalTasksState> {
  const [notes, settings] = await Promise.all([
    invokeJarwin<TaskNote[] | null>("task_notes", { personal: true }),
    invokeJarwin<{ personalVault?: string } | null>("settings"),
  ]);
  return personalTasksState(notes, settings, isoDate(new Date()));
}

/** The personal vault's open tasks, reread every two minutes and on `reload`. */
export function usePersonalTasks(): {
  state: PersonalTasksState;
  reload: () => Promise<void>;
} {
  const { value, reload } = usePolled(readPersonalTasks, { kind: "loading" }, REFRESH_MS);
  return { state: value, reload };
}

/** Sets a personal task's status in the personal vault. */
export function setPersonalStatus(task: Task, status: NoteStatus, today: string) {
  return invokeJarwin<null>("set_task_note", {
    id: task.id,
    set: personalStatusProps(task, status, today),
    personal: true,
  });
}
