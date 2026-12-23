import { useEffect, useEffectEvent } from "react";

type Reload = () => Promise<unknown>;

/** A set of reloads that `run` calls all at once, waiting for every one to settle. */
export function refreshBus() {
  const reloads = new Set<Reload>();
  return {
    /** Adds `reload`; the returned function takes it out again. */
    subscribe(reload: Reload): () => void {
      reloads.add(reload);
      return () => {
        reloads.delete(reload);
      };
    },
    /** Calls every reload and resolves once all of them have, whether they succeeded or failed. */
    async run(): Promise<void> {
      await Promise.allSettled([...reloads].map((reload) => reload()));
    },
  };
}

/** The bus behind the Today page's Refresh all button. */
const todayBus = refreshBus();

/** Reloads every card on the Today page, as if each card's reload button were clicked. */
export function refreshAll(): Promise<void> {
  return todayBus.run();
}

/** Calls `reload` whenever Refresh all is pressed, while the component is mounted. */
export function useOnRefreshAll(reload: Reload | undefined): void {
  const latest = useEffectEvent(() => reload?.());
  const listening = reload !== undefined;
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- joins the page's Refresh all bus, a module-level event source outside React
  useEffect(() => {
    if (!listening) return;
    return todayBus.subscribe(async () => latest());
  }, [listening]);
}
