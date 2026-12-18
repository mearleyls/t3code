import { describe, expect, it } from "vite-plus/test";

import { addSample, gb, numberedCores, percent, pushSample, sparkPoints } from "./system";

const GB = 1024 ** 3;

describe("system helpers", () => {
  it("keeps only the newest samples", () => {
    expect(pushSample([1, 2, 3], 4, 3)).toEqual([2, 3, 4]);
    expect(pushSample([], 9)).toEqual([9]);
  });

  it("formats bytes as Activity Monitor's gigabytes", () => {
    expect(gb(32 * GB)).toBe("32.0 GB");
    expect(gb(1.5 * GB)).toBe("1.5 GB");
  });

  it("is 0% of nothing", () => {
    expect(percent(5, 0)).toBe(0);
    expect(percent(1, 4)).toBe(25);
  });

  it("adds a sample's CPU and memory percentages to the history", () => {
    const stats = {
      cpu: 40,
      cores: [40],
      memoryUsed: 8 * GB,
      memoryTotal: 32 * GB,
      swapUsed: 0,
      swapTotal: 0,
    };
    expect(addSample({ cpu: [10], memory: [50] }, stats)).toEqual({
      cpu: [10, 40],
      memory: [50, 25],
    });
  });

  it("numbers the cores from 1", () => {
    expect(numberedCores([12, 80])).toEqual([
      { number: 1, load: 12 },
      { number: 2, load: 80 },
    ]);
  });
});

describe("sparkPoints", () => {
  it("draws nothing until there are two samples", () => {
    expect(sparkPoints([50], 60)).toBeNull();
  });

  it("puts the newest sample at the right edge, clamped to 0 to 100", () => {
    expect(sparkPoints([0, 150], 3)).toEqual({
      line: "50.00,32.00 100.00,0.00",
      area: "50.00,32 50.00,32.00 100.00,0.00 100,32",
    });
  });
});
