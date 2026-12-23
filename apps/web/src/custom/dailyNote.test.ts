import { describe, expect, it } from "vite-plus/test";

import { dayKey, isoDate, itemParts, parseDailyNote, plainText, strikeLine } from "./dailyNote";

const TEXT = `---
created: 2026-12-17
---
# 2026-12-17

## 🎯 Top 3 Priorities Today (Do First)
1. **M-0126 · EN-1643** — finish the [[M-0126|upgrade]]
2. ~~Review PR 318~~ — merged
Some stray prose.

## ⚡ Quick Wins & Slack Asks (Low Energy)
* Reply to \`#eng\` thread
* ~~Book travel~~
- [ ] a checkbox step, not a quick win

## 📝 Log
Standup posted
### Helping teammates
- Unblocked [seed data](https://example.com/x)
  - nested detail
### Empty group

---
## Later
1. not a priority
`;

const file = { date: "2026_12_17", path: "06_Daily/2026/12/2026_12_17.md", text: TEXT };
const lines = TEXT.split("\n");

describe("parseDailyNote", () => {
  const note = parseDailyNote(file, "2026_12_17");

  it("reads the numbered priorities, which are struck, and each line as written", () => {
    expect(note.priorities.items.map(({ text, struck, raw }) => ({ text, struck, raw }))).toEqual([
      {
        text: "**M-0126 · EN-1643** — finish the [[M-0126|upgrade]]",
        struck: false,
        raw: "1. **M-0126 · EN-1643** — finish the [[M-0126|upgrade]]",
      },
      { text: "Review PR 318 — merged", struck: true, raw: "2. ~~Review PR 318~~ — merged" },
    ]);
  });

  it("reads quick-win bullets and leaves checkbox lines out", () => {
    expect(note.quickWins.items.map(({ text, struck }) => ({ text, struck }))).toEqual([
      { text: "Reply to `#eng` thread", struck: false },
      { text: "Book travel", struck: true },
    ]);
  });

  it("gives each item and Log entry its 1-based line in the note", () => {
    for (const item of [...note.priorities.items, ...note.quickWins.items]) {
      expect(lines[item.line - 1]).toBe(item.raw);
    }
    const entries = note.log.flatMap((group) => group.items);
    expect(entries.map((entry) => lines[entry.line - 1])).toEqual([
      "Standup posted",
      "- Unblocked [seed data](https://example.com/x)",
    ]);
  });

  it("keeps each card's heading as written, emoji included, for opening the note there", () => {
    expect(note.priorities.heading).toBe("🎯 Top 3 Priorities Today (Do First)");
    expect(note.quickWins.heading).toBe("⚡ Quick Wins & Slack Asks (Low Energy)");
    expect(note.logHeading).toBe("📝 Log");
  });

  it("groups the Log by heading, drops nested lines and empty groups, and stops at the rule", () => {
    expect(
      note.log.map((group) => [group.heading, group.items.map((entry) => entry.text)]),
    ).toEqual([
      ["", ["Standup posted"]],
      ["Helping teammates", ["Unblocked [seed data](https://example.com/x)"]],
    ]);
  });

  it("says whether the note is today's", () => {
    expect(note.isToday).toBe(true);
    expect(parseDailyNote(file, "2026_12_18").isToday).toBe(false);
  });

  it("reads a note without the sections as empty", () => {
    const empty = parseDailyNote({ ...file, text: "# Nothing here" }, "2026_12_17");
    expect(empty.priorities).toEqual({ heading: undefined, items: [] });
    expect(empty.quickWins.items).toEqual([]);
    expect(empty.log).toEqual([]);
  });
});

describe("strikeLine", () => {
  it("strikes numbered and bulleted lines alike, trimming the end", () => {
    expect(strikeLine("1. **M-1** — x")).toBe("1. ~~**M-1** — x~~");
    expect(strikeLine("* **M-1**: x")).toBe("* ~~**M-1**: x~~");
    expect(strikeLine("- **M-1**: x ")).toBe("- ~~**M-1**: x~~");
  });

  it("leaves a struck line, and a line that is no list item, as it is", () => {
    expect(strikeLine("* ~~done~~")).toBe("* ~~done~~");
    expect(strikeLine("2. ~~a~~ — note")).toBe("2. ~~a~~ — note");
    expect(strikeLine("plain prose")).toBe("plain prose");
  });

  it("gives a line that parses back as struck with the same text", () => {
    const line = "1. **M-0126** — finish the upgrade";
    expect(itemParts(strikeLine(line))).toEqual({ struck: true, text: itemParts(line).text });
  });
});

describe("itemParts", () => {
  it("keeps the note after a struck span and drops the marker", () => {
    expect(itemParts("2. ~~a~~ — note")).toEqual({ struck: true, text: "a — note" });
    expect(itemParts("* text ")).toEqual({ struck: false, text: "text" });
  });
});

describe("plainText", () => {
  it("keeps the visible text of links and drops emphasis marks", () => {
    expect(plainText("**bold** [[Note]] [[Note|alias]] [text](http://x) `code`")).toBe(
      "bold Note alias text code",
    );
  });
});

describe("dayKey and isoDate", () => {
  it("zero-pad the local month and day", () => {
    expect(dayKey(new Date(2026, 0, 5, 23, 30))).toBe("2026_01_05");
    expect(isoDate(new Date(2026, 0, 5, 23, 30))).toBe("2026-01-05");
  });
});
