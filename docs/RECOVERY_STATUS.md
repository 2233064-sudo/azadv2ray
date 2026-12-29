# وضعیت بازیابی و ممیزی فنی - 2026-12-29

## وضعیت قطعی
مخزن اصلی `main` پیش از این عملیات فقط شامل `README.md` بود. هیچ سورس TypeScript، فایل package، پیکربندی Wrangler، migration یا workflow ساخت در آن موجود نبود. در مقابل، Cloudflare دارای Worker منتشرشده `azadv2ray-staging` بود.

برای جلوگیری از گم‌شدن نسخه عملیاتی staging، در شاخه `audit/staging-review-2026-12-29` این artefactها ثبت شدند:
- `recovery/worker.bundle.js`: باندل دقیق 94,013 بایتی که از API محتوای Worker staging دریافت شد.
- `recovery/schema.snapshot.sql`: snapshot ساختار D1 staging شامل جدول‌ها و indexها.
- `recovery/README.md`: محدودیت‌ها و هشدار استفاده از artefactها.

## آنچه بازیابی نشده است
- سورس اصلی TypeScript و تفکیک فایل‌های ماژول.
- فایل‌های اصلی migration به شکل تاریخی و دقیق.
- lockfile و نسخه دقیق وابستگی‌های build.
- تست‌های واحد و integration قبلی.
- workflow انتشار و پیکربندی محیط‌های اصلی.

باندل کامپایل‌شده جایگزین سورس قابل نگهداری نیست. Source map قابل استفاده در پاسخ API Worker در دسترس نبود؛ بنابراین بازسازی TypeScript از روی bundle نباید به‌عنوان بازیابی سورس اصلی معرفی شود.

## وضعیت داده staging
- کاربران: 0
- منابع: 3
- کانفیگ‌ها: 0
- فایل‌های منبع: 0
- migrationهای ثبت‌شده: 6
- منابع فعال: 0

سه منبع Proxy Atlas، AzadNet Clash و ZEUS غیرفعال باقی می‌مانند. مجوز Proxy Atlas و AzadNet نامشخص و ZEUS محدودشده است. هیچ مجوزی در این عملیات تأیید نشده است.

## اقدامات ممنوع تا زمان بازسازی و تست
- جایگزینی Worker staging با نسخه بازسازی‌شده بدون آزمون سازگاری.
- هرگونه deploy به production.
- فعال‌سازی منبع بدون شواهد معتبر مجوز بازنشر.
- اجرای migration روی D1 موجود.
- ساخت حساب مالک با رمز یا توکن داخل مخزن.
- فعال‌سازی Relay یا هرگونه انتقال ترافیک بدون مجوز مالک.

## معیار عبور به مرحله بعد
1. استخراج و بازبینی منطق bundle در برابر endpointها و ساختار D1.
2. بازسازی سورس TypeScript به‌صورت ماژولار با آزمون‌های مشخص.
3. ایجاد محیط D1 آزمایشی جداگانه و اعمال migrationهای بازسازی‌شده فقط روی آن.
4. تست parser با داده‌های ساختگی و fixtureهای بدون اطلاعات حساس.
5. تست احراز هویت، نشست، محدودسازی تلاش ورود، کنترل دسترسی و CSRF/origin.
6. تست API و UI از طریق محیط staging و بررسی خطاها.
7. بررسی مجوز هر منبع با شواهد رسمی.
8. تهیه backup و برنامه rollback پیش از هر انتشار.
9. تأیید صریح صاحب سامانه پیش از production.

## محدودیت این گزارش
این سند ثبت بازیابی و ممیزی است، نه گواهی آماده‌به‌کاری. در این مرحله هیچ endpoint زنده از سمت مرورگر تأیید نشده و هیچ نسخه جدیدی deploy نشده است.

## نتایج آزمون بازیابی - 2026-12-29

آخرین اجرای GitHub Actions روی commit `ebc0ef3bca8115e1e9e4829dbc084d5c4791e227` با نتیجه **success** تمام شد:
- بررسی نحوی Node.js برای bundle و اسکریپت smoke: موفق.
- اعمال migration بازسازی‌شده روی D1 محلی و موقت: موفق.
- اجرای Worker با Wrangler در حالت local: موفق.
- `GET /api/v1/health` و اتصال binding محلی D1: موفق.
- مسیر صفحه اصلی `GET /`: موفق.
- مسیر عمومی `GET /api/v1/sources`: موفق.

این آزمون‌ها فقط محیط محلی CI را پوشش می‌دهند؛ هیچ درخواست نوشتنی به D1 ابری یا deploy به Worker staging/production انجام نشده است.

## بازبینی ایستای bundle

