import type { ScopedThreadRef } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";

import { cn } from "~/lib/utils";
import { useQuietThreadVisibleTurnItems } from "~/state/entities";
import { useEnvironmentQuery } from "~/state/query";
import { vcsEnvironment } from "~/state/vcs";

import { type DeckTab, useDeckStore } from "./deckStore";
import { GlanceStrip } from "./GlanceStrip";
import { NowPlayingStrip } from "./NowPlayingStrip";
import { SideDeck } from "./SideDeck";
import {
  buildActivityTree,
  buildFileEntries,
  currentTurnItems,
  summarizeActivity,
} from "./turnActivity";

function DeckToggle({ tab, label }: { tab: DeckTab; label: string }) {
  const active = useDeckStore((state) => state.open && state.tab === tab);
  const toggle = useDeckStore((state) => state.toggle);
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={() => toggle(tab)}
      className={cn(
        "rounded px-1.5 hover:text-foreground",
        active ? "bg-accent text-foreground" : undefined,
      )}
    >
      {label}
    </button>
  );
}

function TodayLink() {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => void navigate({ to: "/today" })}
      className="rounded px-1.5 hover:text-foreground"
    >
      today
    </button>
  );
}

/** The strips above the composer and the side deck they open. */
export function ComposerDeck({
  threadRef,
  gitCwd,
  usedTokens,
}: {
  threadRef: ScopedThreadRef | null;
  gitCwd: string | null;
  usedTokens: number | null;
}) {
  const rows = useQuietThreadVisibleTurnItems(threadRef);
  const { data: status } = useEnvironmentQuery(
    threadRef !== null && gitCwd !== null
      ? vcsEnvironment.status({ environmentId: threadRef.environmentId, input: { cwd: gitCwd } })
      : null,
  );

  const turnItems = currentTurnItems(rows);
  const summary = summarizeActivity(turnItems);
  const activity = buildActivityTree(turnItems);
  const worktreeRoot = status?.workingTree.rootPath ?? gitCwd;
  const uncommittedPaths =
    status === undefined || status === null || status.workingTree.filesOmitted === true
      ? null
      : status.workingTree.files;
  const files = buildFileEntries({
    rows,
    worktreeRoot,
    uncommittedPaths: uncommittedPaths?.map((file) => file.path) ?? null,
  });

  if (threadRef === null) return null;

  return (
    <>
      {/* Page-colored glass, like the composer's context strip, so the timeline scrolling behind
          the strips does not show through their text. It runs down to the card to close the gap. */}
      <div
        data-composer-deck-strips="true"
        className="surface-glass flex flex-col gap-1 rounded-t-xl pt-1.5 pb-1.5"
      >
        <GlanceStrip threadRef={threadRef} gitCwd={gitCwd} usedTokens={usedTokens} />
        <div
          data-mission-band="true"
          className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-2 font-mono text-xs text-muted-foreground"
        >
          <DeckToggle tab="mission" label="mission" />
          <DeckToggle tab="files" label={`files ${files.length}`} />
          <TodayLink />
          {summary.running > 0 ? (
            <>
              <span className="text-warning">◌ {summary.running} running</span>
              {summary.current ? (
                <span className="truncate text-foreground">{summary.current}</span>
              ) : null}
            </>
          ) : null}
          {summary.done > 0 ? <span className="text-success">✓ {summary.done}</span> : null}
          {summary.failed > 0 ? <span className="text-destructive">✗ {summary.failed}</span> : null}
        </div>
        <NowPlayingStrip />
      </div>
      <SideDeck activity={activity} files={files} />
    </>
  );
}
