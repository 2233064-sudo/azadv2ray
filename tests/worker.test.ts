import { describe, expect, it, vi } from "vitest";
import type { Env } from "../src/types";
import worker from "../src/index";

function fakeEnv(first: unknown = { ok: 1 }, shouldThrow = false): Env {
  return {
    APP_ENV: "test",
    PUBLIC_APP_NAME: "AZADV2RAY TEST",
    DB: {
      prepare: () => ({
        bind: () => ({
          first: shouldThrow ? vi.fn().mockRejectedValue(new Error("database unavailable")) : vi.fn().mockResolvedValue(first)
        }),
        first: shouldThrow ? vi.fn().mockRejectedValue(new Error("database unavailable")) : vi.fn().mockResolvedValue(first)
      })
    } as unknown as D1Database
  };
}

async function call(path: string, options: RequestInit = {}, env = fakeEnv()): Promise<Response> {
  const request = new Request("https://panel.example" + path, options);
  return worker.fetch!(request, env);
}

describe("Worker HTTP boundary", () => {
  it("uses per-response CSP nonces for inline script and style", async () => {
    const response = await call("/");
    const html = await response.text();
    const policy = response.headers.get("content-security-policy") ?? "";
    const scriptNonce = /<script nonce="([^"]+)">/.exec(html)?.[1];
    const styleNonce = /<style nonce="([^"]+)">/.exec(html)?.[1];
    expect(scriptNonce).toBeTruthy();
    expect(styleNonce).toBe(scriptNonce);
    expect(policy).toContain(`script-src 'nonce-${scriptNonce}'`);
    expect(policy).toContain(`style-src 'nonce-${styleNonce}'`);
    expect(policy).not.toContain("unsafe-inline");
    const secondResponse = await call("/");
    const secondHtml = await secondResponse.text();
    const secondNonce = /<script nonce="([^"]+)">/.exec(secondHtml)?.[1];
    expect(secondNonce).toBeTruthy();
    expect(secondNonce).not.toBe(scriptNonce);
  });

  it("reports healthy only when D1 responds", async () => {
    const response = await call("/api/v1/health");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ status: "ok", database: "connected", environment: "test" });
  });

  it("fails closed when D1 is unavailable", async () => {
    const response = await call("/api/v1/health", {}, fakeEnv(null, true));
    expect(response.status).toBe(503);
    await expect(response.json()).resolves.toMatchObject({ status: "degraded", database: "unavailable" });
  });

  it("rejects cross-origin authenticated state changes before database access", async () => {
    const response = await call("/api/v1/admin/users", {
      method: "POST",
      headers: {
        cookie: "__Host-azadv2ray_session=opaque-session-token-value",
        origin: "https://attacker.example",
        "content-type": "application/json"
      },
      body: "{}"
    }, fakeEnv(null, true));
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({ error: "same_origin_required" });
  });

  it("rejects authenticated state changes when the Origin header is absent", async () => {
    const response = await call("/api/v1/auth/logout", {
      method: "POST",
      headers: { cookie: "__Host-azadv2ray_session=opaque-session-token-value" },
      body: "{}"
    }, fakeEnv(null, true));
    expect(response.status).toBe(403);
  });

  it("does not expose admin routes without a valid session", async () => {
    const response = await call("/api/v1/admin/users", { method: "GET" }, fakeEnv(null));
    expect(response.status).toBe(401);
  });

  it("rejects login requests with a non-JSON content type", async () => {
    const response = await call("/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "text/plain" },
      body: "{}"
    });
    expect(response.status).toBe(415);
  });

  it("rejects oversized login bodies while streaming", async () => {
    const response = await call("/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "test@example.invalid", password: "x".repeat(5000) })
    });
    expect(response.status).toBe(413);
  });

  it("returns 404 for unknown routes", async () => {
    const response = await call("/not-a-route");
    expect(response.status).toBe(404);
  });
});
