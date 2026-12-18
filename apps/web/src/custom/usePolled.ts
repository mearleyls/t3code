import { useEffect, useRef, useState } from "react";

/** How many reads have started, and the number of the newest one whose result is shown. */
export interface ReadCount {
  started: number;
  shown: number;
}

/**
 * Runs `read` and passes its result to `show`, unless a read that started after it has already
 * been shown: a poll that was running when a write landed must not replace the reread after it.
 */
export async function readLatest<T>(
  read: () => Promise<T>,
  count: ReadCount,
  show: (value: T) => void,
): Promise<void> {
  count.started += 1;
  const number = count.started;
  const next = await read();
  if (number <= count.shown) return;
  count.shown = number;
  show(next);
}

/**
 * The latest result of `read`, called on mount, every `everyMs` and on `reload`. `read` must be a
 * module-level function.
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
    const reads = count.current;
    const load = () =>
      void readLatest(read, reads, (next) => {
        if (!cancelled) setValue(next);
      });
    load();
    const timer = setInterval(load, everyMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [read, everyMs]);

  const reload = () => readLatest(read, count.current, setValue);

  return { value, reload };
}
