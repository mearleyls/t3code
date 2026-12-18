import { describe, expect, it } from "vite-plus/test";

import { readPersistedDeck } from "./deckStore";

describe("readPersistedDeck", () => {
  it("keeps a stored tab the deck still has", () => {
    expect(readPersistedDeck({ open: true, tab: "files" })).toEqual({ open: true, tab: "files" });
  });

  it("falls back to a closed deck on the Mission tab for a tab the deck does not have", () => {
    expect(readPersistedDeck({ open: true, tab: "today" })).toEqual({
      open: false,
      tab: "mission",
    });
  });

  it("reads nothing stored as a closed deck on the Mission tab", () => {
    expect(readPersistedDeck(undefined)).toEqual({ open: false, tab: "mission" });
    expect(readPersistedDeck({ open: "yes", tab: 3 })).toEqual({ open: false, tab: "mission" });
  });
});
