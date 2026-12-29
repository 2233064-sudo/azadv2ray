import { describe, expect, it } from "vitest";
import { normalizeFilePagination } from "../src/modules/config-sources/admin";

describe("source file pagination", () => {
  it("uses safe defaults and accepts bounded pages", () => {
    expect(normalizeFilePagination(null, null)).toEqual({ limit: 100, offset: 0 });
    expect(normalizeFilePagination("50", "200")).toEqual({ limit: 50, offset: 200 });
  });
  it("rejects unbounded or malformed page values", () => {
    expect(() => normalizeFilePagination("0", "0")).toThrow();
    expect(() => normalizeFilePagination("201", "0")).toThrow();
    expect(() => normalizeFilePagination("10", "-1")).toThrow();
    expect(() => normalizeFilePagination("10", "1.5")).toThrow();
  });
});
