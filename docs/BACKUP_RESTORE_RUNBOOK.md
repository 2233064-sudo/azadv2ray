# AZADV2RAY: پشتیبان‌گیری، بازیابی و بازگشت انتشار

این راهنما برای آماده‌سازی عملیات امن است. هیچ‌یک از فرمان‌های این سند در زمان نگارش روی D1 یا Worker زنده اجرا نشده‌اند.

## 1) اصول غیرقابل‌مذاکره

- از فایل `wrangler.jsonc` این شاخه برای عملیات remote استفاده نکنید. شناسه D1 آن عمداً UUID صفر و نام Worker آن recovery است.
- پیش از هر عملیات، نام Worker، نام و شناسه D1، حساب Cloudflare و محیط را با Dashboard تطبیق دهید.
- فایل‌های backup شامل داده‌های حساس‌اند. آن‌ها را در Git commit نکنید، در لینک عمومی نگذارید و در فضای رمزگذاری‌شده با دسترسی محدود نگه دارید.
- هیچ‌وقت restore را روی D1 فعلی اجرا نکنید مگر اینکه backup تازه، تأیید مالک، پنجره نگهداری و برنامه بازگشت مستقل وجود داشته باشد.
- D1 staging فعلی داده عملیاتی/کاربر ندارد طبق آخرین بررسی فقط‌خواندنی، اما این موضوع باید درست پیش از عملیات دوباره تأیید شود.

## 2) Export کامل D1 به فایل SQL

Cloudflare روش استاندارد export را با Wrangler پشتیبانی می‌کند. ابتدا یک فایل config خصوصی و خارج از مخزن بسازید که فقط D1 واقعی موردنظر را تعریف کند. مقدار `database_id` باید از Cloudflare Dashboard/API تأیید شود؛ آن را از این سند حدس نزنید.

نمونه حداقلی فایل خصوصی `/secure/azadv2ray-backup.wrangler.jsonc`:

```jsonc
{
  "name": "azadv2ray-backup-readonly",
  "compatibility_date": "2026-12-29",
  "d1_databases": [
    {
      "binding": "DB",
      "database_name": "<EXACT_D1_DATABASE_NAME>",
      "database_id": "<VERIFIED_D1_DATABASE_UUID>"
    }
  ]
}
```

پس از تأیید شناسه و ورود با حساب Cloudflare دارای مجوز لازم:

```sh
umask 077
mkdir -p ./private-backups
npx wrangler d1 export <EXACT_D1_DATABASE_NAME> --remote --output=./private-backups/azadv2ray-<ENV>-<UTC_TIMESTAMP>.sql --config=/secure/azadv2ray-backup.wrangler.jsonc
sha256sum ./private-backups/azadv2ray-<ENV>-<UTC_TIMESTAMP>.sql
```

- فرمان بالا export می‌گیرد و D1 را تغییر نمی‌دهد.
- خروجی را بازبینی کنید: وجود schema، تعداد رکوردهای مورد انتظار و نبود خطای export.
- checksum را جدا از فایل و در محل امن ثبت کنید.
- dump را به Git یا فضای عمومی منتقل نکنید.
- از گزینه `sqlite3_cli_only` برای backup قابل import استفاده نکنید؛ Cloudflare اعلام کرده dump آن سازگاری import به D1 ندارد.

## 3) بازیابی آزمایشی، فقط روی D1 تازه و جداگانه

1. یک D1 جدید با نامی مانند `azadv2ray-restore-drill` بسازید؛ هرگز نام/شناسه D1 staging یا production را وارد نکنید.
2. config خصوصی جداگانه‌ای بسازید که فقط به D1 تازه اشاره کند.
3. checksum فایل را دوباره بررسی کنید.
4. SQL را روی D1 تازه اجرا کنید:

```sh
npx wrangler d1 execute azadv2ray-restore-drill --remote --file=./private-backups/<BACKUP_FILE>.sql --config=/secure/azadv2ray-restore-drill.wrangler.jsonc
```

5. جدول‌ها، indexها، شمار رکوردها و سازگاری queryها را با snapshot/گزارش قبل از backup مقایسه کنید.
6. اجرای Worker آزمایشی را با D1 بازیابی‌شده و بدون ترافیک عمومی تست کنید.
7. نتیجه، زمان، checksum و تفاوت‌ها را ثبت کنید. اگر restore drill موفق نشد، هیچ‌گاه آن را روی D1 اصلی تکرار نکنید.

