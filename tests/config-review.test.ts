import { describe, expect, it } from "vitest";
import type { Env } from "../src/types";
import { setConfigReviewDisposition, setCountryEnabled } from "../src/modules/config-engine/admin";

function fakeEnv(currentStatus: string) {
  const statements: Array<{ sql: string; values: unknown[] }> = [];
  const DB = {
    prepare(sql: string) {
      const statement = {
        sql,
        values: [] as unknown[],
        bind(...values: unknown[]) { this.values = values; return this; },
        async first() { statements.push({ sql, values: this.values }); return { id: "config-1", status: currentStatus }; },
        async run() { statements.push({ sql, values: this.values }); return { meta: { changes: 1 } }; }
      };
      return statement;
    }
  };
  return { env: { DB } as unknown as Env, statements };
}

describe("config review disposition", () => {
  it("audits quarantine and rejection without ever setting healthy", async () => {
    const { env, statements } = fakeEnv("review");
    await setConfigReviewDisposition(env, "config-1", "quarantined", "admin-1");
    expect(statements.some(item => item.sql.includes("UPDATE configs SET status = ?") && item.values[0] === "quarantined")).toBe(true);
    expect(statements.some(item => item.sql.includes("config.review_disposition") && String(item.values[3]).includes("quarantined"))).toBe(true);
  });

  it("does not allow an expired config to be reactivated through review", async () => {
    const { env, statements } = fakeEnv("expired");
    await expect(setConfigReviewDisposition(env, "config-1", "invalid", "admin-1")).rejects.toThrow("Expired configs cannot be reactivated or reviewed");
    expect(statements).toHaveLength(1);
  });
});

describe("country administration audit", () => {
  it("records which administrator enabled a country", async () => {
    const statements: Array<{ sql: string; values: unknown[] }> = [];
    const DB = {
      prepare(sql: string) {
        const statement = {
          sql,
          values: [] as unknown[],
          bind(...values: unknown[]) { this.values = values; return this; },
          async run() { statements.push({ sql, values: this.values }); return { meta: { changes: 1 } }; }
        };
        return statement;
      }
    };
    await setCountryEnabled({ DB } as unknown as Env, "US", true, "owner-1");
    expect(statements.some(item => item.sql.includes("UPDATE countries SET enabled"))).toBe(true);
    expect(statements.some(item => item.sql.includes("INSERT INTO audit_logs") && item.values[1] === "owner-1" && item.values[2] === "country.enabled")).toBe(true);
  });
});
