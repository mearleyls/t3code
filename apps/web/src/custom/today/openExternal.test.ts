import { describe, expect, it } from "vite-plus/test";

import { openExternal } from "./openExternal";

describe("openExternal", () => {
  it("refuses links that are not http or https without trying to open them", async () => {
    for (const url of ["slack://channel?id=C1", "obsidian://open?vault=v", "not a url"]) {
      expect(await openExternal(url)).toEqual({
        ok: false,
        error: `Only http and https links open: ${url}`,
      });
    }
  });
});
