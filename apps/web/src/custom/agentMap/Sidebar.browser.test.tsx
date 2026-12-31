// oxlint-disable t3code/no-mock-soup-in-tests -- the real sidebar state modules need a live connection
import { scopedThreadKey, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import * as ThreadUndo from "@t3tools/client-runtime/state/thread-undo";
import {
  DEFAULT_CLIENT_SETTINGS,
  EnvironmentId,
  ProjectId,
  ProviderInstanceId,
  ThreadId,
} from "@t3tools/contracts";
import { AsyncResult, Atom } from "effect/reactivity";
import { describe, expect, it, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { act, render } from "../../../test/render";
import Sidebar from "../../components/Sidebar";
import { SidebarProvider } from "../../components/ui/sidebar";
import { useComposerDraftStore } from "../../composerDraftStore";
import { __setClientSettingsForTests, getClientSettings } from "../../hooks/useSettings";
import { useThreadRouteTarget } from "../../hooks/useThreadRouteTarget";
import appCss from "../../index.css?inline";
import { useRightPanelStore } from "../../rightPanelStore";
import {
  readEnvironmentServerConfigLoaded,
  useProjects,
  useQuietThreadShells,
  useServerConfigEnvironmentIds,
} from "../../state/entities";
import { environmentThreadShells } from "../../state/threads";
import { useOrchestrationCommand } from "../../state/use-orchestration-command";
import { makeThreadFixture } from "../../test-fixtures";
import type { Project } from "../../types";
import { useChildThreadFamily } from "./childThreadFamily";

vi.mock("../../state/entities", { spy: true });
vi.mock("./childThreadFamily", { spy: true });
vi.mock("../../hooks/useThreadRouteTarget", { spy: true });
vi.mock("../../state/use-orchestration-command", { spy: true });
vi.mock("../../components/sidebar/SidebarChrome", () => ({
  SidebarChromeHeader: () => null,
  SidebarChromeFooter: () => null,
}));

function project(id: string): Project {
  return {
    id: ProjectId.make(id),
    environmentId: EnvironmentId.make("local"),
    title: id,
    workspaceRoot: `/projects/${id}`,
    repositoryIdentity: null,
    defaultModelSelection: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    scripts: [],
  };
}

function threadShell(projectId: ProjectId, index: number): EnvironmentThreadShell {
  return makeThreadFixture({
    environmentId: EnvironmentId.make("local"),
    id: ThreadId.make(`thread-${index}`),
    projectId,
    title: `Thread ${index}`,
  });
}

async function useDesktopViewport() {
  const viewport = { width: window.innerWidth, height: window.innerHeight };
  await page.viewport(1280, 800);
  return { [Symbol.asyncDispose]: () => page.viewport(viewport.width, viewport.height) };
}

describe("sidebar expand and collapse", () => {
  it("opens and closes everything at once, one group, and one agent at any depth", async () => {
    await using _viewport = await useDesktopViewport();
    using stack = new DisposableStack();
    const previousSettings = getClientSettings();
    stack.defer(() => __setClientSettingsForTests(previousSettings));
    __setClientSettingsForTests({ ...DEFAULT_CLIENT_SETTINGS, sidebarWorkingShelfEnabled: false });
    stack.defer(() => localStorage.clear());
    localStorage.clear();
    const proj = project("t3code");
    const environmentId = proj.environmentId;
    const agent = (name: string, parent: string, status: "running" | "completed", extra = {}) =>
      makeThreadFixture({
        environmentId,
        projectId: proj.id,
        id: ThreadId.make(name),
        title: name,
        lineage: {
          rootThreadId: ThreadId.make("lead"),
          parentThreadId: ThreadId.make(parent),
          relationshipToParent: "subagent",
        },
        runtime: {
          status,
          activeRunId: null,
          providerInstanceId: ProviderInstanceId.make("codex"),
          providerName: "codex",
          lastError: null,
          updatedAt: "2026-06-20T00:05:00.000Z",
        },
        // A subagent settles when it finishes.
        settledOverride: status === "completed" ? "settled" : null,
        ...extra,
      });
    const thread = (name: string, group: string, extra = {}) =>
      makeThreadFixture({
        environmentId,
        projectId: proj.id,
        id: ThreadId.make(name),
        title: name,
        group: { id: group, name: group, icon: null } as never,
        ...extra,
      });
    vi.mocked(useProjects).mockReturnValue([proj]);
    vi.mocked(useServerConfigEnvironmentIds).mockReturnValue(new Set([environmentId]));
    vi.mocked(useQuietThreadShells).mockReturnValue([
      thread("lead", "Group one", { runningSubagentCount: 6 }),
      thread("other", "Group two", { runningSubagentCount: 0 }),
      thread("old", "Group three", {
        settledOverride: "settled",
        settledAt: "2026-01-01T00:00:00.000Z",
      }),
    ]);
    const family = [
      agent("reviewer", "lead", "completed"),
      agent("checker", "reviewer", "running"),
      agent("prober", "checker", "running"),
      ...["w1", "w2", "w3", "w4"].map((name) => agent(name, "lead", "running")),
      agent("gone", "lead", "completed"),
      // Unlike a running one, a result the user has not opened yet clears when they open it.
      agent("unread", "lead", "completed", {
        settledOverride: null,
        latestRun: { status: "completed", completedAt: "2026-06-20T00:05:00.000Z" },
        lastVisitedAt: "2026-06-20T00:01:00.000Z",
      }),
      agent("chat", "lead", "completed", {
        settledOverride: null,
        lineage: {
          rootThreadId: ThreadId.make("lead"),
          parentThreadId: ThreadId.make("lead"),
          relationshipToParent: "fork",
          sideChat: true,
        },
      }),
    ];
    // An idle session: its subagents, nested ones too, all finished.
    const finished = [
      agent("done", "other", "completed"),
      agent("nested", "done", "completed"),
      ...Array.from({ length: 24 }, (_, index) => agent(`past ${index}`, "nested", "completed")),
    ];
    const none: typeof family = [];
    vi.mocked(useChildThreadFamily).mockImplementation((ref) =>
      ref.threadId === "lead" ? family : ref.threadId === "other" ? finished : none,
    );
    stack.defer(() => vi.mocked(useChildThreadFamily).mockReset());
    vi.mocked(useThreadRouteTarget).mockReturnValue(null);

    await using screen = await render(
      <SidebarProvider>
        <div className="flex w-64 min-w-0 flex-col overflow-hidden">
          <Sidebar routeReveal={{ observedKey: null, pendingKey: null }} />
        </div>
      </SidebarProvider>,
    );
    const rows = () =>
      [
        ...screen.container.querySelectorAll<HTMLElement>(
          "[data-sidebar-row^='agent:']:not([aria-expanded], [data-sidebar-row$=':more'])",
        ),
      ]
        // Removed rows fade out as inert copies.
        .filter((row) => !row.closest("[inert]"))
        .map((row) => row.querySelector(".truncate")!.textContent);
    const sessions = () =>
      ["lead", "other", "old"].filter((name) =>
        [...screen.container.querySelectorAll("span")].some(
          (el) => el.textContent === name && !el.closest("[inert]"),
        ),
      );
    const press = async (name: string | RegExp) =>
      userEvent.click(screen.getByRole("button", { name, exact: true }).first());
    const toggle = (name: string) => press(`Side chats and subagents of ${name}`);
    const statusOf = (name: string) =>
      [
        ...screen.container.querySelectorAll<HTMLElement>(
          "[data-sidebar-row^='agent:']:not([aria-expanded], [data-sidebar-row$=':more'])",
        ),
      ]
        .find((row) => row.querySelector(".truncate")!.textContent === name)
        ?.querySelector("[role=img]")
        ?.getAttribute("aria-label");
    await expect.element(screen.getByText("lead", { exact: true }).first()).toBeVisible();
    expect(sessions()).toEqual(["lead", "other"]);
    const first = rows();
    expect(first[0], "side chats lead").toBe("chat");
    expect(first, "three subagents, no settled one").toHaveLength(4 + 2);
    expect(first).not.toContain("gone");
    expect(
      screen.container.querySelectorAll('[aria-label$="subagents of old"]'),
      "no control without children",
    ).toHaveLength(0);

    // Settled ones open only on request, also in an idle session.
    await press("1 settled");
    expect(rows()).toContain("gone");
    await press("1 settled");
    expect(rows()).toEqual(first);

    await press("Expand all");
    const open = rows();
    expect(open).toEqual(
      expect.arrayContaining(["chat", "w1", "w2", "w3", "w4", "unread", "reviewer", "prober"]),
    );
    expect(open).not.toContain("gone");
    expect(open).not.toContain("done");
    expect(sessions()).toEqual(["lead", "other", "old"]);

    // The chevron takes no room and the draft pencil sits on the right, so a title starts at the
    // same place with or without them.
    const drafts = useComposerDraftStore.getState();
    stack.defer(() => useComposerDraftStore.setState(drafts, true));
    await act(() =>
      drafts.setPrompt(scopeThreadRef(environmentId, ThreadId.make("old")), "Unsent prompt"),
    );
    const style = document.createElement("style");
    style.textContent = appCss;
    document.head.append(style);
    const start = (name: string) =>
      [...screen.container.querySelectorAll("span")]
        .find((el) => el.textContent === name && !el.closest("[inert]"))!
        .getBoundingClientRect().left;
    expect(start("lead")).toBe(start("old"));
    expect(
      screen.getByTestId("sidebar-draft-indicator-old").element().getBoundingClientRect().left,
    ).toBeGreaterThan(start("old"));
    expect(start("reviewer")).toBe(start("w1"));
    expect(start("w1"), "children are indented").toBeGreaterThan(start("lead"));
    style.remove();
    expect(statusOf("w1")).toBe("Working");
    expect(statusOf("unread")).toBe("Done");
    expect(statusOf("chat"), "nothing new").toBeUndefined();

    await toggle("checker");
    expect(rows()).not.toContain("prober");
    await toggle("lead");
    expect(rows()).toEqual([]);

    // Opening an idle session, its settled row, and its nested agents, in pages.
    await toggle("other");
    expect(rows()).toEqual([]);
    await press("1 settled");
    await toggle("done");
    await toggle("nested");
    const past = () => rows().filter((name) => name!.startsWith("past")).length;
    expect(past()).toBe(20);
    await press("Show 4 more");
    expect(past()).toBe(24);

    await press("Collapse all");
    expect(sessions()).toEqual([]);
    await press(/^Group one/);
    expect(sessions()).toEqual(["lead"]);
    expect(rows(), "one group opens, its agents stay closed").toEqual([]);
    await press(/^Settled/);
    expect(sessions(), "a group in a closed section was collapsed too").not.toContain("old");
  });
});

describe("sidebar side chats", () => {
  it("settles one from its row or all from the thread menu, and leaves subagents alone", async () => {
    await using _viewport = await useDesktopViewport();
    using stack = new DisposableStack();
    stack.defer(() => localStorage.clear());
    localStorage.clear();
    const style = document.createElement("style");
    style.textContent = appCss;
    document.head.append(style);
    stack.defer(() => style.remove());
    const proj = project("t3code");
    const environmentId = proj.environmentId;
    const lead = threadShell(proj.id, 0);
    const child = (name: string, sideChat: boolean, extra = {}) =>
      makeThreadFixture({
        environmentId,
        projectId: proj.id,
        id: ThreadId.make(name),
        title: name,
        lineage: {
          rootThreadId: lead.id,
          parentThreadId: lead.id,
          relationshipToParent: sideChat ? "fork" : "subagent",
          ...(sideChat ? { sideChat } : {}),
        },
        ...extra,
      });
    const settled = { settledOverride: "settled", settledAt: "2026-01-01T00:00:00.000Z" };
    const family = [
      child("one", true),
      child("two", true),
      child("past", true, settled),
      child("agent", false),
    ];
    const run = vi.fn().mockResolvedValue(AsyncResult.success(undefined));
    vi.mocked(useProjects).mockReturnValue([proj]);
    vi.mocked(useQuietThreadShells).mockReturnValue([lead]);
    vi.mocked(useServerConfigEnvironmentIds).mockReturnValue(new Set([environmentId]));
    vi.mocked(readEnvironmentServerConfigLoaded).mockReturnValue(true);
    vi.mocked(useOrchestrationCommand).mockReturnValue(run);
    vi.mocked(useThreadRouteTarget).mockReturnValue({
      kind: "server",
      threadRef: scopeThreadRef(environmentId, lead.id),
    });
    vi.mocked(useChildThreadFamily).mockReturnValue(family);
    // The real read, so the menu opens only if it looks the family up the way the app does.
    const threadsAtom = vi
      .spyOn(environmentThreadShells, "environmentThreadsAtom")
      .mockReturnValue(Atom.make([lead, ...family].map((shell) => shell.source)));
    const shellAtom = vi
      .spyOn(environmentThreadShells, "quietThreadShellAtom")
      .mockImplementation((ref) =>
        Atom.make(family.find((shell) => shell.id === ref?.threadId) ?? null),
      );
    stack.defer(() => {
      threadsAtom.mockRestore();
      shellAtom.mockRestore();
      vi.mocked(useServerConfigEnvironmentIds).mockReset();
      vi.mocked(readEnvironmentServerConfigLoaded).mockReset();
      vi.mocked(useOrchestrationCommand).mockReset();
      vi.mocked(useChildThreadFamily).mockReset();
      for (const { id } of family) {
        ThreadUndo.invalidate("settle", scopedThreadKey(scopeThreadRef(environmentId, id)));
      }
    });

    await using screen = await render(
      <SidebarProvider>
        <Sidebar routeReveal={{ observedKey: null, pendingKey: null }} />
      </SidebarProvider>,
    );
    const row = (name: string) =>
      page.elementLocator(
        screen.container.querySelector(`[data-sidebar-row="agent:local:${name}"]`)!.parentElement!,
      );
    await expect.element(screen.getByText("one", { exact: true })).toBeVisible();

    // The conversation open in the side panel is marked along with the session it belongs to.
    const panels = useRightPanelStore.getState();
    stack.defer(() => useRightPanelStore.setState(panels, true));
    const leadRef = scopeThreadRef(environmentId, lead.id);
    const marked = () =>
      [...screen.container.querySelectorAll("[data-sidebar-row^='agent:'][aria-current]")].map(
        (el) => el.querySelector(".truncate")!.textContent,
      );
    expect(marked(), "nothing is open").toEqual([]);
    await act(() => panels.openThread(leadRef, ThreadId.make("one")));
    expect(marked()).toEqual(["one"]);
    expect(
      getComputedStyle(row("one").element().querySelector("[aria-current]")!).backgroundColor,
    ).not.toBe(
      getComputedStyle(row("two").element().querySelector("[data-sidebar-row]")!).backgroundColor,
    );
    await act(() => panels.openThread(leadRef, ThreadId.make("agent")));
    expect(marked(), "follows the tab").toEqual(["agent"]);
    await act(() => panels.close(leadRef));
    expect(marked(), "a closed panel shows nothing").toEqual([]);

    expect(
      row("agent").getByRole("button", { name: "Settle thread", exact: true }).query(),
      "a subagent settles by itself",
    ).toBeNull();

    await userEvent.hover(row("one"));
    const settleIcon = row("one").getByRole("button", { name: "Settle thread" }).element();
    const statusSlot = screen.container.querySelector('[class*="group/sidebar-status-slot"]')!;
    expect(
      settleIcon.querySelector("svg")!.getBoundingClientRect().right,
      "ends where the session row's time and Settle end",
    ).toBeCloseTo(statusSlot.getBoundingClientRect().right, 1);
    await userEvent.click(row("one").getByRole("button", { name: "Settle thread", exact: true }));
    expect(run).toHaveBeenCalledExactlyOnceWith({ environmentId, input: { threadId: "one" } });

    run.mockClear();
    await userEvent.click(screen.getByRole("button", { name: "1 settled", exact: true }));
    await userEvent.hover(row("past"));
    await userEvent.click(
      row("past").getByRole("button", { name: "Un-settle thread", exact: true }),
    );
    expect(run).toHaveBeenCalledExactlyOnceWith({
      environmentId,
      input: { threadId: "past", reason: "user" },
    });

    run.mockClear();
    await userEvent.click(screen.getByText("Thread 0", { exact: true }), { button: "right" });
    await userEvent.click(page.getByText("Settle all side chats"));
    await expect
      .poll(() => run.mock.calls.map(([call]) => call.input.threadId).toSorted())
      .toEqual(["one", "two"]);
  });
});
