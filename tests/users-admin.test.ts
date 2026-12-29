import { describe, expect, it } from "vitest";
import { setManagedUserStatus } from "../src/modules/users/admin";
import type { Env } from "../src/types";

describe("managed user suspension", () => {
  it("revokes existing sessions when an account is blocked", async () => {
    const batched: Array<{ sql: string; values: unknown[] }> = [];
    const DB = {
      prepare(sql: string) {
        const statement = {
          sql,
          values: [] as unknown[],
          bind(...values: unknown[]) { this.values = values; return this; },
          async first() { return { id: "user-1", role: "user" }; }
        };
        return statement;
      },
      async batch(statements: Array<{ sql: string; values: unknown[] }>) {
        batched.push(...statements);
        return statements.map(() => ({ meta: { changes: 1 } }));
      }
    };
    await setManagedUserStatus({ DB } as unknown as Env, "user-1", "blocked", "admin-1", "admin");
    expect(batched.some(item => item.sql.includes("UPDATE users SET status"))).toBe(true);
    expect(batched.some(item => item.sql.includes("UPDATE sessions SET revoked_at") && item.values[1] === "user-1")).toBe(true);
    expect(batched.some(item => item.sql.includes("user.status_changed") && JSON.stringify(item.values).includes("sessionsRevoked"))).toBe(true);
  });

  it("does not revoke sessions when an account is activated", async () => {
    const batched: Array<{ sql: string; values: unknown[] }> = [];
    const DB = {
      prepare(sql: string) {
        return {
          sql,
          values: [] as unknown[],
          bind(...values: unknown[]) { this.values = values; return this; },
          async first() { return { id: "user-1", role: "user" }; }
        };
      },
      async batch(statements: Array<{ sql: string; values: unknown[] }>) {
        batched.push(...statements);
        return statements.map(() => ({ meta: { changes: 1 } }));
      }
    };
    await setManagedUserStatus({ DB } as unknown as Env, "user-1", "active", "owner-1", "owner");
    expect(batched.some(item => item.sql.includes("UPDATE sessions SET revoked_at"))).toBe(false);
  });
});
