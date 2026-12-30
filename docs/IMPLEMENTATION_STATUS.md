# وضعیت عملیاتی AZADV2RAY

## وضعیت فعلی تأییدشده - 2026-12-30

این بخش وضعیت زنده و شواهد قابل بازبینی را ثبت می‌کند؛ بخش‌های پایین‌تر تاریخچه ممیزی‌های قبلی هستند.

- شاخه ممیزی: `audit/foundation-review-2026-12-29`، آخرین Commit کد و CI تأییدشده: `fc4d6a8596334dbe3a0b189bc5e8b0291b670c6c`.
- PR شماره 1 همچنان Open و Draft است و به `develop/foundation` هدف‌گذاری شده؛ هیچ merge به `main` انجام نشده است.
- CI نهایی روی Commit بالا در [run 52713300025](https://github.com/2233064-sudo/azadv2ray/actions/runs/52713300025) با نتیجه success کامل شد: 21 فایل تست و 81 آزمون موفق، typecheck، npm audit، build، تست‌های D1/HTTP محلی، dry-run برای پیکربندی Worker واقعی staging، Chromium محلی و Chromium زنده.
- آزمون مرورگر روی Worker واقعی staging موفق شد: صفحه در viewport موبایل 390px باز شد، فرم ورود نمایش داده شد، داشبورد بدون احراز هویت مخفی ماند، هیچ درخواست تغییردهنده‌ای ارسال نشد و خطای runtime، console یا CSP مشاهده نشد.
- آزمون HTTP فقط‌خواندنی زنده نیز موفق شد: صفحه عمومی پاسخ معتبر داد، health برابر ok و database برابر connected بود، endpoint منابع سه منبع و صفر منبع قابل انتشار گزارش کرد، و مسیرهای admin/sources و auth/me بدون نشست هر دو 401 دادند. هیچ POST یا write روی محیط زنده اجرا نشد.
- Jobهای `publish-bundle` و `smoke-staging` در شاخه ممیزی عمداً skipped هستند؛ هیچ Worker زنده‌ای deploy نشده است.
- دو artifact مستقل CI برای Commit بالا تولید، دانلود و بررسی شدند: `azadv2ray-staging-bundle` برای Worker ایزوله recovery با SHA-256 آرشیو `3d35552988f90fa8ebb3e98551ec1a840394fc0b47d6f4e2f562f9f4861b2464`، و `azadv2ray-live-staging-dry-run` برای هدف واقعی staging با SHA-256 آرشیو `c1bc9593b2bd376715e566ccb62d52e7fc828a8a883d2275db0c2d4205c25799`. هر دو دارای کد JS با SHA-256 یکسان `94ff53abafcbb6b79a4f182edd598ccda7b913e1a32cd81529f8ca0b95fd8e99` هستند و `node --check` موفق بود. artifact live صرفاً خروجی dry-run است، نه نسخه deployشده.
- Worker `azadv2ray-staging` همچنان نسخه 17 را با 100٪ ترافیک اجرا می‌کند؛ deployment ID `bf76298c-0a0e-4d3a-8b0c-b8cb144fe131` و version ID `55207a68-3fe0-44d0-9822-cea1be5525fb` است. هیچ نسخه جدیدی روی آن منتشر نشده است.
- پیکربندی Wrangler ایزوله recovery دست‌نخورده باقی مانده است. فایل جداگانه `wrangler.staging-live.toml` فقط برای ساخت dry-run با نام Worker و D1 واقعی اضافه شده؛ اسکریپت deploy برای staging یا production وجود ندارد.
- Worker staging به D1 با نام `azadv2ray-staging-db` متصل است. بررسی مستقیم SQLite شش migration را تأیید کرد: `0001_initial.sql` تا `0006_disable_unknown_country.sql`.
- D1 تولیدی `azadv2ray-db` نیز شش migration مشابه دارد؛ شمارش users/configs/source_files/subscriptions صفر است و سه منبع ثبت‌شده آن نیز غیرفعال و بدون evidence/review هستند. در فهرست Workerهای Cloudflare هیچ Worker تولیدی AZADV2RAY وجود ندارد؛ فقط `azadv2ray-staging` مشاهده شد.
- شمارش زنده: users=0، configs=0، source_files=0، subscriptions=0، audit_logs=0 و source_sync_history=0.
- سه منبع ثبت‌شده: AzadNet Clash و Proxy Atlas با `license_status=unknown` و ZEUS با `license_status=restricted`. هر سه `enabled=0` هستند و evidence/review fields خالی‌اند.
- Worker هیچ binding از نوع Secret ندارد؛ فهرست API مربوط به secrets خالی است. در نتیجه Secret لازم برای bootstrap مالک و حساب owner زنده هنوز وجود ندارد.
- Observability logs روشن و ذخیره‌شونده است، traces خاموش است و `redact_query_string=false` گزارش شده؛ بازبینی log redaction و retention هنوز لازم است.
- Export کامل D1 در Cloudflare ایجاد شده است؛ اما URL امضاشده در محیط دانلود/شبکه فعلی قابل دریافت نبود. فایل SQL مستقل و restore drill تأیید نشده‌اند.
- حساب Cloudflare در حال حاضر 10 D1 دارد و امکان ساخت پایگاه یازدهم در ظرفیت فعلی دیده نمی‌شود.
- مخزن GitHub public است و شاخه ممیزی branch protection ندارد. تصمیم مالک درباره private/public و حفاظت شاخه‌ها هنوز ثبت نشده است.
- Production Worker منتشر نشده است.

**نتیجه فعلی:** CI، browser smoke محلی، browser smoke زنده، HTTP GET-only smoke زنده و هر دو dry-run build موفق‌اند. با این حال نسخه جدید deploy نشده، backup restore نشده، Secret/owner واقعی وجود ندارد و آزمون روی گوشی Android فیزیکی و penetration مستقل باقی است. پروژه هنوز برای بهره‌برداری عمومی یا Production آماده اعلام نمی‌شود.

---

---

---

آخرین بازبینی: 2026-12-29  
شاخه توسعه: `develop/foundation`  
شاخه پایدار: `main`، بدون تغییر و بدون merge از توسعه

## وضعیت انتشار

- Worker آزمایشی: `azadv2ray-staging`
- نشانی: https://azadv2ray-staging.tir140412.workers.dev
- آخرین نسخه Worker: شماره 17، منتشرشده در 2026-12-29 ساعت 13:48:57 UTC
- منبع bundle: commit `d5a6e5d5dfe24cd940f5369b7ed68e1827e5df5b`، tag: `source-d5a6e5d`
- Bindingها: `APP_ENV=staging`، `PUBLIC_APP_NAME=AZADV2RAY STAGING`، و فقط D1 آزمایشی `azadv2ray-staging-db`.
- Observability فعال است. هیچ Secret روی Worker staging تعریف نشده؛ bootstrap مدیر هنوز قابل انجام نیست.
- GitHub Actions run `52534383094` quality، dependency audit، smoke پس از deploy نسخه 17 و انتشار artifact را موفق گذراند.
- Worker تولیدی منتشر نشده است. هیچ تغییری روی `main` انجام نشده است.
- مخزن GitHub همچنان public است؛ خصوصی‌سازی تا پایان ممیزی و پیش از انتشار نهایی به تعویق افتاده است.

## زیرساخت و پایگاه داده

دو D1 مستقل در منطقه EU:

- Production: `azadv2ray-db`, id `2db5d4a1-8171-40eb-8299-28f48fa84709`
- Staging: `azadv2ray-staging-db`, id `ce755d26-add1-4a45-95a6-3f97786b7b7d`

هر دو D1 از نوع `version=production` و دارای 16 جدول کاربردی هستند (به‌علاوه جداول داخلی Cloudflare/SQLite). Migrationهای پایه، rate-limit، شواهد مجوز، محدودیت تک‌مالک، جلوگیری از همگام‌سازی همزمان و غیرفعال‌سازی کشور نامشخص اعمال شده‌اند. مقدار `ZZ` در هر دو محیط با query مستقیم بررسی و `enabled=0` تأیید شد. منابع در هر دو DB ثبت شده‌اند اما هیچ منبعی فعال نیست. در حال حاضر تعداد کاربران، کانفیگ‌ها و اشتراک‌های واقعی صفر است.

## قابلیت‌های پیاده‌سازی‌شده در شاخه توسعه

- پنل فارسی RTL واکنش‌گرا با ورود، bootstrap یک‌باره، نمای کلی، مدیریت منابع، تاریخچه sync، فهرست فایل‌ها، کشورها، صف بررسی، کاربران، اشتراک‌ها و تغییر رمز.
- احراز هویت با PBKDF2-SHA256، salt تصادفی، نشست تصادفی opaque و ذخیره hash نشست، cookie با پیشوند `__Host-` و ویژگی‌های HttpOnly/Secure/SameSite=Strict، خروج و تغییر رمز. تعلیق/مسدودسازی کاربر همه نشست‌های جاری او را نیز باطل می‌کند.
- محدودیت ورود ناموفق و قفل موقت؛ محدودیت دیتابیسی برای تنها یک owner.
- محافظت Same-Origin برای تمام درخواست‌های POST دارای نشست.
- خواندن JSON با streaming و سقف اندازه برای تمام مسیرهای تغییردهنده؛ رد Content-Type نامعتبر، JSON خراب و بدنه بیش از حد.
- مدیریت منابع با ثبت شواهد مجوز توسط owner، فعال‌سازی جداگانه و audit log.
- کشف recursive tree برای repositoryهای allowlist شده؛ tree ناقص رد می‌شود.
- دریافت حداکثر 50 فایل در هر sync و حداکثر 1 MB برای هر فایل، با کنترل hostname، redirect، timeout و محدودیت واقعی stream.
- چرخش دریافت بر اساس وضعیت و SHA فایل؛ retry فایل‌های ناموفق و گزارش نتیجه partial.
- انقضای کانفیگ‌های وابسته به فایل upstream که تغییر کرده یا حذف شده است.
- استخراج URI، dedup و parser ساختاری VLESS، Trojan، VMess، Shadowsocks، SOCKS4/5/5H و HTTP(S).
- کشور از مسیرهای مشخص منبع استخراج می‌شود؛ کشورها پیش‌فرض غیرفعال‌اند.
- کانفیگ‌های کشف‌شده فقط با وضعیت `review` ذخیره می‌شوند. هیچ parse موفقی به معنی اتصال سالم نیست.
- مدیران می‌توانند کانفیگ‌های صف بررسی را به `quarantined` یا `invalid` منتقل کنند؛ هر تصمیم در audit log ثبت می‌شود و وضعیت `healthy` از این مسیر قابل انتخاب نیست.
- تغییر وضعیت کشورها نیز با شناسه مدیر در audit log ثبت می‌شود.
- Subscription با توکن تصادفی و ذخیره hash، قابل لغو و دارای انقضا؛ خروجی فقط کانفیگ‌های healthy با سطح `public` از منابع فعال و دارای مجوز approved و کشورهای فعال را می‌پذیرد. کانفیگ VIP به فید عمومی راه پیدا نمی‌کند.
- CI از `npm ci` و `package-lock.json` استفاده می‌کند، TypeScript، Vitest و Wrangler dry-run را اجرا و artifact را در شاخه ایزوله `build/staging-bundle` منتشر می‌کند. Dependabot هفتگی برای npm و GitHub Actions فعال است.

## آخرین آزمون‌های موفق

GitHub Actions run `52534383094` (quality, dependency audit, post-deploy v17 smoke and bundle publication all passed):

- 19 فایل تست
- 68 آزمون موفق
- npm audit: صفر آسیب‌پذیری؛ TypeScript موفق
- `npm ci` موفق
- Wrangler build موفق، bundle حدود 88 KiB و gzip حدود 20 KiB
- smoke آزمایشی پس از deploy نسخه 17 موفق شد.

آزمون‌های جدید شامل Same-Origin، محدودیت بدنه JSON، همگام‌سازی موفق/ناقص/همزمان، انقضای کانفیگ‌های فایل تغییرکرده/حذف‌شده، محدودیت مجوز منبع، فیلتر Subscription شامل سطح public، قرنطینه/رد کانفیگ، audit کشورها و پروتکل‌های SOCKS هستند.

## ممیزی منابع ثالث

سه منبع در D1 ثبت شده‌اند و هر سه غیرفعال‌اند:

- ZEUS: مجوز مخزن محدودکننده است. کاربر اعلام کرده اجازه مالک را دارد، اما سند کتبی قابل نگهداری هنوز در پروژه ثبت نشده است.
- Proxy Atlas: مجوز بازنشر فیدهای بالادستی روشن نیست.
- AzadNet Clash: مجوز بازنشر صریح پیدا نشده است.

در نتیجه تعداد منابع فعال و دارای مجوز صفر است؛ هیچ sync واقعی از این منابع انجام نشده و هیچ کانفیگی در DB وجود ندارد.

فهرست کامل tree مخازن و بررسی متنی فقط‌خواندنی ZEUS در `SOURCE_INVENTORY.md` ثبت شده است. `Source.js` هرگز اجرا نشده و هیچ کدی از آن کپی نشده است. در آن کد پویا با `Function` و payloadهای Base64 شناسایی شد؛ استفاده مجدد مستقیم از آن بدون بازبینی مستقل رد شده است.

## پشتیبان‌گیری و بازیابی

- هر دو D1 دارای `version=production` و پشتیبانی از D1 Time Travel هستند. این قابلیت خودکار است؛ بازه رسمی 7 روز در Workers Free و 30 روز در Workers Paid است و Time Travel هزینه جداگانه ندارد.
- یک SQL export از هر دو DB با وضعیت complete تولید شد. لینک‌های امضاشده موقت بودند و در GitHub ذخیره نشدند.
- آزمون restore واقعی روی دیتابیس جداگانه انجام نشده است. هیچ restore یا عملیات مخرب روی Production انجام نشده است.
- دستورالعمل بازیابی و محدودیت‌های آن در `RECOVERY.md` آمده است.

## موارد باقی‌مانده پیش از بهره‌برداری واقعی

1. اجرای smoke test پس از deploy نسخه 13 و تأیید مسیرهای HTTP.
2. ثبت Secret با نام `ADMIN_BOOTSTRAP_TOKEN` در Cloudflare Worker staging و ایجاد حساب owner. راهنمای فارسی در `SETUP_FA.md` است. Secret فعلاً وجود ندارد.
3. ثبت و بررسی سند کتبی اجازه ZEUS، یا ادامه کار بدون فعال‌کردن آن. منابع Proxy Atlas و AzadNet نیز تا تعیین حقوق بازنشر خاموش می‌مانند.
4. اجرای sync محدود روی یک منبع مجاز و کنترل inventory، provenance، country mapping، dedup و rollback.
5. طراحی و اجرای health check واقعی فقط برای endpointهایی که مجوز تست اتصال آن‌ها روشن است. تا آن زمان هیچ کانفیگی healthy نمی‌شود و Subscription خالی می‌ماند.
6. پیاده‌سازی کامل Relay و آزمون آن فقط با endpointهای تحت مالکیت/مجوز روشن.
7. آزمون restore واقعی روی یک D1 آزمایشی جداگانه.
8. آزمون امنیتی مستقل، log redaction، سیاست نگهداری داده و مانیتورینگ.
9. اجرای تست کامل bootstrap/login/logout/change-password و مسیرهای مدیریتی و Subscription با حساب آزمایشی واقعی.
10. انتشار خودکار staging با GitHub secret محدود و کنترل‌شده، سپس بررسی هزینه‌ها و سهمیه‌ها.
11. خصوصی‌سازی مخزن، بازبینی نهایی و انتشار production فقط پس از موفقیت کامل staging و تأیید مالک.

## خط قرمز انتشار

هیچ منبعی بدون مجوز روشن فعال نمی‌شود؛ هیچ کانفیگی بدون تست اتصال مجاز healthy نمی‌شود؛ هیچ Cron یا sync خودکاری تا تکمیل و آزمون منطق فعال نمی‌شود؛ و هیچ نسخه‌ای به production نمی‌رود تا تمام موانع بالا بسته شوند.

**وضعیت فعلی: staging نسخه 17 منتشر شده؛ CI با 68 آزمون موفق و npm audit با صفر آسیب‌پذیری است؛ bootstrap واقعی، مجوز منابع و health check واقعی هنوز تکمیل نشده‌اند. پروژه هنوز آماده بهره‌برداری عمومی یا انتشار Production نیست.**

## بازبینی سورس و اصلاحات امنیتی شاخه ممیزی - 2026-12-29

### تأیید سورس اصلی

شاخه develop/foundation دارای سورس TypeScript ماژولار، migrationهای تاریخی، تست‌های Vitest و workflow ساخت است. مقایسه GitHub بین commit سورس منتشرشده d5a6e5d5dfe24cd940f5369b7ed68e1827e5df5b و head شاخه توسعه 4f4ef1645e09abadbc199bf8706ae6b3739af43e نشان داد دو commit جلوتر است و تنها فایل تغییرکرده docs/IMPLEMENTATION_STATUS.md بوده است. بنابراین سورس برنامه در شاخه توسعه با سورس build منتشرشده برای Worker نسخه 17 هم‌تراز است؛ ادعای قبلیِ «عدم وجود سورس اصلی در تمام شاخه‌ها» اصلاح می‌شود. شاخه main همچنان baseline قبلی را دارد و تغییر نکرده است.

### شواهد CI پیش از ممیزی

Run 52534555812 روی commit 4f4ef1645e09abadbc199bf8706ae6b3739af43e با موفقیت کامل شد:
- TypeScript typecheck: موفق.
- 20 فایل تست و 68 آزمون: موفق.
- npm audit: صفر آسیب‌پذیری high/critical.
- Wrangler dry-run build و تولید artifact: موفق.
- smoke test HTTP روی Worker staging نسخه 17: موفق.
- انتشار artifact در شاخه جداگانه build/staging-bundle: موفق.

این CI نسخه جدید را روی Worker مستقر نکرد؛ smoke test فقط نسخه‌ای را بررسی کرد که از قبل روی staging قرار داشت.

### اصلاحات شاخه audit/foundation-review-2026-12-29

این شاخه از develop/foundation ساخته شده و شامل اصلاحات زیر است:
- CSP برای هر پاسخ HTML nonce تصادفی مجزا می‌سازد؛ script و style فقط با nonce اجرا می‌شوند و unsafe-inline حذف شده است.
- bootstrap مالک با جدول موجود auth_rate_limits محدود شده است: پنج توکن اشتباه در پنجره ۱۵ دقیقه‌ای باعث مسدودی ۱۵ دقیقه‌ای همان IP می‌شود. ورود مدیر نیز اکنون هم bucket مستقل IP و هم bucket IP+ایمیل دارد تا چرخاندن ایمیل، محدودیت IP را دور نزند.
- پاسخ bootstrap برای IP مسدودشده HTTP 429 می‌دهد.
- تست‌های CSP nonce، یکتایی nonce، اعتبارسنجی ایمیل و rate limit اضافه شده‌اند.
- پیکربندی پیش‌فرض Wrangler به Worker توسعه‌ای و env.staging به azadv2ray-staging-recovery با workers_dev=false و D1 placeholder منتقل شده‌اند؛ هیچ‌کدام به Worker یا D1 زنده متصل نیستند.
- اسکریپت‌های deploy مستقیم staging و production حذف شده‌اند؛ build فقط dry-run است.
- GitHub Actions به SHA ثابت pin شده‌اند و CI شاخه‌های audit/** را نیز بررسی می‌کند.

آخرین اجرای CI روی commit 5f5c93afdd27e103179f5dddb7d9817f9483e7ec با نتیجه success پایان یافت (run 52589268636 روی push و run 52589276932 روی PR):
- 21 فایل تست و 73 آزمون: موفق.
- D1 محلی ایزوله با تمام migrationها ساخته شد؛ Worker محلی بالا آمد و health، CSP nonce، sources و auth guards با HTTP واقعی محلی موفق شدند.
- پنج تلاش ناموفق bootstrap با D1 واقعی محلی، سپس پاسخ 429 در تلاش ششم تأیید شد.
- پنج تلاش ناموفق login با D1 واقعی محلی، سپس پاسخ 429 برای IP-wide rate limit در تلاش ششم تأیید شد.
- TypeScript: موفق.
- npm audit: صفر آسیب‌پذیری high/critical.
- release safety gate: موفق.
- login rate-limit tests برای IP-wide و IP+email: موفق.
- Wrangler dry-run build برای azadv2ray-staging-recovery با D1 placeholder: موفق.
- انتشار artifact و smoke staging در این شاخه عمداً skipped شدند؛ هیچ deploy انجام نشد.

**نکته حیاتی:** اصلاحات CSP و bootstrap فقط در شاخه ممیزی هستند و هنوز روی Worker زنده نسخه 17 اعمال نشده‌اند. تا زمان استقرار کنترل‌شده این نسخه و تست مرورگر واقعی، Secret bootstrap را تنظیم نکنید و حساب مالک نسازید.

### وضعیت امنیت و انتشار

- Worker staging موجود همچنان نسخه 17 است؛ هیچ deploy یا تغییر binding انجام نشده است.
- D1 staging و D1 production در این عملیات فقط خوانده شده‌اند؛ هیچ write، migration، restore یا حذف انجام نشده است.
- Worker production ایجاد یا منتشر نشده است.
- مخزن GitHub در حال حاضر public و شاخه‌های مشاهده‌شده بدون branch protection هستند. تصمیم private/public و حفاظت main باید پیش از انتشار نهایی گرفته شود.
- منابع upstream همچنان غیرفعال‌اند؛ مجوز بازنشر برای هیچ‌یک به‌صورت قابل اتکا تکمیل نشده است.
- health check واقعی اتصال پروکسی وجود ندارد؛ وضعیت structural review به معنی healthy نیست.

## آزمون تکمیلی نشست معتبر و CSRF - 2026-12-29

در commit `9422f7f6780719527b5268b9eeaf38e0ef16f6fa`، اسکریپت smoke محلی گسترش یافت:
- bootstrap موفق مالک روی D1 محلی با Secret موقت CI.
- login واقعی و دریافت cookie نشست `__Host-azadv2ray_session`.
- GET مسیر هویت با نشست معتبر: 200.
- POST ساخت کاربر با همان cookie و Origin خارجی: 403 و بدون اجرای عملیات.
- POST همان مسیر با Origin دقیق خود Worker: 201.
- تغییر رمز با نشست معتبر، دریافت نشست جدید و تأیید نشست تازه: 200.
- logout و رد نشست لغوشده در درخواست بعدی: 401.
- bootstrap ناموفق و login ناموفق همچنان پس از پنج تلاش به 429 می‌رسند.
- GitHub Actions run `52613163731`: موفق؛ 21 فایل تست، 73 آزمون، typecheck، npm audit با صفر آسیب‌پذیری high/critical، smoke محلی و Wrangler dry-run build.
- publish-bundle و smoke-staging عمداً skipped شدند؛ Worker زنده تغییر نکرد.

این تست CSRF در محیط محلی معتبر است، اما جایگزین مرورگر واقعی، آزمون مستقل یا تست روی staging نیست.


## آزمون مرورگر Chromium و رابط موبایل - 2026-12-29

در commit `d20f62b75adc1a0af76c30be0527ff07070e6d98`، job مستقل `browser-smoke` به GitHub Actions اضافه شد. آخرین CI با شناسه `52614245886` با نتیجه success پایان یافت:
- 21 فایل تست و 73 آزمون واحد موفق.
- TypeScript typecheck و npm audit موفق؛ صفر آسیب‌پذیری high/critical.
- Worker و D1 محلی با migrationهای واقعی راه‌اندازی شدند.
- Chromium headless با viewport 390×844 اجرا شد.
- صفحه فارسی RTL، CSP nonce، bootstrap، login، dashboard، fetchهای مدیریتی و logout در مرورگر بررسی شدند.
- هیچ CSP violation، JavaScript runtime error یا خطای console غیرمنتظره ثبت نشد؛ دو پاسخ 401 مربوط به نشست بدون ورود و پس از logout مورد انتظار بودند.
- اسکرول افقی در عرض 390px مشاهده نشد.
- Wrangler dry-run build موفق.
- `publish-bundle` و `smoke-staging` عمداً skipped شدند؛ Worker زنده همچنان نسخه 17 است و تغییری نکرده است.

این تست مرورگر در محیط محلی CI انجام شده و جایگزین آزمون روی staging زنده یا گوشی Android فیزیکی نیست.
