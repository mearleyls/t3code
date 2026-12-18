// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import type { NoteStatus, Task } from "../../tasks";
import { PillMenu, type PillTone } from "../../TodayCard";
import { STATUSES } from "./personalTasks";

/** The pill's tone for a status, as Jarwin colors its status pills. */
function statusTone(status: NoteStatus): PillTone {
  if (status === "done") return "done";
  if (status === "in-progress") return "active";
  if (status === "waiting") return "waiting";
  return "plain";
}

/**
 * A task note's status as a menu: picking another one changes the note. For tasks that sit on
 * no board, such as the personal vault's.
 */
export function StatusPicker({
  task,
  disabled,
  onPick,
}: {
  task: Task;
  disabled: boolean;
  onPick: (status: NoteStatus) => void;
}) {
  return (
    <PillMenu
      hint={`Change the status of ${task.id}`}
      ariaLabel={`Status of ${task.id}`}
      tone={statusTone(task.noteStatus)}
      disabled={disabled}
      value={task.noteStatus}
      options={STATUSES}
      onPick={onPick}
    />
  );
}
