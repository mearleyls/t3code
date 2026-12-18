import { describe, expect, it } from "vite-plus/test";

import { type Task, parseTaskNote, priorityTask, taskIdIn } from "./tasks";

const taskNote = (id: string, props: string) => ({
  path: `02_Tasks/tasks/${id}.md`,
  text: `---\ntype: task\nid: ${id}\n${props}\n---\n- Before the rain\n- [ ] a step\n`,
});

const NOTES = [
  taskNote("C-0001", 'title: Leaf-blow the deck\nstatus: open\nsection: "Yard & Home"'),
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

const byId = (id: string) =>
  parseTaskNote(NOTES.find((note) => note.path.endsWith(`${id}.md`)) ?? { path: "", text: "" });
const tasks = NOTES.flatMap((note) => parseTaskNote(note) ?? []);

describe("parseTaskNote", () => {
  it("reads the frontmatter and keeps the note's path", () => {
    expect(byId("C-0001")).toEqual({
      id: "C-0001",
      title: "Leaf-blow the deck",
      status: "todo",
      due: undefined,
      done: undefined,
      priority: undefined,
      col: undefined,
      path: "02_Tasks/tasks/C-0001.md",
      noteStatus: "open",
    });
  });

  it("reads a quoted title, the due date and the priority, and maps lowest to low", () => {
    expect(byId("P-0003")).toMatchObject({
      title: "Call the bank: mortgage",
      due: "2026-11-08",
      priority: "high",
    });
    expect(byId("D-0002")?.priority).toBe("low");
  });

  it("maps the status to a board status and a waiting task to the waiting column", () => {
    expect(byId("D-0002")).toMatchObject({
      status: "doing",
      col: undefined,
      noteStatus: "in-progress",
    });
    expect(byId("F-0001")).toMatchObject({ status: "todo", col: "waiting", noteStatus: "waiting" });
    expect(byId("T-0002")).toMatchObject({ status: "todo", col: "on-hold" });
    expect(byId("P-0002")).toMatchObject({ status: "done", done: "2026-11-09" });
  });

  it("skips cancelled tasks, notes not marked type: task, and notes with no ID or frontmatter", () => {
    expect(byId("C-0003")).toBeUndefined();
    expect(byId("README")).toBeUndefined();
    const noId = "---\ntype: task\ntitle: No ID\nstatus: open\n---\n";
    expect(parseTaskNote({ path: "x.md", text: noId })).toBeUndefined();
    expect(parseTaskNote({ path: "x.md", text: "type: task\nid: P-0001\n" })).toBeUndefined();
  });
});

describe("taskIdIn", () => {
  it("finds the first task ID in a line, whatever its letter", () => {
    expect(taskIdIn("**M-0122 · DS-646** — run it, then S-0041")).toBe("M-0122");
    expect(taskIdIn("then N-0007")).toBe("N-0007");
    expect(taskIdIn("EN-1642 and #13651")).toBeUndefined();
    expect(taskIdIn("XM-0122 or M-01")).toBeUndefined();
  });
});

describe("priorityTask", () => {
  it("finds the open task an item names", () => {
    expect(priorityTask("**C-0001** — finish the deck", tasks)).toMatchObject({
      id: "C-0001",
      closed: false,
      task: { path: "02_Tasks/tasks/C-0001.md" },
    });
  });

  it("says when the task an item names is closed", () => {
    expect(priorityTask("**P-0002** — booked", tasks)).toMatchObject({
      id: "P-0002",
      closed: true,
    });
  });

  it("prefers an open task over a closed one with the same ID", () => {
    const reopened: Task = { ...(byId("P-0002") as Task), status: "todo", noteStatus: "open" };
    expect(priorityTask("P-0002", [byId("P-0002") as Task, reopened])?.closed).toBe(false);
  });

  it("finds nothing for an item naming no task, a task the vault lacks, or with no tasks read", () => {
    expect(priorityTask("Review PR 318", tasks)).toBeNull();
    expect(priorityTask("**M-0777** — gone", tasks)).toBeNull();
    expect(priorityTask("**C-0001**", null)).toBeNull();
  });
});
