import { describe, expect, it } from "vite-plus/test";

import { barPercent, size } from "./memory";

describe("size", () => {
  it("says MB under a gigabyte and GB above", () => {
    expect(size(640 * 2 ** 20)).toBe("640 MB");
    expect(size(1.44 * 2 ** 30)).toBe("1.4 GB");
  });
});

describe("barPercent", () => {
  const hog = (memory: number) => ({ key: "proc:x", name: "x", memory, processes: 1 });

  it("measures a row against the largest hog", () => {
    expect(barPercent(hog(250), 1000)).toBe(25);
  });

  it("stays a number when every hog reads zero", () => {
    expect(barPercent(hog(0), 0)).toBe(0);
  });
});
