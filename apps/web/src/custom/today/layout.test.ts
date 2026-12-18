import { describe, expect, it } from "vite-plus/test";

import {
  CARD_IDS,
  DEFAULT_ZONES,
  HIDDEN_KEY,
  type LayoutStorage,
  ZONES_KEY,
  type Zones,
  type Box,
  find,
  hasSavedHidden,
  hiddenInSettings,
  isCardId,
  laneIndexAt,
  loadHidden,
  loadZones,
  mergeZones,
  moveCard,
  readHidden,
  saveHidden,
  sameSpot,
  saveZones,
  setHidden,
  skySpotAt,
  skyStackWidth,
  withoutCards,
} from "./layout";

const D: Zones = { sky: [["w"], ["s"], ["sp", "cl"]], columns: [["a"], ["b", "c"], [], ["d"]] };

function memoryStorage(): LayoutStorage & { readonly items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

describe("DEFAULT_ZONES", () => {
  it("places every card once", () => {
    const placed = [...DEFAULT_ZONES.sky.flat(), ...DEFAULT_ZONES.columns.flat()];
    expect(placed.toSorted()).toEqual([...CARD_IDS].toSorted());
  });
});

describe("mergeZones", () => {
  it("keeps a saved layout as it is", () => {
    const saved: Zones = {
      sky: [["cl"], ["w", "s"]],
      columns: [["sp", "a"], [], ["b", "c"], ["d"]],
    };
    expect(mergeZones(saved, D)).toEqual(saved);
  });
  it("drops unknown and repeated ids and empty sky stacks", () => {
    expect(
      mergeZones(
        {
          sky: [["w", "gone"], [], ["w"], ["s"], ["sp", "cl"]],
          columns: [["a"], ["b", "c"], [], ["d"]],
        },
        D,
      ),
    ).toEqual(D);
  });
  it("puts a missing card back where the defaults have it", () => {
    expect(mergeZones({ sky: [["w"]], columns: [["a"], ["b"], [], ["d"]] }, D)).toEqual({
      sky: [["w"], ["s"], ["sp"], ["cl"]],
      columns: [["a"], ["b", "c"], [], ["d"]],
    });
  });
  it("pads or trims to the current column count", () => {
    expect(
      mergeZones({ sky: [["w"], ["s"], ["sp", "cl"]], columns: [["a", "b", "c", "d"]] }, D).columns,
    ).toEqual([["a", "b", "c", "d"], [], [], []]);
    expect(
      mergeZones(
        { sky: [["w"], ["s"], ["sp", "cl"]], columns: [["a"], ["b", "c"], [], [], ["d"]] },
        D,
      ).columns,
    ).toEqual([["a"], ["b", "c"], [], ["d"]]);
  });
  it("gives the defaults for anything that is not a layout", () => {
    expect(mergeZones(null, D)).toEqual(D);
    expect(mergeZones([["a"], ["b"]], D)).toEqual(D);
    expect(mergeZones({ sky: "x", columns: [] }, D)).toEqual(D);
  });
});

describe("moveCard", () => {
  it("moves a card from the sky into a column", () => {
    expect(moveCard(D, "s", { zone: "columns", lane: 2, index: 0 })).toEqual({
      sky: [["w"], ["sp", "cl"]],
      columns: [["a"], ["b", "c"], ["s"], ["d"]],
    });
  });
  it("moves a card from a column into a sky stack, above or below", () => {
    expect(moveCard(D, "a", { zone: "sky", lane: 2, index: 1 }).sky).toEqual([
      ["w"],
      ["s"],
      ["sp", "a", "cl"],
    ]);
    expect(moveCard(D, "a", { zone: "sky", lane: 0, index: 1 }).sky).toEqual([
      ["w", "a"],
      ["s"],
      ["sp", "cl"],
    ]);
  });
  it("starts a new sky stack at a position", () => {
    expect(moveCard(D, "a", { zone: "sky", lane: 0, index: 0, newStack: true }).sky).toEqual([
      ["a"],
      ["w"],
      ["s"],
      ["sp", "cl"],
    ]);
    expect(moveCard(D, "a", { zone: "sky", lane: 3, index: 0, newStack: true }).sky).toEqual([
      ["w"],
      ["s"],
      ["sp", "cl"],
      ["a"],
    ]);
  });
  it("splits a stack: a card leaves its stack for one of its own", () => {
    expect(moveCard(D, "cl", { zone: "sky", lane: 0, index: 0, newStack: true }).sky).toEqual([
      ["cl"],
      ["w"],
      ["s"],
      ["sp"],
    ]);
  });
  it("removes a sky stack the move empties, and counts positions after it correctly", () => {
    expect(moveCard(D, "w", { zone: "sky", lane: 3, index: 0, newStack: true }).sky).toEqual([
      ["s"],
      ["sp", "cl"],
      ["w"],
    ]);
    expect(moveCard(D, "w", { zone: "sky", lane: 2, index: 0 }).sky).toEqual([
      ["s"],
      ["w", "sp", "cl"],
    ]);
  });
  it("leaves a lone card dropped back into its own stack where it was", () => {
    expect(moveCard(D, "w", { zone: "sky", lane: 0, index: 0 })).toEqual(D);
    expect(moveCard(D, "w", { zone: "sky", lane: 0, index: 1 })).toEqual(D);
  });
  it("reorders within a lane, counting the index before the card is taken out", () => {
    expect(moveCard(D, "b", { zone: "columns", lane: 1, index: 2 }).columns[1]).toEqual(["c", "b"]);
    expect(moveCard(D, "cl", { zone: "sky", lane: 2, index: 0 }).sky[2]).toEqual(["cl", "sp"]);
  });
  it("ignores unknown cards and lanes", () => {
    expect(moveCard(D, "x", { zone: "columns", lane: 0, index: 0 })).toEqual(D);
    expect(moveCard(D, "a", { zone: "columns", lane: 9, index: 0 })).toEqual(D);
    expect(moveCard(D, "a", { zone: "sky", lane: 9, index: 0, newStack: true })).toEqual(D);
    expect(moveCard(D, "a", { zone: "columns", lane: 0, index: 0, newStack: true })).toEqual(D);
  });
  it("leaves the layout it was given unchanged", () => {
    const before = JSON.stringify(D);
    moveCard(D, "a", { zone: "sky", lane: 0, index: 0, newStack: true });
    expect(JSON.stringify(D)).toBe(before);
  });
});

describe("find", () => {
  it("finds where a card sits", () => {
    expect(find(D, "cl")).toEqual({ zone: "sky", lane: 2, index: 1 });
    expect(find(D, "c")).toEqual({ zone: "columns", lane: 1, index: 1 });
    expect(find(D, "x")).toBeNull();
  });
});

describe("withoutCards", () => {
  it("takes hidden cards out and drops the sky stacks they empty", () => {
    expect(withoutCards(D, ["w", "c"])).toEqual({
      sky: [["s"], ["sp", "cl"]],
      columns: [["a"], ["b"], [], ["d"]],
    });
  });
  it("puts a card turned back on where the defaults have it, once merged", () => {
    const moved = moveCard(withoutCards(D, ["s"]), "a", { zone: "columns", lane: 3, index: 0 });
    expect(mergeZones(moved, D)).toEqual({
      sky: [["w"], ["sp", "cl"], ["s"]],
      columns: [[], ["b", "c"], [], ["a", "d"]],
    });
  });
});

describe("skyStackWidth", () => {
  it("is the widest card's width, with a default for cards without one", () => {
    expect(skyStackWidth(["weather", "colima"])).toBe(320);
    expect(skyStackWidth(["colima", "unknown"])).toBe(320);
    expect(skyStackWidth(["colima"])).toBe(168);
  });
});

describe("loadZones and saveZones", () => {
  it("round-trips through storage", () => {
    const storage = memoryStorage();
    expect(loadZones(D, storage)).toEqual(D);
    const moved = moveCard(D, "a", { zone: "sky", lane: 0, index: 0, newStack: true });
    saveZones(moved, storage);
    expect(loadZones(D, storage)).toEqual(moved);
  });
  it("falls back to the defaults on broken storage", () => {
    const storage = memoryStorage();
    storage.items.set(ZONES_KEY, "{not json");
    expect(loadZones(D, storage)).toEqual(D);
    expect(loadZones(D, null)).toEqual(D);
  });
});

describe("hidden cards", () => {
  it("reads only known card ids, each once", () => {
    expect(readHidden(["mail", "gone", 3, "mail", "clock"])).toEqual(["mail", "clock"]);
    expect(readHidden("mail")).toEqual([]);
    expect(readHidden(null)).toEqual([]);
  });
  it("turns a card off and back on", () => {
    const off = setHidden([], "mail", false);
    expect(off).toEqual(["mail"]);
    expect(setHidden(off, "mail", false)).toEqual(["mail"]);
    expect(setHidden(off, "mail", true)).toEqual([]);
  });
  it("round-trips through storage, and reads broken storage as none hidden", () => {
    const storage = memoryStorage();
    saveHidden(["slack", "jira"], storage);
    expect(loadHidden(storage)).toEqual(["slack", "jira"]);
    storage.items.set(HIDDEN_KEY, "{not json");
    expect(loadHidden(storage)).toEqual([]);
  });
  it("tells a saved choice, even of none hidden, from no choice yet", () => {
    const storage = memoryStorage();
    expect(hasSavedHidden(storage)).toBe(false);
    saveHidden([], storage);
    expect(hasSavedHidden(storage)).toBe(true);
  });
  it("reads the cards turned off in Jarwin's settings, ignoring anything else", () => {
    expect(hiddenInSettings({ hiddenCards: ["slack", "gone"], clock: {} })).toEqual(["slack"]);
    expect(hiddenInSettings({})).toEqual([]);
    expect(hiddenInSettings(null)).toEqual([]);
  });
});

describe("isCardId", () => {
  it("knows the Today cards and nothing else", () => {
    expect(isCardId("review-queue")).toBe(true);
    expect(isCardId("toString")).toBe(false);
    expect(isCardId("gone")).toBe(false);
  });
});

const box = (left: number, right: number, top: number, bottom: number): Box => ({
  left,
  right,
  top,
  bottom,
});

describe("laneIndexAt", () => {
  const cards = [box(0, 100, 0, 100), box(0, 100, 110, 210)];
  it("drops before the first card whose middle is below the pointer", () => {
    expect(laneIndexAt(cards, 10)).toBe(0);
    expect(laneIndexAt(cards, 60)).toBe(1);
    expect(laneIndexAt(cards, 170)).toBe(2);
    expect(laneIndexAt([], 50)).toBe(0);
  });
});

describe("skySpotAt", () => {
  // Two stacks on the first row, one wrapped onto a second row.
  const stacks = [box(0, 400, 0, 200), box(420, 820, 0, 120), box(0, 400, 220, 400)];
  const indexIn = (lane: number) => lane * 10;

  it("drops inside a stack away from its sides", () => {
    expect(skySpotAt(stacks, 200, 50, indexIn)).toEqual({ zone: "sky", lane: 0, index: 0 });
    expect(skySpotAt(stacks, 620, 50, indexIn)).toEqual({ zone: "sky", lane: 1, index: 10 });
  });
  it("starts a new stack near a stack's left or right side", () => {
    expect(skySpotAt(stacks, 20, 50, indexIn)).toEqual({
      zone: "sky",
      lane: 0,
      index: 0,
      newStack: true,
    });
    expect(skySpotAt(stacks, 800, 50, indexIn)).toEqual({
      zone: "sky",
      lane: 2,
      index: 0,
      newStack: true,
    });
  });
  it("starts a new stack in a gap or past the end of the row", () => {
    expect(skySpotAt(stacks, 410, 50, indexIn)).toMatchObject({ lane: 1, newStack: true });
    expect(skySpotAt(stacks, 900, 50, indexIn)).toMatchObject({ lane: 2, newStack: true });
  });
  it("uses the row under the pointer when the sky wraps", () => {
    // Below the first row's short stack but above the second row: still the first row.
    expect(skySpotAt(stacks, 620, 180, indexIn)).toEqual({ zone: "sky", lane: 1, index: 10 });
    expect(skySpotAt(stacks, 200, 300, indexIn)).toEqual({ zone: "sky", lane: 2, index: 20 });
    expect(skySpotAt(stacks, 600, 300, indexIn)).toMatchObject({ lane: 3, newStack: true });
    expect(skySpotAt(stacks, 200, -40, indexIn)).toEqual({ zone: "sky", lane: 0, index: 0 });
  });
  it("starts the first stack in an empty sky", () => {
    expect(skySpotAt([], 100, 100, indexIn)).toEqual({
      zone: "sky",
      lane: 0,
      index: 0,
      newStack: true,
    });
  });
});

describe("sameSpot", () => {
  it("compares every part of a spot", () => {
    const spot = { zone: "columns", lane: 1, index: 2 } as const;
    expect(sameSpot(spot, { ...spot })).toBe(true);
    expect(sameSpot(null, spot)).toBe(false);
    expect(sameSpot(spot, { ...spot, index: 3 })).toBe(false);
    expect(sameSpot({ ...spot, newStack: false }, spot)).toBe(true);
    expect(
      sameSpot(
        { zone: "sky", lane: 1, index: 0, newStack: true },
        { zone: "sky", lane: 1, index: 0 },
      ),
    ).toBe(false);
  });
});
