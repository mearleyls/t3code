import { describe, expect, it } from "vite-plus/test";

import type { JarwinResult } from "./jarwinBridge";
import { taskBoardState } from "./useTaskBoard";

const NOTES = [
  {
    path: "02_Tasks/tasks/M-0001.md",
    text: "---\ntype: task\nid: M-0001\ntitle: Ship it\nstatus: open\ncolumn: doing\n---\n",
  },
];
const COLUMNS = [
  { slug: "todo", label: "To do" },
  { slug: "doing", label: "Doing" },
  { slug: "done", label: "Done", done: true },
];
const ok = <T>(value: T): JarwinResult<T> => ({ ok: true, value });
const failed = (error: string) => ({ ok: false, unreachable: false, error }) as const;

describe("taskBoardState", () => {
  it("places the tasks on the board when every read succeeds", () => {
    const state = taskBoardState(ok(NOTES), ok(COLUMNS), ok({ doing: ["M-0001"] }));
    expect(state).toMatchObject({ kind: "ready", columns: COLUMNS, boardError: null });
    expect(state.kind === "ready" && state.board?.cards.doing?.map((task) => task.id)).toEqual([
      "M-0001",
    ]);
  });

  it("is an error when the task notes cannot be read", () => {
    expect(taskBoardState(failed("no vault"), ok(COLUMNS), ok({}))).toEqual({
      kind: "error",
      message: "no vault",
    });
  });

  it("keeps the tasks but drops the columns and the board when the columns cannot be read", () => {
    const state = taskBoardState(ok(NOTES), failed("bad settings"), ok({}));
    expect(state).toMatchObject({
      kind: "ready",
      columns: [],
      board: null,
      boardError: "bad settings",
    });
    expect(state.kind === "ready" && state.tasks?.map((task) => task.id)).toEqual(["M-0001"]);
  });

  it("keeps the tasks and the columns but drops the board when the order cannot be read", () => {
    const state = taskBoardState(ok(NOTES), ok(COLUMNS), failed("bad order"));
    expect(state).toMatchObject({
      kind: "ready",
      columns: COLUMNS,
      board: null,
      boardError: "bad order",
    });
    expect(state.kind === "ready" && state.tasks?.map((task) => task.id)).toEqual(["M-0001"]);
  });

  it("uses the default columns when none are saved", () => {
    expect(taskBoardState(ok(NOTES), ok(null), ok(null))).toMatchObject({
      kind: "ready",
      columns: [
        { slug: "todo", label: "To do" },
        { slug: "doing", label: "Doing" },
        { slug: "done", label: "Done", done: true },
      ],
      boardError: null,
    });
  });
});
