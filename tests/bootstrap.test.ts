import { describe, expect, it } from "vitest";
import { bootstrapOwner } from "../src/modules/users/bootstrap";
import type { Env } from "../src/types";

function rateLimitEnv() {
  let attempts = 0;
  let blockedUntil: string | null = null;
  const env = {
    ADMIN_BOOTSTRAP_TOKEN: "a".repeat(40),
    DB: {
      prepare(sql: string) {
        return {
          bind() {
            return {
              first: async () => ({ blocked_until: blockedUntil }),
              run: async () => {
                if (sql.includes("INSERT INTO auth_rate_limits")) {
                  attempts++;
                  if (attempts >= 5) blockedUntil = new Date(Date.now() + 15 * 60_000).toISOString();
                }
                if (sql.includes("DELETE FROM auth_rate_limits")) {
                  attempts = 0;
                  blockedUntil = null;
                }
                return { meta: { changes: 1 } };
              }
            };
          }
        };
      }
    }
  } as unknown as Env;
  return { env, getAttempts: () => attempts };
}

describe("owner bootstrap", () => {
  it("fails closed when no bootstrap secret is configured", async () => {
    const env = {} as Env;
    await expect(bootstrapOwner(env, {
      email: "owner@example.com",
      password: "a-very-long-password",
      bootstrapToken: "anything"
    }, "127.0.0.1")).rejects.toThrow("Bootstrap authorization failed");
  });

  it("records invalid bootstrap tokens against the client address", async () => {
    const { env, getAttempts } = rateLimitEnv();
    await expect(bootstrapOwner(env, {
      email: "owner@example.com",
      password: "a-very-long-password",
      bootstrapToken: "b".repeat(40)
    }, "203.0.113.10")).rejects.toThrow("Bootstrap authorization failed");
    expect(getAttempts()).toBe(1);
  });

  it("validates the email format after bootstrap authorization", async () => {
    const { env } = rateLimitEnv();
    await expect(bootstrapOwner(env, {
      email: "not-an-email",
      password: "a-very-long-password",
      bootstrapToken: "a".repeat(40)
    }, "203.0.113.12")).rejects.toThrow("Invalid email");
  });

  it("blocks bootstrap after five invalid attempts in the rate window", async () => {
    const { env, getAttempts } = rateLimitEnv();
    for (let i = 0; i < 5; i++) {
      await expect(bootstrapOwner(env, {
        email: "owner@example.com",
        password: "a-very-long-password",
        bootstrapToken: "b".repeat(40)
      }, "203.0.113.11")).rejects.toThrow("Bootstrap authorization failed");
    }
    expect(getAttempts()).toBe(5);
    await expect(bootstrapOwner(env, {
      email: "owner@example.com",
      password: "a-very-long-password",
      bootstrapToken: "b".repeat(40)
    }, "203.0.113.11")).rejects.toThrow("Bootstrap temporarily blocked");
  });
});
