import { describe, expect, it } from "vite-plus/test";

import { type Task, parseTaskNote } from "../../tasks";
import {
  noteProject,
  openPersonalTasks,
  personalStatusProps,
  personalTasksState,
  vaultName,
} from "./personalTasks";

const taskNote = (id: string, props: string) => ({
  path: `02_Tasks/tasks/${id}.md`,
  text: `---\ntype: task\nid: ${id}\n${props}\n---\n- Before the rain\nproject: not-frontmatter\n`,
});

const NOTES = [
  taskNote("C-0001", "title: Leaf-blow the deck\nstatus: open\nproject: yard"),
  taskNote(
    "P-0003",
    'title: "Call the bank: mortgage"\nstatus: open\npriority: high\ndue: 2026-11-08',
  ),
  taskNote("D-0002", "title: Refill the prescription\nstatus: in-progress\npriority: lowest"),
  taskNote("F-0001", "title: Get insurance quotes\nstatus: waiting"),
  taskNote("T-0002", "title: Sort the cables\nstatus: open\ncolumn: on-hold"),
  taskNote("P-0002", "title: Book the dentist\nstatus: done\nclosed: 2026-11-09"),
  taskNote("C-0003", "title: Dropped\nstatus: cancelled\nclosed: 2026-11-09"),
  { path: "02_Tasks/tasks/README.md", text: "---\ntitle: Not a task\n---\n" },
];

describe("openPersonalTasks", () => {
  it("lists open, waiting and in-progress tasks, soonest due first, then by priority", () => {
    expect(openPersonalTasks(NOTES)?.map((task) => task.id)).toEqual([
      "P-0003",
      "C-0001",
      "F-0001",
      "T-0002",
      "D-0002",
    ]);
  });

  it("reads each task's project from its frontmatter only", () => {
    const projects = openPersonalTasks(NOTES)?.map((task) => [task.id, task.project]);
    expect(projects).toContainEqual(["C-0001", "yard"]);
    expect(projects).toContainEqual(["P-0003", undefined]);
  });

  it("is null when the vault keeps no task notes", () => {
    expect(openPersonalTasks(null)).toBeNull();
  });
});

describe("noteProject", () => {
  it("unquotes the value", () => {
    expect(noteProject('---\nproject: "home & yard"\n---\n')).toBe("home & yard");
    expect(noteProject("---\nproject: 'garage'\n---\n")).toBe("garage");
  });

  it("is nothing when the key is empty, missing or outside the frontmatter", () => {
    expect(noteProject("---\nproject:\n---\n")).toBeUndefined();
    expect(noteProject("---\ntitle: x\n---\nproject: y\n")).toBeUndefined();
    expect(noteProject("project: y\n")).toBeUndefined();
  });
});

describe("personalStatusProps", () => {
  const note = (col?: string): Task => ({
    ...(parseTaskNote(taskNote("M-0001", "title: Call the bank\nstatus: open")) as Task),
    col,
  });
  const set = (status: Parameters<typeof personalStatusProps>[1], col?: string) =>
    personalStatusProps(note(col), status, "2026-12-03");

  it("closes a task set to `done` or `cancelled`", () => {
    expect(set("done", "doing")).toEqual({ status: "done", closed: "2026-12-03", column: null });
    expect(set("cancelled")).toEqual({ status: "cancelled", closed: "2026-12-03", column: null });
  });

  it("keeps the column, unless the column was Doing or Waiting", () => {
    expect(set("open", "on-hold")).toEqual({ status: "open", closed: null });
    expect(set("open", "doing")).toEqual({ status: "open", closed: null, column: null });
    expect(set("open")).toEqual({ status: "open", closed: null });
    expect(set("waiting", "on-hold")).toEqual({ status: "waiting", closed: null });
    expect(set("in-progress", "waiting")).toEqual({
      status: "in-progress",
      closed: null,
      column: null,
    });
  });
});

describe("vaultName", () => {
  it("is the folder's name", () => {
    expect(vaultName("/Users/x/mikevault", "x")).toBe("mikevault");
    expect(vaultName("/Users/x/mikevault//", "x")).toBe("mikevault");
    expect(vaultName("~/code/mikevault", "x")).toBe("mikevault");
  });

  it("reads the folder as Jarwin's Rust side does", () => {
    expect(vaultName(" /Users/x/mikevault \n", "x")).toBe("mikevault");
    expect(vaultName("/Users/x/mikevault/.", "x")).toBe("mikevault");
    expect(vaultName("/Users/x/mikevault/./", "x")).toBe("mikevault");
  });

  it("falls back when the folder has no name", () => {
    expect(vaultName(undefined, "mikevault")).toBe("mikevault");
    expect(vaultName("  ", "mikevault")).toBe("mikevault");
    expect(vaultName("/", "mikevault")).toBe("mikevault");
    expect(vaultName("/Users/x/..", "mikevault")).toBe("mikevault");
  });
});

describe("personalTasksState", () => {
  const notes = { ok: true as const, value: NOTES };

  it("is an error when the task notes cannot be read, saying whether Jarwin is running", () => {
    expect(
      personalTasksState(
        { ok: false, unreachable: true, error: "Jarwin is not running." },
        { ok: false, unreachable: true, error: "Jarwin is not running." },
        "2026-12-03",
      ),
    ).toEqual({
      kind: "error",
      message: "Jarwin is not running.",
      unreachable: true,
      vault: "mikevault",
    });
  });

  it("names the vault from Jarwin's settings", () => {
    const state = personalTasksState(
      notes,
      {
        ok: true,
        value: { personalVault: "/Users/me/code/homevault" },
      },
      "2026-12-03",
    );
    expect(state).toMatchObject({ kind: "ready", vault: "homevault", settingsError: null });
  });

  it("still lists the tasks when the settings cannot be read, under the default vault name", () => {
    const state = personalTasksState(
      notes,
      {
        ok: false,
        unreachable: false,
        error: "unknown command: settings",
      },
      "2026-12-03",
    );
    expect(state).toMatchObject({
      kind: "ready",
      vault: "mikevault",
      settingsError: "unknown command: settings",
    });
    expect(state.kind === "ready" ? state.tasks?.length : 0).toBe(5);
  });
});
