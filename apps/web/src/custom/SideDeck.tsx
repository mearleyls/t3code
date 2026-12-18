// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { createPortal } from "react-dom";

import { cn } from "~/lib/utils";

import { type DeckTab, useDeckStore } from "./deckStore";
import { TodayPanel } from "./TodayPanel";
import type { ActivityNode, ActivityState, FileEntry, FileMark } from "./turnActivity";

const STATE_GLYPH: Record<ActivityState, { glyph: string; className: string }> = {
  running: { glyph: "◌", className: "text-warning" },
  done: { glyph: "✓", className: "text-success" },
  failed: { glyph: "✗", className: "text-destructive" },
  stopped: { glyph: "■", className: "text-muted-foreground" },
};

const FILE_GLYPH: Record<FileMark, { glyph: string; className: string }> = {
  edited: { glyph: "●", className: "text-warning" },
  committed: { glyph: "✓", className: "text-success" },
  read: { glyph: "○", className: "text-muted-foreground" },
  elsewhere: { glyph: "◆", className: "text-primary" },
};

const TABS: ReadonlyArray<{ id: DeckTab; label: string }> = [
  { id: "mission", label: "Mission" },
  { id: "files", label: "Files" },
  { id: "today", label: "Today" },
];

function ActivityRows({ nodes, depth }: { nodes: ReadonlyArray<ActivityNode>; depth: number }) {
  return (
    <>
      {nodes.map((node) => {
        const mark = STATE_GLYPH[node.state];
        return (
          <div key={node.id}>
            <div
              className="flex items-baseline gap-1.5 py-0.5"
              style={{ paddingLeft: `${depth * 14}px` }}
            >
              <span className={cn("shrink-0", mark.className)}>{mark.glyph}</span>
              <span className={cn("truncate", node.isSubagent ? "text-foreground" : undefined)}>
                {node.label}
              </span>
            </div>
            {node.children.length > 0 ? (
              <ActivityRows nodes={node.children} depth={depth + 1} />
            ) : null}
          </div>
        );
      })}
    </>
  );
}

function FileRows({ files }: { files: ReadonlyArray<FileEntry> }) {
  return (
    <>
      {files.map((file) => {
        const mark = FILE_GLYPH[file.mark];
        const slash = file.path.lastIndexOf("/");
        const folder = slash >= 0 ? file.path.slice(0, slash + 1) : "";
        const name = slash >= 0 ? file.path.slice(slash + 1) : file.path;
        return (
          <div key={file.path} className="flex items-baseline gap-1.5 py-0.5">
            <span className={cn("shrink-0", mark.className)}>{mark.glyph}</span>
            <span className="truncate">
              <span className="text-muted-foreground/70">{folder}</span>
              <span className={cn("text-foreground", file.active ? "font-bold" : undefined)}>
                {name}
                {file.active ? " …" : ""}
              </span>
            </span>
          </div>
        );
      })}
    </>
  );
}

export function SideDeck({
  activity,
  files,
}: {
  activity: ReadonlyArray<ActivityNode>;
  files: ReadonlyArray<FileEntry>;
}) {
  const open = useDeckStore((state) => state.open);
  const tab = useDeckStore((state) => state.tab);
  const toggle = useDeckStore((state) => state.toggle);
  const close = useDeckStore((state) => state.close);

  if (!open) return null;

  const empty =
    (tab === "mission" && activity.length === 0) || (tab === "files" && files.length === 0);

  return createPortal(
    <aside
      data-custom-deck={tab}
      className="fixed top-14 right-3 bottom-28 z-40 flex w-80 flex-col overflow-hidden rounded-xl border border-border bg-popover/95 font-mono text-xs text-muted-foreground shadow-xl backdrop-blur"
    >
      <header className="flex items-center gap-1 border-b border-border px-2 py-1.5">
        {TABS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-pressed={tab === entry.id}
            onClick={() => {
              if (tab !== entry.id) toggle(entry.id);
            }}
            className={cn(
              "rounded px-2 py-0.5",
              tab === entry.id ? "bg-accent text-foreground" : "hover:text-foreground",
            )}
          >
            {entry.label}
          </button>
        ))}
        <button
          type="button"
          aria-label="Close deck"
          onClick={close}
          className="ml-auto rounded px-1.5 hover:text-foreground"
        >
          ×
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-1.5">
        {empty ? (
          <p className="py-2 text-muted-foreground/70">
            {tab === "mission" ? "No tool calls in this turn yet." : "No files touched yet."}
          </p>
        ) : tab === "mission" ? (
          <ActivityRows nodes={activity} depth={0} />
        ) : tab === "today" ? (
          <TodayPanel />
        ) : (
          <FileRows files={files} />
        )}
      </div>
    </aside>,
    document.body,
  );
}
