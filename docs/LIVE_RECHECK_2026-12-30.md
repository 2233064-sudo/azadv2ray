# بازبینی زنده تکمیلی AZADV2RAY
تاریخ: 2026-12-30

این یادداشت فقط مشاهدات read-only جدید را ثبت می‌کند. هیچ Worker deploy نشده و هیچ داده یا migration در D1 تغییر نکرده است.

## Worker staging
- نام: `azadv2ray-staging`
- binding پایگاه داده: `DB` به `azadv2ray-staging-db` با شناسه `ce755d26-add1-4a45-95a6-3f97786b7b7d`
- `APP_ENV=staging` و `PUBLIC_APP_NAME=AZADV2RAY STAGING`
- تنظیم زنده Observability: `redact_query_string=true`، logs enabled/persisted، traces disabled.
- فهرست Worker Secrets خالی است؛ بنابراین `ADMIN_BOOTSTRAP_TOKEN` هنوز تنظیم نشده و owner زنده ساخته نشده است.

## D1 staging
Queryهای مستقیم فقط‌خواندنی موفق شدند. 18 جدول در فهرست SQLite دیده شد؛ شامل جدول‌های برنامه و جدول‌های داخلی Cloudflare/SQLite.
شمارش زنده:
- users: 0
- configs: 0
- source_files: 0
- subscriptions: 0
- audit_logs: 0
- source_sync_history: 0

منابع:
- AzadNet Clash: غیرفعال، مجوز unknown
- Proxy Atlas: غیرفعال، مجوز unknown
- ZEUS: غیرفعال، مجوز restricted

هیچ منبعی فعال نشده و هیچ sync انجام نشده است.

## ظرفیت و بازیابی
- فهرست API حساب Cloudflare در زمان بررسی 10 پایگاه D1 را برگرداند. این عدد به‌تنهایی سقف مجاز حساب یا نبود ظرفیت پایگاه یازدهم را اثبات نمی‌کند؛ محدودیت واقعی plan/quota هنوز جداگانه تأیید نشده است.
- Export قبلی D1 با وضعیت complete گزارش شده، اما فایل SQL مستقل دریافت و restore آزمایشی آن تأیید نشده است.
- از پایگاه‌های پروژه‌های دیگر برای آزمایش بازیابی استفاده نشده است.
- تا فراهم شدن فایل backup قابل دریافت و مقصد restore مستقل، استقرار نسخه‌ای که ممکن است migration اجرا کند انجام نمی‌شود.

## وضعیت تحویل
CI شاخه ممیزی روی commit کد تأییدشده قبلی موفق بوده است (81 آزمون). این بازبینی زنده به‌تنهایی جایگزین اجرای دوباره CI، restore drill، deploy کنترل‌شده، تست Android فیزیکی یا penetration test مستقل نیست.
Worker زنده همچنان روی نسخه 17 باقی مانده و Production AZADV2RAY منتشر نشده است.

## اقدام بعدی
باید مسیر انتقال امن export به یک GitHub Actions artifact یا مخزن پشتیبان مستقل فراهم شود؛ سپس فایل SQL با hash ثبت و روی یک D1 مستقل restore و شمارش/ساختار آن تطبیق داده شود. پس از آن می‌توان انتشار staging را با rollback قابل اجرا انجام داد.
