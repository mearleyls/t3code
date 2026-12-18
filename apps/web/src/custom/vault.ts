import type { NoteProps } from "./board";
import { type JarwinResult, invokeJarwin } from "./jarwinBridge";

export interface LineEdit {
  readonly before: string;
  readonly after: string;
}

/**
 * A queue that runs each task only after the one queued before it has settled, so tasks never
 * overlap, whether the one before succeeded or failed.
 */
export function oneAtATime(): <T>(task: () => Promise<T>) => Promise<T> {
  let last: Promise<unknown> = Promise.resolve();
  return (task) => {
    const run = last.then(task);
    last = run.catch(() => undefined);
    return run;
  };
}

/** Jarwin rewrites the whole note on each edit, so two edits that overlap can lose one. */
const dailyNoteWrites = oneAtATime();

/**
 * Rewrites lines of the daily note at `path`; each `before` must still be in it, exactly once.
 * Writes are sent one at a time, in the order they are asked for.
 */
export function editDailyNote(path: string, edits: ReadonlyArray<LineEdit>) {
  return dailyNoteWrites(() => invokeJarwin<null>("edit_daily_note", { path, edits }));
}

/** Changes the frontmatter of the task note `id` in the main vault. */
export function setTaskNote(id: string, set: NoteProps) {
  return invokeJarwin<null>("set_task_note", { id, set });
}

/**
 * Opens a note of the main vault in Obsidian, at `line` when the vault has Advanced URI enabled,
 * otherwise at `heading`. Jarwin builds the link from these values.
 */
export function openNote(place: {
  readonly file: string;
  readonly line?: number | undefined;
  readonly heading?: string | undefined;
}) {
  return invokeJarwin<null>("open_note", {
    file: place.file,
    ...(place.line === undefined ? {} : { line: place.line }),
    ...(place.heading ? { heading: place.heading } : {}),
  });
}

/** Runs bridge writes in order, stopping at the first that fails; its error is the result's. */
export async function inOrder(
  writes: ReadonlyArray<() => Promise<JarwinResult<unknown>>>,
): Promise<string | null> {
  for (const write of writes) {
    const result = await write();
    if (!result.ok) return result.error;
  }
  return null;
}
