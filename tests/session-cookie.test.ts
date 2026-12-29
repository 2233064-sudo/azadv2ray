import { describe, expect, it } from "vitest";
import { clearSessionCookie, readSessionCookie, sessionCookie } from "../src/modules/users/auth";

describe("session cookie helpers", () => {
  it("sets a secure host-only session cookie", () => {
    const cookie = sessionCookie("opaque-token");
    expect(cookie).toContain("__Host-azadv2ray_session=");
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Path=/");
  });
  it("reads only the named session cookie and clears it on logout", () => {
    const request = new Request("https://example.test/", {
      headers: { cookie: "theme=dark; __Host-azadv2ray_session=abc123; other=value" }
    });
    expect(readSessionCookie(request)).toBe("abc123");
    expect(clearSessionCookie()).toContain("Max-Age=0");
  });
});
