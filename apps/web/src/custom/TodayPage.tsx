// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { CheckIcon, RefreshCwIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { SidebarInset } from "~/components/ui/sidebar";
import { Skeleton } from "~/components/ui/skeleton";
import { WorkspaceBreadcrumb, WorkspaceBreadcrumbItem } from "~/components/WorkspaceBreadcrumb";
import { WorkspacePageContainer } from "~/components/WorkspacePageContainer";
import { WorkspacePageHeader } from "~/components/WorkspacePageHeader";
import { isElectron } from "~/env";
import { cn } from "~/lib/utils";
import { workspaceAreaProps } from "~/lib/workspaceFocus";

import { type DailyItem, type DailyNote, shortDate, uniqueKeys } from "./dailyNote";
import { type DailyNoteState, useDailyNote } from "./useDailyNote";

function TodayCard({
  title,
  count,
  note,
  className,
  children,
}: {
  title: string;
  count?: number | undefined;
  note?: string | undefined;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col overflow-hidden rounded-xl border border-border/60 bg-card/40 text-card-foreground shadow-xs/5",
        className,
      )}
    >
      <div
        aria-hidden
        className="h-px bg-linear-to-r from-primary/70 via-primary/20 to-transparent"
      />
      <header className="flex items-baseline gap-2 px-5 pt-4">
        <h2 className="text-xs font-semibold tracking-wider text-primary uppercase">{title}</h2>
        {count === undefined ? null : (
          <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
        )}
      </header>
      {note ? <p className="px-5 pt-1 text-xs text-muted-foreground">{note}</p> : null}
      <div className="min-h-0 flex-1 px-5 pt-3 pb-5 text-sm leading-relaxed">{children}</div>
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground">{children}</p>;
}

function ItemText({ item }: { item: DailyItem }) {
  return (
    <span
      className={cn(
        "min-w-0 flex-1",
        item.struck ? "text-muted-foreground line-through" : "text-foreground",
      )}
    >
      {item.text}
    </span>
  );
}

function PrioritiesCard({ items }: { items: ReadonlyArray<DailyItem> }) {
  const open = items.filter((item) => !item.struck).length;
  const keys = uniqueKeys(items.map((item) => item.text));
  const allDone = items.length > 0 && open === 0;
  return (
    <TodayCard
      title="Top 3 priorities"
      count={items.length > 0 ? open : undefined}
      note={allDone ? (items.length === 3 ? "All three done." : "All done.") : undefined}
    >
      {items.length === 0 ? (
        <Empty>No priorities in the note.</Empty>
      ) : (
        <ol className="divide-y divide-border/50">
          {items.map((item, position) => (
            <li key={keys[position]} className="flex gap-3 py-2 first:pt-0 last:pb-0">
              <span className="w-4 shrink-0 text-right font-semibold text-primary tabular-nums">
                {item.struck ? (
                  <CheckIcon aria-label="Done" className="mt-1 ml-auto size-3.5 text-success" />
                ) : (
                  position + 1
                )}
              </span>
              <ItemText item={item} />
            </li>
          ))}
        </ol>
      )}
    </TodayCard>
  );
}

function QuickWinsCard({ items }: { items: ReadonlyArray<DailyItem> }) {
  const open = items.filter((item) => !item.struck).length;
  const keys = uniqueKeys(items.map((item) => item.text));
  return (
    <TodayCard
      title="Quick wins"
      count={items.length > 0 ? open : undefined}
      note={items.length > 0 && open === 0 ? "All done." : undefined}
    >
      {items.length === 0 ? (
        <Empty>Nothing listed.</Empty>
      ) : (
        <ul className="divide-y divide-border/50">
          {items.map((item, position) => (
            <li key={keys[position]} className="flex gap-3 py-2 first:pt-0 last:pb-0">
              {item.struck ? (
                <CheckIcon aria-label="Done" className="mt-1 size-3.5 shrink-0 text-success" />
              ) : (
                <span
                  aria-hidden
                  className="mt-2 ml-1 size-1.5 shrink-0 rounded-full bg-primary/60"
                />
              )}
              <ItemText item={item} />
            </li>
          ))}
        </ul>
      )}
    </TodayCard>
  );
}

