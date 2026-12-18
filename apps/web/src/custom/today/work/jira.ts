import { invokeJarwin } from "../../jarwinBridge";
import { type Loaded, loadedFrom } from "../loaded";

/** One work item in a saved filter, as `jira_filter` returns it. */
export interface WorkItem {
  readonly key: string;
  readonly fields: {
    readonly summary: string;
    readonly status: { readonly name: string; readonly statusCategory: { readonly key: string } };
    readonly priority?: { readonly name: string };
    readonly issuetype?: { readonly name: string };
  };
}

const FILTER_ID = "11004";
const SITE = "https://loan-street.atlassian.net";
export const FILTER_PAGE = `${SITE}/issues?filter=${FILTER_ID}`;

export const browseUrl = (key: string): string => `${SITE}/browse/${encodeURIComponent(key)}`;

export async function readFilter(): Promise<Loaded<ReadonlyArray<WorkItem>>> {
  return loadedFrom(await invokeJarwin<ReadonlyArray<WorkItem>>("jira_filter", { id: FILTER_ID }));
}

/** Jira's three status categories, in board order. */
const CATEGORY_ORDER = ["indeterminate", "new", "done"];

/** Items grouped by status name, in-progress statuses first, done last. */
export function byStatus(
  items: ReadonlyArray<WorkItem>,
): Array<[status: string, group: WorkItem[]]> {
  const groups = new Map<string, WorkItem[]>();
  const sorted = items.toSorted(
    (a, b) =>
      CATEGORY_ORDER.indexOf(a.fields.status.statusCategory.key) -
      CATEGORY_ORDER.indexOf(b.fields.status.statusCategory.key),
  );
  for (const item of sorted) {
    const status = item.fields.status.name;
    groups.set(status, [...(groups.get(status) ?? []), item]);
  }
  return [...groups.entries()];
}
