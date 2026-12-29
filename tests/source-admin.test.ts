import { describe, expect, it } from "vitest";
import { canEnableSource, setSourceEnabled } from "../src/modules/config-sources/admin";
import type { Env } from "../src/types";

describe("source licensing gate", () => {
  it("requires approved status and documented evidence before enabling", () => {
    expect(canEnableSource("unknown", "Permission received in writing")).toBe(false);
    expect(canEnableSource("restricted", "Permission received in writing")).toBe(false);
    expect(canEnableSource("approved", null)).toBe(false);
    expect(canEnableSource("approved", "short")).toBe(false);
    expect(canEnableSource("approved", "Written permission reference 2026-01")).toBe(true);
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
          async first() { return { id: "proxy-atlas", license_status: "approved", license_evidence: "Written owner approval reference 2026-12" }; }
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
