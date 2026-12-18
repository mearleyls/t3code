import { describe, expect, it } from "vite-plus/test";

import type { JarwinResult } from "../../jarwinBridge";
import { type Email, type GmailStatus, gmailUrl, inboxState, newestFirst, sender } from "./mail";

const mail = (id: string, date: string, fromName = "", fromEmail = "a@b.c"): Email => ({
  id,
  date,
  fromName,
  fromEmail,
  subject: "s",
  unread: false,
});

const at = new Date("2026-12-18T12:00:00Z");
const ok = <T>(value: T): JarwinResult<T> => ({ ok: true, value });
const connected = ok<GmailStatus>({ hasClient: true, email: "me@x.com" });

describe("mail", () => {
  it("lists the newest email first", () => {
    const sorted = newestFirst([
      mail("1", "2026-11-10T09:00:00Z"),
      mail("2", "2026-11-12T09:00:00Z"),
      mail("3", "2026-11-11T09:00:00Z"),
    ]);
    expect(sorted.map((m) => m.id)).toEqual(["2", "3", "1"]);
  });

  it("names the sender, or gives their address", () => {
    expect(sender(mail("1", "", "Huntress", "n@x"))).toBe("Huntress");
    expect(sender(mail("1", "", "", "n@x"))).toBe("n@x");
    expect(sender(mail("1", "", "", ""))).toBe("Unknown sender");
  });

  it("opens a thread in the connected Gmail account, wherever it was filed", () => {
    expect(gmailUrl("me@x.com", "18c2f0")).toBe(
      "https://mail.google.com/mail/?authuser=me%40x.com#all/18c2f0",
    );
  });
});

describe("inboxState", () => {
  it("is disconnected when Jarwin has a client but no signed-in account", () => {
    expect(inboxState(ok({ hasClient: true, email: null }), null, at)).toEqual({
      kind: "disconnected",
    });
  });

  it("passes on a failed status read, saying whether Jarwin was reachable", () => {
    expect(
      inboxState({ ok: false, unreachable: true, error: "Jarwin is not running." }, null, at),
    ).toEqual({ kind: "error", message: "Jarwin is not running.", unreachable: true });
  });

  it("passes on a failed inbox read once connected", () => {
    expect(
      inboxState(connected, { ok: false, unreachable: false, error: "Gmail said no" }, at),
    ).toEqual({ kind: "error", message: "Gmail said no", unreachable: false });
  });

  it("lists the connected account's inbox newest first", () => {
    const state = inboxState(
      connected,
      ok([mail("old", "2026-11-10T09:00:00Z"), mail("new", "2026-11-12T09:00:00Z")]),
      at,
    );
    expect(state.kind === "ready" && state.email).toBe("me@x.com");
    expect(state.kind === "ready" && state.mail.map((m) => m.id)).toEqual(["new", "old"]);
    expect(state.kind === "ready" && state.at).toBe(at);
  });
});
