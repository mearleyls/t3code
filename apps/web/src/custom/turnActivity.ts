import type { ThreadStructureVisibleTurnItem } from "@t3tools/client-runtime/state/shell";

type TurnItem = ThreadStructureVisibleTurnItem["item"];

export type ActivityState = "running" | "done" | "failed" | "stopped";

export interface ActivityNode {
  readonly id: string;
  readonly label: string;
  readonly state: ActivityState;
  readonly isSubagent: boolean;
  readonly children: ReadonlyArray<ActivityNode>;
}

export interface ActivitySummary {
  readonly running: number;
  readonly done: number;
  readonly failed: number;
  readonly subagentsRunning: number;
  /** Label of the most recently started item that is still running. */
  readonly current: string | null;
}

export type FileMark = "edited" | "committed" | "read" | "elsewhere";

export interface FileEntry {
  readonly path: string;
  readonly mark: FileMark;
  /** A tool is working on the file right now. */
  readonly active: boolean;
}

const LABEL_LIMIT = 80;

function clip(text: string): string {
  const line = text.split("\n", 1)[0]?.trim() ?? "";
  return line.length > LABEL_LIMIT ? `${line.slice(0, LABEL_LIMIT - 1)}…` : line;
}

const SETUP_PROGRAMS = new Set(["cd", "export", "set", "source", "pushd"]);
const SUBCOMMAND_PROGRAMS = new Set([
  "git",
  "gh",
  "vp",
  "pnpm",
  "yarn",
  "npm",
  "cargo",
  "docker",
  "kubectl",
  "chezmoi",
  "t3",
  "acli",
]);

/**
 * Names a shell command by its program, plus the subcommand for tools such as git. Leading
 * setup steps (`cd dir &&`, `export X=1;`, `VAR=1 cmd`) are skipped so the label is the
 * command that does the work. Other arguments are left out.
 */
function programName(command: string): string {
  const steps = command
    .split("\n", 1)[0]!
    .split(/&&|\|\||;/)
    .map((step) =>
      step
        .trim()
        .replace(/^\(+\s*|\s*\)+$/g, "")
        .split(/\s+/)
        .filter((word) => !/^[A-Za-z_][A-Za-z0-9_]*=/.test(word)),
    )
    .filter((words) => words.length > 0 && words[0] !== "");
  const words = steps.find((step) => !SETUP_PROGRAMS.has(step[0]!)) ?? steps[0] ?? [];
  const program = (words[0] ?? "").split("/").at(-1) ?? "";
  if (program.length === 0) return "shell";
  const subcommand = words.slice(1).find((word) => /^[a-z][a-z0-9:-]*$/.test(word));
  return SUBCOMMAND_PROGRAMS.has(program) && subcommand ? `${program} ${subcommand}` : program;
}

function baseName(path: string): string {
  return path.split(/[\\/]/).at(-1) ?? path;
}

function readPathFromInput(input: unknown): string | null {
  if (typeof input !== "object" || input === null) return null;
  const candidate = (input as Record<string, unknown>)["file_path"];
  return typeof candidate === "string" && candidate.length > 0 ? candidate : null;
}

function isActivityItem(item: TurnItem): boolean {
  switch (item.type) {
    case "command_execution":
    case "file_change":
    case "file_search":
    case "web_search":
    case "dynamic_tool":
    case "subagent":
      return true;
    default:
      return false;
  }
}

function stateOf(item: TurnItem): ActivityState {
  if (item.type === "command_execution") {
    const failedExit = item.exitCode !== undefined && item.exitCode !== 0;
    if (item.status === "completed" && (failedExit || item.outputIndicatesFailure === true)) {
      return "failed";
    }
  }
  switch (item.status) {
    case "pending":
    case "running":
    case "waiting":
      return "running";
    case "failed":
      return "failed";
    case "cancelled":
    case "interrupted":
      return "stopped";
    default:
      return "done";
  }
}

/** A command is labeled by its title or program name, never its arguments. */
function labelOf(item: TurnItem): string {
  switch (item.type) {
    case "command_execution":
      return clip(item.title ?? programName(item.input));
    case "file_change":
      return clip(item.title ?? `edit ${baseName(item.fileName)}`);
    case "file_search":
      return clip(item.title ?? (item.pattern ? `search ${item.pattern}` : "search"));
    case "web_search":
      return clip(item.title ?? "web search");
    case "subagent":
      return clip(item.title ?? item.prompt);
    case "dynamic_tool": {
      if (item.title) return clip(item.title);
      const path = readPathFromInput(item.input);
      const name = item.toolName ?? "tool";
      return clip(path ? `${name} ${baseName(path)}` : name);
    }
    default:
      return clip(item.title ?? item.type);
  }
}

