import { describe, expect, it } from "vite-plus/test";

import { type WorkItem, byStatus } from "./jira";

const item = (key: string, status: string, category: string): WorkItem => ({
  key,
  fields: { summary: key, status: { name: status, statusCategory: { key: category } } },
});

describe("Jira card", () => {
  it("groups by status, in-progress statuses first and done last, keeping the filter's order", () => {
    const groups = byStatus([
      item("EN-1", "Done", "done"),
      item("EN-2", "To Do", "new"),
      item("EN-3", "In Progress", "indeterminate"),
      item("EN-4", "In Review", "indeterminate"),
      item("EN-5", "In Progress", "indeterminate"),
      item("EN-6", "To Do", "new"),
    ]);
    expect(groups.map(([status, group]) => [status, group.map((i) => i.key)])).toEqual([
      ["In Progress", ["EN-3", "EN-5"]],
      ["In Review", ["EN-4"]],
      ["To Do", ["EN-2", "EN-6"]],
      ["Done", ["EN-1"]],
    ]);
  });
});
