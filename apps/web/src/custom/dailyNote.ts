export interface DailyNoteFile {
  /** `YYYY_MM_DD` of the note returned; earlier than today when today's is not written yet. */
  readonly date: string;
  readonly path: string;
  readonly text: string;
}

export interface DailyItem {
  readonly text: string;
  /** The line is struck through in the note, which marks it done. */
  readonly struck: boolean;
}

export interface DailyLogGroup {
  readonly heading: string;
  readonly items: ReadonlyArray<string>;
}

export interface DailyNote {
  readonly date: string;
  readonly isToday: boolean;
  readonly priorities: ReadonlyArray<DailyItem>;
  readonly quickWins: ReadonlyArray<DailyItem>;
  readonly log: ReadonlyArray<DailyLogGroup>;
}

export function dayKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}_${pad(date.getMonth() + 1)}_${pad(date.getDate())}`;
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

/**
 * React keys for a list of texts: each text itself, or the text with the first `#2`, `#3`…
 * suffix that no earlier key holds, so every key is distinct even when a line's own text
 * looks like a suffixed repeat.
 */
export function uniqueKeys(texts: ReadonlyArray<string>): ReadonlyArray<string> {
  const used = new Set<string>();
  return texts.map((text) => {
    let key = text;
    for (let count = 2; used.has(key); count += 1) key = `${text}#${count}`;
    used.add(key);
    return key;
  });
}

/** Lines of the `## ` section whose heading contains `name`, up to the next `## ` or `---`. */
function sectionLines(lines: ReadonlyArray<string>, name: string): ReadonlyArray<string> {
  const start = lines.findIndex((line) => line.startsWith("## ") && line.includes(name));
  if (start < 0) return [];
  const section: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.startsWith("## ") || line.trim() === "---") break;
    section.push(line);
  }
  return section;
}

/** A bullet that is not a checkbox line. */
const BULLET = /^[*-] (?!\[[ x/-]\] )/;
const NUMBERED = /^\d+\. /;
/** A list line struck through: `1. ~~text~~ — note`, `* ~~text~~`. */
const STRUCK = /^\s*(?:\d+\.|[*-]) ~~(.*?)~~(.*)$/;

/**
 * Markdown reduced to the text a narrow panel can show: `[[note|alias]]` and `[text](url)` keep
 * their visible text, and emphasis and code marks are dropped.
 */
export function plainText(markdown: string): string {
  return markdown
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|__|`|~~/g, "")
    .trim();
}

function toItem(line: string): DailyItem {
  const struck = STRUCK.exec(line.trimEnd());
  if (struck) return { struck: true, text: plainText(`${struck[1]}${struck[2]}`) };
  return { struck: false, text: plainText(line.replace(/^\s*(?:\d+\.|[*-]) /, "")) };
}

export function parseDailyNote(file: DailyNoteFile, today: string): DailyNote {
  const lines = file.text.split("\n");

  const log: { heading: string; items: string[] }[] = [];
  for (const line of sectionLines(lines, "📝 Log")) {
    if (line.startsWith("### ")) {
      log.push({ heading: plainText(line.slice(4)), items: [] });
    } else if (line.trim() !== "" && /^\S/.test(line)) {
      if (log.length === 0) log.push({ heading: "", items: [] });
      log.at(-1)?.items.push(toItem(line).text);
    }
  }

  return {
    date: file.date,
    isToday: file.date === today,
    priorities: sectionLines(lines, "Top 3 Priorities")
      .filter((line) => NUMBERED.test(line))
      .map(toItem),
    quickWins: sectionLines(lines, "Quick Wins")
      .filter((line) => BULLET.test(line))
      .map(toItem),
    log: log.filter((group) => group.items.length > 0),
  };
}
