import { describe, expect, it } from "vitest";
import { selectFilesForSync } from "../src/modules/config-sources/discover";

describe("source file rotation", () => {
  it("prioritizes never-fetched and oldest files", () => {
    const files = [{ path: "a.txt", sha: "sha-a" }, { path: "b.txt", sha: "sha-b" }, { path: "c.txt", sha: "sha-c" }];
    const history = [
      { path: "a.txt", content_sha: "sha-a", status: "fetched", last_fetched_at: "2026-12-29T12:00:00.000Z" },
      { path: "b.txt", content_sha: "sha-b", status: "fetched", last_fetched_at: "2026-12-29T10:00:00.000Z" }
    ];
    expect(selectFilesForSync(files, history, 3).map(file => file.path)).toEqual(["c.txt", "b.txt", "a.txt"]);
  });
  it("prioritizes a file whose upstream SHA changed after a previous successful fetch", () => {
    const files = [
      { path: "unchanged.txt", sha: "same" },
      { path: "changed.txt", sha: "new-sha" }
    ];
    const history = [
      { path: "unchanged.txt", content_sha: "same", status: "fetched", last_fetched_at: "2026-12-29T08:00:00.000Z" },
      { path: "changed.txt", content_sha: "old-sha", status: "fetched", last_fetched_at: "2026-12-29T07:00:00.000Z" }
    ];
    expect(selectFilesForSync(files, history, 1).map(file => file.path)).toEqual(["changed.txt"]);
  });

  it("retries a file previously marked with a fetch error", () => {
    const files = [{ path: "failed.txt", sha: "same" }, { path: "ok.txt", sha: "same" }];
    const history = [
      { path: "failed.txt", content_sha: "same", status: "error", last_fetched_at: null },
      { path: "ok.txt", content_sha: "same", status: "fetched", last_fetched_at: "2026-12-29T07:00:00.000Z" }
    ];
    expect(selectFilesForSync(files, history, 1).map(file => file.path)).toEqual(["failed.txt"]);
  });

  it("respects the per-run file limit", () => {
    const files = Array.from({ length: 60 }, (_, i) => ({ path: String(i).padStart(2, "0") + ".txt", sha: "sha-" + i }));
    expect(selectFilesForSync(files, [], 50)).toHaveLength(50);
  });
});
