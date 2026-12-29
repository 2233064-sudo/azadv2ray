import type { Env } from "./types";
import { bootstrapOwner } from "./modules/users/bootstrap";
import { listManagedSources, approveSourceLicense, setSourceEnabled, publicSourceSummary, listSourceFiles, normalizeFilePagination } from "./modules/config-sources/admin";
import { syncApprovedSource } from "./modules/config-sources/sync";
import { getAdminOverview, listConfigReview, listCountryStats, setCountryEnabled, setConfigReviewDisposition } from "./modules/config-engine/admin";
import { login, currentUser, logout, changeOwnPassword, sessionCookie, clearSessionCookie, readSessionCookie } from "./modules/users/auth";
import { isSameOriginRequest } from "./security/origin";
import { readJsonObject, RequestBodyError } from "./security/request-body";
import { listManagedUsers, createManagedUser, setManagedUserStatus } from "./modules/users/admin";
import { issueSubscription, revokeSubscription, renderSubscription, listSubscriptions, type SubscriptionFormat } from "./modules/subscriptions/service";


const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" };
function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...extraHeaders } });
}
function bodyFailure(error: unknown): Response {
  if (error instanceof RequestBodyError) return json({ error: error.code }, error.status);
  return json({ error: "invalid_json" }, 400);
}
function html(): Response {
  const nonceBytes = crypto.getRandomValues(new Uint8Array(16));
  const nonce = btoa(String.fromCharCode(...nonceBytes));
  const page = `<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><title>AZADV2RAY | پنل مدیریت</title>
<style nonce="${nonce}">
:root{font-family:Tahoma,Arial,sans-serif;color-scheme:dark;background:#0b1220;color:#f5f7fb;font-size:18px}
*{box-sizing:border-box}body{margin:0;background:#0b1220;color:#f5f7fb;line-height:1.7}
main{width:min(980px,100%);margin:auto;padding:20px}
h1{font-size:clamp(25px,5vw,36px);margin:8px 0}h2{font-size:24px;margin:0 0 12px}
p{margin:8px 0}.muted{color:#bdc9da}.card{background:#152238;border:1px solid #34445f;border-radius:16px;padding:20px;margin:16px 0}
input,textarea,button{font:inherit;border-radius:10px;width:100%;padding:13px;margin:6px 0}
input,textarea{background:#0d1728;color:#fff;border:1px solid #62728c}
button{border:0;background:#2563eb;color:#fff;font-weight:bold;cursor:pointer;min-height:50px}
button.secondary{background:#34445f}button.danger{background:#9f3030}
label{display:block;font-weight:bold;margin-top:8px}.status{padding:10px;border-radius:10px;background:#243550;margin:12px 0;white-space:pre-wrap}
.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}
.source{border:1px solid #465a78;border-radius:12px;padding:14px;margin:12px 0;background:#101c30}
.source h3{margin:0 0 6px;font-size:21px;overflow-wrap:anywhere}
small{color:#c3cede;overflow-wrap:anywhere}.hidden{display:none!important}
.actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px}
a{color:#9bc5ff}button:focus,input:focus,textarea:focus{outline:3px solid #facc15;outline-offset:2px}
</style></head>
<body><main>
<header><h1>AZADV2RAY</h1><p class="muted">مرکز مدیریت منابع و کانفیگ‌ها</p></header>
<div id="status" class="status" role="status" aria-live="polite">در حال بررسی وضعیت سامانه…</div>
<section id="auth" class="grid">
  <div class="card"><h2>ورود مدیر</h2>
    <form id="loginForm">
      <label for="email">ایمیل مدیر</label><input id="email" type="email" autocomplete="username" required>
      <label for="password">رمز عبور</label><input id="password" type="password" autocomplete="current-password" required>
      <button type="submit">ورود امن</button>
    </form>
  </div>
  <div class="card"><h2>راه‌اندازی مدیر اصلی</h2>
    <p class="muted">فقط یک بار قابل انجام است. ابتدا راز یک‌بارمصرف را در Cloudflare به‌عنوان Secret با نام <b>ADMIN_BOOTSTRAP_TOKEN</b> تنظیم کنید.</p>
    <form id="bootstrapForm">
      <label for="bootstrapEmail">ایمیل مدیر اصلی</label><input id="bootstrapEmail" type="email" required>
      <label for="bootstrapPassword">رمز عبور حداقل ۱۲ کاراکتر</label><input id="bootstrapPassword" type="password" minlength="12" required>
      <label for="bootstrapToken">راز یک‌بارمصرف Cloudflare</label><input id="bootstrapToken" type="password" autocomplete="off" required>
      <button type="submit">ایجاد مدیر اصلی</button>
    </form>
  </div>
</section>
<section id="dashboard" class="hidden">
  <div class="card">
    <div class="actions"><button id="refresh" class="secondary">به‌روزرسانی منابع</button><button id="logout" class="danger">خروج امن</button></div>
    <h2>نمای کلی سامانه</h2><div id="overview" class="grid"></div><h2>مدیریت منابع</h2><p class="muted">منابع فقط پس از ثبت مدرک مجوز و تأیید مدیر اصلی قابل فعال‌سازی‌اند.</p>
    <div id="sources"></div><h2>تاریخچه همگام‌سازی</h2><div id="syncHistory"></div><h2>کشورها</h2><div id="countries"></div><h2>کانفیگ‌های نیازمند بررسی</h2><div id="configs"></div>
    <h2>مدیریت کاربران</h2>
    <form id="createUserForm" class="source">
      <label for="newUserEmail">ایمیل کاربر</label><input id="newUserEmail" type="email" required>
      <label for="newUserPassword">رمز اولیه (حداقل ۱۲ کاراکتر)</label><input id="newUserPassword" type="password" minlength="12" required>
      <label for="newUserRole">نقش</label><select id="newUserRole"><option value="user">کاربر</option><option value="admin">مدیر</option></select>
      <label for="newUserStatus">وضعیت</label><select id="newUserStatus"><option value="pending">در انتظار تأیید</option><option value="active">فعال</option></select>
      <button type="submit">ایجاد کاربر</button>
    </form><div id="users"></div>
    <h2>مدیریت اشتراک‌ها</h2>
    <form id="createSubscriptionForm" class="source">
      <label for="subUserId">کاربر</label><select id="subUserId" required></select>
      <label for="subFormat">قالب خروجی</label><select id="subFormat"><option value="txt">متن</option><option value="base64">Base64</option><option value="json">JSON</option></select>
      <label for="subMax">حداکثر کانفیگ</label><input id="subMax" type="number" min="1" max="500" value="50" required>
      <label for="subExpiry">تاریخ انقضا (اختیاری)</label><input id="subExpiry" type="datetime-local">
      <button type="submit">ساخت اشتراک</button>
    </form><div id="newSubscription" class="status hidden"></div><div id="subscriptions"></div>
    <h2>امنیت حساب</h2>
    <form id="changePasswordForm" class="source">
      <label for="currentPassword">رمز فعلی</label><input id="currentPassword" type="password" required>
      <label for="newPassword">رمز جدید</label><input id="newPassword" type="password" minlength="12" required>
      <button type="submit">تغییر رمز عبور</button>
    </form>
  </div>
</section>
<footer class="muted"><small>اعتبار ساختاری کانفیگ به معنی اتصال سالم نیست. هیچ کانفیگی بدون آزمون مستقل سالم اعلام نمی‌شود.</small></footer>
</main>
<script nonce="${nonce}">
const statusBox=document.getElementById("status");
function status(message){statusBox.textContent=message;}
async function api(path,options){
  const response=await fetch(path,{credentials:"same-origin",...options,headers:{"content-type":"application/json",...(options&&options.headers||{})}});
  let data={};try{data=await response.json();}catch{}
  if(!response.ok)throw new Error(data.error||("HTTP "+response.status));
  return data;
}
function button(label,action,kind){
  const el=document.createElement("button");el.type="button";el.textContent=label;if(kind)el.className=kind;el.addEventListener("click",action);return el;
}
async function loadSources(){
  const data=await api("/api/v1/admin/sources");
  const container=document.getElementById("sources");container.replaceChildren();
  for(const source of data.sources){
    const card=document.createElement("article");card.className="source";
    const title=document.createElement("h3");title.textContent=source.name+" ("+source.id+")";card.append(title);
    const meta=document.createElement("small");meta.textContent=source.repository+" | وضعیت مجوز: "+source.license_status+" | فعال: "+(source.enabled?"بله":"خیر")+" | آخرین بررسی: "+(source.last_checked_at||"ندارد")+" | آخرین موفق: "+(source.last_success_at||"ندارد");card.append(meta);
    const evidence=document.createElement("p");evidence.textContent="مدرک مجوز: "+(source.license_evidence||"ثبت نشده");card.append(evidence);
    const actions=document.createElement("div");actions.className="actions";
    const inventory=document.createElement("div");inventory.className="source";inventory.hidden=true;
    if(window.azadv2rayRole==="owner"){
      const field=document.createElement("textarea");field.rows=2;field.placeholder="شرح یا نشانی مدرک اجازه کتبی را وارد کنید";card.append(field);
      actions.append(button("ثبت تأیید مجوز",async()=>{try{await api("/api/v1/admin/sources/"+encodeURIComponent(source.id)+"/license",{method:"POST",body:JSON.stringify({evidence:field.value})});status("مجوز ثبت شد؛ منبع همچنان غیرفعال است.");await loadSources();}catch(e){status(e.message);}}));
    }
    actions.append(button(source.enabled?"غیرفعال‌سازی":"فعال‌سازی",async()=>{try{await api("/api/v1/admin/sources/"+encodeURIComponent(source.id)+"/enable",{method:"POST",body:JSON.stringify({enabled:!source.enabled})});status("وضعیت منبع به‌روزرسانی شد.");await loadSources();}catch(e){status(e.message);}}));
    let fileOffset=0;
    const filePageSize=50;
    const renderFilePage=async()=>{
      try{
        const result=await api("/api/v1/admin/sources/"+encodeURIComponent(source.id)+"/files?limit="+filePageSize+"&offset="+fileOffset,{method:"GET",headers:{}});
        inventory.hidden=false;inventory.replaceChildren();
        const summary=document.createElement("p");summary.textContent="تعداد فایل‌های ثبت‌شده: "+result.total+" | نمایش: "+(result.total?fileOffset+1:0)+" تا "+(fileOffset+result.files.length)+" از "+result.total;inventory.append(summary);
        result.files.forEach(file=>{
          const line=document.createElement("small");line.textContent=file.path+" | "+file.status+" | "+file.size_bytes+" bytes | آخرین دریافت: "+(file.last_fetched_at||"هنوز دریافت نشده")+(file.last_error?" | خطا: "+file.last_error:"");
          const wrapper=document.createElement("p");wrapper.append(line);inventory.append(wrapper);
        });
        if(!result.files.length){const empty=document.createElement("p");empty.textContent="هنوز فایل منبعی ثبت نشده است.";inventory.append(empty);}
        const controls=document.createElement("div");controls.className="actions";
        if(fileOffset>0)controls.append(button("صفحه قبل",async()=>{fileOffset=Math.max(0,fileOffset-filePageSize);await renderFilePage();},"secondary"));
        if(fileOffset+result.files.length<result.total)controls.append(button("صفحه بعد",async()=>{fileOffset+=filePageSize;await renderFilePage();},"secondary"));
        inventory.append(controls);
      }catch(e){status(e.message);}
    };
    actions.append(button("نمایش فایل‌های منبع",async()=>{fileOffset=0;await renderFilePage();},"secondary"));
    actions.append(button("همگام‌سازی",async()=>{try{const result=await api("/api/v1/admin/sources/"+encodeURIComponent(source.id)+"/sync",{method:"POST",body:"{}"});status("همگام‌سازی "+(result.status==="partial"?"ناقص":"کامل")+" شد. کشف: "+result.discovered+" | ثبت جدید: "+result.inserted+" | فایل‌های دریافت‌شده: "+result.filesFetched+" | خطاها: "+(result.filesFailed||0));await loadSyncHistory();await loadOverview();}catch(e){status(e.message);}}));
    card.append(actions,inventory);container.append(card);
  }
  if(!data.sources.length)container.textContent="هنوز منبعی ثبت نشده است.";
}
async function loadSyncHistory(){
  const data=await api("/api/v1/admin/sync-history",{method:"GET",headers:{}});
  const container=document.getElementById("syncHistory");container.replaceChildren();
  if(!data.history.length){container.textContent="هنوز همگام‌سازی ثبت نشده است.";return;}
  data.history.forEach(item=>{
    const card=document.createElement("article");card.className="source";
    const title=document.createElement("h3");title.textContent=item.source_id+" | "+item.status;
    const meta=document.createElement("small");meta.textContent="شروع: "+item.started_at+" | پایان: "+(item.finished_at||"در حال اجرا")+" | فایل‌ها: "+item.fetched_count+" | کانفیگ‌های کشف‌شده: "+item.discovered_count+" | خطاها: "+item.error_count;
    const summary=document.createElement("p");summary.textContent=item.summary||"بدون توضیح";
    card.append(title,meta,summary);container.append(card);
  });
}
async function loadOverview(){
  const data=await api("/api/v1/admin/overview",{method:"GET",headers:{}});
  const container=document.getElementById("overview");container.replaceChildren();
  const labels={sources:"کل منابع",enabledSources:"منابع فعال",configs:"کل کانفیگ‌ها",reviewConfigs:"در انتظار بررسی",healthyConfigs:"سالم تأییدشده",users:"کاربران",failedSyncs:"همگام‌سازی ناموفق"};
  Object.keys(labels).forEach(key=>{
    const card=document.createElement("div");card.className="source";
    const title=document.createElement("small");title.textContent=labels[key];
    const value=document.createElement("h3");value.textContent=String(data.overview[key]??0);
    card.append(title,value);container.append(card);
  });
}
async function loadCountries(){
  const data=await api("/api/v1/admin/countries",{method:"GET",headers:{}});
  const container=document.getElementById("countries");container.replaceChildren();
  data.countries.forEach(country=>{
    const card=document.createElement("div");card.className="source";
    const title=document.createElement("h3");title.textContent=country.name+" ("+country.code+")";
    const meta=document.createElement("small");meta.textContent="کانفیگ‌ها: "+country.config_count+" | "+(country.enabled?"فعال":"غیرفعال");
    card.append(title,meta);
    card.append(button(country.enabled?"غیرفعال‌سازی":"فعال‌سازی",async()=>{
      try{await api("/api/v1/admin/countries/"+country.code+"/enable",{method:"POST",body:JSON.stringify({enabled:!country.enabled})});await loadCountries();status("وضعیت کشور به‌روزرسانی شد.");}
      catch(e){status(e.message);}
    }));
    container.append(card);
  });
}
async function loadConfigs(){
  const data=await api("/api/v1/admin/configs?status=review",{method:"GET",headers:{}});
  const container=document.getElementById("configs");container.replaceChildren();
  if(!data.configs.length){container.textContent="موردی در صف بررسی نیست.";return;}
  data.configs.forEach(config=>{
    const card=document.createElement("div");card.className="source";
    const title=document.createElement("h3");title.textContent=config.protocol.toUpperCase()+" | "+config.country_code;
    const meta=document.createElement("small");meta.textContent="منبع: "+(config.source_id||"نامشخص")+" | "+config.created_at;
    const actions=document.createElement("div");actions.className="actions";
    actions.append(button("قرنطینه",async()=>{
      try{await api("/api/v1/admin/configs/"+encodeURIComponent(config.id)+"/status",{method:"POST",body:JSON.stringify({status:"quarantined"})});await Promise.all([loadConfigs(),loadOverview()]);status("کانفیگ به قرنطینه منتقل شد.");}
      catch(e){status(e.message);}
    },"secondary"));
    actions.append(button("رد کانفیگ",async()=>{
      try{await api("/api/v1/admin/configs/"+encodeURIComponent(config.id)+"/status",{method:"POST",body:JSON.stringify({status:"invalid"})});await Promise.all([loadConfigs(),loadOverview()]);status("کانفیگ رد شد و منتشر نخواهد شد.");}
      catch(e){status(e.message);}
    },"danger"));
    card.append(title,meta,actions);container.append(card);
  });
}
async function loadUsers(){
  const data=await api("/api/v1/admin/users",{method:"GET",headers:{}});
  const container=document.getElementById("users");container.replaceChildren();
  const select=document.getElementById("subUserId");select.replaceChildren();
  data.users.forEach(user=>{
    const option=document.createElement("option");option.value=user.id;option.textContent=user.email+" ("+user.status+")";select.append(option);
    const card=document.createElement("article");card.className="source";
    const title=document.createElement("h3");title.textContent=user.email;
    const meta=document.createElement("small");meta.textContent="نقش: "+user.role+" | وضعیت: "+user.status;
    card.append(title,meta);
    if(user.role!=="owner"){
      const next=user.status==="active"?"blocked":"active";
      card.append(button(next==="active"?"فعال‌سازی":"مسدودسازی",async()=>{
        try{await api("/api/v1/admin/users/"+user.id+"/status",{method:"POST",body:JSON.stringify({status:next})});await loadUsers();status("وضعیت کاربر تغییر کرد.");}
        catch(e){status(e.message);}
      },"danger"));
    }
    container.append(card);
  });
}
async function loadSubscriptions(){
  const data=await api("/api/v1/admin/subscriptions",{method:"GET",headers:{}});
  const container=document.getElementById("subscriptions");container.replaceChildren();
  data.subscriptions.forEach(item=>{
    const card=document.createElement("article");card.className="source";
    const title=document.createElement("h3");title.textContent=item.email+" | "+item.format.toUpperCase();
    const meta=document.createElement("small");meta.textContent="حداکثر: "+item.max_configs+" | انقضا: "+(item.expires_at||"بدون انقضا")+" | "+(item.revoked_at?"لغوشده":"فعال");
    card.append(title,meta);
    if(!item.revoked_at)card.append(button("لغو اشتراک",async()=>{
      try{await api("/api/v1/admin/subscriptions/"+item.id+"/revoke",{method:"POST",body:"{}"});await loadSubscriptions();status("اشتراک لغو شد.");}
      catch(e){status(e.message);}
    },"danger"));
    container.append(card);
  });
}
async function showSession(){
  try{
    const data=await api("/api/v1/auth/me",{method:"GET",headers:{}});
    window.azadv2rayRole=data.user.role;
    document.getElementById("auth").classList.add("hidden");
    document.getElementById("dashboard").classList.remove("hidden");
    status("ورود موفق. نقش: "+data.user.role);
    await Promise.all([loadSources(),loadSyncHistory(),loadOverview(),loadCountries(),loadConfigs(),loadUsers(),loadSubscriptions()]);
  }catch{
    document.getElementById("auth").classList.remove("hidden");
    document.getElementById("dashboard").classList.add("hidden");
    status("برای ورود، حساب مدیر لازم است. اگر اولین بار است، مدیر اصلی را راه‌اندازی کنید.");
  }
}
document.getElementById("loginForm").addEventListener("submit",async event=>{
  event.preventDefault();
  try{await api("/api/v1/auth/login",{method:"POST",body:JSON.stringify({email:document.getElementById("email").value,password:document.getElementById("password").value})});document.getElementById("password").value="";await showSession();}
  catch(e){status(e.message);}
});
document.getElementById("bootstrapForm").addEventListener("submit",async event=>{
  event.preventDefault();
  try{
    await api("/api/v1/admin/bootstrap",{method:"POST",headers:{"x-bootstrap-token":document.getElementById("bootstrapToken").value},body:JSON.stringify({email:document.getElementById("bootstrapEmail").value,password:document.getElementById("bootstrapPassword").value})});
    document.getElementById("bootstrapToken").value="";document.getElementById("bootstrapPassword").value="";
    status("مدیر اصلی ایجاد شد. اکنون با ایمیل و رمز عبور وارد شوید.");
  }catch(e){status(e.message);}
});
document.getElementById("createUserForm").addEventListener("submit",async event=>{
  event.preventDefault();
  try{
    await api("/api/v1/admin/users",{method:"POST",body:JSON.stringify({email:document.getElementById("newUserEmail").value,password:document.getElementById("newUserPassword").value,role:document.getElementById("newUserRole").value,status:document.getElementById("newUserStatus").value})});
    document.getElementById("newUserPassword").value="";await loadUsers();status("کاربر ایجاد شد.");
  }catch(e){status(e.message);}
});
document.getElementById("createSubscriptionForm").addEventListener("submit",async event=>{
  event.preventDefault();
  try{
    const expiry=document.getElementById("subExpiry").value;
    const result=await api("/api/v1/admin/subscriptions",{method:"POST",body:JSON.stringify({userId:document.getElementById("subUserId").value,format:document.getElementById("subFormat").value,maxConfigs:Number(document.getElementById("subMax").value),expiresAt:expiry?new Date(expiry).toISOString():null})});
    const box=document.getElementById("newSubscription");box.classList.remove("hidden");box.textContent="آدرس اشتراک (این توکن فقط همین بار نمایش داده می‌شود): "+location.origin+result.subscription.urlPath;
    await loadSubscriptions();status("اشتراک ساخته شد. آدرس را در جای امن کپی کنید.");
  }catch(e){status(e.message);}
});
document.getElementById("changePasswordForm").addEventListener("submit",async event=>{
  event.preventDefault();
  try{
    await api("/api/v1/auth/change-password",{method:"POST",body:JSON.stringify({currentPassword:document.getElementById("currentPassword").value,newPassword:document.getElementById("newPassword").value})});
    document.getElementById("currentPassword").value="";document.getElementById("newPassword").value="";status("رمز عبور تغییر کرد و نشست فعلی تمدید شد.");
  }catch(e){status(e.message);}
});
document.getElementById("refresh").addEventListener("click",()=>Promise.all([loadSources(),loadSyncHistory(),loadOverview(),loadCountries(),loadConfigs(),loadUsers(),loadSubscriptions()]).then(()=>status("پنل به‌روزرسانی شد.")).catch(e=>status(e.message)));
document.getElementById("logout").addEventListener("click",async()=>{try{await api("/api/v1/auth/logout",{method:"POST",body:"{}"});}catch{}window.azadv2rayRole="";await showSession();});
showSession();
</script></body></html>`;
  return new Response(page, { headers: {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "referrer-policy": "no-referrer",
    "content-security-policy": `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'nonce-${nonce}'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`
  }});
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    // SameSite cookies are defense-in-depth; explicitly reject cross-origin state changes too.
    if (request.method === "POST" && readSessionCookie(request) && !isSameOriginRequest(request)) {
      return json({ error: "same_origin_required" }, 403);
    }
    if (request.method === "GET" && url.pathname === "/") return html();
    if (request.method === "GET" && url.pathname === "/api/v1/health") {
      let db = "unavailable";
      try { await env.DB.prepare("SELECT 1 AS ok").first(); db = "connected"; } catch { /* fail closed */ }
      return json({ app: "AZADV2RAY", environment: env.APP_ENV, status: db === "connected" ? "ok" : "degraded", database: db, timestamp: new Date().toISOString() }, db === "connected" ? 200 : 503);
    }
    const subscriptionMatch = /^\/sub\/([A-Za-z0-9_-]{40,128})$/.exec(url.pathname);
    if (request.method === "GET" && subscriptionMatch) {
      const rendered = await renderSubscription(env, subscriptionMatch[1] ?? "");
      const privateHeaders = {
        "cache-control": "no-store, private, max-age=0",
        "pragma": "no-cache",
        "referrer-policy": "no-referrer",
        "x-content-type-options": "nosniff",
        "x-robots-tag": "noindex, nofollow, noarchive"
      };
      if (!rendered) return new Response("Not found", { status: 404, headers: privateHeaders });
      if (!rendered.body) return new Response("", { status: 503, headers: { ...privateHeaders, "retry-after": "60" } });
      return new Response(rendered.body, { headers: { ...privateHeaders, "content-type": rendered.contentType } });
    }
    if (request.method === "GET" && url.pathname === "/api/v1/sources") {
      const sources = await listManagedSources(env);
      return json(publicSourceSummary(sources));
    }
    if (request.method === "POST" && url.pathname === "/api/v1/auth/login") {
      let body: Record<string, unknown>;
      try { body = await readJsonObject(request, 4096); }
      catch (error) { return bodyFailure(error); }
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
    if (request.method === "POST" && url.pathname === "/api/v1/auth/change-password") {
      const user = await currentUser(env, readSessionCookie(request));
      if (!user) return json({ error: "unauthorized" }, 401);
      let body: Record<string, unknown>;
      try { body = await readJsonObject(request, 4096); }
      catch (error) { return bodyFailure(error); }
      if (typeof body.currentPassword !== "string" || typeof body.newPassword !== "string") {
        return json({ error: "current_and_new_password_required" }, 400);
      }
      try {
        const session = await changeOwnPassword(env, user.id, body.currentPassword, body.newPassword);
        return json({ ok: true }, 200, { "set-cookie": sessionCookie(session.token) });
      } catch (error) {
        return json({ error: error instanceof Error ? error.message : "password_change_failed" }, 400);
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
      let body: Record<string, unknown>;
      try { body = await readJsonObject(request, 4096); }
      catch (error) { return bodyFailure(error); }
      if (typeof body.email !== "string" || typeof body.password !== "string") {
        return json({ error: "email_and_password_required" }, 400);
      }
      try {
        const result = await bootstrapOwner(env, {
          email: body.email,
          password: body.password,
          bootstrapToken: request.headers.get("x-bootstrap-token") ?? ""
        }, request.headers.get("cf-connecting-ip") ?? "unknown");
        return json({ ok: true, userId: result.userId }, 201);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Bootstrap failed";
        const status = message === "Bootstrap authorization failed" ? 401
          : message === "Bootstrap is already closed" ? 409
          : message === "Bootstrap temporarily blocked" ? 429 : 400;
        return json({ error: message }, status);
      }
    }
    if (url.pathname.startsWith("/api/v1/admin/")) {
      const actor = await currentUser(env, readSessionCookie(request));
      if (!actor || (actor.role !== "owner" && actor.role !== "admin")) {
        return json({ error: "unauthorized" }, 401);
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/overview") {
        return json({ overview: await getAdminOverview(env) });
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/configs") {
        try {
          return json({ configs: await listConfigReview(env, url.searchParams.get("status")) });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "invalid_filter" }, 400);
        }
      }
      const configDispositionMatch = /^\/api\/v1\/admin\/configs\/([a-f0-9-]+)\/status$/.exec(url.pathname);
      if (request.method === "POST" && configDispositionMatch) {
        let body: Record<string, unknown>;
        try { body = await readJsonObject(request, 2048); }
        catch (error) { return bodyFailure(error); }
        if (body.status !== "invalid" && body.status !== "quarantined") {
          return json({ error: "review_status_must_be_invalid_or_quarantined" }, 400);
        }
        try {
          await setConfigReviewDisposition(env, configDispositionMatch[1] ?? "", body.status, actor.id);
          return json({ ok: true, status: body.status });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "config_review_failed" }, 409);
        }
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/countries") {
        return json({ countries: await listCountryStats(env) });
      }
      const countryMatch = /^\/api\/v1\/admin\/countries\/([A-Z]{2})\/enable$/.exec(url.pathname);
      if (request.method === "POST" && countryMatch) {
        let body: Record<string, unknown>;
        try { body = await readJsonObject(request, 2048); }
        catch (error) { return bodyFailure(error); }
        if (typeof body.enabled !== "boolean") return json({ error: "enabled_boolean_required" }, 400);
        try {
          await setCountryEnabled(env, countryMatch[1] ?? "", body.enabled, actor.id);
          return json({ ok: true, enabled: body.enabled });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "country_update_failed" }, 404);
        }
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/sync-history") {
        const result = await env.DB.prepare(
          "SELECT id, source_id, started_at, finished_at, status, discovered_count, fetched_count, error_count, summary FROM source_sync_history ORDER BY started_at DESC LIMIT 100"
        ).all();
        return json({ history: result.results });
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/users") {
        return json({ users: await listManagedUsers(env) });
      }
      if (request.method === "POST" && url.pathname === "/api/v1/admin/users") {
        let body: Record<string, unknown>;
        try { body = await readJsonObject(request, 8192); }
        catch (error) { return bodyFailure(error); }
        if (typeof body.email !== "string" || typeof body.password !== "string") return json({ error: "email_and_password_required" }, 400);
        const role = body.role === "admin" ? "admin" : body.role === "user" || body.role === undefined ? "user" : null;
        const status = body.status === "active" ? "active" : body.status === "pending" || body.status === undefined ? "pending" : null;
        if (!role || !status) return json({ error: "invalid_role_or_status" }, 400);
        if (role === "admin" && actor.role !== "owner") return json({ error: "owner_required" }, 403);
        try {
          const result = await createManagedUser(env, body.email, body.password, role, status, actor.id);
          return json({ ok: true, userId: result.id }, 201);
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "user_create_failed" }, 400);
        }
      }
      const userStatusMatch = /^\/api\/v1\/admin\/users\/([a-f0-9-]+)\/status$/.exec(url.pathname);
      if (request.method === "POST" && userStatusMatch) {
        let body: Record<string, unknown>;
        try { body = await readJsonObject(request, 2048); }
        catch (error) { return bodyFailure(error); }
        if (!["pending", "active", "blocked"].includes(String(body.status))) return json({ error: "invalid_user_status" }, 400);
        try {
          await setManagedUserStatus(env, userStatusMatch[1] ?? "", body.status as "pending" | "active" | "blocked", actor.id, actor.role);
          return json({ ok: true });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "user_update_failed" }, 409);
        }
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/subscriptions") {
        return json({ subscriptions: await listSubscriptions(env) });
      }
      if (request.method === "POST" && url.pathname === "/api/v1/admin/subscriptions") {
        let body: Record<string, unknown>;
        try { body = await readJsonObject(request, 4096); }
        catch (error) { return bodyFailure(error); }
        if (typeof body.userId !== "string") return json({ error: "user_id_required" }, 400);
        const format = body.format === "base64" || body.format === "json" ? body.format : "txt";
        const maxConfigs = Number(body.maxConfigs ?? 50);
        const expiresAt = body.expiresAt === null || body.expiresAt === undefined || body.expiresAt === "" ? null : String(body.expiresAt);
        try {
          const result = await issueSubscription(env, { userId: body.userId, format: format as SubscriptionFormat, maxConfigs, expiresAt, actorId: actor.id });
          return json({ ok: true, subscription: result }, 201);
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "subscription_issue_failed" }, 400);
        }
      }
      const revokeSubscriptionMatch = /^\/api\/v1\/admin\/subscriptions\/([a-f0-9-]+)\/revoke$/.exec(url.pathname);
      if (request.method === "POST" && revokeSubscriptionMatch) {
        try {
          await revokeSubscription(env, revokeSubscriptionMatch[1] ?? "", actor.id);
          return json({ ok: true });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "subscription_revoke_failed" }, 409);
        }
      }
      if (request.method === "GET" && url.pathname === "/api/v1/admin/sources") {
        return json({ sources: await listManagedSources(env) });
      }
      const sourceFilesMatch = /^\/api\/v1\/admin\/sources\/([a-z0-9-]+)\/files$/.exec(url.pathname);
      if (request.method === "GET" && sourceFilesMatch) {
        try {
          const page = normalizeFilePagination(url.searchParams.get("limit"), url.searchParams.get("offset"));
          const result = await listSourceFiles(env, sourceFilesMatch[1] ?? "", page.limit, page.offset);
          return json({ ...result, ...page });
        } catch (error) {
          const message = error instanceof Error ? error.message : "source_files_failed";
          return json({ error: message }, message === "Source not found" ? 404 : 400);
        }
      }
      const licenseMatch = /^\/api\/v1\/admin\/sources\/([a-z0-9-]+)\/license$/.exec(url.pathname);
      if (request.method === "POST" && licenseMatch) {
        if (actor.role !== "owner") return json({ error: "owner_required" }, 403);
        let body: Record<string, unknown>;
        try { body = await readJsonObject(request, 4096); }
        catch (error) { return bodyFailure(error); }
        if (typeof body.evidence !== "string") return json({ error: "license_evidence_required" }, 400);
        try {
          await approveSourceLicense(env, licenseMatch[1] ?? "", body.evidence, actor.id);
          return json({ ok: true, enabled: false });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "source_update_failed" }, 400);
        }
      }
      const enableMatch = /^\/api\/v1\/admin\/sources\/([a-z0-9-]+)\/enable$/.exec(url.pathname);
      if (request.method === "POST" && enableMatch) {
        let body: Record<string, unknown>;
        try { body = await readJsonObject(request, 2048); }
        catch (error) { return bodyFailure(error); }
        if (typeof body.enabled !== "boolean") return json({ error: "enabled_boolean_required" }, 400);
        try {
          await setSourceEnabled(env, enableMatch[1] ?? "", body.enabled, actor.id);
          return json({ ok: true, enabled: body.enabled });
        } catch (error) {
          return json({ error: error instanceof Error ? error.message : "source_update_failed" }, 409);
        }
      }
      const syncMatch = /^\/api\/v1\/admin\/sources\/([a-z0-9-]+)\/sync$/.exec(url.pathname);
      if (request.method === "POST" && syncMatch) {
        try {
          const result = await syncApprovedSource(env, syncMatch[1] ?? "");
          return json(result, 200);
        } catch (error) {
          const message = error instanceof Error ? error.message : "";
          if (message.includes("UNIQUE constraint failed: source_sync_history.source_id")) {
            return json({ error: "sync_already_running" }, 409);
          }
          return json({ error: "source_sync_failed" }, 409);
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
