import { describe, expect, it } from "vitest";
import { formatSubscription, renderSubscription } from "../src/modules/subscriptions/service";
import type { Env } from "../src/types";

describe("subscription formatting", () => {
  it("formats plain text and JSON", () => {
    expect(formatSubscription(["vless://a", "trojan://b"], "txt").body).toBe("vless://a\ntrojan://b");
    expect(JSON.parse(formatSubscription(["vless://a"], "json").body).configs).toEqual(["vless://a"]);
  });
  it("base64 encodes UTF-8 text", () => {
    const result = formatSubscription(["vless://a"], "base64");
    expect(atob(result.body)).toBe("vless://a");
  });
});

describe("subscription publication eligibility", () => {
  it("only queries healthy configs from enabled, license-approved sources", async () => {
    const queries: string[] = [];
    const DB = {
      prepare(sql: string) {
        queries.push(sql);
        return {
          bind() { return this; },
          async first() {
            return {
              id: "sub-1",
              user_id: "user-1",
              format: "txt",
              max_configs: 10,
              expires_at: null,
              revoked_at: null,
              user_status: "active"
            };
          },
          async all() { return { results: [] }; }
        };
      }
    };
    const env = { DB } as unknown as Env;
    const result = await renderSubscription(env, "a".repeat(43));
    expect(result?.body).toBe("");
    expect(queries[1]).toContain("src.enabled = 1");
    expect(queries[1]).toContain("src.license_status = 'approved'");
    expect(queries[1]).toContain("cfg.status = 'healthy'");
    expect(queries[1]).toContain("cfg.tier = 'public'");
    expect(queries[1]).toContain("c.enabled = 1");
  });
});
