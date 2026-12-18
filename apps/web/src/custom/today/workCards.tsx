// oxlint-disable t3code/no-untranslated-copy -- private fork, English only
import { type ReactNode, useState } from "react";

import { PullRequestGlyph } from "~/components/pullRequest/pullRequestIcons";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";

import { usePolled } from "../usePolled";
import {
  CardError,
  Empty,
  LoadingLines,
  ReadError,
  RowText,
  TodayCard,
  rowClick,
} from "../TodayCard";
import { ago } from "./ago";
import { openIn } from "./openExternal";
import {
  PAGES,
  type SearchItem,
  type SearchRead,
  type ViewKey,
  readAuthored,
  readReviewHighRisk,
  readReviewQueue,
  readReviewRequested,
  readView,
  repoName,
  riskOf,
  saveView,
} from "./work/github";
import { FILTER_PAGE, type WorkItem, browseUrl, byStatus, readFilter } from "./work/jira";
import { LOADING, type Loaded } from "./loaded";

const MINUTE = 60_000;

/** The card's body: a skeleton while loading, the error line, or `children` with the data. */
function LoadedBody<T>({
  state,
  children,
}: {
  state: Loaded<T>;
  children: (data: T) => ReactNode;
}) {
  if (state.kind === "ready") return children(state.data);
  if (state.kind === "loading") return <LoadingLines />;
  return <ReadError message={state.message} unreachable={state.unreachable} />;
}

const ROW = "flex cursor-pointer gap-3 rounded-sm py-2 first:pt-0 last:pb-0 hover:bg-accent/40";
const META = "mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground";
const PILL =
  "inline-flex h-4.5 items-center rounded-full border border-border/60 bg-muted/40 px-1.5 text-2xs font-medium";

function PullStateIcon({ draft }: { draft: boolean }) {
  const label = draft ? "Draft" : "Open";
  return (
    <SharedTooltipTrigger
      label={label}
      render={
        <span
          role="img"
          aria-label={label}
          data-state={draft ? "draft" : "open"}
          className="mt-0.5 shrink-0 data-[state=draft]:text-muted-foreground data-[state=open]:text-success-foreground [&_svg]:size-4"
        >
          {draft ? (
            <PullRequestGlyph.draft aria-hidden />
          ) : (
            <PullRequestGlyph.pullRequest aria-hidden />
          )}
        </span>
      }
    />
  );
}

function PullRow({
  item,
  at,
  showRepo = false,
  showAuthor = false,
  onError,
}: {
  item: SearchItem;
  /** When the search was read, which the row's age is counted from. */
  at: Date;
  showRepo?: boolean | undefined;
  showAuthor?: boolean | undefined;
  onError: (message: string) => void;
}) {
  const risk = riskOf(item);
  const open = () => openIn(item.html_url, onError);
  return (
    <li {...rowClick(open)} className={ROW}>
      <div className="min-w-0 flex-1 text-foreground">
        <RowText action={open}>
          <span className="font-medium text-primary">#{item.number}</span> {item.title}
        </RowText>
        <div className={META}>
          {showRepo ? <span>{repoName(item)}</span> : null}
          {showAuthor ? <span>{item.user.login}</span> : null}
          {item.draft ? <span className={PILL}>Draft</span> : null}
          {risk ? (
            <span
              data-risk={risk.risk}
              className={`${PILL} data-[risk=high]:border-destructive/32 data-[risk=high]:bg-destructive/8 data-[risk=high]:text-destructive-foreground data-[risk=low]:border-info/32 data-[risk=low]:bg-info/8 data-[risk=low]:text-info-foreground data-[risk=medium]:border-warning/32 data-[risk=medium]:bg-warning/8 data-[risk=medium]:text-warning-foreground`}
            >
              {risk.label}
            </span>
          ) : null}
          <span>updated {ago(new Date(item.updated_at), at)}</span>
        </div>
      </div>
      <PullStateIcon draft={item.draft === true} />
    </li>
  );
}

function PullRows({
  result,
  showRepo,
  showAuthor,
  onError,
}: {
  result: SearchRead;
  showRepo?: boolean | undefined;
  showAuthor?: boolean | undefined;
  onError: (message: string) => void;
}) {
  return (
    <ul className="divide-y divide-border/50">
      {result.items.map((item) => (
        <PullRow
          key={item.html_url}
          item={item}
          at={result.at}
          showRepo={showRepo}
          showAuthor={showAuthor}
          onError={onError}
        />
      ))}
    </ul>
  );
}

const countOf = (state: Loaded<SearchRead>) =>
  state.kind === "ready" ? state.data.total_count : undefined;

export function AuthoredPullsCard() {
  const { value, reload } = usePolled(readAuthored, LOADING, 5 * MINUTE);
  const [error, setError] = useState("");
  return (
    <TodayCard
      id="authored"
      title="Authored by me"
      note="Open PRs you opened, all repos"
      count={countOf(value)}
      onOpen={() => openIn(PAGES.authored, setError)}
      openLabel="Open on GitHub"
      onReload={reload}
    >
      <LoadedBody state={value}>
        {(result) =>
          result.items.length > 0 ? (
            <PullRows result={result} showRepo onError={setError} />
          ) : (
            <Empty>No open PRs.</Empty>
          )
        }
      </LoadedBody>
      {error ? <CardError>{error}</CardError> : null}
    </TodayCard>
  );
}