- 16 نشانگر ماژول منبع در باندل شناسایی شد.
- routeهای سلامت، احراز هویت، مدیریت، منابع، کانفیگ‌ها و اشتراک‌ها در bundle مشاهده شدند.
- الگوهای مستقیم `eval()`، `new Function()`، `.innerHTML =` و اجرای فرایند سیستم‌عامل در جست‌وجوی ایستا یافت نشدند.
- کوکی نشست با `HttpOnly; Secure; SameSite=Strict` تنظیم می‌شود.
- بررسی Origin برای درخواست POST دارای نشست انجام می‌شود.
- parser محدودیت طول URI و allowlist پروتکل دارد.
- bootstrap مالک به Secret محیطی با حداقل طول 32 نویسه نیاز دارد.
- فعال‌سازی منبع مستلزم مجوز approved و شواهد مستند است.

این بررسی ایستا جایگزین penetration test، بررسی کامل منطق، یا تست HTTP زنده روی محیط Cloudflare نیست.

## نتیجه نهایی CI این مرحله

آخرین اجرای CI روی شاخه ممیزی با نتیجه success تمام شد:
- `npm audit --audit-level=high`: صفر آسیب‌پذیری گزارش‌شده.
- `node --check`: bundle و اسکریپت‌های تست از نظر syntax معتبرند.
- 12 invariant امنیتی ایستا: همگی موفق.
- smoke test محلی Worker و D1: موفق.
- لینک اجرا: https://github.com/2233064-sudo/azadv2ray/actions/runs/52537899547

## بررسی مجوز upstream

- Proxy Atlas: فایل LICENSE/COPYING پیدا نشد؛ مجوز بازنشر از طریق سرویس ثالث اثبات نشده است.
- AzadNet Clash: فایل LICENSE/COPYING پیدا نشد؛ README آدرس‌های Subscription عمومی را معرفی می‌کند، اما اجازه mirror و بازنشر مستقل را صریح نمی‌کند.
- ZEUS: مجوز All Rights Reserved، بازنشر/میزبانی/ساخت مشتق را بدون اجازه کتبی ممنوع می‌کند.

در نتیجه هر سه منبع غیرفعال باقی می‌مانند. هیچ کانفیگی از آن‌ها دریافت یا منتشر نشده است.

## بازبینی تکمیلی Worker و زمان‌بندی - 2026-12-29

بازخوانی مستقیم API حساب Cloudflare نشان داد:
- Worker `azadv2ray-staging` دارای handlerهای `fetch` و `scheduled` است.
- بدنه تابع `scheduled(_event, _env, _ctx)` در نسخه فعلی خالی است.
- endpoint زمان‌بندی Worker فهرست خالی `schedules: []` برگرداند؛ بنابراین هیچ Cron Trigger فعالی برای این Worker ثبت نشده است.
- 17 نسخه Worker در تاریخچه قابل مشاهده بود. نسخه 17 با شناسه `55207a68-3fe0-44d0-9822-cea1be5525fb` آخرین نسخه مشاهده‌شده است.
- دریافت script به‌صورت multipart فقط ماژول `index.js` را برگرداند. در انتهای کد ارجاع `//# sourceMappingURL=index.js.map` وجود دارد، اما فایل map در payload دریافت‌شده وجود نداشت. پس سورس‌مپ قابل استفاده بازیابی نشده است.

این یافته گزارش قبلی را دقیق‌تر می‌کند: handler زمان‌بندی از نظر امضا وجود دارد، اما پیاده‌سازی و Cron Trigger ندارد. هیچ تغییری در Worker یا زمان‌بندی Cloudflare اعمال نشده است.

## آزمون parser مستقل

از روی توابع parser و extraction موجود در bundle، فایل آزمایشی مستقل `recovery/parser-reference.mjs` و مجموعه تست `tests/parser.test.mjs` ساخته شد. این کد صرفاً مرجع تست است و به Worker متصل نشده است. پوشش شامل VLESS، Trojan، VMess، Shadowsocks، SOCKS/HTTP/HTTPS، ورودی نامعتبر، حذف تکرار، محدودیت تعداد خروجی و سقف 1MB است.

این بازسازی جایگزین سورس اصلی نیست. نتیجه اجرای 12 تست مرجع در CI ثبت شده است؛ تست‌ها هنوز معادل تست سورس اصلی بازیابی‌نشده نیستند.
## تثبیت build و آزمون‌های امنیتی محلی - 2026-12-29

- نسخه مستقیم Wrangler به `4.177.0` تثبیت شد و نسخه Node در CI روی `22.19.0` قرار گرفت.
- `package-lock.json` با npm lockfile v3 تولید و در شاخه ممیزی commit شد؛ CI اکنون از `npm ci` استفاده می‌کند. workflow موقت ساخت lockfile حذف شد و مجوز workflow اصلی به `contents: read` بازگشت.
- CI نسخه واقعی Wrangler را `4.177.0` گزارش کرد؛ `npm ci` موفق بود و `npm audit --audit-level=high` صفر آسیب‌پذیری گزارش کرد.
- 12 تست واحد parser/extraction و source discovery مرجع با موفقیت اجرا شدند.
- smoke test محلی گسترش یافت: دسترسی بدون احراز هویت به `/api/v1/auth/me` و `/api/v1/admin/overview` باید 401 بدهد؛ bootstrap بدون Secret باید 401 بدهد؛ POST دارای کوکی نشست مصنوعی و بدون Origin باید 403 بدهد. همه این آزمون‌ها موفق شدند.
- اجرای کامل CI با npm ci، 12 تست واحد، کنترل‌های امنیتی و smoke test محلی: https://github.com/2233064-sudo/azadv2ray/actions/runs/52581054021

