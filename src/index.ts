import type { Env } from "./types";
import { SOURCE_REGISTRY, publishableSources } from "./modules/config-sources/registry";

const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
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
    if (request.method === "GET" && url.pathname.startsWith("/api/v1/")) {
      return json({ error: "not_implemented", message: "این API هنوز پیاده‌سازی نشده است." }, 501);
    }
    return json({ error: "not_found" }, 404);
  },
  async scheduled(_event: ScheduledController, _env: Env, _ctx: ExecutionContext): Promise<void> {
    // Intentionally no source synchronization until licensing and admin controls are implemented.
  }
} satisfies ExportedHandler<Env>;
