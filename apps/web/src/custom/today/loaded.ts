import type { JarwinResult } from "../jarwinBridge";

/** A card's data: still loading, the bridge's error, or the value it read. */
export type Loaded<T> =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: string; readonly unreachable: boolean }
  | { readonly kind: "ready"; readonly data: T };

export const LOADING: Loaded<never> = { kind: "loading" };

export function loadedFrom<T>(result: JarwinResult<T>): Loaded<T> {
  return result.ok
    ? { kind: "ready", data: result.value }
    : { kind: "error", message: result.error, unreachable: result.unreachable };
}
