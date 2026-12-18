import { describe, expect, it } from "vite-plus/test";

import { inlineParts } from "./inline";

describe("inlineParts", () => {
  it("keeps plain text as one piece", () => {
    expect(inlineParts("Renew the passport")).toEqual([
      { kind: "text", at: 0, text: "Renew the passport" },
    ]);
  });

  it("makes bare web addresses and Markdown web links into links, leaving trailing punctuation out", () => {
    expect(inlineParts("See https://example.com/a. Or [the form](https://example.com/f)")).toEqual([
      { kind: "text", at: 0, text: "See " },
      { kind: "link", at: 4, text: "https://example.com/a", url: "https://example.com/a" },
      { kind: "text", at: 25, text: ". Or " },
      { kind: "link", at: 30, text: "the form", url: "https://example.com/f" },
    ]);
  });

  it("shows a link to anything but the web as its text", () => {
    expect(inlineParts("[notes](obsidian://open?file=x)")).toEqual([
      { kind: "text", at: 0, text: "notes" },
    ]);
  });

  it("keeps a wikilink's alias, or its note's name without folders or heading", () => {
    expect(inlineParts("[[Projects/Trip#Plan]] and [[Trip|the trip]]")).toEqual([
      { kind: "text", at: 0, text: "Trip" },
      { kind: "text", at: 22, text: " and " },
      { kind: "text", at: 27, text: "the trip" },
    ]);
  });

  it("finds code, strikethrough and bold, with links inside bold", () => {
    expect(inlineParts("`npm ci` ~~old~~ **see https://example.com**")).toEqual([
      { kind: "code", at: 0, text: "npm ci" },
      { kind: "text", at: 8, text: " " },
      { kind: "struck", at: 9, text: "old" },
      { kind: "text", at: 16, text: " " },
      {
        kind: "bold",
        at: 17,
        parts: [
          { kind: "text", at: 0, text: "see " },
          { kind: "link", at: 4, text: "https://example.com", url: "https://example.com" },
        ],
      },
    ]);
  });
});
