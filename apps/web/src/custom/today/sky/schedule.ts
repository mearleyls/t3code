import { type JarwinResult, invokeJarwin } from "../../jarwinBridge";

/** A color Jarwin gives a calendar; the card maps each to a static set of classes. */
export type PaletteColor =
  | "cornflower-blue"
  | "columbia-blue"
  | "festival"
  | "pantone-pink"
  | "french-mauve"
  | "studio";

/** One event as `calendar_events` and `feed_events` return it; times in seconds since the epoch. */
export interface CalendarEvent {
  readonly title: string;
  readonly start: number;
  readonly end: number;
  readonly allDay: boolean;
  readonly calendar: string;
}

export interface ScheduleEvent {
  /** Unique within the day, for React: the calendar, title and times, numbered when repeated. */
  readonly key: string;
  readonly title: string;
  /** Start and end as decimal hours on a 24-hour clock: 13.5 is 1:30 PM. */
  readonly start: number;
  readonly end: number;
  readonly color: PaletteColor;
}

/** An all-day event, shown as a chip with its title. */
export interface AllDayEvent {
  /** Unique within the day, for React, as `ScheduleEvent`'s. */
  readonly key: string;
  readonly title: string;
}

/** The schedule of the day `offset` days from today, or why it could not be read. */
export type ScheduleRead =
  | { readonly kind: "loading" }
  | { readonly kind: "denied"; readonly offset: number }
  | {
      readonly kind: "error";
      readonly offset: number;
      readonly message: string;
      readonly unreachable: boolean;
    }
  | {
      readonly kind: "ready";
      readonly offset: number;
      readonly timed: ReadonlyArray<ScheduleEvent>;
      readonly allDay: ReadonlyArray<AllDayEvent>;
    };

/** Colors a calendar can get, in Jarwin's order, so a calendar has the same color in both apps. */
const CALENDAR_COLORS: ReadonlyArray<PaletteColor> = [
  "cornflower-blue",
  "french-mauve",
  "festival",
  "columbia-blue",
  "pantone-pink",
  "studio",
];

export const SCHEDULE_POLL_MS = 5 * 60 * 1000;
/** After a manual reload, one more read this long after the sync request, for a slow server. */
export const LATE_FETCH_MS = 20 * 1000;

/** What EventKit answers when Jarwin has no access to Calendar. */
const ACCESS_DENIED = "calendar-access-denied";

/**
 * Wall-clock hour of `secs` on `day` (13.5 is 1:30 PM), clamped to 0 for times before the day
 * and 24 for times after it. Read from the local clock, not elapsed time, so a 23- or 25-hour
 * daylight-saving day still lines up.
 */
export function hoursInto(secs: number, day: Date): number {
  const t = new Date(secs * 1000);
  const next = new Date(day);
  next.setDate(day.getDate() + 1);
  if (t <= day) return 0;
  if (t >= next) return 24;
  return t.getHours() + t.getMinutes() / 60 + t.getSeconds() / 3600;
}

/** The same color for a calendar every day, from a hash of its name. */
function calendarColor(name: string): PaletteColor {
  let hash = 0;
  for (const c of name) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  return CALENDAR_COLORS[hash % CALENDAR_COLORS.length]!;
}

/**
 * `bases` made unique: the second and later copies of a base get `#2`, `#3` and so on. The same
 * event can come from two calendars or two feeds, and two all-day events can share a title.
 */
export function uniqueKeys(bases: ReadonlyArray<string>): string[] {
  const seen = new Map<string, number>();
  return bases.map((base) => {
    const copies = (seen.get(base) ?? 0) + 1;
    seen.set(base, copies);
    return copies === 1 ? base : `${base}#${copies}`;
  });
}

