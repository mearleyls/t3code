import { describe, expect, it } from "vite-plus/test";

import { type ReadCount, UNREACHABLE_POLL_MS, nextPollMs, readLatest } from "./usePolled";

/** A read that resolves with `value` when its `finish` is called. */
function pending<T>(value: T) {
  let finish = () => {};
  const promise = new Promise<T>((resolve) => {
    finish = () => resolve(value);
  });
  return { read: () => promise, finish };
}

describe("readLatest", () => {
  it("drops a read that finishes after a later read was shown", async () => {
    const count: ReadCount = { started: 0, shown: 0 };
    const shown: string[] = [];
    const poll = pending("before the write");
    const reread = pending("after the write");

    const polling = readLatest(poll.read, count, (value) => shown.push(value));
    const rereading = readLatest(reread.read, count, (value) => shown.push(value));
    reread.finish();
    await rereading;
    poll.finish();
    await polling;

    expect(shown).toEqual(["after the write"]);
  });

  it("shows an earlier read that finishes first, then the later one", async () => {
    const count: ReadCount = { started: 0, shown: 0 };
    const shown: string[] = [];
    const poll = pending("first");
    const reread = pending("second");

    const polling = readLatest(poll.read, count, (value) => shown.push(value));
    const rereading = readLatest(reread.read, count, (value) => shown.push(value));
    poll.finish();
    await polling;
    reread.finish();
    await rereading;

    expect(shown).toEqual(["first", "second"]);
  });
});

describe("nextPollMs", () => {
  it("keeps the card's own rate after a read that reached Jarwin, or failed in Jarwin", () => {
    expect(nextPollMs({ kind: "ready", data: 1 }, 2000)).toBe(2000);
    expect(nextPollMs({ kind: "error", message: "boom", unreachable: false }, 2000)).toBe(2000);
    expect(nextPollMs(undefined, 2000)).toBe(2000);
  });

  it("slows to the unreachable rate while Jarwin cannot be reached", () => {
    const closed = { kind: "error", message: "Jarwin is not running.", unreachable: true };
    expect(nextPollMs(closed, 2000)).toBe(UNREACHABLE_POLL_MS);
  });

  it("never polls faster than the card's own rate", () => {
    const closed = { kind: "error", message: "Jarwin is not running.", unreachable: true };
    expect(nextPollMs(closed, 5 * 60_000)).toBe(5 * 60_000);
  });
});
