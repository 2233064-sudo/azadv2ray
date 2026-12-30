# چک‌لیست تحویل AZADV2RAY

## تکمیل‌شده در شاخه ممیزی
- [x] بازیابی شاخه دارای سورس ماژولار TypeScript و تطبیق با commit سورس Worker نسخه 17.
- [x] CI پایه سورس: اجرای اولیه 68 آزمون؛ آخرین CI روی شاخه ممیزی 81 آزمون در 21 فایل، typecheck، npm audit و build موفق.
- [x] CSP nonce به‌جای unsafe-inline.
- [x] محدودسازی bootstrap پس از پنج تلاش ناموفق در 15 دقیقه.
- [x] محدودیت login مستقل برای IP و IP+ایمیل.
- [x] تست‌های جدید CSP، bootstrap و login rate limiting؛ مجموع 81 آزمون موفق؛ local D1 و Worker HTTP smoke نیز موفق.
- [x] ایزوله‌سازی پیکربندی پیش‌فرض و env.staging از Worker/D1های زنده با placeholder.
- [x] پیکربندی مستقل wrangler.staging-live.toml برای ساخت dry-run با Worker و D1 واقعی؛ CI ساخت این هدف را بدون انتشار با موفقیت اعتبارسنجی کرد.
- [x] دریافت و بررسی هر دو artifact نهایی CI؛ SHA-256 با digest اعلام‌شده GitHub تطبیق داده شد و `node --check` برای هر دو فایل JS موفق بود.
- [x] GET-only smoke روی Worker staging زنده: health/database connected، سه منبع و صفر قابل انتشار، admin و auth بدون نشست هر دو 401؛ بدون POST یا write.
- [x] حذف اسکریپت‌های deploy مستقیم تا زمان تأیید انتشار.
- [x] GitHub Actions در workflow ممیزی به SHA ثابت pin شده‌اند.
- [x] release safety gate، local D1 migrations، Worker HTTP smoke، bootstrap lockout و login IP lockout روی D1 محلی و build dry-run موفق.
- [x] مستندسازی backup، Time Travel و restore در docs/RECOVERY.md.
- [x] ثبت وضعیت منابع و محدودیت مجوزها.
- [x] الزام ارجاع HTTPS، زمان بازبینی و شناسه بازبین در مسیر فعال‌سازی و همگام‌سازی منبع؛ ارجاع به‌تنهایی مجوز حقوقی را اثبات نمی‌کند.

## بازمانده پیش از بهره‌برداری عمومی
- [ ] استقرار کنترل‌شده نسخه ممیزی‌شده روی staging؛ CI و مرورگر موفق‌اند، اما GitHub Secret لازم برای deploy هنوز موجود نیست و backup/restore مستقل نیز اثبات نشده است.
- [x] تست Chromium headless با CSP nonce، bootstrap/login/dashboard/logout، console، runtime errors و viewport موبایل 390px روی Worker/D1 محلی.
- [x] آزمون Chromium روی UI زنده staging با viewport 390px: صفحه و فرم ورود نمایش داده شد، داشبورد بدون نشست مخفی بود، هیچ درخواست تغییردهنده‌ای ارسال نشد و خطای runtime/console/CSP دیده نشد.
- [x] CI push شماره 52719260067: quality، browser-smoke و publish-bundle موفق شدند؛ deploy به علت نبود `CLOUDFLARE_API_TOKEN` عمداً fail-closed متوقف شد.
- [x] اصلاح منطق انتشار بسته audit در commit `78fede947f81eb6b4410f1f9aadbae08021a2c24`: خروجی audit به شاخه مستقل `build/audit-staging-bundle` می‌رود و stale-check مخصوص `develop/foundation` باقی می‌ماند؛ CI این اصلاح در حال اجراست.
- [ ] آزمون UI روی گوشی Android فیزیکی.
- [x] تست یکپارچه CSRF با نشست معتبر روی D1/Worker محلی: cross-origin=403 و same-origin=201؛ آزمون مرورگر واقعی همچنان باقی است.
- [ ] penetration test مستقل شامل XSS، SSRF، کنترل دسترسی، brute-force و abuse.
- [ ] log redaction، retention و مانیتورینگ عملیاتی؛ در تنظیمات زنده query-string redaction خاموش گزارش شده است.
- [ ] تنظیم Secret bootstrap فقط پس از انتشار نسخه امن و تست زنده.
- [x] ایجاد حساب owner آزمایشی روی D1 محلی و تست login/logout/change-password؛ حساب/Secret زنده staging هنوز ایجاد نشده است.
- [ ] مجوز کتبی قابل اتکا برای هر منبع پیش از فعال‌سازی.
- [ ] sync محدود و کنترل‌شده فقط برای منبع دارای مجوز.
- [ ] health check واقعی فقط برای endpointهایی که تست اتصال آن‌ها مجاز است.
- [ ] backup مستقل دریافت‌شده و restore drill موفق روی D1 تازه (Export در Cloudflare کامل گزارش شده، اما URL امضاشده قابل دریافت نبود و فایل SQL مستقل/restore تأیید نشده است).
- [ ] تمرین rollback Worker و بررسی سازگاری schema.
- [ ] تصمیم مالک درباره public/private بودن مخزن و branch protection برای main.
- [ ] تصمیم مالک درباره public workers.dev برای staging.
- [ ] ساخت پیکربندی Production مستقل، Worker و D1 مستقل.
- [ ] تأیید هزینه‌ها، دسترسی‌ها، دامنه و برنامه انتشار توسط مالک.
- [ ] انتشار Production فقط پس از بسته‌شدن تمام موارد بالا و تأیید صریح مالک.

## وضعیت محیط‌ها
- main: دست‌نخورده.
- develop/foundation: سورس پایه و آخرین نسخه منتشرشده staging.
- audit/foundation-review-2026-12-29: اصلاحات امنیتی و تست‌های جدید؛ deploy نشده.
- build/staging-bundle: artifact آزمایش‌شده.
- Worker staging: نسخه 17، بدون تغییر در این ممیزی؛ GET-only live smoke موفق.
- Wrangler live target: فقط dry-run ساخته و اعتبارسنجی شده؛ deploy انجام نشده.
- Worker secrets: فهرست خالی؛ bootstrap token و owner زنده وجود ندارند.
- Worker production: منتشر نشده.
- D1 staging/production: هیچ write یا migration در این ممیزی انجام نشده.
- منابع upstream: همگی غیرفعال.

**معیار تحویل نهایی:** هیچ‌یک از موارد باز نباید صرفاً با مستندات تیک بخورد؛ برای هر مورد باید شواهد اجرای واقعی و قابل بازبینی ثبت شود.
