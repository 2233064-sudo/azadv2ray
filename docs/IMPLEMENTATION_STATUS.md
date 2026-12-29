# وضعیت پیاده‌سازی AZADV2RAY

آخرین بازبینی: 2026-12-29
شاخه توسعه: `develop/foundation`
شاخه پایدار: `main` (تغییرات توسعه هنوز ادغام نشده‌اند)

## زیرساخت و انتشار آزمایشی
- Cloudflare D1 مستقل در EU:
  - Production: `azadv2ray-db`
  - Staging: `azadv2ray-staging-db`
- Migrationهای پایه، احراز هویت، شواهد مجوز و محدودیت تک‌مالک روی هر دو دیتابیس اعمال شده‌اند.
- Worker جدید `azadv2ray-staging` در 2026-12-29 با bundle کامپایل‌شده از commit `e7e0d1f` و GitHub Actions run `52523606900` منتشر شد. پس از انتشار، smoke test مستقل بعدی برای تأیید همان deployment اجرا می‌شود.
- Worker آزمایشی: https://azadv2ray-staging.tir140412.workers.dev
- Bindingها پس از انتشار بررسی شده‌اند: `DB` به دیتابیس staging، `APP_ENV=staging` و نام عمومی AZADV2RAY STAGING.
- Workers.dev فعال است؛ observability فعال است.
- Cron و همگام‌سازی خودکار غیرفعال‌اند.
- Production Worker هنوز منتشر نشده و `main` تغییر نکرده است.
- مخزن GitHub هنوز عمومی است. هیچ Secret در مخزن قرار ندارد.

## قابلیت‌های پیاده‌سازی‌شده در شاخه توسعه
- پنل فارسی RTL واکنش‌گرا با ورود، bootstrap یک‌باره، مدیریت منابع، کشورها، صف بررسی، کاربران و اشتراک‌ها.
- احراز هویت: PBKDF2-SHA256 با salt تصادفی، نشست opaque با hash در D1، cookieهای HttpOnly/Secure/SameSite=Strict، خروج، تغییر رمز و rate-limit ورود.
- محدودیت دیتابیسی برای وجود تنها یک owner.
- مدیریت کاربران و وضعیت حساب، با محدودیت نقش‌ها و audit log.
- مدیریت منابع: تأیید مجوز توسط owner، ثبت شواهد، فعال‌سازی جداگانه و ثبت رویداد.
- کشف کامل recursive tree برای مخازن allowlist شده؛ inventory فایل‌ها شامل مسیر، URL خام، Git blob SHA، اندازه، وضعیت fetched/discovered/missing.
- دریافت محدودشده: حداکثر 50 فایل در هر اجرا، 1 MB برای هر فایل، timeout و host allowlist؛ فایل‌ها بر اساس قدیمی‌ترین زمان دریافت چرخانده می‌شوند.
- استخراج و حذف تکراری URIها؛ parser ساختاری VLESS، Trojan، VMess، Shadowsocks، SOCKS و HTTP(S).
- کشور فقط از مسیرهای صریح کشور در منبع استخراج می‌شود؛ کد نامعتبر به `ZZ` برمی‌گردد. کشورها پیش‌فرض غیرفعال هستند.
- ذخیره کانفیگ‌ها با وضعیت `review`؛ هیچ parse موفقی به معنی اتصال سالم نیست.
- صدور و لغو Subscription با توکن تصادفی و hash ذخیره‌شده؛ خروجی فقط کانفیگ‌های `healthy` و کشورهای فعال را ارائه می‌دهد.
- CI: TypeScript، Vitest، Wrangler dry-run، artifact و شاخه ایزوله `build/staging-bundle`.
- آخرین مجموعه آزمون موفق: 10 فایل تست و 26 آزمون؛ typecheck و Wrangler build موفق. GitHub Actions run `52523606900` هر سه job کیفیت، smoke و انتشار artifact را با موفقیت تمام کرد.
- GitHub Actions یک HTTP smoke test برای صفحه، health/D1، صفر بودن publishable sources، محافظت API مدیر، auth/me بدون نشست، bootstrap با توکن نامعتبر، اشتراک نامعتبر و رد content-type نامعتبر login اجرا کرده است. اجرای run `52523606900` موفق شد؛ smoke پس از آخرین upload bundle نیز باید دوباره تأیید شود.

## وضعیت منابع
- ZEUS: مجوز اختصاصی؛ استفاده مشتق/بازنشر نیازمند اجازه کتبی. هنوز مدرک در پنل ثبت نشده.
- Proxy Atlas: مجوز بازنشر روشن نیست.
- AzadNet Clash: مجوز بازنشر روشن نیست.
- هر سه منبع در D1 غیرفعال‌اند؛ هیچ همگام‌سازی واقعی انجام نشده است.
- تعداد منابع فعال و دارای مجوز: صفر.
- هیچ کانفیگ وارد D1 نشده و هیچ کانفیگی `healthy` نیست.
- کشور اولیه `ZZ` است؛ فهرست کشورها هنگام sync مجاز از مسیر فایل‌ها تکمیل می‌شود.

## موارد باقی‌مانده پیش از بهره‌برداری نهایی
1. اجرای HTTP smoke test پس از آخرین deployment و تست کامل bootstrap/login/logout/change-password، APIهای مدیریتی و Subscription با حساب آزمایشی.
2. تنظیم Secret `ADMIN_BOOTSTRAP_TOKEN` در Cloudflare Secret Manager و ایجاد حساب owner توسط مالک پروژه. Secret در GitHub یا کد قرار نگیرد.
3. ثبت سند اجازه کتبی/مجوز برای هر منبع و فعال‌سازی جداگانه فقط پس از بررسی حقوق داده‌های ثالث.
4. اجرای sync محدود روی یک منبع مجاز، کنترل inventory، country mapping، dedup، provenance و rollback.
5. طراحی و اجرای health check واقعی، مجاز و محدود؛ تا آن زمان کانفیگ‌ها در وضعیت review می‌مانند و Subscription خالی است.
6. تکمیل مدیریت Relay با تأیید مالکیت و آزمون محدود.
7. پشتیبان‌گیری و بازیابی D1 و آزمون restore.
8. آزمون امنیتی مستقل، rate limit لبه، سیاست نگهداری داده، log redaction و مانیتورینگ.
9. بررسی هزینه و سهمیه سرویس‌ها؛ هیچ قابلیت پولی بدون تأیید فعال نشود.
10. CI/CD انتشار staging و production، آزمون کامل staging و ادغام امن به main.
11. خصوصی‌سازی مخزن پس از پایان بررسی و پیش از انتشار عمومی نهایی.

## خط قرمز انتشار
هیچ منبعی بدون مدرک مجوز فعال نمی‌شود؛ هیچ کانفیگی بدون تست اتصال مجاز `healthy` نمی‌شود؛ هیچ زمان‌بندی خودکاری تا تکمیل sync فعال نمی‌شود؛ و هیچ نسخه‌ای به production نمی‌رود تا آزمون staging کامل و موفق باشد.

**وضعیت فعلی: نسخه آزمایشی جدید منتشر شده، اما پروژه هنوز برای بهره‌برداری نهایی آماده نیست.**
