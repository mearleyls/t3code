import { describe, expect, it } from "vite-plus/test";

import { oneAtATime } from "./vault";

/** A task that records when it starts and settles when `finish` or `fail` is called. */
function task(name: string, started: string[]) {
  let finish = () => {};
  let fail = () => {};
  const run = () => {
    started.push(name);
    return new Promise<string>((resolve, reject) => {
      finish = () => resolve(name);
      fail = () => reject(new Error(name));
    });
  };
  return { run, finish: () => finish(), fail: () => fail() };
}

/** Lets queued promise callbacks run. */
async function flush() {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
}

describe("oneAtATime", () => {
  it("starts a task only after the one queued before it has finished", async () => {
    const queue = oneAtATime();
    const started: string[] = [];
    const first = task("first", started);
    const second = task("second", started);

    const firstDone = queue(first.run);
    const secondDone = queue(second.run);
    await flush();
    expect(started).toEqual(["first"]);

    first.finish();
    await expect(firstDone).resolves.toBe("first");
    await flush();
    expect(started).toEqual(["first", "second"]);

    second.finish();
    await expect(secondDone).resolves.toBe("second");
  });

  it("still runs the next task when the one before it failed", async () => {
    const queue = oneAtATime();
    const started: string[] = [];
    const first = task("first", started);
    const second = task("second", started);

    const firstDone = queue(first.run);
    const secondDone = queue(second.run);
    await flush();
    first.fail();
    await expect(firstDone).rejects.toThrow("first");
    await flush();
    expect(started).toEqual(["first", "second"]);

    second.finish();
    await expect(secondDone).resolves.toBe("second");
  });
});