/** The review queue's three views, in tab order. */
const VIEWS: ReadonlyArray<{
  readonly key: ViewKey;
  readonly tab: string;
  readonly note: string;
  readonly href: string;
  readonly empty: string;
}> = [
  {
    key: "risk",
    tab: "Low/Med",
    note: "Low/Medium Risk, green, not approved, not yours, not reviewed by you",
    href: PAGES.reviewQueue,
    empty: "Queue is empty.",
  },
  {
    key: "requested",
    tab: "Requested",
    note: "Review requested of you by name, not through a team; all repos",
    href: PAGES.reviewRequested,
    empty: "No one has asked you directly.",
  },
  {
    key: "high",
    tab: "High risk",
    note: "High Risk, green, not approved, not yours, not reviewed by you",
    href: PAGES.reviewHighRisk,
    empty: "No High Risk PRs waiting.",
  },
];

/**
 * The buttons over the review queue that pick its view, each with how many PRs the view holds.
 * A group of pressed and unpressed buttons rather than tabs: there is one list, which they filter.
 */
function ViewTabs({
  view,
  counts,
  onPick,
}: {
  view: ViewKey;
  counts: Record<ViewKey, number | undefined>;
  onPick: (view: ViewKey) => void;
}) {
  return (
    <div role="group" aria-label="Review queue view" className="flex flex-wrap gap-1">
      {VIEWS.map((entry) => (
        <button
          key={entry.key}
          type="button"
          aria-pressed={entry.key === view}
          className="inline-flex h-6 cursor-pointer items-center gap-1.5 rounded-md border border-transparent px-2 text-xs font-medium text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset aria-pressed:border-border/60 aria-pressed:bg-accent/60 aria-pressed:text-foreground"
          onClick={() => onPick(entry.key)}
        >
          {entry.tab}
          {counts[entry.key] === undefined ? null : (
            <span className="text-muted-foreground tabular-nums">{counts[entry.key]}</span>
          )}
        </button>
      ))}
    </div>
  );
}

/** Pull requests waiting on the user, in three views; all three load, so each tab can show its count. */
export function ReviewQueueCard() {
  const [view, setView] = useState<ViewKey>(() => readView());
  const [error, setError] = useState("");
  const risk = usePolled(readReviewQueue, LOADING, 5 * MINUTE);
  const requested = usePolled(readReviewRequested, LOADING, 5 * MINUTE);
  const high = usePolled(readReviewHighRisk, LOADING, 5 * MINUTE);
  const states: Record<ViewKey, Loaded<SearchRead>> = {
    risk: risk.value,
    requested: requested.value,
    high: high.value,
  };
  const current = VIEWS.find((entry) => entry.key === view) ?? VIEWS[0]!;
  const pick = (next: ViewKey) => {
    setView(next);
    saveView(next);
  };
  return (
    <TodayCard
      id="review-queue"
      title="Review queue"
      note={current.note}
      count={countOf(states[view])}
      onOpen={() => openIn(current.href, setError)}
      openLabel="Open on GitHub"
      onReload={() => Promise.all([risk.reload(), requested.reload(), high.reload()])}
      tabs={
        <ViewTabs
          view={view}
          counts={{
            risk: countOf(states.risk),
            requested: countOf(states.requested),
            high: countOf(states.high),
          }}
          onPick={pick}
        />
      }
    >
      <LoadedBody state={states[view]}>
        {(result) =>
          result.items.length > 0 ? (
            <PullRows
              result={result}
              showAuthor
              showRepo={view === "requested"}
              onError={setError}
            />
          ) : (
            <Empty>{current.empty}</Empty>
          )
        }
      </LoadedBody>
      {error ? <CardError>{error}</CardError> : null}
    </TodayCard>
  );
}

function WorkItemRow({ item, onError }: { item: WorkItem; onError: (message: string) => void }) {
  const open = () => openIn(browseUrl(item.key), onError);
  return (
    <li {...rowClick(open)} className={ROW}>
      <div className="min-w-0 flex-1 text-foreground">
        <RowText action={open}>
          <span className="font-medium text-primary">{item.key}</span> {item.fields.summary}
        </RowText>
        <div className={META}>
          {item.fields.issuetype ? <span>{item.fields.issuetype.name}</span> : null}
          {item.fields.priority ? <span>{item.fields.priority.name}</span> : null}
        </div>
      </div>
    </li>
  );
}

export function JiraCard() {
  const { value, reload } = usePolled(readFilter, LOADING, 10 * MINUTE);
  const [error, setError] = useState("");
  return (
    <TodayCard
      id="jira"
      title="Tickets assigned to me"
      note="Grouped by status"
      count={value.kind === "ready" ? value.data.length : undefined}
      onOpen={() => openIn(FILTER_PAGE, setError)}
      openLabel="Open the filter in Jira"
      onReload={reload}
    >
      <LoadedBody state={value}>
        {(items) =>
          items.length > 0 ? (
            <div className="flex flex-col gap-3">
              {byStatus(items).map(([status, group]) => (
                <section key={status}>
                  <h3
                    data-category={group[0]?.fields.status.statusCategory.key}
                    className="mb-1 text-2xs font-semibold tracking-wider text-muted-foreground uppercase data-[category=done]:text-success-foreground data-[category=indeterminate]:text-info-foreground"
                  >
                    {status} · {group.length}
                  </h3>
                  <ul className="divide-y divide-border/50">
                    {group.map((item) => (
                      <WorkItemRow key={item.key} item={item} onError={setError} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          ) : (
            <Empty>The filter is empty.</Empty>
          )
        }
      </LoadedBody>
      {error ? <CardError>{error}</CardError> : null}
    </TodayCard>
  );
}
