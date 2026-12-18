// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { type JarwinResult, invokeJarwin } from "../../jarwinBridge";

/** A conversation with unread messages, as Jarwin's `slack_unreads` returns it. */
export interface Unread {
  readonly id: string;
  readonly kind: "dm" | "group" | "channel";
  /** `#channel`, a person's name, or the people in a group DM. */
  readonly name: string;
  readonly unread: number;
  /** The newest message's Slack timestamp: what marking read moves to. */
  readonly latest: string;
  /** The newest message, as plain text. */
  readonly preview: string;
  /** What the conversation is about, once Jarwin has had Claude summarize it. */
  readonly summary: string | null;
  /** Jarwin's `slack://channel?team=…&id=…` link to the conversation. */
  readonly link: string;
}

export interface SlackStatus {
  /** The workspace's name, once Slack is connected. */
  readonly team: string | null;
}

export type UnreadsState =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: string; readonly unreachable: boolean }
  /** Jarwin answered, but no Slack workspace is connected there. */
  | { readonly kind: "disconnected" }
  | {
      readonly kind: "ready";
      readonly unreads: ReadonlyArray<Unread>;
      /** When the list was read: the "now" its rows' ages are counted from. */
      readonly at: Date;
    };

export const newestFirst = (list: ReadonlyArray<Unread>): Unread[] =>
  [...list].sort((a, b) => Number(b.latest) - Number(a.latest));

/**
 * The card's state from Jarwin's two reads: the connection status, then the unread
 * conversations, which are only read once a workspace is connected (`null` until then).
 */
export function unreadsState(
  status: JarwinResult<SlackStatus>,
  unreads: JarwinResult<Unread[]> | null,
  at: Date,
): UnreadsState {
  if (!status.ok) return { kind: "error", message: status.error, unreachable: status.unreachable };
  if (!status.value.team) return { kind: "disconnected" };
  if (unreads === null) return { kind: "loading" };
  if (!unreads.ok) {
    return { kind: "error", message: unreads.error, unreachable: unreads.unreachable };
  }
  return { kind: "ready", unreads: newestFirst(unreads.value), at };
}

/** The unread DMs, group DMs and channels through the Jarwin bridge, newest first. */
export async function readUnreads(): Promise<UnreadsState> {
  const status = await invokeJarwin<SlackStatus>("slack_status");
  if (!status.ok || !status.value.team) return unreadsState(status, null, new Date());
  const unreads = await invokeJarwin<Unread[]>("slack_unreads");
  return unreadsState(status, unreads, new Date());
}

/** Marks a conversation read up to its newest message, as opening it in Slack would. */
export const markRead = (unread: Unread) =>
  invokeJarwin<null>("slack_mark_read", { id: unread.id, ts: unread.latest });

/**
 * One unread state of a conversation: a conversation marked read here stays hidden until a newer
 * message arrives in it.
 */
export const unreadKey = (unread: Unread) => `${unread.id}@${unread.latest}`;

/** A Slack timestamp (`1731500000.000100`) as a Date. */
export const slackDate = (ts: string) => new Date(Number(ts) * 1000);

/** The unread count as the badge shows it. */
export const unreadBadge = (count: number) => (count >= 10 ? "10+" : String(count));

export function kindLabel(kind: Unread["kind"]): string {
  if (kind === "dm") return "Direct message";
  if (kind === "group") return "Group DM";
  return "Channel";
}

/**
 * The https form of Jarwin's `slack://channel?team=T&id=C` link: Slack's app redirect, which
 * hands the conversation to the Slack app from the browser. The desktop shell opens only http
 * and https links. `null` for a link that names no conversation.
 */
export function slackWebLink(link: string): string | null {
  if (!URL.canParse(link)) return null;
  const url = new URL(link);
  if (url.protocol === "https:") return link;
  const id = url.searchParams.get("id");
  if (url.protocol !== "slack:" || url.hostname !== "channel" || !id) return null;
  const query = new URLSearchParams({ channel: id });
  const team = url.searchParams.get("team");
  if (team) query.set("team", team);
  return `https://slack.com/app_redirect?${query.toString()}`;
}
