import { create } from "zustand";
import { persist } from "zustand/middleware";

interface CollapseState {
  /** The ids of the Today cards collapsed to their header. */
  readonly collapsed: ReadonlyArray<string>;
  readonly toggle: (id: string) => void;
}

/** The collapsed card ids from local storage; anything stored that is not a string is dropped. */
export function readPersistedCollapsed(persisted: unknown): ReadonlyArray<string> {
  const value =
    typeof persisted === "object" && persisted !== null
      ? (persisted as { collapsed?: unknown }).collapsed
      : undefined;
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === "string") : [];
}

/** Which Today cards are collapsed, kept across reloads. */
export const useTodayCollapse = create<CollapseState>()(
  persist(
    (set) => ({
      collapsed: [],
      toggle: (id) =>
        set((state) => ({
          collapsed: state.collapsed.includes(id)
            ? state.collapsed.filter((entry) => entry !== id)
            : [...state.collapsed, id],
        })),
    }),
    {
      name: "custom-today-collapsed",
      partialize: (state) => ({ collapsed: state.collapsed }),
      merge: (persisted, current) => ({
        ...current,
        collapsed: readPersistedCollapsed(persisted),
      }),
    },
  ),
);
