import { describe, expect, it } from "vite-plus/test";

import { EDGE, MAX_SPEED, edgeSpeed } from "./autoscroll";

const box = { top: 100, bottom: 600, left: 0, right: 300 };

describe("edgeSpeed", () => {
  it("does nothing in the middle or beside the box", () => {
    expect(edgeSpeed(box, 150, 350)).toBe(0);
    expect(edgeSpeed(box, 400, 105)).toBe(0);
  });

  it("scrolls up near the top, faster the closer, at full speed at or above the edge", () => {
    expect(edgeSpeed(box, 150, box.top + EDGE - 1)).toBeLessThan(0);
    expect(Math.abs(edgeSpeed(box, 150, box.top + 10))).toBeGreaterThan(
      Math.abs(edgeSpeed(box, 150, box.top + 40)),
    );
    expect(edgeSpeed(box, 150, box.top)).toBe(-MAX_SPEED);
    expect(edgeSpeed(box, 150, box.top - 30)).toBe(-MAX_SPEED);
    expect(edgeSpeed(box, 150, box.top - EDGE - 1)).toBe(0);
  });

  it("scrolls down near the bottom", () => {
    expect(edgeSpeed(box, 150, box.bottom - 5)).toBeGreaterThan(0);
    expect(edgeSpeed(box, 150, box.bottom + 20)).toBe(MAX_SPEED);
  });
});
