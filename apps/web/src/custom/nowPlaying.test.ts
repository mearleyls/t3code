import { describe, expect, it } from "vite-plus/test";

import { parseNowPlaying } from "./nowPlaying";

describe("parseNowPlaying", () => {
  it("reads a playing track and how far in it is", () => {
    expect(parseNowPlaying("playing\tNightcall\tKavinsky\t64.5\t258000")).toEqual({
      kind: "track",
      playing: true,
      name: "Nightcall",
      artist: "Kavinsky",
      progress: 0.25,
    });
  });

  it("reads a paused track", () => {
    expect(parseNowPlaying("paused\tA\tB\t0\t1000")).toMatchObject({
      kind: "track",
      playing: false,
    });
  });

  it("keeps progress between 0 and 1 and falls back to 0 on a bad number", () => {
    expect(parseNowPlaying("playing\tA\tB\t500\t1000")).toMatchObject({ progress: 1 });
    expect(parseNowPlaying("playing\tA\tB\tx\t0")).toMatchObject({ progress: 0 });
  });

  it("reads closed, stopped and an unexpected line", () => {
    expect(parseNowPlaying("closed")).toEqual({ kind: "closed" });
    expect(parseNowPlaying("stopped")).toEqual({ kind: "stopped" });
    expect(parseNowPlaying("")).toEqual({ kind: "stopped" });
  });
});