### بررسی عدم تغییر محیط ابری

پس از آزمون‌ها، D1 ابری فقط با SELECT خوانده شد: users=0، sources=3، configs=0، source_files=0 و source_sync_history=0. پاسخ API نشان داد `changed_db=false` و `rows_written=0`. هیچ حساب مالک، Secret، منبع فعال یا کانفیگ جدیدی در D1 ایجاد نشده است.

این موفقیت‌ها به محیط محلی CI مربوط‌اند. تست مرورگر زنده، penetration test مستقل، Cron واقعی و اجرای همگام‌سازی با منبع دارای مجوز هنوز انجام نشده‌اند.
## تست‌های تکمیلی منبع و ایزوله‌سازی Cloudflare - 2026-12-29

- پنج تست دیگر برای allowlist مخازن، پسوند فایل‌های داده، استخراج کد کشور از مسیر، اولویت فایل‌های جدید/تغییرکرده و سقف batch اضافه شد. مجموع تست‌های واحد اکنون 12/12 موفق است.
- شناسه D1 در wrangler.jsonc بازیابی به UUID آزمایشی نامعتبر تغییر کرد؛ تنظیم workers_dev=false باقی است. CI بررسی می‌کند نام Worker بازیابی مجزا باشد، D1 واقعی در config نباشد، workers.dev فعال نشود و Cron در این config تعریف نشده باشد.
- اجرای CI روی commit تست منبع موفق: https://github.com/2233064-sudo/azadv2ray/actions/runs/52581054021
- Cloudflare API تأیید کرد workers.dev برای Worker موجود `azadv2ray-staging` فعال است و زیر دامنه حساب `tir140412` است. این فقط وضعیت تنظیمات را اثبات می‌کند؛ تلاش HTTP از محیط فعلی به علت محدودیت دسترسی/DNS موفق نشد، بنابراین تست HTTPS زنده همچنان باز است.

هیچ تغییر deploy، trigger، secret یا D1 از این بررسی اعمال نشد.
## وضعیت واقعی دسترسی Staging - بازبینی تکمیلی

- تنظیمات Cloudflare نشان می‌دهد subdomain عمومی حساب فعال است و previewها غیرفعال‌اند؛ بنابراین نام Worker فعلی از الگوی `azadv2ray-staging.tir140412.workers.dev` قابل دسترسی است. این موضوع با `workers_dev:false` در فایل بازیابی اشتباه نشود؛ فایل بازیابی هنوز منتشر نشده و Worker زنده تنظیم جداگانه دارد.
- bindingهای Worker زنده شامل `APP_ENV=staging`، `PUBLIC_APP_NAME=AZADV2RAY STAGING` و D1 با نام `DB` هستند. هیچ مقدار Secret در این بررسی خوانده یا افشا نشد.
- سه منبع D1 به‌صورت فقط‌خواندنی بررسی شدند: AzadNet Clash و Proxy Atlas با `license_status=unknown` و ZEUS با `restricted`؛ هر سه `enabled=0` و `license_evidence=NULL` هستند.
- نتیجه query ابری `changed_db=false` و `rows_written=0` بود. هیچ منبعی فعال یا تغییری در رکوردها ایجاد نشد.
- پیشنهاد امنیتی: اگر URL عمومی staging دیگر برای آزمایش لازم نیست، پس از تأیید مالک، workers.dev آن غیرفعال شود. فعلاً به‌دلیل احتمال وابستگی کاربر/تست موجود، هیچ تنظیم live تغییر نکرده است.

## نتیجه آخرین اجرای CI - 2026-12-29 (تکمیلی)

اجرای GitHub Actions با شناسه 52582649698 روی شاخه ممیزی با نتیجه **success** پایان یافت:
- checkout و setup-node: موفق.
- نصب قطعی وابستگی‌ها با npm ci: موفق.
- بررسی نسخه Wrangler و npm audit با سطح high: موفق.
- اسکریپت check و کنترل امنیتی ایستا: موفق.
- 17 تست واحد شامل تست‌های hardening parser و source discovery: موفق.
- smoke test محلی Worker و D1: موفق.

این نتیجه فقط بازسازی محلی و ایزوله را تأیید می‌کند. امنیت production، مرورگر واقعی، CSRF با نشست معتبر و سازگاری سورس اصلی را تأیید نمی‌کند.
