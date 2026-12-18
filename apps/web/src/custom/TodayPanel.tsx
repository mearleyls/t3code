// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { useEffect, useState } from "react";

import { cn } from "~/lib/utils";

import {
  type DailyItem,
  type DailyNote,
  type DailyNoteFile,
  dayKey,
  parseDailyNote,
  shortDate,
} from "./dailyNote";
import { invokeJarwin } from "./jarwinBridge";

const REFRESH_MS = 120_000;

type TodayState =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: string }
  | { readonly kind: "ready"; readonly note: DailyNote };

function useDailyNote(): TodayState {
  const [state, setState] = useState<TodayState>({ kind: "loading" });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- rereads the daily note through the Jarwin bridge, which has no push channel
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const today = dayKey(new Date());
      const result = await invokeJarwin<DailyNoteFile>("daily_note", { date: today });
      if (cancelled) return;
      setState(
        result.ok
          ? { kind: "ready", note: parseDailyNote(result.value, today) }
          : { kind: "error", message: result.error },
      );
    };
    void load();
    const timer = setInterval(() => void load(), REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  return state;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mb-3">
      <h3 className="mb-1 font-bold tracking-wider text-primary uppercase">{title}</h3>
      {children}
    </section>
  );
}

function Items({
  items,
  ordered,
  empty,
}: {
  items: ReadonlyArray<DailyItem>;
  ordered: boolean;
  empty: string;
}) {
  if (items.length === 0) return <p className="text-muted-foreground/70">{empty}</p>;
  return (
    <ul>
      {items.map((item, index) => (
        <li key={item.text} className="flex gap-1.5 py-0.5">
          <span className="shrink-0 text-muted-foreground/70">
            {item.struck ? "✓" : ordered ? `${index + 1}.` : "•"}
          </span>
          <span
            className={cn(
              item.struck ? "text-muted-foreground/60 line-through" : "text-foreground",
            )}
          >
            {item.text}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Today's daily note from the vault: priorities, quick wins and the log. Read-only. */
export function TodayPanel() {
  const state = useDailyNote();

  if (state.kind === "loading") return <p className="py-2 text-muted-foreground/70">Loading…</p>;
  if (state.kind === "error") return <p className="py-2 text-destructive">{state.message}</p>;

  const { note } = state;
  return (
    <div data-today-panel="true">
      <p className="mb-2 text-muted-foreground/70">
        {note.isToday
          ? `Today's daily note · ${shortDate(note.date)}`
          : `No note yet today · showing ${shortDate(note.date)}`}
      </p>
      <Section title="Top 3 priorities">
        <Items items={note.priorities} ordered empty="No priorities written." />
      </Section>
      <Section title="Quick wins">
        <Items items={note.quickWins} ordered={false} empty="No quick wins written." />
      </Section>
      <Section title="Log">
        {note.log.length === 0 ? (
          <p className="text-muted-foreground/70">Nothing logged yet.</p>
        ) : (
          note.log.map((group) => (
            <div key={group.heading} className="mb-1.5">
              {group.heading ? <p className="text-foreground">{group.heading}</p> : null}
              <Items
                items={group.items.map((text) => ({ text, struck: false }))}
                ordered={false}
                empty=""
              />
            </div>
          ))
        )}
      </Section>
    </div>
  );
}
