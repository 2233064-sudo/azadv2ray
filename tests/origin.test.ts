import { describe, expect, it } from "vitest";
import { isSameOriginRequest } from "../src/security/origin";

describe("same-origin request validation", () => {
  it("accepts an exact same-origin browser request", () => {
    const request = new Request("https://panel.example/api/v1/admin/users", {
      method: "POST",
      headers: { origin: "https://panel.example" }
    });
    expect(isSameOriginRequest(request)).toBe(true);
  });

  it("rejects a different origin", () => {
    const request = new Request("https://panel.example/api/v1/admin/users", {
      method: "POST",
      headers: { origin: "https://attacker.example" }
    });
    expect(isSameOriginRequest(request)).toBe(false);
  });

  it("rejects a missing or opaque origin", () => {
    expect(isSameOriginRequest(new Request("https://panel.example/api/v1/admin/users", { method: "POST" }))).toBe(false);
    expect(isSameOriginRequest(new Request("https://panel.example/api/v1/admin/users", { method: "POST", headers: { origin: "null" } }))).toBe(false);
  });

  it("rejects malformed origins", () => {
    const request = new Request("https://panel.example/api/v1/admin/users", {
      method: "POST",
      headers: { origin: "not a valid origin" }
    });
    expect(isSameOriginRequest(request)).toBe(false);
  });
});
