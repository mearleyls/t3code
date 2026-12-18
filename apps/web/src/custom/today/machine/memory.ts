import { invokeJarwin } from "../../jarwinBridge";
import { type Loaded, loadedFrom } from "../loaded";
import { runJarwin } from "./run";

/** An app (its helpers included) or a lone process, with the bytes of memory it uses. */
export interface Hog {
  /** The app bundle's path, or `proc:<name>` for a lone process. Quit and force quit take it. */
  readonly key: string;
  readonly name: string;
  readonly memory: number;
  readonly processes: number;
}

export const HOG_LIMIT = 12;

/** "1.4 GB" or "640 MB". */
export function size(bytes: number): string {
  const mb = bytes / 2 ** 20;
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${Math.round(mb)} MB`;
}

/** A row's bar width, as a percent of the largest hog's memory. */
export function barPercent(hog: Hog, largest: number): number {
  return (hog.memory / (largest || 1)) * 100;
}

/** What a row's tooltip names: the bundle path for an app, the process name for a lone process. */
export const hogDetail = (hog: Hog) => (hog.key.startsWith("proc:") ? hog.name : hog.key);

export async function readHogs(): Promise<Loaded<ReadonlyArray<Hog>>> {
  return loadedFrom(await invokeJarwin<Hog[]>("memory_hogs", { limit: HOG_LIMIT }));
}

export const quitApp = (key: string) => runJarwin("quit_app", { key });
export const forceQuitApp = (key: string) => runJarwin("force_quit_app", { key });
