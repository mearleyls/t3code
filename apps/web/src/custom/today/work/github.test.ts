import { describe, expect, it } from "vite-plus/test";

import {
  type SearchItem,
  VIEW_STORAGE_KEY,
  type ViewStorage,
  pageFor,
  readView,
  repoName,
  riskOf,
  saveView,
} from "./github";

const item = (
  labels: string[],
  repository_url = "https://api.github.com/repos/loanstreet-usa/loanstreet",
): SearchItem => ({
  number: 15823,
  title: "Fix the rate",
  html_url: "https://github.com/loanstreet-usa/loanstreet/pull/15823",
  repository_url,
  updated_at: "2026-12-18T14:00:00Z",
  created_at: "2026-12-17T14:00:00Z",
  user: { login: "someone" },
  labels: labels.map((name) => ({ name })),
});

function memoryStorage(): ViewStorage & { readonly items: Map<string, string> } {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

describe("GitHub cards", () => {
  it("opens a loanstreet search in the repo's pull list and any other in GitHub's", () => {
    expect(pageFor('repo:loanstreet-usa/loanstreet is:pr label:"High Risk"')).toBe(
      "https://github.com/loanstreet-usa/loanstreet/pulls?q=is%3Apr%20label%3A%22High%20Risk%22",
    );
    expect(pageFor("is:pr is:open user-review-requested:@me")).toBe(
      "https://github.com/pulls?q=is%3Apr%20is%3Aopen%20user-review-requested%3A%40me",
    );
  });

  it("names the repo from the search's repository url", () => {
    expect(repoName(item([], "https://api.github.com/repos/mearleyls/jarwin"))).toBe("jarwin");
  });

  it("finds the risk label among the others, and none on an unlabeled pull", () => {
    expect(riskOf(item(["EN", "Medium Risk", "Bot approval is enough"]))).toEqual({
      label: "Medium Risk",
      risk: "medium",
    });
    expect(riskOf(item(["EN"]))).toBeNull();
  });

  it("remembers the review queue's view and falls back to the first one", () => {
    const storage = memoryStorage();
    expect(readView(storage)).toBe("risk");
    saveView("high", storage);
    expect(readView(storage)).toBe("high");
    storage.items.set(VIEW_STORAGE_KEY, "gone");
    expect(readView(storage)).toBe("risk");
    expect(readView(null)).toBe("risk");
    const blocked: ViewStorage = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(readView(blocked)).toBe("risk");
    expect(() => saveView("requested", blocked)).not.toThrow();
  });
});
