# تحویل فنی AZADV2RAY

آخرین بازبینی: 2026-12-30  
شاخه ممیزی: `audit/foundation-review-2026-12-29`  
درخواست بازبینی: [PR شماره 1](https://github.com/2233064-sudo/azadv2ray/pull/1)

## جمع‌بندی کوتاه

هسته نرم‌افزار در شاخه ممیزی از بررسی خودکار، build آزمایشی، تست یکپارچه D1 محلی، Chromium محلی و آزمون HTTP/Chromium فقط‌خواندنی روی staging زنده عبور کرده است. اما پروژه هنوز برای بهره‌برداری عمومی یا Production آماده اعلام نمی‌شود؛ چون انتشار نسخه ممیزی‌شده روی staging، backup/restore مستقل، آزمون Android فیزیکی، مجوز منابع، بازبینی امنیت مستقل و تصمیم‌های مالک باقی مانده‌اند.

## آنچه واقعاً انجام و آزمایش شده

- سورس TypeScript ماژولار بازیابی و با سورس build منتشرشده Worker نسخه 17 تطبیق داده شد.
- CSP پنل با nonce تصادفی مجزا در هر پاسخ سخت‌سازی شد؛ `unsafe-inline` حذف شد.
- bootstrap مالک و ورود مدیر محدودیت تلاش دارند: پنج تلاش ناموفق در بازه 15 دقیقه‌ای، قفل 15 دقیقه‌ای ایجاد می‌کند.
- ورود مدیر دو bucket مستقل IP و IP+ایمیل دارد.
- پیکربندی پیش‌فرض و env.staging در شاخه ممیزی به Worker/D1 placeholder ایزوله متصل است؛ فایل جداگانه `wrangler.staging-live.toml` فقط برای dry-run هدف واقعی staging اضافه شده و deploy scripts مستقیم حذف شده‌اند.
- تست یکپارچه با D1 محلی، bootstrap، login، تغییر رمز، logout و CSRF با نشست معتبر را بررسی می‌کند.
- تست Chromium محلی، پنل فارسی RTL، CSP، bootstrap/login/dashboard/logout و عرض موبایل 390px را بررسی می‌کند.
- تست Chromium روی staging زنده نیز در عرض 390px موفق شد؛ صفحه ورود و مخفی‌بودن داشبورد بدون نشست تأیید شد، هیچ درخواست تغییردهنده‌ای ارسال نشد و خطای runtime/console/CSP مشاهده نشد.

### آخرین نتیجه CI

[GitHub Actions run 52713300025](https://github.com/2233064-sudo/azadv2ray/actions/runs/52713300025)

- 21 فایل تست، 81 آزمون واحد موفق.
- TypeScript typecheck موفق.
- npm audit: صفر آسیب‌پذیری High/Critical.
- مهاجرت‌های D1 محلی و smoke test HTTP موفق.
- CSRF با نشست معتبر: cross-origin برابر 403 و same-origin برابر 201.
- تست Chromium موفق؛ بدون CSP violation، خطای runtime یا خطای console غیرمنتظره.
- Wrangler dry-run برای Worker ایزوله و هدف واقعی staging هر دو موفق؛ artifact هدف واقعی staging فقط build است و deploy نشده. SHA-256 فایل JS هر دو artifact برابر `94ff53abafcbb6b79a4f182edd598ccda7b913e1a32cd81529f8ca0b95fd8e99` است.
- jobهای `publish-bundle` و `smoke-staging` عمداً skipped هستند؛ هیچ deploy انجام نشده است. artifact dry-run جداگانه برای Worker واقعی staging ساخته، دانلود و hash آن با digest GitHub تطبیق داده شد. Jobهای read-only HTTP و Chromium live smoke هر دو موفق شدند.
- اصلاح تکمیلی دروازه مجوز: منبع برای فعال‌سازی و همگام‌سازی به وضعیت approved، ارجاع HTTPS معتبر، زمان بازبینی و شناسه بازبین نیاز دارد؛ رشته متنی آزاد به‌تنهایی کافی نیست.

## وضعیت محیط‌های زنده

- Worker staging هنوز نسخه 17 است؛ اصلاحات شاخه ممیزی روی آن مستقر نشده‌اند. GET-only smoke و Chromium live smoke موفق شدند: health/database connected، سه منبع و صفر قابل انتشار، endpointهای مدیریتی بدون نشست 401، پنل در 390px قابل نمایش، و بدون هیچ write.
- Production Worker منتشر نشده است. D1 تولیدی `azadv2ray-db` وجود دارد و شش migration را دارد، اما کاربران/کانفیگ‌ها/فایل‌های منبع/اشتراک‌ها صفرند؛ سه منبع آن نیز غیرفعال و بدون شواهد مجوز هستند.
- D1 staging در بررسی فقط‌خواندنی، دارای شش migration ثبت‌شده از `0001_initial.sql` تا `0006_disable_unknown_country.sql` است؛ هیچ migration یا write جدیدی در این ممیزی انجام نشده است.
- شمارش زنده جداول کاربردی: `users=0`، `configs=0`، `source_files=0`، `subscriptions=0`، `audit_logs=0` و `source_sync_history=0`.
- سه منبع در D1 ثبت شده‌اند و هر سه غیرفعال‌اند؛ وضعیت مجوز دو منبع `unknown` و منبع ZEUS `restricted` است. فیلدهای `license_evidence`، `license_reviewed_at` و `license_reviewed_by` برای هر سه منبع خالی‌اند.
- Export پایگاه staging در Cloudflare وضعیت `complete` گرفته، اما URL امضاشده از محیط فعلی قابل دریافت نبود؛ فایل مستقل و آزمون restore هنوز اثبات نشده است.
- فهرست Secretهای Worker زنده خالی است؛ Secret bootstrap و حساب مالک زنده ایجاد نشده‌اند.
- هیچ منبع upstream فعال نیست؛ هیچ کانفیگ یا اشتراک قابل انتشار وجود ندارد.
- هیچ Cron یا همگام‌سازی خودکاری فعال نیست.
- تنظیمات observability: logs روشن و persist فعال، traces خاموش، `redact_query_string=false`؛ بازبینی و سخت‌سازی logging لازم است.

## موانع واقعی پیش از بهره‌برداری

1. **مجوز منابع:** هر سه منبع upstream فعلاً غیرفعال‌اند. برای ZEUS سند کتبی قابل نگهداری لازم است؛ Proxy Atlas و AzadNet نیز به اجازه روشن بازنشر نیاز دارند. ارجاع HTTPS ثبت‌شده فقط مدرک قابل پیگیری را الزام می‌کند و صحت حقوقی یا محتوای سند را خودکار تأیید نمی‌کند. بدون مجوز، فعال‌سازی انجام نشود.
2. **پشتیبان و بازیابی:** SQL export قبلی از D1ها گزارش شده، اما restore drill روی D1 مستقل هنوز اثبات نشده است.
3. **آزمون نسخه جدید:** آزمون HTTP و Chromium روی نسخه فعلی staging موفق است؛ پس از backup و تأیید مالک، نسخه ممیزی‌شده باید روی staging منتشر شود و smoke test همان نسخه تکرار شود. آزمون روی Android فیزیکی نیز باقی است.
4. **حساب مالک:** فقط پس از استقرار نسخه امن روی staging، Secret با نام `ADMIN_BOOTSTRAP_TOKEN` به‌صورت امن تنظیم و حساب owner ایجاد شود. تغییر Secret در Cloudflare می‌تواند نسخه جدیدی را فوراً deploy کند؛ آن را زودتر تنظیم نکنید و مقدار آن را در GitHub یا گفتگو ننویسید.
5. **امنیت مستقل:** penetration test شامل XSS، CSRF، SSRF، کنترل دسترسی، brute-force و abuse لازم است.
6. **مخزن GitHub:** مخزن در حال حاضر public است و شاخه‌های مشاهده‌شده branch protection ندارند. مالک باید public/private بودن و قواعد محافظت `main` را تعیین کند.
7. **دسترسی staging:** workers.dev فعلاً عمومی است. خاموش‌کردن آن بدون بررسی وابستگی‌ها ممکن است دسترسی فعلی را قطع کند.
8. **Production:** Worker و D1 مستقل، secrets، دامنه، backup، rollback و تأیید هزینه/دسترسی باید جداگانه آماده شوند.

## مسیر تحویل پیشنهادی

1. PR شماره 1 را فقط پس از بازبینی و تصمیم مالک درباره مخزن و branch protection بررسی کنید. PR فعلاً Draft است و نباید merge شود.
2. مجوز کتبی منابع موردنیاز را ثبت کنید؛ منابع فاقد مجوز خاموش بمانند.
3. backup مستقل بگیرید و restore drill را روی D1 تازه و جداگانه انجام دهید.
4. برای staging، پیکربندی انتشار کنترل‌شده و متصل به D1 staging واقعی را جدا از placeholderها آماده کنید.
5. با تأیید مالک، نسخه ممیزی‌شده را فقط روی staging مستقر کنید و smoke/مرورگر/موبایل را روی سرویس زنده تکرار کنید.
6. Secret bootstrap را پس از استقرار امن تنظیم کنید، owner را بسازید، ورود و تغییر رمز را بررسی کنید و پس از موفقیت Secret را حذف کنید.
7. فقط پس از تکمیل تمام موارد، Production مستقل را آماده و با تأیید صریح مالک منتشر کنید.

## خط قرمزها

- هیچ منبعی بدون مجوز کتبی فعال نمی‌شود.
- هیچ کانفیگی صرفاً به‌خاطر parse شدن، سالم اعلام نمی‌شود.
- هیچ sync خودکار یا Cron بدون آزمون جداگانه فعال نمی‌شود.
- هیچ Secret، داده کاربر یا فایل SQL در مخزن عمومی قرار نمی‌گیرد.
- هیچ restore مخرب، تغییر D1 زنده، انتشار Worker یا تغییر دامنه بدون تأیید مشخص مالک انجام نمی‌شود.

**نتیجه تحویل فعلی:** نسخه ممیزی‌شده از آزمون‌های خودکار و مرورگر محلی عبور کرده و برای بازبینی فنی آماده است؛ اما بهره‌برداری عمومی و Production هنوز تأیید نشده‌اند. این سند وضعیت واقعی را ثبت می‌کند و موارد باقی‌مانده را به‌عنوان کار انجام‌شده جا نمی‌زند.


## به‌روزرسانی اجرایی 2026-12-30، commit `bef45dba205f99327bb3de773ae0fea565dda5a6`

- گردش‌کار CI اصلاح شد تا شاخه ممیزی بتواند بسته staging را منتشر کند و مسیر استقرار محدود به Worker `azadv2ray-staging` داشته باشد.
- اجرای push: [run 52719260067](https://github.com/2233064-sudo/azadv2ray/actions/runs/52719260067). Job کنترل کیفیت موفق شد و Job `publish-bundle` نیز موفق شد. Artifact `azadv2ray-staging-bundle` با digest برابر `sha256:451d0fdebfc930d1cf7b45a9f65fb931f89748f1a6e13b423ed94b8906e752c3` ساخته شد. Artifact `azadv2ray-live-staging-dry-run` نیز با digest برابر `sha256:3918d35fe66f180afe551d9d03af2a8465786bf7a057e513a9d0453052f2a39b` ثبت شد.
- Job `deploy-staging-audit` به علت نبود Secret مخزن با نام `CLOUDFLARE_API_TOKEN` متوقف شد؛ مرحله deploy اجرا نشد و jobهای smoke وابسته به deploy رد شدند. این شکست عمداً fail-closed است و به معنی انتشار موفق نیست.
- Job مرورگر در آخرین بررسی هنوز در حال اجرا بود؛ نتیجه نهایی browser-smoke باید از همان run خوانده شود.

### تنها اقدام دستی لازم برای بازکردن گیت استقرار Staging

در GitHub مخزن `2233064-sudo/azadv2ray` وارد مسیر **Settings → Secrets and variables → Actions → New repository secret** شوید و Secret با نام دقیق `CLOUDFLARE_API_TOKEN` بسازید. مقدار آن باید یک Cloudflare API Token محدود به همان حساب و با مجوز **Workers Scripts: Edit** باشد؛ در صورت امکان دسترسی را به Worker آزمایشی محدود کنید. از Global API Key استفاده نکنید. مقدار توکن را در گفتگو، کد، فایل مخزن یا گزارش Actions قرار ندهید. پس از ذخیره، یک commit جدید روی شاخه ممیزی یا اجرای مجدد workflow لازم است تا استقرار کنترل‌شده اجرا شود.

این توکن صرفاً برای استقرار Worker آزمایشی `azadv2ray-staging` است. این مجوز هیچ اجازه‌ای برای استقرار Production، تغییر D1 اصلی، فعال‌سازی منابع upstream یا ساخت حساب مالک ایجاد نمی‌کند. Secret جداگانه `ADMIN_BOOTSTRAP_TOKEN` تا بعد از استقرار امن نباید تنظیم شود.


## بازبینی تکمیلی پس از پایان CI، 2026-12-30

- اجرای push شماره [52719260067](https://github.com/2233064-sudo/azadv2ray/actions/runs/52719260067) اکنون کامل است: `quality=success`، `browser-smoke=success` و `publish-bundle=success`. استقرار همچنان به علت نبود `CLOUDFLARE_API_TOKEN` شکست fail-closed دارد؛ بنابراین jobهای smoke وابسته به نسخه جدید اجرا نشده‌اند.
- بررسی مجدد Cloudflare در زمان این بازبینی: Worker `azadv2ray-staging` همچنان همان deployment فعال با 100٪ ترافیک روی version `55207a68-3fe0-44d0-9822-cea1be5525fb` است که در 2026-12-29 ساخته شده؛ نسخه ممیزی‌شده commit `bef45dba205f99327bb3de773ae0fea565dda5a6` هنوز روی Worker فعال نشده است.
- Binding زنده Worker به D1 با نام `azadv2ray-staging-db` تأیید شد؛ workers.dev برای `azadv2ray-staging.tir140412.workers.dev` فعال است. این تأیید فقط وضعیت اتصال/پیکربندی است، نه تأیید انتشار نسخه جدید.
- تنظیمات observability اکنون دوباره خوانده شد: `redact_query_string=true`، logs enabled و persist، traces disabled. این وضعیت نسبت به مقدار قبلی `false` اصلاح و تأیید شده است.
- فهرست Secretهای Worker در Cloudflare خالی است؛ به‌ویژه `ADMIN_BOOTSTRAP_TOKEN` هنوز ایجاد نشده است. این Secret نباید پیش از استقرار نسخه امن و آماده‌سازی حساب مالک اضافه شود.
- شمارش read-only دوباره روی D1 staging انجام شد: users=0، configs=0، source_files=0، subscriptions=0، audit_logs=0 و source_sync_history=0. شناسایی جداول نیز 17 جدول را نشان داد. هیچ write اجرا نشد.

**تفسیر:** آزمون کد و مرورگر روی commit ممیزی موفق است، ولی این نتایج جایگزین آزمون روی Worker پس از استقرار نیستند. هیچ‌یک از نسخه فعال Worker، داده‌های D1 یا وضعیت منابع upstream با این بازبینی تغییر داده نشد.
