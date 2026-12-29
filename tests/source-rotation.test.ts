import { describe, expect, it } from "vitest";
import { selectFilesForSync } from "../src/modules/config-sources/discover";

describe("source file rotation", () => {
  it("prioritizes never-fetched and oldest files", () => {
    const files = [{ path: "a.txt" }, { path: "b.txt" }, { path: "c.txt" }];
    const history = [
      { path: "a.txt", last_fetched_at: "2026-12-29T12:00:00.000Z" },
      { path: "b.txt", last_fetched_at: "2026-12-29T10:00:00.000Z" }
    ];
    expect(selectFilesForSync(files, history, 3).map(file => file.path)).toEqual(["c.txt", "b.txt", "a.txt"]);
  });
  it("respects the per-run file limit", () => {
    const files = Array.from({ length: 60 }, (_, i) => ({ path: String(i).padStart(2, "0") + ".txt" }));
    expect(selectFilesForSync(files, [], 50)).toHaveLength(50);
  });
});
