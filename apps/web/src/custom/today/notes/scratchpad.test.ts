import { describe, expect, it } from "vite-plus/test";

import {
  EMPTY_PAD,
  type Pad,
  type PadEvent,
  type PadStorage,
  UNSAVED_KEY,
  forgetUnsaved,
  keepUnsaved,
  padAfter,
  padStatus,
  unsavedAfterRead,
} from "./scratchpad";

const run = (events: ReadonlyArray<PadEvent>, from: Pad = EMPTY_PAD) =>
  events.reduce(padAfter, from);
const failed = (message: string, unreachable = false): PadEvent => ({
  kind: "failed",
  message,
  unreachable,
});

describe("padAfter", () => {
  it("shows the saved text once read, and unlocks the box", () => {
    const pad = run([{ kind: "read", text: "remember the milk" }]);
    expect(pad).toEqual({ text: "remember the milk", loaded: true, unsaved: false, error: null });
    expect(padStatus(pad)).toBe("Saved");
  });

  it("keeps the box locked when the first read fails, so typing cannot overwrite the file", () => {
    const pad = run([failed("Jarwin is not running.", true)]);
    expect(pad.loaded).toBe(false);
    expect(pad.error).toEqual({ message: "Jarwin is not running.", unreachable: true });
  });

  it("marks typing unsaved until the save of that same text succeeds", () => {
    const typed = run([
      { kind: "read", text: "milk" },
      { kind: "typed", text: "milk and eggs" },
    ]);
    expect(padStatus(typed)).toBe("…");
    expect(padAfter(typed, { kind: "saved", text: "milk and eggs" }).unsaved).toBe(false);
  });

  it("keeps text typed while a save was on its way unsaved", () => {
    const pad = run([
      { kind: "read", text: "" },
      { kind: "typed", text: "milk" },
      { kind: "typed", text: "milk and" },
      { kind: "saved", text: "milk" },
    ]);
    expect(pad).toMatchObject({ text: "milk and", unsaved: true });
  });

  it("never replaces typing a save could not store, even when a reload reads the old text", () => {
    const pad = run([
      { kind: "read", text: "milk" },
      { kind: "typed", text: "milk and eggs" },
      failed("disk full"),
      { kind: "read", text: "milk" },
    ]);
    expect(pad).toMatchObject({ text: "milk and eggs", unsaved: true });
    expect(pad.error?.message).toBe("disk full");
    expect(padStatus(pad)).toBe("");
  });

  it("clears the error once the retried save goes through", () => {
    const pad = run([
      { kind: "read", text: "milk" },
      { kind: "typed", text: "milk and eggs" },
      failed("disk full"),
      { kind: "saved", text: "milk and eggs" },
    ]);
    expect(pad).toMatchObject({ unsaved: false, error: null });
  });
});

/** A `localStorage` stand-in backed by a map. */
function memoryStorage(): PadStorage & { readonly items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => void items.set(key, value),
    removeItem: (key) => void items.delete(key),
  };
}

describe("the unsaved typing kept in storage", () => {
  it("is kept until a save of that same text lands", () => {
    const storage = memoryStorage();
    keepUnsaved("milk and eggs", storage);
    forgetUnsaved("milk", storage);
    expect(storage.items.get(UNSAVED_KEY)).toBe("milk and eggs");
    forgetUnsaved("milk and eggs", storage);
    expect(storage.items.has(UNSAVED_KEY)).toBe(false);
  });

  it("comes back after a read that does not hold it, as after the card went away unsaved", () => {
    const storage = memoryStorage();
    keepUnsaved("milk and eggs", storage);
    expect(unsavedAfterRead("milk", storage)).toBe("milk and eggs");
    expect(storage.items.get(UNSAVED_KEY)).toBe("milk and eggs");
  });

  it("is forgotten when the read already holds it", () => {
    const storage = memoryStorage();
    keepUnsaved("milk and eggs", storage);
    expect(unsavedAfterRead("milk and eggs", storage)).toBeNull();
    expect(storage.items.has(UNSAVED_KEY)).toBe(false);
  });

  it("is nothing when no typing was kept", () => {
    expect(unsavedAfterRead("milk", memoryStorage())).toBeNull();
  });
});
