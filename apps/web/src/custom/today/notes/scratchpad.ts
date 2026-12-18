// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
/** How long typing has to pause before the scratchpad is saved. */
export const SAVE_AFTER_MS = 600;

/** The scratchpad as the card shows it. */
export interface Pad {
  /** What the text box holds. */
  readonly text: string;
  /** Whether a read has succeeded yet; until one has, the box stays locked, so typing cannot overwrite text it never saw. */
  readonly loaded: boolean;
  /** Whether `text` holds typing that no save has stored yet. A read never replaces such text. */
  readonly unsaved: boolean;
  /** The last failed read or save, cleared by the next one that succeeds and by typing. */
  readonly error: { readonly message: string; readonly unreachable: boolean } | null;
}

export const EMPTY_PAD: Pad = { text: "", loaded: false, unsaved: false, error: null };

export type PadEvent =
  | { readonly kind: "typed"; readonly text: string }
  | { readonly kind: "saved"; readonly text: string }
  | { readonly kind: "read"; readonly text: string }
  | { readonly kind: "failed"; readonly message: string; readonly unreachable: boolean };

/** The scratchpad after `event`. */
export function padAfter(pad: Pad, event: PadEvent): Pad {
  switch (event.kind) {
    case "typed":
      return { ...pad, text: event.text, unsaved: true, error: null };
    case "saved":
      // Text typed while the save was on its way is still unsaved.
      return pad.text === event.text ? { ...pad, unsaved: false, error: null } : pad;
    case "read":
      return pad.unsaved
        ? { ...pad, loaded: true }
        : { text: event.text, loaded: true, unsaved: false, error: null };
    case "failed":
      return { ...pad, error: { message: event.message, unreachable: event.unreachable } };
  }
}

/** The word beside the card's title: "…" while typing waits to be saved, "Saved" once it is. */
export function padStatus(pad: Pad): string {
  if (!pad.loaded || pad.error) return "";
  return pad.unsaved ? "…" : "Saved";
}

/** Typing that no save has stored yet, kept so it outlives the card and the page. */
export const UNSAVED_KEY = "custom-today-scratchpad-unsaved";

/** The part of `localStorage` the scratchpad uses, so tests can pass their own. */
export type PadStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function browserStorage(): PadStorage | null {
  return typeof localStorage === "undefined" ? null : localStorage;
}

/** Keeps `text` as the typing not yet saved. */
export function keepUnsaved(text: string, storage = browserStorage()): void {
  try {
    storage?.setItem(UNSAVED_KEY, text);
  } catch {
    // Storage is full or blocked: the text is still in the box and still pending.
  }
}

/** Forgets the kept typing once a save of that same text has landed. */
export function forgetUnsaved(saved: string, storage = browserStorage()): void {
  try {
    if (storage?.getItem(UNSAVED_KEY) === saved) storage.removeItem(UNSAVED_KEY);
  } catch {
    // Blocked storage keeps nothing to forget.
  }
}

/**
 * The kept typing to put back in the box after a read of `read`, or null when there is none or
 * it is what Jarwin already holds (then it is forgotten).
 */
export function unsavedAfterRead(read: string, storage = browserStorage()): string | null {
  try {
    const kept = storage?.getItem(UNSAVED_KEY) ?? null;
    if (kept === null || kept !== read) return kept;
    storage?.removeItem(UNSAVED_KEY);
    return null;
  } catch {
    return null;
  }
}
