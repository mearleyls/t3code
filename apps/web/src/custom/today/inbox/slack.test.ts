import { describe, expect, it } from "vite-plus/test";

import type { JarwinResult } from "../../jarwinBridge";
import {
  type SlackStatus,
  type Unread,
  newestFirst,
  slackDate,
  slackWebLink,
  unreadBadge,
  unreadKey,
  unreadsState,
} from "./slack";

const u = (id: string, latest: string) => ({ id, latest }) as Unread;
const at = new Date("2026-12-18T12:00:00Z");
const ok = <T>(value: T): JarwinResult<T> => ({ ok: true, value });

describe("slack", () => {
  it("lists the newest conversation first", () => {
    const sorted = newestFirst([
      u("a", "1731500000.000100"),
      u("b", "1731600000.000001"),
      u("c", "1731500000.000200"),
    ]);
    expect(sorted.map((x) => x.id)).toEqual(["b", "c", "a"]);
  });

  it("reads a Slack timestamp as a date", () => {
    expect(slackDate("1731500000.000100").toISOString()).toBe("2024-11-13T12:13:20.000Z");
  });

  it("caps the unread badge at 10+", () => {
    expect(unreadBadge(9)).toBe("9");
    expect(unreadBadge(10)).toBe("10+");
  });

  it("shows a conversation marked read again once a newer message arrives", () => {
    expect(unreadKey(u("C1", "1731500000.000100"))).not.toBe(
      unreadKey(u("C1", "1731500000.000200")),
    );
  });
});

describe("slackWebLink", () => {
  it("turns Jarwin's slack:// link into Slack's https app redirect", () => {
    expect(slackWebLink("slack://channel?team=T0123&id=D0456")).toBe(
      "https://slack.com/app_redirect?channel=D0456&team=T0123",
    );
  });

  it("leaves out an empty team", () => {
    expect(slackWebLink("slack://channel?team=&id=C1")).toBe(
      "https://slack.com/app_redirect?channel=C1",
    );
  });

  it("keeps an https link as it is", () => {
    const permalink = "https://acme.slack.com/archives/C1/p1731500000000100";
    expect(slackWebLink(permalink)).toBe(permalink);
  });

  it("refuses links that name no conversation or use another scheme", () => {
    expect(slackWebLink("slack://channel?team=T1")).toBeNull();
    expect(slackWebLink("slack://user?team=T1&id=U1")).toBeNull();
    expect(slackWebLink("http://slack.com/app_redirect?channel=C1")).toBeNull();
    expect(slackWebLink("not a link")).toBeNull();
  });
});

describe("unreadsState", () => {
  it("is disconnected when Jarwin has no Slack workspace", () => {
    expect(unreadsState(ok<SlackStatus>({ team: null }), null, at)).toEqual({
      kind: "disconnected",
    });
  });

  it("passes on a failed read, saying whether Jarwin was reachable", () => {
    expect(
      unreadsState(
        ok({ team: "Acme" }),
        {
          ok: false,
          unreachable: false,
          error: "unknown command: slack_unreads",
        },
        at,
      ),
    ).toEqual({ kind: "error", message: "unknown command: slack_unreads", unreachable: false });
    expect(
      unreadsState({ ok: false, unreachable: true, error: "Jarwin is not running." }, null, at),
    ).toEqual({ kind: "error", message: "Jarwin is not running.", unreachable: true });
  });

  it("lists the unread conversations newest first once connected", () => {
    const state = unreadsState(
      ok({ team: "Acme" }),
      ok([u("old", "1731500000.000100"), u("new", "1731600000.000001")]),
      at,
    );
    expect(state.kind === "ready" && state.unreads.map((x) => x.id)).toEqual(["new", "old"]);
  });
});