/** The tool calls and subagents that follow the last user message. */
export function currentTurnItems(
  rows: ReadonlyArray<ThreadStructureVisibleTurnItem>,
): ReadonlyArray<TurnItem> {
  let start = 0;
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    if (rows[index]?.item.type === "user_message") {
      start = index + 1;
      break;
    }
  }
  return rows
    .slice(start)
    .map((row) => row.item)
    .filter(isActivityItem);
}

/** Nests each item under its parent item when the parent is part of the same turn. */
export function buildActivityTree(items: ReadonlyArray<TurnItem>): ReadonlyArray<ActivityNode> {
  const ids = new Set(items.map((item) => item.id as string));
  const childrenByParent = new Map<string | null, TurnItem[]>();
  for (const item of items) {
    const parent =
      item.parentItemId !== null && ids.has(item.parentItemId) ? item.parentItemId : null;
    const siblings = childrenByParent.get(parent);
    if (siblings) siblings.push(item);
    else childrenByParent.set(parent, [item]);
  }
  const build = (parent: string | null): ReadonlyArray<ActivityNode> =>
    (childrenByParent.get(parent) ?? []).map((item) => ({
      id: item.id,
      label: labelOf(item),
      state: stateOf(item),
      isSubagent: item.type === "subagent",
      children: build(item.id),
    }));
  return build(null);
}

export function summarizeActivity(items: ReadonlyArray<TurnItem>): ActivitySummary {
  let running = 0;
  let done = 0;
  let failed = 0;
  let subagentsRunning = 0;
  let current: string | null = null;
  for (const item of items) {
    const state = stateOf(item);
    if (state === "running") {
      running += 1;
      current = labelOf(item);
      if (item.type === "subagent") subagentsRunning += 1;
    } else if (state === "failed") {
      failed += 1;
    } else if (state === "done") {
      done += 1;
    }
  }
  return { running, done, failed, subagentsRunning, current };
}

function relativeTo(root: string | null, path: string): string {
  if (root === null) return path;
  const prefix = root.endsWith("/") ? root : `${root}/`;
  return path.startsWith(prefix) ? path.slice(prefix.length) : path;
}

/**
 * The files this thread touched, plus files with uncommitted changes that no tool here made.
 * An edited file that the working tree no longer lists as changed counts as committed.
 */
export function buildFileEntries(input: {
  readonly rows: ReadonlyArray<ThreadStructureVisibleTurnItem>;
  readonly worktreeRoot: string | null;
  /** Paths with uncommitted changes, relative to the worktree root; null when unknown. */
  readonly uncommittedPaths: ReadonlyArray<string> | null;
}): ReadonlyArray<FileEntry> {
  const edited = new Set<string>();
  const read = new Set<string>();
  const active = new Set<string>();
  for (const { item } of input.rows) {
    const running = stateOf(item) === "running";
    if (item.type === "file_change") {
      const paths =
        item.changes && item.changes.length > 0
          ? item.changes.map((change) => change.path)
          : [item.fileName];
      for (const raw of paths) {
        const path = relativeTo(input.worktreeRoot, raw);
        edited.add(path);
        if (running) active.add(path);
      }
    } else if (item.type === "dynamic_tool" && item.toolName === "Read") {
      const raw = readPathFromInput(item.input);
      if (raw !== null) {
        const path = relativeTo(input.worktreeRoot, raw);
        read.add(path);
        if (running) active.add(path);
      }
    }
  }

  const uncommitted = input.uncommittedPaths === null ? null : new Set(input.uncommittedPaths);
  const entries: FileEntry[] = [];
  for (const path of edited) {
    const committed = uncommitted !== null && !uncommitted.has(path);
    entries.push({ path, mark: committed ? "committed" : "edited", active: active.has(path) });
  }
  for (const path of read) {
    if (!edited.has(path)) entries.push({ path, mark: "read", active: active.has(path) });
  }
  for (const path of uncommitted ?? []) {
    if (!edited.has(path) && !read.has(path)) {
      entries.push({ path, mark: "elsewhere", active: false });
    }
  }
  return entries.toSorted((left, right) => left.path.localeCompare(right.path));
}