/** Splits calendar events into timed blocks (one color per calendar) and all-day titles. */
export function toSchedule(
  events: ReadonlyArray<CalendarEvent>,
  day: Date,
): { timed: ScheduleEvent[]; allDay: AllDayEvent[] } {
  const allDay = events.filter((e) => e.allDay);
  const timed = events.filter((e) => !e.allDay);
  const allDayKeys = uniqueKeys(allDay.map((e) => `${e.calendar}|${e.title}`));
  const timedKeys = uniqueKeys(timed.map((e) => `${e.calendar}|${e.title}|${e.start}|${e.end}`));
  return {
    allDay: allDay.map((e, i) => ({ key: allDayKeys[i]!, title: e.title })),
    timed: timed.map((e, i) => ({
      key: timedKeys[i]!,
      title: e.title,
      start: hoursInto(e.start, day),
      end: hoursInto(e.end, day),
      color: calendarColor(e.calendar),
    })),
  };
}

/** The card's state from a bridge answer for the day `offset` days from today, starting at `day`. */
export function scheduleFrom(
  result: JarwinResult<ReadonlyArray<CalendarEvent>>,
  day: Date,
  offset: number,
): ScheduleRead {
  if (!result.ok) {
    return result.error === ACCESS_DENIED
      ? { kind: "denied", offset }
      : { kind: "error", offset, message: result.error, unreachable: result.unreachable };
  }
  return { kind: "ready", offset, ...toSchedule(result.value, day) };
}

/** Local midnight `offset` days from today: 0 is today, 1 tomorrow, -1 yesterday. */
export function dayAt(offset: number, now = new Date()): Date {
  const day = new Date(now);
  day.setHours(0, 0, 0, 0);
  day.setDate(day.getDate() + offset);
  return day;
}

/** Events still to come or under way at `nowHours` (13.5 is 1:30 PM); ones that have ended drop off. */
export function notOver<T extends { readonly end: number }>(
  events: ReadonlyArray<T>,
  nowHours: number,
): T[] {
  return events.filter((e) => e.end > nowHours);
}

/** Events by start, then by end. */
export function byStart<T extends { readonly start: number; readonly end: number }>(
  events: ReadonlyArray<T>,
): T[] {
  return [...events].toSorted((a, b) => a.start - b.start || a.end - b.end);
}

/** "1:30 PM" for 13.5. Rounds to the minute first, so 10:59:40 reads 11:00 AM, never 10:60. */
export function timeLabel(t: number): string {
  const total = Math.round(t * 60);
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** The hour of the day at `d` as `hoursInto` counts it. */
export function hourOf(d: Date): number {
  return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600;
}

/** Google Calendar's day view for a local date. */
export function calendarDayPage(d: Date): string {
  return `https://calendar.google.com/calendar/r/day/${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
}

/**
 * Reads the day `offset` days from today: the saved calendar feeds when there are any
 * (`feed_events` answers null without them), otherwise macOS Calendar.
 */
async function readDay(offset: number): Promise<ScheduleRead> {
  const day = dayAt(offset);
  const next = new Date(day);
  next.setDate(day.getDate() + 1);
  const range = { start: day.getTime() / 1000, end: next.getTime() / 1000 };
  const fromFeeds = await invokeJarwin<CalendarEvent[] | null>("feed_events", range);
  if (fromFeeds.ok && fromFeeds.value === null) {
    return scheduleFrom(await invokeJarwin<CalendarEvent[]>("calendar_events", range), day, offset);
  }
  return scheduleFrom(
    fromFeeds.ok ? { ok: true, value: fromFeeds.value ?? [] } : fromFeeds,
    day,
    offset,
  );
}

const readers = new Map<number, () => Promise<ScheduleRead>>();

/** One read function per day offset, the same each time, as `usePolled` needs. */
export function scheduleReader(offset: number): () => Promise<ScheduleRead> {
  let read = readers.get(offset);
  if (!read) {
    read = () => readDay(offset);
    readers.set(offset, read);
  }
  return read;
}

/** Asks macOS to pull its calendar accounts now; Jarwin answers once that is done. */
export function syncCalendars() {
  return invokeJarwin<null>("calendar_sync");
}
