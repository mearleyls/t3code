import { describe, expect, it } from "vite-plus/test";

import { DISK_WARN, colimaWarnings } from "./colima";

const GB = 1024 ** 3;

describe("colimaWarnings", () => {
  it("asks for a restart once memory is 90% used, and a purge past 50 GB on the Mac", () => {
    expect(
      colimaWarnings({
        running: true,
        memoryUsed: 2 * GB,
        memoryTotal: 12 * GB,
        diskOnMac: 9 * GB,
      }),
    ).toEqual({ memory: false, disk: false });
    expect(
      colimaWarnings({
        running: true,
        memoryUsed: 11 * GB,
        memoryTotal: 12 * GB,
        diskOnMac: 9 * GB,
      }),
    ).toEqual({ memory: true, disk: false });
    expect(
      colimaWarnings({
        running: true,
        memoryUsed: 8 * GB,
        memoryTotal: 8 * GB,
        diskOnMac: DISK_WARN,
      }),
    ).toEqual({ memory: true, disk: true });
  });

  it("never asks about memory while stopped", () => {
    expect(
      colimaWarnings({ running: false, memoryUsed: 0, memoryTotal: 0, diskOnMac: 60 * GB }),
    ).toEqual({ memory: false, disk: true });
  });
});
