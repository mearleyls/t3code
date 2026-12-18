import { type DailyNote, type DailyNoteFile, dayKey, parseDailyNote } from "./dailyNote";
import { invokeJarwin } from "./jarwinBridge";
import { usePolled } from "./usePolled";

const REFRESH_MS = 120_000;

export type DailyNoteState =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: string; readonly unreachable: boolean }
  | { readonly kind: "ready"; readonly note: DailyNote };

async function readDailyNote(): Promise<DailyNoteState> {
  const today = dayKey(new Date());
  const result = await invokeJarwin<DailyNoteFile>("daily_note", { date: today });
  return result.ok
    ? { kind: "ready", note: parseDailyNote(result.value, today) }
    : { kind: "error", message: result.error, unreachable: result.unreachable };
}

/** Today's daily note through the Jarwin bridge, reread every two minutes and on `reload`. */
export function useDailyNote(): { state: DailyNoteState; reload: () => Promise<void> } {
  const { value, reload } = usePolled(readDailyNote, { kind: "loading" }, REFRESH_MS);
  return { state: value, reload };
}
