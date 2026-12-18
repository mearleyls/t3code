import { describe, expect, it } from "vite-plus/test";

import { readPersistedCollapsed } from "./todayCollapse";

describe("readPersistedCollapsed", () => {
  it("keeps the stored card ids", () => {
    expect(readPersistedCollapsed({ collapsed: ["priorities", "log"] })).toEqual([
      "priorities",
      "log",
    ]);
  });

  it("drops stored entries that are not strings", () => {
    expect(readPersistedCollapsed({ collapsed: ["log", 3, null] })).toEqual(["log"]);
  });

  it("reads nothing stored, or something malformed, as no card collapsed", () => {
    expect(readPersistedCollapsed(undefined)).toEqual([]);
    expect(readPersistedCollapsed({ collapsed: "log" })).toEqual([]);
    expect(readPersistedCollapsed("log")).toEqual([]);
  });
});
