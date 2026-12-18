import { describe, expect, it } from "vite-plus/test";

import {
  type Board,
  type Column,
  DEFAULT_COLUMNS,
  columnOf,
  movedProps,
  nextUp,
  placeTasks,
  withTaggedColumns,
} from "./board";
import type { Task } from "./tasks";

const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id,
  title: id,
  status: "todo",
  due: undefined,
  done: undefined,
  priority: undefined,
  col: undefined,
  path: `02_Tasks/tasks/${id}.md`,
  noteStatus: "open",
  ...extra,
});

const cols: ReadonlyArray<Column> = [
  { slug: "todo", label: "To do" },
  { slug: "doing", label: "Doing" },
  { slug: "blocked", label: "Blocked" },
  { slug: "done", label: "Done", done: true },
];

describe("columns", () => {
  it("adds a column for one a task names that the board doesn't have, before Done", () => {
    const columns = withTaggedColumns(DEFAULT_COLUMNS, [task("M-1", { col: "someday" })]);
    expect(columns.map((column) => column.slug)).toEqual(["todo", "doing", "someday", "done"]);
  });

  it("places a task by its column, then by its status, then in the first column", () => {
    expect(columnOf(task("M-1", { col: "blocked" }), cols)).toBe("blocked");
    expect(columnOf(task("M-1", { status: "doing" }), cols)).toBe("doing");
    expect(columnOf(task("M-1"), cols)).toBe("todo");
    expect(columnOf(task("M-1", { status: "done", col: "blocked" }), cols)).toBe("done");
  });

  it("sends a task whose column was deleted to the first column", () => {
    const remaining = cols.filter((column) => column.slug !== "blocked");
    expect(columnOf(task("M-1", { col: "blocked" }), withTaggedColumns(remaining, []))).toBe(
      "todo",
    );
  });
});

describe("placeTasks", () => {
  const ids = (list: ReadonlyArray<Task> | undefined) => list?.map((entry) => entry.id);

  it("puts open tasks in their columns, every column present, and no task in Done", () => {
    const board = placeTasks(cols, [
      task("M-0001"),
      task("M-0002", { col: "blocked" }),
      task("M-0003", { status: "done" }),
    ]);
    expect(
      Object.fromEntries(Object.entries(board.cards).map(([slug, list]) => [slug, ids(list)])),
    ).toEqual({
      todo: ["M-0001"],
      doing: [],
      blocked: ["M-0002"],
      done: [],
    });
  });

  it("sorts by due date, then priority, then ID, and puts the saved order first", () => {
    const list = [
      task("M-0004"),
      task("M-0003", { priority: "high" }),
      task("M-0002", { due: "2026-11-01" }),
      task("M-0001"),
    ];
    expect(ids(placeTasks(cols, list).cards.todo)).toEqual([
      "M-0002",
      "M-0003",
      "M-0001",
      "M-0004",
    ]);
    const ordered = placeTasks(cols, list, { todo: ["GONE-1", "M-0004", "M-0001"] });
    expect(ids(ordered.cards.todo)).toEqual(["M-0004", "M-0001", "M-0002", "M-0003"]);
  });
});

describe("nextUp", () => {
  const board: Board = {
    columns: [
      { slug: "todo", label: "To do" },
      { slug: "doing", label: "Doing" },
      { slug: "on-hold", label: "On Hold" },
      { slug: "done", label: "Done", done: true },
    ],
    cards: {
      todo: [task("M-3"), task("M-4")],
      doing: [task("M-1"), task("M-2")],
      "on-hold": [task("M-9")],
      done: [task("M-8", { status: "done" })],
    },
  };
  const next = (from: Board, exclude: ReadonlyArray<string>, count: number) =>
    nextUp(from, new Set(exclude), count).map((entry) => entry.id);

  it("takes Doing first in board order, then To do, and never On Hold", () => {
    expect(next(board, [], 3)).toEqual(["M-1", "M-2", "M-3"]);
    expect(next(board, [], 9)).toEqual(["M-1", "M-2", "M-3", "M-4"]);
  });

  it("skips tasks the priorities already name, and gives none when none are needed", () => {
    expect(next(board, ["M-1", "M-3"], 2)).toEqual(["M-2", "M-4"]);
    expect(next(board, [], 0)).toEqual([]);
    expect(next(board, [], -1)).toEqual([]);
  });

  it("never takes from an Icebox column, even when it is the first column", () => {
    const iced: Board = {
      columns: [{ slug: "icebox", label: "Icebox" }, ...board.columns],
      cards: { ...board.cards, icebox: [task("S-1"), task("S-2")] },
    };
    expect(next(iced, [], 9)).toEqual(["M-1", "M-2", "M-3", "M-4"]);
  });

  it("finds renamed Doing and To do columns by their labels", () => {
    const renamed: Board = {
      columns: [
        { slug: "backlog", label: "Todo" },
        { slug: "now", label: "doing" },
        { slug: "done", label: "Done", done: true },
      ],
      cards: { backlog: [task("M-3")], now: [task("M-1")] },
    };
    expect(next(renamed, [], 3)).toEqual(["M-1", "M-3"]);
  });
});

describe("movedProps", () => {
  const columns: ReadonlyArray<Column> = [
    { slug: "todo", label: "To do" },
    { slug: "doing", label: "Doing" },
    { slug: "waiting", label: "Waiting" },
    { slug: "on-hold", label: "On hold" },
    { slug: "done", label: "Done", done: true },
  ];
  const to = (slug: string) => {
    const target = columns.find((column) => column.slug === slug);
    if (!target) throw new Error(`no column ${slug}`);
    return movedProps(target, columns, "2026-12-03");
  };

  it("closes a task note moved to Done", () => {
    expect(to("done")).toEqual({ status: "done", closed: "2026-12-03", column: null });
  });

  it("reopens it in the first column with no column key", () => {
    expect(to("todo")).toEqual({ status: "open", closed: null, column: null });
  });

  it("sets the status that matches Doing and Waiting, and leaves other columns open", () => {
    expect(to("doing")).toEqual({ status: "in-progress", closed: null, column: "doing" });
    expect(to("waiting")).toEqual({ status: "waiting", closed: null, column: "waiting" });
    expect(to("on-hold")).toEqual({ status: "open", closed: null, column: "on-hold" });
  });
});
