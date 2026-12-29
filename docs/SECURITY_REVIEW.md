# بازبینی امنیتی AZADV2RAY

تاریخ: 2026-12-29  
شاخه مورد بررسی: audit/foundation-review-2026-12-29  
پایه سورس: develop/foundation  
دامنه: بازبینی کد، تست CI، پیکربندی Wrangler و وضعیت ثبت‌شده Cloudflare. این سند penetration test یا گواهی امنیت مستقل نیست.

## اصلاحات اجراشده در شاخه ممیزی

- CSP صفحه پنل از unsafe-inline به nonce تصادفی 128-bit برای هر پاسخ منتقل شد.
- nonce روی هر دو عنصر inline style و script اعمال می‌شود.
- تست‌ها وجود nonce در CSP، یکسان بودن nonce در HTML و header، و متفاوت بودن nonce بین دو پاسخ را بررسی می‌کنند.
- bootstrap مالک از auth_rate_limits استفاده می‌کند: پس از پنج توکن اشتباه در پنجره 15 دقیقه‌ای، IP برای 15 دقیقه مسدود می‌شود.
- ورود مدیر علاوه بر محدودیت IP+ایمیل، bucket مستقل IP دارد؛ تغییر ایمیل دیگر محدودیت IP را دور نمی‌زند.
- پاسخ IP مسدودشده HTTP 429 است.
- آزمون واحد، ثبت تلاش ناموفق، قفل پس از پنج تلاش و اعتبارسنجی ایمیل را پوشش می‌دهد.
- پیکربندی پیش‌فرض Wrangler فقط azadv2ray-dev و env.staging فقط azadv2ray-staging-recovery را هدف می‌گیرد؛ هر دو workers_dev=false و D1 placeholder دارند و به Worker/D1 زنده متصل نیستند.
- اسکریپت‌های deploy مستقیم staging و production حذف شده‌اند. build فقط dry-run است.
- release safety gate در CI نبود deploy script و عدم اتصال default config به D1 production را کنترل می‌کند.
- GitHub Actions استفاده‌شده در workflow ممیزی به SHA ثابت pin شده‌اند.

## یافته‌های باقی‌مانده

1. **استقرار اصلاحات:** تغییرات بالا فقط در شاخه ممیزی‌اند. Worker زنده staging همچنان نسخه 17 است و هنوز nonce CSP یا bootstrap rate limit جدید را اجرا نمی‌کند.
2. **تست مرورگر:** Chromium headless با viewport موبایل 390px روی Worker و D1 محلی موفق شد؛ bootstrap، login، dashboard، logout، CSP nonce، console و خطاهای runtime بررسی شدند. آزمون روی staging زنده و دستگاه Android فیزیکی هنوز باقی است.
3. **CSRF با نشست معتبر:** آزمون یکپارچه روی Worker و D1 محلی انجام شد: درخواست cross-origin با cookie معتبر 403 گرفت، درخواست same-origin همان نشست عملیات مجاز را با 201 انجام داد. این تست، دفاع Origin را در محیط محلی اثبات می‌کند؛ بررسی مرورگر واقعی و استقرار staging همچنان باقی است.
4. **Penetration test:** آزمون مستقل XSS، CSRF، SSRF، کنترل دسترسی، brute-force، abuse و rate-limit لازم است.
5. **Bootstrap واقعی:** Secret تنظیم نشده و حساب owner ساخته نشده است. تا استقرار نسخه بازبینی‌شده و آزمون زنده، Secret تنظیم نشود.
6. **Log redaction و retention:** سیاست نگهداری و حذف logها، redaction داده حساس و پایش خطاها باید نهایی شود.
7. **منابع upstream:** مجوز بازنشر برای هیچ‌یک از سه منبع تأیید نشده؛ هر سه باید غیرفعال بمانند.
8. **Health check پروکسی:** فقط parse ساختاری انجام می‌شود؛ اتصال واقعی پروکسی آزمایش نشده و هیچ کانفیگی نباید healthy شود.
9. **GitHub:** مخزن public است و شاخه‌های مشاهده‌شده protected=false هستند. مالک باید private/public بودن را تصمیم بگیرد و برای main قواعد PR/CI را فعال کند.
10. **Cloudflare:** workers.dev برای staging فعال است. غیرفعال‌سازی آن بدون بررسی وابستگی‌ها انجام نشده است.
11. **Backup restore drill:** SQL export قبلی گزارش شده، اما restore آزمایشی روی D1 مستقل اثبات نشده است.
12. **Production:** Worker production منتشر نشده و مسیر deploy production در شاخه ممیزی عمداً حذف شده است.

## شواهد آزمون

- CI پایه سورس commit 4f4ef1645e09abadbc199bf8706ae6b3739af43e: run 52534555812 موفق، 68 تست، typecheck، npm audit، build و smoke staging.
- CI شاخه ممیزی commit 9c3d55e90c2852a4f7cd1986a466bce55cfbf17d: run 52586754632 موفق، 73 تست در 21 فایل، typecheck، npm audit، release safety gate و dry-run build.
- CI commit `9422f7f6780719527b5268b9eeaf38e0ef16f6fa`: run `52613163731` موفق؛ 73 تست، valid-session CSRF (403 cross-origin / 201 same-origin)، bootstrap واقعی محلی، تغییر رمز، ابطال نشست پس از logout، npm audit و dry-run build همگی موفق.
- CI commit `d20f62b75adc1a0af76c30be0527ff07070e6d98`: run `52614245886` موفق؛ 73 تست، typecheck، npm audit با صفر آسیب‌پذیری high/critical، build، smoke محلی و job مرورگر Chromium موفق. مرورگر واقعی، CSP nonce، bootstrap/login/dashboard/logout، نبود CSP violation و خطای runtime، و viewport موبایل 390px بررسی شدند.
- CI نهایی run 52589268636 و PR run 52589276932 موفق شدند: 73 تست در 21 فایل، local D1 migrations، HTTP smoke محلی و lockout واقعی bootstrap/login با D1 محلی.
- در اجرای ممیزی، publish-bundle و smoke-staging عمداً skipped شدند.
- هیچ Worker deploy، D1 write، migration ابری، secret update یا source activation انجام نشده است.

## نتیجه

شاخه ممیزی از نظر تست خودکار و build آزمایشی موفق است، اما برای بهره‌برداری عمومی آماده نیست. اولویت بعدی: آزمون روی staging و Android فیزیکی، آزمون امنیتی مستقل، backup/restore drill، تصمیم مجوز منابع، سپس انتشار کنترل‌شده staging با تأیید مالک.
