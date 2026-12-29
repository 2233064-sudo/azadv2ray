import type { Env } from "./types";
import { bootstrapOwner } from "./modules/users/bootstrap";
import { listManagedSources, approveSourceLicense, setSourceEnabled } from "./modules/config-sources/admin";
import { syncApprovedSource } from "./modules/config-sources/sync";
import { login, currentUser, logout, sessionCookie, clearSessionCookie, readSessionCookie } from "./modules/users/auth";
import { SOURCE_REGISTRY, publishableSources } from "./modules/config-sources/registry";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extraHeaders } });
}
function html(): Response {
  return new Response(`<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>AZADV2RAY</title><style>
  :root{font-family:Tahoma,Arial,sans-serif;color-scheme:light dark}body{margin:0;background:#101827;color:#eef3fb}main{max-width:900px;margin:32px auto;padding:20px}.card{background:#1b293b;border:1px solid #35445a;border-radius:16px;padding:20px;margin:12px 0}.muted{color:#aab8ca}.pill{display:inline-block;padding:6px 12px;border-radius:20px;background:#34445c}
  </style><main><h1>AZADV2RAY CONTROL CENTER</h1><p class="muted">سامانه مدیریت منابع و Subscription</p><section class="card"><h2>وضعیت پایه سامانه</h2><p>رابط اولیه فعال است. این نسخه هنوز پنل مدیریتی عملیاتی یا احراز هویت مدیر ندارد.</p><span class="pill">Foundation / Not production-ready</span></section><section class="card"><h3>اصول ایمنی</h3><p>منابع فاقد مجوز غیرفعال هستند. اعتبار ساختاری URI به معنی اتصال سالم نیست. هیچ کانفیگ آزمایش‌نشده‌ای منتشر نمی‌شود.</p></section><p><a href="/api/v1/health">وضعیت API</a></p></main></html>`, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/") return html();
    if (request.method === "GET" && url.pathname === "/api/v1/health") {
      let db = "unavailable";
      try { await env.DB.prepare("SELECT 1 AS ok").first(); db = "connected"; } catch { /* fail closed */ }
      return json({ app: "AZADV2RAY", environment: env.APP_ENV, status: db === "connected" ? "ok" : "degraded", database: db, timestamp: new Date().toISOString() }, db === "connected" ? 200 : 503);
    }
    if (request.method === "GET" && url.pathname === "/api/v1/sources") {
      return json({ sources: SOURCE_REGISTRY.map(s => ({ ...s, publishable: s.enabled && s.licenseStatus === "approved" })), publishableCount: publishableSources().length });
    }
    if (request.method === "POST" && url.pathname === "/api/v1/auth/login") {
      if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
        return json({ error: "content_type_must_be_json" }, 415);
      }
      const declaredLength = Number(request.headers.get("content-length") ?? "0");
      if (declaredLength > 4096) return json({ error: "request_too_large" }, 413);
      let body: Record<string, unknown>;
      try {
        const raw = await request.text();
        if (raw.length > 4096) return json({ error: "request_too_large" }, 413);
        body = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        return json({ error: "invalid_json" }, 400);
      }
      if (typeof body.email !== "string" || typeof body.password !== "string") {
        return json({ error: "email_and_password_required" }, 400);
      }
      try {
        const result = await login(env, body.email, body.password, request.headers.get("cf-connecting-ip") ?? "unknown");
        return json({ ok: true }, 200, { "set-cookie": sessionCookie(result.token) });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Invalid credentials";
        return json({ error: message }, message.startsWith("Too many attempts") ? 429 : 401);
      }
    }
    if (request.method === "GET" && url.pathname === "/api/v1/auth/me") {
      const user = await currentUser(env, readSessionCookie(request));
      return user ? json({ user }) : json({ error: "unauthorized" }, 401);
    }
    if (request.method === "POST" && url.pathname === "/api/v1/auth/logout") {
      await logout(env, readSessionCookie(request));
      return json({ ok: true }, 200, { "set-cookie": clearSessionCookie() });
    }
    if (request.method === "POST" && url.pathname === "/api/v1/admin/bootstrap") {
      if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
        return json({ error: "content_type_must_be_json" }, 415);
      }
      const declaredLength = Number(request.headers.get("content-length") ?? "0");
      if (declaredLength > 4096) return json({ error: "request_too_large" }, 413);
      let body: Record<string, unknown>;
      try {
        const raw = await request.text();
        if (raw.length > 4096) return json({ error: "request_too_large" }, 413);
        body = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        return json({ error: "invalid_json" }, 400);
      }
      if (typeof body.email !== "string" || typeof body.password !== "string") {
        return json({ error: "email_and_password_required" }, 400);
      }
      try {
        const result = await bootstrapOwner(env, {
          email: body.email,
          password: body.password,
          bootstrapToken: request.headers.get("x-bootstrap-token") ?? ""
        });
        return json({ ok: true, userId: result.userId }, 201);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Bootstrap failed";
        const status = message === "Bootstrap authorization failed" ? 401
          : message === "Bootstrap is already closed" ? 409 : 400;
        return json({ error: message }, status);
      }
    }
    if (url.pathname.startsWith("/api/v1/admin/")) {
      const actor = await currentUser(env, readSessionCookie(request));
      if (!actor || (actor.role !== "owner" && actor.role !== "admin")) {
        return json({ error: "unauthorized" }, 401);
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/sources") {
        return json({ sources: await listManagedSources(env) });
      }
      const licenseMatch = /^\\/api\\/v1\\/admin\\/sources\\/([a-z0-9-]+)\\/license$/.exec(url.pathname);
      if (request.method === "POST" && licenseMatch) {
        if (actor.role !== "owner") return json({ error: "owner_required" }, 403);
        let body: Record<string, unknown>;
        try {
          const raw = await request.text();
          if (raw.length > 4096) return json({ error: "request_too_large" }, 413);
          body = JSON.parse(raw) as Record<string, unknown>;
        } catch { return json({ error: "invalid_json" }, 400); }
        if (typeof body.evidence !== "string") return json({ error: "license_evidence_required" }, 400);
        try {
          await approveSourceLicense(env, licenseMatch[1] ?? "", body.evidence, actor.id);
          return json({ ok: true, enabled: false });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "source_update_failed" }, 400);
        }
      }
      const enableMatch = /^\\/api\\/v1\\/admin\\/sources\\/([a-z0-9-]+)\\/enable$/.exec(url.pathname);
      if (request.method === "POST" && enableMatch) {
        let body: Record<string, unknown>;
        try {
          const raw = await request.text();
          if (raw.length > 2048) return json({ error: "request_too_large" }, 413);
          body = JSON.parse(raw) as Record<string, unknown>;
        } catch { return json({ error: "invalid_json" }, 400); }
        if (typeof body.enabled !== "boolean") return json({ error: "enabled_boolean_required" }, 400);
        try {
          await setSourceEnabled(env, enableMatch[1] ?? "", body.enabled, actor.id);
          return json({ ok: true, enabled: body.enabled });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "source_update_failed" }, 409);
        }
      }
      const syncMatch = /^\\/api\\/v1\\/admin\\/sources\\/([a-z0-9-]+)\\/sync$/.exec(url.pathname);
      if (request.method === "POST" && syncMatch) {
        try {
          const result = await syncApprovedSource(env, syncMatch[1] ?? "");
          return json(result, 200);
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "source_sync_failed" }, 409);
        }
      }
      return json({ error: "admin_route_not_found" }, 404);
    }
    if (request.method === "GET" && url.pathname.startsWith("/api/v1/")) {
      return json({ error: "not_implemented", message: "این API هنوز پیاده‌سازی نشده است." }, 501);
    }
    return json({ error: "not_found" }, 404);
  },
  async scheduled(_event: ScheduledController, _env: Env, _ctx: ExecutionContext): Promise<void> {
    // Intentionally no source synchronization until licensing and admin controls are implemented.
  }
} satisfies ExportedHandler<Env>;
