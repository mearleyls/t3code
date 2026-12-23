import { isWebUrl } from "@t3tools/shared/url";

/**
 * One piece of a line of vault Markdown, as a card shows it. `at` is where the piece starts in
 * its line, so pieces have stable keys.
 */
export type InlinePart =
  | { readonly kind: "text"; readonly at: number; readonly text: string }
  | { readonly kind: "bold"; readonly at: number; readonly parts: ReadonlyArray<InlinePart> }
  | { readonly kind: "code"; readonly at: number; readonly text: string }
  | { readonly kind: "struck"; readonly at: number; readonly text: string }
  | { readonly kind: "link"; readonly at: number; readonly text: string; readonly url: string };

/** Bold, code, strikethrough, wikilinks, Markdown links and bare web addresses, as Jarwin's `Inline` finds them. */
const TOKEN =
  /(\*\*.+?\*\*|`[^`]+`|~~.+?~~|\[\[[^\]]+\]\]|\[[^\]]+\]\([^)\s]+\)|https?:\/\/[^\s<>()]+[^\s<>().,;:!?'"])/;

/** A wikilink's visible text: its alias, or its note's name without folders or heading. */
function wikiText(inner: string): string {
  const [target = "", alias] = inner.split("|");
  if (alias) return alias;
  const name = target.split("/").pop() ?? target;
  return name.split("#")[0] ?? name;
}

function partOf(token: string, at: number): InlinePart {
  if (token.startsWith("**") && token.endsWith("**") && token.length > 4) {
    return { kind: "bold", at, parts: inlineParts(token.slice(2, -2)) };
  }
  if (token.startsWith("`") && token.endsWith("`") && token.length > 2) {
    return { kind: "code", at, text: token.slice(1, -1) };
  }
  if (token.startsWith("~~") && token.endsWith("~~") && token.length > 4) {
    return { kind: "struck", at, text: token.slice(2, -2) };
  }
  if (token.startsWith("[[") && token.endsWith("]]")) {
    return { kind: "text", at, text: wikiText(token.slice(2, -2)) };
  }
  if (isWebUrl(token)) return { kind: "link", at, text: token, url: token };
  const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(token);
  if (link) {
    const [, text = "", url = ""] = link;
    return isWebUrl(url) ? { kind: "link", at, text, url } : { kind: "text", at, text };
  }
  return { kind: "text", at, text: token };
}

/**
 * A line of vault Markdown as pieces to show: web links become links, wikilinks keep only their
 * text (the desktop app opens no `obsidian://` link), and emphasis and code keep their marks'
 * meaning.
 */
export function inlineParts(line: string): InlinePart[] {
  const parts: InlinePart[] = [];
  let at = 0;
  for (const [i, piece] of line.split(TOKEN).entries()) {
    if (piece) parts.push(i % 2 === 1 ? partOf(piece, at) : { kind: "text", at, text: piece });
    at += piece.length;
  }
  return parts;
}
