import { describe, expect, it } from "vite-plus/test";

import { clockOptions, clockParts, untilNextMinute, zoneLabel } from "./clock";

describe("clockParts", () => {
  it("shows hours and minutes on a 12-hour clock", () => {
    expect(clockParts(new Date(2026, 10, 11, 9, 5))).toEqual({ time: "9:05", meridiem: "AM" });
    expect(clockParts(new Date(2026, 10, 11, 0, 0))).toEqual({ time: "12:00", meridiem: "AM" });
    expect(clockParts(new Date(2026, 10, 11, 12, 30))).toEqual({ time: "12:30", meridiem: "PM" });
    expect(clockParts(new Date(2026, 10, 11, 23, 59))).toEqual({ time: "11:59", meridiem: "PM" });
  });

  it("shows a 24-hour clock without a meridiem", () => {
    expect(clockParts(new Date(2026, 10, 11, 9, 5), { hour24: true })).toEqual({ time: "09:05" });
    expect(clockParts(new Date(2026, 10, 11, 23, 59), { hour24: true })).toEqual({
      time: "23:59",
    });
  });

  it("tells the time in another zone", () => {
    const noonUtc = new Date("2026-11-11T12:00:00Z");
    expect(clockParts(noonUtc, { timeZone: "America/Los_Angeles" })).toEqual({
      time: "4:00",
      meridiem: "AM",
    });
    expect(clockParts(noonUtc, { timeZone: "Asia/Tokyo", hour24: true })).toEqual({
      time: "21:00",
    });
    expect(zoneLabel(noonUtc, "America/Los_Angeles")).toBe("PST");
  });

  it("falls back to this Mac's zone for a zone it doesn't know", () => {
    const d = new Date(2026, 10, 11, 9, 5);
    expect(clockParts(d, { timeZone: "Not/AZone" })).toEqual({ time: "9:05", meridiem: "AM" });
    expect(zoneLabel(d, "Not/AZone")).toBe("Not/AZone");
  });
});

describe("untilNextMinute", () => {
  it("waits until just past the next minute boundary", () => {
    expect(untilNextMinute(new Date(2026, 10, 11, 9, 5, 0, 0))).toBe(60_050);
    expect(untilNextMinute(new Date(2026, 10, 11, 9, 5, 59, 900))).toBe(150);
  });
});

describe("clockOptions", () => {
  it("reads the zone and 24-hour choice from Jarwin's settings", () => {
    expect(
      clockOptions({ vault: "/v", clock: { timeZone: "Europe/London", hour24: true } }),
    ).toEqual({ timeZone: "Europe/London", hour24: true });
  });

  it("leaves out anything missing or of the wrong type", () => {
    expect(clockOptions({ vault: "/v" })).toEqual({});
    expect(clockOptions(null)).toEqual({});
    expect(clockOptions({ clock: "UTC" })).toEqual({});
    expect(clockOptions({ clock: { timeZone: 5, hour24: "yes" } })).toEqual({});
    expect(clockOptions({ clock: { timeZone: " ", hour24: false } })).toEqual({ hour24: false });
  });
});
