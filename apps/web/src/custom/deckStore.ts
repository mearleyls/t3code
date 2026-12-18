import { create } from "zustand";
import { persist } from "zustand/middleware";

export type DeckTab = "mission" | "files" | "today";

interface DeckState {
  readonly open: boolean;
  readonly tab: DeckTab;
  readonly toggle: (tab: DeckTab) => void;
  readonly close: () => void;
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
    { name: "custom-deck" },
  ),
);
