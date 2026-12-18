import { invokeJarwin } from "../../jarwinBridge";
import { type Loaded, loadedFrom } from "../loaded";

/** One pull request from GitHub's issue search, as `github_search` returns it. */
export interface SearchItem {
  readonly number: number;
  readonly title: string;
  readonly html_url: string;
  readonly repository_url: string;
  readonly draft?: boolean;
  readonly updated_at: string;
  readonly created_at: string;
  readonly user: { readonly login: string };
  readonly labels: ReadonlyArray<{ readonly name: string }>;
}

export interface SearchResult {
  readonly total_count: number;
  readonly items: ReadonlyArray<SearchItem>;
}

/** "loanstreet" from ".../repos/loanstreet-usa/loanstreet". */
export const repoName = (item: SearchItem): string => item.repository_url.split("/").pop() ?? "";

const HOME_REPO = "repo:loanstreet-usa/loanstreet ";

/** Green, unapproved loanstreet pulls that are neither the user's nor reviewed by them, at the given risk labels. */
const unreviewed = (labels: string) =>
  `${HOME_REPO}is:pr is:open draft:false label:${labels} -review:approved -author:@me -reviewed-by:@me status:success`;

/** The searches behind the GitHub cards. */
export const QUERIES = {
  authored: "is:pr is:open author:@me archived:false",
  reviewQueue: unreviewed('"Low Risk","Medium Risk"'),
  /** Review requested of the user by name; a request to one of their teams doesn't count. */
  reviewRequested: "is:pr is:open user-review-requested:@me archived:false",
  reviewHighRisk: unreviewed('"High Risk"'),
};

/** GitHub's own page for a search; a loanstreet search opens in that repo's pull list. */
export function pageFor(query: string): string {
  return query.startsWith(HOME_REPO)
    ? `https://github.com/loanstreet-usa/loanstreet/pulls?q=${encodeURIComponent(query.slice(HOME_REPO.length))}`
    : `https://github.com/pulls?q=${encodeURIComponent(query)}`;
}

export const PAGES = {
  authored: "https://github.com/pulls/authored",
  reviewQueue: pageFor(QUERIES.reviewQueue),
  reviewRequested: pageFor(QUERIES.reviewRequested),
  reviewHighRisk: pageFor(QUERIES.reviewHighRisk),
};

export type Risk = "low" | "medium" | "high";

const RISK_LABELS: Record<string, Risk> = {
  "Low Risk": "low",
  "Medium Risk": "medium",
  "High Risk": "high",
};

/** The pull's risk label, as its label name and its tone, or `null` when it has none. */
export function riskOf(item: SearchItem): { readonly label: string; readonly risk: Risk } | null {
  const label = item.labels.find((entry) => entry.name in RISK_LABELS)?.name;
  return label === undefined ? null : { label, risk: RISK_LABELS[label] as Risk };
}

/** A search's result and when it was read: the "now" its rows' ages are counted from. */
export interface SearchRead extends SearchResult {
  readonly at: Date;
}

async function readSearch(query: string): Promise<Loaded<SearchRead>> {
  const result = await invokeJarwin<SearchResult>("github_search", { query });
  return loadedFrom(result.ok ? { ok: true, value: { ...result.value, at: new Date() } } : result);
}

export const readAuthored = () => readSearch(QUERIES.authored);
export const readReviewQueue = () => readSearch(QUERIES.reviewQueue);
export const readReviewRequested = () => readSearch(QUERIES.reviewRequested);
export const readReviewHighRisk = () => readSearch(QUERIES.reviewHighRisk);

/** The review queue's views, in tab order. */
export const VIEW_KEYS = ["risk", "requested", "high"] as const;
export type ViewKey = (typeof VIEW_KEYS)[number];

export const VIEW_STORAGE_KEY = "custom-today-review-queue-view";

/** The part of `localStorage` the review queue uses, so tests can pass their own. */
export type ViewStorage = Pick<Storage, "getItem" | "setItem">;

function browserStorage(): ViewStorage | null {
  return typeof localStorage === "undefined" ? null : localStorage;
}

/** The review queue's saved view; the first view when none is saved or storage can't be read. */
export function readView(storage: ViewStorage | null = browserStorage()): ViewKey {
  try {
    const saved = storage?.getItem(VIEW_STORAGE_KEY);
    return VIEW_KEYS.find((key) => key === saved) ?? "risk";
  } catch {
    return "risk";
  }
}

/** Remembers the picked view; without storage the tab still switches, it just isn't kept. */
export function saveView(view: ViewKey, storage: ViewStorage | null = browserStorage()): void {
  try {
    storage?.setItem(VIEW_STORAGE_KEY, view);
  } catch {
    // Storage full or blocked: the view is not remembered.
  }
}
