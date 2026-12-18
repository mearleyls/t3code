import { create } from "zustand";
import { persist } from "zustand/middleware";

export type DeckTab = "mission" | "files";

const DECK_TABS: ReadonlyArray<DeckTab> = ["mission", "files"];

interface DeckState {
  readonly open: boolean;
  readonly tab: DeckTab;
  readonly toggle: (tab: DeckTab) => void;
  readonly close: () => void;
}

/**
 * The open flag and tab from local storage. A stored tab outside DECK_TABS falls back to the
 * Mission tab with the deck closed, so the deck never opens on a tab that was not chosen.
 */
export function readPersistedDeck(persisted: unknown): { open: boolean; tab: DeckTab } {
  const value =
    typeof persisted === "object" && persisted !== null
      ? (persisted as { open?: unknown; tab?: unknown })
      : {};
  const known = DECK_TABS.find((entry) => entry === value.tab);
  return { open: known !== undefined && value.open === true, tab: known ?? "mission" };
}

/** Whether the side deck is open and which tab it shows, kept across reloads. */
export const useDeckStore = create<DeckState>()(
  persist(
    (set) => ({
      open: false,
      tab: "mission",
      toggle: (tab) =>
        set((state) => (state.open && state.tab === tab ? { open: false } : { open: true, tab })),
      close: () => set({ open: false }),
    }),
    {
      name: "custom-deck",
      merge: (persisted, current) => ({ ...current, ...readPersistedDeck(persisted) }),
    },
  ),
);
