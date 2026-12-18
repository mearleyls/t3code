import { describe, expect, it } from "vite-plus/test";

import { dayKey, parseDailyNote, plainText, uniqueKeys } from "./dailyNote";

const TEXT = `---
created: 2026-12-17
---
# 2026-12-17

## 🎯 Top 3 Priorities
1. **M-0126 · EN-1643** — finish the [[M-0126|upgrade]]
2. ~~Review PR 318~~ — merged
Some stray prose.

## ⚡ Quick Wins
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

describe("parseDailyNote", () => {
  const note = parseDailyNote(file, "2026_12_17");

  it("reads the numbered priorities and which are struck", () => {
    expect(note.priorities).toEqual([
      { struck: false, text: "M-0126 · EN-1643 — finish the upgrade" },
      { struck: true, text: "Review PR 318 — merged" },
    ]);
  });

  it("reads quick wins and leaves checkbox lines out", () => {
    expect(note.quickWins).toEqual([
      { struck: false, text: "Reply to #eng thread" },
      { struck: true, text: "Book travel" },
    ]);
  });

  it("groups the log by heading, drops nested and empty groups, and stops at the rule", () => {
    expect(note.log).toEqual([
      { heading: "", items: ["Standup posted"] },
      { heading: "Helping teammates", items: ["Unblocked seed data"] },
    ]);
  });

  it("says whether the note is today's", () => {
    expect(note.isToday).toBe(true);
    expect(parseDailyNote(file, "2026_12_18").isToday).toBe(false);
  });

  it("reads a note without the sections as empty", () => {
    const empty = parseDailyNote({ ...file, text: "# Nothing here" }, "2026_12_17");
    expect(empty).toMatchObject({ priorities: [], quickWins: [], log: [] });
  });
});

describe("plainText", () => {
  it("keeps the visible text of links and drops emphasis marks", () => {
    expect(plainText("**bold** [[Note]] [[Note|alias]] [text](http://x) `code`")).toBe(
      "bold Note alias text code",
    );
  });
});

describe("dayKey", () => {
  it("zero-pads the month and day", () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe("2026_01_05");
  });
});

describe("uniqueKeys", () => {
  it("numbers the repeats of a text so every key is distinct", () => {
    expect(uniqueKeys(["Standup", "Review", "Standup", "Standup"])).toEqual([
      "Standup",
      "Review",
      "Standup#2",
      "Standup#3",
    ]);
  });

  it("skips a suffixed key that another line already holds as its own text", () => {
    const keys = uniqueKeys(["A", "A", "A#2"]);
    expect(keys).toEqual(["A", "A#2", "A#2#2"]);
    expect(new Set(keys).size).toBe(keys.length);
  });
});
