// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { isWebUrl } from "@t3tools/shared/url";
import { readLocalApi } from "~/localApi";

export type OpenResult = { readonly ok: true } | { readonly ok: false; readonly error: string };

/**
 * Opens an http(s) link in the system browser. The desktop app opens nothing else, so app
 * schemes such as `slack://` are refused here; use the service's https link instead. Never
 * throws: a failure comes back as the result's `error`, for the card to show.
 */
export async function openExternal(url: string): Promise<OpenResult> {
  if (!isWebUrl(url)) return { ok: false, error: `Only http and https links open: ${url}` };
  const api = readLocalApi();
  if (!api) return { ok: false, error: "Links cannot be opened here." };
  try {
    await api.shell.openExternal(url);
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Unable to open link.",
    };
  }
}

/** Opens an http(s) link and passes a failure's message to `onError`, for the card to show. */
export function openIn(url: string, onError: (message: string) => void): void {
  void openExternal(url).then((result) => {
    if (!result.ok) onError(result.error);
  });
}
