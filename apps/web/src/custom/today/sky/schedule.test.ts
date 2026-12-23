import { describe, expect, it } from "vite-plus/test";

import {
  type CalendarEvent,
  byStart,
  calendarDayPage,
  dayAt,
  hoursInto,
  notOver,
  scheduleFrom,
  timeLabel,
  toSchedule,
  uniqueKeys,
} from "./schedule";

describe("toSchedule", () => {
  const day = new Date(2026, 10, 10);
  const secs = (h: number) => day.getTime() / 1000 + h * 3600;
  const cal = (title: string, calendar: string, s: number, e: number, allDay = false) =>
    ({ title, calendar, start: secs(s), end: secs(e), allDay }) satisfies CalendarEvent;

  it("converts epoch seconds to hours into the day, clamped to 0–24", () => {
    expect(hoursInto(secs(13.5), day)).toBe(13.5);
    expect(hoursInto(secs(-2), day)).toBe(0);
    expect(hoursInto(secs(30), day)).toBe(24);
  });

  it("separates all-day events and colors each calendar consistently", () => {
    const r = toSchedule(
      [
        cal("Standup", "Work", 9, 9.5),
        cal("Holiday", "Home", 0, 24, true),
        cal("Review", "Work", 14, 15),
        cal("Gym", "Home", 18, 19),
      ],
      day,
    );
    expect(r.allDay.map((e) => e.title)).toEqual(["Holiday"]);
    expect(r.timed.map((e) => e.title)).toEqual(["Standup", "Review", "Gym"]);
    const [standup, review] = r.timed;
    expect(review!.color).toBe(standup!.color);
  });

  it("keeps a calendar's color the same whatever else is on the day", () => {
    const one = toSchedule([cal("a", "Work", 9, 10)], day);
    const two = toSchedule([cal("b", "Home", 8, 9), cal("a", "Work", 9, 10)], day);
    expect(two.timed[1]!.color).toBe(one.timed[0]!.color);
  });

  it("gives each event a key of its own, even the same meeting from two calendars or feeds", () => {
    const r = toSchedule(
      [
        cal("Holiday", "Home", 0, 24, true),
        cal("Holiday", "Home", 0, 24, true),
        cal("Standup", "Work", 9, 9.5),
        cal("Standup", "Team", 9, 9.5),
        cal("Standup", "Work", 9, 9.5),
      ],
      day,
    );
    const allDay = r.allDay.map((e) => e.key);
    const timed = r.timed.map((e) => e.key);
    expect(new Set(allDay).size).toBe(2);
    expect(new Set(timed).size).toBe(3);
  });

  it("uses wall-clock hours on daylight-saving days", () => {
    for (const [y, m, d] of [
      [2026, 10, 1],
      [2026, 2, 8],
    ] as const) {
      const dstDay = new Date(y, m, d);
      expect(hoursInto(new Date(y, m, d, 9, 0).getTime() / 1000, dstDay)).toBe(9);
      expect(hoursInto(new Date(y, m, d + 1, 0, 30).getTime() / 1000, dstDay)).toBe(24);
    }
  });
});

describe("scheduleFrom", () => {
  const day = new Date(2026, 10, 10);

  it("tells calendar access being off apart from other errors", () => {
    expect(
      scheduleFrom({ ok: false, unreachable: false, error: "calendar-access-denied" }, day, 0),
    ).toEqual({ kind: "denied", offset: 0 });
    expect(
      scheduleFrom({ ok: false, unreachable: true, error: "Jarwin is not running." }, day, 1),
    ).toEqual({ kind: "error", offset: 1, message: "Jarwin is not running.", unreachable: true });
  });

  it("keeps the day offset the events were read for", () => {
    const read = scheduleFrom({ ok: true, value: [] }, day, -2);
    expect(read).toEqual({ kind: "ready", offset: -2, timed: [], allDay: [] });
  });
});

describe("timeLabel", () => {
  it("labels midnight as 12:00 AM and noon as 12:00 PM", () => {
    expect(timeLabel(24)).toBe("12:00 AM");
    expect(timeLabel(0)).toBe("12:00 AM");
    expect(timeLabel(12)).toBe("12:00 PM");
  });

  it("never shows 60 minutes", () => {
    expect(timeLabel(10 + 59.67 / 60)).toBe("11:00 AM");
    expect(timeLabel(13.5)).toBe("1:30 PM");
  });
});

describe("dayAt", () => {
  it("is local midnight a number of days away, across month ends", () => {
    const now = new Date(2026, 10, 30, 18, 45);
    expect(dayAt(0, now)).toEqual(new Date(2026, 10, 30));
    expect(dayAt(1, now)).toEqual(new Date(2026, 11, 1));
    expect(dayAt(-30, now)).toEqual(new Date(2026, 9, 31));
  });
});

describe("calendarDayPage", () => {
  it("opens Google Calendar's day view with a one-based month", () => {
    expect(calendarDayPage(new Date(2026, 0, 5))).toBe(
      "https://calendar.google.com/calendar/r/day/2026/1/5",
    );
  });
});

describe("notOver", () => {
  const ev = (title: string, start: number, end: number) => ({ title, start, end });

  it("drops events that have ended and keeps ones under way or still to come", () => {
    const day = [ev("Dr. Tsai", 9.75, 10.5), ev("Standup", 11, 11.5), ev("Design review", 15, 16)];
    expect(notOver(day, 11.25).map((e) => e.title)).toEqual(["Standup", "Design review"]);
    expect(notOver(day, 10.5).map((e) => e.title)).toEqual(["Standup", "Design review"]);
    expect(notOver(day, 8).map((e) => e.title)).toEqual(["Dr. Tsai", "Standup", "Design review"]);
    expect(notOver(day, 17)).toEqual([]);
  });
});

describe("byStart", () => {
  it("orders by start, then by end", () => {
    const sorted = byStart([
      { title: "late", start: 14, end: 15 },
      { title: "long", start: 9, end: 11 },
      { title: "short", start: 9, end: 9.5 },
    ]);
    expect(sorted.map((e) => e.title)).toEqual(["short", "long", "late"]);
  });
});

describe("uniqueKeys", () => {
  it("numbers the second and later copies of a key", () => {
    expect(uniqueKeys(["a", "b", "a", "a"])).toEqual(["a", "b", "a#2", "a#3"]);
  });
});
