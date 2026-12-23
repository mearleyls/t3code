export interface DailyNoteFile {
  /** `YYYY_MM_DD` of the note returned; earlier than today when today's is not written yet. */
  readonly date: string;
  /** The note's path in the vault, for editing it and opening it in Obsidian. */
  readonly path: string;
  readonly text: string;
}

/** One line of a checkable list in the daily note. */
export interface DailyItem {
  /** The item's markdown, without its number or bullet or the `~~` around a struck one. */
  readonly text: string;
  /** The line exactly as written, so an edit can find it again. */
  readonly raw: string;
  /** The line is struck through in the note, which marks it done. */
  readonly struck: boolean;
  /** 1-based line number in the note. */
  readonly line: number;
}

/** A checkable list and its `## ` heading as written, emoji included, for linking to it. */
export interface DailyList {
  readonly heading: string | undefined;
  readonly items: ReadonlyArray<DailyItem>;
}

export interface DailyLogEntry {
  readonly text: string;
  /** 1-based line number in the note. */
  readonly line: number;
}

export interface DailyLogGroup {
  /** The `### ` heading as written, or empty for lines above the first one. */
  readonly heading: string;
  readonly items: ReadonlyArray<DailyLogEntry>;
}

export interface DailyNote {
  readonly date: string;
  readonly path: string;
  readonly isToday: boolean;
  readonly priorities: DailyList;
  readonly quickWins: DailyList;
  readonly log: ReadonlyArray<DailyLogGroup>;
  /** The Log's `## ` heading as written. */
  readonly logHeading: string | undefined;
}

export function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}_${pad(date.getMonth() + 1)}_${pad(date.getDate())}`;
}

/** `YYYY-MM-DD` of a local date, as task notes write their dates. */
export function isoDate(date: Date): string {
  return dayKey(date).replaceAll("_", "-");
}

/** "Mon, Nov 9" from `2026_11_09`. */
export function shortDate(key: string): string {
  const [year = 0, month = 1, day = 1] = key.split("_").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/** The text of the first `## ` heading containing `name`, without the `## `. */
function headingOf(lines: ReadonlyArray<string>, name: string): string | undefined {
  return lines
    .find((line) => line.startsWith("## ") && line.includes(name))
    ?.slice(3)
    .trim();
}

/**
 * Lines of the `## ` section whose heading contains `name`, up to the next `## ` or `---`, with
 * their 1-based numbers.
 */
function sectionLines(
  lines: ReadonlyArray<string>,
  name: string,
): ReadonlyArray<{ text: string; line: number }> {
  const start = lines.findIndex((line) => line.startsWith("## ") && line.includes(name));
  if (start < 0) return [];
  const section: { text: string; line: number }[] = [];
  for (let index = start + 1; index < lines.length; index += 1) {
    const text = lines[index] ?? "";
    if (text.startsWith("## ") || text.trim() === "---") break;
    section.push({ text, line: index + 1 });
  }
  return section;
}

/** A bullet that is not a checkbox line. */
const BULLET = /^[*-] (?!\[[ x/-]\] )/;
const NUMBERED = /^\d+\. /;
/** A numbered or bulleted list line struck through: `1. ~~text~~ — note`, `* ~~text~~`. */
const STRUCK = /^(\s*(?:\d+\.|[*-])) ~~(.*?)~~(.*)$/;
const ITEM = /^(\s*(?:\d+\.|[*-])) (.*)$/;

/** A list line split into whether it is struck and its text without the marker or the `~~`. */
export function itemParts(line: string): { struck: boolean; text: string } {
  const struck = STRUCK.exec(line.trimEnd());
  if (struck) return { struck: true, text: `${struck[2]}${struck[3]}`.trim() };
  return { struck: false, text: line.replace(/^\s*(?:\d+\.|[*-]) /, "").trim() };
}

/** A list line struck through, the way the vault writes it: `1. ~~**M-0126** — …~~`, `* ~~…~~`. */
export function strikeLine(line: string): string {
  if (STRUCK.test(line.trimEnd())) return line;
  const item = ITEM.exec(line);
  return item ? `${item[1]} ~~${(item[2] ?? "").trimEnd()}~~` : line;
}

/**
 * Markdown reduced to the text a card shows: `[[note|alias]]` and `[text](url)` keep their
 * visible text, and emphasis and code marks are dropped.
 */
export function plainText(markdown: string): string {
  return markdown
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|`|~~/g, "")
    .trim();
}

function listOf(
  lines: ReadonlyArray<string>,
  name: string,
  keep: (line: string) => boolean,
): DailyList {
  return {
    heading: headingOf(lines, name),
    items: sectionLines(lines, name)
      .filter(({ text }) => keep(text))
      .map(({ text, line }) => ({ ...itemParts(text), raw: text, line })),
  };
}

export function parseDailyNote(file: DailyNoteFile, today: string): DailyNote {
  const lines = file.text.split("\n");

  const log: { heading: string; items: DailyLogEntry[] }[] = [];
  for (const { text, line } of sectionLines(lines, "📝 Log")) {
    if (text.startsWith("### ")) {
      log.push({ heading: text.slice(4).trim(), items: [] });
    } else if (text.trim() !== "" && /^\S/.test(text)) {
      if (log.length === 0) log.push({ heading: "", items: [] });
      log.at(-1)?.items.push({ text: itemParts(text).text, line });
    }
  }

  return {
    date: file.date,
    path: file.path,
    isToday: file.date === today,
    priorities: listOf(lines, "Top 3 Priorities", (line) => NUMBERED.test(line)),
    quickWins: listOf(lines, "Quick Wins", (line) => BULLET.test(line)),
    log: log.filter((group) => group.items.length > 0),
    logHeading: headingOf(lines, "📝 Log"),
  };
}
