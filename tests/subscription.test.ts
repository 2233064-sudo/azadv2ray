import { describe, expect, it } from "vitest";
import { formatSubscription } from "../src/modules/subscriptions/service";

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
