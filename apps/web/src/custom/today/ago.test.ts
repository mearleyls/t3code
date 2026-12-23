import { describe, expect, it } from "vite-plus/test";

import { ago } from "./ago";

const now = new Date("2026-12-18T12:00:00Z");
const before = (seconds: number) => new Date(now.getTime() - seconds * 1000);

describe("ago", () => {
  it("says just now under a minute, and for a time a skewed clock puts ahead", () => {
    expect(ago(before(59), now)).toBe("just now");
    expect(ago(before(-30), now)).toBe("just now");
  });

  it("rounds down to whole minutes, hours and days at each boundary", () => {
    expect(ago(before(60), now)).toBe("1m ago");
    expect(ago(before(3599), now)).toBe("59m ago");
    expect(ago(before(3600), now)).toBe("1h ago");
    expect(ago(before(86399), now)).toBe("23h ago");
    expect(ago(before(86400), now)).toBe("1d ago");
    expect(ago(before(3 * 86400 + 5), now)).toBe("3d ago");
  });
});
