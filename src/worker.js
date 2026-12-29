const SOURCES = [
  { id: "proxy-atlas", name: "Proxy Atlas", repository: "aradava/proxy-atlas", licenseStatus: "unknown", enabled: false },
  { id: "azadnet-clash", name: "AzadNet Clash", repository: "AzadNetCH/Clash", licenseStatus: "unknown", enabled: false },
  { id: "zeus", name: "ZEUS", repository: "panel-zeus/Z-E-U-S", licenseStatus: "restricted", enabled: false }
];
const headers = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" };
const json = (body, status=200) => new Response(JSON.stringify(body), {status, headers});
const page = () => new Response(`<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#101827"><title>AZADV2RAY</title><style>body{margin:0;background:#101827;color:#eef3fb;font-family:Tahoma,Arial,sans-serif}main{max-width:900px;margin:28px auto;padding:18px}.card{background:#1b293b;border:1px solid #35445a;border-radius:16px;padding:20px;margin:12px 0}.muted{color:#aab8ca}.pill{display:inline-block;padding:6px 12px;border-radius:20px;background:#34445c}a{color:#93c5fd}</style><main><h1>AZADV2RAY CONTROL CENTER</h1><p class="muted">سامانه مدیریت منابع و Subscription</p><section class="card"><h2>وضعیت پایه سامانه</h2><p>Worker آزمایشی فعال است. این نسخه هنوز پنل مدیریتی عملیاتی یا احراز هویت مدیر ندارد.</p><span class="pill">Foundation / Not production-ready</span></section><section class="card"><h3>اصول ایمنی</h3><p>منابع فاقد مجوز غیرفعال هستند. اعتبار ساختاری URI به معنی اتصال سالم نیست. هیچ کانفیگ آزمایش‌نشده‌ای منتشر نمی‌شود.</p></section><p><a href="/api/v1/health">وضعیت API</a> · <a href="/api/v1/sources">فهرست منابع</a></p></main></html>`, {headers:{"content-type":"text/html; charset=utf-8","cache-control":"no-store","x-content-type-options":"nosniff"}});
export default {
 async fetch(request, env) {
  const url = new URL(request.url);
  if (request.method==="GET" && url.pathname==="/") return page();
  if (request.method==="GET" && url.pathname==="/api/v1/health") {
   try {
    await env.DB.prepare("SELECT 1 AS ok").first();
    return json({app:"AZADV2RAY",environment:env.APP_ENV||"production",status:"ok",database:"connected",timestamp:new Date().toISOString()});
   } catch {
    return json({app:"AZADV2RAY",status:"degraded",database:"unavailable"},503);
   }
  }
  if (request.method==="GET" && url.pathname==="/api/v1/sources") return json({sources:SOURCES,publishableCount:0});
  if (url.pathname.startsWith("/api/v1/")) return json({error:"not_implemented",message:"API در حال توسعه است."},501);
  return json({error:"not_found"},404);
 },
 async scheduled() { /* Sync remains disabled until source licensing and authentication are complete. */ }
};
