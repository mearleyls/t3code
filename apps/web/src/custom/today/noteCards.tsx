// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { type Dispatch, useEffect, useReducer, useRef, useState } from "react";

import { Checkbox } from "~/components/ui/checkbox";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { Textarea } from "~/components/ui/textarea";

import { isoDate } from "../dailyNote";
import { invokeJarwin } from "../jarwinBridge";
import type { NoteStatus } from "../tasks";
import { CardError, Empty, LoadingLines, ReadError, TodayCard } from "../TodayCard";
import { oneAtATime } from "../vault";
import { InlineText } from "./InlineText";
import {
  DEFAULT_PERSONAL_VAULT,
  type PersonalTask,
  setPersonalStatus,
  usePersonalTasks,
} from "./notes/personalTasks";
import {
  EMPTY_PAD,
  type PadEvent,
  SAVE_AFTER_MS,
  forgetUnsaved,
  keepUnsaved,
  padAfter,
  padStatus,
  unsavedAfterRead,
} from "./notes/scratchpad";
import { StatusPicker } from "./notes/StatusPicker";

// Note cards: the scratchpad and the personal tasks.

/** Typing waiting to be saved, and the timer that saves it once typing pauses. */
interface Draft {
  pending: string | null;
  timer: ReturnType<typeof setTimeout> | undefined;
}

/**
 * Saves and reads are sent one at a time, in order, so an older text can never land after a newer
 * one and a read always sees every save asked for before it, even one from a card that went away.
 */
const scratchpadCalls = oneAtATime();

/** Saves whatever typing is pending. A failed save keeps it pending, to be sent on the next try. */
async function savePad(draft: Draft, dispatch: Dispatch<PadEvent>): Promise<void> {
  clearTimeout(draft.timer);
  const text = draft.pending;
  if (text === null) return;
  draft.pending = null;
  const result = await scratchpadCalls(() => invokeJarwin<null>("save_scratchpad", { text }));
  if (result.ok) {
    forgetUnsaved(text);
    dispatch({ kind: "saved", text });
    return;
  }
  draft.pending ??= text;
  dispatch({ kind: "failed", message: result.error, unreachable: result.unreachable });
}

/** Puts `text` in the box as typing, kept in storage and saved once typing pauses. */
function typePad(draft: Draft, dispatch: Dispatch<PadEvent>, text: string): void {
  dispatch({ kind: "typed", text });
  draft.pending = text;
  keepUnsaved(text);
  clearTimeout(draft.timer);
  draft.timer = setTimeout(() => void savePad(draft, dispatch), SAVE_AFTER_MS);
}

/**
 * Reads the saved text again, after saving anything still pending. Typing kept in storage that
 * the read does not hold, because the card went away before a save could store it, goes back in
 * the box to be saved again.
 */
async function loadPad(draft: Draft, dispatch: Dispatch<PadEvent>): Promise<void> {
  await savePad(draft, dispatch);
  const result = await scratchpadCalls(() => invokeJarwin<string>("scratchpad"));
  if (!result.ok) {
    dispatch({ kind: "failed", message: result.error, unreachable: result.unreachable });
    return;
  }
  dispatch({ kind: "read", text: result.value });
  const kept = unsavedAfterRead(result.value);
  if (kept !== null && draft.pending === null) typePad(draft, dispatch, kept);
}

/**
 * A free-text space, kept in `scratchpad.md` in Jarwin's config folder, saved once typing pauses,
 * on blur, on reload and when the card goes away. Typing no save stored is kept in this browser
 * and sent again. The box stays locked until a read succeeds, so it never overwrites unseen text.
 */
