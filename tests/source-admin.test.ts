import { describe, expect, it } from "vitest";
import { canEnableSource } from "../src/modules/config-sources/admin";

describe("source licensing gate", () => {
  it("requires approved status and documented evidence before enabling", () => {
    expect(canEnableSource("unknown", "Permission received in writing")).toBe(false);
    expect(canEnableSource("restricted", "Permission received in writing")).toBe(false);
    expect(canEnableSource("approved", null)).toBe(false);
    expect(canEnableSource("approved", "short")).toBe(false);
    expect(canEnableSource("approved", "Written permission reference 2026-01")).toBe(true);
  });
});
