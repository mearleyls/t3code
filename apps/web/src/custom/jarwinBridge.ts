// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
const BRIDGE_URL = "http://127.0.0.1:47821";

export type JarwinResult<T> =
  | { readonly ok: true; readonly value: T }
  /** `unreachable` is true when Jarwin is not running, false when the command itself failed. */
  | { readonly ok: false; readonly unreachable: boolean; readonly error: string };

/** Calls one of the commands Jarwin's loopback bridge exposes. Jarwin has to be running. */
export async function invokeJarwin<T>(
  command: string,
  args: Record<string, unknown> = {},
): Promise<JarwinResult<T>> {
  let response: Response;
  try {
    response = await fetch(`${BRIDGE_URL}/invoke/${command}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(args),
    });
  } catch {
    return { ok: false, unreachable: true, error: "Jarwin is not running." };
  }
  const payload = (await response.json().catch(() => null)) as {
    value?: T;
    error?: string;
  } | null;
  if (!response.ok || payload === null) {
    return {
      ok: false,
      unreachable: false,
      error: payload?.error ?? `Jarwin answered ${response.status}.`,
    };
  }
  return { ok: true, value: payload.value as T };
}
