import { describe, expect, it } from "vite-plus/test";

import { refreshBus } from "./refreshBus";

describe("refreshBus", () => {
  it("calls every subscribed reload, and none once unsubscribed", async () => {
    const bus = refreshBus();
    const calls: string[] = [];
    const stopA = bus.subscribe(async () => calls.push("a"));
    bus.subscribe(async () => calls.push("b"));
    await bus.run();
    stopA();
    await bus.run();
    expect(calls).toEqual(["a", "b", "b"]);
  });

  it("waits for slow reloads and is not stopped by a failing one", async () => {
    const bus = refreshBus();
    let finish = () => {};
    bus.subscribe(() => Promise.reject(new Error("offline")));
    bus.subscribe(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    let settled = false;
    const running = bus.run().then(() => {
      settled = true;
    });
    for (let tick = 0; tick < 5; tick += 1) await Promise.resolve();
    expect(settled).toBe(false);
    finish();
    await running;
    expect(settled).toBe(true);
  });
});
