import { invokeJarwin } from "../../jarwinBridge";
import { type Loaded, loadedFrom } from "../loaded";
import { runJarwin } from "./run";

/** Colima's state. Sizes are bytes; memory is inside the VM and zero while it is stopped. */
export interface ColimaStatus {
  readonly running: boolean;
  readonly memoryUsed: number;
  readonly memoryTotal: number;
  readonly diskOnMac: number;
}

export type ColimaAction = "start" | "stop" | "restart" | "purge";

/** Memory this full means the VM wants a restart. */
export const MEMORY_WARN = 0.9;
/** Colima taking this many bytes on the Mac means it wants a purge. */
export const DISK_WARN = 50 * 1024 ** 3;

/** What, if anything, the card should ask for. */
export function colimaWarnings(status: ColimaStatus): {
  readonly memory: boolean;
  readonly disk: boolean;
} {
  return {
    memory:
      status.running &&
      status.memoryTotal > 0 &&
      status.memoryUsed / status.memoryTotal >= MEMORY_WARN,
    disk: status.diskOnMac >= DISK_WARN,
  };
}

/** Stop and purge ask first; start and restart just go. */
export const needsConfirm = (action: ColimaAction) => action === "stop" || action === "purge";

export async function readColima(): Promise<Loaded<ColimaStatus>> {
  return loadedFrom(await invokeJarwin<ColimaStatus>("colima_status"));
}

export const runColima = (action: ColimaAction) => runJarwin("colima_action", { action });
