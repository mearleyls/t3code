import { invokeJarwin } from "../../jarwinBridge";

/** Runs a Jarwin command that returns nothing: its error message, or `null` when it worked. */
export async function runJarwin(
  command: string,
  args: Record<string, unknown>,
): Promise<string | null> {
  const result = await invokeJarwin<unknown>(command, args);
  return result.ok ? null : result.error;
}

/** The apps a card may bring to the front; Jarwin refuses any other name. */
export type App = "Spotify" | "Activity Monitor";

export const openApp = (name: App) => runJarwin("open_app", { name });
