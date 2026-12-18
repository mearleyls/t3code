// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import type { ScopedThreadRef } from "@t3tools/contracts";

import { cn } from "~/lib/utils";
import { useQuietThreadShell } from "~/state/entities";
import { useEnvironmentQuery } from "~/state/query";
import { vcsEnvironment } from "~/state/vcs";

const TICKET_KEY_PATTERN = /[A-Z][A-Z0-9]+-\d+/;

function formatTokens(tokens: number): string {
  if (tokens < 1000) return String(tokens);
  return `${Math.round(tokens / 1000)}k`;
}

function lastPathSegment(path: string): string {
  const segments = path.split(/[\\/]/).filter((segment) => segment.length > 0);
  return segments.at(-1) ?? path;
}

function Separator() {
  return (
    <span aria-hidden="true" className="text-muted-foreground/50">
      ·
    </span>
  );
}

export function GlanceStrip({
  threadRef,
  gitCwd,
  usedTokens,
}: {
  threadRef: ScopedThreadRef | null;
  gitCwd: string | null;
  usedTokens: number | null;
}) {
  const shell = useQuietThreadShell(threadRef);
  const { data: status } = useEnvironmentQuery(
    threadRef !== null && gitCwd !== null
      ? vcsEnvironment.status({ environmentId: threadRef.environmentId, input: { cwd: gitCwd } })
      : null,
  );

  if (threadRef === null || gitCwd === null) return null;

  const branch = status?.refName ?? shell?.branch ?? null;
  const ticket = branch?.toUpperCase().match(TICKET_KEY_PATTERN)?.[0] ?? null;
  const uncommitted = status?.hasWorkingTreeChanges
    ? (status.workingTree.fileCount ?? status.workingTree.files.length)
    : 0;
  const subagents = shell?.runningSubagentCount ?? 0;
  const onFeatureBranch = status?.isRepo === true && branch !== null && !status.isDefaultRef;
  const pr = status?.pr ?? null;

  let pushState: { label: string; className: string } | null = null;
  if (status && onFeatureBranch) {
    if (!status.hasUpstream) {
      pushState = { label: "not pushed", className: "text-muted-foreground" };
    } else if (status.aheadCount > 0) {
      pushState = { label: `↑${status.aheadCount} unpushed`, className: "text-warning" };
    } else {
      pushState = { label: "✓ pushed", className: "text-success" };
    }
  }

  let prClassName = "text-success";
  if (pr?.state === "merged") prClassName = "text-violet-600 dark:text-violet-300";
  else if (pr?.state === "closed") prClassName = "text-destructive";
  else if (pr?.isDraft) prClassName = "text-muted-foreground";

  return (
    <div
      data-glance-strip="true"
      className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 px-2 font-mono text-xs text-muted-foreground"
    >
      <span className="text-foreground">{lastPathSegment(gitCwd)}</span>
      {branch ? (
        <>
          <Separator />
          <span className="text-primary">{branch}</span>
        </>
      ) : null}
      {ticket ? (
        <>
          <Separator />
          <span className="text-foreground">{ticket}</span>
        </>
      ) : null}
      {uncommitted > 0 ? (
        <>
          <Separator />
          <span className="text-warning">{uncommitted} uncommitted</span>
        </>
      ) : null}
      {subagents > 0 ? (
        <>
          <Separator />
          <span className="text-info-foreground">
            {subagents} {subagents === 1 ? "subagent" : "subagents"}
          </span>
        </>
      ) : null}
      {pushState ? (
        <>
          <Separator />
          <span className={pushState.className}>{pushState.label}</span>
        </>
      ) : null}
      {onFeatureBranch ? (
        <>
          <Separator />
          {pr ? (
            <a
              href={pr.url}
              target="_blank"
              rel="noreferrer noopener"
              className={cn("underline-offset-2 hover:underline", prClassName)}
            >
              PR #{pr.number}
              {pr.isDraft && pr.state === "open" ? " draft" : ""}
              {pr.state === "open" ? "" : ` ${pr.state}`}
            </a>
          ) : (
            <span>no PR</span>
          )}
        </>
      ) : null}
      {usedTokens !== null && usedTokens > 0 ? (
        <>
          <Separator />
          <span>{formatTokens(usedTokens)} ctx</span>
        </>
      ) : null}
    </div>
  );
}
