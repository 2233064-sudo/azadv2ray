# AZADV2RAY

**AZAD V2RAY | Advanced Proxy & Configuration Management System**

سامانه مستقل برای کشف منابع مجاز، دریافت داده‌های کانفیگ، اعتبارسنجی ساختاری، مدیریت کشورها و انتشار Subscription امن.

## وضعیت فعلی

**وضعیت: بازیابی staging با smoke test محلی موفق؛ هنوز آماده بهره‌برداری عمومی نیست.**

- مخزن `main` فاقد سورس اصلی برنامه بود.
- باندل منتشرشده Worker آزمایشی و snapshot ساختار D1 در شاخه ممیزی حفظ شده‌اند.
- CI محلی موفق شده است: npm ci، syntax/security checks، 17 تست واحد، D1 محلی، پنل/API و آزمون‌های عدم احراز هویت و Origin guard؛ CSRF با نشست معتبر هنوز اثبات نشده است.
- سورس اصلی TypeScript و زنجیره deploy تکرارپذیر production هنوز بازیابی نشده‌اند.
- هیچ منبعی به دلیل وضعیت مجوز فعال نیست و هیچ کانفیگی در D1 موجود نیست.
- Production deploy انجام نشده است.

## اصول امنیت و انتشار

- داده‌های منابع غیرقابل اعتمادند و هرگز به‌عنوان کد اجرا نمی‌شوند.
- دریافت موفق فایل به معنی سالم بودن پروکسی‌های داخل آن نیست.
- منابع فاقد مجوز روشن برای بازنشر غیرفعال می‌مانند.
- هیچ اتصال، Relay یا کانفیگی بدون مجوز مالک استفاده نمی‌شود.
- Secretها فقط از محیط امن و متغیرهای محیطی تأمین می‌شوند.
- نسخه پایدار از شاخه توسعه جدا نگهداری می‌شود.
- سرویس پولی بدون تأیید صریح فعال نخواهد شد.

## وضعیت بازیابی

شاخه ممیزی: [audit/staging-review-2026-12-29](https://github.com/2233064-sudo/azadv2ray/tree/audit/staging-review-2026-12-29)

- [گزارش ممیزی](AUDIT_2026-12-29.md)
- [وضعیت بازیابی](docs/RECOVERY_STATUS.md)
- [فهرست منابع](docs/SOURCE_INVENTORY.md)
- [بررسی مجوزها](docs/LICENSING.md)
- [بازبینی امنیتی](docs/SECURITY_REVIEW.md)
- [تست‌های parser و source discovery](docs/PARSER_TESTING.md)
- [چک‌لیست تحویل](docs/DELIVERY_CHECKLIST.md)
- [راهنمای پشتیبان‌گیری، بازیابی و rollback](docs/BACKUP_RESTORE_RUNBOOK.md)
- [فهرست API مشاهده‌شده](docs/API_INVENTORY.md)
- [سیاست امنیت](SECURITY.md)
- [باندل بازیابی staging](recovery/worker.bundle.js)
- [Snapshot ساختار D1](recovery/schema.snapshot.sql)

## فناوری هدف

Cloudflare Workers, D1, KV (در صورت نیاز)، Cron Triggers، TypeScript، Web UI/PWA و GitHub Actions.

## License

کد اختصاصی AZADV2RAY تا تعیین مجوز نهایی، All Rights Reserved است. مجوز هر منبع ثالث جداگانه بررسی می‌شود.
