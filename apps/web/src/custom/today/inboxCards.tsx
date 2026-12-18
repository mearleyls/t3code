// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { CheckIcon } from "lucide-react";
import { type ReactNode, useState } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";

import {
  CardError,
  Empty,
  LoadingLines,
  ReadError,
  RowText,
  TodayCard,
  rowClick,
} from "../TodayCard";
import { usePolled } from "../usePolled";
import { ago } from "./ago";
import {
  type Email,
  type InboxState,
  archiveEmail,
  gmailUrl,
  readInbox,
  sender,
  subjectLine,
} from "./inbox/mail";
import {
  type Unread,
  type UnreadsState,
  kindLabel,
  markRead,
  readUnreads,
  slackDate,
  slackWebLink,
  unreadBadge,
  unreadKey,
} from "./inbox/slack";
import { openIn } from "./openExternal";

// Inbox cards: Gmail and Slack, each read through Jarwin's bridge every two minutes.

const REFRESH_MS = 120_000;
const INBOX_LOADING: InboxState = { kind: "loading" };
const UNREADS_LOADING: UnreadsState = { kind: "loading" };

/** A set with `key` added or taken out, for the rows hidden while a write runs. */
function withKey(set: ReadonlySet<string>, key: string, present: boolean): ReadonlySet<string> {
  const next = new Set(set);
  if (present) next.add(key);
  else next.delete(key);
  return next;
}

/** The body of a card whose read has not given it a list: loading, failed, or not connected. */
function NotReady({
  state,
  service,
}: {
  state: Exclude<InboxState | UnreadsState, { kind: "ready" }>;
  service: string;
}) {
  if (state.kind === "loading") return <LoadingLines />;
  if (state.kind === "disconnected") return <Empty>Connect {service} in Jarwin.</Empty>;
  return <ReadError message={state.message} unreachable={state.unreachable} />;
}

function Meta({ children }: { children: ReactNode }) {
  return (
    <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">{children}</span>
  );
}

/** The Gmail inbox. Ticking an email archives it; clicking the row opens it in Gmail. */
export function MailCard() {
  const { value: state, reload } = usePolled(readInbox, INBOX_LOADING, REFRESH_MS);
  /** Threads being archived, hidden until a read after the archive no longer lists them. */
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState("");

  const archive = (email: Email) => {
    setError("");
    setGone((set) => withKey(set, email.id, true));
    void archiveEmail(email.id).then(async (result) => {
      // Once a read after the archive is in, the thread is gone from it; keeping it hidden longer
      // would hide it when a reply brings it back to the inbox.
      if (result.ok) await reload();
      else setError(result.error);
      setGone((set) => withKey(set, email.id, false));
    });
  };

  const shown = state.kind === "ready" ? state.mail.filter((email) => !gone.has(email.id)) : [];
  return (
    <TodayCard
      id="mail"
      title="Email"
      note={state.kind === "ready" ? state.email : "Gmail inbox"}
      count={state.kind === "ready" ? shown.length : undefined}
      onReload={reload}
    >
      {error ? <CardError className="mt-0 mb-3">{error}</CardError> : null}
      {state.kind !== "ready" ? (
        <NotReady state={state} service="Gmail" />
      ) : shown.length === 0 ? (
        <Empty>Inbox zero.</Empty>
      ) : (
        <ul className="divide-y divide-border/50">
          {shown.map((email) => {
            const subject = subjectLine(email);
            const openRow = () => openIn(gmailUrl(state.email, email.id), setError);
            return (
              <li
                key={email.id}
                {...rowClick(openRow)}
                className="flex cursor-pointer gap-3 rounded-sm py-2 first:pt-0 last:pb-0 hover:bg-accent/40"
              >
                <SharedTooltipTrigger
                  label="Done: archive it"
                  render={
                    <Checkbox
                      className="mt-0.5"
                      aria-label={`Archive "${subject}"`}
                      checked={false}
                      onCheckedChange={() => archive(email)}
                    />
                  }
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span
                    data-unread={email.unread}
                    className="text-foreground data-[unread=true]:font-semibold"
                  >
                    <RowText action={openRow}>{subject}</RowText>
                  </span>
                  <Meta>
                    <span>{sender(email)}</span>
                    <span>{ago(new Date(email.date), state.at)}</span>
                  </Meta>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </TodayCard>
  );
}

/** Unread DMs, group DMs and channels, newest first, each with a summary and a mark-read button. */
export function SlackCard() {
  const { value: state, reload } = usePolled(readUnreads, UNREADS_LOADING, REFRESH_MS);
  /** Conversations being marked read, or marked but not yet gone from a fresh read. */
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());
  const [error, setError] = useState("");

  const read = (unread: Unread) => {
    const key = unreadKey(unread);
    setError("");
    setGone((set) => withKey(set, key, true));
    void markRead(unread).then((result) => {
      if (result.ok) return reload();
      setGone((set) => withKey(set, key, false));
      setError(result.error);
    });
  };

  const shown =
    state.kind === "ready" ? state.unreads.filter((unread) => !gone.has(unreadKey(unread))) : [];
  return (
    <TodayCard
      id="slack"
      title="Slack"
      note="Unread DMs and channels, newest first"
      count={state.kind === "ready" ? shown.length : undefined}
      onReload={reload}
    >
      {error ? <CardError className="mt-0 mb-3">{error}</CardError> : null}
      {state.kind !== "ready" ? (
        <NotReady state={state} service="Slack" />
      ) : shown.length === 0 ? (
        <Empty>All caught up.</Empty>
      ) : (
        <ul className="divide-y divide-border/50">
          {shown.map((unread) => {
            const openRow = () => {
              const url = slackWebLink(unread.link);
              if (url === null) setError("This conversation has no link to open.");
              else openIn(url, setError);
            };
            return (
              <li
                key={unread.id}
                {...rowClick(openRow)}
                className="flex cursor-pointer items-start gap-3 rounded-sm py-2 first:pt-0 last:pb-0 hover:bg-accent/40"
              >
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-1.5 font-semibold text-foreground">
                    <RowText action={openRow}>{unread.name}</RowText>
                    <Badge size="sm" aria-label={`${unread.unread} unread`}>
                      {unreadBadge(unread.unread)}
                    </Badge>
                  </span>
                  <span className="text-foreground">{unread.summary ?? unread.preview}</span>
                  <Meta>
                    <span>{kindLabel(unread.kind)}</span>
                    <span>{ago(slackDate(unread.latest), state.at)}</span>
                    {unread.summary === null ? <span>summary coming</span> : null}
                  </Meta>
                </span>
                <SharedTooltipTrigger
                  label="Mark as read"
                  render={
                    <Button
                      size="icon-xs"
                      variant="outline"
                      aria-label={`Mark ${unread.name} as read`}
                      onClick={() => read(unread)}
                    >
                      <CheckIcon aria-hidden />
                    </Button>
                  }
                />
              </li>
            );
          })}
        </ul>
      )}
    </TodayCard>
  );
}
