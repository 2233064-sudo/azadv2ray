import { describe, expect, it } from "vitest";
import { canEnableSource, setSourceEnabled } from "../src/modules/config-sources/admin";
import type { Env } from "../src/types";

describe("source licensing gate", () => {
  it("requires approved status and documented evidence before enabling", () => {
    expect(canEnableSource("unknown", "https://docs.example.org/permission/record", "2026-12-30", "owner-1")).toBe(false);
    expect(canEnableSource("restricted", "https://docs.example.org/permission/record", "2026-12-30", "owner-1")).toBe(false);
    expect(canEnableSource("approved", null, "2026-12-30", "owner-1")).toBe(false);
    expect(canEnableSource("approved", "short", "2026-12-30", "owner-1")).toBe(false);
    expect(canEnableSource("approved", "Written permission reference 2026-01", "2026-12-30", "owner-1")).toBe(false);
    expect(canEnableSource("approved", "http://docs.example.org/permission/record", "2026-12-30", "owner-1")).toBe(false);
    expect(canEnableSource("approved", "https://docs.example.org/permission/record", null, "owner-1")).toBe(false);
    expect(canEnableSource("approved", "https://docs.example.org/permission/record", "2026-12-30", null)).toBe(false);
    expect(canEnableSource("approved", "https://drive.google.com/file/d/real-document-id/view", "2026-12-30", "owner-1")).toBe(true);
  });
});

describe("source reactivation safety", () => {
  it("moves previously healthy configs back to review when a source is re-enabled", async () => {
    const batchSql: string[] = [];
    const DB = {
      prepare(sql: string) {
        return {
          sql,
          bind() { return this; },
          async first() { return { id: "proxy-atlas", license_status: "approved", license_evidence: "https://drive.google.com/file/d/real-document-id/view", license_reviewed_at: "2026-12-30", license_reviewed_by: "owner-1" }; }
        };
      },
      async batch(statements: Array<{ sql?: string }>) {
        batchSql.push(...statements.map(item => String(item.sql ?? "")));
        return statements.map(() => ({ meta: { changes: 1 } }));
      }
    };
    await setSourceEnabled({ DB } as unknown as Env, "proxy-atlas", true, "owner-1");
    expect(batchSql.some(sql => sql.includes("UPDATE configs SET status = 'review'"))).toBe(true);
  });
});