export function ScratchpadCard() {
  const [pad, dispatch] = useReducer(padAfter, EMPTY_PAD);
  const draft = useRef<Draft>({ pending: null, timer: undefined });
  const status = padStatus(pad);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- reads the scratchpad from Jarwin when the card mounts, and saves pending typing when it goes away
  useEffect(() => {
    const current = draft.current;
    void loadPad(current, dispatch);
    return () => void savePad(current, dispatch);
  }, []);

  return (
    <TodayCard
      id="scratchpad"
      title="Scratchpad"
      onReload={() => loadPad(draft.current, dispatch)}
      tools={
        status ? (
          <span aria-live="polite" className="mr-1 text-xs text-muted-foreground">
            {status}
          </span>
        ) : null
      }
    >
      <Textarea
        aria-label="Scratchpad"
        placeholder="Write anything."
        rows={6}
        spellCheck
        value={pad.text}
        disabled={!pad.loaded}
        onChange={(event) => typePad(draft.current, dispatch, event.target.value)}
        onBlur={() => void savePad(draft.current, dispatch)}
      />
      {pad.error ? (
        <>
          <ReadError
            size="xs"
            className="mt-3"
            message={pad.error.message}
            unreachable={pad.error.unreachable}
          />
          {pad.loaded ? null : (
            <p className="mt-1 text-xs text-muted-foreground">
              Can't edit until Jarwin's scratchpad is read.
            </p>
          )}
          {pad.unsaved ? (
            <p className="mt-1 text-xs text-muted-foreground">
              Not saved yet. The text is kept in this browser and sent again on reload.
            </p>
          ) : null}
        </>
      ) : null}
    </TodayCard>
  );
}

/**
 * The personal vault's open tasks: ticking one closes it, its menu sets any status, and web links
 * in a title open in the browser. Neither the title nor a row opens a note, since `open_note`
 * opens only the main vault's and the desktop app opens no `obsidian://` link.
 */
export function PersonalTasksCard() {
  const { state, reload } = usePersonalTasks();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const set = (task: PersonalTask, status: NoteStatus) => {
    setBusy(task.id);
    setError("");
    void setPersonalStatus(task, status, isoDate(new Date()))
      .then((result) => {
        if (!result.ok) setError(result.error);
        return reload();
      })
      .finally(() => setBusy(null));
  };

  return (
    <TodayCard
      id="personal-tasks"
      title="Personal tasks"
      note={`Open tasks in ${state.kind === "loading" ? DEFAULT_PERSONAL_VAULT : state.vault}`}
      count={state.kind === "ready" && state.tasks ? state.tasks.length : undefined}
      onReload={reload}
    >
      {state.kind === "loading" ? (
        <LoadingLines />
      ) : state.kind === "error" ? (
        <ReadError message={state.message} unreachable={state.unreachable} />
      ) : !state.tasks ? (
        <Empty>{state.vault} has no task notes.</Empty>
      ) : state.tasks.length === 0 ? (
        <Empty>No open tasks.</Empty>
      ) : (
        <ul className="divide-y divide-border/50">
          {state.tasks.map((task) => (
            <li key={task.id} className="flex gap-3 py-2 first:pt-0 last:pb-0">
              <SharedTooltipTrigger
                label={`Close ${task.id}`}
                disabled={busy !== null}
                render={
                  <Checkbox
                    className="mt-0.5"
                    aria-label={`Close ${task.id}`}
                    checked={busy === task.id}
                    disabled={busy !== null}
                    onCheckedChange={() => set(task, "done")}
                  />
                }
              />
              <span className="min-w-0 flex-1 text-foreground">
                <StatusPicker
                  task={task}
                  disabled={busy !== null}
                  onPick={(status) => set(task, status)}
                />
                <strong className="font-semibold">{task.id}</strong> ·{" "}
                <InlineText text={task.title} onError={setError} />
                {task.due || task.project ? (
                  <span className="mt-0.5 flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
                    {task.due ? (
                      <span
                        data-overdue={task.due < state.today ? "true" : undefined}
                        className="data-[overdue=true]:text-destructive-foreground"
                      >
                        due {task.due}
                      </span>
                    ) : null}
                    {task.project ? <span>{task.project}</span> : null}
                  </span>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
      {state.kind === "ready" && state.settingsError ? (
        <p className="mt-3 text-xs text-muted-foreground">
          Jarwin's settings could not be read, so the vault is taken to be {state.vault}:{" "}
          {state.settingsError}
        </p>
      ) : null}
      {error ? <CardError>{error}</CardError> : null}
    </TodayCard>
  );
}
