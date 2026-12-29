import { describe, expect, it } from "vitest";
import { bootstrapOwner } from "../src/modules/users/bootstrap";
import type { Env } from "../src/types";

describe("owner bootstrap", () => {
  it("fails closed when no bootstrap secret is configured", async () => {
    const env = {} as Env;
    await expect(bootstrapOwner(env, {
      email: "owner@example.com",
      password: "a-very-long-password",
      bootstrapToken: "anything"
    })).rejects.toThrow("Bootstrap authorization failed");
  });
  it("rejects a mismatched bootstrap token before database access", async () => {
    const env = { ADMIN_BOOTSTRAP_TOKEN: "a".repeat(40) } as Env;
    await expect(bootstrapOwner(env, {
      email: "owner@example.com",
      password: "a-very-long-password",
      bootstrapToken: "b".repeat(40)
    })).rejects.toThrow("Bootstrap authorization failed");
  });
});
