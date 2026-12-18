import type { ThreadStructureVisibleTurnItem } from "@t3tools/client-runtime/state/shell";
import { describe, expect, it } from "vite-plus/test";

import {
  buildActivityTree,
  buildFileEntries,
  currentTurnItems,
  summarizeActivity,
} from "./turnActivity";

let ordinal = 0;

function row(item: Record<string, unknown>): ThreadStructureVisibleTurnItem {
  ordinal += 1;
  return {
    position: ordinal,
    visibility: "local",
    sourceThreadId: "thread",
    sourceItemId: item["id"],
    item: { parentItemId: null, title: null, status: "completed", ordinal, ...item },
  } as unknown as ThreadStructureVisibleTurnItem;
}

const user = (id: string) => row({ id, type: "user_message" });
const command = (id: string, extra: Record<string, unknown> = {}) =>
  row({ id, type: "command_execution", input: "/usr/bin/git push --force origin", ...extra });
const edit = (id: string, fileName: string, extra: Record<string, unknown> = {}) =>
  row({ id, type: "file_change", fileName, ...extra });
const read = (id: string, path: string, extra: Record<string, unknown> = {}) =>
  row({ id, type: "dynamic_tool", toolName: "Read", input: { file_path: path }, ...extra });

describe("currentTurnItems", () => {
  it("keeps only the tool calls after the last user message", () => {
    const rows = [
      user("u1"),
      command("c1"),
      user("u2"),
      row({ id: "a", type: "assistant_message" }),
      command("c2"),
    ];
    expect(currentTurnItems(rows).map((item) => item.id)).toEqual(["c2"]);
  });
});

describe("summarizeActivity", () => {
  it("counts running, done and failed calls and names the running one", () => {
    const items = currentTurnItems([
      user("u"),
      command("ok"),
      command("bad", { exitCode: 1 }),
      command("live", { status: "running" }),
      row({ id: "s", type: "subagent", prompt: "Review the diff", status: "running" }),
    ]);
    expect(summarizeActivity(items)).toEqual({
      running: 2,
      done: 1,
      failed: 1,
      subagentsRunning: 1,
      current: "Review the diff",
    });
  });
});

describe("buildActivityTree", () => {
  it.each([
    ["/usr/bin/git push --force origin", "git push"],
    ["cd ~/code/t3code && export PATH=x && vp run check apps/web", "vp run"],
    ["cd ~/code && FOO=1 python3 - <<'EOF'", "python3"],
    ["(cd apps/web && vp build)", "vp build"],
    ["cd /tmp", "cd"],
    ["sqlite3 -readonly db 'select secret'", "sqlite3"],
  ])("labels %s as %s", (input, label) => {
    const [node] = buildActivityTree(currentTurnItems([user("u"), command("c", { input })]));
    expect(node?.label).toBe(label);
  });

  it("nests a call under its subagent and keeps an orphan at the root", () => {
    const tree = buildActivityTree(
      currentTurnItems([
        user("u"),
        row({ id: "s", type: "subagent", prompt: "Explore" }),
        command("child", { parentItemId: "s" }),
        command("orphan", { parentItemId: "gone" }),
      ]),
    );
    expect(tree.map((node) => node.id)).toEqual(["s", "orphan"]);
    expect(tree[0]?.children.map((node) => node.id)).toEqual(["child"]);
  });
});

describe("buildFileEntries", () => {
  const rows = [
    edit("e1", "/repo/src/a.ts"),
    edit("e2", "/repo/src/b.ts", { status: "running" }),
    read("r1", "/repo/src/a.ts"),
    read("r2", "/repo/README.md"),
  ];

  it("marks edited, committed, read and changed-elsewhere files", () => {
    const entries = buildFileEntries({
      rows,
      worktreeRoot: "/repo",
      uncommittedPaths: ["src/b.ts", "other.ts"],
    });
    expect(entries).toEqual([
      { path: "other.ts", mark: "elsewhere", active: false },
      { path: "README.md", mark: "read", active: false },
      { path: "src/a.ts", mark: "committed", active: false },
      { path: "src/b.ts", mark: "edited", active: true },
    ]);
  });

  it("does not call an edit committed when the working tree is unknown", () => {
    const entries = buildFileEntries({ rows, worktreeRoot: "/repo", uncommittedPaths: null });
    expect(entries.find((entry) => entry.path === "src/a.ts")?.mark).toBe("edited");
  });
});