## 4) Time Travel در D1

Time Travel برای بازگردانی نقطه‌ای است و جایگزین backup مستقل خارج از Cloudflare نیست. مستندات Cloudflare در زمان نگارش، نگهداری تا 7 روز در Workers Free و تا 30 روز در Workers Paid را ذکر می‌کند.

اطلاعات bookmark را فقط برای D1 دقیق و تأییدشده بخوانید:

```sh
npx wrangler d1 time-travel info <EXACT_D1_DATABASE_NAME> --config=/secure/azadv2ray-backup.wrangler.jsonc
```

Restore با bookmark، دیتابیس را درجا به حالت قبلی برمی‌گرداند و عملیات مخرب/اثرگذار است. فقط پس از backup دستی تازه، بررسی bookmark، توقف نوشتن‌ها، تأیید صریح مالک و برنامه بازگشت اجرا شود:

```sh
npx wrangler d1 time-travel restore <EXACT_D1_DATABASE_NAME> --bookmark=<VERIFIED_BOOKMARK> --config=/secure/azadv2ray-backup.wrangler.jsonc
```

این فرمان در عملیات فعلی اجرا نشده است.

## 5) بازگشت نسخه Worker

Cloudflare rollback یک deployment جدید ایجاد می‌کند که نسخه انتخاب‌شده را به 100٪ ترافیک می‌فرستد. این کار فوری و سراسری است و می‌تواند روی routeها و domainهای Worker اثر بگذارد. پیش از اجرا:
- Worker و محیط را دقیقاً شناسایی کنید.
- نسخه پایدار قبلی و شناسه آن را از Deployments ثبت کنید.
- سازگاری نسخه قدیمی با bindingهای فعلی D1/KV و تغییرات schema را بررسی کنید.
- در صورت تغییر schema، rollback کد به‌تنهایی کافی نیست؛ سازگاری عقب‌رو یا برنامه بازیابی داده لازم است.
- تأیید صریح مالک و مانیتورینگ پس از rollback الزامی است.

فرمان نمونه، فقط پس از تأیید:

```sh
npx wrangler rollback <VERIFIED_WORKER_VERSION_ID> --name=<EXACT_WORKER_NAME>
```

طبق مستندات Cloudflare، rollback نسخه قبلی را به‌عنوان deployment جدید روی 100٪ ترافیک فعال می‌کند. نسخه‌های قابل انتخاب محدود به 100 نسخه اخیر است و retention نسخه‌ها نیز باید بررسی شود.

## 6) دروازه انتشار Production

تا وقتی تمام موارد زیر شواهد قابل بازبینی ندارند، انتشار ممنوع است:
- سورس TypeScript ماژولار و build تکرارپذیر بازیابی/بازسازی شده باشد.
- CSP بدون `unsafe-inline` در مرورگر واقعی تست شده باشد.
- bootstrap مالک rate limit و token کوتاه‌عمر/یک‌بارمصرف داشته باشد.
- تست احراز هویت، کنترل دسترسی، نشست و CSRF با نشست معتبر موفق باشد.
- penetration test مستقل و بررسی XSS/CSRF/SSRF انجام شده باشد.
- مجوز کتبی بازنشر برای هر منبع فعال موجود باشد.
- sync و مانیتورینگ با منابع مجاز در محیط ایزوله تست شده باشد.
- backup و restore drill روی D1 مستقل موفق باشد.
- rollback تمرینی Worker و برنامه سازگاری schema تأیید شده باشد.
- D1 و Worker Production از staging مستقل باشند.
- مالک، دامنه، دسترسی عمومی، هزینه‌ها و زمان انتشار را صریحاً تأیید کرده باشد.

## منابع رسمی Cloudflare

- D1 export/import: https://developers.cloudflare.com/d1/best-practices/import-export-data/
- D1 Time Travel و retention: https://developers.cloudflare.com/d1/reference/time-travel/
- Worker rollback: https://developers.cloudflare.com/workers/versions-and-deployments/rollbacks/
- Worker version/deployment: https://developers.cloudflare.com/workers/versions-and-deployments/

## وضعیت اجرا در 2026-12-29

این فایل یک runbook مستندشده است، نه مدرک backup یا restore انجام‌شده. هیچ backup از D1 ابری دانلود نشده، هیچ restore آزمایشی اجرا نشده و هیچ Worker rollback/deploy انجام نشده است.
