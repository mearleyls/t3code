import { useEffect, useState } from "react";

import { type DailyNote, type DailyNoteFile, dayKey, parseDailyNote } from "./dailyNote";
import { invokeJarwin } from "./jarwinBridge";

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

/**
 * Today's daily note through the Jarwin bridge, reread every two minutes and on `reload`.
 * `reloading` is true while a read that `reload` started is running.
 */
export function useDailyNote(): {
  state: DailyNoteState;
  reload: () => void;
  reloading: boolean;
} {
  const [state, setState] = useState<DailyNoteState>({ kind: "loading" });
  const [reloading, setReloading] = useState(false);

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- rereads the daily note through the Jarwin bridge, which has no push channel
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const next = await readDailyNote();
      if (!cancelled) setState(next);
    };
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const reload = () => {
    setReloading(true);
    void readDailyNote()
      .then(setState)
      .finally(() => setReloading(false));
  };

  return { state, reload, reloading };
}
