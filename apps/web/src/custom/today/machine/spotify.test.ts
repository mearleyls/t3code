import { describe, expect, it } from "vite-plus/test";

import { mmss, parsePlayer, progressPercent } from "./spotify";

describe("parsePlayer", () => {
  it("reads a playing or paused track", () => {
    expect(parsePlayer("playing\tSong\tBand\t12.5\t200000\n")).toEqual({
      kind: "track",
      track: { state: "playing", name: "Song", artist: "Band", position: 12.5, duration: 200 },
    });
    expect(parsePlayer("paused\tSong\tBand\t0\t1000")).toMatchObject({
      kind: "track",
      track: { state: "paused" },
    });
  });

  it("accepts a comma as the decimal separator", () => {
    expect(parsePlayer("playing\tS\tB\t12,5\t1000")).toMatchObject({ track: { position: 12.5 } });
  });

  it("tells closed from stopped, and treats anything else as stopped", () => {
    expect(parsePlayer("closed\n")).toEqual({ kind: "closed" });
    expect(parsePlayer("stopped")).toEqual({ kind: "stopped" });
    expect(parsePlayer("playing\t\tB\t0\t0")).toEqual({ kind: "stopped" });
  });

  it("strips control and direction characters from names", () => {
    expect(parsePlayer("playing\t\u202eSong\u0007\tBand\t0\t0")).toMatchObject({
      track: { name: "Song" },
    });
  });
});

describe("mmss", () => {
  it("formats seconds as m:ss", () => {
    expect(mmss(0)).toBe("0:00");
    expect(mmss(65.9)).toBe("1:05");
    expect(mmss(-3)).toBe("0:00");
  });
});

describe("progressPercent", () => {
  const track = { state: "playing", name: "S", artist: "B" } as const;

  it("is the share of the track played, never past 100", () => {
    expect(progressPercent({ ...track, position: 50, duration: 200 })).toBe(25);
    expect(progressPercent({ ...track, position: 210, duration: 200 })).toBe(100);
  });

  it("is 0 for a track with no length", () => {
    expect(progressPercent({ ...track, position: 5, duration: 0 })).toBe(0);
  });
});