function LogCard({ note }: { note: DailyNote }) {
  const groupKeys = uniqueKeys(note.log.map((group) => group.heading));
  return (
    <TodayCard title="Log" className="xl:col-span-2">
      {note.log.length === 0 ? (
        <Empty>Nothing logged yet.</Empty>
      ) : (
        <div className="columns-[2_17.5rem] gap-x-8">
          {note.log.map((group, groupPosition) => {
            const itemKeys = uniqueKeys(group.items);
            return (
              <div key={groupKeys[groupPosition]} className="mb-4 break-inside-avoid">
                {group.heading ? (
                  <h3 className="mb-1 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    {group.heading}
                  </h3>
                ) : null}
                <ul>
                  {group.items.map((text, itemPosition) => (
                    <li key={itemKeys[itemPosition]} className="flex gap-3 py-1 text-foreground">
                      <span
                        aria-hidden
                        className="mt-2 ml-1 size-1.5 shrink-0 rounded-full bg-muted-foreground/50"
                      />
                      <span className="min-w-0 flex-1">{text}</span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </TodayCard>
  );
}

function LoadingCards() {
  return (
    <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
      {["priorities", "quick-wins", "log"].map((id) => (
        <div
          key={id}
          className="flex flex-col gap-3 rounded-xl border border-border/60 bg-card/40 p-5"
        >
          <Skeleton className="h-3 w-1/3" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

function headerLabel(state: DailyNoteState): string | null {
  if (state.kind !== "ready") return null;
  const date = shortDate(state.note.date);
  return state.note.isToday
    ? `Today's daily note · ${date}`
    : `No note yet today · showing ${date}`;
}

/** Today's daily note from the vault as a page of cards: priorities, quick wins and the log. */
export function TodayPage() {
  const { state, reload, reloading } = useDailyNote();
  const label = headerLabel(state);

  return (
    <SidebarInset
      {...workspaceAreaProps("today", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="border-b">
          <WorkspaceBreadcrumb ariaLabel="Today breadcrumb">
            <WorkspaceBreadcrumbItem current>
              <h1 className="truncate">Today</h1>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <div className="min-w-0 flex-1" />
          {label ? (
            <span className="truncate text-xs text-muted-foreground tabular-nums">{label}</span>
          ) : null}
          <div className="flex items-center gap-1 [-webkit-app-region:no-drag]">
            <SharedTooltipTrigger
              label="Refresh"
              render={
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="Refresh"
                  disabled={reloading}
                  onClick={reload}
                >
                  <RefreshCwIcon aria-hidden className={cn(reloading && "animate-spin")} />
                </Button>
              }
            />
          </div>
        </WorkspacePageHeader>
        <div className="topbar-scroll-fade scrollbar-gutter-both min-h-0 flex-1 overflow-y-auto">
          <WorkspacePageContainer width="expanded" className="max-w-[100rem] gap-4">
            {state.kind === "loading" ? (
              <LoadingCards />
            ) : state.kind === "error" ? (
              <div className="rounded-xl border border-border/60 bg-card/40 p-5 text-sm">
                <p className="text-destructive-foreground">{state.message}</p>
                {state.unreachable ? (
                  <p className="mt-1 text-muted-foreground">Start Jarwin, then refresh.</p>
                ) : null}
              </div>
            ) : (
              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
                <div className="flex min-w-0 flex-col gap-4">
                  <PrioritiesCard items={state.note.priorities} />
                  <QuickWinsCard items={state.note.quickWins} />
                </div>
                <LogCard note={state.note} />
              </div>
            )}
          </WorkspacePageContainer>
        </div>
      </div>
    </SidebarInset>
  );
}
