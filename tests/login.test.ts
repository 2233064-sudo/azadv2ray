import { describe, expect, it } from "vitest";
import { login } from "../src/modules/users/auth";
import type { Env } from "../src/types";

describe("login rate limits", () => {
  it("checks an IP-wide bucket before looking up an account", async () => {
    let userLookupCount = 0;
    const env = {
      DB: {
        prepare(sql: string) {
          return {
            bind() {
              return {
                first: async () => {
                  if (sql.includes("FROM users")) userLookupCount++;
                  return { blocked_until: new Date(Date.now() + 60_000).toISOString() };
                },
                run: async () => ({ meta: { changes: 1 } })
              };
            }
          };
        }
      }
    } as unknown as Env;
    await expect(login(env, "user@example.com", "wrong-password", "203.0.113.20"))
      .rejects.toThrow("Too many attempts. Try again later.");
    expect(userLookupCount).toBe(0);
  });

  it("records failures in both the IP-wide and account-specific buckets", async () => {
    let inserts = 0;
    const env = {
      DB: {
        prepare(sql: string) {
          return {
            bind() {
              return {
                first: async () => null,
                run: async () => {
                  if (sql.includes("INSERT INTO auth_rate_limits")) inserts++;
                  return { meta: { changes: 1 } };
                }
              };
            }
          };
        }
      }
    } as unknown as Env;
    await expect(login(env, "user@example.com", "wrong-password", "203.0.113.21"))
      .rejects.toThrow("Invalid credentials");
    expect(inserts).toBe(2);
  });
});
