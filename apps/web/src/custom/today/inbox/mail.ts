import { type JarwinResult, invokeJarwin } from "../../jarwinBridge";

/** One inbox thread from Gmail, as Jarwin's `gmail_inbox` returns it. */
export interface Email {
  /** The thread's id: what is archived and opened. */
  readonly id: string;
  readonly fromName: string;
  readonly fromEmail: string;
  readonly subject: string;
  /** The latest message's time, ISO 8601 in UTC. */
  readonly date: string;
  readonly unread: boolean;
}

export interface GmailStatus {
  /** An OAuth client has been saved in Jarwin. */
  readonly hasClient: boolean;
  /** The signed-in address, once Gmail is connected. */
  readonly email: string | null;
}

export type InboxState =
  | { readonly kind: "loading" }
  | { readonly kind: "error"; readonly message: string; readonly unreachable: boolean }
  /** Jarwin answered, but no Gmail account is signed in there. */
  | { readonly kind: "disconnected" }
  | {
      readonly kind: "ready";
      readonly email: string;
      readonly mail: ReadonlyArray<Email>;
      /** When the inbox was read: the "now" its rows' ages are counted from. */
      readonly at: Date;
    };

export const newestFirst = (emails: ReadonlyArray<Email>): Email[] =>
  [...emails].sort((a, b) => b.date.localeCompare(a.date));

/**
 * The card's state from Jarwin's two reads: the connection status, then the inbox, which is only
 * read once the status names an account (`null` until then).
 */
export function inboxState(
  status: JarwinResult<GmailStatus>,
  inbox: JarwinResult<Email[]> | null,
  at: Date,
): InboxState {
  if (!status.ok) return { kind: "error", message: status.error, unreachable: status.unreachable };
  if (!status.value.email) return { kind: "disconnected" };
  if (inbox === null) return { kind: "loading" };
  if (!inbox.ok) return { kind: "error", message: inbox.error, unreachable: inbox.unreachable };
  return { kind: "ready", email: status.value.email, mail: newestFirst(inbox.value), at };
}

/** The Gmail inbox through the Jarwin bridge, newest first. */
export async function readInbox(): Promise<InboxState> {
  const status = await invokeJarwin<GmailStatus>("gmail_status");
  if (!status.ok || !status.value.email) return inboxState(status, null, new Date());
  const inbox = await invokeJarwin<Email[]>("gmail_inbox");
  return inboxState(status, inbox, new Date());
}

/** Takes a thread out of the inbox, as Gmail's Archive button does. */
export const archiveEmail = (id: string) => invokeJarwin<null>("gmail_archive", { id });

/** The thread in Gmail on the web, in the connected account, wherever it is filed. */
export const gmailUrl = (account: string, id: string) =>
  `https://mail.google.com/mail/?authuser=${encodeURIComponent(account)}#all/${id}`;

/** The sender as a person reads it: their name, or their address when there is none. */
export const sender = (email: Email) => email.fromName || email.fromEmail || "Unknown sender";

export const subjectLine = (email: Email) => email.subject || "(no subject)";
