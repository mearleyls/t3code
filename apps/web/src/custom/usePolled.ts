import { useEffect, useRef, useState } from "react";

/** How many reads have started, and the number of the newest one whose result is shown. */
export interface ReadCount {
  started: number;
  shown: number;
}

/**
 * Runs `read` and passes its result to `show`, unless a read that started after it has already
 * been shown: a poll that was running when a write landed must not replace the reread after it.
 * Resolves with what `read` returned, shown or not.
 */
export async function readLatest<T>(
  read: () => Promise<T>,
  count: ReadCount,
  show: (value: T) => void,
): Promise<T> {
  count.started += 1;
  const number = count.started;
  const next = await read();
  if (number <= count.shown) return next;
  count.shown = number;
  show(next);
  return next;
}

/** Polling slows to this while Jarwin cannot be reached, so a closed Jarwin is not asked every few seconds. */
export const UNREACHABLE_POLL_MS = 30_000;

/**
 * The wait before the next poll after a read that returned `value`: `everyMs`, or at least
 * `UNREACHABLE_POLL_MS` when `value` is an error saying Jarwin could not be reached
 * (`{ kind: "error", unreachable: true }`, the shape every card's read gives it).
 */
export function nextPollMs(value: unknown, everyMs: number): number {
  const unreachable =
    typeof value === "object" &&
    value !== null &&
    (value as { kind?: unknown }).kind === "error" &&
    (value as { unreachable?: unknown }).unreachable === true;
  return unreachable ? Math.max(everyMs, UNREACHABLE_POLL_MS) : everyMs;
}

/**
 * The latest result of `read`, called on mount, `everyMs` after each read finishes (slower while
 * Jarwin cannot be reached, by `nextPollMs`) and on `reload`. `read` must be a module-level
 * function.
 */
export function usePolled<T>(
  read: () => Promise<T>,
  initial: T,
  everyMs: number,
): { value: T; reload: () => Promise<void> } {
  const [value, setValue] = useState<T>(initial);
  const count = useRef<ReadCount>({ started: 0, shown: 0 });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- rereads through the Jarwin bridge, which has no push channel
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const reads = count.current;
    const load = async () => {
      let next: T | undefined;
      try {
        next = await readLatest(read, reads, (shown) => {
          if (!cancelled) setValue(shown);
        });
      } finally {
        if (!cancelled) timer = setTimeout(() => void load(), nextPollMs(next, everyMs));
      }
    };
    void load();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [read, everyMs]);

  const reload = async () => {
    await readLatest(read, count.current, setValue);
  };

  return { value, reload };
}
